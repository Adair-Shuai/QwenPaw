"""Read back real stage-three samples and isolated malformed checkpoints."""

import json

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel import digest, log_export
from plugins.bundle.petrel.geomodel.log_export import build_logs, log_summary
from tests.unit.plugins.petrel import test_geomodel

model = test_geomodel.model


def _record(folder):
    cfg = {
        key: json.loads((folder / f"{key}.json").read_bytes())["params"]
        for key in ("logs", "export")
    }
    return {
        "stage": "export",
        "params": cfg,
        "hashes": {p.name: digest(p) for p in folder.iterdir()},
    }


def _samples(data):
    """Decode the wire format independently; check counts at every level."""
    rows = iter(data.decode("utf-8").splitlines())
    mark, v, title, group = next(rows).split("\t")
    assert (mark, v) == ("UGSciPetrel", "1") and title.endswith("_Logs_" + group[:8])
    stage, wells_sha, logs_sha, versions, curves, total = next(rows).split("\t")
    assert stage == "LOGS" and len(wells_sha) == len(logs_sha) == 64
    results = {}
    for _ in range(int(versions)):
        tag, kind, name, wells, samples = next(rows).split("\t")
        assert tag == "CURVE" and kind not in results
        assert name.endswith("_PROS" if kind == "PORO" else "_LITH_CODE")
        found = results[kind] = {}
        for _ in range(int(wells)):
            tag, well, n = next(rows).split("\t")
            assert tag == "WELL" and well not in found and int(n) > 0
            found[well] = [
                tuple(map(float, next(rows).split("\t"))) for _ in range(int(n))
            ]
        assert sum(map(len, found.values())) == int(samples)
    assert next(rows, None) is None and sum(map(len, results.values())) == int(curves)
    assert sum(len(v) for group in results.values() for v in group.values()) == int(
        total
    )
    return results


@pytest.mark.parametrize("tolerance", [-1, 0.01])
def test_exchange_preserves_stage_three_units_rejections_and_zero_codes(
    model, tolerance
):
    src, out = model
    (src / "logs/A0.txt").write_text("Depth Pros\n114 0.5\n122 0.2\n", "ascii")
    (src / "logs/A1.txt").write_text(
        "Depth Pros(v/v)\n114 0.12\n114 0.12\n121 0.2\n121 0.4\n123 0\n-1 0.4\n201 0.6\n",
        "ascii",
    )
    (src / "logs/A2.txt").write_text("Depth Pros(%)\n114 0.5\n", "ascii")
    (src / "lithology/A1.tsv").write_text(
        "Depth\tLith\n114 0\n114 0\n122 -999\n129 1.25\n130 1000\n209 1\n", "utf-16"
    )
    test_geomodel.execute(
        model, params={"export": {"well_tolerance_m": tolerance, "batch_name": "A_1"}}
    )
    record = _record(out)
    assert len(record["hashes"]) == 22
    original = {p.name: p.stat().st_mtime_ns for p in out.iterdir()}
    # A change outside the checkpoint cannot introduce a new measurement.
    (src / "logs/A0.txt").write_text("Depth Pros\n114 88\n", "ascii")
    data = build_logs(out, record)
    assert data == build_logs(out, record) and _record(out) == record
    assert original == {p.name: p.stat().st_mtime_ns for p in out.iterdir()}
    assert (
        data.startswith(b"UGSciPetrel\t1\tA_1_Logs_")
        and data.endswith(b"\n")
        and b"\r" not in data
    )
    assert data.splitlines()[1].split(b"\t")[1:3] == [
        record["hashes"][file].encode() for file in ("ocean_wells.tsv", "logs.npz")
    ]
    curves = _samples(data)
    assert list(curves) == ["PORO", "LITH"]
    assert "A_1_A0" not in curves["PORO"]
    assert curves["PORO"]["A_1_A1"] == [(114, 0.12)]
    assert curves["PORO"]["A_1_A2"] == [(114, 0.005)]
    assert curves["LITH"]["A_1_A1"] == [(114, 0)]
    assert log_summary(data) == {
        "wells": 6,
        "curves": 11,
        "samples": 22,
        "versions": {
            "PORO": {"wells": 5, "samples": 11},
            "LITH": {"wells": 6, "samples": 11},
        },
    }


def _save(folder, key, value):
    (folder / (key + ".json")).write_text(json.dumps(value), "utf-8")


def _batch(root, *, pros=None, lith=None, names=("甲", "B-2"), tolerance=0.01):
    if pros is None:
        pros = [(1, 1, 12), (0, 0, 100), (0, 50.123456789, 0.01)]
    if lith is None:
        lith = [(1, 100, 0), (0, 1, 999)]
    np.savez_compressed(root / "wells.npz", names=np.array(names))
    arrays, info = {}, {"stage": "logs", "params": {"ambiguous_pros": "exclude"}}
    for key, rows in (("pros", pros), ("lith", lith)):
        arrays[key] = np.array(
            [(idx, md, 2, 3, md, v) for idx, md, v in rows], dtype=float
        ).reshape(-1, 6)
        info[key] = {"samples": len(rows), "wells": len(set(r[0] for r in rows))}
    np.savez_compressed(root / "logs.npz", **arrays)
    _save(root, "logs", dict(info, sha256=digest(root / "logs.npz")))
    group = "c" * 64
    title = "A_Wells_" + group[:8]
    _save(
        root,
        "export",
        {
            "stage": "export",
            "batch_sha256": group,
            "batch_names": {"Wells": title},
            "params": {"batch_name": "A", "well_tolerance_m": tolerance},
            "well_station_qc": {
                "mode": "adaptive",
                "max_station_error_m": 0,
                "max_marker_error_m": 0,
            },
            "well_stations": 4,
            "horizons": [{"zone": "other"}],
        },
    )
    (root / "ocean_wells.tsv").write_text(
        f"UGSciPetrel\t1\t{title}\t{group}\n"
        "WELL\tA_B-2\t2\n2\t3\t0\t0\n2\t3\t-100\t100\n"
        "WELL\tA_甲\t2\n2\t3\t0\t0\n2\t3\t-100\t100\n",
        "utf-8",
        newline="\n",
    )
    return _record(root)


def test_logs_follow_archived_well_order_and_allow_either_version(tmp_path):
    data = build_logs(tmp_path, _batch(tmp_path))
    both = _samples(data)
    assert list(both["PORO"]) == list(both["LITH"]) == ["A_甲", "A_B-2"]
    assert both["PORO"]["A_甲"] == [(0.0, 1.0), (50.123456789, 0.0001)]
    assert both["LITH"] == {"A_甲": [(1, 999)], "A_B-2": [(100, 0)]}
    for empty, keep in (("pros", "LITH"), ("lith", "PORO")):
        payload = build_logs(tmp_path, _batch(tmp_path, **{empty: []}))
        assert _samples(payload) == {keep: both[keep]}
        assert list(log_summary(payload)["versions"]) == [keep]


@pytest.mark.parametrize(
    "params,expected",
    [
        ({"tolerance": 0}, "PRECISION"),
        ({"names": ("甲", "甲")}, "NAME"),
        ({"pros": [], "lith": []}, "EMPTY"),
        ({"pros": [(2, 0, 10)]}, "WELL"),
        ({"pros": [(0.5, 0, 10)]}, "WELL"),
        ({"pros": [(0, -1, 10)]}, "RANGE"),
        ({"pros": [(1, 100.1, 10)]}, "RANGE"),
        ({"pros": [(1, 50, 10), (1, 50, 20)]}, "DEPTH"),
        ({"lith": [(1, 50, 1), (1, 40, 2)]}, "DEPTH"),
        ({"pros": [(0, 0, 0)]}, "PORO"),
        ({"pros": [(0, 0, 101)]}, "PORO"),
        ({"pros": [(0, 0, np.inf)]}, "SHAPE"),
        ({"lith": [(0, 0, -1)]}, "LITH"),
        ({"lith": [(0, 0, 1.1)]}, "LITH"),
        ({"lith": [(0, 0, 1000)]}, "LITH"),
    ],
)
def test_reject_invalid_archived_logs_without_refiltering(tmp_path, params, expected):
    with pytest.raises(ValueError, match="LOGS_" + expected):
        build_logs(tmp_path, _batch(tmp_path, **params))


def test_logs_require_intact_well_linkage_counts_and_bounded_exchange(
    tmp_path, monkeypatch
):
    record = _batch(tmp_path)
    for file in record["hashes"]:
        altered = {**record, "hashes": {**record["hashes"], file: "f" * 64}}
        with pytest.raises(ValueError, match="LOGS_HASH"):
            build_logs(tmp_path, altered)
    for key in ("MAX_SAMPLES", "MAX_CURVES", "MAX_BYTES"):
        with monkeypatch.context() as m:
            m.setattr(log_export, key, 1)
            with pytest.raises(ValueError, match="LOGS_(LIMIT|SIZE)"):
                build_logs(tmp_path, record)
    info = json.loads((tmp_path / "logs.json").read_bytes())
    info["lith"]["samples"] += 1
    _save(tmp_path, "logs", info)
    with pytest.raises(ValueError, match="LOGS_SHAPE"):
        build_logs(tmp_path, _record(tmp_path))
    _batch(tmp_path)
    path = tmp_path / "ocean_wells.tsv"
    original = path.read_text("utf-8")
    for a, b, error in (
        ("A_甲", "A_B-2", "WELL"),
        ("A_Wells", "B_Wells", "GROUP"),
        ("-100\t100", "-100\t0", "STATION"),
    ):
        path.write_text(original.replace(a, b), "utf-8", newline="\n")
        with pytest.raises(ValueError, match="LOGS_" + error):
            build_logs(tmp_path, _record(tmp_path))
