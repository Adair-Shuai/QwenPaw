# -*- coding: utf-8 -*-
"""Check a packaged Uno plan, real host tool and downstream handoff in Chrome.

By default a local protocol fixture supplies model decisions and echoes only
timestamps present in its inputs. The host, tool, sessions, DAG, approvals,
storage, UI and exports are real. Pass --model-url and --model-id for a real
loopback model instead. This mode uses the local planner only.
"""

import argparse
import asyncio
from contextlib import asynccontextmanager
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import secrets
import socket
from tempfile import TemporaryDirectory
import time
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.async_api import expect

from check_uno_board import _button, _model_requests
from check_uno_dispatch import (
    BASE as DISPATCHES,
    TOOL,
    _approve_clock,
    _check_clock,
    _configure,
    _get,
    _receipt,
    dispatch_model,
)
from check_uno_plugin import _fresh_page
from uno_fixture import PROJECT, host

BASE = "/api/uno/missions"
MODEL = "uno-qa-plan-protocol-fixture"
INSTRUCTIONS = (
    "调用 get_current_time 工具并仅报告返回的日期和时间",
    "综合结果并保留日期和时间",
    "验收结果并保留日期和时间",
)
GOAL = (
    f"请让@地质建模 专家执行：{INSTRUCTIONS[0]}，"
    f"然后让@数据复核 {INSTRUCTIONS[1]}，最后让@数据复核 {INSTRUCTIONS[2]}"
)
EXPECTED = [
    ("dispatch", "default", []),
    ("synthesize", "reviewer", [1]),
    ("check", "reviewer", [2]),
]
STAMP = re.compile(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}")


def _packet(messages):
    content = messages[-1]["content"]
    if isinstance(content, list):
        content = "".join(p["text"] for p in content if p["type"] == "text")
    return json.loads(content)


def _proposal(packet):
    assert packet["goal"] == GOAL
    roster = {item["name"]: item["expert"] for item in packet["experts"]}
    return json.dumps(
        {
            "steps": [
                {
                    "expert": roster["地质建模" if i == 0 else "数据复核"],
                    "kind": kind,
                    "instruction": INSTRUCTIONS[i],
                    "depends_on": links,
                }
                for i, (kind, _, links) in enumerate(EXPECTED)
            ],
        },
        ensure_ascii=False,
    )


class ClockProtocol:
    """Derive the answer from the host's returned tool message only."""

    def __init__(self):
        self.events = []
        self.call_id = "call_" + uuid4().hex[:12]
        self.stamp = None

    def reply(self, data):
        messages = data["messages"]
        assert "unrelated-owner" not in str(messages)
        results = [m for m in messages if m["role"] == "tool"]
        if results:
            (reply,) = results
            assert reply["tool_call_id"] == self.call_id
            self.stamp = STAMP.search(str(reply["content"])).group()
            self.events.append("clock_result")
            return {"content": self.stamp}
        if data.get("tools"):
            assert any(t["function"]["name"] == TOOL for t in data["tools"])
            assert TOOL in str(messages[-1])
            self.events.append("request_clock")
            return {
                "tool_calls": [
                    {
                        "index": 0,
                        "id": self.call_id,
                        "type": "function",
                        "function": {"name": TOOL, "arguments": "{}"},
                    },
                ],
            }
        packet = _packet(messages)
        if "goal" in packet:
            self.events.append("smart_preview")
            return {"content": _proposal(packet)}
        (source,) = packet["inputs"]
        slot = source["step"]
        assert packet["expert"]["name"] == "数据复核"
        assert INSTRUCTIONS[slot] in packet["instruction"]
        stamp = STAMP.search(source["draft"]).group()
        assert stamp == self.stamp
        self.events.append(EXPECTED[slot][0])
        label = "综合记录" if slot == 1 else "复核记录"
        return {"content": f"{label}时间为 {stamp}。"}


@asynccontextmanager
async def protocol_server(protocol, key):
    import uvicorn
    from fastapi import FastAPI, Header, HTTPException
    from fastapi.responses import StreamingResponse

    app = FastAPI()

    @app.post("/v1/chat/completions")
    async def completion(data: dict, authorization: str = Header()):
        if not secrets.compare_digest(authorization, "Bearer " + key):
            raise HTTPException(403)
        assert data["model"] == MODEL and data["stream"]
        chunk = {"role": "assistant", **protocol.reply(data)}
        finish = "tool_calls" if "tool_calls" in chunk else "stop"
        identifier = "chatcmpl-" + uuid4().hex

        async def response():
            await asyncio.sleep(0.35)
            for delta, end in ((chunk, None), ({}, finish)):
                frame = {
                    "id": identifier,
                    "model": MODEL,
                    "created": int(time.time()),
                    "object": "chat.completion.chunk",
                    "choices": [
                        {"index": 0, "delta": delta, "finish_reason": end},
                    ],
                }
                yield "data: " + json.dumps(frame) + "\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(response(), media_type="text/event-stream")

    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        listener.listen()
        port = listener.getsockname()[1]
        server = uvicorn.Server(
            uvicorn.Config(
                app,
                host="127.0.0.1",
                port=port,
                proxy_headers=False,
                lifespan="off",
                access_log=False,
                log_level="warning",
            ),
        )
        task = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            async with asyncio.timeout(10):
                while not server.started:
                    if task.done():
                        await task
                        raise RuntimeError("Protocol fixture failed to start")
                    await asyncio.sleep(0.1)
            yield f"http://127.0.0.1:{port}/v1"
        finally:
            server.should_exit = True
            await asyncio.wait_for(task, timeout=30)


async def _post(page, path, button):
    async with page.expect_response(
        lambda r: urlsplit(r.url).path == path and r.request.method == "POST",
        timeout=30000,
    ) as event:
        await _button(page, button).click()
    response = await event.value
    assert response.ok, (path, response.status)
    return response.request.post_data_json, await response.json()


def _graph(steps):
    assert [
        (s["kind"], s["agent_id"], s["depends_on"]) for s in steps
    ] == EXPECTED


async def _preview(page, capture, calls, peer):
    await _button(page, "安排任务").click()
    await page.get_by_role("textbox", name="任务目标").fill(GOAL)
    request, plan = await _post(page, BASE + "/plan", "本地拆分")
    assert not request.get("smart") and not calls
    _graph(plan["steps"])
    if peer:
        request, plan = await _post(page, BASE + "/plan", "智能规划")
        assert request["smart"] and peer.events == ["smart_preview"]
        _graph(plan["steps"])
        assert [s["instruction"] for s in plan["steps"]] == list(INSTRUCTIONS)
    assert len(calls) == int(bool(peer))
    for slot, (kind, expert, links) in enumerate(EXPECTED, 1):
        prefix = f"步骤 {slot} "
        for label, value in (("类型", kind), ("专家", expert)):
            field = page.get_by_label(prefix + label, exact=True)
            await expect(field).to_have_value(value)
        for dep in links:
            field = page.get_by_label(prefix + f"依赖步骤 {dep}", exact=True)
            await expect(field).to_be_checked()
    await capture("tool-plan")
    return plan


async def _authorize(page, capture):
    run = _button(page, "确认并执行")
    tool = page.get_by_role("checkbox", name="允许专家执行以上工具指令")
    share = page.get_by_role("checkbox", name="允许跨专家传递所选结果")
    await expect(run).to_be_disabled()
    await expect(share).not_to_be_checked()
    await tool.check()
    await expect(run).to_be_disabled()
    await share.check()
    await expect(run).to_be_enabled()
    field = page.get_by_label("步骤 1 指令", exact=True)
    original = await field.input_value()
    await field.fill(original + "。")
    await expect(tool).not_to_be_checked()
    await expect(run).to_be_disabled()
    await field.fill(original)
    await expect(run).to_be_disabled()
    await tool.check()
    await share.check()
    await expect(run).to_be_enabled()
    await capture("tool-authorized")


def _confirmation(plan):
    first = plan["steps"][0]
    return {
        "slot": 1,
        "agent_id": first["agent_id"],
        "instruction": first["instruction"],
    }


async def _reject_unapproved(api, plan):
    from qwenpaw.app import task_store

    body = {
        "request_id": uuid4().hex,
        "language": "zh",
        "goal": GOAL,
        "steps": plan["steps"],
        "scope_revision": plan["scope_revision"],
    }
    for extra in ({}, {"agent_id": "reviewer"}, {"instruction": "改写"}):
        if extra:
            body["dispatch_confirmations"] = [{**_confirmation(plan), **extra}]
        response = await api.post(BASE, json=body)
        assert response.status_code == 422
        assert "UNO_MISSION_DISPATCH_CONFIRM" in response.text
    assert not (await task_store.list_tasks())[0]
    assert not (await _get(api, BASE))["missions"]


async def _monitor(api, job, report):
    from qwenpaw.app import task_store

    start = time.perf_counter()
    approvals = report["approvals"] = []
    timeline = report["timeline"] = []
    async with asyncio.timeout(570):
        while True:
            receipt = await _get(api, BASE + "/" + job)
            statuses = [s["status"] for s in receipt["steps"]]
            if not timeline or timeline[-1]["steps"] != statuses:
                event = {
                    "steps": statuses,
                    "seconds": round(time.perf_counter() - start, 2),
                }
                timeline.append(event)
                print("TOOL_PLAN", event, flush=True)
            if receipt["status"] not in ("queued", "running"):
                return receipt
            tasks, _ = await task_store.list_tasks()
            if tasks and tasks[0]["state"] == "running":
                (task,) = tasks
                await _approve_clock(api, task["target_session_id"], approvals)
            await asyncio.sleep(0.6)


async def _verify(api, receipt):
    from qwenpaw.app import task_store

    assert receipt["status"] == "completed", [
        s.get("code") for s in receipt["steps"]
    ]
    steps = receipt["steps"]
    _graph(steps)
    assert all(s["attempt"] == 1 and s["status"] == "completed" for s in steps)
    (record,) = (await _get(api, DISPATCHES))["dispatches"]
    assert record["id"] == steps[0]["dispatch_id"]
    for key in ("task_id", "chat_id", "agent_id", "tools", "output"):
        assert record[key] == steps[0][key], key
    assert record["status"] == "completed"
    task = await _receipt(record)
    assert task["state"] == "completed" and task["notified_at"]
    tasks, cursor = await task_store.list_tasks()
    assert not cursor and [r["task_id"] for r in tasks] == [task["task_id"]]
    page = await _get(api, f'/api/chats/{record["chat_id"]}/messages')
    messages = page["messages"]
    assert "<task-notification>" not in str(messages)
    users = [m for m in messages if m["role"] == "user"]
    assert len(users) == 1 and TOOL in str(users[0]["content"])
    clock = _check_clock(task["result"]["output"], messages, record)
    stamp = STAMP.search(clock["output"]).group()
    assert all(stamp in s["output"] for s in steps)
    return stamp, clock


async def _reject_schedule(api, receipt):
    path = f'{BASE}/{receipt["id"]}/schedule'
    current = await _get(api, path)
    attempt = await api.post(
        path,
        json={
            "frequency": "daily",
            "at": int(time.time()) + 86400,
            "version": current["version"],
            "job_version": receipt["version"],
            "scope_revision": receipt["scope_revision"],
            "allow_model": True,
        },
    )
    assert attempt.status_code == 409
    assert "UNO_MISSION_DISPATCH_SCHEDULE" in attempt.text
    assert current["frequency"] == "off" and await _get(api, path) == current


async def _delivery(page, capture, receipt, stamp):
    export = _button(page, "下载交付文件")
    await expect(export).to_be_enabled(timeout=30000)
    await expect(_button(page, "定时运行")).to_have_count(0)
    await expect(page.get_by_text("会话工具记录", exact=False).first).to_be_visible()
    await capture("tool-complete")
    await page.reload(wait_until="commit")
    await expect(export).to_be_enabled(timeout=30000)
    for slot in (1, 2, 3):
        step = page.get_by_role("region", name=f"步骤 {slot}", exact=True)
        await expect(step).to_contain_text(stamp)
        await step.scroll_into_view_if_needed()
    await capture("tool-handoff")
    await page.get_by_label("导出格式", exact=True).select_option("md")
    async with page.expect_download(timeout=20000) as event:
        await export.click()
    path = await (await event.value).path()
    content = path.read_text(encoding="utf-8")
    assert stamp in content and "unrelated-owner" not in content
    link = page.get_by_role("link", name="打开专家会话")
    first = receipt["steps"][0]
    href = await link.get_attribute("href")
    assert first["chat_id"] in href and "agent=default" in href
    await link.click()
    await page.wait_for_url(re.compile(r"/chat/" + first["chat_id"]))
    history = page.locator(
        ".qwenpaw-bubble-list,[data-history-message-window]",
    )
    await history.get_by_text(stamp).filter(visible=True).first.wait_for(
        timeout=30000,
    )
    await capture("tool-chat")
    return {"chat_url": href, "markdown_bytes": len(content.encode())}


async def exercise(api, address, headers, args, calls, peer=None):
    overview = await _get(api, "/api/uno/overview")
    assert overview["dispatch_enabled"]
    report = {
        "sha256": hashlib.sha256(args.archive.read_bytes()).hexdigest(),
        "model": args.model_id,
        "protocol_fixture": bool(peer),
        "submitted_plan": "smart" if peer else "local",
        "browser_submissions": [],
    }
    async with _fresh_page(address, headers, args) as (page, errors, capture):

        def track(req):
            if req.method == "POST" and urlsplit(req.url).path == BASE:
                report["browser_submissions"].append(
                    req.post_data_json["request_id"],
                )

        page.on("request", track)
        try:
            await page.goto(address + "/uno", wait_until="commit")
            plan = await _preview(page, capture, calls, peer)
            await _reject_unapproved(api, plan)
            await _authorize(page, capture)
            assert not report["browser_submissions"]
            assert len(calls) == int(bool(peer))
            body, created = await _post(page, BASE, "确认并执行")
            job = created["id"]
            assert body["request_id"] == job
            assert body["steps"] == plan["steps"]
            assert body["dispatch_confirmations"] == [_confirmation(plan)]
            running = await api.post(BASE, json=body)
            running.raise_for_status()
            assert running.json()["id"] == job
            receipt = report["mission"] = await _monitor(api, job, report)
            stamp, clock = await _verify(api, receipt)
            report["clock"] = clock
            await _reject_schedule(api, receipt)
            report.update(await _delivery(page, capture, receipt, stamp))
            done = await api.post(BASE, json=body)
            done.raise_for_status()
            assert done.json()["id"] == job
            latest = await _get(api, BASE + "/" + job)
            assert await _verify(api, latest) == (stamp, clock)
            assert report["browser_submissions"] == [job]
            assert len(calls) == (5 if peer else 4)
            if peer:
                assert peer.events == [
                    "smart_preview",
                    "request_clock",
                    "clock_result",
                    "synthesize",
                    "check",
                ]
            assert not errors, errors
            report["passed"] = True
        except Exception:
            await capture("tool-error")
            raise
        finally:
            report["model_calls"] = len(calls)
            if peer:
                report["protocol_events"] = peer.events
            args.report.write_text(
                json.dumps(report, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
    return report


async def launch(stage, args, key):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, address, headers):
        await _configure(stage)
        with _model_requests() as calls:
            if args.model_url:
                with dispatch_model(stage, args.model_url, args.model_id, key):
                    return await exercise(api, address, headers, args, calls)
            peer = ClockProtocol()
            key = secrets.token_urlsafe(32)
            async with protocol_server(peer, key) as url:
                with dispatch_model(stage, url, MODEL, key):
                    return await exercise(
                        api,
                        address,
                        headers,
                        args,
                        calls,
                        peer,
                    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--channel")
    parser.add_argument("--model-url")
    parser.add_argument("--model-id")
    parser.set_defaults(engine="chromium", preview=False)
    args = parser.parse_args()
    if bool(args.model_url) != bool(args.model_id):
        parser.error("Supply both --model-url and --model-id, or neither.")
    args.model_id = args.model_id or MODEL
    args.archive = args.archive.resolve(strict=True)
    args.dist = args.dist.resolve(strict=True)
    args.report = args.report.resolve()
    args.report.parent.mkdir(exist_ok=True, parents=True)
    if args.screens:
        args.screens = args.screens.resolve()
        args.screens.mkdir(exist_ok=True, parents=True)
    key = os.environ.pop("UNO_REVIEW_TEST_KEY", "")
    previous = Path.cwd()
    with TemporaryDirectory(
        prefix="uno-plan-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            asyncio.run(launch(Path(tmp).resolve(), args, key))
        finally:
            logging.shutdown()
            os.chdir(previous)
    print("UNO_TOOL_PLAN_PASS", args.model_id, flush=True)


if __name__ == "__main__":
    main()
