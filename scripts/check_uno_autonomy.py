# -*- coding: utf-8 -*-
"""Production Uno adaptive runs on an isolated host with real browser I/O.

The default protocol fixture drives a real clock tool, inspection, two draft
revisions and a user clarification. With a loopback model, a text-only run
tests the model's unmodified decision against an incomplete assignment.
"""

import argparse
import asyncio
import hashlib
import json
import logging
import os
from pathlib import Path
import secrets
from tempfile import TemporaryDirectory

from playwright.async_api import expect

import check_uno_tool_plan as plan
from check_uno_board import _button, _model_requests
from check_uno_dispatch import _configure, dispatch_model
from check_uno_plugin import _fresh_page
from check_uno_tool_plan import (
    BASE,
    _authorize,
    _confirmation,
    _monitor,
    _packet,
    _post,
    _preview,
)
from uno_fixture import PROJECT, host

GUIDE = "保留原始时刻，不换算时区。"
QUESTION = "是否需要换算时区？"
RECOVERY = "调研「青山项目」，让数据复核写一份测试简报"
NO_SOURCE = "no_such_project_6c11005f"
TITLE = "请让@数据复核 写一份样品登记简报，必须包含“进度”和“下一步”两个小标题"
INITIAL = "只输出以下两条记录，保持原文，不加小标题。\n1. 甲组已登记样品。\n2. 乙组计划复测样品。"


class Peer(plan.ClockProtocol):
    """For deterministic branch coverage only. The tool is run by QwenPaw."""

    def _recovery(self, packet):
        assert "仍需核对测试温度" in str(packet["inputs"])
        assert "甲线" not in str(packet) and "unrelated-owner" not in str(packet)
        if packet.get("goal") == RECOVERY:
            self.events.append("recovered_review")
            return {"content": '{"action":"finish","reason":"已标明待核实项。"}'}
        self.events.append("recovered_write")
        return {"content": "青山项目仍需核对测试温度。"}

    def _draft(self, key, packet):
        if "核查复查" in packet["instruction"]:
            self.events.append("compare")
            assert "请先核对" in str(packet)
            return {"content": f"已有记录中的时刻相同，均为 {self.stamp}。"}
        if key == 4:
            assert "已有记录中的时刻相同" in str(packet)
            self.events.append("rewrite")
            return {"content": f"核对稿。原始记录保留时刻 {self.stamp}。"}
        assert key == 7 and GUIDE in packet["instruction"]
        self.events.append("guided_revision")
        return {"content": f"最终交付。原始时刻为 {self.stamp}，未换算时区。"}

    def reply(self, data):
        messages = data["messages"]
        if data.get("tools") or any(m["role"] == "tool" for m in messages):
            return super().reply(data)
        packet = _packet(messages)
        if packet.get("goal") == RECOVERY or "测试简报" in packet.get(
            "instruction",
            "",
        ):
            return self._recovery(packet)
        if "review_step" not in packet:
            return super().reply(data)
        assert packet["expert"]["name"] == "数据复核"
        assert self.stamp and self.stamp in str(packet["inputs"])
        assert packet["goal"] == plan.GOAL and "unrelated-owner" not in str(
            messages,
        )
        key = packet["review_step"]
        if "instruction" in packet:
            return self._draft(key, packet)
        action, reason = {
            4: ("inspect", "请先核对综合记录和复核记录中的时刻是否一致。"),
            7: ("ask", QUESTION),
            9: ("finish", "已保留原始时刻，注明未换算时区。"),
        }[key]
        if key == 9:
            assert GUIDE in packet["guidance"]
            assert "最终交付" in str(packet["inputs"])
        self.events.append(action)
        return {
            "content": json.dumps(
                {"action": action, "reason": reason},
                ensure_ascii=False,
            ),
        }


async def _mobile(page, capture, panel):
    await page.set_viewport_size({"width": 390, "height": 844})
    await panel.scroll_into_view_if_needed()
    await capture("adaptive-mobile")
    width = await panel.evaluate(
        """el => {const {left,right}=el.getBoundingClientRect();
          return {left,right,client:el.clientWidth,
          scroll:el.scrollWidth,viewport:innerWidth};}""",
    )
    assert -1 <= width["left"] < width["right"] <= width["viewport"] + 1, width
    assert width["scroll"] <= width["client"] + 1, width
    await page.set_viewport_size({"width": 1440, "height": 900})
    return width


async def _enable(page, capture):
    field = page.get_by_role("checkbox", name="允许自主推进")
    await expect(field).not_to_be_checked()
    await field.check()
    limit = page.get_by_label("最多修订轮次", exact=True)
    await limit.select_option("1")
    panel = page.get_by_role("region", name="自主推进设置")
    await expect(panel).to_contain_text("最多新增 4 个模型步骤")
    await panel.scroll_into_view_if_needed()
    await capture("adaptive-choice")


async def _clarify_after_reload(
    api,
    page,
    address,
    capture,
    report,
    job,
    path,
    receipt,
):
    await page.goto(address + "/uno?mission=" + job, wait_until="commit")
    panel = page.get_by_role("region", name="自主推进记录")
    await expect(panel).to_contain_text(QUESTION, timeout=30000)
    await expect(_button(page, "继续执行")).to_have_count(0)
    await expect(_button(page, "下载交付文件")).to_have_count(0)
    await panel.scroll_into_view_if_needed()
    await capture("adaptive-question")
    await _button(page, "返回对话跟进").click()
    chat = page.get_by_role("region", name="任务汇报")
    await expect(chat).to_contain_text(QUESTION, timeout=20000)
    await capture("adaptive-chat")
    await _button(chat, "补充并继续").click()
    await expect(panel).to_contain_text(QUESTION, timeout=20000)
    report["mobile"] = await _mobile(page, capture, panel)
    await page.reload(wait_until="commit")
    await expect(panel).to_contain_text(QUESTION, timeout=30000)
    submit = _button(panel, "按补充修订一轮")
    await expect(submit).to_be_disabled()
    await panel.get_by_role("textbox").fill(GUIDE)
    guidance, queued = await _post(page, path, "按补充修订一轮")
    assert guidance == {
        "action": "guide",
        "guidance": GUIDE,
        "version": receipt["version"],
    }
    assert queued["id"] == job and queued["total"] == 9
    duplicate = await api.post(path, json=guidance)
    assert duplicate.status_code == 200 and duplicate.json()["id"] == job
    return panel


async def _verify_delivery(page, panel, peer, report, capture, field, calls):
    export = _button(page, "下载交付文件")
    await expect(export).to_be_enabled(timeout=30000)
    await expect(_button(page, "定时运行")).to_have_count(0)
    await panel.get_by_text("查看当前稿", exact=False).click()
    await expect(panel).to_contain_text("最终交付")
    await panel.scroll_into_view_if_needed()
    await capture("adaptive-complete")
    await page.get_by_label("导出格式", exact=True).select_option("md")
    async with page.expect_download(timeout=20000) as event:
        await export.click()
    content = (await (await event.value).path()).read_text("utf-8")
    assert content.index("最终交付") < content.index("核对稿") and "当前交付稿" in content
    assert peer.stamp in content and "用户补充" in content
    report["markdown_bytes"] = len(content.encode())
    report["single_tool_session"] = True
    await _button(page, "沿用分工再安排").click()
    await expect(field).not_to_be_checked()
    await expect(
        page.get_by_role("checkbox", name="允许专家执行以上工具指令"),
    ).not_to_be_checked()
    await expect(page.get_by_label("步骤 4 指令", exact=True)).to_have_count(0)
    assert len(calls) == 11


async def _exercise_tool(api, page, address, capture, calls, peer, report):
    from qwenpaw.app import task_store

    await page.goto(address + "/uno", wait_until="commit")
    proposal = await _preview(page, capture, calls, peer)
    field = page.get_by_role("checkbox", name="允许自主推进")
    await field.check()
    await _authorize(page, capture)
    await _enable(page, capture)
    body, created = await _post(page, BASE, "确认并执行")
    job = created["id"]
    assert body["auto_rounds"] == 1 and created["total"] == 4
    assert body["steps"] == proposal["steps"]
    assert body["dispatch_confirmations"] == [_confirmation(proposal)]
    assert created["autonomy"]["original_steps"] == 3
    # Leave Uno entirely. The server still owns the work.
    # Use a non-app document on the same origin. The test profile installs
    # language preferences via localStorage, unavailable on about:blank.
    await page.goto(address + BASE)
    assert not await page.locator("[data-uno]").count()
    duplicate = await api.post(BASE, json=body)
    assert duplicate.status_code == 200 and duplicate.json()["id"] == job
    receipt = report["question"] = await _monitor(api, job, report)
    assert receipt["status"] == "paused" and receipt["needs_input"], receipt
    assert receipt["total"] == receipt["completed"] == 7
    assert peer.events[-4:] == ["inspect", "compare", "rewrite", "ask"]
    assert receipt["autonomy"]["checkpoints"][0]["added"] == [5, 6, 7]
    assert receipt["steps"][6]["output"] == QUESTION
    assert len(calls) == 9
    first = receipt["steps"][0]
    assert first["tools"] == [plan.TOOL] and peer.stamp in first["output"]
    tasks, cursor = await task_store.list_tasks()
    assert not cursor and [r["task_id"] for r in tasks] == [first["task_id"]]
    path = BASE + "/" + job + "/actions"
    response = await api.post(
        path,
        json={"action": "resume", "version": receipt["version"]},
    )
    assert response.status_code == 409
    panel = await _clarify_after_reload(
        api,
        page,
        address,
        capture,
        report,
        job,
        path,
        receipt,
    )
    sub = report["guided"] = {}
    final = report["final"] = await _monitor(api, job, sub)
    assert final["steps"][:7] == receipt["steps"]
    assert final["status"] == "completed" and final["completed"] == 9
    assert all(s["attempt"] == 1 for s in final["steps"])
    assert final["autonomy"]["delivery"] == 8
    assert [c["decision"] for c in final["autonomy"]["checkpoints"]] == [
        "inspect",
        "ask",
        "finish",
    ]
    assert len(calls) == 11 and peer.events[-2:] == [
        "guided_revision",
        "finish",
    ]
    tasks, cursor = await task_store.list_tasks()
    assert not cursor and [r["task_id"] for r in tasks] == [first["task_id"]]
    assert (await api.post(BASE, json=body)).json() == final
    assert len(calls) == 11
    await _verify_delivery(page, panel, peer, report, capture, field, calls)


async def _repair(api, page, address, capture, calls, peer, report):
    """Fix an actual empty search in place without starting a second job."""
    before = len(calls)
    await page.goto(address + "/uno", wait_until="commit")
    await _button(page, "安排任务").click()
    await page.get_by_role("textbox", name="任务目标").fill(RECOVERY)
    _, proposal = await _post(page, BASE + "/plan", "本地拆分")
    assert len(proposal["steps"]) == 2, proposal
    await page.get_by_label("步骤 1 指令", exact=True).fill(NO_SOURCE)
    await page.get_by_role("checkbox", name="允许自主推进").check()
    body, created = await _post(page, BASE, "确认并执行")
    job = created["id"]
    path = BASE + "/" + job + "/actions"
    sub = report["targeted_repair"] = {}
    failed = await _monitor(api, job, sub)
    assert failed["status"] == "failed"
    assert failed["steps"][0]["code"] == "UNO_MISSION_NO_EVIDENCE"
    assert failed["review_model"] == "matched"
    await _button(page, "刷新任务状态").click()
    await _button(page, "调整步骤 1 的指令").click()
    field = page.get_by_role("textbox", name="调整步骤 1 的指令")
    await expect(field).to_have_value(NO_SOURCE)
    await field.fill("青山项目")
    edit, saved = await _post(page, path, "只保存本步")
    assert edit["action"] == "amend" and edit["step"] == 1
    assert saved["steps"][1:] == failed["steps"][1:]
    assert saved["status"] == "failed" and saved["id"] == job
    await expect(page.get_by_text("步骤 1 的指令已更新，尚未执行。")).to_be_visible()
    await page.reload(wait_until="commit")
    label = page.get_by_text("已调整 · 查看原指令")
    await label.click()
    await expect(page.get_by_text(NO_SOURCE, exact=True)).to_be_visible()
    await capture("adaptive-repair")
    assert len(calls) == before
    retry, _ = await _post(page, path, "重试步骤 1")
    assert retry == {"action": "retry", "version": saved["version"], "step": 1}
    final = await _monitor(api, job, sub)
    assert final["status"] == "completed" and final["id"] == job
    assert (await api.post(BASE, json=body)).json() == final
    assert len(calls) == before + 2
    assert peer.events[-2:] == ["recovered_write", "recovered_review"]
    sub["attempts"] = [s["attempt"] for s in final["steps"]]
    assert sub["attempts"] == [2, 1, 1]
    sub["previous_error"] = failed["steps"][0]["code"]
    sub["saved_without_execution"] = True
    sub["status"] = final["status"]


async def _exercise_model(api, page, address, capture, calls, report):
    await page.goto(address + "/uno", wait_until="commit")
    await _button(page, "安排任务").click()
    await page.get_by_role("textbox", name="任务目标").fill(TITLE)
    _, proposal = await _post(page, BASE + "/plan", "本地拆分")
    assert len(proposal["steps"]) == 1
    await page.get_by_label("步骤 1 指令", exact=True).fill(INITIAL)
    await _enable(page, capture)
    await page.get_by_label("必含文字（可选）", exact=True).fill("进度\n下一步")
    assert not calls
    body, created = await _post(page, BASE, "确认并执行")
    assert body["auto_rounds"] == 1
    final = report["final"] = await _monitor(api, created["id"], report)
    panel = page.get_by_role("region", name="自主推进记录")
    await _button(page, "刷新任务状态").click()
    await panel.scroll_into_view_if_needed()
    await capture("adaptive-model")
    assert final["status"] == "completed", [s["code"] for s in final["steps"]]
    await expect(panel).to_contain_text("已包含 进度")
    await expect(panel).to_contain_text("已包含 下一步")
    review = final["autonomy"]
    assert len(review["checkpoints"]) == 2 and review["delivery"] > 1
    assert review["checkpoints"][0]["local"]
    assert review["checkpoints"][-1]["decision"] == "finish"
    delivery = final["steps"][review["delivery"] - 1]["output"]
    assert "下一步" not in final["steps"][0]["output"]
    assert "进度" in delivery and "下一步" in delivery
    progress, upcoming = delivery.split("下一步", 1)
    assert "甲组" in progress and "登记" in progress
    assert "乙组" in upcoming and "复测" in upcoming
    assert "@数据复核" not in delivery and "必须包含" not in delivery
    assert len(calls) == len(final["steps"]) - 1
    await page.reload(wait_until="commit")
    await expect(_button(page, "下载交付文件")).to_be_enabled(timeout=30000)
    await panel.get_by_text("查看当前稿", exact=False).click()
    await expect(panel).to_contain_text("下一步")
    await capture("adaptive-model-complete")


async def exercise(api, address, headers, args, calls, peer=None):
    report = {
        "sha256": hashlib.sha256(args.archive.read_bytes()).hexdigest(),
        "model": args.model_id,
        "protocol_fixture": bool(peer),
    }
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        try:
            if peer:
                await _exercise_tool(
                    api,
                    page,
                    address,
                    capture,
                    calls,
                    peer,
                    report,
                )
                await _repair(api, page, address, capture, calls, peer, report)
            else:
                await _exercise_model(
                    api,
                    page,
                    address,
                    capture,
                    calls,
                    report,
                )
            assert not errors, errors
            report["passed"] = True
        except Exception:
            await capture("adaptive-error")
            raise
        finally:
            report["model_calls"] = len(calls)
            if peer:
                report["protocol_events"] = peer.events
            args.report.write_text(
                json.dumps(report, ensure_ascii=False, indent=2) + "\n",
                "utf-8",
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
            peer = Peer()
            key = secrets.token_urlsafe(32)
            async with plan.protocol_server(peer, key) as url:
                with dispatch_model(stage, url, plan.MODEL, key):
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
    args.model_id = args.model_id or plan.MODEL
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
        prefix="uno-flow-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            asyncio.run(launch(Path(tmp).resolve(), args, key))
        finally:
            logging.shutdown()
            os.chdir(previous)
    print("UNO_ADAPTIVE_PASS", args.model_id, flush=True)


if __name__ == "__main__":
    main()
