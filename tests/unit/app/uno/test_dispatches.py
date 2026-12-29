# -*- coding: utf-8 -*-
"""Mounted Uno routes against a disposable queue and chat repository."""

import asyncio
from datetime import datetime, timezone
from uuid import uuid4

import pytest

from plugins.bundle.uno.bridge import dispatch
from plugins.bundle.uno.core.watch_loop import WatchMonitor
from qwenpaw.app.chats.models import ChatSpec


@pytest.fixture(name="queue")
async def _queue(console, monkeypatch):
    from qwenpaw.app.routers import console as router

    console.app.state.uno_watch_monitor = WatchMonitor()
    seen = []
    tasks = {}
    repo = console.workspaces["lab"].repo

    async def submit(payload, request):
        seen.append(payload)
        assert request.state.agent_id == "lab"
        assert payload["caller_channel"] == "uno"
        assert payload["channel"] == "console"
        assert "x-session-project-dir" not in request.headers
        assert "x-agent-id" not in request.headers
        session = payload["session_id"]
        chat = ChatSpec(
            id="c-" + uuid4().hex,
            session_id=session,
            user_id="default",
            channel="console",
        )
        data = await repo.load()
        data.chats.append(chat)
        await repo.save(data)
        task_id = "task-" + uuid4().hex[:12]
        tasks[task_id] = {
            **{
                key: value
                for key, value in payload.items()
                if key.startswith("caller_")
            },
            "client_request_id": payload["client_request_id"],
            "task_id": task_id,
            "target_agent_id": "lab",
            "target_session_id": session,
            "target_chat_id": chat.id,
            "state": "running",
        }
        return {"task_id": task_id}

    async def cancel(task_id, caller_session_id, cascade):
        assert tasks[task_id]["caller_session_id"] == caller_session_id
        assert cascade == "request_cancel"
        tasks[task_id]["state"] = "cancelled"

    async def lookup(ids):
        return {key: tasks[key] for key in ids if key in tasks}

    async def recover(row):
        return next(
            (
                t
                for t in tasks.values()
                if t["caller_session_id"] == row.session
            ),
            None,
        )

    monkeypatch.setattr(router, "post_console_chat_task", submit)
    monkeypatch.setattr(
        router,
        "cancel_console_chat_task",
        cancel,
        raising=False,
    )
    monkeypatch.setattr(dispatch, "supported", lambda: True)
    monkeypatch.setattr(dispatch, "lookup", lookup)
    monkeypatch.setattr(dispatch, "recover", recover)
    revision = (await console.api.get("overview")).json()["scope_revision"]
    body = {
        "request_id": uuid4().hex,
        "agent_id": "lab",
        "instruction": "查阅说明",
        "scope_revision": revision,
        "confirmed": True,
    }
    return body, seen, tasks


async def test_dispatch_requires_host_support_consent_and_current_scope(
    console,
    queue,
    monkeypatch,
):
    api = console.api
    body, seen, _ = queue
    for patch, code in [
        ({"confirmed": False}, 422),
        ({"confirmed": "true"}, 422),
        ({"scope_revision": "stale"}, 409),
        ({"agent_id": "stranger"}, 409),
        ({"approval_level": "NEVER"}, 422),
    ]:
        assert (
            await api.post("dispatches", json={**body, **patch})
        ).status_code == code
    monkeypatch.setattr(dispatch, "supported", lambda: False)
    assert not (await api.get("overview")).json()["dispatch_enabled"]
    assert (await api.post("dispatches", json=body)).status_code == 409
    assert not seen


async def test_dispatch_reserves_once_and_cancels_only_verified_session(
    console,
    queue,
):
    body, seen, tasks = queue
    api = console.api
    headers = {"X-Agent-Id": "qa", "X-Session-Project-Dir": "outside"}
    replies = await asyncio.gather(
        *(
            api.post("dispatches", json=body, headers=headers)
            for _ in range(2)
        ),
    )
    assert len(seen) == 1
    assert all(r.status_code == 200 for r in replies), [
        r.text for r in replies
    ]
    assert seen[0]["request_context"] == {"approval_level": "STRICT"}
    assert seen[0]["input"][0]["content"] == [{"type": "text", "text": "查阅说明"}]
    listing = (await api.get("dispatches")).json()
    (row,) = listing["dispatches"]
    assert row["status"] == "running" and row["chat_id"]
    assert (
        await api.post("dispatches", json={**body, "instruction": "different"})
    ).status_code == 409
    path = f"dispatches/{row['id']}/cancel"
    command = {
        "scope_revision": listing["scope_revision"],
        "task_id": row["task_id"],
        "confirmed": True,
    }
    assert (
        await api.post(path, json={**command, "task_id": "wrong"})
    ).status_code == 409
    assert tasks[row["task_id"]]["state"] == "running"
    for _ in range(2):
        assert (await api.post(path, json=command)).json()[
            "status"
        ] == "cancelled"
    assert len(seen) == 1


async def test_dispatch_dropped_reply_recovers_only_the_original_chat(
    console,
    queue,
    monkeypatch,
):
    body, seen, tasks = queue
    submit = dispatch.submit

    async def lost(*args):
        await submit(*args)
        raise OSError("lost reply")

    monkeypatch.setattr(dispatch, "submit", lost)
    api = console.api
    response = await api.post("dispatches", json=body)
    row = response.json()
    assert row["status"] == "running", row
    assert (await api.post("dispatches", json=body)).json() == row
    assert len(seen) == 1
    task = tasks[row["task_id"]]
    task.update(
        state="completed",
        result={
            "output": [
                {
                    "type": "plugin_call",
                    "name": "assistant",
                    "content": [
                        {
                            "type": "data",
                            "data": {
                                "call_id": "x",
                                "name": "get_current_time",
                                "arguments": "hidden",
                            },
                        },
                    ],
                },
                {
                    "role": "assistant",
                    "type": "message",
                    "content": [{"type": "text", "text": "verified reply"}],
                },
            ],
        },
    )
    verified = (await api.get("dispatches")).json()["dispatches"][0]
    assert verified["output"] == "verified reply" and verified["tools"] == [
        "get_current_time",
    ]
    for key in [
        "caller_user_id",
        "caller_agent_id",
        "caller_session_id",
        "target_session_id",
        "target_chat_id",
        "target_agent_id",
        "client_request_id",
        "caller_channel",
    ]:
        prior = task[key]
        task[key] = "stranger"
        unknown = (await api.get("dispatches")).json()["dispatches"][0]
        assert (
            not unknown["output"]
            and not unknown["chat_id"]
            and not unknown["tools"]
        )
        task[key] = prior
    console.profiles["lab"].enabled = False
    assert (await api.get("dispatches")).json()["dispatches"] == []


async def test_dispatch_empty_output_and_model_timeout_are_not_deliveries(
    console,
    queue,
):
    body, _, tasks = queue
    api = console.api
    row = (await api.post("dispatches", json=body)).json()
    task = tasks[row["task_id"]]
    task.update(state="completed", result={"output": []})
    for failure, reason in [
        (None, "UNO_DISPATCH_NO_OUTPUT"),
        ("MODEL_TIMEOUT", "UNO_DISPATCH_TIMEOUT"),
        ("MODEL_EXECUTION_ERROR", "UNO_DISPATCH_FAILED"),
    ]:
        task["result"]["error"] = (
            {"code": failure, "message": "private provider"}
            if failure
            else None
        )
        data = (await api.get("dispatches")).json()["dispatches"][0]
        assert data["code"] == reason and not data["output"]
        assert data["status"] == ("failed" if failure else "unavailable")
        assert "private provider" not in str(data)


async def test_dispatch_hides_archived_source_chat(console, queue):
    body, _, tasks = queue
    row = (await console.api.post("dispatches", json=body)).json()
    assert tasks[row["task_id"]]["target_chat_id"] == row["chat_id"]
    repo = console.workspaces["lab"].repo
    data = await repo.load()
    item = next(c for c in data.chats if c.id == row["chat_id"])
    item.archived_at = datetime.now(timezone.utc)
    await repo.save(data)
    current = (await console.api.get("dispatches")).json()["dispatches"][0]
    assert current["status"] == "unavailable"
    assert current["chat_id"] == current["output"] == ""
