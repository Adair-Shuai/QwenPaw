# -*- coding: utf-8 -*-
"""Real XTGeo readers/writers; fixtures are generated rather than proprietary
models.
"""

from __future__ import annotations

from pathlib import Path

import numpy as np
import pytest
import xtgeo

from ugsci_reservoir_io import (
    DataMetadata,
    GridData,
    PropertyData,
    ReadOptions,
    ReservoirIO,
    ReservoirIOError,
    ScaleProperty,
    WriteOptions,
)

pytestmark = pytest.mark.integration


@pytest.mark.parametrize("target_format", ["grdecl", "egrid", "roff"])
def test_grid_geometry_and_activity_roundtrip(
    tmp_path: Path,
    target_format: str,
) -> None:
    grid = xtgeo.create_box_grid(
        (2, 3, 2),
        origin=(100, 200, 1000),
        increment=(10, 20, 5),
    )
    activity = grid.get_actnum()
    activity.values[1, 1, 1] = 0
    grid.set_actnum(activity)
    io = ReservoirIO()
    path = tmp_path / f"grid.{target_format}"
    receipt = io.write(GridData(grid), path, format=target_format)
    assert receipt.verified
    actual = xtgeo.grid_from_file(path, fformat=target_format)
    assert actual.dimensions == (2, 3, 2)
    np.testing.assert_array_equal(actual.get_actnum().values, activity.values)


def test_property_grdecl_roff_conversion_and_scaling(tmp_path: Path) -> None:
    values = np.ma.array(np.arange(1.0, 13.0).reshape((2, 3, 2), order="F"))
    data = PropertyData(
        values,
        DataMetadata(name="PERMX", keyword="PERMX", units={"PERMX": "mD"}),
    )
    io = ReservoirIO()
    source = tmp_path / "perm.grdecl"
    io.write(data, source, format="grdecl")
    before = source.read_bytes()
    target = tmp_path / "perm.roff"
    receipt = io.convert(
        source,
        target,
        source_format="grdecl",
        target_format="roff",
        kind="property",
        read_options=ReadOptions(keyword="PERMX", shape=(2, 3, 2)),
        scale=ScaleProperty(factor=1.2, bounds=((0, 2), (0, 3), (1, 2))),
    )
    result = io.read(
        target,
        format="roff",
        kind="property",
        options=ReadOptions(keyword="PERMX"),
    )
    np.testing.assert_allclose(result.values[:, :, 1], values[:, :, 1] * 1.2)
    np.testing.assert_allclose(result.values[:, :, 0], values[:, :, 0])
    assert source.read_bytes() == before and receipt.verified


def test_masked_property_roundtrip(tmp_path: Path) -> None:
    values = np.ma.array([[[0.2, 0.3]], [[0.1, 0.0]]], mask=False)
    values.mask[1, 0, 1] = True
    io = ReservoirIO()
    path = tmp_path / "poro.roff"
    receipt = io.write(
        PropertyData(values, DataMetadata(keyword="PORO")),
        path,
        format="roff",
    )
    assert receipt.verified
    actual = io.read(
        path,
        format="roff",
        kind="property",
        options=ReadOptions(keyword="PORO"),
    )
    np.testing.assert_array_equal(actual.values.mask, values.mask)


def test_keyword_mapping_preserves_unit_context_without_mutating_source(
    tmp_path: Path,
) -> None:
    source = PropertyData(
        np.ma.ones((2, 1, 1)),
        DataMetadata(keyword="PERMI", units={"PERMI": "mD"}),
    )
    receipt = ReservoirIO().write(
        source,
        tmp_path / "perm.grdecl",
        format="grdecl",
        options=WriteOptions(keyword="PERMX"),
    )
    assert receipt.metadata.keyword == "PERMX"
    assert receipt.metadata.units == {"PERMX": "mD"}
    assert source.metadata.keyword == "PERMI" and source.metadata.units == {
        "PERMI": "mD",
    }


def test_grdecl_does_not_discard_property_masks(tmp_path: Path) -> None:
    values = np.ma.array([[[1, 2]]], mask=[[[False, True]]])
    with pytest.raises(ReservoirIOError, match="cannot preserve its mask"):
        ReservoirIO().write(
            PropertyData(values, DataMetadata(keyword="PERMX")),
            tmp_path / "perm.grdecl",
            format="grdecl",
        )
