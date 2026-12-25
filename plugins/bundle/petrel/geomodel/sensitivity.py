"""In-memory sensitivity analysis of unresolved porosity units.

Evaluate uniform policies or user-supplied decisions for selected curves.
Never write to the source or a model directory or infer units from the result.
"""

import json

import numpy as np

from . import STAGES, attributes, digest, observations, parameters
from .geometry import cell_centers


def _context(directory):
    data = {"meta": {}}
    parent = None
    for name in STAGES[:7]:
        record = directory / (name + ".json")
        item = json.loads(record.read_text(encoding="utf-8"))
        arrays = directory / (name + ".npz")
        if (
            item["stage"] != name
            or item["parent"] != parent
            or item["sha256"] != digest(arrays)
            or item.get("horizons", [])
            != data.setdefault("horizons", item.get("horizons", []))
        ):
            raise ValueError("批次的前置记录不匹配，请从修改处重算。")
        data["meta"][name] = item
        with np.load(arrays, allow_pickle=False) as src:
            data[name] = dict(src)
        parent = digest(record)
    return data


def _measure(data, checked):
    props = data["properties"]
    controls = props["poro_controls"]
    return {
        "control_wells": len(np.unique(controls[:, 0])),
        "samples": int(controls[:, 5].sum()),
        "well_cells": len(controls),
        "active_cells": checked["active_cells"],
        "porosity_mean": checked["porosity_mean"],
        "pore_volume_m3": checked["pore_volume_m3"],
    }


def _change(data, alternative, base, current):
    reference = data["properties"]
    left = reference["actnum"]
    right = alternative["actnum"]
    both = left & right
    old, new = reference["poro"], alternative["poro"]
    difference = (new[both].astype(np.float64) - old[both].astype(np.float64)) * 100
    margin = max(np.finfo(old.dtype).eps, np.finfo(new.dtype).eps) * 100
    s = data["surfaces"]
    bulk = (
        cell_centers(np.diff(data["grid"]["z"], axis=0))
        * (s["x"][1] - s["x"][0])
        * (s["y"][1] - s["y"][0])
    )
    added = right & ~left
    removed = left & ~right
    common_delta = float(bulk[both] @ (difference / 100))
    gained = float(bulk[added] @ alternative["poro"][added])
    lost = float(bulk[removed] @ reference["poro"][removed])
    delta = current["pore_volume_m3"] - base["pore_volume_m3"]
    tolerance = max(
        1e-6, 1e-10 * max(base["pore_volume_m3"], current["pore_volume_m3"])
    )
    if not abs(common_delta + gained - lost - delta) <= tolerance:
        raise ValueError("共同格与活动范围的体积变化无法闭合，请复核网格。")
    return {
        "pore_delta_m3": delta,
        "pore_common_delta_m3": common_delta,
        "pore_added_m3": gained,
        "pore_removed_m3": lost,
        "common_cells": int(both.sum()),
        "added_cells": int((right & ~left).sum()),
        "removed_cells": int((left & ~right).sum()),
        "abs_mean_pp": float(np.mean(np.abs(difference))) if difference.size else None,
        "gt_1pp": int((np.abs(difference) > 1 + margin).sum()),
        "delta_pct": (current["pore_volume_m3"] / base["pore_volume_m3"] - 1) * 100,
    }


def _variant(source, data, policy, binding=""):
    args = parameters("logs", {"ambiguous_pros": policy, "well_units": binding})
    logs, report = observations.logs(source, data, args)
    for field in ("lith", "zones", "markers"):
        if not np.array_equal(logs[field], data["logs"][field]):
            raise ValueError("测井或分层与本批次不符，请核实资料并重新建模。")
    known = data["meta"]["logs"]["ambiguous_pros"]
    observed = report["ambiguous_pros"]

    def identity(issue):
        return [(r["well"], r["samples"], r["max_positive"]) for r in issue["details"]]

    if observed["wells"] != known["wells"] or identity(known) != identity(observed):
        raise ValueError("未核实单位的井或曲线已改变，请重新登记建模资料。")
    # Geometry never depends on the porosity curve. Keep the exact original
    # surfaces, masks and K interfaces and recompute both properties and QC.
    meta = dict(data["meta"], logs=dict(report, params=args))
    trial = dict(data, logs=logs, meta=meta)
    config = parameters("properties", meta["properties"]["params"])
    trial["properties"], info = attributes.properties(source, trial, config)
    meta["properties"] = dict(info, params=config)
    _, checked = attributes.qc(source, trial, {})
    if not checked["passed"] or checked["inverted_cells"]:
        raise ValueError("此口径未通过网格与属性检查。")
    return trial["properties"], _measure(trial, checked)


def _baseline(source, directory):
    data = _context(directory)
    issue = data["meta"]["logs"]["ambiguous_pros"]
    params = parameters("logs", data["meta"]["logs"]["params"])
    policy = params["ambiguous_pros"]
    if params.get("well_units"):
        codes = params["well_units"].split(":")[1]
        if (
            params["well_units"]
            != observations.unit_binding(source, issue["details"], codes)
            or issue["wells"] != len(codes)
            or any(
                r.get("policy") != observations.UNIT_CODES[c]
                for r, c in zip(issue["details"], codes)
            )
        ):
            raise ValueError("原批次的逐井设置与曲线不匹配，请核对第 3 步。")
        policy = "mixed"
    if issue["action"] != policy:
        raise ValueError("测井单位口径与本批次记录不符。")
    if not issue["wells"]:
        raise ValueError("本批次没有符合小值筛选条件的未标单位井。")
    _, checked = attributes.qc(source, data, {})
    if (
        not checked["passed"]
        or checked["pore_volume_m3"] <= 0
        or checked["inverted_cells"]
    ):
        raise ValueError("当前批次未通过网格与属性检查，请先核实第 7、8 步。")
    return data, issue, policy, _measure(data, checked)


def evaluate_selection(source, directory, selections):
    data, issue, policy, base = _baseline(source, directory)
    details = issue["details"]
    indices = {str(name): i for i, name in enumerate(data["wells"]["names"])}
    if (
        not 1 <= issue["wells"] <= 100
        or len(selections) != issue["wells"]
        or len(details) != len(selections)
        or len({r["well"] for r in details}) != len(details)
        or any(r["well"] not in indices for r in details)
    ):
        raise ValueError(
            "请为每口待核实井选择一次。逐井试算支持 1 至 100 口不重名的井。"
        )
    symbols = {v: k for k, v in observations.UNIT_CODES.items()}
    if any(not isinstance(v, str) or v not in symbols for v in selections):
        raise ValueError("只能选隔离、百分数或小数。")
    # Even uniform affirmative decisions on this screen are pinned to these
    # files. Never let a newly added curve inherit a positive conversion.
    clear = set(selections) == {"exclude"}
    binding = (
        ""
        if clear
        else observations.unit_binding(
            source, details, "".join(symbols[v] for v in selections)
        )
    )
    default = "exclude"
    props, stats = _variant(source, data, default, binding)

    def counts(values, i):
        pts = values["poro_controls"]
        matches = pts[pts[:, 0] == i]
        return {"samples": int(matches[:, 5].sum()), "well_cells": len(matches)}

    rows = []
    for item, choice in zip(details, selections):
        i = indices[item["well"]]
        rows.append(
            {
                "policy": choice,
                "before": counts(data["properties"], i),
                "after": counts(props, i),
            }
        )
    return {
        "current": policy,
        "rows": rows,
        "params": {"ambiguous_pros": default, "well_units": binding},
        **stats,
        **_change(data, props, base, stats),
    }


def evaluate_policies(source, directory):
    data, issue, policy, base = _baseline(source, directory)
    results = []
    if policy == "mixed":
        props = data["properties"]
        results.append(
            {
                "policy": "mixed",
                "available": True,
                **base,
                **_change(data, props, base, base),
            }
        )
    for option in ("exclude", "percent", "fraction"):
        if option == policy:
            props, stats = data["properties"], base
        else:
            try:
                props, stats = _variant(source, data, option)
            except attributes.NoPorositySupport:
                # A policy may leave no qualifying well. Do not turn missing
                # coverage into a zero pore volume or hide the remaining cases.
                results.append(
                    {
                        "policy": option,
                        "available": False,
                        "issue": "该口径下没有足够的孔隙度控制，请核对井控、搜索半径及上限。",
                    }
                )
                continue
        changes = _change(data, props, base, stats)
        results.append({"policy": option, "available": True, **stats, **changes})
    return {
        "current": policy,
        "wells": issue["wells"],
        "samples": issue["samples"],
        "max_porosity_pct": data["meta"]["properties"]["params"]["max_porosity_pct"],
        "variants": results,
    }
