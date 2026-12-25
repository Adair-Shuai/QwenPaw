"""Check the installed 27-step AI proposal with a reviewed document.

Needs an explicit independent blank test PID. Bridge 1.2.0, 1.2.1 and
1.3.0 must block both fault combinations. Bridge 1.4.0 permits loading
the six-group draft. --to-check allows local steps 1-9 and a read-only
check of the first group, stopping before step 11. Never imports.
"""

import argparse
import runpy
from pathlib import Path

shared = runpy.run_path(str(Path(__file__).with_name("ai-logs-live-5173.py")))


def check(args):
    shared["check"](args, faults=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("document", "reference", "output"):
        parser.add_argument("--" + field, type=Path, required=True)
    parser.add_argument("--pid", type=int, required=True)
    parser.add_argument("--to-check", action="store_true")
    check(parser.parse_args())
