# -*- coding: utf-8 -*-
"""Exclude visualization fixtures and preserve user imports during updates."""

# pylint: disable=protected-access,redefined-outer-name

from __future__ import annotations

import importlib.util
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import time
import zipfile

import pytest

ROOT = Path(__file__).resolve().parents[3]
TOOLS = ROOT / "scripts" / "pack-tauri"


@pytest.mark.parametrize("winerror", [5, 32, 33])
def test_runtime_bundle_retries_windows_sharing_and_preserves_user_data(
    tmp_path,
    monkeypatch,
    winerror,
):
    from qwenpaw.plugins import bundled

    source = tmp_path / "renamed-source"
    manifest = _plugin(source)
    sample = source / "visualization/data/gullfaks.json"
    original_sample = sample.read_bytes()
    installed = tmp_path / "installed/ugsci"
    monkeypatch.setattr(bundled, "_is_development_environment", lambda: False)
    assert bundled._install_or_update_plugin(
        source,
        installed,
        "ugsci",
        manifest,
    )
    user_data = _write(
        installed,
        "visualization/data/imports/user.bin",
        b"user-owned",
    )
    manifest["version"] = "0.7.7"
    (source / "plugin.json").write_text(json.dumps(manifest), encoding="utf-8")
    real_replace = Path.replace
    attempts = []

    def temporarily_locked(path, target):
        if path.name == "plugin" and Path(target) == installed:
            attempts.append(path)
            if len(attempts) < 3:
                error = PermissionError("controlled Windows sharing violation")
                error.winerror = winerror
                raise error
        return real_replace(path, target)

    monkeypatch.setattr(Path, "replace", temporarily_locked)
    assert bundled._install_or_update_plugin(
        source,
        installed,
        "ugsci",
        manifest,
    )
    assert len(attempts) == 3
    assert json.loads((installed / "plugin.json").read_text())["version"] == (
        "0.7.7"
    )
    assert user_data.read_bytes() == b"user-owned"
    assert not (installed / "visualization/data/gullfaks.json").exists()
    assert sample.read_bytes() == original_sample
    assert bundled._has_bundle_complete_marker(installed)


sys.path.insert(0, str(TOOLS))


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


stage = _load("ugsci_data_staging", TOOLS / "stage_bundled_plugins.py")
market = _load(
    "ugsci_data_market_pack",
    ROOT / "scripts/pack/generate_plugin_metadata.py",
)
release = _load("ugsci_data_release", TOOLS / "build_component_release.py")
verify = _load("ugsci_data_verify", TOOLS / "verify_component_release.py")
desktop = _load("ugsci_data_desktop", TOOLS / "verify_frozen_plugins.py")
mirror = _load("ugsci_data_mirror", ROOT / "scripts/sync_ugsci_bundle.py")


def _write(root: Path, relative: str, data: bytes = b"test payload") -> Path:
    path = root / relative
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return path


def _plugin(root: Path) -> dict:
    manifest = json.loads(
        (ROOT / "plugins/bundle/ugsci/plugin.json").read_text(
            encoding="utf-8",
        ),
    )
    manifest["version"] = "0.7.6"
    _write(root, "plugin.json", json.dumps(manifest).encode())
    _write(root, "plugin.py", b"VALUE = 1\n")
    _write(root, "ui/dist/index.js", b"export {};\n")
    _write(root, "visualization/backend/api.py", b"VALUE = 1\n")
    for relative in (
        "gullfaks.json",
        "bin/manifest.json",
        "bin/example_positions.f32",
        "data/local-grid.EGRID",
        "cache/local-grid/manifest.json",
        "benchmarks/local-grid.json",
    ):
        _write(root, f"visualization/data/{relative}")
    return manifest


@pytest.mark.parametrize(
    "relative",
    ["plugins/bundle/ugsci", "src/qwenpaw/plugins_bundle/ugsci"],
)
def test_ugsci_manifests_exclude_entire_local_visualization_data(relative):
    manifest = json.loads((ROOT / relative / "plugin.json").read_text("utf-8"))
    assert "visualization/data" in manifest["pack_exclude"]
    assert "visualization/data" in manifest["component_update"]["preserve"]


def test_release_staging_and_market_zip_exclude_local_visualization_data(
    tmp_path,
):
    source = tmp_path / "repo/plugins/bundle/ugsci"
    manifest = _plugin(source)
    local_before = {
        path: path.read_bytes() for path in source.rglob("*") if path.is_file()
    }
    destination = tmp_path / "staged"
    assert stage.stage_bundled_plugins(tmp_path / "repo", destination) == [
        "ugsci",
    ]
    packaged = destination / "ugsci"
    assert not (packaged / "visualization/data").exists()
    assert (packaged / "visualization/backend/api.py").is_file()

    for name, writer in (
        ("market.zip", lambda p: market._zip_plugin(source, p, manifest)),
        ("component.zip", lambda p: release._full_zip(packaged, p)),
    ):
        output = tmp_path / name
        writer(output)
        with zipfile.ZipFile(output) as archive:
            assert archive.namelist()
            assert not any(
                "visualization/data/" in p for p in archive.namelist()
            )
            assert any(
                p.endswith("ui/dist/index.js") for p in archive.namelist()
            )
    assert all(
        path.read_bytes() == data for path, data in local_before.items()
    )


def test_market_pack_rejects_visualization_data_if_exclusion_is_removed(
    tmp_path,
):
    manifest = _plugin(tmp_path / "ugsci")
    manifest.pop("pack_exclude")
    with pytest.raises(ValueError, match="test data must not be published"):
        market._zip_plugin(tmp_path / "ugsci", tmp_path / "bad.zip", manifest)


@pytest.mark.parametrize("delta", [None, {"from": "0.7.5"}])
def test_signed_component_gate_rejects_visualization_test_payload(
    tmp_path,
    delta,
):
    output = tmp_path / "bad.zip"
    prefix = "files/" if delta else ""
    with zipfile.ZipFile(output, "w") as archive:
        archive.writestr(
            prefix + "visualization/data/bin/example.f32",
            b"sample",
        )
    with pytest.raises(ValueError, match="test data must not be published"):
        verify._verify_archive(output, "ugsci", {}, delta)


def test_delta_can_remove_previously_shipped_visualization_examples(tmp_path):
    from build_component_delta import write_delta
    from component_common import DEFAULT_PRESERVE_PATHS, file_inventory

    base = tmp_path / "base/ugsci"
    _plugin(base)
    target = tmp_path / "target/ugsci"
    for path in stage.iter_runtime_files(base):
        _write(target, path.relative_to(base).as_posix(), path.read_bytes())
    manifest = json.loads((target / "plugin.json").read_text())
    old_version = manifest["version"]
    manifest["version"] = "0.7.7"
    (target / "plugin.json").write_text(json.dumps(manifest), encoding="utf-8")
    output = tmp_path / "delta.zip"
    document = write_delta(base, target, output)
    assert any(p.startswith("visualization/data/") for p in document["delete"])
    entry = {
        "version": "0.7.7",
        "preserve": list(DEFAULT_PRESERVE_PATHS),
        "files": file_inventory(target),
    }
    verify._verify_archive(output, "ugsci", entry, {"from": old_version})


@pytest.mark.parametrize("archive", [False, True])
def test_desktop_publication_gate_rejects_visualization_test_data(
    tmp_path,
    archive,
):
    app = tmp_path / "UGSci.app"
    root = (
        app
        / "Contents/Resources/binaries/qwenpaw-backend"
        / "_internal/qwenpaw/plugins_bundle"
    )
    for plugin_id in desktop.CRITICAL_PLUGINS:
        plugin = root / plugin_id
        manifest = {"id": plugin_id, "entry": {"backend": "plugin.py"}}
        _write(plugin, "plugin.json", json.dumps(manifest).encode())
        _write(plugin, "plugin.py", b"VALUE = 1\n")
    _write(root / "ugsci", "visualization/data/example.json")
    with pytest.raises(ValueError, match="test data must not be published"):
        if archive:
            output = tmp_path / "desktop.zip"
            with zipfile.ZipFile(output, "w") as package:
                for path in app.rglob("*"):
                    if path.is_file():
                        package.write(
                            path,
                            path.relative_to(tmp_path).as_posix(),
                        )
            desktop.verify_archive(output)
        else:
            desktop.verify(root)


def test_mirror_keeps_visualization_samples_only_in_local_source(tmp_path):
    source, destination = tmp_path / "source", tmp_path / "mirror"
    _plugin(source)
    _plugin(destination)
    mirror.sync(source, destination)
    assert (source / "visualization/data/gullfaks.json").is_file()
    assert not (destination / "visualization/data").exists()
    assert (destination / "visualization/backend/api.py").is_file()
    assert not mirror.find_drift(source, destination)


def _build_distribution(project, output, method):
    return subprocess.run(
        [
            sys.executable,
            "-c",
            f"import sys; from setuptools.build_meta import {method}; "
            f"{method}(sys.argv[1])",
            str(output),
        ],
        cwd=project,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def _sdist_names(sdist):
    if sdist.suffix == ".zip":
        with zipfile.ZipFile(sdist) as archive:
            return archive.namelist()
    with tarfile.open(sdist) as archive:
        return archive.getnames()


def _stage_optional_plugins(project):
    resources = {
        "plugins/protocol/mcp": (
            "qwenpaw/plugins/bundled/optional/mcp",
            ("plugin.json", "plugin.py", "frontend/dist/index.js"),
        ),
        "plugins/provider/local-llamacpp": (
            "qwenpaw/plugins/bundled/provider/local-llamacpp",
            (
                "plugin.json",
                "plugin.py",
                "requirements.txt",
                "runtime-release.json",
            ),
        ),
        "plugins/transcription/local-whisper": (
            "qwenpaw/plugins/bundled/transcription/local-whisper",
            ("plugin.json", "plugin.py"),
        ),
    }
    for source in resources:
        shutil.copytree(
            ROOT / source,
            project / source,
            ignore=shutil.ignore_patterns("node_modules", "__pycache__"),
        )
    return resources


def _verify_optional_plugin_payloads(archive, resources):
    for source, (destination, entries) in resources.items():
        for entry in entries:
            payload = (ROOT / source / entry).read_bytes()
            assert payload
            assert archive.read(f"{destination}/{entry}") == payload


def _python_package_project(tmp_path):
    project = tmp_path / "project"
    project.mkdir()
    for name in ("pyproject.toml", "setup.py", "MANIFEST.in"):
        shutil.copy2(ROOT / name, project / name)
    # Build the real official channel resources introduced by the upstream
    # backend; the UGSci exclusion assertions still inspect actual archives.
    for name in (
        "scripts/pack/generate_plugin_metadata.py",
        "scripts/pack/validate_channel_contracts.py",
        "scripts/pack/channel-contract-requirements.txt",
        "src/qwenpaw/plugins/official_channel_catalog.py",
        "src/qwenpaw/bundled_plugin_policy.py",
    ):
        destination = project / name
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / name, destination)
    shutil.copytree(
        ROOT / "plugins/channel",
        project / "plugins/channel",
        ignore=shutil.ignore_patterns("__pycache__", "node_modules"),
    )
    resources = _stage_optional_plugins(project)
    _write(project, "README.md", b"Test release\n")
    _write(project, "src/qwenpaw/__init__.py", b"")
    _write(project, "src/qwenpaw/__version__.py", b'__version__ = "0.0.1"\n')
    _write(
        project,
        "packages/qwenpawmail-mcp/src/qwenpawmail_mcp/__init__.py",
        b"",
    )
    (project / "plugins/hub").mkdir(parents=True)
    _plugin(project / "src/qwenpaw/plugins_bundle/ugsci")
    _plugin(project / "plugins/bundle/ugsci")
    # Exercise the same manifest-filtered OpenUI staging as clean wheel jobs.
    openui = project / "plugins/bundle/qwenpaw-openui"
    manifest_bytes = (
        ROOT / "plugins/bundle/qwenpaw-openui/plugin.json"
    ).read_bytes()
    _write(openui, "plugin.json", manifest_bytes)
    _write(openui, "plugin.py", b"VALUE = 1\n")
    runtime = b"window.__OPENUI_RELEASE_RUNTIME__ = true;\n"
    prompt = b"OpenUI task layout prompt\n"
    _write(openui, "dist/index.js", runtime)
    _write(openui, "dist/system-prompt.txt", prompt)
    _write(openui, "frontend/test/local-only.ts", b"not a runtime file")
    for source in stage.iter_runtime_files(openui):
        target = (
            project
            / "src/qwenpaw/plugins_bundle/qwenpaw-openui"
            / source.relative_to(openui)
        )
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
    _write(
        project,
        "plugins/apps/application/plugin.json",
        json.dumps({"id": "application", "type": "app"}).encode(),
    )
    _write(
        project,
        "plugins/apps/application/private-source.py",
        b"VALUE = 1\n",
    )
    return project, runtime, prompt, resources


def test_python_wheel_and_sdist_exclude_visualization_test_data(tmp_path):
    project, runtime, prompt, resources = _python_package_project(tmp_path)
    pet = _write(
        project,
        "src/qwenpaw/plugins_bundle/qwenpaw-pet/plugin.json",
        json.dumps({"id": "qwenpaw-pet", "type": "general"}).encode(),
    )
    output = tmp_path / "artifacts"
    # Build backends own process-global setuptools state; isolate the two
    # formats exactly as a frontend such as `python -m build` does.
    for method in ("build_wheel", "build_sdist"):
        result = _build_distribution(project, output, method)
        assert result.returncode == 0, (result.stdout + result.stderr)[-6000:]
    with zipfile.ZipFile(next(output.glob("*.whl"))) as archive:
        names = archive.namelist()
        assert any(p.endswith("ugsci/ui/dist/index.js") for p in names)
        assert not any("ugsci/visualization/data/" in p for p in names)
        prefix = "qwenpaw/plugins_bundle/qwenpaw-openui/"
        _verify_optional_plugin_payloads(archive, resources)
        assert archive.read(prefix + "dist/index.js") == runtime
        assert archive.read(prefix + "dist/system-prompt.txt") == prompt
        assert not any("qwenpaw-openui/frontend/" in p for p in names)
        assert not any("plugins/apps/" in p for p in names)
        assert not any("qwenpaw-pet/" in p for p in names)
    sdist = next(path for path in output.iterdir() if path.suffix != ".whl")
    names = _sdist_names(sdist)
    assert not any("ugsci/visualization/data/" in p for p in names)
    assert any(p.endswith("qwenpaw-openui/dist/index.js") for p in names)
    for source, (_, entries) in resources.items():
        for entry in entries:
            assert any(p.endswith(f"/{source}/{entry}") for p in names)
    assert any(
        p.endswith("qwenpaw-openui/dist/system-prompt.txt") for p in names
    )
    assert not any("qwenpaw-openui/frontend/" in p for p in names)

    assert not any("plugins/apps/" in p for p in names)
    assert not any("qwenpaw-pet/" in p for p in names)
    assert pet.is_file()
    assert (project / "plugins/apps/application/private-source.py").is_file()


def test_python_distributions_reject_embedded_application_payloads(tmp_path):
    project, _, _, _ = _python_package_project(tmp_path)
    output = tmp_path / "rejected-artifacts"
    _write(
        project,
        "src/qwenpaw/plugins_bundle/application/plugin.json",
        json.dumps({"id": "application", "type": "app"}).encode(),
    )
    _write(
        project,
        "src/qwenpaw/plugins_bundle/application/plugin.py",
        b"VALUE = 1\n",
    )
    for method in ("build_wheel", "build_sdist"):
        result = _build_distribution(project, output, method)
        assert result.returncode != 0
        assert (
            "Applications require an independent release"
            in result.stdout + result.stderr
        )


def test_docker_context_excludes_both_visualization_fixture_trees():
    patterns = (
        (ROOT / ".dockerignore").read_text(encoding="utf-8").splitlines()
    )
    assert "plugins/bundle/ugsci/visualization/data" in patterns
    assert "src/qwenpaw/plugins_bundle/ugsci/visualization/data" in patterns


def test_docker_carries_console_brand_and_offline_mcp_assets():
    dockerfile = (ROOT / "deploy/Dockerfile").read_text(encoding="utf-8")
    assert "COPY console /app/console" in dockerfile
    assert (
        "COPY --from=console-builder /app/console/dist/ ./src/qwenpaw/console/"
        in dockerfile
    )
    assert "COPY plugins/protocol/mcp ./plugins/protocol/mcp" in dockerfile
    patterns = (
        (ROOT / ".dockerignore").read_text(encoding="utf-8").splitlines()
    )
    frontend = "plugins/protocol/mcp/frontend/dist"
    assert patterns.index("**/dist") < patterns.index("!" + frontend)
    assert patterns.index("**/dist") < patterns.index(f"!{frontend}/index.js")
    assert (ROOT / frontend / "index.js").stat().st_size > 0


# Verify the packaged import using one isolated runtime and data fixture.
# pylint: disable-next=too-many-statements
def test_packaged_visualization_imports_user_data_without_shipped_examples(
    tmp_path,
    monkeypatch,
):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    import importlib
    from qwenpaw import constant

    # A packaged plugin overlays published simulation fields from WORKING_DIR
    # as well as its own data directory. Isolate that real runtime store before
    # loading the package so this release test never reads local user results.
    working_dir = tmp_path / "runtime"
    monkeypatch.setattr(constant, "WORKING_DIR", working_dir)

    source = ROOT / "plugins/bundle/ugsci"
    packaged = tmp_path / "ugsci"
    for path in stage.iter_runtime_files(source):
        _write(
            packaged,
            path.relative_to(source).as_posix(),
            path.read_bytes(),
        )
    visual = packaged / "visualization"
    assert not (visual / "data").exists()
    name = "ugsci_release_empty_visualization"
    spec = importlib.util.spec_from_file_location(
        name,
        visual / "__init__.py",
        submodule_search_locations=[str(visual)],
    )
    assert spec and spec.loader
    package = importlib.util.module_from_spec(spec)
    monkeypatch.setitem(sys.modules, name, package)
    spec.loader.exec_module(package)
    provider = importlib.import_module(f"{name}.provider")
    simulation = importlib.import_module(f"{name}.backend.simulation")
    assert (
        simulation.runtime_directory()
        == working_dir / "ugsci" / "visualization"
    )
    manager = importlib.import_module(f"{name}.backend.jobs.manager")
    monkeypatch.setattr(manager, "_job_store", lambda: None)
    app = FastAPI()
    from qwenpaw.config import utils as config_utils

    monkeypatch.setattr(
        config_utils,
        "get_plugins_dir",
        lambda: packaged.parent,
    )
    old_file = _write(visual, "data/imports/old.bin", b"previous user data")
    app.include_router(
        provider.build_visualization_router(),
        prefix="/visualization",
    )
    durable = working_dir / "ugsci/visualization/user-imports/data"
    assert (durable / "imports/old.bin").read_bytes() == old_file.read_bytes()
    # Simulate replacing the installed plugin directory on a legacy host.
    old_file.unlink()
    assert provider._user_import_root() / "data" == durable
    assert (durable / "imports/old.bin").read_bytes() == b"previous user data"
    fixture = ROOT / "tests/unit/plugins/ugsci/fixtures/minimal_valid.las"
    with TestClient(app) as client:
        assert client.get("/visualization/health").status_code == 200
        assert client.get("/visualization/manifest").json()["datasets"] == []
        response = client.post(
            "/visualization/imports?name=user-log",
            files={
                "file": (
                    "user-log.las",
                    fixture.read_bytes(),
                    "application/octet-stream",
                ),
            },
        )
        assert response.status_code == 202
        job_id = response.json()["job_id"]
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            job = client.get(f"/visualization/imports/{job_id}").json()
            if job["status"] in {"completed", "failed", "cancelled"}:
                break
            time.sleep(0.02)
        assert job["status"] == "completed", job
        datasets = client.get("/visualization/manifest").json()["datasets"]
        assert len(datasets) == 1
        assert datasets[0]["source"] == "las"
        assert "Test Well 001" in datasets[0]["name"]
    manager._executor.shutdown(wait=True)


@pytest.mark.parametrize("route", ["bundled", "signed_full"])
def test_updates_preserve_user_imports_without_shipping_visualization_data(
    tmp_path,
    route,
):
    import base64
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey,
    )
    from qwenpaw.components.update import (
        ComponentUpdater,
        ComponentUpdateError,
    )
    from qwenpaw.plugins.bundled import _install_or_update_plugin

    installed = tmp_path / "installed/ugsci"
    _plugin(installed)
    from qwenpaw.utils.windows_paths import io_path

    relative = "visualization/data/user-import/unique-grid.bin"
    if route == "signed_full":
        relative = "visualization/data/" + "layer-" * 21 + "/unique-grid.bin"
    user_file = _write(
        Path(io_path(installed)),
        relative,
        b"user-owned grid",
    )
    source = tmp_path / "repo/plugins/bundle/ugsci"
    manifest = _plugin(source)
    manifest["version"] = "0.7.7"
    (source / "plugin.json").write_text(json.dumps(manifest), encoding="utf-8")
    staging = tmp_path / "staging"
    stage.stage_bundled_plugins(tmp_path / "repo", staging)
    packaged = staging / "ugsci"
    assert not (packaged / "visualization/data").exists()
    if route == "bundled":
        assert _install_or_update_plugin(
            packaged,
            installed,
            "ugsci",
            manifest,
        )
    else:
        private = Ed25519PrivateKey.generate()
        public = base64.b64encode(
            private.public_key().public_bytes(
                serialization.Encoding.Raw,
                serialization.PublicFormat.Raw,
            ),
        ).decode()
        raw = base64.b64encode(
            private.private_bytes(
                serialization.Encoding.Raw,
                serialization.PrivateFormat.Raw,
                serialization.NoEncryption(),
            ),
        ).decode()
        output = tmp_path / "release"
        minimum = json.loads(
            (TOOLS / "component_compatibility.json").read_text(),
        )["core_min_version"]
        path = release.build_release(
            staging,
            output,
            product="qwenpaw",
            channel="stable",
            target="windows-x86_64",
            core_min_version=minimum,
            protocol_version=2,
            release_version="2.2.2b9",
            release_id="test",
            base_url="https://example.test",
            private_key_b64=raw,
        )
        verify.verify_release(
            output,
            path,
            target="windows-x86_64",
            base_url="https://example.test",
            public_key=public,
        )
        updater = ComponentUpdater(
            public_key_b64=public,
            managed_components={"ugsci"},
            target="windows-x86_64",
            core_version="2.2.2b9",
            # Force the restored data path beyond the legacy Windows limit
            # even when pytest uses a short base directory.
            backup_root=tmp_path / ("backup-" + "x" * 175),
        )
        document = updater.load_manifest(path, path.with_suffix(".json.sig"))
        entry = document["components"]["ugsci"]
        assert not any(
            p.startswith("visualization/data/") for p in entry["files"]
        )
        old = ComponentUpdater(
            public_key_b64=public,
            managed_components={"ugsci"},
            target="windows-x86_64",
            core_version="2.2.2b8",
        )
        with pytest.raises(ComponentUpdateError, match="core|minimum"):
            old.load_manifest(path, path.with_suffix(".json.sig"))
        plan = updater.plan(document, "ugsci", installed)
        assert plan is not None
        archive = output / entry["full"]["url"].removeprefix(
            "https://example.test/",
        )
        updater.apply_full(
            plan,
            archive,
            installed,
            expected_files=entry["files"],
            preserve_from=installed,
        )
    assert user_file.read_bytes() == b"user-owned grid"
    assert (
        json.loads((installed / "plugin.json").read_text())["version"]
        == "0.7.7"
    )


@pytest.mark.parametrize("development", [False, True])
def test_runtime_bundle_install_excludes_samples_and_keeps_user_imports(
    tmp_path,
    monkeypatch,
    development,
):
    from qwenpaw.plugins import bundled

    # Identity comes from the manifest, including when the source is renamed.
    source = tmp_path / "renamed-source"
    manifest = _plugin(source)
    local_sample = source / "visualization/data/gullfaks.json"
    original_sample = local_sample.read_bytes()
    installed = tmp_path / "installed/ugsci"
    monkeypatch.setattr(
        bundled,
        "_is_development_environment",
        lambda: development,
    )
    assert bundled._install_or_update_plugin(
        source,
        installed,
        "ugsci",
        manifest,
    )
    assert not (installed / "visualization/data").exists()
    assert bundled._has_bundle_complete_marker(installed)
    assert not bundled._install_or_update_plugin(
        source,
        installed,
        "ugsci",
        manifest,
    )
    user_import = _write(
        installed,
        "visualization/data/imports/unique.bin",
        b"user import",
    )
    # A local example must never overwrite even an identically named user file.
    user_collision = _write(
        installed,
        "visualization/data/gullfaks.json",
        b"user dataset",
    )
    local_only = _write(
        source,
        "visualization/data/new-example.bin",
        b"local example",
    )
    assert not bundled._install_or_update_plugin(
        source,
        installed,
        "ugsci",
        manifest,
    )
    (source / "plugin.py").write_bytes(b"VALUE = 2\n")
    if not development:
        manifest["version"] = "0.7.7"
        (source / "plugin.json").write_text(json.dumps(manifest), "utf8")
    assert bundled._install_or_update_plugin(
        source,
        installed,
        "ugsci",
        manifest,
    )
    assert (installed / "plugin.py").read_bytes() == b"VALUE = 2\n"
    assert user_import.read_bytes() == b"user import"
    assert user_collision.read_bytes() == b"user dataset"
    assert not (installed / "visualization/data/new-example.bin").exists()
    assert bundled._has_bundle_complete_marker(installed)
    assert local_sample.read_bytes() == original_sample
    assert local_only.read_bytes() == b"local example"


def _legacy_bundle_hash(source, manifest, bundled):
    """Keep the original rglob/hash stream as a compatibility oracle."""
    digest = hashlib.md5()
    digest.update(
        json.dumps(manifest, sort_keys=True, ensure_ascii=False).encode(),
    )
    files = []
    for path in source.rglob("*"):
        if not path.is_file():
            continue
        relative = path.relative_to(source)
        if any(p in bundled._HASH_EXCLUDED_NAMES for p in relative.parts[:-1]):
            continue
        if path.name in bundled._HASH_EXCLUDED_NAMES:
            continue
        if path.suffix in bundled._HASH_EXCLUDED_SUFFIXES:
            continue
        files.append(path)
    for path in sorted(files):
        digest.update(path.relative_to(source).as_posix().encode())
        digest.update(path.read_bytes())
    return digest.hexdigest()


@pytest.mark.parametrize("plugin_id", ["ugsci", "ordinary-plugin"])
def test_runtime_hash_matches_legacy_without_entering_excluded_trees(
    tmp_path,
    monkeypatch,
    plugin_id,
):
    from qwenpaw.plugins import bundled

    source = tmp_path / "source"
    manifest = _plugin(source)
    manifest["id"] = plugin_id
    (source / "plugin.json").write_text(json.dumps(manifest), "utf8")
    for relative in (
        "ui/node_modules/package/nested/file.js",
        "nested/__pycache__/module.pyc",
        "nested/data/local.bin",
        ".git/objects/blob",
        "nested/runtime.py",
        "nested/runtime.js.map",
        "nested/stray.pyc",
        "nested/目录/runtime.txt",
    ):
        _write(source, relative)
    expected = _legacy_bundle_hash(source, manifest, bundled)
    original_scandir = os.scandir
    scanned = []

    def observe_scandir(directory):
        path = Path(directory)
        if path.is_relative_to(source):
            relative = path.relative_to(source)
            scanned.append(relative.as_posix())
            assert not any(
                part in bundled._HASH_EXCLUDED_NAMES for part in relative.parts
            ), f"Entered excluded tree: {relative}"
        return original_scandir(directory)

    monkeypatch.setattr(os, "scandir", observe_scandir)
    assert bundled._compute_bundle_hash(source, manifest) == expected
    assert "nested" in scanned and "visualization" in scanned
    _write(source, "visualization/data/another-local.bin", b"changed sample")
    assert bundled._compute_bundle_hash(source, manifest) == expected
    (source / "nested/runtime.py").write_bytes(b"changed runtime code")
    assert bundled._compute_bundle_hash(source, manifest) != expected
    assert not any(
        name.startswith("visualization/data/")
        for name in bundled._bundle_runtime_files(source)
    )


@pytest.mark.parametrize("plugin_id", ["ugsci", "ordinary-plugin"])
def test_runtime_copy_uses_manifest_identity_and_ignores_pack_exclude(
    tmp_path,
    plugin_id,
):
    from qwenpaw.plugins import bundled

    source = tmp_path / ("renamed" if plugin_id == "ugsci" else "ugsci")
    manifest = _plugin(source)
    manifest["id"] = plugin_id
    manifest["pack_exclude"] = ["plugin.py", "visualization/data"]
    (source / "plugin.json").write_text(json.dumps(manifest), "utf8")
    installed = tmp_path / "installed"
    bundled._copy_bundle(source, installed)
    assert (installed / "plugin.py").read_bytes() == b"VALUE = 1\n"
    assert (source / "visualization/data/gullfaks.json").is_file()
    assert (installed / "visualization/data").exists() is (
        plugin_id != "ugsci"
    )
