# -*- coding: utf-8 -*-
"""Reconcile already-verified core packages with independently signed releases."""

import argparse
from copy import deepcopy
import hashlib
import json
import os
import re
from pathlib import Path
from tempfile import TemporaryDirectory

from packaging.version import Version

from check_component_pointer_promotion import (
    _load_verified,
    _private_key,
    check_promotion,
)
from component_common import canonical_json
from component_manifest import validate_manifest
from merge_component_history import _verify_history, merge_history
from merge_standalone_release import resign_manifest
from prepare_component_base import _get, _verify


def manifest_bytes(raw, pointer, private):
    if (
        len(raw) != pointer["manifest_size"]
        or hashlib.sha256(raw).hexdigest() != pointer["manifest_sha256"]
    ):
        raise ValueError(
            "Component manifest does not match its signed pointer",
        )
    _verify(raw, pointer["manifest_signature"], private)
    document = json.loads(raw)
    validate_manifest(
        deepcopy(document),
        expected_target=pointer["target"],
        core_version=document["release_version"],
    )
    return document


def _merge_entries(old, new):
    if any(old[k] != new[k] for k in ("product", "target", "channel")):
        raise ValueError(
            "Core release baseline belongs to a different product or channel",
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
                raise ValueError(
                    f"Core release would drop or invalidate {name}",
                )
            new["components"][name] = previous
            carried.append(name)
            continue
        current, proposed = (
            Version(row["version"]) for row in (previous, incoming)
        )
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
                f"Rebuild {name}: published version {current}, candidate {proposed} conflicts",
            )
    return carried


def _read_live_history(directory, remote, private):
    history = directory / "live.json"
    signature = history.with_suffix(".json.sig")
    history.write_bytes(_get(remote["history_url"]))
    signature.write_bytes(_get(remote["history_url"] + ".sig"))
    live = _verify_history(remote, history, signature, private)
    head = live["releases"][0]
    if live["target"] != remote["target"] or any(
        head.get(k) != remote[k]
        for k in (
            "release_id",
            "target",
            "manifest_url",
            "manifest_sha256",
        )
    ):
        raise ValueError(
            "Live component history head differs from its pointer",
        )
    return history, signature


def _restore_published(
    pointer_path,
    remote_path,
    remote,
    old_raw,
    history,
    signature,
):
    # Republish identical bytes, including the original expiry.
    dest = pointer_path.with_name(
        f"{remote['target']}-{remote['release_id']}.json",
    )
    dest.write_bytes(old_raw)
    detached = _get(remote["manifest_url"] + ".sig")
    if detached.decode("ascii").strip() != remote["manifest_signature"]:
        raise ValueError("Live manifest signature differs from its pointer")
    dest.with_suffix(".json.sig").write_bytes(detached)
    dest.with_suffix(".history.json").write_bytes(history.read_bytes())
    dest.with_suffix(".history.json.sig").write_bytes(
        signature.read_bytes(),
    )
    pointer_path.write_bytes(remote_path.read_bytes())


def reconcile_core(
    pointer_path,
    remote_path,
    target,
    base_url,
    private_key,
    *,
    rebase=False,
):
    private = _private_key(private_key)
    local = _load_verified(pointer_path, private, target)
    remote = _load_verified(remote_path, private, target)
    prefix = base_url.rstrip("/") + "/metadata/components/stable/"
    for pointer in (local, remote):
        identifier = pointer["release_id"]
        if not re.fullmatch(r"[a-zA-Z0-9._-]+", identifier) or (
            pointer["manifest_url"] != f"{prefix}{target}-{identifier}.json"
        ):
            raise ValueError(
                "Unexpected immutable component manifest location",
            )
    manifest = pointer_path.with_name(f"{target}-{local['release_id']}.json")
    new = manifest_bytes(manifest.read_bytes(), local, private)
    old_raw = _get(remote["manifest_url"])
    old = manifest_bytes(old_raw, remote, private)
    # A retry of the same signed build may find its reconciled revision live.
    # Its immutable identity binds the original candidate and the live parent.
    build_id = hashlib.sha256(canonical_json(local)).hexdigest()[:32]
    revision_prefix = f"core-{build_id}-"
    already_live = (
        rebase
        and re.fullmatch(
            re.escape(revision_prefix) + "[0-9a-f]{64}",
            remote["release_id"],
        )
        and all(
            local[k] == remote[k]
            for k in ("release_version", "release_sequence", "release_attempt")
        )
    )
    if not already_live:
        check_promotion(
            pointer_path,
            remote_path,
            private_key_b64=private_key,
            expected_target=target,
        )
    carried = _merge_entries(old, new)
    if rebase and remote.get("history_url"):
        # Only the signed, live history may become the immediate parent.
        remote_stem = f"{target}-{remote['release_id']}"
        if remote["history_url"] != prefix + remote_stem + ".history.json":
            raise ValueError("Unexpected immutable component history location")
        with TemporaryDirectory(dir=pointer_path.parent) as tmp:
            history, signature = _read_live_history(Path(tmp), remote, private)
            if already_live or remote["release_id"] == local["release_id"]:
                if new != old:
                    raise ValueError(
                        "Published core release identity has different contents",
                    )
                _restore_published(
                    pointer_path,
                    remote_path,
                    remote,
                    old_raw,
                    history,
                    signature,
                )
                return
            # Retrying after an orphan upload against another baseline must
            # never overwrite the first attempt's immutable metadata.
            parent = remote["history_sha256"]
            revision = revision_prefix + parent
            stem = f"{target}-{revision}"
            local = {
                **local,
                "release_id": revision,
                "manifest_url": prefix + stem + ".json",
                "history_url": prefix + stem + ".history.json",
            }
            manifest = pointer_path.with_name(stem + ".json")
            local_history = manifest.with_suffix(".history.json")
            local_signature = manifest.with_suffix(".history.json.sig")
            local_history.write_bytes(history.read_bytes())
            local_signature.write_bytes(signature.read_bytes())
            validate_manifest(
                deepcopy(new),
                expected_target=target,
                core_version=new["release_version"],
            )
            resign_manifest(
                manifest,
                pointer_path,
                new,
                local,
                private_key,
                target,
                10,
            )
            check_promotion(
                pointer_path,
                remote_path,
                private_key_b64=private_key,
                expected_target=target,
            )
            merge_history(
                pointer_path,
                local_history,
                local_signature,
                remote_path,
                history,
                signature,
                private_key_b64=private_key,
                expected_target=target,
                limit=10,
                require_current_base=True,
            )
        return
    if carried:
        validate_manifest(
            deepcopy(new),
            expected_target=target,
            core_version=new["release_version"],
        )
        resign_manifest(
            manifest,
            pointer_path,
            new,
            local,
            private_key,
            target,
            10,
        )
    print(
        f"Verified core component versions; carried independent entries: {sorted(carried)}",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pointer", required=True, type=Path)
    parser.add_argument("--remote-pointer", required=True, type=Path)
    parser.add_argument("--target", required=True)
    parser.add_argument("--base-url", required=True)
    parser.add_argument("--rebase", action="store_true")
    args = parser.parse_args()
    reconcile_core(
        args.pointer,
        args.remote_pointer,
        args.target,
        args.base_url,
        os.environ["COMPONENT_SIGNING_PRIVATE_KEY"],
        rebase=args.rebase,
    )


if __name__ == "__main__":
    main()
