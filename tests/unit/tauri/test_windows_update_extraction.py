# -*- coding: utf-8 -*-
"""Execute the real Windows update extractor without opening installer UI."""

from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import sys
import zipfile

import pytest

ROOT = Path(__file__).resolve().parents[3]
SOURCE = ROOT / "scripts/pack-tauri/windows_update_assistant.cs"
pytestmark = pytest.mark.skipif(
    sys.platform != "win32",
    reason="Requires the desktop Windows .NET Framework runtime",
)
REFERENCES = (
    "System.dll",
    "System.Core.dll",
    "System.Drawing.dll",
    "System.Windows.Forms.dll",
    "System.IO.Compression.dll",
    "System.IO.Compression.FileSystem.dll",
    "System.Web.Extensions.dll",
)
HARNESS = r"""
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Web.Script.Serialization;

internal static class ExtractorProbe
{
    [STAThread]
    private static int Main(string[] args)
    {
        var assembly = Assembly.LoadFrom(args[0]);
        var owner = assembly.GetType("UGSciUpdateAssistant").GetNestedType(
            "UpdateForm", BindingFlags.NonPublic);
        if (args[1] == "--failed-update")
        {
            var optionsType = owner.DeclaringType.GetNestedType(
                "Options", BindingFlags.NonPublic);
            var options = Activator.CreateInstance(optionsType, true);
            optionsType.GetField("PackagePath").SetValue(options, args[2]);
            optionsType.GetField("ExpectedSha256").SetValue(options, args[3]);
            optionsType.GetField("TargetVersion").SetValue(options, "1.0");
            using (var form = (System.Windows.Forms.Form)
                Activator.CreateInstance(owner, new object[] { options }))
            {
                var handle = form.Handle;
                owner.GetMethod("RunUpdate",
                    BindingFlags.NonPublic | BindingFlags.Instance)
                    .Invoke(form, null);
                System.Windows.Forms.Application.DoEvents();
                foreach (System.Windows.Forms.Control c in form.Controls)
                    if (c.Name == "openLog" && c.Enabled &&
                        (c.Text == "Open log" || c.Text == "查看日志")) return 0;
                return 1;
            }
        }
        if (args[1] == "--recover")
        {
            try {
                var log = (Action<string>)Console.WriteLine;
                owner.GetMethod("RecoverInterruptedTransactions",
                    BindingFlags.NonPublic | BindingFlags.Static).Invoke(
                        null, new object[] { args[2], null, null, log });
                return 0;
            } catch (TargetInvocationException e) {
                Console.Error.WriteLine(e.InnerException.Message);
                return 1;
            }
        }
        if (args[1] == "--setup-diagnostics")
        {
            var flags = BindingFlags.NonPublic | BindingFlags.Static;
            var bootstrap = Assembly.LoadFrom(args[2])
                .GetType("PortableSetup");
            var started = DateTime.UtcNow;
            var setup = bootstrap.GetMethod("RunPowerShell", flags).Invoke(
                null, new object[] {
                    args[3], args[4], new string[0], false, null });
            var log = new List<string>();
            var read = owner.GetMethod("ReadSetupFailure", flags);
            int pid = Process.GetCurrentProcess().Id;
            object[] call = {
                args[3], pid, started, new Action<string>(log.Add) };
            string reason = (string)read.Invoke(null, call);
            call[2] = started.AddDays(1);
            string missing = (string)read.Invoke(null, call);
            var resultType = setup.GetType();
            Console.WriteLine(new JavaScriptSerializer().Serialize(new {
                reason, missing, log,
                code = resultType.GetField("ExitCode").GetValue(setup),
                detail = resultType.GetField("ErrorDetail").GetValue(setup)
            }));
            return 0;
        }
        if (args[1] == "--shortcuts")
        {
            var flags = BindingFlags.NonPublic | BindingFlags.Static;
            var repair = owner.GetMethod("RepairApplicationShortcuts", flags);
            var create = owner.GetMethod("CreateShortcut", flags);
            string executable = Path.Combine(args[2], "UGSci.exe");
            File.WriteAllText(executable, "isolated shortcut fixture");
            string desktop = Path.Combine(args[2], "Desktop", "UGSci.lnk");
            string legacy = Path.Combine(args[2], "Desktop",
                "UGSci Desktop.lnk");
            string start = Path.Combine(args[2], "AppData", "Microsoft",
                "Windows", "Start Menu", "Programs", "UGSci.lnk");
            if (args[3] != "none")
                create.Invoke(null, new object[] {
                    args[3] == "current" ? desktop : legacy,
                    args[3] == "unrelated" ? Path.Combine(args[2], "other.exe")
                        : executable, args[2] });
            repair.Invoke(null, new object[] { executable, args[2] });
            Console.WriteLine(new JavaScriptSerializer().Serialize(new {
                desktop = File.Exists(desktop), legacy = File.Exists(legacy),
                start = File.Exists(start)
            }));
            return 0;
        }
        var method = owner.GetMethod("ExtractSafely",
            BindingFlags.NonPublic | BindingFlags.Static);
        var progress = new List<int>();
        Action<int, string> report = delegate(int percent, string name) {
            progress.Add(percent);
        };
        var before = GC.GetAllocatedBytesForCurrentThread();
        int gen2 = GC.CollectionCount(2);
        var clock = Stopwatch.StartNew();
        string failure = null;
        try {
            using (var package = File.OpenRead(args[1]))
                method.Invoke(null, new object[] { package, args[2], report });
        }
        catch (TargetInvocationException error) {
            failure = error.InnerException.GetType().Name + ": "
                + error.InnerException.Message;
        }
        clock.Stop();
        var result = new {
            allocated_bytes = GC.GetAllocatedBytesForCurrentThread() - before,
            gen2_collections = GC.CollectionCount(2) - gen2,
            elapsed_ms = clock.Elapsed.TotalMilliseconds,
            progress = progress,
            error = failure
        };
        Console.WriteLine(new JavaScriptSerializer().Serialize(result));
        return failure == null ? 0 : 2;
    }
}
"""


def compile_extractor(
    directory: Path,
    source: Path = SOURCE,
) -> tuple[Path, Path]:
    """Compile the shipping assistant and a probe that opens no UI."""
    framework = Path(os.environ["WINDIR"]) / "Microsoft.NET"
    compiler = next(
        (
            framework / arch / "v4.0.30319/csc.exe"
            for arch in ("Framework64", "Framework")
            if (framework / arch / "v4.0.30319/csc.exe").is_file()
        ),
        None,
    )
    assert compiler is not None, "Windows desktop build requires csc.exe"
    directory.mkdir(parents=True, exist_ok=True)
    assembly, probe = (
        directory / (source.stem + ".dll"),
        directory / "probe.exe",
    )
    harness = directory / "probe.cs"
    harness.write_text(HARNESS, encoding="utf-8")
    # Use the shipping source's framework targeting on the probe executable.
    # Framework path compatibility switches come from the entry assembly.
    for output, target, inputs in (
        (assembly, "library", [str(source)]),
        (probe, "exe", ["/main:ExtractorProbe", str(source), str(harness)]),
    ):
        result = subprocess.run(
            [
                str(compiler),
                "/nologo",
                "/codepage:65001",
                "/optimize+",
                f"/target:{target}",
                f"/out:{output}",
                *(f"/reference:{name}" for name in REFERENCES),
                *inputs,
                str(SOURCE.with_name("windows_installer_style.cs")),
            ],
            capture_output=True,
            text=True,
            check=False,
            timeout=60,
            creationflags=subprocess.CREATE_NO_WINDOW,
        )
        assert result.returncode == 0, result.stdout + result.stderr
    return probe, assembly


def run_extractor(
    compiled: tuple[Path, Path],
    archive: Path,
    destination: Path,
) -> tuple[int, dict]:
    probe, assembly = compiled
    destination.mkdir(parents=True, exist_ok=True)
    result = subprocess.run(
        [str(probe), str(assembly), str(archive), str(destination)],
        capture_output=True,
        text=True,
        check=False,
        timeout=60,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    return result.returncode, json.loads(result.stdout)


def test_setup_failure_reaches_assistant_with_matching_process_log(
    tmp_path,
    compiled_extractor,
):
    probe, assistant = compiled_extractor
    _, setup = compile_extractor(
        tmp_path / "setup",
        SOURCE.with_name("windows_portable_bootstrap.cs"),
    )
    script = tmp_path / "test setup.ps1"
    script.write_text(
        "Write-Output 'backup phase reached'\n"
        "[Console]::Error.WriteLine('Cannot copy workspace data')\nexit 1\n",
        encoding="utf-8-sig",
    )
    result = subprocess.run(
        [
            str(probe),
            str(assistant),
            "--setup-diagnostics",
            str(setup),
            str(tmp_path),
            str(script),
        ],
        capture_output=True,
        text=True,
        check=True,
        timeout=60,
        creationflags=subprocess.CREATE_NO_WINDOW,
        env={**os.environ, "TEMP": str(tmp_path), "TMP": str(tmp_path)},
    )
    report = json.loads(result.stdout)
    assert report["code"] == 1
    assert report["reason"] == report["detail"] == "Cannot copy workspace data"
    assert "backup phase reached" in report["log"][0]
    assert "installing account" in report["missing"]
    assert len(report["log"]) == 1


@pytest.mark.parametrize("stage", ["prepared", "old-moved"])
def test_unavailable_recovery_material_blocks_setup_and_retains_transaction(
    tmp_path,
    compiled_extractor,
    stage,
):
    probe, assistant = compiled_extractor
    install = str(tmp_path / "old")
    journal = tmp_path / "install-transaction-test.json"
    journal.write_text(
        json.dumps(
            {
                "schema_version": 2,
                "stage": stage,
                "install_dir": install,
                "backup_dir": str(tmp_path / (".ug-b-" + "a" * 32)),
                "previous_uninstall_values": [
                    {"name": "InstallLocation", "value": install},
                ],
            },
        ),
        encoding="utf-8",
    )
    original = journal.read_bytes()
    result = subprocess.run(
        [str(probe), str(assistant), "--recover", str(tmp_path)],
        capture_output=True,
        text=True,
        errors="backslashreplace",
        check=False,
        timeout=30,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    assert result.returncode == 1, result.stdout + result.stderr
    assert "backup" in result.stderr
    assert journal.read_bytes() == original
    assert not list(tmp_path.glob("*.invalid-*"))


@pytest.fixture(scope="module", name="compiled_extractor")
def _compiled_extractor(tmp_path_factory):
    return compile_extractor(tmp_path_factory.mktemp("update-extractor"))


def test_failed_update_preserves_history_and_cleans_only_its_extraction(
    tmp_path,
):
    # Redirect LocalAppData only; run the normal update and failure handlers.
    source = SOURCE.read_text(encoding="utf-8")
    redirected = 'Environment.GetEnvironmentVariable("UGSCI_TEST_ROOT")'
    source, count = re.subn(
        r"Environment\.GetFolderPath\(\s*"
        r"Environment\.SpecialFolder\.LocalApplicationData\)",
        redirected,
        source,
    )
    assert count >= 2
    assistant_source = tmp_path / SOURCE.name
    assistant_source.write_text(source, encoding="utf-8")
    probe, assistant = compile_extractor(
        tmp_path / "compiled",
        assistant_source,
    )
    archive = tmp_path / "incomplete.zip"
    with zipfile.ZipFile(archive, "w") as output:
        name = "payload/" + "nested-channel/" * 22 + "example.txt"
        output.writestr(name, "fixture")
    sibling = tmp_path / "UGSci/u/keep"
    sibling.mkdir(parents=True)
    (sibling / "marker").write_text("keep", encoding="utf-8")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    subprocess.run(
        [str(probe), str(assistant), "--failed-update", str(archive), digest],
        env={**os.environ, "UGSCI_TEST_ROOT": str(tmp_path)},
        check=True,
        capture_output=True,
        timeout=30,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    updates = tmp_path / "UGSci/updates"
    (log,) = updates.glob("update-*.log")
    history = log.read_text(encoding="utf-8")
    assert "Verifying update package" in history
    assert "Extracting update" in history
    assert "does not contain Setup.exe" in history
    assert (
        json.loads((updates / "update-journal.json").read_bytes())["stage"]
        == "failed"
    )
    assert list(sibling.parent.iterdir()) == [sibling]
    assert (sibling / "marker").read_text(encoding="utf-8") == "keep"
    assert hashlib.sha256(archive.read_bytes()).hexdigest() == digest


@pytest.mark.parametrize(
    "previous",
    ["none", "legacy", "current", "unrelated"],
)
def test_updater_shortcut_repair_preserves_desktop_preference(
    tmp_path,
    previous,
):
    # Redirect only the OS special-folder boundary. Compile and execute the
    # shipping repair method and real Windows Shell .lnk operations.
    source = SOURCE.read_text(encoding="utf-8")
    for folder, name in (
        ("ApplicationData", "AppData"),
        ("DesktopDirectory", "Desktop"),
    ):
        expression = (
            f"Environment.GetFolderPath(Environment.SpecialFolder.{folder})"
        )
        assert expression in source
        source = source.replace(
            expression,
            "Path.Combine("
            'Environment.GetEnvironmentVariable("UGSCI_TEST_ROOT"), '
            f'"{name}")',
        )
    isolated = tmp_path / "assistant.cs"
    isolated.write_text(source, encoding="utf-8")
    probe, assembly = compile_extractor(tmp_path / "compiled", isolated)
    result = subprocess.run(
        [str(probe), str(assembly), "--shortcuts", str(tmp_path), previous],
        capture_output=True,
        text=True,
        check=False,
        timeout=30,
        creationflags=subprocess.CREATE_NO_WINDOW,
        env={**os.environ, "UGSCI_TEST_ROOT": str(tmp_path)},
    )
    assert result.returncode == 0, result.stdout + result.stderr
    assert json.loads(result.stdout) == {
        "desktop": previous in {"legacy", "current"},
        "legacy": previous == "unrelated",
        "start": True,
    }


def test_extractor_reuses_buffer_and_limits_progress_for_many_files(
    tmp_path,
    compiled_extractor,
):
    archive, destination = tmp_path / "package.zip", tmp_path / "out"
    files = {
        f"packages/group-{index % 16}/file-{index}.py": (
            f"VALUE = {index}\n".encode() * 32
        )
        for index in range(512)
    }
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as output:
        for name, payload in files.items():
            output.writestr(name, payload)
    code, result = run_extractor(compiled_extractor, archive, destination)
    assert code == 0, result
    assert result["error"] is None
    assert result["progress"] == sorted(result["progress"])
    assert result["progress"][-1] == 100
    assert len(result["progress"]) <= math.ceil(result["elapsed_ms"] / 100) + 2
    # A separate 1 MiB buffer per file would allocate over 512 MiB. Allow
    # generous per-entry metadata overhead without testing wall-clock speed.
    assert result["allocated_bytes"] < len(files) * 256 * 1024
    actual = {
        path.relative_to(destination).as_posix(): path.read_bytes()
        for path in destination.rglob("*")
        if path.is_file()
    }
    assert actual == files


@pytest.mark.parametrize("members", [[], ["empty/", "empty/file.txt"]])
def test_extractor_reports_completion_for_empty_payloads(
    tmp_path,
    compiled_extractor,
    members,
):
    archive, destination = tmp_path / "empty.zip", tmp_path / "out"
    with zipfile.ZipFile(archive, "w") as output:
        for name in members:
            output.writestr(name, b"")
    code, result = run_extractor(compiled_extractor, archive, destination)
    assert code == 0, result
    assert result["progress"] == [100]
    if members:
        assert (destination / "empty/file.txt").read_bytes() == b""


@pytest.mark.parametrize(
    "name",
    ["../escape.txt", "/absolute.txt", "file.txt:stream", "a/./alias.txt"],
)
def test_extractor_keeps_unsafe_path_rejection(
    tmp_path,
    compiled_extractor,
    name,
):
    archive, destination = tmp_path / "unsafe.zip", tmp_path / "out"
    with zipfile.ZipFile(archive, "w") as output:
        output.writestr(name, b"untrusted")
    code, result = run_extractor(compiled_extractor, archive, destination)
    assert code == 2
    assert "Unsafe" in result["error"]
    assert result["progress"] == []
    assert not list(destination.rglob("*"))
    assert not (tmp_path / "escape.txt").exists()


def test_extractor_rejects_links_and_preserves_existing_files(
    tmp_path,
    compiled_extractor,
):
    archive, destination = tmp_path / "links.zip", tmp_path / "out"
    link = zipfile.ZipInfo("link")
    link.create_system = 3
    link.external_attr = 0o120777 << 16
    with zipfile.ZipFile(archive, "w") as output:
        output.writestr(link, "outside")
    code, result = run_extractor(compiled_extractor, archive, destination)
    assert code == 2
    assert "symbolic links" in result["error"]
    assert result["progress"] == []
    (destination / "existing.txt").write_bytes(b"preserve me")
    with zipfile.ZipFile(archive, "w") as output:
        output.writestr("existing.txt", b"replacement")
    code, result = run_extractor(compiled_extractor, archive, destination)
    assert code == 2
    assert "Duplicate" in result["error"]
    assert (destination / "existing.txt").read_bytes() == b"preserve me"


def test_extractor_does_not_report_success_before_later_invalid_entry(
    tmp_path,
    compiled_extractor,
):
    archive, destination = tmp_path / "late-invalid.zip", tmp_path / "out"
    with zipfile.ZipFile(archive, "w") as output:
        output.writestr("valid.txt", b"all nonempty payload")
        output.writestr("../escape.txt", b"")
    code, result = run_extractor(compiled_extractor, archive, destination)
    assert code == 2
    assert "Unsafe" in result["error"]
    assert result["progress"] and max(result["progress"]) < 100
    assert not (tmp_path / "escape.txt").exists()
