"""Read-only, leave-one-well-out evaluation of upscaled control values."""

import itertools
import json
from pathlib import Path

import numpy as np

from . import digest, parameters
from .attributes import estimate, mode
from .neighborhood import RayBudget


def _read(directory):
    """Use completed property checkpoints only. No raw observations or well names."""
    meta = {}
    data = {}
    previous = None
    required = {
        "surfaces": ("x", "y"),
        "constraints": ("segments", "segment_offsets"),
        "grid": ("z", "active", "zone_active", "k_offsets"),
        "properties": ("poro_controls", "lith_controls", "actnum"),
    }
    optional = {"segment_offsets", "zone_active", "k_offsets"}
    for stage, keys in required.items():
        record = directory / f"{stage}.json"
        arrays = directory / f"{stage}.npz"
        if not record.is_file() or not arrays.is_file():
            raise ValueError(f"请先完成 {stage} 阶段。")
        info = json.loads(record.read_text(encoding="utf-8"))
        if (
            info.get("stage") != stage
            or info.get("sha256") != digest(arrays)
            or previous is not None
            and info.get("parent") != previous
        ):
            raise ValueError(f"{stage} 检查点与批次不一致，请重建后再验证。")
        previous = digest(record)
        meta[stage] = info
        with np.load(arrays, allow_pickle=False) as archive:
            if not (set(keys) - optional).issubset(archive.files):
                raise ValueError(f"{stage} 检查点缺少验证数据。")
            data[stage] = {key: archive[key] for key in keys if key in archive}
    return meta, data


def _cells(rows, x, y):
    """Reproduce the production assignment of the control centroid to a grid cell."""
    i = np.clip(np.searchsorted(x, rows[:, 1], side="right") - 1, 0, len(x) - 2)
    j = np.clip(np.searchsorted(y, rows[:, 2], side="right") - 1, 0, len(y) - 2)
    return rows[:, 3].astype(int), j, i


def _predict(ctx, config, train, test, categorical, budget):
    """Run the production estimator on only the columns containing held-out targets."""
    x, y = ctx["surfaces"]["x"], ctx["surfaces"]["y"]
    k, j, i = _cells(test, x, y)
    occupied = np.zeros_like(ctx["grid"]["active"])
    occupied[j, i] = True
    if np.any(occupied & ~ctx["grid"]["active"]):
        raise ValueError("控制点不在有效几何区域内。")
    part = dict(ctx, grid=dict(ctx["grid"], active=occupied))
    predictions, _ = estimate(part, config, train, categorical, budget)
    return predictions[k, j, i]


def _baseline(train, categorical):
    """Each independent training well contributes one mean or one modal code."""
    if not len(train):
        return np.nan
    reducer = mode if categorical else np.mean
    return reducer(
        [reducer(train[train[:, 0] == i, 4]) for i in np.unique(train[:, 0])]
    )


def _holdout(ctx, config, controls, budget):
    """Each row of the result stores well index, control, prediction, baseline, raw count."""
    scores = {
        key: np.full((len(values), 5), np.nan) for key, values in controls.items()
    }
    for key, values in controls.items():
        scores[key][:, [0, 1, 4]] = values[:, [0, 4, 5]]
    wells = np.union1d(controls["poro"][:, 0], controls["lith"][:, 0])
    for well in wells:
        test = {key: rows[:, 0] == well for key, rows in controls.items()}
        train = {key: rows[~test[key]] for key, rows in controls.items()}
        poro = controls["poro"][test["poro"]]
        lith = controls["lith"][test["lith"]]
        # ACTNUM is recomputed from training wells. Using the saved mask here
        # would leak participation of the held-out well into lithology coverage.
        query = np.concatenate((poro, lith))
        predicted = _predict(ctx, config, train["poro"], query, False, budget)
        if len(poro):
            scores["poro"][test["poro"], 2] = predicted[: len(poro)]
            scores["poro"][test["poro"], 3] = _baseline(train["poro"], False)
        support = np.isfinite(predicted[len(poro) :])
        if support.any():
            values = _predict(ctx, config, train["lith"], lith[support], True, budget)
            rows = np.flatnonzero(test["lith"])[support]
            scores["lith"][rows, 2] = values
            scores["lith"][rows, 3] = _baseline(train["lith"], True)
    return scores


def _metrics(key, rows):
    ids, actual, predict, baseline, counts = rows.T
    ok = np.isfinite(predict)
    n = int(ok.sum())
    total = len(rows)
    status = (
        "no_controls"
        if not total
        else "unsupported"
        if not n
        else "complete"
        if n == total
        else "partial"
    )
    result = {
        "status": status,
        "wells": len(np.unique(ids)),
        "predicted_wells": len(np.unique(ids[ok])),
        "samples": int(counts.sum()),
        "controls": total,
        "predicted": n,
        "unsupported": total - n,
        "coverage": n / total if total else None,
    }
    if key == "poro":
        error = (predict[ok] - actual[ok]) * 100
        observed_std = float(np.std(actual[ok]) * 100) if n else None
        predicted_std = float(np.std(predict[ok]) * 100) if n else None
        result.update(
            observed_std_pp=observed_std,
            predicted_std_pp=predicted_std,
            spread_ratio=predicted_std / observed_std
            if observed_std and np.ptp(actual[ok]) > 0
            else None,
            mae_pp=float(np.abs(error).mean()) if n else None,
            rmse_pp=float(np.sqrt(np.mean(error**2))) if n else None,
            bias_pp=float(error.mean()) if n else None,
            baseline_mae_pp=float(np.abs(baseline[ok] - actual[ok]).mean() * 100)
            if n
            else None,
        )
    else:
        result.update(
            accuracy=float(np.mean(actual[ok] == predict[ok])) if n else None,
            baseline_accuracy=float(np.mean(actual[ok] == baseline[ok])) if n else None,
        )
    return result


def _summary(scores, geometric, active):
    return {
        "geometric_cells": geometric,
        "active_cells": active,
        "grid_coverage": active / geometric if geometric else None,
        **{key: _metrics(key, np.concatenate(parts)) for key, parts in scores.items()},
    }


def validate_controls(directory: Path) -> dict:
    """Estimate control predictability in a fixed grid, excluding each entire well.

    The interval-specific fit is repeated separately for porosity and lithology.
    No files are created or modified. Coverage by controls and coverage by cells
    intentionally have different denominators.
    """
    meta, data = _read(Path(directory))
    config = parameters("properties", meta["properties"]["params"])
    g, c, a = data["grid"], data["constraints"], data["properties"]
    nz, ny, nx = a["actnum"].shape
    if g["z"].shape != (nz + 1, ny + 1, nx + 1) or g["active"].shape != (ny, nx):
        raise ValueError("网格与属性维度不一致。")
    split = "order" in meta["surfaces"]
    per_slice = split or bool(config.get("same_k_radius_m"))
    budget = RayBudget()
    order = meta["surfaces"].get("order", ("top", "base"))
    bounds = g.get("k_offsets", np.array([0, nz]))
    if split and not ("zone_active" in g and "segment_offsets" in c):
        raise ValueError("缺少分层掩码或分段断层。")
    if (
        len(bounds) != len(order)
        or bounds[0] != 0
        or bounds[-1] != nz
        or np.any(np.diff(bounds) <= 0)
    ):
        raise ValueError("层位与 K 层索引不匹配。")
    groups = []
    all_scores = {"poro": [], "lith": []}
    for key in all_scores:
        rows = a[key + "_controls"]
        if (
            rows.ndim != 2
            or rows.shape[1] != 6
            or not np.isfinite(rows).all()
            or np.any(
                (rows[:, 3] < 0)
                | (rows[:, 3] >= nz)
                | (rows[:, 3] != np.floor(rows[:, 3]))
            )
        ):
            raise ValueError("上尺度控制点格式无效。")
    for zone, (top, base) in enumerate(itertools.pairwise(order)):
        start, stop = map(int, bounds[zone : zone + 2])
        valid = g["zone_active"][zone] if split else g["active"]
        segments = c["segments"]
        if split:
            left, right = c["segment_offsets"][zone : zone + 2]
            segments = segments[left:right]
        local = {"poro": [], "lith": []}
        # Restricted or multi-interval searches fit each K independently,
        # including the simple control comparison. The default remains 3-D.
        partitions = (
            [(k, k + 1) for k in range(start, stop)] if per_slice else [(start, stop)]
        )
        for lo, hi in partitions:
            ctx = {
                "surfaces": data["surfaces"],
                "grid": {"active": valid, "z": g["z"][lo : hi + 1]},
                "constraints": {"segments": segments},
            }
            controls = {}
            for key in local:
                rows = a[key + "_controls"]
                subset = rows[(rows[:, 3] >= lo) & (rows[:, 3] < hi)]
                subset[:, 3] -= lo
                controls[key] = subset
            evaluated = _holdout(ctx, config, controls, budget)
            for key, rows in evaluated.items():
                local[key].append(rows)
                all_scores[key].append(rows)
        geometric = int(valid.sum()) * (stop - start)
        active = int(a["actnum"][start:stop].sum())
        groups.append(
            {
                "top": meta["surfaces"][top]["zone"],
                "base": meta["surfaces"][base]["zone"],
                "first_k": start + 1,
                "last_k": stop,
                **_summary(local, geometric, active),
            }
        )
    return {
        "method": "leave_one_well_out",
        "scope": "upscaled_controls",
        "neighbors": config["neighbors"],
        "estimator": config.get("estimator", "idw"),
        "same_k_only": per_slice,
        **(
            {key: config[key] for key in ("same_k_radius_m", "min_wells")}
            if config.get("same_k_radius_m")
            else {}
        ),
        "overall": _summary(
            all_scores,
            sum(item["geometric_cells"] for item in groups),
            int(a["actnum"].sum()),
        ),
        "intervals": groups,
        "notes": [
            "固定层面、断层和分层，按井整体留出。误差比较井格上尺度控制值与所在单元预测值，不能独立验证构造面或用作工程验收。",
            "coverage 按可预测控制点占比计算，grid_coverage 是原模型几何有效格中已赋属性的比例。无支持时不给误差，岩性受留井后孔隙度掩码限制。",
            "控制点等权，孔隙度单位为百分点，偏差为预测减实测。基线在相同可预测点上比较训练井均值的等权均值，岩性比较训练井众数的众数。",
            "离散度在同一批可预测点上按总体标准差计算。spread_ratio 为预测标准差除以控制值标准差，小于 1 表示预测波动较小。",
        ],
    }
