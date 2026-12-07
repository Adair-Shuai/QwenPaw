#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Verify the actual signed update payloads before upload or promotion."""

from __future__ import annotations

import argparse
import hashlib
import json
import mmap
import os
import runpy
import stat
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import unquote, urlsplit

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey
from packaging.version import Version

from copy_windows_tree import filesystem_path
from component_common import decode_base64, safe_relative_path, sha256_file
from component_manifest import validate_manifest
from verify_component_artifacts import _archive_limits, _is_preserved


def _verify_signature(
    path: Path,
    signature: str,
    key: Ed25519PublicKey,
) -> None:
    with path.open("rb") as stream:
        with mmap.mmap(stream.fileno(), 0, access=mmap.ACCESS_READ) as data:
            key.verify(decode_base64(signature, label="signature"), data)


def _artifact_path(root: Path, base_url: str, url: str) -> Path:
    base, target = urlsplit(base_url.rstrip("/") + "/"), urlsplit(url)
    if (
        (base.scheme, base.netloc) != (target.scheme, target.netloc)
        or target.query
        or target.fragment
        or not target.path.startswith(base.path)
    ):
        raise ValueError("artifact URL is outside the release base")
    relative = unquote(target.path[len(base.path) :])
    if safe_relative_path(relative) != relative:
        raise ValueError("artifact URL is not a canonical relative path")
    path = root / relative
    if not path.resolve().is_relative_to(root.resolve()) or path.is_symlink():
        raise ValueError("artifact path escapes the release root")
    return path


def _verify_payload(
    archive: zipfile.ZipFile,
    name: str,
    expected: dict,
) -> None:
    digest = hashlib.sha256()
    size = 0
    with archive.open(name) as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            size += len(chunk)
            digest.update(chunk)
    if size != expected["size"] or digest.hexdigest() != expected["sha256"]:
        raise ValueError(f"artifact payload differs from manifest: {name}")


def _verify_full_archive(
    archive: zipfile.ZipFile,
    names: list[str],
    component: str,
    entry: dict,
) -> None:
    """Verify the full managed inventory and read preserved defaults."""
    managed = {
        name
        for name in names
        if not _is_preserved(name, tuple(entry["preserve"]))
    }
    if managed != set(entry["files"]):
        raise ValueError(f"full artifact inventory differs: {component}")
    for name in managed:
        _verify_payload(archive, name, entry["files"][name])
    # Preserved defaults are allowed for a first install, but CRC
    # errors in them must still fail before publication.
    for name in set(names) - managed:
        with archive.open(name) as stream:
            while stream.read(1024 * 1024):
                pass
    if "plugin.json" in names:
        plugin = json.loads(archive.read("plugin.json"))
        if (
            plugin.get("id") != component
            or plugin.get("version") != entry["version"]
        ):
            raise ValueError(f"plugin archive identity differs: {component}")
        declared = plugin.get("entry", {})
        required = plugin.get("pack_requires", [])
        if not isinstance(declared, dict) or not isinstance(required, list):
            raise ValueError(
                f"invalid plugin payload declarations: {component}",
            )
        for value in [*declared.values(), *required]:
            if (
                not isinstance(value, str)
                or not value
                or safe_relative_path(value) != value
            ):
                raise ValueError(
                    f"unsafe plugin required payload: {component}",
                )
            if value not in managed or not archive.getinfo(value).file_size:
                raise ValueError(
                    f"plugin {component} is missing required payload: {value}",
                )


def _verify_delta_archive(
    archive: zipfile.ZipFile,
    names: list[str],
    component: str,
    entry: dict,
    delta: dict,
) -> None:
    """Verify identity, reconstruction operations and every delta byte."""
    document = json.loads(archive.read("delta.json"))
    if (
        document.get("schema_version") != 1
        or document.get("component") != component
        or document.get("base_version") != delta["from"]
    ):
        raise ValueError(f"delta identity/inventory differs: {component}")
    if (
        document.get("target_version") != entry["version"]
        or document.get("final_files") != entry["files"]
        or (not isinstance(document.get("base_files"), dict))
    ):
        raise ValueError(f"delta identity/inventory differs: {component}")
    operations = {}
    for operation in ("add", "replace", "delete"):
        values = document.get(operation)
        if not isinstance(values, list) or any(
            (not isinstance(p, str) for p in values)
        ):
            raise ValueError("invalid delta operation list")
        if len(values) != len(set(values)):
            raise ValueError("duplicate delta operation")
        for name in values:
            if safe_relative_path(name) != name or _is_preserved(
                name,
                tuple(entry["preserve"]),
            ):
                raise ValueError("delta modifies a preserved or unsafe path")
        operations[operation] = set(values)
    adds, replaces, deletes = (
        operations[key] for key in ("add", "replace", "delete")
    )
    before, after = (set(document["base_files"]), set(entry["files"]))
    if (
        adds & replaces
        or (adds | replaces) & deletes
        or adds != after - before
    ):
        raise ValueError(
            "delta operations cannot reconstruct target inventory",
        )
    if (
        deletes != before - after
        or not replaces <= before & after
        or any(
            (
                document["base_files"][name] != entry["files"][name]
                for name in (before & after) - replaces
            )
        )
    ):
        raise ValueError(
            "delta operations cannot reconstruct target inventory",
        )
    if set(names) != {
        "delta.json",
        *(f"files/{name}" for name in adds | replaces),
    }:
        raise ValueError(
            "delta operations cannot reconstruct target inventory",
        )
    for name in adds | replaces:
        _verify_payload(archive, f"files/{name}", entry["files"][name])


def _verify_archive(
    path: Path,
    component: str,
    entry: dict,
    delta: dict | None,
    independent_application: str | None = None,
) -> None:
    with zipfile.ZipFile(path) as archive:
        infos = archive.infolist()
        names = [info.filename for info in infos]
        limits = _archive_limits(component)
        if (
            len(names) != len(set(names))
            or len(infos) > limits[0]
            or sum(info.file_size for info in infos) > limits[1]
            or any(info.file_size > limits[2] for info in infos)
        ):
            raise ValueError("invalid archive inventory or size limits")
        for info in infos:
            if (
                info.is_dir()
                or safe_relative_path(info.filename) != info.filename
                or stat.S_IFMT(info.external_attr >> 16)
                not in (0, stat.S_IFREG)
            ):
                raise ValueError(
                    f"unsupported archive member: {info.filename}",
                )
            relative = (
                info.filename.removeprefix("files/")
                if delta is not None
                else info.filename
            )
            parts = PurePosixPath(relative).parts
            if relative == "plugin.json" or (
                len(parts) >= 3
                and parts[-3] == "plugins_bundle"
                and parts[-1] == "plugin.json"
            ):
                plugin = json.loads(archive.read(info.filename))
                if plugin.get("type") == "app" and not (
                    relative == "plugin.json"
                    and component == independent_application
                    and plugin.get("id") == independent_application
                ):
                    raise ValueError(
                        "Applications require an independent release",
                    )
            if component == "ugsci" and (
                relative == "visualization/data"
                or relative.startswith("visualization/data/")
            ):
                raise ValueError(
                    "UGSci visualization test data must not be published",
                )
        if delta is None:
            _verify_full_archive(archive, names, component, entry)
            return
        _verify_delta_archive(archive, names, component, entry, delta)


def verify_component_archives(
    component,
    entry,
    archive_path,
    key,
    independent_application=None,
):
    if not isinstance(entry.get("full"), dict):
        raise ValueError(f"full fallback is required: {component}")
    deltas = entry.get("deltas", [])
    for delta in [None, *deltas]:
        item = entry["full"] if delta is None else delta
        path = archive_path(item)
        if (
            path.stat().st_size != item["size"]
            or sha256_file(path) != item["sha256"]
        ):
            raise ValueError(f"artifact size/hash mismatch: {component}")
        _verify_signature(path, item["signature"], key)
        _verify_archive(path, component, entry, delta, independent_application)
    return 1 + len(deltas)


def verify_release(
    root: Path,
    manifest_path: Path,
    *,
    target: str,
    base_url: str,
    public_key: str,
    independent_application: str | None = None,
    require_desktop_set: bool = False,
) -> dict:
    root = Path(filesystem_path(root))
    manifest_path = Path(filesystem_path(manifest_path))
    key = Ed25519PublicKey.from_public_bytes(
        decode_base64(public_key, label="public key"),
    )
    _verify_signature(
        manifest_path,
        manifest_path.with_suffix(".json.sig")
        .read_text(encoding="ascii")
        .strip(),
        key,
    )
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if require_desktop_set:
        policy = Path(__file__).resolve().parents[2] / "src/qwenpaw"
        required = (
            runpy.run_path(str(policy / "update_policy.py"))[
                "DIRECTORY_COMPONENT_IDS"
            ]
            | runpy.run_path(str(policy / "bundled_plugin_policy.py"))[
                "BUNDLED_PLUGIN_IDS"
            ]
        )
        found = set(manifest["components"])
        if found != required:
            raise ValueError(
                f"Desktop component set mismatch: missing {sorted(required - found)}, "
                f"unexpected {sorted(found - required)}",
            )
    validate_manifest(
        manifest,
        expected_target=target,
        core_version=manifest["release_version"],
    )
    count = 0
    for component, entry in manifest["components"].items():
        count += verify_component_archives(
            component,
            entry,
            lambda item: _artifact_path(root, base_url, item["url"]),
            key,
            independent_application,
        )
    return {
        "target": target,
        "version": manifest["release_version"],
        "components": len(manifest["components"]),
        "artifacts": count,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--release-root", type=Path, required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--target", required=True)
    parser.add_argument("--require-desktop-set", action="store_true")
    parser.add_argument("--base-url", required=True)
    parser.add_argument(
        "--public-key",
        default=os.environ.get("COMPONENT_SIGNING_PUBLIC_KEY", ""),
    )
    args = parser.parse_args()
    policy = json.loads(
        Path(__file__)
        .with_name("component_compatibility.json")
        .read_text(encoding="utf-8"),
    )
    manifest = json.loads(
        Path(filesystem_path(args.manifest)).read_text(encoding="utf-8"),
    )
    if manifest.get("protocol_version") != policy[
        "protocol_version"
    ] or Version(manifest["core_min_version"]) < Version(
        policy["core_min_version"],
    ):
        raise SystemExit(
            "release does not satisfy the desktop compatibility policy",
        )
    print(
        json.dumps(
            verify_release(
                args.release_root,
                args.manifest,
                target=args.target,
                base_url=args.base_url,
                public_key=args.public_key,
                require_desktop_set=args.require_desktop_set,
            ),
        ),
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
