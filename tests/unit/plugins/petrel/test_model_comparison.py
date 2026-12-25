"""Analytic, offline checks for same-dataset model comparisons."""

import json
from pathlib import Path
from zipfile import ZipFile

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel.comparison import compare_models


def _batch(folder, phi, rock=None, *, prefix=0, split=None, offset=0, levels=None):
    folder.mkdir()
    poro = np.array(phi, dtype=float)[:, None, :]
    nz, ny, nx = poro.shape
    active = np.isfinite(poro)
    z = np.empty((nz + 1, ny + 1, nx + 1))
    z[:] = np.asarray(levels if levels is not None else [100, 102, 105])[:, None, None]
    surface = {
        "x": offset + np.arange(nx + 1) * 2.0,
        "y": np.arange(ny + 1) * 5.0,
        "top": z[0],
        "base": z[-1],
    }
    grid = {"z": z, "active": np.ones((ny, nx), dtype=bool)}
    layers = {"nx": nx, "ny": ny, "top": "d1-1", "base": "d3-1"}
    meta = {"stage": "surfaces", "params": layers}
    if split is not None:
        layers["honor_intermediate"] = True
        meta["order"] = ["top", "d2-1", "base"]
        surface["d2-1"] = z[split]
        grid["k_offsets"] = np.array([0, split, nz])
        grid["zone_active"] = np.ones((2, ny, nx), bool)
    np.savez_compressed(folder / "surfaces.npz", **surface)
    np.savez_compressed(folder / "grid.npz", **grid)
    np.savez_compressed(
        folder / "properties.npz",
        actnum=active,
        poro=poro,
        lith=(
            np.asarray(rock, dtype=float)[:, None, :]
            if rock is not None
            else np.full(poro.shape, np.nan)
        ),
    )
    for stage, record in (
        ("surfaces", meta),
        ("wells", {"params": {"x_prefix": prefix}, "private": "private-well-name"}),
        ("grid", {"params": {"nz": nz}}),
    ):
        (folder / (stage + ".json")).write_text(json.dumps(record), encoding="utf8")
    return folder


def _replace(folder: Path, stage, key, values):
    path = folder / (stage + ".npz")
    with np.load(path, allow_pickle=False) as archive:
        data = dict(archive)
    data[key] = values
    np.savez_compressed(path, **data)


def test_activity_and_lithology_partitions_and_volume_reconciliation(tmp_path):
    # Each K1 cell has 20 m³ of rock and each K2 cell has 30 m³.
    n = np.nan
    old = _batch(
        tmp_path / "old",
        [[0.10, 0.19, 0.30, n], [0.40, n, 0.10, 0.60]],
        [[1, 2, n, n], [n, n, n, 3]],
    )
    new = _batch(
        tmp_path / "new",
        [[0.12, 0.20, n, 0.40], [0.40, n, 0.06, 0.60]],
        [[3, n, n, 42], [4, n, n, 3]],
    )
    result = compare_models(old, new)
    assert result["comparable"] and not result["reasons"]
    left, right = result["reference"], result["current"]
    assert left["active_cells"] == right["active_cells"] == 6
    assert left["bulk_volume_m3"] == right["bulk_volume_m3"] == 150
    assert left["pore_volume_m3"] == pytest.approx(44.8)
    assert right["pore_volume_m3"] == pytest.approx(46.2)
    assert left["porosity_mean"] == pytest.approx(1.69 / 6)
    assert right["porosity_mean"] == pytest.approx(1.78 / 6)
    c = result["comparison"]
    assert (c["common_cells"], c["added_cells"], c["removed_cells"]) == (5, 1, 1)
    assert c["porosity_reference"] == pytest.approx(1.39 / 5)
    assert c["porosity_current"] == pytest.approx(1.38 / 5)
    assert c["porosity_delta_pp"] == pytest.approx(-0.2)
    assert c["porosity_abs_mean_pp"] == pytest.approx(1.4)
    assert c["porosity_abs_max_pp"] == pytest.approx(4)
    # Exactly 19% to 20% is not a change greater than 1 percentage point.
    assert c["porosity_gt_1pp"] == 2
    assert c["lith_compared"] == 2 and c["lith_changed"] == 1
    for name in ("reference", "current", "both"):
        assert c["lith_missing_" + name] == 1
    assert c["pore_common_reference_m3"] == pytest.approx(38.8)
    assert c["pore_common_current_m3"] == pytest.approx(38.2)
    assert c["pore_common_delta_m3"] == pytest.approx(-0.6)
    assert c["pore_removed_m3"] == pytest.approx(6)
    assert c["pore_added_m3"] == pytest.approx(8)
    assert c["pore_delta_m3"] == pytest.approx(1.4)
    assert c["pore_delta_m3"] == pytest.approx(
        right["pore_volume_m3"] - left["pore_volume_m3"]
    )
    assert [row["k"] for row in result["layers"]] == [1, 2]
    for key in ("common_cells", "lith_changed", "pore_delta_m3", "porosity_gt_1pp"):
        assert sum(row[key] for row in result["layers"]) == pytest.approx(c[key])
    reverse = compare_models(new, old)["comparison"]
    assert reverse["pore_delta_m3"] == pytest.approx(-1.4)
    assert reverse["porosity_delta_pp"] == pytest.approx(0.2)
    text = json.dumps(result, allow_nan=False)
    assert "private-well-name" not in text and str(tmp_path.name) not in text


def test_vertical_pillars_use_all_four_corner_thicknesses(tmp_path):
    folder = _batch(tmp_path / "slope", [[0.2]], levels=[100, 105])
    bottom = np.array([[102.0, 104.0], [106.0, 108.0]])
    _replace(folder, "surfaces", "base", bottom)
    _replace(folder, "grid", "z", np.stack([np.full((2, 2), 100.0), bottom]))
    answer = compare_models(folder, folder)
    assert answer["current"]["bulk_volume_m3"] == 50
    assert answer["current"]["pore_volume_m3"] == 10
    assert answer["comparison"]["pore_delta_m3"] == 0
    assert answer["comparison"]["lith_missing_both"] == 1


def test_disjoint_activity_is_counted_without_inventing_mean_changes(tmp_path):
    a = _batch(tmp_path / "a", [[0.3], [np.nan]])
    b = _batch(tmp_path / "b", [[np.nan], [0.4]])
    result = compare_models(a, b)
    assert result["comparable"]
    assert result["comparison"]["pore_delta_m3"] == pytest.approx(6)
    for item in [result["comparison"], *result["layers"]]:
        assert item["common_cells"] == item["lith_compared"] == 0
        assert item["porosity_gt_1pp"] == 0
        for metric in ("reference", "current", "delta_pp", "abs_mean_pp", "abs_max_pp"):
            assert item["porosity_" + metric] is None
    json.dumps(result, allow_nan=False)


@pytest.mark.parametrize(
    ("changes", "reason"),
    [
        ({"prefix": 21000000}, "基准"),
        ({"prefix": None}, "基准"),
        ({"offset": 100}, "范围"),
        ({"levels": [100, 104, 105]}, "角点深度"),
        ({"split": 1}, "层位"),
        ({"phi": [[0.2, 0.2], [0.1, 0.1]]}, "网格数量"),
    ],
)
def test_distinct_grids_never_produce_cellwise_deltas(tmp_path, changes, reason):
    a = _batch(tmp_path / "a", [[0.1], [0.2]])
    b = _batch(tmp_path / "b", **{"phi": [[0.1], [0.2]], **changes})
    result = compare_models(a, b)
    assert not result["comparable"] and any(reason in s for s in result["reasons"])
    assert result["reference"]["active_cells"] == 2
    assert result["current"]["active_cells"] >= 2
    assert result["layers"] == [] and result["comparison"] is None
    assert "delta" not in json.dumps(result, allow_nan=False)


def test_equal_coordinates_but_distinct_k_to_horizon_mapping(tmp_path):
    phi = [[0.1], [0.2], [0.3]]
    levels = [100, 110, 120, 130]
    old = _batch(tmp_path / "old", phi, split=1, levels=levels)
    new = _batch(tmp_path / "new", phi, split=2, levels=levels)
    assert compare_models(old, old)["comparable"]
    result = compare_models(old, new)
    assert not result["comparable"] and "K 层" in "".join(result["reasons"])
    assert not result["layers"] and result["comparison"] is None


def test_custom_horizon_identity_is_checked_but_never_disclosed(tmp_path):
    old = _batch(tmp_path / "old", [[0.1], [0.2]])
    new = _batch(tmp_path / "new", [[0.1], [0.2]])
    path = new / "surfaces.json"
    meta = json.loads(path.read_bytes())
    meta["top"] = {"zone": "d1-1", "source_zone": "private-key"}
    path.write_text(json.dumps(meta), encoding="utf8")
    answer = compare_models(old, new)
    assert not answer["comparable"] and not answer["layers"]
    assert "private-key" not in json.dumps(answer)


def test_inconsistent_recorded_dimensions_and_intervals(tmp_path):
    batch = _batch(tmp_path / "bad-topology", [[0.1], [0.2]], split=1)
    path = batch / "grid.json"
    path.write_text(json.dumps({"params": {"nz": 3}}), encoding="utf8")
    with pytest.raises(ValueError, match="批次缓存"):
        compare_models(batch, batch)
    intervals = [
        {"first_k": 1, "last_k": 2, "top": "d1-1", "base": "d2-1"},
        {"first_k": 2, "last_k": 2, "top": "d2-1", "base": "d3-1"},
    ]
    path.write_text(json.dumps({"intervals": intervals}), encoding="utf8")
    with pytest.raises(ValueError, match="批次缓存"):
        compare_models(batch, batch)


@pytest.mark.parametrize(
    ("stage", "key", "values"),
    [
        ("surfaces", "x", [1.0, 1.0]),
        ("surfaces", "y", [0, np.inf]),
        ("surfaces", "x", ["0", "1"]),
        ("grid", "z", np.full((3, 2, 2), 10.0)),
        ("grid", "z", np.full((3, 2, 2), np.nan)),
        ("grid", "z", np.ones((2, 2, 2))),
        ("grid", "active", [[1]]),
        ("grid", "active", [[False]]),
        ("grid", "zone_active", [[[True]], [[False]]]),
        ("grid", "k_offsets", [0, 0, 2]),
        ("grid", "k_offsets", [0, 1, 3]),
        ("grid", "k_offsets", [0.0, 1.0, 2.0]),
        ("properties", "actnum", [[[1]], [[1]]]),
        ("properties", "actnum", [[[False]], [[True]]]),
        ("properties", "poro", [[[0.0]], [[0.1]]]),
        ("properties", "poro", [[[np.nan]], [[0.1]]]),
        ("properties", "poro", [[[1.1]], [[0.1]]]),
        ("properties", "poro", np.array([[[{}]], [[{}]]], dtype=object)),
        ("properties", "lith", [[[1.2]], [[0.0]]]),
        ("properties", "lith", [[[1000]], [[0]]]),
        ("properties", "lith", [[[np.inf]], [[0.0]]]),
    ],
)
def test_invalid_numeric_cache_is_rejected(tmp_path, stage, key, values):
    folder = _batch(tmp_path / "private-site", [[0.1], [0.2]], split=1)
    _replace(folder, stage, key, values)
    with pytest.raises(ValueError, match="批次缓存") as err:
        compare_models(folder, folder)
    assert "private-site" not in str(err.value)


def test_incomplete_cache_and_oversized_headers_fail_without_paths(tmp_path):
    folder = _batch(tmp_path / "private-site", [[0.1], [0.2]])
    (folder / "grid.npz").write_bytes(b"truncated")
    with pytest.raises(ValueError, match="批次缓存"):
        compare_models(folder, folder)
    with (
        ZipFile(folder / "grid.npz", "w") as archive,
        archive.open("z.npy", "w") as member,
    ):
        np.lib.format.write_array_header_1_0(
            member, {"descr": "<f8", "fortran_order": False, "shape": (10**12,)}
        )
    with pytest.raises(ValueError, match="批次缓存"):
        compare_models(folder, folder)
