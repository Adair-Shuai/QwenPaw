"""Agent-scoped, local-only branches of the existing depth-model pipeline.

No dispatch by operation name, scripts, external paths or host connection.
Branches share only a verified, read-only checkpoint.  Nothing is published
until the original inputs and the new checkpoint have been rechecked.
"""

import json
import math
import operator
import os
import re
import shutil
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from . import geology, geomodel, studio
from .geology import STAGES, Issue

_RUNNING = threading.Lock()
_MAX_ITEMS = 8
# Windows FILE_ATTRIBUTE_OFFLINE, RECALL_ON_OPEN and RECALL_ON_DATA_ACCESS.
_NONRESIDENT = 0x1000 | 0x40000 | 0x400000
_OPS = {
    ">=": operator.ge,
    "<=": operator.le,
    ">": operator.gt,
    "<": operator.lt,
    "==": operator.eq,
    "!=": operator.ne,
}
_KEY = r"[A-Za-z][A-Za-z0-9_]{0,39}"
_MEASURES = {
    "wells": "wells x_prefix shared_xy duplicates",
    "trajectories": "trajectories stations unmatched invalid_stations vertical_start_assumed",
    "logs": "markers conflicting_markers pros.samples pros.wells lith.samples lith.wells ambiguous_pros.wells",
    "surfaces": "nx ny dx_m dy_m top.zone base.zone top.ties base.ties top.tie_mae_m base.tie_mae_m",
    "constraints": "faults sticks fault_segments",
    "grid": "nz active_cells active_columns thin_pillars inverted_input_pillars min_thickness_m",
    "properties": "active_cells poro.wells poro.samples poro.well_cells poro.unsupported lith.wells lith.samples lith.well_cells lith.unsupported",
    "qc": "passed active_cells total_cells inverted_cells min_cell_thickness_m porosity_min porosity_max porosity_mean pore_volume_m3 bulk_volume_m3 warning_count",
    "export": "nx ny nz well_stations batch_sha256",
    "well": "poro_cells lith_cells poro_samples lith_samples",
}


def _require(ok, target, message="请核对组合定义的字段、格式及范围。"):
    if not ok:
        raise Issue("INVALID_COMPOSITION", message, target)


def _match(pattern, value):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


def _scalar(v):
    if type(v) in (int, float):
        return -1e18 <= v <= 1e18 and math.isfinite(v)
    return type(v) is bool or _match(r"[^\x00-\x1f]{0,256}", v)


def _object(obj, keys, target):
    _require(isinstance(obj, dict) and set(obj).issubset(keys), target)


def _steps(config):
    start, end = config.get("start"), config.get("end")
    _require(
        start in STAGES and end in STAGES and STAGES.index(start) <= STAGES.index(end),
        "start",
        "请选择连续且顺序正确的本地建模阶段。",
    )
    return STAGES[STAGES.index(start) : STAGES.index(end) + 1]


def _ref(ref, target, available):
    """Validate a small typed namespace. Never traverse arbitrary JSON paths."""
    _require(isinstance(ref, str) and len(ref) <= 100, target)
    first, _, tail = ref.partition(".")
    if first == "item":
        ok = tail in ("id", "label", "well", "top", "base", "value") or _match(
            r"value\." + _KEY, tail
        )
    elif first == "source" and tail in ("dataset", "run_id", "stage"):
        ok = True
    else:
        if first == "source":
            first, _, tail = tail.partition(".")
            available = STAGES
        if first == "well":
            ok = "properties" in available and tail in _MEASURES["well"].split()
        elif first in available:
            ok = tail in _MEASURES[first].split() or (
                tail.startswith("params.")
                and tail[7:] in geomodel._LIMITS.get(first, {})
            )
        else:
            ok = False
    _require(
        ok, target, f"不支持引用 {ref}。请使用选定批次、循环项或已完成的前序阶段字段。"
    )


def _parameters(params, stages, target):
    _object(params, stages, target)
    for stage, values in params.items():
        fields = geomodel._LIMITS.get(stage, {})
        prefix = f"{target}.{stage}"
        available = STAGES[: STAGES.index(stage)]
        if isinstance(values, dict) and set(values) == {"ref"}:
            _require(
                values["ref"] in ("item.value", f"source.{stage}.params"),
                prefix,
                "整组参数请引用同阶段的来源参数或本循环项的参数对象。",
            )
            continue
        _object(values, fields, prefix)
        for key, raw in values.items():
            name = prefix + "." + key
            if isinstance(raw, dict):
                _object(raw, {"ref"}, name)
                _ref(raw.get("ref"), name, available)
                continue
            # Inter-field constraints are checked by the engine *after*
            # applying checkpoint, shared and individual parameters.
            rule = fields[key]
            kind = type(rule[0])
            if kind is bool:
                valid = type(raw) is bool
            elif kind is str:
                valid = _match(rule[1], raw)
            else:
                valid = (
                    type(raw) is kind or (kind is float and type(raw) is int)
                ) and rule[1] <= raw <= rule[2]
            _require(valid, name, f"{stage}.{key} 参数类型、格式或范围错误。")


def validate_config(config):
    """Check a saveable definition without looking at permissions or files."""
    _object(
        config,
        {
            "dataset",
            "checkpoint",
            "start",
            "end",
            "params",
            "items",
            "conditions",
            "workers",
        },
        "config",
    )
    try:
        size = len(json.dumps(config, ensure_ascii=False, allow_nan=False).encode())
    except (ValueError, TypeError, RecursionError) as exc:
        raise Issue(
            "INVALID_COMPOSITION", "组合定义必须为有限的 JSON。", "config"
        ) from exc
    _require(size <= 65536, "config", "组合定义不得超过 64 KiB。")
    _require(
        _match(r"geo-[0-9a-f]{16}", config.get("dataset")),
        "dataset",
        "请选择当前专家登记的数据集。",
    )
    _require(
        _match(r"[a-f0-9]{16}", config.get("checkpoint")),
        "checkpoint",
        "请明确选择已校验的历史批次。",
    )
    stages = _steps(config)
    workers = config.get("workers", 1)
    _require(
        type(workers) is int and 1 <= workers <= 2, "workers", "并行度仅可设为 1 或 2。"
    )
    _parameters(config.get("params", {}), stages, "params")
    items = config.get("items")
    _require(
        isinstance(items, list) and 1 <= len(items) <= _MAX_ITEMS,
        "items",
        "每次请配置 1 至 8 个方案。",
    )
    seen = set()
    for index, item in enumerate(items):
        target = f"items.{index}"
        _object(item, {"id", "label", "top", "base", "well", "value", "params"}, target)
        key = item.get("id")
        _require(
            _match(r"[a-zA-Z0-9_-]{1,40}", key) and key not in seen,
            target + ".id",
            "方案 ID 须唯一，只能包含字母、数字、下划线或连字符。",
        )
        seen.add(key)
        _require(
            _match(r"[^\x00-\x1f]{1,80}", item.get("label", key)), target + ".label"
        )
        if "well" in item:
            _require(
                _match(r"[\w.-]{1,70}", item["well"])
                and STAGES.index(stages[-1]) >= STAGES.index("properties"),
                target + ".well",
                "按井核对需填写登记井名，且至少执行到属性阶段。",
            )
        if "top" in item or "base" in item:
            _require(
                "surfaces" in stages
                and all(_match(r"d[1-7]-1", item.get(k)) for k in ("top", "base"))
                and item["top"] < item["base"],
                target + ".top",
                "按层循环需包含构造面阶段，顶底层按从浅到深排列。",
            )
        val = item.get("value", "")
        if isinstance(val, dict):
            _require(
                1 <= len(val) <= 16
                and all(_match(_KEY, k) and _scalar(v) for k, v in val.items()),
                target + ".value",
            )
        else:
            _require(_scalar(val), target + ".value")
        _parameters(item.get("params", {}), stages, target + ".params")
    conditions = config.get("conditions", [])
    _require(
        isinstance(conditions, list) and len(conditions) <= 8,
        "conditions",
        "最多设置 8 条通过条件。",
    )
    before_export = STAGES[: min(STAGES.index("export"), STAGES.index(stages[-1]) + 1)]
    for index, rule in enumerate(conditions):
        target = f"conditions.{index}"
        _object(rule, {"ref", "op", "value"}, target)
        _ref(rule.get("ref"), target + ".ref", before_export)
        _require(
            rule["ref"].split(".")[0] not in ("source", "item")
            and isinstance(rule.get("op"), str)
            and rule["op"] in _OPS,
            target,
        )
        value = rule.get("value")
        if isinstance(value, dict):
            _object(value, {"ref"}, target)
            _ref(value.get("ref"), target + ".value", before_export)
        else:
            _require(_scalar(value), target + ".value")
    return config


def _receipt(stage, result):
    # Canonical JSON omits some settings when they match engine defaults.
    # Variable references must still see their actual typed effective values.
    fields = geomodel._LIMITS.get(stage, {})
    params = {k: result["params"].get(k, rule[0]) for k, rule in fields.items()}
    info = dict(result, params=params)
    if stage == "qc":
        info["warning_count"] = len(result["warnings"])
    return info


def _checkpoint(folder, source, key, required):
    directory = geology._batch(folder, key)
    manifest = directory / "run.json"
    if manifest.is_file() and geology._blocked(manifest):
        raise Issue("INVALID_CHECKPOINT", "批次回执不能是链接。", "checkpoint")
    record = geology._record(directory)
    last = record.get("stage")
    msg = "批次回执与计算结果不一致，请重新选择已复核的历史批次。"
    if last not in STAGES or set(record["params"]) != set(
        STAGES[: STAGES.index(last) + 1]
    ):
        raise Issue("INVALID_CHECKPOINT", msg, "checkpoint")
    # Source variables may explicitly refer to a later result of the parent.
    # Check the entire source, not just files copied into the new run.
    stages = STAGES[: STAGES.index(last) + 1]
    geology._verify(folder, source, record, tuple(dict.fromkeys(stages + required)))
    results = {"dataset": source["dataset"], "run_id": key, "stage": last}
    parent = None
    for stage in stages:
        name = stage + ".json"
        data = geology._read(directory / name)
        if (
            not isinstance(data, dict)
            or data.get("stage") != stage
            or data.get("parent") != parent
            or data.get("horizons", []) != source.get("horizons", [])
            or data.get("params") != record["params"][stage]
            or geomodel.parameters(stage, data["params"]) != data["params"]
            or (
                stage not in ("qc", "export")
                and data.get("sha256") != record["hashes"][stage + ".npz"]
            )
            or (stage == "qc" and data.get("passed") is not True)
        ):
            raise Issue("INVALID_CHECKPOINT", msg, "checkpoint", stage=stage)
        parent = record["hashes"][name]
        results[stage] = _receipt(stage, data)
    return directory, record, results


def _nonresident(path):
    """Inspect local attributes before a full digest could hydrate cloud files."""
    if os.name != "nt":
        return 0
    missing = visited = 0
    stack = [path]
    while stack:
        current = stack.pop()
        if getattr(current.lstat(), "st_file_attributes", 0) & _NONRESIDENT:
            raise Issue(
                "SOURCE_NOT_LOCAL",
                "资料目录未完整驻留本机，无法核对目录清单。请确认本地可用后重试。",
                "dataset",
            )
        if geology._blocked(current):
            raise Issue(
                "LINKED_SOURCE", "原始资料中存在链接，请检查数据目录。", "dataset"
            )
        with os.scandir(current) as entries:
            for child in entries:
                visited += 1
                if visited > 90000:
                    raise Issue(
                        "DATASET_TOO_LARGE", "条目过多，请选择具体建模目录。", "dataset"
                    )
                if child.is_dir(follow_symlinks=False):
                    stack.append(Path(child.path))
                elif (
                    child.stat(follow_symlinks=False).st_file_attributes & _NONRESIDENT
                ):
                    missing += 1
    return missing


def _audit(source, path, allow_checkpoint):
    missing = _nonresident(path)
    if not missing:
        geology._audit(source, path, True)
        return {
            "source_validation": "full",
            "note": "已核对原始资料和历史批次的完整摘要。",
        }
    if not allow_checkpoint:
        raise Issue(
            "SOURCE_NOT_LOCAL",
            f"原始资料有 {missing} 个文件标为离线或按需下载。此范围需核实完整内容，请先确认本机可用，再复核该数据集并重试。",
            "dataset",
            nonresident=missing,
        )
    # Only the array-only kernels qualify. They read the verified run, not
    # the original tables. Keep the normal count, size and timestamp checks.
    geology._audit(source, path, False)
    return {
        "source_validation": "checkpoint",
        "nonresident": missing,
        "note": f"原资料有 {missing} 个文件标为离线或按需下载。仅使用归档批次计算，已核对批次全部摘要及原始文件名、大小、修改时间，未重读原始资料内容。",
    }


def _well(directory, name, controls):
    """Report contributions to the zone model, without altering the well set."""
    import numpy as np

    with np.load(directory / "wells.npz", allow_pickle=False) as wells:
        found = np.flatnonzero(wells["names"] == name.upper())
    if len(found) != 1:
        raise Issue(
            "COMPOSITION_WELL", f"井头中未找到唯一的 {name}。请核对井名。", "well"
        )
    result = {}
    if controls:
        with np.load(directory / "properties.npz", allow_pickle=False) as prop:
            for key in ("poro", "lith"):
                points = prop[key + "_controls"]
                selected = points[points[:, 0] == found[0]]
                result[key + "_cells"] = len(selected)
                result[key + "_samples"] = int(selected[:, 5].sum())
    return result


def _resolve(raw, env, *, preview=False, as_object=False):
    if not isinstance(raw, dict):
        return raw
    ref = raw["ref"]
    first, *keys = ref.split(".")
    if first == "well" and "well" not in env["item"]:
        raise Issue("COMPOSITION_WELL", "引用单井控制点前请为此方案指定井名。", "well")
    # During preview, historical results from a stage being recomputed are
    # available only as source.*. Never substitute them for future receipts.
    if first not in env and preview and first in (*STAGES, "well"):
        return raw
    value = env.get(first)
    for key in keys:
        value = value.get(key) if isinstance(value, dict) else None
    valid = isinstance(value, dict) if as_object else _scalar(value)
    if valid:
        return value
    raise Issue(
        "COMPOSITION_REFERENCE",
        f"{ref} 缺失或类型不匹配，请核对循环项及上游结果。",
        ref,
    )


def _options(config, env, stage, preview):
    item = env["item"]
    params = dict(env["source"].get(stage, {}).get("params", {}))
    for layer in (config, item):
        overlay = layer.get("params", {}).get(stage, {})
        if "ref" in overlay:
            values = _resolve(overlay, env, preview=preview, as_object=True)
            if not set(values).issubset(geomodel._LIMITS.get(stage, {})):
                raise Issue(
                    "COMPOSITION_REFERENCE",
                    "整组参数必须与所选建模阶段匹配。",
                    overlay["ref"],
                )
            params.update(values)
        else:
            params.update(
                {k: _resolve(v, env, preview=preview) for k, v in overlay.items()}
            )
    if stage == "surfaces" and "top" in item:
        params.update(top=item["top"], base=item["base"])
    if preview and any(isinstance(v, dict) for v in params.values()):
        _parameters({stage: params}, (stage,), "params")
        return params
    try:
        values = geomodel.parameters(stage, params)
        if stage == "surfaces" and values["top"] >= values["base"]:
            raise ValueError("底面必须在顶面以下。")
        return values
    except ValueError as exc:
        raise Issue("INVALID_ARGUMENT", str(exc), "geology." + stage) from exc


def _gate(conditions, env):
    """Resolve gates as soon as both sides exist, always before export."""
    checks = []
    for i, rule in enumerate(conditions):
        left = _resolve({"ref": rule["ref"]}, env, preview=True)
        right = _resolve(rule["value"], env, preview=True)
        if isinstance(left, dict) or isinstance(right, dict):
            continue
        numeric = type(left) in (int, float) and type(right) in (int, float)
        if not numeric and (
            type(left) is not type(right) or rule["op"] not in ("==", "!=")
        ):
            raise Issue(
                "INVALID_CONDITION",
                "条件两边类型必须一致，大小比较仅支持数字。",
                f"conditions.{i}",
            )
        passed = _OPS[rule["op"]](left, right)
        checks.append(
            {
                "index": i,
                "ref": rule["ref"],
                "op": rule["op"],
                "actual": left,
                "expected": right,
                "passed": passed,
            }
        )
    return checks


def _metrics(env):
    result = {}
    for name in ("grid", "properties", "qc"):
        if name in env:
            result["active_cells"] = env[name]["active_cells"]
    if "properties" in env:
        for prop in ("poro", "lith"):
            result[prop + "_wells"] = env["properties"][prop]["wells"]
    if "well" in env:
        result.update({"well_" + k: v for k, v in env["well"].items()})
    if "qc" in env:
        for field in (
            "total_cells",
            "porosity_mean",
            "pore_volume_m3",
            "inverted_cells",
            "warning_count",
        ):
            result[field] = env["qc"][field]
    return result


def _seed(folder, source, directory, record, prior):
    """Clone verified prerequisites even when the parent ends exactly here."""
    if not prior:
        return {}
    new, out = geology._start(folder, source, {}, ())
    for stage in prior:
        for field in ("params", "elapsed", "summaries"):
            new[field][stage] = record[field][stage]
        for ext in (".json",) if stage == "qc" else (".json", ".npz"):
            name = stage + ext
            shutil.copyfile(directory / name, out / name)
            new["hashes"][name] = record["hashes"][name]
    new.update(
        stage=prior[-1], updated_ns=record["updated_ns"], derived_from=record["run_id"]
    )
    geology._save(out / "run.json", new)
    return {source["dataset"]: new["run_id"]}


def _branch(config, item, parent, source, path, workspace, validation):
    """One branch, entirely private to a single worker until publication."""
    directory, record, history = parent
    stages = _steps(config)
    prior = STAGES[: STAGES.index(stages[0])]
    row = {
        "id": item["id"],
        "label": item.get("label", item["id"]),
        "status": "ready",
        "stage": stages[0],
        "params": {},
    }
    conditions = config.get("conditions", [])
    env = {"source": dict(history), "item": dict(item, label=row["label"])}
    env.update({stage: history[stage] for stage in prior})

    def work():
        if "well" in item:
            row["well"] = item["well"].upper()
            stats = _well(directory, row["well"], "properties" in history)
            if "properties" in history:
                env["source"]["well"] = stats
            if "properties" in prior:
                env["well"] = stats
        for stage in stages:
            row["stage"] = stage
            row["params"][stage] = _options(config, env, stage, preview=True)
        row["stage"] = stages[0]
        checks = _gate(conditions, env)
        if workspace is None and all(c["passed"] for c in checks):
            row["checks"] = checks
            row["summary"] = (
                "已核对来源及参数。依赖新计算结果的引用和条件将在运行时核对。"
            )
            return {"ok": True}

        context = None
        for stage in stages:
            if any(not c["passed"] for c in checks):
                break
            if stage == "export" and len(checks) != len(conditions):
                raise Issue(
                    "INVALID_CONDITION", "尚有条件未核实，禁止继续导出。", "conditions"
                )
            row["stage"] = stage
            values = _options(config, env, stage, preview=False)
            row["params"][stage] = values
            if context is None:
                context = _seed(workspace, source, directory, record, prior)
            result = geology._advance(stage, source, path, workspace, values, context)
            env[stage] = _receipt(stage, result)
            row["summary"] = result["summary"]
            if stage == "properties" and "well" in item:
                out = geology._batch(workspace, result["run_id"])
                env["well"] = _well(out, row["well"], True)
            checks = _gate(conditions, env)
        row.update(status="completed", metrics=_metrics(env), checks=checks)
        failed = next((c for c in checks if not c["passed"]), None)
        if failed:
            row["status"] = "paused"
            row["error"] = {
                "code": "COMPOSITION_PAUSED",
                "target": "conditions." + str(failed["index"]),
                "message": (
                    f"{failed['ref']} 实测 {failed['actual']}，未满足 {failed['op']} "
                    f"{failed['expected']}。请复核该方案参数、资料或条件，再单独重试。"
                ),
            }
            if context is None:
                row.update(stage=prior[-1], summary="前置批次未满足条件，未开始执行。")
                return {"ok": True}
        elif len(checks) != len(conditions):
            raise Issue(
                "INVALID_CONDITION", "条件缺少可用的井或上游数值。", "conditions"
            )
        key = context[source["dataset"]]
        out = geology._batch(workspace, key)
        current = geology._record(out)
        current["derived_from"] = record["run_id"]
        current["composition"] = {
            **{k: row[k] for k in ("id", "label", "status", "metrics", "checks")},
            "start": stages[0],
            "end": stages[-1],
            **validation,
            **({"well": row["well"]} if "well" in row else {}),
        }
        geology._save(out / "run.json", current)
        _checkpoint(workspace, source, key, STAGES[: STAGES.index(row["stage"]) + 1])
        row["run_id"] = key
        return {"ok": True}

    answer = geology._guard(work)
    if not answer["ok"]:
        error = answer["error"]
        if error["target"] == "dataset" and error["code"] == "MODEL_VALIDATION":
            error["target"] = "geology." + row["stage"]
        row.update(status="failed", error=error, summary=error["message"])
    return row


def _run(config, items, workers, folder, source, path, parent, validation):
    dataset = source["dataset"]
    # Bound the full queue across concurrent HTTP requests, not just one
    # dataset. The kernel also enforces independent grid and search limits.
    if not _RUNNING.acquire(blocking=False):
        raise Issue(
            "COMPOSITION_BUSY", "已有组合在计算，请等本次回执后重试。", "workers"
        )
    try:
        # Stay under this agent's workspace, beside the registered dataset.
        # Repeating the dataset directory in the path breaks MAX_PATH on
        # Windows when the engine atomically replaces a long run manifest.
        with tempfile.TemporaryDirectory(
            dir=folder.parent, prefix=".compose-"
        ) as scratch:
            workspaces = [Path(scratch) / str(i) / dataset for i in range(len(items))]
            with ThreadPoolExecutor(
                max_workers=workers, thread_name_prefix="petrel-local"
            ) as pool:
                jobs = [
                    pool.submit(
                        _branch, config, item, parent, source, path, space, validation
                    )
                    for item, space in zip(items, workspaces)
                ]
                rows = [job.result() for job in jobs]
            # Hold the dataset lock through the final provenance check and
            # same-volume rename. No half-written receipt is ever discoverable.
            _audit(source, path, validation["source_validation"] == "checkpoint")
            if (
                geology._read(folder / "source.json") != source
                or _checkpoint(folder, source, config["checkpoint"], ())[1] != parent[1]
            ):
                raise Issue(
                    "STALE_INPUTS",
                    "来源批次或登记资料发生变化，请重新核对。",
                    "checkpoint",
                )
            for row, workspace in zip(rows, workspaces):
                if "run_id" not in row:
                    continue
                key = row["run_id"]
                destination = folder / "runs" / key
                try:
                    if destination.exists() or destination.is_symlink():
                        raise FileExistsError
                    geology._batch(workspace, key).rename(destination)
                except OSError:
                    del row["run_id"]
                    message = "无法登记独立批次，请检查目标目录冲突、占用或可用磁盘空间后单独重试。"
                    row.update(
                        status="failed",
                        summary=message,
                        error={
                            "code": "COMPOSITION_PUBLISH",
                            "target": row["id"],
                            "message": message,
                        },
                    )
            return rows
    finally:
        _RUNNING.release()


def _compose(agent_id, body):
    _object(body, {"mode", "config", "only"}, "body")
    mode = body.get("mode")
    _require(mode in ("preview", "run"), "mode", "请选择预览或明确运行。")
    config = validate_config(body.get("config"))
    stages = _steps(config)
    items = [
        item
        for item in config["items"]
        if "only" not in body or body["only"] == item["id"]
    ]
    _require(items, "only", "找不到原方案，请重新核对重试目标。")
    workers = min(config.get("workers", 1), len(items))
    dataset = config["dataset"]
    folder = geology._folder(agent_id, dataset)
    denied = studio.check_permissions(
        [{"op": "geology." + stage} for stage in stages], agent_id
    )
    if denied:
        return denied
    with geology._lock(folder):
        for node in (
            folder.parent.parent,
            folder.parent,
            folder,
            folder / "source.json",
            folder / "runs",
        ):
            if node.exists() and geology._blocked(node):
                raise Issue(
                    "INVALID_CHECKPOINT",
                    "工作区批次不能经过链接，请重新选择。",
                    "checkpoint",
                )
        source = geology._read(folder / "source.json")
        if source["dataset"] != dataset:
            raise Issue("STALE_INPUTS", "登记的数据集不匹配，请重新选择。", "dataset")
        path = geology._directory(source["path"])
        # Even the array-only stages re-open headers when custom horizons
        # are configured. Never relax checks for those datasets or export.
        archive_only = not source.get("horizons") and set(stages) <= {
            "properties",
            "qc",
        }
        validation = _audit(source, path, archive_only)
        prior = STAGES[: STAGES.index(stages[0])]
        parent = _checkpoint(folder, source, config["checkpoint"], prior)
        if mode == "preview":
            rows = [
                _branch(config, item, parent, source, path, None, validation)
                for item in items
            ]
        else:
            rows = _run(
                config, items, workers, folder, source, path, parent, validation
            )
    counts = {
        state: sum(row["status"] == state for row in rows)
        for state in ("ready", "completed", "paused", "failed")
    }
    result = {
        "mode": mode,
        "dataset": dataset,
        "checkpoint": config["checkpoint"],
        "start": stages[0],
        "end": stages[-1],
        "workers": workers,
        **validation,
        "items": rows,
        "counts": counts,
    }
    return {"ok": True, "result": result}


def compose(agent_id, body):
    """Preview or run a bounded set of isolated local scenarios."""
    return geology._guard(_compose, agent_id, body)
