"""Visible same-K controls for comparable diagnostics and restricted estimation."""

from itertools import chain

import numpy as np
from scipy.spatial import cKDTree


def cross(a, b):
    return a[..., 0] * b[..., 1] - a[..., 1] * b[..., 0]


def blocked(xy, targets, segments):
    """Reject a neighbor only when its finite connection crosses a mapped trace."""
    hit = np.zeros(len(xy), bool)
    lo = np.minimum(xy, targets)
    hi = np.maximum(xy, targets)
    for a, b in segments[:, :, :2]:
        left = np.minimum(a, b)
        right = np.maximum(a, b)
        ix = np.flatnonzero(
            ~hit
            & (hi[:, 0] >= left[0])
            & (lo[:, 0] <= right[0])
            & (hi[:, 1] >= left[1])
            & (lo[:, 1] <= right[1])
        )
        start = xy[ix]
        stop = targets[ix]
        along = stop - start
        hit[ix] = (cross(b - a, start - a) * cross(b - a, stop - a) < 0) & (
            cross(along, a - start) * cross(along, b - start) < 0
        )
    return hit


class RayBudget:
    """Cap both peak memory and total work across layers and properties."""

    def __init__(self, remaining=350_000_000, batch=65_536, message=None):
        self.remaining = remaining
        self.batch = batch
        self.message = message or "同层搜索工作量超限，请缩小搜索半径或分区建模。"

    def visible_pairs(self, xy, rows, segments, radius):
        """Yield global cell index, row index and veto count per bounded chunk.

        Check every eligible ray before neighbor selection. Different controls
        on one deviated well can lie on opposite sides of a mapped trace.
        """
        if not len(xy) or not len(rows):
            return
        tree = cKDTree(rows[:, 1:3])
        sizes = tree.query_ball_point(xy, radius, return_length=True)
        self.remaining -= int(sizes.sum()) * max(50, len(segments))
        if self.remaining < 0 or sizes.max() > self.batch:
            raise ValueError(self.message)
        ends = np.cumsum(sizes)
        start = 0
        while start < len(xy):
            prior = int(ends[start - 1]) if start else 0
            stop = int(np.searchsorted(ends, prior + self.batch, side="right"))
            matches = tree.query_ball_point(xy[start:stop], radius, return_sorted=False)
            ix = np.repeat(np.arange(start, stop, dtype=np.int64), sizes[start:stop])
            if len(ix):
                targets = np.fromiter(
                    chain.from_iterable(matches), dtype=np.intp, count=len(ix)
                )
                veto = blocked(xy[ix], rows[targets, 1:3], segments)
                visible = ~veto
                yield ix[visible], targets[visible], int(veto.sum())
            start = stop


def _representatives(xy, controls, sites, candidates, neighbors):
    """One nearest visible control per well and then at most N distinct wells."""
    offsets = xy[sites] - controls[candidates, 1:3]
    d2 = (offsets**2).sum(axis=1)
    wells = controls[candidates, 0]
    # Stable ties make the same workflow reproducible across KD-tree versions.
    order = np.lexsort((candidates, d2, wells, sites))
    new_well = (np.diff(sites[order]) != 0) | (np.diff(wells[order]) != 0)
    keep = order[np.r_[True, new_well]]
    order = keep[np.lexsort((wells[keep], d2[keep], sites[keep]))]
    idx = np.arange(len(order))
    start = np.r_[True, np.diff(sites[order]) != 0]
    rank = idx - np.maximum.accumulate(np.where(start, idx, 0))
    chosen = order[rank < neighbors]
    return sites[chosen], d2[chosen], controls[candidates[chosen], 4]


def _combine(output, sites, d2, values, cfg, categorical):
    first = np.r_[0, np.flatnonzero(np.diff(sites)) + 1]
    counts = np.diff(np.r_[first, len(sites)])
    enough = counts >= cfg.get("min_wells", 1)
    if not enough.any():
        return
    if categorical:
        estimate = values[first]
    else:
        method = cfg.get("estimator", "idw")
        weights = 1 / np.maximum(d2, 1e-16)
        estimate = np.add.reduceat(weights * values, first) / np.add.reduceat(
            weights, first
        )
        if method != "idw":
            mean = np.add.reduceat(values, first) / counts
            estimate = mean if method == "well_mean" else (estimate + mean) / 2
    output[sites[first[enough]]] = estimate[enough]


def estimate_local(ctx, cfg, controls, categorical, xy, result, budget):
    """Optional property search in horizontal meters, never borrowing another K.

    Both attributes are independently screened. Unsupported porosity deactivates
    the cell, while missing lithology remains unknown. An entire layer with a
    single training well cannot be extrapolated beyond its penetrations.
    """
    grid, surfaces = ctx["grid"], ctx["surfaces"]
    active = grid["active"]
    segments = ctx["constraints"]["segments"]
    radius = cfg["same_k_radius_m"]
    rejected = 0
    budget = budget or RayBudget()
    restricted_layers = []
    for k, output in enumerate(result):
        rows = controls[controls[:, 3] == k]
        n = len(np.unique(rows[:, 0]))
        if not n:
            continue
        if n == 1:
            restricted_layers.append(k + 1)
        if n < cfg.get("min_wells", 1):
            continue
        values = np.full(len(xy), np.nan)
        for sites, targets, veto in budget.visible_pairs(xy, rows, segments, radius):
            rejected += veto
            if not len(sites):
                continue
            selected = _representatives(xy, rows, sites, targets, cfg["neighbors"])
            _combine(values, *selected, cfg, categorical)
        if n == 1:
            x, y = surfaces["x"], surfaces["y"]
            i = np.searchsorted(x, rows[:, 1], side="right").clip(1, len(x) - 1) - 1
            j = np.searchsorted(y, rows[:, 2], side="right").clip(1, len(y) - 1) - 1
            penetrated = np.zeros_like(active, dtype=bool)
            penetrated[j, i] = True
            values[~penetrated[active]] = np.nan
        output[active] = values
    result_stats = {
        "blocked_pairs": rejected,
        "unsupported": int(active.sum() * len(result) - np.isfinite(result).sum()),
    }
    if restricted_layers:
        result_stats["single_well_layers"] = restricted_layers
        if len(result) == 1:
            result_stats["only_well_cells"] = True
    return result, result_stats
