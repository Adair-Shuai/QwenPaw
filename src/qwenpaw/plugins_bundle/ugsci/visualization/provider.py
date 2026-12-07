# -*- coding: utf-8 -*-
"""UGSci-owned visualization backend facade."""

from __future__ import annotations

import os
from pathlib import Path
import shutil
import stat
import tempfile
from typing import Any


def _user_import_root() -> Path:
    from .backend.simulation import runtime_directory
    from qwenpaw.config.utils import get_plugins_dir

    parent = runtime_directory()
    root = parent / "user-imports"
    if root.is_dir():
        if not (root / "data").is_dir():
            raise ValueError(
                f"Visualization import storage is incomplete: {root}",
            )
        return root
    parent.mkdir(parents=True, exist_ok=True)
    plugin = Path(get_plugins_dir()) / "ugsci"
    installed = plugin / "visualization" / "data"

    def reject_links(directory, names):
        for name in names:
            path = Path(directory) / name
            info = path.lstat()
            if stat.S_ISLNK(info.st_mode) or (
                getattr(info, "st_file_attributes", 0)
                & stat.FILE_ATTRIBUTE_REPARSE_POINT
            ):
                raise ValueError(
                    f"Cannot migrate a linked visualization data path: {path}",
                )
        return ()

    with tempfile.TemporaryDirectory(
        dir=parent,
        prefix=".imports-",
    ) as temporary:
        staged = Path(temporary) / "user-imports"
        data = staged / "data"
        staged.mkdir()
        if installed.exists():
            for directory in (plugin, installed.parent, installed):
                reject_links(directory.parent, [directory.name])
            shutil.copytree(installed, data, ignore=reject_links)
        else:
            data.mkdir()
        try:
            os.rename(staged, root)
        except OSError:
            # Another initializing process can publish its complete copy first.
            if not (root / "data").is_dir():
                raise
    return root


def build_visualization_router():
    """Build a fresh visualization API router."""
    from .backend.api import build_router

    return build_router(_user_import_root())


def get_visualization_tool_bindings() -> dict[str, Any]:
    """Return visualization tool callables for UGSci registration."""
    from .backend.tools import configure_tools, get_tool_bindings

    configure_tools(_user_import_root())
    return {name: func for name, func, *_ in get_tool_bindings()}
