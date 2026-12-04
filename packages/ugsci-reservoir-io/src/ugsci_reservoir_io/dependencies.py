# -*- coding: utf-8 -*-
"""Identify literal case dependencies before native parsers read their
contents.
"""

from __future__ import annotations

import re
from pathlib import Path

from .errors import ReservoirIOError
from .models import Format
from .validation import include_references


def checked_path(path: Path, workspace: Path | None = None) -> Path:
    (
        "Resolve symlinks and optionally enforce a caller's workspace "
        "boundary."
    )
    resolved = path.resolve()
    if workspace is not None and not resolved.is_relative_to(
        workspace.resolve(),
    ):
        raise ReservoirIOError(
            "path_outside_workspace",
            "A source or dependency escapes the configured workspace.",
        )
    if not resolved.is_file():
        raise ReservoirIOError(
            "missing_source",
            "A required source file is missing.",
            path=str(path),
        )
    return resolved


def deck_dependencies(
    path: Path,
    *,
    workspace: Path | None = None,
) -> list[Path]:
    """Resolve literal ECL INCLUDE files; reject macros, cycles and excessive
    nesting.

    This is a dependency manifest, not an ECL grammar checker or an operating
    system sandbox. Relative paths follow OPM's top-level deck directory rule.
    """
    visited: set[Path] = set()
    active: set[Path] = set()
    paths: list[Path] = []
    root_directory = checked_path(path, workspace).parent

    def visit(candidate: Path, depth: int) -> None:
        current = checked_path(candidate, workspace)
        if current in active:
            raise ReservoirIOError(
                "include_cycle",
                "An INCLUDE cycle was found.",
                path=str(current),
            )
        if current in visited:
            return
        if depth > 32 or len(paths) >= 512:
            raise ReservoirIOError(
                "include_limit",
                "INCLUDE traversal exceeds the supported limit.",
            )
        active.add(current)
        visited.add(current)
        paths.append(current)
        content = current.read_text(encoding="utf-8-sig")
        if re.search(r"(?im)^\s*(?:PYINPUT|IMPORT)\b", content):
            raise ReservoirIOError(
                "unsupported_directive",
                "PYINPUT and binary IMPORT are outside this adapter.",
            )
        for reference in include_references(content, Format.ECLIPSE_DECK):
            if "$" in reference:
                raise ReservoirIOError(
                    "unresolved_include",
                    "Expand variable-based INCLUDE paths before parsing.",
                )
            visit(
                root_directory / reference.strip().replace("\\", "/"),
                depth + 1,
            )
        active.remove(current)

    visit(path, 0)
    return paths
