# -*- coding: utf-8 -*-
"""Versioned contracts; simulator-specific values remain explicitly identified.

Array coordinates are zero-based in Python. Property arrays have (I, J, K)
shape and use I-fastest ordering when flattened for simulator files. Units and
physical meanings are never inferred from an ambiguous column name.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from enum import StrEnum
from typing import Any, Literal, TypeAlias

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field, JsonValue, field_validator

from .errors import ReservoirIOError


class Contract(BaseModel):
    """Base for contracts that reject misspelled or unsupported parameters."""

    model_config = ConfigDict(
        extra="forbid",
        validate_assignment=True,
        allow_inf_nan=False,
    )


class DataKind(StrEnum):
    DOCUMENT = "document"
    TABLE = "table"
    PROPERTY = "property"
    GRID = "grid"


class Format(StrEnum):
    ECLIPSE_DECK = "eclipse-deck"
    CMG_DECK = "cmg-deck"
    ECLIPSE_TABLE = "eclipse-table"
    ECLIPSE_SUMMARY = "eclipse-summary"
    CMG_SR3 = "cmg-sr3"
    CMG_ALL = "cmg-all"
    GRDECL = "grdecl"
    EGRID = "egrid"
    ROFF = "roff"
    TABLE_JSON = "table-json"
    CSV = "csv"
    PARQUET = "parquet"


class SourceReference(Contract):
    path: str
    sha256: str
    format: Format
    adapter: str


class DataMetadata(Contract):
    """Physical context and provenance, independently of the storage format."""

    schema_version: Literal[1] = 1
    name: str = ""
    keyword: str | None = None
    table_type: Literal["satfunc", "pvt", "equil"] | None = None
    units: dict[str, str] = Field(default_factory=dict)
    attributes: dict[str, JsonValue] = Field(default_factory=dict)
    sources: list[SourceReference] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class ReadOptions(Contract):
    """Explicit selectors. Adapters reject options they do not implement."""

    keyword: str | None = None
    shape: tuple[int, int, int] | None = None
    table_type: Literal["satfunc", "pvt", "equil"] | None = None
    properties: list[str] | None = None
    phases: list[Literal["oil", "water", "gas"]] | None = Field(
        default=None,
        min_length=1,
    )
    entities: list[str] | None = None
    entity_type: Literal["well", "group", "sector"] = "well"
    encoding: str = "utf-8-sig"

    @field_validator("shape")
    @classmethod
    def positive_shape(
        cls,
        value: tuple[int, int, int] | None,
    ) -> tuple[int, int, int] | None:
        if value is not None and any(n <= 0 for n in value):
            raise ValueError("Grid dimensions must be positive.")
        return value

    def require_supported(self, names: set[str]) -> None:
        (
            "Fail on unused explicit selectors instead of silently ignoring "
            "them."
        )
        unused = self.model_fields_set - names
        if unused:
            raise ReservoirIOError(
                "unsupported_option",
                "Unsupported read options.",
                options=sorted(unused),
            )


class WriteOptions(Contract):
    keyword: str | None = None
    table_type: Literal["satfunc", "pvt", "equil"] | None = None
    overwrite: bool = False
    allow_lossy: bool = False
    verify: bool = True
    rtol: float = Field(default=1e-6, ge=0, le=0.01)
    atol: float = Field(default=1e-10, ge=0, le=0.01)


class Issue(Contract):
    severity: Literal["error", "warning", "info"]
    code: str
    message: str
    location: str | None = None


class ValidationReport(Contract):
    (
        "Describe exactly which checks ran; native simulator checks are "
        "separate."
    )

    valid: bool
    checks: list[str] = Field(default_factory=list)
    issues: list[Issue] = Field(default_factory=list)
    native_simulator_check: Literal["not_run"] = "not_run"


class WriteReceipt(Contract):
    path: str
    format: Format
    kind: DataKind
    sha256: str
    size_bytes: int
    adapter: str
    verified: bool
    warnings: list[str] = Field(default_factory=list)
    validation: ValidationReport
    metadata: DataMetadata


class Capability(Contract):
    """One independently testable (format, object kind, operation) contract."""

    format: Format
    kind: DataKind
    read: bool = True
    write: bool = False
    backend: str
    dependencies: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)


@dataclass
class TableData:
    """A table with unique string column names and a disposable RangeIndex."""

    frame: pd.DataFrame
    metadata: DataMetadata = field(default_factory=DataMetadata)
    kind: DataKind = field(default=DataKind.TABLE, init=False)

    def __post_init__(self) -> None:
        if not self.frame.columns.is_unique or not all(
            isinstance(c, str) for c in self.frame.columns
        ):
            raise ReservoirIOError(
                "invalid_table",
                "Table columns must be unique strings.",
            )
        if (
            not isinstance(self.frame.index, pd.RangeIndex)
            or self.frame.index.start != 0
            or self.frame.index.step != 1
            or self.frame.index.name is not None
        ):
            raise ReservoirIOError(
                "invalid_table",
                "Move meaningful index levels into columns first.",
            )


@dataclass
class PropertyData:
    (
        "Full-grid (I, J, K) values with an explicit mask for "
        "inactive/undefined cells."
    )

    values: np.ma.MaskedArray
    metadata: DataMetadata = field(default_factory=DataMetadata)
    kind: DataKind = field(default=DataKind.PROPERTY, init=False)

    def __post_init__(self) -> None:
        self.values = np.ma.asarray(self.values)
        if self.values.ndim != 3 or any(n <= 0 for n in self.values.shape):
            raise ReservoirIOError(
                "invalid_property",
                "Property values must have positive (I, J, K) shape.",
            )
        if self.values.dtype.kind not in "fiu":
            raise ReservoirIOError(
                "invalid_property",
                "Property values must be real numeric values.",
            )


@dataclass
class GridData:
    """XTGeo geometry and ACTNUM, without claiming to contain a complete case.

    The backend object is deliberately opaque at the agent boundary. It retains
    corner geometry and activity; viewer meshes and cell centres are not used
    as
    a reversible reservoir representation.
    """

    geometry: Any
    metadata: DataMetadata = field(default_factory=DataMetadata)
    backend: Literal["xtgeo"] = "xtgeo"
    kind: DataKind = field(default=DataKind.GRID, init=False)


@dataclass
class DeckDocument:
    (
        "Original bytes for lossless text edits, including encoding and line "
        "endings."
    )

    raw: bytes
    format: Format
    encoding: str = "utf-8-sig"
    metadata: DataMetadata = field(default_factory=DataMetadata)
    kind: DataKind = field(default=DataKind.DOCUMENT, init=False)

    @property
    def text(self) -> str:
        return self.raw.decode(self.encoding)


ReservoirData: TypeAlias = TableData | PropertyData | GridData | DeckDocument
