"""Cross-check native faults against real Map and step-five synthetic archives."""

import json

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel import digest, fault_export
from tests.unit.plugins.petrel import test_geomodel

model = test_geomodel.model


def _export(model, restore=True):
    reports = test_geomodel.execute(
        model, params={"export": {"batch_name": "A_1-A", "restore_prefix": restore}}
    )
    directory = model[1]
    return directory, {
        "stage": "export",
        "params": {key: report["params"] for key, report in reports.items()},
        "hashes": {f.name: digest(f) for f in directory.iterdir()},
    }


def _add_stick(model, points):
    folder = model[0] / "faults"
    # F2 contributes no usable stick. Its original ordinal must stay unused.
    (folder / "F2").write_text("X Y Z\n100 50 -200\n", "ascii")
    (folder / "F3").write_text("X Y Z\n" + points, "ascii")


@pytest.mark.parametrize("restore", [False, True])
def test_faults_match_archived_sticks_with_gaps_and_prefix(model, restore):
    _add_stick(model, "300.123456789 0 -70\n300 40 -95\n300 90 -125.123456789\n")
    directory, record = _export(model, restore)
    assert len(record["hashes"]) == 22
    path = directory / "ocean.tsv"
    raw = path.read_bytes()
    assert b"_trace" in raw and b"_boundary" in raw and b"_ties" in raw
    assert b"LINE\tA_1-A_fault3_stick3\t3" in raw
    assert (b"21000300.123457\t" in raw) is restore
    group = json.loads((directory / "export.json").read_bytes())["batch_sha256"]
    summary = {
        "faults": 2,
        "sticks": 3,
        "points": 7,
        "by_fault": {
            "A_1-A_fault1": {"sticks": 2, "points": 4},
            "A_1-A_fault3": {"sticks": 1, "points": 3},
        },
    }
    assert fault_export.fault_exchange(directory, record) == {
        "batch": "A_1-A_Faults_" + group[:8],
        "group_sha256": group,
        "summary": "FAULT=2",
        "records": 7,
        "fault_summary": summary,
    }
    assert fault_export.fault_summary(directory, record) == summary
    assert {f.name: digest(f) for f in directory.iterdir()} == record["hashes"]


def test_faults_reject_stale_reordered_and_partial_map(model):
    directory, record = _export(model)
    path = directory / "ocean.tsv"
    raw = path.read_bytes()
    path.write_bytes(raw + b"\n")
    with pytest.raises(ValueError, match="FAULTS_HASH"):
        fault_export.fault_summary(directory, record)
    # Even a refreshed outer digest cannot mask discrepancies with the sticks.
    for old, new, reason in (
        (b"_Map_", b"_Faults_", "GROUP"),
        (b"_fault1_stick1", b"_fault2_stick1", "ORDER"),
        (b"_fault1_stick2", b"_fault1_stick3", "ORDER"),
        (b"_fault1_stick2", b"_fault1_stick1", "NAME"),
        (b"_fault1_stick2", b"_fault1_stick02", "MISMATCH"),
        (b"_fault1_stick2", b"_fault1_stick2_extra", "MISMATCH"),
        (b"LINE\tA_1-A_fault1_stick2", b"POINTS\tA_1-A_fault1_stick2", "MISMATCH"),
        (b"_fault1_stick1\t2", b"_fault1_stick1\t3", "SHAPE"),
        (b"-140.000000", b"140.000000", "MISMATCH"),
        (b"-140.000000", b"-140.000001", "MISMATCH"),
        (b"-140.000000", b"nan", "RANGE"),
        (b"_trace1\t2", b"_trace1\t3000000", "LIMIT"),
    ):
        assert old in raw
        path.write_bytes(raw.replace(old, new, 1))
        record["hashes"][path.name] = digest(path)
        with pytest.raises(ValueError, match="FAULTS_" + reason):
            fault_export.fault_summary(directory, record)


def test_faults_require_matching_step_five_indices_and_provenance(model):
    directory, record = _export(model)
    meta = directory / "constraints.json"
    path = directory / "constraints.npz"
    with np.load(path, allow_pickle=False) as data:
        arrays = dict(data)
    details = json.loads(meta.read_bytes())
    for field, value, reason in (
        ("offsets", [1, 2, 4], "SHAPE"),
        ("offsets", [0, 1, 4], "SHAPE"),
        ("offsets", [0, 2, 3], "SHAPE"),
        ("fault_id", [0, 1], "ORDER"),
        ("fault_id", [-1, 0], "ORDER"),
        ("sticks", arrays["sticks"] + [0, 0.00001, 0], "MISMATCH"),
    ):
        np.savez(path, **{**arrays, field: value})
        record["hashes"][path.name] = digest(path)
        with pytest.raises(ValueError, match="FAULTS_HASH"):
            fault_export.fault_summary(directory, record)
        details["sha256"] = record["hashes"][path.name]
        meta.write_text(json.dumps(details), "utf-8")
        record["hashes"][meta.name] = digest(meta)
        with pytest.raises(ValueError, match="FAULTS_" + reason):
            fault_export.fault_summary(directory, record)


@pytest.mark.parametrize(
    "points",
    [
        "100 50 -100\n100 51 -100\n",
        "100 50 -100\n100 50 -130\n100 50 -100\n",
        "100 50 -100\n100 50 -100.0000001\n100 50 -130\n",
    ],
)
def test_faults_reject_flat_closed_or_rounded_duplicate_sticks(model, points):
    _add_stick(model, points)
    directory, record = _export(model)
    with pytest.raises(ValueError, match="FAULTS_GEOMETRY"):
        fault_export.fault_summary(directory, record)


def test_faults_limit_native_objects_independently_of_map_size(model):
    directory, record = _export(model)
    path = directory / "ocean.tsv"
    # 513 two-point sticks in 513 faults, within the ordinary Map limits.
    ids = np.arange(513, dtype=int)
    points = np.array([[i, n, 80 + n] for i in ids for n in (0, 1)])
    arrays = directory / "constraints.npz"
    np.savez(arrays, sticks=points, offsets=np.arange(514) * 2, fault_id=ids)
    meta = directory / "constraints.json"
    details = json.loads(meta.read_bytes())
    details.update(faults=513, sticks=513, sha256=digest(arrays))
    meta.write_text(json.dumps(details), "utf-8")
    text = path.read_text("utf-8").split("LINE\tA_1-A_fault1_", 1)[0]
    text += "".join(
        f"LINE\tA_1-A_fault{i+1}_stick{i+1}\t2\n{i+21000000}\t0\t-80\n{i+21000000}\t1\t-81\n"
        for i in ids
    )
    path.write_text(text, "utf-8")
    for p in (path, meta, arrays):
        record["hashes"][p.name] = digest(p)
    with pytest.raises(ValueError, match="FAULTS_LIMIT.*512"):
        fault_export.fault_summary(directory, record)
