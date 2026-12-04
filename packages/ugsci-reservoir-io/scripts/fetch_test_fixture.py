# -*- coding: utf-8 -*-
"""Fetch the pinned, public rsimpy SR3 fixture outside distributable sources.
"""

from __future__ import annotations

import hashlib
from pathlib import Path
from urllib.request import urlopen

COMMIT = "532d272ba771b9093330e8bb23ebcf8cc83335ad"
URL = (
    "https://raw.githubusercontent.com/TiagoCAAmorim/simpython/"
    f"{COMMIT}/tests/sr3/dat_mini3d/mini3d.sr3"
)
SHA256 = "a7b216101dd0e86f7fd8bd3aaa2280363c540101f985423d9c15324a0487b1d8"
TARGET = (
    Path(__file__).resolve().parents[1] / ".cache" / "fixtures" / "mini3d.sr3"
)


def main() -> None:
    (
        "Download only an explicitly requested public test fixture, checking "
        "its hash."
    )
    if (
        TARGET.exists()
        and hashlib.sha256(TARGET.read_bytes()).hexdigest() == SHA256
    ):
        print(f"Verified cached fixture: {TARGET}")
        return
    with urlopen(URL, timeout=60) as response:
        content = response.read(1_000_001)
    if (
        len(content) > 1_000_000
        or hashlib.sha256(content).hexdigest() != SHA256
    ):
        raise RuntimeError(
            "SR3 fixture does not match the pinned upstream SHA-256.",
        )
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_bytes(content)
    print(f"Fetched verified fixture: {TARGET}")


if __name__ == "__main__":
    main()
