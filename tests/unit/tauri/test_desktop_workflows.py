# -*- coding: utf-8 -*-
"""Regression tests for desktop packaging workflows."""

import importlib
import io
import json
import os
from pathlib import Path
import re
import runpy
import shutil
import subprocess
import sys
import tomllib
from tarfile import TarInfo, open as open_tar

from packaging.specifiers import SpecifierSet
from packaging.version import Version
import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[3]

RELEASE_HELPERS = (
    "scripts/pack/download_desktop_artifacts.sh",
    "scripts/pack/verify_github_release_assets.sh",
    "scripts/pack/oss_copy_with_readback.sh",
    "scripts/pack/generate_oss_metadata.py",
    "scripts/pack-tauri/generate_update_manifest.py",
)


def test_windows_build_creates_portable_package_once_and_keeps_signing() -> (
    None
):
    build = (
        REPO_ROOT / "scripts/pack-tauri/build_win_pyinstaller.ps1"
    ).read_text(encoding="utf-8")
    # Layered builds always take the no-NSIS branch. Building there and again
    # in the common path doubled full-tree copies, compression and CRC reads.
    assert (
        build.count(
            '"scripts\\pack-tauri\\create_windows_portable_installer.ps1"',
        )
        == 1
    )
    assert build.count('"scripts\\pack-tauri\\copy_windows_tree.py"') == 1
    assert build.count("pnpm exec tauri signer sign $ZipPath") == 1
    assert build.index("foreach ($staleArtifact") < build.index(
        '"scripts\\pack-tauri\\create_windows_portable_installer.ps1"',
    )
    assert 'Test-Path -LiteralPath "$ZipPath.sig" -PathType Leaf' in build
    assert 'throw "Portable Windows updater ZIP signature is missing"' in build
    assert "build_windows_migration_bridge.ps1" in build
    portable = (
        REPO_ROOT / "scripts/pack-tauri/create_windows_portable_installer.ps1"
    ).read_text(encoding="utf-8")
    assert (
        portable.index("sign_windows_artifacts.ps1")
        < portable.index("Copy-Item -LiteralPath $setupExe")
        < portable.index("prepare_windows_portable_tree.py")
    )
    workflow = _load_workflow("desktop-build.yml")
    steps = workflow["jobs"]["build-tauri-windows"]["steps"]
    stage = next(
        step["run"]
        for step in steps
        if "build_windows_single_file.py" in step.get("run", "")
    )
    assert "sign_windows_artifacts.ps1 -VerifyOnly" in stage
    assert "Signed Setup payload verification failed" in stage
    assert "payload/UGSci.exe" in stage and "payload/Uninstall.exe" in stage
    assert any("DeleteKey" in step.get("run", "") for step in steps)
    uninstall = next(
        step for step in steps if "QuietUninstallString" in step.get("run", "")
    )
    assert "github-hosted" in uninstall["if"]
    assert "Start-Process -FilePath $launcher" in uninstall["run"]
    assert "Test-Path -LiteralPath $path" in uninstall["run"]


def test_linux_deb_dependencies_stay_frozen_for_in_app_updates():
    """In-app updates cannot install a dependency the old package lacked."""
    config = json.loads(
        (REPO_ROOT / "console/src-tauri/tauri.conf.json").read_text(
            encoding="utf-8",
        ),
    )
    assert config["bundle"]["linux"]["deb"]["depends"] == [
        "libwebkit2gtk-4.1-0",
        "libgtk-3-0t64 | libgtk-3-0",
        "libayatana-appindicator3-1",
        "pkexec",
    ], "updates install with `pkexec dpkg -i`, which resolves no dependencies"


def test_linux_appstream_catalog_lets_app_center_remove_the_deb():
    """App Center lists a deb for removal only through a catalog entry."""
    tauri = REPO_ROOT / "console/src-tauri"
    config = json.loads((tauri / "tauri.conf.json").read_text("utf-8"))
    files = config["bundle"]["linux"]["deb"]["files"]
    catalog = tauri / files["/var/lib/swcatalog/yaml/qwenpaw-desktop.yml"]
    # App Center splits DEP-11 on bare "---" lines, and one document it
    # cannot read stops it loading every catalog on the system.
    header, component = [
        document
        for document in (
            yaml.safe_load(text)
            for text in re.split(r"(?m)^---$", catalog.read_text("utf-8"))
        )
        if document is not None
    ]
    assert header["File"] == "DEP-11"
    assert header["Version"] and isinstance(header["Origin"], str)
    assert component["Type"] == "desktop-application"
    assert component["ID"] == config["identifier"]
    script = REPO_ROOT / "scripts/pack-tauri/build_linux_pyinstaller.sh"
    assert component["Package"] == "qwenpaw-desktop"
    assert '("Package", "qwenpaw-desktop")' in script.read_text("utf-8")
    assert component["Name"] == {"C": config["productName"]}
    assert isinstance(component["Summary"]["C"], str)
    assert component["Icon"] == {"stock": "qwenpaw-desktop"}
    # Tauri names the desktop entry after productName.
    assert component["Launchable"] == {
        "desktop-id": [config["productName"] + ".desktop"],
    }


@pytest.mark.skipif(sys.platform != "linux", reason="Linux packaging script")
@pytest.mark.parametrize(
    ("status", "version", "expected"),
    [
        (37, "2.3.1b1", None),
        (0, "2.3.1", "2.3.1"),
        (0, "2.3.1.dev0", "2.3.1~~dev.0"),
        (0, "2.3.1a1", "2.3.1~alpha.1"),
        (0, "2.3.1b1.dev0", "2.3.1~beta.1~dev.0"),
        (0, "2.3.1b1", "2.3.1~beta.1"),
        (0, "2.3.1rc1", "2.3.1~rc.1"),
        (0, "2.3.1.post0", "2.3.1+post.0"),
        (0, "2.3.1.post1.dev0", "2.3.1+post.1~dev.0"),
        (0, "2.3.1b1.post1.dev0", "2.3.1~beta.1+post.1~dev.0"),
    ],
)
def test_linux_packaging(tmp_path, status, version, expected):
    """Publish only successful bundles, with correctly ordered deb metadata."""
    script = tmp_path / "scripts/pack-tauri/build_linux_pyinstaller.sh"
    script.parent.mkdir(parents=True)
    shutil.copyfile(REPO_ROOT / script.relative_to(tmp_path), script)
    version_file = tmp_path / "src/qwenpaw/__version__.py"
    version_file.parent.mkdir(parents=True)
    version_file.write_text(f'__version__ = "{version}"\n')
    bundle = tmp_path / "console/src-tauri/target/release/bundle"
    bundle.mkdir(parents=True)
    fixture = tmp_path / "fixture"
    fixture.mkdir()
    (fixture / "debian-binary").write_text("2.0\n")
    control = (
        "Package: qwen-paw-desktop\nVersion: 2.3.1-beta.1\n"
        "Architecture: amd64\nMaintainer: Test <test@example.com>\n"
        "Description: Packaging regression fixture\n"
    )
    for archive, entries in {
        "control.tar.gz": {
            "control": (control.encode(), 0o644),
            "postinst": (b"#!/bin/sh\nexit 0\n", 0o755),
        },
        "data.tar.gz": {
            "usr/bin/qwenpaw-desktop": (b"original application\n", 0o755),
        },
    }.items():
        with open_tar(fixture / archive, "w:gz") as tar:
            for name, (data, mode) in entries.items():
                info = TarInfo(name)
                info.size, info.mode = len(data), mode
                tar.addfile(info, io.BytesIO(data))
    subprocess.run(
        [
            "ar",
            "rc",
            "test.deb",
            "debian-binary",
            "control.tar.gz",
            "data.tar.gz",
        ],
        cwd=fixture,
        check=True,
    )
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    for name in ("node", "rustc", "cargo", "pkg-config"):
        tool = bin_dir / name
        # Record calls: the script runs every tool from the repository root.
        tool.write_text(f'#!/bin/sh\necho "$*" >> {name}-calls\n')
        tool.chmod(0o755)
    npm = bin_dir / "npm"
    npm.write_text(
        "#!/bin/sh\n"
        'mkdir -p "$BUNDLE/deb"\n'
        'cp "$FIXTURE/test.deb" "$BUNDLE/deb/test.deb"\n'
        'exit "$BUNDLER_STATUS"\n',
    )
    npm.chmod(0o755)
    result = subprocess.run(
        ["bash", str(script)],
        cwd=tmp_path,
        env={
            **os.environ,
            "PATH": str(bin_dir) + os.pathsep + os.environ["PATH"],
            "QWENPAW_SKIP_BACKEND_BUILD": "1",
            "BUNDLE": str(bundle),
            "FIXTURE": str(fixture),
            "BUNDLER_STATUS": str(status),
        },
        capture_output=True,
        text=True,
        timeout=10,
        check=False,
    )
    assert result.returncode == status, result.stdout + result.stderr
    # The override is gitignored, so a retry must not reuse a stale version.
    assert "sync_tauri_version.mjs" in (tmp_path / "node-calls").read_text()
    outputs = list((tmp_path / "dist").glob("*"))
    assert len(outputs) == (1 if status == 0 else 0)
    if status == 0:
        package = outputs[0]
        assert package.name.startswith(f"QwenPaw-Tauri-{version}-linux-")
        assert (
            subprocess.check_output(
                ["ar", "p", str(package), "data.tar.gz"],
            )
            == (fixture / "data.tar.gz").read_bytes()
        )
        metadata = subprocess.check_output(
            ["ar", "p", str(package), "control.tar.gz"],
        )
        with open_tar(fileobj=io.BytesIO(metadata), mode="r:gz") as tar:
            members = {m.name.removeprefix("./"): m for m in tar.getmembers()}
            assert tar.extractfile(members["control"]).read().decode() == (
                control.replace(
                    "Package: qwen-paw-desktop",
                    "Package: qwenpaw-desktop",
                ).replace(
                    "Version: 2.3.1-beta.1",
                    f"Version: {expected}",
                )
            )
            assert members["postinst"].mode == 0o755
            assert tar.extractfile(members["postinst"]).read() == (
                b"#!/bin/sh\nexit 0\n"
            )


@pytest.mark.parametrize(
    ("rendered", "close_hangs", "flaky"),
    [
        (True, False, False),
        (True, False, True),
        (False, False, False),
        (False, True, False),
    ],
)
def test_linux_native_window_required_before_web_checks(
    tmp_path,
    monkeypatch,
    rendered,
    close_hangs,
    flaky,
):
    """Verify the native UI itself opens successfully."""
    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/verify"))
    verifier = importlib.import_module("verify_tauri_linux")
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("RUNNER_TEMP", str(tmp_path))
    monkeypatch.setattr(verifier.Path, "home", lambda: tmp_path)
    clock = [0.0]
    monkeypatch.setattr(verifier.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(
        verifier.time,
        "sleep",
        lambda seconds: clock.__setitem__(0, clock[0] + seconds),
    )
    monkeypatch.setattr(sys, "argv", ["verify_tauri_linux.py"])
    calls = []
    browser_env = {}

    def http(method, url, body, _timeout):
        calls.append((method, url))
        if method == "DELETE" and close_hangs:
            # urllib raises socket timeouts unwrapped, not as RuntimeError.
            raise TimeoutError("timed out")
        if url.endswith("/session"):
            assert (
                body["capabilities"]["alwaysMatch"][
                    "webkitgtk:browserOptions"
                ]["binary"]
                == "/usr/bin/qwenpaw-desktop"
            )
            value = {"sessionId": "native"}
        elif url.endswith("/execute/async"):
            if flaky and calls.count((method, url)) == 1:
                # A slow first launch can time out one WebDriver script.
                raise RuntimeError("HTTP 500: script timeout")
            value = 8088 if rendered else None
        elif url.endswith("/screenshot"):
            value = "cG5n"
        else:
            value = {}
        return json.dumps({"value": value})

    class Driver:
        def __init__(self, _command, *, env, stdout, stderr):
            browser_env.update(env)
            assert not stdout.closed and not stderr.closed

        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return None

        def poll(self):
            return None

        def terminate(self):
            calls.append("terminated")

        def wait(self, *, timeout):
            assert timeout > 0
            return 0

    def web_checks(*args, **kwargs):
        calls.append("web checks")
        report_path = browser_env["QWENPAW_UI_VERIFY_REPORT_PATH"]
        nonce = browser_env["QWENPAW_UI_VERIFY_NONCE"]
        assert report_path == str(tmp_path / "qwenpaw-native-ui-report.json")
        assert re.fullmatch(r"[0-9a-f]{32}", nonce)
        assert kwargs["env"]["QWENPAW_UI_VERIFY_REPORT_PATH"] == report_path
        assert kwargs["env"]["QWENPAW_UI_VERIFY_NONCE"] == nonce
        return subprocess.CompletedProcess(args, 0)

    monkeypatch.setattr(verifier, "_http", http)
    monkeypatch.setattr(verifier.subprocess, "Popen", Driver)
    monkeypatch.setattr(verifier.subprocess, "run", web_checks)
    if rendered:
        assert verifier.main() == 0
        assert "web checks" in calls
        assert (tmp_path / "verify-screenshots/00-native-window.png").is_file()
    else:
        with pytest.raises(RuntimeError, match="did not render"):
            verifier.main()
        assert "web checks" not in calls
    assert ("DELETE", "http://127.0.0.1:9515/session/native") in calls
    assert calls[-1] == "terminated"


def _load_workflow(name: str) -> dict:
    return yaml.safe_load(
        (REPO_ROOT / ".github" / "workflows" / name).read_text(
            encoding="utf-8",
        ),
    )


@pytest.mark.parametrize("configured_root", [False, True])
def test_windows_failure_logs_include_shared_backend_diagnostics(
    tmp_path: Path,
    configured_root: bool,
) -> None:
    steps = _load_workflow("desktop-build.yml")["jobs"]["build-tauri-windows"][
        "steps"
    ]
    stage = next(
        step
        for step in steps
        if step.get("name") == "Stage desktop verify logs (Tauri Windows)"
    )
    upload = next(
        step
        for step in steps
        if step.get("name") == "Upload desktop verify logs (Tauri Windows)"
    )
    assert stage["if"] == upload["if"] == "failure()"
    script = stage["run"]
    for path in ("desktop.log", "runtime\\shared\\launcher.log"):
        assert f"(Join-Path $workingDir '{path}')" in script
    assert "$env:QWENPAW_WORKING_DIR" in script
    assert "Join-Path $env:USERPROFILE '.qwenpaw'" in script
    assert "${{ runner.temp }}/desktop-verify-logs" in upload["with"]["path"]
    assert steps.index(stage) < steps.index(upload)
    if os.name != "nt":
        return

    # Execute the actual workflow stage with backend and native logs on
    # separate input trees, as on the hosted Windows runner.
    runner = tmp_path / "runner"
    profile = tmp_path / "profile"
    working = tmp_path / "custom" if configured_root else profile / ".qwenpaw"
    inputs = {
        tmp_path / "temp/ugsci-desktop-bootstrap-1.log": "bootstrap",
        tmp_path / "temp/ugsci-desktop-uninstall-2.log": "uninstall",
        runner / "qwenpaw-desktop-stdout.log": "native stdout",
        runner / "qwenpaw-desktop-stderr.log": "native stderr",
        working / "desktop.log": "BM25 backend traceback",
        working / "runtime/shared/launcher.log": "shared launcher traceback",
    }
    for path, content in inputs.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
    for path in (tmp_path / "temp", tmp_path / "localappdata"):
        path.mkdir(exist_ok=True)
    environment = {**os.environ}
    environment.pop("QWENPAW_WORKING_DIR", None)
    environment.update(
        RUNNER_TEMP=str(runner),
        USERPROFILE=str(profile),
        TEMP=str(tmp_path / "temp"),
        LOCALAPPDATA=str(tmp_path / "localappdata"),
    )
    if configured_root:
        environment["QWENPAW_WORKING_DIR"] = str(working)
    destination = runner / "desktop-verify-logs"
    assert destination.resolve().is_relative_to(tmp_path.resolve())
    result = subprocess.run(
        ["powershell", "-NoProfile", "-NonInteractive", "-Command", script],
        env=environment,
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    for source, content in inputs.items():
        assert (destination / source.name).read_text("utf-8") == content
        assert source.read_text("utf-8") == content


@pytest.mark.parametrize(
    ("permission_id", "command"),
    [
        ("desktop-updater-check", "check_desktop_update"),
        ("desktop-updater-check", "check_cached_update"),
        ("desktop-updater-install", "download_desktop_update"),
        ("desktop-updater-install", "install_desktop_update"),
        ("desktop-updater-install", "install_downloaded_update"),
        ("desktop-updater-install", "confirm_desktop_update"),
        ("desktop-updater-install", "restart_for_component_updates"),
    ],
)
def test_desktop_update_commands_are_allowed_by_main_window_acl(
    permission_id: str,
    command: str,
) -> None:
    """Registered update commands also need an enabled frontend permission."""
    native = REPO_ROOT / "console/src-tauri"
    capability = json.loads(
        (native / "capabilities/default.json").read_text(encoding="utf-8"),
    )
    permissions = tomllib.loads(
        (native / "permissions/desktop-updater.toml").read_text(
            encoding="utf-8",
        ),
    )["permission"]
    permission = next(
        item for item in permissions if item["identifier"] == permission_id
    )

    assert "main" in capability["windows"]
    assert "http://127.0.0.1:*" in capability["remote"]["urls"]
    assert permission_id in capability["permissions"]
    assert command in permission["commands"]["allow"]
    assert command not in permission["commands"].get("deny", [])
    registration = (native / "src/lib.rs").read_text(encoding="utf-8")
    assert re.search(rf"\b{command},", registration)


def test_fork_desktop_build_uses_supported_python() -> None:
    """Both platform builders must bootstrap a project-supported Python."""
    project = tomllib.loads(
        (REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8"),
    )
    supported = SpecifierSet(project["project"]["requires-python"])
    workflow = _load_workflow("fork-verify-desktop.yml")

    for job_name in ("tauri-macos", "tauri-windows"):
        setup_python = next(
            step
            for step in workflow["jobs"][job_name]["steps"]
            if step.get("uses", "").startswith("actions/setup-python@")
        )
        version = Version(str(setup_python["with"]["python-version"]))
        assert version in supported, (
            f"{job_name} bootstraps unsupported Python {version}; "
            f"project requires {supported}"
        )


@pytest.mark.parametrize(
    ("workflow_name", "job_name"),
    [
        ("desktop-publish.yml", "upload-release"),
        ("desktop-publish.yml", "upload-oss"),
        ("desktop-promote.yml", "promote-oss"),
    ],
)
def test_publish_jobs_load_infrastructure_from_workflow_revision(
    workflow_name: str,
    job_name: str,
) -> None:
    """Old release targets must not provide the active workflow's helpers."""
    job = _load_workflow(workflow_name)["jobs"][job_name]
    steps = job["steps"]
    infrastructure_checkout = next(
        step
        for step in steps
        if step.get("name") == "Checkout release infrastructure"
    )

    assert infrastructure_checkout["uses"].startswith("actions/checkout@")
    assert infrastructure_checkout["with"] == {
        "ref": "${{ github.workflow_sha }}",
        "path": ".release-infra",
        "sparse-checkout": "scripts\nsrc/qwenpaw/security\n",
        "persist-credentials": False,
    }
    assert job["env"]["RELEASE_INFRA"] == (
        "${{ github.workspace }}/.release-infra"
    )

    target_checkout_index = next(
        index
        for index, step in enumerate(steps)
        if step.get("name") == "Checkout release target"
    )
    infrastructure_checkout_index = steps.index(infrastructure_checkout)
    assert target_checkout_index < infrastructure_checkout_index

    helper_lines = [
        line
        for step in steps
        for line in step.get("run", "").splitlines()
        if any(helper in line for helper in RELEASE_HELPERS)
    ]
    assert helper_lines
    assert all("$RELEASE_INFRA/" in line for line in helper_lines)


def test_download_helper_resolves_verifier_from_its_own_checkout() -> None:
    """The helper must still work when the product checkout has no scripts."""
    script = (
        REPO_ROOT / "scripts/pack/download_desktop_artifacts.sh"
    ).read_text(encoding="utf-8")

    assert 'script_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")"' in script
    assert 'python3 "$script_dir/verify_desktop_artifacts.py"' in script
    assert '--brand "$brand"' in script
    assert "run_id=${GITHUB_RUN_ID:-}" in script


@pytest.mark.skipif(
    sys.platform == "win32",
    reason="Desktop manifest upload steps run in Bash on Ubuntu",
)
@pytest.mark.parametrize(
    "repository",
    [
        "agentscope-ai/QwenPaw",
        "Adair-Shuai/QwenPaw",
    ],
)
@pytest.mark.parametrize(
    ("version", "expected"),
    [
        ("2.3.0", "2.3.0"),
        ("2.3.0.post1", "2.3.0+post.1"),
        ("2.3.0a1", None),
        ("2.3.0b2", None),
        ("2.3.0-beta.2", None),
        ("2.3.0rc1", None),
        ("2.3.0.dev1", None),
        ("2.3.0.post1.dev1", None),
        ("invalid", None),
    ],
)
def test_desktop_updater_manifest_only_publishes_stable_versions(
    tmp_path,
    repository,
    version,
    expected,
) -> None:
    """Execute the real upload step with a local substitute for OSS."""
    steps = _load_workflow("desktop-promote.yml")["jobs"]["promote-oss"][
        "steps"
    ]
    if repository == "Adair-Shuai/QwenPaw":
        expected = {
            "2.3.0a1": "2.3.0-alpha.1",
            "2.3.0b2": "2.3.0-beta.2",
            "2.3.0-beta.2": "2.3.0-beta.2",
            "2.3.0rc1": "2.3.0-rc.1",
            "2.3.0.dev1": "2.3.0-dev.1",
            "2.3.0.post1.dev1": "2.3.0-dev.1+post.1",
        }.get(version, expected)
    step = next(
        step
        for step in steps
        if step.get("name") == "Generate and upload OSS updater manifest"
    )
    script = (
        step["run"]
        .replace(
            "${{ steps.version.outputs.version }}",
            version,
        )
        .replace("${{ inputs.tag }}", "test-release")
    )

    infrastructure = tmp_path / "infra"
    helpers = infrastructure / "scripts/pack"
    helpers.mkdir(parents=True)
    (infrastructure / "scripts/pack-tauri").symlink_to(
        REPO_ROOT / "scripts/pack-tauri",
        target_is_directory=True,
    )
    (helpers / "oss_copy_with_readback.sh").write_text(
        'test "$2" = "oss://test-bucket/metadata/qwenpaw-tauri-latest.json"\n'
        'cp "$1" "$PUBLISHED_MANIFEST"\n',
        encoding="utf-8",
    )
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    gh = bin_dir / "gh"
    gh.write_text("#!/bin/sh\necho 'Test release notes'\n", encoding="utf-8")
    gh.chmod(0o755)
    ossutil = bin_dir / "ossutil"
    ossutil.write_text(
        "#!/bin/sh\n"
        'case "$1" in\n'
        "  ls) exit 0 ;;\n"
        '  cp) case "$2" in\n'
        '    oss://*) cp "$PUBLISHED_MANIFEST.staging" '
        '"$PUBLISHED_MANIFEST" ;;\n'
        '    *) cp "$2" "$PUBLISHED_MANIFEST.staging" ;;\n'
        "  esac ;;\n"
        '  rm) rm -f "$PUBLISHED_MANIFEST.staging" ;;\n'
        "  *) exit 1 ;;\n"
        "esac\n",
        encoding="utf-8",
    )
    ossutil.chmod(0o755)
    metadata = tmp_path / "tauri-updater-meta-windows"
    metadata.mkdir()
    (metadata / "installer.exe").write_bytes(b"MZtest")
    (metadata / "installer.exe.sig").write_text("test-signature")
    (metadata / "tauri-windows-x86_64-updater.json").write_text(
        json.dumps(
            {
                "target": "windows-x86_64",
                "artifact": "installer.exe",
                "signature": "installer.exe.sig",
            },
        ),
        encoding="utf-8",
    )
    mac_metadata = tmp_path / "tauri-updater-meta-macos"
    mac_metadata.mkdir()
    (mac_metadata / "desktop.app.tar.gz").write_bytes(b"mac-test")
    (mac_metadata / "desktop.app.tar.gz.sig").write_text("mac-signature")
    (mac_metadata / "tauri-darwin-aarch64-updater.json").write_text(
        json.dumps(
            {
                "target": "darwin-aarch64",
                "artifact": "desktop.app.tar.gz",
                "signature": "desktop.app.tar.gz.sig",
            },
        ),
        encoding="utf-8",
    )
    published = tmp_path / "published.json"
    previous = '{"version": "2.2.2"}\n'
    published.write_text(previous, encoding="utf-8")
    result = subprocess.run(
        [
            "bash",
            "--noprofile",
            "--norc",
            "-e",
            "-o",
            "pipefail",
            "-c",
            script,
        ],
        cwd=tmp_path,
        env={
            **os.environ,
            "PATH": os.pathsep.join(
                (
                    str(bin_dir),
                    str(Path(sys.executable).parent),
                    "/usr/bin",
                    "/bin",
                ),
            ),
            "RELEASE_INFRA": str(infrastructure),
            "OSS_BUCKET": "test-bucket",
            "OSS_PUBLIC_BASE_URL": "https://example.test/desktop",
            "GITHUB_REPOSITORY": repository,
            "GITHUB_RUN_ID": "test-run",
            "GITHUB_RUN_ATTEMPT": "1",
            "RELEASE_BODY": "Test release notes",
            "PUBLISHED_MANIFEST": str(published),
        },
        capture_output=True,
        text=True,
        check=False,
        timeout=10,
    )

    if version == "invalid":
        assert result.returncode != 0
    else:
        assert result.returncode == 0, result.stderr
    if expected is None:
        assert published.read_text(encoding="utf-8") == previous
        assert not (tmp_path / "qwenpaw-tauri-latest-oss.json").exists()
    else:
        manifest = json.loads(published.read_text(encoding="utf-8"))
        assert manifest["version"] == expected
        assert manifest["platforms"]["windows-x86_64"] == {
            "url": "https://example.test/desktop/win-tauri/installer.exe",
            "signature": "test-signature",
        }
        assert manifest["platforms"]["darwin-aarch64"] == {
            "url": "https://example.test/desktop/mac-tauri/desktop.app.tar.gz",
            "signature": "mac-signature",
        }


def test_nsis_template_avoids_solid_compression() -> None:
    """Large desktop payloads must not use NSIS solid compression."""
    config = json.loads(
        (REPO_ROOT / "console/src-tauri/tauri.conf.json").read_text(
            encoding="utf-8",
        ),
    )
    package_lock = json.loads(
        (REPO_ROOT / "console/package-lock.json").read_text(
            encoding="utf-8",
        ),
    )
    nsis = config["bundle"]["windows"]["nsis"]
    template = (REPO_ROOT / "console/src-tauri" / nsis["template"]).read_text(
        encoding="utf-8",
    )
    tauri_cli_version = package_lock["packages"][
        "node_modules/@tauri-apps/cli"
    ]["version"]

    assert nsis["compression"] == "zlib"
    # This is a version-sync reminder, not an upstream content check.
    # When upgrading the CLI, compare the template with that release.
    assert f"Vendored from Tauri v{tauri_cli_version}" in template
    assert 'SetCompressor "{{compression}}"' in template
    assert "SetCompressor /SOLID" not in template


def test_shared_daemon_keeps_channel_runtime_environment() -> None:
    """A desktop runtime launched through the daemon needs offline channels."""
    native = REPO_ROOT / "console/src-tauri/src"
    commands = (native / "backend/command.rs").read_text(encoding="utf-8")
    collector = (native / "runtime_env.rs").read_text(encoding="utf-8")
    channels = (native / "channel_runtime.rs").read_text(encoding="utf-8")
    runtime = (native / "backend/runtime.rs").read_text(encoding="utf-8")
    daemon = (native / "backend/daemon.rs").read_text(encoding="utf-8")

    # Both development and packaged command factories must use the shared
    # contributor boundary; collecting Computer Use client metadata in
    # runtime::connect alone never delivers these paths to Python.
    factories = re.findall(
        r"pub\(super\) fn create\(.*?(?=\n#\[cfg|\Z)",
        commands,
        re.DOTALL,
    )
    assert len(factories) == 2
    for factory in factories:
        assert "apply_contributed_environment(app, command)" in factory
    contributor = commands.split("fn apply_contributed_environment(", 1)[1]
    assert "crate::runtime_env::collect(app)" in contributor
    assert "command.env(key, value)" in contributor
    assert "crate::channel_runtime::backend_environment(app)" in collector
    for key in (
        "QWENPAW_CHANNEL_RUNTIME_MANIFEST",
        "QWENPAW_CHANNEL_SUPPORT_ROOT",
        "QWENPAW_CHANNEL_DEPENDENCY_PATHS",
    ):
        assert f'"{key}"' in channels

    launch = runtime.split("fn launch(", 1)[1]
    assert "super::command::create(app)?" in launch
    assert '.arg("--agent-host")' in launch
    assert "backend.get_envs()" in launch
    assert "command.env(key, value)" in launch
    assert "command.env_remove(key)" in launch
    assert "Command::new(&program)" in daemon
    assert ".env_clear()" not in daemon


@pytest.mark.parametrize(
    "brand,prefix",
    [("ugsci", "UGSci"), ("qwenpaw", "QwenPaw")],
)
@pytest.mark.parametrize("include_metadata", [False, True])
@pytest.mark.parametrize("include_linux", [False, True])
@pytest.mark.parametrize(
    "excluded",
    [(), ("windows",), ("macos",), ("windows", "macos")],
)
def test_artifact_selection_retains_fork_brand_and_newest_id(
    monkeypatch,
    brand,
    prefix,
    include_metadata,
    include_linux,
    excluded,
):
    """Execute the shipped resolver with duplicate, cross-brand artifacts."""
    script = (
        REPO_ROOT / "scripts/pack/download_desktop_artifacts.sh"
    ).read_text(encoding="utf-8")
    resolver = script.split("python3 -c '\n", 1)[1].split("\n'\n}", 1)[0]
    monkeypatch.setenv("DESKTOP_ARTIFACT_BRAND", brand)
    for platform in ("windows", "macos"):
        monkeypatch.setenv(
            "EXCLUDE_" + platform.upper(),
            str(platform in excluded).lower(),
        )
    monkeypatch.setenv(
        "INCLUDE_UPDATER_METADATA",
        str(include_metadata).lower(),
    )
    monkeypatch.setenv("INCLUDE_LINUX", str(include_linux).lower())
    name = f"{prefix}-Desktop-Tauri-Windows-x64"
    mac_name = f"{prefix}-Desktop-Tauri-macOS-arm64"
    other = "QwenPaw" if prefix == "UGSci" else "UGSci"
    rows = [
        f"10\t2026-11-01T00:00:00Z\t{name}",
        f"11\t2026-11-02T00:00:00Z\t{name}",
        f"12\t2026-11-02T00:00:00Z\t{name}",
        f"99\t2026-11-03T00:00:00Z\t{other}-Desktop-Tauri-Windows-x64",
        "20\t2026-11-02T00:00:00Z\ttauri-updater-meta-windows",
        f"21\t2026-11-02T00:00:00Z\t{mac_name}",
        "22\t2026-11-02T00:00:00Z\ttauri-updater-meta-macos",
        "23\t2026-11-02T00:00:00Z\tQwenPaw-Desktop-Tauri-Linux-x64",
        "24\t2026-11-02T00:00:00Z\ttauri-updater-meta-linux",
        f"invalid\t2026-11-03T00:00:00Z\t{name}",
        "30\t2026-11-02T00:00:00Z\tunrelated-artifact",
    ]
    result = subprocess.run(
        [sys.executable, "-c", resolver],
        input="\n".join(rows),
        text=True,
        capture_output=True,
        check=True,
    )
    expected = []
    if "windows" not in excluded:
        expected.append(f"{name}\t12")
        if include_metadata:
            expected.append("tauri-updater-meta-windows\t20")
        assert "using newest id 12" in result.stderr
        assert "ignoring older 10, 11" in result.stderr
    if "macos" not in excluded:
        expected.append(f"{mac_name}\t21")
        if include_metadata:
            expected.append("tauri-updater-meta-macos\t22")
    if include_linux:
        expected.append("QwenPaw-Desktop-Tauri-Linux-x64\t23")
        if include_metadata:
            expected.append("tauri-updater-meta-linux\t24")
    assert result.stdout.splitlines() == sorted(expected)


@pytest.mark.parametrize(
    "excluded,corrupt,success",
    [
        ((), False, True),
        (("windows",), False, True),
        (("macos",), False, True),
        (("windows", "macos"), False, True),
        (("windows",), True, False),
        (("macos",), True, False),
    ],
)
def test_download_base_artifacts_verifies_only_unreplaced_platforms(
    tmp_path,
    excluded,
    corrupt,
    success,
):
    """Execute the download helper and real checksum/ZIP verifier."""
    import hashlib
    import zipfile

    fixtures = tmp_path / "fixtures"
    fixtures.mkdir()
    rows = []
    for artifact_id, platform, label, suffix in (
        (7, "windows", "Windows", "Windows-portable.zip"),
        (8, "macos", "macOS", "macOS.zip"),
    ):
        if platform in excluded:
            continue
        name = f"UGSci-Desktop-Tauri-{label}-2.3.0b6"
        filename = f"UGSci-Tauri-2.3.0b6-{suffix}"
        payload = io.BytesIO()
        with zipfile.ZipFile(payload, "w") as archive:
            archive.writestr("payload.txt", "checked desktop payload")
        content = payload.getvalue()
        digest = "0" * 64 if corrupt else hashlib.sha256(content).hexdigest()
        with zipfile.ZipFile(fixtures / f"{artifact_id}.zip", "w") as archive:
            archive.writestr(filename, content)
            archive.writestr(f"{filename}.sha256", f"{digest}  {filename}\n")
        rows.append(f"{artifact_id}\t2026-11-14T00:00:00Z\t{name}")
    (fixtures / "artifacts.tsv").write_text("\n".join(rows), encoding="utf-8")
    fake_gh = tmp_path / "gh.py"
    fake_gh.write_text(
        "import os, pathlib, sys\n"
        "root = pathlib.Path(os.environ['DESKTOP_HELPER_FIXTURES'])\n"
        "with (root / 'requests.log').open('a') as log:\n"
        "    log.write(repr(sys.argv[1:]) + '\\n')\n"
        "endpoint = next(arg for arg in sys.argv\n"
        "                if arg.startswith('repos/'))\n"
        "if endpoint.endswith('/zip'):\n"
        "    artifact = root / (endpoint.split('/')[-2] + '.zip')\n"
        "    sys.stdout.buffer.write(artifact.read_bytes())\n"
        "else:\n"
        "    table = (root / 'artifacts.tsv').read_bytes()\n"
        "    sys.stdout.buffer.write(table + b'\\n')\n",
        encoding="utf-8",
    )
    bash_env = tmp_path / "bash-env.sh"
    bash_env.write_text(
        'python3() { "$DESKTOP_HELPER_PYTHON" "$@" | tr -d "\\r"; '
        'return "${PIPESTATUS[0]}"; }\n'
        'gh() { "$DESKTOP_HELPER_PYTHON" "$DESKTOP_HELPER_GH" "$@"; }\n',
        encoding="utf-8",
    )
    bash = (
        runpy.run_path(
            str(
                REPO_ROOT
                / "scripts/pack-tauri/prepare_data_context_console.py",
            ),
        )["git_bash"]()
        if os.name == "nt"
        else Path(shutil.which("bash") or "")
    )
    assert bash.is_file(), "Bash is required to verify desktop downloads"
    result = subprocess.run(
        [
            str(bash),
            str(REPO_ROOT / "scripts/pack/download_desktop_artifacts.sh"),
            "--brand",
            "ugsci",
            "--attempts",
            "1",
            *[f"--exclude-{platform}" for platform in excluded],
        ],
        cwd=tmp_path,
        env={
            **os.environ,
            "GITHUB_REPOSITORY": "test/desktop",
            "GITHUB_RUN_ID": "100",
            "GH_TOKEN": "local-test",
            "BASH_ENV": bash_env.as_posix(),
            "DESKTOP_HELPER_PYTHON": Path(sys.executable).as_posix(),
            "DESKTOP_HELPER_GH": fake_gh.as_posix(),
            "DESKTOP_HELPER_FIXTURES": str(fixtures),
        },
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    assert (result.returncode == 0) is success, result.stdout + result.stderr
    if corrupt:
        assert "SHA-256 mismatch" in result.stderr
    elif len(excluded) == 2:
        assert not (fixtures / "requests.log").exists()
    else:
        assert "Desktop artifacts downloaded and verified" in result.stdout


@pytest.mark.parametrize(
    "repository,continues",
    [("Adair-Shuai/QwenPaw", True), ("agentscope-ai/QwenPaw", False)],
)
def test_fork_beta_promotion_retains_checked_desktop_manifest(
    tmp_path,
    monkeypatch,
    repository,
    continues,
):
    """Execute the real manifest gate without running upload commands."""
    import shlex

    workflow = _load_workflow("desktop-promote.yml")
    steps = workflow["jobs"]["promote-oss"]["steps"]
    step = next(
        item
        for item in steps
        if item.get("name") == "Generate and upload OSS updater manifest"
    )
    script = step["run"].split("          RELEASE_BODY=", 1)[0]
    # YAML has already removed the block indentation.
    script = script.split("RELEASE_BODY=", 1)[0]
    script = script.replace("${{ steps.version.outputs.version }}", "2.3.0b3")
    executable = shlex.quote(sys.executable.replace("\\", "/"))
    script = script.replace("python -c", f"{executable} -c")
    for directory, filename in [
        ("tauri-updater-meta-windows", "tauri-windows-x86_64-updater.json"),
        ("tauri-updater-meta-macos", "tauri-darwin-aarch64-updater.json"),
    ]:
        target = tmp_path / directory
        target.mkdir()
        (target / filename).write_text("gate fixture", encoding="utf-8")
    bash = (
        runpy.run_path(
            str(
                REPO_ROOT
                / "scripts/pack-tauri/prepare_data_context_console.py",
            ),
        )["git_bash"]()
        if os.name == "nt"
        else Path(shutil.which("bash") or "")
    )
    assert bash.is_file(), "Bash is required to verify the release workflow"
    monkeypatch.setenv("GITHUB_REPOSITORY", repository)
    result = subprocess.run(
        [str(bash), "-c", script + "\necho MANIFEST_GATE_CONTINUED"],
        cwd=tmp_path,
        text=True,
        capture_output=True,
        check=True,
    )
    assert ("MANIFEST_GATE_CONTINUED" in result.stdout) is continues
    assert ("Skipping auto-update manifest" in result.stdout) is not continues
