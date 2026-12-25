# -*- coding: utf-8 -*-
"""Read a bounded Markdown header before disclosing its body to the caller."""

from __future__ import annotations

import codecs
import os
import re
import stat
from collections.abc import Callable
from dataclasses import dataclass, field
from mmap import ACCESS_READ, mmap
from pathlib import Path
from threading import Event
from typing import BinaryIO, TypeVar

from qwenpaw.portability.skill_transfer import reject_source_aliases

_T = TypeVar("_T")
# The YAML policy allows 8,192 Unicode characters and at most 80 lines.
_HEADER_BYTES = 4 * 8192 + 512
_BOUNDARY = re.compile(r"-{3,}")
# A Windows file-backed section pins the length while it is open. Elsewhere
# a concurrently truncated mapped file may signal SIGBUS during a read.
_WINDOWS_VIEW = os.name == "nt"


def _file_key(info: os.stat_result):
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise ValueError("Ambiguous memory file")
    return (
        info.st_dev,
        info.st_ino,
        info.st_size,
        info.st_mtime_ns,
        info.st_ctime_ns,
    )


_BREAKS = frozenset("\n\r\v\f\x1c\x1d\x1e\x85\u2028\u2029")


class HeaderLimit(ValueError):
    """The metadata alone exceeded the per-file header budget."""


@dataclass
class _Delimiter:
    opened: bool = False
    line: list[str] = field(default_factory=list)

    def width(self) -> int:
        """Never read past a possible closing boundary, even with CR only."""
        if not self.opened:
            return 1
        # An empty line needs at least '---' and one separator. Within a
        # metadata value a preceding line break is needed too. Whitespace
        # or dashes could already be part of a closing delimiter.
        if not self.line:
            return 4
        last = self.line[-1]
        return 1 if last == "-" or last.isspace() else 5

    def complete(self, char: str) -> bool:
        if char in _BREAKS:
            marker = _BOUNDARY.fullmatch("".join(self.line).strip())
            if marker and self.opened:
                return True
            if marker:
                self.opened = True
            elif not self.opened and self.line:
                return True
            self.line.clear()
            return False
        # A long ordinary first line (including a Markdown bullet) is
        # plain text as soon as it cannot be a metadata delimiter.
        if not self.opened:
            if not self.line and char.isspace():
                return False
            if not char.isspace() and (
                char not in "-+{"
                or (self.line and (char != self.line[-1] or char == "{"))
            ):
                return True
        self.line.append(char)
        return False


def _header(
    stream: BinaryIO,
    size: int | None = None,
    stop: Event | None = None,
) -> bytes | None:
    """Copy only the header. Release any view before the access decision."""
    if stop is not None and stop.is_set():
        return None
    if size is None:
        size = os.fstat(stream.fileno()).st_size
    if _WINDOWS_VIEW and size >= 8:
        try:
            view = mmap(
                stream.fileno(),
                min(size, _HEADER_BYTES),
                access=ACCESS_READ,
            )
        except (OSError, ValueError):
            # Some virtual filesystems only support ordinary reads.
            pass
        else:
            with view:
                prefix = _read_prefix(view, size, stop)
            if prefix is not None:
                stream.seek(len(prefix))
            return prefix
    return _read_prefix(stream, size, stop)


def _read_prefix(
    stream: BinaryIO | mmap,
    size: int,
    stop: Event | None,
) -> bytes | None:
    """Recognize all splitlines separators, without reading the body."""
    decoder = codecs.getincrementaldecoder("utf-8-sig")()
    prefix = bytearray()
    marker = _Delimiter()
    limit = min(size, _HEADER_BYTES)
    while len(prefix) < limit:
        if stop is not None and stop.is_set():
            return None
        raw = stream.read(min(marker.width(), limit - len(prefix)))
        if not raw:
            raise ValueError("Memory truncated during header read")
        prefix.extend(raw)
        for char in decoder.decode(raw):
            if marker.complete(char):
                return bytes(prefix)
    if size > len(prefix):
        raise HeaderLimit
    decoder.decode(b"", final=True)
    return bytes(prefix)


def _remaining(stream: BinaryIO, length: int) -> bytes:
    if length < 0:
        raise ValueError("Memory size changed")
    data = stream.read(length + 1)
    if len(data) != length:
        raise ValueError("Memory size changed")
    return data


def read_permitted(
    path: Path,
    root: Path,
    expected: os.stat_result,
    limit: int,
    authorize: Callable[[bytes], _T | None],
    stop: Event | None = None,
) -> tuple[bytes, _T] | None:
    """Keep one checked, non-writable handle across the access decision."""
    if expected.st_size > limit:
        raise ValueError("Oversized memory file")
    key = _file_key(expected)
    reject_source_aliases(path, root=root)
    flags = (
        os.O_RDONLY
        | getattr(os, "O_NOFOLLOW", 0)
        | getattr(os, "O_BINARY", 0)
        | getattr(os, "O_NONBLOCK", 0)
    )
    descriptor = os.open(path, flags)
    try:
        if _file_key(os.fstat(descriptor)) != key:
            raise ValueError("Memory file changed on open")
        with os.fdopen(descriptor, "rb", buffering=0, closefd=False) as stream:
            prefix = _header(stream, expected.st_size, stop)
            if prefix is None or (stop is not None and stop.is_set()):
                return None
            if (
                len(prefix) > expected.st_size
                or _file_key(os.fstat(descriptor)) != key
            ):
                raise ValueError("Memory file changed during header read")
            allowed = authorize(prefix)
            if allowed is None or (stop is not None and stop.is_set()):
                return None
            # Resolving session ownership can require a fresh chat catalog.
            if _file_key(os.fstat(descriptor)) != key:
                raise ValueError("Memory file changed during authorization")
            data = prefix + _remaining(stream, expected.st_size - len(prefix))
            if _file_key(os.fstat(descriptor)) != key:
                raise ValueError("Memory file changed during read")
            return data, allowed
    finally:
        os.close(descriptor)
