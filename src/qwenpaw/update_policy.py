# -*- coding: utf-8 -*-
"""Shared preservation policy for managed plugin/component updates."""

from __future__ import annotations

DIRECTORY_COMPONENT_IDS = frozenset(
    {
        "backend",
        "python-runtime",
        "python-packages",
        "node-runtime",
        "java-runtime",
        "officecli",
        "neqsim",
        "computer-use-helper",
    },
)

# These top-level directories may contain machine-local or user-generated
# state.  A full replacement must stage the new bundle first, then overlay
# only files missing from the new bundle so shipped code/config remains
# authoritative while user data survives fallback-to-full updates.
DEFAULT_PRESERVE_PATHS = (
    "engines",
    "data",
    "state",
    "workspace",
    "models",
    "user-data",
)

# UGSci historically stored user imports beside local visualization samples.
# It explicitly opts into preserving this data subtree without preserving code.
ALLOWED_PRESERVE_PATHS = frozenset(
    (*DEFAULT_PRESERVE_PATHS, "visualization/data"),
)
