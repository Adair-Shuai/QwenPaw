# -*- coding: utf-8 -*-
# pylint: disable=protected-access
"""Standalone scheduled tasks must not depend on any channel or recipient."""

import asyncio
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock

import httpx
import pytest
from fastapi import FastAPI

from qwenpaw.app import inbox_store, inbox_trace_store
from qwenpaw.app.crons import api
from qwenpaw.app.crons.manager import CronManager
from qwenpaw.app.crons.repo.json_repo import JsonJobRepository
from qwenpaw.schemas import Message, MessageType, TextContent


@pytest.fixture(name="automation")
def _automation(tmp_path, monkeypatch):
    monkeypatch.setattr(inbox_store, "_INBOX_PATH", tmp_path / "inbox.json")
    monkeypatch.setattr(inbox_trace_store, "_TRACE_DIR", tmp_path / "traces")
    messages = [{"role": "assistant", "content": "old result"}]
    requests = []

    async def get_state(*_args, **_kwargs):
        return {"agent": {"state": {"context": messages}}}

    async def stream_query(request):
        requests.append(request)
        yield {"object": "message"}
        messages.append(
            {
                "role": "assistant",
                "content": [
                    {"type": "thinking", "text": "private"},
                    {"type": "text", "text": "Daily brief"},
                ],
            },
        )

    routing = Mock(side_effect=AssertionError("Unexpected channel delivery"))
    workspace = SimpleNamespace(
        session=SimpleNamespace(get_session_state_dict=get_state),
        stream_query=stream_query,
        _manager=SimpleNamespace(channel_delivery=routing),
    )
    repo = JsonJobRepository(tmp_path / "jobs.json")
    manager = CronManager(
        repo=repo,
        workspace=workspace,
        channel_manager=None,
        agent_id="writer",
    )
    app = FastAPI()
    app.include_router(api.router)
    app.dependency_overrides[api.get_cron_manager] = lambda: manager
    client = httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    )
    yield client, manager, repo, requests
    routing.assert_not_called()


def _job(**overrides):
    return {
        "name": "Briefing",
        "schedule": {"type": "cron", "cron": "0 9 * * *"},
        "dispatch": {"type": "local"},
        "task_type": "agent",
        "request": {"input": "Summarize my work"},
        **overrides,
    }


@pytest.mark.asyncio
async def test_local_agent_api_executes_without_channel(automation):
    client, manager, repo, requests = automation
    async with client:
        response = await client.post(
            "/cron/jobs",
            json=_job(
                request={
                    "input": "Summarize my work",
                    "user_id": "old user",
                    "session_id": "old session",
                },
                runtime={"share_session": True},
            ),
        )
        assert response.status_code == 200, response.text
        job = response.json()
        assert job["runtime"]["share_session"] is False
        assert job["runtime"]["tool_safety"] is True
        assert job["save_result_to_inbox"] is True
        assert job["request"]["user_id"] is None
        assert job["request"]["session_id"] is None
        path = "/cron/jobs/" + job["id"]
        assert (await client.post(path + "/run")).json() == {"started": True}
        await asyncio.gather(*manager.snapshot_active_tasks().values())
        history = (await client.get(path + "/history")).json()
        assert history[0]["status"] == "success"
        assert history[0]["result_preview"] == "Daily brief"
        assert history[0]["trigger"] == "manual"
        assert requests[0]["session_source"] == "cron"
        assert requests[0]["session_id"] != "old session"
        events = await inbox_store.list_events()
        assert len(events) == 1
        assert events[0]["body"] == "Daily brief"
        assert events[0]["agent_id"] == "writer"
        trace = await inbox_trace_store.get_trace(
            events[0]["payload"]["run_id"],
        )
        assert trace["meta"]["run_session_id"] == requests[0]["session_id"]
        assert trace["meta"]["dispatch_type"] == "local"

        other = (
            await client.post(
                "/cron/jobs",
                json=_job(save_result_to_inbox=False),
            )
        ).json()
        await manager._execute_once(await repo.get_job(other["id"]))
        assert requests[1]["session_id"] != requests[0]["session_id"]
        assert len(await inbox_store.list_events()) == 1


@pytest.mark.asyncio
async def test_local_reminder_uses_inbox_without_model(automation):
    client, manager, repo, requests = automation
    async with client:
        response = await client.post(
            "/cron/jobs",
            json=_job(task_type="text", text="Take a break", request=None),
        )
        assert response.status_code == 200, response.text
        job = await repo.get_job(response.json()["id"])
        assert job.save_result_to_inbox is True
        await manager._execute_once(job)
        assert not requests
        assert (await inbox_store.list_events())[0]["body"] == "Take a break"
        history = await repo.get_history(job.id)
        assert history[0].result_preview == "Take a break"
        assert history[0].trigger == "scheduled"


@pytest.mark.asyncio
async def test_local_dispatch_never_accepts_partial_channel(automation):
    client, _, _, _ = automation
    async with client:
        for invalid in (
            _job(dispatch={"type": "channel"}),
            _job(dispatch={"type": "local", "channel": "telegram"}),
            _job(dispatch={}),
            _job(request={"input": "   "}),
        ):
            response = await client.post("/cron/jobs", json=invalid)
            assert response.status_code == 422
        assert (await client.get("/cron/jobs")).json() == []


@pytest.mark.asyncio
async def test_once_reminder_fires_after_edit_and_resume(
    automation,
    monkeypatch,
):
    client, manager, _, requests = automation
    monkeypatch.setattr(
        "qwenpaw.app.crons.manager.get_heartbeat_config",
        lambda _: None,
    )
    await manager.start()
    try:
        async with client:
            # Start paused, edit the text, then let the real clock trigger it.
            job = _job(
                task_type="text",
                text="Old",
                request=None,
                enabled=False,
                schedule={
                    "type": "once",
                    "timezone": "UTC",
                    "run_at": (
                        datetime.now(timezone.utc) + timedelta(seconds=1)
                    ).isoformat(),
                },
            )
            created = await client.post("/cron/jobs", json=job)
            assert created.status_code == 200, created.text
            path = "/cron/jobs/" + created.json()["id"]
            assert (await client.get(path + "/state")).json()[
                "next_run_at"
            ] is None
            job.update(text="Join meeting", enabled=True)
            edited = await client.put(path, json=job)
            assert edited.status_code == 200, edited.text

            async def wait_for_result():
                while not await inbox_store.list_events():
                    await asyncio.sleep(0.05)

            await asyncio.wait_for(wait_for_result(), timeout=8)
            events = await inbox_store.list_events()
            assert [event["body"] for event in events] == ["Join meeting"]
            history = (await client.get(path + "/history")).json()
            assert len(history) == 1
            assert history[0]["trigger"] == "scheduled"
            assert not requests
    finally:
        await manager.stop()


@pytest.mark.asyncio
async def test_switching_channel_to_local_drops_old_recipient(
    automation,
    monkeypatch,
):
    client, manager, repo, _ = automation
    channels = SimpleNamespace(send_text=AsyncMock())
    monkeypatch.setattr(manager._executor, "_channel_manager", channels)
    monkeypatch.setattr(manager._workspace, "_manager", None)
    async with client:
        job = _job(
            task_type="text",
            text="Check calendar",
            request=None,
            dispatch={
                "type": "channel",
                "channel": "telegram",
                "target": {"user_id": "user", "session_id": "chat"},
            },
        )
        created = await client.post("/cron/jobs", json=job)
        job_id = created.json()["id"]
        await manager._execute_once(await repo.get_job(job_id))
        channels.send_text.assert_awaited_once_with(
            channel="telegram",
            user_id="user",
            session_id="chat",
            text="Check calendar",
            meta={},
        )
        assert not await inbox_store.list_events()
        job["dispatch"] = {"type": "local"}
        edited = await client.put("/cron/jobs/" + job_id, json=job)
        assert edited.status_code == 200, edited.text
        await manager._execute_once(await repo.get_job(job_id))
        channels.send_text.assert_awaited_once()
        assert (await inbox_store.list_events())[0]["body"] == "Check calendar"


@pytest.mark.asyncio
async def test_local_failure_is_reported_without_revealing_details(
    automation,
    monkeypatch,
):
    client, manager, repo, _ = automation

    async def fail(_):
        yield {"object": "message"}
        raise RuntimeError("private failure")

    monkeypatch.setattr(manager._workspace, "stream_query", fail)
    async with client:
        response = await client.post("/cron/jobs", json=_job())
        job = await repo.get_job(response.json()["id"])
        with pytest.raises(RuntimeError, match="private failure"):
            await manager._execute_once(job)
        record = (await repo.get_history(job.id))[0]
        assert record.status == "error"
        assert "private failure" in record.error
        assert record.result_preview is None
        (event,) = await inbox_store.list_events()
        assert event["source_id"] == job.id
        assert event["status"] == "error"
        assert "private failure" not in str(event)


@pytest.mark.asyncio
async def test_local_reply_survives_missing_transcript(
    automation,
    monkeypatch,
):
    client, manager, repo, _ = automation

    async def stream(_):
        for kind, text in [
            (MessageType.MESSAGE, "Final answer"),
            (MessageType.REASONING, "Private reasoning"),
            (MessageType.FUNCTION_CALL_OUTPUT, "Private tool output"),
        ]:
            yield Message(
                type=kind,
                role="assistant",
                content=[TextContent(text=text)],
            ).completed()

    monkeypatch.setattr(manager._workspace, "stream_query", stream)
    monkeypatch.setattr(manager._workspace, "session", None)
    async with client:
        response = await client.post("/cron/jobs", json=_job())
        job = await repo.get_job(response.json()["id"])
        await manager._execute_once(job)
        assert (await inbox_store.list_events())[0]["body"] == "Final answer"
        record = (await repo.get_history(job.id))[0]
        assert record.result_preview == "Final answer"
