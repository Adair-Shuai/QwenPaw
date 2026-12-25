"""Forward validation of a fixed well schedule in a lumped storage model."""

from .forecast import nodal_limit


def replay(field, plan, schedule):
    """Advance a well-mixed inventory by hourly midpoint integration.

    Rate commands are held through each day. Curtailment at one well is not
    redistributed, and the simulated inventory carries forward independently.
    """
    site = field.site
    if site.method != "nodal":
        return {"reason": "请选择稳态节点分析，并填写各井阻力参数"}
    if site.pressure is None or not site.slope or not site.wells:
        return {"reason": "需期初压力、压力斜率及井组资料"}
    change = 0.0
    rows = []
    for t, record in enumerate(schedule):
        producing = record["flow"] >= 0
        sign = 1 if producing else -1
        commands = []
        for well, assigned in zip(site.wells, record["wells"]):
            if abs(assigned["flow"]) <= 1e-10:
                continue
            if nodal_limit(site, well, producing) is None:
                return {"reason": f"第 {t+1} 天 {well.name} 缺有效节点参数"}
            commands.append((well, abs(assigned["flow"])))
        availability = site.availability[t] if t < len(site.availability) else 100
        factor = (availability / 100) * (1 - plan.margin / 100)

        def rate(delta):
            pressure = max(0, site.pressure + site.slope * delta)
            return sum(
                min(command, factor * nodal_limit(site, well, producing, pressure))
                for well, command in commands
            )

        initial = change
        for _ in range(24):
            midpoint = change - sign * rate(change) / 48
            change -= sign * rate(midpoint) / 24
            if field.lower is not None:
                change = max(change, field.lower)
            if field.upper is not None:
                change = min(change, field.upper)
        flow = initial - change
        rows.append(
            dict(
                flow=flow,
                loss=max(0, abs(record["flow"]) - abs(flow)),
                stock=site.stock + change if site.stock is not None else None,
                pressure=site.pressure + site.slope * change,
            )
        )
    return {"days": rows, "loss": sum(r["loss"] for r in rows)}
