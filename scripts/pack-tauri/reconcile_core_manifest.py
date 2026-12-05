"""Reconcile already-verified core packages with independently signed releases."""

import argparse
from copy import deepcopy
import hashlib
import json
import os
import re
from pathlib import Path

from packaging.version import Version

from check_component_pointer_promotion import (
    _load_verified,
    _private_key,
    check_promotion,
)
from component_manifest import validate_manifest
from merge_standalone_release import resign_manifest
from prepare_component_base import _get, _verify


def manifest_bytes(raw, pointer, private):
    if (
        len(raw) != pointer["manifest_size"]
        or hashlib.sha256(raw).hexdigest() != pointer["manifest_sha256"]
    ):
        raise ValueError("Component manifest does not match its signed pointer")
    _verify(raw, pointer["manifest_signature"], private)
    document = json.loads(raw)
    validate_manifest(
        deepcopy(document),
        expected_target=pointer["target"],
        core_version=document["release_version"],
    )
    return document


def reconcile_core(pointer_path, remote_path, target, base_url, private_key):
    check_promotion(
        pointer_path, remote_path, private_key_b64=private_key, expected_target=target
    )
    private = _private_key(private_key)
    local = _load_verified(pointer_path, private, target)
    remote = _load_verified(remote_path, private, target)
    prefix = base_url.rstrip("/") + "/metadata/components/stable/"
    for pointer in (local, remote):
        identifier = pointer["release_id"]
        if not re.fullmatch(r"[a-zA-Z0-9._-]+", identifier) or (
            pointer["manifest_url"] != f"{prefix}{target}-{identifier}.json"
        ):
            raise ValueError("Unexpected immutable component manifest location")
    manifest = pointer_path.with_name(f"{target}-{local['release_id']}.json")
    new = manifest_bytes(manifest.read_bytes(), local, private)
    old = manifest_bytes(_get(remote["manifest_url"]), remote, private)
    if any(old[k] != new[k] for k in ("product", "target", "channel")):
        raise ValueError(
            "Core release baseline belongs to a different product or channel"
        )
    carried = []
    for name, previous in old["components"].items():
        incoming = new["components"].get(name)
        if incoming is None:
            # A core build contains no application archives. Only previously
            # authenticated installation metadata can cross this boundary.
            if (
                previous.get("install_scope") != "plugin"
                or new["protocol_version"] != old["protocol_version"]
            ):
                raise ValueError(f"Core release would drop or invalidate {name}")
            new["components"][name] = previous
            carried.append(name)
            continue
        current, proposed = (Version(row["version"]) for row in (previous, incoming))
        # Hash suffixes identify content, not time. Compare their public
        # versions; equal full identities must always refer to the same files.
        if (current.local or "").startswith("sha.") and (
            proposed.local or ""
        ).startswith("sha."):
            downgrade = Version(proposed.public) < Version(current.public)
        else:
            downgrade = proposed < current
        if downgrade or (
            current == proposed and previous["files"] != incoming["files"]
        ):
            raise ValueError(
                f"Rebuild {name}: published version {current}, candidate {proposed} conflicts"
            )
    if carried:
        validate_manifest(
            deepcopy(new), expected_target=target, core_version=new["release_version"]
        )
        resign_manifest(manifest, pointer_path, new, local, private_key, target, 10)
    print(
        f"Verified core component versions; carried independent entries: {sorted(carried)}"
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pointer", required=True, type=Path)
    parser.add_argument("--remote-pointer", required=True, type=Path)
    parser.add_argument("--target", required=True)
    parser.add_argument("--base-url", required=True)
    args = parser.parse_args()
    reconcile_core(
        args.pointer,
        args.remote_pointer,
        args.target,
        args.base_url,
        os.environ["COMPONENT_SIGNING_PRIVATE_KEY"],
    )


if __name__ == "__main__":
    main()
