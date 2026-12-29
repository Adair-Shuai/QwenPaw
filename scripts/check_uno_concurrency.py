# -*- coding: utf-8 -*-
"""Check 20 independent Uno jobs, including the host's per-model limit.

The loopback protocol fixture requests the real clock tool, holding the
first responses until the host's configured concurrency is observed.
No inference or cloud calls are used. Run once per fresh process.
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
from uuid import uuid4

import check_uno_dispatch as qa
from check_uno_dispatch import (
    _check_clock,
    _configure,
    _get,
    _model_requests,
    _receipt,
    _submit,
)

MODEL_ID = "uno-qa-clock-protocol-fixture"
JOBS = 20


class Burst:
    def __init__(self, expected):
        self.expected = expected
        self.arrivals = 0
        self.opened = asyncio.Event()
        self.release = asyncio.Event()


def _request_clock(data, sent):
    assert any(
        t.get("function", {}).get("name") == "get_current_time"
        for t in data.get("tools", [])
    )
    call_id = "call_" + uuid4().hex[:12]
    sent.add(call_id)
    return {
        "role": "assistant",
        "tool_calls": [
            {
                "index": 0,
                "id": call_id,
                "type": "function",
                "function": {
                    "name": "get_current_time",
                    "arguments": "{}",
                },
            },
        ],
    }


@asynccontextmanager
async def _loopback(stage, token, burst):
    """Hold each first response until all expected requests arrive."""
    import uvicorn
    from fastapi import FastAPI, Header, HTTPException
    from fastapi.responses import StreamingResponse
    from qwenpaw.constant import WORKING_DIR

    assert WORKING_DIR.resolve() == (stage / "work").resolve()
    app = FastAPI()
    sent = set()

    @app.post("/v1/chat/completions")
    async def completion(data: dict, authorization: str = Header()):
        if not secrets.compare_digest(authorization, "Bearer " + token):
            raise HTTPException(403)
        assert data["stream"] and data["model"] == MODEL_ID
        messages = data["messages"]
        results = [x for x in messages if x["role"] == "tool"]
        now = int(time.time())
        ident = "chatcmpl-" + uuid4().hex
        if not results:
            chunk = _request_clock(data, sent)
            done = "tool_calls"
        else:
            row = results[-1]
            sent.remove(row["tool_call_id"])
            value = re.search(
                r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}",
                str(row["content"]),
            )
            if not value:
                print("PROTOCOL_TOOL_RESULT_MISSING", flush=True)
                raise HTTPException(400)
            chunk = {"role": "assistant", "content": value.group(0)}
            done = "stop"

        async def response():
            if done == "tool_calls":
                burst.arrivals += 1
                if burst.arrivals == burst.expected:
                    burst.opened.set()
                await asyncio.wait_for(burst.release.wait(), 90)
            await asyncio.sleep(0.3)
            for part, end in ((chunk, None), ({}, done)):
                data = {
                    "id": ident,
                    "object": "chat.completion.chunk",
                    "model": MODEL_ID,
                    "created": now,
                    "choices": [
                        {"index": 0, "delta": part, "finish_reason": end},
                    ],
                }
                yield "data: " + json.dumps(data) + "\n\n"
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
                log_level="warning",
                access_log=False,
                lifespan="off",
                proxy_headers=False,
            ),
        )
        task = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            await _wait_for_server(server, task)
            yield f"http://127.0.0.1:{port}/v1"
            assert not sent
        finally:
            server.should_exit = True
            await asyncio.wait_for(task, timeout=30)


async def _wait_for_server(server, task):
    async with asyncio.timeout(10):
        while not server.started:
            if task.done():
                await task
                raise RuntimeError("protocol fixture failed to start")
            await asyncio.sleep(0.1)


async def _run(api, burst):
    from qwenpaw.providers.rate_limiter import _limiters

    revision = (await _get(api, "/api/uno/overview"))["scope_revision"]
    start = time.monotonic()
    jobs = {}
    try:
        for index in range(JOBS):
            key = uuid4().hex
            instruction = f"{qa.INSTRUCTION} （编号 {index+1:02d}）"
            submitted = await _submit(
                api,
                {
                    "request_id": key,
                    "agent_id": qa.AGENT,
                    "instruction": instruction,
                    "scope_revision": revision,
                    "confirmed": True,
                },
            )
            jobs[key] = (submitted, instruction)
        await asyncio.wait_for(burst.opened.wait(), timeout=45)
        pending = (await _get(api, qa.BASE))["dispatches"]
        assert len(pending) == JOBS
        assert {row["id"] for row in pending} == set(jobs)
        assert len({r["chat_id"] for r in pending}) == JOBS
        assert len({r["task_id"] for r in pending}) == JOBS
        for row in pending:
            task = await _receipt(row)
            assert task["state"] == row["status"] == "running"
        (stats,) = (
            lim.stats()
            for key, lim in _limiters.items()
            if key.endswith(":" + MODEL_ID)
        )
        assert stats["max_concurrent"] == burst.expected
        assert stats["current_in_flight"] == burst.arrivals == burst.expected
        snapshot = {
            "host_running": len(pending),
            "independent_chats": len({r["chat_id"] for r in pending}),
            "concurrent_requests_at_fixture": burst.arrivals,
            "limiter": stats,
            "seconds": round(time.monotonic() - start, 2),
        }
    finally:
        burst.release.set()

    async with asyncio.timeout(120):
        while True:
            await asyncio.sleep(1)
            listing = await api.get(qa.BASE, headers=qa.HEADERS)
            if listing.status_code == 409:
                continue
            listing.raise_for_status()
            rows = listing.json()["dispatches"]
            if all(r["status"] != "running" for r in rows):
                break
    assert len(rows) == JOBS and {r["id"] for r in rows} == set(jobs)
    assert burst.arrivals == JOBS
    finished = round(time.monotonic() - start, 2)
    clocks = {}
    for row in rows:
        original, instruction = jobs[row["id"]]
        assert row["chat_id"] == original["chat_id"]
        assert row["task_id"] == original["task_id"]
        task = await _receipt(row)
        assert task["state"] == row["status"] == "completed"
        assert task["notified_at"] and not task["result"].get("error")
        page = await _get(api, f'/api/chats/{row["chat_id"]}/messages')
        messages = page["messages"]
        users = [m for m in messages if m["role"] == "user"]
        assert len(users) == 1
        assert users[0]["content"][0]["text"] == instruction
        clocks[row["id"]] = _check_clock(
            task["result"]["output"],
            messages,
            row,
        )
    assert len({c["call_id"] for c in clocks.values()}) == JOBS
    return {
        "before_release": snapshot,
        "seconds_to_completion": finished,
        "receipts": rows,
        "clocks": clocks,
    }


async def _launch(stage, args):
    async with qa.host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, _, _):
        await _configure(stage, concurrency=args.limit)
        burst = Burst(args.limit or 10)
        key = secrets.token_urlsafe(32)
        async with _loopback(stage, key, burst) as endpoint:
            with qa.dispatch_model(stage, endpoint, MODEL_ID, key):
                with _model_requests() as calls:
                    report = await _run(api, burst)
                    assert len(calls) == 2 * JOBS
                    report.update(
                        protocol_only=True,
                        profile_override=args.limit,
                        requests=len(calls),
                        sha256=hashlib.sha256(
                            args.archive.read_bytes(),
                        ).hexdigest(),
                    )
                    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument(
        "--dist",
        type=Path,
        default=qa.PROJECT / "console/dist",
    )
    parser.add_argument(
        "--limit",
        type=int,
        choices=(20,),
        help="Set only the disposable agent to 20 (default: host's 10).",
    )
    parser.add_argument("--report", required=True, type=Path)
    args = parser.parse_args()
    args.archive = args.archive.resolve(strict=True)
    args.dist = args.dist.resolve(strict=True)
    previous = Path.cwd()
    with TemporaryDirectory(
        prefix="uno-burst-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            report = asyncio.run(_launch(Path(tmp).resolve(), args))
        finally:
            logging.shutdown()
            os.chdir(previous)
    args.report.write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print("UNO_CONCURRENCY_PASS", report["before_release"])


if __name__ == "__main__":
    main()
