# -*- coding: utf-8 -*-
"""Regression guards for safe release artifact resume and replacement."""

from __future__ import annotations

from importlib.util import module_from_spec, spec_from_file_location
from io import BytesIO
import json
from pathlib import Path
import runpy
import subprocess
import sys
from types import SimpleNamespace
import hashlib
import zipfile

import pytest
import yaml

REPO_ROOT = Path(__file__).resolve().parents[3]


def test_desktop_loader_accepts_bundled_prelude_and_real_blob_import():
    guard = runpy.run_path(
        str(REPO_ROOT / "scripts/pack-tauri/verify_build_assets.py"),
    )["_check_plugin_loader_strategy"]
    assert not guard(REPO_ROOT)


@pytest.mark.parametrize(
    "first,last",
    [
        ("await import(versionedUrl);", "await import(blobUrl);"),
        (
            "import('https://example.invalid/plugin.js');",
            "await import(blobUrl);",
        ),
        (
            'await import("./pluginEntryPrelude" + suffix);',
            "await import(blobUrl);",
        ),
        ("", "await import(versionedUrl); await import(blobUrl);"),
        ("", ""),
        ("", "// await import(blobUrl);"),
        ("", "const note = `await import(blobUrl);`;"),
        ("const expr = `${import(versionedUrl)}`;", "await import(blobUrl);"),
        ("", """const note = 'await import(blobUrl);';"""),
    ],
)
def test_desktop_loader_rejects_early_network_or_missing_blob_import(
    tmp_path,
    first,
    last,
):
    guard = runpy.run_path(
        str(REPO_ROOT / "scripts/pack-tauri/verify_build_assets.py"),
    )["_check_plugin_loader_strategy"]
    loader = tmp_path / "console/src/plugins/usePluginLoader.ts"
    loader.parent.mkdir(parents=True)
    loader.write_text(
        "const source = await fetch(versionedUrl);\n"
        "await import('./pluginEntryPrelude');\n"
        + first
        + "\nconst blobUrl = URL.createObjectURL(new Blob([source]));\n"
        + last,
        encoding="utf-8",
    )
    assert guard(tmp_path)


def _workflow(name: str) -> str:
    return (REPO_ROOT / ".github" / "workflows" / name).read_text(
        encoding="utf-8",
    )


@pytest.mark.parametrize(
    "job_name,build_script",
    [
        ("build-tauri-windows", "build_win_pyinstaller.ps1"),
        ("build-tauri-macos", "build_macos_pyinstaller.sh"),
    ],
)
def test_desktop_packaging_helpers_install_icon_dependencies(
    job_name,
    build_script,
):
    """Native icon validation uses the packaging helper interpreter."""
    steps = yaml.safe_load(_workflow("desktop-build.yml"))["jobs"][job_name][
        "steps"
    ]
    helper = next(
        step
        for step in steps
        if step.get("name") == "Install packaging helper dependencies"
    )
    build = next(step for step in steps if build_script in step.get("run", ""))
    assert 'python -m pip install packaging "Pillow>=10.0.0"' in helper["run"]
    assert steps.index(helper) < steps.index(build)


def test_backend_units_install_only_the_locked_native_icon_renderer():
    steps = yaml.safe_load(_workflow("full-tests-nightly.yml"))["jobs"][
        "unit-tests"
    ]["steps"]
    renderer = next(
        step
        for step in steps
        if step.get("name") == "Install locked native icon renderer"
    )
    unit_tests = next(
        step for step in steps if step.get("name") == "Run unit tests"
    )
    assert (
        "packages['node_modules/@tauri-apps/cli'].version" in renderer["run"]
    )
    assert 'npm install --prefix "$renderer_root"' in renderer["run"]
    assert (
        '--no-save --ignore-scripts "@tauri-apps/cli@$renderer_version"'
        in renderer["run"]
    )
    assert "fs.symlinkSync(source, target" in renderer["run"]
    assert steps.index(renderer) < steps.index(unit_tests)
    dmg = next(
        step
        for step in steps
        if step.get("name") == "Install macOS DMG regression dependencies"
    )
    assert dmg["if"] == "runner.os == 'macOS'"
    assert "requirements-macos-dmg.txt" in dmg["run"]
    assert steps.index(dmg) < steps.index(unit_tests)


def test_windows_release_cleanup_uses_native_owned_pid(tmp_path):
    import os
    import shutil

    if os.name != "nt":
        pytest.skip("Executes the Windows PowerShell cleanup branch")
    shell = shutil.which("pwsh") or shutil.which("powershell")
    assert shell, "PowerShell is required for Windows release verification"
    workflow = yaml.safe_load(_workflow("release-verify.yml"))
    steps = [
        step
        for job in workflow["jobs"].values()
        for step in job.get("steps", [])
        if step.get("name") == "Stop server"
    ]
    assert len(steps) == 2
    for index, step in enumerate(steps):
        directory = tmp_path / str(index)
        directory.mkdir()
        pid_file = directory / "qwenpaw.pid"
        pid_file.write_text("12345", encoding="ascii")
        probe = directory / "probe.ps1"
        probe.write_text(
            """
$script:stopped = @()
function Stop-Process {
  [CmdletBinding()] param([int]$Id, [switch]$Force)
  $script:stopped += $Id
}
function Get-NetTCPConnection {
  [CmdletBinding()] param($LocalPort, $State)
  [pscustomobject]@{OwningProcess=9876}
}
function Get-CimInstance {
  [CmdletBinding()] param($ClassName, $Filter)
  [pscustomobject]@{
    ExecutablePath=(Join-Path $installRoot 'venv/python.exe')
    CommandLine='python -m qwenpaw app'
  }
}
"""
            + step["run"].rsplit("exit 0", 1)[0]
            + "\n$script:stopped | ConvertTo-Json -Compress\n",
            encoding="utf-8",
        )
        result = subprocess.run(
            [
                shell,
                "-NoProfile",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(probe),
            ],
            env={
                **os.environ,
                "RUNNER_OS": "Windows",
                "RUNNER_TEMP": str(directory),
            },
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        assert result.returncode == 0, result.stdout + result.stderr
        assert json.loads(result.stdout) == 9876
        assert not pid_file.exists()


def test_clean_release_and_frontend_checks_build_openui_runtime() -> None:
    for name, gate in (
        ("plugins-release.yml", "Pack plugins and build index"),
        ("frontend-tests.yml", "Verify fork feature regression inventory"),
        ("full-tests-nightly.yml", "Verify fork feature regression inventory"),
    ):
        workflow = _workflow(name)
        assert (
            "npm --prefix plugins/bundle/qwenpaw-openui/frontend ci"
            in workflow
        )
        assert workflow.index(
            "npm --prefix plugins/bundle/qwenpaw-openui/frontend test",
        ) < workflow.index(gate)
        if name in {"frontend-tests.yml", "full-tests-nightly.yml"}:
            # Mounted Run Center tests consume the generated charts module.
            assert "npm --prefix plugins/bundle/qwenpaw-run-center/ui ci" in (
                workflow
            )
            assert workflow.index(
                "npm --prefix plugins/bundle/qwenpaw-run-center/ui run build",
            ) < workflow.index(gate)
            assert workflow.index(
                "scripts/sync_run_center_bundle.py --sync",
            ) < workflow.index(gate)
    for suffix in ("sh", "ps1"):
        helper = (
            REPO_ROOT / "scripts" / "pack-tauri" / f"build_plugin_uis.{suffix}"
        )
        text = helper.read_text(encoding="utf-8")
        assert "qwenpaw-openui/frontend" in text
        assert "system-prompt.txt" in text
        assert "npm ci --prefix" in text and "npm run build --prefix" in text
    for name, gate in (
        ("release-resume.yml", "Build package"),
        ("publish-pypi.yml", "Build package"),
        ("fork-verify.yml", "Build package"),
        ("release-verify.yml", "Run install script (Linux/macOS)"),
    ):
        workflow = _workflow(name)
        assert workflow.index(
            "Build and stage bundled OpenUI runtime",
        ) < workflow.index(gate)
        assert "npm --prefix plugins/bundle/qwenpaw-openui/frontend test" in (
            workflow
        )
        assert "stage_bundled_plugins.py --repo . --dest" in workflow
        assert (
            "cp -R .codex-tmp/wheel-plugin-stage/qwenpaw-openui "
            "src/qwenpaw/plugins_bundle/" in workflow
        )
        for asset in ("index.js", "system-prompt.txt"):
            assert (
                "test -s src/qwenpaw/plugins_bundle/qwenpaw-openui/"
                f"dist/{asset}" in workflow
            )


def test_reusable_plugin_build_matches_release_artifact_scope() -> None:
    for name in ("plugins-release.yml",):
        workflow = _workflow(name)
        pack = workflow.index("Pack plugins and build index")
        for stage in (
            "Build memory plugin frontends",
            "Build Run Center frontend",
        ):
            assert workflow.index(stage) < pack
        assert "for frontend_dir in plugins/memory/*/frontend; do" in workflow
        for command in ("ci", "run build"):
            assert f'npm --prefix "$frontend_dir" {command}' in workflow
            assert (
                f"npm --prefix plugins/bundle/qwenpaw-run-center/ui {command}"
                in workflow
            )
        assert "--exclude-apps" in workflow[pack:]


@pytest.mark.parametrize(
    "workflow_name,job",
    [
        ("plugins-release.yml", "prepare-archives"),
    ],
)
def test_plugin_pack_jobs_install_channel_contract_dependencies(
    workflow_name,
    job,
) -> None:
    """Each clean runner installs the real validator's lightweight imports."""
    workflow = yaml.safe_load(_workflow(workflow_name))
    steps = workflow["jobs"][job]["steps"]
    pack_index = next(
        index
        for index, step in enumerate(steps)
        if "scripts/pack/generate_plugin_metadata.py" in step.get("run", "")
    )
    install = (
        "python -m pip install -r "
        "scripts/pack/channel-contract-requirements.txt"
    )
    prerequisites = [
        step for step in steps[:pack_index] if install in step.get("run", "")
    ]
    assert prerequisites, f"{workflow_name}:{job} omits preflight dependencies"
    for step in [*prerequisites, steps[pack_index]]:
        assert not step.get("continue-on-error", False)
    assert any("if" not in step for step in prerequisites)


def test_resumed_wheel_validates_contracts_and_stages_tested_openui() -> None:
    workflow = yaml.safe_load(_workflow("release-resume.yml"))
    steps = workflow["jobs"]["build-wheel"]["steps"]
    indexes = {step.get("name"): index for index, step in enumerate(steps)}
    install = indexes["Install channel contract preflight dependencies"]
    stage = indexes["Build and stage bundled OpenUI runtime"]
    build = indexes["Build package"]
    assert install < stage < build
    assert (
        "python -m pip install -r "
        "scripts/pack/channel-contract-requirements.txt"
    ) in steps[install]["run"]
    runtime = steps[stage]["run"]
    commands = [
        "npm --prefix plugins/bundle/qwenpaw-openui/frontend ci",
        "npm --prefix plugins/bundle/qwenpaw-openui/frontend test",
        "python scripts/pack-tauri/stage_bundled_plugins.py --repo . --dest",
        "cp -R .codex-tmp/wheel-plugin-stage/qwenpaw-openui "
        "src/qwenpaw/plugins_bundle/",
    ]
    positions = [runtime.index(command) for command in commands]
    assert positions == sorted(positions)
    for asset in ("index.js", "system-prompt.txt"):
        assert (
            "test -s src/qwenpaw/plugins_bundle/qwenpaw-openui/"
            f"dist/{asset}"
        ) in runtime
    package = steps[build]["run"]
    assert package.index(
        "python scripts/pack/validate_channel_contracts.py",
    ) < package.index("python -m build")
    for index in (install, stage, build):
        assert "if" not in steps[index]
        assert not steps[index].get("continue-on-error", False)


def test_release_builds_run_center_and_docker_runtime_dependencies() -> None:
    release = _workflow("release-resume.yml")
    resumable = _workflow("release-resume.yml")
    standalone = _workflow("plugins-release.yml")
    dockerfile = (REPO_ROOT / "deploy" / "Dockerfile").read_text(
        encoding="utf-8",
    )

    for workflow in (release, resumable, standalone):
        assert (
            "npm --prefix plugins/bundle/qwenpaw-run-center/ui ci" in workflow
        )
        assert (
            "npm --prefix plugins/bundle/qwenpaw-run-center/ui run build"
            in workflow
        )
        stage = (
            "Build Run Center frontend"
            if workflow == standalone
            else "Build bundled Run Center frontend"
        )
        gate = (
            "Pack plugins and build index"
            if workflow == standalone
            else "Build package"
        )
        assert workflow.index(stage) < workflow.index(gate)
    assert (
        "COPY scripts/pack-tauri/runtime_staging.py /tmp/runtime_staging.py"
        in dockerfile
    )
    assert (
        "COPY scripts/pack-tauri/copy_windows_tree.py "
        "/tmp/copy_windows_tree.py" in dockerfile
    )
    assert (
        "rm /tmp/stage_python_runtime.py /tmp/runtime_staging.py "
        "/tmp/copy_windows_tree.py"
    ) in dockerfile
    assert "beta|alpha|rc|dev" in release


def test_resumable_release_publish_waits_for_full_test_gate() -> None:
    release = _workflow("release-resume.yml")
    for job, following in (
        ("publish-desktop", "publish-components"),
        ("publish-components", "full-test-gate"),
    ):
        block = release.split(f"  {job}:\n", 1)[1].split(
            f"  {following}:\n",
            1,
        )[0]
        assert (
            "full-test-gate" in yaml.safe_load(release)["jobs"][job]["needs"]
        )
        assert "cleanup-draft-immutable-artifacts" not in release
        assert "needs.full-test-gate.result == 'success'" in block


def test_distribution_builds_embed_run_center_frontend() -> None:
    for workflow in (
        "release-resume.yml",
        "publish-pypi.yml",
        "fork-verify.yml",
        "release-verify.yml",
    ):
        text = _workflow(workflow)
        assert text.index("Build bundled Run Center frontend") < text.index(
            (
                "python -m build"
                if workflow != "release-verify.yml"
                else "Run install script"
            ),
        )
        assert "python scripts/sync_run_center_bundle.py --sync" in text
        assert (
            "test -s src/qwenpaw/plugins_bundle/"
            "qwenpaw-run-center/ui/dist/index.js" in text
        )
    dockerfile = (REPO_ROOT / "deploy" / "Dockerfile").read_text(
        encoding="utf-8",
    )
    assert "npm --prefix /app/run-center-ui run build" in dockerfile
    assert (
        "COPY --from=console-builder /app/run-center-ui/dist/ "
        "./src/qwenpaw/plugins_bundle/qwenpaw-run-center/ui/dist/"
    ) in dockerfile


@pytest.mark.parametrize(
    "status,files,accepted",
    [
        ("ahead", [{"filename": "RELEASING_zh.md"}], True),
        ("ahead", [{"filename": "tests/unit/test_release.py"}], True),
        (
            "ahead",
            [
                {
                    "filename": "docs/notes.md",
                    "status": "renamed",
                    "previous_filename": "docs/previous.md",
                },
            ],
            True,
        ),
        (
            "ahead",
            [
                {
                    "filename": "RELEASING.md",
                    "status": "renamed",
                    "previous_filename": "src/qwenpaw/app.py",
                },
            ],
            False,
        ),
        ("ahead", [{"filename": "tests/test.py", "status": "renamed"}], False),
        (
            "ahead",
            [{"filename": "scripts/pack-tauri/build_python_layers.py"}],
            False,
        ),
        ("ahead", [{"filename": "scripts/pack-tauri/macos_dmg.py"}], False),
        (
            "ahead",
            [{"filename": ".github/workflows/desktop-build.yml"}],
            False,
        ),
        ("ahead", [{"filename": "docs/readme.md"}] * 300, False),
        ("ahead", [], False),
        ("ahead", None, False),
        ("identical", [], True),
        ("behind", [{"filename": "RELEASING_zh.md"}], False),
    ],
)
def test_standalone_desktop_artifact_source_attests_every_product_path(
    status,
    files,
    accepted,
):
    comparison = {"status": status}
    if files is not None:
        comparison["files"] = files
    result = subprocess.run(
        [sys.executable, "scripts/pack/verify_desktop_artifact_reuse.py"],
        cwd=REPO_ROOT,
        input=json.dumps(comparison),
        text=True,
        capture_output=True,
        check=False,
    )
    assert (result.returncode == 0) is accepted, result.stderr
    if not accepted:
        assert (
            "Build desktop artifacts from the selected commit" in result.stderr
        )


def test_resumed_artifacts_must_match_release_commit_and_metadata() -> None:
    release = _workflow("release-resume.yml")
    components = _workflow("component-release.yml")

    assert 'source_path="$(jq -r .path' in release
    assert (
        'if [ "$source_path" != ".github/workflows/release-resume.yml" ]'
        in release
    )
    assert 'if [ "$source_sha" != "$sha" ]' in release
    assert "validate_artifact_reuse_diff" in release
    assert "Cannot reuse artifacts across product change" in release
    assert 'require_source_job_success "build-wheel"' in release
    assert 'require_source_gate_prefix "verify-web / "' in release
    assert (
        'require_source_job_success "build-desktop / build-tauri-windows"'
        in release
    )
    assert (
        'require_source_job_success "build-desktop / build-tauri-macos"'
        in release
    )
    assert 'if [ "$source_conclusion" != "success" ]' not in release
    assert "verify_cleanup_only_failure" in release
    assert "only Stop server cleanup was incomplete" in release
    assert 'validate_artifact_reuse_diff "$windows_sha" "$sha"' in release
    assert 'validate_artifact_reuse_diff "$replacement_sha" "$sha"' in release
    assert "grep -qx 'tauri-updater-meta-windows'" in release
    assert "grep -qx 'tauri-updater-meta-macos'" in release
    assert "Replacement artifact run IDs require artifacts_run_id" in release
    assert (
        "Desktop layout changes require Windows, macOS, and component "
        "replacement artifacts" in release
    )
    assert "scripts/pack-tauri/assemble_desktop_layout.py" in release
    native_changes = release.split(
        "scripts/pack-tauri/assemble_desktop_layout.py|",
        1,
    )[1].split(";;", 1)[0]
    assert "scripts/pack-tauri/windows_portable_bootstrap.cs" in native_changes
    for variable in (
        "WINDOWS_ARTIFACTS_RUN_ID",
        "MACOS_ARTIFACTS_RUN_ID",
        "COMPONENTS_ARTIFACTS_RUN_ID",
    ):
        assert f'[ -z "${variable}" ]' in native_changes
    assert "scripts/pack-tauri/stage_node_runtime.py" in release
    assert "tests/unit/tauri/test_stage_node_runtime.py" in release
    assert release.count('[ -z "$WINDOWS_ARTIFACTS_RUN_ID" ]') >= 1
    assert release.count('[ -z "$MACOS_ARTIFACTS_RUN_ID" ]') >= 1
    assert release.count('[ -z "$COMPONENTS_ARTIFACTS_RUN_ID" ]') >= 1
    assert release.count(".github/workflows/desktop-build.yml") >= 2
    assert "plugins_artifacts_run_id" not in release
    assert ".github/workflows/component-release.yml" in release
    assert 'grep -Fqx "build-tauri-windows"$\'\\t\'"success"' in release
    assert 'grep -Fqx "build-tauri-macos"$\'\\t\'"success"' in release
    assert "build-components (windows-x86_64)" in release
    assert "build-components (macos-aarch64)" in release
    assert "component-release-windows-x86_64" in release
    assert "component-release-macos-aarch64" in release
    desktop_publish = _workflow("desktop-publish.yml")
    assert "release_id:" in desktop_publish
    assert "RELEASE_ID: ${{ inputs.release_id }}" in desktop_publish
    assert "releases/$release_id/assets?per_page=100" in desktop_publish
    assert "releases/$release_id/assets?name=$name" in desktop_publish
    assert "releases/assets/$asset_id" in desktop_publish
    assert (
        ".github/workflows/desktop-build.yml|.github/workflows/release.yml"
        in components
    )
    assert (
        "| python scripts/pack/verify_desktop_artifact_reuse.py" in components
    )
    assert 'expected_job="build-desktop / ${expected_job}"' in components


def test_macos_packaging_changes_require_rebuilt_macos_artifacts():
    release = _workflow("release-resume.yml")
    rules = release.split("scripts/pack-tauri/macos_dmg.py)", 1)[1]
    macos_packaging = rules.split(";;", 1)[0]
    assert '[ -z "$MACOS_ARTIFACTS_RUN_ID" ]' in macos_packaging
    assert "macOS packaging changes require replacement macOS artifacts" in (
        macos_packaging
    )


def test_artifact_resume_can_reverify_installation_before_publication():
    text = _workflow("release-resume.yml")
    workflow = yaml.safe_load(text)
    jobs = workflow["jobs"]
    verification = jobs["verify-web"]
    assert "always()" in verification["if"]
    assert "inputs.artifacts_run_id != '' && inputs.reverify_web" in (
        verification["if"]
    )
    assert verification["with"]["verify_pip"] is True
    assert verification["with"]["verify_script_install"] is True
    assert verification["with"]["artifacts_run_id"] == (
        "${{ needs.resolve.outputs.artifacts_run_id }}"
    )
    assert 'if [ "$REVERIFY_WEB" != "true" ]; then\n' in text
    for name in ("publish-desktop", "publish-components"):
        assert "verify-web" in jobs[name]["needs"]
        assert (
            "(!inputs.reverify_web || needs.verify-web.result == 'success')"
            in jobs[name]["if"]
        )
    wheel_verification = yaml.safe_load(_workflow("release-verify.yml"))
    downloads = [
        step["with"]
        for step in wheel_verification["jobs"]["verify-pip"]["steps"]
        if step.get("uses") == "actions/download-artifact@v4"
    ]
    assert {item["name"] for item in downloads} == {
        "qwenpaw-dist",
        "qwenpaw-version",
    }
    for item in downloads:
        assert item["run-id"] == (
            "${{ inputs.artifacts_run_id || github.run_id }}"
        )
        assert item["github-token"] == (
            "${{ inputs.artifacts_run_id && github.token || '' }}"
        )


def test_macos_release_gates_use_the_supported_desktop_runner():
    for name in ("release-verify.yml", "full-tests-nightly.yml"):
        text = _workflow(name)
        assert "macos-latest" not in text
        assert "- os: macos-15" in text
    nightly = _workflow("full-tests-nightly.yml")
    assert 'macos)   [ "$OS" = "macos-15"' in nightly


def test_core_release_can_select_only_supported_desktop_images():
    core = yaml.load(_workflow("release-resume.yml"), Loader=yaml.BaseLoader)
    desktop = yaml.load(_workflow("desktop-build.yml"), Loader=yaml.BaseLoader)
    selector = core["on"]["workflow_dispatch"]["inputs"]["macos_runner"]
    allowed = desktop["on"]["workflow_dispatch"]["inputs"]["macos_runner"]
    assert selector["type"] == "choice"
    assert selector["default"] == allowed["default"] == "macos-15"
    assert (
        selector["options"] == allowed["options"] == ["macos-15", "macos-26"]
    )
    job = core["jobs"]["build-desktop"]
    assert job["uses"] == "./.github/workflows/desktop-build.yml"
    assert job["with"]["macos_runner"] == (
        "${{ inputs.macos_runner == 'macos-26' && 'macos-26' || 'macos-15' }}"
    )
    assert job["with"]["ref"] == "${{ needs.resolve.outputs.sha }}"
    assert job["with"]["require_updater_assets"] == "true"


def test_standalone_macos_build_can_select_supported_arm64_images():
    workflow = yaml.load(
        _workflow("desktop-build.yml"),
        Loader=yaml.BaseLoader,
    )
    for trigger in ("workflow_call", "workflow_dispatch"):
        runner = workflow["on"][trigger]["inputs"]["macos_runner"]
        assert runner["default"] == "macos-15"
    standalone = workflow["on"]["workflow_dispatch"]["inputs"]["macos_runner"]
    assert standalone["type"] == "choice"
    assert standalone["options"] == ["macos-15", "macos-26"]
    assert workflow["jobs"]["build-tauri-macos"]["runs-on"] == (
        "${{ inputs.macos_runner || 'macos-15' }}"
    )


def test_native_dmg_regression_runs_before_compiling_the_desktop():
    workflow = yaml.safe_load(_workflow("desktop-build.yml"))
    steps = workflow["jobs"]["build-tauri-macos"]["steps"]
    native = next(
        step
        for step in steps
        if step.get("name") == "Test native macOS drag-install packaging"
    )
    build = next(
        step
        for step in steps
        if step.get("name") == "Build Tauri macOS package"
    )
    assert "requirements-macos-dmg.txt" in native["run"]
    assert "tests/unit/tauri/test_macos_dmg_native.py" in native["run"]
    assert steps.index(native) < steps.index(build)
    assert native.get("continue-on-error", False) is False


def test_macos_recovery_upload_verifies_signature_and_package_contents():
    steps = yaml.safe_load(_workflow("desktop-build.yml"))["jobs"][
        "build-tauri-macos"
    ]["steps"]
    verify = next(
        step
        for step in steps
        if step.get("name") == "Verify signed macOS recovery bundle"
    )
    upload = next(
        step
        for step in steps
        if step.get("name") == "Upload verified macOS recovery bundle"
    )
    assert verify["if"] == "failure()"
    assert "generate_update_manifest.py stage" in verify["run"]
    assert "--pubkey-config console/src-tauri/tauri.version.conf.json" in (
        verify["run"]
    )
    assert 'verify_frozen_plugins.py --archive "$output"' in verify["run"]
    assert "steps.macos-recovery.outputs.ready == 'true'" in upload["if"]
    assert steps.index(verify) < steps.index(upload)


def test_dmg_native_diagnostics_can_run_on_a_standard_intel_mac():
    workflow = yaml.safe_load(_workflow("desktop-build.yml"))
    diagnostic = workflow["jobs"]["verify-macos-dmg"]
    assert diagnostic["if"] == "${{ inputs.platform == 'macos-dmg-tests' }}"
    assert diagnostic["runs-on"] == "macos-15-intel"
    native = next(
        step
        for step in diagnostic["steps"]
        if step.get("name") == "Test native macOS drag-install packaging"
    )
    assert "tests/unit/tauri/test_macos_dmg_native.py" in native["run"]
    assert "requirements-macos-dmg.txt" in native["run"]
    assert native.get("continue-on-error", False) is False


def test_core_artifact_reuse_only_allows_exact_extension_tooling_paths():
    import fnmatch
    import re

    release = _workflow("release-resume.yml")
    rules = release.split('case "$file" in', 1)[1].split("esac", 1)[0]
    first_arm = rules.split(";;", 1)[0].split(")", 1)[0]
    allowed = [
        value.strip() for value in first_arm.replace("\\\n", "").split("|")
    ]
    assert all(not re.search(r"[?*\[]", value) for value in allowed)
    for path in (
        ".pre-commit-config.yaml",
        ".github/workflows/apps-release.yml",
        ".github/workflows/plugins-release.yml",
        ".github/workflows/desktop-publish.yml",
        ".github/workflows/desktop-promote.yml",
        "scripts/pack/download_desktop_artifacts.sh",
        "tests/unit/tauri/test_desktop_workflows.py",
        "scripts/pack/prepare_plugin_versions.py",
        "scripts/verify_update_regressions.py",
        "scripts/fork_backend_suites.json",
        "console/src/plugins/hostSdk/hooks.host.test.ts",
        "console/src/plugins/flowForgeWorkbench.test.tsx",
        "tests/unit/scripts/test_macos_packaging.py",
        "tests/unit/tauri/test_windows_setup_ui.py",
        "tests/unit/tauri/test_macos_dmg_native.py",
    ):
        assert path in allowed
    for path in (
        "src/qwenpaw/__version__.py",
        "src/qwenpaw/bundled_plugin_policy.py",
        "plugins/bundle/ugsci/plugin.json",
        "plugins/bundle/computer-use/plugin.json",
        "scripts/pack-tauri/build_component_release.py",
        "scripts/pack-tauri/assemble_desktop_layout.py",
        "scripts/pack-tauri/windows_portable_bootstrap.cs",
        "console/src/utils/agentDisplayName.ts",
        "console/src/plugins/hostSdk/hooks.ts",
        "plugins/bundle/flowforge/ui/src/Editor.tsx",
    ):
        assert not any(fnmatch.fnmatchcase(path, rule) for rule in allowed)


def test_optional_frontend_locks_use_public_registry_without_entering_core():
    from urllib.parse import urlparse
    from qwenpaw.bundled_plugin_policy import BUNDLED_PLUGIN_IDS

    # These lockfiles are permitted in the core-artifact resume allowlist
    # only while their plugins remain outside every core distribution.
    for plugin in ("computer-use", "chrome"):
        assert plugin not in BUNDLED_PLUGIN_IDS
        lock = json.loads(
            (
                REPO_ROOT
                / "plugins/bundle"
                / plugin
                / "frontend/package-lock.json"
            ).read_text("utf-8"),
        )
        for package in lock["packages"].values():
            if "resolved" in package:
                assert (
                    urlparse(package["resolved"]).hostname
                    == "registry.npmjs.org"
                )
                assert package["integrity"].startswith("sha512-")


def test_full_unit_gate_builds_actual_computer_use_version_bundle():
    workflow = yaml.safe_load(_workflow("full-tests-nightly.yml"))
    shared = workflow["jobs"]["build-console"]["steps"]
    build_commands = "\n".join(step.get("run", "") for step in shared)
    for frontend in (
        "plugins/bundle/qwenpaw-openui/frontend",
        "plugins/memory/powercontext/frontend",
        "plugins/bundle/computer-use/frontend",
    ):
        assert f"npm --prefix {frontend} ci" in build_commands
        assert f"npm --prefix {frontend} run build" in build_commands
    assert (
        "sha256sum console-build.tar.gz unit-plugin-build.tar.gz"
        in build_commands
    )
    assert "build-console" in workflow["jobs"]["unit-tests"]["needs"]
    steps = workflow["jobs"]["unit-tests"]["steps"]
    build = next(
        index
        for index, step in enumerate(steps)
        if step.get("name") == "Extract verified plugin test runtimes"
    )
    test = next(
        index
        for index, step in enumerate(steps)
        if step.get("name") == "Run unit tests"
    )
    assert build < test
    assert (
        "tar -xzf .test-console/unit-plugin-build.tar.gz"
        in steps[build]["run"]
    )
    assert any(
        "sha256sum --check" in step.get("run", "") for step in steps[:build]
    )


def test_published_release_resume_is_attested_and_has_no_duty_issue() -> None:
    release = _workflow("release-resume.yml")

    assert "allow_published_resume:" in release
    assert (
        "ALLOW_PUBLISHED_RESUME: ${{ inputs.allow_published_resume }}"
        in release
    )
    assert '"$ALLOW_PUBLISHED_RESUME" != "true"' in release
    assert '"$ARTIFACTS_RUN_ID"' in release
    assert "was_draft: ${{ steps.pick.outputs.was_draft }}" in release
    assert 'echo "was_draft=$isDraft"' in release
    assert (
        'release="$(gh api --paginate "repos/$REPO/releases?per_page=100"'
        in release
    )
    assert 'case "$is_draft" in' in release
    assert (
        'gh api --method PATCH "repos/$REPO/releases/$RELEASE_ID" '
        "-F draft=false" in release
    )
    assert "--draft=false --target" not in release
    assert "already published; verifying instead of mutating it" in release
    assert 'test "$target_sha" = "$SHA"' in release
    assert 'test "$published_is_draft" = "false"' in release
    assert '-F draft=false -f tag_name="$TAG"' in release
    assert 'test "$published_tag" = "$TAG"' in release
    assert 'test "$published_sha" = "$SHA"' in release
    assert "uses: ./.github/workflows/release-duty.yml" not in release
    assert "issues: write" not in release


def test_replacement_desktop_runs_overlay_pair() -> None:
    publish = _workflow("desktop-publish.yml")
    promote = _workflow("desktop-promote.yml")

    assert "UGSci-Desktop-Tauri-*|tauri-updater-meta-*" not in promote
    assert "download_desktop_artifacts.sh" in promote
    assert "--brand ugsci" in promote
    assert "--include-updater-metadata" in promote

    # desktop-publish has separate GitHub Release and OSS jobs.
    assert publish.count("Download replacement Windows updater metadata") == 2
    assert publish.count("Download replacement macOS updater metadata") == 2
    assert (
        publish.count(
            "rm -rf UGSci-Desktop-Tauri-Windows-* tauri-updater-meta-windows",
        )
        == 2
    )
    assert (
        publish.count(
            "rm -rf UGSci-Desktop-Tauri-macOS-* tauri-updater-meta-macos",
        )
        == 2
    )

    assert "Overlay replacement Windows updater metadata" in promote
    assert "Overlay replacement macOS updater metadata" in promote
    assert "cp -a replacement-windows/tauri-updater-meta-windows ." in promote
    assert "cp -a replacement-macos/tauri-updater-meta-macos ." in promote


@pytest.mark.parametrize(
    "workflow_name,job_name",
    [
        ("desktop-publish.yml", "upload-release"),
        ("desktop-publish.yml", "upload-oss"),
        ("desktop-promote.yml", "promote-oss"),
    ],
)
def test_replaced_platforms_are_excluded_from_base_downloads(
    workflow_name,
    job_name,
):
    steps = yaml.safe_load(_workflow(workflow_name))["jobs"][job_name]["steps"]
    download = next(
        step
        for step in steps
        if "download_desktop_artifacts.sh" in step.get("run", "")
    )
    for platform in ("windows", "macos"):
        assert (
            "${{ inputs." + platform + "_artifacts_run_id != '' && "
            "'--exclude-" + platform + "' || '' }}"
        ) in download["run"]
    final = next(
        step
        for step in steps
        if step.get("name")
        == "Verify final desktop checksums after replacement overlays"
    )
    assert steps.index(final) > steps.index(download)
    for platform in (
        "windows",
        "macos",
        "macos-dmg",
        "windows-updater",
        "macos-updater",
    ):
        assert f"--require {platform}" in final["run"]
    assert final.get("continue-on-error", False) is False


def test_final_macos_archives_are_reverified_before_publish_and_promote() -> (
    None
):
    publish = _workflow("desktop-publish.yml")
    promote = _workflow("desktop-promote.yml")
    verifier = "scripts/pack-tauri/verify_frozen_plugins.py --archive"

    # Each publish job verifies both the first-install ZIP and updater archive.
    assert publish.count(verifier) == 4
    # Pointer promotion repeats both checks after any replacement overlay.
    assert promote.count(verifier) == 2


def test_windows_native_ui_verification_survives_missing_cdp() -> None:
    action = (
        REPO_ROOT
        / ".github"
        / "actions"
        / "verify-tauri-windows"
        / "action.yml"
    ).read_text(encoding="utf-8")
    launcher = (
        REPO_ROOT / "scripts" / "verify" / "launch_tauri_windows.ps1"
    ).read_text(encoding="utf-8")

    assert "if (-not [string]::IsNullOrWhiteSpace($env:CDP_URL)) {" in action
    assert '$verifyArgs += @("--cdp-url", $env:CDP_URL)' in action
    assert 'throw "CDP is required' not in launcher
    assert '$cdpUrl = ""' in launcher


def test_component_release_stages_plugins_and_versioned_desktop_layers() -> (
    None
):
    component_release = _workflow("component-release.yml")

    assert "--plugin-roots bundle" in component_release
    assert "--plugin-roots bundle apps" not in component_release
    assert "stage_bundled_plugins.py" in component_release
    assert "stage_desktop_components.py" in component_release
    assert "desktop-components-${{ matrix.target }}" in component_release
    assert "windows_desktop_artifacts_run_id:" in component_release
    assert "macos_desktop_artifacts_run_id:" in component_release
    assert "include_desktop_components:" in component_release
    assert "default: true" in component_release
    assert (
        "run-id: ${{ steps.desktop-source.outputs.run_id }}"
        in component_release
    )
    assert "github-token: ${{ secrets.GITHUB_TOKEN }}" in component_release
    assert ".github/workflows/desktop-build.yml" in component_release
    assert "expected_job='build-tauri-windows'" in component_release
    assert "expected_job='build-tauri-macos'" in component_release

    release = _workflow("release-resume.yml")
    assert (
        "windows_desktop_artifacts_run_id: "
        "${{ format('{0}', github.run_id) }}" in release
    )
    assert (
        "macos_desktop_artifacts_run_id: "
        "${{ format('{0}', github.run_id) }}" in release
    )


def test_mutable_release_metadata_is_promoted_only_after_finalize() -> None:
    release = _workflow("release-resume.yml")
    publish_components = release.index("  publish-components:")
    finalize = release.index("  finalize:")
    promote = release.index("  promote-release-metadata:")
    desktop_promote = release.index("  promote-desktop:")

    assert finalize < promote < desktop_promote
    assert publish_components < finalize < promote
    assert "plugin-promotion-metadata" not in release
    assert "name: component-promotion-metadata" in release
    assert "needs: [resolve, publish-components, finalize]" in release
    pre_finalize = release[:finalize]
    assert "metadata/plugins/.staging" not in pre_finalize
    assert "metadata/.staging" not in pre_finalize
    assert "Phase 2: switch all platform pointers" not in pre_finalize
    promotion_block = release[promote:desktop_promote]
    assert "promotion/plugins" not in promotion_block
    assert "metadata/plugins/index.json" not in promotion_block
    assert "metadata/index.json" not in promotion_block
    assert "metadata/ugsci-core-latest.json" in promotion_block
    assert "metadata/components/stable/$base" in promotion_block
    assert "trap finish_metadata_transaction EXIT" in promotion_block
    assert "trap 'exit 143' TERM" in promotion_block
    assert (
        "reconcile_core_manifest.py"
        not in release[publish_components:finalize]
    )
    assert "concurrency: *metadata_writer" in promotion_block
    reconcile = promotion_block.index("reconcile_core_manifest.py --rebase")
    assert reconcile < promotion_block.index('publish_immutable "$manifest"')
    assert reconcile < promotion_block.index('publish_immutable "$history"')
    assert promotion_block.index(
        '--promotion-receipt "$receipt"',
    ) < promotion_block.index(
        'publish_immutable "$manifest"',
    )
    assert "needs: [resolve, finalize, promote-release-metadata]" in release
    assert release.count("group: oss-production-metadata") == 1

    for workflow in (
        "component-release.yml",
        "creator-release.yml",
        "desktop-promote.yml",
        "uproject-release.yml",
    ):
        assert "oss-production-metadata" in _workflow(workflow)


@pytest.mark.parametrize(
    ("fault", "expected"),
    [("readback", 1), ("signal", 143)],
)
def test_core_promotion_rolls_back_after_write_on_exit(
    tmp_path,
    fault,
    expected,
):
    import os

    workflow = yaml.safe_load(_workflow("release-resume.yml"))
    step = next(
        step
        for step in workflow["jobs"]["promote-release-metadata"]["steps"]
        if step.get("name")
        == "Promote core version and component pointers atomically"
    )
    transaction = "backup_dir=" + step["run"].split("backup_dir=", 1)[1]
    script = tmp_path / "promotion.sh"
    script.write_text(
        r"""
set -euo pipefail
OSS_BUCKET=bucket
GITHUB_RUN_ID=1
GITHUB_RUN_ATTEMPT=1
RUNNER_TEMP=.
entries=entries.tsv
ossutil() {
    local src="${2#oss://bucket/}" dst="${3:-}"
    dst="${dst#oss://bucket/}"
    case "$1" in
        stat) if [[ ! -f "$src" ]]; then echo NoSuchKey; return 1; fi ;;
        rm) rm -f "$src" ;;
        cp)
            cp "$src" "$dst"
            if [[ "$dst" == windows.current.json &&
                  "$src" == *.staging-* && ! -f triggered ]]; then
                touch triggered
                if [[ "$FAULT" == signal ]]; then
                    kill -s TERM $$
                else
                    printf bad > "$dst"
                fi
            fi ;;
    esac
}
"""
        + transaction,
        encoding="utf-8",
        newline="\n",
    )
    (tmp_path / "entries.tsv").write_text(
        "new-core\tcore.json\tno-cache\n"
        "new-win\twindows.current.json\tno-cache\n",
        newline="\n",
    )
    for name, data in {
        "new-core": "2",
        "new-win": "new",
        "core.json": "1",
    }.items():
        (tmp_path / name).write_text(data)
    bash = (
        str(
            Path(os.environ.get("ProgramFiles", "C:/Program Files"))
            / "Git/bin/bash.exe",
        )
        if os.name == "nt"
        else "bash"
    )
    result = subprocess.run(
        [bash, script.name],
        cwd=tmp_path,
        env={**os.environ, "FAULT": fault},
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == expected, (result.stdout, result.stderr)
    assert (tmp_path / "core.json").read_text() == "1"
    assert not (tmp_path / "windows.current.json").exists()
    assert not list(tmp_path.glob("*.staging-*"))


def test_windows_b5_migration_uses_signed_visible_bridge() -> None:
    build = _workflow("desktop-build.yml")
    publish = _workflow("desktop-publish.yml")
    promote = _workflow("desktop-promote.yml")

    assert "UGSci-Desktop-migration.exe" in build
    assert "Windows-updater.exe.sig" in build
    assert "Windows-portable.zip" in publish
    assert "Windows-updater.exe" in publish
    assert "Windows-updater.exe" in promote
    updater_steps = promote.split("Link artifacts into updater-meta dirs", 1)[
        1
    ].split("- name: Update desktop index", 1)[0]
    assert "Windows-updater.exe" in updater_steps
    assert "Windows-setup.exe" not in updater_steps
    assert "Windows-setup.exe" in publish
    assert "build_windows_single_file.py --verify" in publish
    assert "build_windows_single_file.py --verify" in promote


def test_desktop_verification_has_production_startup_budget() -> None:
    desktop_build = _workflow("desktop-build.yml")

    assert desktop_build.count("timeout-minutes: 25") >= 2


def test_desktop_build_pins_and_smoke_tests_neqsim() -> None:
    desktop_build = _workflow("desktop-build.yml")
    windows = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_pyinstaller.ps1"
    ).read_text(encoding="utf-8")
    macos = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_pyinstaller.sh"
    ).read_text(encoding="utf-8")

    assert desktop_build.count("QWENPAW_NEQSIM_SHA256") >= 4
    assert "smoke_neqsim.py" in windows
    assert "smoke_neqsim.py" in macos


def test_macos_helper_is_staged_for_legacy_and_layered_layouts() -> None:
    build = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_pyinstaller.sh"
    ).read_text(encoding="utf-8")
    config = (
        REPO_ROOT / "console" / "src-tauri" / "tauri.conf.json"
    ).read_text(encoding="utf-8")

    assert "cargo build --manifest-path" in build
    assert "qwenpaw-computer-use-helper-${RUST_TARGET_TRIPLE}" in build
    assert "tools/computer-use/${VERSION}/qwenpaw-computer-use-helper" in build
    assert '"externalBin": []' in config
    sync = (
        REPO_ROOT / "scripts" / "pack-tauri" / "sync_tauri_version.mjs"
    ).read_text(encoding="utf-8")
    assert 'externalBin: ["binaries/qwenpaw-computer-use-helper"]' in sync


def test_windows_layered_build_allows_discovered_runtime_hashes() -> None:
    windows = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_pyinstaller.ps1"
    ).read_text(encoding="utf-8")
    launcher = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_win_pyinstaller.ps1"
    ).read_text(encoding="utf-8")
    plugin_ui_builder = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_plugin_uis.ps1"
    ).read_text(encoding="utf-8")

    assert '$NODE_RUNTIME_ARGS += @("--sha256"' in windows
    assert '$JRE_ARGS += @("--sha256"' in windows
    assert '$NEQSIM_ARGS += @("--sha256"' in windows
    assert "[SKIP] makensis (not used by layered desktop builds)" in launcher
    assert "Tauri icons are current; skipping regeneration" in launcher
    assert "function Sync-ChangedFiles" in plugin_ui_builder


def test_windows_release_avoids_legacy_long_path_archive_commands() -> None:
    desktop_build = _workflow("desktop-build.yml")
    verifier = (
        REPO_ROOT / "scripts" / "verify" / "launch_tauri_windows.ps1"
    ).read_text(encoding="utf-8")
    launcher = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_win_pyinstaller.ps1"
    ).read_text(encoding="utf-8")

    assert "extract_windows_zip.py" in desktop_build
    assert "Expand-Archive" not in desktop_build
    assert "extract_windows_zip.py" in verifier
    assert "Expand-Archive" not in verifier
    assert "copy_windows_tree.py" in launcher


@pytest.mark.parametrize("legacy_copy", [False, True])
def test_windows_release_validates_current_embedded_native_copier(
    tmp_path,
    legacy_copy,
):
    import shutil

    shell = shutil.which("pwsh") or shutil.which("powershell")
    if not shell:
        pytest.skip("PowerShell is required for Windows package validation")
    steps = yaml.safe_load(_workflow("desktop-build.yml"))["jobs"][
        "build-tauri-windows"
    ]["steps"]
    validation = next(
        step["run"]
        for step in steps
        if "stale or unsafe" in step.get("run", "")
    )
    # YAML removes block indentation, so extract the shipping condition itself.
    check = (
        "if ($installScript"
        + validation.split(
            "if ($installScript",
            1,
        )[1].split(
            "\n}",
            1,
        )[0]
        + "\n}\n"
    )
    builder = (
        REPO_ROOT / "scripts/pack-tauri/create_windows_portable_installer.ps1"
    ).read_text(encoding="utf-8")
    template = builder.split("$installerTemplate = @'\n", 1)[1].split(
        "\n'@\n$installerIoSource",
        1,
    )[0]
    if legacy_copy:
        template = template.replace(
            "[UGSciInstallerIO]::CopyDirectory($payloadRoot, $stagingDir, "
            "$false, $payloadBytes)",
            "Copy-Item -Destination $stagingDir -Recurse -Force",
        )
    installer = tmp_path / "install.ps1"
    installer.write_text(template, encoding="utf-8")
    probe = tmp_path / "validate.ps1"
    probe.write_text(
        "$ErrorActionPreference = 'Stop'\n"
        f"$installScript = Get-Content -LiteralPath '{installer}' -Raw\n"
        + check,
        encoding="utf-8-sig",
    )
    result = subprocess.run(
        [shell, "-NoProfile", "-NonInteractive", "-File", str(probe)],
        check=False,
        capture_output=True,
        text=True,
        errors="replace",
        timeout=30,
    )
    assert (result.returncode != 0) == legacy_copy, result.stderr


def test_macos_updater_metadata_latest_and_prerelease_hardening() -> None:
    publish = _workflow("desktop-publish.yml")
    promote = _workflow("desktop-promote.yml")
    release = _workflow("release-resume.yml")

    # macOS updater archive gets a versioned metadata JSON next to its binary.
    assert "mac-tauri-updater-metadata.json" in publish
    assert "UGSci-Tauri-${VERSION}-macOS.app.tar.gz.json" in publish
    assert "generate_oss_metadata.py" in publish

    # macOS updater archive gets a latest pointer and participates in rollback.
    assert "promote_desktop_aliases.py" in promote
    assert 'restore "$RUNNER_TEMP/desktop-pointer-backup"' in promote
    assert '"tauri-updater-meta-macos"' in promote
    assert (
        '"mac-tauri-updater-metadata.json"' in promote
        and '"UGSci-Tauri-*-macOS.app.tar.gz"' in promote
    )

    # Promotion downloads only desktop artifacts instead of the whole run.
    assert "- name: Download desktop application artifacts" in promote
    assert "- name: Download desktop updater metadata" in promote
    assert "download_desktop_artifacts.sh" in promote
    assert "--brand ugsci" in promote
    assert "--include-updater-metadata" in promote

    # Prerelease detection covers PEP 440 short tags and the dead no-op block
    # is gone.
    assert "[-.])b[0-9]" in release
    assert "component artifacts are checked below" not in release


def _desktop_alias_fixture(monkeypatch):
    class Missing(OSError):
        pass

    objects = {}
    links = {}

    def head(key):
        if key in links:
            target = links[key]
            return SimpleNamespace(
                headers={"x-oss-object-type": "Symlink"},
                content_length=len(objects[target]),
                etag=target,
            )
        if key not in objects:
            raise Missing(key)
        return SimpleNamespace(
            headers={},
            content_length=len(objects[key]),
            etag=key,
        )

    def link(target, key, headers):
        assert headers["x-oss-object-acl"] == "public-read"
        assert target in objects
        objects.pop(key, None)
        links[key] = target

    def delete(key):
        links.pop(key, None)
        objects.pop(key, None)

    def put(key, data, headers):
        assert headers["x-oss-object-acl"] == "public-read"
        links.pop(key, None)
        objects[key] = data

    def get_object(key):
        if key not in objects:
            raise Missing(key)
        return BytesIO(objects[key])

    bucket = SimpleNamespace(
        head_object=head,
        get_symlink=lambda key: SimpleNamespace(target_key=links[key]),
        put_symlink=link,
        delete_object=delete,
        get_object=get_object,
        get_object_to_file=lambda key, path: Path(path).write_bytes(
            objects[key],
        ),
        put_object=put,
    )
    fake_sdk = SimpleNamespace(
        exceptions=SimpleNamespace(
            NoSuchKey=Missing,
            NotFound=Missing,
            OssError=OSError,
        ),
        resumable_upload=lambda _, key, path, headers: put(
            key,
            Path(path).read_bytes(),
            headers,
        ),
    )
    monkeypatch.setitem(sys.modules, "oss2", fake_sdk)
    spec = spec_from_file_location(
        "desktop_oss_aliases",
        REPO_ROOT / "scripts/pack/promote_desktop_aliases.py",
    )
    assert spec is not None and spec.loader is not None
    aliases = module_from_spec(spec)
    spec.loader.exec_module(aliases)

    return aliases, bucket, objects, links


def test_desktop_snapshot_checks_both_version_sources(monkeypatch, tmp_path):
    aliases, bucket, objects, _links = _desktop_alias_fixture(monkeypatch)
    keys = aliases.INDEX_KEYS
    objects[keys[0]] = json.dumps({"version": "2.3.1+post.1"}).encode()
    objects[keys[1]] = json.dumps(
        {
            "platforms": {
                p: {"latest": "previous"} for p in ("win-tauri", "mac-tauri")
            },
            "files": {"previous": {"version": "2.3.1"}},
        },
    ).encode()
    aliases.snapshot(bucket, tmp_path)
    with pytest.raises(ValueError, match="updater downgrade"):
        aliases.check_desktop_versions(tmp_path, "2.3.1")
    aliases.check_desktop_versions(tmp_path, "2.3.1.post1")
    (tmp_path / keys[0]).unlink()
    with pytest.raises(ValueError, match="index downgrade"):
        aliases.check_desktop_versions(tmp_path, "2.3.0")


def test_desktop_latest_aliases_reuse_versioned_objects_and_restore(
    monkeypatch,
    tmp_path,
):
    aliases, bucket, objects, links = _desktop_alias_fixture(monkeypatch)
    version = "2.3.1b2"
    latest = aliases.artifact_keys("latest")
    versioned = aliases.artifact_keys(version)
    assert latest[-1].endswith("/UGSci-Tauri-latest-macOS.app.tar.gz")
    assert aliases.metadata_key(latest[-1]).endswith(
        "/UGSci-Tauri-latest-macOS.app.tar.gz.json",
    )
    assert any(key.endswith("/UGSci-Tauri-latest-macOS.dmg") for key in latest)
    historical_pairs = list(
        aliases.alias_pairs(bucket, version, historical=True),
    )
    assert len(historical_pairs) == len(versioned) - 1
    assert all(
        not target.endswith("-Windows-setup.exe")
        for _, target in historical_pairs
    )
    assert len(list(aliases.alias_pairs(bucket, version))) == len(versioned)
    for key in versioned:
        objects[key] = b"versioned artifact"
        objects[aliases.metadata_key(key)] = json.dumps(
            {
                "version": version,
                "url": "/" + key,
                "filename": key.rsplit("/", 1)[-1],
                "size_bytes": len(objects[key]),
                "sha256": hashlib.sha256(objects[key]).hexdigest(),
            },
        ).encode()

    previous = versioned[0].replace(version, "2.3.1b1")
    objects[previous] = b"previous versioned artifact"
    links[latest[0]] = previous
    objects[latest[1]] = b"legacy duplicate"
    old_manifest = json.dumps(
        {"platforms": {"windows-x86_64": {"url": "/" + previous}}},
    ).encode()
    objects[aliases.INDEX_KEYS[0]] = old_manifest
    aliases.snapshot(bucket, tmp_path)
    public = []
    monkeypatch.setattr(
        aliases,
        "verify_public_link",
        lambda *args: public.append(args),
    )
    aliases.promote(bucket, version, "https://oss.example/files/apps/desktop")

    assert links == dict(zip(latest, versioned))
    assert not set(latest) & objects.keys()
    protected = set(versioned) | {previous}
    assert aliases.protected_targets(bucket) == protected | {
        aliases.metadata_key(key) for key in protected
    }
    assert public == [
        ("https://oss.example/" + key, target, len(objects[target]))
        for key, target in zip(latest, versioned)
    ]
    for key, target in zip(latest, versioned):
        assert (
            json.loads(objects[aliases.metadata_key(key)])["url"]
            == "/" + target
        )
    assert objects[aliases.INDEX_KEYS[0]] == old_manifest
    public_base = "https://oss.example/files/apps/desktop"
    objects[aliases.INDEX_KEYS[0]] = json.dumps(
        {
            "version": "2.3.1-beta.2",
            "platforms": {
                platform: {
                    "url": f"https://oss.example/{key}",
                    "signature": "test",
                }
                for platform, key in (
                    ("windows-x86_64", versioned[0]),
                    ("darwin-aarch64", versioned[-1]),
                )
            },
        },
    ).encode()
    assert aliases.current_alias_version(bucket, public_base) == (version, 0)
    links[latest[-1]] = previous
    with pytest.raises(
        ValueError,
        match="does not match the immutable package",
    ):
        aliases.current_alias_version(bucket, public_base)
    aliases.restore(bucket, tmp_path)
    assert links == {latest[0]: previous}
    assert objects[latest[1]] == b"legacy duplicate"
    assert all(aliases.metadata_key(key) not in objects for key in latest)


def test_workflow_bash_blocks_have_no_dangling_merge_residue() -> None:
    """Guard: no bash keyword may be followed by a bare token on same line.

    Catches incomplete cleanup from workflow edits (e.g. the
    desktop-publish.yml macOS updater step, where a stale ``fi`` line kept
    ``echo``/``exit 0`` and a duplicated upload block after it -- a hard bash
    syntax error that fails the publish step whenever it runs).
    """
    import re

    # Only ``fi`` and ``done`` terminate a compound command; a bare token
    # after them on the same line is a syntax error. Redirects (``<``, ``>``,
    # ``2>``), separators (``;``, ``&``) and comments (``#``) are legitimate.
    # ``then``/``else``/``do`` may legally be followed by a command, so they
    # are intentionally not checked.
    pattern = re.compile(r"^\s*(?:fi|done)\s+[^;#<>&|\s]")
    for workflow in sorted(
        (REPO_ROOT / ".github" / "workflows").glob("*.yml"),
    ):
        lines = workflow.read_text(encoding="utf-8").splitlines()
        in_run_block = False
        run_indent = 0
        for lineno, line in enumerate(lines, 1):
            run_match = re.match(r"^(\s+)run:\s*\|", line)
            if run_match:
                in_run_block = True
                run_indent = len(run_match.group(1))
                continue
            if in_run_block:
                stripped = line.strip()
                if stripped:
                    indent = len(line) - len(line.lstrip())
                    if indent <= run_indent:
                        in_run_block = False
                        continue
                    assert not pattern.match(line), (
                        f"{workflow.name}:{lineno} has a bash keyword "
                        f"followed by a same-line token (merge residue): "
                        f"{line!r}"
                    )


def test_macos_updater_step_has_single_upload_block() -> None:
    """Guard: the macOS updater step must not contain a duplicated upload."""
    publish = _workflow("desktop-publish.yml")
    assert publish.count("Immutable macOS updater artifact differs") == 1
    assert publish.count("Remote macOS updater verification failed") == 1
    assert (
        publish.count(
            'echo "Verified existing immutable macOS updater artifact"',
        )
        == 1
    )
    assert (
        'ossutil cp mac-tauri-updater-metadata.json "$metadata_uri"' in publish
    )
    assert (
        'ossutil cp mac-tauri-updater-metadata.json "$metadata_tmp"'
        not in publish
    )


def test_unpublished_desktop_cleanup_is_draft_guarded_and_exact() -> None:
    """An abandoned build purge must never broaden into release cleanup."""
    cleanup = _workflow("oss-cleanup.yml")
    assert "mode=purge-unpublished" in cleanup
    assert "contents: write" in cleanup
    assert 'gh release view "$tag" --repo "$REPOSITORY"' in cleanup
    assert 'if [ "$is_draft" != "true" ]' in cleanup
    assert (
        "latest"
        not in cleanup.split(
            "- name: Purge abandoned unpublished desktop version",
            1,
        )[1].split("- name: List remaining desktop files", 1)[0]
    )
    for suffix in (
        "Windows-portable.zip",
        "Windows-updater.exe",
        "macOS.zip",
        "macOS.app.tar.gz",
    ):
        assert f"UGSci-Tauri-${{VERSION}}-{suffix}" in cleanup
    assert cleanup.count('ossutil rm "$uri" --force') == 1


def test_python_runtime_release_pin_is_consistent_across_builds() -> None:
    """Guard: the python-build-standalone pin must stay in sync everywhere.

    The staged runtime is pinned in three places: the script default
    (``stage_python_runtime.py``) and the Windows/macOS job env in
    ``desktop-build.yml``. Upgrading one without the others silently desyncs
    the bundled runtime from the frozen interpreter, or points the hash
    check at the wrong archive.
    """
    import re

    script = (
        REPO_ROOT / "scripts" / "pack-tauri" / "stage_python_runtime.py"
    ).read_text(encoding="utf-8")
    build = _workflow("desktop-build.yml")

    default_match = re.search(
        r'^DEFAULT_RELEASE\s*=\s*"(\d{8})"$',
        script,
        re.MULTILINE,
    )
    assert (
        default_match
    ), "DEFAULT_RELEASE pin not found in stage_python_runtime.py"
    default_release = default_match.group(1)

    workflow_pins = re.findall(
        r'QWENPAW_PYTHON_BUILD_STANDALONE_RELEASE:\s*"(\d{8})"',
        build,
    )
    assert len(workflow_pins) == 2, (
        "expected exactly 2 runtime release pins (Windows + macOS) in "
        f"desktop-build.yml, found {len(workflow_pins)}"
    )
    assert set(workflow_pins) == {default_release}, (
        f"workflow runtime pins {workflow_pins} diverge from the script "
        f"default {default_release!r}"
    )

    raw_hashes = re.findall(
        r'QWENPAW_PYTHON_RUNTIME_SHA256:\s*"([^"]+)"',
        build,
    )
    assert len(raw_hashes) == 2, (
        "both desktop jobs must pin a runtime SHA256, found "
        f"{len(raw_hashes)}"
    )
    for digest in raw_hashes:
        assert re.fullmatch(r"[0-9a-f]{64}", digest), (
            "runtime SHA256 must be a 64-char lowercase hex digest, "
            f"got {digest!r}"
        )
    assert raw_hashes[0] != raw_hashes[1], (
        "Windows and macOS runtime hashes must differ (different archives); "
        "an identical value means one job pins the wrong platform's hash"
    )


def test_pointer_post_check_is_polarity_aware() -> None:
    """Claim 3: post-promotion readback must not false-alarm on newer wins.

    A concurrent NEWER run legitimately winning the race must be accepted
    (warning), only an OLDER run clobbering our pointer is an error. The
    check therefore runs check_component_pointer_promotion with roles
    swapped (local=live, remote=ours) as the acceptance test.
    """
    release = _workflow("component-release.yml")
    assert 'cmp -s "$pointer" "$verify_file"' in release
    assert '--local "$verify_file" --remote "$pointer"' in release, (
        "post-promotion readback must accept a strictly-newer live pointer "
        "via the role-swapped monotonic check instead of cmp-only equality"
    )
    assert "newer concurrent promotion superseded" in release


def test_creator_release_uses_parameterized_oss_bucket() -> None:
    creator = _workflow("creator-release.yml")
    assert "OSS_BUCKET: ${{ vars.OSS_BUCKET || 'ugsci-download' }}" in creator
    assert '--bucket "$OSS_BUCKET"' in creator
    assert "oss://ugsci-download/" not in creator


def test_uproject_release_uses_parameterized_oss_bucket() -> None:
    workflow = _workflow("uproject-release.yml")
    assert "OSS_BUCKET: ${{ vars.OSS_BUCKET || 'ugsci-download' }}" in workflow
    assert '--bucket "$OSS_BUCKET"' in workflow
    assert "oss://ugsci-download/" not in workflow
    assert '--only "${PLUGIN_ID}"' in workflow
    assert "ui/index.js" in workflow
    assert "ui/dist/index.js" not in workflow
    assert "setup-node" not in workflow
    assert "npm --prefix" not in workflow


def _pack_upload_fixture(tmp_path):
    spec = spec_from_file_location(
        "release_plugin_packer",
        REPO_ROOT / "scripts/pack/generate_plugin_metadata.py",
    )
    assert spec and spec.loader
    packer = module_from_spec(spec)
    spec.loader.exec_module(packer)
    root = tmp_path / "dist/plugins"
    hub = tmp_path / "hub-source"
    hub.mkdir()
    manifest = {
        "id": "release-hub",
        "version": "1.0.0",
        "entry": {"backend": "plugin.py"},
    }
    (hub / "plugin.json").write_text(json.dumps(manifest), "utf-8")
    (hub / "plugin.py").write_text("VALUE = 1\n", "utf-8")
    files = {}
    for kind, source in (
        ("channel", REPO_ROOT / "plugins/channel/azure_bot"),
        ("hub", hub),
    ):
        manifest = json.loads((source / "plugin.json").read_text("utf-8"))
        identifier, version = manifest["id"], manifest["version"]
        relative = f"{kind}/{identifier}/{identifier}-{version}.zip"
        archive = root / relative
        # Exercise the same archive and metadata builders as release packing.
        # pylint: disable=protected-access
        packer._zip_plugin(source, archive, manifest)
        row = packer._build_metadata(
            manifest,
            file_id=archive.stem,
            plugin_id=identifier,
            version=version,
            kind=kind,
            zip_path=archive,
            cdn_path=f"/files/plugins/{relative}",
        )
        files[row["id"]] = row
    (root / "index.json").write_text(json.dumps({"files": files}), "utf-8")
    return root, files


def _upload_module():
    spec = spec_from_file_location(
        "release_plugin_upload",
        REPO_ROOT / "scripts/pack/upload_plugin_artifacts.py",
    )
    assert spec and spec.loader
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_sdk_upload_reuses_identical_bytes_and_rejects_conflicts(
    tmp_path,
    monkeypatch,
):
    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack"))
    import check_plugin_versions

    root, _ = _pack_upload_fixture(tmp_path)
    uploader = _upload_module()
    remote = {}
    uploads = []

    class Missing(Exception):
        pass

    class Bucket:
        def object_exists(self, key):
            return key in remote

        def get_object_to_file(self, key, filename):
            Path(filename).write_bytes(remote[key])

        def put_object_from_file(self, key, filename, headers):
            assert (
                key not in remote
                and headers["x-oss-forbid-overwrite"] == "true"
            )
            assert headers["x-oss-object-acl"] == "public-read"
            remote[key] = Path(filename).read_bytes()
            uploads.append(key)

    monkeypatch.setattr(
        check_plugin_versions,
        "CatalogStore",
        lambda name: SimpleNamespace(
            bucket=Bucket(),
            oss=SimpleNamespace(exceptions=SimpleNamespace(NoSuchKey=Missing)),
        ),
    )
    uploader.upload_artifacts(root, "bucket", sdk=True, preflight_only=True)
    assert not uploads
    uploader.upload_artifacts(root, "bucket", sdk=True)
    assert len(uploads) == 2
    uploader.upload_artifacts(root, "bucket", sdk=True)
    assert len(uploads) == 2
    remote[uploads[0]] = b"conflict"
    with pytest.raises(ValueError, match="without a version bump"):
        uploader.upload_artifacts(root, "bucket", sdk=True)
    assert remote[uploads[0]] == b"conflict"


def test_flowforge_requires_manual_dispatch_and_verified_candidate():
    workflow = yaml.safe_load(_workflow("flowforge-release.yml"))
    assert set(workflow.get("on", workflow.get(True))) == {"workflow_dispatch"}
    prepare, publish = (
        workflow["jobs"][job] for job in ("prepare", "publish")
    )
    assert "oss-production-metadata" not in str(prepare)
    assert publish["needs"] == "prepare"
    assert publish["concurrency"]["group"] == "oss-production-metadata"
    assert publish["steps"][1]["with"]["plugin-id"] == "flowforge"
    assert (
        publish["steps"][1]["uses"]
        == "./.github/actions/restore-market-candidate"
    )
    assert any(
        "publish_flowforge.py" in step.get("run", "")
        for step in publish["steps"]
    )


def _mock_oss_transport(monkeypatch, uploader, remote):
    """Only replace OSS transport; use actual ZIP bytes and file comparison."""
    uploads = []

    def oss(arguments):
        command, source, *rest = arguments
        if command == "stat":
            exists = source in remote
            return subprocess.CompletedProcess(
                arguments,
                0 if exists else 1,
                "",
                "" if exists else "NoSuchKey",
            )
        assert command == "cp"
        destination = rest[0]
        if source.startswith("oss://"):
            Path(destination).write_bytes(remote[source])
        else:
            assert "x-oss-forbid-overwrite:true#" in rest[-1]
            assert "--force" not in arguments
            assert destination not in remote
            remote[destination] = Path(source).read_bytes()
            uploads.append(destination)
        return subprocess.CompletedProcess(arguments, 0, "", "")

    monkeypatch.setattr(uploader, "_oss", oss)
    return uploads


@pytest.mark.parametrize(
    "workflow_name,job",
    [
        ("plugins-release.yml", "upload-oss"),
    ],
)
def test_plugin_publish_jobs_upload_indexed_azure_and_hub_artifacts(
    tmp_path,
    monkeypatch,
    workflow_name,
    job,
):
    steps = yaml.safe_load(_workflow(workflow_name))["jobs"][job]["steps"]
    step = next(
        row
        for row in steps
        if row.get("name") == "Sync plugin zips to OSS (long-cache, immutable)"
    )
    assert "python scripts/pack/upload_plugin_artifacts.py" in step["run"]
    assert '--root dist/plugins --bucket "$OSS_BUCKET"' in step["run"]
    assert not step.get("continue-on-error", False)
    root, files = _pack_upload_fixture(tmp_path)
    uploader = _upload_module()
    remote = {}
    uploads = _mock_oss_transport(monkeypatch, uploader, remote)
    uploader.upload_artifacts(root, "release-test")
    expected = {f"oss://release-test{row['url']}" for row in files.values()}
    assert set(uploads) == set(remote) == expected
    assert any("/channel/azure-bot/" in uri for uri in remote)
    assert any("/hub/release-hub/" in uri for uri in remote)
    for row in files.values():
        relative = row["url"].removeprefix("/files/plugins/")
        assert (
            remote[f"oss://release-test{row['url']}"]
            == (root / relative).read_bytes()
        )
    uploads.clear()
    uploader.upload_artifacts(root, "release-test")
    assert not uploads


@pytest.mark.parametrize("preflight_only", [False, True])
def test_plugin_upload_conflict_blocks_every_new_object(
    tmp_path,
    monkeypatch,
    preflight_only,
):
    root, files = _pack_upload_fixture(tmp_path)
    uploader = _upload_module()
    hub = next(row for row in files.values() if row["platform"] == "hub")
    remote = {
        f"oss://release-test{hub['url']}": b"published different content",
    }
    uploads = _mock_oss_transport(monkeypatch, uploader, remote)
    with pytest.raises(ValueError, match="without a version bump"):
        uploader.upload_artifacts(
            root,
            "release-test",
            preflight_only=preflight_only,
        )
    assert not uploads


def test_independent_release_versions_advance_only_changed_payloads(
    tmp_path,
    monkeypatch,
):
    """Reuse unchanged ZIPs without altering compatibility bounds."""
    import io

    root, files = _pack_upload_fixture(tmp_path)
    repo = tmp_path / "repo"
    for row in files.values():
        archive = root / row["url"].removeprefix("/files/plugins/")
        with zipfile.ZipFile(archive) as package:
            name = next(
                name
                for name in package.namelist()
                if name.endswith("/plugin.json")
            )
            payload = package.read(name)
        for directory in (
            repo / "plugins" / row["platform"] / row["plugin_id"],
            repo / "src/qwenpaw/plugins_bundle" / row["plugin_id"],
        ):
            directory.mkdir(parents=True)
            (directory / "plugin.json").write_bytes(payload)
    uploader = _upload_module()
    remote = {
        f"oss://release-test{row['url']}": (
            root / row["url"].removeprefix("/files/plugins/")
        ).read_bytes()
        for row in files.values()
    }
    uploads = _mock_oss_transport(monkeypatch, uploader, remote)
    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack"))
    spec = spec_from_file_location(
        "version_reconciliation_test",
        REPO_ROOT / "scripts/pack/prepare_plugin_versions.py",
    )
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(
        module,
        "_oss",
        uploader._oss,  # pylint: disable=protected-access
    )
    index = {"files": files, "_bucket": "release-test"}
    assert module.reconcile(repo, root, index) == []
    row = next(
        row for row in files.values() if row["plugin_id"] == "release-hub"
    )
    uri = f"oss://release-test{row['url']}"
    older = io.BytesIO()
    with (
        zipfile.ZipFile(io.BytesIO(remote[uri])) as original,
        zipfile.ZipFile(older, "w") as archive,
    ):
        for name in original.namelist():
            archive.writestr(
                name,
                (
                    b"VALUE = 0\n"
                    if name.endswith("plugin.py")
                    else original.read(name)
                ),
            )
    remote[uri] = older.getvalue()
    manifest = repo / "plugins/hub/release-hub/plugin.json"
    before = json.loads(manifest.read_text("utf-8"))
    changed = module.reconcile(repo, root, index)
    assert len(changed) == 2
    after = json.loads(manifest.read_text("utf-8"))
    assert after == {**before, "version": "1.0.1"}
    assert (
        json.loads(
            (
                repo / "src/qwenpaw/plugins_bundle/release-hub/plugin.json"
            ).read_text("utf-8"),
        )
        == after
    )
    assert not uploads


@pytest.mark.parametrize("damage", ["missing", "digest", "unindexed"])
def test_plugin_upload_rejects_incomplete_local_artifacts(
    tmp_path,
    monkeypatch,
    damage,
):
    root, files = _pack_upload_fixture(tmp_path)
    row = next(iter(files.values()))
    archive = root / row["url"].removeprefix("/files/plugins/")
    if damage == "missing":
        archive.unlink()
    elif damage == "digest":
        archive.write_bytes(b"damaged ZIP")
    else:
        (root / "unindexed.zip").write_bytes(b"unindexed ZIP")
    uploader = _upload_module()

    def unexpected_transport(_arguments):
        raise AssertionError("Local validation must precede OSS access")

    monkeypatch.setattr(uploader, "_oss", unexpected_transport)
    with pytest.raises(ValueError, match="artifact|inventory"):
        uploader.upload_artifacts(root, "release-test")


@pytest.mark.parametrize("failure", ["denied", "readback"])
def test_plugin_upload_transport_failures_do_not_pass(
    tmp_path,
    monkeypatch,
    failure,
):
    root, _files = _pack_upload_fixture(tmp_path)
    uploader = _upload_module()
    remote = {}
    uploads = _mock_oss_transport(monkeypatch, uploader, remote)
    transport = getattr(uploader, "_oss")

    def fail_transport(arguments):
        if failure == "denied" and arguments[0] == "stat":
            return subprocess.CompletedProcess(
                arguments,
                1,
                "",
                "StatusCode: 403 AccessDenied",
            )
        result = transport(arguments)
        if (
            failure == "readback"
            and arguments[0] == "cp"
            and arguments[1].startswith("oss://")
        ):
            Path(arguments[2]).write_bytes(b"corrupted remote object")
        return result

    monkeypatch.setattr(uploader, "_oss", fail_transport)
    with pytest.raises(
        (RuntimeError, ValueError),
        match="403|verification failed",
    ):
        uploader.upload_artifacts(root, "release-test")
    if failure == "denied":
        assert not uploads


@pytest.mark.parametrize("existing", [False, True])
def test_plugin_preflight_reads_actual_objects_without_uploading(
    tmp_path,
    monkeypatch,
    existing,
):
    root, files = _pack_upload_fixture(tmp_path)
    uploader = _upload_module()
    remote = {}
    if existing:
        remote = {
            f"oss://release-test{row['url']}": (
                root / row["url"].removeprefix("/files/plugins/")
            ).read_bytes()
            for row in files.values()
        }
    before = dict(remote)
    uploads = _mock_oss_transport(monkeypatch, uploader, remote)
    uploader.upload_artifacts(root, "release-test", preflight_only=True)
    assert remote == before
    assert not uploads


def test_release_expensive_jobs_require_immutable_plugin_preflight():
    """Core builds are independent; market uploads still fail closed."""
    jobs = yaml.safe_load(_workflow("release-resume.yml"))["jobs"]
    assert "build-plugins" not in jobs and "publish-plugins" not in jobs
    for name in ("build-wheel", "build-desktop", "full-test-gate"):
        assert jobs[name]["needs"] == ["resolve"]
    market = yaml.safe_load(_workflow("plugins-release.yml"))["jobs"]
    assert market["upload-oss"]["needs"] == "prepare-archives"
    steps = market["prepare-archives"]["steps"] + market["upload-oss"]["steps"]
    names = [step.get("name") for step in steps]
    preflight = next(
        step
        for step in steps
        if step.get("name") == "Preflight immutable plugin versions"
    )
    assert "--preflight" in preflight["run"]
    assert "--reject-apps" in preflight["run"]
    assert not preflight.get("continue-on-error", False)
    assert names.index("Pack plugins and build index") < names.index(
        preflight["name"],
    )
    assert names.index(preflight["name"]) < names.index(
        "Sync plugin zips to OSS (long-cache, immutable)",
    )


def test_console_checkout_preserves_formatter_line_endings(tmp_path):
    """Exercise real Git checkout with Windows automatic conversion."""
    (tmp_path / ".gitattributes").write_bytes(
        (REPO_ROOT / ".gitattributes").read_bytes(),
    )
    console = tmp_path / "console"
    console.mkdir()
    text = b"first line\nsecond line\n"
    extensions = (
        "ts",
        "tsx",
        "js",
        "mjs",
        "cjs",
        "json",
        "css",
        "less",
        "scss",
        "html",
        "md",
        "mdx",
        "yaml",
        "yml",
        "svg",
    )
    text_files = [console / f"format.{extension}" for extension in extensions]
    binary = console / "sample.png"
    batch = console / "verify.bat"
    binary_bytes = b"\x89PNG\x00\r\n\x00payload\n"
    for path in text_files:
        path.write_bytes(text)
    binary.write_bytes(binary_bytes)
    batch.write_bytes(b"@echo off\necho verify\n")
    for arguments in (
        ["init", "--quiet"],
        ["config", "core.autocrlf", "true"],
        ["add", ".gitattributes", "console"],
    ):
        subprocess.run(
            ["git", *arguments],
            cwd=tmp_path,
            check=True,
            capture_output=True,
        )
    for path in [*text_files, binary, batch]:
        path.unlink()
    subprocess.run(
        ["git", "checkout-index", "--all"],
        cwd=tmp_path,
        check=True,
        capture_output=True,
    )
    for path in text_files:
        assert path.read_bytes() == text, path.name
    assert binary.read_bytes() == binary_bytes
    assert batch.read_bytes() == b"@echo off\r\necho verify\r\n"


@pytest.mark.parametrize("kind", ["apps", "hub"])
def test_main_plugin_publisher_rejects_actual_application_archives(
    tmp_path,
    monkeypatch,
    kind,
):
    root, files = _pack_upload_fixture(tmp_path)
    row = next(row for row in files.values() if row["platform"] == "hub")
    original = root / row["url"].removeprefix("/files/plugins/")
    with zipfile.ZipFile(original) as archive:
        members = {name: archive.read(name) for name in archive.namelist()}
    manifest_name = f"{row['plugin_id']}/plugin.json"
    manifest = json.loads(members[manifest_name])
    manifest["type"] = "app"
    members[manifest_name] = json.dumps(manifest).encode()
    destination = root / kind / row["plugin_id"] / row["filename"]
    destination.parent.mkdir(parents=True, exist_ok=True)
    original.unlink()
    with zipfile.ZipFile(destination, "w") as archive:
        for name, content in members.items():
            archive.writestr(name, content)
    row.update(
        url=f"/files/plugins/{kind}/{row['plugin_id']}/{row['filename']}",
        sha256=hashlib.sha256(destination.read_bytes()).hexdigest(),
        size_bytes=destination.stat().st_size,
    )
    (root / "index.json").write_text(json.dumps({"files": files}), "utf-8")
    uploader = _upload_module()

    def forbidden_transport(_arguments):
        raise AssertionError("Application rejection must precede OSS access")

    monkeypatch.setattr(uploader, "_oss", forbidden_transport)
    with pytest.raises(ValueError, match="independent release"):
        uploader.upload_artifacts(root, "release-test", reject_apps=True)
    assert len(uploader.artifact_plan(root)) == 2


@pytest.mark.parametrize(
    "workflow_name,job",
    [
        ("plugins-release.yml", "upload-oss"),
    ],
)
def test_main_release_workflows_exclude_every_application(workflow_name, job):
    jobs = yaml.safe_load(_workflow(workflow_name))["jobs"]
    assert jobs[job]["needs"] == "prepare-archives"
    steps = jobs["prepare-archives"]["steps"] + jobs[job]["steps"]
    pack = next(
        step
        for step in steps
        if step.get("name") == "Pack plugins and build index"
    )
    assert "--exclude-apps" in pack["run"]
    assert all(
        step.get("name") != "Build app plugin frontends" for step in steps
    )
    for step in steps:
        command = step.get("run", "")
        if "python scripts/pack/upload_plugin_artifacts.py" in command:
            assert "--reject-apps" in command


@pytest.mark.parametrize(
    "name",
    [
        "creator",
        "qwenpaw-data",
        "uproject",
        "document-forms",
        "storage-capacity",
        "wellbore-pressure",
        "apps",
    ],
)
def test_application_releases_prepare_versions_without_force_overwrites(name):
    workflow = yaml.safe_load(_workflow(f"{name}-release.yml"))
    assert workflow["permissions"]["contents"] == "write"
    prepare_job = workflow["jobs"]["prepare"]
    publish_job = workflow["jobs"]["publish"]
    assert workflow["concurrency"]["group"] != "oss-production-metadata"
    assert publish_job["needs"] == "prepare"
    assert publish_job["concurrency"] == {
        "group": "oss-production-metadata",
        "cancel-in-progress": False,
        "queue": "max",
    }
    assert "concurrency" not in prepare_job
    assert (
        publish_job["steps"][0]["with"]["ref"]
        == "${{ needs.prepare.outputs.source }}"
    )
    restore = publish_job["steps"][1]
    assert restore["uses"] == "./.github/actions/restore-market-candidate"
    assert (
        restore["with"]["artifact-id"]
        == "${{ needs.prepare.outputs.artifact-id }}"
    )
    assert (
        restore["with"]["index-sha"]
        == "${{ needs.prepare.outputs.index-sha }}"
    )
    assert "check-version" not in workflow["jobs"]
    steps = prepare_job["steps"]
    prepare = next(
        step
        for step in steps
        if step.get("name") == "Prepare independent application version"
    )
    for argument in ("--sdk", "--commit", "--branch", "--repack"):
        assert argument in prepare["run"]
    assert not prepare.get("continue-on-error", False)
    assert "github.event.inputs.force" not in _workflow(f"{name}-release.yml")


def test_every_application_has_an_independent_release_entry():
    """Removing apps from core must never orphan an app's release path."""
    workflow = yaml.safe_load(_workflow("apps-release.yml"))
    events = workflow.get("on", workflow.get(True))
    generic = set(events["workflow_dispatch"]["inputs"]["app_id"]["options"])
    dedicated = {
        "qwenpaw-creator": "creator",
        "qwenpaw-data": "qwenpaw-data",
        "uproject": "uproject",
        "document-forms": "document-forms",
        "storage-capacity": "storage-capacity",
        "wellbore-pressure": "wellbore-pressure",
    }
    actual = {
        json.loads(path.read_text("utf-8"))["id"]
        for path in (REPO_ROOT / "plugins/apps").glob("*/plugin.json")
    }
    assert actual == generic | dedicated.keys()
    assert not generic.intersection(dedicated)
    for name in dedicated.values():
        assert "Prepare independent application version" in _workflow(
            f"{name}-release.yml",
        )


@pytest.mark.parametrize(
    "current,releases,channel,expected,tag",
    [
        ("2.3.0b5", ["v2.3.0-beta.6"], "beta", "2.3.0b7", "v2.3.0-beta.7"),
        ("2.3.0b5", [], "stable", "2.3.0", "v2.3.0"),
        ("2.3.0", ["bad-tag"], "beta", "2.3.1b1", "v2.3.1-beta.1"),
        ("2.3.0", [], "stable", "2.3.1", "v2.3.1"),
    ],
)
def test_core_release_allocates_monotonic_independent_versions(
    current,
    releases,
    channel,
    expected,
    tag,
):
    spec = spec_from_file_location(
        "core_version_test",
        REPO_ROOT / "scripts/pack/prepare_core_release.py",
    )
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    version = module.next_version(current, releases, channel)
    assert version == expected
    assert module.release_tag(version) == tag
    # GitHub JSON is UTF-8 even on a Windows host using a GBK locale.

    assert (
        module.command(
            sys.executable,
            "-c",
            "import sys; "
            "sys.stdout.buffer.write(bytes([229,143,145,229,184,131]))",
        )
        == "发布"
    )


def test_application_version_preparation_commits_and_repacks_real_artifact(
    tmp_path,
    monkeypatch,
):
    repo = tmp_path / "repo"
    source = repo / "plugins/apps/release-app"
    source.mkdir(parents=True)
    manifest = {
        "id": "release-app",
        "version": "1.0.0",
        "type": "app",
        "entry": {"backend": "plugin.py"},
        "qwenpaw_version": ">=2.2.0,<3.0.0",
    }
    (source / "plugin.json").write_text(json.dumps(manifest), "utf-8")
    (source / "plugin.py").write_bytes(b"VALUE = 2\n")
    frontend = source / "ui"
    frontend.mkdir()
    (frontend / "index.js").write_text('version="1.0.0"', "utf-8")
    (frontend / "package.json").write_text(
        json.dumps({"scripts": {"build": "node build.cjs"}}),
        "utf-8",
    )
    (frontend / "build.cjs").write_text(
        "const fs=require('node:fs'); const path=require('node:path');\n"
        "const manifest=JSON.parse(fs.readFileSync("
        "path.join(__dirname,'../plugin.json'),'utf8'));\n"
        "fs.writeFileSync(path.join(__dirname,'index.js'),"
        "'version='+JSON.stringify(manifest.version));\n",
        "utf-8",
    )
    (repo / ".gitignore").write_text("dist/\n", "utf-8")
    remote_git = tmp_path / "remote.git"
    for arguments in (
        ["init", "--bare", str(remote_git)],
        ["init", "-b", "main"],
        ["config", "user.name", "Release test"],
        ["config", "user.email", "test@example.com"],
        ["add", "."],
        ["commit", "-m", "initial"],
        ["remote", "add", "origin", str(remote_git)],
        ["push", "origin", "main"],
    ):
        subprocess.run(
            ["git", *arguments],
            cwd=repo,
            check=True,
            capture_output=True,
        )
    dist = repo / "dist/app"
    subprocess.run(
        [
            sys.executable,
            str(REPO_ROOT / "scripts/pack/generate_plugin_metadata.py"),
            "--plugins-root",
            str(repo / "plugins"),
            "--dist",
            str(dist),
            "--metadata-out",
            str(dist / "index.json"),
            "--cdn-prefix",
            "/files/plugins",
            "--only",
            "release-app",
        ],
        check=True,
        capture_output=True,
    )
    index = json.loads((dist / "index.json").read_text("utf-8"))
    row = next(iter(index["files"].values()))
    remote = {
        "oss://release-test/metadata/plugins/index.json": json.dumps(
            index,
        ).encode(),
        f"oss://release-test{row['url']}": b"previous immutable package",
    }
    uploader = _upload_module()
    uploads = _mock_oss_transport(monkeypatch, uploader, remote)
    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack"))
    spec = spec_from_file_location(
        "app_version_cli_test",
        REPO_ROOT / "scripts/pack/prepare_plugin_versions.py",
    )
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    monkeypatch.setattr(
        module,
        "_oss",
        uploader._oss,  # pylint: disable=protected-access
    )
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "prepare_plugin_versions.py",
            "--repo",
            str(repo),
            "--dist",
            str(dist),
            "--bucket",
            "release-test",
            "--commit",
            "--branch",
            "main",
            "--repack",
        ],
    )
    module.main()
    assert not uploads
    assert json.loads((source / "plugin.json").read_text("utf-8")) == {
        **manifest,
        "version": "1.0.1",
    }
    new_index = json.loads((dist / "index.json").read_text("utf-8"))
    new_row = next(iter(new_index["files"].values()))
    assert new_row["version"] == "1.0.1"
    archives = list(dist.rglob("*.zip"))
    assert len(archives) == 1
    with zipfile.ZipFile(archives[0]) as package:
        assert package.read("release-app/plugin.py") == b"VALUE = 2\n"
        assert package.read("release-app/ui/index.js") == b'version="1.0.1"'
        assert json.loads(package.read("release-app/plugin.json")) == {
            **manifest,
            "version": "1.0.1",
        }
    published_manifest = subprocess.check_output(
        [
            "git",
            "--git-dir",
            str(remote_git),
            "show",
            "main:plugins/apps/release-app/plugin.json",
        ],
    )
    assert json.loads(published_manifest)["version"] == "1.0.1"


def test_channel_catalog_writer_uses_the_shared_production_lock_and_bucket():
    channel = yaml.safe_load(_workflow("channel-release.yml"))
    plugins = yaml.safe_load(_workflow("plugins-release.yml"))
    guard = yaml.safe_load(_workflow("plugin-release-guard.yml"))
    shared = "oss-production-metadata"
    for workflow, writers in (
        (channel, ("publish", "publish-catalog")),
        (plugins, ("upload-oss", "publish-catalog")),
    ):
        for writer in writers:
            assert workflow["jobs"][writer]["concurrency"]["group"] == shared
    assert guard["jobs"]["verify"]["concurrency"]["group"] == (
        "${{ inputs.check-only && format('plugins-preflight-{0}', "
        "github.run_id) || 'oss-production-metadata' }}"
    )
    assert (
        channel["env"]["OSS_BUCKET"]
        == "${{ vars.OSS_BUCKET || 'ugsci-download' }}"
    )


@pytest.mark.parametrize(
    ("previous", "previous_stable", "candidate", "allowed", "expected_stable"),
    [
        ("2.3.1b2", None, "2.3.1b10", True, None),
        ("2.3.1", None, "2.3.1", True, "2.3.1"),
        ("2.3.1", None, "2.3.1b10", False, None),
        ("2.3.0", None, "2.3.1b1", True, "2.3.0"),
        ("2.3.1b4", "2.3.0", "2.3.1b5", True, "2.3.0"),
        ("2.3.1b4", "2.3.0", "2.3.1", True, "2.3.1"),
        ("2.3.1b4", "2.3.1b1", "2.3.1b5", False, None),
        ("2.3.1b4", "2.4.0", "2.3.1b5", False, None),
    ],
)
def test_core_latest_monotonic_check_runs_before_promotion(
    tmp_path,
    previous,
    previous_stable,
    candidate,
    allowed,
    expected_stable,
):
    jobs = yaml.safe_load(_workflow("release-resume.yml"))["jobs"]
    step = next(
        s["run"]
        for s in jobs["promote-release-metadata"]["steps"]
        if s.get("name")
        == "Promote core version and component pointers atomically"
    )
    command = 'python - "$RUNNER_TEMP/previous-core-latest.json"'
    assert step.index(command) < step.index(
        "printf '%s\\t%s\\t%s\\n' 'ugsci-core-latest.json'",
    )
    check = step.split(command + " <<'PY'\n", 1)[1].split("\nPY", 1)[0]
    old = {"version": previous}
    if previous_stable is not None:
        old["stable_version"] = previous_stable
    (tmp_path / "previous.json").write_text(json.dumps(old))
    manifest = tmp_path / "ugsci-core-latest.json"
    manifest.write_text(json.dumps({"version": candidate}))
    result = subprocess.run(
        [sys.executable, "-", "previous.json"],
        input=check,
        cwd=tmp_path,
        text=True,
        capture_output=True,
        check=False,
    )
    assert (result.returncode == 0) is allowed, result.stderr
    assert (
        json.loads(manifest.read_bytes()).get("stable_version")
        == expected_stable
    )


def test_standalone_dispatch_checks_signed_component_versions(monkeypatch):
    import base64
    from cryptography.exceptions import InvalidSignature
    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey,
    )

    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack-tauri"))
    from component_common import canonical_json
    from preflight_component_release import check_request

    key = Ed25519PrivateKey.generate()
    raw = canonical_json(
        {
            "target": "windows-x86_64",
            "components": {"backend": {"version": "2.3.1b3.post1"}},
        },
    )

    def signature(data):
        return base64.b64encode(key.sign(data)).decode("ascii")

    pointer = {
        "schema_version": 1,
        "target": "windows-x86_64",
        "release_version": "v2.3.1-beta.3",
        "manifest_size": len(raw),
        "manifest_sha256": hashlib.sha256(raw).hexdigest(),
        "manifest_signature": signature(raw),
    }
    pointer["signature"] = signature(canonical_json(pointer))
    request = {
        "target": "windows-x86_64",
        "release_version": "2.3.1b3",
        "component": "backend",
        "component_version": "2.3.1b3.post2",
        "source_mode": "backend",
    }

    def check(**changes):
        check_request(pointer, raw, key.public_key(), **{**request, **changes})

    check()
    for invalid in (
        {"target": "macos-aarch64"},
        {"release_version": "2.3.1b2"},
        {"component": "missing"},
        {"component_version": "2.3.1b3.post1"},
        {"component_version": "2.3.1b3.post2+unknown"},
    ):
        with pytest.raises(ValueError):
            check(**invalid)
    with pytest.raises(ValueError, match="manifest"):
        check_request(pointer, raw + b" ", key.public_key(), **request)
    pointer["release_version"] = "v2.3.1-beta.5"
    with pytest.raises(InvalidSignature):
        check(release_version="2.3.1b5")


def test_standalone_host_verification_precedes_oss_upload():
    workflow = yaml.safe_load(_workflow("component-release.yml"))
    assert "concurrency" not in workflow
    jobs = workflow["jobs"]
    assert jobs["promote-standalone"]["concurrency"] == {
        "group": "oss-production-metadata",
        "cancel-in-progress": False,
        "queue": "max",
    }
    assert all(
        "concurrency" not in job
        for name, job in jobs.items()
        if name != "promote-standalone"
    )
    steps = jobs["build-components"]["steps"]
    names = [s.get("name") for s in steps]
    resolve = names.index("Resolve current desktop release for this platform")
    checkout = names.index("Check out the advertised desktop sources")
    preflight = names.index(
        "Validate the selected component against the signed baseline",
    )
    assert resolve < preflight < checkout
    assert "preflight_component_release.py" in steps[preflight]["run"]
    verify = names.index(
        "Verify standalone release against the published desktop host",
    )
    checkpoint = names.index(
        "Bind validated standalone files to this run and source",
    )
    assert resolve < checkout < verify < checkpoint
    publish = jobs["publish-components"]
    assert "build-components" in publish["needs"]
    publish_steps = [s.get("name") for s in publish["steps"]]
    assert (
        publish_steps.index("Verify the saved publication before using OSS")
        < publish_steps.index("Check the saved baseline before uploading")
        < publish_steps.index("Upload immutable component artifacts first")
        < publish_steps.index("Verify artifacts exist on OSS")
        < publish_steps.index("Publish signed component manifest last")
    )
    assert all(
        steps[n]["if"]
        == "inputs.upload_to_oss || env.SELECTED_COMPONENT != ''"
        for n in (resolve, checkout)
    )
    assert "!inputs.dry_run" in steps[verify]["if"]
    client = jobs["verify-installed-client"]["steps"]
    client_names = [step.get("name") for step in client]
    assert client_names.index(
        "Verify candidate checkpoint before resolving desktop code",
    ) < client_names.index(
        "Resolve tested desktop commit",
    )
    assert (
        steps[checkout]["with"]["ref"]
        == "${{ steps.published-desktop.outputs.sha }}"
    )
    assert (
        'git ls-remote --exit-code origin "$ref" "$ref^{}"'
        in steps[resolve]["run"]
    )
    assert "inputs.upload_to_oss" in publish["if"]
    assert "needs.build-components.result == 'success'" in publish["if"]
    assert "needs.verify-installed-client.result == 'success'" in publish["if"]
    native = jobs["verify-installed-client"]
    assert (
        "verify_installed_component_upgrade.py" in native["steps"][-1]["run"]
    )
    for stage in (native, publish):
        assert stage["steps"][0]["with"]["ref"] == "${{ github.workflow_sha }}"
        archive = next(
            step["with"]
            for step in stage["steps"]
            if step.get("uses") == "actions/download-artifact@v4"
        )
        assert archive["artifact-ids"] == (
            "${{ needs.build-components.outputs[matrix.target] || '0' }}"
        )
        assert archive["merge-multiple"] is True
    guard = steps[verify]
    assert "merge_standalone_release.py" in guard["run"]
    assert (
        guard["env"]["COMPONENT_SIGNING_PRIVATE_KEY"]
        == "${{ secrets.COMPONENT_SIGNING_PRIVATE_KEY }}"
    )
    assert (
        "--desktop-source .published-desktop --standalone-manifests"
        in guard["run"]
    )
    assert '--local "$pointer" --remote "$remote_pointer"' in guard["run"]


@pytest.mark.parametrize("existing", [False, True])
def test_channel_catalog_readback_failure_restores_indexes(
    monkeypatch,
    existing,
    desktop_index,
):
    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack"))
    from patch_main_index import publish_channel_indexes

    workflow = _workflow("channel-release.yml")
    assert "publish_channel_indexes(store," in workflow
    plugin, main = "metadata/plugins/index.json", "metadata/index.json"
    originals = (
        {plugin: b'{"files":{}}', main: b'{"products":{}}'} if existing else {}
    )
    originals["metadata/apps/desktop/index.json"] = desktop_index(
        "2.3.1b3",
        "2.3.1b4",
    )
    objects = dict(originals)
    writes = []

    def put(key, data, headers):
        assert headers is not None
        writes.append(key)
        objects[key] = b"partial" if key == main and len(writes) == 2 else data

    store = SimpleNamespace(
        read=objects.get,
        bucket=SimpleNamespace(put_object=put, delete_object=objects.pop),
    )
    with pytest.raises(RuntimeError, match="read-back mismatch"):
        publish_channel_indexes(store, {"files": {"demo": {}}})
    assert writes[:2] == [plugin, main]
    assert objects == originals

    publish_channel_indexes(store, {"files": {"demo": {}}})
    assert (
        json.loads(objects[main])["products"]["plugins"]["index_url"]
        == "/" + plugin
    )
    # A runner killed after writing the sub-index leaves the main link missing.
    objects.pop(main)
    before = len(writes)
    publish_channel_indexes(store, {"files": {"demo": {}}})
    assert writes[before:] == [main]
    assert (
        json.loads(objects[main])["products"]["plugins"]["index_url"]
        == "/" + plugin
    )
    before = len(writes)
    publish_channel_indexes(
        store,
        {"files": {"demo": {}}, "updated_at": "rebuilt"},
    )
    assert len(writes) == before
    published_main = objects[main]
    count = len(writes)
    publish_channel_indexes(store, {"files": {"another": {}}})
    assert writes[count:] == [plugin]
    assert objects[main] == published_main
    assert set(json.loads(objects[plugin])["files"]) == {"demo", "another"}

    # A read outage after a successful write must not prevent restoration.
    snapshot = dict(objects)
    count = len(writes)

    def read(key):
        if len(writes) > count:
            raise OSError("catalog reads unavailable")
        return objects.get(key)

    store.read = read
    with pytest.raises(RuntimeError, match="Catalog restore failed"):
        publish_channel_indexes(store, {"files": {"third": {}}})
    assert objects == snapshot


@pytest.mark.parametrize(
    "name",
    ["plugins", "apps", "creator", "uproject", "qwenpaw-data"],
)
def test_independent_catalog_publish_uses_selected_bucket(
    name,
    tmp_path,
    monkeypatch,
    desktop_index,
):
    import shlex

    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack"))
    import publish_plugin_indexes as publisher

    workflow = yaml.safe_load(_workflow(f"{name}-release.yml"))
    writer = workflow["jobs"][
        "publish-catalog" if name == "plugins" else "publish"
    ]
    assert writer["concurrency"]["group"] == "oss-production-metadata"
    step = next(
        s
        for s in writer["steps"]
        if s.get("name") == "Publish and verify catalog indexes"
    )
    command = step["run"].split("scripts/pack/publish_plugin_indexes.py ")[1]
    if name == "plugins":
        # Bash expands the empty options array to zero arguments by default.
        assert '"${options[@]}"' in command
        command = command.replace('"${options[@]}"', "")
    args = shlex.split(command.replace(chr(92) + chr(10), " "))
    index = tmp_path / "index.json"
    index.write_text('{"files": {}}', encoding="utf-8")
    assert args[:3] == [
        "dist/plugins/index.json",
        "--bucket",
        "$OSS_BUCKET",
    ]
    args[:3] = [str(index), "--bucket", "fork-bucket"]
    objects = {
        "metadata/apps/desktop/index.json": desktop_index(
            "2.3.1b3",
            "2.3.1b4",
        ),
        "metadata/plugins/index.json": json.dumps(
            {"files": {"old": {"plugin_id": "computer-use-tool"}}},
        ).encode(),
    }

    def connect(bucket):
        assert bucket == "fork-bucket"
        return SimpleNamespace(
            read=objects.get,
            bucket=SimpleNamespace(
                put_object=lambda key, data, **_: objects.update({key: data}),
            ),
        )

    monkeypatch.setattr(publisher, "CatalogStore", connect)
    publisher.main(args)
    merged = json.loads(objects["metadata/plugins/index.json"])
    assert json.loads(index.read_bytes()) == merged
    assert "old" in merged["files"]
    assert json.loads(objects["metadata/index.json"])["products"]["plugins"]


def test_stale_draft_preflight_fails_closed_before_finalize(monkeypatch):
    jobs = yaml.safe_load(_workflow("release-resume.yml"))["jobs"]
    step = next(
        s
        for s in jobs["resolve"]["steps"]
        if s.get("name")
        == "Reject a stale draft before building or publishing it"
    )
    assert "was_draft" in step["if"] and "resolve" in jobs["finalize"]["needs"]
    final_steps = jobs["finalize"]["steps"]
    publish = next(
        i
        for i, item in enumerate(final_steps)
        if item.get("name") == "Publish the release"
    )
    final_guard = next(s for s in final_steps if s.get("name") == step["name"])
    assert final_steps.index(final_guard) < publish
    for guard, source in (
        (step, "steps.pick"),
        (final_guard, "needs.resolve"),
    ):
        assert f"{source}.outputs.was_draft" in guard["if"]
        assert f"{source}.outputs.tag" in guard["env"]["TAG"]
    assert final_guard["run"] == step["run"]
    assert (
        jobs["finalize"]["concurrency"]
        == jobs["promote-release-metadata"]["concurrency"]
    )
    code = step["run"].split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]

    from subprocess import CompletedProcess

    diagnostic = ""

    def download(args, **_kwargs):
        assert args[-2] == "oss://fixture/metadata/ugsci-core-latest.json"
        if diagnostic:
            return CompletedProcess(args, 1, "", diagnostic)
        Path(args[-1]).write_text('{"version":"2.1.0"}', encoding="utf-8")
        return CompletedProcess(args, 0, "", "")

    monkeypatch.setattr("subprocess.run", download)
    for key in ("OSSUTIL", "OSS_CONFIG", "OSS_BUCKET"):
        monkeypatch.setenv(key, "fixture")
    monkeypatch.setenv("TAG", "v2.0.0")
    with pytest.raises(SystemExit, match="stale"):
        exec(code, {})
    monkeypatch.setenv("TAG", "v2.1.0")
    exec(code, {})
    diagnostic = "ErrorCode=NoSuchKey"
    exec(code, {})
    diagnostic = "ErrorCode=AccessDenied"
    with pytest.raises(RuntimeError, match="AccessDenied"):
        exec(code, {})


def test_selected_market_publication_checks_actual_archives(
    tmp_path,
    monkeypatch,
):
    root, files = _pack_upload_fixture(tmp_path)
    uploader = _upload_module()
    remote = {}
    writes = _mock_oss_transport(monkeypatch, uploader, remote)
    with pytest.raises(ValueError, match="Expected release IDs"):
        uploader.upload_artifacts(root, "test", expected_ids={"azure-bot"})
    assert not writes
    # A valid ZIP digest can still accompany the wrong manifest version.
    next(iter(files.values()))["version"] = "99.0.0"
    (root / "index.json").write_text(json.dumps({"files": files}), "utf-8")
    with pytest.raises(ValueError, match="identity"):
        uploader.upload_artifacts(
            root,
            "test",
            expected_ids={"azure-bot", "release-hub"},
        )
    assert not writes


@pytest.mark.parametrize("identifier", ["gpt-image2-tool", "qwen-image-tool"])
def test_selected_image_tool_produces_one_compatible_market_zip(
    tmp_path,
    identifier,
):
    dist = tmp_path / "dist"
    subprocess.run(
        [
            sys.executable,
            "scripts/pack/generate_plugin_metadata.py",
            "--dist",
            str(dist),
            "--only",
            identifier,
            "--exclude-apps",
        ],
        cwd=REPO_ROOT,
        check=True,
    )
    [(path, _relative)] = _upload_module().artifact_plan(
        dist,
        expected_ids={identifier},
        reject_apps=True,
    )
    with zipfile.ZipFile(path) as package:
        manifest = json.loads(package.read(identifier + "/plugin.json"))
        assert package.read(identifier + "/" + manifest["entry"]["backend"])
        assert manifest["qwenpaw_version"]["max"] == "3.0.0"


def test_manual_channel_release_packs_exact_requested_driver(tmp_path):
    import os

    workflow = yaml.safe_load(_workflow("channel-release.yml"))
    assert workflow["jobs"]["publish"]["needs"] == "prepare-archives"
    steps = workflow["jobs"]["prepare-archives"]["steps"]
    script = next(
        s["run"] for s in steps if s.get("name") == "Pack official channels"
    )
    script = script.split("<<'PY'\n", 1)[1].rsplit("\nPY", 1)[0]
    dist = tmp_path / "channel"
    script = script.replace("dist/plugins", dist.as_posix())
    # iMessage is an official channel installed separately.
    subprocess.run(
        [sys.executable, "-"],
        input=script,
        text=True,
        check=True,
        cwd=REPO_ROOT,
        env={
            **os.environ,
            "GITHUB_EVENT_NAME": "workflow_dispatch",
            "CHANNEL_ID": "imessage",
        },
    )
    [(archive, _relative)] = _upload_module().artifact_plan(
        dist,
        expected_ids={"imessage"},
    )
    with zipfile.ZipFile(archive) as package:
        assert (
            json.loads(package.read("imessage/channel.json"))["channel_key"]
            == "imessage"
        )


def test_component_readback_checks_each_same_named_delta(tmp_path):
    import os
    import shutil

    workflow = yaml.safe_load(_workflow("component-release.yml"))
    steps = workflow["jobs"]["publish-components"]["steps"]
    step = next(
        s for s in steps if s.get("name") == "Verify artifacts exist on OSS"
    )
    keys = []
    for payload in (b"first", b"other"):
        digest = hashlib.sha256(payload).hexdigest()
        key = f"artifacts/components/windows-x86_64/backend/{digest}/delta.zip"
        keys.append(key)
        for root in ("component-release", "oss"):
            path = tmp_path / root / key
            path.parent.mkdir(parents=True)
            path.write_bytes(payload)

    mock = r"""
ossutil() {
  [[ "$1" == cp && "$2" == oss://bucket/* ]] || return 2
  [[ ! -e "$3" ]] || return 3
  local key="${2#oss://bucket/}"
  printf '%s\n' "$key" >> "$fixture/reads"
  cp "$fixture/oss/$key" "$3"
}
export -f ossutil
export fixture="$PWD"
export TMPDIR="$PWD"
"""
    transfer = Path("scripts/pack/transfer_component_artifacts.sh")
    (tmp_path / transfer.parent).mkdir(parents=True)
    shutil.copyfile(REPO_ROOT / transfer, tmp_path / transfer)
    script = tmp_path / "verify.sh"
    script.write_text(mock + step["run"], encoding="utf-8", newline="\n")
    bash = (
        str(
            Path(os.environ.get("ProgramFiles", "C:/Program Files"))
            / "Git/bin/bash.exe",
        )
        if os.name == "nt"
        else "bash"
    )
    environment = {**os.environ, "OSS_BUCKET": "bucket", "RUNNER_TEMP": "."}
    for corrupt_key in (None, *keys):
        if corrupt_key:
            target = tmp_path / "oss" / corrupt_key
            original = target.read_bytes()
            target.write_bytes(b"X" * len(original))
        result = subprocess.run(
            [bash, "-e", script.name],
            cwd=tmp_path,
            env=environment,
            text=True,
            capture_output=True,
            check=False,
        )
        assert (result.returncode == 0) == (corrupt_key is None), result.stderr
        reads = tmp_path / "reads"
        if corrupt_key:
            assert corrupt_key in reads.read_text().splitlines()
            target.write_bytes(original)
        else:
            assert sorted(reads.read_text().splitlines()) == sorted(keys)
        reads.unlink()


def test_standalone_two_platform_promotion_recovers_uncertain_second_write(
    tmp_path,
    monkeypatch,
):
    import base64
    import os
    import shutil

    from cryptography.hazmat.primitives.asymmetric.ed25519 import (
        Ed25519PrivateKey,
    )

    workflow = yaml.safe_load(_workflow("component-release.yml"))
    monkeypatch.syspath_prepend(str(REPO_ROOT / "scripts/pack-tauri"))
    from component_common import canonical_json

    job = workflow["jobs"]["promote-standalone"]
    assert set(job["needs"]) == {"prepare-source", "publish-components"}
    command = job["steps"][-1]["run"]
    script = tmp_path / "run.sh"
    # Use local files as OSS objects. Fail after writing the second pointer.
    mock = r"""
ossutil() {
  local from="${2:-}" to="${3:-}"
  from="${from#oss://bucket/}"; to="${to#oss://bucket/}"
  case "$1" in
    config) return 0 ;;
    rm) rm -f "$from"; return ;;
    cp) cp "$from" "$to" || return
        if [[ "$from" == *staging-* &&
              "$to" == *macos-aarch64.current.json && -f fail-once ]]; then
          rm fail-once; return 1
        fi ;;
    *) return 1 ;;
  esac
}
python() { "$AUDIT_PYTHON" "$AUDIT_ROOT/$1" "${@:2}"; }
"""
    script.write_text(mock + command, encoding="utf-8", newline="\n")
    # This test-only seed produces a Base64 public key beginning with '/'.
    key = Ed25519PrivateKey.from_private_bytes((4).to_bytes(32, "big"))

    def encode(data):
        return base64.b64encode(data).decode("ascii")

    targets = ["windows-x86_64", "macos-aarch64"]
    live = tmp_path / "metadata/components/stable"
    live.mkdir(parents=True)
    for target in targets:
        pair = (
            tmp_path
            / "verified-pointers"
            / ("pending-component-pointer-" + target)
        )
        pair.mkdir(parents=True)
        for i, side in enumerate(("before", "after"), 1):
            pointer = {
                "schema_version": 1,
                "target": target,
                "release_id": side,
                "release_sequence": i,
                "release_attempt": 1,
                "release_version": "2.3.1b3",
            }
            unsigned = canonical_json(pointer)
            pointer["signature"] = encode(key.sign(unsigned))
            (pair / (side + ".json")).write_text(json.dumps(pointer))
        shutil.copyfile(
            pair / "before.json",
            live / (target + ".current.json"),
        )
    environment = {
        **os.environ,
        "AUDIT_PYTHON": Path(sys.executable).as_posix(),
        "AUDIT_ROOT": REPO_ROOT.as_posix(),
        # Git Bash otherwise converts Base64 values starting with '/' to paths
        # when it launches native Python. The production runner uses Linux.
        "MSYS2_ENV_CONV_EXCL": ";".join(
            filter(
                None,
                (
                    os.environ.get("MSYS2_ENV_CONV_EXCL"),
                    "COMPONENT_SIGNING_PUBLIC_KEY",
                    "COMPONENT_SIGNING_PRIVATE_KEY",
                ),
            ),
        ),
        "OSS_ENDPOINT": "local",
        "OSS_ACCESS_KEY_ID": "test",
        "OSS_ACCESS_KEY_SECRET": "test",
        "OSS_BUCKET": "bucket",
        "COMPONENT_SIGNING_PUBLIC_KEY": encode(
            key.public_key().public_bytes_raw(),
        ),
        "COMPONENT_SIGNING_PRIVATE_KEY": encode(key.private_bytes_raw()),
        "RUNNER_TEMP": ".",
        "SELECTED_TARGET": "all",
        "GITHUB_RUN_ID": "1",
        "GITHUB_RUN_ATTEMPT": "1",
    }
    bash = (
        str(
            Path(os.environ.get("ProgramFiles", "C:/Program Files"))
            / "Git/bin/bash.exe",
        )
        if os.name == "nt"
        else "bash"
    )
    # Another run promoted the second platform while this one was building.
    # A stale candidate must leave both current pointers and staging clean.
    previous = live / "macos-aarch64.current.json"
    original = previous.read_bytes()
    newer = json.loads(original)
    del newer["signature"]
    newer.update(release_sequence=3, release_id="concurrent")
    newer["signature"] = encode(key.sign(canonical_json(newer)))
    previous.write_text(json.dumps(newer), encoding="utf-8")
    stale = subprocess.run(
        [bash, script.name],
        cwd=tmp_path,
        env=environment,
        capture_output=True,
        text=True,
        check=False,
    )
    assert stale.returncode != 0
    assert "Published baseline changed" in stale.stdout
    assert json.loads(previous.read_bytes()) == newer
    assert (
        json.loads((live / "windows-x86_64.current.json").read_bytes())[
            "release_id"
        ]
        == "before"
    )
    assert not list(live.glob("*.staging-*"))
    previous.write_bytes(original)

    (tmp_path / "fail-once").touch()
    for exit_code, expected in ((1, "before"), (0, "after"), (0, "after")):
        result = subprocess.run(
            [bash, script.name],
            cwd=tmp_path,
            env=environment,
            capture_output=True,
            text=True,
            check=False,
        )
        assert result.returncode == exit_code, result.stderr
        assert not (tmp_path / "fail-once").exists(), result.stderr
        assert all(
            json.loads((live / (t + ".current.json")).read_bytes())[
                "release_id"
            ]
            == expected
            for t in targets
        )


def test_release_job_conditions_handle_resume_and_skipped_uploads():
    """Execute conditions for fresh, resumed and partial release runs."""
    import itertools
    import re
    import shutil

    jobs = yaml.safe_load(_workflow("release-resume.yml"))["jobs"]
    expressions = {
        name: re.sub(
            r"\bneeds\.([\w-]+)\.",
            r'needs["\1"].',
            jobs[name]["if"][3:-2].strip(),
        )
        for name in ("publish-desktop", "publish-components", "finalize")
    }
    cases = []
    for was_draft, dry_run, reuse in itertools.product(
        ("true", "false"),
        (True, False),
        (True, False),
    ):
        cases.append(
            {
                "checks": ["publish-desktop", "publish-components"],
                "inputs": {
                    "dry_run": dry_run,
                    "artifacts_run_id": "123" if reuse else "",
                },
                "needs": {
                    name: {
                        "result": (
                            "skipped"
                            if reuse and name.startswith("build-")
                            else "success"
                        ),
                        "outputs": {"was_draft": was_draft},
                    }
                    for name in jobs["publish-components"]["needs"]
                },
                "cancelled": False,
            },
        )
    # Upload failures, skipped tests and cancellation must block finalization.
    for job in jobs["finalize"]["needs"]:
        for result in ("success", "skipped", "failure", "cancelled"):
            cases.append(
                {
                    "checks": ["finalize"],
                    "inputs": {"dry_run": False, "artifacts_run_id": "123"},
                    "needs": {
                        name: {"result": result if name == job else "success"}
                        for name in jobs["finalize"]["needs"]
                    },
                    "cancelled": result == "cancelled",
                },
            )
    node = shutil.which("node")
    assert node, "Node is required to execute release workflow conditions"
    result = subprocess.run(
        [
            node,
            "-e",
            """
const fs = require('node:fs');
const vm = require('node:vm');
const {expressions, cases} = JSON.parse(fs.readFileSync(0, 'utf8'));
const results = cases.map(context => {
  const globals = {
    ...context,
    always: () => true,
    failure: () => Object.values(context.needs).some(
      dependency => dependency.result === 'failure'
    ),
    cancelled: () => context.cancelled
  };
  return Object.fromEntries(context.checks.map(name => [
    name, vm.runInNewContext(expressions[name], globals, {timeout: 1000})
  ]));
});
console.log(JSON.stringify(results));
""",
        ],
        input=json.dumps({"expressions": expressions, "cases": cases}),
        text=True,
        capture_output=True,
        check=False,
        timeout=30,
    )
    assert result.returncode == 0, result.stderr
    for case, actual in zip(cases, json.loads(result.stdout)):
        needs = case["needs"]
        # Missing dependencies in a case represent skipped upstream jobs.
        if "publish-desktop" in case["checks"]:
            assert actual["publish-desktop"] is True, case
            assert actual["publish-components"] is True, case
        else:
            expected = all(
                dependency["result"] == "success"
                for dependency in needs.values()
            )
            assert actual["finalize"] is expected, case


def _release_bash_probe(script, environment):
    import os
    import shutil

    if os.name == "nt":
        git = shutil.which("git")
        assert git, "Git for Windows is required for release shell checks"
        bash = next(
            (
                str(candidate)
                for root in Path(git).resolve().parents
                if (candidate := root / "usr/bin/bash.exe").is_file()
            ),
            None,
        )
        # Native jq.exe emits CRLF into Git Bash pipes. Linux/macOS jq uses
        # LF, which is what the production workflow's Ubuntu runner consumes.
        script = 'jq() { command jq "$@" | /usr/bin/tr -d "\\r"; }\n' + script
    else:
        bash = shutil.which("bash")
    assert bash and shutil.which("jq"), "Release shell checks require bash/jq"
    return subprocess.run(
        [bash, "-c", script],
        env={**os.environ, **environment},
        text=True,
        capture_output=True,
        check=False,
        timeout=30,
    )


@pytest.mark.parametrize(
    "paths,replacements,allowed",
    [
        ([{"filename": "RELEASING.md"}], False, True),
        (
            [{"filename": "scripts/pack-tauri/stage_node_runtime.py"}],
            False,
            False,
        ),
        (
            [{"filename": "scripts/pack-tauri/stage_node_runtime.py"}],
            True,
            True,
        ),
        (
            [{"filename": "scripts/pack-tauri/build_python_layers.py"}],
            False,
            False,
        ),
        (
            [{"filename": "scripts/pack-tauri/stage_desktop_components.py"}],
            False,
            False,
        ),
        ([{"filename": ".github/workflows/desktop-build.yml"}], False, False),
        (
            [{"filename": ".github/workflows/component-release.yml"}],
            False,
            False,
        ),
        (
            [
                {
                    "filename": "RELEASING.md",
                    "previous_filename": "src/qwenpaw/app.py",
                },
            ],
            False,
            False,
        ),
        ([{"filename": "RELEASING.md"}] * 300, False, False),
    ],
)
def test_release_reuse_executes_product_and_rename_guards(
    paths,
    replacements,
    allowed,
):
    workflow = yaml.safe_load(_workflow("release-resume.yml"))
    steps = workflow["jobs"]["resolve"]["steps"]
    script = next(step["run"] for step in steps if step.get("id") == "pick")
    function = script.split("validate_artifact_reuse_diff() {", 1)[1]
    function = (
        "validate_artifact_reuse_diff() {"
        + function.split(
            "verify_cleanup_only_failure() {",
            1,
        )[0]
    )
    response = json.dumps({"status": "ahead", "files": paths})
    prelude = (
        "set -euo pipefail\n"
        "gh() { printf '%s' \"$COMPARE_RESPONSE\"; }\n"
        "REPO=example/repo\n"
        "WINDOWS_ARTIFACTS_RUN_ID=1\nMACOS_ARTIFACTS_RUN_ID=2\n"
        "COMPONENTS_ARTIFACTS_RUN_ID=3\n"
    )
    checker = "scripts/pack/verify_desktop_artifact_reuse.py"
    probe = _release_bash_probe(
        prelude
        + function.replace(f".release-tools/{checker}", '"$REUSE_CHECKER"')
        + "\nvalidate_artifact_reuse_diff old new "
        + ("true" if replacements else "false"),
        {
            "COMPARE_RESPONSE": response,
            "REUSE_CHECKER": (REPO_ROOT / checker).as_posix(),
        },
    )
    assert (probe.returncode == 0) is allowed, probe.stdout + probe.stderr


@pytest.mark.parametrize("same_content", (True, False))
def test_release_draft_cleanup_executes_only_exact_desktop_deletes(
    tmp_path,
    same_content,
):
    """A retry verifies identical objects and preserves conflicting ones."""
    workflow = yaml.safe_load(_workflow("release-resume.yml"))
    assert "cleanup-draft-immutable-artifacts" not in workflow["jobs"]
    jobs = yaml.safe_load(_workflow("desktop-publish.yml"))["jobs"]
    start = "publish_immutable() {"
    end = "publish_metadata_immutable() {"
    script = next(
        step["run"]
        for step in jobs["upload-oss"]["steps"]
        if start in step.get("run", "")
    )
    function = start + script.split(start, 1)[1].split(end, 1)[0]
    remote = tmp_path / "published.zip"
    remote.write_bytes(b"published")
    candidate = tmp_path / "candidate.zip"
    candidate.write_bytes(b"published" if same_content else b"different")
    probe = _release_bash_probe(
        """set -euo pipefail
cd "$OBJECT_ROOT"
ossutil() {
    case "$1" in
        stat) test -f "$2" ;;
        cp) cp "$2" "$3" ;;
        *) exit 5 ;;
    esac
}
"""
        + function
        + "\npublish_immutable candidate.zip published.zip desktop",
        {"OBJECT_ROOT": tmp_path.as_posix()},
    )
    assert (probe.returncode == 0) is same_content, probe.stdout + probe.stderr
    assert remote.read_bytes() == b"published"


def test_renewal_tracks_one_issue_until_both_targets_verify():
    jobs = yaml.safe_load(_workflow("component-pointer-renewal.yml"))["jobs"]
    assert set(jobs["renew"]["strategy"]["matrix"]["target"]) == {
        "windows-x86_64",
        "macos-aarch64",
    }
    report = jobs["report"]
    assert report["needs"] == "renew"
    assert report["permissions"] == {"issues": "write"}
    assert "github.event.repository.default_branch" in report["if"]
    (step,) = report["steps"]
    assert step["env"]["RENEWAL_RESULT"] == "${{ needs.renew.result }}"
    script = step["with"]["script"]
    harness = r"""
const assert = require('node:assert/strict');
const issues = [];
const calls = [];
const api = {
  listForRepo() {},
  async create(data) {
    calls.push('create');
    issues.push({number: 7, state: 'open', ...data});
  },
  async update(data) {
    calls.push('update');
    assert.equal(data.issue_number, 7);
    Object.assign(issues[0], data);
  },
};
const github = {
  rest: {issues: api},
  async paginate(method, options) {
    assert.equal(method, api.listForRepo);
    assert.equal(options.creator, 'github-actions[bot]');
    return issues.filter(x => x.state === options.state);
  },
};
const context = {
  repo: {owner: 'fixture', repo: 'fixture'}, runId: 10,
  payload: {repository: {owner: {type: 'User'}}},
};
process.env.GITHUB_SERVER_URL = 'https://example.invalid';
process.env.GITHUB_RUN_ATTEMPT = '1';
(async () => {
  process.env.RENEWAL_RESULT = 'success';
  await report(github, context);
  process.env.RENEWAL_RESULT = 'failure';
  await report(github, context);
  await report(github, context);
  context.runId = 11;
  await report(github, context);
  assert.ok(issues[0].body.includes("/runs/11/attempts/1"));
  assert.deepEqual(calls, ['create', 'update']);
  assert.deepEqual(issues[0].assignees, ['fixture']);
  process.env.RENEWAL_RESULT = 'success';
  await report(github, context);
  assert.equal(issues[0].state, 'closed');
  assert.match(issues[0].body, /Recovery run/);
  await report(github, context);
  assert.equal(calls.length, 3);
})().catch(err => { console.error(err); process.exitCode = 1; });
"""
    subprocess.run(
        [
            "node",
            "-e",
            f"async function report(github, context) {{\n{script}\n}}\n"
            + harness,
        ],
        check=True,
    )
