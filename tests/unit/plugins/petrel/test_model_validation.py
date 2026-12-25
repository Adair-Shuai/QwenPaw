"""Independent analytic checks of whole-well validation on completed checkpoints."""

import json

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel import digest, parameters
from plugins.bundle.petrel.geomodel.attributes import estimate
from plugins.bundle.petrel.geomodel.validation import validate_controls


def checkpoint(
    path,
    poro,
    lith,
    *,
    zones=None,
    barriers=(),
    neighbors=1,
    estimator="idw",
    search=None,
):
    """Six-column rows represent well, easting, northing, K, value, sample count."""
    per_zone = zones or [2]
    nz = sum(per_zone)
    nx = 4
    surfaces = {"x": np.arange(nx + 1) * 10.0, "y": np.array([0.0, 10.0])}
    surfaces_meta = {"params": {"top": "d1-1", "base": f"d{len(per_zone) + 1}-1"}}
    order = ["top", *(f"d{i}-1" for i in range(2, len(per_zone) + 1)), "base"]
    for i, key in enumerate(order):
        surfaces_meta[key] = {
            "zone": f"d{i + 1}-1",
            "source_zone": "confidential-label",
        }
    g = {
        "active": np.ones((1, nx), dtype=bool),
        "z": np.broadcast_to(
            (100 + np.arange(nz + 1))[:, None, None], (nz + 1, 2, nx + 1)
        ),
    }
    c = {
        "segments": np.array(
            [[[x, 0.0, 101.0], [x, 10.0, 101.0]] for x in barriers]
        ).reshape(-1, 2, 3)
    }
    if zones:
        surfaces_meta["order"] = order
        g["k_offsets"] = np.cumsum([0, *zones])
        g["zone_active"] = np.ones((len(zones), 1, nx), dtype=bool)
        c["segment_offsets"] = np.array([0] + [len(barriers)] * len(zones))
    a = {
        "poro_controls": np.asarray(poro, float).reshape(-1, 6),
        "lith_controls": np.asarray(lith, float).reshape(-1, 6),
        "actnum": np.ones((nz, 1, nx), bool),
    }
    parent = None
    for stage, arrays, meta in (
        ("surfaces", surfaces, surfaces_meta),
        ("constraints", c, {}),
        ("grid", g, {}),
        (
            "properties",
            a,
            {
                "params": parameters(
                    "properties",
                    {
                        "neighbors": neighbors,
                        "max_porosity_pct": 40.0,
                        "estimator": estimator,
                        **(search or {}),
                    },
                )
            },
        ),
    ):
        archive = path / (stage + ".npz")
        record = path / (stage + ".json")
        np.savez(archive, **arrays)
        data = {**meta, "stage": stage, "sha256": digest(archive), "parent": parent}
        record.write_text(json.dumps(data), encoding="utf-8")
        parent = digest(record)
    return path


def observations(centers=(5.0, 15.0, 35.0), layers=2):
    poro = []
    lith = []
    for i, x in enumerate(centers):
        for k in range(layers):
            poro.append([1000 + i, x, 5.0, k, 0.1 + 0.2 * i + 0.1 * k, 1 + i])
            lith.append([1000 + i, x, 5.0, k, 1 if i == 0 else 2, 4])
    return poro, lith


def test_hold_out_whole_wells_no_point_leakage_and_unchanged_files(tmp_path):
    poro, lith = observations()
    path = checkpoint(tmp_path, poro, lith)
    before = {p.name: (digest(p), p.stat().st_mtime_ns) for p in path.iterdir()}
    result = validate_controls(path)
    assert result["method"] == "leave_one_well_out"
    assert not result["same_k_only"]
    assert result["neighbors"] == 1 and result["scope"] == "upscaled_controls"
    q = result["overall"]["poro"]
    assert q["status"] == "complete"
    assert (
        q["controls"] == q["predicted"] == 6 and q["wells"] == q["predicted_wells"] == 3
    )
    assert q["samples"] == 12 and q["coverage"] == 1.0
    # The deepest point of the third well is closer to the same well's upper
    # point than to any other well. Point-wise holdout would underestimate MAE.
    assert q["mae_pp"] == pytest.approx(20)
    assert q["rmse_pp"] == pytest.approx(20)
    assert q["bias_pp"] == pytest.approx(-20 / 3)
    assert q["baseline_mae_pp"] == pytest.approx(130 / 6)
    l = result["overall"]["lith"]
    assert l["accuracy"] == pytest.approx(1 / 3)
    assert l["baseline_accuracy"] == pytest.approx(0)
    assert result["intervals"][0]["poro"] == q
    assert {p.name: (digest(p), p.stat().st_mtime_ns) for p in path.iterdir()} == before
    text = json.dumps(result, allow_nan=False)
    assert "confidential-label" not in text and str(path) not in text
    assert "1000" not in text and "controls_xy" not in text


def test_visible_neighbors_expanded_and_fault_blocked_cells_not_scored(tmp_path):
    # Well 2 sees well 3 first across x=30. The 4k search must find well 1.
    poro, lith = observations(centers=(5.0, 25.0, 35.0))
    result = validate_controls(checkpoint(tmp_path, poro, lith, barriers=[30]))
    q = result["overall"]["poro"]
    assert q["status"] == "partial"
    assert q["wells"] == 3 and q["predicted_wells"] == 2
    assert (
        q["predicted"] == 4
        and q["unsupported"] == 2
        and q["coverage"] == pytest.approx(2 / 3)
    )
    assert q["mae_pp"] == pytest.approx(20)
    assert result["overall"]["lith"]["unsupported"] == 2


def test_multiple_intervals_no_cross_k_or_cross_interval_fallback(tmp_path):
    poro, lith = observations()
    # K2 contains only one porosity well although its lithology has three.
    # K3 has no controls, K4 belongs to another interval with no barrier.
    poro = [row for row in poro if row[3] == 0 or row[0] == 1000]
    for collection in (poro, lith):
        collection.extend(
            [row[:3] + [3] + row[4:] for row in collection if row[3] == 0]
        )
    r = validate_controls(
        checkpoint(tmp_path, poro, lith, zones=[2, 1, 1], barriers=[30])
    )
    assert r["same_k_only"]
    first, empty, last = r["intervals"]
    assert first["first_k"] == 1 and first["last_k"] == 2
    assert first["poro"]["controls"] == 4 and first["poro"]["predicted"] == 2
    # Lithology estimates on unsupported porosity sites must be rejected too.
    assert first["lith"]["controls"] == 6 and first["lith"]["predicted"] == 2
    assert empty["poro"]["status"] == "no_controls"
    assert empty["poro"]["coverage"] is None and empty["poro"]["mae_pp"] is None
    assert empty["lith"]["accuracy"] is None
    assert last["poro"]["coverage"] == 1 and last["lith"]["coverage"] == 1
    assert r["overall"]["poro"]["predicted"] == 5
    assert r["overall"]["poro"]["wells"] == 3
    assert r["overall"]["poro"]["coverage"] == pytest.approx(5 / 7)


@pytest.mark.parametrize("wells", [1, 2])
def test_insufficient_training_wells_have_no_fake_error_statistics(tmp_path, wells):
    poro, lith = observations(centers=(5.0, 15.0)[:wells])
    r = validate_controls(checkpoint(tmp_path, poro, lith))["overall"]
    assert r["poro"]["status"] == "unsupported"
    assert r["poro"]["predicted_wells"] == 0
    assert r["poro"]["coverage"] == 0
    assert r["poro"]["mae_pp"] is r["poro"]["baseline_mae_pp"] is None
    assert r["lith"]["accuracy"] is r["lith"]["baseline_accuracy"] is None


def test_requires_intact_property_checkpoint(tmp_path):
    with pytest.raises(ValueError, match="surfaces"):
        validate_controls(tmp_path)
    checkpoint(tmp_path, *observations())
    (tmp_path / "properties.npz").write_bytes(b"corrupted")
    with pytest.raises(ValueError, match="properties"):
        validate_controls(tmp_path)


def test_visible_wells_equal_weight_and_non_crossing_horizontal_controls():
    ctx = {
        "surfaces": {"x": np.arange(6) * 10.0, "y": np.array([0.0, 10.0])},
        "grid": {"active": np.ones((1, 5), bool), "z": np.zeros((3, 2, 6))},
        "constraints": {
            "segments": np.array([[[30.0, 0.0, 101.0], [30.0, 10.0, 101.0]]])
        },
    }
    # A deviated well has two visible controls averaging 0.15 and one hidden
    # control. The other visible well contributes 0.35 regardless of density.
    controls = np.array(
        [
            [1, 5, 5, 0, 0.1, 90],
            [1, 5, 5, 1, 0.2, 10],
            [1, 45, 5, 1, 0.4, 99],
            [2, 15, 5, 0, 0.35, 1],
            [3, 35, 5, 0, 0.3, 1],
        ],
        float,
    )
    outputs = {}
    for method in ("idw", "well_mean", "shrink_50"):
        config = parameters("properties", {"estimator": method})
        outputs[method] = estimate(ctx, config, controls, False)[0]
        np.testing.assert_equal(
            estimate(ctx, config, controls, True)[0],
            estimate(ctx, {"neighbors": 8}, controls, True)[0],
        )
    np.testing.assert_allclose(outputs["well_mean"][:, :, :3], 0.25)
    np.testing.assert_allclose(outputs["well_mean"][:, :, 3:], 0.35)
    np.testing.assert_allclose(
        outputs["shrink_50"], 0.5 * (outputs["idw"] + outputs["well_mean"])
    )
    assert parameters("properties", {}) == parameters(
        "properties", {"estimator": "idw"}
    )
    with pytest.raises(ValueError):
        parameters("properties", {"estimator": "unregistered"})


@pytest.mark.parametrize("method", ["idw", "well_mean", "shrink_50"])
def test_estimator_heldout_predictions_and_dispersion(tmp_path, method):
    poro, lith = observations()
    r = validate_controls(checkpoint(tmp_path, poro, lith, estimator=method))
    assert r["estimator"] == method
    truth = np.array([0.1, 0.2, 0.3, 0.4, 0.5, 0.6])
    nearest = np.array([0.3, 0.4, 0.1, 0.2, 0.3, 0.4])
    held_means = np.array([0.45, 0.45, 0.35, 0.35, 0.25, 0.25])
    target = {
        "idw": nearest,
        "well_mean": held_means,
        "shrink_50": (held_means + nearest) / 2,
    }[method]
    q = r["overall"]["poro"]
    assert q["mae_pp"] == pytest.approx(np.abs(target - truth).mean() * 100)
    assert q["observed_std_pp"] == pytest.approx(np.std(truth) * 100)
    assert q["predicted_std_pp"] == pytest.approx(np.std(target) * 100)
    assert q["spread_ratio"] == pytest.approx(np.std(target) / np.std(truth))
    for row in poro:
        row[4] = 0.15
    uniform = validate_controls(checkpoint(tmp_path, poro, lith, estimator=method))
    assert uniform["overall"]["poro"]["spread_ratio"] is None


@pytest.mark.parametrize("method", ["well_mean", "shrink_50"])
def test_trend_respects_same_k_fault_and_one_well_rules(tmp_path, method):
    poro, lith = observations()
    rows = [r for r in poro if r[3] == 0 or r[0] == 1000]
    result = validate_controls(
        checkpoint(tmp_path, rows, lith, zones=[1, 1], barriers=[30], estimator=method)
    )
    first, last = result["intervals"]
    assert first["poro"]["predicted"] == 2
    assert first["poro"]["mae_pp"] == pytest.approx(20)
    assert last["poro"]["status"] == "unsupported"
    assert last["lith"]["predicted"] == 0
    assert last["poro"]["observed_std_pp"] is None
    assert last["poro"]["predicted_std_pp"] is None
    assert last["poro"]["spread_ratio"] is None
    two = validate_controls(
        checkpoint(tmp_path, *observations((5.0, 15.0)), estimator=method)
    )
    assert two["overall"]["poro"]["predicted"] == 0


def _strict_context(segments=(), shape=(2, 1, 3)):
    nz, ny, nx = shape
    return {
        "surfaces": {"x": np.arange(nx + 1) * 10.0, "y": np.arange(ny + 1) * 10.0},
        "grid": {
            "active": np.ones((ny, nx), bool),
            "z": np.zeros((nz + 1, ny + 1, nx + 1)),
        },
        "constraints": {"segments": np.asarray(segments, float).reshape(-1, 2, 2)},
    }


def test_radius_excludes_other_layers_and_deduplicates_visible_wells():
    ctx = _strict_context()
    # The first cell is centered at (5,5). The last candidate at exactly five
    # meters counts. A deviated well contributes once, despite multiple samples.
    rows = np.array(
        [
            [0, 6, 5, 0, 0.10, 1],
            [0, 7, 5, 0, 0.90, 100],
            [1, 10, 5, 0, 0.36, 1],
            [2, 10.0001, 5, 0, 0.90, 3],
            [3, 5, 5, 1, 0.60, 2],
        ]
    )
    cfg = parameters(
        "properties", {"neighbors": 2, "same_k_radius_m": 5, "min_wells": 2}
    )
    poro, stats = estimate(ctx, cfg, rows, False)
    assert poro[0, 0, 0] == pytest.approx((0.10 + 0.36 / 25) / (1 + 1 / 25))
    assert np.isnan(poro[1]).all() and np.isnan(poro[0, 0, 2])
    assert stats["single_well_layers"] == [2]
    assert stats["unsupported"] == 4
    both = estimate(ctx, {**cfg, "estimator": "shrink_50"}, rows, False)[0]
    mean = estimate(ctx, {**cfg, "estimator": "well_mean"}, rows, False)[0]
    assert mean[0, 0, 0] == pytest.approx(0.23)
    assert both[0, 0, 0] == pytest.approx((poro[0, 0, 0] + 0.23) / 2)
    lith = rows.copy()
    lith[:, 4] = [6, 2, 3, 5, 1]
    cat = estimate(ctx, cfg, lith, True)[0]
    assert cat[0, 0, 0] == 6 and np.isnan(cat[1]).all()
    assert np.isnan(
        estimate(ctx, {**cfg, "neighbors": 3, "min_wells": 3}, rows, False)[0]
    ).all()


def test_radius_filters_faults_before_counting_or_truncating():
    ctx = _strict_context([[[5.5, 0], [5.5, 10]]])
    # Eleven closer candidates are hidden. Keep a farther, visible control of
    # the first well plus one point of a second independent well.
    rows = np.array(
        [[j, 6.0, 5, 0, 0.9, 1] for j in range(11)]
        + [[0, 3, 5, 0, 0.15, 1], [11, 1, 5, 0, 0.3, 1]]
    )
    cfg = parameters(
        "properties", {"neighbors": 2, "same_k_radius_m": 6, "min_wells": 2}
    )
    result, stats = estimate(ctx, cfg, rows, False)
    assert result[0, 0, 0] == pytest.approx(0.18)
    assert stats["blocked_pairs"] == 11
    assert np.isfinite(result).sum() == 1
    assert np.isnan(estimate(ctx, cfg, rows[:-1], False)[0]).all()


def test_radius_deterministic_ties_across_chunk_sizes_and_order():
    from plugins.bundle.petrel.geomodel.neighborhood import RayBudget

    ctx = _strict_context()
    # Equidistant distinct wells are resolved by well ID before truncation.
    rows = np.array(
        [
            [k, x, 5, 0, k * 0.1, 1]
            for k, x in ((3, 10), (1, 0), (5, 20), (2, 10), (6, 30))
        ]
    )
    cfg = parameters(
        "properties", {"neighbors": 2, "same_k_radius_m": 5, "min_wells": 2}
    )
    reference = estimate(ctx, cfg, rows, False)[0]
    assert reference[0, 0, 0] == pytest.approx(0.15)
    for batch in [3, 5, 8]:
        got = estimate(ctx, cfg, rows[::-1], False, RayBudget(batch=batch))[0]
        np.testing.assert_equal(reference, got)
    with pytest.raises(ValueError, match="工作量超限"):
        estimate(ctx, cfg, rows, False, RayBudget(batch=2))
    with pytest.raises(ValueError, match="工作量超限"):
        estimate(ctx, cfg, rows, False, RayBudget(remaining=399))


def test_radius_single_well_only_its_own_cells_and_no_detached_values():
    ctx = _strict_context()
    rows = np.array(
        [[5, 6, 5, 0, 0.1, 1], [5, 25, 5, 0, 0.3, 1], [1, 14, 5, 1, 0.2, 1]]
    )
    cfg = parameters("properties", {"same_k_radius_m": 100})
    grid, stats = estimate(ctx, cfg, rows, False)
    assert stats["single_well_layers"] == [1, 2]
    np.testing.assert_equal(grid[:, 0], [[0.1, np.nan, 0.3], [np.nan, 0.2, np.nan]])
    assert np.isnan(estimate(ctx, {**cfg, "min_wells": 2}, rows, False)[0]).all()
    ctx["grid"]["active"][0, 0] = False
    assert np.isnan(estimate(ctx, cfg, rows, False)[0][0, 0, 0])


@pytest.mark.parametrize("zones", [None, [1, 1]])
def test_radius_holdout_refits_controls_baseline_and_actnum(tmp_path, zones):
    poro, lith = observations((5.0, 15.0, 25.0, 35.0))
    # Every interior cell has two other wells within 10 m. Each end cell has
    # just one after leave-one-well-out. Another K never rescues it.
    path = checkpoint(
        tmp_path,
        poro,
        lith,
        zones=zones,
        neighbors=3,
        search={"same_k_radius_m": 10, "min_wells": 2},
    )
    result = validate_controls(path)
    assert (
        result["same_k_only"]
        and result["same_k_radius_m"] == 10
        and result["min_wells"] == 2
    )
    for key in ("poro", "lith"):
        item = result["overall"][key]
        assert (
            item["predicted_wells"] == 2
            and item["predicted"] == 4
            and item["unsupported"] == 4
        )
        assert item["coverage"] == 0.5
    assert result["overall"]["poro"]["mae_pp"] == pytest.approx(0, abs=1e-12)
    assert result["overall"]["poro"]["baseline_mae_pp"] == pytest.approx(40 / 3)


def test_search_thresholds_are_checked_during_planning_and_computation():
    from plugins.bundle.petrel.operations import prepare

    original = parameters("properties", {})
    assert "same_k_radius_m" not in original and "min_wells" not in original
    assert original == parameters("properties", {"same_k_radius_m": 0, "min_wells": 1})
    for opts in (
        {"same_k_radius_m": 0.5},
        {"min_wells": 2},
        {"same_k_radius_m": True},
        {"same_k_radius_m": 500, "min_wells": 4, "neighbors": 3},
        {"same_k_radius_m": 21000},
        {"same_k_radius_m": 300, "min_wells": 1.5},
    ):
        with pytest.raises(ValueError):
            parameters("properties", opts)
        info = prepare(
            "geology.properties", {"dataset": "geo-aabbccdd00112233", **opts}
        )
        assert not info["valid"] and info["errors"]
