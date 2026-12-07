#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Verify and safely apply a component delta archive."""

from __future__ import annotations

import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

from copy_windows_tree import filesystem_path
from component_common import (
    DEFAULT_PRESERVE_PATHS,
    file_inventory,
    read_component_metadata,
    safe_relative_path,
)

_MAX_ARCHIVE_MEMBERS = 10_000
_MAX_ARCHIVE_BYTES = 768 * 1024 * 1024
_MAX_MEMBER_BYTES = 128 * 1024 * 1024
_LARGE_DIRECTORY_ARCHIVE_LIMITS = {
    "python-packages": (150_000, 6 * 1024**3, 1024**3),
}
_INTERNAL_PRESERVED_NAMES = (
    ".uninstalled",
    ".bundle_hash",
    ".bundle_revision",
    ".bundle_complete",
)


def _archive_limits(component: str) -> tuple[int, int, int]:
    return _LARGE_DIRECTORY_ARCHIVE_LIMITS.get(
        component,
        (_MAX_ARCHIVE_MEMBERS, _MAX_ARCHIVE_BYTES, _MAX_MEMBER_BYTES),
    )


def _is_preserved(relative: str, preserve_paths: tuple[str, ...]) -> bool:
    """Mirror the runtime ``update.py`` preserved-path predicate."""
    if relative in _INTERNAL_PRESERVED_NAMES:
        return True
    return any(
        relative == prefix or relative.startswith(f"{prefix}/")
        for prefix in preserve_paths
    )


def apply_delta(
    base: Path,
    archive_path: Path,
    output: Path,
    *,
    preserve_paths: tuple[str, ...] | None = None,
) -> dict:
    # pylint: disable=too-many-branches,too-many-statements
    base = Path(filesystem_path(base)).resolve()
    output = Path(filesystem_path(output)).resolve()
    archive_path = Path(filesystem_path(archive_path))
    if output == base or base in output.parents:
        raise ValueError(
            "output must not replace or reside inside base component",
        )
    if output.exists() and not output.is_dir():
        raise ValueError("output must be a directory when it exists")
    with zipfile.ZipFile(archive_path) as archive:
        infos = archive.infolist()
        if len({info.filename for info in infos}) != len(infos):
            raise ValueError(
                "component delta contains duplicate archive members",
            )
        for info in infos:
            if (
                info.is_dir()
                or (info.external_attr >> 16) & 0o170000 == 0o120000
            ):
                raise ValueError(
                    "component delta may not contain links or directories",
                )
        try:
            delta = json.loads(archive.read("delta.json"))
        except (KeyError, json.JSONDecodeError) as exc:
            raise ValueError("invalid component delta archive") from exc
        if not isinstance(delta, dict):
            raise ValueError("delta.json must contain an object")
        max_members, max_bytes, max_member_bytes = _archive_limits(
            str(delta.get("component", "")),
        )
        if len(infos) > max_members:
            raise ValueError(
                "component delta contains too many archive members",
            )
        if sum(info.file_size for info in infos) > max_bytes:
            raise ValueError("component delta is too large to extract")
        if any(info.file_size > max_member_bytes for info in infos):
            raise ValueError("component delta member is too large")
        if delta.get("schema_version") != 1:
            raise ValueError("unsupported component delta schema")
        if not isinstance(delta.get("base_files"), dict) or not isinstance(
            delta.get("final_files"),
            dict,
        ):
            raise ValueError("delta must contain base_files and final_files")
        component_id, base_version, _ = read_component_metadata(base)
        if (
            delta.get("component") != component_id
            or delta.get("base_version") != base_version
        ):
            raise ValueError(
                "delta component or base version does not match base",
            )
        if (
            not isinstance(delta.get("target_version"), str)
            or not delta["target_version"]
        ):
            raise ValueError("delta target_version is required")
        operations = {}
        for operation in ("add", "replace", "delete"):
            values = delta.get(operation, [])
            if not isinstance(values, list) or any(
                not isinstance(item, str) for item in values
            ):
                raise ValueError(f"invalid {operation} list")
            normalized = [safe_relative_path(item) for item in values]
            if len(normalized) != len(set(normalized)):
                raise ValueError(f"duplicate paths in {operation} list")
            operations[operation] = normalized
        if set(operations["add"]) & set(operations["replace"]):
            raise ValueError("path cannot be both added and replaced")
        if (set(operations["add"]) | set(operations["replace"])) & set(
            operations["delete"],
        ):
            raise ValueError("path cannot be both written and deleted")
        expected_members = {
            "delta.json",
            *(
                f"files/{path}"
                for path in operations["add"] + operations["replace"]
            ),
        }
        actual_members = {info.filename for info in infos}
        if actual_members != expected_members:
            raise ValueError(
                "delta archive contains unexpected or missing members",
            )
        raw_preserve = (
            list(preserve_paths)
            if preserve_paths is not None
            else delta.get("preserve", list(DEFAULT_PRESERVE_PATHS))
        )
        if not isinstance(raw_preserve, list) or not all(
            isinstance(item, str) for item in raw_preserve
        ):
            raise ValueError("delta preserve list is invalid")
        preserve_paths = tuple(raw_preserve)
        # Mirror the runtime client: a delta may never touch preserved data.
        for operation in ("add", "replace", "delete"):
            for relative in operations[operation]:
                if _is_preserved(relative, preserve_paths):
                    raise ValueError(
                        "delta may not modify preserved data: " f"{relative}",
                    )
        current = file_inventory(base, preserve_paths)
        expected_base = delta.get("base_files")
        if expected_base is not None and current != expected_base:
            raise ValueError("base component does not match delta")
        # Publish with an atomic rename, including when TEMP is on another disk.
        output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(
            dir=output.parent,
            prefix=".delta-",
        ) as temp:
            staged = Path(temp) / "component"
            shutil.copytree(base, staged)
            for relative in operations["delete"]:
                candidate = (staged / relative).resolve()
                candidate.relative_to(staged.resolve())
                if candidate.exists():
                    candidate.unlink()
                parent = candidate.parent
                while parent != staged and parent.is_dir():
                    try:
                        parent.rmdir()
                    except OSError:
                        break
                    parent = parent.parent
            for relative in [*operations["add"], *operations["replace"]]:
                member = f"files/{relative}"
                if member not in archive.namelist():
                    raise ValueError(f"delta payload missing {relative}")
                candidate = (staged / relative).resolve()
                candidate.relative_to(staged.resolve())
                candidate.parent.mkdir(parents=True, exist_ok=True)
                candidate.write_bytes(archive.read(member))
                metadata = delta["final_files"].get(relative, {})
                mode = metadata.get("mode")
                if type(mode) is int and 0 <= mode <= 0o7777:
                    candidate.chmod(mode)
            actual = file_inventory(staged, preserve_paths)
            if actual != delta.get("final_files"):
                raise ValueError(
                    "final component inventory does not match delta",
                )
            previous = output.parent / f".{output.name}.previous"
            if previous.exists():
                shutil.rmtree(previous)
            if output.exists():
                output.replace(previous)
            try:
                staged.replace(output)
            except Exception:
                if previous.exists() and not output.exists():
                    previous.replace(output)
                raise
            if previous.exists():
                shutil.rmtree(previous)
        return delta


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", type=Path, required=True)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    delta = apply_delta(
        args.base.resolve(),
        args.archive.resolve(),
        args.output.resolve(),
    )
    print(f"verified {delta['component']} {delta['target_version']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
