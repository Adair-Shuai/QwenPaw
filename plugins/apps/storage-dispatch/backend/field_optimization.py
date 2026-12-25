"""Constrained field LP and independently bounded proportional benchmark.

Decision columns are non-negative well rates followed by absolute rate changes,
daily maximum utilization and one common firm rate. A station partitions wells.
An additional node may overlap other nodes, but no node creates additional gas.
"""

from dataclasses import dataclass
from datetime import timedelta

EPS = 1e-5


class Infeasible(ValueError):
    """An inconsistent input combination, separate from solver failure."""


@dataclass
class Group:
    name: str
    members: list[int]
    cap: float | None
    minimum: float = 0
    ramp: float | None = None
    curve: list[float] | None = None

    def limit(self, t):
        if self.curve is None:
            return self.cap
        return self.curve[t] if self.cap is None else min(self.cap, self.curve[t])


class FieldProblem:
    def __init__(self, plan, targets, wells, stations, nodes):
        import numpy as np

        self.plan = plan
        self.targets = targets
        self.n = len(wells)
        self.k = len(targets)
        self.size = self.n * self.k
        self.wells = wells
        self.caps = np.array([w["limits"] for w in wells], dtype=float).T
        self.floor = np.array([w["minimum"] for w in wells], dtype=float)
        self.previous = np.array([w["ref"] for w in wells], dtype=float)
        self.ramps = np.array(
            [w["ramp"] if w["ramp"] is not None else np.inf for w in wells]
        )
        self.stations = [
            Group(
                s["name"],
                [j for j, w in enumerate(wells) if w["station"] == s["name"]],
                s["limit"],
            )
            for s in stations
        ]
        indices = {w["name"]: j for j, w in enumerate(wells)}
        self.nodes = [
            Group(
                s["name"],
                [indices[w] for w in s["wells"]],
                s["limit"],
                s["min"] or 0,
                s["ramp"],
                s["curve"],
            )
            for s in nodes
        ]
        self.groups = self.stations + self.nodes
        self.key = "water" if plan.mode == "out" else "energy"
        self.label = "产水量" if self.key == "water" else "用电量"
        self.factor = "水气比" if self.key == "water" else "单位电耗"
        self.coeff = np.array([w[self.key] or 0.0 for w in wells])
        self.missing = [
            j
            for j, w in enumerate(wells)
            if w[self.key] is None and max(w["limits"]) > 0
        ]
        self.factors = {
            w[self.key]
            for w in wells
            if w[self.key] is not None and max(w["limits"]) > 0
        }
        self.limit = plan.waterLimit if plan.mode == "out" else plan.energyLimit
        self.priced = any(
            w["price"] is not None and max(w["limits"]) > 0 for w in wells
        ) and all(w["price"] is not None for w in wells if max(w["limits"]) > 0)
        self._static = {}
        self._check_inputs()

    def _check_inputs(self):
        """Report the original object and time whenever a direct conflict is known."""
        if (
            self.plan.budget is not None
            and self.floor.sum() * self.k > self.plan.budget + EPS
        ):
            raise Infeasible("各井下限合计超出周期可用量，请核对井下限或周期预算")
        if self.limit is not None and self.floor @ self.coeff > self.limit + EPS:
            raise Infeasible(f"各井下限合计超出每日{self.label}上限")
        for t, row in enumerate(self.caps):
            day = self.plan.start + timedelta(days=t)
            target = self.targets[t]
            for j, w in enumerate(self.wells):
                if self.floor[j] > row[j] + EPS:
                    raise Infeasible(
                        f"{day} {w['name']} 井下限超过可配上限，{w['reason'] or '请检查预留或能力曲线'}"
                    )
                if t == 0 and self.floor[j] > self.previous[j] + self.ramps[j] + EPS:
                    raise Infeasible(f"{day} {w['name']} 井下限与首日增量限制冲突")
            for name, b in [("干线限量", self.plan.trunk), ("当日目标", target)]:
                if b is not None and self.floor.sum() > b + EPS:
                    raise Infeasible(f"{day} 井下限合计超过{name}")
            for g in self.groups:
                limit = g.limit(t)
                if limit is not None and self.floor[g.members].sum() > limit + EPS:
                    raise Infeasible(f"{day} {g.name} 的井下限合计超过节点或站上限")
                if not g.minimum:
                    continue
                high = min(
                    v
                    for v in (limit, row[g.members].sum(), target, self.plan.trunk)
                    if v is not None
                )
                if g.ramp is not None and t == 0:
                    high = min(high, self.previous[g.members].sum() + g.ramp)
                if g.minimum > high + EPS:
                    raise Infeasible(
                        f"{day} {g.name} 节点日下限 {g.minimum:g} 超过可用上限 {high:g}"
                    )
                if (
                    self.plan.budget is not None
                    and g.minimum * self.k > self.plan.budget + EPS
                ):
                    raise Infeasible(f"{g.name} 节点下限超出周期可用量")

    def _solve(self, firm=False, mask_unknown=False):
        import numpy as np
        from scipy.optimize import linprog
        from scipy.sparse import coo_matrix

        n, k, size = self.n, self.k, self.size
        width = size * 2 + k + 1
        caps = self.caps
        if mask_unknown and self.missing:
            caps = self.caps.copy()
            caps[:, self.missing] = 0
            if (caps < self.floor).any():
                raise Infeasible("缺少系数的井设有强制下限")
        row, col, vals, rhs = [], [], [], []

        def add(terms, b):
            for j, a in terms:
                row.append(len(rhs))
                col.append(j)
                vals.append(a)
            rhs.append(b)

        if self.plan.budget is not None:
            add(((i, 1) for i in range(size)), self.plan.budget)
        for t, target in enumerate(self.targets):
            offset = t * n
            daily = [(j + offset, 1) for j in range(n)]
            for b in [target, self.plan.trunk]:
                if b is not None:
                    add(daily, b)
            if firm:
                # A common equality each day prevents a short spike from counting as firm supply.
                add(daily + [(width - 1, -1)], 0)
                add([(j, -1) for j, a in daily] + [(width - 1, 1)], 0)
            if self.limit is not None:
                add(
                    ((j + offset, c) for j, c in enumerate(self.coeff) if c), self.limit
                )
            for g in self.groups:
                js = g.members
                limit = g.limit(t)
                if limit is not None:
                    add(((j + offset, 1) for j in js), limit)
                if g.minimum:
                    add(((j + offset, -1) for j in js), -g.minimum)
                if g.ramp is not None:
                    terms = [(j + offset, 1) for j in js]
                    if t:
                        terms.extend((j + offset - n, -1) for j in js)
                    add(terms, g.ramp + (0 if t else self.previous[js].sum()))
            for j in range(n):
                i = offset + j
                add([(i, 1), (size * 2 + t, -caps[t, j])], 0)
                for sign in (1, -1):
                    before = [(i - n, -sign)] if t else []
                    b = 0 if t else sign * self.previous[j]
                    add([(i, sign), (i + size, -1)] + before, b)
                    if sign == 1 and np.isfinite(self.ramps[j]):
                        add([(i, 1)] + before, b + self.ramps[j])
        bounds = (
            list(zip(np.tile(self.floor, k), caps.ravel()))
            + [(0, None)] * size
            + [(0, 1)] * k
            + [(0, None if firm else 0)]
        )

        def run(obj):
            mat = coo_matrix((vals, (row, col)), shape=(len(rhs), width)).tocsr()
            result = linprog(
                obj,
                A_ub=mat,
                b_ub=rhs,
                bounds=bounds,
                method="highs",
                options={"time_limit": 15},
            )
            if result.status == 2:
                names = [g.name for g in self.nodes if g.minimum] + [
                    w["name"] for w in self.wells if w["minimum"]
                ]
                raise Infeasible(
                    "约束无法同时满足，请核对下限与节点、增量、周期限额的组合 · "
                    + "、".join(names[:8])
                )
            if not result.success:
                raise ArithmeticError(
                    f"求解器状态 {result.status}，请检查量级或缩短计划"
                )
            if (mat @ result.x - np.asarray(rhs)).max() > EPS:
                raise ArithmeticError("约束复核未通过，请检查输入量级")
            return result.x[:size].reshape(k, n).clip(min=0)

        obj = np.zeros(width)
        obj[:size] = -1
        delivered = run(obj)
        served = delivered.sum()
        add(((i, -1) for i in range(size)), -served)
        scale = max(1, served, self.previous.sum())
        solutions = {}
        if self.plan.scenario == "peak":
            keys = ["firm" if firm else "volume"]
        elif mask_unknown:
            keys = ["resource"]
        else:
            keys = ["balance", "smooth"] + (["cost"] if self.priced else [])
            if (
                self.plan.scenario == "economic"
                and not self.missing
                and self.caps.max() > 0
            ):
                keys.append("resource")
        for key in keys:
            obj[:] = 0
            if key == "cost":
                obj[:size] = np.tile([w["price"] or 0 for w in self.wells], k)
            elif key == "resource" and len(self.factors) > 1:
                obj[:size] = np.tile(self.coeff, k)
            else:
                obj[size : size * 2] = (1 if key == "smooth" else 0.01) / scale
                obj[size * 2 : size * 2 + k] = (0.0001 if key == "smooth" else 1) / k
            solutions[key] = run(obj)
        return solutions

    def solve(self, notes):
        if self.plan.scenario == "peak":
            # Overlapping hard minimum commitments can be attainable with a
            # changing daily profile and impossible at any fixed plateau.
            volume = self._solve()
            try:
                return {**self._solve(firm=True), **volume}
            except Infeasible as exc:
                notes.append(
                    f"窗口内不存在满足硬约束的恒定平台，仅显示最大累计量方案。{exc}"
                )
                return volume
        solutions = self._solve()
        if self.plan.scenario == "economic" and "resource" not in solutions:
            active = sum(max(w["limits"]) > 0 for w in self.wells)
            known = active - len(self.missing)
            if not known:
                notes.append(f"可用井缺少{self.factor}或已全部停用，仅展示常规策略。")
            else:
                names = "、".join(self.wells[j]["name"] for j in self.missing)
                notes.append(
                    f"{self.factor}覆盖 {known}/{active} 井。经济策略仅调配已知井，单独计算缺口，未覆盖井为 {names}。"
                )
                try:
                    solutions.update(self._solve(mask_unknown=True))
                except Infeasible as exc:
                    notes.append(f"仅用已知井无法满足硬下限，经济策略不可用。{exc}")
        if "resource" in solutions and len(self.factors) == 1:
            notes.append(
                f"经济策略参配井的{self.factor}相同，同等气量下{self.label}不随配量变化，按均衡负载分配。"
            )
        baseline = self._proportional()
        if baseline is None:
            notes.append("逐日比例基准无法满足硬下限，仅展示全周期可行策略。")
        else:
            solutions["proportional"] = baseline
        return solutions

    def _proportional(self):
        """Scale residual room only. Never reduce a hard well minimum."""
        import numpy as np

        prev = self.previous
        budget = self.plan.budget
        baseline = np.zeros_like(self.caps)
        for t, target in enumerate(self.targets):
            rest = np.minimum(self.caps[t], prev + self.ramps) - self.floor
            if rest.min() < -EPS:
                return None
            rest = rest.clip(min=0)
            for g in self.groups:
                js = g.members
                limits = []
                limit = g.limit(t)
                if limit is not None:
                    limits.append(limit)
                if g.ramp is not None:
                    limits.append(g.ramp + prev[js].sum())
                if not limits:
                    continue
                room = min(limits) - self.floor[js].sum()
                if room < -EPS:
                    return None
                if rest[js].sum() > max(0, room):
                    rest[js] *= max(0, room) / rest[js].sum()
            if self.limit is not None:
                room = self.limit - self.floor @ self.coeff
                total = rest @ self.coeff
                if total > max(room, 0):
                    rest *= max(room, 0) / total
            room = (
                min(x for x in (target, self.plan.trunk, budget) if x is not None)
                - self.floor.sum()
            )
            if budget is not None:
                room = min(room, budget - self.floor.sum() * (self.k - t))
            if room < -EPS:
                return None
            if rest.sum() > max(0, room):
                rest *= max(0, room) / rest.sum()
            flow = rest + self.floor
            if any(flow[g.members].sum() < g.minimum - EPS for g in self.nodes):
                return None
            baseline[t] = prev = flow
            if budget is not None:
                budget = max(0, budget - flow.sum())
        return baseline

    def static(self, t, limits, outage=None):
        """Daily upper envelope without minimum commitments, budget or ramps."""
        import numpy as np
        from scipy.optimize import linprog
        from scipy.sparse import coo_matrix

        caps = limits.copy()
        if outage is not None:
            caps[outage.members] = 0
        node_limits = tuple(g.limit(t) for g in self.nodes)
        key = (caps.tobytes(), node_limits)
        if key in self._static:
            return self._static[key]
        if self.limit is None and all(limit is None for limit in node_limits):
            result = sum(
                min(caps[g.members].sum(), g.cap if g.cap is not None else np.inf)
                for g in self.stations
            )
        else:
            row, col, val, rhs = [], [], [], []
            for g in self.groups:
                limit = g.limit(t)
                if limit is not None:
                    row.extend([len(rhs)] * len(g.members))
                    col.extend(g.members)
                    val.extend([1] * len(g.members))
                    rhs.append(limit)
            if self.limit is not None:
                row.extend([len(rhs)] * self.n)
                col.extend(range(self.n))
                val.extend(self.coeff)
                rhs.append(self.limit)
            mat = coo_matrix((val, (row, col)), shape=(len(rhs), self.n)).tocsr()
            res = linprog(
                -np.ones(self.n),
                A_ub=mat,
                b_ub=rhs,
                bounds=[(0, c) for c in caps],
                method="highs",
                options={"time_limit": 10},
            )
            if not res.success:
                raise ArithmeticError("单日能力筛查未收敛，请核对限额")
            result = max(0, -res.fun)
        if self.plan.trunk is not None:
            result = min(result, self.plan.trunk)
        self._static[key] = float(result)
        return float(result)
