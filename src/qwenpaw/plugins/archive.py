# -*- coding: utf-8 -*-
"""Shared bounded plugin archive extraction and source-root selection."""

from pathlib import Path, PurePosixPath
import os
import shutil
import stat

from ..utils.windows_paths import io_path


def safe_extract_zip(archive, destination):
    """Reject duplicate, escaping, linked or oversized ZIP members."""
    root = Path(destination).resolve()
    entries = archive.infolist()
    if (
        len(entries) > 50000
        or sum(row.file_size for row in entries) > 256 * 1024 * 1024
    ):
        raise ValueError("Plugin archive exceeds limits")
    names = set()
    for row in entries:
        name = row.filename
        path = PurePosixPath(name)
        # pylint: disable=too-many-boolean-expressions
        if (
            not name
            or "\\" in name
            or ":" in name
            or path.is_absolute()
            or any(
                part in {"", ".", ".."} for part in name.rstrip("/").split("/")
            )
            or stat.S_ISLNK(row.external_attr >> 16)
            or name.casefold() in names
            or not (root / name).resolve().is_relative_to(root)
        ):
            raise ValueError(
                "unsafe plugin archive (Zip Slip detected: "
                "unsafe archive member)",
            )
        names.add(name.casefold())
    for entry in entries:
        target = io_path(root / entry.filename)
        if entry.is_dir():
            os.makedirs(target, exist_ok=True)
            continue
        os.makedirs(os.path.dirname(target), exist_ok=True)
        with archive.open(entry) as source, open(target, "xb") as output:
            shutil.copyfileobj(source, output, length=1024 * 1024)


def find_plugin_root(base: Path) -> Path:
    """Locate a root manifest or a manifest in an archive wrapper directory."""
    if (base / "plugin.json").is_file():
        return base
    for child in base.iterdir():
        if child.is_dir() and (child / "plugin.json").is_file():
            return child
    raise ValueError(
        "Invalid plugin archive structure: no plugin.json found in archive "
        "root or top-level subdirectory",
    )
