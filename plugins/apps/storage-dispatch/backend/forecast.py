"""Build day-wise operating envelopes independently of the dispatch policy."""

from dataclasses import dataclass
from math import sqrt

from .models import Site, Well


def autoregression(values, days):
    """Ridge AR(1) with persistence bounded by the observed test envelope."""
    import numpy as np

    pairs = [
        (a, b) for a, b in zip(values, values[1:]) if a is not None and b is not None
    ]
    if len(pairs) < 4:
        return []
    x, y = np.asarray(pairs, dtype=float).T
    dx = x - x.mean()
    slope = float(dx @ (y - y.mean()) / (1.05 * (dx @ dx) + 1e-12))
    last = next(v for v in reversed(values) if v is not None)
    low, high = min(x.min(), y.min()), max(x.max(), y.max())
    forecast = []
    for _ in range(days):
        last = float(np.clip(y.mean() + slope * (last - x.mean()), low, high))
        forecast.append(last)
    return forecast


def nodal_limit(site: Site, well: Well, producing: bool, pressure=None):
    # Solve p_res² - p_node² = R_res q², p_node² - p_out² = R_tube q²
    # (reverse the two drops on injection). Replay supplies evolving pressure.
    pressure = site.pressure if pressure is None else pressure
    boundary = well.outlet if producing else well.inlet
    if None in (boundary, pressure, well.reservoirR, well.tubingR):
        return None
    resistance = well.reservoirR + well.tubingR
    if resistance <= 0:
        return None
    drop = pressure**2 - boundary**2
    return sqrt(max(0, drop if producing else -drop) / resistance)


@dataclass
class Envelope:
    limit: float
    wells: list[float]
    premiums: list[float]
    binding: list[str]
    cost: float | None
    predicted: float | None
    sustainable: float | None = None


@dataclass
class Field:
    site: Site
    lower: float | None
    upper: float | None
    days: list[Envelope]
    notes: list[str]


def prepare(site, plan):
    notes = {}
    stock = site.stock
    lower = upper = None
    if stock is None:
        notes["stock"] = "缺期初库存，仅跟踪累计增减，未核验绝对库容"
    else:
        lower = (site.floor or 0) - stock
        if site.floor is None:
            notes["floor"] = "库存仅约束非负，未提供最低保有量"
        if site.ceiling is not None:
            upper = site.ceiling - stock
        elif min(plan.demand) < 0:
            notes["ceiling"] = "缺库存上限，未核验注气空间"
    if site.slope and site.pressure is not None:
        low = ((site.pMin or 0) - site.pressure) / site.slope
        lower = low if lower is None else max(low, lower)
        if site.pMax is not None:
            high = (site.pMax - site.pressure) / site.slope
            upper = high if upper is None else min(high, upper)
        if site.pMin is None or site.pMax is None:
            notes["pressure"] = "压力边界不完整，只校核已知侧及非负压力"
    else:
        notes["pressure"] = "缺参考压力或库存斜率，未进行动态压力校核"
    if site.network is None:
        notes["network"] = "缺支线能力，未约束该库外输与接收通道"
    if not site.wells:
        notes["wells"] = "未提供分井资料，按整库调度"
    if site.method == "nodal":
        notes["model"] = "配注配产采用期初压力，请在动态复算中检查降额"
    if site.method == "learning":
        notes["model"] = "按历史能力训练岭回归 AR(1)，预测需独立复算"
    if site.method == "simulation":
        notes["model"] = "使用外部数模逐日能力上限，调度变化后需回代模拟器"
    if site.method == "field":
        notes["model"] = (
            "采用单库分井计划每日合计作上限，已含单库预留。库群改配后请回传分井校核日增量、井站下限和资源约束。"
        )
    if site.method in ("simulation", "learning") and not site.source.strip():
        notes["source"] = "缺少能力数据来源或模型版本"
    forecasts = {}
    wells = {}
    for direction in ("out", "inj"):
        producing = direction == "out"
        label = "采" if producing else "注"
        if not any(v > 0 if producing else v < 0 for v in plan.demand):
            continue
        values = [getattr(row, direction) for row in site.series]
        if site.method == "learning":
            values = autoregression(values, len(plan.demand))
        forecasts[direction] = values
        limits = []
        for well in site.wells:
            value = getattr(well, direction)
            if not well.enabled:
                limits.append(0)
                continue
            if site.method == "nodal":
                rate = nodal_limit(site, well, producing)
                if rate is not None:
                    value = rate if value is None else min(rate, value)
                else:
                    notes[well.name, label, "node"] = (
                        f"{well.name} 缺{label}气节点参数，回退到井限"
                    )
            if value is None:
                notes[well.name, label] = f"{well.name} 缺{label}气能力，该方向暂不分配"
            limits.append(value or 0)
        wells[direction] = limits
    days = []
    for i, demand in enumerate(plan.demand):
        direction = "out" if demand >= 0 else "inj"
        limits = wells.get(direction, [])
        caps = {"库限": getattr(site, direction), "支线": site.network}
        if limits:
            caps["井组"] = sum(limits)
        predicted = None
        if site.method in ("simulation", "learning", "field") and demand:
            series = forecasts[direction]
            predicted = series[i] if i < len(series) else None
            if predicted is None:
                notes["forecast", direction] = (
                    "部分采气预测缺失，回退到已知限额"
                    if demand > 0
                    else "部分注气预测缺失，回退到已知限额"
                )
            caps["预测"] = predicted
        if demand and caps["库限"] is None and not limits and predicted is None:
            if plan.provisional:
                notes["assumed"] = "无地下能力数据，按目标量试排，能力未经证实"
                caps["假设"] = abs(demand)
            else:
                notes["unknown"] = "缺地下能力的方向停配，可显式开启目标量试排"
                caps["待核"] = 0
        valid = {k: v for k, v in caps.items() if v is not None}
        base = min(valid.values(), default=0)
        binding = [k for k, v in valid.items() if v == base]
        available = site.availability[i] if i < len(site.availability) else 100
        if available < 100:
            binding.append("检修降额")
        if plan.margin:
            binding.append("预留")
        factor = (available / 100) * (1 - plan.margin / 100)
        limit = base * factor
        well_caps = [v * factor for v in limits]
        premiums = [w.extraOut if demand >= 0 else w.extraIn for w in site.wells]
        cost = site.costOut if demand >= 0 else site.costIn
        if demand and limit and cost is None:
            notes["cost"] = "缺运行单价，费用目标暂停"
        days.append(Envelope(limit, well_caps, premiums, binding, cost, predicted))
    return Field(site, lower, upper, days, list(notes.values()))
