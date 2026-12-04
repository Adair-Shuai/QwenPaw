# -*- coding: utf-8 -*-
"""Actual rsimpy arrays and public SR3 results; no substituted backend readers.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from rsimpy.cmg.gridfile import GridFile

from ugsci_reservoir_io import (
    DataMetadata,
    PropertyData,
    ReadOptions,
    ReservoirIO,
    ReservoirIOError,
    ScaleProperty,
    TableData,
    WriteOptions,
)

pytestmark = pytest.mark.integration


def test_cmg_array_roundtrip_and_i_fastest_order(tmp_path: Path) -> None:
    values = np.arange(1.0, 13.0).reshape((2, 3, 2), order="F") / 100
    io = ReservoirIO()
    target = tmp_path / "poro.inc"
    receipt = io.write(
        PropertyData(np.ma.array(values), DataMetadata(keyword="POR")),
        target,
        format="cmg-all",
    )
    assert receipt.verified
    raw = GridFile(target)
    np.testing.assert_allclose(raw.get_values(), np.arange(1.0, 13.0) / 100)
    actual = io.read(
        target,
        format="cmg-all",
        kind="property",
        options=ReadOptions(shape=(2, 3, 2)),
    )
    np.testing.assert_allclose(actual.values, values)


def test_cmg_repeat_syntax_and_shape_validation(tmp_path: Path) -> None:
    source = tmp_path / "perm.inc"
    source.write_text(
        "** public synthetic example\n*PERMI ALL\n2*10.5 20.25 30\n",
    )
    io = ReservoirIO()
    actual = io.read(
        source,
        format="cmg-all",
        kind="property",
        options=ReadOptions(shape=(2, 2, 1)),
    )
    np.testing.assert_allclose(
        actual.values.ravel(order="F"),
        [10.5, 10.5, 20.25, 30],
    )
    assert actual.metadata.keyword == "PERMI"
    with pytest.raises(ReservoirIOError, match="Array length"):
        io.read(
            source,
            format="cmg-all",
            kind="property",
            options=ReadOptions(shape=(2, 2, 2)),
        )


def test_cmg_to_grdecl_and_back_with_explicit_keyword_mapping(
    tmp_path: Path,
) -> None:
    source = tmp_path / "PERMI.inc"
    source.write_text("PERMI ALL\n1 2 3 4 5 6 7 8\n")
    original = source.read_bytes()
    io = ReservoirIO()
    target = tmp_path / "PERMX.grdecl"
    with pytest.raises(ReservoirIOError, match="explicit target keyword"):
        io.convert(
            source,
            target,
            source_format="cmg-all",
            target_format="grdecl",
            kind="property",
            read_options=ReadOptions(shape=(2, 2, 2)),
        )
    receipt = io.convert(
        source,
        target,
        source_format="cmg-all",
        target_format="grdecl",
        kind="property",
        read_options=ReadOptions(shape=(2, 2, 2)),
        write_options=WriteOptions(keyword="PERMX"),
        scale=ScaleProperty(factor=2, bounds=((0, 2), (0, 2), (1, 2))),
    )
    restored = tmp_path / "PERMI_scaled.inc"
    io.convert(
        target,
        restored,
        source_format="grdecl",
        target_format="cmg-all",
        kind="property",
        read_options=ReadOptions(shape=(2, 2, 2), keyword="PERMX"),
        write_options=WriteOptions(keyword="PERMI"),
    )
    np.testing.assert_array_equal(
        GridFile(restored).get_values(),
        [1, 2, 3, 4, 10, 12, 14, 16],
    )
    assert receipt.verified and source.read_bytes() == original


def test_cmg_mask_cannot_be_silently_discarded(tmp_path: Path) -> None:
    values = np.ma.array([[[0.2, 0.3]]], mask=[[[False, True]]])
    with pytest.raises(ReservoirIOError, match="inactive/undefined"):
        ReservoirIO().write(
            PropertyData(values, DataMetadata(keyword="POR")),
            tmp_path / "poro.inc",
            format="cmg-all",
        )


def test_public_sr3_series_preserves_rows_dates_values_and_units(
    tmp_path: Path,
) -> None:
    fixture = (
        Path(__file__).resolve().parents[2]
        / ".cache"
        / "fixtures"
        / "mini3d.sr3"
    )
    assert (
        fixture.is_file()
    ), "Run python scripts/fetch_test_fixture.py before the cmg profile."
    assert hashlib.sha256(fixture.read_bytes()).hexdigest() == (
        "a7b216101dd0e86f7fd8bd3aaa2280363c540101f985423d9c15324a0487b1d8"
    )
    io = ReservoirIO()
    actual = io.read(
        fixture,
        format="cmg-sr3",
        kind="table",
        options=ReadOptions(
            properties=["BHP", "OILVOLSC"],
            entities=["P1", "I1"],
        ),
    )
    assert isinstance(actual, TableData)
    assert (
        len(actual.frame) == 26
    )  # 13 report times x 2 wells, not day x date x well.
    assert not actual.frame.duplicated(["day", "element"]).any()
    producer = actual.frame[actual.frame["element"] == "P1"]
    np.testing.assert_allclose(producer["BHP"], 400)
    assert producer.iloc[0]["OILVOLSC"] == pytest.approx(51.641550, abs=1e-5)
    assert producer.iloc[0]["date"] == pd.Timestamp("2000-01-02")
    assert actual.metadata.units == {"BHP": "kg/cm2", "OILVOLSC": "m3"}
    target = tmp_path / "wells.json"
    receipt = io.write(actual, target, format="table-json")
    reread = io.read(target, format="table-json", kind="table")
    assert receipt.verified and len(reread.frame) == 26
    assert reread.metadata.units == actual.metadata.units
