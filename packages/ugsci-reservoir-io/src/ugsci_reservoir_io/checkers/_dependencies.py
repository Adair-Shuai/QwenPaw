# -*- coding: utf-8 -*-
"""Conservative literal INCLUDE manifest for the external deckcheck process.

This scanner only identifies possible file reads; it is not a keyword parser.
It deliberately over-approximates line-leading INCLUDE statements so keyword
classification cannot silently remove a dependency from the workspace guard.
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path
from typing import Literal

from ..errors import ReservoirIOError
from ..storage import sha256_file

_TOKENS = re.compile(r"'(?:''|[^'])*'|--[^\r\n]*|/|[^\s/]+")


def _tokens(line: str) -> list[str]:
    # Comments must be removed outside quotes, including when adjacent to data.
    clean: list[str] = []
    quoted = False
    position = 0
    while position < len(line):
        if line[position] == "'":
            quoted = not quoted
        if not quoted and line[position : position + 2] == "--":
            break
        clean.append(line[position])
        position += 1
    return _TOKENS.findall("".join(clean))


# Keep read-set limits and include resolution in the same traversal.
# pylint: disable-next=too-many-statements
def source_manifest(
    path: Path,
    *,
    workspace: Path | None,
    include_base: Literal["file", "deck"],
    expand_includes: bool,
) -> dict[Path, str | None]:
    """Fingerprint UTF-8 sources before launching a checker, including missing
    refs.

    Literal single-quoted/bare names and multiple names per INCLUDE are
    supported.
    Missing files and cycles are left for deckcheck to diagnose. Macros and
    unterminated INCLUDE records are rejected because their read set is
    unknown.
    Limits: 512 referenced files, 32 levels, 128 MiB of distinct existing
    sources.
    """
    manifest: dict[Path, str | None] = {}
    remaining_bytes = 128 * 1024 * 1024
    root = path.resolve()
    boundary = workspace.resolve() if workspace is not None else None

    # pylint: disable-next=too-many-branches
    def visit(candidate: Path, depth: int) -> None:
        nonlocal remaining_bytes
        current = candidate.resolve()
        if boundary is not None and not current.is_relative_to(boundary):
            raise ReservoirIOError(
                "path_outside_workspace",
                "A deckcheck source escapes the workspace.",
                path=str(current),
            )
        if current in manifest:
            return
        if depth > 32 or len(manifest) >= 512:
            raise ReservoirIOError(
                "include_limit",
                "Deckcheck dependency traversal limit reached.",
            )
        if not current.is_file():
            manifest[current] = None
            return
        with current.open("rb") as stream:
            content = stream.read(remaining_bytes + 1)
        remaining_bytes -= len(content)
        if remaining_bytes < 0:
            raise ReservoirIOError(
                "source_limit",
                "Deckcheck sources exceed 128 MiB.",
            )
        manifest[current] = hashlib.sha256(content).hexdigest()
        try:
            lines = content.decode("utf-8-sig").splitlines()
        except UnicodeDecodeError as exc:
            raise ReservoirIOError(
                "unsupported_encoding",
                "Deckcheck requires UTF-8 input; convert a copy first.",
                path=str(current),
            ) from exc
        if not expand_includes:
            return
        # Examine every line independently: a malformed earlier record must not
        # hide a later INCLUDE from the dependency boundary check.
        for index, line in enumerate(lines):
            tokens = _tokens(line)
            if not tokens or tokens[0].upper() != "INCLUDE":
                continue
            names: list[str] = []
            pending = tokens[1:]
            cursor = index + 1
            while True:
                for token in pending:
                    if token == "/":
                        break
                    if token.startswith("'") and not token.endswith("'"):
                        raise ReservoirIOError(
                            "unsupported_include",
                            "An INCLUDE filename has an unclosed quote.",
                            path=str(current),
                            line=index + 1,
                        )
                    name = (
                        token[1:-1].replace("''", "'")
                        if token.startswith("'")
                        else token
                    )
                    if "$" in name:
                        raise ReservoirIOError(
                            "unresolved_include",
                            "Expand variable-based INCLUDE paths first.",
                        )
                    if name.strip():
                        names.append(name.strip())
                if "/" in pending:
                    break
                if cursor >= len(lines):
                    raise ReservoirIOError(
                        "unsupported_include",
                        "Cannot bound an unterminated INCLUDE record.",
                        path=str(current),
                        line=index + 1,
                    )
                pending = _tokens(lines[cursor])
                cursor += 1
            base = root.parent if include_base == "deck" else current.parent
            for name in names:
                visit(base / name, depth + 1)

    visit(root, 0)
    if manifest[root] is None:
        raise ReservoirIOError(
            "missing_source",
            "The deck does not exist.",
            path=str(root),
        )
    return manifest


def assert_unchanged(manifest: dict[Path, str | None]) -> None:
    """Reject results obtained while source files or checker assets changed."""
    for path, expected in manifest.items():
        actual = sha256_file(path) if path.is_file() else None
        if actual != expected:
            raise ReservoirIOError(
                "revision_conflict",
                "A checker source or asset changed during execution.",
                path=str(path),
            )
