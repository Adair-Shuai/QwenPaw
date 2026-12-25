"""Expert-local Petrel cases derived from server receipts, never chat text."""

import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from datetime import datetime

from . import geology
from .geology_specs import LOCAL, OPTIONAL_TRANSFERS, TRANSFER
from .operations import OPERATIONS

GROUPS = (*TRANSFER, *OPTIONAL_TRANSFERS)
_MAX_CASES = 400
_VALIDATION = ("plan", "compose", "edit")
_TRANSFER = ("geology.import", "geology.check")
_READBACK = ("properties.derive", "surfaces.plane")
_TARGET = {
    "dataset",
    "checkpoint",
    "kind",
    "step",
    "command_id",
    "object_id",
    "name",
    "workflow_id",
    "well_id",
    "property_id",
    "case_id",
    "surface_id",
    "grid_id",
}
_UNCERTAIN = {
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
_REMEDIES = {
    "INVALID_REFERENCE": "检查上游节点的顺序和对象类型，重新绑定后再次校验。",
    "MISSING_DEPENDENCY": "先运行缺少回执的上游节点，复核批次和对象，再继续当前节点。",
    "STALE_INPUTS": "核对批次与参数，回到最早被修改的节点重新生成并核对。",
    "INVALID_ARGUMENT": "逐项核对字段类型、单位、范围和必填值，先校验再重试。",
    "APPROVAL_TIMEOUT": "先确认本次是否已提交，在原实例只读复查后再由用户确认。",
    "PROJECT_MISMATCH": "重新检测原实例和工程，避免把旧回执用于新工程。",
    "BRIDGE_UPGRADE": "核对目标实例实际加载的 Bridge 版本和协议，再检查所选组。",
    "BRIDGE_OFFLINE": "重新检测目标实例和插件加载状态，保留上游回执。",
    "REPEAT_CONFIRM_REQUIRED": "先检查已提交的对象或任务，避免重复创建。",
    "STEP_REQUIRES_WORKFLOW": "在 Petrel 原生工作流中配置该步骤，保存后重新检查输入。",
    "GEOLOGY_NOT_READY": "复核未命名工程、米制单位、同一批次和本组只读检查。",
    "QC_FAILED": "查看质检结果，核对层序、活动网格、属性覆盖和井点偏差。",
    "SOURCE_CHANGED": "重新登记资料目录，从井头开始建立新批次。",
    "READ_ONLY": "保留原工程，核对写入权限和测试工程后再由用户确认。",
    "COMPOSITION_PAUSED": "先核对暂停条件和实测值，修改后只重试该方案，不替其他分支重新计算。",
    "OUT_OF_SCOPE": "核对所选步骤的起止范围，重新预览差异再决定是否采用。",
    "AMBIGUOUS_EDIT": "写明具体步号、字段和最终值，先预览差异。",
}
_CODES = _UNCERTAIN | set(_REMEDIES) | set("""
INVALID_STEP INVALID_STEPS UNKNOWN_OPERATION INVALID_SEGMENT PROJECT_IN_STEP
UNKNOWN_STEP APPROVAL_TOO_LARGE TOOL_DISABLED AGENT_DISABLED AGENT_UNAVAILABLE
INVALID_PROPERTY INVALID_WORKFLOW INVALID_CHECKPOINT CHECKPOINT_REQUIRED
MISSING_CHECKPOINT DATASET_REQUIRED MODEL_VALIDATION MODEL_DEPENDENCIES DATA_IO
SESSION_EXPIRED DEBUG_BUSY BRIDGE_BUSY BRIDGE_IO PROJECT_REQUIRED PROJECT_READ_ONLY
PROJECT_NOT_READY USER_CANCELLED APPROVAL_CANCELLED EXCHANGE_DAMAGED
NAME_CONFLICT OBJECT_NOT_FOUND STEP_INVALID STEP_UNAVAILABLE CASE_RUNNING
CASE_NOT_RUNNABLE CASE_NOT_EXPORTABLE INVALID_DIRECTORY INVALID_OUTPUT
GEOLOGY_INITIAL_DIRTY GEOLOGY_PRIOR_MISMATCH GEOLOGY_PRIOR_SOURCE
GEOLOGY_CRS_UNAVAILABLE GEOLOGY_FAULTS_PREREQUISITES GEOLOGY_LOGS_PREREQUISITES
GEOLOGY_TOPS_PREREQUISITES GEOLOGY_LOGS_MISMATCH GEOLOGY_TOPS_MISMATCH
FAULTS_EMPTY FAULTS_GEOMETRY FAULTS_HASH FAULTS_MISMATCH FAULTS_ORDER
TOPS_PRECISION TOPS_MAPPING LOGS_PRECISION LOGS_EMPTY TOPS_EMPTY
WORKFLOW_VERSION WORKFLOW_INVALID WORKFLOW_EXISTS INVALID_BINDING
COMPOSITION_REFERENCE COMPOSITION_PUBLISH COMPOSITION_BUSY COMPOSITION_WELL
INVALID_COMPOSITION INVALID_CONDITION INVALID_EDIT INVALID_RANGE INVALID_PARAMETER
PRIVATE_EDIT PROTECTED_EDIT MODEL_UNAVAILABLE MODEL_REQUEST_FAILED INVALID_PROPOSAL CONFLICTING_EDIT
""".split())
_LABEL = {
    "failed": "未通过",
    "unknown": "写入结果待核实",
    "review": "已返回，结果待核实",
    "ready": "预检通过，未写入",
    "verified": "已回读验证",
    "completed": "本地阶段已完成",
    "read": "只读查询已返回",
    "validated": "复查已通过校验，尚未执行",
    "recovered": "同目标重试已通过",
}


def _advice(status, code, evidence):
    if status == "unknown":
        return "先在原工程只读核对对象、输出文件或任务状态。不得据此自动重发。"
    if evidence == "preflight":
        return "写前只读核对未通过，本次未提交写入。先复查同一批次与本组回执。"
    if status == "review":
        return "回执只证明请求已返回。请另行核实实际输出或任务状态。"
    if status == "ready":
        return "写入前重新核对本组、目标工程及当前授权，不沿用旧许可。"
    if code:
        return _REMEDIES.get(code, "定位原节点，复核输入和目标，修正后先复查原状态。")
    if status == "verified":
        return "沿用先核对、逐项确认、再回读的顺序。历史验证只适用于原任务。"
    return "复用前检查当前数据、参数和上下游顺序，重新验证输出。"


@contextmanager
def _store(agent, *, write=False):
    home = geology._home(agent)
    home.mkdir(parents=True, exist_ok=True)
    path = home / "petrel-cases.sqlite"
    if any(geology._blocked(p) for p in (home.parent, home)) or (
        path.is_symlink()
        or path.exists()
        and (geology._blocked(path) or not path.is_file() or path.stat().st_nlink != 1)
    ):
        raise OSError("Unsafe case directory")
    with closing(sqlite3.connect(path, timeout=0.4)) as db, db:
        db.execute("pragma secure_delete=on")
        db.execute("pragma temp_store=memory")
        db.row_factory = sqlite3.Row
        db.execute(
            "create table if not exists settings(id integer primary key, enabled integer, salt blob)"
        )
        db.execute(
            "create table if not exists cases(id text primary key, active integer, stamp integer, scope text, body text, fields text)"
        )
        if write:
            db.execute("begin immediate")
        settings = db.execute("select * from settings where id=1").fetchone()
        if not settings:
            db.execute(
                "insert or ignore into settings values(1,1,?)",
                (secrets.token_bytes(32),),
            )
            settings = db.execute("select * from settings where id=1").fetchone()
        yield db, bool(settings["enabled"]), settings["salt"]


def _signature(salt, data):
    encoded = json.dumps(
        data, sort_keys=True, allow_nan=False, separators=(",", ":")
    ).encode()
    return hmac.new(salt, encoded, hashlib.sha256).hexdigest()


def _operations(ops):
    if ops is None:
        return None
    if isinstance(ops, str):
        ops = [ops]
    if not isinstance(ops, (tuple, list)):
        return set()
    names = [i.get("op") if isinstance(i, dict) else i for i in ops[:40]]
    return {op for op in names if isinstance(op, str) and op in OPERATIONS}


def _public(row):
    """Local case data is evidence. Even a modified database cannot supply instructions."""
    data = json.loads(row["body"])
    op, status = data["op"], data["status"]
    if op not in OPERATIONS or status not in _LABEL:
        raise ValueError("Unknown case")
    if (
        not re.fullmatch("[0-9a-f]{24}", row["id"])
        or data["phase"] not in (*_VALIDATION, "debug", "execute")
        or type(data["index"]) is not int
        or not 1 <= data["index"] <= 40
        or type(data["count"]) is not int
        or data["count"] < 1
        or not re.fullmatch("[0-9a-f]{16}", data["proof"])
        or "prior_proof" in data
        and not re.fullmatch("[0-9a-f]{16}", data["prior_proof"])
        or any(
            datetime.fromisoformat(data[k]).isoformat() != data[k]
            for k in ("first", "updated")
        )
    ):
        raise ValueError("Invalid case fields")
    code = data.get("code", "")
    code = code if code in _CODES else ""
    fields = OPERATIONS[op].params
    evidence = data["evidence"]
    if evidence not in {
        "execution",
        "validation",
        "preflight",
        "readback",
        "query",
        "stage",
        "review",
        "ready",
    }:
        raise ValueError("Invalid evidence")
    return {
        "id": row["id"],
        "enabled": bool(row["active"]),
        "op": op,
        "status": status,
        "label": _LABEL[status],
        "code": code,
        "phase": data["phase"],
        "index": data["index"],
        "count": data["count"],
        "kind": data["kind"] if data["kind"] in GROUPS else "",
        "fields": [k for k in data["fields"] if k in fields],
        "changed": [k for k in data.get("changed", []) if k in fields],
        "evidence": evidence,
        "proof": data["proof"],
        "prior_proof": data.get("prior_proof"),
        "first": data["first"],
        "updated": data["updated"],
        "advice": _advice(status, code, evidence),
    }


def _list(db, ops=None, *, active=True, limit=20):
    allowed = _operations(ops)
    results = []
    for row in db.execute("select * from cases order by stamp desc"):
        if active and not row["active"]:
            continue
        item = _public(row)
        if allowed is not None and item["op"] not in allowed:
            continue
        results.append(item)
        if len(results) >= limit:
            break
    return results


def _priority(case):
    # Stable sort preserves recency within each severity level.
    return {"unknown": 0, "failed": 1, "review": 2, "recovered": 3, "validated": 4}.get(
        case["status"], 5
    )


def _compact(cases):
    found = {}
    for case in sorted(cases, key=_priority):
        if case["enabled"]:
            found.setdefault((case["op"], case["kind"]), case)
    return list(found.values())[:80]


def question_code(question):
    """Extract a known fault class, without passing through free text."""
    for word in re.findall(r"[A-Z0-9_]+", question.upper()):
        if word in _CODES:
            return word
    trial = re.search(r"组合试验|并行试验|方案|分支", question)
    gate = re.search(r"质检|活动网格|活动格", question)
    if (trial and re.search(r"暂停|未通过|没(?:有)?通过|门槛|阈值|条件不满足", question)) or (
        gate and "暂停" in question
    ):
        return "COMPOSITION_PAUSED"
    return ""


def hints(agent_id, ops=None, limit=5, *, kind="", code=""):
    """Advice only. A memory outage must never gate a real job."""
    try:
        with _store(agent_id) as (db, enabled, _):
            if not enabled:
                return []
            rows = _list(db, ops, limit=_MAX_CASES)
            if code:
                rows = [r for r in rows if r["code"] == code]
            if kind:
                rows = [r for r in rows if r["kind"] == kind]
            # A long stream of routine reads shouldn't bury unresolved failures.
            rows.sort(key=_priority)
            return rows[: max(1, min(limit, 20))]
    except Exception:
        return []


def planning_signals(agent_id, ops=None, limit=4):
    """Send only fixed vocabulary to a model, never stored prose or identifiers."""
    return [
        " · ".join(
            filter(
                None,
                (
                    r["op"],
                    r["kind"],
                    r["code"],
                    r["label"],
                    (
                        "复查时调整的字段 " + "、".join(r["changed"])
                        if r["changed"]
                        else ""
                    ),
                    r["advice"],
                ),
            )
        )
        for r in hints(agent_id, ops, limit)
    ]


def schema_hints(agent_id):
    """Bounded first-paint hints. Do not create storage on a schema read."""
    try:
        if not (geology._home(agent_id) / "petrel-cases.sqlite").is_file():
            return []
        with _store(agent_id) as (db, enabled, _):
            if not enabled:
                return []
            return _compact(_list(db, limit=_MAX_CASES))
    except Exception:
        return []


def manage(agent, action, body):
    """Settings are re-read from the same expert database after every change."""
    with _store(agent, write=action != "status") as (db, enabled, _):
        if action == "settings":
            enabled = body["enabled"]
            db.execute("update settings set enabled=? where id=1", (int(enabled),))
        elif action == "clear_cases":
            db.execute("delete from cases")
            db.execute(
                "update settings set salt=? where id=1", (secrets.token_bytes(32),)
            )
        elif action in ("toggle", "forget"):
            cur = (
                db.execute("delete from cases where id=?", (body["id"],))
                if action == "forget"
                else db.execute(
                    "update cases set active=? where id=?",
                    (int(body["enabled"]), body["id"]),
                )
            )
            if cur.rowcount != 1:
                raise LookupError()
        cases = _list(db, active=False, limit=_MAX_CASES)
        enabled = bool(
            db.execute("select enabled from settings where id=1").fetchone()[0]
        )
        return {
            "enabled": enabled,
            "total": len(cases),
            "limit": _MAX_CASES,
            "cases": cases,
            "case_hints": _compact(cases) if enabled else [],
        }


def _classify(op, params, data):
    """An accepted command or a ready gate is never proof of a successful write."""
    if not isinstance(data, dict) or not data:
        return None
    if op in _TRANSFER:
        if data.get("kind") != params.get("kind", "surfaces") or data.get(
            "inventory_only"
        ):
            return None
        if not (
            re.fullmatch("[0-9a-f]{16}", str(data.get("run_id", "")))
            and re.fullmatch("[0-9a-f]{64}", str(data.get("sha256", "")))
            and (not params.get("checkpoint") or params["checkpoint"] == data["run_id"])
        ):
            return None
        if (
            data.get("transfer_status") == "verified"
            and all(data.get(k) is True for k in geology._VERIFICATION)
            and data.get("objects")
        ):
            return "verified", "readback"
        if (
            op == "geology.check"
            and data.get("transfer_status") == "ready"
            and data.get("ready") is True
        ):
            return "ready", "ready"
        return "review", "review"
    if op in LOCAL:
        if (
            data.get("stage") != op.partition(".")[2]
            or not re.fullmatch("[a-f0-9]{16}", str(data.get("run_id", "")))
            or op == "geology.qc"
            and data.get("passed") is not True
        ):
            return None
        return "completed", "stage"
    if op in _READBACK and data.get("verified") is True and data.get("id"):
        return "verified", "readback"
    if OPERATIONS[op].mutation:
        return "review", "review"
    if (
        data.get("valid") is False
        or data.get("enabled") is False
        or data.get("verified") is False
    ):
        return "review", "review"
    return "read", "query"


def _branches(body, response):
    """A composition can return ok while individual branches pause or fail."""
    config = body.get("config", {})
    if body.get("mode") != "run" or not isinstance(config, dict):
        return
    source = {k: config.get(k) for k in ("dataset", "checkpoint")}
    if response.get("ok") is False:
        error = response.get("error", {})
        stage = config.get("start")
        if stage in geology.STAGES and error.get("code") in _CODES:
            yield geology.STAGES.index(stage) + 1, {
                "op": "geology." + stage,
                "params": source,
            }, "failed", "validation", error, {}
        return
    result = response.get("result", {})
    if result.get("mode") != "run" or any(
        result.get(k) != v for k, v in source.items()
    ):
        return
    for row in result.get("items", [])[:8]:
        stage = row.get("stage")
        if stage not in geology.STAGES or not row.get("id"):
            continue
        i = geology.STAGES.index(stage) + 1
        step = {
            "op": "geology." + stage,
            "params": {**source, **row.get("params", {}).get(stage, {})},
            "branch": [row["id"], row.get("well")],
        }
        if row.get("status") == "completed" and re.fullmatch(
            "[a-f0-9]{16}", str(row.get("run_id", ""))
        ):
            yield i, step, "completed", "stage", {}, row
        elif (
            row.get("status") in ("paused", "failed")
            and row.get("error", {}).get("code") in _CODES
        ):
            yield i, step, "failed", "execution", row["error"], {}


def _events(body, response, phase):
    if phase == "compose":
        yield from _branches(body, response)
        return
    steps = body.get("steps")
    if not isinstance(steps, list):
        steps = [body] if body.get("op") in OPERATIONS else []
    if not 1 <= len(steps) <= 40:
        return
    validation = phase in _VALIDATION
    rows = response.get("steps")
    if response.get("executed") is True and isinstance(rows, list) and not validation:
        for row in rows:
            if not isinstance(row, dict) or row.get("ok") is not True:
                continue
            i = row.get("index")
            if type(i) is not int or not 1 <= i <= len(steps):
                continue
            step = steps[i - 1]
            if (
                not isinstance(step, dict)
                or step.get("op") != row.get("op")
                or step.get("op") not in OPERATIONS
            ):
                continue
            if phase == "debug" and body.get("index") != i:
                continue
            data = row.get("result")
            verdict = _classify(step["op"], step.get("params", {}), data)
            if verdict:
                yield i, step, *verdict, {}, data
    if validation and response.get("ok") is True:
        for i, step in enumerate(steps, 1):
            if isinstance(step, dict) and step.get("op") in OPERATIONS:
                if phase == "edit":
                    changes = {
                        r["field"]: r["after"]
                        for r in response.get("changes", [])
                        if r.get("index") == i
                        and r.get("op") == step["op"]
                        and "after" in r
                    }
                    if not changes:
                        continue
                    step = {**step, "params": {**step.get("params", {}), **changes}}
                yield i, step, "validated", "validation", {}, {}
    error = response.get("error")
    if (
        response.get("ok") is not False
        or not isinstance(error, dict)
        or error.get("code") not in _CODES
    ):
        return
    fallback = body.get("start") if phase == "edit" else body.get("index")
    i = error.get(
        "index", fallback if fallback is not None else 1 if len(steps) == 1 else None
    )
    if type(i) is not int or not 1 <= i <= len(steps):
        return
    step = steps[i - 1]
    if not isinstance(step, dict) or step.get("op") not in OPERATIONS:
        return
    preflight = (
        step["op"] == "geology.import"
        and error.get("submitted") is False
        and error.get("preflight_op") in ("geology.check", "bridge.info")
    )
    submitted = error.get("committed") or (
        not validation
        and OPERATIONS[step["op"]].mutation
        and error["code"] in _UNCERTAIN
        and not preflight
    )
    evidence = (
        "validation"
        if validation
        else ("preflight" if not submitted and preflight else "execution")
    )
    yield i, step, "unknown" if submitted else "failed", evidence, error, {}


def _save_event(db, salt, body, response, phase, event):
    i, step, status, evidence, error, data = event
    op = step["op"]
    params = step.get("params", {})
    if not isinstance(params, dict):
        params = {}
    kind = params.get("kind", "surfaces") if op in _TRANSFER else ""
    if kind not in GROUPS:
        kind = ""
    fields = OPERATIONS[op].params
    values = {k: _signature(salt, params[k]) for k in fields if k in params}
    target = {k: v for k, v in values.items() if k in _TARGET}
    # Bind repairs to the same expert, project, session, position and target.
    # Only keyed digests of parameters ever touch the database.
    session = response.get("session") if phase == "debug" else None
    branch = step.get("branch") if phase == "compose" else None
    scope = _signature(
        salt, [phase, session, body.get("project"), i, op, kind, target, branch]
    )
    code = error.get("code", "")
    invalid = sorted(
        k
        for k in fields
        if k == error.get("target")
        or k in (error.get("errors") or {})
        or k in (error.get("missing") or ())
    )
    now = geology._now()
    doc = dict(
        op=op,
        kind=kind,
        index=i,
        phase=phase,
        status=status,
        code=code,
        fields=invalid,
        count=1,
        first=now,
        updated=now,
        evidence=evidence,
        proof=_signature(salt, [scope, status, code, values, data])[:16],
    )
    key = secrets.token_hex(12)
    match = db.execute(
        "select * from cases where scope=? order by stamp desc limit 1", (scope,)
    ).fetchone()
    if match:
        previous = json.loads(match["body"])
        if not match["active"] and previous["code"] == code:
            return False
        before = json.loads(match["fields"])
        if (
            match["active"]
            and previous["status"] == status
            and previous["code"] == code
            and before == values
        ):
            doc.update(first=previous["first"], count=previous["count"] + 1)
            key = match["id"]
        elif (
            match["active"]
            and previous["status"] == "failed"
            and status in ("validated", "completed", "read", "verified", "ready")
            and (session or target)
            and not any(isinstance(params.get(k), dict) for k in target)
        ):
            doc.update(
                first=previous["first"],
                code=previous["code"],
                fields=previous["fields"],
                status=(
                    "validated"
                    if status == "validated"
                    else "ready" if status == "ready" else "recovered"
                ),
                changed=sorted(k for k in fields if before.get(k) != values.get(k)),
                prior_proof=previous["proof"],
            )
            key = match["id"]
    if status == "validated" and "prior_proof" not in doc:
        return False
    db.execute(
        "insert or replace into cases values(?,1,?,?,?,?)",
        (key, time.time_ns(), scope, json.dumps(doc), json.dumps(values)),
    )
    return True


def record_execution(agent_id, body, response, *, phase="debug"):
    """Server-only hook. Never alter an execution receipt or retry an operation."""
    try:
        if phase not in (*_VALIDATION, "debug", "execute"):
            return {"ok": False, "recorded": 0}
        events = list(_events(body, response, phase))
        if not events:
            return {"ok": True, "recorded": 0}
        with _store(agent_id, write=True) as (db, enabled, salt):
            if not enabled:
                return {"ok": True, "recorded": 0, "enabled": False}
            count = sum(_save_event(db, salt, body, response, phase, e) for e in events)
            db.execute(
                "delete from cases where id in (select id from cases order by stamp desc limit -1 offset ?)",
                (_MAX_CASES,),
            )
        return {"ok": True, "recorded": count}
    except Exception:  # Failure to remember is never a reason to repeat a write.
        return {"ok": False, "recorded": 0, "code": "CASE_STORAGE"}
