# -*- coding: utf-8 -*-
"""Behavioral contracts for real portable files and write transactions."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ugsci_reservoir_io import (
    DataMetadata,
    DeckDocument,
    Format,
    PropertyData,
    ReadOptions,
    ReservoirIO,
    ReservoirIOError,
    ScaleProperty,
    TableData,
    WriteOptions,
    scale_property,
)
from ugsci_reservoir_io.adapters.documents import DocumentAdapter
from ugsci_reservoir_io.models import DataKind
from ugsci_reservoir_io.registry import AdapterRegistry


def test_json_roundtrip_preserves_types_units_and_dates(
    tmp_path: Path,
) -> None:
    source = TableData(
        pd.DataFrame(
            {
                "DATE": pd.to_datetime(["2026-01-01", "2026-01-02"]),
                "WELL": ["001", "002"],
                "BHP": [123.123456789, 125.0],
                "REGION": pd.array([1, None], dtype="Int64"),
            },
        ),
        DataMetadata(
            units={"BHP": "bar"},
            attributes={"pressure_reference": "absolute"},
        ),
    )
    io = ReservoirIO()
    path = tmp_path / "data.json"
    receipt = io.write(source, path, format="table-json")
    actual = io.read(path, format="table-json", kind="table")
    assert isinstance(actual, TableData)
    pd.testing.assert_frame_equal(source.frame, actual.frame)
    assert actual.metadata.units == {"BHP": "bar"}
    assert receipt.verified and receipt.metadata.units == actual.metadata.units
    assert receipt.validation.native_simulator_check == "not_run"
    assert len(actual.metadata.sources[0].sha256) == 64


def test_csv_requires_explicit_information_loss_and_never_modifies_source(
    tmp_path: Path,
) -> None:
    io = ReservoirIO()
    data = TableData(
        pd.DataFrame({"PRESSURE": [12.5, 16.75]}),
        DataMetadata(units={"PRESSURE": "MPa"}),
    )
    with pytest.raises(ReservoirIOError, match="CSV loses"):
        io.write(data, tmp_path / "blocked.csv", format="csv")
    assert not (tmp_path / "blocked.csv").exists()
    receipt = io.write(
        data,
        tmp_path / "allowed.csv",
        format="csv",
        options=WriteOptions(allow_lossy=True),
    )
    assert receipt.verified and receipt.warnings
    assert pd.read_csv(receipt.path)["PRESSURE"].tolist() == [12.5, 16.75]


def test_write_does_not_overwrite_destination_or_source(
    tmp_path: Path,
) -> None:
    io = ReservoirIO()
    source = tmp_path / "base.DATA"
    original = b"RUNSPEC\n-- preserve unknown keyword\nVENDORX\n1 2 /\n"
    source.write_bytes(original)
    data = io.read(source, format="eclipse-deck", kind="document")
    with pytest.raises(ReservoirIOError, match="new path"):
        io.write(
            data,
            source,
            format="eclipse-deck",
            options=WriteOptions(overwrite=True),
        )
    destination = tmp_path / "existing.DATA"
    destination.write_bytes(b"existing")
    with pytest.raises(ReservoirIOError, match="already exists"):
        io.write(data, destination, format="eclipse-deck")
    assert source.read_bytes() == original
    assert destination.read_bytes() == b"existing"


def test_failed_readback_leaves_existing_destination_intact(
    tmp_path: Path,
) -> None:
    class CorruptingWriter(DocumentAdapter):
        # This fake keeps the production adapter keyword contract.
        # pylint: disable-next=redefined-builtin
        def write(self, data, path, format, options):
            del data, format, options
            path.write_bytes(b"WRONG\n")
            return []

    io = ReservoirIO(AdapterRegistry([CorruptingWriter()]))
    destination = tmp_path / "output.DATA"
    destination.write_bytes(b"previous")
    with pytest.raises(ReservoirIOError, match="read-back"):
        io.write(
            DeckDocument(b"RUNSPEC\n", Format.ECLIPSE_DECK),
            destination,
            format="eclipse-deck",
            options=WriteOptions(overwrite=True),
        )
    assert destination.read_bytes() == b"previous"
    assert not list(tmp_path.glob(".rio-*"))


def test_full_deck_conversion_is_explicitly_unsupported(
    tmp_path: Path,
) -> None:
    io = ReservoirIO()
    source = tmp_path / "model.DATA"
    source.write_text("RUNSPEC\n", encoding="utf-8")
    with pytest.raises(ReservoirIOError, match="translation"):
        io.convert(
            source,
            tmp_path / "model.dat",
            source_format="eclipse-deck",
            target_format="cmg-deck",
            kind="document",
        )
    assert not (tmp_path / "model.dat").exists()


def test_readonly_formats_reject_writes_before_reading_source(
    tmp_path: Path,
) -> None:
    with pytest.raises(ReservoirIOError) as error:
        ReservoirIO().convert(
            tmp_path / "absent.csv",
            tmp_path / "output.sr3",
            source_format="csv",
            target_format="cmg-sr3",
            kind="table",
        )
    assert error.value.code == "unsupported_operation"


def test_scaling_preserves_unselected_cells_mask_and_original() -> None:
    original = np.ma.array(np.arange(1.0, 13.0).reshape((2, 3, 2)), mask=False)
    original.mask[1, 1, 1] = True
    data = PropertyData(original)
    modified = scale_property(
        data,
        ScaleProperty(factor=2, bounds=((0, 2), (1, 3), (1, 2))),
    )
    assert original[0, 1, 1] == 4
    assert modified.values[0, 1, 1] == 8
    assert modified.values[0, 0, 1] == original[0, 0, 1]
    np.testing.assert_array_equal(modified.values.mask, original.mask)
    assert (
        modified.metadata.attributes["last_operation"]["selected_active_cells"]
        == 3
    )


@pytest.mark.parametrize(
    "bounds",
    [((0, 3), (0, 1), (0, 1)), ((1, 0), (0, 1), (0, 1))],
)
def test_scaling_rejects_invalid_selections(bounds) -> None:
    with pytest.raises(ReservoirIOError, match="Bounds"):
        scale_property(
            PropertyData(np.ma.ones((2, 2, 2))),
            ScaleProperty(factor=2, bounds=bounds),
        )


def test_nan_active_property_is_rejected_before_writing(
    tmp_path: Path,
) -> None:
    data = PropertyData(np.ma.array([[[float("nan")]]]))
    with pytest.raises(ReservoirIOError, match="validation"):
        ReservoirIO().write(data, tmp_path / "invalid.inc", format="cmg-all")
    assert not (tmp_path / "invalid.inc").exists()


def test_unsupported_options_are_not_silently_ignored(tmp_path: Path) -> None:
    path = tmp_path / "data.csv"
    path.write_text("VALUE\n1\n", encoding="utf-8")
    with pytest.raises(ReservoirIOError, match="Unsupported read"):
        ReservoirIO().read(
            path,
            format="csv",
            kind="table",
            options=ReadOptions(keyword="PORO"),
        )


def test_registry_rejects_duplicate_routes_and_discovery_is_json() -> None:
    registry = AdapterRegistry()
    with pytest.raises(ReservoirIOError, match="already registered"):
        registry.register(DocumentAdapter())
    capabilities = registry.capabilities()
    json.dumps(capabilities, allow_nan=False)
    sr3 = next(c for c in capabilities if c["format"] == "cmg-sr3")
    assert sr3["read"] and not sr3["write"]
    assert not sr3["runtime_verified"]


def test_inspection_does_not_claim_extension_is_valid_format(
    tmp_path: Path,
) -> None:
    path = tmp_path / "ambiguous.inc"
    path.write_bytes(b"anything")
    result = ReservoirIO().inspect(path)
    assert not result["format_verified"]
    candidates = result["format_candidates"]
    assert isinstance(candidates, list) and len(candidates) > 1
    assert result["capabilities"]


def test_duplicate_columns_and_meaningful_index_are_rejected() -> None:
    with pytest.raises(ReservoirIOError):
        TableData(pd.DataFrame([[1, 2]], columns=["A", "A"]))
    with pytest.raises(ReservoirIOError):
        TableData(pd.DataFrame({"A": [1]}, index=["P1"]))


def test_metadata_schema_rejects_future_version(tmp_path: Path) -> None:
    path = tmp_path / "future.json"
    path.write_text('{"schema_version":99,"kind":"table"}', encoding="utf-8")
    with pytest.raises(ReservoirIOError, match="Unsupported"):
        ReservoirIO().read(path, format="table-json", kind=DataKind.TABLE)
