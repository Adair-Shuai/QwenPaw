//! Coordinate installation across native clients, including disconnected windows.

use std::{
    collections::BTreeSet,
    fs::File,
    path::{Path, PathBuf},
    sync::{Mutex, OnceLock},
    time::{Duration, Instant},
};

use fs2::FileExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{Emitter, Manager};

use crate::{
    backend::{self, runtime::Runtime},
    startup_diagnostics,
};

pub(crate) const UPDATING: &str = "QwenPaw is updating. Please wait until the update finishes.";
#[cfg(windows)]
pub(super) const RESTART_TOKEN: &str = "UGSCI_UPDATE_RESTART_TOKEN";

pub(crate) fn installation(app: &tauri::AppHandle) -> Result<String, String> {
    Ok(installation_directory(&app.config().identifier)?
        .to_string_lossy()
        .into_owned())
}

/// Linux reports a replaced executable as "<path> (deleted)". Resolve it once
/// at startup so a package upgrade cannot break later backend launches.
fn executable_identity() -> Result<&'static str, String> {
    static IDENTITY: OnceLock<String> = OnceLock::new();
    if let Some(identity) = IDENTITY.get() {
        return Ok(identity);
    }
    let executable =
        std::env::current_exe().map_err(|e| format!("Cannot locate desktop executable: {e}"))?;
    let exe = executable.canonicalize().map_err(|e| {
        format!(
            "Cannot resolve desktop executable {}: {e}",
            executable.display(),
        )
    })?;
    let identity = format!("{:x}", Sha256::digest(exe.to_string_lossy().as_bytes()));
    Ok(IDENTITY.get_or_init(|| identity))
}

fn installation_directory(identifier: &str) -> Result<PathBuf, String> {
    let identity = executable_identity()?;
    let path = dirs::data_local_dir()
        .ok_or("App data directory unavailable")?
        .join(identifier)
        .join("installations")
        .join(identity);
    std::fs::create_dir_all(&path).map_err(|e| {
        format!(
            "Cannot create installation coordination directory {}: {e}",
            path.display(),
        )
    })?;
    Ok(path)
}

/// Register before AppKit/WebView construction, which can itself wait on OS UI.
pub(crate) fn register_desktop(identifier: &str) -> Result<Option<Registration>, String> {
    let directory = installation_directory(identifier)?;
    // NSIS can launch the new executable just before its own process exits.
    // No runtime or Computer Use process is started during this handoff.
    let mut waiting_since = None;
    #[cfg(windows)]
    let mut attention = super::windows::InstallerAttention::default();
    while installer_blocks_startup(&directory)? {
        let started = waiting_since.get_or_insert_with(|| {
            startup_diagnostics::record(
                "Wait for installer",
                format!("record={}", directory.join("installer").display()),
            );
            Instant::now()
        });
        #[cfg(windows)]
        if startup_diagnostics::interactive_desktop() {
            attention.poll(started.elapsed(), &directory);
        }
        #[cfg(not(windows))]
        let _ = started;
        std::thread::sleep(Duration::from_millis(200));
    }
    // Dispose the waiting notice before creating a WebView or returning an
    // error. Its UI timer also handles cancellation during dialog creation.
    #[cfg(windows)]
    drop(attention);
    if let Some(started) = waiting_since {
        startup_diagnostics::record(
            "Installer handoff finished",
            format!("waited_ms={}", started.elapsed().as_millis()),
        );
    }
    match register(&directory, backend::runtime::directory()?, false) {
        Ok(registration) => Ok(Some(registration)),
        Err(error) if error == UPDATING => Ok(None),
        Err(error) => Err(error),
    }
}

pub(super) fn open_lock(path: &Path) -> Result<File, String> {
    File::options()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .open(path)
        .map_err(|e| format!("Cannot open installation lock {}: {e}", path.display()))
}

fn exclusive(file: &File) -> Result<bool, String> {
    match file.try_lock_exclusive() {
        Ok(()) => Ok(true),
        Err(e) if e.raw_os_error() == fs2::lock_contended_error().raw_os_error() => Ok(false),
        Err(e) => Err(e.to_string()),
    }
}

fn busy(path: &Path) -> Result<bool, String> {
    // Readers must not exclude new registrations or other status probes.
    match FileExt::try_lock_shared(&open_lock(path)?) {
        Ok(()) => Ok(false),
        Err(e) if e.raw_os_error() == fs2::lock_contended_error().raw_os_error() => Ok(true),
        Err(e) => Err(e.to_string()),
    }
}

#[derive(Deserialize, Serialize)]
struct Member {
    pid: u32,
    runtime: PathBuf,
    daemon: bool,
}

/// The OS releases this lease on crashes; PID files alone cannot establish life.
pub(crate) struct Registration {
    _lease: File,
}

pub(crate) fn register(
    directory: &Path,
    runtime: PathBuf,
    daemon: bool,
) -> Result<Registration, String> {
    let admission = open_lock(&directory.join("admission.lock"))?;
    admission
        .try_lock_shared()
        .map_err(|_| UPDATING.to_string())?;
    if installer_blocks_startup(directory)? {
        return Err(UPDATING.into());
    }
    let members = directory.join("members");
    std::fs::create_dir_all(&members).map_err(|e| {
        format!(
            "Cannot create installation members directory {}: {e}",
            members.display()
        )
    })?;
    let path = members.join(format!("{}.lock", uuid::Uuid::new_v4()));
    let lease = open_lock(&path)?;
    lease
        .lock_exclusive()
        .map_err(|e| format!("Cannot lock desktop registration {}: {e}", path.display()))?;
    let member = Member {
        pid: std::process::id(),
        runtime,
        daemon,
    };
    // Windows byte-range locks also prohibit reads through another handle.
    // Keep readable metadata separate from the process-lifetime lease.
    let metadata = path.with_extension("json");
    std::fs::write(
        &metadata,
        serde_json::to_vec(&member).map_err(|e| {
            format!(
                "Cannot serialize desktop registration {}: {e}",
                metadata.display()
            )
        })?,
    )
    .map_err(|e| {
        format!(
            "Cannot write desktop registration {}: {e}",
            metadata.display()
        )
    })?;
    Ok(Registration { _lease: lease })
}

fn members(directory: &Path) -> Result<Vec<Member>, String> {
    let mut members = Vec::new();
    for entry in std::fs::read_dir(directory.join("members")).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().and_then(|ext| ext.to_str()) != Some("lock") {
            continue;
        }
        let lease = open_lock(&path)?;
        if exclusive(&lease)? {
            drop(lease);
            let _ = std::fs::remove_file(path.with_extension("json"));
            let _ = std::fs::remove_file(path);
        } else {
            let bytes = std::fs::read(path.with_extension("json")).map_err(|e| e.to_string())?;
            members.push(serde_json::from_slice(&bytes).map_err(|e| e.to_string())?);
        }
    }
    Ok(members)
}

pub(crate) fn ensure_available(app: &tauri::AppHandle, runtime: &Path) -> Result<(), String> {
    let directory = PathBuf::from(installation(app)?);
    if busy(&directory.join("admission.lock"))? || installer_blocks_startup(&directory)? {
        return Err(UPDATING.into());
    }
    // A runtime may be reused by another installation. Its install handoff
    // must also prevent that client from starting the old bundled Python.
    if let Ok(owner) = std::fs::read_to_string(runtime.join("update-installation")) {
        let owner = PathBuf::from(owner);
        if busy(&owner.join("admission.lock"))? || installer_blocks_startup(&owner)? {
            return Err(UPDATING.into());
        }
    }
    Ok(())
}

pub(crate) fn setup(app: &tauri::AppHandle) -> Result<(), String> {
    let directory = PathBuf::from(installation(app)?);
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            tokio::time::sleep(Duration::from_millis(250)).await;
            let closing = std::fs::read_to_string(directory.join("closing"))
                .ok()
                .and_then(|s| s.parse::<u32>().ok());
            if closing.is_some_and(|pid| pid != std::process::id())
                && busy(&directory.join("admission.lock")).unwrap_or(false)
            {
                crate::tray::exit_app(&handle, 0);
                return;
            }
        }
    });
    Ok(())
}

#[derive(Default)]
pub(crate) struct Confirmation(Mutex<Option<(String, tokio::sync::oneshot::Sender<bool>)>>);

#[tauri::command]
pub(crate) fn confirm_desktop_update(app: tauri::AppHandle, request_id: String, confirmed: bool) {
    let state = app.state::<Confirmation>();
    let mut pending = state.0.lock().expect("update confirmation poisoned");
    if pending.as_ref().is_some_and(|(id, _)| id == &request_id) {
        if let Some((_, sender)) = pending.take() {
            let _ = sender.send(confirmed);
        }
    }
}

pub(super) struct Installation {
    directory: PathBuf,
    _admission: File,
    runtime_locks: Vec<File>,
    runtimes: Vec<Runtime>,
}

impl Drop for Installation {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(self.directory.join("closing"));
    }
}

impl Installation {
    pub(super) async fn prepare(app: &tauri::AppHandle) -> Result<Option<Self>, String> {
        let directory = PathBuf::from(installation(app)?);
        // begin_update holds the shared cache lease, so no other update can
        // own this request. Remove a crash remainder before locking admission.
        let _ = std::fs::remove_file(directory.join("closing"));
        let admission = open_lock(&directory.join("admission.lock"))?;
        // Registration and status probes hold short shared leases. Wait for
        // those readers instead of mistaking them for another updater.
        let deadline = Instant::now() + Duration::from_secs(5);
        while !exclusive(&admission)? {
            if Instant::now() >= deadline {
                return Err(UPDATING.into());
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
        if installer_running(&directory)? {
            return Err(UPDATING.into());
        }
        let peers = members(&directory)?;
        let paths: BTreeSet<_> = peers.iter().map(|m| m.runtime.clone()).collect();
        let mut session = Self {
            directory,
            _admission: admission,
            runtime_locks: Vec::new(),
            runtimes: Vec::new(),
        };
        for path in paths {
            if let Some(runtime) = backend::runtime_for_update(app, &path)? {
                runtime.check_update_clients(&installation(app)?).await?;
                session.runtimes.push(runtime);
            }
        }
        let count = peers
            .iter()
            .filter(|m| !m.daemon && m.pid != std::process::id())
            .count();
        let id = uuid::Uuid::new_v4().to_string();
        let (sender, receiver) = tokio::sync::oneshot::channel();
        *app.state::<Confirmation>()
            .0
            .lock()
            .expect("update confirmation poisoned") = Some((id.clone(), sender));
        app.emit(
            "update:confirmation",
            serde_json::json!({"requestId": id, "otherWindows": count}),
        )
        .map_err(|e| e.to_string())?;
        let answer = tokio::time::timeout(Duration::from_secs(300), receiver).await;
        app.state::<Confirmation>()
            .0
            .lock()
            .expect("update confirmation poisoned")
            .take();
        if !matches!(answer, Ok(Ok(true))) {
            return Ok(None);
        }
        // Recheck external clients after the user responds and before closing
        // any window. Shutdown also checks again atomically on the server.
        for runtime in &session.runtimes {
            runtime.check_update_clients(&installation(app)?).await?;
        }
        std::fs::write(
            session.directory.join("closing"),
            std::process::id().to_string(),
        )
        .map_err(|e| e.to_string())?;
        session.wait_for_peers(false).await?;
        backend::suspend_for_update(app);
        for runtime in &session.runtimes {
            session.runtime_locks.push(runtime.stop().await?);
        }
        session.wait_for_peers(true).await?;
        let handle = app.clone();
        tauri::async_runtime::spawn_blocking(move || crate::computer_use_runtime::stop(&handle))
            .await
            .map_err(|e| e.to_string())??;
        Ok(Some(session))
    }

    async fn wait_for_peers(&self, include_daemons: bool) -> Result<(), String> {
        let start = Instant::now();
        loop {
            if members(&self.directory)?
                .iter()
                .all(|m| m.pid == std::process::id() || (!include_daemons && m.daemon))
            {
                return Ok(());
            }
            if start.elapsed() > Duration::from_secs(15) {
                return Err(
                    "Some QwenPaw windows could not close. Close them and try updating again."
                        .into(),
                );
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    }

    #[cfg(windows)]
    pub(super) fn handoff(&self, installer: &super::windows::Installer) -> Result<(), String> {
        self.handoff_with_restart(installer, None)
    }

    #[cfg(windows)]
    pub(super) fn handoff_with_restart(
        &self,
        installer: &super::windows::Installer,
        restart: Option<&str>,
    ) -> Result<(), String> {
        for runtime in &self.runtimes {
            runtime.mark_update(&self.directory)?;
        }
        let mut record = serde_json::to_value(installer).map_err(|e| e.to_string())?;
        if let Some(token) = restart {
            record["restart_sha256"] = format!("{:x}", Sha256::digest(token.as_bytes())).into();
        }
        let bytes = serde_json::to_vec(&record).map_err(|e| e.to_string())?;
        std::fs::write(self.directory.join("installer"), bytes).map_err(|e| e.to_string())
    }
}

fn installer_running(directory: &Path) -> Result<bool, String> {
    installer_blocks(directory, None)
}

// The assistant waits for the restarted desktop and its daemon to become
// healthy. Only that launch inherits the one-update token. Concurrent installs
// always use installer_running(), even from the new application itself.
fn installer_blocks_startup(directory: &Path) -> Result<bool, String> {
    #[cfg(windows)]
    let restart = std::env::var(RESTART_TOKEN).ok();
    #[cfg(not(windows))]
    let restart: Option<String> = None;
    installer_blocks(directory, restart.as_deref())
}

fn installer_blocks(directory: &Path, restart: Option<&str>) -> Result<bool, String> {
    #[cfg(windows)]
    {
        let path = directory.join("installer");
        let bytes = match std::fs::read(&path) {
            Ok(bytes) => bytes,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(false),
            Err(e) => {
                return Err(format!(
                    "Cannot read installer record {}: {e}",
                    path.display()
                ))
            }
        };
        #[derive(Deserialize)]
        struct Record {
            #[serde(flatten)]
            installer: super::windows::Installer,
            restart_sha256: Option<String>,
        }
        let record: Record = serde_json::from_slice(&bytes)
            .map_err(|e| format!("Cannot parse installer record {}: {e}", path.display()))?;
        if record
            .installer
            .running()
            .map_err(|e| format!("Cannot inspect installer record {}: {e}", path.display()))?
        {
            if let (Some(token), Some(expected)) = (restart, record.restart_sha256) {
                if !token.is_empty()
                    && format!("{:x}", Sha256::digest(token.as_bytes())) == expected
                {
                    return Ok(false);
                }
            }
            return Ok(true);
        }
        let _ = std::fs::remove_file(path);
    }
    #[cfg(not(windows))]
    let _ = (directory, restart);
    Ok(false)
}

pub(crate) fn maintenance(directory: &Path) -> Result<bool, String> {
    busy(&directory.join("admission.lock"))
}

pub(super) fn check_installers(app_data: &Path) -> Result<(), String> {
    let directories = match std::fs::read_dir(app_data.join("installations")) {
        Ok(directories) => directories,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e.to_string()),
    };
    for entry in directories {
        if installer_running(&entry.map_err(|e| e.to_string())?.path())? {
            return Err(UPDATING.into());
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TestDirectory;

    #[test]
    fn missing_installer_record_remains_available() {
        let directory = TestDirectory::new();
        assert!(!installer_running(&directory.0).unwrap());
    }

    #[cfg(windows)]
    #[test]
    fn only_the_verified_restart_can_start_while_its_assistant_is_alive() {
        let directory = TestDirectory::new();
        let path = directory.child("installer");
        // A reused PID cannot authorize even an otherwise matching token.
        let token = uuid::Uuid::new_v4().to_string();
        let digest = format!("{:x}", Sha256::digest(token.as_bytes()));
        let mut record = serde_json::json!({
            "pid": std::process::id(), "created": 0, "restart_sha256": digest
        });
        std::fs::write(&path, record.to_string()).unwrap();
        assert!(!installer_blocks(&directory.0, Some(&token)).unwrap());
        assert!(!path.exists());
        record["created"] = super::super::windows::current_creation_time().into();
        std::fs::write(&path, record.to_string()).unwrap();
        assert!(installer_running(&directory.0).unwrap());
        assert!(installer_blocks(&directory.0, Some("another update")).unwrap());
        assert!(!installer_blocks(&directory.0, Some(&token)).unwrap());
        assert!(installer_running(&directory.0).unwrap());
        record.as_object_mut().unwrap().remove("restart_sha256");
        std::fs::write(&path, record.to_string()).unwrap();
        assert!(installer_blocks(&directory.0, Some(&token)).unwrap());
    }

    #[test]
    fn lock_open_error_identifies_path_and_operation() {
        let directory = TestDirectory::new();
        let blocked = directory.0.join("blocked");
        std::fs::write(&blocked, "file").unwrap();
        let path = blocked.join("admission.lock");
        let error = open_lock(&path).unwrap_err();
        assert!(error.contains("Cannot open installation lock"));
        assert!(error.contains(&path.display().to_string()));
    }

    #[test]
    fn busy_admission_keeps_updating_sentinel_unchanged() {
        let directory = TestDirectory::new();
        let admission = open_lock(&directory.0.join("admission.lock")).unwrap();
        admission.lock_exclusive().unwrap();
        let result = register(&directory.0, directory.0.join("runtime"), false);
        assert!(matches!(result, Err(error) if error == UPDATING));
    }

    #[test]
    fn member_directory_failure_includes_exact_path() {
        let directory = TestDirectory::new();
        let members = directory.0.join("members");
        std::fs::write(&members, "file").unwrap();
        let result = register(&directory.0, directory.0.join("runtime"), false);
        match result {
            Err(error) => {
                assert!(error.contains("Cannot create installation members directory"));
                assert!(error.contains(&members.display().to_string()));
            }
            Ok(_) => panic!("Registration unexpectedly succeeded"),
        }
    }

    #[cfg(windows)]
    #[test]
    fn malformed_installer_record_reports_parse_error_and_path() {
        let directory = TestDirectory::new();
        let path = directory.0.join("installer");
        std::fs::write(&path, "not JSON").unwrap();
        let error = installer_running(&directory.0).unwrap_err();
        assert!(error.contains("Cannot parse installer record"));
        assert!(error.contains(&path.display().to_string()));
        assert!(path.exists());
    }

    #[cfg(windows)]
    #[test]
    fn reused_pid_does_not_block_startup_and_record_is_cleaned() {
        let directory = TestDirectory::new();
        let path = directory.0.join("installer");
        std::fs::write(
            &path,
            serde_json::json!({"pid": std::process::id(), "created": 0}).to_string(),
        )
        .unwrap();
        assert!(!installer_running(&directory.0).unwrap());
        assert!(!path.exists());
    }
}
