# -*- coding: utf-8 -*-
"""Mounted missions with real local sources and controlled model I/O."""

import asyncio
import json
import sqlite3
from collections import Counter
from uuid import uuid4

import pytest

from plugins.bundle.uno.core import mission_tools
from plugins.bundle.uno.core.mission_models import MissionPlan
from plugins.bundle.uno.core.mission_store import MissionStore
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.review_store import ReviewStore
from plugins.bundle.uno.core.service import Owner, UnoService
from plugins.bundle.uno.core.state import UnoState
from qwenpaw.schemas import Message, Role, TextContent


def _step(instruction, deps=(), agent="lab", kind="write"):
    return {
        "instruction": instruction,
        "agent_id": agent,
        "kind": kind,
        "depends_on": list(deps),
    }


async def _plan(console, *steps):
    console.app.state.uno_watch_monitor = object()
    revision = (await console.api.get("reviews")).json()["scope_revision"]
    return {
        "goal": "核对本周项目",
        "language": "zh",
        "steps": list(steps),
        "request_id": uuid4().hex,
        "scope_revision": revision,
    }


async def _detail(api, body):
    response = await api.get("missions/" + body["request_id"])
    assert response.status_code == 200, response.text
    return response.json()


async def _action(api, row, op, step=None):
    return await api.post(
        f"missions/{row['id']}/actions",
        json={"action": op, "version": row["version"], "step": step},
    )


def _conflict(response, reason="UNO_MISSION_STALE"):
    assert response.status_code == 409, response.text
    assert response.json()["detail"]["reason"] == reason


async def test_mission_rejects_invalid_dags_and_changed_scope(console):
    api = console.api
    body = await _plan(console, _step("初稿"))
    for invalid in (
        [],
        [_step("审批", [1])],
        [_step("前向", [2]), _step("后置")],
        [_step("初稿"), _step("重复", [1, 1])],
        [_step("初稿"), _step("查找", [1], kind="research")],
        [_step("非法", [True])],
        [_step("无专家", agent="")],
        [_step("太多")] * 21,
    ):
        response = await api.post("missions", json={**body, "steps": invalid})
        assert response.status_code == 422
    for changed in (
        {"scope_revision": "stale"},
        {"steps": [_step("未知", agent="foreign")]},
    ):
        response = await api.post("missions", json={**body, **changed})
        _conflict(response, "UNO_MISSION_SCOPE_CHANGED")
    assert not (await api.get("missions")).json()["missions"]


async def test_mission_retries_the_check_without_changing_the_timestamp(
    console,
    monkeypatch,
):
    api = console.api
    body = await _plan(
        console,
        _step("整理记录"),
        _step("验收结果并保留日期和时间", [1], kind="check"),
    )
    stamp = "2026-12-30 00:48:34"
    calls = []

    async def infer(_system, data, verify, *, profile):
        await verify()
        assert profile.agent_id == "lab"
        calls.append(data["instruction"])
        if not data["inputs"]:
            return "采样完成 " + stamp
        assert "24 小时制" in data["instruction"]
        assert data["inputs"][0]["draft"] == "采样完成 " + stamp
        if len(calls) == 2:
            return "时间为48:34（下午），日期为2026-12-30。验收准确。"
        return "原始时间为 " + stamp

    monkeypatch.setattr(mission_tools, "infer", infer)
    assert (await api.post("missions", json=body)).status_code == 200
    failed = await _detail(api, body)
    assert failed["status"] == "failed"
    assert failed["steps"][1]["code"] == "UNO_MISSION_TIME_MISMATCH"
    assert not failed["steps"][1]["output"]
    assert "验收准确" not in str(failed)
    assert (await _action(api, failed, "retry", 2)).status_code == 200
    final = await _detail(api, body)
    assert final["status"] == "completed"
    assert final["steps"][0] == failed["steps"][0]
    assert final["steps"][1]["attempt"] == 2
    assert stamp in final["steps"][1]["output"]
    assert len(calls) == 3 and calls[1] == calls[2]


async def test_mission_runs_dependencies_and_retries_only_the_failed_step(
    console,
    monkeypatch,
):
    api = console.api
    body = await _plan(
        console,
        _step("左侧"),
        _step("右侧", agent="qa"),
        _step("汇总", [2, 1], kind="synthesize"),
        _step("校核", [3], agent="qa", kind="check"),
    )
    calls = Counter()
    inputs = {}

    async def infer(_system, data, verify, *, profile):
        await verify()
        instruction = data["instruction"]
        assert profile.agent_id == (
            "qa" if instruction in ("右侧", "校核") else "lab"
        )
        calls[instruction] += 1
        inputs[instruction] = data["inputs"]
        if instruction == "右侧" and calls[instruction] == 1:
            raise ReviewError(503, "UNO_MISSION_MODEL_DISABLED")
        return instruction + "交付"

    monkeypatch.setattr(mission_tools, "infer", infer)
    started = await api.post("missions", json=body)
    assert started.json()["status"] == "queued"
    mixed = await _detail(api, body)
    assert mixed["status"] == "failed"
    assert mixed["failed"] == mixed["completed"] == 1
    assert mixed["steps"][1]["code"] == "UNO_MISSION_MODEL_DISABLED"
    assert mixed["steps"][2]["status"] == "pending"
    _conflict(await _action(api, mixed, "retry", 1))
    assert (await _action(api, mixed, "retry", 2)).status_code == 200
    final = await _detail(api, body)
    assert final["status"] == "completed" and final["completed"] == 4
    assert final["steps"][0] == mixed["steps"][0]
    assert final["steps"][1]["attempt"] == 2
    assert [x["draft"] for x in inputs["汇总"]] == ["右侧交付", "左侧交付"]
    assert [x["step"] for x in inputs["校核"]] == [3]
    assert (await _action(api, mixed, "retry", 2)).json() == final
    assert (await api.post("missions", json=body)).json() == final
    _conflict(
        await api.post("missions", json={**body, "goal": "另一个目标"}),
        "UNO_MISSION_CONFLICT",
    )
    assert calls == Counter({"左侧": 1, "右侧": 2, "汇总": 1, "校核": 1})


async def test_mission_slots_are_shared_with_reviews_and_duplicate_starts(
    console,
    monkeypatch,
    tmp_path,
):
    api = console.api
    body = await _plan(console, *[_step(str(i)) for i in range(5)])
    review = ReviewStore(UnoState(tmp_path / "uno"), "local:default")
    ids = []
    for _ in range(2):
        response = await api.post(
            "reviews",
            json={"topic": "岩心", "request_id": uuid4().hex},
        )
        ids.append(response.json()["id"])
    await review.claim(ids[0])
    entered, release = asyncio.Event(), asyncio.Event()
    calls = []

    async def infer(_system, data, verify, **_):
        await verify()
        calls.append(data["instruction"])
        if len(calls) == 2:
            entered.set()
        await release.wait()
        return "交付"

    monkeypatch.setattr(mission_tools, "infer", infer)
    task = asyncio.create_task(api.post("missions", json=body))
    try:
        await asyncio.wait_for(entered.wait(), 15)
        replay = await api.post("missions", json=body)
        assert replay.json()["status"] == "running"
        states = Counter(step["status"] for step in replay.json()["steps"])
        assert states == Counter(running=2, pending=3)
        with pytest.raises(ReviewError, match="UNO_REVIEW_BUSY"):
            await review.claim(ids[1])
        assert len(calls) == 2
    finally:
        release.set()
        assert (await task).status_code == 200
    assert sorted(calls) == list("01234")
    assert (await _detail(api, body))["completed"] == 5


async def test_mission_pause_resume_cancel_and_archive_preserve_receipts(
    console,
    monkeypatch,
):
    api = console.api
    body = await _plan(console, _step("一"), _step("二", [1]), _step("三", [2]))
    entered = [asyncio.Event(), asyncio.Event()]
    release = [asyncio.Event(), asyncio.Event()]
    calls = []

    async def infer(_system, data, verify, **_):
        await verify()
        i = len(calls)
        calls.append(data["instruction"])
        entered[i].set()
        await release[i].wait()
        return "保留原结果" if i == 0 else "迟到的结果"

    monkeypatch.setattr(mission_tools, "infer", infer)
    task = asyncio.create_task(api.post("missions", json=body))
    try:
        await asyncio.wait_for(entered[0].wait(), 15)
        current = await _detail(api, body)
        assert (await _action(api, current, "pause")).json()[
            "status"
        ] == "paused"
        _conflict(await _action(api, current, "cancel"))
    finally:
        release[0].set()
        assert (await task).status_code == 200
    paused = await _detail(api, body)
    assert paused["status"] == "paused" and calls == ["一"]
    assert paused["steps"][0]["output"] == "保留原结果"
    task = asyncio.create_task(_action(api, paused, "resume"))
    try:
        await asyncio.wait_for(entered[1].wait(), 15)
        current = await _detail(api, body)
        assert (await _action(api, current, "cancel")).status_code == 200
    finally:
        release[1].set()
        assert (await task).status_code == 200
    stopped = await _detail(api, body)
    assert stopped["status"] == "cancelled"
    assert calls == ["一", "二"] and "迟到的结果" not in str(stopped)
    assert stopped["steps"][0] == paused["steps"][0]
    archived = (await _action(api, stopped, "archive")).json()
    assert archived["archived"] and archived["steps"] == stopped["steps"]
    assert (await _action(api, stopped, "archive")).json() == archived
    _conflict(await _action(api, archived, "resume"), "UNO_MISSION_ARCHIVED")
    restored = (await _action(api, archived, "restore")).json()
    assert not restored["archived"] and restored["steps"] == stopped["steps"]


async def test_mission_revalidates_owner_and_research_before_delivery(
    console,
    monkeypatch,
    tmp_path,
):
    api = console.api
    body = await _plan(
        console,
        _step("青山项目", kind="research"),
        _step("起草", [1]),
    )
    note = console.workspaces["lab"].workspace_dir / "MEMORY.md"
    sent = []

    async def infer(_system, data, verify, **_):
        assert "甲线" in str(data) and "复测数据" not in str(data)
        note.write_text("不再可见", encoding="utf-8")
        await verify()
        sent.append(data)
        return "不应发出"

    monkeypatch.setattr(mission_tools, "infer", infer)
    assert (await api.post("missions", json=body)).status_code == 200
    assert not sent
    detail = "missions/" + body["request_id"]
    receipt = await _detail(api, body)
    assert receipt["steps"][0]["code"] == "UNO_MISSION_SOURCE_CHANGED"
    assert not receipt["steps"][0]["items"]
    assert "甲线" not in str(receipt)
    assert (
        await api.get(detail, headers={"X-QwenPaw-PawApp-Scope": "foreign"})
    ).status_code == 403
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        payload = db.execute("SELECT payload FROM missions").fetchone()[0]
        assert "甲线" not in payload and "不应发出" not in payload
        assert (
            json.loads(payload)["states"][1]["code"]
            == "UNO_MISSION_SCOPE_CHANGED"
        )
    other = MissionStore(UnoState(tmp_path / "uno"), "account:other")
    assert not await other.entries()
    with pytest.raises(ReviewError, match="UNO_MISSION_NOT_FOUND"):
        await other.get(body["request_id"])
    monkeypatch.setattr(
        mission_tools,
        "research_result",
        lambda *_: pytest.fail("metadata only"),
    )
    row = (await api.get("missions")).json()["missions"][0]
    assert row["status"] == "failed" and "steps" not in row
    console.profiles.pop("lab")
    assert not (await api.get("missions")).json()["missions"]


async def test_mission_hides_revoked_derivatives_but_keeps_other_deliveries(
    console,
    monkeypatch,
):
    api = console.api
    body = await _plan(
        console,
        _step("青山项目", kind="research"),
        _step("起草", [1]),
        _step("校核", [2], kind="check"),
        _step("独立任务", agent="qa"),
    )

    async def infer(_system, data, verify, **_):
        await verify()
        return "独立成果" if data["instruction"] == "独立任务" else "敏感内容"

    monkeypatch.setattr(mission_tools, "infer", infer)
    assert (await api.post("missions", json=body)).status_code == 200
    before = await _detail(api, body)
    assert before["status"] == "completed"
    assert "甲线" in str(before) and "敏感内容" in str(before)
    # A new matching message must not displace an existing source slot.
    catalog = console.workspaces["lab"].transcript_store
    turn = {
        "session_id": "private-lab",
        "user_id": "default",
        "channel": "console",
        "turn_id": "new-message",
    }
    catalog.start_turn(**turn)
    catalog.upsert_message(
        **turn,
        ordinal=0,
        message=Message(
            id="new-reply",
            role=Role.ASSISTANT,
            content=[TextContent(text="青山项目新增实验条件。")],
        ),
    )
    catalog.finish_turn(**turn, status="completed")
    assert await _detail(api, body) == before
    note = console.workspaces["lab"].workspace_dir / "MEMORY.md"
    note.write_text("青山项目改为新的方案。", encoding="utf-8")
    after = await _detail(api, body)
    assert "甲线" not in str(after) and "敏感内容" not in str(after)
    for step in after["steps"][:3]:
        assert step["code"] == "UNO_MISSION_SOURCE_CHANGED"
        assert not step["items"] and not step["output"]
    assert after["steps"][3] == before["steps"][3]
    assert after["steps"][3]["output"] == "独立成果"
    url = f"missions/{after['id']}/export/docx?version={after['version']}"
    _conflict(await api.get(url), "UNO_MISSION_SCOPE_CHANGED")
    receipt = await _action(api, after, "archive")
    assert receipt.json()["archived"] and "敏感内容" not in receipt.text


async def test_mission_interruption_expires_without_automatic_resubmission(
    console,
    tmp_path,
    monkeypatch,
):
    body = await _plan(console, _step("续写"))
    owner = Owner("default", authenticated=False)
    state = UnoState(tmp_path / "uno")
    service = UnoService(owner, console.app.state.multi_agent_manager, state)
    store = MissionStore(state, owner.scope)
    record, _ = await store.start(
        MissionPlan.model_validate(body),
        await service.review_materials(None),
    )
    _, slots = await store.tick(record.id, record.generation)
    assert slots == [1]
    with sqlite3.connect(state.path) as db:
        payload = json.loads(
            db.execute("SELECT payload FROM missions").fetchone()[0],
        )
        payload["states"][0]["deadline"] = 1
        db.execute("UPDATE missions SET payload=?", (json.dumps(payload),))
    calls = []

    async def infer(_system, data, verify, **_):
        await verify()
        calls.append(data["instruction"])
        return "恢复后的结果"

    monkeypatch.setattr(mission_tools, "infer", infer)
    expired = await _detail(console.api, body)
    assert expired["status"] == "failed"
    assert expired["steps"][0]["code"] == "UNO_MISSION_INTERRUPTED"
    assert (await console.api.post("missions", json=body)).json() == expired
    assert not calls
    assert (await _action(console.api, expired, "retry", 1)).status_code == 200
    await store.finish(record.id, 1, 1, None, "OLD_ERROR", lambda: True)
    restored = await _detail(console.api, body)
    assert restored["status"] == "completed" and calls == ["续写"]
    assert restored["steps"][0]["attempt"] == 2
