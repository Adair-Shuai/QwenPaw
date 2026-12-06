# -*- coding: utf-8 -*-
"""Reject incompatible standalone dispatches before building platform payloads."""

import argparse
import hashlib
import json
import os
from pathlib import Path

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from packaging.version import Version

from component_common import canonical_json, decode_base64
from stage_desktop_components import backend_release_version


def check_request(
    pointer,
    manifest_raw,
    public_key,
    *,
    target,
    release_version,
    component,
    component_version,
    source_mode,
):
    payload = dict(pointer)
    signature = decode_base64(
        payload.pop("signature"),
        label="pointer signature",
    )
    public_key.verify(signature, canonical_json(payload))
    if (
        payload["schema_version"] != 1
        or payload["target"] != target
        or payload["manifest_size"] != len(manifest_raw)
        or payload["manifest_sha256"]
        != hashlib.sha256(manifest_raw).hexdigest()
    ):
        raise ValueError(
            "Published pointer does not bind the requested platform manifest",
        )
    public_key.verify(
        decode_base64(
            payload["manifest_signature"],
            label="manifest signature",
        ),
        manifest_raw,
    )
    manifest = json.loads(manifest_raw)
    if manifest["target"] != target or Version(
        payload["release_version"],
    ) != Version(
        release_version,
    ):
        raise ValueError(
            "Use the currently published desktop release for this platform",
        )
    if not component:
        return
    if component not in manifest["components"]:
        raise ValueError(f"No installed desktop identity for {component}")
    if not component_version:
        return
    current = Version(manifest["components"][component]["version"])
    proposed = (
        backend_release_version(component_version)
        if component == "backend"
        else Version(component_version)
    )
    if proposed < current or (
        source_mode == "backend" and proposed == current
    ):
        raise ValueError(
            f"Requested {component} version {proposed} must advance {current}",
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pointer", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--target", required=True)
    parser.add_argument("--release-version", required=True)
    parser.add_argument("--component", required=True)
    parser.add_argument("--component-version", required=True)
    parser.add_argument(
        "--source-mode",
        choices=("backend", "desktop", "plugins"),
        required=True,
    )
    args = parser.parse_args()
    check_request(
        json.loads(args.pointer.read_bytes()),
        args.manifest.read_bytes(),
        Ed25519PublicKey.from_public_bytes(
            decode_base64(
                os.environ["COMPONENT_SIGNING_PUBLIC_KEY"],
                label="release public key",
            ),
        ),
        target=args.target,
        release_version=args.release_version,
        component=args.component,
        component_version=args.component_version,
        source_mode=args.source_mode,
    )
