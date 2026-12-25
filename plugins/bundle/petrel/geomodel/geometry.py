"""Depth-only structure, finite fault intersections and proportional layering."""

import itertools
import re

import numpy as np
from scipy.spatial import cKDTree

from .observations import depth_header, fields, folder, normalize_x, open_text


def mesh(x, y):
    return np.stack(np.meshgrid(x, y), axis=-1)


def cell_centers(a):
    return (a[..., 1:, 1:] + a[..., 1:, :-1] + a[..., :-1, 1:] + a[..., :-1, :-1]) / 4


def bilinear(x, y, z, xy):
    """Sample a regular [j,i] array without extrapolation."""
    u = (xy[:, 0] - x[0]) / (x[-1] - x[0]) * (len(x) - 1)
    v = (xy[:, 1] - y[0]) / (y[-1] - y[0]) * (len(y) - 1)
    i = np.clip(np.floor(u).astype(int), 0, len(x) - 2)
    j = np.clip(np.floor(v).astype(int), 0, len(y) - 2)
    a, b = u - i, v - j
    d = (1 - b) * ((1 - a) * z[j, i] + a * z[j, i + 1]) + b * (
        (1 - a) * z[j + 1, i] + a * z[j + 1, i + 1]
    )
    d[(a < 0) | (a > 1) | (b < 0) | (b > 1)] = np.nan
    return d


def depth_points(root, zone, prefix, mapped=None):
    group = zone.split("-")[0]
    # Named Dn-DEP / DEP-Dn and explicit depth column are both required.
    paths = (
        [root / mapped["file"]]
        if mapped
        else [
            f
            for f in root.iterdir()
            if f.is_file()
            and f.suffix.lower() in (".dat", ".csv", ".txt", ".tsv")
            and re.match(
                rf"^(?:{group}[-_.]dep(?:th)?|dep(?:th)?[-_.]{group})(?:[-_.]|$)",
                f.name.lower(),
            )
        ]
    )
    if len(paths) != 1:
        raise ValueError(
            f"{zone} 需要唯一的 {group}-dep 或 dep-{group} 深度散点 .dat。"
        )
    f = paths[0]
    with open_text(f) as stream:
        raw = stream.readline(4096)
        head = depth_header(f, raw)
        values = np.loadtxt(
            stream,
            ndmin=2,
            usecols=tuple(range(len(head) - 3, len(head))),
            delimiter="," if "," in raw else None,
        )
    good = np.isfinite(values).all(1) & (values[:, 2] > 0) & (values[:, 2] < 1e5)
    data = values[good]
    if len(data) < 4:
        raise ValueError(f"{f.name} 有效深度点不足。")
    data[:, 0] = normalize_x(data[:, 0], prefix)
    unique, first = np.unique(data[:, :2], axis=0, return_index=True)
    if len(unique) < len(data):
        if len(np.unique(data, axis=0)) != len(unique):
            raise ValueError(f"{f.name} 同一位置有多个深度，请检查是否为断层多值点。")
        data = data[first]
    tree = cKDTree(data[:, :2])
    spacing = float(
        np.median(tree.query(data[:: max(1, len(data) // 1000), :2], k=2)[0][:, 1])
    )
    return (data, tree, spacing), {
        "source": f.name,
        "depth_points": len(data),
        "rejected": int((~good).sum()),
        "duplicates": int(good.sum() - len(data)),
    }


def idw(distance, values):
    weights = 1 / np.maximum(distance, 1e-8) ** 2
    den = weights.sum(axis=1)
    return np.divide(
        (weights * values).sum(axis=1),
        den,
        out=np.full(len(den), np.nan),
        where=den > 0,
    )


def correction(nodes, xy, residual, radius):
    if not len(xy) or not radius:
        return np.zeros(len(nodes))
    d, j = cKDTree(xy).query(nodes, k=list(range(1, min(8, len(xy)) + 1)))
    taper = np.clip(1 - d[:, 0] / radius, 0, 1)
    local = idw(np.where(d <= radius, d, np.inf), residual[j])
    return taper * np.nan_to_num(local)


def validate_ties(x, y, marks, accepted, delta, p):
    """Nested well folds: inner folds choose a radius, outer folds assess the rule."""
    seed = 20261215
    controls = marks[accepted]
    wells = np.unique(controls[:, 0])
    folds = min(5, len(wells))
    radius = float(p["tie_radius"])
    local = float(min(radius, 1.5 * np.hypot(x[1] - x[0], y[1] - y[0])))
    candidates = sorted({0.0, local, radius}) if p["auto_tie"] else [radius]
    report = {
        "seed": seed,
        "wells": len(wells),
        "folds": folds if folds >= 2 else 0,
        "samples": 0,
        "before_mae_m": None,
        "after_mae_m": None,
        "selected_radius_m": candidates[0],
        "selection_scores": [],
        "nested": p["auto_tie"],
    }
    if folds < 2:
        return report
    before = delta[accepted]
    xy = controls[:, 2:4]
    # Evaluate only the four vertices used in each held-out well's bilinear sample.
    i = np.clip(np.searchsorted(x, xy[:, 0]) - 1, 0, len(x) - 2)
    j = np.clip(np.searchsorted(y, xy[:, 1]) - 1, 0, len(y) - 2)
    u = (xy[:, 0] - x[i]) / (x[i + 1] - x[i])
    v = (xy[:, 1] - y[j]) / (y[j + 1] - y[j])
    corners = np.stack(
        [
            np.column_stack((x[i + a], y[j + b]))
            for a, b in ((0, 0), (1, 0), (0, 1), (1, 1))
        ],
        axis=1,
    )
    weights = np.column_stack(((1 - u) * (1 - v), u * (1 - v), (1 - u) * v, u * v))

    def residual(train, test, r):
        dz = correction(corners[test].reshape(-1, 2), xy[train], before[train], r)
        return before[test] - (dz.reshape(-1, 4) * weights[test]).sum(1)

    def split(pool):
        ids = np.unique(controls[pool, 0])
        order = np.random.default_rng(seed).permutation(ids)
        for held in np.array_split(order, min(5, len(ids))):
            test = pool & np.isin(controls[:, 0], held)
            yield pool & ~test, test

    def choose(pool):
        if len(np.unique(controls[pool, 0])) < 2:
            return candidates[0], []
        results = []
        for r in candidates:
            errors = np.concatenate([residual(a, b, r) for a, b in split(pool)])
            results.append({"radius_m": r, "mae_m": float(np.mean(abs(errors)))})
        return min(results, key=lambda row: row["mae_m"])["radius_m"], results

    all_rows = np.ones(len(controls), bool)
    selected, scores = choose(all_rows)
    after = np.empty_like(before)
    radii = []
    for train, test in split(all_rows):
        r = choose(train)[0] if p["auto_tie"] else radius
        radii.append(r)
        after[test] = residual(train, test, r)
    report.update(
        samples=len(after),
        before_mae_m=float(np.mean(abs(before))),
        after_mae_m=float(np.mean(abs(after))),
        outer_radii_m=radii,
        selected_radius_m=selected,
        selection_scores=scores,
    )
    return report


def surfaces(src, ctx, p):
    if p["top"] >= p["base"]:
        raise ValueError("底面必须是顶面之下的砂组。")
    logs = ctx["logs"]
    root = folder(src, "顶面构造")
    prefix = ctx["meta"]["wells"]["params"]["x_prefix"]
    levels = {"top": p["top"]}
    if p.get("honor_intermediate"):
        for i in range(int(p["top"][1]) + 1, int(p["base"][1])):
            levels[f"d{i}-1"] = f"d{i}-1"
    levels["base"] = p["base"]
    mapped = {f"d{i}-1": item for i, item in enumerate(ctx.get("horizons", []), 1)}
    pair = [
        depth_points(root, level, prefix, mapped[level] if mapped else None)
        for level in levels.values()
    ]
    lo = np.maximum.reduce([data[:, :2].min(0) for (data, _, _), _ in pair])
    hi = np.minimum.reduce([data[:, :2].max(0) for (data, _, _), _ in pair])
    if np.any(hi <= lo):
        raise ValueError("两深度面无共同范围，检查 X 坐标前缀。")
    x, y = (np.linspace(a, b, n + 1) for a, b, n in zip(lo, hi, (p["nx"], p["ny"])))
    coords = mesh(x, y)
    nodes = coords.reshape(-1, 2)
    dims = coords.shape[:2]
    out = {"x": x, "y": y}
    stats = {
        "nx": p["nx"],
        "ny": p["ny"],
        "dx_m": float(x[1] - x[0]),
        "dy_m": float(y[1] - y[0]),
    }
    if len(levels) > 2:
        stats["order"] = list(levels)
    for k, ((data, tree, spacing), details) in zip(levels, pair):
        dist, idx = tree.query(nodes, k=4)
        raw = idw(dist, data[idx, 2]).reshape(dims)
        supported = dist[:, 0].reshape(dims) <= spacing * 3
        marks = logs["markers"][logs["zones"] == levels[k]]
        xy = marks[:, 2:4]
        delta = marks[:, 4] - bilinear(x, y, raw, xy)
        ok = (
            np.isfinite(delta)
            & (np.abs(delta) <= p["max_tie"])
            & (tree.query(xy)[0] <= 3 * spacing)
        )
        if len(marks) and not ok.any():
            raise ValueError(
                f"{levels[k]} 无可用校正点，检查坐标前缀、层位、KB 基准和允许残差。"
            )
        holdout = validate_ties(x, y, marks, ok, delta, p)
        chosen = holdout["selected_radius_m"]
        corrected = raw + correction(nodes, xy[ok], delta[ok], chosen).reshape(dims)
        after = marks[:, 4] - bilinear(x, y, corrected, xy)
        out[k] = corrected
        out[k + "_support"] = supported
        out[k + "_ties"] = np.column_stack((marks, delta, after, ok))
        stats[k] = dict(
            details,
            zone=levels[k],
            ties=int(ok.sum()),
            excluded=len(ok) - int(ok.sum()),
            selected_radius_m=chosen,
            cross_validation=holdout,
            tie_before_mae_m=float(np.mean(np.abs(delta[ok]))) if ok.any() else None,
            tie_mae_m=float(np.mean(np.abs(after[ok]))) if ok.any() else None,
            max_residual_m=float(np.max(np.abs(after[ok]))) if ok.any() else None,
            coverage=float(np.mean(supported)),
        )
        if mapped:
            stats[k]["source_zone"] = mapped[levels[k]]["zone"]
    return out, stats


def lines(path, prefix):
    records = []
    current = []
    with open_text(path) as handle:
        header = handle.readline()
        if not header.startswith("FFASCI") and fields(header) not in (
            ["x", "y"],
            ["x", "y", "z"],
        ):
            raise ValueError(f"{path.name} 需要 FFASCI 折线或带 X Y Z 列头的坐标表。")
        for raw in handle:
            s = raw.strip()
            if not s or s.startswith("FFATTR"):
                continue
            if s.startswith("->"):
                if current:
                    records.append(current)
                current = []
            else:
                row = list(map(float, s.replace(",", " ").split()))
                if len(row) == 2 and fields(header) == ["x", "y"]:
                    row.append(0.0)
                a, b, c = row
                current.append((a, b, -c))
        if current:
            records.append(current)
    for record in records:
        values = np.array(record)
        if not np.isfinite(values).all():
            raise ValueError(f"{path.name} 含无效断层坐标。")
        values[:, 0] = normalize_x(values[:, 0], prefix)
        yield values


def inside(xy, poly):
    result = np.zeros(len(xy), dtype=bool)
    for a, b in itertools.pairwise(poly):
        if a[1] != b[1]:
            cross = (a[1] > xy[:, 1]) != (b[1] > xy[:, 1])
            result ^= cross & (
                xy[:, 0] < a[0] + (b[0] - a[0]) * (xy[:, 1] - a[1]) / (b[1] - a[1])
            )
    return result


def intersection(stick, x, y, mid):
    # A stick crossing the interval mid-depth once constrains a finite trace.
    # Sample segments even if an endpoint lies outside the two surfaces.
    hits = []
    spacing = min(x[1] - x[0], y[1] - y[0])
    for a, b in itertools.pairwise(stick):
        n = int(np.clip(np.ceil(2 * np.linalg.norm(a[:2] - b[:2]) / spacing), 1, 200))
        q = np.linspace(a, b, n + 1)
        z = q[:, 2] - bilinear(x, y, mid, q[:, :2])
        for i in np.flatnonzero((z[1:] * z[:-1] <= 0) & (z[1:] != z[:-1])):
            hits.append(q[i] + (q[i + 1] - q[i]) * z[i] / (z[i] - z[i + 1]))
    if hits and all(np.linalg.norm(h - hits[0]) < 0.01 for h in hits):
        return hits[0]
    return None


def constraints(src, ctx, p):
    order = ctx["meta"]["surfaces"].get("order")
    if not order:
        return _single_constraints(src, ctx, p)
    data = []
    reports = []
    for top, base in itertools.pairwise(order):
        part = dict(ctx, surfaces=interval_surfaces(ctx, top, base))
        arrays, meta = _single_constraints(src, part, p)
        data.append(arrays)
        reports.append(meta)
    summary = dict(reports[0], intervals=reports)
    for key in ("fault_segments", "intersections", "fault_buffer_cells"):
        summary[key] = sum(part[key] for part in reports)
    combined = dict(data[0])
    combined["zone_masks"] = np.stack([part["mask"] for part in data])
    combined["mask"] = combined["zone_masks"].any(axis=0)
    combined["segments"] = np.concatenate([part["segments"] for part in data])
    combined["segment_offsets"] = np.cumsum(
        [0] + [len(part["segments"]) for part in data]
    )
    return combined, summary


def interval_surfaces(ctx, top, base):
    s = ctx["surfaces"]
    pair = {"x": s["x"], "y": s["y"]}
    for key, source in (("top", top), ("base", base)):
        for suffix in ("", "_support", "_ties"):
            pair[key + suffix] = s[source + suffix]
    return pair


def _single_constraints(src, ctx, p):
    s = ctx["surfaces"]
    prefix = ctx["meta"]["wells"]["params"]["x_prefix"]
    x, y = s["x"], s["y"]
    centers = mesh((x[1:] + x[:-1]) / 2, (y[1:] + y[:-1]) / 2)
    xy = centers.reshape(-1, 2)
    paths = [
        v
        for v in src.iterdir()
        if v.is_file() and v.stem.lower() in ("边界", "boundary")
    ]
    if len(paths) != 1:
        raise ValueError("需要一份 FFASCI 边界文件。")
    boundary = list(lines(paths[0], prefix))
    if len(boundary) != 1 or len(boundary[0]) < 3:
        raise ValueError("需单个有效外边界。")
    poly = boundary[0]
    if not np.allclose(poly[0], poly[-1], rtol=0, atol=0.001):
        poly = np.vstack((poly, poly[0]))
    in_bounds = inside(xy, poly)
    if not np.any(in_bounds):
        raise ValueError("外边界与构造面无重合，请核对 X 前缀。")
    fault_dir = next(
        (
            d
            for d in src.iterdir()
            if d.is_dir()
            and d.name.lower() in ("断层", "faults", "fault sticks", "fault_sticks")
        ),
        src / "断层",
    )
    if (fault_dir / "Fault sticks").is_dir():
        fault_dir = fault_dir / "Fault sticks"
    files = sorted(
        f
        for f in fault_dir.glob("*")
        if f.is_file()
        and f.suffix.lower() in ("", ".txt", ".csv", ".tsv", ".dat", ".asc")
    )
    sticks = []
    traces = []
    hits = 0
    mid = (s["top"] + s["base"]) / 2
    mid[~(s["top_support"] & s["base_support"])] = np.nan
    for index, f in enumerate(files):
        previous = None
        for stick in lines(f, prefix):
            if len(stick) < 2:
                previous = None
                continue
            sticks.append((index, stick))
            pt = intersection(stick, x, y, mid)
            if pt is not None:
                hits += 1
                if (
                    previous is not None
                    and 0.001 < np.linalg.norm(pt[:2] - previous[:2]) <= 2000
                ):
                    traces.append([previous, pt])
            previous = pt
    seg = np.array(traces, dtype=float).reshape(-1, 2, 3)
    blocked = np.zeros(len(xy), dtype=bool)
    if p["fault_buffer"] > 0:
        for a, b in seg[:, :, :2]:
            ab = b - a
            t = np.clip((xy - a) @ ab / (ab @ ab), 0, 1)
            blocked |= (
                np.linalg.norm(xy - a - t[:, None] * ab, axis=1) <= p["fault_buffer"]
            )
    dims = centers.shape[:2]
    mask = (in_bounds & ~blocked).reshape(dims)
    return {
        "mask": mask,
        "boundary": poly,
        "segments": seg,
        "sticks": np.vstack([v for _, v in sticks]) if sticks else np.empty((0, 3)),
        "offsets": np.cumsum([0] + [len(v) for _, v in sticks]),
        "fault_id": np.array([i for i, _ in sticks], dtype=int),
    }, {
        "faults": len(files),
        "sticks": len(sticks),
        "intersections": hits,
        "fault_segments": len(seg),
        "inside_boundary": int(in_bounds.sum()),
        "fault_buffer_cells": int((blocked & in_bounds).sum()),
    }


def grid(src, ctx, p):
    if "order" in ctx["meta"]["surfaces"]:
        return layered_grid(ctx, p)
    s = ctx["surfaces"]
    top = s["top"]
    base = s["base"]
    support = s["top_support"] & s["base_support"]
    thin = base - top < p["min_thickness"]
    valid = support & ~thin
    active = ctx["constraints"]["mask"] & (cell_centers(valid.astype(float)) == 1)
    if not active.any():
        raise ValueError("可用厚度、边界和两深度面未形成有效网格。")
    # Only inactive pillars may need padding to keep the full rectangular array finite.
    fixed = np.maximum(base, top + p["min_thickness"])
    z = np.linspace(top, fixed, p["nz"] + 1)
    return {"z": z, "active": active}, {
        "nz": p["nz"],
        "active_columns": int(active.sum()),
        "thin_pillars": int((thin & support).sum()),
        "inverted_input_pillars": int(((base <= top) & support).sum()),
        "unsupported_pillars": int((~support).sum()),
        "min_thickness_m": float((fixed - top)[valid].min()),
        "active_cells": int(active.sum()) * p["nz"],
    }


def layered_grid(ctx, p):
    """Never activate a column with a missing or crossed intermediate interface."""
    s = ctx["surfaces"]
    info = ctx["meta"]["surfaces"]
    order = info["order"]
    n = len(order) - 1
    if p["nz"] < n:
        raise ValueError(f"grid.nz 必须至少为 {n}，每个砂组区间至少一层。")
    horizons = np.stack([s[k] for k in order])
    diff = np.diff(horizons, axis=0)
    support = np.logical_and.reduce([s[k + "_support"] for k in order])
    thin = (diff < p["min_thickness"]).any(axis=0)
    ok = support & ~thin
    columns = cell_centers(ok.astype(float)) == 1
    masks = ctx["constraints"]["zone_masks"] & columns[None, :, :]
    if not masks.any():
        raise ValueError("所有砂组共同覆盖、厚度及外边界筛选后没有可建模柱。")
    # Allocate remaining K layers by supported median thickness, largest remainder first.
    weights = np.median(diff[:, ok], axis=1)
    quotas = (p["nz"] - n) * weights / weights.sum()
    counts = 1 + np.floor(quotas).astype(int)
    extra = np.argsort(-(quotas % 1), kind="stable")[: p["nz"] - counts.sum()]
    counts[extra] += 1
    boundaries = np.cumsum([0, *counts])
    levels = [horizons[0]]
    intervals = []
    for i, (top, base) in enumerate(itertools.pairwise(order)):
        bottom = np.maximum(horizons[i + 1], levels[-1] + p["min_thickness"])
        levels.extend(np.linspace(levels[-1], bottom, counts[i] + 1)[1:])
        intervals.append(
            {
                "top": info[top]["zone"],
                "base": info[base]["zone"],
                "first_k": int(boundaries[i]) + 1,
                "last_k": int(boundaries[i + 1]),
                "median_thickness_m": float(weights[i]),
                "active_cells": int(masks[i].sum() * counts[i]),
            }
        )
    return {
        "z": np.stack(levels),
        "active": masks.any(axis=0),
        "zone_active": masks,
        "k_offsets": boundaries,
    }, {
        "nz": p["nz"],
        "active_columns": int(masks.any(axis=0).sum()),
        "thin_pillars": int((thin & support).sum()),
        "inverted_input_pillars": int(((diff <= 0).any(axis=0) & support).sum()),
        "unsupported_pillars": int((~support).sum()),
        "min_thickness_m": float(diff[:, ok].min()),
        "active_cells": sum(item["active_cells"] for item in intervals),
        "intervals": intervals,
    }
