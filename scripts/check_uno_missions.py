# -*- coding: utf-8 -*-
"""Exercise the packaged task desk and actual Office downloads in Chrome."""

import argparse
import asyncio
import json
import logging
import os
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.async_api import expect

from check_uno_board import _button, _model_requests
from check_uno_plugin import _fresh_page
from uno_fixture import PROJECT, host

GOAL = "调研「青山项目」，让地质建模分析岩心孔隙度，让数据复核核对实验条件，最后综合成一份报告并验收"


async def _verify_dispatch_consent(page, capture):
    await _button(page, "返回对话").click()
    box = page.get_by_role("textbox", name="向 Uno 提问")
    await box.fill("专家执行：查看当前项目的说明文件，列出启动步骤。")
    await _button(page, "发送").click()
    await page.get_by_label("执行专家", exact=True).select_option("default")
    button = _button(page, "确认交给专家")
    await expect(button).to_be_disabled()
    await page.get_by_role("checkbox", name="允许该专家在独立会话中执行此指令").check()
    await expect(button).to_be_enabled()
    await capture("dispatch")
    await page.get_by_role("textbox", name="执行指令").fill("重新核对说明。")
    await expect(button).to_be_disabled()


async def _preview_multi_expert(page, capture, posts, calls):
    box = page.get_by_role("textbox", name="向 Uno 提问")
    await box.fill(GOAL)
    await _button(page, "发送").click()
    goal = page.get_by_role("textbox", name="任务目标")
    await expect(goal).to_have_value(GOAL)
    await _button(page, "本地拆分").click()
    confirm = _button(page, "确认并执行")
    transfer = page.get_by_role("checkbox", name="允许跨专家传递所选结果", exact=True)
    await expect(transfer).to_be_visible(timeout=20000)
    await expect(transfer).not_to_be_checked()
    await expect(confirm).to_be_disabled()
    await transfer.check()
    await expect(confirm).to_be_enabled(timeout=20000)
    for i, kind in enumerate(
        ("research", "write", "write", "synthesize", "check"),
        1,
    ):
        await expect(
            page.get_by_label(f"步骤 {i} 类型", exact=True),
        ).to_have_value(kind)
    for i, j in [(2, 1), (3, 1), (4, 2), (4, 3), (5, 4)]:
        link = page.get_by_label(f"步骤 {i} 依赖步骤 {j}", exact=True)
        await expect(link).to_be_checked()
    await capture("mission-plan")
    assert not calls and posts == ["/api/uno/missions/plan"], posts
    await _button(page, "返回对话").click()
    await expect(box).to_have_value(GOAL)
    return box, goal, confirm, transfer


async def _verify_downloads(page, export):
    sizes = {}
    for ext in ("md", "docx", "xlsx", "pptx"):
        await page.get_by_label("导出格式", exact=True).select_option(ext)
        async with page.expect_download(timeout=20000) as event:
            await export.click()
        download = await event.value
        assert download.suggested_filename.endswith("." + ext)
        path = await download.path()
        if ext == "md":
            text = path.read_text(encoding="utf8")
            assert "18%" in text and "21%" in text
            assert "unrelated-owner" not in text
        else:
            with ZipFile(path) as z:
                assert not z.testzip()
        sizes[ext] = path.stat().st_size
    return sizes


async def _verify_recurring_run(api, page, capture, root):
    await _button(page, "定时运行").click()
    when = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%dT09:00")
    await page.get_by_label("首次执行时间", exact=True).fill(when)
    await page.get_by_label("运行频率", exact=True).select_option("daily")
    await _button(page, "确认定时运行").click()
    await expect(page.get_by_text("已核实最新安排。", exact=True)).to_be_visible()
    assert (await api.get(root + "/schedule")).json()["frequency"] == "daily"
    await capture("mission-schedule")
    await page.reload(wait_until="commit")
    await page.get_by_role("button", name="定时运行").click()
    await _button(page, "停止定时运行").click()
    await expect(page.get_by_text("已核实最新安排。", exact=True)).to_be_visible()
    assert (await api.get(root + "/schedule")).json()["frequency"] == "off"


async def projects(page, api, capture, original):
    await page.set_viewport_size({"width": 1440, "height": 900})
    await _button(page, "返回对话").click()
    await _button(page, "事项库").click()
    await _button(page, "青山项目").click()
    await _button(page, "编辑事项").click()
    for label, value in (
        ("事项名称", "青山 · 岩心复测"),
        ("长期目标", "核实两份孔隙度记录的采样对象与测试条件。"),
        ("事项笔记", "请分别保留 18% 和 21% 两个读数。温度待补充。"),
    ):
        await page.get_by_role("textbox", name=label).fill(value)
    await _button(page, "保存修改").click()
    heading = page.get_by_role("heading", name="青山 · 岩心复测")
    await expect(heading).to_be_visible()
    await page.reload(wait_until="commit")
    await expect(heading).to_be_visible()
    await expect(page.get_by_text("温度待补充。", exact=False)).to_be_visible()
    await _button(page, "交付文件").click()
    await capture("project-detail")
    await page.get_by_label("导出格式", exact=True).select_option("md")
    async with page.expect_download() as event:
        await _button(page, "下载交付文件").click()
    path = await (await event.value).path()
    assert original in path.read_text(encoding="utf-8")
    await page.set_viewport_size({"width": 390, "height": 844})
    await capture("project-mobile")
    widths = await page.locator("[data-uno]").evaluate(
        "(el) => [el.clientWidth, el.scrollWidth]",
    )
    assert widths[1] <= widths[0] + 1, widths
    await page.set_viewport_size({"width": 1440, "height": 900})
    await _button(page, "归档事项").click()
    await _button(page, "恢复事项").click()
    await _button(page, "发起新任务").click()
    goal = page.get_by_role("textbox", name="任务目标")
    await expect(goal).to_have_value("调研「青山项目」")
    await _button(page, "本地拆分").click()
    async with page.expect_response(
        lambda r: r.url.endswith("/api/uno/missions")
        and r.request.method == "POST",
    ) as response:
        await _button(page, "确认并执行").click()
    created = await (await response.value).json()
    await expect(_button(page, "下载交付文件")).to_be_enabled(timeout=30000)
    listings = (await api.get("/api/uno/projects")).json()["projects"]
    assert len(listings) == 1
    project = listings[0]
    assert project["title"] == "青山 · 岩心复测" and not project["archived"]
    assert set(project["mission_ids"]) == {original, created["id"]}
    assert (await response.value).request.post_data_json[
        "project_id"
    ] == project["id"]
    await _button(page, "返回对话跟进").click()
    await _button(page, "事项库").click()
    await expect(_button(page, project["title"])).to_be_visible()
    await capture("project-shelf")
    await _verify_dispatch_consent(page, capture)
    return {
        "project_id": project["id"],
        "missions": project["mission_ids"],
        "widths": widths,
        "dispatch_reconfirmed": True,
    }


async def exercise(api, address, headers, args, calls):
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        posts = []

        def record(request):
            path = urlsplit(request.url).path
            if request.method == "POST" and path.startswith("/api/uno/"):
                posts.append(path)

        page.on("request", record)
        await page.goto(address + "/uno", wait_until="commit")
        box, goal, confirm, transfer = await _preview_multi_expert(
            page,
            capture,
            posts,
            calls,
        )
        await box.fill("安排任务：调研「青山项目」")
        await _button(page, "发送").click()
        await expect(goal).to_have_value("调研「青山项目」")
        await _button(page, "本地拆分").click()
        await expect(confirm).to_be_enabled()
        await expect(transfer).to_have_count(0)
        await expect(page.get_by_label("步骤 2 类型", exact=True)).to_have_count(0)
        async with page.expect_response(
            address + "/api/uno/missions",
        ) as pending:
            await confirm.click()
        response = await pending.value
        assert response.ok
        job = (await response.json())["id"]
        root = "/api/uno/missions/" + job
        export = _button(page, "下载交付文件")
        await expect(export).to_be_enabled(timeout=30000)
        await capture("mission-complete")
        sizes = await _verify_downloads(page, export)
        await _verify_recurring_run(api, page, capture, root)
        await _button(page, "返回对话跟进").click()
        report = page.get_by_role("region", name="任务汇报")
        await expect(report).to_contain_text("18%")
        await capture("mission-chat")
        await _button(page, "查看交付与原文").click()
        await _button(page, "沿用分工再安排").click()
        await expect(goal).to_have_value("调研「青山项目」")
        await expect(confirm).to_be_enabled()
        await page.set_viewport_size({"width": 390, "height": 844})
        await capture("mission-mobile")
        width = await page.locator("[data-uno]").evaluate(
            "(el) => [el.clientWidth, el.scrollWidth]",
        )
        assert width[1] <= width[0] + 1, width
        assert not calls and not errors, (calls, errors)
        assert posts == [
            "/api/uno/missions/plan",
            "/api/uno/missions/plan",
            "/api/uno/missions",
            root + "/schedule",
            root + "/schedule",
        ], posts
        extra = {}
        if args.projects:
            extra = await projects(page, api, capture, job)
            assert not calls and not errors, (calls, errors)
            assert "/api/uno/dispatches" not in posts
        return {
            "projects": extra,
            "goal": GOAL,
            "steps": 5,
            "downloads": sizes,
            "mobile_width": width,
            "saved_and_stopped_schedule": True,
            "model_requests": len(calls),
            "reuse_did_not_start": True,
            "posts": posts,
        }


async def run(stage, args):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, address, headers):
        with _model_requests() as calls:
            return await exercise(api, address, headers, args, calls)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--screens", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--channel", default="chrome")
    parser.add_argument("--projects", action="store_true")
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
        prefix="uno-mission-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            result = asyncio.run(run(Path(tmp), options))
        finally:
            logging.shutdown()
            os.chdir(previous)
    options.report.write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("UNO_MISSION_UI_PASS")
