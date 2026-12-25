# -*- coding: utf-8 -*-
"""Identity of desktop code that component ZIPs cannot replace.

Keep the input list and byte framing in sync with src-tauri/build.rs.
Text newlines are normalized so Windows and macOS builds agree.
"""

import ast
import hashlib
from pathlib import Path

HOST_INPUTS = (
    "console/src-tauri/src",
    "console/src-tauri/build.rs",
    "console/src-tauri/Cargo.toml",
    "console/src-tauri/Cargo.lock",
    "console/src-tauri/capabilities",
    "console/src-tauri/permissions",
    "scripts/pack/assets/icon.svg",
    "scripts/pack/assets/icon.ico",
    "scripts/pack/assets/icon.icns",
    "scripts/pack/assets/icon-macos.svg",
    "scripts/pack/assets/icon-tray.svg",
    "scripts/pack/assets/icon-tray-template.svg",
    "scripts/pack/assets/icon-small.svg",
    "scripts/pack/assets/icon-macos-small.svg",
    "scripts/pack/assets/icon-tray-small.svg",
    "console/src-tauri/icons/runtime-window.png",
    "console/src-tauri/icons/tray",
    "scripts/pack-tauri/windows_update_assistant.cs",
    "scripts/pack-tauri/build_windows_update_assistant.ps1",
    "scripts/pack-tauri/windows_portable_bootstrap.cs",
    "scripts/pack-tauri/windows_installer_style.cs",
    "scripts/pack-tauri/windows_single_file_setup.cs",
    "scripts/pack-tauri/build_windows_single_file.py",
    "scripts/pack-tauri/stage_channel_runtime.py",
    "src/qwenpaw/plugins/channel_sdk_packs.py",
    "scripts/pack-tauri/windows_portable_setup.manifest",
    "scripts/pack-tauri/windows_installer_io.cs",
    "scripts/pack-tauri/create_windows_portable_installer.ps1",
    "console/src-tauri/nsis",
    "console/src-tauri/nsis-hooks.nsh",
    "console/src-tauri/nsis-languages",
    "console/src-tauri/vite.bootstrap.config.ts",
    "console/buildVersion.ts",
    "console/src-tauri/tauri.conf.json",
    "console/src-tauri/tauri.macos.conf.json",
    "console/src-tauri/Info.plist",
    "console/src-tauri/Entitlements.plist",
    "console/src-tauri/bootstrap-inputs.txt",
    "scripts/pack-tauri/finalize_tauri_bootstrap.mjs",
    "console/pnpm-lock.yaml",
    "console/tsconfig.app.json",
    "console/package.json",
    "console/package-lock.json",
    "console/tauri.html",
    "console/vite.config.ts",
)


def host_fingerprint(root: Path, inputs=HOST_INPUTS) -> str:
    paths = []
    bootstrap_list = "console/src-tauri/bootstrap-inputs.txt"
    if bootstrap_list in inputs and (root / bootstrap_list).is_file():
        bootstrap = (root / bootstrap_list).read_text("utf-8").splitlines()
        for name in bootstrap:
            if not name.startswith(("console/src/", "console/public/")) or (
                ".." in Path(name).parts
                or not (root / name).resolve().is_relative_to(root.resolve())
            ):
                raise ValueError(f"Invalid desktop bootstrap input: {name}")
        inputs = (*inputs, *bootstrap)
    for name in inputs:
        path = root / name
        if path.is_dir():
            paths.extend(p for p in path.rglob("*") if p.is_file())
        else:
            paths.append(path)
    digest = hashlib.sha256()
    for path in sorted(paths, key=lambda p: p.relative_to(root).as_posix()):
        if not path.is_file():
            continue
        digest.update(path.relative_to(root).as_posix().encode())
        digest.update(b"\0")
        digest.update(path.read_bytes().replace(b"\r\n", b"\n"))
        digest.update(b"\0")
    return digest.hexdigest()


def published_host_fingerprint(root: Path) -> str:
    """Use the input list shipped with the desktop, without executing tag code."""
    definition = root / "scripts/pack-tauri/component_host.py"
    tree = ast.parse(definition.read_bytes())
    for node in tree.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == "HOST_INPUTS"
            for target in node.targets
        ):
            inputs = ast.literal_eval(node.value)
            if not isinstance(inputs, (list, tuple)) or not inputs:
                break
            if all(
                isinstance(name, str)
                and name
                and (root / name).resolve().is_relative_to(root.resolve())
                for name in inputs
            ):
                return host_fingerprint(root, inputs)
            break
    raise ValueError("Could not read the published desktop host input list")
