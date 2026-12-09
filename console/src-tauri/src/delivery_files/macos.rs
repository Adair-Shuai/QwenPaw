//! macOS Launch Services associations for delivery snapshots.

use std::{collections::HashSet, ffi::OsStr, path::Path};

use base64::{engine::general_purpose::STANDARD, Engine};
use objc2::rc::autoreleasepool;
use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSWorkspace};
use objc2_foundation::{NSDictionary, NSFileManager, NSString, NSURL};
use sha2::{Digest, Sha256};

use super::{run_desktop_command, DeliveryApplication, DeliveryApplications};

const MAX_APPLICATIONS: usize = 100;
const MAX_ICON_BYTES: usize = 64 * 1024;
const SCRIPT_EDITORS: [(&str, &str, &str); 3] = [
    (
        "editor:vscode",
        "Visual Studio Code",
        "com.microsoft.VSCode",
    ),
    ("editor:cursor", "Cursor", "com.todesktop.230313mzl4w4u92"),
    ("editor:textedit", "TextEdit", "com.apple.TextEdit"),
];

fn app_path(url: &NSURL) -> Option<String> {
    let path = url.path()?.to_string();
    let bundle = Path::new(&path);
    (bundle.is_absolute()
        && bundle
            .extension()
            .is_some_and(|suffix| suffix.eq_ignore_ascii_case("app"))
        && bundle.is_dir())
    .then_some(path)
}

fn application_id(path: &str) -> String {
    format!("mac-app:{:x}", Sha256::digest(path.as_bytes()))
}

fn associated_app_paths(extension: &str) -> Result<Vec<(String, bool)>, String> {
    // NSWorkspace requires an existing file URL. Use an empty file with the
    // validated suffix so listing never reads or stages the user's document.
    let probe = tempfile::Builder::new()
        .prefix("qwenpaw-association-")
        .suffix(extension)
        .tempfile()
        .map_err(|err| format!("Could not prepare file association lookup: {err}"))?;
    let path = probe
        .path()
        .to_str()
        .ok_or("File association lookup path is not Unicode")?;
    Ok(autoreleasepool(|_| {
        let workspace = NSWorkspace::sharedWorkspace();
        let url = NSURL::fileURLWithPath(&NSString::from_str(path));
        let default = workspace
            .URLForApplicationToOpenURL(&url)
            .as_deref()
            .and_then(app_path);
        let handlers = workspace.URLsForApplicationsToOpenURL(&url);
        // Markdown is readable as text even when an installed editor has not
        // registered the Markdown type with Launch Services.
        let text_editors = SCRIPT_EDITORS
            .iter()
            .filter(|_| matches!(extension, ".md" | ".markdown"))
            .filter_map(|(_, _, bundle)| editor_path(&workspace, bundle));
        let mut seen = HashSet::new();
        default
            .iter()
            .cloned()
            .chain((0..handlers.len()).filter_map(|index| app_path(&handlers.objectAtIndex(index))))
            .chain(text_editors)
            .filter(|path| seen.insert(path.clone()))
            .take(MAX_APPLICATIONS)
            .map(|path| {
                let is_default = default.as_ref() == Some(&path);
                (path, is_default)
            })
            .collect()
    }))
}

fn app_icon(workspace: &NSWorkspace, path: &NSString) -> Option<String> {
    let tiff = workspace.iconForFile(path).TIFFRepresentation()?;
    if tiff.len() > 2 * 1024 * 1024 {
        return None;
    }
    let bitmap = NSBitmapImageRep::imageRepWithData(&tiff)?;
    // An empty property dictionary uses AppKit's default PNG encoding.
    let png = unsafe {
        bitmap.representationUsingType_properties(NSBitmapImageFileType::PNG, &NSDictionary::new())
    }?;
    (png.len() <= MAX_ICON_BYTES)
        .then(|| format!("data:image/png;base64,{}", STANDARD.encode(png.to_vec())))
}

fn editor_path(workspace: &NSWorkspace, bundle: &str) -> Option<String> {
    workspace
        .URLForApplicationWithBundleIdentifier(&NSString::from_str(bundle))
        .as_deref()
        .and_then(app_path)
}

pub(super) fn script_editor_applications() -> Vec<DeliveryApplication> {
    autoreleasepool(|_| {
        let workspace = NSWorkspace::sharedWorkspace();
        SCRIPT_EDITORS
            .into_iter()
            .filter_map(|(id, name, bundle)| {
                let path = editor_path(&workspace, bundle)?;
                Some(DeliveryApplication {
                    id: id.into(),
                    name: name.into(),
                    icon_data_url: app_icon(&workspace, &NSString::from_str(&path)),
                    is_default: false,
                })
            })
            .collect()
    })
}

pub(super) fn open_script_in_editor(path: &Path, application_id: &str) -> Result<(), String> {
    let editor = autoreleasepool(|_| {
        let (_, _, bundle) = SCRIPT_EDITORS
            .iter()
            .find(|(id, _, _)| *id == application_id)?;
        editor_path(&NSWorkspace::sharedWorkspace(), bundle)
    })
    .ok_or("The selected script editor is no longer available")?;
    open_in_application(path, &editor)
}

fn open_in_application(path: &Path, application: &str) -> Result<(), String> {
    run_desktop_command(
        "/usr/bin/open",
        &[OsStr::new("-a"), OsStr::new(application), path.as_os_str()],
    )
}

pub(super) fn applications(extension: &str) -> Result<DeliveryApplications, String> {
    let paths = associated_app_paths(extension)?;
    let can_open_default = paths.iter().any(|(_, is_default)| *is_default);
    let applications = autoreleasepool(|_| {
        let workspace = NSWorkspace::sharedWorkspace();
        let file_manager = NSFileManager::defaultManager();
        paths
            .into_iter()
            .map(|(path, is_default)| {
                let id = application_id(&path);
                let path = NSString::from_str(&path);
                let name = file_manager.displayNameAtPath(&path).to_string();
                DeliveryApplication {
                    id,
                    name: name.strip_suffix(".app").unwrap_or(&name).to_owned(),
                    icon_data_url: app_icon(&workspace, &path),
                    is_default,
                }
            })
            .collect::<Vec<_>>()
    });
    Ok(DeliveryApplications {
        can_open_default,
        can_choose_application: !applications.is_empty(),
        applications,
        editor_only: false,
    })
}

pub(super) fn open(path: &Path, extension: &str, selected_id: Option<&str>) -> Result<(), String> {
    if let Some(selected_id) = selected_id {
        // Revalidate against the current system associations. A webview-supplied
        // path or a removed application's old ID must never be launched.
        let application = associated_app_paths(extension)?
            .into_iter()
            .map(|(path, _)| path)
            .find(|path| application_id(path) == selected_id)
            .ok_or("The selected application is no longer available for this file type")?;
        return open_in_application(path, &application);
    }
    if !associated_app_paths(extension)?
        .iter()
        .any(|(_, is_default)| *is_default)
    {
        return Err("No default application is configured for this file type".into());
    }
    run_desktop_command("/usr/bin/open", &[path.as_os_str()])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn macos_lists_real_text_applications_and_rejects_an_arbitrary_path() {
        let listing = applications(".txt").unwrap();
        assert!(listing.can_choose_application);
        assert!(listing.can_open_default);
        assert_eq!(
            listing
                .applications
                .iter()
                .filter(|app| app.is_default)
                .count(),
            1
        );
        assert!(listing.applications[0].is_default);
        assert!(listing
            .applications
            .iter()
            .all(|app| app.id.starts_with("mac-app:") && !app.name.is_empty()));
        let error = open(
            Path::new("/not-used.txt"),
            ".txt",
            Some("/Applications/Other.app"),
        )
        .unwrap_err();
        assert!(error.contains("no longer available"));
    }

    #[test]
    fn markdown_offers_installed_textedit_once() {
        let path =
            autoreleasepool(|_| editor_path(&NSWorkspace::sharedWorkspace(), "com.apple.TextEdit"))
                .unwrap();
        let id = application_id(&path);
        let apps = applications(".md").unwrap();
        assert!(apps.can_choose_application);
        assert_eq!(
            apps.applications.iter().filter(|app| app.id == id).count(),
            1
        );
    }

    #[test]
    fn macos_only_offers_explicit_registered_script_editors() {
        let editors = script_editor_applications();
        assert!(editors.iter().any(|app| app.id == "editor:textedit"));
        assert!(editors.iter().all(|app| !app.is_default));
        assert!(
            open_script_in_editor(Path::new("/not-used.command"), "com.apple.Terminal")
                .unwrap_err()
                .contains("no longer available")
        );
    }
}
