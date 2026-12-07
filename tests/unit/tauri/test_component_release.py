# -*- coding: utf-8 -*-
# pylint: disable=protected-access
from __future__ import annotations

import base64
import hashlib
import importlib.util
import json
import os
import sys
from pathlib import Path

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

ROOT = Path(__file__).resolve().parents[3]
SCRIPTS = ROOT / "scripts" / "pack-tauri"
sys.path.insert(0, str(SCRIPTS))


def _load():
    spec = importlib.util.spec_from_file_location(
        "build_component_release",
        SCRIPTS / "build_component_release.py",
    )
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _load_pointer_checker():
    spec = importlib.util.spec_from_file_location(
        "check_component_pointer_promotion",
        SCRIPTS / "check_component_pointer_promotion.py",
    )
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_python_dependency_layer_has_bounded_production_archive_limits():
    module = _load()
    large = module._archive_limits("python-packages")
    regular = module._archive_limits("demo")

    assert large[0] >= 50_000
    assert large[1] <= 8 * 1024**3
    assert regular[0] == 10_000


def test_builds_signed_full_release_and_excludes_user_inventory(tmp_path):
    module = _load()
    source = tmp_path / "staged" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    (source / "main.py").write_text("code", encoding="utf-8")
    (source / "engines").mkdir()
    (source / "engines" / "default.json").write_text("{}", encoding="utf-8")
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    manifest_path = module.build_release(
        source.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
    )
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert (
        "engines/default.json" not in manifest["components"]["demo"]["files"]
    )
    assert manifest_path.with_name(manifest_path.name + ".sig").is_file()
    assert list(
        (
            tmp_path
            / "release"
            / "artifacts"
            / "components"
            / "windows-x86_64"
            / "demo"
        ).glob("*/full.zip"),
    )


def test_archive_urls_identify_bytes_across_same_version_rebuilds(tmp_path):
    module = _load()
    source = tmp_path / "staged" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    urls = []
    for index, body in enumerate(("old", "new", "new")):
        (source / "main.py").write_text(body, encoding="utf-8")
        output = tmp_path / f"release-{index}"
        manifest = module.build_release(
            source.parent,
            output,
            product="qwenpaw",
            channel="stable",
            target="windows-x86_64",
            core_min_version="1.0.0",
            base_url="https://oss.example",
            private_key_b64=key,
        )
        full = json.loads(manifest.read_bytes())["components"]["demo"]["full"]
        urls.append(full["url"])
        assert f"/{full['sha256']}/full.zip" in full["url"]
        assert (
            output / full["url"].removeprefix("https://oss.example/")
        ).is_file()
    assert urls[0] != urls[1]
    assert urls[1] == urls[2]


def test_builds_delta_when_previous_base_is_supplied(tmp_path):
    module = _load()
    base = tmp_path / "base" / "demo"
    source = tmp_path / "staged" / "demo"
    for root, version, body in (
        (base, "1.0.0", "old"),
        (source, "1.1.0", "new"),
    ):
        root.mkdir(parents=True)
        (root / "plugin.json").write_text(
            json.dumps({"id": "demo", "version": version}),
            encoding="utf-8",
        )
        (root / "main.py").write_text(body, encoding="utf-8")
    stable = os.urandom(100_000)
    (base / "stable.bin").write_bytes(stable)
    (source / "stable.bin").write_bytes(stable)
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    manifest_path = module.build_release(
        source.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
        base_root=base.parent,
    )
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["components"]["demo"]["deltas"][0]["from"] == "1.0.0"
    delta = manifest["components"]["demo"]["deltas"][0]
    assert f"/{delta['sha256']}/delta.zip" in delta["url"]
    assert list(
        (
            tmp_path
            / "release"
            / "artifacts"
            / "components"
            / "windows-x86_64"
            / "demo"
        ).glob("*/delta.zip"),
    )


def test_builds_generic_runtime_component_without_plugin_manifest(tmp_path):
    module = _load()
    source = tmp_path / "staged" / "python-runtime"
    source.mkdir(parents=True)
    (source / "component.json").write_text(
        json.dumps(
            {
                "schema_version": 1,
                "id": "python-runtime",
                "version": "3.11.9",
                "install_scope": "desktop-runtime",
                "preserve": [],
            },
        ),
        encoding="utf-8",
    )
    (source / "python.exe").write_bytes(b"runtime")
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()

    manifest_path = module.build_release(
        source.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="2.1.1b7",
        base_url="https://oss.example",
        private_key_b64=key,
    )

    entry = json.loads(manifest_path.read_text())["components"][
        "python-runtime"
    ]
    assert entry["install_scope"] == "desktop-runtime"
    assert entry["preserve"] == []
    assert "python.exe" in entry["files"]


def test_plugin_release_default_preserve_policy_matches_runtime(tmp_path):
    module = _load()
    source = tmp_path / "staged" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    (source / "main.py").write_text("pass\n", encoding="utf-8")
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()

    manifest_path = module.build_release(
        source.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="2.1.1b7",
        base_url="https://oss.example",
        private_key_b64=key,
    )

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    entry = manifest["components"]["demo"]
    assert entry["preserve"] == [
        "engines",
        "data",
        "state",
        "workspace",
        "models",
        "user-data",
    ]


def test_builds_ten_direct_deltas_and_binds_signed_history(tmp_path):
    module = _load()
    source = tmp_path / "staged" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "2.0.0"}),
        encoding="utf-8",
    )
    stable = os.urandom(100_000)
    (source / "stable.bin").write_bytes(stable)
    bases = tmp_path / "bases"
    for index in range(10):
        base = bases / f"run-{index}" / "demo"
        base.mkdir(parents=True)
        (base / "plugin.json").write_text(
            json.dumps({"id": "demo", "version": f"1.{index}.0"}),
            encoding="utf-8",
        )
        (base / "stable.bin").write_bytes(stable)
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    manifest = module.build_release(
        source.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
        base_root=bases,
        release_id="run-10",
        release_version="2.0.0",
        history_count=10,
    )
    document = json.loads(manifest.read_text(encoding="utf-8"))
    assert len(document["components"]["demo"]["deltas"]) == 10
    pointer = json.loads(
        manifest.with_name("windows-x86_64.current.json").read_text(),
    )
    history = manifest.with_name("windows-x86_64-run-10.history.json")
    assert pointer["history_size"] == history.stat().st_size

    assert (
        pointer["history_sha256"]
        == hashlib.sha256(
            history.read_bytes(),
        ).hexdigest()
    )
    private.public_key().verify(
        base64.b64decode(pointer["history_signature"]),
        history.read_bytes(),
    )


def test_history_count_above_ten_is_rejected(tmp_path):
    module = _load()
    source = tmp_path / "source" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    with pytest.raises(ValueError, match="between 1 and 10"):
        module.build_release(
            source.parent,
            tmp_path / "release",
            product="qwenpaw",
            channel="stable",
            target="windows-x86_64",
            core_min_version="1.0.0",
            base_url="https://oss.example",
            private_key_b64=key,
            release_id="run",
            history_count=11,
        )


def test_private_key_accepts_omitted_base64_padding():
    module = _load()
    private = Ed25519PrivateKey.generate()
    key = (
        base64.b64encode(
            private.private_bytes(
                serialization.Encoding.Raw,
                serialization.PrivateFormat.Raw,
                serialization.NoEncryption(),
            ),
        )
        .decode()
        .rstrip("=")
    )

    loaded = module._private_key(key)
    message = b"padding-compatible"
    private.public_key().verify(loaded.sign(message), message)


def test_private_key_rejects_invalid_base64():
    module = _load()
    with pytest.raises(ValueError, match="valid Base64"):
        module._private_key("not a key!")


def test_private_key_must_match_configured_client_public_key(monkeypatch):
    module = _load()
    private = Ed25519PrivateKey.generate()
    other = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    expected = base64.b64encode(
        other.public_key().public_bytes(
            serialization.Encoding.Raw,
            serialization.PublicFormat.Raw,
        ),
    ).decode()
    monkeypatch.setenv("COMPONENT_SIGNING_PUBLIC_KEY", expected)

    with pytest.raises(ValueError, match="does not match"):
        module._private_key(key)


def test_release_id_writes_versioned_manifest_and_signed_pointer(tmp_path):
    module = _load()
    source = tmp_path / "staged" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    (source / "main.py").write_text("code", encoding="utf-8")
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    manifest_path = module.build_release(
        source.parent,
        tmp_path / "release",
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
        release_id="run-1",
    )
    pointer = manifest_path.with_name("windows-x86_64.current.json")
    assert manifest_path.name == "windows-x86_64-run-1.json"
    assert pointer.is_file()
    assert (
        json.loads(pointer.read_text(encoding="utf-8"))["release_id"]
        == "run-1"
    )
    assert (
        json.loads(pointer.read_text(encoding="utf-8"))["release_version"]
        == "1.0.0"
    )


def test_previous_signed_pointer_base_is_downloaded_and_verified(
    tmp_path,
    monkeypatch,
):
    release_module = _load()
    prepare_spec = importlib.util.spec_from_file_location(
        "prepare_component_base",
        SCRIPTS / "prepare_component_base.py",
    )
    assert prepare_spec and prepare_spec.loader
    prepare = importlib.util.module_from_spec(prepare_spec)
    prepare_spec.loader.exec_module(prepare)

    source = tmp_path / "source" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.1.0"}),
        encoding="utf-8",
    )
    (source / "main.py").write_text("new", encoding="utf-8")
    previous_source = tmp_path / "previous" / "demo"
    previous_source.mkdir(parents=True)
    (previous_source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    (previous_source / "main.py").write_text("old", encoding="utf-8")
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    previous_release = tmp_path / "previous-release"
    previous_manifest = release_module.build_release(
        previous_source.parent,
        previous_release,
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
        release_id="old",
    )
    pointer = previous_manifest.with_name("windows-x86_64.current.json")
    manifest_bytes = previous_manifest.read_bytes()
    signature_bytes = previous_manifest.with_name(
        previous_manifest.name + ".sig",
    ).read_bytes()
    artifact = next(
        (previous_release / "artifacts").rglob("full.zip"),
    ).read_bytes()
    metadata_base = "https://oss.example/metadata/components/stable"
    artifact_url = json.loads(manifest_bytes)["components"]["demo"]["full"][
        "url"
    ]
    urls = {
        f"{metadata_base}/windows-x86_64.current.json": pointer.read_bytes(),
        f"{metadata_base}/windows-x86_64-old.json": manifest_bytes,
        f"{metadata_base}/windows-x86_64-old.json.sig": signature_bytes,
        artifact_url: artifact,
    }
    monkeypatch.setattr(prepare, "_get", lambda url: urls[url])
    base_root = tmp_path / "component-base"
    assert prepare.prepare_base(
        source.parent,
        base_root,
        manifest_url=f"{metadata_base}/windows-x86_64.current.json",
        private_key_b64=key,
        expected_target="windows-x86_64",
    )
    assert (base_root / "demo" / "plugin.json").is_file()
    assert (
        json.loads((base_root / "demo" / "plugin.json").read_text())["version"]
        == "1.0.0"
    )


def _component_history_fixture(tmp_path, mode):
    release_module = _load()
    spec = importlib.util.spec_from_file_location(
        "prepare_component_history_dedup",
        SCRIPTS / "prepare_component_base.py",
    )
    assert spec and spec.loader
    prepare = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(prepare)
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    source = tmp_path / "source"
    for component in ("demo", "optional"):
        (source / component).mkdir(parents=True)
    selected = tmp_path / "selected" / "demo"
    selected.mkdir(parents=True)
    (selected / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "2.0.0"}),
        encoding="utf-8",
    )
    history = None
    history_signature = None
    urls = {}
    for index in range(3):
        (source / "demo" / "plugin.json").write_text(
            json.dumps(
                {"id": "demo", "version": "1.0.0" if index == 0 else "1.1.0"},
            ),
            encoding="utf-8",
        )
        body = "old" if index == 0 else "new"
        if index == 2 and mode == "changed-bytes":
            body = "different bytes under the same version"
        (source / "demo" / "main.py").write_text(body, encoding="utf-8")
        (source / "optional" / "plugin.json").write_text(
            json.dumps({"id": "optional", "version": f"1.0.{index}"}),
            encoding="utf-8",
        )
        output = tmp_path / f"release-{index}"
        manifest = release_module.build_release(
            source,
            output,
            product="qwenpaw",
            channel="stable",
            target="windows-x86_64",
            core_min_version="1.0.0",
            base_url="https://oss.example",
            private_key_b64=key,
            release_id=f"run-{index}",
            release_sequence=index + 1,
            history_input=history,
            history_signature_input=history_signature,
        )
        history = manifest.with_name(
            f"windows-x86_64-run-{index}.history.json",
        )
        history_signature = history.with_name(history.name + ".sig")
        for path in output.rglob("*"):
            if path.is_file():
                relative = path.relative_to(output).as_posix()
                urls[f"https://oss.example/{relative}"] = path.read_bytes()
    return prepare, private, key, selected, urls


@pytest.mark.parametrize(
    "mode",
    ["duplicate", "changed-bytes", "bad-signature"],
)
def test_history_preparation_reuses_identical_selected_components(
    tmp_path,
    monkeypatch,
    mode,
):
    prepare, private, key, selected, urls = _component_history_fixture(
        tmp_path,
        mode,
    )
    pointer_url = (
        "https://oss.example/metadata/components/stable/"
        "windows-x86_64.current.json"
    )
    pointer = json.loads(urls[pointer_url])
    history_url = pointer["history_url"]
    if mode == "bad-signature":
        document = json.loads(urls[history_url])
        duplicate = document["releases"][1]
        bad_signature = base64.b64encode(
            Ed25519PrivateKey.generate().sign(urls[duplicate["manifest_url"]]),
        ).decode()
        duplicate["manifest_signature"] = bad_signature
        urls[duplicate["manifest_url"] + ".sig"] = bad_signature.encode()
        history_raw = prepare.canonical_json(document)
        urls[history_url] = history_raw
        pointer["history_size"] = len(history_raw)
        pointer["history_sha256"] = hashlib.sha256(history_raw).hexdigest()
        pointer["history_signature"] = base64.b64encode(
            private.sign(history_raw),
        ).decode()
        pointer.pop("signature")
        pointer["signature"] = base64.b64encode(
            private.sign(prepare.canonical_json(pointer)),
        ).decode()
        urls[pointer_url] = prepare.canonical_json(pointer)
    downloaded = []

    def get(url):
        if url.endswith(".zip"):
            downloaded.append(url)
        return urls[url]

    monkeypatch.setattr(prepare, "_get", get)
    destination = tmp_path / "bases"
    saved_history = tmp_path / "history.json"
    saved_signature = tmp_path / "history.json.sig"

    def prepare_history():
        return prepare.prepare_bases(
            selected.parent,
            destination,
            pointer_url=pointer_url,
            private_key_b64=key,
            expected_target="windows-x86_64",
            history_output=saved_history,
            history_signature_output=saved_signature,
        )

    if mode == "bad-signature":
        with pytest.raises(ValueError, match="signature verification failed"):
            prepare_history()
        return
    expected = 3 if mode == "changed-bytes" else 2
    assert prepare_history() == expected
    assert len(downloaded) == expected
    assert all("/demo/" in url for url in downloaded)
    assert (destination / "run-2" / "demo" / "main.py").is_file()
    assert (destination / "run-0" / "demo" / "main.py").read_text() == "old"
    assert (destination / "run-1").exists() == (mode == "changed-bytes")
    assert saved_history.read_bytes() == urls[history_url]
    assert len(json.loads(saved_history.read_bytes())["releases"]) == 3
    private.public_key().verify(
        base64.b64decode(saved_signature.read_text()),
        saved_history.read_bytes(),
    )


def test_previous_base_restores_signed_file_modes(tmp_path, monkeypatch):
    release_module = _load()
    prepare_spec = importlib.util.spec_from_file_location(
        "prepare_component_base_modes",
        SCRIPTS / "prepare_component_base.py",
    )
    assert prepare_spec and prepare_spec.loader
    prepare = importlib.util.module_from_spec(prepare_spec)
    prepare_spec.loader.exec_module(prepare)

    source = tmp_path / "source" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.1.0"}),
        encoding="utf-8",
    )
    previous = tmp_path / "previous" / "demo"
    previous.mkdir(parents=True)
    (previous / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    launcher = previous / "launch.sh"
    launcher.write_text("#!/bin/sh\n", encoding="utf-8")
    launcher.chmod(0o755)
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    release_root = tmp_path / "release"
    manifest = release_module.build_release(
        previous.parent,
        release_root,
        product="qwenpaw",
        channel="stable",
        target="macos-aarch64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
        release_id="old",
    )
    pointer = manifest.with_name("macos-aarch64.current.json")
    artifact = next((release_root / "artifacts").rglob("full.zip"))
    metadata_base = "https://oss.example/metadata/components/stable"
    urls = {
        f"{metadata_base}/macos-aarch64.current.json": pointer.read_bytes(),
        f"{metadata_base}/macos-aarch64-old.json": manifest.read_bytes(),
        f"{metadata_base}/macos-aarch64-old.json.sig": manifest.with_name(
            manifest.name + ".sig",
        ).read_bytes(),
        json.loads(manifest.read_bytes())["components"]["demo"]["full"][
            "url"
        ]: artifact.read_bytes(),
    }
    monkeypatch.setattr(prepare, "_get", lambda url: urls[url])
    base_root = tmp_path / "component-base"
    assert prepare.prepare_base(
        source.parent,
        base_root,
        manifest_url=f"{metadata_base}/macos-aarch64.current.json",
        private_key_b64=key,
        expected_target="macos-aarch64",
    )
    expected_mode = json.loads(manifest.read_text(encoding="utf-8"))[
        "components"
    ]["demo"]["files"]["launch.sh"]["mode"]
    assert (
        base_root / "demo" / "launch.sh"
    ).stat().st_mode & 0o777 == expected_mode


@pytest.mark.parametrize("mode", ["missing", "bad-size"])
def test_previous_base_skips_unusable_full_artifact(
    tmp_path,
    monkeypatch,
    mode,
):
    release_module = _load()
    prepare_spec = importlib.util.spec_from_file_location(
        "prepare_component_base_missing_artifact",
        SCRIPTS / "prepare_component_base.py",
    )
    assert prepare_spec and prepare_spec.loader
    prepare = importlib.util.module_from_spec(prepare_spec)
    prepare_spec.loader.exec_module(prepare)

    source = tmp_path / "source" / "demo"
    source.mkdir(parents=True)
    (source / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.1.0"}),
        encoding="utf-8",
    )
    previous = tmp_path / "previous" / "demo"
    previous.mkdir(parents=True)
    (previous / "plugin.json").write_text(
        json.dumps({"id": "demo", "version": "1.0.0"}),
        encoding="utf-8",
    )
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()
    release_root = tmp_path / "release"
    manifest = release_module.build_release(
        previous.parent,
        release_root,
        product="qwenpaw",
        channel="stable",
        target="windows-x86_64",
        core_min_version="1.0.0",
        base_url="https://oss.example",
        private_key_b64=key,
        release_id="old",
    )
    pointer = manifest.with_name("windows-x86_64.current.json")
    metadata_base = "https://oss.example/metadata/components/stable"
    artifact_url = json.loads(manifest.read_bytes())["components"]["demo"][
        "full"
    ]["url"]
    urls = {
        f"{metadata_base}/windows-x86_64.current.json": pointer.read_bytes(),
        f"{metadata_base}/windows-x86_64-old.json": manifest.read_bytes(),
        f"{metadata_base}/windows-x86_64-old.json.sig": manifest.with_name(
            manifest.name + ".sig",
        ).read_bytes(),
    }

    def get(url):
        if url == artifact_url:
            if mode == "bad-size":
                return b"truncated"
            raise prepare.urllib.error.HTTPError(
                url,
                404,
                "missing",
                {},
                None,
            )
        return urls[url]

    monkeypatch.setattr(prepare, "_get", get)
    base_root = tmp_path / "component-base"
    base_root.mkdir()
    sentinel = base_root / "keep.txt"
    sentinel.write_text("unchanged", encoding="utf-8")

    assert not prepare.prepare_base(
        source.parent,
        base_root,
        manifest_url=f"{metadata_base}/windows-x86_64.current.json",
        private_key_b64=key,
        expected_target="windows-x86_64",
    )
    assert sentinel.read_text(encoding="utf-8") == "unchanged"


def test_pointer_promotion_rejects_older_release_version(tmp_path):
    module = _load()
    checker = _load_pointer_checker()
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()

    def build(version, sequence, name):
        source = tmp_path / name / "source" / "demo"
        source.mkdir(parents=True)
        (source / "plugin.json").write_text(
            json.dumps({"id": "demo", "version": version}),
            encoding="utf-8",
        )
        manifest = module.build_release(
            source.parent,
            tmp_path / name / "release",
            product="qwenpaw",
            channel="stable",
            target="windows-x86_64",
            core_min_version=version,
            base_url="https://oss.example",
            private_key_b64=key,
            release_id=name,
            release_version=version,
            release_sequence=sequence,
            release_attempt=1,
        )
        return manifest.with_name("windows-x86_64.current.json")

    local = build("1.9.0", 200, "local")
    remote = build("2.0.0", 100, "remote")
    with pytest.raises(ValueError, match="rollback"):
        checker.check_promotion(
            local,
            remote,
            private_key_b64=key,
            expected_target="windows-x86_64",
        )


def test_pointer_promotion_orders_same_version_by_run_and_attempt(tmp_path):
    module = _load()
    checker = _load_pointer_checker()
    private = Ed25519PrivateKey.generate()
    key = base64.b64encode(
        private.private_bytes(
            serialization.Encoding.Raw,
            serialization.PrivateFormat.Raw,
            serialization.NoEncryption(),
        ),
    ).decode()

    def build(sequence, attempt, name):
        source = tmp_path / name / "source" / "demo"
        source.mkdir(parents=True)
        (source / "plugin.json").write_text(
            json.dumps({"id": "demo", "version": "2.0.0"}),
            encoding="utf-8",
        )
        manifest = module.build_release(
            source.parent,
            tmp_path / name / "release",
            product="qwenpaw",
            channel="stable",
            target="windows-x86_64",
            core_min_version="2.0.0",
            base_url="https://oss.example",
            private_key_b64=key,
            release_id=name,
            release_version="2.0.0",
            release_sequence=sequence,
            release_attempt=attempt,
        )
        return manifest.with_name("windows-x86_64.current.json")

    remote = build(100, 2, "remote")
    stale = build(100, 1, "stale")
    current = build(101, 1, "current")
    with pytest.raises(ValueError, match="stale"):
        checker.check_promotion(
            stale,
            remote,
            private_key_b64=key,
            expected_target="windows-x86_64",
        )
    checker.check_promotion(
        current,
        remote,
        private_key_b64=key,
        expected_target="windows-x86_64",
    )


def test_standalone_requires_matching_signed_host(tmp_path):
    def release(prefix, fingerprint):
        manifest = tmp_path / (prefix + ".json")
        manifest.write_text(json.dumps({"host_fingerprint": fingerprint}))
        pointer = tmp_path / (prefix + ".pointer.json")
        pointer.write_text(
            json.dumps(
                {
                    "manifest_sha256": hashlib.sha256(
                        manifest.read_bytes(),
                    ).hexdigest(),
                },
            ),
        )
        return manifest, pointer

    check = _load_pointer_checker().check_standalone_host
    deployed, remote = release("deployed", "old-host")
    candidate, local = release("candidate", "old-host")
    check(candidate, deployed, local, remote, "old-host")
    with pytest.raises(ValueError, match="Desktop host changed"):
        check(
            candidate,
            deployed,
            local,
            remote,
            "different-advertised-desktop",
        )
    candidate, local = release("candidate", "changed-host")
    with pytest.raises(ValueError, match="Desktop host changed"):
        check(candidate, deployed, local, remote, "old-host")
    deployed.write_bytes(candidate.read_bytes())
    with pytest.raises(ValueError, match="signed pointer"):
        check(candidate, deployed, local, remote, "old-host")


def test_desktop_fingerprint_uses_input_list_from_published_tag(tmp_path):
    from component_host import host_fingerprint, published_host_fingerprint

    definition = tmp_path / "scripts/pack-tauri/component_host.py"
    definition.parent.mkdir(parents=True)
    definition.write_text(
        'HOST_INPUTS = ("native.rs",)\n'
        'raise RuntimeError("never run tag code")\n',
    )
    (tmp_path / "native.rs").write_text("released")
    (tmp_path / "new-host-input").write_text("new")
    assert published_host_fingerprint(tmp_path) == host_fingerprint(
        tmp_path,
        ["native.rs"],
    )
    assert published_host_fingerprint(tmp_path) != host_fingerprint(
        tmp_path,
        ["native.rs", "new-host-input"],
    )


def test_standalone_release_preserves_signed_baseline_and_rejects_identity_conflicts(  # noqa: E501
    tmp_path,
):
    from merge_standalone_release import merge_release
    from verify_component_release import verify_release

    key = Ed25519PrivateKey.generate()
    private_key = base64.b64encode(key.private_bytes_raw()).decode()
    public_key = base64.b64encode(key.public_key().public_bytes_raw()).decode()
    target = "windows-x86_64"
    base_url = "https://oss.example"
    builder = _load()

    def build(label, versions, sequence):
        root = tmp_path / label
        for name, version in versions.items():
            plugin = root / "staged" / name
            plugin.mkdir(parents=True)
            if name == "python-packages":
                (plugin / "component.json").write_text(
                    json.dumps(
                        {
                            "schema_version": 1,
                            "id": name,
                            "version": version,
                            "install_scope": "desktop-runtime",
                            "preserve": [],
                        },
                    ),
                )
                (plugin / "package.py").write_text("value = " + repr(label))
                continue
            (plugin / "plugin.json").write_text(
                json.dumps(
                    {
                        "id": name,
                        "version": version,
                        "entry": {"backend": "plugin.py"},
                    },
                ),
            )
            (plugin / "plugin.py").write_text("value = " + repr(label))
        manifest = builder.build_release(
            root / "staged",
            root / "release",
            target=target,
            product="qwenpaw",
            channel="stable",
            core_min_version="2.2.2b9",
            release_version="2.3.1b3",
            base_url=base_url,
            private_key_b64=private_key,
            release_sequence=sequence,
            release_id=label,
        )
        verify_release(
            root / "release",
            manifest,
            target=target,
            base_url=base_url,
            public_key=public_key,
        )
        return manifest, manifest.with_name(target + ".current.json")

    baseline, baseline_pointer = build(
        "first",
        {
            "alpha": "1.0",
            "bravo": "2.0",
            "python-packages": "0+sha.ffffffffffffffff",
        },
        10,
    )
    old = json.loads(baseline.read_bytes())

    def merge(manifest, pointer, selected):
        merge_release(
            manifest,
            baseline,
            pointer,
            baseline_pointer,
            old["host_fingerprint"],
            private_key=private_key,
            target=target,
            component_id=selected,
            history_count=10,
        )

    for version, error in [
        ("0.9", "downgrade"),
        ("1.0", "different contents"),
    ]:
        staged, pointer = build("v" + version, {"alpha": version}, 12)
        with pytest.raises(ValueError, match=error):
            merge(staged, pointer, "alpha")
    deps, dep_pointer = build(
        "deps",
        {"python-packages": "0+sha.aaaaaaaaaaaaaaaa"},
        12,
    )
    merge(deps, dep_pointer, "python-packages")
    merged_deps = json.loads(deps.read_bytes())["components"]
    assert (
        merged_deps["python-packages"]["version"] == "0+sha.aaaaaaaaaaaaaaaa"
    )
    assert merged_deps["alpha"] == old["components"]["alpha"]
    staged, pointer = build("patch", {"alpha": "1.1"}, 11)
    with pytest.raises(ValueError, match="exactly the selected"):
        merge(staged, pointer, "bravo")
    incoming = json.loads(staged.read_bytes())["components"]["alpha"]
    merge(staged, pointer, "alpha")
    current = json.loads(staged.read_bytes())
    assert current["components"] == {
        "alpha": incoming,
        "bravo": old["components"]["bravo"],
        "python-packages": old["components"]["python-packages"],
    }
    assert {
        k: v
        for k, v in current.items()
        if k not in {"components", "generated_at"}
    } == {
        k: v for k, v in old.items() if k not in {"components", "generated_at"}
    }
    signed = json.loads(pointer.read_bytes())
    history = staged.with_name(f"{target}-patch.history.json")
    for path, field in [(staged, "manifest"), (history, "history")]:
        assert (
            signed[field + "_sha256"]
            == hashlib.sha256(path.read_bytes()).hexdigest()
        )
        key.public_key().verify(
            base64.b64decode(signed[field + "_signature"]),
            path.read_bytes(),
        )
    assert (
        json.loads(history.read_bytes())["releases"][0]["manifest_sha256"]
        == signed["manifest_sha256"]
    )
    _load_pointer_checker().check_promotion(
        pointer,
        baseline_pointer,
        private_key_b64=private_key,
        expected_target=target,
    )


@pytest.fixture(name="core_release_builder")
def make_core_release_builder(tmp_path, monkeypatch):
    from build_component_release import build_release

    private = Ed25519PrivateKey.generate()
    secret = base64.b64encode(private.private_bytes_raw()).decode()
    monkeypatch.delenv("COMPONENT_SIGNING_PUBLIC_KEY", raising=False)
    target = "windows-x86_64"
    base = "https://example.invalid"

    def build(n, plugin_version, with_app=False, protocol=1):
        stage = tmp_path / f"stage{n}"
        payloads = [("widget", plugin_version, "general")]
        if with_app:
            payloads.append(("sample-app", "1.2", "app"))
        for name, version, kind in payloads:
            folder = stage / name
            folder.mkdir(parents=True)
            (folder / "plugin.json").write_text(
                json.dumps(
                    {
                        "id": name,
                        "version": version,
                        "type": kind,
                        "entry": {"backend": "plugin.py"},
                    },
                ),
            )
            (folder / "plugin.py").write_text("VERSION = " + repr(version))
        manifest = build_release(
            stage,
            tmp_path / f"release{n}",
            product="qwenpaw",
            channel="stable",
            target=target,
            core_min_version="2.2.2b9",
            release_version=f"2.3.1b{n}",
            release_sequence=n,
            release_id=f"release-{n}",
            private_key_b64=secret,
            base_url=base,
            independent_application="sample-app" if with_app else None,
            protocol_version=protocol,
        )
        return manifest, manifest.with_name(target + ".current.json")

    return build, target, base, secret, private


# The release inventory references this test by its full name.
# pylint: disable-next=line-too-long
def test_core_release_preserves_previously_signed_optional_apps_and_rejects_plugin_regression(  # noqa: E501
    tmp_path,
    core_release_builder,
    monkeypatch,
):
    import reconcile_core_manifest as reconcile
    from merge_component_history import _verify_history
    from check_component_pointer_promotion import _load_verified

    build, target, base, secret, private = core_release_builder
    old_manifest, remote = build(1, "2.0", with_app=True, protocol=2)
    published = json.loads(old_manifest.read_bytes())
    # A signed legacy rule can contain a trailing slash.
    published["components"]["sample-app"]["preserve"] = ["data/"]
    from merge_standalone_release import resign_manifest

    resign_manifest(
        old_manifest,
        remote,
        published,
        json.loads(remote.read_bytes()),
        secret,
        target,
        10,
    )
    monkeypatch.setattr(
        reconcile,
        "_get",
        lambda url: old_manifest.read_bytes(),
    )
    candidate, pointer = build(2, "1.9", protocol=3)
    before = pointer.read_bytes()
    with pytest.raises(ValueError, match="Rebuild widget"):
        reconcile.reconcile_core(pointer, remote, target, base, secret)
    assert pointer.read_bytes() == before
    candidate, pointer = build(3, "2.1", protocol=3)
    original = json.loads(candidate.read_bytes())
    reconcile.reconcile_core(pointer, remote, target, base, secret)
    bound = _load_verified(pointer, private, target)
    new = reconcile.manifest_bytes(candidate.read_bytes(), bound, private)
    assert new == {
        **original,
        "components": {
            **original["components"],
            "sample-app": published["components"]["sample-app"],
        },
    }
    shrunk = json.loads(json.dumps(new))
    shrunk["components"]["sample-app"]["preserve"] = []
    with pytest.raises(ValueError, match="dropped preserved paths"):
        reconcile._merge_entries(published, shrunk)
    history = candidate.with_name(f"{target}-release-3.history.json")
    entries = _verify_history(
        bound,
        history,
        history.with_suffix(".json.sig"),
        private,
    )
    assert (
        entries["releases"][0]["manifest_sha256"] == bound["manifest_sha256"]
    )
    assert not list((tmp_path / "release3").glob("artifacts/**/sample-app"))
    monkeypatch.setattr(
        reconcile,
        "_get",
        lambda url: old_manifest.read_bytes(),
    )
    old_manifest.write_text("{}")
    with pytest.raises(ValueError, match="signed pointer"):
        reconcile.reconcile_core(pointer, remote, target, base, secret)


# Keep the live history setup and rebase assertions in the same scenario.
# pylint: disable-next=too-many-statements
def test_core_rebases_metadata_on_live_history(
    core_release_builder,
    tmp_path,
    monkeypatch,
):
    import reconcile_core_manifest as reconcile
    from merge_component_history import _verify_history
    from check_component_pointer_promotion import _load_verified

    build, target, base, secret, private = core_release_builder
    old_manifest, remote = build(1, "2.0", with_app=True)
    published = json.loads(old_manifest.read_bytes())
    # A concurrent independent release carries a signed app absent from a
    # fresh core build's artifacts and its history. Promotion discovers it.
    fresh, pending = build(6, "2.2")
    built_pointer = pending.read_bytes()

    def serve_published(url):
        return (old_manifest.parent / url.rsplit("/", 1)[-1]).read_bytes()

    monkeypatch.setattr(reconcile, "_get", serve_published)
    expected, carried = reconcile.reconcile_core(
        pending,
        remote,
        target,
        base,
        secret,
        rebase=True,
    )
    live_pointer = _load_verified(pending, private, target)
    published_path = (
        fresh.parent / live_pointer["manifest_url"].rsplit("/", 1)[-1]
    )
    merged = reconcile.manifest_bytes(
        published_path.read_bytes(),
        live_pointer,
        private,
    )
    assert (
        merged["components"]["sample-app"]
        == published["components"]["sample-app"]
    )
    history_path = published_path.with_suffix(".history.json")
    chain = _verify_history(
        live_pointer,
        history_path,
        history_path.with_suffix(".json.sig"),
        private,
    )
    assert [e["manifest_sha256"] for e in chain["releases"]] == [
        live_pointer["manifest_sha256"],
        json.loads(remote.read_bytes())["manifest_sha256"],
    ]
    from urllib.parse import urlsplit

    def open_archive(url):
        archive = tmp_path / "release1" / urlsplit(url).path.lstrip("/")
        return archive.open("rb")

    monkeypatch.setattr(reconcile, "_open_component_url", open_archive)
    receipt = reconcile.verify_final_promotion(
        pending,
        target,
        base,
        secret,
        expected,
        carried,
    )
    assert receipt["manifest_sha256"] == live_pointer["manifest_sha256"]
    assert pending.name in receipt["files"]
    with monkeypatch.context() as patch:
        from io import BytesIO

        patch.setattr(
            reconcile,
            "_open_component_url",
            lambda _url: BytesIO(b"partial"),
        )
        with pytest.raises(ValueError, match="artifact size/hash mismatch"):
            reconcile.verify_final_promotion(
                pending,
                target,
                base,
                secret,
                expected,
                carried,
            )
    sig = published_path.with_suffix(".json.sig")
    saved_signature = sig.read_bytes()
    sig.write_bytes(b"changed")
    with pytest.raises(ValueError, match="Final manifest signature"):
        reconcile.verify_final_promotion(
            pending,
            target,
            base,
            secret,
            expected,
            carried,
        )
    sig.write_bytes(saved_signature)
    # Replay the exact prepared artifact after promotion or a pointer rollback.
    promoted = tmp_path / "promoted.json"
    promoted.write_bytes(pending.read_bytes())
    pending.write_bytes(built_pointer)
    monkeypatch.setattr(
        reconcile,
        "_get",
        lambda url: (fresh.parent / url.rsplit("/", 1)[-1]).read_bytes(),
    )
    reconcile.reconcile_core(
        pending,
        promoted,
        target,
        base,
        secret,
        rebase=True,
    )
    assert pending.read_bytes() == promoted.read_bytes()
    # An immutable upload from a failed transaction may already exist. A
    # retry against the next signed parent must leave those objects untouched.
    first_history = history_path.read_bytes()
    next_manifest, next_pointer = build(5, "2.1", with_app=True)
    pending.write_bytes(built_pointer)
    monkeypatch.setattr(
        reconcile,
        "_get",
        lambda url: (
            next_manifest.parent / url.rsplit("/", 1)[-1]
        ).read_bytes(),
    )
    reconcile.reconcile_core(
        pending,
        next_pointer,
        target,
        base,
        secret,
        rebase=True,
    )
    next_bound = _load_verified(pending, private, target)
    assert next_bound["history_url"] != live_pointer["history_url"]
    assert history_path.read_bytes() == first_history
    next_history = fresh.parent / next_bound["history_url"].rsplit("/", 1)[-1]
    assert (
        _verify_history(
            next_bound,
            next_history,
            next_history.with_suffix(".json.sig"),
            private,
        )["releases"][1]["manifest_sha256"]
        == json.loads(next_pointer.read_bytes())["manifest_sha256"]
    )
