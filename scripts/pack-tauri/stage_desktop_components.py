#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Stage active desktop layers as generic managed component sources."""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil

try:
    from copy_windows_tree import copy_tree, remove_tree
except ModuleNotFoundError:
    _helper_spec = importlib.util.spec_from_file_location(
        "qwenpaw_copy_windows_tree",
        Path(__file__).with_name("copy_windows_tree.py"),
    )
    if _helper_spec is None or _helper_spec.loader is None:
        raise
    _helper = importlib.util.module_from_spec(_helper_spec)
    _helper_spec.loader.exec_module(_helper)
    copy_tree = _helper.copy_tree
    remove_tree = _helper.remove_tree

from packaging.version import InvalidVersion, Version

SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")


def backend_release_version(value: str) -> Version:
    """Versions the shipped native supervisor can compare to its handshake."""
    parsed = Version(value)
    if (
        parsed.epoch
        or parsed.local is not None
        or len(parsed.release) != 3
        or parsed.dev is not None
    ):
        raise ValueError(
            f"unsupported desktop backend component version: {value}",
        )
    return parsed


def _safe_relative(value: str) -> PurePosixPath:
    path = PurePosixPath(value)
    if not value or path.is_absolute() or ".." in path.parts or "\\" in value:
        raise ValueError(f"unsafe active component path: {value!r}")
    return path


def _tree_digest(root: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(
        root.rglob("*"),
        key=lambda p: p.relative_to(root).as_posix(),
    ):
        if path == root / "component.json":
            continue  # The descriptor must not hash itself on a repeated build.
        if path.is_symlink():
            raise ValueError(f"component trees cannot contain links: {path}")
        if not path.is_file():
            continue
        relative = path.relative_to(root).as_posix().encode()
        digest.update(len(relative).to_bytes(4, "big"))
        digest.update(relative)
        with path.open("rb") as stream:
            while chunk := stream.read(1024 * 1024):
                digest.update(chunk)
    return digest.hexdigest()


def _release_version(value: str, fallback: str, digest: str) -> str:
    try:
        return str(Version(value))
    except InvalidVersion:
        base = Version(fallback)
        return f"{base.public}+sha.{digest[:12]}"


def _normalize_python_packages_metadata(root: Path) -> None:
    """Remove backend-only fields from the reusable dependency layer."""
    metadata_path = root / ".ugsci-component.json"
    if not metadata_path.is_file():
        return
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    normalized = {
        "schemaVersion": 2,
        "dependencyVersion": metadata.get("dependencyVersion"),
        "desktopRequirementsSha256": metadata.get(
            "desktopRequirementsSha256",
        ),
    }
    if not all(
        isinstance(value, str) and value
        for value in normalized.values()
        if value != 2
    ):
        raise ValueError("python-packages metadata is incomplete")
    metadata_path.write_text(
        json.dumps(normalized, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def describe_component(
    source: Path,
    component_id: str,
    entry: dict,
    fallback_version: str,
) -> dict:
    """Use identical metadata and identities in installers and update archives."""
    if component_id == "python-packages":
        _normalize_python_packages_metadata(source)
    digest = _tree_digest(source)
    version = (
        f"0+sha.{digest[:16]}"
        if component_id == "python-packages"
        else _release_version(
            str(entry.get("version", "")),
            fallback_version,
            digest,
        )
    )
    return {
        "schema_version": 1,
        "id": component_id,
        "version": version,
        "kind": str(entry.get("kind") or "directory"),
        "install_scope": "desktop-runtime",
        "active_path": entry["path"],
        "content_sha256": digest,
        "preserve": [],
    }


def stage(
    binaries: Path,
    output: Path,
    fallback_version: str,
    only: str | None = None,
    version: str | None = None,
) -> list[dict]:
    if version and (only is None or only == "python-packages"):
        raise ValueError(
            "version override requires one non-content-addressed component",
        )
    active_path = binaries / "state" / "active.json"
    active = json.loads(active_path.read_text(encoding="utf-8"))
    if active.get("schemaVersion") != 1 or not isinstance(
        active.get("components"),
        dict,
    ):
        raise ValueError("desktop active.json is invalid")
    resource_root = binaries.parent.resolve()
    output.mkdir(parents=True, exist_ok=True)
    if only is not None and only not in active["components"]:
        raise ValueError(f"desktop artifact has no active component: {only}")
    staged: list[dict] = []
    for component_id, entry in sorted(active["components"].items()):
        if only is not None and component_id != only:
            continue
        if not isinstance(component_id, str) or not SAFE_ID.fullmatch(
            component_id,
        ):
            raise ValueError(f"unsafe desktop component id: {component_id!r}")
        if not isinstance(entry, dict):
            raise ValueError(f"invalid active component entry: {component_id}")
        relative = _safe_relative(str(entry.get("path", "")))
        source = (resource_root / Path(*relative.parts)).resolve()
        if resource_root not in source.parents or not source.is_dir():
            raise ValueError(
                f"active component source is missing or outside resources: {source}",
            )
        destination = output / component_id
        if destination.exists():
            remove_tree(destination)
        if os.name == "nt":
            copy_tree(source, destination)
        else:
            shutil.copytree(source, destination, symlinks=False)
        descriptor = describe_component(
            destination,
            component_id,
            entry,
            fallback_version,
        )
        if version:
            descriptor["version"] = str(
                backend_release_version(version)
                if component_id == "backend"
                else Version(version),
            )
        (destination / "component.json").write_text(
            json.dumps(
                descriptor,
                ensure_ascii=False,
                indent=2,
                sort_keys=True,
            )
            + "\n",
            encoding="utf-8",
            newline="\n",
        )
        staged.append(descriptor)
    return staged


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--binaries", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--fallback-version", required=True)
    parser.add_argument("--only", help="Stage exactly one active component")
    parser.add_argument("--version", help="Version of the selected component")
    args = parser.parse_args()
    staged = stage(
        args.binaries.resolve(),
        args.output.resolve(),
        args.fallback_version.strip(),
        args.only,
        args.version,
    )
    print(json.dumps(staged, ensure_ascii=False, sort_keys=True))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
