# -*- coding: utf-8 -*-
"""Create actual SMSPEC/UNSMRY files and read selected vectors through resdata.
"""

from datetime import datetime
from pathlib import Path

import numpy as np
import pytest
from resdata.summary import Summary

from ugsci_reservoir_io import ReadOptions, ReservoirIO

pytestmark = pytest.mark.integration


def test_eclipse_summary_selection_and_units(tmp_path: Path) -> None:
    stem = tmp_path / "CASE"
    summary = Summary.writer(str(stem), datetime(2020, 1, 1), 2, 2, 1)
    summary.add_variable("FOPR", unit="SM3/DAY")
    summary.add_variable("WBHP", wgname="P1", unit="BARSA")
    for index, value in enumerate([100.0, 80.0, 60.0], start=1):
        step = summary.add_t_step(index, index * 30.0)
        step["FOPR"] = value
        step["WBHP:P1"] = 200.0 - index
    summary.fwrite()
    data = ReservoirIO().read(
        stem.with_suffix(".SMSPEC"),
        format="eclipse-summary",
        kind="table",
        options=ReadOptions(properties=["FOPR", "WBHP:P1"]),
    )
    np.testing.assert_allclose(data.frame["FOPR"], [100, 80, 60])
    assert data.metadata.units["WBHP:P1"] == "BARSA"
    assert list(data.frame.columns) == ["DATE", "FOPR", "WBHP:P1"]
