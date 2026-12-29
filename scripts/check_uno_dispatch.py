# -*- coding: utf-8 -*-
"""Exercise Uno against real Console tasks on a disposable b7 host.

Supply a loopback OpenAI-compatible model with a 16K context, streaming
and native tools. Set UNO_REVIEW_TEST_KEY only if required. The only
approval this script can grant is get_current_time for its first new chat.
"""

import argparse
import asyncio
from contextlib import contextmanager
import hashlib
import json
import logging
import os
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import time
from uuid import uuid4

from check_uno_board import _model_requests
from check_uno_plugin import _fresh_page
from check_uno_review import local_test_model
from uno_fixture import PROJECT, host

BASE = "/api/uno/dispatches"
AGENT = "default"
TOOL = "get_current_time"
INSTRUCTION = "请调用 get_current_time 工具一次获取当前时间，仅回复工具返回的日期和时间。"
HEADERS = {"X-Agent-Id": AGENT}


@contextmanager
def dispatch_model(stage, url, model_id, key):
    """Allow for the b7 system prompt, tool schemas and CPU prefill time."""
    from qwenpaw.providers.provider_manager import ProviderManager

    with local_test_model(stage, url, model_id, key):
        manager = ProviderManager.get_instance()
        provider = manager.custom_providers[manager.active_model.provider_id]
        (model,) = provider.models
        assert model.id == model_id
        model.max_input_length = 16384
        timeout = "QWENPAW_LLM_STREAM_FIRST_CONTENT_TIMEOUT"
        os.environ[timeout] = "350"
        try:
            yield
        finally:
            os.environ.pop(timeout, None)


async def _configure(stage, *, concurrency=None):
    """Narrow the disposable expert's actual tool set before submission."""
    from qwenpaw.agents.skill_system.workspace_service import SkillService
    from qwenpaw.app._app import app
    from qwenpaw.config.config import (
        ToolsConfig,
        load_agent_config,
        save_agent_config,
    )
    from qwenpaw.constant import WORKING_DIR

    workspace = stage / "work" / "workspaces" / AGENT
    profile = load_agent_config(AGENT)
    if (
        WORKING_DIR.resolve() != (stage / "work").resolve()
        or Path(profile.workspace_dir).resolve() != workspace.resolve()
    ):
        raise RuntimeError("Expected a disposable agent workspace")
    # The clock needs no skills. Omit the synthetic workspace's default skill
    # catalogue so a small CPU model spends its context on the actual task.
    skills = SkillService(workspace)
    for skill in skills.list_available_skills():
        skills.disable_skill(skill.name)
    profile.tools = profile.tools or ToolsConfig()
    assert TOOL in profile.tools.builtin_tools
    for name, tool in profile.tools.builtin_tools.items():
        tool.enabled = name == TOOL
    profile.approval_level = "STRICT"
    if concurrency is not None:
        profile.running.llm_max_concurrent = concurrency
    profile.running.reme_light_memory_config.memory_search_enabled = False
    # A single-turn clock check needs no scroll history or recall headlines.
    profile.running.light_context_config.strategy = "native"
    profile.system_prompt_files = ["MISSION.md"]
    (workspace / "MISSION.md").write_text(
        "Use get_current_time once when asked for the current time. "
        "Then directly answer with the result.",
        encoding="utf-8",
    )
    save_agent_config(AGENT, profile)
    loaded = await app.state.multi_agent_manager.reload_agent(AGENT)
    assert loaded


async def _get(api, path, **kwargs):
    response = await api.get(path, headers=HEADERS, **kwargs)
    response.raise_for_status()
    return response.json()


async def _submit(api, body):
    # The selected Console agent must not change the expert the user chose.
    response = await api.post(
        BASE,
        json=body,
        headers={"X-Agent-Id": "reviewer"},
    )
    response.raise_for_status()
    item = response.json()
    assert item["id"] == body["request_id"]
    assert item["agent_id"] == body["agent_id"]
    assert item["task_id"] and item["chat_id"], item.get("code")
    return item


async def _receipt(row):
    from qwenpaw.app import task_store

    task = await task_store.get_task(row["task_id"])
    assert task and task["client_request_id"] == row["id"]
    assert task["target_chat_id"] == row["chat_id"]
    assert task["target_agent_id"] == task["caller_agent_id"] == AGENT
    assert task["caller_user_id"] == "default"
    assert task["caller_channel"] == "uno"
    session = task["caller_session_id"]
    assert session and session == task["target_session_id"]
    assert session != "console-default"
    return task


async def _approve_clock(api, session, approvals):
    pending = await _get(
        api,
        "/api/approval/list",
        params={"session_id": session},
    )
    for item in pending["pending_approvals"]:
        if (
            item["tool_name"] != TOOL
            or item["session_id"] != session
            or item["root_session_id"] != session
            or item["agent_id"] != AGENT
            or approvals
        ):
            raise RuntimeError("Unexpected request for tool approval")
        response = await api.post(
            "/api/approval/approve",
            headers=HEADERS,
            json={
                "session_id": session,
                "request_id": item["request_id"],
                "scope": "exact",
            },
        )
        response.raise_for_status()
        assert response.json()["success"]
        approvals.append(item["tool_name"])
        print("APPROVED", TOOL, flush=True)


async def _monitor(api, row, task, result, calls):
    started = time.perf_counter()
    timeline = result["timeline"] = []
    approvals = result["approvals"] = []
    async with asyncio.timeout(450):
        while True:
            listing = await _get(api, BASE)
            assert listing["scope_revision"] == row["scope_revision"]
            (current,) = listing["dispatches"]
            for field in ("id", "task_id", "agent_id", "chat_id"):
                assert current[field] == row[field]
            status = current["status"]
            if not timeline or timeline[-1]["status"] != status:
                event = {
                    "status": status,
                    "seconds": round(time.perf_counter() - started, 2),
                    "model_calls": len(calls),
                }
                timeline.append(event)
                print("DISPATCH", event, flush=True)
            if status != "running":
                return current
            await _approve_clock(api, task["caller_session_id"], approvals)
            await asyncio.sleep(1)


async def _open_chat(address, headers, args, row):
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        path = f'/chat/{row["chat_id"]}?agent={AGENT}'
        await page.goto(address + path, wait_until="commit")
        history = page.locator(
            ".qwenpaw-bubble-list,[data-history-message-window]",
        )
        try:
            for text in (INSTRUCTION, row["output"]):
                visible = history.get_by_text(text, exact=True).filter(
                    visible=True,
                )
                await visible.first.wait_for(timeout=30000)
            assert not errors, errors
            await capture("dispatch-chat")
        except Exception:
            await capture("dispatch-chat-error")
            raise
        return path


async def _verify(api, before, row):
    from qwenpaw.app import task_store

    task = await _receipt(row)
    assert task["state"] == row["status"] == "completed", row.get("code")
    assert row["output"].strip() and not task["result"].get("error")
    assert task["notified_at"]
    tasks, cursor = await task_store.list_tasks()
    assert not cursor and [t["task_id"] for t in tasks] == [row["task_id"]]
    directory = await _get(api, "/api/chats")
    new = [c for c in directory if c["id"] not in before]
    assert [c["id"] for c in new] == [row["chat_id"]]
    assert new[0]["session_id"] == task["target_session_id"]
    assert new[0]["channel"] == "console"
    page = await _get(api, f'/api/chats/{row["chat_id"]}/messages')
    messages = page["messages"]
    assert not page["has_more"] and "unrelated-owner" not in str(messages)
    assert "<task-notification>" not in str(messages)
    users = [m for m in messages if m["role"] == "user"]
    assert len(users) == 1 and users[0]["content"][0]["text"] == INSTRUCTION
    assert any(
        m["role"] == "assistant"
        and row["output"] in [p.get("text") for p in m["content"]]
        for m in messages
    )
    return _check_clock(task["result"]["output"], messages, row)


def _check_clock(output, messages, row):
    """Match the real tool result across the task, transcript and reply."""
    assert row["tools"] == [TOOL]
    clock = []
    for source in (output, messages):
        items = [
            part["data"]
            for item in source
            if item["type"] in ("plugin_call", "plugin_call_output")
            for part in item["content"]
            if part["type"] == "data"
        ]
        call, reply = items
        assert call["name"] == reply["name"] == TOOL
        assert call["call_id"] and call["call_id"] == reply["call_id"]
        assert reply["state"] == "success"
        clock.append(reply)
    assert clock[0] == clock[1]
    stamp = re.search(
        r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}",
        clock[0]["output"],
    )
    assert stamp and stamp.group(0) in row["output"]
    return clock[0]


async def _cancel_second(api, body, completed):
    """Cancel only the new task and re-read both the host and Uno."""
    second = await _submit(api, {**body, "request_id": uuid4().hex})
    assert second["status"] == "running"
    assert second["task_id"] != completed["task_id"]
    assert second["chat_id"] != completed["chat_id"]
    command = {
        "confirmed": True,
        "scope_revision": second["scope_revision"],
        "task_id": second["task_id"],
    }
    target = f'{BASE}/{second["id"]}/cancel'
    mismatch = await api.post(
        target,
        json={**command, "task_id": completed["task_id"]},
    )
    assert mismatch.status_code == 409
    response = await api.post(target, json=command)
    response.raise_for_status()
    async with asyncio.timeout(20):
        while True:
            rows = (await _get(api, BASE))["dispatches"]
            assert len(rows) == 2 and completed in rows
            current = next(r for r in rows if r["id"] == second["id"])
            if current["status"] != "running":
                break
            await asyncio.sleep(0.5)
    task = await _receipt(current)
    assert task["state"] == current["status"] == "cancelled"
    assert (await _receipt(completed))["state"] == "completed"
    return current


async def exercise(api, address, headers, args, calls):
    overview = await _get(api, "/api/uno/overview")
    assert overview["dispatch_enabled"] is True
    body = {
        "request_id": uuid4().hex,
        "agent_id": AGENT,
        "instruction": INSTRUCTION,
        "scope_revision": overview["scope_revision"],
        "confirmed": True,
    }
    result = {
        "sha256": hashlib.sha256(args.archive.read_bytes()).hexdigest(),
        "model": args.model_id,
    }
    before = {c["id"] for c in await _get(api, "/api/chats")}
    assert "demo-default" in before
    rejected = await api.post(BASE, json={**body, "confirmed": False})
    assert rejected.status_code == 422
    assert not (await _get(api, BASE))["dispatches"]
    first = await _submit(api, body)
    task = await _receipt(first)
    replay = await _submit(api, body)
    assert replay["task_id"] == first["task_id"]
    assert replay["chat_id"] == first["chat_id"]
    conflict = await api.post(BASE, json={**body, "instruction": "changed"})
    assert conflict.status_code == 409
    record = await _monitor(api, first, task, result, calls)
    result["dispatch"] = record
    result["model_calls"] = len(calls)
    args.report.write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    assert calls
    repeated = await _submit(api, body)
    assert repeated == record
    result["clock"] = await _verify(api, before, record)
    result["chat_url"] = await _open_chat(address, headers, args, record)
    # Re-read after the host's background notification sweep. A self-wake
    # would add both a second user turn and an unsolicited extra model call.
    assert await _verify(api, before, record) == result["clock"]
    assert len(calls) == 2
    result["first_request"] = {"host_tasks": 1, "new_chats": 1}
    result["second_request"] = await _cancel_second(api, body, record)
    return result


async def launch(stage, args, key):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, address, headers):
        await _configure(stage)
        with dispatch_model(stage, args.model_url, args.model_id, key):
            with _model_requests() as calls:
                return await exercise(api, address, headers, args, calls)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--model-id", required=True)
    parser.add_argument("--model-url", required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--channel")
    parser.set_defaults(engine="chromium", preview=False)
    key = os.environ.pop("UNO_REVIEW_TEST_KEY", "")
    options = parser.parse_args()
    options.archive = options.archive.resolve(strict=True)
    options.dist = options.dist.resolve(strict=True)
    options.report = options.report.resolve()
    options.report.parent.mkdir(exist_ok=True, parents=True)
    if options.screens:
        options.screens = options.screens.resolve()
        options.screens.mkdir(exist_ok=True, parents=True)
    previous = Path.cwd()
    with TemporaryDirectory(
        prefix="uno-dispatch-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            outcome = asyncio.run(launch(Path(tmp).resolve(), options, key))
        finally:
            logging.shutdown()
            os.chdir(previous)
    options.report.write_text(
        json.dumps(outcome, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("UNO_REAL_DISPATCH_PASS", flush=True)


if __name__ == "__main__":
    main()
