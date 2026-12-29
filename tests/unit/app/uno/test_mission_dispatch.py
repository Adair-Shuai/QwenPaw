# -*- coding: utf-8 -*-
"""Mounted planning, host admission, cancellation and verified hand-offs."""

import asyncio
import json
import sqlite3
import time
from types import SimpleNamespace
from uuid import uuid4

import pytest

from plugins.bundle.uno.bridge import dispatch
from plugins.bundle.uno.core import (
    mission_planner,
    mission_tools,
    sources_catalog,
)
from plugins.bundle.uno.core.state import UnoState
from plugins.bundle.uno.core.watch_loop import WatchMonitor
from qwenpaw.app.chats.models import ChatSpec

GOAL = (
    "请让@实验专家 专家执行：调用 get_current_time 工具并仅报告返回的日期和时间，"
    "然后让@复核专家 综合结果并保留日期和时间，最后让@复核专家 验收结果并保留日期和时间"
)
INSTRUCTION = "调用 get_current_time 工具并仅报告返回的日期和时间"
REPLY = "已核验的原始回执 2026-12-29 10:27"


@pytest.fixture(name="host")
async def _host(console, monkeypatch):
    from qwenpaw.app.routers import console as router

    console.app.state.uno_watch_monitor = WatchMonitor()
    host = SimpleNamespace(
        tasks={},
        calls=[],
        cancelled=[],
        sent=asyncio.Event(),
        release=asyncio.Event(),
        mode="completed",
        inputs=[],
    )
    host.release.set()

    async def submit(payload, request):
        host.calls.append(payload)
        assert request.state.agent_id == "lab"
        assert "x-agent-id" not in request.headers
        assert "x-session-project-dir" not in request.headers
        session = payload["session_id"]
        key = uuid4().hex
        chat = ChatSpec(
            id="c-" + key,
            user_id="default",
            session_id=session,
            channel="console",
        )
        repo = console.workspaces["lab"].repo
        data = await repo.load()
        data.chats.append(chat)
        await repo.save(data)
        task = {
            **{k: v for k, v in payload.items() if k.startswith("caller_")},
            "client_request_id": payload["client_request_id"],
            "task_id": key,
            "target_agent_id": "lab",
            "target_session_id": session,
            "target_chat_id": chat.id,
            "state": host.mode,
            "result": {
                "output": [
                    {
                        "type": "tool_call",
                        "name": "get_current_time",
                        "arguments": "private-parameters",
                    },
                    {
                        "role": "assistant",
                        "type": "message",
                        "content": [{"type": "text", "text": REPLY}],
                    },
                ],
            },
        }
        host.sent.set()
        await host.release.wait()
        host.tasks[key] = task
        return {"task_id": key}

    async def lookup(ids):
        return {key: host.tasks[key] for key in ids if key in host.tasks}

    async def recover(row):
        return next(
            (
                t
                for t in host.tasks.values()
                if t["caller_session_id"] == row.session
            ),
            None,
        )

    async def cancel(task_id, caller_session_id, cascade):
        task = host.tasks[task_id]
        assert task["caller_session_id"] == caller_session_id
        assert cascade == "request_cancel"
        task["state"] = "cancelled"
        host.cancelled.append(task_id)

    async def acknowledge(task_id):
        host.tasks[task_id]["notified_at"] = time.time()

    async def infer(_system, data, verify, *, profile):
        await verify()
        assert profile.agent_id == "qa"
        host.inputs.append(data["inputs"])
        return "下游交付 " + str(len(host.inputs))

    monkeypatch.setattr(dispatch, "supported", lambda: True)
    monkeypatch.setattr(dispatch, "lookup", lookup)
    monkeypatch.setattr(dispatch, "recover", recover)
    monkeypatch.setattr(dispatch, "acknowledge", acknowledge)
    monkeypatch.setattr(
        router,
        "post_console_chat_task",
        submit,
        raising=False,
    )
    monkeypatch.setattr(
        router,
        "cancel_console_chat_task",
        cancel,
        raising=False,
    )
    monkeypatch.setattr(mission_tools, "infer", infer)
    return host


async def _plan(api):
    preview = await api.post("missions/plan", json={"goal": GOAL})
    assert preview.status_code == 200, preview.text
    data = preview.json()
    assert [
        (s["kind"], s["agent_id"], s["depends_on"]) for s in data["steps"]
    ] == [
        ("dispatch", "lab", []),
        ("synthesize", "qa", [1]),
        ("check", "qa", [2]),
    ]
    assert data["steps"][0]["instruction"] == INSTRUCTION
    return {
        **data,
        "goal": GOAL,
        "request_id": uuid4().hex,
        "dispatch_confirmations": [
            {"slot": 1, "agent_id": "lab", "instruction": INSTRUCTION},
        ],
    }


def _path(plan):
    return "missions/" + plan["request_id"]


async def _detail(api, plan):
    response = await api.get(_path(plan))
    assert response.status_code == 200, response.text
    return response.json()


def _error(response, status, code):
    assert response.status_code == status, response.text
    assert response.json()["detail"]["reason"] == code


async def test_dispatch_local_and_smart_plans_require_exact_consent(
    console,
    host,
    monkeypatch,
):
    api = console.api
    plan = await _plan(api)
    for prefix in (
        "请让@实验专家执行：",
        "请让@实验专家 专家执行工具：",
        "Ask @lab to execute with tools: ",
        "Expert execution: ",
    ):
        literal = "「请比对 @qa，保留标点」"
        response = await api.post(
            "missions/plan",
            json={"goal": prefix + literal},
        )
        (proposal,) = response.json()["steps"]
        assert proposal["kind"] == "dispatch"
        assert proposal["agent_id"] == "lab"
        assert proposal["instruction"] == literal

    async def smart(system, _body, verify):
        await verify()
        assert "dispatch" in system
        return json.dumps(
            {
                "steps": [
                    {
                        "kind": "dispatch",
                        "expert": 1,
                        "instruction": INSTRUCTION,
                        "depends_on": [],
                    },
                ],
            },
        )

    monkeypatch.setattr(mission_planner, "infer", smart)
    smart_plan = await api.post(
        "missions/plan",
        json={"goal": GOAL, "smart": True},
    )
    assert smart_plan.json()["steps"] == plan["steps"][:1]
    approval = plan.pop("dispatch_confirmations")[0]
    _error(
        await api.post("missions", json=plan),
        422,
        "UNO_MISSION_DISPATCH_CONFIRM",
    )
    for mismatch in [
        [],
        [{**approval, "instruction": INSTRUCTION + " "}],
        [{**approval, "agent_id": "qa"}],
        [{**approval, "slot": 2}],
        [approval, approval],
    ]:
        _error(
            await api.post(
                "missions",
                json={**plan, "dispatch_confirmations": mismatch},
            ),
            422,
            "UNO_MISSION_DISPATCH_CONFIRM",
        )
    plan["dispatch_confirmations"] = [approval]
    tool = plan["steps"][0]
    for invalid in [
        [{**tool, "agent_id": ""}],
        [{**tool, "approval_level": "NEVER"}],
        [tool, {**tool, "depends_on": [1]}],
    ]:
        rejected = await api.post("missions", json={**plan, "steps": invalid})
        assert rejected.status_code == 422
    monkeypatch.setattr(dispatch, "supported", lambda: False)
    _error(
        await api.post("missions/plan", json={"goal": GOAL}),
        409,
        "UNO_DISPATCH_UNSUPPORTED",
    )
    _error(
        await api.post("missions", json=plan),
        409,
        "UNO_DISPATCH_UNSUPPORTED",
    )
    assert not host.calls
    assert not (await api.get("missions")).json()["missions"]


def _verify_single_dispatch(host, plan, detail, edited):
    tool, summary, assessment = detail["steps"]
    (sent,) = host.calls
    assert sent["input"] == [
        {"role": "user", "content": [{"type": "text", "text": edited}]},
    ]
    assert sent["request_context"] == {"approval_level": "STRICT"}
    assert sent["caller_channel"] == "uno"
    assert sent["client_request_id"] == tool["dispatch_id"]
    assert tool["dispatch_id"] != plan["request_id"]
    task = host.tasks[tool["task_id"]]
    assert task["notified_at"]
    assert task["target_chat_id"] == tool["chat_id"]
    assert tool["output"] == REPLY
    assert tool["tools"] == ["get_current_time"]
    assert host.inputs[0][0]["draft"] == REPLY
    assert host.inputs[1][0]["draft"] == summary["output"]
    assert "下游交付 2" in assessment["output"]
    assert "private-parameters" not in str(detail) + str(host.inputs)
    return tool


async def test_dispatch_mission_executes_once_and_joins_verified_tool_result(
    console,
    host,
    monkeypatch,
):
    api = console.api
    plan = await _plan(api)
    edited = "仅调用 get_current_time，省略日期"
    plan["steps"][0]["instruction"] = edited
    plan["dispatch_confirmations"][0]["instruction"] = edited
    submit = dispatch.submit
    current = sources_catalog.current
    raced = False

    async def another_chat(*args, profiles_only, **kwargs):
        nonlocal raced
        if not raced and host.tasks and not profiles_only:
            raced = True
            return False
        return await current(*args, profiles_only=profiles_only, **kwargs)

    async def dropped(*args):
        await submit(*args)
        raise OSError("connection lost after admission")

    monkeypatch.setattr(dispatch, "submit", dropped)
    monkeypatch.setattr(sources_catalog, "current", another_chat)
    headers = {"X-Agent-Id": "qa", "X-Session-Project-Dir": "outside"}
    replies = await asyncio.gather(
        *(api.post("missions", json=plan, headers=headers) for _ in range(2)),
    )
    assert all(r.status_code == 200 for r in replies), [
        r.text for r in replies
    ]
    detail = await _detail(api, plan)
    assert detail["status"] == "completed", detail
    assert raced
    tool = _verify_single_dispatch(host, plan, detail, edited)
    (row,) = (await api.get("dispatches")).json()["dispatches"]
    assert row["id"] == tool["dispatch_id"]
    assert (await api.post("missions", json=plan)).json() == detail
    changed = json.loads(json.dumps(plan))
    changed["steps"][0]["instruction"] = INSTRUCTION
    changed["dispatch_confirmations"][0]["instruction"] = INSTRUCTION
    _error(
        await api.post("missions", json=changed),
        409,
        "UNO_MISSION_CONFLICT",
    )
    _error(
        await api.post(
            "dispatches",
            json={
                "request_id": tool["dispatch_id"],
                "agent_id": "lab",
                "instruction": "不能借用原任务编号重派",
                "confirmed": True,
                "scope_revision": plan["scope_revision"],
            },
        ),
        409,
        "UNO_DISPATCH_CONFLICT",
    )
    assert len(host.calls) == 1 and len(host.inputs) == 2
    export = await api.get(
        _path(plan) + "/export/md",
        params={"version": detail["version"]},
    )
    assert export.status_code == 200
    for field in ("task_id", "chat_id", "dispatch_id"):
        assert tool[field] in export.text
    assert "get_current_time" in export.text
    _error(
        await api.post(
            _path(plan) + "/schedule",
            json={
                "frequency": "daily",
                "version": 0,
                "job_version": detail["version"],
                "scope_revision": detail["scope_revision"],
                "at": int(time.time()) + 3600,
                "allow_model": True,
            },
        ),
        409,
        "UNO_MISSION_DISPATCH_SCHEDULE",
    )
    assert not (await api.get(_path(plan) + "/schedule")).json()["at"]


async def test_dispatch_mission_revocation_masks_receipt_and_all_descendants(
    console,
    host,
):
    api = console.api
    plan = await _plan(api)
    assert (await api.post("missions", json=plan)).status_code == 200
    original = await _detail(api, plan)
    assert original["status"] == "completed", original
    (task,) = host.tasks.values()
    tool, message = task["result"]["output"]
    for data, key in [
        (task, "caller_user_id"),
        (task, "target_chat_id"),
        (task, "client_request_id"),
        (tool, "name"),
        (message["content"][0], "text"),
    ]:
        prior = data[key]
        data[key] = "changed"
        masked = await _detail(api, plan)
        for step in masked["steps"]:
            assert not step["output"] and not step["tools"]
            assert not step["dispatch_id"] and not step["task_id"]
            assert not step["chat_id"]
            assert step["code"] == "UNO_MISSION_SOURCE_CHANGED"
        _error(
            await api.get(
                _path(plan) + "/export/md",
                params={"version": original["version"]},
            ),
            409,
            "UNO_MISSION_SCOPE_CHANGED",
        )
        data[key] = prior
    assert await _detail(api, plan) == original
    console.profiles["lab"].enabled = False
    _error(await api.get(_path(plan)), 409, "UNO_MISSION_SCOPE_CHANGED")
    assert not (await api.get("missions")).json()["missions"]


async def test_dispatch_mission_refuses_replay_after_host_failure(
    console,
    host,
):
    host.mode = "failed"
    api = console.api
    plan = await _plan(api)
    assert (await api.post("missions", json=plan)).status_code == 200
    failed = await _detail(api, plan)
    step = failed["steps"][0]
    assert failed["status"] == "failed"
    assert step["code"] == "UNO_DISPATCH_FAILED"
    assert not step["output"] and step["chat_id"] and step["task_id"]
    _error(
        await api.post(
            _path(plan) + "/actions",
            json={"action": "retry", "step": 1, "version": failed["version"]},
        ),
        409,
        "UNO_MISSION_DISPATCH_REPLAN",
    )
    assert (await api.post("missions", json=plan)).json() == failed
    assert len(host.calls) == 1 and not host.inputs


async def test_dispatch_mission_cancellation_during_admission_stops_original(
    console,
    host,
):
    api = console.api
    host.mode = "running"
    host.release.clear()
    plan = await _plan(api)
    request = asyncio.create_task(api.post("missions", json=plan))
    try:
        await asyncio.wait_for(host.sent.wait(), timeout=10)
        current = await _detail(api, plan)
        assert current["status"] == "running"
        command = {"action": "cancel", "version": current["version"]}
        response = await api.post(_path(plan) + "/actions", json=command)
        assert response.json()["status"] == "cancelled"
    finally:
        host.release.set()
        await asyncio.wait_for(request, timeout=10)
    cancelled = await _detail(api, plan)
    (task,) = host.tasks.values()
    assert cancelled["steps"][0]["task_id"] == task["task_id"]
    assert cancelled["status"] == task["state"] == "cancelled"
    assert (
        await api.post(_path(plan) + "/actions", json=command)
    ).json() == cancelled
    assert host.cancelled == [task["task_id"]]
    assert len(host.calls) == 1 and not host.inputs


async def test_dispatch_mission_interruption_never_resubmits_or_relabels_host(
    console,
    host,
    tmp_path,
):
    host.mode = "running"
    api = console.api
    plan = await _plan(api)
    request = asyncio.create_task(api.post("missions", json=plan))
    try:
        await asyncio.wait_for(host.sent.wait(), timeout=10)
        path = UnoState(tmp_path / "uno").path
        with sqlite3.connect(path) as db:
            raw = db.execute("SELECT payload FROM missions").fetchone()[0]
            data = json.loads(raw)
            assert "dispatch_confirmations" not in raw
            assert data["states"][0]["dispatch_id"]
            data["states"][0]["deadline"] = time.time() + 12
            db.execute("UPDATE missions SET payload=?", (json.dumps(data),))
        # A slow approval keeps the slot while the same worker is alive.
        async with asyncio.timeout(8):
            while data["states"][0]["deadline"] < time.time() + 90:
                await asyncio.sleep(0.1)
                with sqlite3.connect(path) as db:
                    raw = db.execute(
                        "SELECT payload FROM missions",
                    ).fetchone()[0]
                    data = json.loads(raw)
        with sqlite3.connect(path) as db:
            data["states"][0]["deadline"] = 1
            db.execute("UPDATE missions SET payload=?", (json.dumps(data),))
    finally:
        await asyncio.wait_for(request, timeout=10)
    expired = await _detail(api, plan)
    assert expired["status"] == "failed"
    assert expired["steps"][0]["code"] == "UNO_MISSION_INTERRUPTED"
    (task,) = host.tasks.values()
    assert expired["steps"][0]["task_id"] == task["task_id"]
    task["state"] = "completed"
    after = (await api.post("missions", json=plan)).json()
    assert after["status"] == "failed"
    assert not after["steps"][0]["output"]
    assert len(host.calls) == 1 and not host.inputs


async def test_dispatch_mission_revalidates_before_model_and_retries_text_only(
    console,
    host,
    monkeypatch,
):
    api = console.api
    plan = await _plan(api)
    infer = mission_tools.infer

    async def revoke_before_send(_system, _data, verify, **_):
        (task,) = host.tasks.values()
        task["caller_agent_id"] = "other"
        await verify()
        pytest.fail("An unverified result reached a model")

    monkeypatch.setattr(mission_tools, "infer", revoke_before_send)
    assert (await api.post("missions", json=plan)).status_code == 200
    failed = await _detail(api, plan)
    assert failed["status"] == "failed" and not host.inputs
    assert failed["steps"][0]["code"] == "UNO_MISSION_SOURCE_CHANGED"
    assert failed["steps"][1]["code"] == "UNO_MISSION_SCOPE_CHANGED"
    retry = {"action": "retry", "step": 2, "version": failed["version"]}
    path = _path(plan) + "/actions"
    _error(await api.post(path, json=retry), 409, "UNO_MISSION_SCOPE_CHANGED")
    monkeypatch.setattr(mission_tools, "infer", infer)
    (task,) = host.tasks.values()
    task["caller_agent_id"] = "lab"
    assert (await api.post(path, json=retry)).status_code == 200
    complete = await _detail(api, plan)
    assert complete["status"] == "completed"
    assert [s["attempt"] for s in complete["steps"]] == [1, 2, 1]
    assert len(host.calls) == 1 and len(host.inputs) == 2


async def test_adaptive_review_keeps_one_tool_receipt_across_replanning(
    console,
    host,
    monkeypatch,
):
    api = console.api
    plan = {**await _plan(api), "auto_rounds": 2}
    config = console.workspaces["qa"].workspace_dir / "agent.json"
    raw = json.loads(config.read_text("utf-8"))
    raw["active_model"] = {"provider_id": "test", "model": "pinned"}
    config.write_text(json.dumps(raw), "utf-8")
    answers = [
        "汇总 " + REPLY,
        "应保留日期和时区",
        '{"action":"revise","reason":"核对时间信息，不要再次读取工具"}',
        "核对稿 " + REPLY,
        '{"action":"finish","reason":"已保留原值"}',
    ]

    async def infer(_system, data, verify, *, profile):
        await verify()
        assert profile.agent_id == "qa"
        host.inputs.append(data)
        return answers[len(host.inputs) - 1]

    monkeypatch.setattr(mission_tools, "infer", infer)
    assert (await api.post("missions", json=plan)).status_code == 200
    done = await _detail(api, plan)
    assert done["status"] == "completed", done
    assert done["autonomy"]["delivery"] == 5
    assert len(host.calls) == 1 and len(host.inputs) == 5
    assert [s["kind"] for s in done["steps"][3:]] == [
        "check",
        "synthesize",
        "check",
    ]
    assert REPLY in done["steps"][4]["output"]
    assert "private-parameters" not in str(host.inputs)
    assert (await api.post("missions", json=plan)).json() == done
    assert len(host.calls) == 1
    key = done["steps"][0]["task_id"]
    host.tasks[key]["result"]["output"][-1]["content"][0]["text"] = "无效"
    changed = await _detail(api, plan)
    assert all(
        s["code"] == "UNO_MISSION_SOURCE_CHANGED" for s in changed["steps"]
    )
    assert "已保留原值" not in str(changed)
