# -*- coding: utf-8 -*-
"""Owner-scoped full-text search over the normal chat transcript."""

from concurrent.futures import (
    ThreadPoolExecutor,
    TimeoutError as FutureTimeout,
)
import threading
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest

from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient

from qwenpaw.app.chats.api import get_chat_manager, get_workspace, router
from qwenpaw.app.chats.api import get_directory_source
from qwenpaw.app.chats.api import MessageSearchRequest, search_chat_messages
from qwenpaw.app.chats.history_store import ConversationHistoryError
from qwenpaw.app.chats.models import ChatSpec
from qwenpaw.app.chats.manager import ChatManager
from qwenpaw.app.chats.repo import JsonChatRepository
from qwenpaw.app.chats.transcript import TranscriptStore
from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
from qwenpaw.app.chats.user_display_text import visible_user_text
from qwenpaw.app.task_tracker import TaskTracker
from qwenpaw.schemas import Message, Role, TextContent


def test_expert_search_and_navigation_use_original_but_keep_replay(tmp_path):
    store = TranscriptStore(tmp_path / "expert.sqlite")
    identity = {
        "session_id": "group",
        "user_id": "reader",
        "channel": "console",
    }
    original = "你们都是谁？\n用户原始请求：原文保留"
    envelope = (
        "用户要求你与指定 Agent 共同协作。你是当前任务的协调者和最终答复者。\n"
        f"总体任务：{original}\n指派顺序：\n1. @研究（agent_id: researcher）\n"
        f"   分工：{'内部调度' * 350}\n执行要求：\n"
        "- 必须使用 chat_with_agent 调用指定 agent_id，并结合你自己的分析共同完成任务。\n"
        "- 后续任务依赖前序结果时，调用后续 Agent 时必须传入必要的前序结果和总体任务背景。\n"
        "- 某个 Agent 失败时说明具体失败原因，并继续完成仍可执行的部分。\n"
        "- 所有指派完成后，由你汇总结果、核对衔接关系并向用户给出最终答复。\n"
        f"用户原始请求：{original}"
    )
    quoted = f"解释一下这个旧指派\n{envelope}"
    nested = envelope.replace(f"总体任务：{original}", f"总体任务：{quoted}")
    nested = nested.removesuffix(original) + quoted
    assert visible_user_text(nested) == quoted
    assert visible_user_text("用户原始请求：原文保留") == "用户原始请求：原文保留"
    store.start_turn(**identity, turn_id="turn")
    store.upsert_message(
        session_id="group",
        turn_id="turn",
        ordinal=0,
        message=Message(
            id="question",
            role=Role.USER,
            content=[TextContent(text="前言"), TextContent(text=envelope)],
        ),
    )
    store.finish_turn(session_id="group", turn_id="turn", status="completed")
    hidden = store.search_messages(**identity, query="内部调度", limit=5)
    assert hidden is not None and not hidden
    hits = store.search_messages(**identity, query="你们都是谁", limit=5)
    assert isinstance(hits, list) and len(hits) == 1
    hit = next(iter(hits or ()))
    assert hit["message_id"] == "question"
    assert hit["excerpt"] == f"前言\n{original}"
    (entry,) = store.get_user_message_page(**identity).items
    assert entry.preview == "前言 你们都是谁？ 用户原始请求：原文保留"
    assert (
        store.get_user_message_text(
            **identity,
            message_id="question",
        )
        == f"前言\n{envelope}"
    )


def test_scoped_batch_search_reads_older_text_and_excludes_other_surfaces(
    tmp_path,
):
    app = FastAPI()
    app.include_router(router)
    owners = {}
    for name in ("a", "b"):
        owners[name] = SimpleNamespace(
            agent_id=name,
            task_tracker=TaskTracker(),
            chat_manager=ChatManager(
                repo=JsonChatRepository(tmp_path / f"{name}.json"),
            ),
            transcript_store=TranscriptStore(tmp_path / f"{name}.sqlite"),
        )

    def workspace(request: Request):
        return owners[request.headers["X-Agent-Id"]]

    def manager(request: Request):
        return workspace(request).chat_manager

    app.dependency_overrides[get_chat_manager] = manager
    app.dependency_overrides[get_workspace] = workspace
    app.dependency_overrides[get_directory_source] = workspace
    with TestClient(app) as client:

        def topic(owner, session, **extra):
            response = client.post(
                "/chats",
                headers={"X-Agent-Id": owner},
                json={
                    "session_id": session,
                    "user_id": "reader",
                    "channel": "console",
                    **extra,
                },
            )
            assert response.status_code == 200, response.text
            return response.json()["id"]

        visible = topic("a", "durable")
        hidden = topic("a", "app", meta={"pawapp": {"app_id": "forms"}})
        legacy = topic("a", "old")
        foreign = topic("b", "other")
        store = owners["a"].transcript_store
        for n in range(102):
            turn = f"turn-{n}"
            store.start_turn(
                session_id="durable",
                user_id="reader",
                channel="console",
                turn_id=turn,
            )
            store.upsert_message(
                session_id="durable",
                turn_id=turn,
                ordinal=0,
                message=Message(
                    id=f"msg-{n}",
                    role=Role.ASSISTANT,
                    content=[
                        TextContent(
                            text=(
                                ("x" * 300 + "工作记录 Needle")
                                if n == 0
                                else "continue"
                            ),
                        ),
                    ],
                ),
            )
            store.finish_turn(
                session_id="durable",
                turn_id=turn,
                status="completed",
            )
        headers = {"X-Agent-Id": "a"}
        listed = client.get("/chats?include_app_owned=false", headers=headers)
        assert listed.headers["X-QwenPaw-Message-Search"] == "1"
        response = client.post(
            "/chats/search/messages",
            headers=headers,
            json={
                "query": "needle",
                "chat_ids": [hidden, foreign, visible, legacy, visible],
            },
        )
        assert response.status_code == 200, response.text
        data = response.json()
        assert data["failed"] == 0 and not data["limited"]
        assert data["fallback_ids"] == [legacy]
        (hit,) = data["hits"]
        assert hit["message_id"] == "msg-0" and hit["chat_id"] == visible
        assert hit["role"] == "assistant" and hit["excerpt"].endswith(
            "工作记录 Needle",
        )
        assert hit["excerpt"].startswith("…") and len(hit["excerpt"]) < 240
        identity = {
            "session_id": "durable",
            "user_id": "reader",
            "channel": "console",
        }
        store.start_turn(
            **identity,
            turn_id="replacement",
            replaces_turn_id="turn-0",
        )
        store.upsert_message(
            session_id="durable",
            turn_id="replacement",
            ordinal=0,
            message=Message(
                id="new-answer",
                role=Role.ASSISTANT,
                content=[
                    TextContent(text="first piece"),
                    TextContent(text="second piece"),
                ],
            ),
        )

        def matches(query):
            return client.post(
                "/chats/search/messages",
                headers=headers,
                json={"query": query, "chat_ids": [visible]},
            ).json()["hits"]

        assert matches("first piece") == []
        assert matches("needle")[0]["message_id"] == "msg-0"
        store.finish_turn(
            session_id="durable",
            turn_id="replacement",
            status="completed",
        )
        assert matches("needle") == []
        assert matches("piece\nsecond")[0]["message_id"] == "new-answer"
        denied = client.post(
            "/chats/search/messages",
            headers={"X-Agent-Id": "b"},
            json={
                "query": "needle",
                "chat_ids": [visible, legacy, hidden],
            },
        )
        assert denied.json() == {
            "hits": [],
            "fallback_ids": [],
            "scanned": 0,
            "failed": 0,
            "limited": False,
        }
    for item in owners.values():
        item.transcript_store.close()


@pytest.mark.asyncio
async def test_batch_message_search_reports_limits_failures_and_disconnects():
    topics = [
        ChatSpec(id=s, session_id=s, user_id="reader", channel="console")
        for s in ("broken", "many", "slow")
    ]
    manager = SimpleNamespace(list_chats=AsyncMock(return_value=topics))
    calls = []

    class History:
        def search_messages(self, *, session_id, stop, **_kwargs):
            calls.append(session_id)
            if session_id == "broken":
                raise ConversationHistoryError("unreadable")
            if session_id == "slow":
                assert stop.wait(timeout=3)
                return []
            return [
                {"message_id": f"m-{i}", "role": "user", "excerpt": "query"}
                for i in range(501)
            ]

    workspace = SimpleNamespace(history_store=History())
    body = MessageSearchRequest(query="query", chat_ids=["broken", "many"])
    request = SimpleNamespace(is_disconnected=AsyncMock(return_value=False))
    result = await search_chat_messages(body, request, manager, workspace)
    assert result["failed"] == 1 and result["limited"]
    assert result["scanned"] == 2
    assert len(result["hits"]) == 500
    assert result["fallback_ids"] == []
    request.is_disconnected.side_effect = [False, True]
    with pytest.raises(HTTPException) as exc:
        await search_chat_messages(
            MessageSearchRequest(query="query", chat_ids=["slow", "many"]),
            request,
            manager,
            workspace,
        )
    assert exc.value.status_code == 499
    assert calls == ["broken", "many", "slow"]


@pytest.mark.parametrize("operation", ["delete", "close"])
def test_catalog_search_lease_survives_concurrent_delete_or_close(
    tmp_path,
    monkeypatch,
    operation,
):
    catalog = TranscriptCatalog(tmp_path)
    identity = {"session_id": "s", "user_id": "reader", "channel": "console"}
    catalog.start_turn(**identity, turn_id="t")
    catalog.upsert_message(
        **identity,
        turn_id="t",
        ordinal=0,
        message=Message(
            id="m",
            role=Role.USER,
            content=[TextContent(text="needle")],
        ),
    )
    catalog.finish_turn(**identity, turn_id="t", status="completed")
    entered, release, changing = (
        threading.Event(),
        threading.Event(),
        threading.Event(),
    )
    original = TranscriptStore.search_projected_messages

    def read(*args, **kwargs):
        entered.set()
        assert release.wait(3)
        return original(*args, **kwargs)

    monkeypatch.setattr(
        TranscriptStore,
        "search_projected_messages",
        staticmethod(read),
    )

    def mutate():
        changing.set()
        if operation == "delete":
            return catalog.stage_session_deletion(**identity)
        return catalog.close()

    try:
        with ThreadPoolExecutor(max_workers=2) as workers:
            search = workers.submit(
                catalog.search_messages,
                **identity,
                query="needle",
                limit=2,
            )
            assert entered.wait(3)
            mutation = workers.submit(mutate)
            assert changing.wait(3)
            with pytest.raises(FutureTimeout):
                mutation.result(timeout=0.1)
            release.set()
            assert search.result(timeout=3)[0]["message_id"] == "m"
            result = mutation.result(timeout=3)
            if operation == "delete":
                assert result is not None
                assert (
                    catalog.search_messages(
                        **identity,
                        query="needle",
                        limit=2,
                    )
                    is None
                )
    finally:
        release.set()
        catalog.close()
