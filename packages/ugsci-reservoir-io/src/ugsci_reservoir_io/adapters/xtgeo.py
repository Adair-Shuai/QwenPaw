# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Geometry and full-grid property I/O through the public XTGeo API."""

from __future__ import annotations

import re
from pathlib import Path

import numpy as np

from ..errors import ReservoirIOError
from ..models import (
    Capability,
    DataKind,
    DataMetadata,
    Format,
    GridData,
    PropertyData,
    ReadOptions,
    ReservoirData,
    WriteOptions,
)
from .base import Adapter, require_module


def property_keyword(data: PropertyData, options: WriteOptions) -> str:
    (
        "Require an explicit target keyword when converting simulator "
        "dialects."
    )
    keyword = options.keyword or data.metadata.keyword
    if keyword is None or not re.fullmatch(
        r"[A-Za-z][A-Za-z0-9_]{0,31}",
        keyword,
    ):
        raise ReservoirIOError(
            "missing_keyword",
            "Supply a valid target property keyword.",
        )
    return keyword


class XTGeoAdapter(Adapter):
    id = "xtgeo"
    capabilities = tuple(
        Capability(
            format=fmt,
            kind=kind,
            write=True,
            backend="xtgeo",
            dependencies=["xtgeo"],
            limitations=[
                (
                    "Single structured grid; geometry/ACTNUM or one property"
                    " only. LGR, NNC and complete cases are outside this"
                    " contract."
                ),
            ],
        )
        for fmt, kinds in (
            (Format.GRDECL, (DataKind.GRID, DataKind.PROPERTY)),
            (Format.EGRID, (DataKind.GRID,)),
            (Format.ROFF, (DataKind.GRID, DataKind.PROPERTY)),
        )
        for kind in kinds
    )

    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> ReservoirData:
        xtgeo = require_module("xtgeo", "grid")
        if kind == DataKind.GRID:
            options.require_supported(set())
            grid = xtgeo.grid_from_file(path, fformat=format.value)
            if grid.dualporo or grid.dualperm:
                raise ReservoirIOError(
                    "unsupported_grid",
                    "Dual-continuum grid conversion is not implemented.",
                )
            metadata = DataMetadata(
                name=path.stem,
                attributes={"scope": "geometry_and_actnum"},
            )
            metadata.warnings.append(
                (
                    "Only grid geometry and ACTNUM were selected; "
                    "no wells, NNC, restart state or complete model."
                ),
            )
            return GridData(grid, metadata)
        options.require_supported({"keyword", "shape"})
        if not options.keyword:
            raise ReservoirIOError(
                "missing_keyword",
                "Property reads require keyword.",
            )
        arguments: dict[str, object] = {"name": options.keyword}
        if format == Format.GRDECL:
            if options.shape is None:
                raise ReservoirIOError(
                    "missing_shape",
                    "GRDECL property reads require shape=(NI,NJ,NK).",
                )
            # The GRDECL reader requires a grid for dimensions and ACTNUM. This
            # synthetic grid supplies indexing only; it is never exported.
            arguments["grid"] = xtgeo.create_box_grid(options.shape)
        prop = xtgeo.gridproperty_from_file(
            path,
            fformat=format.value,
            **arguments,
        )
        if (
            options.shape is not None
            and tuple(prop.dimensions) != options.shape
        ):
            raise ReservoirIOError(
                "shape_mismatch",
                "Property dimensions do not match the requested shape.",
            )
        return PropertyData(
            np.ma.array(prop.values, copy=True),
            DataMetadata(name=prop.name, keyword=options.keyword),
        )

    def write(
        self,
        data: ReservoirData,
        path: Path,
        format: Format,
        options: WriteOptions,
    ) -> list[str]:
        xtgeo = require_module("xtgeo", "grid")
        if options.table_type is not None:
            raise ReservoirIOError(
                "unsupported_option",
                "Grid/property writes have no table_type.",
            )
        if isinstance(data, GridData):
            if options.keyword is not None:
                raise ReservoirIOError(
                    "unsupported_option",
                    "Geometry writes have no property keyword.",
                )
            data.geometry.to_file(path, fformat=format.value)
            return ["Export contains selected geometry and ACTNUM only."]
        if not isinstance(data, PropertyData):
            raise ReservoirIOError(
                "unsupported_kind",
                "XTGeo requires grid or property data.",
            )
        if format == Format.GRDECL and np.ma.getmaskarray(data.values).any():
            raise ReservoirIOError(
                "unsupported_mask",
                (
                    "A standalone GRDECL property cannot preserve its mask;"
                    " use ROFF instead."
                ),
            )
        if (
            data.metadata.sources
            and data.metadata.sources[-1].format == Format.CMG_ALL
            and not options.keyword
        ):
            raise ReservoirIOError(
                "missing_keyword",
                "CMG-to-ECL/ROFF export requires an explicit target keyword.",
            )
        keyword = property_keyword(data, options)
        ncol, nrow, nlay = data.values.shape
        prop = xtgeo.GridProperty(
            ncol=ncol,
            nrow=nrow,
            nlay=nlay,
            values=data.values,
            name=keyword,
            discrete=data.values.dtype.kind in "iu",
        )
        arguments = (
            {"fmt": "%.17g", "dtype": np.float64}
            if format == Format.GRDECL and not prop.isdiscrete
            else {}
        )
        prop.to_file(path, fformat=format.value, name=keyword, **arguments)
        return [
            (
                "Physical units/provenance remain in the receipt and source"
                " object; this property format does not encode the full"
                " metadata contract."
            ),
        ]

    def readback_options(
        self,
        data: ReservoirData,
        options: WriteOptions,
    ) -> ReadOptions:
        if isinstance(data, PropertyData):
            return ReadOptions(
                keyword=property_keyword(data, options),
                shape=data.values.shape,
            )
        return ReadOptions()
