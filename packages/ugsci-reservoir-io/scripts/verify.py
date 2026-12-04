# -*- coding: utf-8 -*-
"""Run explicit regression profiles; missing backends fail rather than skip."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    (
        "Validate complete suite registration, then run selected real-backend "
        "tests."
    )
    manifest = json.loads(
        (ROOT / "scripts" / "test_manifest.json").read_text(encoding="utf-8"),
    )
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "profiles",
        nargs="*",
        help="core grid arrow cmg summary eclipse deckcheck",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Validate the suite manifest only.",
    )
    arguments = parser.parse_args()
    listed = [path for suite in manifest.values() for path in suite]
    actual = {
        path.relative_to(ROOT).as_posix()
        for path in (ROOT / "tests").rglob("test_*.py")
    }
    if len(listed) != len(set(listed)) or set(listed) != actual:
        parser.error(
            (
                "Suite manifest mismatch:"
                f" unregistered={actual - set(listed)},"
                f" missing={set(listed) - actual}"
            ),
        )
    if arguments.check:
        print(
            f"Registered {len(listed)} test modules across"
            f" {len(manifest)} profiles.",
        )
        return 0
    profiles = list(dict.fromkeys(arguments.profiles or ["core"]))
    unknown = set(profiles) - manifest.keys()
    if unknown:
        parser.error(f"Unknown test profiles: {sorted(unknown)}")
    paths = [path for profile in profiles for path in manifest[profile]]
    print(f"Running profiles: {', '.join(profiles)}", flush=True)
    environment = dict(os.environ, PYTEST_DISABLE_PLUGIN_AUTOLOAD="1")
    return subprocess.call(
        [sys.executable, "-m", "pytest", "-q", "--tb=short", *paths],
        cwd=ROOT,
        env=environment,
    )


if __name__ == "__main__":
    raise SystemExit(main())
