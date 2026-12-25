# -*- coding: utf-8 -*-
"""The Uno plugin on a host with native catalogs, trackers and ReMe notes."""
# pylint: disable=protected-access

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import threading
from datetime import datetime, timezone
from types import SimpleNamespace

import pytest

from plugins.bundle.uno.bridge.tasks import task_store
from plugins.bundle.uno.core import retrieval_memory, sources, sources_catalog
from qwenpaw.app.agent_startup import AgentStartupStatus
from qwenpaw.app.chats.models import ChatSpec, ChatsFile
from qwenpaw.app.chats.repo import JsonChatRepository
from qwenpaw.app.chats.transcript import TranscriptStore
from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
from qwenpaw.app.task_tracker import TaskTracker
from qwenpaw.app.workspace_registry import WorkspaceRegistry
from qwenpaw.constant import (
    EXTERNAL_USER_QUERY_MESSAGE_TAG,
    QWENPAW_MESSAGE_TAG_KEY,
    SCROLL_MEMORY_MESSAGE_TAG,
    SYNTHETIC_USER_MESSAGE_TAGS,
)
from qwenpaw.schemas import Message, Role, TextContent


def _chat(key, *, user="default", channel="console", name="Chat", **kwargs):
    return ChatSpec(
        id=key,
        session_id=kwargs.pop("session_id", key),
        user_id=user,
        channel=channel,
        name=name,
        **kwargs,
    )


def _turn(ws, chat, text, *, role=Role.ASSISTANT, number=1, **kwargs):
    identity = {
        "session_id": chat.session_id,
        "channel": chat.channel,
        "user_id": chat.user_id,
        "turn_id": f"turn-{number}",
    }
    store = ws.transcript_store
    status = kwargs.pop("status", "completed")
    finished = kwargs.pop("finished_at", None)
    store.start_turn(**identity, **kwargs)
    store.upsert_message(
        **identity,
        ordinal=0,
        created_at=kwargs.get("created_at"),
        message=Message(
            id=f"msg-{number}",
            role=role,
            content=[TextContent(text=text)],
        ),
    )
    if status != "running":
        store.finish_turn(**identity, status=status, finished_at=finished)


def _exchange(
    ws,
    chat,
    number,
    request,
    reply,
    *,
    state="completed",
    metadata=None,
    stamps=(None, None),
):
    store = ws.transcript_store
    identity = {
        "session_id": chat.session_id,
        "user_id": chat.user_id,
        "channel": chat.channel,
        "turn_id": f"exchange-{number}",
    }
    store.start_turn(**identity, created_at=stamps[0])
    for ordinal, role, text in (
        (0, Role.USER, request),
        (1, Role.ASSISTANT, reply),
    ):
        if text is not None:
            store.upsert_message(
                **identity,
                ordinal=ordinal,
                created_at=stamps[ordinal],
                message=Message(
                    id=f"part-{number}-{ordinal}",
                    role=role,
                    content=[TextContent(text=text)],
                    metadata=metadata if role == Role.USER else None,
                ),
            )
    store.finish_turn(**identity, status=state, finished_at=stamps[-1])


@pytest.fixture(name="host")
def _host_state(tmp_path, monkeypatch):
    """Use the plugin's real read-only config parser and the host's writers."""
    manager = WorkspaceRegistry()
    profiles = {}
    stores = []
    config = tmp_path / "config.json"
    monkeypatch.setattr(sources_catalog, "get_config_path", lambda: config)
    # Hosts that do implement a durable task store must not read a real one.
    if task_store is not None:
        monkeypatch.setattr(task_store, "_TASKS_PATH", tmp_path / "tasks.json")

    async def add(key, chats=(), *, active=True, enabled=True, **profile):
        path = tmp_path / key
        path.mkdir()
        profiles[key] = {
            "id": key,
            "workspace_dir": str(path),
            "enabled": enabled,
        }
        config.write_text(
            json.dumps({"agents": {"profiles": profiles}}),
            encoding="utf-8",
        )
        (path / "agent.json").write_text(
            json.dumps({"id": key, "name": key.title(), **profile}),
            encoding="utf-8",
        )
        repo = JsonChatRepository(path / "chats.json")
        await repo.save(ChatsFile(chats=list(chats)))
        if not active:
            return path
        store = TranscriptCatalog(path)
        stores.append(store)
        workspace = SimpleNamespace(
            agent_id=key,
            workspace_dir=path,
            repo=repo,
            task_tracker=TaskTracker(),
            transcript_store=store,
        )
        manager.agents[key] = workspace
        return workspace

    try:
        yield SimpleNamespace(manager=manager, add=add)
    finally:
        for store in stores:
            store.close()


def _opened_files(monkeypatch):
    """Observe actual database reads made by the bridge and native host."""
    opened = []
    read = TranscriptStore.read_connection

    def track(path):
        opened.append(path)
        return read(path)

    monkeypatch.setattr(
        TranscriptStore,
        "read_connection",
        staticmethod(track),
    )
    return opened


async def test_real_root_profiles_without_repairs_or_profile_writes(
    tmp_path,
    monkeypatch,
):
    from qwenpaw.config import config as host_config

    config = tmp_path / "config.json"
    monkeypatch.setattr(sources_catalog, "get_config_path", lambda: config)
    monkeypatch.setattr(host_config, "WORKING_DIR", tmp_path)
    manager = WorkspaceRegistry()
    profiles = {}
    for key in (
        "default",
        "enabled",
        "disabled",
        "runtime-disabled",
        "unknown",
    ):
        workspace = tmp_path / "workspaces" / key
        workspace.mkdir(parents=True)
        profiles[key] = {"id": key, "workspace_dir": str(workspace)}
        profile = {"id": key, "name": key.title(), "channels": {"weixin": {}}}
        if key == "unknown":
            profile.pop("id")
        (workspace / "agent.json").write_text(
            json.dumps(profile),
            encoding="utf-8",
        )
    profiles["disabled"]["enabled"] = False
    manager._agent_startup_statuses[
        "runtime-disabled"
    ] = AgentStartupStatus.DISABLED
    config.write_text("{}", encoding="utf-8")
    assert await sources.directory(manager) == {"default": "Default"}
    config.write_text(
        json.dumps(
            {"agents": {"profiles": profiles}, "channels": {"weixin": {}}},
        ),
        encoding="utf-8",
    )
    assert await sources.directory(manager) == {
        "default": "Default",
        "enabled": "Enabled",
    }
    profiles["alias"] = {**profiles["enabled"], "id": "alias"}
    config.write_text(
        json.dumps({"agents": {"profiles": profiles}}),
        encoding="utf-8",
    )
    assert await sources.directory(manager) == {"default": "Default"}
    config.write_text("{broken", encoding="utf-8")
    data = await sources.collect(manager, owner="default")
    assert not data.agents and not data.items
    assert [i.code for i in data.issues] == ["AGENT_UNAVAILABLE"]
    assert config.read_text(encoding="utf-8") == "{broken"
    assert not list(tmp_path.rglob("*.bak"))
    assert not list(tmp_path.rglob("chats.json"))
    assert not manager.list_loaded_agents()


async def test_bad_sources_do_not_hide_other_experts_or_mutate_files(host):
    damaged = await host.add("damaged", [_chat("source")])
    await host.add("valid", [_chat("ok")])
    await host.add("restoring")
    await host.add("failed", active=False)
    host.manager._agent_startup_statuses["failed"] = AgentStartupStatus.FAILED
    damaged.repo.path.write_text("{corrupt", encoding="utf-8")
    with host.manager.restore_guard(["restoring"]):
        data = await sources.collect(host.manager, owner="default")
    assert [item.chat_id for item in data.items] == ["ok"]
    assert {(i.agent_id, i.code) for i in data.issues} == {
        ("damaged", "AGENT_UNAVAILABLE"),
        ("restoring", "AGENT_UNAVAILABLE"),
        ("failed", "AGENT_FAILED"),
    }
    assert damaged.repo.path.read_text(encoding="utf-8") == "{corrupt"


async def test_delegation_with_ambiguous_or_mismatched_root_is_never_read(
    host,
    monkeypatch,
):
    root = _chat("parent", user="alice")
    other = _chat("foreign", user="mallory")
    alias = _chat("copy", user="mallory", session_id=root.session_id)
    alpha = await host.add("alpha", [root, other])
    rows = [
        _chat(
            key,
            user="alpha",
            source="subagent",
            parent_session_id=parent.session_id,
            root_session_id=ancestor.session_id,
        )
        for key, parent, ancestor in (
            ("child", root, root),
            ("foreign-child", other, other),
            ("wrong-ancestor", root, other),
        )
    ]
    target = await host.add("beta", rows)
    for row in rows:
        _turn(target, row, "Needle " + row.id)
        _session_note(target, row, row.id, "Needle note " + row.id)
    opened = _opened_files(monkeypatch)
    options = {"agent_ids": ["beta"], "owner": "alice", "query": "Needle"}
    data = await sources.collect(host.manager, **options)
    assert {item.excerpt for item in data.items} == {
        "Needle child",
        "Needle note child",
    }
    assert opened == [target.transcript_store._store_path(rows[0].storage_id)]
    opened.clear()
    await alpha.repo.save(ChatsFile(chats=[root, other, alias]))
    for just_notes in (False, True):
        denied = await sources.collect(
            host.manager,
            memory_only=just_notes,
            **options,
        )
        assert not denied.items and not denied.activities
        assert not opened


async def test_cold_scope_keeps_only_local_owners_without_starting(host):
    now = datetime.now(timezone.utc)
    chats = [
        _chat("anonymous"),
        _chat("alice", user="alice"),
        _chat("other", user="bob"),
        _chat("hidden", channel="mail"),
        _chat("old", archived_at=now),
        _chat("app", meta={"pawapp": {"app_id": "private"}}),
        _chat("app-prefix", session_id="pawapp:forms:1"),
        _chat("legacy", session_id="default:to:alpha:1700000000000:abcd1234"),
        _chat("ambiguous", name="One"),
        _chat("ambiguous", name="Two"),
    ]
    path = await host.add("alpha", chats, active=False)
    await host.add("off", chats, active=False, enabled=False)
    await host.add("private", chats, active=False, template_id="pawapp:forms")
    await host.add("hidden", chats, active=False, available_in_chat=False)
    await host.add("blocked", chats, active=False, managed_by_app="private")
    (path / "MEMORY.md").write_text("Secret", encoding="utf-8")
    before = {file: file.read_bytes() for file in path.iterdir()}
    assert await sources.directory(host.manager) == {"alpha": "Alpha"}
    data = await sources.collect(host.manager, owner="alice")
    assert not host.manager.list_loaded_agents()
    assert {i.chat_id for i in data.items} == {"anonymous", "alice"}
    assert not data.ready_agent_ids and not data.chat_scope
    assert [i.code for i in data.issues] == ["AGENT_STARTING"]
    assert [
        i.chat_id
        for i in (
            await sources.collect(
                host.manager,
                owner="default",
            )
        ).items
    ] == ["anonymous"]
    assert not (
        await sources.collect(
            host.manager,
            owner="alice",
            query="Secret",
        )
    ).items
    assert before == {file: file.read_bytes() for file in path.iterdir()}


async def test_actual_projection_excludes_replaced_turns_and_cross_owner(host):
    first = _chat("a")
    foreign = _chat("b", user="alice", session_id=first.session_id)
    second = _chat("c")
    alpha = await host.add("alpha", [first, foreign])
    beta = await host.add("beta", [second])
    _turn(alpha, first, "Old needle")
    _turn(alpha, first, "Public needle", number=2, replaces_turn_id="turn-1")
    _turn(alpha, foreign, "Other user's needle")
    _turn(beta, second, "Needle second", role=Role.USER)
    data = await sources.collect(host.manager, owner="default", query="needle")
    assert not data.issues
    assert {
        (i.agent_id, i.chat_id, i.message_id, i.role, i.excerpt)
        for i in data.items
    } == {
        ("alpha", "a", "msg-2", "assistant", "Public needle"),
        ("beta", "c", "msg-1", "user", "Needle second"),
    }
    assert {i.agent_id for i in data.agents} == {"alpha", "beta"}
    assert data.chat_scope == {
        ("alpha", "a", "default", "console"): "a",
        ("beta", "c", "default", "console"): "c",
    }
    assert set(data.model_dump()) == {"agents", "items", "issues", "limited"}
    narrowed = await sources.collect(
        host.manager,
        owner="alice",
        agent_ids=["alpha"],
        excluded_agent_ids=frozenset({"beta"}),
        query="needle",
    )
    assert {i.chat_id for i in narrowed.items} == {"a", "b"}
    empty = await sources.collect(host.manager, owner="default", agent_ids=[])
    assert not empty.agents and not empty.items
    with pytest.raises(ValueError):
        await sources.collect(host.manager, owner=" ")


async def test_context_uses_the_same_confirmed_turn_and_actual_reply_anchor(
    host,
):
    chat = _chat("work")
    other = _chat("private", user="another")
    ws = await host.add("alpha", [chat, other])
    _exchange(ws, chat, 1, "锦渡隧道的折减系数？", "实测 8.4%。" + "补充内容" * 90)
    _exchange(ws, chat, 2, "另一标段呢？", "其他工程 93%。")
    _exchange(ws, chat, 3, "锦渡隧道如何？", None)
    _exchange(ws, chat, 4, "无关的内容", "另一个项目 65%。")
    _exchange(ws, other, 1, "锦渡隧道？", "其他人 99%。")
    _exchange(ws, chat, 5, "锦渡隧道？", "未完成 78%。", state="failed")
    _exchange(ws, chat, 6, "锦渡隧道？", "口令=敏感词 69%。")
    _exchange(
        ws,
        chat,
        7,
        "锦渡隧道？",
        "内部回复 83%。",
        metadata={QWENPAW_MESSAGE_TAG_KEY: SCROLL_MEMORY_MESSAGE_TAG},
    )
    data = await sources.collect(
        host.manager,
        owner="default",
        query="锦渡隧道",
        literal=True,
    )
    replies = [i for i in data.items if i.role == "assistant"]
    assert [i.message_id for i in replies] == ["part-1-1"]
    assert data.items[0] == replies[0]
    assert replies[0].excerpt.startswith("实测 8.4%")
    assert len(replies[0].excerpt) <= 97
    assert replies[0].chat_id == chat.id and replies[0].excerpt.endswith("…")
    assert "敏感词" not in data.model_dump_json()


async def test_answer_survives_later_user_hypotheses_in_one_and_many_chats(
    host,
):
    chat = _chat("base")
    noise = [_chat(f"repeat-{n}") for n in range(15)]
    ws = await host.add("alpha", [chat, *noise])
    _turn(ws, chat, "南浦风场容量最终定为 6.25 MW。")
    for n in range(8):
        _exchange(
            ws,
            chat,
            n,
            f"南浦风场容量是 {n + 12} MW 吗？",
            "未采纳，仍按已批方案。",
        )
    for row in noise:
        _turn(ws, row, "南浦风场容量是 23 MW 吗？", role=Role.USER)
    data = await sources.collect(
        host.manager,
        owner="default",
        query="南浦风场容量",
        limit=3,
    )
    assert data.limited and not data.issues
    assert data.items[0].message_id == "msg-1"
    assert data.items[0].role == "assistant"
    assert "6.25 MW" in data.items[0].excerpt
    assert [i.excerpt for i in data.items].count("未采纳，仍按已批方案。") == 1
    requests = await sources.collect(
        host.manager,
        owner="default",
        query="我当时问过哪些关于南浦风场容量的问题？",
        limit=3,
    )
    assert all(item.role == "user" for item in requests.items)
    assert requests.items


async def test_projection_skips_runtime_tags_but_keeps_human_discussion(host):
    chat = _chat("main")
    ws = await host.add("alpha", [chat])
    real = "<task-notification> 是什么？请解释 [context compressed]。"
    messages = [
        (real, {QWENPAW_MESSAGE_TAG_KEY: EXTERNAL_USER_QUERY_MESSAGE_TAG}),
        ("内部控制", {"original_name": "visual_history"}),
        ("内部控制", {"original_name": "system"}),
        (
            "<system-info>[context compressed] 内部控制</system-info>",
            {"original_name": "memory"},
        ),
    ]
    for tag in SYNTHETIC_USER_MESSAGE_TAGS | {
        SCROLL_MEMORY_MESSAGE_TAG,
        "task_notification",
    }:
        meta = {QWENPAW_MESSAGE_TAG_KEY: tag}
        messages.extend([("内部控制", meta), ("内部控制", {"metadata": meta})])
    store = ws.transcript_store
    identity = {
        "session_id": chat.session_id,
        "channel": chat.channel,
        "user_id": chat.user_id,
        "turn_id": "mixed",
    }
    store.start_turn(**identity)
    for ordinal, (text, metadata) in enumerate(messages):
        store.upsert_message(
            **identity,
            ordinal=ordinal,
            message=Message(
                role=Role.USER,
                metadata=metadata,
                content=[TextContent(text=text)],
            ),
        )
    store.upsert_message(
        **identity,
        ordinal=len(messages),
        message=Message(
            role=Role.ASSISTANT,
            metadata={QWENPAW_MESSAGE_TAG_KEY: SCROLL_MEMORY_MESSAGE_TAG},
            content=[TextContent(text="内部控制")],
        ),
    )
    store.finish_turn(**identity, status="completed")
    for query in ("", "task-notification"):
        result = await sources.collect(
            host.manager,
            owner="default",
            query=query,
        )
        assert [(i.role, i.excerpt) for i in result.items] == [("user", real)]
    hidden = await sources.collect(
        host.manager,
        owner="default",
        query="内部控制",
    )
    assert not hidden.items and not hidden.limited


async def test_metadata_does_not_search_messages_or_memory(host, monkeypatch):
    current, foreign = _chat("open"), _chat("hidden", user="other")
    alpha = await host.add("alpha", [current, foreign])
    end = asyncio.Event()

    async def execute(_):
        await end.wait()
        yield "done"

    queues = []
    for chat in (current, foreign):
        queue, new = await alpha.task_tracker.attach_or_start(
            chat.id,
            {},
            execute,
            owner=alpha,
        )
        assert new
        queues.append((queue, chat.id))

    def unexpected(*_args, **_kwargs):
        pytest.fail("Metadata reads must never open evidence text")

    monkeypatch.setattr(sources, "search_history", unexpected)
    monkeypatch.setattr(sources, "search_memory", unexpected)
    try:
        data = await sources.collect(
            host.manager,
            owner="default",
            metadata_only=True,
        )
        assert data.agents[0].running_count == 1
        assert data.agents[0].status == "running"
        assert [(i.chat_id, i.state) for i in data.activities] == [
            ("open", "running"),
        ]
        assert not data.items and not data.issues
    finally:
        end.set()
        for queue, chat_id in queues:
            async for _ in alpha.task_tracker.stream_from_queue(
                queue,
                chat_id,
            ):
                pass


async def test_console_forks_require_clear_ownership_and_no_legacy_alias(host):
    root = _chat("root", user="alice")
    fork = _chat(
        "fork-one",
        user="alice",
        parent_chat_id=root.id,
        fork_turn_id="turn-1",
    )
    linked = _chat(
        "linked",
        user="alice",
        parent_chat_id=root.id,
        parent_session_id=root.session_id,
        root_session_id=root.session_id,
    )
    spawn = _chat(
        "sub-1234aaff",
        user="alice",
        source="subagent",
        parent_session_id=root.session_id,
        root_session_id=root.session_id,
    )
    hidden = [
        linked.model_copy(
            update={
                "id": "wrong",
                "storage_id": "wrong",
                "session_id": "wrong",
                "parent_chat_id": "other",
            },
        ),
        _chat("deleted", meta={"deletion_pending": True}),
        _chat("sub-7654abcd"),
        _chat("legacy", session_id="beta:to:alpha:1700000000000:12AA3344"),
        _chat("old", group_id="subagents"),
        _chat("old2", meta={"_inter_agent_chat": {"caller": "beta"}}),
        _chat("fork-foreign", parent_session_id=root.session_id),
        _chat("cross", user="alice", parent_session_id=root.session_id),
    ]
    ws = await host.add("alpha", [root, fork, linked, spawn, *hidden])
    data = await sources.collect(host.manager, owner="alice")
    assert {item.chat_id for item in data.items} == {
        root.id,
        fork.id,
        linked.id,
        spawn.id,
    }
    assert spawn.id not in data.chat_scope.values()
    conflict = _chat("other", session_id=root.session_id, user="mallory")
    await ws.repo.save(ChatsFile(chats=[root, fork, linked, spawn, conflict]))
    data = await sources.collect(host.manager, owner="alice")
    assert {item.chat_id for item in data.items} == {root.id, fork.id}


async def test_latest_confirmed_turn_replaces_failure_and_rejects_old_state(
    host,
):
    chat = _chat("chat")
    ws = await host.add("alpha", [chat])

    async def latest():
        data = await sources.collect(
            host.manager,
            owner="default",
            metadata_only=True,
        )
        assert not data.items and not data.issues
        return [
            (item.state, item.updated_at, item.message_id)
            for item in data.activities
        ]

    stamp = datetime(2025, 5, 12, tzinfo=timezone.utc)
    _turn(
        ws,
        chat,
        "success",
        role=Role.USER,
        status="failed",
        finished_at=stamp.isoformat(),
    )
    assert await latest() == [("failed", stamp.timestamp(), "msg-1")]
    _turn(
        ws,
        chat,
        "Task FAILED",
        number=2,
        status="completed",
        replaces_turn_id="turn-1",
        finished_at=stamp.isoformat(),
    )
    assert await latest() == [("completed", stamp.timestamp(), None)]
    _turn(ws, chat, "cancel", number=3, status="cancelled")
    assert not await latest()
    _turn(ws, chat, "failed", number=4, status="failed")
    _turn(ws, chat, "new job", number=5, status="running")
    assert not await latest()


async def test_historical_query_filters_before_hit_quota_and_uses_real_dates(
    host,
    monkeypatch,
):
    day = datetime(2025, 5, 12, tzinfo=timezone.utc).timestamp()
    tomorrow = day + 86400
    first = _chat("busy", name="Renamed today")
    second = _chat("other")
    hidden = _chat("hidden", user="another")
    ws = await host.add("alpha", [first, second, hidden])

    def add(chat, number, text, when, role=Role.ASSISTANT):
        stamp = datetime.fromtimestamp(when, timezone.utc).isoformat()
        _turn(
            ws,
            chat,
            text,
            number=number,
            role=role,
            created_at=stamp,
            finished_at=stamp,
        )

    add(first, 1, "沙塔 前天", day - 1)
    add(first, 2, "沙塔 昨日原文", day)
    for i in range(3, 12):
        add(first, i, "沙塔 今日新发言", tomorrow + i - 3)
    add(second, 1, "昨日请求", tomorrow - 1, Role.USER)
    add(second, 2, "今天的回复", tomorrow)
    add(hidden, 1, "沙塔 他人内容", day + 3)

    options = {"owner": "default", "window": (day, tomorrow)}
    query = await sources.collect(host.manager, query="沙塔", **options)
    assert not query.limited and not query.issues
    assert [(i.message_id, i.updated_at, i.excerpt) for i in query.items] == [
        ("msg-2", day, "沙塔 昨日原文"),
    ]
    brief = await sources.collect(host.manager, **options)
    assert not brief.limited and not brief.issues
    assert [(i.kind, i.chat_id, i.role, i.excerpt) for i in brief.items] == [
        ("message", "other", "user", "昨日请求"),
        ("message", "busy", "assistant", "沙塔 昨日原文"),
    ]
    assert not brief.activities
    assert not (
        await sources.collect(
            host.manager,
            query="Renamed",
            **options,
        )
    ).items
    monkeypatch.setattr(sources, "_CHAT_BUDGET", 1)
    truncated = await sources.collect(host.manager, **options)
    assert truncated.limited and len(truncated.items) == 1
    assert "今天" not in truncated.items[0].excerpt


@pytest.mark.parametrize(
    "change",
    ["delete", "same-file", "replaced", "hidden"],
)
async def test_reload_or_deletion_drops_inflight_results(
    host,
    monkeypatch,
    change,
):
    chat = _chat("a")
    alpha = await host.add("alpha", [chat])
    _turn(alpha, chat, "Private needle")
    entered, release = threading.Event(), threading.Event()
    original = sources.search_history

    def blocked(*args, **kwargs):
        result = original(*args, **kwargs)
        assert result.items and result.items[0].excerpt == "Private needle"
        entered.set()
        assert release.wait(5)
        return result

    monkeypatch.setattr(sources, "search_history", blocked)
    pending = asyncio.create_task(
        sources.collect(host.manager, owner="default", query="needle"),
    )
    try:
        assert await asyncio.to_thread(entered.wait, 5)
        if change == "same-file":
            path = alpha.repo.path
            stat = path.stat()
            raw = path.read_bytes()
            replaced = raw.replace(b'"default"', b'"mallory"')
            assert raw != replaced and len(raw) == len(replaced)
            path.write_bytes(replaced)
            os.utime(path, ns=(stat.st_atime_ns, stat.st_mtime_ns))
            assert path.stat().st_mtime_ns == stat.st_mtime_ns
        elif change == "replaced":
            host.manager.agents["alpha"] = SimpleNamespace(**vars(alpha))
        elif change == "hidden":
            (alpha.workspace_dir / "agent.json").write_text(
                '{"id":"alpha", "managed_by_app":"hidden"}',
                encoding="utf-8",
            )
        else:
            await alpha.repo.save(ChatsFile(chats=[]))
    finally:
        release.set()
    data = await pending
    assert not data.items and not data.chat_scope
    assert [i.code for i in data.issues] == ["AGENT_UNAVAILABLE"]


def _forbid_auxiliary_reads(monkeypatch, *workspaces):
    def unexpected(*_args, **_kwargs):
        pytest.fail("Authorization must not read another expert's work")

    for ws in workspaces:
        monkeypatch.setattr(ws.task_tracker, "list_active_tasks", unexpected)
    memory = sources.search_memory

    def guarded(folder, *args, **kwargs):
        if any(folder == ws.workspace_dir for ws in workspaces):
            pytest.fail("Another expert's memory must remain unread")
        return memory(folder, *args, **kwargs)

    monkeypatch.setattr(sources, "search_memory", guarded)


def _session_note(
    ws,
    chat,
    title,
    text,
    *,
    session_dir="mem_session",
    header=None,
):
    sid = (
        "qpsid_sha256_"
        + hashlib.sha256(
            chat.session_id.encode("utf-8"),
        ).hexdigest()
    )
    source = f"[[{session_dir}/dialog/{sid}.jsonl]]"
    if header is None:
        header = f"session_id: {sid}\nsource_conversation: '{source}'"
    else:
        header = header.replace("{sid}", sid).replace("{source}", source)
    folder = ws.workspace_dir / "memory" / chat.created_at.date().isoformat()
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / f"{title}.md"
    file.write_text(
        f"---\nname: {title}\ndescription: reserved\n{header}\n---\n{text}",
        encoding="utf-8",
    )
    return file


async def test_target_filter_resolves_only_authorized_delegated_sessions(
    host,
    monkeypatch,
):
    root = _chat("root", name="Private root title")
    middle = _chat(
        "middle",
        user="alpha",
        name="Private middle title",
        source="subagent",
        parent_session_id="root",
        root_session_id="root",
    )
    target = _chat(
        "target",
        user="beta",
        source="subagent",
        parent_session_id="middle",
        root_session_id="root",
    )
    alpha = await host.add("alpha", [root])
    beta = await host.add("beta", [middle])
    gamma = await host.add("gamma", [target])
    for ws, row in ((alpha, root), (beta, middle), (gamma, target)):
        _turn(ws, row, "Needle " + row.id)
    _session_note(gamma, target, "daily", "授权记录")
    global_view = await sources.collect(
        host.manager,
        owner="default",
        query="needle",
    )
    opened = _opened_files(monkeypatch)
    _forbid_auxiliary_reads(monkeypatch, alpha, beta)
    options = {"owner": "default", "agent_ids": ["gamma"]}
    scoped = await sources.collect(host.manager, query="needle", **options)
    assert scoped.items == [
        i for i in global_view.items if i.agent_id == "gamma"
    ]
    assert [i.excerpt for i in scoped.items] == ["Needle target"]
    assert not scoped.activities
    assert opened == [gamma.transcript_store._store_path(target.storage_id)]
    opened.clear()
    notes = await sources.collect(host.manager, memory_only=True, **options)
    assert [item.excerpt for item in notes.items] == ["授权记录"]
    assert not opened and not notes.issues
    assert not scoped.issues and not scoped.chat_scope
    assert not scoped.approval_requester_ids
    assert scoped.ready_agent_ids == {"gamma"}
    assert [agent.agent_id for agent in scoped.agents] == ["gamma"]
    assert "Private" not in scoped.model_dump_json()
    assert "alpha" not in scoped.model_dump_json()
    assert "beta" not in scoped.model_dump_json()
    for excluded in ("alpha", "beta", "gamma"):
        data = await sources.collect(
            host.manager,
            excluded_agent_ids=frozenset({excluded}),
            **options,
        )
        assert not data.activities and not data.items and not data.issues
    assert not opened
    # Revoking an ancestor after the target text was read must also revoke
    # this reply. No caller's name, malfunction or text may surface here.
    search = sources.search_history

    def remove_parent(*args, **kwargs):
        result = search(*args, **kwargs)
        alpha.repo.path.write_text(
            ChatsFile().model_dump_json(),
            encoding="utf-8",
        )
        return result

    monkeypatch.setattr(sources, "search_history", remove_parent)
    changed = await sources.collect(host.manager, query="needle", **options)
    assert opened and not changed.issues and not changed.items
    alpha.repo.path.write_text("{damaged", encoding="utf-8")
    data = await sources.collect(host.manager, **options)
    assert not data.issues and not data.activities and not data.items


async def test_extra_approval_experts_are_profile_only_private_and_rechecked(
    host,
    monkeypatch,
):
    alpha = await host.add("alpha", [_chat("root")])
    beta = await host.add("beta", [_chat("other")])
    await host.add("cold", active=False)
    await host.add("hidden", available_in_chat=False)
    await host.add("app", template_id="pawapp:a")
    await host.add("off", enabled=False)
    await host.add("excluded")
    broken = await host.add("broken")
    (broken.workspace_dir / "agent.json").write_text(
        "{invalid",
        encoding="utf-8",
    )
    _forbid_auxiliary_reads(monkeypatch, beta)
    snapshot = sources_catalog._snapshot

    def only_selected(path, **kwargs):
        if path.parent != alpha.workspace_dir:
            pytest.fail("Extra approvers must not open their own chats")
        return snapshot(path, **kwargs)

    monkeypatch.setattr(sources_catalog, "_snapshot", only_selected)
    options = {
        "owner": "default",
        "agent_ids": ["alpha"],
        "metadata_only": True,
        "excluded_agent_ids": frozenset({"excluded"}),
    }
    without = await sources.collect(host.manager, **options)
    assert not without.approval_requester_ids
    options["include_approvals"] = True
    scoped = await sources.collect(host.manager, **options)
    assert scoped.approval_requester_ids == {"beta"}
    assert scoped.model_dump() == without.model_dump()
    assert scoped.ready_agent_ids == {"alpha"}
    assert scoped.chat_scope == {
        ("alpha", "root", "default", "console"): "root",
    }
    assert not scoped.issues and not scoped.activities
    assert "beta" not in repr(scoped)
    original = sources.read_outcomes

    def revoke(*args, **kwargs):
        (beta.workspace_dir / "agent.json").write_text(
            '{"id":"beta","name":"Beta","enabled":false}',
            encoding="utf-8",
        )
        return original(*args, **kwargs)

    monkeypatch.setattr(sources, "read_outcomes", revoke)
    changed = await sources.collect(host.manager, **options)
    assert not changed.approval_requester_ids and not changed.issues


@pytest.mark.parametrize("memory_only", [True, False])
async def test_reme_daily_notes_require_one_visible_owner_per_session(
    host,
    memory_only,
):
    own = _chat("own", user="alice", session_id="原样:Ａa:42")
    other = _chat("other", user="bob")
    chats = [
        own,
        other,
        _chat("hidden", user="alice", channel="mail"),
        _chat("deleted", meta={"deletion_pending": True}),
        _chat("archive", archived_at=datetime.now(timezone.utc)),
        _chat("app", meta={"pawapp": {"app_id": "x"}}),
        _chat("duplicate", user="alice", session_id="dup"),
        _chat("duplicate-other", user="bob", session_id="dup"),
    ]
    ws = await host.add(
        "alpha",
        chats,
        running={"reme_light_memory_config": {"session_dir": "log/custom"}},
    )
    for chat in chats + [
        _chat("purged"),
        _chat("lookalike", session_id="原样:Aa:42"),
    ]:
        _session_note(ws, chat, chat.id, f"Needle {chat.id}")
    _session_note(
        ws,
        own,
        "default-root",
        "Needle default-root",
        session_dir="sessions",
    )
    _session_note(
        ws,
        own,
        "custom-root",
        "Needle custom-root",
        session_dir="log/custom",
    )
    _session_note(ws, own, "id", "Needle id", header="session_id: {sid}")
    _session_note(
        ws,
        own,
        "link",
        "Needle link",
        header="source_conversation: '{source}'",
    )
    blocked = [
        "user_id: bob\nsession_id: {sid}",
        "metadata:\n  session_id: {sid}\nchannel: mail",
        "session_id: {sid}\n"
        "source_conversation: '[[sessions/dialog/other.jsonl]]'",
        "session_id: {sid}\n"
        "source_conversation: '[[../sessions/dialog/{sid}.jsonl]]'",
        "session_id: {sid}\n"
        "source_conversation: '[[foreign/dialog/{sid}.jsonl]]'",
        "session_id: {sid}\nmetadata:\n  session_id: missing",
        "session_id: [untrusted]",
        "session_id: ''",
        "source_conversation: https://example.invalid",
        "metadata:\n  source_conversation: {value: missing}",
    ]
    for i, header in enumerate(blocked):
        _session_note(ws, own, f"unsafe-{i}", "Needle unsafe", header=header)
    options = {"memory_only": memory_only, "query": "Needle"}
    alice = await sources.collect(host.manager, owner="alice", **options)
    assert not alice.issues and not alice.limited
    assert {i.excerpt for i in alice.items} == {
        "Needle own",
        "Needle default-root",
        "Needle custom-root",
        "Needle id",
        "Needle link",
    }
    assert all(i.kind == "memory" and i.chat_id is None for i in alice.items)
    assert "qpsid_sha256_" not in alice.model_dump_json()
    bob = await sources.collect(host.manager, owner="bob", **options)
    assert [i.excerpt for i in bob.items] == ["Needle other"]
    local = await sources.collect(host.manager, owner="default", **options)
    assert not local.items


@pytest.mark.parametrize("memory_only", [True, False])
async def test_reme_note_revoked_if_ownership_changes_during_scan(
    host,
    monkeypatch,
    memory_only,
):
    chat = _chat("local")
    ws = await host.add("alpha", [chat])
    _session_note(ws, chat, "note", "Needle changed")
    original = sources.search_memory

    def transfer(*args, **kwargs):
        memory = original(*args, **kwargs)
        if memory.items:
            path = ws.workspace_dir / "chats.json"
            before = path.stat()
            path.write_text(
                path.read_text(encoding="utf-8").replace("default", "another"),
                encoding="utf-8",
            )
            os.utime(path, ns=(before.st_atime_ns, before.st_mtime_ns))
        return memory

    monkeypatch.setattr(sources, "search_memory", transfer)
    result = await sources.collect(
        host.manager,
        owner="default",
        query="Needle",
        memory_only=memory_only,
    )
    assert not result.items
    assert "another" in (ws.workspace_dir / "chats.json").read_text(
        encoding="utf-8",
    )


async def test_reme_delegated_memory_uses_only_required_authorization(
    host,
    monkeypatch,
):
    owning = _chat("parent", user="alice")
    child = _chat(
        "child",
        user="alpha",
        source="subagent",
        parent_session_id=owning.session_id,
        root_session_id=owning.session_id,
    )
    alpha = await host.add("alpha", [owning])
    beta = await host.add("beta", [child])
    _session_note(beta, child, "daily", "Needle delegation")
    _forbid_auxiliary_reads(monkeypatch, alpha)

    def forbidden(*_args, **_kwargs):
        pytest.fail("A note lookup must not query chat text or task state")

    monkeypatch.setattr(beta.task_tracker, "list_active_tasks", forbidden)
    opened = _opened_files(monkeypatch)
    options = {"memory_only": True, "agent_ids": ["beta"]}
    data = await sources.collect(host.manager, owner="alice", **options)
    assert [(i.agent_id, i.excerpt) for i in data.items] == [
        ("beta", "Needle delegation"),
    ]
    assert not data.issues and "alpha" not in data.model_dump_json()
    blocked = await sources.collect(
        host.manager,
        owner="alice",
        excluded_agent_ids=frozenset({"alpha"}),
        **options,
    )
    assert not blocked.items
    foreign = await sources.collect(host.manager, owner="bob", **options)
    assert not foreign.items
    await alpha.repo.save(ChatsFile(chats=[]))
    after = await sources.collect(host.manager, owner="alice", **options)
    assert not after.items and not opened


async def test_reme_ordinary_note_does_not_follow_unrelated_delegates(
    host,
    monkeypatch,
):
    day = datetime(2026, 12, 24, tzinfo=timezone.utc)
    local = _chat("owned", created_at=day)
    child = _chat(
        "private",
        user="beta",
        source="subagent",
        parent_session_id="root",
        root_session_id="root",
    )
    ws = await host.add("alpha", [local, child])
    await host.add("beta", [_chat("root")])
    path = _session_note(ws, local, "decision", "Note saved")
    stamp = day.timestamp() + 60
    os.utime(path, (stamp, stamp))
    original = sources_catalog._snapshot
    reads = []

    def only_local(path, **kwargs):
        reads.append((path.parent.name, kwargs["parse"]))
        return original(path, **kwargs)

    monkeypatch.setattr(sources_catalog, "_snapshot", only_local)
    result = await sources.collect(
        host.manager,
        owner="default",
        memory_only=True,
    )
    assert [(i.path, i.line) for i in result.items] == [
        ("memory/2026-12-24/decision.md", 7),
    ]
    assert reads == [("alpha", True), ("alpha", False)]


async def test_custom_memory_and_disable_options(host, monkeypatch):
    profile = {
        "reme_light_memory_config": {
            "daily_dir": "notes",
            "digest_dir": "notes/digest",
        },
    }
    alpha = await host.add(
        "alpha",
        [_chat("chat", name="Needle")],
        running=profile,
    )
    beta = await host.add(
        "beta",
        running={
            "reme_light_memory_config": {"memory_search_enabled": False},
        },
    )
    gamma = await host.add("gamma", running={"memory_manager_backend": "none"})
    for ws in (alpha, beta, gamma):
        (ws.workspace_dir / "MEMORY.md").write_text(
            "Needle note",
            encoding="utf-8",
        )
    root = alpha.workspace_dir / "notes"
    (root / "digest").mkdir(parents=True)
    (root / "digest" / "one.md").write_text(
        "Header\nNeedle one",
        encoding="utf-8",
    )

    def unexpected(*_args, **_kwargs):
        pytest.fail("Pure memory queries must not read chat messages or tasks")

    monkeypatch.setattr(sources, "search_history", unexpected)
    monkeypatch.setattr(sources, "read_tasks", unexpected)
    monkeypatch.setattr(sources_catalog, "_snapshot", unexpected)
    monkeypatch.setattr(alpha.task_tracker, "list_active_tasks", unexpected)
    data = await sources.collect(
        host.manager,
        owner="default",
        query="Needle",
        memory_only=True,
    )
    assert not data.issues and not data.activities
    assert {(i.agent_id, i.path, i.line) for i in data.items} == {
        ("alpha", "MEMORY.md", 1),
        ("alpha", "notes/digest/one.md", 2),
    }
    off = await sources.collect(
        host.manager,
        owner="default",
        include_memory=False,
        memory_only=True,
    )
    assert not off.items


async def test_historical_memory_is_filtered_before_allocating_slots(
    host,
    monkeypatch,
):
    start = 1747008000.0
    end = start + 86400
    options = {"owner": "default", "window": (start, end), "limit": 1}
    chat = _chat("work")
    ws = await host.add("alpha", [chat])
    notes = ws.workspace_dir / "memory"
    notes.mkdir()
    for i, modified in enumerate((start - 1, start, end, end + 3)):
        path = notes / f"article-{i}.md"
        path.write_text(f"项目笔记 {i}", encoding="utf-8")
        os.utime(path, (modified, modified))
    monkeypatch.setattr(retrieval_memory, "_MAX_FILES", 1)
    memory = await sources.collect(host.manager, memory_only=True, **options)
    assert not memory.issues and not memory.limited
    assert [(n.path, n.updated_at) for n in memory.items] == [
        ("memory/article-1.md", start),
    ]


@pytest.mark.parametrize("memory_only", [True, False])
async def test_reme_note_rechecks_the_actual_workspace_after_lookup(
    host,
    monkeypatch,
    memory_only,
):
    chat = _chat("local")
    ws = await host.add("alpha", [chat])
    _session_note(ws, chat, "note", "Needle original")
    entered, release = threading.Event(), threading.Event()
    original = sources.search_memory

    def wait_for_reload(*args, **kwargs):
        result = original(*args, **kwargs)
        if result.items:
            entered.set()
            assert release.wait(5)
        return result

    monkeypatch.setattr(sources, "search_memory", wait_for_reload)
    pending = asyncio.create_task(
        sources.collect(
            host.manager,
            owner="default",
            query="Needle",
            memory_only=memory_only,
        ),
    )
    try:
        assert await asyncio.to_thread(entered.wait, 5)
        host.manager.agents["alpha"] = SimpleNamespace(**vars(ws))
    finally:
        release.set()
    result = await pending
    assert not result.items and not result.agents
    assert [i.code for i in result.issues] == ["AGENT_UNAVAILABLE"]


async def test_completion_markers_never_follow_a_rename_or_an_unchecked_row(
    host,
    monkeypatch,
):
    success = datetime(2025, 5, 12, tzinfo=timezone.utc)
    prior = datetime(2025, 5, 10, tzinfo=timezone.utc)
    rows = [
        _chat("success", last_finished_at=success, updated_at=prior),
        _chat("rename", last_finished_at=prior, updated_at=success),
        _chat("unchecked", last_finished_at=prior, updated_at=prior),
    ]
    await host.add("alpha", rows)
    monkeypatch.setattr(sources, "_CHAT_BUDGET", 2)
    data = await sources.collect(
        host.manager,
        owner="default",
        metadata_only=True,
    )
    assert data.limited
    assert [(i.chat_id, i.state, i.updated_at) for i in data.activities] == [
        ("success", "completed", success.timestamp()),
    ]


async def test_multi_term_query_scans_once_and_keeps_rare_terms(
    host,
    monkeypatch,
):
    chat = _chat("a")
    ws = await host.add("alpha", [chat])
    _turn(ws, chat, "rare unusual")
    _turn(ws, chat, "ｒａｒｅ", number=2)
    for i in range(3, 11):
        _turn(ws, chat, f"common {i}", number=i)
    reads = _opened_files(monkeypatch)
    result = await sources.collect(
        host.manager,
        owner="default",
        query="common rare unusual",
    )
    assert reads == [ws.transcript_store._store_path(chat.storage_id)]
    assert result.limited
    assert result.items[0].message_id == "msg-1"
    assert {item.message_id for item in result.items} == {
        "msg-1",
        "msg-2",
        "msg-5",
        "msg-6",
        "msg-7",
        "msg-8",
        "msg-9",
        "msg-10",
    }


async def test_slow_preview_keeps_receipt_and_other_experts(host, monkeypatch):
    chat = _chat("slow")
    ws = await host.add("alpha", [chat])
    _turn(ws, chat, "Never shown", status="failed")
    other = _chat("ready")
    beta = await host.add("beta", [other])
    _turn(beta, other, "Available")
    stopped = threading.Event()

    search = sources.search_history

    def stalled(catalog, *args, stop, **kwargs):
        if catalog.workspace is ws and stop.wait(4):
            stopped.set()
        return search(catalog, *args, stop=stop, **kwargs)

    monkeypatch.setattr(sources, "search_history", stalled)
    monkeypatch.setattr(sources, "_PREVIEW_TIMEOUT", 0.5)
    result = await asyncio.wait_for(
        sources.collect(host.manager, owner="default"),
        timeout=4,
    )
    assert await asyncio.to_thread(stopped.wait, 2)
    assert [(i.agent_id, i.code) for i in result.issues] == [
        ("alpha", "SOURCE_TIMEOUT"),
    ]
    assert {(i.agent_id, i.state) for i in result.activities} == {
        ("alpha", "failed"),
        ("beta", "completed"),
    }
    assert {item.agent_id: item.excerpt for item in result.items} == {
        "alpha": "",
        "beta": "Available",
    }


async def test_sparse_experts_lend_unused_capacity_to_long_history(host):
    busy = [_chat(f"chat-{n}") for n in range(128)]
    expert = await host.add("lab", busy)
    _turn(expert, busy[0], "Oldest needle")
    for n in range(16):
        await host.add(f"small-{n}", [_chat(f"small-chat-{n}")])
    result = await sources.collect(
        host.manager,
        owner="default",
        query="needle",
    )
    assert not result.limited and not result.issues
    assert [item.chat_id for item in result.items] == [busy[0].id]
    no_match = await sources.collect(
        host.manager,
        owner="default",
        query="different",
    )
    assert not no_match.limited and not no_match.items
    assert sources._budgets({"long": 1000, "short": 1, "empty": 0}) == {
        "empty": 0,
        "short": 1,
        "long": 319,
    }
    assert (
        sum(sources._budgets({str(n): 2 for n in range(500)}).values()) == 320
    )


async def test_projected_search_keeps_original_date_and_filters_before_crop(
    host,
):
    chat = _chat("chat", name="password=" + "XYZ" * 130)
    ws = await host.add("alpha", [chat])
    stamp = datetime(2025, 1, 1, tzinfo=timezone.utc)
    _turn(
        ws,
        chat,
        "password=" + "XYZ" * 130 + " useful needle",
        created_at=stamp.isoformat(),
    )
    before = ws.transcript_store.search_messages(
        session_id=chat.session_id,
        user_id=chat.user_id,
        channel=chat.channel,
        query="needle",
        limit=1,
    )
    assert set(before[0]) == {"role", "message_id", "excerpt"}
    assert "XYZ" in before[0]["excerpt"]
    data = await sources.collect(host.manager, owner="default", query="needle")
    (item,) = data.items
    assert item.updated_at == stamp.timestamp()
    assert "needle" in item.excerpt and "XYZ" not in str(item)
    overview = await sources.collect(host.manager, owner="default")
    assert overview.items[0].title and "XYZ" not in overview.model_dump_json()
    no_secret = await sources.collect(
        host.manager,
        owner="default",
        query="XYZ",
    )
    assert not no_secret.items


async def test_hardlinked_projection_cannot_supply_text_or_receipts(host):
    chat = _chat("a")
    ws = await host.add("alpha", [chat])
    _turn(ws, chat, "Private needle", status="failed")
    source = ws.transcript_store._store_path(chat.storage_id)
    source.with_name("alias.db").hardlink_to(source)
    for options in ({"query": "needle"}, {"metadata_only": True}):
        result = await sources.collect(
            host.manager,
            owner="default",
            **options,
        )
        assert not result.items and not result.activities
        assert [issue.code for issue in result.issues] == [
            "HISTORY_UNAVAILABLE",
        ]
        assert not ws.transcript_store._search_readers


@pytest.mark.parametrize("memory_only", [True, False])
async def test_reused_session_never_inherits_a_deleted_owners_note(
    host,
    tmp_path,
    memory_only,
):
    from qwenpaw.app.chats.api import _delete_chats
    from qwenpaw.app.chats.manager import ChatManager

    # The ReMe session hash omits both the channel and the owner. Native
    # deletion removes the transcript, but leaves the Markdown note in place.
    start = datetime(2024, 1, 1, tzinfo=timezone.utc)
    old = _chat(
        "previous",
        session_id="reused",
        user="other",
        channel="mail",
        created_at=start,
    )
    ws = await host.add("alpha", [old])
    manager = ChatManager(
        repo=ws.repo,
        shell_targets_dir=tmp_path / "shell-targets",
    )
    _turn(ws, old, "Needle old transcript")
    prior = _session_note(ws, old, "prior", "Needle old memory")
    then = start.timestamp() + 60
    os.utime(prior, (then, then))
    options = {
        "owner": "default",
        "query": "Needle",
        "memory_only": memory_only,
    }
    assert not (await sources.collect(host.manager, **options)).items
    assert await _delete_chats(ws, manager, [old.id])
    assert prior.exists()
    assert not (await sources.collect(host.manager, **options)).items

    current = await manager.get_or_create_chat(
        old.session_id,
        "default",
        "console",
    )
    assert current.id != old.id
    assert current.created_at.timestamp() > prior.stat().st_mtime
    _turn(ws, current, "Current transcript")
    _session_note(ws, current, "owned", "Needle current memory")
    data = await sources.collect(host.manager, **options)
    assert [item.excerpt for item in data.items] == ["Needle current memory"]


@pytest.mark.parametrize("memory_only", [True, False])
@pytest.mark.parametrize("direct", [False, True])
@pytest.mark.parametrize("marker", ["both", "config-only", "retired"])
async def test_nested_workspaces_never_supply_a_parent_memory(
    host,
    monkeypatch,
    memory_only,
    direct,
    marker,
):
    # A custom memory root can start *below* the nested expert's agent.json.
    # The normal recursive walk can also encounter another workspace.
    inner = "archive/private"
    daily = f"{inner}/memory" if direct else "archive"
    ws = await host.add(
        "alpha",
        running={"reme_light_memory_config": {"daily_dir": daily}},
    )
    (ws.workspace_dir / "MEMORY.md").write_text(
        "Needle parent note",
        encoding="utf-8",
    )
    hidden = ws.workspace_dir / inner
    (hidden / "memory").mkdir(parents=True)
    (hidden / "agent.json").write_text(
        json.dumps(
            {"id": "private", "name": "Hidden", "managed_by_app": "forms"},
        ),
        encoding="utf-8",
    )
    other = hidden / "memory" / "entry.md"
    other.write_text("Needle private note", encoding="utf-8")
    config = sources_catalog.get_config_path()
    root = json.loads(config.read_bytes())
    root["agents"]["profiles"]["private"] = {
        "id": "private",
        "workspace_dir": str(hidden),
        "enabled": False,
    }
    config.write_text(json.dumps(root), encoding="utf-8")
    if marker == "retired":
        # Unregistering a workspace does not remove its files.
        del root["agents"]["profiles"]["private"]
        config.write_text(json.dumps(root), encoding="utf-8")
    elif marker == "config-only":
        # A temporarily missing profile does not release the directory.
        (hidden / "agent.json").unlink()
    assert await sources.directory(host.manager) == {"alpha": "Alpha"}

    opened = []
    read = retrieval_memory.read_permitted

    def observe(path, *args, **kwargs):
        opened.append(path)
        return read(path, *args, **kwargs)

    monkeypatch.setattr(retrieval_memory, "read_permitted", observe)
    data = await sources.collect(
        host.manager,
        owner="default",
        agent_ids=["alpha"],
        excluded_agent_ids=frozenset({"private"}),
        query="Needle",
        memory_only=memory_only,
    )
    assert [item.excerpt for item in data.items] == ["Needle parent note"]
    assert opened
    assert other not in opened
    assert "private" not in data.model_dump_json()


@pytest.mark.parametrize("memory_only", [True, False])
async def test_memory_ownership_changed_after_read_is_not_returned(
    host,
    monkeypatch,
    memory_only,
):
    ws = await host.add("alpha")
    path = ws.workspace_dir / "MEMORY.md"
    path.write_text(
        "---\nuser_id: default\n---\nNeedle personal note\n",
        encoding="utf-8",
    )
    options = {"query": "Needle", "memory_only": memory_only}
    data = await sources.collect(host.manager, owner="default", **options)
    assert [item.excerpt for item in data.items] == ["Needle personal note"]
    search = sources.search_memory

    def transfer(*args, **kwargs):
        result = search(*args, **kwargs)
        if result.items:
            info = path.stat()
            path.write_bytes(path.read_bytes().replace(b"default", b"private"))
            os.utime(path, ns=(info.st_atime_ns, info.st_mtime_ns))
            assert path.stat().st_size == info.st_size
        return result

    with monkeypatch.context() as patch:
        patch.setattr(sources, "search_memory", transfer)
        reply = await sources.collect(host.manager, owner="default", **options)
    assert b"user_id: private" in path.read_bytes()
    assert not reply.items
    assert not (
        await sources.collect(host.manager, owner="default", **options)
    ).items
    owned = await sources.collect(host.manager, owner="private", **options)
    assert [item.excerpt for item in owned.items] == ["Needle personal note"]


@pytest.mark.parametrize("memory_only", [True, False])
@pytest.mark.parametrize("source", ["copied", "missing-created", "mtime"])
async def test_reme_session_notes_require_verified_incarnation_dates(
    host,
    memory_only,
    source,
):
    now = datetime.now(timezone.utc)
    older = now.replace(year=now.year - 2, month=1, day=1)
    owner = _chat("owner", created_at=now)
    valid = _chat("valid", created_at=now)
    ws = await host.add("alpha", [owner, valid])
    prior = _chat(
        "prior",
        user="foreign",
        channel="mail",
        session_id=owner.session_id,
        created_at=older if source == "copied" else now,
    )
    path = _session_note(ws, prior, "old", "Needle prior owner")
    if source == "copied":
        # A copy refreshes the file clock, not the original ReMe day.
        assert path.parent.name == older.date().isoformat()
        os.utime(path, None)
        assert path.stat().st_mtime >= owner.created_at.timestamp()
    elif source == "missing-created":
        # ChatSpec fills an absent creation date with now. Even a file that
        # appears newer cannot establish when this session really began.
        raw = json.loads(ws.repo.path.read_bytes())
        row = next(c for c in raw["chats"] if c["id"] == owner.id)
        del row["created_at"]
        ws.repo.path.write_text(json.dumps(raw), encoding="utf-8")
        future = now.timestamp() + 3600
        os.utime(path, (future, future))
    else:
        # Isolate the mtime check from the date-directory check.
        assert path.parent.name == owner.created_at.date().isoformat()
        early = now.timestamp() - 60
        os.utime(path, (early, early))
    _session_note(ws, valid, "current", "Needle valid")
    result = await sources.collect(
        host.manager,
        owner="default",
        query="Needle",
        memory_only=memory_only,
    )
    assert [i.excerpt for i in result.items] == ["Needle valid"]


@pytest.mark.parametrize("change", ["rename", "missing-updated-at"])
async def test_overview_preview_follows_the_latest_confirmed_turn(
    host,
    tmp_path,
    monkeypatch,
    change,
):
    from qwenpaw.app.chats.manager import ChatManager
    from qwenpaw.app.chats.models import ChatUpdate

    old_date = datetime(2024, 1, 1, tzinfo=timezone.utc)
    latest = datetime(2025, 1, 1, tzinfo=timezone.utc)
    old = _chat("older", created_at=old_date, updated_at=old_date)
    current = _chat("current", created_at=latest, updated_at=latest)
    ws = await host.add("alpha", [old, current])
    rows = [(old, old_date), (current, latest)]
    for number, (chat, stamp) in enumerate(rows):
        _turn(
            ws,
            chat,
            f"Answer in {chat.id}",
            number=number,
            created_at=stamp.isoformat(),
            finished_at=stamp.isoformat(),
        )

    async def first_preview():
        snapshot = await sources.collect(
            host.manager,
            owner="default",
            limit=1,
        )
        assert not snapshot.issues
        assert [(i.chat_id, i.updated_at) for i in snapshot.items] == [
            ("current", latest.timestamp()),
        ]
        item = snapshot.items[0]
        return item.excerpt, item.message_id, item.role

    expected = ("Answer in current", "msg-1", "assistant")
    assert await first_preview() == expected
    if change == "rename":
        manager = ChatManager(
            repo=ws.repo,
            shell_targets_dir=tmp_path / "shell-targets",
        )
        changed = await manager.patch_chat(old.id, ChatUpdate(name="Renamed"))
        assert changed.updated_at > latest
    else:
        # ChatSpec supplies the current time if this field is absent.
        raw = json.loads(ws.repo.path.read_bytes())
        row = next(c for c in raw["chats"] if c["id"] == old.id)
        del row["updated_at"]
        ws.repo.path.write_text(json.dumps(raw), encoding="utf-8")

    opened = _opened_files(monkeypatch)
    assert await first_preview() == expected
    # There is no need to preview both conversations to fix the ordering.
    assert opened.count(ws.transcript_store._store_path(old.storage_id)) <= 1
    assert len(opened) <= 3


async def test_direct_session_headers_open_once_except_for_matching_recheck(
    host,
    monkeypatch,
):
    chat = _chat("local")
    other = _chat("private", user="other")
    ws = await host.add("alpha", [chat, other])
    hit = _session_note(ws, chat, "hit", "Needle personal note")
    miss = _session_note(ws, chat, "miss", "Something else")
    hidden = _session_note(ws, other, "hidden", "Needle hidden note")
    inspected = []
    permitted = []
    read = retrieval_memory.read_permitted

    def observe(path, *args, **kwargs):
        inspected.append(path)
        note = read(path, *args, **kwargs)
        if note is not None:
            permitted.append(path)
        return note

    monkeypatch.setattr(retrieval_memory, "read_permitted", observe)
    result = await sources.collect(
        host.manager,
        owner="default",
        memory_only=True,
        query="Needle",
    )
    assert not result.issues and not result.limited
    assert [entry.excerpt for entry in result.items] == [
        "Needle personal note",
    ]
    assert inspected.count(hit) == 2
    assert inspected.count(miss) == inspected.count(hidden) == 1
    assert hidden not in permitted and permitted.count(miss) == 1
    assert permitted.count(hit) == 2


async def test_numeric_answers_require_the_actual_reply_and_matching_subject(
    host,
):
    chat = _chat("one", name="青山项目孔隙度为 52%")
    workspace = await host.add("alpha", [chat])
    _exchange(
        workspace,
        chat,
        1,
        "青山项目孔隙度是 31% 吗？",
        "白塔项目的孔隙度为 38%。",
    )
    _exchange(
        workspace,
        chat,
        2,
        "测量结果？",
        "青山项目已提交 6 组复测数据，孔隙度为 18%。",
    )
    _exchange(workspace, chat, 3, "青山项目孔隙度为 51%。", "暂未确认。")
    options = {"owner": "default", "numeric": True}
    data = await sources.collect(host.manager, query="青山孔隙度", **options)
    assert not data.issues and not data.limited
    (hit,) = data.items
    assert hit.message_id == "part-2-1" and hit.role == "assistant"
    assert "18%" in hit.excerpt
    absent = await sources.collect(host.manager, query="青山的温度", **options)
    assert not absent.items
