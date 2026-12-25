"""Reusable local workflows. Only checked declarative steps are persisted.

Browser-only drafts can still be incomplete. Shared-on-this-PC workflows are
separate, explicitly published to the selected expert and revision checked.
"""

import json
import re
import sqlite3
from contextlib import closing
from uuid import uuid4

from . import client, geology, pipeline

_LIBRARY_LIMIT = 16 * 1024 * 1024
_LIBRARY_COUNT = 300


def _sanitize(doc):
    if (
        not isinstance(doc, dict)
        or set(doc) - {"name", "steps", "breakpoints", "workflowSteps"}
        or not pipeline._text(doc.get("name"), 120)
    ):
        raise geology.Issue(
            "WORKFLOW_INVALID",
            "请填写 1 至 120 字的流程名。只接受步骤、断点和工作流节点名称。",
            "name",
        )
    plan = pipeline.plan(doc.get("steps"))
    if not plan["ok"]:
        e = plan["error"]
        raise geology.Issue(
            "WORKFLOW_INVALID",
            f"第 {e['index']} 步未通过校验，请打开草稿核对后再存入。",
            e["target"],
            index=e["index"],
        )
    steps = plan["steps"]
    points = doc.get("breakpoints", [])
    if (
        not isinstance(points, list)
        or len(points) > len(steps)
        or any(type(i) is not int or not 1 <= i <= len(steps) for i in points)
    ):
        raise geology.Issue(
            "BREAKPOINT_INVALID", "请将断点设在有效节点上。", "breakpoints"
        )
    labels = doc.get("workflowSteps", {})
    if not isinstance(labels, dict):
        raise geology.Issue(
            "WORKFLOW_INVALID", "原生节点名称需要与工程工作流对应。", "workflowSteps"
        )
    for k, v in labels.items():
        if (
            not isinstance(k, str)
            or not re.fullmatch(r"[1-9]\d?", k)
            or int(k) > len(steps)
            or steps[int(k) - 1]["op"] != "workflows.run"
            or not isinstance(v, str)
            or v not in pipeline._NATIVE_STEPS
        ):
            raise geology.Issue(
                "WORKFLOW_INVALID", "原生节点与工作流位置不匹配。", "workflowSteps"
            )
    safe = {
        "name": doc["name"],
        "steps": steps,
        "breakpoints": sorted(set(points)),
        "workflowSteps": labels,
    }
    text = json.dumps(safe, ensure_ascii=False, allow_nan=False)
    if len(text.encode("utf-8")) > 256 * 1024:
        raise geology.Issue(
            "WORKFLOW_SIZE", "流程超过 256 KiB，请拆分后保存。", "steps"
        )
    return text


def _database(agent):
    folder = geology._home(agent)
    folder.mkdir(parents=True, exist_ok=True)
    return folder / "workflows.sqlite"


def _identity(body):
    if (
        not isinstance(body.get("id"), str)
        or not re.fullmatch(r"[a-f0-9]{32}", body["id"])
        or type(body.get("revision")) is not int
        or body["revision"] <= 0
    ):
        raise geology.Issue(
            "WORKFLOW_VERSION", "缺少有效的流程版本，请刷新流程库。", "revision"
        )
    return body["id"], body["revision"]


def _list(con):
    return [
        {
            "id": row[0],
            "revision": row[1],
            "updated": row[2],
            "archived": bool(row[3]),
            "doc": json.loads(row[4]),
        }
        for row in con.execute(
            "select id, revision, updated, archived, doc from library order by archived, updated desc, rowid desc"
        )
    ]


def _recipe(doc):
    from .composition import validate_config

    if (
        not isinstance(doc, dict)
        or set(doc) != {"name", "config"}
        or not pipeline._text(doc.get("name"), 120)
    ):
        raise geology.Issue(
            "WORKFLOW_INVALID", "请给组合试验命名，定义中不能包含回执或执行指令。", "name"
        )
    validate_config(doc["config"])
    return json.dumps(doc, ensure_ascii=False, allow_nan=False)


def _request(agent, body=None, recipes=False):
    filename = _database(agent)
    if recipes:
        filename = filename.with_name("experiments.sqlite")
    with closing(sqlite3.connect(filename, timeout=5)) as con, con:
        con.execute(
            "create table if not exists library("
            "id text primary key, revision integer not null, updated text, "
            "archived integer not null, name text not null unique, doc text not null)"
        )
        saved = None
        if body is not None:
            action = body.get("action")
            con.execute("begin immediate")
            if action not in ("create", "replace", "archive", "restore"):
                raise geology.Issue(
                    "WORKFLOW_OPERATION", "请选择保存、更新、归档或恢复。", "action"
                )
            if action in ("replace", "create"):
                doc = (_recipe if recipes else _sanitize)(body.get("doc"))
                name = body["doc"]["name"].casefold()
                excluded = _identity(body)[0] if action == "replace" else ""
                size = con.execute(
                    "select count(*),coalesce(sum(length(cast(doc as blob))),0) from library where id<>?",
                    (excluded,),
                ).fetchone()
                if (
                    size[0] >= _LIBRARY_COUNT
                    or size[1] + len(doc.encode("utf-8")) > _LIBRARY_LIMIT
                ):
                    raise geology.Issue(
                        "WORKFLOW_SIZE",
                        "该专家的流程库容量不足，请先导出本地 JSON。",
                        "steps",
                    )
            if action == "create":
                saved = uuid4().hex
                con.execute(
                    "insert into library values (?,1,?,0,?,?)",
                    (saved, geology._now(), name, doc),
                )
            else:
                saved, expected = _identity(body)
                previous = con.execute(
                    "select revision,archived from library where id=?", (saved,)
                ).fetchone()
                if (
                    not previous
                    or expected != previous[0]
                    or bool(previous[1]) != (action == "restore")
                ):
                    raise geology.Issue(
                        "WORKFLOW_VERSION",
                        "该流程已变化。请刷新后重新打开目标版本，再决定是否更新。",
                        "revision",
                    )
                if action == "replace":
                    con.execute(
                        "update library set revision=revision+1,name=?,doc=?,updated=? where id=?",
                        (name, doc, geology._now(), saved),
                    )
                else:
                    con.execute(
                        "update library set revision=revision+1,archived=?,updated=? where id=?",
                        (int(action == "archive"), geology._now(), saved),
                    )
        return {"ok": True, "result": _list(con), "saved": saved}


def request(agent, body=None, *, recipes=False):
    try:
        return geology._guard(_request, agent, body, recipes)
    except sqlite3.IntegrityError:
        return client.failure(
            "WORKFLOW_EXISTS",
            "已有同名流程。请改名后保存，或先打开原版本再更新。",
            "name",
        )
    except sqlite3.Error:
        return client.failure(
            "WORKFLOW_STORAGE",
            "无法访问本机流程库，请复查目录权限和磁盘空间。",
            "library",
        )
