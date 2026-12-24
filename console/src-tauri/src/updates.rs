//! Tauri commands for desktop auto-updates via tauri-plugin-updater.

mod cache;
pub(crate) mod coordination;
mod events;
mod guard;
mod remote;
mod signature;
mod version;
#[cfg(windows)]
mod windows;

use serde::Serialize;
use tauri::AppHandle;
#[cfg(target_os = "macos")]
use tauri::Manager;

use crate::backend;

use cache::{
    cached_artifact_path, cached_update_dir, ensure_current_platform, has_cached_update_meta,
    persist_cached_update, read_cached_update_meta, remove_cached_update, supports_cached_updates,
};
use events::{emit, emit_error, emit_updater_error};
use guard::begin_update;
use remote::{check_and_download, check_installable_update};
use signature::verify_cached_update;
use version::version_lte;

#[cfg(not(debug_assertions))]
pub(crate) use version::compare_pep440;
pub(crate) use version::component_version_lte;
pub(crate) use version::is_remote_update_newer;

#[tauri::command]
pub(crate) async fn restart_for_component_updates(app: AppHandle) -> Result<(), String> {
    backend::stop_and_wait(&app).await?;
    app.restart();
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DesktopUpdate {
    version: String,
    body: Option<String>,
    supports_later_install: bool,
}

#[tauri::command]
pub(crate) async fn check_desktop_update(app: AppHandle) -> Result<Option<DesktopUpdate>, String> {
    let update = check_installable_update(&app)
        .await
        .map_err(|e| e.to_string())?;

    Ok(update.map(|u| DesktopUpdate {
        version: u.version,
        body: u.body,
        supports_later_install: supports_cached_updates(),
    }))
}

#[tauri::command]
pub(crate) fn install_desktop_update(app: AppHandle) -> Result<(), String> {
    let guard = begin_update(&app)?;
    tauri::async_runtime::spawn(async move {
        let _guard = guard;
        run_install(app).await;
    });
    Ok(())
}

async fn run_install(app: AppHandle) {
    let Some((update, bytes)) = check_and_download(&app).await else {
        return;
    };

    if supports_cached_updates() {
        if let Err(err) = persist_cached_update(&app, &update, &bytes) {
            return emit_error(&app, "download", &err);
        }
    }
    let artifact = cached_update_dir(&app).and_then(|dir| {
        read_cached_update_meta(&dir)
            .ok()
            .map(|meta| cached_artifact_path(&dir, &meta))
    });
    let version = update.version.clone();
    install_verified(&app, Some(update), bytes, artifact, version).await;
}

#[tauri::command]
pub(crate) fn download_desktop_update(app: AppHandle) -> Result<(), String> {
    if !supports_cached_updates() {
        return Err("background update download is not supported on this platform".into());
    }

    let guard = begin_update(&app)?;
    tauri::async_runtime::spawn(async move {
        let _guard = guard;
        run_background_download(app).await;
    });
    Ok(())
}

async fn run_background_download(app: AppHandle) {
    let Some((update, bytes)) = check_and_download(&app).await else {
        return;
    };

    if let Err(err) = persist_cached_update(&app, &update, &bytes) {
        return emit_error(&app, "download", &err);
    }

    log::info!(
        "[updates] background download ready: version={}",
        update.version
    );
    emit(
        &app,
        "update:download-done",
        &serde_json::json!({ "version": update.version }),
    );
}

#[tauri::command]
pub(crate) fn install_downloaded_update(app: AppHandle) -> Result<(), String> {
    if !supports_cached_updates() {
        return Err("cached updates are not supported on this platform".into());
    }

    let guard = begin_update(&app)?;
    tauri::async_runtime::spawn(async move {
        let _guard = guard;
        run_cached_install(app).await;
    });
    Ok(())
}

async fn run_cached_install(app: AppHandle) {
    let Some(cache_dir) = cached_update_dir(&app) else {
        return emit_error(&app, "install", &"cannot determine app data directory");
    };

    let meta = match read_cached_update_meta(&cache_dir) {
        Ok(meta) => meta,
        Err(err) => {
            remove_cached_update(&cache_dir);
            return emit_error(&app, "install", &err);
        }
    };

    if let Err(err) = ensure_current_platform(&meta) {
        remove_cached_update(&cache_dir);
        return emit_error(&app, "install", &err);
    }

    let artifact_path = cached_artifact_path(&cache_dir, &meta);
    if !artifact_path.is_file() {
        remove_cached_update(&cache_dir);
        return emit_error(
            &app,
            "install",
            &"cached update artifact not found - please download again",
        );
    }

    // The cache lives in a user-writable directory, so "verified at download
    // time" is not enough. Re-verify the on-disk bytes against the configured
    // updater public key right before install.
    let bytes = match std::fs::read(&artifact_path) {
        Ok(bytes) => bytes,
        Err(err) => {
            remove_cached_update(&cache_dir);
            return emit_error(
                &app,
                "install",
                &format!("cannot read cached update: {err}"),
            );
        }
    };
    if let Err(err) = verify_cached_update(&app, &meta, &bytes) {
        remove_cached_update(&cache_dir);
        return emit_error(&app, "install", &err);
    }

    // Tauri installs cached macOS and Linux packages using live update metadata.
    // Check it before asking the user to close any windows.
    let update = if !cfg!(windows) {
        match check_installable_update(&app).await {
            Ok(Some(update))
                if update.version == meta.version
                    && update.target == meta.target
                    && update.signature == meta.signature =>
            {
                Some(update)
            }
            Ok(_) => {
                return emit_error(
                    &app,
                    "install",
                    &"The downloaded update is no longer available. Please download it again.",
                )
            }
            Err(err) => return emit_updater_error(&app, "check", &err),
        }
    } else {
        None
    };
    install_verified(&app, update, bytes, Some(artifact_path), meta.version).await;
}

async fn install_verified(
    app: &AppHandle,
    update: Option<tauri_plugin_updater::Update>,
    bytes: Vec<u8>,
    artifact: Option<std::path::PathBuf>,
    version: String,
) {
    if let Err(err) = ensure_macos_update_location(app) {
        return emit_error(app, "install", &err);
    }
    let installation = match coordination::Installation::prepare(app).await {
        Ok(Some(installation)) => installation,
        Ok(None) => {
            emit(app, "update:cancelled", &serde_json::json!({}));
            return;
        }
        Err(err) => {
            backend::recover_after_update(app).await;
            return emit_error(app, "install", &err);
        }
    };
    emit(app, "update:install-start", &serde_json::json!({}));

    #[cfg(windows)]
    let result = {
        let _ = update;
        install_cached_windows(app, artifact.as_deref(), &bytes, &version, &installation)
    };
    #[cfg(not(windows))]
    let result = {
        let _ = (artifact, version);
        match update {
            Some(update) => update.install(bytes).map_err(|err| {
                emit_updater_error(app, "install", &err);
            }),
            None => Err(emit_error(app, "install", &"Missing update metadata")),
        }
    };
    // The replacement process can start before this process exits.
    // Release the admission and runtime leases before restart or recovery.
    drop(installation);
    if result.is_err() {
        backend::recover_after_update(app).await;
        return;
    }
    app.restart();
}

#[cfg(windows)]
fn lock_verified_windows_artifact(
    exe_path: &std::path::Path,
    verified: &[u8],
) -> Result<(std::fs::File, String), String> {
    use sha2::{Digest, Sha256};
    use std::os::windows::fs::OpenOptionsExt;

    // Deny write/delete sharing through process creation. Both installers
    // consume the same file whose digest was bound to the signed bytes.
    let mut locked = std::fs::OpenOptions::new()
        .read(true)
        .share_mode(1) // FILE_SHARE_READ
        .open(exe_path)
        .map_err(|err| err.to_string())?;
    let mut disk = Sha256::new();
    std::io::copy(&mut locked, &mut disk).map_err(|err| err.to_string())?;
    let digest = disk.finalize();
    if digest != Sha256::digest(verified) {
        return Err("Downloaded update changed before installation".into());
    }
    Ok((locked, format!("{digest:x}")))
}

#[cfg(windows)]
fn install_cached_windows(
    app: &AppHandle,
    exe_path: Option<&std::path::Path>,
    verified: &[u8],
    version: &str,
    installation: &coordination::Installation,
) -> Result<(), ()> {
    let Some(exe_path) = exe_path else {
        return Err(emit_error(app, "install", &"Missing downloaded installer"));
    };
    let (_locked, digest) = lock_verified_windows_artifact(exe_path, verified)
        .map_err(|err| emit_error(app, "install", &err))?;
    let result = if verified.starts_with(b"PK") {
        launch_windows_update_assistant(app, exe_path, &digest, version, installation)
    } else {
        windows::launch_installer(exe_path, installation)
    }
    .map_err(|err| emit_error(app, "install", &err));
    result?;
    app.cleanup_before_exit();
    std::process::exit(0);
}

#[tauri::command]
pub(crate) async fn check_cached_update(app: AppHandle) -> Result<Option<String>, String> {
    if !supports_cached_updates() {
        return Ok(None);
    }

    let _guard = begin_update(&app)?;
    let Some(cache_dir) = cached_update_dir(&app) else {
        return Ok(None);
    };

    if !has_cached_update_meta(&cache_dir) {
        return Ok(None);
    }

    let Ok(meta) = read_cached_update_meta(&cache_dir) else {
        remove_cached_update(&cache_dir);
        return Ok(None);
    };

    if ensure_current_platform(&meta).is_err() {
        remove_cached_update(&cache_dir);
        return Ok(None);
    }

    // Compare with current app version. If cached version <= current, it's stale.
    let current_version = app.config().version.clone().unwrap_or_default();

    if version_lte(&meta.version, &current_version) {
        log::info!(
            "[updates] cleaning stale cached update: cached={} current={}",
            meta.version,
            current_version
        );
        remove_cached_update(&cache_dir);
        return Ok(None);
    }

    if !cached_artifact_path(&cache_dir, &meta).is_file() {
        remove_cached_update(&cache_dir);
        return Ok(None);
    }

    Ok(Some(meta.version))
}

/// The macOS updater replaces the running `.app` by renaming it and moving a
/// staged bundle into its place. When the app is launched directly from a DMG
/// or another read-only mount, that operation can only fail with errno 30.
/// Check the bundle's parent before stopping the backend so a failed update
/// does not strand the current app in the startup gate.
fn ensure_macos_update_location(app: &AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let resource_dir = app
            .path()
            .resource_dir()
            .map_err(|err| format!("cannot determine macOS app location: {err}"))?;
        let app_bundle = resource_dir
            .parent()
            .and_then(std::path::Path::parent)
            .ok_or("cannot determine macOS app bundle location")?;
        let install_parent = app_bundle
            .parent()
            .ok_or("cannot determine macOS app install location")?;

        let probe = match tempfile::Builder::new()
            .prefix(".qwenpaw-update-probe-")
            .tempfile_in(install_parent)
        {
            Ok(file) => file,
            Err(err) if err.raw_os_error() == Some(30) => {
                return Err(format!(
                    "QwenPaw is running from a read-only macOS location ({err}). Move QwenPaw.app to the Applications folder, launch it from there, then try updating again."
                ));
            }
            // PermissionDenied can be recoverable by the updater's existing
            // administrator authorization flow, so do not reject it here.
            Err(_) => return Ok(()),
        };
        drop(probe);
    }

    #[cfg(not(target_os = "macos"))]
    let _ = app;

    Ok(())
}

#[cfg(windows)]
fn stage_windows_assistant(
    source: &std::path::Path,
    cache: &std::path::Path,
) -> Result<(std::path::PathBuf, std::fs::File), String> {
    use std::io::Write;

    // Setup stops processes and swaps folders under the installation root.
    // Keep the assistant (including its working directory) with the cached
    // update instead. Recheck the copy and deny writes through CreateProcess.
    let bytes =
        std::fs::read(source).map_err(|err| format!("cannot read update assistant: {err}"))?;
    let path = cache.join(format!("UGSciUpdateAssistant-{}.exe", uuid::Uuid::new_v4()));
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
        .map_err(|err| format!("cannot stage update assistant: {err}"))?;
    file.write_all(&bytes)
        .map_err(|err| format!("cannot copy update assistant: {err}"))?;
    drop(file);
    let (lock, _) = lock_verified_windows_artifact(&path, &bytes)?;
    Ok((path, lock))
}

#[cfg(windows)]
fn launch_windows_update_assistant(
    app: &AppHandle,
    artifact_path: &std::path::Path,
    digest: &str,
    version: &str,
    installation: &coordination::Installation,
) -> Result<(), String> {
    use std::time::{Duration, Instant};
    use tauri::Manager;

    if digest.len() != 64 {
        return Err("cached update has no valid SHA-256 for the update assistant".into());
    }
    let resource_dir = app
        .path()
        .resource_dir()
        .map_err(|err| format!("failed to resolve resource directory: {err}"))?;
    let assistant = resource_dir
        .join("binaries")
        .join("update-assistant")
        .join("UGSciUpdateAssistant.exe");
    if !assistant.is_file() {
        return Err(format!(
            "Windows update assistant is missing at {}",
            assistant.display()
        ));
    }
    let cache = artifact_path
        .parent()
        .ok_or_else(|| "cached update directory is missing".to_string())?;
    let (runner, _runner_lock) = stage_windows_assistant(&assistant, cache)?;
    let restart = uuid::Uuid::new_v4().to_string();
    let ready_file =
        artifact_path.with_file_name(format!(".update-assistant-ready-{}", uuid::Uuid::new_v4()));
    let _ = std::fs::remove_file(&ready_file);
    let mut child = std::process::Command::new(&runner)
        .current_dir(cache)
        .env(coordination::RESTART_TOKEN, &restart)
        .arg("--package")
        .arg(artifact_path)
        .arg("--sha256")
        .arg(digest)
        .arg("--version")
        .arg(version)
        .arg("--parent-pid")
        .arg(std::process::id().to_string())
        .arg("--ready-file")
        .arg(&ready_file)
        .spawn()
        .map_err(|err| format!("failed to launch Windows update assistant: {err}"))?;

    let deadline = Instant::now() + Duration::from_secs(10);
    while Instant::now() < deadline {
        if ready_file.is_file() {
            if let Err(error) = windows::handoff_process(child.id(), installation, &restart) {
                let _ = child.kill();
                let _ = std::fs::remove_file(&ready_file);
                return Err(error);
            }
            let _ = std::fs::remove_file(&ready_file);
            log::info!(
                "[updates] Windows update assistant ready pid={} version={}",
                child.id(),
                version
            );
            return Ok(());
        }
        if let Some(status) = child
            .try_wait()
            .map_err(|err| format!("cannot query Windows update assistant: {err}"))?
        {
            return Err(format!(
                "Windows update assistant exited before showing its window ({status})"
            ));
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
    let _ = std::fs::remove_file(&ready_file);
    Err("Windows update assistant did not show its window in time".into())
}

#[cfg(not(windows))]
fn launch_windows_update_assistant(
    _app: &AppHandle,
    _artifact_path: &std::path::Path,
    _digest: &str,
    _version: &str,
    _installation: &coordination::Installation,
) -> Result<(), String> {
    Err("Windows update assistant is unavailable on this platform".into())
}

#[cfg(all(windows, test))]
mod verified_handoff_tests {
    use super::{lock_verified_windows_artifact, stage_windows_assistant};

    #[test]
    fn assistant_survives_replacement_of_the_installed_tree() {
        let temp = crate::test_support::TestDirectory::new();
        let install = temp.child("old app");
        let cache = temp.child("update cache");
        std::fs::create_dir(&install).unwrap();
        std::fs::create_dir(&cache).unwrap();
        let source = install.join("UGSciUpdateAssistant.exe");
        std::fs::write(&source, b"installed assistant").unwrap();
        let (runner, _lock) = stage_windows_assistant(&source, &cache).unwrap();
        std::fs::rename(&install, temp.child("previous app")).unwrap();
        assert_eq!(runner.parent().unwrap(), cache);
        assert_eq!(std::fs::read(&runner).unwrap(), b"installed assistant");
        assert!(std::fs::OpenOptions::new()
            .write(true)
            .open(&runner)
            .is_err());
    }

    #[test]
    fn only_verified_content_is_handed_off_and_remains_read_locked() {
        let temp = crate::test_support::TestDirectory::new();
        let file = temp.child("cached-package");
        std::fs::write(&file, b"test fixture").unwrap();
        assert!(lock_verified_windows_artifact(&file, b"different fixture").is_err());
        let (lease, _) = lock_verified_windows_artifact(&file, b"test fixture").unwrap();
        assert!(std::fs::OpenOptions::new().write(true).open(&file).is_err());
        drop(lease);
        assert!(std::fs::OpenOptions::new().write(true).open(&file).is_ok());
    }
}
