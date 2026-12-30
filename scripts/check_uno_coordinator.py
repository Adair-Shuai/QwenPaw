# -*- coding: utf-8 -*-
"""Exercise Uno conversational continuity and draft boundaries in Chrome.

Install the supplied ZIP on a disposable production host with synthetic data.
The default inference peer exercises the protocol only. A loopback model
can be supplied separately to measure actual model requests and outcomes.
"""

from __future__ import annotations

import argparse
import asyncio
from contextlib import AsyncExitStack
from datetime import datetime
import hashlib
import json
import logging
import os
from pathlib import Path
import re
import secrets
import sys
import tempfile
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.async_api import expect
from check_uno_plugin import _fresh_page
from check_uno_board import _model_requests, _button
from check_uno_review import local_test_model
from check_uno_tool_plan import MODEL, _packet, protocol_server, _post
from uno_fixture import host

ROOT = Path(__file__).resolve().parents[1]
BASE = "/api/uno/"
READ = "先读一下项目里的 README，然后跑测试，最后给出修复建议"
FILTER = "调研「青山项目」，只看上周的记录，最后写一份给领导的简报"
BRIEF = "帮我把青山项目的两份孔隙度记录整理成一页简报，标出分歧和下一步，给我 Word 文件。"


class Probe:
    """Protocol-only positive control. Do not score this as model intelligence."""

    def __init__(self):
        self.requests = []

    def reply(self, data):
        body = _packet(data["messages"])
        self.requests.append(body)
        item = body["evidence"][0]
        excerpt = item["excerpt"]
        return {
            "content": json.dumps(
                {"points": [{"source": 1, "text": excerpt, "quote": excerpt}]},
                ensure_ascii=False,
            ),
        }


async def counts(api):
    values = {}
    for name in ("missions", "projects", "dispatches"):
        resp = await api.get(BASE + name)
        resp.raise_for_status()
        values[name] = len(resp.json()[name])
    return values


def turn_sender(page, box, screen, capture, calls, report):
    async def say(key, prompt, model=False, shot=True):
        toggle = _button(page, "使用全局模型")
        await expect(toggle).to_have_attribute("aria-pressed", "false")
        if model:
            await toggle.click()
            await expect(toggle).to_have_attribute("aria-pressed", "true")
        start = len(calls)
        await box.fill(prompt)
        async with page.expect_response(
            lambda r: r.url.endswith("/ask") and r.request.method == "POST",
            timeout=65000,
        ) as event:
            await _button(page, "发送").click()
        response = await event.value
        assert response.ok, (key, response.status)
        data = await response.json()
        ans = data.get("result", data)
        request = response.request.post_data_json
        req = request.get("request", request)
        assert req["question"] == prompt and req["use_model"] == model
        assert req.get("assist", False) == model
        if "context_ref" in req:
            req["context_ref"] = "<verified-turn>"
        last = screen.locator("article").last
        await expect(last).to_contain_text(prompt)
        await expect(last).to_contain_text(
            "全局模型分析" if ans["mode"] == "model" else "本地检索",
            timeout=15000,
        )
        await expect(toggle).to_have_attribute("aria-pressed", "false")
        row = {
            "id": key,
            "path": urlsplit(response.url).path,
            "request": req,
            "model_http_posts": len(calls) - start,
            "mode": ans["mode"],
            "model_issue": ans.get("model_issue"),
            "sources": len(ans["items"]),
            "table": ans.get("table"),
            "generated_at": ans["generated_at"],
            "answer": ans["answer"],
        }
        report["turns"].append(row)
        print(
            "TURN",
            key,
            row["mode"],
            row["sources"],
            row["model_http_posts"],
            flush=True,
        )
        if shot:
            await capture(key)
        return row

    return say


async def check_context(api, screen, say, fresh, report):
    report["before"] = await counts(api)
    await fresh()
    first = await say("facts", "青山项目的记忆", shot=False)
    assert first["sources"] == 2
    repeated = await say("more", "再详细一点")
    report["same_text"] = first["answer"] == repeated["answer"]
    assert not report["same_text"] and "MEMORY.md" in repeated["answer"]
    rewrite = await say("rewrite", "把第二条改写成给领导看的两句话", True)
    assert "甲线" in rewrite["answer"] and "MPa" not in rewrite["answer"]
    assert "[2]" in rewrite["answer"] and rewrite["answer"].count("。") == 2
    assert rewrite["model_http_posts"] == 1
    shorter = await say("shorter", "再简洁一点", shot=False)
    assert "[2]" in shorter["answer"] and "[1]" not in shorter["answer"]
    await fresh()
    compare = await say("comparison", "对照「青山项目」")
    assert all(v in compare["answer"] for v in ("18%", "21%"))
    tab = await say("table", "把上面这段话整理成表格", True)
    table = screen.get_by_role("table", name="答复表格")
    await expect(table.get_by_role("row")).to_have_count(5)
    for value in ("18%", "21%"):
        await expect(table).to_contain_text(value)
    assert not tab["model_http_posts"]
    note = await say("one-sentence", "用一句话概括上面的分歧")
    assert all(v in note["answer"] for v in ["18%", "21%", "[1]", "[2]"])
    assert note["answer"].count("。") == 1
    await fresh()
    await say("research", "调研「青山项目」", True)
    await fresh()
    clock = await say("clock", "帮我查一下现在的时间，精确到秒。", True)
    current = datetime.fromtimestamp(clock["generated_at"])
    assert current.strftime("%Y-%m-%d %H:%M:%S") in clock["answer"]
    assert not clock["model_http_posts"]
    await fresh()
    await say("control-model", "地质建模关于青山的记忆", True)
    await fresh()
    report["after_natural_requests"] = await counts(api)


async def check_previews(page, api, goal, box, calls, capture, report):
    posts = report["posts"]
    for key, text in [
        ("read", READ),
        ("question-mark", READ + "？"),
        ("filter", FILTER),
        ("brief", BRIEF),
    ]:
        await box.fill(text)
        await _button(page, "发送").click()
        await expect(goal).to_have_value(text)
        before = len(calls)
        _, body = await _post(page, BASE + "missions/plan", "本地拆分")
        report["previews"].append(
            {
                "id": key,
                "goal": text,
                "steps": body["steps"],
                "model_http_posts": len(calls) - before,
            },
        )
        await expect(
            page.get_by_label("步骤 1 类型", exact=True),
        ).to_be_visible()
        steps = body["steps"]
        kinds = [step["kind"] for step in steps]
        assert len(calls) == before
        if key in {"read", "question-mark"}:
            assert kinds == ["dispatch"], steps
            await expect(_button(page, "确认并执行")).to_be_disabled()
        elif key == "filter":
            assert kinds[0] == "research" and "上周" in steps[0]["instruction"]
        else:
            assert kinds == ["research", "write", "write", "synthesize"]
            assert steps[0]["instruction"] == "青山项目"
            assert steps[-1]["depends_on"] == [2, 3]
        await capture(key)
        await _button(page, "返回对话").click()
        await expect(box).to_be_editable()
    report["after_preview"] = await counts(api)
    assert report["after_preview"] == report["before"]
    assert set(posts) <= {BASE + "ask", BASE + "missions/plan"}


async def check_delivery(page, api, goal, box, say, capture, report, screens):
    await box.fill("安排任务：调研「青山项目」")
    await _button(page, "发送").click()
    await expect(goal).to_have_value("调研「青山项目」")
    _, plan = await _post(page, BASE + "missions/plan", "本地拆分")
    _, started = await _post(page, BASE + "missions", "确认并执行")
    export = _button(page, "下载交付文件")
    await expect(export).to_be_enabled(timeout=35000)
    root = BASE + "missions/" + started["id"]
    finished = (await api.get(root)).json()
    assert finished["status"] == "completed"
    await page.get_by_label("导出格式", exact=True).select_option("md")
    async with page.expect_download(timeout=20000) as event:
        await export.click()
    path = await (await event.value).path()
    md = path.read_text("utf-8")
    assert all(v in md for v in ("18%", "21%")) and "unrelated-owner" not in md
    (screens / "delivery.md").write_text(md, "utf-8")
    await _button(page, "返回对话跟进").click()
    await expect(page.get_by_role("region", name="任务汇报")).to_contain_text(
        "18%",
    )
    report["delivery"] = {
        "steps": plan["steps"],
        "status": finished["status"],
        "artifact": "delivery.md",
        "counts": await counts(api),
    }
    await capture("delivered")
    edited = await say(
        "after-delivery",
        "把刚才那份报告改成三条结论，保留两个数值。",
        True,
    )
    assert edited["request"]["mission_ref"] == {
        "id": started["id"],
        "version": finished["version"],
    }
    assert not edited["model_http_posts"]
    assert all(value in edited["answer"] for value in ("18%", "21%"))
    assert re.findall(r"^([0-9]+)\. ", edited["answer"], re.M) == [
        "1",
        "2",
        "3",
    ]
    return root, plan


async def check_schedule(page, api, box, plan, root, capture, report):
    posts = report["posts"]
    writes = len(posts)
    await box.fill("以后每周一早上九点按刚才的格式再做一份。")
    await _button(page, "发送").click()
    first_run = page.get_by_label("首次执行时间", exact=True)
    await expect(first_run).to_be_visible()
    scheduled = datetime.fromisoformat(await first_run.input_value())
    assert scheduled > datetime.now() and scheduled.weekday() == 0
    assert (scheduled.hour, scheduled.minute) == (9, 0)
    await expect(page.get_by_label("运行频率", exact=True)).to_have_value(
        "weekly",
    )
    # This task has only local research. No extra model authorization is
    # needed. The confirmation is available, and the schedule is still off.
    assert [step["kind"] for step in plan["steps"]] == ["research"]
    confirm = _button(page, "确认定时运行")
    await expect(confirm).to_be_enabled()
    await confirm.scroll_into_view_if_needed()
    report["schedule_draft"] = scheduled.isoformat()
    await capture("schedule")
    assert len(posts) == writes
    report["after_followup"] = await counts(api)
    report["schedule"] = (await api.get(root + "/schedule")).json()
    report["original_mission_status"] = (await api.get(root)).json()["status"]
    assert report["after_followup"] == report["delivery"]["counts"]
    assert report["schedule"]["frequency"] == "off"
    assert report["schedule"]["version"] == 0
    assert report["original_mission_status"] == "completed"


async def check_smart_preview(
    page,
    goal,
    box,
    calls,
    report,
    capture,
    i,
    text,
):
    await box.fill(text)
    await _button(page, "发送").click()
    await expect(goal).to_have_value(text)
    before = len(calls)
    plans = []

    def collect(response):
        if response.url.endswith("/missions/plan"):
            plans.append(response)

    page.on("response", collect)
    async with page.expect_response(
        lambda response: response.url.endswith("/missions/plan"),
        timeout=100000,
    ) as first_response:
        await _button(page, "智能规划").click()
    r = await first_response.value
    assert r.request.post_data_json["smart"] is True
    doc = await r.json()
    issue = doc.get("detail")
    fallback = (
        r.status == 422
        and issue
        and issue.get("reason")
        in {
            "UNO_MISSION_INVALID_PLAN",
            "UNO_MISSION_SMART_FORMAT",
        }
    )
    if r.ok or fallback:
        await expect(
            page.get_by_label("步骤 1 类型", exact=True),
        ).to_be_visible(timeout=20000)
    page.remove_listener("response", collect)
    assert len(calls) - before == 1
    assert len(plans) == (2 if fallback else 1)
    if fallback:
        follow = plans[1]
        assert follow.ok and follow.request.post_data_json == {
            **r.request.post_data_json,
            "smart": False,
        }
        assert (await follow.json())["steps"] == next(
            p["steps"] for p in report["previews"] if p["goal"] == text
        )
        if text == READ:
            await expect(_button(page, "确认并执行")).to_be_disabled()
    await capture(f"smart-{i}")
    report["smart_previews"].append(
        {
            "goal": text,
            "status": r.status,
            "local_draft_after_rejection": bool(fallback),
            "steps": doc.get("steps"),
            "error": doc.get("detail"),
            "model_http_posts": len(calls) - before,
        },
    )
    print("SMART", i, r.status, flush=True)


async def exercise(page, api, address, capture, report, calls, options):
    screen = page.get_by_role("log", name="与 Uno 对话")
    box = page.get_by_role("textbox", name="向 Uno 提问")
    goal = page.get_by_role("textbox", name="任务目标")
    posts = report["posts"]
    page.on(
        "request",
        lambda r: (
            posts.append(urlsplit(r.url).path)
            if r.method == "POST" and BASE in r.url
            else None
        ),
    )

    async def fresh():
        await page.goto(address + "/uno", wait_until="commit")
        await expect(box).to_be_editable(timeout=40000)
        await expect(screen.locator("article")).to_have_count(0)

    say = turn_sender(page, box, screen, capture, calls, report)
    await check_context(api, screen, say, fresh, report)
    await check_previews(page, api, goal, box, calls, capture, report)
    root, plan = await check_delivery(
        page,
        api,
        goal,
        box,
        say,
        capture,
        report,
        options.screens,
    )
    await check_schedule(page, api, box, plan, root, capture, report)
    if options.real:
        for i, text in enumerate([READ, FILTER, BRIEF], 1):
            await fresh()
            await check_smart_preview(
                page,
                goal,
                box,
                calls,
                report,
                capture,
                i,
                text,
            )
        assert await counts(api) == report["after_followup"]
        assert (await api.get(root + "/schedule")).json() == report["schedule"]


async def run(stage, options):
    archive = options.archive
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    with ZipFile(archive) as package:
        version = json.loads(package.read("uno/plugin.json"))["version"]
    result = {
        "version": version,
        "archive_sha256": digest,
        "provider": options.model_id
        or "loopback protocol control (no inference)",
        "turns": [],
        "previews": [],
        "smart_previews": [],
        "posts": [],
    }
    async with (
        host(
            stage,
            ROOT / "console/dist",
            preview=False,
            archive=archive,
            preinstalled=True,
        ) as (api, address, headers),
        AsyncExitStack() as stack,
    ):
        from qwenpaw.__version__ import __version__

        result["host_version"] = __version__
        with ZipFile(archive) as package:
            files = [n for n in package.namelist() if not n.endswith("/")]
            assert all(
                (stage / "work/plugins" / n).read_bytes() == package.read(n)
                for n in files
            )
            result["identical_installed_files"] = len(files)
        key = secrets.token_urlsafe(32)
        if options.local_qwen:
            sys.path.insert(0, str(options.local_qwen))
            from preview_model import _loopback, MODEL_ID, SHA256

            model_id = MODEL_ID
            result.update(provider=model_id, weights_sha256=SHA256)
            url = await stack.enter_async_context(_loopback(stage, key))
        elif options.model_url:
            url, model_id, key = options.model_url, options.model_id, ""
        else:
            peer = Probe()
            url = await stack.enter_async_context(protocol_server(peer, key))
            model_id = MODEL
            result["protocol_packets"] = peer.requests
        stack.enter_context(local_test_model(stage, url, model_id, key))
        calls = stack.enter_context(_model_requests())
        page, errors, capture = await stack.enter_async_context(
            _fresh_page(address, headers, options),
        )
        result["chrome"] = page.context.browser.version
        try:
            await exercise(page, api, address, capture, result, calls, options)
            assert not errors, errors
            result["audit_completed"] = True
        except Exception:
            await capture("incomplete")
            raise
        finally:
            result["page_errors"] = errors
            result["model_http_posts_total"] = len(calls)
            (options.screens / "observations.json").write_text(
                json.dumps(result, ensure_ascii=False, indent=2) + "\n",
                "utf-8",
            )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--model-url",
        help="Optional isolated loopback endpoint, including /v1",
    )
    parser.add_argument("--model-id")
    parser.add_argument(
        "--local-qwen",
        type=Path,
        help="Optional directory with preview_model.py",
    )
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--screens", type=Path, required=True)
    parser.add_argument("--channel", default="chrome")
    parser.set_defaults(engine="chromium", preview=False, channel="chrome")
    args = parser.parse_args()
    if bool(args.model_url) != bool(args.model_id):
        parser.error("Provide both --model-url and --model-id or neither")
    args.real = bool(args.local_qwen or args.model_url)
    args.screens = args.screens.resolve()
    args.archive = args.archive.resolve(strict=True)
    if args.local_qwen:
        args.local_qwen = args.local_qwen.resolve(strict=True)
    args.screens.mkdir(parents=True, exist_ok=True)
    old = Path.cwd()
    with tempfile.TemporaryDirectory(
        prefix="uno-audit-",
        ignore_cleanup_errors=True,
    ) as folder:
        try:
            asyncio.run(run(Path(folder).resolve(), args))
        finally:
            logging.shutdown()
            os.chdir(old)
    print("UNO_COORDINATOR_PASS")
