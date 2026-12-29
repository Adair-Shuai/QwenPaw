# -*- coding: utf-8 -*-
"""Exercise the mounted owner-only HTTP API against real workspaces."""

import asyncio
import json
import time
from types import SimpleNamespace
from datetime import datetime

import pytest

from qwenpaw.agents import model_factory
from qwenpaw.app import auth
from qwenpaw.schemas import Message, Role, TextContent
from plugins.bundle.uno.core import synthesis


@pytest.fixture(name="receipts")
def _receipts(console, monkeypatch):
    """Exercise the newer host's actual JSON receipt contract on b5 too."""
    from plugins.bundle.uno.core import briefing, service, sources_activity

    def new_record(**values):
        return {
            "created_at": time.time(),
            "started_at": time.time(),
            "finished_at": time.time(),
            **values,
        }

    store = sources_activity.task_store
    if store is None:
        store = SimpleNamespace(
            _TASKS_PATH=console.tasks,
            ALL_STATES={
                "running",
                "failed",
                "timed_out",
                "completed",
                "cancelled",
            },
            new_task_record=new_record,
        )
        for module in (briefing, service, sources_activity):
            monkeypatch.setattr(module, "task_store", store)
    return store


async def _ask(console, question, **kwargs):
    response = await console.api.post(
        "ask",
        json={"question": question, **kwargs},
    )
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    return response.json()


async def test_mounted_uno_answers_from_owned_chats_and_memory(
    console,
    tmp_path,
):
    response = await console.api.get("overview", headers={"X-Agent-Id": "qa"})
    assert response.status_code == 200
    profile = response.json()
    assert {a["agent_id"] for a in profile["agents"]} == {"lab", "qa"}
    assert "private-" not in response.text and "Not mine" not in response.text
    assert not {"chat_scope", "ready_agent_ids", "activities"} & profile.keys()
    assert all("score" not in item for item in profile["items"])
    result = await _ask(console, "请查一下岩心")
    assert result["mode"] == "local" and "[1]" in result["answer"]
    assert {
        item["agent_id"] for item in result["items"] if item["message_id"]
    } == {"lab", "qa"}
    assert "secret-of-stranger" not in str(result)
    note = await _ask(console, "实验专家关于青山的记忆")
    assert len(note["items"]) == 1
    assert note["items"][0]["agent_id"] == "lab"
    assert note["items"][0]["path"] == "MEMORY.md"
    assert note["items"][0]["line"] == 1
    assert "甲线方案" in note["answer"]
    follow = await _ask(console, "再详细一点", previous_questions=["实验专家关于青山的记忆"])
    assert follow["items"] == note["items"]
    assert note["topic"] == "青山" and note["scoped"]
    assert result["topic"] == "岩心" and not result["scoped"]
    memory = await _ask(
        console,
        "那相关记忆呢？",
        previous_questions=["实验专家青山项目进展"],
    )
    assert memory["scoped"] and memory["topic"] == "青山项目"
    assert len(memory["items"]) == 1
    expanded = await _ask(console, "检索 青山项目")
    assert not expanded["scoped"] and expanded["topic"] == "青山项目"
    assert {it["agent_id"] for it in expanded["items"]} == {"qa", "lab"}
    assert (await _ask(console, "@lab-2025 做了什么"))["topic"] is None
    assert not (tmp_path / "uno").exists()


async def test_daily_digest_and_recall_use_real_scoped_evidence(console):
    recent = await _ask(console, "给我个工作日报")
    assert {item["agent_id"] for item in recent["items"]} == {"lab", "qa"}
    recalled = await _ask(
        console,
        "帮我检索记忆",
        agent_ids=["qa"],
    )
    assert len(recalled["items"]) == 1
    evidence = recalled["items"][0]
    assert evidence["agent_id"] == "qa" and evidence["kind"] == "memory"
    assert "复测数据" in recalled["answer"] and "甲线" not in recalled["answer"]
    names = await _ask(console, "搜索「工作日报」")
    assert not names["items"] and names["topic"] is None
    root = console.workspaces["lab"].workspace_dir
    (root / "MEMORY.md").write_text("工作日报归入项目档案。", encoding="utf-8")
    exact = await _ask(console, "搜索「工作日报」")
    assert exact["topic"] == "工作日报" and len(exact["items"]) == 1
    assert "项目档案" in exact["answer"]


async def test_invalid_dates_never_turn_into_a_wide_model_search(console):
    for question in (
        "2月31日岩心",
        "2026-13-01 岩心的数据",
        "12月2日和12月16日岩心",
    ):
        data = await _ask(console, question, use_model=True)
        assert "核对日期" in data["answer"]
        assert data["mode"] == "local" and not data["items"]
        assert data["model_issue"] is None
        later = await _ask(console, "对照「岩心」", previous_questions=[question])
        assert {x["agent_id"] for x in later["items"]} == {"lab", "qa"}


async def test_extended_followups_keep_only_filters_and_expire_with_scope(
    console,
):
    previous = []
    filters = None
    for index in range(7):
        question = "实验专家2026-12-24检索「昨日」" if index == 0 else "往前一天呢？"
        result = await _ask(
            console,
            question,
            previous_questions=previous,
            follow_up=filters,
        )
        filters = result["follow_up"]
        if index < 2:
            assert filters is None
        else:
            assert filters["query"] == "昨日" and filters["literal"]
            assert filters["agent_ids"] == ["lab"]
            assert filters["intent"] == "search"
            start, end = map(datetime.fromtimestamp, filters["window"])
            assert (start.day, end.day) == (24 - index, 25 - index)
            assert set(filters) == {
                "scope_revision",
                "query",
                "agent_ids",
                "intent",
                "states",
                "window",
                "literal",
                "notes_only",
            }
        previous = [*previous[-2:], question]
    unrelated = await _ask(
        console,
        "复核专家关于青山的记忆",
        previous_questions=previous,
        follow_up=filters,
    )
    assert unrelated["follow_up"] is None
    assert {item["agent_id"] for item in unrelated["items"]} == {"qa"}
    console.profiles["lab"].enabled = False
    stale = await console.api.post(
        "ask",
        json={
            "question": "再往前一天",
            "previous_questions": previous,
            "follow_up": filters,
        },
    )
    assert stale.status_code == 409
    assert stale.json()["detail"]["reason"] == "UNO_SCOPE_CHANGED"


async def test_followup_filters_cannot_grant_access_or_model_consent(console):
    previous = ["岩心", "继续", "再详细一点"]
    current = (await console.api.get("overview")).json()
    filters = {
        "scope_revision": current["scope_revision"],
        "query": "岩心",
        "agent_ids": ["qa"],
        "intent": "search",
    }
    answer = await _ask(
        console,
        "再详细一点",
        previous_questions=previous,
        follow_up=filters,
        agent_ids=["lab"],
    )
    assert not answer["items"] and answer["mode"] == "local"
    for invalid in (
        {"window": [99999999999999, 2]},
        {"states": ["invented"]},
        {"use_model": True},
        {"items": [{"title": "invented"}]},
    ):
        rejected = await console.api.post(
            "ask",
            json={
                "question": "继续",
                "previous_questions": previous,
                "follow_up": {**filters, **invalid},
            },
        )
        assert rejected.status_code == 422


async def test_unknown_mention_remains_empty_after_history_rolls_over(console):
    history = []
    filters = None
    for index, question in enumerate(
        [
            "@未接入的检验组 岩心进度如何？",
            "还有吗？",
            "展开讲讲。",
            "再具体一点。",
            "继续。",
            "那岩心呢？",
            "再详细一点",
        ],
    ):
        answer = await _ask(
            console,
            question,
            previous_questions=history,
            follow_up=filters,
        )
        assert answer["scoped"] and not answer["items"]
        filters = answer["follow_up"]
        if index >= 2:
            assert filters["agent_ids"] == []
        history = [*history[-2:], question]
    direct = await _ask(
        console,
        "检索「岩心」",
        previous_questions=history,
        follow_up=filters,
    )
    assert not direct["scoped"]
    assert {item["agent_id"] for item in direct["items"]} == {"lab", "qa"}
    bad = await console.api.post(
        "ask",
        json={"agent_ids": [], "question": "岩心"},
    )
    assert bad.status_code == 422


async def test_quiet_badge_invalidates_when_host_expert_is_revoked(console):
    api = console.api
    prefs = (await api.get("settings")).json()["preferences"]
    off = {**prefs, "proactive": False}
    assert (
        await api.put(
            "settings",
            json={"preferences": off, "expected": prefs},
        )
    ).status_code == 200
    before = (await api.get("attention")).json()
    assert before["quiet"]
    root = console.workspaces["qa"].workspace_dir
    path = root / "agent.json"
    path.write_text(
        json.dumps({"name": "复核专家", "id": "qa", "enabled": False}),
        encoding="utf8",
    )
    after = (await api.get("attention")).json()
    assert before["scope_revision"] != after["scope_revision"]
    assert after["quiet"] and "qa" not in str(after)
    current = await _ask(console, "查询岩心")
    assert current["scope_revision"] == after["scope_revision"]
    assert {row["agent_id"] for row in current["items"]} == {"lab"}


async def test_identical_display_names_are_distinct_across_uno(console):
    api = console.api
    for key in ("lab", "qa"):
        path = console.workspaces[key].workspace_dir / "agent.json"
        path.write_text(
            json.dumps({"name": "总工", "id": key}),
            encoding="utf-8",
        )
    labels = {"lab": "总工 (@lab)", "qa": "总工 (@qa)"}
    assert (await api.get("settings")).json()["agents"] == labels
    page = (await api.get("overview")).json()
    assert {a["agent_id"]: a["name"] for a in page["agents"]} == labels
    assert not (await _ask(console, "总工的工作"))["items"]
    answer = await _ask(console, "对照「岩心」")
    assert all(name in answer["answer"] for name in labels.values())
    assert all(
        row["agent_name"] == labels[row["agent_id"]] for row in answer["items"]
    )
    one = await _ask(console, "@qa 的工作")
    assert {row["agent_name"] for row in one["items"]} == {labels["qa"]}


async def test_explicit_approval_timeout_and_failure_are_disjoint(
    console,
    receipts,
):
    records = [
        receipts.new_task_record(
            task_id=state,
            caller_agent_id="lab",
            caller_session_id="private-lab",
            caller_user_id="default",
            caller_channel="console",
            target_session_id="private-lab",
            target_chat_id="chat-lab",
            target_agent_id="lab",
            state=state,
            title="复核记录",
        )
        for state in ("failed", "timed_out")
    ]
    console.tasks.write_text(json.dumps(records), encoding="utf-8")
    for question, expected in (
        ("有哪些待审批？", set()),
        ("Any pending approvals?", set()),
        ("什么任务超时了？", {"timed_out"}),
        ("Which tasks timed out?", {"timed_out"}),
        ("有哪些任务失败了？", {"failed"}),
        ("What failed?", {"failed"}),
        ("有哪些任务需要我跟进？", {"failed", "timed_out"}),
        ("今天失败或超时的任务", {"failed", "timed_out"}),
    ):
        answer = await _ask(console, question)
        assert {v["state"] for v in answer["items"]} == expected, question


async def test_board_topics_follow_saved_preferences_only_on_full_overview(
    console,
):
    api = console.api
    before = (await api.get("settings")).json()["preferences"]
    for topics in (["青山项目", "北岸项目"], []):
        prefs = {**before, "watch_topics": topics, "proactive": False}
        saved = await api.put(
            "settings",
            json={"expected": before, "preferences": prefs},
        )
        assert saved.status_code == 200
        full = (await api.get("overview")).json()
        partial = (
            await api.get("overview", params={"agent_id": "lab"})
        ).json()
        assert full["watch_topics"] == topics
        assert partial.get("watch_topics") is None
        assert full["scope_revision"] == partial["scope_revision"]
        assert "watch_topics" not in (await api.get("attention")).json()
        before = prefs


async def test_scope_revision_clears_partial_views_without_disclosing_prefs(
    console,
):
    api = console.api
    previous = (await api.get("overview")).json()["scope_revision"]
    assert len(previous) == 32
    before = (await api.get("settings")).json()["preferences"]
    changed = {
        **before,
        "excluded_agent_ids": ["qa"],
        "watch_topics": ["私有项目甲"],
        "proactive": False,
    }
    saved = await api.put(
        "settings",
        json={"expected": before, "preferences": changed},
    )
    assert saved.status_code == 200
    view = await api.get("overview", params={"agent_id": "lab"})
    current = view.json()["scope_revision"]
    assert current != previous and len(current) == 32
    assert "私有项目甲" not in view.text and "复核专家" not in view.text
    assert (await api.get("attention")).json() == {
        "quiet": True,
        "count": 0,
        "scope_revision": current,
        "attention_revision": None,
    }
    assert (await _ask(console, "青山记忆"))["scope_revision"] == current
    assert (await _ask(console, "你是谁"))["scope_revision"] == current
    assert (await _ask(console, "2月31号进展"))["scope_revision"] == current


async def test_preferences_restrict_all_views_recheck_and_reject_stale_writes(
    console,
):
    client = console.api
    original = (await client.get("settings")).json()
    assert original["agents"] == {"lab": "实验专家", "qa": "复核专家"}
    expected = original["preferences"]
    changed = {
        **expected,
        "excluded_agent_ids": ["lab"],
        "include_memory": False,
    }
    saved = await client.put(
        "settings",
        json={"expected": expected, "preferences": changed},
    )
    assert saved.json() == changed
    assert (await client.get("settings")).json()["preferences"] == changed
    conflict = await client.put(
        "settings",
        json={
            "expected": expected,
            "preferences": {**expected, "proactive": False},
        },
    )
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["reason"] == "UNO_SETTINGS_CONFLICT"
    assert not (await _ask(console, "最近记录了哪些重要记忆？"))["items"]
    assert not (await _ask(console, "岩心", agent_ids=["lab"]))["items"]
    assert not (await _ask(console, "实验专家最近做了什么？"))["items"]
    targeted = await client.get("overview", params={"agent_id": "lab"})
    assert not targeted.json()["agents"] and "岩心" not in targeted.text
    assert {
        a["agent_id"] for a in (await client.get("overview")).json()["agents"]
    } == {"qa"}


async def test_new_failure_notifies_before_uno_opens_and_feedback_is_scoped(
    console,
    receipts,
):
    api = console.api
    initial = (await api.get("attention")).json()
    revision = initial["scope_revision"]
    assert len(revision) == 32
    identity = initial["attention_revision"]
    assert len(identity) == 32
    assert initial == {
        "count": 0,
        "quiet": False,
        "scope_revision": revision,
        "attention_revision": identity,
    }
    record = receipts.new_task_record(
        task_id="issue-9",
        caller_agent_id="qa",
        caller_session_id="private-qa",
        caller_user_id="default",
        caller_channel="console",
        target_session_id="private-qa",
        target_chat_id="chat-qa",
        target_agent_id="qa",
        state="failed",
        title="复测岩心",
    )
    console.tasks.write_text(json.dumps([record]), encoding="utf-8")
    badge = (await api.get("attention")).json()
    assert badge["attention_revision"] != identity
    data = (await api.get("overview")).json()
    assert badge == {
        "count": 1,
        "quiet": False,
        "scope_revision": revision,
        "attention_revision": data["attention_revision"],
    }
    assert data["scope_revision"] == revision
    failure = data["attention"][0]
    assert (
        failure["kind"] == "failed"
        and failure["evidence"]["chat_id"] == "chat-qa"
    )
    assert "复测岩心" in (await _ask(console, "有哪些任务需要我跟进？"))["answer"]
    unknown = await api.post(
        "attention/" + "a" * 64 + "/feedback",
        json={"action": "dismiss"},
    )
    assert unknown.status_code == 409
    assert (await api.get("attention")).json()["count"] == 1
    sent = await api.post(
        f"attention/{failure['id']}/feedback",
        json={"action": "snooze"},
    )
    assert sent.status_code == 204
    repeat = await api.post(
        f"attention/{failure['id']}/feedback",
        json={"action": "snooze"},
    )
    assert repeat.status_code == 409
    assert repeat.json()["detail"]["reason"] == "UNO_NOTICE_STALE"
    assert not (await api.get("overview")).json()["attention"]
    assert not (await api.get("attention")).json()["count"]
    assert json.loads(console.tasks.read_text(encoding="utf-8")) == [
        record,
    ]


async def test_owner_required_even_if_host_skips_auth(console, monkeypatch):
    api = console.api
    foreign = await api.get("overview", headers={"Host": "example.org"})
    assert foreign.status_code == 403
    assert (
        await api.get("overview", headers={"Origin": "https://example.org"})
    ).status_code == 403
    assert (
        await api.get("settings", headers={"X-QwenPaw-PawApp-Scope": "forms"})
    ).status_code == 403
    unknown = await api.post(
        "ask",
        json={"question": "岩心", "user_id": "stranger"},
    )
    assert unknown.status_code == 422
    monkeypatch.setenv("QWENPAW_AUTH_ENABLED", "true")
    monkeypatch.setattr(auth, "has_registered_users", lambda: False)
    monkeypatch.setattr(
        auth,
        "verify_token",
        lambda value: "owner" if value == "ok" else "guest",
    )
    monkeypatch.setattr(
        auth,
        "owns_default_console_chat",
        lambda value: value == "owner",
    )
    for headers in (
        {},
        {"Authorization": "Bearer bad"},
        {"X-User-Id": "default"},
    ):
        assert (await api.get("overview", headers=headers)).status_code == 403
    success = await api.get("overview", headers={"Authorization": "Bearer ok"})
    assert success.status_code == 200 and "实验专家" in success.text


async def test_topic_watch_notifies_only_for_new_owned_completions(
    console,
    receipts,
):
    api = console.api
    prefs = (await api.get("settings")).json()["preferences"]
    enabled = {**prefs, "watch_topics": ["岩心"]}
    body = {"expected": prefs, "preferences": enabled}
    saved = await api.put("settings", json=body)
    assert saved.status_code == 200 and saved.json() == enabled
    assert (await api.get("attention")).json()["count"] == 0
    assert not (await _ask(console, "关注的项目有新进展吗？"))["items"]

    record = receipts.new_task_record(
        task_id="final",
        caller_agent_id="lab",
        caller_session_id="private-lab",
        caller_user_id="default",
        caller_channel="console",
        target_session_id="private-lab",
        target_chat_id="chat-lab",
        target_agent_id="lab",
        state="completed",
        title="二次岩心分析",
    )
    foreign = {**record, "task_id": "foreign", "caller_user_id": "guest"}
    console.tasks.write_text(
        json.dumps([record, foreign]),
        encoding="utf-8",
    )
    badge = (await api.get("attention")).json()
    overview = (await api.get("overview")).json()
    assert badge == {
        "count": 1,
        "quiet": False,
        "scope_revision": overview["scope_revision"],
        "attention_revision": overview["attention_revision"],
    }
    (notice,) = overview["attention"]
    assert notice["kind"] == "update" and notice["topic"] == "岩心"
    assert notice["evidence"]["task_id"] == "final"
    review = await _ask(console, "关注的项目有新进展吗？")
    assert review["items"] == [notice["evidence"]]
    assert "二次岩心分析" in review["answer"]
    assert not (await _ask(console, "有哪些任务需要我跟进？"))["items"]
    changed = await api.put(
        "settings",
        json={"expected": enabled, "preferences": prefs},
    )
    assert changed.status_code == 200
    assert not (await api.get("attention")).json()["count"]
    stale = await api.post(
        f"attention/{notice['id']}/feedback",
        json={"action": "dismiss"},
    )
    assert stale.status_code == 409
    assert stale.json()["detail"]["reason"] == "UNO_NOTICE_STALE"


async def test_managed_runtime_checks_its_token_and_rejects_cross_scope(
    console,
    monkeypatch,
):
    monkeypatch.setenv("QWENPAW_RUNTIME_INTERNAL_TOKEN", "loopback-runtime")
    api = console.api
    for headers in ({}, {"X-QwenPaw-Runtime-Token": "wrong"}):
        assert (await api.get("settings", headers=headers)).status_code == 403
    headers = {"X-QwenPaw-Runtime-Token": "loopback-runtime"}
    assert (await api.get("settings", headers=headers)).status_code == 200
    cross_scope = {**headers, "X-QwenPaw-PawApp-Scope": "forms"}
    assert (await api.get("settings", headers=cross_scope)).status_code == 403
    invalid = await api.post(
        "ask",
        headers=headers,
        content='{"question":"hello"}',
    )
    assert invalid.status_code == 415
    assert invalid.json()["detail"]["reason"] == "UNO_JSON_REQUIRED"


async def test_damaged_preferences_never_expand_scope_or_overwrite_file(
    console,
    tmp_path,
):
    root = tmp_path / "uno"
    root.mkdir()
    db = root / "uno.sqlite3"
    db.write_bytes(b"retain-me")
    for route in ("overview", "settings", "attention"):
        response = await console.api.get(route)
        assert response.status_code == 503
        assert response.json()["detail"]["reason"] == "UNO_STATE_UNAVAILABLE"
        assert str(root) not in response.text and "实验专家" not in response.text
    assert db.read_bytes() == b"retain-me"


@pytest.mark.parametrize("stage", ["lookup", "model_setup", "answer"])
async def test_expired_console_session_stops_model_or_discards_its_answer(
    console,
    monkeypatch,
    stage,
):
    active = True
    calls = []
    monkeypatch.setenv("QWENPAW_AUTH_ENABLED", "true")
    monkeypatch.setattr(auth, "has_registered_users", lambda: True)
    monkeypatch.setattr(
        auth,
        "verify_token",
        lambda _token: "owner" if active else None,
    )
    monkeypatch.setattr(
        auth,
        "owns_default_console_chat",
        lambda name: name == "owner",
    )
    from plugins.bundle.uno.core import sources

    collect = sources.collect

    async def read(*args, owner, **kwargs):
        nonlocal active
        snapshot = await collect(*args, owner=owner, **kwargs)
        if stage == "lookup":
            active = False
        return snapshot

    async def model(_messages):
        nonlocal active
        calls.append("sent")
        if stage == "answer":
            active = False
        return '{"points":[{"text":"甲线。","source":1,"quote":"沿用甲线方案"}]}'

    async def configure(**_):
        nonlocal active
        if stage == "model_setup":
            active = False
        return model, None

    monkeypatch.setattr(sources, "collect", read)
    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        configure,
    )
    response = await console.api.post(
        "ask",
        json={"question": "实验专家青山的记忆", "use_model": True},
        headers={"Authorization": "Bearer transient"},
    )
    assert response.status_code == 409 and "UNO_SCOPE_CHANGED" in response.text
    assert "甲线" not in response.text
    assert len(calls) == int(stage == "answer")


async def _disconnect_after_started(console, body, ready):
    sent = []
    initial = True

    async def receive():
        nonlocal initial
        if initial:
            initial = False
            return {"type": "http.request", "body": json.dumps(body).encode()}
        await ready.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        sent.append(message)

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "method": "POST",
        "path": "/api/uno/ask",
        "headers": [
            (b"host", b"127.0.0.1"),
            (b"content-type", b"application/json"),
        ],
        "query_string": b"",
        "client": ("127.0.0.1", 34567),
        "server": ("127.0.0.1", 80),
    }
    await asyncio.wait_for(console.app(scope, receive, send), 10)
    return sent


async def test_disconnected_local_question_releases_pending_read(
    console,
    monkeypatch,
):
    from plugins.bundle.uno.core.state import UnoState

    ready = asyncio.Event()
    stopped = asyncio.Event()
    original = UnoState.settings

    async def delayed(state, scope):
        if not stopped.is_set():
            ready.set()
            try:
                await asyncio.Event().wait()
            finally:
                stopped.set()
        return await original(state, scope)

    monkeypatch.setattr(UnoState, "settings", delayed)
    body = {"question": "青山的记忆", "use_model": False}
    sent = await _disconnect_after_started(console, body, ready)
    assert stopped.is_set()
    assert all(message.get("status", 499) == 499 for message in sent)
    assert (await _ask(console, **body))["mode"] == "local"


async def test_disconnected_model_request_closes_operation_and_unlocks(
    console,
    monkeypatch,
):
    """Drive the actual mounted ASGI app with an interrupted request."""
    ready = asyncio.Event()
    stopped = asyncio.Event()
    body = {"question": "青山的记忆", "agent_ids": ["lab"], "use_model": True}

    async def interrupted(_messages, *, before_send):
        await before_send()
        if stopped.is_set():
            return '{"points":[{"text":"沿用甲线方案","source":1,"quote":"沿用甲线方案"}]}'
        try:
            ready.set()
            await asyncio.Event().wait()
        finally:
            stopped.set()

    monkeypatch.setattr(synthesis, "_call", interrupted)
    sent = await _disconnect_after_started(console, body, ready)
    assert ready.is_set() and stopped.is_set()
    assert all(row.get("status", 499) == 499 for row in sent)
    assert "甲线" not in str(sent)
    result = await _ask(console, **body)
    assert result["mode"] == "model" and "甲线方案" in result["answer"]


async def test_model_release_after_revocation_discards_old_evidence(
    console,
    monkeypatch,
):
    ready = asyncio.Event()
    release = asyncio.Event()

    async def delayed(_messages, *, before_send):
        await before_send()
        ready.set()
        await release.wait()
        return '{"points":[{"text":"经核对。","source":1,"quote":"沿用甲线方案"}]}'

    monkeypatch.setattr(synthesis, "_call", delayed)
    body = {"question": "青山的记忆", "agent_ids": ["lab"], "use_model": True}
    sending = asyncio.create_task(console.api.post("ask", json=body))
    try:
        await asyncio.wait_for(ready.wait(), 8)
        duplicate = await console.api.post("ask", json=body)
        assert (
            duplicate.status_code == 409 and "UNO_MODEL_BUSY" in duplicate.text
        )
        console.profiles["lab"].enabled = False
    finally:
        release.set()
    response = await sending
    assert response.status_code == 409
    assert "UNO_SCOPE_CHANGED" in response.text and "甲线方案" not in response.text


@pytest.mark.parametrize("language", ["zh", "en"])
async def test_model_comparison_keeps_other_experts_and_numeric_disagreements(
    console,
    monkeypatch,
    language,
):
    for key, reading in (("lab", 18), ("qa", 21)):
        root = console.workspaces[key].workspace_dir
        (root / "MEMORY.md").write_text(
            f"春江项目，孔隙度为 {reading}%。",
            encoding="utf-8",
        )

    async def one_sided(messages, *, before_send):
        await before_send()
        records = json.loads(messages[-1].content[0].text)["evidence"]
        assert len(records) == 2
        only = next(row for row in records if row["expert"] == "实验专家")
        return json.dumps(
            {
                "points": [
                    {
                        "text": "孔隙度为 18%。",
                        "source": only["source"],
                        "quote": "孔隙度为 18%。",
                    },
                ],
            },
        )

    monkeypatch.setattr(synthesis, "_call", one_sided)
    question = "对照「春江项目」" if language == "zh" else "Compare «春江项目»"
    result = await _ask(console, question, language=language, use_model=True)
    assert result["mode"] == "model"
    assert len(result["items"]) == 2
    answer = result["answer"]
    assert ("请核对" if language == "zh" else "Check “") in answer
    for i, item in enumerate(result["items"], 1):
        (line,) = [
            row for row in answer.splitlines() if row.startswith(f"[{i}]")
        ]
        assert item["agent_name"] in line
        if item["agent_id"] == "lab":
            assert "18%" in line and "21%" not in line
            assert ("模型摘要" if language == "zh" else "AI summary") in line
        else:
            assert "21%" in line and "18%" not in line
            assert "模型摘要" not in line and "AI summary" not in line

    # A single actual source must still be explicitly identified as such.
    single = await _ask(console, question, language=language, agent_ids=["qa"])
    assert ("只找到一位" if language == "zh" else "Only one expert") in single[
        "answer"
    ]


async def test_comparison_sends_one_relevant_source_per_expert(
    console,
    monkeypatch,
):
    for key in ("qa", "lab"):
        note = console.workspaces[key].workspace_dir / "MEMORY.md"
        note.write_text(f"岩心项目另有一个复核意见 {key}。", encoding="utf-8")

    sent = []

    async def collect(messages, *, before_send):
        await before_send()
        payload = json.loads(messages[-1].content[0].text)
        sent.append(payload)
        item = payload["evidence"][-1]
        return json.dumps(
            [
                {
                    "source": item["source"],
                    "quote": item["excerpt"],
                    "text": item["excerpt"],
                },
            ],
        )

    monkeypatch.setattr(synthesis, "_call", collect)
    result = await _ask(console, "对照「岩心」", use_model=True)
    assert result["mode"] == "model" and len(sent) == 1
    assert len(result["items"]) >= 4 and sent[0]["partial"]
    submitted = sent[0]["evidence"]
    assert len(submitted) == 2
    assert {entry["expert"] for entry in submitted} == {"实验专家", "复核专家"}
    assert [entry["source"] for entry in submitted] == [1, 2]
    for entry in submitted:
        matching = [
            i
            for i in result["items"]
            if i["agent_name"] == entry["expert"]
            and i["excerpt"]
            and i["role"] != "user"
        ]
        assert len(matching) >= 2
        assert matching[0]["excerpt"] == entry["excerpt"]


async def test_optional_model_fallback_does_not_repeat_or_call_tools(
    console,
    monkeypatch,
):
    sends = []

    async def call(messages, *, before_send):
        await before_send()
        sends.append(messages)
        return '{"points":[{"text":"青山项目沿用甲线。","source":1,"quote":"沿用甲线方案"}]}'

    monkeypatch.setattr(synthesis, "_call", call)
    request = {"question": "青山的记忆", "agent_ids": ["lab"]}
    await _ask(console, **request)
    assert not sends
    result = await _ask(console, **request, use_model=True)
    assert len(sends) == 1 and result["mode"] == "model"
    assert result["answer"] == "[1] 青山项目沿用甲线。"
    assert "private-lab" not in str(sends[0]) and "复测数据" not in str(sends[0])
    await _ask(
        console,
        **request,
        use_model=True,
        previous_questions=["无关的旧问题"],
    )
    assert json.loads(sends[-1][1].content[0].text)["prior_questions"] == []
    await _ask(
        console,
        "再详细一点",
        use_model=True,
        agent_ids=["lab"],
        previous_questions=["无关的旧问题", request["question"]],
    )
    assert json.loads(sends[-1][1].content[0].text)["prior_questions"] == [
        request["question"],
    ]

    async def bad(_messages, *, before_send):
        await before_send()
        return (
            '{"points":[{"text":"Unverified","source":99,"quote":"not real"}]}'
        )

    monkeypatch.setattr(synthesis, "_call", bad)
    fallback = await _ask(console, **request, use_model=True)
    assert fallback["mode"] == "local" and "甲线方案" in fallback["answer"]
    assert fallback["model_issue"] == "MODEL_INVALID_RESPONSE"
    assert not (await _ask(console, "NONE-7742-z", use_model=True))["items"]


@pytest.mark.parametrize("route", ["overview", "attention"])
async def test_full_overview_reuses_profiles_only_until_recheck(
    console,
    monkeypatch,
    route,
):
    from plugins.bundle.uno.core import sources

    calls = []
    original = sources.load_config

    def observed():
        calls.append(True)
        return original()

    monkeypatch.setattr(sources, "load_config", observed)
    response = await console.api.get(route)
    assert response.status_code == 200 and len(calls) == 4
    first = response.json()["scope_revision"]
    console.profiles["qa"].enabled = False
    updated = await console.api.get(route)
    assert updated.status_code == 200 and len(calls) == 8
    assert updated.json()["scope_revision"] != first
    assert "复核专家" not in updated.text


async def test_scoped_topic_shortcut_replays_a_real_literal_match(console):
    question = "帮我总结一下青山项目最近的进展"
    one = await _ask(console, question, agent_ids=["lab"])
    assert one["topic"] == "青山项目" and one["scoped"]
    more = await _ask(console, f"检索「{one['topic']}」")
    assert {entry["agent_id"] for entry in more["items"]} == {"lab", "qa"}
    (console.workspaces["lab"].workspace_dir / "MEMORY.md").write_text(
        "青山项目的孔隙度为 18%。",
        encoding="utf-8",
    )
    partial = await _ask(console, "青山孔隙度是多少？", agent_ids=["lab"])
    assert partial["items"] and partial["topic"] is None
    answer = await _ask(console, "青山项目两位专家的结论有什么差异？")
    assert "对照" in answer["answer"]
    assert {entry["agent_id"] for entry in answer["items"]} == {"lab", "qa"}


@pytest.mark.parametrize(
    "question",
    [
        "白塔孔隙度是多少？",
        "白塔项目孔隙度是多少？",
        "青山项目的压力是多少？",
        "查一下青山项目温度为多少",
        "青山含水率是多少？",
    ],
)
async def test_missing_metric_never_reports_another_project_or_unit(
    console,
    question,
):
    (console.workspaces["qa"].workspace_dir / "MEMORY.md").write_text(
        "青山项目已提交 6 组复测数据，孔隙度为 21%。\n"
        "青山项目待补数据，南江项目的压力为 12 MPa。\n"
        "青山项目的温度未确认，北岭温度是 50 ℃。\n"
        "青山含水率是多少？\n",
        encoding="utf-8",
    )
    result = await _ask(console, question, use_model=True)
    assert not result["items"] and "没有找到" in result["answer"]
    assert result["mode"] == "local" and not result["model_issue"]
    assert "18%" not in result["answer"] and "21%" not in result["answer"]


async def test_numeric_table_lookup_cites_the_matching_note_row_and_message(
    console,
):
    qa = console.workspaces["qa"]
    note = qa.workspace_dir / "MEMORY.md"
    note.write_text(
        "# 复核记录\n\n"
        "| 项目 | 压力 (MPa) | 孔隙度 |\n"
        "| :--- | ---: | ---: |\n"
        "| 北塔项目 | 90 | 80% |\n"
        "| 青山项目 | 13 | 22% |\n",
        encoding="utf-8",
    )
    lab = console.workspaces["lab"]
    turn = {
        "session_id": "private-lab",
        "user_id": "default",
        "channel": "console",
        "turn_id": "table-result",
    }
    lab.transcript_store.start_turn(**turn)
    lab.transcript_store.upsert_message(
        **turn,
        ordinal=0,
        message=Message(
            id="result-table",
            role=Role.ASSISTANT,
            content=[
                TextContent(
                    text="本轮实测\n项目 | 孔隙度 | 压力 (MPa)\n"
                    "--- | --- | ---\n青山项目 | 20% | 11.8\n"
                    "青山项目 | 19.5% | 12.1\n",
                ),
            ],
        ),
    )
    lab.transcript_store.finish_turn(**turn, status="completed")
    result = await _ask(console, "青山项目的孔隙度是多少？")
    assert len(result["items"]) == 2
    items = {item["kind"]: item for item in result["items"]}
    assert (
        items["memory"]["line"] == 6 and items["memory"]["path"] == "MEMORY.md"
    )
    assert items["message"]["message_id"] == "result-table"
    assert items["message"]["chat_id"] == "chat-lab"
    assert "孔隙度 = 22%" in result["answer"] and "孔隙度 = 20%" in result["answer"]
    assert "孔隙度 = 19.5%" in result["answer"]
    assert "19.5%" in items["message"]["excerpt"]
    assert "---" not in result["answer"]
    assert "北塔" not in str(items) and "MPa" not in str(items)
    pressure = await _ask(console, "青山压力是多少？", agent_ids=["qa"])
    assert len(pressure["items"]) == 1
    assert "MPa" in pressure["answer"] and "13" in pressure["answer"]


async def test_value_lookup_keeps_subject_and_metric_through_followups(
    console,
):
    for expert, pct in (("qa", "21%"), ("lab", "18%")):
        (console.workspaces[expert].workspace_dir / "MEMORY.md").write_text(
            f"青山项目 1 号样品孔隙度为 {pct}，白塔孔隙度为 33%。\n"
            "孔隙度为 14%，青山项目的压力为 19 MPa。\n",
            encoding="utf-8",
        )
    previous = []
    filters = None
    for question in ("青山孔隙度是多少？", "今天", "那相关记忆呢？", "展开说说"):
        result = await _ask(
            console,
            question,
            previous_questions=previous,
            follow_up=filters,
        )
        filters = result["follow_up"]
        previous = [*previous[-2:], question]
        assert len(result["items"]) == 2
        assert all(i["kind"] == "memory" for i in result["items"])
        assert "18%" in result["answer"] and "21%" in result["answer"]
        assert "33%" not in str(result) and "14%" not in str(result)
    pressure = await _ask(console, "青山项目的压力是多少？")
    assert "19 MPa" in pressure["answer"]
    assert "孔隙度" not in str(pressure)
    unrelated = await _ask(console, "检索「青山」")
    assert len(unrelated["items"]) >= 4


async def test_research_brief_cites_chat_tasks_and_memory_in_one_local_read(
    console,
    receipts,
    monkeypatch,
):
    (console.workspaces["qa"].workspace_dir / "MEMORY.md").write_text(
        "岩心孔隙度为 21%。需核对温度 [66]。",
        encoding="utf-8",
    )
    record = receipts.new_task_record(
        task_id="core-result",
        caller_agent_id="lab",
        caller_session_id="private-lab",
        caller_user_id="default",
        caller_channel="console",
        target_session_id="private-lab",
        target_chat_id="chat-lab",
        target_agent_id="lab",
        state="completed",
        title="岩心复测",
    )
    console.tasks.write_text(json.dumps([record]), encoding="utf-8")
    prefs = (await console.api.get("settings")).json()["preferences"]
    lock = console.app.state.uno_model_lock = asyncio.Lock()
    monkeypatch.setattr(
        synthesis,
        "synthesize",
        lambda *a, **k: pytest.fail("model called"),
    )
    async with lock:
        result = await _ask(console, "调研「岩心」", use_model=True)
    assert result["research_brief"] and result["mode"] == "local"
    assert result["topic"] == "岩心" and result["action"] is None
    assert (await console.api.get("settings")).json()["preferences"] == prefs
    items, answer = result["items"], result["answer"]
    assert {"message", "task", "memory"} <= {item["kind"] for item in items}
    assert items == sorted(items, key=lambda item: item["kind"] == "memory")
    assert "请核对" in answer and "18%" in answer and "21%" in answer
    assert "secret-of-stranger" not in str(result)
    assert "[66]" not in answer and "［66］" in answer
    for i, item in enumerate(items, 1):
        assert f"[{i}]" in answer
        if item["kind"] == "memory":
            assert item["line"] and item["path"]
        elif item["kind"] == "message":
            assert item["chat_id"] and item["message_id"]
    watch = await _ask(
        console,
        "那就帮我盯着这个项目",
        previous_questions=["调研「岩心」"],
    )
    assert watch["action"]["topic"] == "岩心"
    assert watch["action"]["status"] == "pending"
    assert (await console.api.get("settings")).json()["preferences"] == prefs


async def test_research_brief_reports_coverage_and_preserves_scope(console):
    question = "Research brief on «青山项目»"
    result = await _ask(console, question, language="en", agent_ids=["qa"])
    assert result["research_brief"] and result["scoped"]
    assert {i["agent_id"] for i in result["items"]} == {"qa"}
    assert "No matching work" in result["answer"]
    assert "No matching memory" not in result["answer"]
    missing = await _ask(console, "调研「无人命中的项目」")
    assert not missing["items"] and missing["topic"] is None
    assert "未找到匹配的记忆" in missing["answer"]
    before = (await console.api.get("settings")).json()["preferences"]
    changed = {**before, "include_memory": False}
    response = await console.api.put(
        "settings",
        json={"expected": before, "preferences": changed},
    )
    assert response.is_success
    frozen = await _ask(console, question, language="en")
    assert "Memory search is off" in frozen["answer"] and not frozen["items"]
    outside = await _ask(console, "调研「岩心」 2000-01-01")
    assert not outside["items"] and "时间" in outside["answer"]
    unknown = await _ask(console, "调研「岩心」 @missing")
    assert not unknown["items"] and unknown["scoped"]
    assert "专家" in unknown["answer"]


async def test_research_without_topic_never_reads_or_proposes_watch(
    console,
    monkeypatch,
):
    from plugins.bundle.uno.core import sources

    def unexpected(*_args, **_kwargs):
        pytest.fail("A missing research subject must not read source bodies")

    monkeypatch.setattr(sources, "collect", unexpected)
    for question in (
        "调研",
        "研究简报「」",
        "Research brief on",
        "调研「未闭合",
    ):
        response = await _ask(
            console,
            question,
            previous_questions=["帮我盯着"],
            use_model=True,
        )
        assert response["research_brief"] and not response["items"]
        assert response["action"] is None and "项目名" in response["answer"]


async def test_research_budget_keeps_quieter_experts_and_memory(
    console,
    receipts,
):
    store = console.workspaces["lab"].transcript_store
    for index in range(18):
        turn = {
            "session_id": "private-lab",
            "user_id": "default",
            "channel": "console",
            "turn_id": f"brief-turn-{index}",
        }
        store.start_turn(**turn)
        store.upsert_message(
            **turn,
            ordinal=0,
            message=Message(
                id=f"brief-message-{index}",
                role=Role.ASSISTANT,
                content=[TextContent(text=f"岩心，复测样本 {index}。")],
            ),
        )
        store.finish_turn(**turn, status="completed")
    (console.workspaces["qa"].workspace_dir / "MEMORY.md").write_text(
        "岩心复测采用甲线方案。",
        encoding="utf-8",
    )
    tasks = [
        receipts.new_task_record(
            task_id=f"sample-{index}",
            caller_agent_id="lab",
            caller_session_id="private-lab",
            caller_user_id="default",
            caller_channel="console",
            target_session_id="private-lab",
            target_chat_id="chat-lab",
            target_agent_id="lab",
            state="completed",
            title=f"岩心复测 {index}",
        )
        for index in range(14)
    ]
    console.tasks.write_text(json.dumps(tasks), encoding="utf-8")
    result = await _ask(console, "研究简报「岩心」")
    items = result["items"]
    assert result["limited"] and len(items) == 12
    assert any(item["kind"] == "task" for item in items)
    assert {i["agent_id"] for i in items if i["kind"] == "message"} == {
        "lab",
        "qa",
    }
    assert any(i["kind"] == "memory" and i["line"] == 1 for i in items)
    assert "覆盖有限" in result["answer"]
