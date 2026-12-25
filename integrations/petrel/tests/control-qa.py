"""Compare internal picks and an independent Petrel point-well export.

No Petrel session and no writes to model or data folders. This check needs a
single-interval batch, internally normalized to metres with TVDSS downwards.
The external point table must explicitly describe metre units and X Y Z MD Well.
"""

import hashlib
import json
import shlex
from argparse import ArgumentParser
from pathlib import Path

import numpy as np
from scipy.interpolate import RegularGridInterpolator
from scipy.spatial.distance import cdist


def checksum(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def verified(batch, name, manifest):
    path = batch / name
    if checksum(path) != manifest["hashes"][name]:
        raise ValueError("Mismatched checkpoint " + name)
    if path.suffix == ".json":
        return json.loads(path.read_bytes())
    with np.load(path, allow_pickle=False) as handle:
        return dict(handle)


def marker_holdout(logs, surfaces, heads, name):
    values = logs["markers"][logs["zones"] == name]
    if len(values) < 3 or len(np.unique(values[:, 0])) != len(values):
        raise ValueError("Need at least three separate wells with one pick each.")
    xy = values[:, 2:4]
    x, y = surfaces["x"], surfaces["y"]

    def interp(key):
        read = RegularGridInterpolator((y, x), surfaces[key], bounds_error=False)
        return read(xy[:, ::-1])

    top, base = interp("top"), interp("base")
    ok = (
        np.isfinite(top)
        & np.isfinite(base)
        & (base - top > 0)
        & (interp("top_support") >= 1 - 1e-10)
        & (interp("base_support") >= 1 - 1e-10)
    )
    height = base - top
    inside = ok & (top < values[:, 4]) & (values[:, 4] < base)
    if inside.sum() < 3:
        raise ValueError("Too few internal picks")
    ratio = (values[inside, 4] - top[inside]) / height[inside]
    depth = height[inside]
    heads = heads[values[inside, 0].astype(int), :2]
    matrix = cdist(xy[inside], xy[inside])
    samples = []
    for side in (0, 1000, 2000):
        if side:
            blocks = np.unique(np.floor(heads / side), axis=0, return_inverse=True)[
                1
            ].reshape(-1)
        else:
            blocks = np.arange(len(depth))
        if len(np.unique(blocks)) < 2:
            continue
        distances = np.where(blocks[:, None] == blocks[None, :], np.inf, matrix)
        nearest = np.argsort(distances, axis=1, kind="stable")[:, :8]
        weights = (
            1.0 / np.maximum(0.01, np.take_along_axis(distances, nearest, axis=1)) ** 2
        )
        if (weights.sum(axis=1) <= 0).any():
            raise ValueError("Missing training wells.")
        pred = (weights * ratio[nearest]).sum(axis=1) / weights.sum(axis=1)
        residual = (pred - ratio) * depth
        samples.append(
            {
                "wellhead_block_m": side,
                "folds": len(np.unique(blocks)),
                "max_fold_size": int(np.max(np.bincount(blocks))),
                "idw_8_mae_m": float(np.mean(abs(residual))),
                "idw_8_p90_m": float(np.quantile(abs(residual), 0.9)),
                "midpoint_mae_m": float(np.mean(abs(0.5 - ratio) * depth)),
                "midpoint_p90_m": float(np.quantile(abs(0.5 - ratio) * depth, 0.9)),
            }
        )
    return {
        "marker": name,
        "picks": len(values),
        "supported_depths": int(ok.sum()),
        "inside": int(inside.sum()),
        "relative_position_percentiles": {
            str(q): float(np.percentile(ratio, q)) for q in (0, 10, 50, 90, 100)
        },
        "method": "fixed bilinear surfaces at pick; no fault adjustment; normalized depth fraction",
        "holdouts": samples,
    }


def point_check(source, prefix, wells, tracks):
    lines = source.read_text(encoding="utf-8-sig").splitlines()
    pos = lines.index("BEGIN HEADER")
    end = lines.index("END HEADER")
    if (
        lines[pos + 1 : pos + 6] != ["X", "Y", "Z", "MD", "Well"]
        or "# Unit in X and Y direction: m" not in lines[:pos]
        or "# Unit in depth: m" not in lines[:pos]
    ):
        raise ValueError("Expected Petrel point-well columns and metric units")
    groups = {}
    for line in lines[end + 1 :]:
        if not line.strip():
            continue
        x, y, z, md, name, *_ = shlex.split(line)
        groups.setdefault(name.upper(), []).append(
            (float(md), float(x) - prefix, float(y), -float(z))
        )
    names = list(wells["names"])
    ids = list(tracks["ids"])
    summary = []
    for name, points in sorted(groups.items()):
        item = {"well": name, "points": len(points)}
        summary.append(item)
        if name not in names or names.index(name) not in ids:
            item["unmatched"] = True
            continue
        idx = ids.index(names.index(name))
        lo, hi = tracks["bounds"][idx : idx + 2]
        path = tracks["track"][lo:hi]
        table = np.array(points)
        valid = (table[:, 0] >= path[0, 0]) & (table[:, 0] <= path[-1, 0])
        item.update(in_range=int(valid.sum()), outside_md=int((~valid).sum()))
        if not valid.any():
            continue
        query = table[valid]
        predicted = np.column_stack(
            [np.interp(query[:, 0], path[:, 0], v) for v in path[:, 1:].T]
        )
        delta = query[:, 1:] - predicted
        item.update(
            unique_md=len(np.unique(query[:, 0])),
            horizontal_error_m=np.percentile(
                np.linalg.norm(delta[:, :2], axis=1), [50, 95, 100]
            ).tolist(),
            tvdss_absolute_error_m=np.percentile(
                abs(delta[:, 2]), [50, 95, 100]
            ).tolist(),
            mean_delta_xyz_m=delta.mean(axis=0).tolist(),
        )
    return {
        "point_file_sha256": checksum(source),
        "assumed_frame": "point X minus prefix, Y unchanged, -Z vs TVDSS; MD in range only",
        "error_percentiles": [50, 95, 100],
        "points": sum(r["points"] for r in summary),
        "outside_md": sum(r.get("outside_md", 0) for r in summary),
        "wells": summary,
    }


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--batch", type=Path, required=True)
    parser.add_argument("--points", type=Path, required=True)
    parser.add_argument("--marker", required=True)
    parser.add_argument("--output", type=Path, required=True)
    opts = parser.parse_args()
    folder = opts.batch.resolve(strict=True)
    source = opts.points.resolve(strict=True)
    out = opts.output.resolve()
    if out.exists() or out.is_relative_to(folder) or out.is_relative_to(source.parent):
        raise ValueError("Choose a new output outside the inputs.")
    record = json.loads((folder / "run.json").read_bytes())
    if record["params"]["surfaces"].get("honor_intermediate"):
        raise ValueError("Choose a single interval.")
    heads = verified(folder, "wells.npz", record)
    subsurface = marker_holdout(
        verified(folder, "logs.npz", record),
        verified(folder, "surfaces.npz", record),
        heads["loc"],
        opts.marker,
    )
    points = point_check(
        source,
        record["params"]["wells"]["x_prefix"],
        heads,
        verified(folder, "trajectories.npz", record),
    )
    result = {
        "run_id": record["run_id"],
        "reference_sha256": checksum(folder / "run.json"),
        "internal_pick": subsurface,
        "external_points": points,
    }
    with out.open("x", encoding="utf8") as handle:
        json.dump(result, handle, ensure_ascii=False, allow_nan=False, indent=2)
    print("internal", subsurface["inside"], subsurface["picks"])
    print("external", points["points"], "outside", points["outside_md"])
    for well in points["wells"]:
        print(
            well["well"],
            well.get("in_range", 0),
            np.round(well.get("horizontal_error_m", []), 2),
            np.round(well.get("tvdss_absolute_error_m", []), 2),
        )
