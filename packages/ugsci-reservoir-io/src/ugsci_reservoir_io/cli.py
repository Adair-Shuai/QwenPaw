# -*- coding: utf-8 -*-
"""One-request JSON CLI with clean stdout, suitable for subprocess tool
drivers.
"""

from __future__ import annotations

import argparse
import json
import sys
from contextlib import redirect_stdout
from pathlib import Path

from .agent import AgentTools
from .api import ReservoirIO
from .checkers import DeckCheckBackend, DeckCheckOptions


def main(argv: list[str] | None = None) -> int:
    (
        "Print one JSON result. Exit 0 means success; exit 1 means operation "
        "failure."
    )
    for stream in (sys.stdin, sys.stdout, sys.stderr):
        reconfigure = getattr(stream, "reconfigure", None)
        if reconfigure is not None:
            reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--workspace",
        default=".",
        help="All tool paths must resolve inside this directory.",
    )
    parser.add_argument(
        "--schemas",
        action="store_true",
        help="Print available JSON schemas.",
    )
    parser.add_argument(
        "--request",
        type=Path,
        help="Read {tool,arguments} JSON from a file; default stdin.",
    )
    parser.add_argument(
        "--deckcheck-dir",
        type=Path,
        help="Host-selected trusted external deckcheck directory.",
    )
    parser.add_argument(
        "--deckcheck-family",
        choices=["100", "300", "both"],
        default="both",
    )
    parser.add_argument(
        "--deckcheck-include-base",
        choices=["deck", "file"],
        default="deck",
    )
    parser.add_argument("--deckcheck-timeout", type=float, default=30.0)
    arguments = parser.parse_args(argv)
    if arguments.schemas:
        print(json.dumps(AgentTools.schemas(), ensure_ascii=False, indent=2))
        return 0
    try:
        raw = (
            arguments.request.read_text(encoding="utf-8-sig")
            if arguments.request is not None and str(arguments.request) != "-"
            else sys.stdin.read()
        )
        request = json.loads(raw.lstrip("\ufeff"))
        checker = (
            DeckCheckBackend(
                arguments.deckcheck_dir,
                options=DeckCheckOptions(
                    simulator=arguments.deckcheck_family,
                    include_base=arguments.deckcheck_include_base,
                ),
                timeout_seconds=arguments.deckcheck_timeout,
            )
            if arguments.deckcheck_dir is not None
            else None
        )
        # Some scientific dependencies print progress. Keep the protocol
        # channel clean.
        with redirect_stdout(sys.stderr):
            result = AgentTools(
                arguments.workspace,
                io=ReservoirIO(checker=checker),
            ).call(
                request["tool"],
                request.get("arguments", {}),
            )
    except (OSError, ValueError, TypeError, KeyError) as exc:
        result = {
            "schema_version": 1,
            "ok": False,
            "error": {"code": "invalid_request", "message": str(exc)},
        }
    print(json.dumps(result, ensure_ascii=False, allow_nan=False))
    return 0 if result["ok"] else 1
