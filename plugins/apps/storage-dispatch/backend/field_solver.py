"""One direction per run. All well and station limits are frozen before the first day."""

from collections import defaultdict
from datetime import date, timedelta
from typing import Literal

from pydantic import Field, model_validator
from .models import Input, Name, Quantity
from .field_data import Direction, aggregate
from .field_economics import water_stats
from .field_optimization import EPS, FieldProblem

PENDING = "待核对"


class Boundary(Input):
    min: Quantity | None = None
    cap: Quantity | None = None
    ramp: Quantity | None = None
    pMin: Quantity | None = None
    pMax: Quantity | None = None
    energy: Quantity | None = None

    @model_validator(mode="after")
    def compatible(self):
        if self.cap is not None and self.min is not None and self.min > self.cap:
            raise ValueError("流量下限高于上限")
        if self.pMin is not None and self.pMax is not None and self.pMin > self.pMax:
            raise ValueError("压力下限高于上限")
        return self


class Node(Boundary):
    wells: list[Name] = Field(default_factory=list, max_length=500)
    station: Name | None = None
    pressure: Quantity | None = None
    curve: list[Quantity] | None = Field(default=None, min_length=1, max_length=31)

    @model_validator(mode="after")
    def members(self):
        if not self.station and not self.wells:
            raise ValueError("请选择接站归属或指定成员井")
        if self.station and self.wells:
            raise ValueError("按站归属和指定成员井不能同时设置，请保留一种")
        if len(set(self.wells)) != len(self.wells):
            raise ValueError("节点成员井重复，请核对")
        return self


class Control(Boundary):
    status: Literal["auto", "on", "off"] = "auto"
    water: Quantity | None = None
    energySource: Literal["manual", "nameplate"] | None = None
    station: Name | None = None
    cost: Quantity | None = None
    curve: list[Quantity] | None = Field(default=None, min_length=1, max_length=31)


class Study(Input):
    mode: Direction
    start: date
    targets: list[Quantity] = Field(default_factory=list, max_length=31)
    scenario: Literal["peak", "normal", "economic"] = "normal"
    peakDays: int = Field(default=7, ge=7, le=14, strict=True)
    nodes: dict[Name, Node] = Field(default_factory=dict, max_length=500)
    waterLimit: Quantity | None = None
    energyLimit: Quantity | None = None
    replay: bool = False
    window: int = Field(default=730, ge=7, le=3650)
    percentile: Literal[50, 75, 90, 95] = 90
    margin: float = Field(default=5, ge=0, le=100)
    trunk: Quantity | None = None
    budget: Quantity | None = None
    ramp: Quantity | None = None
    pMin: Quantity | None = None
    pMax: Quantity | None = None
    activeOnly: bool = True
    strict: bool = False
    empirical: bool = True
    stations: dict[Name, Quantity] = Field(default_factory=dict, max_length=100)
    controls: dict[Name, Control] = Field(default_factory=dict, max_length=500)

    @property
    def horizon(self):
        return self.peakDays if self.scenario == "peak" else len(self.targets)

    @model_validator(mode="after")
    def valid(self):
        if self.scenario == "peak" and self.replay:
            raise ValueError("冲峰能力测算不使用历史回放任务，请关闭回放")
        if not self.horizon:
            raise ValueError("请填写逐日目标")
        if self.mode == "out" and self.energyLimit is not None:
            raise ValueError("用电量上限仅适用于注气")
        if self.mode == "inj" and self.waterLimit is not None:
            raise ValueError("产水量上限仅适用于采气")
        if self.start.year < 1901 or self.start.year > 9998:
            raise ValueError("起始日期超出范围")
        if self.pMin is not None and self.pMax is not None and self.pMin > self.pMax:
            raise ValueError("油压下限高于上限，请检查油压筛选条件")
        for name, node in self.nodes.items():
            if node.curve is not None and len(node.curve) != self.horizon:
                raise ValueError(
                    f"节点 {name} 的每日上限曲线必须与计划天数 {self.horizon} 一致"
                )
        for w, c in self.controls.items():
            if c.curve is not None and len(c.curve) != self.horizon:
                raise ValueError(f"{w} 的外部预测曲线必须与计划天数一致")
        return self


def minimum(*values):
    return min((v for v in values if v is not None), default=None)


def screened(value, low, high):
    if value is None and (low is not None or high is not None):
        return "压力缺失"
    if (low is not None and value < low) or (high is not None and value > high):
        return "压力越界"
    return ""


def configure_nodes(plan, wells, stations, notes):
    assignment = {w["name"]: w["station"] for w in wells}
    nodes = []
    owners = defaultdict(list)
    membership = 0
    for name, cfg in plan.nodes.items():
        if cfg.station:
            if cfg.station not in stations:
                raise ValueError(f"节点 {name} 找不到接站 {cfg.station}")
            members = [w for w, s in assignment.items() if s == cfg.station]
        else:
            members = cfg.wells
            if unknown := set(members) - assignment.keys():
                raise ValueError(f"节点 {name} 找不到井号 {sorted(unknown)[0]}")
        membership += len(members)
        if membership * plan.horizon > 300000:
            raise ValueError("节点成员井日过多，请缩短计划或精简重复节点")
        reason = screened(cfg.pressure, cfg.pMin, cfg.pMax)
        if not reason and cfg.cap == 0:
            reason = "上限为零"
        if reason:
            if cfg.min:
                raise ValueError(f"节点 {name} {reason}停运，与节点下限冲突")
            notes.append(f"节点 {name} {reason}，停用 {len(members)} 口成员井。")
        node = {
            **cfg.model_dump(),
            "wells": members,
            "name": name,
            "count": len(members),
            "reason": reason,
            "limit": 0.0 if reason else cfg.cap,
        }
        nodes.append(node)
        for well in members:
            owners[well].append(node)
    excluded = []
    for well in wells:
        source = owners[well["name"]]
        values = {g["energy"] for g in source if g["energy"] is not None}
        if well["energy"] is None and values:
            if len(values) > 1:
                conflicts = "、".join(
                    g["name"] for g in source if g["energy"] is not None
                )
                raise ValueError(
                    f"{well['name']} 的节点 {conflicts} 单位电耗冲突，请核对或明确指定井级电耗"
                )
            well["energy"] = values.pop()
        if not well["reason"]:
            closed = next((g for g in source if g["reason"]), None)
            if closed:
                well["reason"] = closed["name"] + " · " + closed["reason"]
            elif plan.stations.get(well["station"]) == 0:
                well["reason"] = well["station"] + " · 站限为零"
            elif plan.waterLimit is not None and well["water"] is None:
                well["reason"] = "水气比缺失"
                excluded.append(well["name"])
            elif plan.energyLimit is not None and well["energy"] is None:
                well["reason"] = "单位电耗缺失"
                excluded.append(well["name"])
        if well["reason"]:
            well["limits"] = [0.0] * plan.horizon
    if excluded:
        resource = "水气比" if plan.mode == "out" else "单位电耗"
        notes.append(
            f"已设每日资源上限，缺少{resource}的井已退出分配 · " + "、".join(excluded)
        )
    return nodes


def prepare(data, plan, notes):
    import numpy as np

    if plan.mode not in data.modes:
        raise ValueError("本工程未导入所选方向的日报")
    source = data.modes[plan.mode]
    days = [plan.start + timedelta(days=t) for t in range(plan.horizon)]
    if len(source.rows) * len(days) > 6000:
        raise ValueError("单次最多 6000 井日，请缩短周期")
    if unknown := plan.controls.keys() - source.rows.keys():
        raise ValueError(f"找不到井号 {sorted(unknown)[0]}")
    totals, counts, _ = aggregate(source)
    cut = max(
        (d for d in counts if d < plan.start and d != source.truncated), default=None
    )
    if not cut:
        raise ValueError("起算日之前没有可用日报，请后移起算日")
    if plan.replay:
        for d in days:
            if d not in totals:
                raise ValueError(
                    f"{d} 无可核对的全库气量，请缩短回放区间或改用计划模式"
                )
    targets = [totals[d] for d in days] if plan.replay else plan.targets
    if plan.scenario == "peak":
        targets = [None] * plan.horizon
        notes.append(
            "冲峰按井、站、节点、干线及周期可用量测算，日目标不作为上限。恒定平台要求每天相同，窗口累计最大允许每日变化。"
        )
        if plan.budget is None:
            notes.append("未设周期可用量，冲峰结果未考虑可动用气量或剩余空间。")
    lower = cut - timedelta(days=plan.window - 1)
    controls = []
    byStation = defaultdict(lambda: defaultdict(float))
    known = set(data.network.stations if data.network else [])
    records = {}
    for well, readings in source.rows.items():
        pos = data.network.points.get(well) if data.network else None
        if pos and pos.station:
            known.add(pos.station)
        pre = [r for r in readings if lower <= r[0] <= cut and r[0] != source.truncated]
        recent = pre[-1] if pre else (None,) * 6
        _, last, _, p, casing, row = recent
        good = [
            r
            for r in pre
            if r[1] is not None and r[1] > 0 and (not source.hours or r[2] == 24)
        ]
        cfg = plan.controls.get(well, Control())
        station = cfg.station or (pos.station if pos else None) or PENDING
        if station != PENDING:
            for d, q, *_ in pre:
                if q and q > 0:
                    byStation[station][d] += q
        records[well] = {
            r[0]: r for r in readings if r[0] in days and r[0] != source.truncated
        }
        estimate = (
            float(np.percentile([r[1] for r in good], plan.percentile))
            if good
            else None
        )
        ref = max(0, last or 0) if recent[0] == cut else 0
        pmin = max((x for x in (cfg.pMin, plan.pMin) if x is not None), default=None)
        pmax = minimum(cfg.pMax, plan.pMax)
        if pmin is not None and pmax is not None and pmin > pmax:
            raise ValueError(f"{well} 井级与全库油压边界冲突")
        reason = ""
        if cfg.status == "off":
            reason = "手动停井"
        elif plan.strict and station == PENDING:
            reason = "接站待核"
        elif (pmin is not None or pmax is not None) and (
            p is None or p <= 0 or recent[0] != cut
        ):
            reason = "基准油压缺失"
        elif screened(p, pmin, pmax):
            reason = "油压筛除"
        elif plan.activeOnly and cfg.status == "auto" and not ref:
            reason = "基准日未见正量"
        elif cfg.curve is None and cfg.cap is None and estimate is None:
            reason = "无有效样本"
        limits = []
        for t in range(len(days)):
            value = cfg.curve[t] if cfg.curve is not None else estimate
            if cfg.cap is not None:
                value = cfg.cap if value is None else min(cfg.cap, value)
            limits.append(0.0 if reason else (value or 0) * (1 - plan.margin / 100))
        if not reason and not max(limits):
            reason = "可配上限为零"
        stats = (
            water_stats(source, well, lower, cut)
            if plan.mode == "out"
            else {"waterRate": None, "waterSamples": 0}
        )
        controls.append(
            dict(
                **stats,
                minimum=cfg.min or 0.0,
                ramp=minimum(cfg.ramp, plan.ramp),
                water=cfg.water if cfg.water is not None else stats["waterRate"],
                energy=cfg.energy,
                energySource=cfg.energySource,
                name=well,
                station=station,
                reassigned=cfg.station is not None,
                limits=limits,
                reason=reason,
                latest=recent[0],
                row=row,
                last=last,
                ref=ref,
                oil=p,
                casing=casing,
                samples=len(good),
                estimate=estimate,
                price=cfg.cost,
                external=cfg.curve is not None,
            )
        )
    groups = sorted(set(w["station"] for w in controls) | known)
    if unknown := plan.stations.keys() - set(groups):
        raise ValueError(f"请核对站名 {sorted(unknown)[0]}，当前工程无该站")
    stationInfo = []
    for g in groups:
        peak = max(byStation[g].values(), default=None)
        bound = plan.stations.get(g, peak if plan.empirical else None)
        stationInfo.append(
            dict(name=g, limit=bound, observed=peak, manual=g in plan.stations)
        )
    nodes = configure_nodes(plan, controls, groups, notes)
    if plan.mode == "inj" and any(
        w["energySource"] == "nameplate" and w["energy"] is not None for w in controls
    ):
        notes.append(
            "本方案使用铭牌参考单位电耗，按流量线性折算，未校正压比、负载率和实际运行效率。"
        )
    return days, targets, controls, stationInfo, cut, records, nodes


def summarize_day(problem, day, t, target, flow, prev, consumed, used, policy, nodes):
    """Recheck the returned schedule independently of the solver's sparse matrix."""
    import numpy as np

    plan = problem.plan
    caps = problem.caps[t].copy()
    if policy == "resource":
        caps[problem.missing] = 0
    total = float(flow.sum())
    if target is None:
        target = total
    binding = []
    if (
        not np.isfinite(flow).all()
        or total > target + EPS
        or (flow - caps).max() > EPS
        or (problem.floor - flow).max() > EPS
    ):
        raise ArithmeticError(f"{day} 配量复核未通过")
    if (flow - prev - problem.ramps).max() > EPS:
        raise ArithmeticError(f"{day} 单井日增量复核未通过")
    if (flow - prev - problem.ramps).max() >= -EPS:
        binding.append("单井日增量")
    if plan.budget is not None:
        if used > plan.budget + EPS:
            raise ArithmeticError(f"{day} 周期可用量复核未通过")
        if consumed >= plan.budget - EPS:
            binding.append("周期气量预算")
    if plan.trunk is not None:
        if total > plan.trunk + EPS:
            raise ArithmeticError(f"{day} 干线限量复核未通过")
        if total >= plan.trunk - EPS:
            binding.append("干线限量")
    metrics = {"water": None, "energy": None}
    if any(flow[j] > 0 for j in problem.missing):
        if policy == "resource" or problem.limit is not None:
            raise ArithmeticError(f"{day} 缺少{problem.label}系数，复核失败")
    else:
        value = float(flow @ problem.coeff)
        metrics[problem.key] = value
        if problem.limit is not None:
            if value > problem.limit + EPS:
                raise ArithmeticError(f"{day} {problem.label}复核未通过")
            if value >= problem.limit - EPS:
                binding.append("每日" + problem.label + "上限")
    if policy == "resource" and problem.missing:
        binding.append("仅用已知" + problem.label + "系数井")
    station_rows = []
    outages = []
    node_rows = []
    for g in problem.stations:
        raw = float(caps[g.members].sum())
        actual = float(flow[g.members].sum())
        eff = minimum(raw, g.cap)
        if actual > eff + EPS:
            raise ArithmeticError(f"{g.name} {day} 站限复核未通过")
        if g.cap is not None and actual >= g.cap - EPS:
            binding.append(g.name + "站限")
        station_rows.append(
            dict(name=g.name, flow=actual, capacity=eff, count=len(g.members))
        )
        if g.name != PENDING and g.members:
            post = problem.static(t, caps, g)
            outages.append(dict(name=g.name, remaining=post, gap=max(0, target - post)))
    for g, node in zip(problem.nodes, nodes):
        actual = float(flow[g.members].sum())
        increased = actual - float(prev[g.members].sum())
        limit = g.limit(t)
        reason = node["reason"] or ("当日上限为零" if limit == 0 else "")
        if (
            actual < g.minimum - EPS
            or (limit is not None and actual > limit + EPS)
            or (g.ramp is not None and increased > g.ramp + EPS)
        ):
            raise ArithmeticError(f"{g.name} {day} 节点限额复核未通过")
        if limit is not None and actual >= limit - EPS:
            binding.append(g.name + " · " + (reason or "节点上限"))
        if g.ramp is not None and increased >= g.ramp - EPS:
            binding.append(g.name + " · 日增量")
        node_rows.append(
            dict(
                name=g.name,
                flow=actual,
                count=len(g.members),
                limit=limit,
                reason=reason,
            )
        )
    if caps.sum() <= max(total, target) + EPS:
        binding.append("参配井合计上限")
    if total + EPS < target and not binding:
        binding.append("跨日调量约束")
    if plan.scenario != "peak" and total + EPS >= target:
        binding = []
    return dict(
        date=day,
        target=target,
        flow=total,
        gap=max(0, target - total),
        rates=flow.tolist(),
        stations=station_rows,
        nodes=node_rows,
        staticCapacity=problem.static(t, caps),
        binding=binding,
        remaining=max(0, plan.budget - used) if plan.budget is not None else None,
        peak=float(
            np.divide(flow, caps, out=np.zeros_like(flow), where=caps > 0).max()
        ),
        outages=outages,
        **metrics,
    )


def solve_field(data, plan):
    import numpy as np

    notes = []
    days, targets, wells, stations, cut, records, nodes = prepare(data, plan, notes)
    problem = FieldProblem(plan, targets, wells, stations, nodes)
    solutions = problem.solve(notes)
    reports = []
    for policy, x in solutions.items():
        results = []
        prev = problem.previous
        movement = errors = compared = 0
        used = 0.0
        consumed = float(x.sum())
        if policy == "firm" and np.ptp(x.sum(axis=1)) > EPS:
            raise ArithmeticError("持续冲峰平台复核未通过")
        for t, d in enumerate(days):
            flow = x[t]
            used += float(flow.sum())
            result = summarize_day(
                problem, d, t, targets[t], flow, prev, consumed, used, policy, nodes
            )
            truth = []
            for j, w in enumerate(wells):
                r = records[w["name"]].get(d)
                obs = (
                    r[1]
                    if plan.replay and r and r[1] is not None and r[1] >= 0
                    else None
                )
                if obs is not None:
                    errors += abs(float(flow[j]) - obs)
                    compared += 1
                truth.append(obs)
            movement += float(np.abs(flow - prev).sum())
            prev = flow
            results.append({**result, "observed": truth})
        metrics = {
            k: (
                sum(d[k] for d in results)
                if all(d[k] is not None for d in results)
                else None
            )
            for k in ["water", "energy"]
        }
        reports.append(
            dict(
                id=policy,
                days=results,
                change=movement,
                cost=(
                    sum(
                        float(x[:, j].sum()) * (w["price"] or 0)
                        for j, w in enumerate(wells)
                    )
                    if problem.priced
                    else None
                ),
                total=consumed,
                floorRate=min(d["flow"] for d in results),
                gap=sum(d["gap"] for d in results),
                peak=max(d["peak"] for d in results),
                mae=errors / compared if compared else None,
                pairs=compared,
                **metrics,
            )
        )
    return dict(
        cut=cut,
        wells=wells,
        stations=stations,
        nodes=nodes,
        results=reports,
        scenario=plan.scenario,
        notes=notes,
        version="0.3.0",
    )
