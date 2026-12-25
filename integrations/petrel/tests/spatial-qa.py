"""Spatially grouped holdouts of upscaled GeoModel controls for a saved run.

Read-only. The fitted structural and fault interpretations are kept fixed.
All wells with a head in a held square leave together, across all K, properties
and intervals. Optionally remove other wells whose control footprints intersect
a buffer around held controls. Compare on matched prediction supports.
"""

import argparse
import itertools
import json
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from plugins.bundle.petrel.geomodel import digest, parameters
from plugins.bundle.petrel.geomodel.neighborhood import RayBudget
from plugins.bundle.petrel.geomodel.validation import (
    _baseline,
    _metrics,
    _predict,
    _read,
    validate_controls,
)

FIELDS = ("poro", "lith")


def blocks(controls, heads, side, shift, buffer):
    all_rows = np.concatenate([controls[name] for name in FIELDS])
    if not len(all_rows) or not np.isfinite(all_rows).all():
        raise ValueError("Missing or invalid control locations.")
    owners = all_rows[:, 0].astype(np.int64)
    if not np.all((owners == all_rows[:, 0]) & (owners >= 0) & (owners < len(heads))):
        raise ValueError("Invalid well references")
    wells = np.unique(owners)
    xy = heads[wells]
    if not np.isfinite(xy).all():
        raise ValueError("Missing or invalid well heads")
    if side == 0:
        # Cross-check against the workbench's one-well-at-a-time calculation.
        groups = np.arange(len(wells))
    else:
        tiles = np.floor(xy / side - np.array(shift))
        groups = np.unique(tiles, axis=0, return_inverse=True)[1].reshape(-1)
    result = []
    for group in np.unique(groups):
        test = wells[groups == group]
        banned = test
        if buffer:
            near = cKDTree(all_rows[np.isin(owners, test), 1:3])
            dist = near.query(all_rows[:, 1:3], k=1)[0]
            banned = np.unique(owners[dist <= buffer])
            if not np.isin(test, banned).all():
                raise ValueError("A buffer cannot restore a test well to training.")
            if np.any(dist[~np.isin(owners, banned)] <= buffer):
                raise ValueError("Training controls inside the held-out buffer.")
        result.append((test, banned))
    np.testing.assert_array_equal(
        np.sort(np.concatenate([t for t, _ in result])), wells
    )
    return result


def partitions(meta, arrays, values):
    grid, faults = arrays["grid"], arrays["constraints"]
    total_k = grid["z"].shape[0] - 1
    bounds = grid.get("k_offsets", [0, total_k])
    restricted = "order" in meta["surfaces"] or values.get("same_k_radius_m", 0) > 0
    for zone, (first, end) in enumerate(itertools.pairwise(bounds)):
        segments = faults["segments"]
        mask = grid["active"]
        if "order" in meta["surfaces"]:
            lo, hi = faults["segment_offsets"][zone : zone + 2]
            segments = segments[lo:hi]
            mask = grid["zone_active"][zone]
        for k in range(first, end if restricted else first + 1):
            beyond = k + 1 if restricted else end
            yield (
                k,
                beyond,
                {
                    "surfaces": arrays["surfaces"],
                    "constraints": {"segments": segments},
                    "grid": {"active": mask, "z": grid["z"][k : beyond + 1]},
                },
            )


def grouped_score(meta, data, values, controls, folds):
    budget = RayBudget()
    scores = {key: np.full((len(data0), 5), np.nan) for key, data0 in controls.items()}
    hits = {key: np.zeros(len(controls[key]), dtype=int) for key in FIELDS}
    for key in FIELDS:
        scores[key][:, [0, 1, 4]] = controls[key][:, [0, 4, 5]]
    for start, end, ctx in partitions(meta, data, values):
        ix, local = {}, {}
        for key, raw in controls.items():
            ix[key] = np.flatnonzero((raw[:, 3] >= start) & (raw[:, 3] < end))
            local[key] = raw[ix[key]]
            local[key][:, 3] -= start
        for test, exclude in folds:
            index, held, train = {}, {}, {}
            for key in FIELDS:
                rows = local[key]
                test_points = np.isin(rows[:, 0], test)
                index[key] = ix[key][test_points]
                held[key] = rows[test_points]
                train[key] = rows[~np.isin(rows[:, 0], exclude)]
                if np.isin(train[key][:, 0], test).any():
                    raise ValueError("Leakage of test wells.")
                hits[key][index[key]] += 1
            query = np.concatenate([held[key] for key in FIELDS])
            if not len(query):
                continue
            poro = _predict(ctx, values, train["poro"], query, False, budget)
            n = len(index["poro"])
            scores["poro"][index["poro"], 2] = poro[:n]
            scores["poro"][index["poro"], 3] = _baseline(train["poro"], False)
            # Rebuild the prediction mask from training wells only.
            ok = np.isfinite(poro[n:])
            if ok.any():
                inds = index["lith"][ok]
                pred = _predict(
                    ctx, values, train["lith"], held["lith"][ok], True, budget
                )
                scores["lith"][inds, 2] = pred
                scores["lith"][inds, 3] = _baseline(train["lith"], True)
    for key in FIELDS:
        if np.any(hits[key] != 1):
            raise ValueError("Missed or repeated control in " + key)
    return scores


def metrics(key, table):
    result = _metrics(key, table)
    finite = np.isfinite(table[:, 2])
    comparable = table[finite]
    if not len(comparable):
        return result
    if not np.isfinite(comparable[:, 3]).all():
        raise ValueError("Missing matched control comparison.")
    actual = comparable[:, 1:2]
    estimates = comparable[:, 2:4]
    stat = np.abs(estimates - actual) * 100 if key == "poro" else (estimates == actual)
    by_well = np.array(
        [
            stat[comparable[:, 0] == well].mean(axis=0)
            for well in np.unique(comparable[:, 0])
        ]
    )
    result["equal_well_metric"] = "mae_pp" if key == "poro" else "accuracy"
    result["equal_well_value"], result["equal_well_baseline"] = by_well.mean(
        axis=0
    ).tolist()
    return result


def analyze(batch):
    record = json.loads((batch / "run.json").read_text("utf-8"))
    for key in (
        "wells.npz",
        "surfaces.json",
        "constraints.json",
        "grid.json",
        "properties.json",
    ):
        if digest(batch / key) != record["hashes"][key]:
            raise ValueError("Mismatched run hash " + key)
    with np.load(batch / "wells.npz", allow_pickle=False) as source:
        heads = source["loc"][:, :2]
    meta, data = _read(batch)
    controls = {k: data["properties"][k + "_controls"] for k in FIELDS}
    config = parameters("properties", meta["properties"]["params"])
    anchor = validate_controls(batch)["overall"]
    details = []
    single = None
    # The four origins measure dependence on a fixed tile boundary. These
    # are repeated views of the same observations, not independent samples.
    scenarios = [(0, (0, 0), 0)]
    for size, radius in ((1000, 0), (2000, 0), (1000, 500)):
        scenarios.extend(
            (size, s, radius) for s in itertools.product((0, 0.5), repeat=2)
        )
    for side, shift, radius in scenarios:
        groups = blocks(controls, heads, side, shift, radius)
        results = grouped_score(meta, data, config, controls, groups)
        if side == 0:
            single = results
        comparison = {}
        for key in FIELDS:
            scores = results[key]
            summary = metrics(key, scores)
            if not side:
                for name, value in anchor[key].items():
                    if isinstance(value, (int, float)):
                        np.testing.assert_allclose(
                            summary[name],
                            value,
                            atol=1e-11,
                            rtol=1e-12,
                            err_msg=key + "/" + name,
                        )
                    elif summary[name] != value:
                        raise ValueError("Different coverage on single-well reference")
            both = np.isfinite(single[key][:, 2]) & np.isfinite(scores[:, 2])
            which = "mae_pp" if key == "poro" else "accuracy"
            summary["jointly_predicted"] = int(both.sum())
            summary["single_on_same_rows"] = _metrics(key, single[key][both])[which]
            summary["spatial_on_same_rows"] = _metrics(key, scores[both])[which]
            comparison[key] = summary
        details.append(
            {
                "block_size_m": side,
                "offset_fraction": shift,
                "exclusion_buffer_m": radius,
                "folds": len(groups),
                "max_held_wells": max(len(g) for g, _ in groups),
                "max_additional_wells_removed": max(len(b) - len(g) for g, b in groups),
                **comparison,
            }
        )
    return {
        "run_id": record["run_id"],
        "reference_sha256": digest(batch / "run.json"),
        "sensitivity": "spatially grouped whole-well exclusion with fixed structure",
        "blocking_basis": "metric head XY, square lattice referenced to zero",
        "buffer_basis": "XY centroids, either property, all K; omit entire nearby well",
        "n_holdout_comparisons": len(scenarios),
        "single_well_matches_workbench": True,
        "scenarios": details,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--batch", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    options = parser.parse_args()
    directory = options.batch.resolve(strict=True)
    out = options.output.resolve()
    if out.exists() or out.is_relative_to(directory):
        raise ValueError("Use a new report outside the model folder.")
    report = analyze(directory)
    with out.open("x", encoding="utf-8") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2, allow_nan=False)
    for item in report["scenarios"]:
        p, l = item["poro"], item["lith"]
        print(
            item["block_size_m"],
            tuple(item["offset_fraction"]),
            item["exclusion_buffer_m"],
            p["predicted"],
            p["mae_pp"],
            p["baseline_mae_pp"],
            l["predicted"],
            l["accuracy"],
        )
