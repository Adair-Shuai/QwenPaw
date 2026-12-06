# -*- coding: utf-8 -*-
"""Preview download decisions for installations represented in signed release history."""

import argparse
import hashlib
import inspect
import json
import os
import re
import tempfile
from pathlib import Path
from unittest.mock import patch

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from component_common import decode_base64, read_component_metadata

from qwenpaw.components.update import (
    DIRECTORY_COMPONENT_IDS,
    ComponentUpdateError,
    ComponentUpdater,
)


def signed_document(path, public_key):
    data = path.read_bytes()
    signature = path.with_suffix(path.suffix + ".sig").read_text().strip()
    public_key.verify(decode_base64(signature, label="signature"), data)
    return json.loads(data)


def plan_rows(candidate, previous, selected, manifest, public_key, core, root):
    old_entries = previous["components"]
    managed = set(candidate["components"])
    directories = managed.intersection(DIRECTORY_COMPONENT_IDS)
    active = root / "active.json"
    updater = ComponentUpdater(
        target=candidate["target"],
        core_version=core,
        public_key_b64=public_key,
        managed_components=managed,
        directory_components=directories,
        active_path=active,
        bundled_directory_records=(
            {"backend": (core, root / "bundled" / "backend")}
            if "backend" in directories
            else {}
        ),
    )
    # Signed history may already include independently updated directories.
    # A newer active backend must never masquerade as a newer desktop shell.
    active.write_text(
        json.dumps(
            {
                "schema_version": 1,
                "target": candidate["target"],
                "components": {
                    name: {
                        "version": old_entries[name]["version"],
                        "path": str(root / name),
                        "release_version": core,
                        "bundled_backend_version": core,
                    }
                    for name in directories.intersection(old_entries)
                },
            },
        ),
    )
    host = {
        "QWENPAW_TAURI_RESOURCE_DIR": str(root),
        "QWENPAW_COMPONENT_PROTOCOL": str(previous.get("protocol_version", 1)),
        "QWENPAW_HOST_FINGERPRINT": previous.get("host_fingerprint", ""),
    }
    with patch.dict(os.environ, host):
        try:
            verified = updater.load_manifest(
                manifest,
                manifest.with_suffix(".json.sig"),
            )
        except ComponentUpdateError as error:
            if error.reason != "core_below_minimum":
                raise
            return [
                (
                    name,
                    old_entries.get(name, {}).get("version", "—"),
                    "desktop upgrade",
                    None,
                    str(error),
                )
                for name in selected
            ]
        rows = []
        for name in selected:
            if name not in old_entries:
                rows.append((name, "—", "absent from baseline", None, ""))
                continue
            version = old_entries[name]["version"]
            path = root / name
            path.mkdir(exist_ok=True)
            if name not in directories:
                (path / "plugin.json").write_text(
                    json.dumps({"version": version}),
                )
            plan = updater.plan(verified, name, path)
            if plan is None:
                rows.append((name, version, "no update", 0, ""))
                continue
            entry = verified["components"][name]
            artifact = next(
                item
                for item in [entry["full"], *entry.get("deltas", [])]
                if item["sha256"] == plan.artifact_sha256
                and item["url"] == plan.artifact_url
            )
            rows.append(
                (name, version, plan.artifact_kind, artifact["size"], ""),
            )
    return rows


def changed_components(published_document, candidate, selected):
    for field in (published_document.keys() | candidate.keys()) - {
        "components",
        "generated_at",
    }:
        if published_document.get(field) != candidate.get(field):
            raise ValueError(
                f"standalone release changed desktop field {field}",
            )
    old_entries = published_document["components"]
    components = candidate["components"]
    changed = sorted(
        name
        for name in old_entries.keys() | components.keys()
        if old_entries.get(name) != components.get(name)
    )
    if set(old_entries) != set(components) or set(changed) - selected:
        raise ValueError(
            f"standalone release changed unexpected components: {changed}",
        )
    if not selected or selected - components.keys():
        raise ValueError("selected component missing from the candidate")
    return changed


def preview(
    manifest,
    published,
    history,
    snapshots,
    public_key,
    selected,
    count,
):
    key = Ed25519PublicKey.from_public_bytes(
        decode_base64(public_key, label="public key"),
    )
    candidate = signed_document(manifest, key)
    previous_history = signed_document(history, key)
    target = candidate["target"]
    entries = previous_history["releases"][:count]
    if not entries or previous_history["target"] != target:
        raise ValueError("no authenticated history for candidate target")
    raw = published.read_bytes()
    if hashlib.sha256(raw).hexdigest() != entries[0]["manifest_sha256"]:
        raise ValueError(
            "published baseline advanced after preparing component history",
        )
    components = candidate["components"]
    changed = changed_components(json.loads(raw), candidate, selected)
    lines = [
        f"### Installed client update preview · {target}",
        "",
        f"Changed: {', '.join(changed) or 'none'}. "
        f"Unchanged entries: {len(components) - len(changed)}.",
        "",
        "Planner: the currently published desktop source, using each signed "
        "baseline's host identity and installed versions.",
        "Assumes the listed components are installed with intact baseline files. "
        "Download sizes are compressed bytes. Full fallback excludes any failed delta download.",
        "",
        "| Signed baseline | Core | Component | Installed → candidate | "
        "Client plan | Bytes | Full fallback bytes |",
        "|---|---|---|---|---|---:|---:|",
    ]
    failures = []
    for index, entry in enumerate(entries):
        release = entry["release_id"]
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}", release):
            raise ValueError("unsafe history release ID")
        data = (snapshots / f"{release}.json").read_bytes()
        if hashlib.sha256(data).hexdigest() != entry["manifest_sha256"]:
            raise ValueError(
                f"historical manifest digest mismatch for {release}",
            )
        previous = json.loads(data)
        if previous["target"] != target:
            raise ValueError("historical target mismatch")
        core = previous.get("release_version") or entry.get("release_version")
        if not core:
            raise ValueError(
                f"unknown installed desktop version for {release}",
            )
        with tempfile.TemporaryDirectory() as directory:
            rows = plan_rows(
                candidate,
                previous,
                sorted(selected),
                manifest,
                public_key,
                core,
                Path(directory).resolve(),
            )
        for name, version, route, size, reason in rows:
            dest = components[name]["version"]
            fallback = (
                components[name]["full"]["size"]
                if route in {"full", "delta"}
                else "—"
            )
            lines.append(
                f"| {release} | {core} | {name} | {version} → {dest} | "
                f"{route}{' (' + reason + ')' if reason else ''} | "
                f"{size if size is not None else '—'} | {fallback} |",
            )
            if (
                index == 0
                and name in changed
                and route not in {"delta", "full"}
            ):
                failures.append(f"{name}: {route} {reason}".strip())
    return "\n".join(lines) + "\n", failures


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--client-source", type=Path, required=True)
    for name in ("manifest", "published", "history", "snapshots", "staging"):
        parser.add_argument("--" + name, required=True, type=Path)
    parser.add_argument(
        "--history-count",
        type=int,
        choices=range(1, 11),
        default=10,
    )
    parser.add_argument(
        "--public-key",
        default=os.environ.get("COMPONENT_SIGNING_PUBLIC_KEY"),
    )
    args = parser.parse_args()
    Path(inspect.getfile(ComponentUpdater)).resolve().relative_to(
        args.client_source.resolve(),
    )
    selected = {
        read_component_metadata(path)[0]
        for path in args.staging.iterdir()
        if (path / "plugin.json").is_file()
        or (path / "component.json").is_file()
    }
    report, failures = preview(
        args.manifest,
        args.published,
        args.history,
        args.snapshots,
        args.public_key,
        selected,
        args.history_count,
    )
    print(report)
    if summary := os.environ.get("GITHUB_STEP_SUMMARY"):
        with Path(summary).open("a", encoding="utf-8") as output:
            output.write(report)
    if failures:
        raise SystemExit(
            "Published clients cannot update: " + ", ".join(failures),
        )


if __name__ == "__main__":
    main()
