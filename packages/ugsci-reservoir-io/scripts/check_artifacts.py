# -*- coding: utf-8 -*-
"""Inspect actual wheel/sdist members and reject caches or bundled model data.
"""

from __future__ import annotations

import argparse
import tarfile
import zipfile
from pathlib import Path, PurePosixPath


def check_artifact(path: Path) -> None:
    """Check distribution contents, not merely the presence of an archive."""
    if path.suffix == ".whl":
        with zipfile.ZipFile(path) as archive:
            names = archive.namelist()
        is_wheel = True
    elif path.name.endswith(".tar.gz"):
        with tarfile.open(path) as archive:
            if any(
                member.issym() or member.islnk()
                for member in archive.getmembers()
            ):
                raise RuntimeError(
                    f"Source distribution contains a link: {path}",
                )
            names = [
                member.name
                for member in archive.getmembers()
                if member.isfile()
            ]
        is_wheel = False
    else:
        raise ValueError(f"Unsupported artifact: {path}")
    if len(names) != len(set(names)):
        raise RuntimeError("Distribution contains duplicate member paths.")
    for name in names:
        parts = PurePosixPath(name).parts
        if ".." in parts or PurePosixPath(name).is_absolute():
            raise RuntimeError(f"Unsafe member path: {name}")
        normalized = name.lower()
        forbidden = {
            ".venv",
            ".cache",
            "__pycache__",
            ".pytest_cache",
            ".git",
            "node_modules",
        }
        if forbidden.intersection(parts) or "visualization/data" in normalized:
            raise RuntimeError(
                f"Local data/cache leaked into distribution: {name}",
            )
        if PurePosixPath(name).name in {
            "keyword-schema.json",
            "keyword-sections.csv",
            "constraints.json",
        }:
            raise RuntimeError(
                f"External deckcheck rule data was bundled: {name}",
            )
        if PurePosixPath(name).suffix.lower() in {
            ".sr3",
            ".pdf",
            ".pyc",
            ".egrid",
            ".unsmry",
        }:
            raise RuntimeError(
                f"A sample, manual or generated file was bundled: {name}",
            )
        if is_wheel and not (
            parts[0] == "ugsci_reservoir_io" or parts[0].endswith(".dist-info")
        ):
            raise RuntimeError(f"Unexpected top-level wheel content: {name}")
    if not any(name.endswith("ugsci_reservoir_io/api.py") for name in names):
        raise RuntimeError("The public API is missing from the artifact.")
    print(
        f"Verified {path.name}: {len(names)} members, no local model data or"
        " caches.",
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "directory",
        type=Path,
        nargs="?",
        default=Path("dist"),
    )
    args = parser.parse_args()
    wheels = list(args.directory.glob("*.whl"))
    sources = list(args.directory.glob("*.tar.gz"))
    if not wheels or not sources:
        parser.error("Build both wheel and sdist before checking artifacts.")
    for path in [*wheels, *sources]:
        check_artifact(path)


if __name__ == "__main__":
    main()
