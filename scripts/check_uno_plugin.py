# -*- coding: utf-8 -*-
"""Exercise an Uno ZIP in the production Console on a disposable host.

    python scripts/check_uno_plugin.py --archive uno.zip --channel chrome --install-ui
    python scripts/check_uno_plugin.py --archive uno.zip --engine webkit --preinstalled
    python scripts/check_uno_plugin.py --archive uno.zip --channel chrome --preview
"""

from __future__ import annotations

import argparse
import asyncio
from contextlib import asynccontextmanager
import json
import logging
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.parse import urlsplit

from playwright.async_api import async_playwright, expect

from uno_fixture import PROJECT, host, updates


async def _journey(page, api, address, capture):
    page.set_default_timeout(30000)
    box = page.get_by_role("textbox", name="向 Uno 提问")
    send = page.get_by_role("button", name="发送", exact=True)
    area = page.locator("[data-uno]")
    notice = page.get_by_role(
        "button",
        name="1 小时后提醒 · 青山项目 · 校核温度",
    )
    requests = []
    timings = []
    visible = []
    page.on(
        "request",
        lambda r: requests.append(r.method)
        if r.url == address + "/api/uno/ask"
        else None,
    )

    async def ask(text=None):
        if text:
            await box.fill(text)
        submitted = time.perf_counter()
        async with page.expect_response(address + "/api/uno/ask") as pending:
            await send.click()
        response = await pending.value
        timings.append(round(1000 * (time.perf_counter() - submitted)))
        assert response.ok
        result = await response.json()
        assert "unrelated-owner" not in str(result)
        assert "task-notification" not in str(result)
        assert result["mode"] == "local"
        await area.get_by_role("log").locator("article").last.get_by_text(
            "本地检索",
            exact=True,
        ).wait_for()
        visible.append(round(1000 * (time.perf_counter() - submitted)))
        return result

    start = time.perf_counter()
    await page.goto(address + "/uno", wait_until="commit")
    await box.wait_for()
    await notice.wait_for()
    visible_ms = round(1000 * (time.perf_counter() - start))
    await expect(area).not_to_contain_text("unrelated-owner")
    await capture("brief")
    await notice.click()
    await page.get_by_text("已推迟 1 小时").wait_for()
    badge = "/api/uno/attention"
    assert (await api.get(badge)).json()["count"] == 0

    await _verify_sources(page, ask, capture)
    revisit = time.perf_counter()
    await page.goto(address + "/uno", wait_until="commit")
    await box.wait_for()
    await expect(notice).to_have_count(0)
    revisit_ms = round(1000 * (time.perf_counter() - revisit))
    await _verify_settings(page, api, capture)
    await _verify_comparison(page, ask, requests, capture)
    await _verify_lifecycle(api)
    return {
        "first_notice_ms": visible_ms,
        "revisit_ms": revisit_ms,
        "questions": len(requests),
        "question_ms": timings,
        "rendered_ms": visible,
    }


async def _verify_sources(page, ask, capture):
    box = page.get_by_role("textbox", name="向 Uno 提问")
    scope = page.get_by_role("combobox", name="提问范围")
    area = page.locator("[data-uno]")
    await scope.select_option("default")
    work = await ask("帮我总结一下青山项目最近的进展")
    assert work["scoped"] and work["topic"] == "青山项目"
    assert {item["agent_id"] for item in work["items"]} == {"default"}
    await page.get_by_role("button", name="查相关记忆").click()
    await expect(box).to_have_value("那相关记忆呢？")
    memory = await ask()
    assert "甲线" in memory["answer"]
    assert all(item["kind"] == "memory" for item in memory["items"])
    await page.get_by_role("button", name="查其他专家的相关工作").click()
    await expect(box).to_have_value("检索「青山项目」")
    all_work = await ask()
    assert {i["agent_id"] for i in all_work["items"]} == {
        "default",
        "reviewer",
    }
    await area.get_by_role("button", name="查看来源 1").first.click()
    await capture("evidence")

    reply = next(
        item
        for item in all_work["items"]
        if item["agent_id"] == "default" and item["role"] == "assistant"
    )
    target = area.get_by_role("link", name="打开原会话 · " + reply["title"])
    # This fixture has no project dirs bound. On WebKit the host loads the
    # fallback directory after the chat text paints. A document reload during
    # that read can surface a misleading access-control error at the old URL.
    if page.context.browser.browser_type.name == "webkit":
        directory_path = "/api/chats/demo-default/project-dir"
        async with page.expect_response(
            lambda response: urlsplit(response.url).path == directory_path,
        ) as directory:
            await target.first.click()
        response = await directory.value
        assert response.ok
        assert isinstance((await response.json())["project_dir"], str)
    else:
        await target.first.click()
    await page.wait_for_url(re.compile(".*/chat/demo-default.*"))
    await page.wait_for_function(
        """() => Array.from(document.querySelectorAll(
          '.qwenpaw-bubble-list,[data-history-message-window]'
        )).some(el => el.getBoundingClientRect().width > 0
           && el.innerText.includes('孔隙度为 18%'))""",
    )
    await capture("chat")


async def _research_journey(page, api, address, capture):
    """Research from the mounted composer, open evidence and propose a watch."""
    prefs_url = "/api/uno/settings"
    before = (await api.get(prefs_url)).json()["preferences"]
    await page.goto(address + "/uno", wait_until="commit")
    await page.get_by_role("button", name="调研一个项目", exact=True).click()
    topic = page.get_by_role("textbox", name="调研项目名称")
    send = page.get_by_role("button", name="发送", exact=True)
    await expect(topic).to_have_value("")
    await expect(send).to_be_disabled()
    await topic.fill("青山项目")
    started = time.perf_counter()
    async with page.expect_response(address + "/api/uno/ask") as pending:
        await send.click()
    response = await pending.value
    assert response.ok
    assert response.request.post_data_json["use_model"] is False
    brief = await response.json()
    assert brief["research_brief"] and brief["mode"] == "local"
    assert not brief.get("action") and "unrelated-owner" not in str(brief)
    assert {"message", "memory"} <= {i["kind"] for i in brief["items"]}
    assert {i["agent_id"] for i in brief["items"]} == {"default", "reviewer"}
    turn = page.get_by_role("log").locator("article").last
    await expect(
        turn.get_by_role("heading", name="项目研究简报 · 青山项目"),
    ).to_be_visible()
    for section in ("工作记录", "专家记忆"):
        await expect(turn.get_by_role("heading", name=section)).to_be_visible()
    for excerpt in ("18%", "21%"):
        await expect(turn).to_contain_text(excerpt)
    rendered_ms = round(1000 * (time.perf_counter() - started))
    await capture("project-research")
    index, record = next(
        (n, item)
        for n, item in enumerate(brief["items"], 1)
        if item["kind"] == "message" and "18%" in item["excerpt"]
    )
    citation = turn.get_by_role("button", name=f"查看来源 {index}", exact=True)
    await citation.first.click()
    source = turn.get_by_role("link", name="打开原会话 · " + record["title"])
    await expect(source.first).to_have_attribute(
        "href",
        re.compile(r"/chat/demo-default"),
    )
    await page.get_by_role("button", name="持续关注此项目", exact=True).click()
    draft = page.get_by_role("textbox", name="向 Uno 提问")
    await expect(draft).to_have_value("帮我持续关注「青山项目」")
    assert (await api.get(prefs_url)).json()["preferences"] == before
    async with page.expect_response(address + "/api/uno/ask") as proposal:
        await send.click()
    proposed = await (await proposal.value).json()
    assert proposed["action"]["status"] == "pending"
    assert proposed["action"]["topic"] == "青山项目"
    confirm = turn.get_by_role("button", name="确认关注", exact=True)
    await expect(confirm).to_be_visible()
    assert (await api.get(prefs_url)).json()["preferences"] == before
    await page.get_by_role(
        "link",
        name="打开原会话 · " + record["title"],
    ).first.click()
    await page.wait_for_url(re.compile(r".*/chat/demo-default.*"))
    history = page.locator(
        ".qwenpaw-bubble-list,[data-history-message-window]",
    )
    reply = history.get_by_text(re.compile("孔隙度为 18%"))
    await expect(reply.filter(visible=True).first).to_be_visible(timeout=30000)
    return {"sources": len(brief["items"]), "rendered_ms": rendered_ms}


async def _verify_settings(page, api, capture):
    badge = "/api/uno/attention"
    await page.get_by_role("link", name="Uno 设置").click()
    await page.wait_for_url(re.compile(".*/settings/ugsci.*"))
    toggle = page.get_by_role("switch", name="检索专家记忆")
    await toggle.click()
    await page.get_by_text("Uno 设置已生效。").wait_for()
    topic = page.get_by_role("textbox", name="关注主题")
    await topic.fill("青山")
    await topic.press("Enter")
    await page.get_by_text("青山", exact=True).wait_for()
    prefs = (await api.get("/api/uno/settings")).json()["preferences"]
    assert prefs["watch_topics"] == ["青山"] and not prefs["include_memory"]
    await capture("settings")
    await updates()
    assert (await api.get(badge)).json()["count"] == 2
    await page.get_by_role("button", name="打开 Uno").click()


async def _verify_comparison(page, ask, requests, capture):
    box = page.get_by_role("textbox", name="向 Uno 提问")
    area = page.locator("[data-uno]")
    watch = page.get_by_role("button", name="对照记录", exact=True)
    await watch.wait_for()
    await expect(area).to_contain_text("2 位专家更新了")
    await capture("shared")
    await page.set_viewport_size({"width": 390, "height": 844})
    await capture("mobile")
    await watch.click()
    await expect(box).to_have_value("对照「青山」")
    assert requests == ["POST"] * 3
    compared = await ask()
    assert "18%" in compared["answer"] and "21%" in compared["answer"]
    assert compared["answer"].count("相同摘录") == 2
    replies = [i for i in compared["items"] if i.get("message_id")]
    assert len({i["message_id"] for i in replies}) == 4
    for index, item in enumerate(compared["items"], 1):
        if item.get("message_id"):
            assert compared["answer"].count(item["excerpt"]) == 1
            assert f"[{index}]" in compared["answer"]
    assert {i["agent_id"] for i in compared["items"][:2]} == {
        "default",
        "reviewer",
    }
    await expect(area).to_contain_text("请核对")
    await expect(area).to_contain_text("相同摘录")
    await page.set_viewport_size({"width": 1440, "height": 900})
    await capture("comparison")
    reading = await ask("青山孔隙度是多少？")
    assert "21%" in reading["answer"] and "18%" in reading["answer"]
    assert all(i["role"] == "assistant" for i in reading["items"])
    missing = await ask("白塔项目孔隙度是多少？")
    assert not missing["items"] and "没有找到" in missing["answer"]
    await area.get_by_role("log").locator("article").last.get_by_text(
        re.compile("没有找到同时写明"),
    ).wait_for()
    disabled = await ask("最近记录了哪些重要记忆？")
    assert not disabled["items"] and "关闭" in disabled["answer"]


async def _verify_lifecycle(api):
    before = (await api.get("/api/uno/settings")).json()["preferences"]
    url = "/api/plugins/uno/enabled"
    response = await api.post(url, json={"enabled": False})
    assert response.is_success, response.text[:280]
    assert (await api.get("/api/uno/overview")).status_code != 200
    response = await api.post(url, json={"enabled": True})
    assert response.is_success, response.text[:280]
    after = (await api.get("/api/uno/settings")).json()["preferences"]
    assert after == before
    print("UNO_DISABLE_ENABLE_PASS", flush=True)


async def _chat_control(page, address, engine, errors):
    """Compare a WebKit microphone warning against direct chat navigation."""
    if not errors:
        return {}
    # A chat vendor hook probes microphone permission on mount. WebKit
    # can reject that API. Require an exact reproduction without Uno in
    # a fresh page and fail on every other error, route or engine.
    message = "NotSupportedError: Permissions::query does not support this API"
    path = "/chat/demo-default"
    assert engine == "webkit" and errors == [(path, message)], errors
    control = await page.context.new_page()
    actual = []
    control.on(
        "pageerror",
        lambda error: actual.append((urlsplit(control.url).path, str(error))),
    )
    try:
        await control.goto(address + path, wait_until="commit")
        reply = control.get_by_text("孔隙度为 18%", exact=False)
        await reply.filter(visible=True).first.wait_for()
        assert actual == errors, actual
    finally:
        await control.close()
    return {"chat_control_warning": message}


async def _install_on_page(address, headers, archive, args):
    """Go through the real installed-plugins view, including its ZIP parser."""
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        try:
            await page.goto(
                address + "/market?tab=plugins",
                wait_until="commit",
            )
            install = re.compile(r"^安\s*装\s*插\s*件$")
            await page.get_by_role("button", name=install).first.click()
            dialog = page.get_by_role("dialog")
            await dialog.wait_for()
            await page.locator(
                'input[type="file"][accept=".zip"]',
            ).set_input_files(
                archive,
            )
            await dialog.get_by_text(
                archive.name,
                exact=False,
            ).first.wait_for()
            await capture("install")
            async with page.expect_response(
                lambda r: urlsplit(r.url).path == "/api/plugins/upload",
                timeout=90000,
            ) as request:
                await dialog.get_by_role("button", name=install).click()
            response = await request.value
            assert response.request.method == "POST"
            assert (
                response.url == address + "/api/plugins/upload"
            ), response.url
            assert response.ok, (
                response.status,
                (await response.text())[:280],
            )
            assert (await response.json())["id"] == "uno"
            await dialog.wait_for(state="hidden")
            await page.get_by_role(
                "article",
                name="Uno",
                exact=True,
            ).wait_for()
            assert not errors, errors
            await capture("installed")
            print("UNO_UI_UPLOAD_PASS", response.status, flush=True)
        except Exception:
            await capture("install-error")
            print("INSTALL_PAGE_ERRORS", str(errors)[:600], flush=True)
            raise


async def run(stage, args):
    async def installer(address, headers, archive):
        await _install_on_page(address, headers, archive, args)

    async with host(
        stage,
        args.dist,
        preview=args.preview or args.check_preview,
        archive=args.archive,
        installer=installer if args.install_ui else None,
        preinstalled=args.preinstalled,
    ) as (
        api,
        address,
        headers,
    ):
        await browse(api, address, headers, args)


@asynccontextmanager
async def _fresh_page(address, headers, args):
    """Run each operation from its own browser profile on loopback."""
    async with async_playwright() as pw:
        engine = getattr(pw, args.engine)
        browser = await engine.launch(
            headless=not args.preview,
            **({"channel": args.channel} if args.channel else {}),
        )
        context = await browser.new_context(
            locale="zh-CN",
            viewport=None if args.preview else {"width": 1440, "height": 900},
            no_viewport=args.preview,
            service_workers="block",
        )

        async def restrict(route):
            url = urlsplit(route.request.url)
            # WebKit routes in-memory module URLs through Playwright too.
            # These local plugin imports need no privileged HTTP header.
            if url.scheme == "blob" and url.path.startswith(address + "/"):
                await route.continue_()
                return
            if f"{url.scheme}://{url.netloc}" != address:
                await route.abort()
                return
            await route.continue_(
                headers={**route.request.headers, **headers},
            )

        await context.route("**/*", restrict)
        await context.add_init_script(
            """localStorage.setItem("qwenpaw-page-style","dual-sidebar");
               localStorage.setItem("qwenpaw-theme","light");
               localStorage.setItem("language","zh");""",
        )
        page = await context.new_page()
        errors = []
        page.on(
            "pageerror",
            lambda error: errors.append((urlsplit(page.url).path, str(error))),
        )

        async def capture(name):
            if args.screens:
                await page.evaluate("() => document.fonts.ready")
                await page.wait_for_timeout(450)
                await page.screenshot(path=args.screens / f"uno-{name}.png")

        try:
            yield page, errors, capture
        finally:
            if browser.is_connected():
                await browser.close()


async def browse(api, address, headers, args):
    """Open the production client against an isolated Uno host."""
    if args.research and not (args.preview or args.check_preview):
        async with _fresh_page(address, headers, args) as journey:
            page, errors, capture = journey
            result = await _research_journey(page, api, address, capture)
            result.update(
                await _chat_control(page, address, args.engine, errors),
            )
            print(
                "UNO_RESEARCH_PASS",
                args.engine,
                json.dumps(result),
                flush=True,
            )
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        try:
            if args.preview or args.check_preview:
                await page.goto(address + "/uno", wait_until="commit")
                await page.get_by_role("button", name="对照记录").wait_for()
                await capture("preview")
                assert not errors, errors
                if args.check_preview:
                    await page.get_by_role("button", name="对照记录").click()
                    await expect(
                        page.get_by_role(
                            "textbox",
                            name="向 Uno 提问",
                        ),
                    ).to_have_value("对照「青山」")
                    print("UNO_PREVIEW_PASS", args.engine)
                elif not page.is_closed():
                    print(
                        "Uno preview ready. Close the window to exit.",
                        flush=True,
                    )
                    await page.wait_for_event("close", timeout=0)
            else:
                report = await _journey(page, api, address, capture)
                report.update(
                    await _chat_control(page, address, args.engine, errors),
                )
                print("UNO_BROWSER_PASS", args.engine, json.dumps(report))
        except Exception:
            if not page.is_closed():
                await capture("error")
                print("PAGE_ERRORS", str(errors)[:600], flush=True)
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--archive", type=Path, required=True)
    install = parser.add_mutually_exclusive_group()
    install.add_argument(
        "--install-ui",
        action="store_true",
        help="Upload from the real plugin management page.",
    )
    install.add_argument(
        "--preinstalled",
        action="store_true",
        help="Start with the ZIP already installed and verify discovery.",
    )
    parser.add_argument(
        "--engine",
        choices=("chromium", "webkit"),
        default="chromium",
    )
    parser.add_argument("--channel", help="Installed Chromium channel")
    parser.add_argument(
        "--research",
        action="store_true",
        help="Also verify the project research and follow-up flow (Uno 0.3+).",
    )
    preview = parser.add_mutually_exclusive_group()
    preview.add_argument(
        "--preview",
        action="store_true",
        help="Try the isolated UI.",
    )
    preview.add_argument(
        "--check-preview",
        action="store_true",
        help="Check the preview data and the shared-topic action headlessly.",
    )
    args = parser.parse_args()
    if args.channel and args.engine != "chromium":
        parser.error("--channel requires Chromium")
    args.dist = args.dist.resolve()
    args.archive = args.archive.resolve(strict=True)
    if not (args.dist / "index.html").is_file():
        parser.error("Build console/dist with npm run build:prod first.")
    if args.screens:
        args.screens = args.screens.resolve()
        args.screens.mkdir(exist_ok=True, parents=True)
    previous = Path.cwd()
    with tempfile.TemporaryDirectory(
        prefix="uno-",
        ignore_cleanup_errors=True,
    ) as folder:
        try:
            asyncio.run(run(Path(folder).resolve(), args))
        finally:
            logging.shutdown()
            os.chdir(previous)


if __name__ == "__main__":
    main()
