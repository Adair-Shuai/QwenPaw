# -*- coding: utf-8 -*-
"""Parquet retains table metadata and does not depend on a simulator."""

from pathlib import Path

import pandas as pd
import pytest

from ugsci_reservoir_io import DataMetadata, ReservoirIO, TableData

pytestmark = pytest.mark.integration


def test_parquet_preserves_units_dates_nulls_and_values(
    tmp_path: Path,
) -> None:
    data = TableData(
        pd.DataFrame(
            {
                "DATE": pd.to_datetime(["2026-01-01", "2026-01-02"]),
                "BHP": [10.0, None],
            },
        ),
        DataMetadata(units={"BHP": "MPa"}),
    )
    io = ReservoirIO()
    path = tmp_path / "pressure.parquet"
    receipt = io.write(data, path, format="parquet")
    actual = io.read(path, format="parquet", kind="table")
    pd.testing.assert_frame_equal(actual.frame, data.frame)
    assert actual.metadata.units == data.metadata.units and receipt.verified
