"""Single-flight, server-owned receipts for stepping or resuming a Petrel draft."""

import hashlib
import json
import secrets
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from threading import Lock

from . import client, pipeline, studio
from .geology_specs import LOCAL
from .operations import OPERATIONS

_SESSIONS = OrderedDict()
_LOCK = Lock()
_TTL = 4 * 3600
_CAPACITY = 96
_UNKNOWN = {
    "OUTCOME_UNKNOWN",
    "MISSING_OBJECT_ID",
    "INVALID_RECEIPT",
    "RESPONSE_TOO_LARGE",
    "CASE_UNVERIFIED",
    "WORKFLOW_UNVERIFIED",
    "IMPORT_UNVERIFIED",
    "COMMIT_UNVERIFIED",
    "GEOLOGY_IMPORT_ERROR",
    "OCEAN_ERROR",
    "DUPLICATE_REQUEST",
}


@dataclass
class _Session:
    agent: str
    project: str
    token: str = field(default_factory=lambda: secrets.token_urlsafe(32))
    last: float = field(default_factory=time.monotonic)
    busy: Lock = field(default_factory=Lock)
    hashes: tuple = ()
    receipts: dict = field(default_factory=dict)
    writes: dict = field(default_factory=dict)


def _get(token, agent, project):
    now = time.monotonic()
    with _LOCK:
        for key, item in list(_SESSIONS.items()):
            if item.last < now - _TTL and not item.busy.locked():
                del _SESSIONS[key]
        if token:
            run = _SESSIONS.get(token)
            if not run or run.agent != agent:
                return client.failure(
                    "SESSION_EXPIRED",
                    "调试会话已失效，请核对之前的结果并重置调试。",
                    "session",
                    retryable=False,
                )
            if run.project != project:
                return client.failure(
                    "PROJECT_MISMATCH",
                    "工程已切换，请重新核实目标工程。",
                    "project",
                    retryable=False,
                )
        else:
            if len(_SESSIONS) >= _CAPACITY:
                idle = next(
                    (k for k, v in _SESSIONS.items() if not v.busy.locked()), None
                )
                if not idle:
                    return client.failure(
                        "DEBUG_BUSY", "其他会话正在执行，请稍后重试。", "session"
                    )
                del _SESSIONS[idle]
            run = _Session(agent, project)
            _SESSIONS[run.token] = run
        if not run.busy.acquire(blocking=False):
            return client.failure(
                "DEBUG_BUSY",
                "此会话已有节点在执行，请先核对其回执。",
                "session",
                retryable=False,
            )
        run.last = now
        _SESSIONS.move_to_end(run.token)
        return run


def _hash(item):
    data = json.dumps(
        item, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode()
    if len(data) > 1024 * 1024:
        raise ValueError()
    return hashlib.sha256(data).digest()


def _write_key(op, args):
    # The same write may move, be copied or use a literal instead of a bound
    # ID. Its identity within the project is the effective command, not its row.
    values = dict(args)
    for name, param in OPERATIONS[op].params.items():
        if param.kind is float:
            values[name] = float(values[name] or 0)
        elif name in ("bindings", "parameters"):
            # Ocean accepts JSON integers and floats for numeric variables.
            # Canonicalize the replay key only. Keep bool, text, references,
            # dates and distinct large integers separate, and never edit args.
            values[name] = {
                k: int(v) if type(v) is float and v.is_integer() else v
                for k, v in values[name].items()
            }
    if op == "geology.import" and not values.get("checkpoint"):
        raise ValueError("Unbound geology import")
    return _hash([op, values])


def _receipt_prefix(previous, current, invalidate_from):
    """A structural edit can replace a node with an identical-looking one."""
    prefix = 0
    for old, new in zip(previous, current):
        if old != new:
            break
        prefix += 1
    if invalidate_from is not None:
        # An editor can only discard receipts, never extend the verified prefix.
        return min(prefix, invalidate_from - 1)
    if len(previous) > len(current):
        # Older editors do not say which copy they removed. If equal rows
        # straddle the deletion, trust only the unambiguous leading rows.
        removed = len(previous) - len(current)
        while prefix and current[prefix - 1] == previous[prefix - 1 + removed]:
            prefix -= 1
    return prefix


def _planned_trajectory(steps, hashes, index, dataset):
    """Remember the original next local stage even across an intervening stop."""
    for pos in range(index, len(steps)):
        step = steps[pos]
        if not isinstance(step, dict) or not isinstance(step.get("params"), dict):
            continue
        op = step.get("op")
        if (
            isinstance(op, str)
            and op in LOCAL
            and step["params"].get("dataset") == dataset
        ):
            if op == "geology.trajectories":
                return pos + 1, hashes[pos]
            break
    return None


def debug(body: dict, agent_id: str):
    """Execute exactly one node. Never trust client-supplied output IDs or status."""
    index = body.get("index")
    end = body.get("end", index)
    project = body.get("project", "")
    token = body.get("session", "")
    steps = body.get("steps")
    invalidate_from = body.get("invalidate_from")
    read_only, repeat = body.get("read_only", True), body.get("repeat", False)
    if (
        set(body)
        - {
            "index",
            "end",
            "project",
            "session",
            "steps",
            "read_only",
            "repeat",
            "invalidate_from",
        }
        or type(index) is not int
        or type(end) is not int
        or type(read_only) is not bool
        or type(repeat) is not bool
        or not isinstance(token, str)
        or len(token) > 100
        or not isinstance(project, str)
        or len(project) > 1024
    ):
        return client.failure(
            "INVALID_ARGUMENT", "请检查调试范围、参数和会话标识。", "index"
        )
    plan, needed = pipeline._compile(steps, start=index, end=end)
    if not plan["ok"]:
        return plan
    if "invalidate_from" in body and (
        type(invalidate_from) is not int or not 1 <= invalidate_from <= len(steps) + 1
    ):
        return client.failure(
            "INVALID_ARGUMENT", "请检查回执失效的起始步骤。", "invalidate_from"
        )
    section = plan["steps"][index - 1 :]
    try:
        hashes = tuple(_hash(s) for s in steps)
    except (ValueError, TypeError, RecursionError, OverflowError):
        return client.failure(
            "INVALID_ARGUMENT", "请使用有效的 JSON 参数并缩小输入。", "steps"
        )
    run = _get(token, agent_id, project)
    if isinstance(run, dict):
        return run
    try:
        prefix = _receipt_prefix(run.hashes, hashes, invalidate_from)
        run.hashes = hashes
        run.receipts = {k: v for k, v in run.receipts.items() if k <= prefix}
        step = section[0]
        op = step["op"]
        write = OPERATIONS[op].mutation

        def report(error=None, receipt=None):
            if error:
                error = {"index": index, **error}
            result = pipeline._report(
                [receipt] if receipt else [], write, error, executed=bool(receipt)
            )
            return {
                **result,
                "session": run.token,
                "completed": sorted(run.receipts),
                "supports_invalidation": True,
            }

        def fail(code, msg, target, **details):
            return report(client.failure(code, msg, target, **details)["error"])

        if any(s["op"] not in LOCAL for s in section) and (
            not pipeline._text(project) or project == "$project"
        ):
            return fail("PROJECT_REQUIRED", "请先核对目标工程。", "project")
        if write and read_only:
            return fail("READ_ONLY", "本节点需要允许写入，并在 Petrel 中确认。", op)
        blocked = studio.check_permissions(section, agent_id)
        if blocked:
            reason = blocked["error"]
            return report({**reason, "index": index - 1 + reason.get("index", 1)})
        missing = sorted(
            i
            for i in needed
            if i < index and not run.receipts.get(i, {}).get("result", {}).get("id")
        )
        if missing:
            source = missing[0]
            return fail(
                "MISSING_DEPENDENCY",
                f"第 {source} 步缺少有效回执，请先核对并运行该节点。",
                "steps",
                source=source,
            )
        # A downstream read may have been run first. Re-running an upstream
        # node invalidates it, but must not clear the write replay guard.
        prior = [run.receipts.get(i) for i in range(1, index)]
        args = pipeline._bind(step["params"], prior)
        batches = {v["dataset"]: v for v in prior if v and v.get("run_id")}
        context = {dataset: v["run_id"] for dataset, v in batches.items()}
        if op.startswith("geology."):
            context["_prefix"] = steps[: index - 1]
            try:
                args = pipeline._bind_transfer(op, args, steps, index, prior, context)
            except pipeline._Invalid as exc:
                return report(exc.error)
            context["_optional_checked"] = {
                dataset: dict(v.get("optional_checked", {}))
                for dataset, v in batches.items()
            }
            context["_anchors"] = {
                dataset: v.get("anchor", "") for dataset, v in batches.items()
            }
            if op == "geology.trajectories":
                upstream = batches.get(args["dataset"], {})
                context["_planned_trajectory"] = upstream.get("trajectory") == (
                    index,
                    hashes[index - 1],
                )
        if write:
            try:
                key = _write_key(op, args)
            except (ValueError, OverflowError):
                return fail("INVALID_ARGUMENT", "请缩小绑定后的写入参数。", op)
        if write and key in run.writes:
            if run.writes[key] == "uncertain":
                return fail(
                    "OUTCOME_UNKNOWN",
                    "之前提交的结果未确认。先在 Petrel 核实原对象，禁止自动重发。",
                    op,
                    retryable=False,
                )
            if not repeat:
                return fail(
                    "REPEAT_CONFIRM_REQUIRED",
                    "此写入已成功。请核实原对象，确需另一次写入请明确确认。",
                    op,
                )
        run.receipts = {k: v for k, v in run.receipts.items() if k < index}
        receipt = pipeline._request(
            op, args, project, index in needed, agent_id=agent_id, context=context
        )
        row = {"index": index, "op": op, **receipt}
        if not receipt["ok"]:
            error = receipt["error"]
            preflight = (
                op == "geology.import"
                and error.get("submitted") is False
                and error.get("preflight_op") in ("bridge.info", "geology.check")
            )
            if write and (
                error.get("committed") or (error["code"] in _UNKNOWN and not preflight)
            ):
                run.writes[key] = "uncertain"
            return report(error, row)
        if write:
            run.writes[key] = "submitted"
        data = receipt["result"]
        object_id = data.get("id") if isinstance(data, dict) else None
        saved = {
            "op": op,
            "result": {"id": object_id} if pipeline._text(object_id) else {},
        }
        if op.startswith("geology.") and isinstance(data, dict) and data.get("run_id"):
            saved.update(
                dataset=args["dataset"],
                run_id=data["run_id"],
                anchor=context["_anchors"].get(args["dataset"], ""),
                optional_checked=context["_optional_checked"].get(args["dataset"], {}),
            )
            if op in ("geology.export", "geology.check"):
                for name in ("run_id", "kind", "ready", "transfer_status", "sha256"):
                    if name in data:
                        saved["result"][name] = data[name]
            if op == "geology.wells":
                saved["trajectory"] = _planned_trajectory(
                    steps, hashes, index, args["dataset"]
                )
        run.receipts[index] = saved
        return report(receipt=row)
    finally:
        run.last = time.monotonic()
        run.busy.release()
