# -*- coding: utf-8 -*-
"""Mounted two-expert reviews with real transcripts and scoped receipts."""

import asyncio
import json
import sqlite3
from collections import Counter
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from plugins.bundle.uno.bridge import review as expert
from plugins.bundle.uno.core import sources
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.review_store import ReviewStore
from plugins.bundle.uno.core.service import Owner
from plugins.bundle.uno.core.state import UnoState
from plugins.bundle.uno.core.synthesis import fragments
from qwenpaw.schemas import Message, Role, TextContent


def _proposal(topic="岩心"):
    return {"topic": topic, "goal": "核实证据归属与测量条件", "request_id": uuid4().hex}


async def _plan(console, body=None):
    console.app.state.uno_watch_monitor = object()
    response = await console.api.post("reviews", json=body or _proposal())
    assert response.status_code == 200, response.text
    return response.json()


async def _detail(console, plan):
    response = await console.api.get("reviews/" + plan["id"])
    assert response.status_code == 200, response.text
    return response.json()


async def test_review_confirms_once_and_retries_only_original_failed_expert(
    console,
    monkeypatch,
    tmp_path,
):
    calls = Counter()
    enter = asyncio.Event()
    release = asyncio.Event()
    plan = await _plan(console)
    fail_agent = plan["members"][1]["agent_id"]
    assert {m["agent_id"] for m in plan["members"]} == {"lab", "qa"}
    assert len({m["assignment"] for m in plan["members"]}) == 2

    async def run(profile, *, topic, evidence, before_send, **_options):
        await before_send()
        calls[profile.agent_id] += 1
        assert all(item.agent_id == profile.agent_id for item in evidence)
        assert topic == "岩心"
        assert "secret-of-stranger" not in repr(evidence)
        enter.set()
        await release.wait()
        if profile.agent_id == fail_agent and calls[fail_agent] == 1:
            raise expert.ReviewError("REVIEW_MODEL_UNAVAILABLE")
        return [(1, fragments(evidence)[0]["excerpt"])]

    monkeypatch.setattr(expert, "run_expert_review", run)
    url = "reviews/" + plan["id"]
    run1 = asyncio.create_task(console.api.post(url + "/confirm", json={}))
    try:
        await asyncio.wait_for(enter.wait(), 10)
        run2 = await console.api.post(url + "/confirm", json={})
        assert run2.json()["status"] == "running"
        assert (await _detail(console, plan))["status"] == "running"
    finally:
        release.set()
        assert (await run1).status_code == 200

    mixed = await _detail(console, plan)
    assert mixed["status"] == "partial"
    assert mixed["members"][1]["code"] == "REVIEW_MODEL_UNAVAILABLE"
    assert mixed["members"][0]["items"][0]["message_id"]
    assert (
        mixed["members"][0]["items"][0]["excerpt"]
        in mixed["members"][0]["finding"]
    )
    retry = url + "/members/2/retry"
    assert (
        await console.api.post(retry, json={"attempt": 1})
    ).status_code == 200
    assert (
        await console.api.post(retry, json={"attempt": 1})
    ).status_code == 409
    assert (
        await console.api.post(url + "/confirm", json={})
    ).status_code == 200
    final = await _detail(console, plan)
    assert final["status"] == "completed"
    assert (
        final["members"][0] == mixed["members"][0]
        and final["members"][1]["attempt"] == 2
    )
    assert calls == Counter({fail_agent: 2, plan["members"][0]["agent_id"]: 1})
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        raw = db.execute("SELECT payload FROM reviews").fetchone()[0]
    assert "岩心孔隙度为" not in raw and "已复核，待确认温度" not in raw


async def test_review_proposal_replay_scope_and_source_revocation(
    console,
    monkeypatch,
):
    run = AsyncMock(
        side_effect=AssertionError("proposal dispatched an expert"),
    )
    monkeypatch.setattr(expert, "run_expert_review", run)
    assert (await console.api.get("reviews")).json()["reviews"] == []
    body = _proposal("青山项目")
    plan = await _plan(console, body)
    assert plan["status"] == "planned"
    assert (await console.api.post("reviews", json=body)).json() == plan
    other = {**body, "goal": "改成另一个任务"}
    assert (await console.api.post("reviews", json=other)).status_code == 409
    ids = []
    collect = sources.collect

    async def track(*args, owner, **kwargs):
        ids.append(kwargs.get("agent_ids"))
        return await collect(*args, owner=owner, **kwargs)

    monkeypatch.setattr(sources, "collect", track)
    assert (await _detail(console, plan)) == plan
    assert ids and all(set(selected) == {"lab", "qa"} for selected in ids)
    hidden = await console.api.get(
        "reviews/" + plan["id"],
        headers={"X-QwenPaw-PawApp-Scope": "private"},
    )
    assert hidden.status_code == 403
    original = console.workspaces["qa"].workspace_dir / "MEMORY.md"
    original.write_text("已移除此项目的记忆。", encoding="utf8")
    for method, suffix in (("get", ""), ("post", "/confirm")):
        response = await console.api.request(
            method,
            "reviews/" + plan["id"] + suffix,
            **({"json": {}} if method == "post" else {}),
        )
        assert response.status_code == 409
        assert (
            response.json()["detail"]["reason"] == "UNO_REVIEW_SCOPE_CHANGED"
        )
        assert "甲线" not in response.text
    missing = await console.api.post("reviews", json=_proposal("全新未记录A99"))
    assert (
        missing.status_code == 422
        and missing.json()["detail"]["reason"]
        == "UNO_REVIEW_NEEDS_TWO_EXPERTS"
    )
    assert not run.await_count


async def test_review_expired_attempt_recovers_without_dispatch(
    console,
    tmp_path,
    monkeypatch,
):
    plan = await _plan(console)
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        raw = json.loads(
            db.execute("SELECT payload FROM reviews").fetchone()[0],
        )
        raw["members"][0].update(status="completed", attempt=1, quotes=[1])
        raw["members"][1].update(status="running", attempt=1, deadline=1)
        db.execute("UPDATE reviews SET payload=?", (json.dumps(raw),))
    calls = []

    async def run(profile, *, evidence, **_):
        calls.append(profile.agent_id)
        return [(1, fragments(evidence)[0]["excerpt"])]

    monkeypatch.setattr(expert, "run_expert_review", run)
    console.app.state.uno_watch_monitor = object()
    recovered = await _detail(console, plan)
    assert (
        recovered["status"] == "partial"
        and recovered["members"][1]["code"] == "REVIEW_INTERRUPTED"
    )
    assert not calls
    url = "reviews/" + plan["id"]
    assert (await console.api.post(url + "/confirm", json={})).json()[
        "status"
    ] == "partial"
    assert (
        await console.api.post(url + "/members/2/retry", json={"attempt": 1})
    ).status_code == 200
    assert calls == [plan["members"][1]["agent_id"]]
    assert (await _detail(console, plan))["members"][0] == recovered[
        "members"
    ][0]


async def test_review_rejects_unattributed_or_empty_expert_result(
    console,
    monkeypatch,
):
    plan = await _plan(console)
    first = plan["members"][0]["agent_id"]

    async def run(profile, **_):
        return [(1, "invented")] if profile.agent_id == first else []

    monkeypatch.setattr(expert, "run_expert_review", run)
    await console.api.post("reviews/" + plan["id"] + "/confirm", json={})
    detail = await _detail(console, plan)
    assert detail["status"] == "failed"
    assert [m["code"] for m in detail["members"]] == [
        "REVIEW_INVALID_RESPONSE",
        "REVIEW_NO_FINDINGS",
    ]
    assert all(m["finding"] is None for m in detail["members"])


async def test_review_unload_during_model_call_drops_result(
    console,
    monkeypatch,
):
    plan = await _plan(console)

    async def run(_profile, *, evidence, **_):
        console.app.state.uno_watch_monitor = object()
        return [(1, fragments(evidence)[0]["excerpt"])]

    monkeypatch.setattr(expert, "run_expert_review", run)
    await console.api.post("reviews/" + plan["id"] + "/confirm", json={})
    detail = await _detail(console, plan)
    assert all(
        m["finding"] is None and m["status"] != "completed"
        for m in detail["members"]
    )


async def test_review_compares_numbers_and_identifies_missing_conditions(
    console,
    monkeypatch,
):
    for agent, report in (
        ("lab", "孔隙度为 18%。样品编号为 LAB-7。记录备注 [2]。"),
        ("qa", "孔隙度为 21%。样品编号为 QA-1。测试温度为 20℃。"),
    ):
        catalog = console.workspaces[agent].transcript_store
        turn = {
            "session_id": f"private-{agent}",
            "user_id": "default",
            "channel": "console",
            "turn_id": "turn-2",
        }
        catalog.start_turn(**turn)
        catalog.upsert_message(
            **turn,
            ordinal=0,
            message=Message(
                id="review-reply",
                role=Role.ASSISTANT,
                content=[TextContent(text=report)],
            ),
        )
        catalog.finish_turn(**turn, status="completed")
    plan = await _plan(console, _proposal("孔隙度"))

    async def run(_profile, *, evidence, **_):
        return [
            (i, fragments(evidence)[i - 1]["excerpt"])
            for i, item in enumerate(evidence, 1)
            if "样品编号" in item.excerpt
        ]

    monkeypatch.setattr(expert, "run_expert_review", run)
    await console.api.post(f"reviews/{plan['id']}/confirm", json={})
    final = await _detail(console, plan)
    assert final["status"] == "completed"
    summary = final["summary"]
    for value in (
        "18%",
        "21%",
        "QA-1 [1]",
        "LAB-7 [1]",
        "20℃ [1]",
        "未识别到明确记录",
    ):
        assert value in summary
    for member in final["members"]:
        assert member["items"][0]["message_id"] == "review-reply"
        assert member["agent_name"] + " [1]" in summary
    lab = next(m for m in final["members"] if m["agent_id"] == "lab")
    assert "［2］" in lab["finding"] and "[2]" in lab["items"][0]["excerpt"]


async def test_review_claim_cap_and_owner_bound_attempts(console, tmp_path):
    state = UnoState(tmp_path / "uno")
    store = ReviewStore(state, Owner("default", authenticated=False).scope)
    foreign = ReviewStore(state, Owner("another", authenticated=True).scope)
    jobs = [(await _plan(console))["id"] for _ in range(3)]
    assert not await foreign.entries()
    for read in (foreign.get, foreign.claim):
        with pytest.raises(ReviewError, match="UNO_REVIEW_NOT_FOUND"):
            await read(jobs[0])
    for job in jobs[:2]:
        _, slots = await store.claim(job)
        assert slots == [1, 2]
    with pytest.raises(ReviewError, match="UNO_REVIEW_BUSY"):
        await store.claim(jobs[2])
    fail = "REVIEW_MODEL_TIMEOUT"
    await store.finish(jobs[0], 1, 1, [], fail, lambda: True)
    await store.claim(jobs[0], slot=1, attempt=1)
    await store.finish(jobs[0], 1, 1, [1], None, lambda: True)
    latest = (await store.get(jobs[0])).members[0]
    assert (latest.status, latest.attempt, latest.quotes) == ("running", 2, [])
