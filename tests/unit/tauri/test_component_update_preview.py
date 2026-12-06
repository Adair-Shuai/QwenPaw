# -*- coding: utf-8 -*-
"""Exercise signed release previews with the real desktop component planner."""

import base64
import hashlib
import importlib
import json
import sys
from copy import deepcopy
from pathlib import Path

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

PACK = Path(__file__).resolve().parents[3] / "scripts" / "pack-tauri"
sys.path.insert(0, str(PACK))
try:
    preview = importlib.import_module("preview_component_updates").preview
finally:
    sys.path.remove(str(PACK))


def write_signed(path, value, private):
    data = json.dumps(value).encode()
    path.write_bytes(data)
    path.with_suffix(".json.sig").write_bytes(
        base64.b64encode(private.sign(data)),
    )
    return hashlib.sha256(data).hexdigest()


def artifact(size):
    return {
        "size": size,
        "url": f"https://example.com/{size}",
        "signature": "AQ==",
        "sha256": hashlib.sha256(str(size).encode()).hexdigest(),
    }


@pytest.fixture(name="release")
def signed_release(tmp_path):
    private = Ed25519PrivateKey.generate()
    public = base64.b64encode(
        private.public_key().public_bytes(
            serialization.Encoding.Raw,
            serialization.PublicFormat.Raw,
        ),
    ).decode()
    entry = {"version": "2.3.1b3.post1", "full": artifact(100)}
    old = {
        "target": "windows-x86_64",
        "release_version": "2.3.1b3",
        "schema_version": 1,
        "protocol_version": 2,
        "core_min_version": "2.0",
        "host_fingerprint": "1" * 64,
        "components": {
            "backend": dict(entry, preserve=[]),
            "ugsci": dict(entry, version="0.8.6"),
            "flowforge": dict(entry, version="1.0.0"),
        },
    }
    candidate = deepcopy(old)
    candidate["components"]["backend"].update(
        version="2.3.1b3.post2",
        deltas=[dict(artifact(15), **{"from": "2.3.1b3.post1"})],
    )
    candidate["components"]["ugsci"]["version"] = "0.8.8"
    entries = []
    for idx in range(3):
        previous = deepcopy(old)
        if idx == 1:
            previous["host_fingerprint"] = "2" * 64
        if idx == 2:
            previous["components"]["backend"]["version"] = "2.3.1b3.post2"
        digest = write_signed(tmp_path / f"{idx}.json", previous, private)
        entries.append({"release_id": str(idx), "manifest_sha256": digest})
    history = tmp_path / "history.json"
    write_signed(
        history,
        {"target": old["target"], "releases": entries},
        private,
    )
    manifest = tmp_path / "candidate.json"
    write_signed(manifest, candidate, private)
    return (
        manifest,
        tmp_path / "0.json",
        history,
        tmp_path,
        public,
        {"ugsci", "backend"},
        3,
    )


def test_reports_signed_baselines_and_download_sizes(release):
    result, failures = preview(*release)
    assert failures == []
    assert "Changed: backend, ugsci. Unchanged entries: 1." in result
    assert "2.3.1b3.post1 → 2.3.1b3.post2 | delta | 15 | 100 |" in result
    assert "0.8.6 → 0.8.8 | full | 100 | 100 |" in result
    assert (
        "desktop upgrade (desktop host changed; full update required)"
        " | — | — |" in result
    )
    assert "2.3.1b3.post2 → 2.3.1b3.post2 | no update | 0 | — |" in result


@pytest.mark.parametrize("part", [0, 2])
def test_rejects_invalid_signatures(release, part):
    release[part].write_bytes(release[part].read_bytes() + b" ")
    with pytest.raises(InvalidSignature):
        preview(*release)


def test_rejects_changed_historical_snapshot(release):
    (release[3] / "1.json").write_text("{}")
    with pytest.raises(ValueError, match="historical manifest digest"):
        preview(*release)


def test_rejects_unexpected_change(release):
    with pytest.raises(ValueError, match="unexpected components"):
        preview(*release[:5], {"ugsci"}, 3)


def test_rejects_baseline_advance_during_build(release):
    manifest, _, history, root, public, selected, count = release
    with pytest.raises(ValueError, match="baseline advanced"):
        preview(
            manifest,
            root / "1.json",
            history,
            root,
            public,
            selected,
            count,
        )
