# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Selected Eclipse-compatible summary vectors through resdata."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from ..dependencies import checked_path
from ..errors import ReservoirIOError
from ..models import (
    Capability,
    DataKind,
    DataMetadata,
    Format,
    ReadOptions,
    TableData,
)
from .base import Adapter, require_module


class ResdataAdapter(Adapter):
    id = "resdata"
    capabilities = (
        Capability(
            format=Format.ECLIPSE_SUMMARY,
            kind=DataKind.TABLE,
            backend="resdata",
            dependencies=["resdata"],
            limitations=[
                (
                    "Selected vectors; SMSPEC/UNSMRY companions required. "
                    "Writing simulator restart state is not supported."
                ),
            ],
        ),
    )

    def source_paths(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        *,
        workspace: Path | None = None,
    ) -> list[Path]:
        if path.suffix.upper() not in {".SMSPEC", ".UNSMRY"}:
            raise ReservoirIOError(
                "unsupported_summary",
                "Select an unformatted SMSPEC/UNSMRY pair.",
            )
        return [
            checked_path(path.with_suffix(suffix), workspace)
            for suffix in (".SMSPEC", ".UNSMRY")
        ]

    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> TableData:
        options.require_supported({"properties"})
        if not options.properties:
            raise ReservoirIOError(
                "missing_selection",
                "Summary reads require explicit vector names.",
            )
        module = require_module("resdata.summary", "summary")
        summary = module.Summary(
            str(path),
            include_restart=False,
            lazy_load=False,
        )
        missing = [name for name in options.properties if name not in summary]
        if missing:
            raise ReservoirIOError(
                "unknown_variable",
                "Unknown summary vectors.",
                variables=missing,
            )
        frame = pd.DataFrame({"DATE": pd.to_datetime(summary.dates)})
        for name in options.properties:
            frame[name] = summary.numpy_vector(name)
        return TableData(
            frame,
            DataMetadata(
                name=path.stem,
                units={
                    name: summary.unit(name) for name in options.properties
                },
                warnings=[
                    "Only this summary case was read; restart predecessors"
                    " were excluded.",
                ],
            ),
        )
