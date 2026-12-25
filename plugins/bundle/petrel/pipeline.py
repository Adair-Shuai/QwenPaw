"""Local, sequential Petrel plans. Only execute() talks to the bridge."""

import json
import re
from copy import deepcopy
from pathlib import Path

from . import client
from .geology_specs import LOCAL, OPTIONAL_TRANSFERS
from .geomodel import STAGES
from .operations import OPERATIONS, prepare

_NATIVE_STEPS = frozenset(
    json.loads(Path(__file__).with_name("native_steps.json").read_bytes())
)

# A page, a command name and a collection of workstep outputs are never a
# single project object. Workflow handles are only valid as workflow_id.
_OUTPUT_IDS = {
    "surfaces.plane": "surface_id",
    "surfaces.area": "surface_id",
    "properties.derive": "property_id",
    "properties.stats": "property_id",
    "grids.describe": "grid_id",
    "cases.status": "case_id",
    "cases.run": "case_id",
    "cases.export": "case_id",
    "workflows.describe": "workflow_id",
    "workflows.run": "workflow_id",
}


def templates() -> list[dict]:
    """Return fresh, editable steps. The two empty identifiers require user selection."""

    def template(key, name, description, steps):
        return {
            "id": key,
            "name": name,
            "description": description,
            "steps": steps,
            "requires_confirmation": any(OPERATIONS[s["op"]].mutation for s in steps),
        }

    return [
        template(
            "inventory",
            "工程盘点",
            "只读查询工程及各类对象的第一页。",
            [
                {"op": "project.info", "params": {}},
                *[
                    {"op": op + ".list", "params": {"limit": 50, "offset": 0}}
                    for op in ("wells", "grids", "surfaces", "cases", "workflows")
                ],
            ],
        ),
        template(
            "plane",
            "构造面与面积核验",
            "先核实坐标系、标高和名称。示例投影面积为 4000 平方坐标单位。",
            [
                {
                    "op": "surfaces.plane",
                    "params": {
                        "name": "Petrel_Plane_01",
                        "nx": 11,
                        "ny": 9,
                        "x0": 0.0,
                        "y0": 0.0,
                        "z0": -1000.0,
                        "dx": 5.0,
                        "dy": 10.0,
                        "dz_di": 0.0,
                        "dz_dj": 0.0,
                    },
                },
                {
                    "op": "surfaces.area",
                    "params": {"surface_id": {"$id": 1}, "in_3d": False},
                },
            ],
        ),
        template(
            "derive",
            "派生连续属性",
            "从当前网格选择源属性，核对单位和系数，派生后复查抽样统计。",
            [
                {
                    "op": "properties.derive",
                    "params": {
                        "property_id": "",
                        "name": "Derived_01",
                        "scale": 1.0,
                        "offset": 0.0,
                    },
                },
                {
                    "op": "properties.stats",
                    "params": {"property_id": {"$id": 1}, "max_cells": 10000},
                },
            ],
        ),
        template(
            "workflow",
            "运行 Petrel 原生工作流",
            "选择已保存的工作流，填写变量。返回后另行核对实际输出。",
            [
                {"op": "workflows.describe", "params": {"workflow_id": ""}},
                {
                    "op": "workflows.run",
                    "params": {"workflow_id": {"$id": 1}, "bindings": {}},
                },
                {"op": "workflows.describe", "params": {"workflow_id": {"$id": 2}}},
            ],
        ),
    ]


class _Invalid(ValueError):
    def __init__(self, code, message, target, **details):
        super().__init__(message)
        self.error = client.failure(code, message, target, **details)["error"]


def _report(steps, requires_confirmation, error=None, *, executed=False):
    return {
        "ok": error is None,
        "error": error,
        "steps": steps,
        "requires_confirmation": requires_confirmation,
        "executed": executed,
    }


def _text(value, limit=1024):
    return (
        isinstance(value, str)
        and 0 < len(value) <= limit
        and value.strip() == value
        and not any(ord(c) < 32 for c in value)
    )


def _bind(params, prior, needed=None):
    """Check references against the prefix of the plan, or bind real receipts."""

    def resolve(raw, kind, path):
        index = raw["$id"]
        if set(raw) == {"$id"} and type(index) is int and 1 <= index <= len(prior):
            source = prior[index - 1]
            actual = _OUTPUT_IDS.get(source["op"])
            if actual and (
                kind == actual or (kind == "object_id" and actual != "workflow_id")
            ):
                if needed is None:
                    return source["result"]["id"]
                needed.add(index)
                return "pending-id"
        raise _Invalid(
            "INVALID_REFERENCE", "请引用前序步骤返回的同类型单个对象。", path
        )

    args = dict(params)
    for field, value in params.items():
        if not isinstance(value, dict):
            continue
        if "$id" in value:
            args[field] = resolve(value, field, field)
        elif field in ("bindings", "parameters"):
            args[field] = dict(value)
            if field == "parameters" and len(value) > 128:
                raise _Invalid(
                    "INVALID_ARGUMENT", "原生步骤最多接收 128 个参数。", field
                )
            for key, raw in value.items():
                path = f"{field}.{key}"
                if not _text(key, 128):
                    raise _Invalid("INVALID_ARGUMENT", "请填写有效的参数名称。", field)
                if isinstance(raw, dict) and "$id" in raw:
                    kind = "object_id"
                    if field == "parameters" and params.get("step") == "GetSurfaceArea":
                        kind = "surface_id" if key == "Surface" else None
                    args[field][key] = {"id": resolve(raw, kind, path)}
                elif isinstance(raw, dict) and set(raw) == {"id"} and _text(raw["id"]):
                    continue
                elif (
                    field == "bindings"
                    and isinstance(raw, dict)
                    and set(raw) == {"date"}
                ):
                    continue  # prepare() validates the date itself.
                elif isinstance(raw, str):
                    if field == "bindings":
                        if len(raw) > 2048 or any(ord(c) < 32 for c in raw):
                            raise _Invalid(
                                "INVALID_ARGUMENT",
                                "字符串不能超过 2048 字符或包含控制符。",
                                path,
                            )
                    elif not _text(raw):
                        raise _Invalid("INVALID_ARGUMENT", "请选择有效的枚举值。", path)
                elif type(raw) not in (int, float, bool, str):
                    raise _Invalid(
                        "INVALID_ARGUMENT", "请选择对象 ID 或有效的标量参数。", path
                    )
    return args


def _check_workstep(args):
    name = args["step"]
    if name not in _NATIVE_STEPS:
        raise _Invalid("UNKNOWN_STEP", "请从已注册的原生步骤中选择。", "step")
    fields = args.get("parameters")
    if fields is None:
        return
    # Most argument packages are dynamic. Only check known contracts here.
    if name == "GetSurfaceArea" and (
        set(fields) != {"Surface", "In3D"}
        or not isinstance(fields["Surface"], dict)
        or type(fields["In3D"]) is not bool
    ):
        raise _Invalid(
            "INVALID_ARGUMENT", "请提供 Surface 对象和布尔值 In3D。", "parameters"
        )
    if name in ("RecalculateSavedSearches", "RefreshGroupAttributeSearches") and fields:
        raise _Invalid("INVALID_ARGUMENT", "此步骤只接收空参数对象。", "parameters")


def _pending_optional(remaining, args):
    """A later export starts a new batch, even within the same draft."""
    pending = set()
    for item in remaining:
        if not isinstance(item, dict) or not isinstance(item.get("params"), dict):
            continue
        op, params = item.get("op"), item["params"]
        if params.get("dataset") != args["dataset"] or not isinstance(op, str):
            continue
        if op in LOCAL:
            break
        if (
            op == "geology.import"
            and params.get("kind") in OPTIONAL_TRANSFERS
            and params["kind"] != args["kind"]
            and params.get("checkpoint", "") == args.get("checkpoint", "")
        ):
            pending.add(params["kind"])
    return tuple(k for k in OPTIONAL_TRANSFERS if k in pending)


def _bind_transfer(op, args, steps, index, receipts=None, context=None):
    """Bind a handoff to its batch and any preflight declared by the plan.

    At compile time validate the links only. At execution time these same
    absolute indices must have successful, server-owned receipts.
    """
    if op not in ("geology.check", "geology.import"):
        return args
    if context is not None and (
        op == "geology.import" or args.get("expect") == "ready"
    ):
        context["_preflight_optional"] = _pending_optional(steps[index:], args)
    pinned = args.get("checkpoint")
    if pinned and op == "geology.check":
        return args
    # None allows a standalone read. Zero marks a combined plan with no
    # matching export, including a local stage for a different dataset.
    export = gate = last_check = None
    for pos, item in enumerate(steps[: index - 1], 1):
        if not isinstance(item, dict) or not isinstance(item.get("op"), str):
            continue
        prior, params = item["op"], item.get("params")
        if prior in LOCAL and not pinned and export is None:
            export = 0
        if not isinstance(params, dict) or params.get("dataset") != args["dataset"]:
            continue
        if prior in LOCAL and not pinned:
            export = pos if prior == "geology.export" else 0
            gate = last_check = None
        elif (
            prior in ("geology.check", "geology.import")
            and params.get("kind", "surfaces") == args["kind"]
        ):
            if prior == "geology.check":
                last_check = pos
            gate = (
                pos
                if prior == "geology.check"
                and params.get("expect") == "ready"
                and (not params.get("checkpoint") or params["checkpoint"] == pinned)
                else None
            )
    if pinned and last_check is None:
        return args  # A standalone pinned import has no planned gate to skip.
    if not pinned and export is None:
        if op == "geology.check":
            return args  # A standalone read may inspect the latest batch.
        raise _Invalid(
            "CHECKPOINT_REQUIRED",
            "请先执行本数据集的导出和导入前核对，或明确指定经质检的批次再核对。",
            "checkpoint",
        )

    def evidence(index, operation):
        if not index or not receipts or index > len(receipts):
            return {}
        row = receipts[index - 1]
        if not isinstance(row, dict) or row.get("op") != operation:
            return {}
        data = row.get("result")
        return data if isinstance(data, dict) else {}

    run = pinned or evidence(export, "geology.export").get("run_id")
    if not pinned and (
        not export
        or receipts is not None
        and (not isinstance(run, str) or not re.fullmatch("[0-9a-f]{16}", run))
    ):
        raise _Invalid(
            "MISSING_DEPENDENCY",
            "缺少本次导出回执。请回到本数据集的导出节点执行，或指定经质检的批次再核对。",
            "geology.export",
            **({"source": export} if export else {}),
        )
    if op == "geology.import":
        ready = evidence(gate, "geology.check")
        digest = ready.get("sha256")
        if (
            not gate
            or receipts is not None
            and (
                ready.get("run_id") != run
                or ready.get("kind") != args["kind"]
                or ready.get("ready") is not True
                or ready.get("transfer_status") != "ready"
                or not isinstance(digest, str)
                or not re.fullmatch("[0-9a-fA-F]{64}", digest)
            )
        ):
            raise _Invalid(
                "MISSING_DEPENDENCY",
                "请先对同一批次、同一组执行导入前核对（expect=ready），通过后再确认导入。",
                "geology.check",
                **({"source": last_check} if last_check else {}),
            )
        if context is not None:
            context["_ready_sha256"] = digest.lower()
    return {**args, "checkpoint": run} if run else args


def _compile(steps, *, start=1, end=None):
    normalized, needed = [], set()
    geology_progress = {}
    mutation = False
    index = 0
    try:
        if not isinstance(steps, list) or not 1 <= len(steps) <= 40:
            raise _Invalid("INVALID_STEPS", "请提供 1 至 40 个有序步骤。", "steps")
        if end is None:
            end = len(steps)
        if (
            type(start) is not int
            or type(end) is not int
            or not 1 <= start <= end <= len(steps)
        ):
            raise _Invalid("INVALID_SEGMENT", "请指定流程内有效的起止节点。", "index")
        for index, item in enumerate(steps, 1):
            if index > end:
                break
            if index < start:
                # Preserve absolute reference indices without validating unrelated drafts.
                op = item.get("op") if isinstance(item, dict) else None
                normalized.append(
                    {"op": op if isinstance(op, str) else "", "params": {}}
                )
                continue
            if not isinstance(item, dict) or set(item) - {"op", "params"}:
                raise _Invalid("INVALID_STEP", "每一步只接受 op 和 params。", "steps")
            op = item.get("op")
            if not isinstance(op, str) or op not in OPERATIONS:
                raise _Invalid(
                    "UNKNOWN_OPERATION", "请选择已注册的 Petrel 操作。", "op"
                )
            mutation |= OPERATIONS[op].mutation
            params = item.get("params", {})
            if not isinstance(params, dict) or not all(
                isinstance(k, str) for k in params
            ):
                raise _Invalid("INVALID_ARGUMENT", "请传入参数对象。", "params")
            if "project" in params:
                raise _Invalid(
                    "PROJECT_IN_STEP", "工程令牌只在执行时统一指定。", "project"
                )
            params = deepcopy(params)
            args = _bind(params, normalized, needed)
            form = prepare(op, {**args, "project": "session"})
            if not form["valid"]:
                if form.get("diagnostic"):
                    raise _Invalid(**form["diagnostic"])
                raise _Invalid(
                    "INVALID_ARGUMENT",
                    "请补齐或更正本步参数。",
                    op,
                    missing=form["missing"],
                    errors=form["errors"],
                )
            if "step" in args:
                _check_workstep(args)
            if (
                OPERATIONS[op].mutation
                and len(json.dumps(args, ensure_ascii=False, separators=(",", ":")))
                > 32000
            ):
                raise _Invalid(
                    "APPROVAL_TOO_LARGE",
                    "参数超出 Petrel 确认窗口容量，请拆分或精简输入。",
                    op,
                )
            # Preserve references, apply defaults, never persist a session.
            values = form["values"]
            values.pop("project")
            values.update(params)
            if op in LOCAL:
                dataset = values["dataset"]
                stage = op.split(".")[1]
                position = STAGES.index(stage)
                previous, minimum = geology_progress.get(dataset, (None, None))
                if previous is not None and position > previous + 1:
                    missing = STAGES[previous + 1]
                    raise _Invalid(
                        "MISSING_DEPENDENCY",
                        f"当前批次缺少前置节点 geology.{missing}。请补齐后重试。",
                        "geology." + missing,
                        stage=missing,
                    )
                if stage == "surfaces" and values.get("honor_intermediate"):
                    minimum = int(values["base"][1]) - int(values["top"][1])
                elif stage == "grid" and minimum and values["nz"] < minimum:
                    raise _Invalid(
                        "INVALID_ARGUMENT",
                        "中间层面数量与总层数不匹配。",
                        op,
                        errors={"nz": f"总层数至少为 {minimum}。"},
                    )
                elif position <= STAGES.index("surfaces"):
                    minimum = None
                geology_progress[dataset] = (position, minimum)
            elif op in ("geology.check", "geology.import"):
                previous, _ = geology_progress.get(values["dataset"], (None, None))
                if previous is not None and previous < len(STAGES) - 1:
                    raise _Invalid(
                        "MISSING_DEPENDENCY",
                        "本批次必须通过质检并导出，才能向 Petrel 交接。",
                        "geology.export",
                    )
                _bind_transfer(op, values, steps, index)
            if values.get("object_id") == "":
                values.pop("object_id")
            normalized.append({"op": op, "params": values})
    except _Invalid as exc:
        return _report([], mutation, {**exc.error, "index": index}), set()
    except (TypeError, ValueError, RecursionError, OverflowError):
        return (
            _report(
                [],
                mutation,
                client.failure(
                    "INVALID_ARGUMENT",
                    "请使用有限、可序列化的 JSON 参数。",
                    "params",
                    index=index,
                )["error"],
            ),
            set(),
        )
    return _report(normalized, mutation), needed


def plan(steps: list) -> dict:
    """Offline validation of every step and link, with no live project token."""
    return _compile(steps)[0]


def _request(op, args, project, need_id, *, agent_id=None, context=None):
    try:
        if op.startswith("geology."):
            from . import geology

            reply = geology.request(op, args, project, agent_id, context)
        else:
            reply = client.request(op, args, project)
    except Exception as exc:  # noqa: BLE001 - receipt lost, treat a write as indeterminate
        mutation = OPERATIONS[op].mutation
        return client.failure(
            "OUTCOME_UNKNOWN" if mutation else "BRIDGE_IO",
            f"未收到有效回执，先核对对象和任务状态。{type(exc).__name__}",
            op,
            retryable=False,
        )
    if (
        isinstance(reply, dict)
        and reply.get("ok") is False
        and isinstance(reply.get("error"), dict)
    ):
        error = dict(reply["error"])
        error.pop("project", None)
        return {"ok": False, "error": error}
    if (
        not isinstance(reply, dict)
        or reply.get("ok") is not True
        or "result" not in reply
    ):
        return client.failure("INVALID_RECEIPT", "回执无效，请核对执行状态。", op)
    if reply.get("project") != project:
        return client.failure(
            "PROJECT_MISMATCH", "工程已变更，请重新确认当前工程。", op
        )
    result = reply["result"]
    if need_id and (not isinstance(result, dict) or not _text(result.get("id"))):
        return client.failure(
            "MISSING_OBJECT_ID", "上游操作未返回可用 ID，请先核对已生成对象。", op
        )
    receipt = {"ok": True, "result": result}
    if "id" in reply:
        receipt["request_id"] = reply["id"]
    return receipt


def execute(
    steps: list, project: str, *, read_only: bool = True, agent_id=None
) -> dict:
    """Recompile a private snapshot, bind one session and submit each step once."""
    checked, needed = _compile(steps)
    if not checked["ok"]:
        return checked
    mutation = checked["requires_confirmation"]
    needs_project = any(step["op"] not in LOCAL for step in checked["steps"])
    if not isinstance(project, str) or (
        needs_project and (not _text(project) or project == "$project")
    ):
        return _report(
            [],
            mutation,
            client.failure(
                "PROJECT_REQUIRED", "请先获取本次目标工程的令牌。", "project", index=0
            )["error"],
        )
    if type(read_only) is not bool:
        return _report(
            [],
            mutation,
            client.failure(
                "INVALID_ARGUMENT", "read_only 必须为布尔值。", "read_only", index=0
            )["error"],
        )
    if read_only and mutation:
        first = next(
            i for i, s in enumerate(checked["steps"], 1) if OPERATIONS[s["op"]].mutation
        )
        return _report(
            [],
            True,
            client.failure(
                "READ_ONLY",
                "只读模式禁止写操作。需明确允许写入并在 Petrel 确认。",
                checked["steps"][first - 1]["op"],
                index=first,
            )["error"],
        )
    receipts, context = [], {}
    for index, step in enumerate(checked["steps"], 1):
        op = step["op"]
        args = _bind(step["params"], receipts)
        try:
            args = _bind_transfer(op, args, checked["steps"], index, receipts, context)
        except _Invalid as exc:
            return _report(
                receipts,
                mutation,
                {**exc.error, "index": index},
                executed=bool(receipts),
            )
        receipt = _request(
            op, args, project, index in needed, agent_id=agent_id, context=context
        )
        receipts.append({"index": index, "op": op, **receipt})
        if not receipt["ok"]:
            return _report(
                receipts, mutation, {**receipt["error"], "index": index}, executed=True
            )
    return _report(receipts, mutation, executed=True)
