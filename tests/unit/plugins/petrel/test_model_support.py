"""Same-slice support on small analytic grids and on preview sample axes."""

import json

import numpy as np
import pytest

from plugins.bundle.petrel.geo_preview import read_preview
from plugins.bundle.petrel.geomodel import digest, support


def batch(
    path,
    poro,
    lith=(),
    *,
    active=None,
    fault=False,
    split=False,
    preview=True,
    offsets=None,
):
    if active is None:
        active = np.ones((2, 1, 4), dtype=bool)
    nz, ny, nx = active.shape
    x = np.arange(nx + 1) * 10.0
    y = np.arange(ny + 1) * 10.0
    z = np.broadcast_to(
        (100 + 10 * np.arange(nz + 1))[:, None, None], (nz + 1, ny + 1, nx + 1)
    )
    surfaces = {"x": x, "y": y, "top": z[0], "base": z[-1]}
    grid = {"active": np.ones((ny, nx), bool), "z": z}
    segments = [[[20.0, 0.0, 102.0], [20.0, 10.0, 102.0]]] if fault else []
    constraints = {
        "segments": np.array(segments).reshape(-1, 2, 3),
        "boundary": np.array([[0, 0], [x[-1], 0], [x[-1], y[-1]], [0, y[-1]]]),
    }
    props = {
        "poro_controls": np.asarray(poro, float).reshape(-1, 6),
        "lith_controls": np.asarray(lith, float).reshape(-1, 6),
        "actnum": active,
        "poro": np.where(active, 0.17, np.nan),
        "lith": np.full(active.shape, np.nan),
    }
    meta = {}
    if split:
        meta["order"] = ["top", "middle", "base"]
        grid.update(
            k_offsets=np.array([0, 1, nz]), zone_active=np.ones((2, ny, nx), bool)
        )
        constraints["segment_offsets"] = np.array(
            [0, len(segments), len(segments)] if offsets is None else offsets
        )
    if preview:
        np.savez(path / "wells.npz", names=["private-name"], loc=[[5.0, 5.0, 2.0]])
    parent = None
    for stage, data in (
        ("surfaces", surfaces),
        ("constraints", constraints),
        ("grid", grid),
        ("properties", props),
    ):
        archive = path / (stage + ".npz")
        np.savez(archive, **data)
        record = path / (stage + ".json")
        content = {"stage": stage, "parent": parent, "sha256": digest(archive)}
        if stage == "surfaces":
            content.update(meta)
        record.write_text(json.dumps(content), encoding="utf8")
        parent = digest(record)
    return path


def test_same_k_distinct_wells_finite_barriers_and_preview(tmp_path):
    # In K1 the same deviated well has two visible left controls and one
    # visible right control. One well counts once on either side of the trace.
    active = np.ones((2, 1, 4), bool)
    active[0, 0, 3] = False
    poro = [
        [0, 5, 5, 0, 0.3, 8],
        [0, 15, 5, 0, 0.2, 80],
        [0, 25, 5, 0, 0.2, 2],
        [1, 5, 5, 0, 0.1, 1],
        [2, 15, 5, 0, 0.1, 1],
        [3, 35, 5, 0, 0.3, 1],
        *[[w, 15, 5, 1, 0.1, 7] for w in range(4)],
    ]
    lith = [[100, 5, 5, 0, 1, 1], [101, 15, 5, 0, 2, 2], [102, 15, 5, 0, 3, 5]]
    folder = batch(tmp_path, poro, lith, active=active, fault=True, split=True)
    before = {f.name: (f.stat().st_mtime_ns, digest(f)) for f in folder.iterdir()}
    result = support.evaluate_support(folder, radius=10)
    assert result["active_cells"] == 7 and result["radius_m"] == 10
    assert result["poro"] == [1, 0, 1, 5]
    assert result["lith"] == [5, 0, 0, 2]
    assert result["both_ge3"] == 2
    assert result["layers"] == [
        {
            "k": 1,
            "active_cells": 3,
            "poro_wells": 4,
            "lith_wells": 3,
            "poro": [0, 0, 1, 2],
            "lith": [1, 0, 0, 2],
            "both_ge3": 2,
        },
        {
            "k": 2,
            "active_cells": 4,
            "poro_wells": 4,
            "lith_wells": 0,
            "poro": [1, 0, 0, 3],
            "lith": [4, 0, 0, 0],
            "both_ge3": 0,
        },
    ]
    assert result["map"] == {
        "i": [1, 2, 3, 4],
        "j": [1],
        "poro": [3, 3, 2, None, 4, 4, 4, 0],
        "lith": [3, 3, 0, None, 0, 0, 0, 0],
    }
    assert "private-name" not in json.dumps(result, allow_nan=False)
    assert before == {
        f.name: (f.stat().st_mtime_ns, digest(f)) for f in folder.iterdir()
    }


def test_single_interval_does_not_borrow_other_layers_or_extend_fault(tmp_path):
    active = np.ones((2, 2, 4), bool)
    folder = batch(
        tmp_path,
        [[1, 5, 5, 0, 0.21, 3], [1, 5, 15, 0, 0.19, 1]],
        active=active,
        fault=True,
    )
    # From x=25, y=5 both rays cross. From x=35, y=5 the second ray touches
    # the finite fault's endpoint, which production does not count as crossing.
    result = support.evaluate_support(folder)
    assert result["radius_m"] == 1500
    assert result["map"]["poro"] == [1, 1, 0, 1, 1, 1, 1, 1] + [0] * 8
    assert result["layers"][1]["poro_wells"] == 0
    assert result["layers"][1]["poro"] == [8, 0, 0, 0]
    assert result["lith"] == [16, 0, 0, 0]
    assert support.evaluate_support(folder, 9.99)["map"]["poro"][:8] == [
        1,
        0,
        0,
        0,
        1,
        0,
        0,
        0,
    ]


def test_missing_preview_still_counts_all_active_cells(tmp_path):
    active = np.array([[[True, True]], [[False, False]]])
    folder = batch(tmp_path, [[2, 5, 5, 0, 0.24, 1]], active=active, preview=False)
    result = support.evaluate_support(folder, 10)
    assert "map" not in result
    assert result["poro"] == [0, 2, 0, 0]
    assert result["layers"][1]["active_cells"] == 0
    assert result["layers"][1]["lith"] == [0, 0, 0, 0]


def test_sampled_map_matches_preview_but_histogram_uses_every_active_cell(tmp_path):
    active = np.ones((2, 90, 100), bool)
    active[1, ::3, ::2] = False
    folder = batch(
        tmp_path, [[1, 5, 5, 0, 0.15, 1], [2, 505, 305, 1, 0.2, 1]], active=active
    )
    preview = read_preview(folder)
    result = support.evaluate_support(folder, 30)
    sampled = result["map"]
    assert sampled["i"] == preview["i"] and sampled["j"] == preview["j"]
    assert len(sampled["poro"]) < active.size
    assert result["active_cells"] == int(active.sum()) == sum(result["poro"])
    expected = []
    for k, (x, y) in enumerate(((1, 1), (51, 31))):
        for j in preview["j"]:
            for i in preview["i"]:
                seen = int((i - x) ** 2 + (j - y) ** 2 <= 9)
                expected.append(seen if active[k, j - 1, i - 1] else None)
    assert sampled["poro"] == expected
    assert [n is None for n in expected] == [n is None for n in preview["porosity_pct"]]


@pytest.mark.parametrize(
    "radius", [None, True, -1, 0, 0.5, np.nan, np.inf, 20001, "1500"]
)
def test_reject_bad_radius_before_reading(tmp_path, radius):
    with pytest.raises(ValueError, match="半径"):
        support.evaluate_support(tmp_path, radius)


def test_reject_partial_checkpoint_bad_segmentation_and_invalid_controls(tmp_path):
    folder = batch(tmp_path, [], split=True, fault=True, offsets=[0, 2, 1])
    with pytest.raises(ValueError, match="断层索引"):
        support.evaluate_support(folder)
    folder = batch(tmp_path, [[1, 5, 5, 1.5, 0.2, 1]])
    with pytest.raises(ValueError, match="井控点"):
        support.evaluate_support(folder)
    (folder / "properties.npz").write_bytes(b"edited")
    with pytest.raises(ValueError, match="检查点"):
        support.evaluate_support(folder)


def test_bounded_work_and_exact_chunking(tmp_path, monkeypatch):
    rows = [[w, 5 + w * 10, 5, k, 0.13, 1] for k in (0, 1) for w in range(3)]
    folder = batch(tmp_path, rows, rows)
    expected = support.evaluate_support(folder, 10)
    monkeypatch.setattr(support, "_RAY_BATCH", 3)
    assert support.evaluate_support(folder, 10) == expected
    # Each layer/property alone is below the cap, but the cumulative job is not.
    monkeypatch.setattr(support, "_WORK_LIMIT", 500)
    with pytest.raises(ValueError, match="工作量超限"):
        support.evaluate_support(folder, 10)
    monkeypatch.setattr(support, "_RAY_BATCH", 2)
    with pytest.raises(ValueError, match="工作量超限"):
        support.evaluate_support(folder, 10)
