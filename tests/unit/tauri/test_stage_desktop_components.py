# -*- coding: utf-8 -*-
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts" / "pack-tauri" / "stage_desktop_components.py"


def _load():
    spec = spec_from_file_location("stage_desktop_components", SCRIPT)
    assert spec and spec.loader
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_stages_every_active_layer_with_release_metadata(tmp_path):
    helper = _load()
    resources = tmp_path / "resources"
    binaries = resources / "binaries"
    backend = binaries / "app" / "backend" / "2.1.1b7"
    packages = binaries / "runtimes" / "python-packages" / "abcdef"
    backend.mkdir(parents=True)
    packages.mkdir(parents=True)
    (backend / "backend.py").write_text("ok", encoding="utf-8")
    (packages / "dependency.py").write_text("ok", encoding="utf-8")
    (packages / ".ugsci-component.json").write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "backendVersion": "2.1.1b7",
                "backendWheel": "qwenpaw-2.1.1b7.whl",
                "backendWheelSha256": "a" * 64,
                "dependencyVersion": "0+sha.lock",
                "desktopRequirementsSha256": "b" * 64,
            },
        ),
        encoding="utf-8",
    )
    (binaries / "state").mkdir()
    (binaries / "state" / "active.json").write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "components": {
                    "backend": {
                        "version": "2.1.1b7",
                        "path": "binaries/app/backend/2.1.1b7",
                        "kind": "python",
                    },
                    "python-packages": {
                        "version": "abcdef",
                        "path": "binaries/runtimes/python-packages/abcdef",
                    },
                },
            },
        ),
        encoding="utf-8",
    )

    staged = helper.stage(binaries, tmp_path / "staged", "2.1.1b7")

    assert {item["id"] for item in staged} == {"backend", "python-packages"}

    selected = tmp_path / "selected"
    (patch,) = helper.stage(
        binaries,
        selected,
        "2.1.1b7",
        only="backend",
        version="2.1.1b7.post1",
    )
    assert (selected / "backend/backend.py").read_text() == "ok"
    assert patch["version"] == "2.1.1b7.post1"
    assert not (selected / "python-packages").exists()
    descriptor = json.loads(
        (tmp_path / "staged/python-packages/component.json").read_text(),
    )
    assert descriptor["version"].startswith("0+sha.")
    assert descriptor["install_scope"] == "desktop-runtime"
    dependency_metadata = json.loads(
        (
            tmp_path / "staged/python-packages/.ugsci-component.json"
        ).read_text(),
    )
    assert dependency_metadata == {
        "schemaVersion": 2,
        "dependencyVersion": "0+sha.lock",
        "desktopRequirementsSha256": "b" * 64,
    }


def test_python_package_version_ignores_backend_build_metadata(tmp_path):
    helper = _load()

    def staged_version(root: Path, backend_version: str) -> str:
        binaries = root / "resources/binaries"
        packages = binaries / "runtimes/python-packages/lock-version"
        packages.mkdir(parents=True)
        (packages / "dependency.py").write_text("same", encoding="utf-8")
        (packages / ".ugsci-component.json").write_text(
            json.dumps(
                {
                    "schemaVersion": 1,
                    "backendVersion": backend_version,
                    "backendWheel": f"qwenpaw-{backend_version}.whl",
                    "backendWheelSha256": backend_version * 8,
                    "dependencyVersion": "0+sha.lock",
                    "desktopRequirementsSha256": "c" * 64,
                },
            ),
            encoding="utf-8",
        )
        (binaries / "state").mkdir()
        (binaries / "state/active.json").write_text(
            json.dumps(
                {
                    "schemaVersion": 1,
                    "components": {
                        "python-packages": {
                            "version": "0+sha.lock",
                            "path": (
                                "binaries/runtimes/python-packages/"
                                "lock-version"
                            ),
                        },
                    },
                },
            ),
            encoding="utf-8",
        )
        return helper.stage(
            binaries,
            root / "staged",
            backend_version,
        )[
            0
        ]["version"]

    assert staged_version(tmp_path / "one", "2.1.1b7") == staged_version(
        tmp_path / "two",
        "2.1.1b8",
    )


def test_rejects_active_path_escape(tmp_path):
    helper = _load()
    binaries = tmp_path / "resources" / "binaries"
    (binaries / "state").mkdir(parents=True)
    (binaries / "state/active.json").write_text(
        json.dumps(
            {
                "schemaVersion": 1,
                "components": {
                    "backend": {"version": "1", "path": "../outside"},
                },
            },
        ),
        encoding="utf-8",
    )

    try:
        helper.stage(binaries, tmp_path / "staged", "2.1.1b7")
    except ValueError as error:
        assert "unsafe active component path" in str(error)
    else:
        raise AssertionError("path traversal was accepted")


def _git(repo, *args):
    import subprocess

    subprocess.run(["git", "-C", str(repo), *args], check=True)


def _create_backend_repo(tmp_path):
    from component_host import HOST_INPUTS

    repo = tmp_path / "repo"
    repo.mkdir()
    _git(repo, "init")
    _git(repo, "config", "user.name", "Test")
    _git(repo, "config", "user.email", "test@example.invalid")
    _git(repo, "config", "core.autocrlf", "false")
    module = repo / "src/qwenpaw/sample.py"
    module.parent.mkdir(parents=True)
    module.write_bytes(b"answer = 1\n")
    (repo / "requirements-desktop.lock").write_bytes(b"lock\n")
    console = repo / "console"
    console.mkdir()
    (console / "package.json").write_text(
        json.dumps(
            {
                "name": "fixture",
                "version": "1.0.0",
                "scripts": {
                    "build:prod": "node build.cjs",
                    "build:tauri-bootstrap": (
                        "node -e \"require('fs').writeFileSync("
                        "'bootstrap.checked', 'ok')\""
                    ),
                },
            },
        ),
    )
    (console / "package-lock.json").write_text(
        json.dumps(
            {
                "name": "fixture",
                "version": "1.0.0",
                "lockfileVersion": 3,
                "packages": {"": {"name": "fixture", "version": "1.0.0"}},
            },
        ),
    )
    (console / "build.cjs").write_text(
        "const fs = require('fs');\n"
        "if (!fs.existsSync('bootstrap.checked')) "
        "throw Error('bootstrap check missing');\n"
        "fs.mkdirSync('dist/assets', {recursive: true});\n"
        "const page = '<script src=assets/new.js></script>';\n"
        "fs.writeFileSync('dist/index.html', page);\n"
        "fs.copyFileSync('message.js', 'dist/assets/new.js');\n",
    )
    (console / "message.js").write_text("const answer = 1;")
    definition = repo / "scripts/pack-tauri/component_host.py"
    definition.parent.mkdir(parents=True)
    definition.write_text(f"HOST_INPUTS = {HOST_INPUTS!r}\n")
    _git(repo, "add", ".")
    _git(repo, "commit", "-m", "desktop")
    desktop = tmp_path / "desktop"
    _git(repo, "worktree", "add", "--detach", str(desktop), "HEAD")
    return repo, desktop


def _create_bundled_backend(tmp_path, module):
    import hashlib
    import shutil
    from stage_desktop_components import describe_component

    backend = tmp_path / "selection/backend"
    (backend / "qwenpaw/tauri").mkdir(parents=True)
    (backend / "qwenpaw/sample.py").write_bytes(module.read_bytes())
    (backend / "qwenpaw/__init__.py").touch()
    (backend / "qwenpaw/__version__.py").write_bytes(
        b'__version__ = "2.3.1b3"\n',
    )
    shutil.copyfile(
        ROOT / "src/qwenpaw/tauri/backend_guard.py",
        backend / "qwenpaw/tauri/backend_guard.py",
    )
    (backend / "platform.launcher").write_bytes(b"original platform binary")
    (backend / "qwenpaw/console").mkdir()
    (backend / "qwenpaw/console/old.js").touch()
    info = backend / "qwenpaw-2.3.1b3.dist-info"
    info.mkdir()
    (info / "RECORD").write_text("qwenpaw/sample.py,,\n")
    (backend / ".ugsci-component.json").write_text(
        json.dumps(
            {
                "desktopRequirementsSha256": hashlib.sha256(
                    b"lock\n",
                ).hexdigest(),
            },
        ),
    )
    descriptor = describe_component(
        backend,
        "backend",
        {"path": "binaries/app/backend/base", "version": "2.3.1b3"},
        "2.3.1b3",
    )
    (backend / "component.json").write_text(json.dumps(descriptor))
    original = tmp_path / "bundled/backend"
    shutil.copytree(backend, original)
    return original


def _stage_published_backend(
    tmp_path,
    monkeypatch,
    repo,
    desktop,
    original,
    key,
):
    import sys
    from urllib.parse import urlparse

    import prepare_component_base
    from build_component_release import build_release
    from stage_backend_update import main as stage_backend_main

    old_release = tmp_path / "old-release"
    build_release(
        original.parent,
        old_release,
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="2.2.2b9",
        release_version="2.3.1b3",
        base_url="https://example.invalid",
        private_key_b64=key,
        release_id="base",
    )
    monkeypatch.setattr(
        prepare_component_base,
        "_get",
        lambda url: (
            old_release / urlparse(url).path.lstrip("/")
        ).read_bytes(),
    )
    staged = tmp_path / "staged"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "stage_backend_update",
            "--repo",
            str(repo),
            "--output",
            str(staged),
            "--desktop-source",
            str(desktop),
            "--version",
            "2.3.1b3.post1",
            "--target",
            "windows-x86_64",
            "--pointer-url",
            "https://example.invalid/metadata/components/stable/"
            "windows-x86_64.current.json",
        ],
    )
    stage_backend_main()
    backend = staged / "backend"
    return backend


def _install_verified_backend(tmp_path, backend, original, key, public):
    import pytest
    from build_component_release import build_release
    from qwenpaw.components.update import (
        ComponentUpdater,
        ComponentUpdateError,
    )

    signed = build_release(
        backend.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="2.2.2b9",
        release_version="2.3.1b3",
        base_url="https://example.invalid",
        private_key_b64=key,
    )
    updater = ComponentUpdater(
        public_key_b64=public,
        managed_components={"backend"},
        directory_components={"backend"},
        target="windows-x86_64",
        core_version="2.3.1b3",
        active_path=tmp_path / "active.json",
        bundled_directory_records={"backend": ("2.3.1b3", original)},
    )
    manifest = updater.load_manifest(signed, signed.with_suffix(".json.sig"))
    plan = updater.plan(manifest, "backend", original)
    assert plan and plan.target_version == "2.3.1b3.post1"
    destination = tmp_path / "managed/backend" / plan.target_version
    (artifact,) = (tmp_path / "release/artifacts").rglob("full.zip")
    expected = manifest["components"]["backend"]["files"]
    tampered = tmp_path / "bad.zip"
    tampered.write_bytes(artifact.read_bytes() + b"corrupted")
    with pytest.raises(ComponentUpdateError):
        updater.apply_full(
            plan,
            tampered,
            destination,
            expected_files=expected,
            preserve_from=original,
        )
    assert not destination.exists()
    updater.apply_full(
        plan,
        artifact,
        destination,
        expected_files=expected,
        preserve_from=original,
    )
    return destination


def _read_installed_handshake(destination, profile):
    import subprocess
    import sys

    script = """import sys
import json
from pathlib import Path

sys.path.insert(0, sys.argv[1])
from qwenpaw.sample import answer
from qwenpaw.tauri.backend_guard import BackendInstance

with BackendInstance(Path(sys.argv[2]), "shared") as instance:
    instance.publish(12345)
    record = json.loads((instance.directory / "runtime.json").read_bytes())
    print(answer, record["version"])
"""
    return subprocess.check_output(
        [
            sys.executable,
            "-I",
            "-B",
            "-c",
            script,
            str(destination),
            str(profile),
        ],
        text=True,
    ).strip()


def test_standalone_backend_updates_published_python_and_preserves_launcher(
    tmp_path,
    monkeypatch,
):
    import base64
    import csv
    import pytest
    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey,
    )

    monkeypatch.syspath_prepend(str(SCRIPT.parent))
    from stage_backend_update import stage_changes

    # This fixture only uses local repositories. Inherited command-line git
    # config is unrelated and Windows worker processes can drop empty values.
    monkeypatch.setenv("GIT_CONFIG_COUNT", "0")
    repo, desktop = _create_backend_repo(tmp_path)
    module = repo / "src/qwenpaw/sample.py"
    original = _create_bundled_backend(tmp_path, module)
    module.write_bytes(b"answer = 42\n")
    _git(repo, "commit", "-am", "fix")
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(private.private_bytes_raw()).decode()
    public = base64.b64encode(private.public_key().public_bytes_raw()).decode()
    monkeypatch.setenv("COMPONENT_SIGNING_PUBLIC_KEY", public)
    backend = _stage_published_backend(
        tmp_path,
        monkeypatch,
        repo,
        desktop,
        original,
        key,
    )
    info = backend / "qwenpaw-2.3.1b3.dist-info"
    assert (
        backend / "platform.launcher"
    ).read_bytes() == b"original platform binary"
    rows = dict(
        (r[0], r[1:])
        for r in csv.reader((info / "RECORD").read_text().splitlines())
    )
    assert rows["qwenpaw/sample.py"][1] == str(len(module.read_bytes()))

    destination = _install_verified_backend(
        tmp_path,
        backend,
        original,
        key,
        public,
    )
    assert _read_installed_handshake(destination, tmp_path / "profile") == (
        "42 2.3.1-beta.3+post.1"
    )
    assert (original / "qwenpaw/sample.py").read_bytes() == b"answer = 1\n"

    extra = module.with_name("additional.py")
    extra.write_bytes(b"value = 2\n")
    _git(repo, "add", ".")
    _git(repo, "commit", "-m", "second patch")
    stage_changes(repo, desktop, backend, "2.3.1b3.post2")
    assert (backend / "qwenpaw/sample.py").read_bytes() == module.read_bytes()
    assert (
        backend / "qwenpaw/additional.py"
    ).read_bytes() == extra.read_bytes()
    (repo / "console/message.js").write_text("const answer = 42;")
    _git(repo, "commit", "-am", "console-only patch")
    stage_changes(repo, desktop, backend, "2.3.1b3.post3")
    assert not (backend / "qwenpaw/console/old.js").exists()
    assert (
        backend / "qwenpaw/console/assets/new.js"
    ).read_text() == "const answer = 42;"
    (repo / "requirements-desktop.lock").write_bytes(b"changed lock")
    _git(repo, "commit", "-am", "dependency change")
    with pytest.raises(ValueError, match="dependency lock"):
        stage_changes(repo, desktop, backend, "2.3.1b3.post4")
