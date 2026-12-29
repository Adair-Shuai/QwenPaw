# -*- coding: utf-8 -*-
"""Check opt-in chat continuity with the actual plugin ZIP and isolated Chrome."""

import argparse
import asyncio
import hashlib
import json
import logging
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.async_api import expect

from check_uno_board import _model_requests
from check_uno_plugin import _fresh_page
from uno_fixture import PROJECT, host


async def _select_earlier_turn(send, log, button, capture, question):
    other, _ = await send("数据复核关于青山的记忆")
    assert "MPa" in other["result"]["answer"]
    await log.get_by_role("button", name="接着这轮问").first.click()
    await expect(button("取消指定追问")).to_be_visible()
    await capture("anchor")
    anchored, body = await send("再详细一点")
    assert body["request"]["previous_questions"] == [question]
    assert body["request"]["follow_up"]["agent_ids"] == ["default"]
    assert "甲线方案" in anchored["result"]["answer"]
    await expect(log.locator("article")).to_have_count(4)


async def _reopen_history(page, log, button, capture, question):
    await button("历史对话 1").click()
    await capture("history")
    await button("历史对话 1").click()
    await page.set_viewport_size({"width": 390, "height": 844})
    await capture("thread-mobile")
    width = await page.locator("[data-uno]").evaluate(
        "el=>[el.clientWidth,el.scrollWidth]",
    )
    assert width[1] <= width[0] + 1
    await page.set_viewport_size({"width": 1440, "height": 900})
    await button("新对话").click()
    await expect(button("保留对话")).to_be_enabled()
    await expect(log.locator("article")).to_have_count(0)
    await button("历史对话 1").click()
    await page.get_by_role("textbox", name="搜索对话标题").fill("青山")
    await page.get_by_role("button", name=question).first.click()
    await expect(log.locator("article")).to_have_count(4)
    return width


async def _withdraw_and_delete(
    api,
    stage,
    page,
    log,
    button,
    capture,
    question,
):
    note = stage / "work/workspaces/default/MEMORY.md"
    note.write_text("旧资料已撤回。", encoding="utf-8")
    await page.reload(wait_until="commit")
    await expect(log).to_contain_text("已隐藏历史答复", timeout=20000)
    await expect(log).not_to_contain_text("甲线方案")
    await expect(log).to_contain_text("MPa")
    await capture("withdrawn")
    await button("历史对话 1").click()
    await button("删除对话 " + question).click()
    await button("永久删除此对话").click()
    await expect(button("保留对话")).to_be_enabled()
    assert not (await api.get("/api/uno/threads")).json()["threads"]


async def exercise(stage, api, address, headers, args):
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        posts = []
        page.on(
            "request",
            lambda r: (
                posts.append(urlsplit(r.url).path)
                if r.method == "POST" and "/api/uno/" in r.url
                else None
            ),
        )

        def button(name):
            return page.get_by_role("button", name=name, exact=True)

        async def send(question):
            box = page.get_by_role("textbox", name="向 Uno 提问")
            await box.fill(question)
            async with page.expect_response(
                lambda r: r.url.endswith("/ask"),
            ) as event:
                await button("发送").click()
            response = await event.value
            assert response.ok, await response.text()
            return await response.json(), response.request.post_data_json

        log = page.get_by_role("log", name="与 Uno 对话")
        try:
            await page.goto(address + "/uno", wait_until="commit")
            await expect(button("保留对话")).to_be_enabled(timeout=30000)
            question = "地质建模关于青山的记忆"
            answer, _ = await send(question)
            assert "甲线方案" in answer["answer"] and answer["history_tag"]
            await expect(log).to_contain_text("甲线方案")
            assert not (await api.get("/api/uno/threads")).json()["threads"]
            await button("保留对话").click()
            await button("确认保留并续聊").click()
            await expect(button("转到临时对话")).to_be_visible(timeout=10000)
            await expect(log).to_contain_text("甲线方案")
            library = (await api.get("/api/uno/threads")).json()
            key = library["active"]
            assert library["threads"][0]["count"] == 1
            await page.reload(wait_until="commit")
            await expect(log).to_contain_text("甲线方案", timeout=20000)
            await expect(
                log.get_by_role("button", name="查看来源 1"),
            ).to_be_visible()
            reply, request = await send("再详细一点")
            assert request["request"]["previous_questions"] == [question]
            assert not request["request"]["use_model"]
            assert (
                reply["saved"] and reply["result"]["items"] == answer["items"]
            )
            await expect(log.locator("article")).to_have_count(2)
            await capture("continued")
            await _select_earlier_turn(send, log, button, capture, question)
            width = await _reopen_history(page, log, button, capture, question)
            await _withdraw_and_delete(
                api,
                stage,
                page,
                log,
                button,
                capture,
                question,
            )
            assert posts == [
                "/api/uno/ask",
                "/api/uno/threads",
                *([f"/api/uno/threads/{key}/ask"] * 3),
                *(["/api/uno/threads"] * 3),
            ], posts
            assert not errors, errors
            return {
                "sha256": hashlib.sha256(
                    args.archive.read_bytes(),
                ).hexdigest(),
                "scope": "disposable",
                "posts": posts,
                "saved": 4,
                "selected_earlier_topic": True,
                "thread_id": key,
                "grounded_follow_up": True,
                "stale_sources_hidden": True,
                "deleted": True,
                "mobile_width": width,
            }
        except Exception:
            await capture("thread-failure")
            raise


async def run(stage, args):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, address, headers):
        with _model_requests() as calls:
            report = await exercise(stage, api, address, headers, args)
            assert not calls
            return dict(report, model_calls=len(calls))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--screens", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--channel", default="chrome")
    parser.set_defaults(engine="chromium", preview=False)
    options = parser.parse_args()
    options.archive = options.archive.resolve(strict=True)
    options.dist = options.dist.resolve(strict=True)
    options.screens = options.screens.resolve()
    options.screens.mkdir(parents=True, exist_ok=True)
    options.report = options.report.resolve()
    options.report.parent.mkdir(parents=True, exist_ok=True)
    previous = Path.cwd()
    with TemporaryDirectory(
        prefix="uno-history-",
        ignore_cleanup_errors=True,
    ) as temp:
        try:
            output = asyncio.run(run(Path(temp).resolve(), options))
        finally:
            logging.shutdown()
            os.chdir(previous)
    options.report.write_text(
        json.dumps(output, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("UNO_HISTORY_PASS")
