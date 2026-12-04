# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Table exchange with explicit metadata retention and CSV information loss."""

from __future__ import annotations

import json
from io import StringIO
from pathlib import Path

import pandas as pd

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

_METADATA_KEY = b"ugsci_reservoir_io"


class ExchangeAdapter(Adapter):
    (
        "Read/write portable tables; CSV deliberately requires lossy-export "
        "consent."
    )

    id = "exchange"
    capabilities = tuple(
        Capability(
            format=fmt,
            kind=DataKind.TABLE,
            write=True,
            backend="pandas",
            dependencies=["pyarrow"] if fmt == Format.PARQUET else [],
            limitations=(
                [
                    "CSV does not preserve units, provenance or exact column"
                    " types.",
                ]
                if fmt == Format.CSV
                else []
            ),
        )
        for fmt in (Format.CSV, Format.TABLE_JSON, Format.PARQUET)
    )

    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> TableData:
        options.require_supported(
            {"encoding"} if format == Format.CSV else set(),
        )
        metadata = DataMetadata(name=path.stem)
        if format == Format.CSV:
            frame = pd.read_csv(path, encoding=options.encoding)
            metadata.warnings.append(
                (
                    "CSV column types were inferred; physical units are"
                    " unspecified."
                ),
            )
        elif format == Format.TABLE_JSON:
            content = json.loads(path.read_text(encoding="utf-8"))
            if (
                content.get("schema_version") != 1
                or content.get("kind") != "table"
            ):
                raise ReservoirIOError(
                    "unsupported_schema",
                    "Unsupported reservoir table schema.",
                )
            metadata = DataMetadata.model_validate(content["metadata"])
            frame = pd.read_json(
                StringIO(json.dumps(content["table"])),
                orient="table",
            )
            # pandas' table schema does not retain datetime resolution (us/ns).
            for name, dtype in content.get("datetime_dtypes", {}).items():
                parsed_dtype = pd.api.types.pandas_dtype(dtype)
                if not pd.api.types.is_datetime64_any_dtype(parsed_dtype):
                    raise ReservoirIOError(
                        "invalid_schema",
                        "Expected a datetime column dtype.",
                    )
                frame[name] = frame[name].astype(parsed_dtype)
        else:
            parquet = require_module("pyarrow.parquet", "arrow")
            table = parquet.read_table(path)
            stored = (table.schema.metadata or {}).get(_METADATA_KEY)
            if stored is not None:
                metadata = DataMetadata.model_validate_json(stored)
            frame = table.to_pandas()
        return TableData(frame.reset_index(drop=True), metadata)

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
                "Exchange adapter requires a table.",
            )
        if options.keyword is not None or options.table_type is not None:
            raise ReservoirIOError(
                "unsupported_option",
                "Exchange writers do not rename simulator keywords.",
            )
        if format == Format.CSV:
            if not options.allow_lossy:
                raise ReservoirIOError(
                    "lossy_conversion",
                    (
                        "CSV loses metadata and exact types. "
                        "Set allow_lossy=True or use table-json/Parquet."
                    ),
                )
            data.frame.to_csv(path, index=False, float_format="%.17g")
            return [
                "CSV does not retain units, provenance or exact column types.",
            ]
        if format == Format.TABLE_JSON:
            payload = {
                "schema_version": 1,
                "kind": "table",
                "metadata": data.metadata.model_dump(mode="json"),
                "datetime_dtypes": {
                    name: str(dtype)
                    for name, dtype in data.frame.dtypes.items()
                    if pd.api.types.is_datetime64_any_dtype(dtype)
                },
                "table": json.loads(
                    data.frame.to_json(
                        orient="table",
                        index=False,
                        date_format="iso",
                        date_unit="ns",
                        double_precision=15,
                    ),
                ),
            }
            path.write_text(
                json.dumps(
                    payload,
                    ensure_ascii=False,
                    indent=2,
                    allow_nan=False,
                ),
                encoding="utf-8",
            )
        else:
            arrow = require_module("pyarrow", "arrow")
            parquet = require_module("pyarrow.parquet", "arrow")
            table = arrow.Table.from_pandas(data.frame, preserve_index=False)
            metadata = dict(table.schema.metadata or {})
            metadata[_METADATA_KEY] = data.metadata.model_dump_json().encode(
                "utf-8",
            )
            parquet.write_table(table.replace_schema_metadata(metadata), path)
        return []
