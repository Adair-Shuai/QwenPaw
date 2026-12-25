"""Optional Tops exchange against real well TSV serialization, no host needed."""

import json

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel import digest, marker_export
from plugins.bundle.petrel.geomodel.exchange import _write_wells
from plugins.bundle.petrel.geomodel.marker_export import build_markers, marker_summary
from plugins.bundle.petrel.geomodel.observations import interpolate

_GROUP = "1a" * 32
_TITLE = "T_Wells_1a1a1a1a"
_ROWS = [
    (0, "d4-2", 200),
    (0, "d3-10", 80),
    (0, "d3-2", 40),
    (0, "d3-1", 20),
    (0, "D4-1", 130),
    (1, "d3-1", 0),
    (1, "d4-2", 150),
    (2, "top_gai", 10),
    (2, "d5-1", 190),
]


def _save(path, record, **changes):
    data = json.loads(path.read_bytes()) if path.exists() else {}
    data.update(changes)
    path.write_text(json.dumps(data), encoding="utf8")
    record["hashes"][path.name] = digest(path)


def _model(root, rows=_ROWS, *, shift=0, tolerance=0.01, top="d3-1", base="d4-1"):
    names = np.array(["甲1", "B2", "C3"])
    paths = np.array(
        [
            [[0, x, 200, -10], [100, x, 200, 90], [200, x + 60, 200, 170]]
            for x in [100, 200, 300]
        ],
        dtype=float,
    )
    logs = {
        "markers": np.array(
            [[i, md, *interpolate(paths[i], [md])[0]] for i, _, md in rows],
            dtype=float,
        ).reshape(-1, 5),
        "zones": np.array([z for _, z, _ in rows], dtype=str),
    }
    np.savez(root / "logs.npz", **logs)
    np.savez(root / "wells.npz", names=names)
    ctx = {
        "trajectories": {
            "track": paths.reshape(-1, 4),
            "ids": np.arange(3),
            "bounds": np.arange(0, 10, 3),
        },
        "wells": {"names": names},
        "logs": logs,
    }
    count, qc = _write_wells(root, ctx, shift, "T", _TITLE, _GROUP, tolerance)
    config = {
        "batch_name": "T",
        "well_tolerance_m": tolerance,
        "restore_prefix": bool(shift),
    }
    record = {
        "stage": "export",
        "params": {
            "surfaces": {"top": top, "base": base},
            "export": config,
            "wells": {"x_prefix": 21_000_000},
        },
        "hashes": {p.name: digest(p) for p in root.iterdir()},
    }
    _save(root / "surfaces.json", record, top={"zone": top}, base={"zone": base})
    _save(
        root / "export.json",
        record,
        stage="export",
        batch_names={"Wells": _TITLE},
        batch_sha256=_GROUP,
        well_station_qc=qc,
        well_stations=count,
        prefix_added=shift,
        params=config,
    )
    return record


@pytest.mark.parametrize(("shift", "tolerance"), [(0, 0.01), (21_000_000, -1)])
def test_picks_follow_original_well_group_and_report_gaps(tmp_path, shift, tolerance):
    record = _model(tmp_path, shift=shift, tolerance=tolerance)
    hashes = record["hashes"].copy()
    payload = build_markers(tmp_path, record)
    assert payload == build_markers(tmp_path, record)
    assert hashes == {p.name: digest(p) for p in tmp_path.iterdir()}
    lines = payload.decode("utf8").splitlines()
    assert lines[:2] == [
        f"UGSciPetrel\t1\tT_Tops_1a1a1a1a\t{_GROUP}",
        f"TOPS\tT_Tops\t{hashes['ocean_wells.tsv']}\t{hashes['logs.npz']}\t5\t7",
    ]
    assert [l for l in lines if l.startswith("HORIZON")] == [
        "HORIZON\td3-1\t2",
        "HORIZON\td3-2\t1",
        "HORIZON\td3-10\t1",
        "HORIZON\td4-1\t1",
        "HORIZON\td4-2\t2",
    ]
    assert len(lines) == 14
    label, *values = lines[lines.index("HORIZON\td4-1\t1") + 1].split("\t")
    assert label == "T_甲1"
    assert list(map(float, values)) == [130, 118 + shift, 200, -114]
    assert all("T_C3" not in l for l in lines)
    assert marker_summary(payload) == {
        "horizons": {"d3-1": 2, "d3-2": 1, "d3-10": 1, "d4-1": 1, "d4-2": 2},
        "wells": 2,
        "picks": 7,
        "complete_wells": 1,
        "incomplete_wells": 1,
        "missing_pairs": 3,
        "missing_by_horizon": {"d3-1": 0, "d3-2": 1, "d3-10": 1, "d4-1": 1, "d4-2": 0},
    }


def test_intermediate_groups_are_required_and_local_missing_picks_are_not_filled(
    tmp_path,
):
    record = _model(tmp_path, base="d5-1")
    result = marker_summary(build_markers(tmp_path, record))
    assert result["horizons"]["d5-1"] == 1
    assert result["horizons"]["d4-1"] == 1
    assert result["picks"] == 8
    record = _model(tmp_path, [(0, "d3-1", 12), (0, "d5-1", 85)], base="d5-1")
    with pytest.raises(ValueError, match=r"TOPS_EMPTY.*D4"):
        build_markers(tmp_path, record)
    record = _model(
        tmp_path, [(0, "d3-1", 12), (0, "d4-2", 45), (0, "d5-1", 85)], base="d5-1"
    )
    with pytest.raises(ValueError, match=r"TOPS_EMPTY.*d4-1"):
        build_markers(tmp_path, record)


@pytest.mark.parametrize(
    ("rows", "code"),
    [
        ([], "EMPTY"),
        ([(0, "d3-2", 12), (0, "d4-1", 80)], "EMPTY"),
        (_ROWS + [(0, "D3-1", 26)], "DUPLICATE"),
        (_ROWS + [(0, "d3-03", 55)], "ZONE"),
        (_ROWS + [(0, "d4-0", 89)], "ZONE"),
        ([(0, "d3-1", 140), (0, "d4-1", 130)], "INVERTED"),
        ([(0, "d3-1", 100), (0, "d4-1", 100)], "INVERTED"),
        ([(0, f"d3-{i}", i) for i in range(1, 65)] + [(0, "d4-1", 130)], "LIMIT"),
    ],
)
def test_refuse_bad_stratigraphy(tmp_path, rows, code):
    record = _model(tmp_path, rows)
    with pytest.raises(ValueError, match="TOPS_" + code):
        build_markers(tmp_path, record)


@pytest.mark.parametrize(
    ("field", "value", "code"),
    [
        ("horizons", [{"zone": "z1", "file": "z1.dat"}], "MAPPING"),
        ("well_station_qc", None, "PRECISION"),
        (
            "well_station_qc",
            {"mode": "adaptive", "max_station_error_m": 0.1, "max_marker_error_m": 0.0},
            "PRECISION",
        ),
        (
            "well_station_qc",
            {
                "mode": "adaptive",
                "max_station_error_m": 0.01,
                "max_marker_error_m": 0.000002,
            },
            "PRECISION",
        ),
        ("prefix_added", 21_000_000, "PREFIX"),
        ("well_stations", 10, "STATION"),
        ("batch_sha256", "b" * 64, "GROUP"),
    ],
)
def test_reject_unverified_export(tmp_path, field, value, code):
    record = _model(tmp_path)
    _save(tmp_path / "export.json", record, **{field: value})
    with pytest.raises(ValueError, match="TOPS_" + code):
        build_markers(tmp_path, record)


@pytest.mark.parametrize(
    ("column", "value", "code"),
    [
        (0, 1.5, "INDEX"),
        (0, -1, "INDEX"),
        (2, np.nan, "POINT"),
        (2, 160.000002, "POSITION"),
        (1, 201, "RANGE"),
        (4, 100, "INVERTED"),
    ],
)
def test_recompute_every_md_against_tsv_despite_matching_digests(
    tmp_path, column, value, code
):
    record = _model(tmp_path)
    path = tmp_path / "logs.npz"
    with np.load(path) as handle:
        data = dict(handle)
    data["markers"][0, column] = value
    np.savez(path, **data)
    record["hashes"][path.name] = digest(path)
    with pytest.raises(ValueError, match="TOPS_" + code):
        build_markers(tmp_path, record)


@pytest.mark.parametrize(
    ("original", "edited", "code"),
    [
        ("T_B2", "T_甲1", "WELL"),
        ("T_B2", "T_STRANGER", "WELL"),
        ("T_Wells_1a1a1a1a", "T_Wells_ffffffff", "GROUP"),
        ("\t-90.0000000\t100.0000000000", "\t-91.0000000\t100.0000000000", "POSITION"),
        ("\t100.0000000000\n", "\t0.0000000000\n", "STATION"),
        ("\t100.0000000000\n", "\tx\n", "STATION"),
    ],
)
def test_actual_serialized_well_is_checked(tmp_path, original, edited, code):
    record = _model(tmp_path)
    path = tmp_path / "ocean_wells.tsv"
    raw = path.read_bytes()
    assert original.encode() in raw
    path.write_bytes(raw.replace(original.encode(), edited.encode(), 1))
    with pytest.raises(ValueError, match="TOPS_HASH"):
        build_markers(tmp_path, record)
    record["hashes"][path.name] = digest(path)
    with pytest.raises(ValueError, match="TOPS_" + code):
        build_markers(tmp_path, record)


def test_legacy_station_binning_duplicate_names_and_bounds(tmp_path, monkeypatch):
    record = _model(tmp_path, tolerance=0)
    with pytest.raises(ValueError, match="TOPS_PRECISION"):
        build_markers(tmp_path, record)
    record = _model(tmp_path)
    with monkeypatch.context() as ctx:
        ctx.setattr(marker_export, "_MAX_BYTES", 60)
        with pytest.raises(ValueError, match="TOPS_SIZE"):
            build_markers(tmp_path, record)
    with monkeypatch.context() as ctx:
        ctx.setattr(marker_export, "_MAX_PICKS", 6)
        with pytest.raises(ValueError, match="TOPS_LIMIT"):
            build_markers(tmp_path, record)
    path = tmp_path / "wells.npz"
    np.savez(path, names=["甲1", "b2", "B2"])
    record["hashes"][path.name] = digest(path)
    with pytest.raises(ValueError, match="TOPS_NAME"):
        build_markers(tmp_path, record)
