"""Local, same-layer well support for existing active cells. No model changes."""

from pathlib import Path

import numpy as np

from ..geo_preview import read_preview
from .geometry import mesh
from .neighborhood import RayBudget
from .validation import _read

# Cap the candidate lists (including a single dense query) before allocating
# any rays. Charge at least 50 units per ray even in a fault-free layer.
_RAY_BATCH = 65536
_WORK_LIMIT = 350_000_000
_TOO_LARGE = "井控核验工作量超限，请缩小核验半径或分区建模。"


def _layout(meta, data):
    s, g, c, a = (
        data[key] for key in ("surfaces", "grid", "constraints", "properties")
    )
    active = a["actnum"]
    if active.ndim != 3 or active.dtype.kind != "b":
        raise ValueError("ACTNUM 必须是三维活动格掩码。")
    nz, ny, nx = active.shape
    x, y = s["x"], s["y"]
    if (
        not 1 <= nz <= 32
        or not 1 <= nx <= 200
        or not 1 <= ny <= 200
        or x.shape != (nx + 1,)
        or y.shape != (ny + 1,)
        or not all(
            np.isfinite(axis).all() and (axis[1:] > axis[:-1]).all() for axis in (x, y)
        )
        or g["active"].shape != (ny, nx)
        or g["active"].dtype.kind != "b"
        or (active & ~g["active"]).any()
        or g["z"].shape != (nz + 1, ny + 1, nx + 1)
    ):
        raise ValueError("网格、坐标轴与属性尺寸或活动范围不一致。")
    segments = c["segments"]
    if (
        segments.ndim != 3
        or segments.shape[1:] != (2, 3)
        or not np.isfinite(segments).all()
    ):
        raise ValueError("分层断层线段格式无效。")
    split = "order" in meta["surfaces"]
    if (
        split != ("k_offsets" in g)
        or split != ("segment_offsets" in c)
        or split != ("zone_active" in g)
    ):
        raise ValueError("分层数据与断层索引不完整。")
    bounds = g.get("k_offsets", np.array([0, nz]))
    offsets = c.get("segment_offsets", np.array([0, len(segments)]))
    n = len(meta["surfaces"].get("order", ("top", "base")))
    if (
        not 2 <= n <= 7
        or bounds.shape != (n,)
        or offsets.shape != (n,)
        or bounds.dtype.kind not in "iu"
        or offsets.dtype.kind not in "iu"
        or bounds[0] != 0
        or bounds[-1] != nz
        or np.any(bounds[1:] <= bounds[:-1])
        or offsets[0] != 0
        or offsets[-1] != len(segments)
        or np.any(offsets[1:] < offsets[:-1])
    ):
        raise ValueError("K 层与分段断层索引不匹配。")
    zones = g.get("zone_active", g["active"][None])
    if zones.shape != (n - 1, ny, nx) or zones.dtype.kind != "b":
        raise ValueError("分层掩码格式无效。")
    barriers = []
    for zone, valid in enumerate(zones):
        lo, hi = map(int, bounds[zone : zone + 2])
        start, stop = map(int, offsets[zone : zone + 2])
        if (active[lo:hi] & ~valid).any():
            raise ValueError("活动单元超出本层有效掩码。")
        if stop - start > 4096:
            raise ValueError("单层断层线段过多，请分区核验。")
        barriers.extend([segments[start:stop]] * (hi - lo))
    for key in ("poro_controls", "lith_controls"):
        rows = a[key]
        if (
            rows.ndim != 2
            or rows.shape[1] != 6
            or len(rows) > 500_000
            or not np.isfinite(rows).all()
            or (rows[:, 0] < 0).any()
            or (rows[:, 0] != np.floor(rows[:, 0])).any()
            or (rows[:, 3] < 0).any()
            or (rows[:, 3] >= nz).any()
            or (rows[:, 3] != np.floor(rows[:, 3])).any()
        ):
            raise ValueError("上尺度井控点格式无效或数量超限。")
    return mesh((x[1:] + x[:-1]) / 2, (y[1:] + y[:-1]) / 2), barriers


def _counts(xy, rows, segments, radius, budget):
    """Count distinct visible well IDs. Any one visible control of a well suffices."""
    wells, inverse = np.unique(rows[:, 0], return_inverse=True)
    inverse = inverse.reshape(-1)
    result = np.zeros(len(xy), dtype=np.int32)
    if not len(wells) or not len(xy):
        return len(wells), result, budget
    work = RayBudget(budget, _RAY_BATCH, _TOO_LARGE)
    for cells, targets, _ in work.visible_pairs(xy, rows, segments, radius):
        # No cell spans two chunks. Count any distinct visible well once.
        if len(cells):
            codes = np.unique(cells * len(wells) + inverse[targets])
            occupied, counts = np.unique(codes // len(wells), return_counts=True)
            result[occupied] = counts
    return len(wells), result, work.remaining


def _axes(directory):
    # The preview may reduce its sampling budget to fit the encoded byte cap.
    # Reuse its final indices instead of inferring them from the grid size.
    if not (directory / "wells.npz").is_file():
        return None
    try:
        preview = read_preview(directory)
    except ValueError:
        return None
    return {key: preview[key] for key in ("i", "j")}


def evaluate_support(directory: Path, radius: float = 1500) -> dict:
    """Screen active cell centers against visible controls in the same K slice.

    This is independent of interpolation weights and neighbor truncation. Bins
    represent 0, 1, 2 and >=3 distinct wells. Optional map arrays are flattened
    [K,J,I] counts on the preview's one-based axes. Inactive cells are null.
    """
    if (
        isinstance(radius, bool)
        or not isinstance(radius, (float, int))
        or not 1 <= radius <= 20_000
    ):
        raise ValueError("核验半径应为 1 至 20000 米的有限数值。")
    directory = Path(directory)
    meta, data = _read(directory)
    centers, barriers = _layout(meta, data)
    props = data["properties"]
    active = props["actnum"]
    keys = ("poro", "lith")
    totals = {key: np.zeros(4, dtype=np.int64) for key in keys}
    layers = []
    budget = _WORK_LIMIT
    sampled = _axes(directory)
    if sampled is not None:
        samples = np.ix_(np.array(sampled["j"]) - 1, np.array(sampled["i"]) - 1)
        sampled.update({key: [] for key in keys})
    for k, mask in enumerate(active):
        xy = centers[mask]
        layer = {"k": k + 1, "active_cells": len(xy)}
        both = np.ones(len(xy), dtype=bool)
        for key in keys:
            rows = props[key + "_controls"]
            controls = rows[rows[:, 3] == k]
            wells, values, budget = _counts(xy, controls, barriers[k], radius, budget)
            bins = np.bincount(np.minimum(values, 3), minlength=4)
            both &= values >= 3
            totals[key] += bins
            layer[key + "_wells"] = wells
            layer[key] = bins.tolist()
            if sampled is not None:
                counts = np.full(mask.shape, None, dtype=object)
                counts[mask] = values
                sampled[key].extend(counts[samples].ravel().tolist())
        layer["both_ge3"] = int(both.sum())
        layers.append(layer)
    result = {
        "radius_m": float(radius),
        "active_cells": int(active.sum()),
        "layers": layers,
        **{key: totals[key].tolist() for key in keys},
        "both_ge3": sum(row["both_ge3"] for row in layers),
        "notes": [
            "仅统计活动格。按格心水平距离筛选同 K 层控制点，含半径边界。与本砂组断层线段相交的连线按插值规则排除，同井任一控制点可见即计一井。",
            "孔隙度与岩性分别统计 0、1、2、至少 3 口井的格数，双达标格两项各至少 3 井，井集可以不同。分层井数为该层全部控制井去重数。",
            "这是局部井控诊断，独立于实际插值邻点和权重。单砂组插值可使用其他 K 层控制点。井数不能保证几何包围、属性精度或工程可用性，核验不会改变活动范围。",
        ],
    }
    if sampled is not None:
        result["map"] = sampled
    return result
