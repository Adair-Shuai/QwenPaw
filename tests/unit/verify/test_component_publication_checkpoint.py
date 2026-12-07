# -*- coding: utf-8 -*-
"""Exercise the bytes and provenance checked when a publication is resumed."""

import base64
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


@pytest.mark.parametrize(
    "change",
    [
        "commit",
        "run",
        "platform",
        "baseline",
        "add",
        "remove",
        "edit",
        "signature",
    ],
)
def test_retry_accepts_verified_build_and_rejects_changes(
    tmp_path,
    monkeypatch,
    change,
):
    monkeypatch.syspath_prepend(
        str(Path(__file__).resolve().parents[3] / "scripts/pack-tauri"),
    )
    from component_checkpoint import checkpoint

    key = Ed25519PrivateKey.generate()
    monkeypatch.setenv(
        "COMPONENT_SIGNING_PRIVATE_KEY",
        base64.b64encode(key.private_bytes_raw()).decode(),
    )
    monkeypatch.setenv(
        "COMPONENT_SIGNING_PUBLIC_KEY",
        base64.b64encode(key.public_key().public_bytes_raw()).decode(),
    )
    baseline = tmp_path / "standalone-baseline.json"
    baseline.write_bytes(b"original pointer")
    archive = tmp_path / "artifacts" / "archive.zip"
    archive.parent.mkdir()
    archive.write_bytes(b"verified archive")
    (tmp_path / "artifacts" / "delta.zip").write_bytes(b"verified delta")
    target, run, commit = "windows-x86_64", "150", "a" * 40
    digest = checkpoint(tmp_path, target, run, commit, sign=True)
    monkeypatch.delenv("COMPONENT_SIGNING_PRIVATE_KEY")
    assert checkpoint(tmp_path, target, run, commit, sign=False) == digest
    if change == "commit":
        commit = "b" * 40
    elif change == "run":
        run = "151"
    elif change == "platform":
        target = "macos-aarch64"
    elif change == "baseline":
        baseline.write_bytes(b"previous pointer")
    elif change == "add":
        (tmp_path / "extra.zip").touch()
    elif change == "remove":
        archive.unlink()
    elif change == "edit":
        archive.write_bytes(b"modified archive")
    else:
        (tmp_path / "publication-checkpoint.sig").write_bytes(
            base64.b64encode(bytes(64)),
        )
    with pytest.raises(InvalidSignature):
        checkpoint(tmp_path, target, run, commit, sign=False)
