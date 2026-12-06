# -*- coding: utf-8 -*-
"""Bind a resumable standalone publication to its exact verified build."""

import argparse
import base64
import hashlib
import os
from pathlib import Path

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

from check_component_pointer_promotion import _private_key
from component_common import canonical_json, decode_base64, sha256_file


def checkpoint(root, target, run_id, commit, *, sign):
    """Only the detached checkpoint signature is excluded from its inventory."""
    signature = root / "publication-checkpoint.sig"
    files = {}
    for path in sorted(root.rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Symlink in component checkpoint: {path}")
        if path.is_file() and path != signature:
            files[path.relative_to(root).as_posix()] = sha256_file(path)
    if "standalone-baseline.json" not in files or not any(
        name.startswith("artifacts/") for name in files
    ):
        raise ValueError("Missing verified baseline or component artifacts")
    payload = canonical_json(
        {
            "purpose": "qwenpaw/component-publication-checkpoint/v1",
            "commit": commit,
            "target": target,
            "run_id": run_id,
            "files": files,
        },
    )
    if sign:
        private = _private_key(os.environ["COMPONENT_SIGNING_PRIVATE_KEY"])
        signature.write_bytes(base64.b64encode(private.sign(payload)))
    else:
        public = Ed25519PublicKey.from_public_bytes(
            decode_base64(
                os.environ["COMPONENT_SIGNING_PUBLIC_KEY"],
                label="component public key",
            ),
        )
        try:
            public.verify(
                decode_base64(
                    signature.read_text("ascii"),
                    label="checkpoint signature",
                ),
                payload,
            )
        except InvalidSignature as exc:
            raise InvalidSignature(
                f"Saved files do not match the verified build for {target}, "
                f"run {run_id}, commit {commit}",
            ) from exc
    return hashlib.sha256(payload).hexdigest()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["sign", "verify"])
    parser.add_argument("--root", required=True, type=Path)
    parser.add_argument("--target", required=True)
    args = parser.parse_args()
    print(
        checkpoint(
            args.root,
            args.target,
            os.environ["GITHUB_RUN_ID"],
            os.environ["RELEASE_SOURCE_SHA"],
            sign=args.action == "sign",
        ),
    )
