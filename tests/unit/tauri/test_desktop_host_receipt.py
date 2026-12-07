# -*- coding: utf-8 -*-
import hashlib
import io
import json
import plistlib
import sys
import tarfile
import zipfile
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]
FINGERPRINT = hashlib.sha256(b"checkout").hexdigest()
MACHO = bytes.fromhex("cf fa ed fe 0c 00 00 01")


@pytest.fixture(name="verifier")
def host_verifier(monkeypatch):
    monkeypatch.syspath_prepend(str(ROOT / "scripts/pack-tauri"))
    import verify_desktop_host

    return verify_desktop_host


def write_archive(path, entries):
    if path.suffix == ".zip":
        with zipfile.ZipFile(path, "w") as archive:
            for name, data in entries:
                archive.writestr(name, data)
    else:
        with tarfile.open(path, "w:gz") as archive:
            for name, data in entries:
                entry = tarfile.TarInfo(name)
                entry.size = len(data)
                archive.addfile(entry, io.BytesIO(data))


@pytest.mark.parametrize("suffix", [".zip", ".app.tar.gz"])
def test_macos_verifies_executable_declared_by_archived_plist(
    verifier,
    tmp_path,
    suffix,
):
    path = tmp_path / ("desktop" + suffix)
    native = MACHO + FINGERPRINT.encode()
    name = "UGSci.app/Contents/MacOS/qwenpaw-desktop"
    helper = ("UGSci.app/Contents/MacOS/helper", native)
    plist = (
        verifier.MAC_PLIST,
        plistlib.dumps({"CFBundleExecutable": "qwenpaw-desktop"}),
    )
    write_archive(path, [helper, (name, native), plist])
    receipt = verifier.verify(path, "macos-aarch64", FINGERPRINT)
    assert receipt["executable"] == name
    assert receipt["executable_sha256"] == hashlib.sha256(native).hexdigest()
    assert (
        receipt["archive_sha256"]
        == hashlib.sha256(path.read_bytes()).hexdigest()
    )
    # The sibling helper has the right fingerprint. The launched host is stale.
    write_archive(path, [helper, (name, MACHO + b"0" * 64), plist])
    with pytest.raises(ValueError, match="does not match"):
        verifier.verify(path, "macos-aarch64", FINGERPRINT)


def test_windows_rejects_wrong_cpu_and_records_payload_digest(
    verifier,
    tmp_path,
):
    path = tmp_path / "portable.zip"
    dos = b"MZ".ljust(60, b"\0") + (64).to_bytes(4, "little")
    native = dos + b"PE\0\0\x64\x86" + FINGERPRINT.encode()
    write_archive(path, [(verifier.WINDOWS_BIN, native)])
    receipt = verifier.verify(path, "windows-x86_64", FINGERPRINT)
    assert receipt["host_fingerprint"] == FINGERPRINT
    assert receipt["executable_sha256"] == hashlib.sha256(native).hexdigest()
    write_archive(
        path,
        [(verifier.WINDOWS_BIN, native.replace(b"\x64\x86", b"\x64\xaa"))],
    )
    with pytest.raises(ValueError, match="does not match"):
        verifier.verify(path, "windows-x86_64", FINGERPRINT)


def test_corrupt_macos_gzip_trailer_fails_verification(verifier, tmp_path):
    path = tmp_path / "desktop.app.tar.gz"
    write_archive(
        path,
        [
            (
                verifier.MAC_PLIST,
                plistlib.dumps({"CFBundleExecutable": "UGSci"}),
            ),
            ("UGSci.app/Contents/MacOS/UGSci", MACHO + FINGERPRINT.encode()),
        ],
    )
    data = bytearray(path.read_bytes())
    data[-8] ^= 1
    path.write_bytes(data)
    with pytest.raises(OSError, match="CRC"):
        verifier.verify(path, "macos-aarch64", FINGERPRINT)


def test_changed_host_inputs_cannot_produce_receipt(
    verifier,
    monkeypatch,
    tmp_path,
):
    archive = tmp_path / "desktop.zip"
    monkeypatch.setattr(
        sys,
        "argv",
        ["verify", str(archive), "--target", "windows-x86_64"],
    )
    monkeypatch.setenv("QWENPAW_BUILD_HOST_FINGERPRINT", "0" * 64)
    with pytest.raises(ValueError, match="changed after"):
        verifier.main()
    assert not (tmp_path / "desktop.zip.host.json").exists()


def test_release_receipt_is_checked_against_the_archive(
    verifier,
    monkeypatch,
    tmp_path,
):
    archive = tmp_path / "desktop.zip"
    dos = b"MZ".ljust(60, b"\0") + (64).to_bytes(4, "little")
    native = dos + b"PE\0\0\x64\x86" + FINGERPRINT.encode()
    write_archive(archive, [(verifier.WINDOWS_BIN, native)])
    monkeypatch.setattr(
        verifier,
        "published_host_fingerprint",
        lambda _: FINGERPRINT,
    )
    args = ["verify", str(archive), "--target", "windows-x86_64"]
    monkeypatch.setattr(sys, "argv", args)
    monkeypatch.delenv("QWENPAW_BUILD_HOST_FINGERPRINT", raising=False)
    with pytest.raises(ValueError, match="changed after"):
        verifier.main()
    monkeypatch.setenv("QWENPAW_BUILD_HOST_FINGERPRINT", FINGERPRINT)
    verifier.main()
    monkeypatch.setattr(sys, "argv", [*args, "--check-receipt"])
    verifier.main()
    sidecar = archive.with_suffix(".zip.host.json")
    receipt = json.loads(sidecar.read_bytes())
    monkeypatch.setenv("QWENPAW_EXPECTED_DESKTOP_COMMIT", "0" * 40)
    with pytest.raises(ValueError, match="source differs"):
        verifier.main()
    monkeypatch.setenv(
        "QWENPAW_EXPECTED_DESKTOP_COMMIT",
        receipt["source_commit"],
    )
    verifier.main()
    receipt["archive_sha256"] = "0" * 64
    sidecar.write_text(json.dumps(receipt), encoding="utf-8")
    with pytest.raises(ValueError, match="receipt differs"):
        verifier.main()
    sidecar.unlink()
    with pytest.raises(ValueError, match="requires a source receipt"):
        verifier.main()
    monkeypatch.delenv("QWENPAW_EXPECTED_DESKTOP_COMMIT")
    verifier.main()


def test_desktop_workflow_checks_and_archives_host_on_each_native_target():
    jobs = yaml.safe_load(
        (ROOT / ".github/workflows/desktop-build.yml").read_bytes(),
    )["jobs"]
    for platform in ("windows", "macos"):
        steps = jobs[f"build-tauri-{platform}"]["steps"]
        build = next(
            i
            for i, step in enumerate(steps)
            if step.get("name", "").startswith("Build Tauri ")
        )
        before = next(
            i
            for i, step in enumerate(steps)
            if "QWENPAW_BUILD_HOST_FINGERPRINT=" in step.get("run", "")
        )
        receipts = next(
            i
            for i, step in enumerate(steps)
            if step.get("name", "").startswith("Archive verified ")
        )
        assert before < build < receipts
        assert steps[receipts]["with"]["if-no-files-found"] == "error"
    win = next(
        step["run"]
        for step in jobs["build-tauri-windows"]["steps"]
        if step.get("name", "").startswith("Stage Tauri Windows")
    )
    assert "verify_desktop_host.py --target windows-x86_64" in win
    script = (
        ROOT / "scripts/pack-tauri/build_macos_pyinstaller.sh"
    ).read_text()
    for archive in ("ZIP_NAME", "UPDATER_NAME"):
        assert f'--target "${{HOST_TARGET}}" "${{{archive}}}"' in script
