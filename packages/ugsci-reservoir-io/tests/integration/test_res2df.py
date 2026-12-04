# -*- coding: utf-8 -*-
"""Real OPM/res2df table round trips; run with the eclipse profile on Linux."""

from pathlib import Path

import pandas as pd
import pytest

# This integration profile requires res2df to be installed.
import res2df

from ugsci_reservoir_io import (
    DataMetadata,
    ReadOptions,
    ReservoirIO,
    TableData,
)

pytestmark = pytest.mark.integration


def test_satfunc_include_roundtrip(tmp_path: Path) -> None:
    assert res2df.ResdataFiles
    data = TableData(
        pd.DataFrame(
            {
                "KEYWORD": ["SWOF"] * 3,
                "SATNUM": [1] * 3,
                "SW": [0.2, 0.5, 1.0],
                "KRW": [0.0, 0.2, 1.0],
                "KROW": [1.0, 0.4, 0.0],
                "PCOW": [2.0, 1.0, 0.0],
            },
        ),
        DataMetadata(table_type="satfunc"),
    )
    io = ReservoirIO()
    path = tmp_path / "relperm.inc"
    receipt = io.write(data, path, format="eclipse-table")
    assert receipt.verified and "SWOF" in path.read_text()
    actual = io.read(
        path,
        format="eclipse-table",
        kind="table",
        options=ReadOptions(table_type="satfunc"),
    )
    assert actual.frame["SW"].tolist() == [0.2, 0.5, 1.0]


def test_multiple_satnum_regions_are_not_silently_dropped(
    tmp_path: Path,
) -> None:
    path = tmp_path / "two_regions.inc"
    path.write_text("SWOF\n0.2 0 1 2\n1 1 0 0 /\n0.3 0 1 3\n1 1 0 0 /\n")
    io = ReservoirIO()
    data = io.read(
        path,
        format="eclipse-table",
        kind="table",
        options=ReadOptions(table_type="satfunc"),
    )
    assert set(data.frame["SATNUM"]) == {1, 2}
    assert len(data.frame) == 4
    assert io.write(
        data,
        tmp_path / "export.inc",
        format="eclipse-table",
    ).verified


def test_density_table_roundtrip(tmp_path: Path) -> None:
    path = tmp_path / "density.inc"
    path.write_text("DENSITY\n800 1000 1.2 /\n850 1020 1.3 /\n")
    io = ReservoirIO()
    data = io.read(
        path,
        format="eclipse-table",
        kind="table",
        options=ReadOptions(table_type="pvt"),
    )
    assert set(data.frame["PVTNUM"]) == {1, 2}
    assert io.write(
        data,
        tmp_path / "density_export.inc",
        format="eclipse-table",
    ).verified


def test_depth_pressure_table_roundtrip(tmp_path: Path) -> None:
    path = tmp_path / "pbvd.inc"
    path.write_text("PBVD\n1000 100\n2000 200 /\n")
    io = ReservoirIO()
    data = io.read(
        path,
        format="eclipse-table",
        kind="table",
        options=ReadOptions(table_type="equil"),
    )
    assert data.frame["Z"].tolist() == [1000, 2000]
    assert io.write(
        data,
        tmp_path / "pbvd_export.inc",
        format="eclipse-table",
    ).verified


def test_equil_fragment_uses_explicit_phase_context(tmp_path: Path) -> None:
    path = tmp_path / "equil.inc"
    path.write_text("EQUIL\n1500 200 1700 0 0 0 0 0 0 /\n")
    io = ReservoirIO()
    data = io.read(
        path,
        format="eclipse-table",
        kind="table",
        options=ReadOptions(table_type="equil", phases=["oil", "water"]),
    )
    receipt = io.write(
        data,
        tmp_path / "equil_export.inc",
        format="eclipse-table",
    )
    assert receipt.verified and len(data.frame) == 1
