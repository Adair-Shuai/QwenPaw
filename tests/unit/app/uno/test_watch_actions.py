# -*- coding: utf-8 -*-
"""Use the installed /uno routes to commit and reverse real assignments."""

import asyncio
import json
import sqlite3

import pytest

from qwenpaw.app import auth
from plugins.bundle.uno.core.action_store import PENDING_SECONDS


async def ask(api, question, **options):
    response = await api.post("ask", json={"question": question, **options})
    assert response.status_code == 200, response.text
    return response.json()


async def settings(api):
    return (await api.get("settings")).json()["preferences"]


async def move(api, action, step):
    return await api.post(f"actions/{action['id']}/{step}", json={})


async def test_assignment_is_confirmed_read_back_and_undone_once(
    console,
    tmp_path,
):
    api = console.api
    assert "没有" in (await ask(api, "你现在在帮我盯什么？"))["answer"]
    proposal = await ask(api, "帮我持续关注「青山项目」", use_model=True)
    action = proposal["action"]
    assert action["status"] == "pending" and action["kind"] == "watch"
    assert proposal["mode"] == "local" and action["topic"] == "青山项目"
    assert not (await settings(api))["watch_topics"]
    path = "actions/" + action["id"]
    pending = (await api.get(path)).json()
    assert pending["previous_scope_revision"] == proposal["scope_revision"]
    assert pending["scope_revision"] == proposal["scope_revision"]
    assert (
        await api.post(path + "/confirm", json={"topic": "other"})
    ).status_code == 422
    first, twice = await asyncio.gather(
        *(move(api, action, "confirm") for _ in range(2)),
    )
    assert first.status_code == twice.status_code == 200
    applied = first.json()
    assert applied == twice.json() == (await api.get(path)).json()
    assert applied["action"]["status"] == "applied"
    assert applied["previous_scope_revision"] == pending["scope_revision"]
    assert (
        applied["scope_revision"]
        == (await api.get("overview")).json()["scope_revision"]
    )
    assert applied["scope_revision"] != applied["previous_scope_revision"]
    assert applied["scope_revision"] == action["proposed_scope_revision"]
    assert (await settings(api))["watch_topics"] == ["青山项目"]
    with sqlite3.connect(tmp_path / "uno" / "uno.sqlite3") as db:
        assert db.execute("PRAGMA user_version").fetchone() == (2,)
        assert "青山项目" in json.loads(
            db.execute("SELECT watch_since FROM preferences").fetchone()[0],
        )
    assert "青山项目" in (await ask(api, "你现在在帮我盯什么？"))["answer"]
    assert not (await ask(api, "帮我盯着青山项目"))["action"]
    undone = (await move(api, action, "undo")).json()
    assert undone["action"]["status"] == "undone"
    assert undone["previous_scope_revision"] == applied["scope_revision"]
    assert undone == (await move(api, action, "undo")).json()
    assert (await move(api, action, "confirm")).status_code == 409
    assert not (await settings(api))["watch_topics"]


async def test_unwatch_proposal_does_not_change_paused_preferences(console):
    api = console.api
    before = await settings(api)
    paused = {**before, "proactive": False, "watch_topics": ["Atlas", "A2"]}
    assert (
        await api.put(
            "settings",
            json={"expected": before, "preferences": paused},
        )
    ).is_success
    listing = await ask(api, "What are you tracking for me?", language="en")
    assert all(word in listing["answer"] for word in ("Atlas", "A2", "paused"))
    proposal = await ask(api, "Stop tracking ATLAS", language="en")
    action = proposal["action"]
    assert action["topic"] == "Atlas" and action["kind"] == "unwatch"
    cancelled = (await move(api, action, "cancel")).json()
    assert cancelled["action"]["status"] == "cancelled"
    assert (await move(api, action, "cancel")).json() == cancelled
    assert (await move(api, action, "confirm")).status_code == 409
    assert await settings(api) == paused
    second = (await ask(api, "取消关注「Atlas」"))["action"]
    assert (await move(api, second, "confirm")).json()["proactive"] is False
    assert await settings(api) == {**paused, "watch_topics": ["A2"]}
    assert (await move(api, second, "undo")).json()["action"][
        "status"
    ] == "undone"
    assert (await settings(api)) == paused


async def test_reassigned_topic_survives_an_old_undo_and_owner_change(
    console,
    monkeypatch,
):
    api = console.api
    proposal = (await ask(api, "Keep an eye on «Atlas»", language="en"))[
        "action"
    ]
    assert (await move(api, proposal, "confirm")).is_success
    previous = await settings(api)
    empty = {**previous, "watch_topics": []}
    assert (
        await api.put(
            "settings",
            json={"expected": previous, "preferences": empty},
        )
    ).is_success
    assert (
        await api.put(
            "settings",
            json={"expected": empty, "preferences": previous},
        )
    ).is_success
    stale = await move(api, proposal, "undo")
    assert stale.status_code == 409
    assert stale.json()["detail"]["reason"] == "UNO_ACTION_STALE"
    assert await settings(api) == previous
    monkeypatch.setattr(auth, "is_auth_enabled", lambda: True)
    monkeypatch.setattr(auth, "has_registered_users", lambda: True)
    monkeypatch.setattr(auth, "verify_token", lambda _token: "other-owner")
    monkeypatch.setattr(
        auth,
        "owns_default_console_chat",
        lambda name: name == "other-owner",
    )
    for method, path in (("get", ""), ("post", "/undo")):
        kwargs = {"headers": {"Authorization": "Bearer user-token"}}
        if method == "post":
            kwargs["json"] = {}
        response = await getattr(api, method)(
            "actions/" + proposal["id"] + path,
            **kwargs,
        )
        assert (
            response.status_code == 404
            and response.json()["detail"]["reason"] == "UNO_ACTION_NOT_FOUND"
        )


async def test_expired_proposal_cannot_start_a_watch(console, monkeypatch):
    import time

    api = console.api
    action = (await ask(api, "Track Atlas", language="en"))["action"]
    stamp = time.time() + PENDING_SECONDS + 2
    monkeypatch.setattr(time, "time", lambda: stamp)
    response = await move(api, action, "confirm")
    assert response.status_code == 409
    assert not (await settings(api))["watch_topics"]


async def test_racing_confirm_and_cancel_commit_only_one_outcome(console):
    api = console.api
    action = (await ask(api, "以后帮我留意「青山项目」"))["action"]
    confirmed, cancelled = await asyncio.gather(
        move(api, action, "confirm"),
        move(api, action, "cancel"),
    )
    assert sorted([confirmed.status_code, cancelled.status_code]) == [200, 409]
    stored = (await api.get("actions/" + action["id"])).json()
    expected = ["青山项目"] if confirmed.is_success else []
    assert (await settings(api))["watch_topics"] == expected
    assert stored == (confirmed if confirmed.is_success else cancelled).json()


async def test_undo_unwatch_restores_activation_time_and_topic_order(
    console,
    tmp_path,
):
    api = console.api
    original = await settings(api)
    prefs = {**original, "watch_topics": ["Atlas", "A2"]}
    assert (
        await api.put(
            "settings",
            json={"expected": original, "preferences": prefs},
        )
    ).is_success

    def activation():
        with sqlite3.connect(tmp_path / "uno" / "uno.sqlite3") as db:
            row = db.execute("SELECT watch_since FROM preferences").fetchone()
        return json.loads(row[0])

    starts = activation()
    action = (await ask(api, "Stop tracking Atlas"))["action"]
    assert (await move(api, action, "confirm")).is_success
    assert "atlas" not in activation()
    assert (await move(api, action, "undo")).is_success
    assert await settings(api) == prefs
    assert activation() == starts


@pytest.mark.parametrize(
    "question,history,expected",
    [
        ("帮我盯着这个项目", ["检索「青山项目」"], "青山项目"),
        ("那就帮我盯着这个项目", ["帮我总结一下青山项目最近的进展"], "青山项目"),
        ("那就帮我盯着这个项目", ["帮我总结一下青山项目和红山项目最近的进展"], None),
        ("帮我盯着这个项目", ["对照「甲组」和「乙组」"], None),
        ("帮我盯着这个项目", [], None),
        ("Keep an eye on this project", ["Search «Atlas»"], "Atlas"),
        ("Track Atlas, notify me when pressure falls", [], None),
        ("Track Atlas, tell me if anything changes", [], "Atlas"),
        ("帮我盯着青山项目，压力低于阈值就通知我", [], None),
        ("帮我盯着青山项目，有进展告诉我", [], "青山项目"),
        ("以后帮我留意「青山项目」", [], "青山项目"),
        ("Atlas", ["Keep an eye on it"], "Atlas"),
        ("不用了", ["帮我盯着这个项目"], None),
        ("如果我说帮我盯着青山项目，会发生什么？", [], None),
        ("帮我盯着这个项目", ["他说了「明天处理」"], None),
        ("如何关注青山项目？", [], None),
        ("不要帮我盯着青山项目", [], None),
        ("What does 'track Atlas' mean?", [], None),
    ],
)
async def test_assignment_uses_only_an_explicit_user_subject(
    console,
    question,
    history,
    expected,
):
    response = await ask(console.api, question, previous_questions=history)
    assert (
        response["action"]["topic"] if response["action"] else None
    ) == expected
    assert not (await settings(console.api))["watch_topics"]


async def test_assignment_respects_selected_expert_and_current_capacity(
    console,
):
    api = console.api
    scoped = await ask(api, "帮我盯着「青山项目」", agent_ids=["lab"])
    assert not scoped["action"] and "全部专家" in scoped["answer"]
    before = await settings(api)
    full = {**before, "watch_topics": [f"A{i}" for i in range(8)]}
    assert (
        await api.put(
            "settings",
            json={"expected": before, "preferences": full},
        )
    ).is_success
    reply = await ask(api, "帮我盯着「青山项目」")
    assert not reply["action"] and "已满" in reply["answer"]
