# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""ECL table adapter; retain res2df's native keyword and region columns."""

from __future__ import annotations

import re
from pathlib import Path

from ..dependencies import deck_dependencies
from ..errors import ReservoirIOError
from ..models import (
    Capability,
    DataKind,
    DataMetadata,
    Format,
    ReadOptions,
    ReservoirData,
    TableData,
    WriteOptions,
)
from .base import Adapter, require_module


class Res2dfAdapter(Adapter):
    id = "res2df"
    capabilities = (
        Capability(
            format=Format.ECLIPSE_TABLE,
            kind=DataKind.TABLE,
            write=True,
            backend="res2df",
            dependencies=["res2df", "opm", "resdata"],
            limitations=[
                (
                    "Supported satfunc/PVT/equil tables only; writer emits an"
                    " INCLUDE fragment, not a complete deck."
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
        return deck_dependencies(path, workspace=workspace)

    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> TableData:
        options.require_supported({"table_type", "phases"})
        if options.table_type is None:
            raise ReservoirIOError(
                "missing_table_type",
                "Choose satfunc, pvt or equil.",
            )
        if options.phases is not None and options.table_type != "equil":
            raise ReservoirIOError(
                "unsupported_option",
                "Phase context is for EQUIL tables only.",
            )
        module = require_module(f"res2df.{options.table_type}", "eclipse")
        paths = deck_dependencies(path)
        if len(paths) == 1:
            # Parsing an INCLUDE as ResdataFiles first can silently discard
            # regions beyond SATNUM/PVTNUM/EQLNUM=1 before dimension inference.
            deck = path.read_text(encoding="utf-8-sig")
            if options.phases:
                declared = set(
                    re.findall(r"(?im)^\s*(OIL|WATER|GAS)\s*$", deck),
                )
                requested = {phase.upper() for phase in options.phases}
                if declared and declared != requested:
                    raise ReservoirIOError(
                        "phase_conflict",
                        "Requested and declared phases differ.",
                    )
                if not declared:
                    deck = "\n".join(sorted(requested)) + "\n" + deck
        else:
            if options.phases is not None:
                raise ReservoirIOError(
                    "unsupported_option",
                    "Decks with INCLUDE files must declare their own phases.",
                )
            opm = require_module("opm.io", "eclipse")
            files = require_module("res2df.resdatafiles", "eclipse")
            context = opm.ParseContext(files.OPMIOPARSER_RECOVERY)
            deck = opm.Parser().parse(str(path), context)
            dimension_keyword = (
                "EQLDIMS" if options.table_type == "equil" else "TABDIMS"
            )
            if dimension_keyword not in deck:
                raise ReservoirIOError(
                    "missing_dimensions",
                    (
                        "Decks with INCLUDE files must declare"
                        f" {dimension_keyword} explicitly."
                    ),
                )
        frame = module.df(deck)
        return TableData(
            frame.reset_index(drop=True),
            DataMetadata(
                name=path.stem,
                table_type=options.table_type,
                warnings=[
                    (
                        "Table values retain the deck's unit convention; "
                        "no unit conversion was performed."
                    ),
                ],
            ),
        )

    def write(
        self,
        data: ReservoirData,
        path: Path,
        format: Format,
        options: WriteOptions,
    ) -> list[str]:
        if not isinstance(data, TableData):
            raise ReservoirIOError(
                "unsupported_kind",
                "ECL table writing requires TableData.",
            )
        table_type = options.table_type or data.metadata.table_type
        if table_type is None:
            raise ReservoirIOError(
                "missing_table_type",
                "Choose satfunc, pvt or equil.",
            )
        if options.keyword is not None:
            raise ReservoirIOError(
                "unsupported_option",
                (
                    "Filter KEYWORD rows in the table; keyword renaming is not"
                    " supported."
                ),
            )
        module = require_module(f"res2df.{table_type}", "eclipse")
        content = module.df2res(data.frame.copy(deep=True))
        if not isinstance(content, str) or not content.strip():
            raise ReservoirIOError(
                "write_failed",
                "res2df produced no INCLUDE content.",
            )
        path.write_text(content, encoding="utf-8")
        return [
            (
                "Generated INCLUDE fragment only; original formatting and"
                " unrelated keywords are outside this table projection."
            ),
        ]

    def readback_options(
        self,
        data: ReservoirData,
        options: WriteOptions,
    ) -> ReadOptions:
        table_type = options.table_type or data.metadata.table_type
        if (
            table_type == "equil"
            and isinstance(data, TableData)
            and "KEYWORD" in data.frame
            and "EQUIL" in set(data.frame["KEYWORD"])
        ):
            module = require_module("res2df.equil", "eclipse")
            return ReadOptions(
                table_type=table_type,
                phases=module.phases_from_columns(data.frame.columns).split(
                    "-",
                ),
            )
        return ReadOptions(table_type=table_type)
