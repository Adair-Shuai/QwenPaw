# -*- coding: utf-8 -*-
"""Exercise the external observer with real Windows PowerShell and NTFS."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys

import pytest

ROOT = Path(__file__).resolve().parents[3]
KIT = ROOT / "scripts/verify/windows-setup"
CHECKER = KIT / "Check-UGSci.ps1"
PS = ["powershell.exe", "-NoLogo", "-NoProfile", "-NonInteractive"]
WINDOWS = pytest.mark.skipif(
    sys.platform != "win32",
    reason="Needs Windows Authenticode, NTFS alternate streams and PowerShell",
)


def test_observer_uses_normal_policy_and_never_runs_installers():
    launcher = (KIT / "Start-Check.cmd").read_text("ascii").lower()
    history = (KIT / "Check-History.cmd").read_text("ascii").lower()
    source = CHECKER.read_text("utf-8-sig").lower()
    assert CHECKER.read_bytes().startswith(b"\xef\xbb\xbf")
    assert '-file "%~dp0check-ugsci.ps1" -mode guided' in launcher
    assert '-file "%~dp0check-ugsci.ps1" -mode history' in history
    for forbidden in (
        "-executionpolicy",
        "unblock-file",
        "start-process",
        "invoke-expression",
        "remove-item",
        "set-itemproperty",
        "invoke-webrequest",
    ):
        assert forbidden not in source + launcher + history


@pytest.fixture(name="probe")
def _build_probe(tmp_path):
    source = tmp_path / "probe.cs"
    source.write_text(
        """using System.IO;
        class Probe {
            static void Main() {
                File.WriteAllText("launched", "test only");
                System.Threading.Thread.Sleep(1800);
            }
        }""",
        "ascii",
    )
    exe = tmp_path / f"UGSci-Tauri-9.1.{os.getpid()}-Windows-setup.exe"
    csc = Path(os.environ["SystemRoot"]) / (
        "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    )
    subprocess.run(
        [csc, "/nologo", "/target:winexe", f"/out:{exe}", source],
        check=True,
        timeout=30,
    )
    return exe


def load_report(tmp_path):
    (output,) = tmp_path.glob("UGSci-*.json")
    text = output.read_text("utf-8-sig")
    assert "private-test-token" not in text
    assert tmp_path.name not in text
    return json.loads(text)


def command(exe, *args):
    return [
        *PS,
        "-File",
        CHECKER,
        "-Installer",
        exe,
        "-OutputDirectory",
        exe.parent,
        *args,
    ]


@WINDOWS
def test_b6_history_reports_only_the_original_four_intervals(tmp_path):
    subprocess.run(
        [
            *PS,
            "-File",
            CHECKER,
            "-Mode",
            "History",
            "-OutputDirectory",
            tmp_path,
        ],
        check=True,
        timeout=45,
        capture_output=True,
        cwd=tmp_path,
    )
    report = load_report(tmp_path)
    assert report["result"] == "history"
    assert report["assumedOffset"] == "+08:00"
    assert [
        (a["attempt"], a["startUtc"], a["endUtc"]) for a in report["attempts"]
    ] == [
        ("A", "2026-12-21T14:46:48Z", "2026-12-21T14:48:38Z"),
        ("B", "2026-12-21T14:50:53Z", "2026-12-21T14:51:43Z"),
        ("C", "2026-12-21T15:12:45Z", "2026-12-21T15:17:01Z"),
        ("D", "2026-12-21T15:17:15Z", "2026-12-21T15:20:10Z"),
    ]
    for attempt in report["attempts"]:
        assert len(attempt["logs"]) == 4
        for log in attempt["logs"]:
            for event in log["events"]:
                assert set(event) == {"id", "kind", "pathMatch", "utc"}


@WINDOWS
def test_history_matches_target_fields_and_separates_audit_from_block():
    script = r"""
    . $env:CHECKER
    $target = 'C:\Downloads\setup.exe'
    function Read-Example($id, $inner) {
        $xml = "<Event xmlns='urn:test'><System><EventID>$id</EventID>" +
            "</System>$inner</Event>"
        Get-TargetEvent ([xml]$xml) $target
    }
    $ci = "<EventData><Data Name='FileName'>\??\$target</Data></EventData>"
    $ap = "<UserData><RuleAndFileData>" +
            "<FilePath>%OSDRIVE%\Downloads\setup.exe</FilePath>" +
            "</RuleAndFileData></UserData>"
    $av = "<EventData><Data Name='Path'>file:_$target</Data></EventData>"
    $nt = "<EventData>" +
            "<Data Name='FileName'>" +
            "\Device\HarddiskVolume9\Downloads\setup.exe</Data></EventData>"
    $proc = "<EventData><Data Name='NewProcessName'>$target</Data>" +
            "<Data Name='CommandLine'>private-test-token</Data></EventData>"
    $parent = "<EventData><Data Name='ParentProcessName'>$target</Data>" +
            "<Data Name='NewProcessName'>D:\Downloads\setup.exe</Data>" +
            "</EventData>"
    @(Read-Example 3076 $ci; Read-Example 3077 $ci; Read-Example 8004 $ap
      Read-Example 8003 $ap; Read-Example 1121 $av; Read-Example 4688 $proc
      Read-Example 3077 $nt; Read-Example 4688 $parent) | ConvertTo-Json
    """
    proc = subprocess.run(
        [*PS, "-Command", script],
        env={**os.environ, "CHECKER": str(CHECKER), "SystemDrive": "C:"},
        capture_output=True,
        timeout=20,
        check=True,
    )
    assert b"private-test-token" not in proc.stdout
    assert b"Downloads" not in proc.stdout
    events = json.loads(proc.stdout)
    assert [e["kind"] for e in events] == [
        "audit",
        "blocked",
        "blocked",
        "audit",
        "blocked",
        "created",
        "blocked",
    ]
    assert all(e["pathMatch"] == "exact" for e in events[:-1])
    assert events[-1]["pathMatch"] == "volume_unconfirmed"


@WINDOWS
def test_offline_mismatch_preserves_zone_and_does_not_extract(tmp_path):
    archive = tmp_path / "UGSci-Tauri-2.3.1b6-Windows-portable.zip"
    archive.write_bytes(b"corrupt")
    ads = Path(str(archive) + ":Zone.Identifier")
    zone = b"[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://private-test-token"
    ads.write_bytes(zone)
    result = subprocess.run(
        command(archive, "-Mode", "Guided"),
        cwd=tmp_path,
        timeout=30,
        capture_output=True,
        check=False,
    )
    assert result.returncode == 2
    report = load_report(tmp_path)
    assert report["reference"] == "b6_official_zip"
    assert report["result"] == "hash_mismatch" and not report["hashMatches"]
    assert "signature" not in report and "watch" not in report
    assert ads.read_bytes() == zone
    assert not (tmp_path / "Setup.exe").exists()


@WINDOWS
def test_b6_wrong_digest_stops_before_monitoring(probe, tmp_path):
    exe = probe.rename(tmp_path / "UGSci-Tauri-2.3.1b6-Windows-setup.exe")
    result = subprocess.run(
        command(exe, "-Mode", "Watch"),
        cwd=tmp_path,
        timeout=30,
        capture_output=True,
        check=False,
    )
    info = load_report(tmp_path)
    assert result.returncode == 2
    assert info["result"] == "hash_mismatch" and "watch" not in info
    assert info["reference"] == "b6_test_report"
    assert not (tmp_path / "launched").exists()


@WINDOWS
def test_preserves_download_mark_and_detects_missing_process(probe, tmp_path):
    ads = Path(str(probe) + ":Zone.Identifier")
    zone = b"[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://private-test-token"
    ads.write_bytes(zone)
    digest = hashlib.sha256(probe.read_bytes()).hexdigest()
    result = subprocess.run(
        command(
            probe,
            "-Mode",
            "Watch",
            "-Seconds",
            "1",
            "-ExpectedSha256",
            digest,
        ),
        cwd=tmp_path,
        timeout=45,
        capture_output=True,
        check=False,
    )
    assert result.returncode == 2
    info = load_report(tmp_path)
    assert info["zoneId"] == info["zoneAfter"] == "3"
    assert info["downloadScenario"] and info["hashMatches"]
    assert info["signature"] == "NotSigned"
    assert info["watch"]["status"] == "no_process_observed"
    assert len(info["watch"]["policy"]) == 3
    assert not (tmp_path / "launched").exists()
    assert ads.read_bytes() == zone
    assert hashlib.sha256(probe.read_bytes()).hexdigest() == digest


@WINDOWS
def test_watch_correlates_independent_process_without_window(probe, tmp_path):
    digest = hashlib.sha256(probe.read_bytes()).hexdigest()
    with subprocess.Popen(
        command(
            probe,
            "-Mode",
            "Watch",
            "-Seconds",
            "12",
            "-ExpectedSha256",
            digest,
        ),
        cwd=tmp_path,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    ) as monitor:
        for line in monitor.stdout:
            if b"[WATCH]" in line:
                break
        else:
            pytest.fail("Observer never became ready")
        assert not (tmp_path / "launched").exists()
        with subprocess.Popen([probe], cwd=tmp_path) as child:
            assert child.wait(timeout=10) == 0
        monitor.communicate(timeout=45)
    info = load_report(tmp_path)
    assert info["result"] == "exited_before_window"
    assert info["watch"]["pid"] == child.pid
    assert info["watch"]["pathConfirmed"]
    assert info["watch"]["windowMs"] is None


@WINDOWS
def test_existing_install_is_protected_and_evidence_is_scoped(tmp_path):
    fixture = tmp_path / "ugsci-desktop-setup-now-412.log"
    fixture.write_text(
        "[stdout] [UGSCI-INSTALL] Verifying package finished in 966.0s\n"
        "[stdout] private-test-token\n"
        "[setup] Process exited with code 0.\n",
        "utf-8",
    )
    (tmp_path / "ugsci-desktop-setup-other-811.log").write_text(
        "[setup] Process exited with code 3.\n",
        "utf-8",
    )
    script = """
    . $env:CHECKER
    $data = @{before=@{clear=$false}}
    $result = Invoke-ManualAcceptance $data '1.2.3'
    if ($result -ne 'protected_existing_install') { throw 'Missing guard' }
    $evidence = Get-InstallEvidence 412 ([datetime]::UtcNow.AddMinutes(-5))
    if ($evidence.exitCode -ne 0) { throw 'Unrelated install' }
    if ($evidence.phasesSeconds['Verifying package'] -ne '966.0') {
        throw 'Missing verification time'
    }
    $evidence | ConvertTo-Json -Depth 5
    """
    process = subprocess.run(
        [*PS, "-Command", script],
        env={
            **os.environ,
            "CHECKER": str(CHECKER),
            "TEMP": str(tmp_path),
            "LOCALAPPDATA": str(tmp_path),
        },
        cwd=tmp_path,
        capture_output=True,
        check=True,
        timeout=30,
    )
    assert b"private-test-token" not in process.stdout
    assert b"966.0" in process.stdout
