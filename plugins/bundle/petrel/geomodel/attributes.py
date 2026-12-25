"""Well upscaling, finite-segment interpolation barriers and model quality checks."""

import math
from itertools import pairwise

import numpy as np
from scipy.spatial import cKDTree

from .geometry import bilinear, cell_centers, idw, interval_surfaces, mesh
from .neighborhood import RayBudget, blocked, estimate_local


class NoPorositySupport(ValueError):
    """The chosen log policy or neighborhood leaves no model to evaluate."""


def mode(x):
    vals, count = np.unique(x, return_counts=True)
    return vals[count.argmax()]


def upscale(ctx, key, p):
    s, g = ctx["surfaces"], ctx["grid"]
    samples = ctx["logs"][key]
    if key == "pros":
        samples = samples[samples[:, 5] <= p["max_porosity_pct"]]
    x, y = s["x"], s["y"]
    ids, md, e, n, depth, _val = samples.T
    xy = samples[:, 2:4]
    top = bilinear(x, y, s["top"], xy)
    base = bilinear(x, y, s["base"], xy)
    thickness = base - top
    ok = (depth >= top) & (depth < base) & (thickness > 0)
    # When two independent accepted picks exist, MD must also lie in that interval.
    lookup = []
    for k in ("top_ties", "base_ties"):
        by_well = np.full(len(ctx["wells"]["names"]), np.nan)
        good = s[k][s[k][:, -1] > 0]
        by_well[good[:, 0].astype(int)] = good[:, 1]
        lookup.append(by_well[ids.astype(int)])
    a, b = lookup
    constrained = np.isfinite(a) & np.isfinite(b)
    ok &= ~constrained | ((a <= md) & (md < b))
    if "order" in ctx["meta"]["surfaces"]:
        # Single available picks constrain their own side too, without inventing a second pick.
        ok &= (~np.isfinite(a) | (a <= md)) & (~np.isfinite(b) | (md < b))
    ix = np.clip(np.searchsorted(x, e, side="right") - 1, 0, len(x) - 2)
    iy = np.clip(np.searchsorted(y, n, side="right") - 1, 0, len(y) - 2)
    ok &= g["active"][iy, ix]
    nz = len(g["z"]) - 1
    k = np.floor((depth[ok] - top[ok]) / thickness[ok] * nz).astype(int).clip(0, nz - 1)
    # One contribution per penetrated cell and well, even for dense logs.
    group = np.column_stack((ids[ok], ix[ok], iy[ok], k))
    tags, inv = np.unique(group, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    picked = []
    if len(tags):
        groups = np.split(np.argsort(inv), np.cumsum(np.bincount(inv))[:-1])
        good = samples[ok]
        for tag, members in zip(tags, groups):
            pts = good[members]
            value = np.median(pts[:, 5]) / 100 if key == "pros" else mode(pts[:, 5])
            picked.append([tag[0], *pts[:, 2:4].mean(axis=0), tag[3], value, len(pts)])
    return np.array(picked, dtype=float).reshape(-1, 6), {
        "samples": int(ok.sum()),
        "wells": len(np.unique(ids[ok])),
        "well_cells": len(picked),
        "within_picked_interval": int((constrained & ok).sum()),
        "geometry_only": int((~constrained & ok).sum()),
    }


def _visible_well_mean(xy, controls, barriers):
    """Each well has one vote, using only controls visible from this column.

    The caller already restricted the population to the production partition.
    Test every ray, since different points of a deviated well can lie on
    different sides of a fault. Batch by ray count rather than grid size.
    """
    rows = controls[np.argsort(controls[:, 0], kind="stable")]
    first = np.r_[0, np.flatnonzero(np.diff(rows[:, 0])) + 1]
    result = np.full(len(xy), np.nan)
    batch = max(1, 65536 // len(rows))
    for start in range(0, len(xy), batch):
        sites = xy[start : start + batch]
        visible = ~blocked(
            np.repeat(sites, len(rows), axis=0),
            np.tile(rows[:, 1:3], (len(sites), 1)),
            barriers,
        ).reshape(len(sites), -1)
        count = np.add.reduceat(visible, first, axis=1)
        total = np.add.reduceat(visible * rows[:, 4], first, axis=1)
        means = np.divide(total, count, where=count > 0, out=np.zeros_like(total))
        wells = (count > 0).sum(axis=1)
        np.divide(
            means.sum(axis=1), wells, where=wells > 0, out=result[start : start + batch]
        )
    return result


def estimate(ctx, p, controls, categorical, budget=None):
    s, g = ctx["surfaces"], ctx["grid"]
    x, y = s["x"], s["y"]
    valid = g["active"]
    z = g["z"]
    xy = mesh((x[1:] + x[:-1]) / 2, (y[1:] + y[:-1]) / 2)[valid]
    result = np.full((len(z) - 1, *valid.shape), np.nan)
    if p.get("same_k_radius_m"):
        return estimate_local(ctx, p, controls, categorical, xy, result, budget)
    if not len(controls):
        return result, {
            "blocked_pairs": 0,
            "unsupported": int(valid.sum()) * len(result),
        }
    if len(np.unique(controls[:, 0])) == 1:
        # A single logged well provides no evidence for a regional trend.
        # Keep the actual penetrated cells, including a deviated well's laterals.
        i = np.clip(np.searchsorted(x, controls[:, 1], side="right") - 1, 0, len(x) - 2)
        j = np.clip(np.searchsorted(y, controls[:, 2], side="right") - 1, 0, len(y) - 2)
        result[controls[:, 3].astype(int), j, i] = controls[:, 4]
        return result, {
            "blocked_pairs": 0,
            "only_well_cells": True,
            "unsupported": int(valid.sum() * len(result) - np.isfinite(result).sum()),
        }
    scale = np.hypot(x[1] - x[0], y[1] - y[0])
    controls = controls.copy()
    controls[:, 3] *= scale
    tree = cKDTree(controls[:, 1:4])
    ranks = list(range(1, min(p["neighbors"], len(controls)) + 1))
    barriers = ctx["constraints"]["segments"]
    method = "idw" if categorical else p.get("estimator", "idw")
    trend = _visible_well_mean(xy, controls, barriers) if method != "idw" else None
    rejected = rescued = 0
    distances = []
    for layer, output in enumerate(result):
        row = np.full(len(xy), np.nan)
        for start in range(0, len(xy), 2048):
            xy0 = xy[start : start + 2048]
            query = np.column_stack((xy0, np.full(len(xy0), layer * scale)))
            d, j = tree.query(query, k=ranks)
            if len(barriers):
                veto = blocked(
                    np.repeat(xy0, len(ranks), axis=0),
                    controls[j.ravel(), 1:3],
                    barriers,
                )
                d[veto.reshape(d.shape)] = np.inf
                rejected += int(veto.sum())
                # A near fault can hide all k initial controls. Extend only these
                # searches, retaining at most k visible, never a cross-fault value.
                missing = np.flatnonzero(~np.any(np.isfinite(d), axis=1))
                k = len(ranks)
                extra = list(range(k + 1, min(4 * k, len(controls)) + 1))
                if len(missing) and extra:
                    more, jj = tree.query(query[missing], k=extra)
                    veto = blocked(
                        np.repeat(xy0[missing], len(extra), axis=0),
                        controls[jj.ravel(), 1:3],
                        barriers,
                    )
                    rejected += int(veto.sum())
                    more[veto.reshape(more.shape)] = np.inf
                    col = np.argsort(more, axis=1)[:, :k]
                    d[missing, : col.shape[1]] = np.take_along_axis(more, col, axis=1)
                    j[missing, : col.shape[1]] = np.take_along_axis(jj, col, axis=1)
                    rescued += int(np.any(np.isfinite(more), axis=1).sum())
            nearest = d.min(axis=1)
            if categorical:
                # Preserve nominal codes, never average categories.
                values = np.where(
                    np.isfinite(nearest),
                    controls[j[np.arange(len(j)), d.argmin(axis=1)], 4],
                    np.nan,
                )
            else:
                values = idw(d, controls[j, 4])
            row[start : start + len(values)] = values
            distances.append(nearest)
        if trend is not None:
            # Preserve IDW's finite search support, even when a distant trend
            # could be computed. Do not treat an unobservable cell as zero.
            supported = np.isfinite(row)
            if not np.isfinite(trend[supported]).all():
                raise ValueError("可见控制点与孔隙度趋势的支持范围不一致。")
            if method == "well_mean":
                row[supported] = trend[supported]
            else:
                row[supported] = (row[supported] + trend[supported]) / 2
        output[valid] = row
    d = np.concatenate(distances)
    finite = d[np.isfinite(d)]
    return result, {
        "blocked_pairs": rejected,
        "expanded_search_cells": rescued,
        "unsupported": len(d) - len(finite),
        "p90_scaled_distance_m": float(np.quantile(finite, 0.9))
        if len(finite)
        else None,
    }


def properties(src, ctx, p):
    if "order" in ctx["meta"]["surfaces"]:
        return layered_properties(ctx, p)
    out = {}
    stats = {}
    budget = RayBudget()
    for label, key in (("poro", "pros"), ("lith", "lith")):
        controls, counts = upscale(ctx, key, p)
        if not len(controls) and key == "pros":
            raise NoPorositySupport(
                "该层段无有效正孔隙度控制点，请检查层位、轨迹及 Pros 单位。"
            )
        grid, coverage = estimate(ctx, p, controls, key == "lith", budget)
        out[label + "_controls"] = controls
        out[label] = grid
        stats[label] = {**counts, **coverage}
    # Geometry can be defined without a usable porosity. Do not synthesize active zeroes.
    out["actnum"] = np.isfinite(out["poro"]) & ctx["grid"]["active"][None, :, :]
    if not out["actnum"].any():
        if p.get("same_k_radius_m"):
            raise NoPorositySupport(
                "当前同层搜索半径与最少井数下无孔隙度支持。核对井控分布后调整第 7 步。"
            )
        raise NoPorositySupport("断层与样点约束后无有效属性单元。")
    out["lith"][~out["actnum"]] = np.nan
    stats["active_cells"] = int(out["actnum"].sum())
    return out, stats


def layered_properties(ctx, p):
    """Interpolation uses only controls in the same physical interval and K slice."""
    order = ctx["meta"]["surfaces"]["order"]
    g, c = ctx["grid"], ctx["constraints"]
    shape = (len(g["z"]) - 1, *g["active"].shape)
    out = {"poro": np.full(shape, np.nan), "lith": np.full(shape, np.nan)}
    stats = {"intervals": []}
    budget = RayBudget()
    for label, key in (("poro", "pros"), ("lith", "lith")):
        points = []
        totals = {
            "samples": 0,
            "well_cells": 0,
            "geometry_only": 0,
            "within_picked_interval": 0,
            "blocked_pairs": 0,
            "unsupported": 0,
            "expanded_search_cells": 0,
            "empty_layers": [],
        }
        for i, (top, base) in enumerate(pairwise(order)):
            if label == "poro":
                stats["intervals"].append(dict(ctx["meta"]["grid"]["intervals"][i]))
            start, stop = g["k_offsets"][i : i + 2]
            lo, hi = c["segment_offsets"][i : i + 2]
            zone = {"z": g["z"][start : stop + 1], "active": g["zone_active"][i]}
            part = dict(
                ctx,
                surfaces=interval_surfaces(ctx, top, base),
                grid=zone,
                constraints={"segments": c["segments"][lo:hi]},
            )
            controls, counts = upscale(part, key, p)
            counts["samples_per_k"] = []
            counts["unsupported"] = 0
            for k in range(start, stop):
                layer = controls[controls[:, 3] == k - start].copy()
                layer[:, 3] = 0
                counts["samples_per_k"].append(int(layer[:, 5].sum()))
                if not len(layer):
                    totals["empty_layers"].append(k + 1)
                if not zone["active"].any():
                    continue
                single = dict(part, grid=dict(zone, z=g["z"][k : k + 2]))
                result, coverage = estimate(single, p, layer, key == "lith", budget)
                if coverage.get("only_well_cells"):
                    totals.setdefault("single_well_layers", []).append(k + 1)
                out[label][k] = result[0]
                counts["unsupported"] += coverage["unsupported"]
                for name in ("blocked_pairs", "expanded_search_cells"):
                    totals[name] += coverage.get(name, 0)
            for name in (
                "samples",
                "well_cells",
                "geometry_only",
                "within_picked_interval",
                "unsupported",
            ):
                totals[name] += counts[name]
            stats["intervals"][i][label] = counts
            controls[:, 3] += start
            points.append(controls)
        merged = np.concatenate(points)
        out[label + "_controls"] = merged
        stats[label] = dict(totals, wells=len(np.unique(merged[:, 0])))
    out["actnum"] = np.isfinite(out["poro"])
    if not out["actnum"].any():
        if p.get("same_k_radius_m"):
            raise NoPorositySupport(
                "当前同层搜索半径与最少井数下无孔隙度支持。核对井控分布后调整第 7 步。"
            )
        raise NoPorositySupport("多砂组内无受同一 K 层井点支持的孔隙度单元。")
    out["lith"][~out["actnum"]] = np.nan
    stats["active_cells"] = int(out["actnum"].sum())
    return out, stats


def _pore_volume(volumes, porosity):
    """Sum the active cell products independently of BLAS reduction order."""
    # A one-ulp change in QC changes the parent digest of the export. Keep
    # one binary64 rounding per product and accumulate those products in
    # extended partials for both the global and the per-interval value.
    if volumes.shape != porosity.shape:
        raise ValueError("活动格体积和孔隙度数量不一致。")
    return math.fsum(np.multiply(volumes, porosity, dtype=np.float64).flat)


def qc(src, ctx, p):
    s, g, a = ctx["surfaces"], ctx["grid"], ctx["properties"]
    meta = ctx["meta"]
    surface = meta["surfaces"]
    delta = np.diff(g["z"], axis=0)
    active = a["actnum"]
    poro = a["poro"][active]
    intervals = cell_centers(delta)
    thickness = intervals[active]
    bad = int(np.count_nonzero(intervals <= 0))
    if not (
        active.any()
        and np.all(np.isfinite(g["z"]))
        and np.all(delta > 0)
        and np.all((poro > 0) & (poro <= 1))
        and np.all(active <= g["active"])
    ):
        raise ValueError("质检未通过，请检查层间厚度、掩码或孔隙度范围。")
    volumes = thickness * (s["x"][1] - s["x"][0]) * (s["y"][1] - s["y"][0])
    warnings = []
    checks = [
        (meta["wells"]["shared_xy"], "组同坐标异名井，均保留"),
        (meta["trajectories"]["invalid_stations"], "个异常测站已剔除"),
        (
            meta["trajectories"]["vertical_start_assumed"],
            "口井首测深大于零，补竖直井口起点",
        ),
        (meta["logs"]["conflicting_markers"], "组同井同层冲突，排除全部冲突拾取"),
        (meta["logs"]["pros"].get("zero_pros", 0), "个 Pros 零值未作物性控制"),
        (meta["grid"]["thin_pillars"], "根厚度不足或倒置的原始柱，停用邻接单元"),
        (
            meta["properties"]["poro"]["unsupported"],
            "个断层阻隔后无孔隙度支持的单元已停用",
        ),
        (int(np.isnan(a["lith"][active]).sum()), "个活动单元缺岩性代码"),
    ]
    warnings.extend(f"{n} {text}" for n, text in checks if n)
    for key, title in (("poro", "孔隙度"), ("lith", "岩性")):
        support = meta["properties"][key]
        if support.get("only_well_cells"):
            warnings = [
                w.replace("个断层阻隔后无孔隙度支持", "个无孔隙度井点支持")
                for w in warnings
            ]
            warnings.append(f"{title}仅有一口井，限实际穿井格，未作区域外推。")
        if support.get("single_well_layers"):
            warnings.append(
                f"{title} K 层 {support['single_well_layers']} 仅一口井，限实际穿井格。"
            )
    if not meta["constraints"]["fault_segments"]:
        warnings.append("没有可靠的断层交线，未施加插值屏障。")
    order = surface.get("order", ("top", "base"))
    for key in order:
        tie = surface[key]
        cv = tie["cross_validation"]
        if cv["samples"] and cv["after_mae_m"] > cv["before_mae_m"]:
            warnings.append(f"{tie['zone']} 留井误差上升，需复核校正半径。")
        if tie["ties"] and not tie["selected_radius_m"]:
            warnings.append(
                f"{tie['zone']} 井点用于核验和测井层段约束，未对深度面加残差。"
            )
        if not tie["ties"]:
            warnings.append(f"{tie['zone']} 无井点约束，仅使用构造深度面。")
        if tie["excluded"]:
            warnings.append(
                f"{tie['zone']} 有 {tie['excluded']} 个校正点超限或不在覆盖区。"
            )
    config = meta["properties"]["params"]
    estimator = config.get("estimator", "idw")
    radius = config.get("same_k_radius_m")
    method_note = "孔隙度按井与单元取中位数，再按三维反距离平方插值，每个 K 层距按水平单元对角线缩放。若近邻全部被断层遮挡，扩大到 4 倍候选集。岩性保留原始代码，按众数和最近邻传播。渗透率单位未核实，未转为 PERMX。"
    if len(order) > 2:
        method_note = "孔隙度按井与单元取中位数。逐 K 层独立搜索井点，按水平反距离平方插值。若近邻全部被断层遮挡，扩大到 4 倍候选集。岩性取井格众数后按最近点传播。未计算渗透率。"
    if radius:
        minimum = config["min_wells"]
        method_note = (
            f"同层限距模式，每个活动格中心水平 {radius} 米内，仅取同一 K 层且未被断层阻隔的井点。"
            f"每口井取最近的井格控制点，至少 {minimum} 口，最多 {config['neighbors']} 口。"
            "两项属性分开筛选。孔隙度取井格中位数，用选中点作反距离平方估计或指定对照。"
            "岩性取最近井格的众数，井数不足则留空。未计算渗透率。"
        )
    report = {
        "passed": True,
        "active_cells": len(poro),
        "total_cells": active.size,
        "inverted_cells": bad,
        "min_cell_thickness_m": float(thickness.min()),
        "bulk_volume_m3": float(volumes.sum()),
        "porosity_min": float(poro.min()),
        "porosity_max": float(poro.max()),
        "porosity_mean": float(poro.mean()),
        "pore_volume_m3": _pore_volume(volumes, poro),
        "top_tie_mae_m": surface["top"]["tie_mae_m"],
        "base_tie_mae_m": surface["base"]["tie_mae_m"],
        "fault_segments": meta["constraints"]["fault_segments"],
        "warnings": warnings,
        "cross_validation": {key: surface[key]["cross_validation"] for key in order},
        "assumptions": [
            "XY 按米制同一投影处理，仅归一 X 带号前缀，未重投影。KB 假定为海拔，测斜方位按格网北顺时针，TVDSS=TVD−KB。",
            "构造深度面取砂组顶，时间域未参与。井点残差可按反距离平方衰减校正。tie_mae 为回代值。半径为 0 时沿用原始面。",
            "自动选参比较 selection_scores 的分井误差，外层留井后在训练折内重新选半径。cross_validation 前后误差评估校正规则，不能排除原始构造解释已使用同井。",
            "边界按单元中心判定。断层棒与层段中面唯一交点按原顺序相连，限相邻 2 km 内。交线仅限制属性传播，未构造断距或推断封堵性。",
            "分层按厚度等比例划分。测井 Depth 假设为 MD；双拾取井另限于井上层段，其他样点依靠几何位置。Pros 暂按百分数，零值可能为占位。",
            method_note,
            "体积仅统计可赋孔隙度的活动单元，未乘净毛比或饱和度。结果为地质候选模型，未经工程和储量审定。",
        ],
    }
    if radius:
        report["neighborhood"] = {
            "same_k_radius_m": radius,
            "min_wells": minimum,
            "neighbors": config["neighbors"],
            "missing_lith": int(np.isnan(a["lith"][active]).sum()),
        }
        warnings[:] = [
            w.replace("个断层阻隔后无孔隙度支持", "个未满足同层孔隙度井控要求")
            for w in warnings
        ]
        warnings.append(
            "已启用同层限距，活动范围随井控改变。请同时核对停用格、孔隙体积和整井留出覆盖率。"
        )
    if estimator != "idw":
        report["estimator"] = estimator
        rule = (
            "直接取可见井均值"
            if estimator == "well_mean"
            else "将局部反距离平方估计与可见井均值各取一半"
        )
        population = (
            "孔隙度对限距选中的各井最近井格等权平均"
            if radius
            else "孔隙度先按断层可见的控制点在井内平均，再对各井等权平均"
        )
        report["assumptions"].append(
            f"{population}，{rule}。"
            "保留局部插值的支持范围和岩性算法。请对照留井预测与实测离散度，检查过度平滑。"
        )
    ambiguous = meta["logs"].get("ambiguous_pros")
    limited = [
        key
        for key in ("poro", "lith")
        if meta["properties"][key].get("only_well_cells")
        or meta["properties"][key].get("single_well_layers")
    ]
    if limited:
        report["single_well_risk"] = {
            "properties": limited,
            "regional_extrapolation_allowed": False,
        }
    if ambiguous and ambiguous["wells"]:
        report["ambiguous_pros"] = ambiguous
        action = {
            "exclude": "隔离",
            "percent": "按百分数解释",
            "fraction": "按小数解释",
            "mixed": "按逐井设置处理，请逐项核实",
        }[ambiguous["action"]]
        names = "、".join(w["well"] for w in ambiguous["details"][:10])
        warnings.append(
            f"Pros 未注明单位且正样本均不超过 1，{ambiguous['wells']} 井 {ambiguous['samples']} 点已{action}（{names}）。"
        )
    if len(order) > 2:
        report["intervals"] = []
        area = (s["x"][1] - s["x"][0]) * (s["y"][1] - s["y"][0])
        for i, item in enumerate(meta["properties"]["intervals"]):
            low = item["first_k"] - 1
            high = item["last_k"]
            valid = active[low:high]
            if np.any(valid & ~g["zone_active"][i]):
                raise ValueError("检测到跨区间错误激活。")
            per_k = valid.sum(axis=(1, 2))
            if np.any((per_k > 0) & (np.asarray(item["poro"]["samples_per_k"]) == 0)):
                raise ValueError("无同层孔隙度控制点的层仍有激活单元。")
            v = intervals[low:high][valid] * area
            phi = a["poro"][low:high][valid]
            report["intervals"].append(
                {
                    "top": item["top"],
                    "base": item["base"],
                    "first_k": low + 1,
                    "last_k": high,
                    "active_cells": int(valid.sum()),
                    "active_per_k": per_k.tolist(),
                    "poro_samples_per_k": item["poro"]["samples_per_k"],
                    "lith_samples_per_k": item["lith"]["samples_per_k"],
                    "poro_wells": item["poro"]["wells"],
                    "bulk_volume_m3": float(v.sum()),
                    "pore_volume_m3": _pore_volume(v, phi),
                }
            )
        report["assumptions"].append(
            "中间深度面作为真实 K 界面，按各段厚度中位数分配剩余层。仅从同一 K 层取样。各段独立重建断层交线，单拾取也限制对应 MD 侧。"
        )
        empty = meta["properties"]["poro"]["empty_layers"]
        if empty:
            warnings.append(f"K 层 {empty} 缺同层孔隙度井点，全部停用。")
        report["warnings"] = [
            w.replace("个断层阻隔后无孔隙度支持", "个同层内无可用孔隙度支持")
            for w in warnings
        ]
    return {}, report
