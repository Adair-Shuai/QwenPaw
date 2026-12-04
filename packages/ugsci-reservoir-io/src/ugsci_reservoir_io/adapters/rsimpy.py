# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""CMG adapters pinned to the documented rsimpy API.

SR3 time series retain source variable names and units. No heuristic mapping
from CMG variables to Eclipse mnemonics is performed.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np

from ..errors import ReservoirIOError
from ..models import (
    Capability,
    DataKind,
    DataMetadata,
    Format,
    PropertyData,
    ReadOptions,
    ReservoirData,
    TableData,
    WriteOptions,
)
from .base import Adapter, require_module
from .xtgeo import property_keyword


class RsimpyAdapter(Adapter):
    id = "rsimpy"
    capabilities = (
        Capability(
            format=Format.CMG_ALL,
            kind=DataKind.PROPERTY,
            write=True,
            backend="rsimpy",
            dependencies=["rsimpy"],
            limitations=[
                "One unmasked, single-continuum ALL property; explicit shape"
                " required.",
            ],
        ),
        Capability(
            format=Format.CMG_SR3,
            kind=DataKind.TABLE,
            backend="rsimpy",
            dependencies=["rsimpy"],
            limitations=[
                (
                    "Selected well/group/sector time series; native SR3"
                    " writing is not implemented."
                ),
            ],
        ),
    )

    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> ReservoirData:
        if format == Format.CMG_ALL:
            options.require_supported({"shape", "keyword", "encoding"})
            module = require_module("rsimpy.cmg.gridfile", "cmg")
            if options.shape is None:
                raise ReservoirIOError(
                    "missing_shape",
                    "CMG ALL reads require shape=(NI,NJ,NK).",
                )
            grid = module.GridFile(path, encoding=options.encoding)
            tokens = grid.get_keyword().split()
            if len(tokens) != 2 or tokens[1].upper() != "ALL":
                raise ReservoirIOError(
                    "unsupported_property",
                    "Only a single CMG KEYWORD ALL array is supported.",
                )
            keyword = tokens[0].lstrip("*")
            if options.keyword and keyword.upper() != options.keyword.upper():
                raise ReservoirIOError(
                    "keyword_mismatch",
                    "CMG property keyword does not match the request.",
                )
            values = grid.get_values()
            if values.size != math.prod(options.shape):
                raise ReservoirIOError(
                    "shape_mismatch",
                    (
                        "Array length does not match the single-continuum grid"
                        " shape."
                    ),
                )
            metadata = DataMetadata(
                name=keyword,
                keyword=keyword,
                attributes={
                    "comments": grid.get_comments(),
                    "array_order": "I-fastest",
                },
            )
            return PropertyData(
                np.ma.array(values.reshape(options.shape, order="F")),
                metadata,
            )
        options.require_supported({"properties", "entities", "entity_type"})
        if not options.properties or not options.entities:
            raise ReservoirIOError(
                "missing_selection",
                "SR3 reads require explicit properties and entities.",
            )
        module = require_module("rsimpy.cmg.sr3reader", "cmg")
        reader = module.Sr3Reader(path, usual_units=False, read_grid=False)
        try:
            dataset = reader.data.get(
                options.entity_type,
                options.properties,
                options.entities,
            )
            # rsimpy represents dates as an independent dimension. Attaching
            # them to day avoids a day x date Cartesian product in DataFrame.
            dates = dataset["date"].values
            if len(dates) != dataset.sizes["day"]:
                raise ReservoirIOError(
                    "invalid_time_axis",
                    "SR3 day/date lengths differ.",
                )
            dataset = dataset.drop_vars("date").assign_coords(
                date=("day", dates),
            )
            units = {
                name: str(reader.properties.unit(name))
                for name in options.properties
            }
            metadata = DataMetadata(
                name=path.stem,
                units=units,
                attributes={
                    "entity_type": options.entity_type,
                    "unit_policy": "rsimpy_source_units",
                },
            )
            return TableData(dataset.to_dataframe().reset_index(), metadata)
        finally:
            reader.close(force_close=True)

    def write(
        self,
        data: ReservoirData,
        path: Path,
        format: Format,
        options: WriteOptions,
    ) -> list[str]:
        if format != Format.CMG_ALL or not isinstance(data, PropertyData):
            raise ReservoirIOError(
                "unsupported_operation",
                "Only CMG ALL property writing is supported.",
            )
        if options.table_type is not None:
            raise ReservoirIOError(
                "unsupported_option",
                "CMG ALL has no table_type.",
            )
        if np.ma.getmaskarray(data.values).any():
            raise ReservoirIOError(
                "unsupported_mask",
                (
                    "CMG ALL export requires explicit handling of"
                    " inactive/undefined cells."
                ),
            )
        if (
            data.metadata.sources
            and data.metadata.sources[-1].format != Format.CMG_ALL
            and not options.keyword
        ):
            raise ReservoirIOError(
                "missing_keyword",
                "Cross-format CMG export requires an explicit target keyword.",
            )
        keyword = property_keyword(data, options)
        module = require_module("rsimpy.cmg.gridfile", "cmg")
        grid = module.GridFile(path, auto_read=False)
        grid.set_keyword(f"{keyword} ALL")
        grid.set_values(np.asarray(data.values).ravel(order="F"))
        grid.set_shape(data.values.shape)
        grid.write(path)
        return [
            (
                "CMG ALL contains one property; grid geometry, units and model"
                " physics are external."
            ),
        ]

    def readback_options(
        self,
        data: ReservoirData,
        options: WriteOptions,
    ) -> ReadOptions:
        if not isinstance(data, PropertyData):
            raise ReservoirIOError(
                "unsupported_kind",
                "CMG ALL requires a property.",
            )
        return ReadOptions(
            shape=data.values.shape,
            keyword=property_keyword(data, options),
        )
