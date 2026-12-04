# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Adapter extension point; importing the package never imports optional
engines.
"""

from __future__ import annotations

import importlib
from abc import ABC, abstractmethod
from pathlib import Path
from types import ModuleType

from ..dependencies import checked_path
from ..errors import ReservoirIOError
from ..models import (
    Capability,
    DataKind,
    Format,
    ReadOptions,
    ReservoirData,
    WriteOptions,
)


def require_module(name: str, extra: str) -> ModuleType:
    """Load a backend on demand and expose actionable dependency failures."""
    try:
        return importlib.import_module(name)
    except (ImportError, OSError) as exc:
        raise ReservoirIOError(
            "backend_unavailable",
            f"Cannot load {name}: {exc}",
            extra=extra,
            install=f"pip install 'ugsci-reservoir-io[{extra}]'",
        ) from exc


class Adapter(ABC):
    (
        "Implement advertised operations and explicitly reject everything "
        "else."
    )

    id: str
    capabilities: tuple[Capability, ...]

    def source_paths(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        *,
        workspace: Path | None = None,
    ) -> list[Path]:
        (
            "Enumerate files consumed by this read, for scope and revision "
            "checks."
        )
        del format, kind
        return [checked_path(path, workspace)]

    @abstractmethod
    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> ReservoirData:
        """Read one object, preserving source-specific meaning in metadata."""

    def write(
        self,
        data: ReservoirData,
        path: Path,
        format: Format,
        options: WriteOptions,
    ) -> list[str]:
        """Write a staged artifact and return information-loss notices."""
        raise ReservoirIOError(
            "unsupported_operation",
            "This adapter has no writer.",
            adapter=self.id,
        )

    def readback_options(
        self,
        data: ReservoirData,
        options: WriteOptions,
    ) -> ReadOptions:
        """Provide the selectors needed to read a newly generated artifact."""
        del data, options
        return ReadOptions()
