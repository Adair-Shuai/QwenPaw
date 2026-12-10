# -*- coding: utf-8 -*-
"""Checks for the installed desktop upgrade verifier."""

import importlib.util
import io
import json
from pathlib import Path

import pytest
from packaging.version import Version


ROOT = Path(__file__).resolve().parents[3]
spec = importlib.util.spec_from_file_location(
    "installed_upgrade",
    ROOT / "scripts/verify/installed_desktop_upgrade.py",
)
assert spec and spec.loader
upgrade = importlib.util.module_from_spec(spec)
spec.loader.exec_module(upgrade)


@pytest.mark.parametrize(
    ("version", "url", "sig", "accepted"),
    [
        ("2.3.1-beta.4", "https://example.invalid/4", "sig", False),
        ("2.3.1-beta.50", "https://example.invalid/50", "sig", False),
        (upgrade.NEW, "http://example.invalid/5", "sig", False),
        (upgrade.NEW, "https://example.invalid/5", " ", False),
        (upgrade.NEW, "https://example.invalid/5", "sig", True),
    ],
)
def test_public_channel_requires_exact_signed_target(
    monkeypatch,
    version,
    url,
    sig,
    accepted,
):
    manifest = {
        "version": version,
        "platforms": {"windows-x86_64": {"url": url, "signature": sig}},
    }
    monkeypatch.setattr(
        upgrade,
        "urlopen",
        lambda *a, **k: io.BytesIO(json.dumps(manifest).encode()),
    )
    if accepted:
        upgrade.check_live("windows-x86_64")
    else:
        with pytest.raises(ValueError):
            upgrade.check_live("windows-x86_64")


@pytest.mark.parametrize(
    ("extension", "header"),
    [(".exe", b"MZ"), (".zip", b"PK\x03\x04")],
)
def test_windows_cached_candidate_preserves_signature_and_existing_cache(
    tmp_path,
    monkeypatch,
    extension,
    header,
):
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    package = tmp_path / ("original" + extension)
    package.write_bytes(header + b"original bytes")
    sig = tmp_path / "original.zip.sig"
    sig.write_text("production-signature\n", encoding="utf-8")
    upgrade.cached_windows_candidate(package, sig)
    cache = tmp_path / "io.agentscope.qwenpaw.desktop/cached-update"
    meta = json.loads((cache / "update-meta.json").read_text())
    assert meta["signature"] == "production-signature"
    assert meta["version"] == upgrade.NEW
    assert meta["artifactFile"].endswith(extension)
    assert meta["target"] == "windows-x86_64"
    assert (
        upgrade.digest(cache / meta["artifactFile"])
        == meta["sha256"]
        == upgrade.digest(package)
    )
    with pytest.raises(RuntimeError, match="already has an update cache"):
        upgrade.cached_windows_candidate(package, sig)


@pytest.mark.parametrize(
    "outcome",
    ["success", "unchanged_binary", "lost_data", "wrong_registration"],
)
def test_rejects_incomplete_installed_upgrade(tmp_path, monkeypatch, outcome):
    profile = tmp_path / "profile"
    workspace = profile / "workspaces/default"
    workspace.mkdir(parents=True)
    exe = tmp_path / "UGSci.exe"
    exe.write_bytes(b"old desktop")
    old = type("Old", (), {"pid": 100, "is_running": lambda self: False})()
    new = type("New", (), {"pid": 200})()
    processes = iter((old, new))
    versions = iter((Version(upgrade.OLD), Version(upgrade.NEW)))
    installed = iter(
        (
            Version(upgrade.OLD),
            Version(
                upgrade.OLD
                if outcome == "wrong_registration"
                else upgrade.NEW,
            ),
        ),
    )

    def click(pid, labels):
        assert pid == old.pid
        assert f"Target version v{upgrade.NEW}" in labels["target"]
        if outcome != "unchanged_binary":
            exe.write_bytes(b"new desktop")
        if outcome == "lost_data":
            next(workspace.glob("upgrade-check-*")).write_bytes(b"changed")

    monkeypatch.setattr(upgrade.sys, "platform", "win32")
    monkeypatch.setattr(
        upgrade.sys,
        "argv",
        ["verify", "--target", upgrade.NEW],
    )
    monkeypatch.setenv("RUNNER_ENVIRONMENT", "github-hosted")
    monkeypatch.setattr(upgrade, "PROFILE", profile)
    monkeypatch.setattr(upgrade, "check_live", lambda target: None)
    monkeypatch.setattr(
        upgrade,
        "installed_executable",
        lambda app: (exe, next(installed)),
    )
    monkeypatch.setattr(upgrade, "backend_version", lambda: next(versions))
    monkeypatch.setattr(
        upgrade,
        "read_workspace_marker",
        lambda path: path.read_text(encoding="utf-8"),
    )
    monkeypatch.setattr(upgrade, "exact_process", lambda path: next(processes))
    monkeypatch.setattr(upgrade, "drive_windows", click)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.setattr(upgrade, "windows_commit", lambda *args: True)
    if outcome == "success":
        upgrade.main()
    else:
        with pytest.raises(RuntimeError):
            upgrade.main()
    assert not list(workspace.iterdir())


def test_marker_read_uses_the_workspace_api(monkeypatch):
    def get_json(path):
        assert (
            path == "workspace/file-content?root=workspace&path=probe%2Bfile"
        )
        return {"content": "saved by old installation"}

    monkeypatch.setattr(upgrade, "backend_json", get_json)
    assert (
        upgrade.read_workspace_marker(Path("probe+file"))
        == "saved by old installation"
    )


def test_windows_requires_a_fresh_committed_update_journal(tmp_path):
    journal = tmp_path / "update-journal.json"

    def write(stage, version=upgrade.NEW):
        record = {"targetVersion": version, "stage": stage}
        journal.write_text(json.dumps(record), encoding="utf-8")

    assert not upgrade.windows_commit(journal, 0)
    write("health-checked")
    assert not upgrade.windows_commit(journal, 0)
    write("restarted")
    assert not upgrade.windows_commit(journal, journal.stat().st_mtime_ns + 1)
    assert upgrade.windows_commit(journal, 0)
    write("restarted", "2.3.1b5")
    assert upgrade.windows_commit(journal, 0)
    write("restarted", "2.3.1b50")
    assert not upgrade.windows_commit(journal, 0)
    for terminal in (
        "rolled-back",
        "setup-pending",
        "full-installer-offered",
        "full-installer-ready",
        "protected-recovery-required",
        "restarted-cleanup-pending",
    ):
        write(terminal)
        with pytest.raises(RuntimeError, match=terminal):
            upgrade.windows_commit(journal, 0)
