# -*- coding: utf-8 -*-
"""Exercise the published desktop client's update path on its native runner."""

import argparse
import inspect
import json
import os
import runpy
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from packaging.version import Version

from component_host import published_host_fingerprint


def verify_backend_handshake(
    desktop,
    candidate,
    work,
    version,
    core,
    fingerprint,
):
    # A distinct interpreter imports the installed candidate, outside the old
    # updater process. The guard holds the real runtime lock while publishing.
    program = """
import json, sys
from pathlib import Path
root, profile, result = map(Path, sys.argv[1:])
sys.path.insert(0, str(root))
from qwenpaw.__version__ import __version__
from qwenpaw.tauri import backend_guard
Path(backend_guard.__file__).resolve().relative_to(root)
with backend_guard.BackendInstance(profile, "shared") as backend:
    backend.publish(12345)
    state = json.loads((backend.directory / "runtime.json").read_bytes())
    result.write_text(json.dumps([__version__, state["version"], state["host_fingerprint"],
                                  state["component_protocol"]]), encoding="utf-8")
"""
    result = work / "handshake.json"
    subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            "-c",
            program,
            str(candidate),
            str(work / "profile"),
            str(result),
        ],
        check=True,
    )
    converter = runpy.run_path(
        str(desktop / "scripts/pack-tauri/generate_update_manifest.py"),
    )
    expected = [core, converter["to_semver"](version), fingerprint, 2]
    if json.loads(result.read_bytes()) != expected:
        raise ValueError(
            "backend discovery handshake differs from the published host contract",
        )


def local_object(root, url):
    path = (root / urlsplit(url).path.lstrip("/")).resolve()
    path.relative_to(root.resolve())
    return path


def read_snapshot(updater, cache, pointer_path, manifest_path, pointer_url):
    from qwenpaw.components.client import ComponentClient

    pointer = json.loads(pointer_path.read_bytes())
    manifest_url = pointer["manifest_url"]
    # The new pointer has not been promoted. Serve the exact staged bytes at
    # their final URLs so the old client exercises its normal HTTPS interface.
    objects = {
        pointer_url: pointer_path,
        manifest_url: manifest_path,
        manifest_url + ".sig": Path(str(manifest_path) + ".sig"),
    }

    def serve(request):
        path = objects.get(str(request.url))
        return (
            httpx.Response(200, content=path.read_bytes())
            if path
            else httpx.Response(404)
        )

    with httpx.Client(transport=httpx.MockTransport(serve)) as transport:
        client = ComponentClient(updater, cache, client=transport)
        return client.fetch_manifest(pointer_url)


def restore_baseline(
    options,
    baseline,
    component,
    installed,
    work,
    pointer_url,
    core,
):
    from qwenpaw.components.client import ComponentClient
    from qwenpaw.components.update import ComponentUpdater

    old_client = ComponentUpdater(**options)
    before = read_snapshot(
        old_client,
        work / "cache-old",
        baseline / "before.json",
        baseline / "manifest.json",
        pointer_url,
    )
    old_entry = before["components"][component]
    plan = old_client.plan(before, component, None)
    if plan is None or plan.artifact_kind != "full":
        raise ValueError("installed client cannot restore the signed baseline")
    downloader = ComponentClient(
        old_client,
        work / "download",
        default_allowed_host=urlsplit(pointer_url).hostname,
    )
    try:
        archive = downloader.download_artifact(
            plan.artifact_url,
            sha256=plan.artifact_sha256,
            size=old_entry["full"]["size"],
            name="baseline.zip",
        )
    finally:
        downloader.close()
    if component == "backend" and Version(old_entry["version"]) > Version(
        core,
    ):
        # The previous standalone update lives in active.json. Treating it as
        # the bundled desktop would trigger the old client's downgrade guard.
        options["bundled_directory_records"] = {
            component: (core, work / "resources" / "backend"),
        }
        restored = ComponentUpdater(**options)
        before = read_snapshot(
            restored,
            work / "cache-old",
            baseline / "before.json",
            baseline / "manifest.json",
            pointer_url,
        )
        restored.apply_full(
            plan,
            archive,
            installed,
            expected_files=old_entry["files"],
        )
    else:
        old_client.prepare_full(
            plan,
            archive,
            installed,
            expected_files=old_entry["files"],
        )
    if component == "backend" and "bundled_directory_records" not in options:
        options["bundled_directory_records"] = {
            component: (old_entry["version"], installed),
        }
    updater = ComponentUpdater(**options)
    return updater, before


def verify_selected_change(before, after, component):
    old_others = dict(before["components"])
    new_others = dict(after["components"])
    old_others.pop(component)
    entry = new_others.pop(component)
    if old_others != new_others:
        raise ValueError("component release changed an unselected component")
    for field in (set(before) | set(after)) - {"components", "generated_at"}:
        if before.get(field) != after.get(field):
            raise ValueError(
                f"component release changed desktop field {field}",
            )
    return entry, len(new_others)


def verify_full_recovery(updater, after, component, release, entry, work):
    # Check the full fallback even when this installed version can use a delta.
    full = updater.plan(after, component, None)
    if full is None or full.artifact_kind != "full":
        raise ValueError("installed client cannot plan full recovery")
    archive = local_object(release, full.artifact_url)
    if archive.stat().st_size != entry["full"]["size"]:
        raise ValueError("candidate archive size differs from signed manifest")
    updater.prepare_full(
        full,
        archive,
        work / "full-recovery",
        expected_files=entry["files"],
    )
    return archive


def verify_upgrade(desktop, release, work, component, target, base_url):
    desktop = desktop.resolve()
    sys.path.insert(0, str(desktop / "src"))
    fingerprint = published_host_fingerprint(desktop)
    os.environ.update(
        QWENPAW_WORKING_DIR=str(work),
        QWENPAW_TAURI_RESOURCE_DIR=str(work / "resources"),
        QWENPAW_COMPONENT_PROTOCOL="2",
        QWENPAW_HOST_FINGERPRINT=fingerprint,
    )
    from qwenpaw.__version__ import __version__
    from qwenpaw.components.client import ComponentClient
    from qwenpaw.components.update import ComponentUpdater, detect_target
    from qwenpaw.distribution import COMPONENT_PUBLIC_KEY

    for client_type in (ComponentClient, ComponentUpdater):
        Path(inspect.getfile(client_type)).resolve().relative_to(
            desktop / "src",
        )
    if detect_target() != target:
        raise ValueError(
            f"native runner is {detect_target()}, expected {target}",
        )
    pointer_key = f"metadata/components/stable/{target}.current.json"
    pointer_url = f"{base_url.rstrip('/')}/{pointer_key}"
    baseline = release / "installed-client-baseline"
    new_pointer = release / pointer_key
    new_manifest = local_object(
        release,
        json.loads(new_pointer.read_bytes())["manifest_url"],
    )
    installed = work / "installed" / component
    installed.parent.mkdir()
    options = {
        "public_key_b64": COMPONENT_PUBLIC_KEY,
        "managed_components": {component},
        "directory_components": {component}
        if component == "backend"
        else set(),
        "core_version": __version__,
        "active_path": work / "active.json",
        "backup_root": work / "backups",
    }
    updater, before = restore_baseline(
        options,
        baseline,
        component,
        installed,
        work,
        pointer_url,
        __version__,
    )
    old_entry = before["components"][component]
    after = read_snapshot(
        updater,
        work / "cache-new",
        new_pointer,
        new_manifest,
        pointer_url,
    )
    entry, retained = verify_selected_change(before, after, component)
    plan = updater.plan(after, component, installed)
    if plan is None or (plan.from_version, plan.target_version) != (
        old_entry["version"],
        entry["version"],
    ):
        raise ValueError(
            "installed client did not plan the advertised upgrade",
        )
    archive = verify_full_recovery(
        updater,
        after,
        component,
        release,
        entry,
        work,
    )
    destination = (
        installed
        if component == "ugsci"
        else work / "managed" / component / plan.target_version
    )
    destination.parent.mkdir(parents=True, exist_ok=True)
    if component == "ugsci":
        user_file = (
            installed / "visualization/data" / "native-gate-user-record.txt"
        )
        user_file.parent.mkdir(parents=True, exist_ok=True)
        user_file.write_bytes(b"user import")
    if plan.artifact_kind == "delta":
        updater.apply_delta(
            plan,
            installed,
            local_object(release, plan.artifact_url),
            destination,
        )
    else:
        updater.apply_full(
            plan,
            archive,
            destination,
            expected_files=entry["files"],
            preserve_from=installed,
        )
    if component == "ugsci":
        plugin = json.loads((destination / "plugin.json").read_bytes())
        frontend = destination / plugin["entry"]["frontend"]
        if (
            not frontend.stat().st_size
            or not (frontend.parent / "viewer-runtime.js").stat().st_size
        ):
            raise ValueError(
                "updated UGSci frontend or viewer runtime is empty",
            )
        if user_file.read_bytes() != b"user import":
            raise ValueError("update lost the user's visualization import")
    else:
        verify_backend_handshake(
            desktop,
            destination,
            work,
            plan.target_version,
            __version__,
            fingerprint,
        )
    print(
        f"{target} {component} {plan.from_version} -> {plan.target_version} "
        f"({plan.artifact_kind}); verified full fallback and {retained} retained entries",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--desktop-source", type=Path, required=True)
    parser.add_argument("--release", type=Path, required=True)
    parser.add_argument(
        "--component",
        choices=["ugsci", "backend"],
        required=True,
    )
    parser.add_argument(
        "--target",
        choices=["windows-x86_64", "macos-aarch64"],
        required=True,
    )
    parser.add_argument("--base-url", required=True)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="ug-client-") as work:
        verify_upgrade(
            args.desktop_source,
            args.release,
            Path(work).resolve(),
            args.component,
            args.target,
            args.base_url,
        )


if __name__ == "__main__":
    main()
