"""Exercise an in-memory Petrel UI bundle on the real 5173 host.

All Petrel requests are intercepted. The fixture never submits an operation
to a live bridge or sends input to a configured language model.
"""

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[3]
UI = ROOT / "plugins/bundle/petrel/ui"
URL = "http://127.0.0.1:5173/petrel"
ASSET = "**/api/frontend_plugin/petrel/files/ui/dist/index.js*"
sys.path.insert(0, str(ROOT))
from plugins.bundle.petrel import debugger, geology, library, studio


def bundle():
    script = """
const esbuild = require(require.resolve("esbuild",{paths:[process.cwd(),require("path").resolve("../../../../console")]}));
esbuild.build({entryPoints:["src/index.jsx"],bundle:true,format:"iife",write:false,
  target:"es2020",loader:{".css":"text"},charset:"utf8"}).then(r=>process.stdout.write(r.outputFiles[0].contents));
"""
    return subprocess.check_output(["node", "-e", script], cwd=UI)


class Boundary:
    def __init__(self):
        self.token = "test-session"
        self.writable = True
        self.attempts = []
        self.fail = {}
        self.errors = []
        self.session = ""
        self.hold = False
        self.drop_reply = False
        self.legacy = False
        self.pending = None
        self.calls = []

    def intercept(self, route):
        path = urlsplit(route.request.url).path.rsplit("/", 1)[-1]
        if path == "schema" and route.request.method == "GET":
            return route.fulfill(json=studio.definition())
        if path == "instances" and route.request.method == "GET":
            return route.fulfill(json={"ok": True, "pids": [1234], "pinned": None})
        if path == "library" and route.request.method in ("GET", "POST"):
            body = (
                route.request.post_data_json if route.request.method == "POST" else None
            )
            return route.fulfill(json=library.request("test-agent", body))
        if path == "connection":
            return route.fulfill(
                json={
                    "ok": True,
                    "bridge": {"pid": 1234},
                    "project": self.token,
                    "result": {
                        "open": bool(self.token),
                        "writable": self.writable,
                        "name": "调试沙箱",
                    },
                }
            )
        if path != "debug":
            self.errors.append("Unexpected Petrel request " + path)
            return route.abort()
        body = route.request.post_data_json
        self.attempts.append(body)
        i = body["index"]
        if self.session != body.get("session", "") and body.get("session"):
            self.errors.append("Unexpected debug session")

        def operation(op, args, project, *_args, **kwargs):
            self.calls.append((op, args, project))
            err = self.fail.pop(i, None)
            if err:
                return {
                    "ok": False,
                    "error": {"code": err, "message": "请核查目标操作", "target": op},
                }
            if op.startswith("geology."):
                return {
                    "ok": True,
                    "project": project,
                    "result": {
                        "stage": op,
                        "run_id": "test-run",
                        "elapsed_s": 602.4,
                        "summary": {
                            "active_cells": 128,
                            "passed": True,
                            "warnings": ["井点覆盖不足"],
                        },
                    },
                }
            return {
                "ok": True,
                "project": project,
                "result": {"id": "test-object-" + str(i)},
            }

        # Run the real in-process debugger, including permission preflight,
        # binding, fingerprint invalidation and replay prevention. Never allow
        # the transport or the filesystem-based modeling kernel to run.
        with (
            patch.object(geology, "request", operation),
            patch.object(studio, "check_permissions", return_value=None),
            patch.object(debugger.client, "request", operation),
        ):
            response = debugger.debug(body, "test-agent")
        if "session" in response:
            self.session = response["session"]
        if self.legacy:
            response.pop("supports_invalidation", None)
            if "invalidate_from" in body:
                self.errors.append("Unexpected new parameter on legacy server")
        if self.drop_reply:
            self.drop_reply = False
            return route.abort("failed")
        if self.hold:
            self.hold = False
            self.pending = (route, response)
            return
        route.fulfill(json=response)


def run(output):
    script = bundle()
    server = Boundary()
    if output:
        output.mkdir(parents=True, exist_ok=True)
    with (
        tempfile.TemporaryDirectory(prefix="petrel-debug-") as db,
        patch.object(geology, "root", return_value=Path(db)),
        sync_playwright() as p,
    ):
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1480, "height": 936},
            locale="zh-CN",
            service_workers="block",
        )
        page.set_default_timeout(14000)
        page.route(
            ASSET,
            lambda route: route.fulfill(body=script, content_type="text/javascript"),
        )
        page.route("**/api/petrel/**", server.intercept)
        page.on("pageerror", lambda err: server.errors.append(str(err)))
        prompts, confirmations = [], []

        def respond(dialog):
            if dialog.type == "prompt":
                return dialog.accept(prompts.pop(0))
            if "Petrel" in dialog.message or "重复执行" in dialog.message:
                accept = confirmations.pop(0) if confirmations else False
                return dialog.accept() if accept else dialog.dismiss()
            dialog.accept()

        page.on("dialog", respond)
        page.goto(URL, wait_until="domcontentloaded")
        root = page.locator(".pt-root")
        btn = lambda name: root.get_by_role("button", name=name, exact=True)
        field = lambda name: root.get_by_label(name, exact=True)
        cards = root.locator(".pt-step")
        status = root.locator(".pd-state")
        requests = server.attempts
        indices = lambda: [b["index"] for b in requests]
        try:
            expect(btn("离线试算")).to_be_enabled(timeout=60000)
            field("套用模板").select_option("inventory")
            cards.first.locator(".pt-step-title").press("F9")
            expect(btn("取消第 1 步断点")).to_have_attribute("aria-pressed", "true")
            btn("设置第 3 步断点").click()
            btn("保存").click()
            btn("按断点运行").click()
            expect(status).to_contain_text("第 1 步前")
            assert not requests
            btn("设置第 2 步断点").click()
            btn("继续").click()
            expect(status).to_contain_text("第 2 步前")
            assert indices() == [1] and requests[0]["end"] == 1
            field("每页数量").fill("12")
            expect(status).to_contain_text("第 2 步前")
            btn("取消第 2 步断点").click()
            btn("继续").click()
            expect(status).to_contain_text("第 3 步前")
            assert indices() == [1, 2] and requests[-1]["end"] == 2
            assert server.calls[-1][1]["limit"] == 12
            assert requests[1]["session"] == server.session
            assert all(b["read_only"] and not b["repeat"] for b in requests)
            assert all(set(s) == {"op", "params"} for s in requests[0]["steps"])
            btn("单步").click()
            expect(status).to_contain_text("第 4 步前")
            assert indices() == [1, 2, 3] and requests[-1]["end"] == 3
            field("起始步骤").select_option("4")
            field("结束步骤").select_option("6")
            server.fail[5] = "BAD_TARGET"
            btn("运行区间").click()
            expect(root.locator(".pd-error")).to_contain_text("BAD_TARGET")
            assert indices() == [1, 2, 3, 4, 5]
            btn("定位第 5 步").click()
            expect(cards.nth(4)).to_have_class(re.compile(r"selected.*invalid"))
            btn("仅重试第 5 步").click()
            expect(cards.nth(4)).to_contain_text("已完成")
            expect(status).to_contain_text("第 6 步前")
            assert indices() == [1, 2, 3, 4, 5, 5] and requests[-1]["end"] == 5
            root.locator(".pd-history>summary").click()
            root.locator(".pd-history details").first.locator("summary").click()
            expect(root.locator(".pd-history pre").first).to_contain_text(
                "test-object-5"
            )
            if output:
                root.screenshot(path=str(output / "debug-history.png"))
            root.locator(".pd-history>summary").click()
            cards.nth(3).click()
            field("每页数量").fill("12")
            expect(root.locator(".pd-complete")).to_have_count(3)
            btn("仅运行当前").click()
            expect(cards.nth(3)).to_contain_text("已完成")
            assert requests[-1]["index"] == requests[-1]["end"] == 4
            # Step 5 blocks preflight for 4..6. No step attempted yet, so
            # repair must resume at 4, never offer to run 5 out of sequence.
            cards.nth(4).click()
            field("每页数量").fill("0")
            before = len(server.calls)
            btn("运行区间").click()
            expect(root.locator(".pd-error")).to_contain_text("INVALID_ARGUMENT")
            expect(status).to_contain_text("第 4 步前")
            expect(btn("仅重试第 5 步")).to_have_count(0)
            assert len(server.calls) == before
            field("每页数量").fill("50")
            expect(btn("仅重试第 5 步")).to_have_count(0)
            btn("继续").click()
            expect(cards.last).to_contain_text("已完成")
            assert indices()[-3:] == [4, 5, 6] and len(server.calls) == before + 3
            cards.nth(3).click()
            server.token = "new-project"
            btn("检测连接").click()
            expect(root.locator(".pd-complete")).to_have_count(0)
            expect(root.locator(".pd-history")).to_have_count(0)
            btn("仅运行当前").click()
            expect(cards.nth(3)).to_contain_text("已完成")
            assert (
                not requests[-1].get("session")
                and requests[-1]["project"] == server.token
            )
            # Shortening a paused segment must bound both continuation and
            # single stepping. An explicit current-node action stays independent.
            field("起始步骤").select_option("2")
            btn("运行区间").click()
            expect(status).to_contain_text("第 3 步前")
            field("结束步骤").select_option("4")
            before = len(requests)
            btn("继续").click()
            expect(status).to_contain_text("执行结束")
            assert indices()[before:] == [3, 4] and requests[-1]["end"] == 4
            btn("单步").click()
            expect(status).to_contain_text("执行结束")
            assert indices()[before:] == [3, 4, 4]
            cards.last.click()
            btn("仅运行当前").click()
            expect(cards.last).to_contain_text("已完成")
            assert requests[-1]["index"] == requests[-1]["end"] == 6
            btn("运行区间").click()
            expect(status).to_contain_text("第 3 步前")
            field("起始步骤").select_option("4")
            expect(btn("继续")).to_have_count(0)
            prompts.append("新草稿")
            btn("另存为").click()
            btn("我的草稿").click()
            saved = root.locator(".pt-saved")
            expect(saved).to_have_count(2)
            saved.first.get_by_text("查看 JSON").click()
            text = root.locator(".pt-catalog textarea").input_value()
            assert json.loads(text)["breakpoints"] == [1, 3]
            assert (
                "test-object" not in text
                and server.token not in text
                and server.session not in text
            )
            prompts.extend(["副本", "改名后"])
            saved.first.get_by_text("复制").click()
            expect(saved).to_have_count(3)
            saved.first.get_by_text("改名").click()
            expect(saved.first).to_contain_text("改名后")
            with page.expect_download() as download:
                saved.first.get_by_text("下载").click()
            data = download.value.path().read_bytes()
            saved.first.get_by_text("删除").click()
            expect(saved).to_have_count(2)
            root.locator("input[type=file]").set_input_files(
                {"name": "again.json", "mimeType": "application/json", "buffer": data}
            )
            expect(field("流程名称")).to_have_value("改名后")
            cards.nth(2).get_by_label("上移").click()
            expect(btn("取消第 2 步断点")).to_be_visible()
            btn("保存").click()
            page.reload(wait_until="domcontentloaded")
            expect(btn("我的草稿")).to_be_enabled(timeout=60000)
            btn("我的草稿").click()
            saved.first.get_by_text("打开").click()
            expect(btn("取消第 2 步断点")).to_be_visible()
            expect(root.locator(".pd-complete")).to_have_count(0)

            # Real SQLite publication and revision checks, isolated from user data.
            btn("我的草稿").click()
            prompts.append("独立测试流程")
            btn("将当前流程存入库").click()
            record = root.locator(".pl-record").filter(has_text="独立测试流程")
            expect(record).to_contain_text("v1")
            record.get_by_text("载入工作台").click()
            expect(field("流程名称")).to_have_value("独立测试流程")
            btn("取消第 2 步断点").click()
            btn("我的草稿").click()
            btn("更新已打开的流程 · v1").click()
            expect(record).to_contain_text("v2")
            expect(record).to_contain_text("1 个断点")
            record.get_by_text("归档").click()
            expect(record).to_have_count(0)
            btn("查看归档").click()
            expect(record).to_contain_text("v3")
            record.get_by_text("恢复").click()
            expect(record).to_have_count(0)
            btn("返回流程库").click()
            expect(record).to_contain_text("v4")
            record.get_by_text("载入工作台").click()
            expect(root.locator(".pt-breakpoint.on")).to_have_count(1)

            # Removing one of two identical rows, undoing and swapping them
            # must not make the deleted node's object ID available to a link.
            duplicate = {"op": "surfaces.area", "params": {"surface_id": "literal"}}
            linked = {"op": "surfaces.area", "params": {"surface_id": {"$id": 3}}}
            sequence = [{"op": "project.info"}, duplicate, duplicate, linked]
            btn("我的草稿").click()
            root.locator(".pt-catalog textarea").fill(json.dumps(sequence))
            btn("导入工作台").click()
            btn("调试").click()
            btn("运行区间").click()
            expect(root.locator(".pd-complete")).to_have_count(4)
            assert server.calls[-1][1]["surface_id"] == "test-object-3"
            cards.nth(1).get_by_label("删除第 2 步").click()
            expect(root.locator(".pd-complete")).to_have_count(1)
            expect(cards.last).to_contain_text("引用第 2 步")
            btn("撤销").click()
            expect(cards.last).to_contain_text("引用第 3 步")
            expect(root.locator(".pd-complete")).to_have_count(1)
            before = len(requests)
            cards.last.click()
            btn("仅运行当前").click()
            expect(root.locator(".pd-error")).to_contain_text("MISSING_DEPENDENCY")
            assert len(requests) == before
            cards.nth(1).click()
            btn("仅运行当前").click()
            expect(root.locator(".pd-complete")).to_have_count(2)
            assert requests[-1]["invalidate_from"] == 2
            cards.nth(2).get_by_label("上移").click()
            expect(root.locator(".pd-complete")).to_have_count(1)
            btn("仅运行当前").click()
            expect(root.locator(".pd-complete")).to_have_count(2)
            assert requests[-1]["invalidate_from"] == 2

            # A server from before invalidate_from may still report a stale
            # success. Do not revive the removed row or submit its object ID.
            server.legacy = True
            btn("我的草稿").click()
            root.locator(".pt-catalog textarea").fill(
                json.dumps([*sequence, {"op": "wells.list"}])
            )
            btn("导入工作台").click()
            btn("调试").click()
            btn("运行区间").click()
            expect(root.locator(".pd-complete")).to_have_count(5)
            cards.nth(1).get_by_label("删除第 2 步").click()
            expect(root.locator(".pd-complete")).to_have_count(1)
            cards.last.click()
            server.hold = True
            btn("仅运行当前").click()
            expect(btn("本步后暂停")).to_be_visible()
            pending, response = server.pending
            pending.fulfill(json={**response, "completed": [1, 2, 4]})
            expect(cards.last).to_contain_text("已完成")
            expect(root.locator(".pd-complete")).to_have_count(2)
            before = len(requests)
            cards.nth(2).click()
            btn("仅运行当前").click()
            expect(root.locator(".pd-error")).to_contain_text("MISSING_DEPENDENCY")
            assert len(requests) == before
            server.legacy = False

            # A temporarily invalid JSON string still contains a positional
            # reference. Deleting the source must not retarget it to its sibling.
            raw = [
                {"op": "surfaces.area", "params": {"surface_id": "A"}},
                {"op": "surfaces.area", "params": {"surface_id": "B"}},
                {
                    "op": "workflows.run",
                    "params": {
                        "workflow_id": "wf",
                        "bindings": {"Surface": {"$id": 1}},
                    },
                },
            ]
            btn("我的草稿").click()
            root.locator(".pt-catalog textarea").fill(json.dumps(raw))
            btn("导入工作台").click()
            cards.last.click()
            bindings = field("工作流变量 · JSON")
            bindings.fill('{"Surface":{"$id":1},}')
            btn("删除第 1 步").click()
            expect(root.locator(".pt-notice")).to_contain_text("先修正第 3 步")
            expect(cards).to_have_count(3)
            expect(bindings).to_have_value('{"Surface":{"$id":1},}')
            escaped = r'{"Surface":{"\u0024i\u0064":1},}'
            bindings.fill(escaped)
            btn("删除第 1 步").click()
            expect(root.locator(".pt-notice")).to_contain_text("先修正第 3 步")
            expect(cards).to_have_count(3)
            expect(bindings).to_have_value(escaped)
            bindings.fill('{"Scale":')
            btn("删除第 1 步").click()
            expect(cards).to_have_count(2)
            expect(bindings).to_have_value('{"Scale":')
            btn("撤销").click()
            expect(cards).to_have_count(3)
            expect(bindings).to_have_value('{"Scale":')
            bindings.fill('{"Surface":{"$id":1}}')
            btn("删除第 1 步").click()
            expect(cards).to_have_count(2)
            assert json.loads(bindings.input_value())["Surface"]["$id"] == 0
            btn("提交确认").click()
            expect(root.locator(".pd-error")).to_contain_text("INVALID_REFERENCE")
            assert len(requests) == before
            bindings.fill("{")
            btn("删除第 2 步").click()
            expect(cards).to_have_count(1)

            # Single-step preflight failed before the paused node ran. Repair
            # must keep both the original cursor and the selected upper bound.
            field("套用模板").select_option("inventory")
            btn("设置第 3 步断点").click()
            field("结束步骤").select_option("4")
            btn("运行区间").click()
            expect(status).to_contain_text("第 3 步前")
            field("每页数量").fill("0")
            btn("单步").click()
            expect(root.locator(".pd-error")).to_contain_text("INVALID_ARGUMENT")
            expect(status).to_contain_text("第 3 步前")
            field("每页数量").fill("9")
            expect(status).to_contain_text("第 3 步前")
            before = len(requests)
            btn("继续").click()
            expect(status).to_contain_text("执行结束")
            assert indices()[before:] == [3, 4] and requests[-1]["end"] == 4

            # Lose the response to the very first write, including its session.
            # Reloading or opening another template must not unblock the write.
            field("套用模板").select_option("plane")
            server.drop_reply = True
            confirmations.append(True)
            before = len(requests)
            btn("提交确认").click()
            warning = root.get_by_role("alert", name="待核实写入")
            expect(warning).to_contain_text("原第 1 步 创建规则面")
            expect(root.locator(".pd-error")).to_contain_text("HTTP_ERROR")
            assert indices()[before:] == [1] and not requests[-1]["session"]
            assert requests[-1]["end"] == 2
            expect(btn("仅运行当前")).to_be_disabled()
            expect(btn("提交确认")).to_be_disabled()
            btn("运行区间").click()
            expect(root.locator(".pt-notice")).to_contain_text("请先核实")
            assert indices()[before:] == [1]
            field("套用模板").select_option("inventory")
            btn("调试").click()
            btn("仅运行当前").click()
            expect(cards.first).to_contain_text("已完成")
            expect(warning).to_be_visible()
            assert requests[-1]["read_only"]
            page.reload(wait_until="domcontentloaded")
            expect(warning).to_be_visible(timeout=60000)
            expect(btn("提交确认")).to_be_disabled()
            confirmations.extend([False, True])
            btn("已核实，重置调试").click()
            expect(warning).to_be_visible()
            btn("已核实，重置调试").click()
            expect(warning).to_have_count(0)
            expect(btn("提交确认")).to_be_enabled()
            assert indices()[before:] == [1, 1]

            # No bridge is touched. A blocked dependency must never cause
            # automatic replay, and repeating a confirmed write must be opt-in.
            field("套用模板").select_option("plane")
            btn("调试").click()
            before = len(requests)
            cards.last.click()
            btn("仅运行当前").click()
            expect(root.locator(".pd-error")).to_contain_text("MISSING_DEPENDENCY")
            assert len(requests) == before
            btn("查看上游第 1 步").click()
            confirmations.extend([False, True, True, True])
            btn("仅运行当前").click()
            assert len(requests) == before
            btn("仅运行当前").click()
            expect(cards.first).to_contain_text("已完成")
            assert not requests[-1]["read_only"] and not requests[-1]["repeat"]
            token = server.session
            # A failed read must not discard the preceding write's receipt
            # or replay protection when reconnecting to the same project.
            cards.last.click()
            server.fail[2] = "BRIDGE_OFFLINE"
            btn("仅运行当前").click()
            expect(root.locator(".pd-error")).to_contain_text("BRIDGE_OFFLINE")
            expect(cards.first).to_contain_text("已完成")
            expect(btn("仅重试第 2 步")).to_be_disabled()
            btn("检测连接").click()
            expect(btn("仅重试第 2 步")).to_be_enabled()
            assert indices()[before:] == [1, 2]
            btn("仅重试第 2 步").click()
            expect(cards.last).to_contain_text("已完成")
            assert indices()[before:] == [1, 2, 2]
            assert requests[-1]["session"] == token
            assert server.calls[-1][1]["surface_id"] == "test-object-1"
            cards.first.click()
            btn("仅运行当前").click()
            expect(root.locator(".pd-error")).to_contain_text("REPEAT_CONFIRM_REQUIRED")
            assert len(requests) == before + 4 and not requests[-1]["repeat"]
            btn("确认重新执行第 1 步").click()
            expect(status).to_contain_text("执行结束")
            assert len(requests) == before + 5 and requests[-1]["repeat"]
            cards.last.click()
            btn("仅运行当前").click()
            expect(cards.last).to_contain_text("已完成")
            assert requests[-1]["read_only"] and requests[-1]["index"] == 2
            assert server.calls[-1][1]["surface_id"] == "test-object-1"
            cards.first.click()
            field("I 向间距").fill("7")
            expect(root.locator(".pd-complete")).to_have_count(0)
            server.fail[1] = "OUTCOME_UNKNOWN"
            confirmations.append(True)
            btn("仅运行当前").click()
            expect(root.locator(".pd-error")).to_contain_text("OUTCOME_UNKNOWN")
            expect(btn("仅重试第 1 步")).to_have_count(0)
            server.writable = False
            btn("检测连接").click()
            expect(btn("检测连接")).to_be_enabled()
            expect(btn("仅运行当前")).to_be_disabled()
            server.token = ""
            btn("检测连接").click()
            expect(root.locator(".pt-status")).to_contain_text("未打开工程")
            btn("我的草稿").click()
            root.locator(".pt-catalog textarea").fill(
                json.dumps(
                    {
                        "steps": [
                            {
                                "op": "geology.qc",
                                "params": {"dataset": "geo-0123456789abcdef"},
                            },
                            {
                                "op": "geology.export",
                                "params": {
                                    "dataset": "geo-0123456789abcdef",
                                    "batch_name": "Demo",
                                    "restore_prefix": True,
                                },
                            },
                        ]
                    }
                )
            )
            btn("导入工作台").click()
            expect(btn("本地运行")).to_be_enabled()
            btn("调试").click()
            server.hold = True
            btn("运行区间").click()
            expect(btn("本步后暂停")).to_be_visible()
            btn("本步后暂停").click()
            pending, response = server.pending
            pending.fulfill(json=response)
            expect(status).to_contain_text("手动暂停")
            expect(cards.first).to_contain_text("602.4 秒")
            expect(cards.first).to_contain_text("活动网格 128")
            cards.first.locator(".pd-summary summary").click()
            expect(cards.first).to_contain_text("井点覆盖不足")
            expect(field("导出时还原横坐标前缀")).to_have_value("true")
            btn("继续").click()
            expect(cards.last).to_contain_text("已完成")
            assert requests[-1]["project"] == "" and requests[-1]["read_only"]
            assert server.calls[-1][1]["batch_name"] == "Demo"
            assert not server.errors and not prompts and not confirmations, (
                server.errors
            )
            for width in (1030, 412):
                page.set_viewport_size({"width": width, "height": 810})
                settle_layout(root)
                assert root.evaluate("(x)=>x.scrollWidth <= x.clientWidth+2")
                if output:
                    root.screenshot(path=str(output / f"debug-{width}.png"))
            print(
                "PASS 5173 + Python debugger, first breakpoint, step, pause, continue, range, retry, history, draft reuse, invalidation, offline QC, write guards. No live Petrel requests."
            )
        except Exception:
            if output and root.count():
                root.screenshot(path=str(output / "debug-error.png"), timeout=3000)
            print("Browser errors", server.errors, "Debug requests", indices())
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
