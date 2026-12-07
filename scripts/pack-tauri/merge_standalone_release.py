# -*- coding: utf-8 -*-
"""Merge verified standalone archives into the currently published desktop manifest."""

import argparse
import copy
import json
import os
import re
from pathlib import Path

from packaging.version import Version

from build_component_release import (
    _private_key,
    _sign,
    _write_history,
    _write_signed_pointer,
)
from check_component_pointer_promotion import (
    check_promotion,
    check_standalone_host,
)
from component_common import atomic_write_bytes, canonical_json
from component_host import published_host_fingerprint
from component_manifest import validate_manifest


def check_retained_component(name, previous, incoming):
    """Protect the install contract and existing user data across releases."""
    for field in ("kind", "install_scope", "min_core_version"):
        default = "directory" if field == "kind" else None
        if previous.get(field, default) != incoming.get(field, default):
            raise ValueError(f"Release changed {name} {field}")
    old_paths = {path.rstrip("/") for path in previous.get("preserve") or []}
    new_paths = {path.rstrip("/") for path in incoming.get("preserve") or []}
    if not old_paths <= new_paths:
        raise ValueError(f"Release dropped preserved paths for {name}")
    if Version(previous["version"]) == Version(incoming["version"]) and (
        old_paths != new_paths
        or any(
            incoming.get(k) != previous.get(k) for k in ("files", "migration")
        )
    ):
        raise ValueError(
            f"Published version already has different contents for {name}",
        )


def merge_release(
    manifest,
    remote_manifest,
    pointer,
    remote_pointer,
    published_host,
    *,
    private_key,
    target,
    component_id,
    history_count,
):
    check_promotion(
        pointer,
        remote_pointer,
        private_key_b64=private_key,
        expected_target=target,
    )
    check_standalone_host(
        manifest,
        remote_manifest,
        pointer,
        remote_pointer,
        published_host,
    )
    candidate = json.loads(manifest.read_bytes())
    merged = json.loads(remote_manifest.read_bytes())
    local = json.loads(pointer.read_bytes())
    remote = json.loads(remote_pointer.read_bytes())
    for field in (
        "schema_version",
        "product",
        "channel",
        "target",
        "protocol_version",
        "core_min_version",
    ):
        if candidate[field] != merged[field]:
            raise ValueError(
                f"Standalone release changed desktop field {field}",
            )
    if Version(local["release_version"]) != Version(remote["release_version"]):
        raise ValueError("Use the currently published desktop release version")
    entries = candidate["components"]
    if component_id and set(entries) != {component_id}:
        raise ValueError(
            f"Expected exactly the selected component {component_id}",
        )
    for name, entry in entries.items():
        previous = merged["components"].get(name)
        if previous is None:
            raise ValueError(
                f"Standalone release requires an installed desktop identity for {name}",
            )
        current, proposed = Version(previous["version"]), Version(
            entry["version"],
        )
        check_retained_component(name, previous, entry)
        if current == proposed:
            # Retain the published recovery archive and its complete delta history.
            continue
        hashed_packages = name == "python-packages" and all(
            re.fullmatch(r"0\+sha\.[0-9a-f]{16}", str(v))
            for v in (proposed, current)
        )
        if proposed < current and not hashed_packages:
            raise ValueError(
                f"Refusing {name} downgrade: {current} to {proposed}",
            )
        merged["components"][name] = entry
    merged["generated_at"] = candidate["generated_at"]
    validate_manifest(
        # Validation normalizes legacy preserve lists in place. Keep inherited
        # entries exactly as they appeared in the verified desktop manifest.
        copy.deepcopy(merged),
        expected_target=target,
        core_version=merged["release_version"],
    )
    resign_manifest(
        manifest,
        pointer,
        merged,
        {**local, "release_version": remote["release_version"]},
        private_key,
        target,
        history_count,
    )
    check_promotion(
        pointer,
        remote_pointer,
        private_key_b64=private_key,
        expected_target=target,
    )


def resign_manifest(
    manifest,
    pointer,
    document,
    local,
    private_key,
    target,
    history_count,
):
    """Bind a reconciled manifest to the release history and pointer."""
    private = _private_key(private_key)
    history = manifest.with_name(
        f"{target}-{local['release_id']}.history.json",
    )
    # The existing signed local history is read before the helper replaces it.
    atomic_write_bytes(manifest, canonical_json(document))
    signature = _sign(manifest, private)
    common = {
        "target": target,
        "release_id": local["release_id"],
        "release_version": local["release_version"],
        "release_sequence": local["release_sequence"],
        "release_attempt": local["release_attempt"],
        "manifest_url": local["manifest_url"],
        "manifest_path": manifest,
        "manifest_signature": signature,
        "private": private,
    }
    history_sig = _write_history(
        history,
        **common,
        history_input=history,
        history_signature_input=history.with_suffix(".json.sig"),
        history_count=history_count,
    )
    _write_signed_pointer(
        pointer,
        **common,
        history_url=local["history_url"],
        history_path=history,
        history_signature=history_sig,
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for field in (
        "manifest",
        "remote-manifest",
        "pointer",
        "remote-pointer",
        "desktop-source",
    ):
        parser.add_argument("--" + field, type=Path, required=True)
    parser.add_argument("--component-id", default="")
    parser.add_argument("--history-count", type=int, default=10)
    parser.add_argument("--target", required=True)
    args = parser.parse_args()
    merge_release(
        args.manifest,
        args.remote_manifest,
        args.pointer,
        args.remote_pointer,
        published_host_fingerprint(args.desktop_source.resolve()),
        private_key=os.environ["COMPONENT_SIGNING_PRIVATE_KEY"],
        target=args.target,
        component_id=args.component_id,
        history_count=args.history_count,
    )


if __name__ == "__main__":
    main()
