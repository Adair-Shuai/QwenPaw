# -*- coding: utf-8 -*-
"""Exercise the installed desktop updater with signed payloads."""
import base64
import json
import sys
from pathlib import Path

import pytest
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
from qwenpaw.__version__ import __version__ as CORE_VERSION

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "scripts/pack-tauri"))


def _write_installed_client_fixture(source, component, sequence):
    import shutil

    if component == "ugsci":
        ui = source / "ui/dist"
        ui.mkdir(parents=True)
        (ui / "index.js").write_text("const plugin = true;")
        (ui / "viewer-runtime.js").write_bytes(b"viewer")
        descriptor = {
            "id": "ugsci",
            "version": f"0.8.{sequence}",
            "entry": {"frontend": "ui/dist/index.js"},
            "component_update": {"preserve": ["visualization/data"]},
        }
        (source / "plugin.json").write_text(json.dumps(descriptor))
    else:
        backend = source / "qwenpaw"
        (backend / "tauri").mkdir(parents=True)
        (backend / "__init__.py").touch()
        shutil.copyfile(
            ROOT / "src/qwenpaw/__version__.py",
            backend / "__version__.py",
        )
        shutil.copyfile(
            ROOT / "src/qwenpaw/tauri/backend_guard.py",
            backend / "tauri/backend_guard.py",
        )
        (source / ".ugsci-component.json").write_text("{}")
        (source / "component.json").write_text(
            json.dumps(
                {
                    "id": "backend",
                    "version": f"{CORE_VERSION}.post{sequence}",
                    "schema_version": 1,
                    "install_scope": "desktop-runtime",
                    "preserve": [],
                },
            ),
        )


@pytest.mark.parametrize(
    "component,incremental",
    [("ugsci", False), ("ugsci", True), ("backend", True)],
)
def test_installed_client_preserves_user_import_and_rejects_tampered_update(
    tmp_path,
    monkeypatch,
    component,
    incremental,
):
    import random
    import shutil
    import httpx

    monkeypatch.syspath_prepend(str(ROOT / "src"))
    from qwenpaw import distribution
    from qwenpaw.components import update
    from verify_installed_component_upgrade import verify_upgrade, local_object

    target = "windows-x86_64"
    base_url = "https://oss.example"
    signer = Ed25519PrivateKey.generate()
    key = base64.b64encode(signer.private_bytes_raw()).decode()
    monkeypatch.setattr(
        distribution,
        "COMPONENT_PUBLIC_KEY",
        base64.b64encode(signer.public_key().public_bytes_raw()).decode(),
    )
    monkeypatch.setattr(update, "detect_target", lambda: target)
    for setting in (
        "QWENPAW_WORKING_DIR",
        "QWENPAW_COMPONENT_PROTOCOL",
        "QWENPAW_TAURI_RESOURCE_DIR",
        "QWENPAW_HOST_FINGERPRINT",
    ):
        monkeypatch.setenv(setting, "")
    release = tmp_path / "new"
    old = tmp_path / "old"
    for sequence, output in enumerate([old, release], start=1):
        source = tmp_path / f"stage{sequence}" / component
        source.mkdir(parents=True)
        _write_installed_client_fixture(source, component, sequence)
        (source / "unchanged.bin").write_bytes(
            random.Random(42).randbytes(20_000),
        )
        from build_component_release import build_release

        manifest = build_release(
            source.parent,
            output,
            product="qwenpaw",
            channel="stable",
            target=target,
            core_min_version="2.2.2b9",
            release_version=CORE_VERSION,
            protocol_version=2,
            release_sequence=sequence,
            release_id=f"seq-{sequence}",
            base_url=base_url,
            private_key_b64=key,
            base_root=tmp_path / "stage1"
            if incremental and sequence == 2
            else None,
        )
        if sequence == 1:
            baseline = release / "installed-client-baseline"
            baseline.mkdir(parents=True)
            shutil.copyfile(manifest, baseline / "manifest.json")
            shutil.copyfile(
                manifest.with_suffix(".json.sig"),
                baseline / "manifest.json.sig",
            )
            shutil.copyfile(
                manifest.with_name(target + ".current.json"),
                baseline / "before.json",
            )

    actual_client = httpx.Client

    def make_client(*args, **kwargs):
        if "transport" not in kwargs:

            def serve(request):
                return httpx.Response(
                    200,
                    stream=httpx.ByteStream(
                        local_object(old, str(request.url)).read_bytes(),
                    ),
                )

            kwargs["transport"] = httpx.MockTransport(serve)
        return actual_client(*args, **kwargs)

    monkeypatch.setattr(httpx, "Client", make_client)
    entry = json.loads(manifest.read_bytes())["components"][component]
    assert bool(entry["deltas"]) == incremental
    for attempt in (1, 2):
        work = tmp_path / f"client{attempt}"
        work.mkdir()
        if attempt == 1:
            verify_upgrade(ROOT, release, work, component, target, base_url)
        else:
            path = local_object(release, entry["full"]["url"])
            raw = path.read_bytes()
            path.write_bytes(bytes([raw[0] ^ 1]) + raw[1:])
            with pytest.raises(
                update.ComponentUpdateError,
                match="sha256 mismatch",
            ):
                verify_upgrade(
                    ROOT,
                    release,
                    work,
                    component,
                    target,
                    base_url,
                )
