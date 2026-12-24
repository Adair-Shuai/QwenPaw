# -*- coding: utf-8 -*-
"""Contracts for the visible Windows desktop update hand-off."""

import json
import shutil
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[3]
SOURCE = REPO_ROOT / "scripts" / "pack-tauri" / "windows_update_assistant.cs"
BUILD = (
    REPO_ROOT / "scripts" / "pack-tauri" / "build_windows_update_assistant.ps1"
)


def test_update_assistant_is_bundled_and_built_before_tauri() -> None:
    config = json.loads(
        (REPO_ROOT / "console" / "src-tauri" / "tauri.conf.json").read_text(
            encoding="utf-8",
        ),
    )
    build = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_win_pyinstaller.ps1"
    ).read_text(encoding="utf-8")

    assert "binaries" in config["bundle"]["resources"]
    assert "build_windows_update_assistant.ps1" in build
    assert build.index("build_windows_update_assistant.ps1") < build.index(
        "pnpm exec tauri build",
    )
    assert BUILD.is_file()


def test_layered_windows_build_skips_monolithic_nsis_bundle() -> None:
    build = (
        REPO_ROOT / "scripts" / "pack-tauri" / "build_win_pyinstaller.ps1"
    ).read_text(encoding="utf-8")

    assert '$env:QWENPAW_LAYERED_DESKTOP -match "^(1|true|yes)$"' in build
    assert (
        "pnpm exec tauri build --no-bundle "
        "--config src-tauri/tauri.version.conf.json"
    ) in build


def test_assistant_covers_visible_handoff_and_safe_install_stages() -> None:
    source = SOURCE.read_text(encoding="utf-8")

    assert "Shown += delegate { SignalReadyAndStart(); };" in source
    assert "File.WriteAllText(options.ReadyFile" in source
    assert '"Local\\\\UGSciDesktopUpdateAssistant"' in source
    opened = source.index("var package = File.Open(options.PackagePath")
    verified = source.index("VerifySha256(package, options.ExpectedSha256)")
    rewind = source.index("package.Position = 0;", verified)
    extracted = source.index("ExtractSafely(package, stagingRoot", rewind)
    assert opened < verified < rewind < extracted
    assert "new ZipArchive(package, ZipArchiveMode.Read, true)" in source
    assert "ZIP entry escapes the staging directory" in source
    assert "ZIP symbolic links are not allowed" in source
    assert "WaitForParent(options.ParentPid" in source
    assert (
        'Arguments = "--silent --deferred-commit --transaction-file "'
        in source
    )
    assert 'Verb = "runas"' in source
    assert "UseShellExecute = true" in source
    assert "Administrator approval was cancelled or could not be started." in (
        source
    )
    assert "ReadTransaction(transactionFile)" in source
    assert "RecoverInterruptedTransactions(stateRoot, options," in source
    assert (
        'Directory.GetFiles(stateDirectory, "install-transaction-*.json")'
        in source
    )
    assert "WaitForStartupHealth(" in source
    assert "CommitTransaction(transaction)" in source
    assert (
        "RollbackTransaction(transaction, launchedApplication, true," in source
    )
    assert (
        "RestorePreviousShortcuts(value, executable, value.install_dir)"
        in source
    )
    assert (
        "RepairApplicationShortcuts(installed, "
        "Path.GetDirectoryName(installed))" in source
    )
    assert (
        source.index("WaitForStartupHealth(markerBefore")
        < source.index(
            "CommitTransaction(transaction)",
        )
        < source.index("RepairApplicationShortcuts(installed")
    )
    assert (
        "RefreshShellIcons(executable, new[] { startMenu, desktop })" in source
    )
    assert (
        "RefreshShellIcons(executable, new[] { value.start_menu_shortcut_path"
        in source
    )
    assert 'DllImport("shell32.dll"' in source
    assert "Never leave InstallLocation empty" in source
    assert source.index("File.Move(value.transaction_file, receipt)") < (
        source.index("Directory.Delete(PathForIo(value.backup_dir), true)")
    )
    assert 'outcome = "rolled-back"' in source
    assert 'outcome = "rollback-failed"' in source
    assert "TryWriteFinalJournal(outcome, error.Message + rollback)" in source
    assert 'WriteJournal("installed"' in source
    assert 'WriteJournal("health-checked"' in source
    assert '"restarted" : "restarted-cleanup-pending"' in source
    assert "Process.Start(new ProcessStartInfo" in source


def test_assistant_trusts_working_dir_markers_and_hardens_recovery() -> None:
    source = SOURCE.read_text(encoding="utf-8")

    assert (
        'Environment.GetEnvironmentVariable("QWENPAW_WORKING_DIR")' in source
    )
    assert 'Environment.GetEnvironmentVariable("COPAW_WORKING_DIR")' in source
    assert 'candidate.StartsWith("~\\\\"' in source
    assert "Path.GetFullPath(candidate)" in source
    assert 'Path.Combine(root, "cache", "startup-complete.json")' in source
    assert "FindTrustedRegisteredInstallLocation()" in source
    assert '"UGSci Desktop", "QwenPaw Desktop", "QwenPaw"' in source
    assert 'const string backupPrefix = ".ug-b-"' in source
    assert (
        'const string legacyBackupPrefix = ".UGSci Desktop.backup-"' in source
    )
    assert 'Guid.TryParseExact(backupId, "N"' in source
    assert (
        'Path.Combine(Path.GetFullPath(expectedRoot), "UGSci Desktop.lnk")'
        in source
    )
    assert 'path + ".invalid-" + Guid.NewGuid().ToString("N")' in source


def test_assistant_restores_staged_transaction_and_windows_state() -> None:
    source = SOURCE.read_text(encoding="utf-8")

    for stage in ("prepared", "old-moved", "new-activated", "registered"):
        rejected = f'value.stage != "{stage}"' in source
        handled = f'value.stage == "{stage}"' in source
        assert rejected or handled
    assert (
        'value.stage == "prepared" && !Directory.Exists(value.backup_dir)'
        in source
    )
    assert "Infer that narrow" in source
    assert "RestorePreviousWindowsState(value)" in source
    assert (
        'Environment.SetEnvironmentVariable("Path", value.previous_user_path'
        in source
    )
    assert "previous_uninstall_key_path" in source
    assert "previous_uninstall_values" in source
    assert "Registry.CurrentUser.DeleteSubKeyTree(canonical, false)" in source
    assert (
        "Registry.CurrentUser.CreateSubKey(value.previous_uninstall_key_path)"
        in source
    )
    assert "ConvertRegistryValue(entry.value, kind)" in source
    assert "DeleteTransactionAndStaging(value)" in source


def test_tauri_waits_for_the_visible_ready_signal_before_exit() -> None:
    updates_path = REPO_ROOT / "console" / "src-tauri" / "src" / "updates.rs"
    updates = updates_path.read_text(encoding="utf-8")

    assert 'join("UGSciUpdateAssistant.exe")' in updates
    assert '.arg("--ready-file")' in updates
    assert "if ready_file.is_file()" in updates
    assert "did not show its window in time" in updates
    install_body = updates.split("fn install_cached_windows", 1)[1].split(
        "fn launch_windows_update_assistant",
        1,
    )[0]
    assert install_body.index(
        "launch_windows_update_assistant",
    ) < install_body.index("result?;")
    assert install_body.index("result?;") < install_body.index(
        "app.cleanup_before_exit()",
    )


def test_assistant_extracts_with_long_path_safe_io() -> None:
    source = SOURCE.read_text(encoding="utf-8")

    assert "private static string ToExtendedPath(string path)" in source
    assert "private static string PathForIo(string path)" in source
    assert "PathForIo(output)" in source
    assert "Unsafe ZIP entry path" in source
    assert 'segment == ".." || segment == "."' in source
    assert "Path.GetFullPath(Path.Combine(destination, name))" not in source
    assert '"UGSci", "u"' in source


def test_assistant_checks_expanded_package_space_before_extraction() -> None:
    source = SOURCE.read_text(encoding="utf-8")

    extract_body = source.split("private static void ExtractSafely(", 1)[1]
    assert "new DriveInfo(root).AvailableFreeSpace" in source
    assert "Math.Max(512L * 1024L * 1024L" in source
    assert "contentBytes * 0.05d" in source
    assert "Insufficient disk space on" in source
    size = extract_body.index("checked(total + Math.Max(0, entry.Length))")
    check = extract_body.index("EnsureFreeSpace(destination, total")
    create = extract_body.index("Directory.CreateDirectory(destination)")
    extract = extract_body.index("entry.Open()")
    assert size < check < create < extract


@pytest.fixture(name="compiled_assistant", scope="module")
def build_assistant_fixture(tmp_path_factory):
    shell = shutil.which("powershell.exe")
    if not shell:
        pytest.skip("requires Windows .NET Framework")
    exe = tmp_path_factory.mktemp("assistant") / "assistant.exe"
    subprocess.run(
        [
            shell,
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(BUILD),
            "-OutputPath",
            str(exe),
        ],
        check=True,
    )
    return shell, exe


def test_compiled_assistant_accepts_deferred_setup_layout(
    tmp_path,
    compiled_assistant,
):
    shell, exe = compiled_assistant
    script = tmp_path / "check.ps1"
    script.write_text(
        r"""
param($exe, $workspace)
$ErrorActionPreference = "Stop"
$assembly = [Reflection.Assembly]::Load([IO.File]::ReadAllBytes($exe))
$type = $assembly.GetType("UGSciUpdateAssistant+UpdateForm", $true)
$flags = [Reflection.BindingFlags]"NonPublic,Static"
$read = $type.GetMethod("ReadTransaction", $flags)
$guid = [guid]::NewGuid().ToString("N")
$programs = [Environment]::GetFolderPath("ProgramFiles")
$driveRoot = [IO.Path]::GetPathRoot($programs)
foreach ($parent in @($programs, $workspace, $driveRoot)) {
  $install = Join-Path $parent "UGSci"
  $receipt = @{
    schema_version = 2; stage = "prepared"; install_dir = $install
    backup_dir = (Join-Path $parent ".ug-b-$guid")
    staging_dir = (Join-Path $parent ".ug-i-$guid")
    previous_uninstall_values = @(
      @{ name="InstallLocation"; kind="String"; value=$install }
    )
  }
  $path = Join-Path $workspace "install-transaction.json"
  $receipt | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 $path
  $result = $read.Invoke($null, [object[]]@([string]$path))
  if ($result.install_dir -ne $install) {
    throw "Unexpected transaction target"
  }
}
""",
        encoding="utf-8-sig",
    )
    subprocess.run(
        [
            shell,
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(script),
            str(exe),
            str(tmp_path),
        ],
        check=True,
    )


def test_compiled_assistant_wait_and_rollback_cleanup(
    tmp_path,
    compiled_assistant,
):
    shell, exe = compiled_assistant
    probe = Path(__file__).with_name("windows_update_recovery_probe.ps1")
    installer = BUILD.with_name("create_windows_portable_installer.ps1")
    subprocess.run(
        [
            shell,
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(probe),
            str(exe),
            str(installer),
            str(tmp_path),
        ],
        check=True,
        timeout=45,
    )


def test_compiled_assistant_protected_install_and_cleanup_receipt(
    tmp_path,
    compiled_assistant,
):
    shell, exe = compiled_assistant
    probe = Path(__file__).with_name("windows_protected_install_probe.ps1")
    subprocess.run(
        [
            shell,
            "-NoProfile",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(probe),
            str(exe),
            str(tmp_path),
            str(BUILD.with_name("create_windows_portable_installer.ps1")),
        ],
        check=True,
        timeout=45,
    )


def test_compiled_interactive_installer_handoff(tmp_path, compiled_assistant):
    shell, exe = compiled_assistant
    probe = Path(__file__).with_name("windows_interactive_installer_probe.ps1")
    for culture in ("zh-CN", "en-US"):
        subprocess.run(
            [
                shell,
                "-NoProfile",
                "-Sta",
                "-ExecutionPolicy",
                "Bypass",
                "-File",
                str(probe),
                str(exe),
                str(tmp_path / culture),
                culture,
            ],
            check=True,
            timeout=60,
        )


def _run_windows_probe(shell, probe, source, workspace, timeout=90):
    subprocess.run(
        [
            shell,
            "-NoProfile",
            "-NonInteractive",
            "-Sta",
            "-ExecutionPolicy",
            "Bypass",
            "-File",
            str(Path(__file__).with_name(probe)),
            str(source),
            str(workspace),
        ],
        check=True,
        timeout=timeout,
    )


def test_compiled_automatic_update_health(tmp_path, compiled_assistant):
    shell, exe = compiled_assistant
    _run_windows_probe(
        shell,
        "windows_automatic_update_probe.ps1",
        exe,
        tmp_path,
    )


def test_windows_update_style_and_scaled_controls(
    tmp_path,
    compiled_assistant,
):
    shell, exe = compiled_assistant
    _run_windows_probe(
        shell,
        "windows_update_style_probe.ps1",
        exe,
        tmp_path,
        # One Windows process renders both languages at four scales and
        # checks all three palettes, including on a busy build machine.
        timeout=600,
    )
    images = list((tmp_path / "previews").glob("*.png"))
    assert len(images) == 8
    for image in images:
        assert image.read_bytes().startswith(b"\x89PNG\r\n\x1a\n")


def test_protected_setup_commit_and_restore(tmp_path, compiled_assistant):
    shell, _ = compiled_assistant
    _run_windows_probe(
        shell,
        "windows_setup_health_probe.ps1",
        SOURCE.with_name("create_windows_portable_installer.ps1"),
        tmp_path,
    )


def test_protected_update_launches_setup_directly(
    tmp_path,
    compiled_assistant,
):
    shell, _ = compiled_assistant
    _run_windows_probe(
        shell,
        "windows_direct_install_probe.ps1",
        SOURCE,
        tmp_path,
    )
