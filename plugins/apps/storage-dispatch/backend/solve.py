"""Single-commodity daily planning. All policies use the same physical bounds."""

from dataclasses import replace
from datetime import timedelta
from hashlib import sha256
from math import isfinite

from .forecast import prepare, nodal_limit
from .replay import replay

EPS = 1e-6


def available(field, day, delta, producing):
    cap = field.days[day].limit
    if field.days[day].sustainable is not None:
        cap = min(cap, field.days[day].sustainable)
    if producing and field.lower is not None:
        cap = min(cap, delta - field.lower)
    if not producing and field.upper is not None:
        cap = min(cap, field.upper - delta)
    return max(0, cap)


def pressure_envelope(field, plan, t, delta):
    """Find the largest constant rate sustainable through the end of this day."""
    day = field.days[t]
    site = field.site
    producing = plan.demand[t] >= 0
    sign = 1 if producing else -1
    ceiling = available(field, t, delta, producing)
    if not ceiling or not plan.demand[t]:
        return day
    factor = (site.availability[t] / 100 if t < len(site.availability) else 1) * (
        1 - plan.margin / 100
    )

    def capacities(rate):
        pressure = max(0, site.pressure + site.slope * (delta - sign * rate))
        return [
            (
                min(limit, factor * nodal_limit(site, well, producing, pressure))
                if limit
                else 0
            )
            for well, limit in zip(site.wells, day.wells)
        ]

    # Nodal deliverability is non-increasing with the volume committed.
    low, high = 0.0, ceiling
    if sum(capacities(high)) >= high:
        low = high
    else:
        for _ in range(48):
            mid = (low + high) / 2
            if sum(capacities(mid)) >= mid:
                low = mid
            else:
                high = mid
    return replace(
        day, wells=capacities(low), sustainable=low if low < ceiling - EPS else None
    )


def supports_pressure(plan, fields):
    for f in fields:
        site = f.site
        if (
            site.method != "nodal"
            or not site.slope
            or site.pressure is None
            or not site.wells
        ):
            return False
        for target, day in zip(plan.demand, f.days):
            if target and any(
                q and nodal_limit(site, w, target > 0) is None
                for w, q in zip(site.wells, day.wells)
            ):
                return False
    return True


def proportional(plan, fields, dynamic=False):
    delta = [0.0] * len(fields)
    schedule = []
    for t, target in enumerate(plan.demand):
        if dynamic:
            for i, field in enumerate(fields):
                field.days[t] = pressure_envelope(field, plan, t, delta[i])
        limits = [available(f, t, delta[i], target >= 0) for i, f in enumerate(fields)]
        total = sum(limits)
        amount = min(abs(target), plan.trunk) if plan.trunk is not None else abs(target)
        ratio = min(1, amount / total) if total else 0
        row = [cap * ratio for cap in limits]
        for i, rate in enumerate(row):
            delta[i] += -rate if target >= 0 else rate
        schedule.append(row)
    return schedule


def linear(plan, fields, cost_enabled):
    """Maximize weighted service, then minimize cost and peak daily loading."""
    import numpy as np
    from scipy.optimize import linprog
    from scipy.sparse import coo_matrix, vstack

    n, horizon = len(fields), len(plan.demand)
    size = n * horizon
    # [unsigned flow per site-day, cumulative inventory change, day utilization]
    bounds = [(0, f.days[t].limit) for t in range(horizon) for f in fields]
    bounds.extend((f.lower, f.upper) for _ in range(horizon) for f in fields)
    bounds.extend([(0, 1)] * horizon)
    # Identically priced wells can be aggregated exactly and split pro rata.
    # For distinct prices jointly optimize the wells and their site's volume.
    blocks = {}
    for t in range(horizon):
        for i, f in enumerate(fields):
            day = f.days[t]
            if day.limit and any(day.premiums) and cost_enabled[t]:
                blocks[t * n + i] = len(bounds)
                bounds.append((0, 1))
                bounds.extend((0, q) for q in day.wells)
    width = len(bounds)
    service = np.zeros(width)
    expense = np.zeros(width)
    risk = np.zeros(width)
    max_target = max(map(abs, plan.demand)) or 1
    inequalities, balance = [], []
    rhs = [0.0] * (horizon + size)
    equations = size
    normalizer = 0
    for t, target in enumerate(plan.demand):
        rhs[t] = min(abs(target), plan.trunk) if plan.trunk is not None else abs(target)
        max_price = 0
        risk[2 * size + t] = 1 / horizon
        for i, f in enumerate(fields):
            k = t * n + i
            cap = f.days[t].limit
            service[k] = -1 - plan.peak * abs(target) / max_target
            expense[k] = (f.days[t].cost or 0) if cost_enabled[t] else 0
            price = expense[k]
            if k in blocks:
                offset = blocks[k]
                risk[offset] = 1 / (horizon * n)
                balance.append((equations, k, -1))
                day = f.days[t]
                for j, limit in enumerate(day.wells):
                    column = offset + 1 + j
                    balance.append((equations, column, 1))
                    expense[column] = day.premiums[j]
                    inequalities.extend(
                        [(len(rhs), column, 1), (len(rhs), offset, -limit)]
                    )
                    rhs.append(0)
                price += max(day.premiums)
                equations += 1
            if cap:
                max_price = max(max_price, price)
            inequalities.append((t, k, 1))
            if cap:
                inequalities.extend(
                    [(horizon + k, k, 1), (horizon + k, 2 * size + t, -cap)]
                )
            balance.extend([(k, size + k, 1), (k, k, 1 if target >= 0 else -1)])
            if t:
                balance.append((k, size + k - n, -1))
        normalizer += abs(target) * max_price

    def sparse(entries, rows):
        r, c, data = zip(*entries)
        return coo_matrix((data, (r, c)), shape=(rows, width)).tocsr()

    matrix = sparse(inequalities, len(rhs))
    equalities = sparse(balance, equations)

    def optimize(objective, constraints, limits):
        result = linprog(
            objective,
            A_ub=constraints,
            b_ub=limits,
            A_eq=equalities,
            b_eq=np.zeros(equations),
            bounds=bounds,
            method="highs",
            options={"time_limit": 15},
        )
        if not result.success:
            raise ArithmeticError(
                f"求解器状态 {result.status}，请检查量级或缩短计划周期"
            )
        return result

    first = optimize(service, matrix, rhs)
    matrix = vstack([matrix, service.reshape(1, -1)])
    rhs.append(first.fun)
    solutions = {}
    for name, weight in [
        ("balanced", plan.economy / 100),
        ("economic", 1),
        ("reserve", 0),
    ]:
        if not normalizer:
            weight = 0
        if weight not in solutions:
            objective = weight * expense / (normalizer or 1) + (1 - weight) * risk
            result = optimize(objective, matrix, rhs)
            rows = result.x[:size].reshape(horizon, n).tolist()
            allocations = {}
            for k, offset in blocks.items():
                t, i = divmod(k, n)
                count = len(fields[i].site.wells)
                allocations[t, i] = result.x[offset + 1 : offset + 1 + count].tolist()
            solutions[weight] = rows, allocations
        yield name, *solutions[weight]


def evaluate(plan, fields, name, schedule, allocations=None):
    delta = [0.0] * len(fields)
    daily = []
    total_cost = gap = produced = injected = 0.0
    complete = True
    peak_load = 0.0
    for t, (target, rates) in enumerate(zip(plan.demand, schedule)):
        producing = target >= 0
        records = []
        sign = 1 if producing else -1
        for i, (f, raw) in enumerate(zip(fields, rates)):
            site, envelope = f.site, f.days[t]
            cap = available(f, t, delta[i], producing)
            if not isfinite(raw) or raw < -EPS or raw > cap + EPS:
                raise ArithmeticError(f"{site.name} 第 {t+1} 天越过能力或库存约束")
            rate = max(0, min(raw, cap))
            delta[i] -= sign * rate
            load = rate / envelope.limit if envelope.limit else 0
            peak_load = max(peak_load, load)
            if rate > EPS and envelope.cost is None:
                complete = False
            # 万方 × 元/方 = 万元
            cost = rate * envelope.cost if envelope.cost is not None else None
            stock = site.stock + delta[i] if site.stock is not None else None
            pressure = None
            if site.pressure is not None and site.slope:
                pressure = site.pressure + site.slope * delta[i]
            binding = []
            if abs(rate - cap) < EPS and target:
                if envelope.sustainable is not None:
                    binding.append("动态井限")
                if abs(cap - envelope.limit) < EPS:
                    binding.extend(envelope.binding)
                if (
                    stock is not None
                    and abs(
                        stock - ((site.floor or 0) if producing else site.ceiling or 0)
                    )
                    < EPS
                ):
                    binding.append("库存")
                boundary = (site.pMin or 0) if producing else site.pMax
                if (
                    pressure is not None
                    and boundary is not None
                    and abs(pressure - boundary) < EPS
                ):
                    binding.append("压力")
            well_total = sum(envelope.wells)
            wells = []
            split = (allocations or {}).get((t, i))
            for j, well in enumerate(site.wells):
                limit = envelope.wells[j] if envelope.wells else 0
                allocation = rate * limit / well_total if well_total else 0
                if split is not None:
                    allocation = split[j]
                if (
                    not isfinite(allocation)
                    or allocation < -EPS
                    or allocation > limit + EPS
                ):
                    raise ArithmeticError(
                        f"{site.name} / {well.name} 第 {t+1} 天井限复核失败"
                    )
                extra = allocation * envelope.premiums[j]
                if cost is not None:
                    cost += extra
                wells.append(
                    dict(
                        name=well.name, flow=sign * allocation, limit=limit, extra=extra
                    )
                )
            if wells and abs(sum(w["flow"] for w in wells) - sign * rate) > EPS:
                raise ArithmeticError(f"{site.name} 第 {t+1} 天井库平衡复核失败")
            total_cost += cost or 0
            records.append(
                dict(
                    name=site.name,
                    flow=sign * rate,
                    stock=stock,
                    delta=delta[i],
                    pressure=pressure,
                    capacity=cap,
                    predicted=envelope.predicted,
                    load=load,
                    binding=binding,
                    cost=cost,
                    wells=wells,
                )
            )
        actual = sum(r["flow"] for r in records)
        residual = abs(target) - abs(actual)
        if residual < -EPS or (
            plan.trunk is not None and abs(actual) > plan.trunk + EPS
        ):
            raise ArithmeticError("日计划复核未通过，请检查目标量与干线限额")
        gap += max(0, residual)
        produced += max(0, actual)
        injected += max(0, -actual)
        # A single-day outage at the start of this day; do not carry its
        # counterfactual inventory into tomorrow's independent stress test.
        largest = max(records, key=lambda item: item["capacity"])
        remaining = sum(r["capacity"] for r in records if r is not largest)
        if plan.trunk is not None:
            remaining = min(remaining, plan.trunk)
        daily.append(
            dict(
                date=(plan.start + timedelta(days=t)).isoformat(),
                target=target,
                actual=actual,
                gap=max(0, residual),
                outage=dict(
                    site=largest["name"],
                    remaining=remaining,
                    gap=max(0, abs(target) - remaining),
                ),
                sites=records,
                trunkBound=plan.trunk is not None
                and abs(abs(actual) - plan.trunk) < EPS,
            )
        )
    validation = [
        replay(field, plan, [d["sites"][i] for d in daily])
        for i, field in enumerate(fields)
    ]
    replay_gap = None
    if all("loss" in checked for checked in validation):
        replay_gap = gap + sum(checked["loss"] for checked in validation)
    return dict(
        id=name,
        days=daily,
        cost=total_cost if complete else None,
        gap=gap,
        out=produced,
        inj=injected,
        peakLoad=peak_load,
        replay=validation,
        replayGap=replay_gap,
    )


def solve(plan):
    digest = sha256(plan.model_dump_json().encode()).hexdigest()
    testing = plan.mode != "target"
    if testing:
        # Only the sign is used to select directional forecast inputs.
        sign = 1 if plan.mode == "withdrawal" else -1
        plan = plan.model_copy(
            update={"demand": [sign] * plan.horizon, "provisional": False, "peak": 0}
        )
    fields = [prepare(s, plan) for s in plan.sites if s.enabled]
    if testing:
        envelope = [sum(f.days[t].limit for f in fields) for t in range(plan.horizon)]
        plan = plan.model_copy(update={"demand": [sign * v for v in envelope]})
    notes = [{"site": f.site.name, "items": f.notes} for f in fields if f.notes]
    general = []
    if plan.trunk is None:
        general.append("干线输送能力未校核")
    if not plan.standard.strip():
        general.append("气量标况待确认，暂按全部输入同一标况计算")
    cost_enabled = [
        all(f.days[t].cost is not None or not f.days[t].limit for f in fields)
        for t in range(len(plan.demand))
    ]
    if not all(cost_enabled):
        # With inventory coupling, zeroing just the missing days would reward
        # shifting volumes into days whose true prices are unknown.
        cost_enabled = [False] * len(plan.demand)
        general.append("单价不全，周期费用目标暂停，各优化策略按供需与负载求解")
    if general:
        notes.insert(0, {"site": "全局", "items": general})
    results = [
        evaluate(plan, fields, key, rows, allocations)
        for key, rows, allocations in linear(plan, fields, cost_enabled)
    ]
    if supports_pressure(plan, fields):
        dynamic_fields = [replace(field, days=list(field.days)) for field in fields]
        rows = proportional(plan, dynamic_fields, dynamic=True)
        results.append(evaluate(plan, dynamic_fields, "pressure", rows))
    results.append(evaluate(plan, fields, "proportional", proportional(plan, fields)))
    return {
        "digest": digest,
        "mode": plan.mode,
        "version": "0.3.0",
        "notes": notes,
        "results": results,
    }
