# -*- coding: utf-8 -*-
"""Install the old ZIP, update it in place, then exercise 2.0 in Chrome.

Use the actual offline Console server, its catalog ZIP verifier, plugin
lifecycle, storage and frontend. Only the external model responses are
scripted. Live provider checks are separate (check_uno_external.py --agent).
"""

from __future__ import annotations

import argparse
import asyncio
from contextlib import contextmanager
import hashlib
import json
import logging
import os
from pathlib import Path
import tempfile
from unittest.mock import patch
from uuid import uuid4
from zipfile import ZipFile

from playwright.async_api import expect

from check_uno_plugin import _fresh_page
from uno_fixture import PROJECT, host


def version(path):
    with ZipFile(path) as package:
        return json.loads(package.read("uno/plugin.json"))["version"]


async def get(api, path):
    response = await api.get("/api/uno/" + path)
    response.raise_for_status()
    return response.json()


async def post(api, path, data):
    response = await api.post("/api/uno/" + path, json=data)
    response.raise_for_status()
    return response.json()


async def done(api, key):
    async with asyncio.timeout(45):
        while True:
            job = await get(api, "missions/" + key)
            if job["status"] not in {"queued", "running"}:
                assert job["status"] == "completed", [
                    (s["kind"], s["status"], s["code"]) for s in job["steps"]
                ]
                return job
            await asyncio.sleep(0.2)


async def upgrade(api, archive, report):
    from qwenpaw.app.routers.plugins import ReplacePluginRequest
    from qwenpaw.plugins.downloaded_updates import queue_downloaded_plugin

    initial = await get(api, "overview")
    if report["base"].startswith("1."):
        assert not initial.get("agent_enabled")
    else:
        assert initial["agent_enabled"]
    scope = initial["scope_revision"]
    question = {"question": "青山项目的记忆"}
    answer = await post(api, "ask", question)
    assert answer["items"]
    book = await post(
        api,
        "threads",
        {
            "operation": "keep",
            "scope_revision": scope,
            "expected": 0,
            "turns": [{"request": question, "result": answer}],
        },
    )
    job = await post(
        api,
        "missions",
        {
            "request_id": uuid4().hex,
            "scope_revision": scope,
            "goal": "青山项目的原始记录",
            "steps": [
                {
                    "kind": "research",
                    "agent_id": "default",
                    "instruction": "青山项目",
                },
            ],
        },
    )
    old = await done(api, job["id"])
    oldpath = f"missions/{old['id']}/export/md?version={old['version']}"
    original = await api.get("/api/uno/" + oldpath)
    original.raise_for_status()
    assert b"18%" in original.content
    plan = ReplacePluginRequest(
        plugin_id="uno",
        installed_version=report["base"],
        version=report["version"],
        source="https://ugsci-download.oss-cn-beijing.aliyuncs.com/files/plugins/bundle/uno/"
        + archive.name,
        sha256=report["sha256"],
    )
    assert queue_downloaded_plugin(plan, archive)
    response = await api.post(
        "/api/plugins/replace",
        json=plan.model_dump(),
        timeout=150,
    )
    report["upgrade_status"] = response.status_code
    if not response.is_success:
        raise RuntimeError(
            f"Upgrade failed: {response.status_code} {response.text[:400]}",
        )
    async with asyncio.timeout(60):
        while True:
            response = await api.get("/api/uno/overview")
            if response.is_success and response.json().get("agent_enabled"):
                if response.json()["scope_revision"] != scope:
                    break
            await asyncio.sleep(0.25)
    active = await get(api, "threads")
    assert active["active"] == book["active"]
    history = await get(
        api,
        f"threads/{book['active']}?version={active['version']}",
    )
    assert history["turns"][0]["request"]["question"] == question["question"]
    assert history["turns"][0]["result"]["items"] == answer["items"]
    current = await get(api, "missions/" + job["id"])
    # The host-scoped tag is regenerated when the plugin is reloaded. Both
    # receipts must use their own live overview, all durable fields must match.
    assert old["scope_revision"] == scope
    assert current["scope_revision"] == response.json()["scope_revision"]
    report["renewed_scope"] = scope != current["scope_revision"]
    expected = {**old, "scope_revision": current["scope_revision"]}
    if expected != current:
        report["upgrade_differences"] = {
            key: [expected.get(key), current.get(key)]
            for key in set(expected) | set(current)
            if expected.get(key) != current.get(key)
            or key not in expected
            or key not in current
        }
    assert expected == current
    updated = await api.get("/api/uno/" + oldpath)
    assert updated.is_success and updated.content == original.content
    report.update(restored_chat=True, restored_job=True, same_export=True)
    print("UNO_UPGRADE_VERIFIED", flush=True)


def _decision(data):
    question = data["question"]
    if "进度" in question:
        assert len(data["recent_tasks"]) == 1
        assert "id" not in data["recent_tasks"][0]
        value = {"kind": "task", "task": 1}
    elif "README" in question:
        value = {"kind": "dispatch"}
    elif question == "只看下一步":
        assert data["has_context"] and data["report_selected"]
        assert "测量方法和温度" not in str(data)
        value = {
            "kind": "detail",
            "section": "actions",
            "section_quote": "下一步",
        }
    elif "表格" in question:
        # A model may confuse the report with source 1.
        value = {"kind": "table", "source": 1}
    elif "Word" in question:
        value = {
            "kind": "deliver",
            "topic": "青山项目",
            "format": "docx",
            "requirements": ["一页 Word 简报", "写清下一步"],
        }
    else:
        value = {
            "kind": "answer",
            "text": "另一个问题也可以继续处理。",
        }
    return value


@contextmanager
def protocol(report):
    from qwenpaw.agents import model_factory
    from qwenpaw.config.config import ModelSlotConfig
    from qwenpaw.providers.openai_provider import OpenAIProvider
    from qwenpaw.providers.provider import ModelInfo
    from qwenpaw.providers.provider_manager import ProviderManager

    registry = ProviderManager.get_instance()
    provider = OpenAIProvider(
        id="test-remote",
        name="Test remote",
        base_url="https://agent.example/v1",
        is_custom=True,
        api_key="synthetic",
        chat_model="OpenAIChatModel",
        models=[
            ModelInfo(id="test-chat", name="Test chat", max_input_length=8192),
        ],
    )
    original = registry.active_model
    registry.custom_providers[provider.id] = provider
    registry.active_model = ModelSlotConfig(
        provider_id=provider.id,
        model="test-chat",
    )
    calls = report["protocol_calls"] = []
    release = asyncio.Event()

    async def create(*, agent_id, agent_config):
        assert not agent_config.running.llm_retry_enabled

        async def respond(messages):
            data = json.loads(messages[-1].content[0].text)
            assert "unrelated-owner" not in str(data)
            if "roster" in data:
                calls.append("decision")
                value = _decision(data)
            elif "evidence" in data:
                calls.append(agent_id)
                item = next(
                    i for i in data["evidence"] if "孔隙度" in i["excerpt"]
                )
                assert len({i["expert"] for i in data["evidence"]}) == 1
                await asyncio.wait_for(release.wait(), timeout=90)
                value = {
                    "points": [
                        {
                            "quote": item["excerpt"],
                            "source": item["source"],
                            "text": item["excerpt"],
                        },
                    ],
                }
            elif "matched_phrases" in data:
                calls.append("review")
                value = {
                    "action": "finish",
                    "reason": "两组读数都已列出，样品与温度仍待核对。",
                }
            else:
                calls.append("write")
                assert all("draft" in record for record in data["inputs"])
                return (
                    "# 青山项目孔隙度简报\n"
                    "## 读数差异\n测试条件待核实，暂不下结论。\n"
                    "| 专家 | 原始记录 |\n|---|---|\n"
                    "| 地质建模 | 孔隙度为 18% |\n"
                    "| 数据复核 | 孔隙度为 21% |\n"
                    "## 下一步\n核对样品、测量方法和温度。"
                )
            return json.dumps(value, ensure_ascii=False)

        return respond, None

    try:
        with patch.object(
            model_factory,
            "create_model_and_formatter_async",
            create,
        ):
            yield release
    finally:
        release.set()
        registry.active_model = original
        registry.custom_providers.pop(provider.id, None)


async def run_and_pause(page, api, report, release, capture, say, button):
    reply = await say(
        "请把青山项目的两组孔隙度对照整理成一页 Word 简报，写清下一步。",
    )
    receipt = reply["mission"]
    assert receipt["id"] == reply["request_id"]
    assert all(
        text in reply["result"]["answer"]
        for text in (
            "地质建模",
            "数据复核",
            "青山项目",
            "一页 Word 简报",
            "写清下一步",
        )
    )
    card = page.get_by_role("region", name="协作任务")
    await expect(card).to_be_visible()
    await capture("running")
    other = await say("以后先给结论，再列依据。")
    assert "另一个问题" in other["result"]["answer"]
    current = await say("刚才简报的进度怎么样了？")
    assert current["related"]["id"] == receipt["id"] and not current["mission"]
    await expect(button("打开原协作任务")).to_be_visible()
    report["live_task_reference"] = True
    await button("暂停任务").click()
    await expect(button("继续任务")).to_be_visible(timeout=12000)
    async with page.expect_response(
        lambda r: r.url.endswith(f"/api/uno/missions/{receipt['id']}/actions")
        and r.request.method == "POST"
        and r.request.post_data_json["action"] == "resume",
    ) as event:
        await button("继续任务").click()
    resumed = await event.value
    assert resumed.ok, await resumed.text()
    release.set()
    job = await done(api, receipt["id"])
    return card, job


async def check_delivery(page, card, say, button, capture, screens):
    await expect(card.get_by_text("已完成验收", exact=True)).to_be_visible(
        timeout=25000,
    )
    await card.get_by_text("查看交付正文", exact=True).click()
    await expect(
        card.get_by_role("heading", name="青山项目孔隙度简报", exact=True),
    ).to_be_visible()
    await expect(card).to_contain_text("18%")
    await expect(card).to_contain_text("21%")
    await expect(card).to_contain_text("相差 3 个百分点")
    await expect(card).to_contain_text("已查到 4 条记录")
    await expect(card).to_contain_text("Word 已回读核对")
    await expect(card).to_contain_text("1 张表（含表头共 3 行）")
    await capture("reviewed")
    async with page.expect_download(timeout=30000) as event:
        await card.get_by_role("button", name="下载交付文件").click()
    download = await event.value
    path = screens / "Uno-brief.docx"
    await download.save_as(path)
    with ZipFile(path) as package:
        xml = package.read("word/document.xml").decode()
        assert "18%" in xml and "21%" in xml and "两组读数都已列出" not in xml
        assert "3 个百分点" in xml and "<w:tblHeader" in xml
    await button("追问这份报告").click()
    table = await say("把这份报告整理成表格")
    rows = table["result"]["table"]["rows"]
    assert len(rows) == len(table["result"]["items"]) == 4
    assert {row[1] for row in rows} == {"地质建模", "数据复核"}
    assert all(any(v in r[-1] for r in rows) for v in ("18%", "21%"))
    sections = table["result"]["report_tables"]
    assert any(s["columns"] == ["专家", "原始记录"] for s in sections)
    content = str(sections)
    assert all(
        term in content
        for term in (
            "暂不下结论",
            "3 个百分点",
            "下一步",
            "核对样品、测量方法和温度",
        )
    )
    first = page.get_by_role("table", name="报告表格 1", exact=False)
    await expect(first).to_contain_text("暂不下结论")
    await first.scroll_into_view_if_needed()
    await capture("report-tables")
    await page.set_viewport_size({"width": 390, "height": 844})
    await expect(first).to_be_visible()
    assert await first.evaluate(
        "table=>table.scrollWidth<=table.parentElement.clientWidth+1",
    )
    table_element = page.get_by_role("table", name="答复表格")
    await expect(table_element).to_be_visible()
    assert await table_element.evaluate(
        "table=>table.scrollWidth<=table.parentElement.clientWidth+1",
    )
    await capture("mobile")
    assert await page.evaluate(
        "document.documentElement.scrollWidth<=innerWidth",
    )
    await page.set_viewport_size({"width": 1440, "height": 900})
    await check_selected_section(page, say, capture)
    return download


async def check_selected_section(page, say, capture):
    focus = await say("只看下一步")
    assert "核对样品、测量方法和温度" in focus["result"]["answer"]
    assert "18%" not in focus["result"]["answer"]
    again = await say("把它转成表格")
    section = again["result"]["report_tables"]
    assert not again["result"].get("table")
    assert len(section) == 1 and section[0]["caption"] == "下一步"
    assert section[0]["rows"] == [["核对样品、测量方法和温度。"]]
    steps = page.get_by_role("table", name="报告表格 1 · 下一步", exact=True)
    await expect(steps).to_contain_text("核对样品、测量方法和温度")
    await steps.scroll_into_view_if_needed()
    await capture("follow-up-section")


async def exercise(page, api, address, capture, report, release, options):
    box = page.get_by_role("textbox", name="向 Uno 提问")
    button = lambda name: page.get_by_role("button", name=name, exact=True)
    await page.goto(address + "/uno", wait_until="commit")
    await expect(box).to_be_editable(timeout=60000)
    if options.previous:
        await expect(
            page.get_by_text("青山项目的记忆", exact=True).first,
        ).to_be_visible()
    await button("自动协作").click()
    await expect(
        page.get_by_text("test-remote / test-chat", exact=True),
    ).to_be_visible()
    await page.get_by_role("checkbox", name="允许使用工作记忆").check()
    await capture("permission")
    await button("开启本次自动协作").click()
    await expect(button("关闭自动协作")).to_be_visible()

    async def say(text):
        await box.fill(text)
        async with page.expect_response(
            lambda r: r.url.endswith("/api/uno/agent")
            and r.request.method == "POST",
            timeout=45000,
        ) as event:
            await button("发送").click()
        result = await event.value
        if not result.ok:
            report["same_scope_on_failure"] = (await get(api, "overview"))[
                "scope_revision"
            ] == result.request.post_data_json["scope_revision"]
        assert result.ok, (result.status, await result.text())
        return await result.json()

    card, job = await run_and_pause(
        page,
        api,
        report,
        release,
        capture,
        say,
        button,
    )
    download = await check_delivery(
        page,
        card,
        say,
        button,
        capture,
        options.screens,
    )
    await button("查看工作记忆").click()
    await expect(
        page.get_by_text("以后先给结论，再列依据", exact=True),
    ).to_be_visible()
    await capture("memory")
    await button("忘记 以后先给结论，再列依据").click()
    await expect(button("忘记 以后先给结论，再列依据")).to_have_count(0)
    assert [i["kind"] for i in (await get(api, "agent/memory"))["items"]] == [
        "project",
    ]
    await button("收起").click()
    count = len((await get(api, "missions"))["missions"])
    tool = await say("先读一下项目里的 README，然后跑测试")
    assert tool["result"]["suggestion"]["kind"] == "dispatch"
    assert not tool.get("mission")
    assert len((await get(api, "missions"))["missions"]) == count
    await capture("confirmation")
    await page.reload(wait_until="commit")
    await expect(button("自动协作")).to_be_visible(timeout=30000)
    await expect(button("关闭自动协作")).to_have_count(0)
    assert (await get(api, "missions/" + job["id"]))["version"] == job[
        "version"
    ]
    report.update(
        download=download.suggested_filename,
        finished=True,
        parallel_followup=True,
        section_followup=True,
        paused_resumed=True,
        scope_checked=True,
        forgotten=True,
        tool_draft_only=True,
        reload_unauthorized=True,
    )


async def run(stage, options):
    report = {
        "version": version(options.archive),
        "base": version(options.previous) if options.previous else None,
        "sha256": hashlib.sha256(options.archive.read_bytes()).hexdigest(),
        "mode": "offline scripted model, real installed plugin and Console",
        "finished": False,
    }
    try:
        async with host(
            stage,
            PROJECT / "console/dist",
            preview=False,
            archive=options.previous or options.archive,
            preinstalled=bool(options.previous),
        ) as (api, address, headers):
            from qwenpaw.__version__ import __version__

            report["host"] = __version__
            if options.previous:
                await upgrade(api, options.archive, report)
            with ZipFile(options.archive) as package:
                files = [p for p in package.namelist() if not p.endswith("/")]
                assert all(
                    (stage / "work/plugins" / p).read_bytes()
                    == package.read(p)
                    for p in files
                )
                report["identical_installed_files"] = len(files)
            with protocol(report) as release:
                async with _fresh_page(address, headers, options) as (
                    page,
                    errors,
                    capture,
                ):
                    report["browser"] = page.context.browser.version
                    report["errors"] = errors
                    actions = report["actions"] = []

                    def observe(response):
                        if (
                            "/api/uno/missions/" in response.url
                            and response.url.endswith("/actions")
                        ):
                            actions.append(
                                [
                                    response.request.post_data_json["action"],
                                    response.status,
                                ],
                            )

                    page.on("response", observe)
                    try:
                        await exercise(
                            page,
                            api,
                            address,
                            capture,
                            report,
                            release,
                            options,
                        )
                        assert not errors, errors
                    except Exception:
                        report["finished"] = False
                        await capture("incomplete")
                        raise
    finally:
        (options.screens / "observations.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2),
            "utf-8",
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--screens", type=Path, required=True)
    parser.add_argument("--channel", default="chrome")
    parser.set_defaults(engine="chromium", preview=False)
    options = parser.parse_args()
    options.screens = options.screens.resolve()
    options.screens.mkdir(parents=True, exist_ok=True)
    options.archive = options.archive.resolve(strict=True)
    if options.previous:
        options.previous = options.previous.resolve(strict=True)
    old = Path.cwd()
    with tempfile.TemporaryDirectory(
        prefix="uno-collaboration-",
        ignore_cleanup_errors=True,
    ) as folder:
        try:
            asyncio.run(run(Path(folder).resolve(), options))
        finally:
            logging.shutdown()
            os.chdir(old)
    print("UNO_COLLABORATION_PASS")


if __name__ == "__main__":
    main()
