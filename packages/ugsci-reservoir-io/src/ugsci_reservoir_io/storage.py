# -*- coding: utf-8 -*-
"""Single-artifact transactions and content fingerprints.

Writers build and verify a temporary file before publishing it. New-file
publication uses a hard link to prevent races from overwriting an existing
destination. Replacements use os.replace under a library-owned file lock.
"""

from __future__ import annotations

import hashlib
import os
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory

from filelock import FileLock

from .errors import ReservoirIOError


def sha256_file(path: Path) -> str:
    """Fingerprint a file without loading large result files into memory."""
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


@contextmanager
def staged_file(
    destination: Path,
    *,
    overwrite: bool = False,
    expected_sha256: str | None = None,
) -> Iterator[Path]:
    """Publish only after the caller's writer and verification both succeed.

    No automatic rollback can protect against unrelated applications changing a
    file concurrently. expected_sha256 provides optimistic conflict detection;
    FileLock serializes cooperating library clients.
    """
    destination = destination.absolute()
    destination.parent.mkdir(parents=True, exist_ok=True)
    lock = FileLock(str(destination) + ".rio.lock", timeout=30)
    with lock:
        _check_destination(destination, overwrite, expected_sha256)
        with TemporaryDirectory(
            prefix=".rio-",
            dir=destination.parent,
        ) as directory:
            temporary = Path(directory) / destination.name
            yield temporary
            if not temporary.is_file():
                raise ReservoirIOError(
                    "write_failed",
                    "Adapter produced no output file.",
                )
            _check_destination(destination, overwrite, expected_sha256)
            # Windows _commit requires a writable descriptor, even after
            # writers close.
            with temporary.open("r+b") as stream:
                os.fsync(stream.fileno())
            if overwrite:
                os.replace(temporary, destination)
            else:
                try:
                    os.link(temporary, destination)
                except FileExistsError as exc:
                    raise ReservoirIOError(
                        "destination_exists",
                        "Destination already exists.",
                    ) from exc


def _check_destination(
    path: Path,
    overwrite: bool,
    expected: str | None,
) -> None:
    if path.is_symlink():
        raise ReservoirIOError(
            "unsafe_destination",
            "Writing through a symbolic link is not supported.",
        )
    if path.exists() and (not path.is_file() or not overwrite):
        raise ReservoirIOError(
            "destination_exists",
            "Destination already exists.",
            path=str(path),
        )
    if expected is not None and (
        not path.is_file() or sha256_file(path) != expected
    ):
        raise ReservoirIOError(
            "revision_conflict",
            "Destination changed since inspection.",
            path=str(path),
        )
