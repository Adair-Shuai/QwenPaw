"""Check Petrel receipt labels and the read-only review path.

Runs offline by default. --host uses the 5173 shell with an in-memory UI
bundle. Both modes intercept all Petrel API requests, run the real debugger,
and substitute synthetic Ocean receipts. No running Petrel instance is needed.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[3]
UI = ROOT / "plugins/bundle/petrel/ui"
BASE = "http://127.0.0.1:5173"
ASSET = "/api/frontend_plugin/petrel/files/ui/dist/index.js"
sys.path.insert(0, str(ROOT))
from plugins.bundle.petrel import debugger, geology, studio


def script(host):
    """Use the local console React for the completely offline mount."""
    entry = """
const React = require('react');
const {createRoot} = require('react-dom/client');
window.QwenPaw = {
  host:{React,getApiUrl:path=>'/api'+path,getSelectedAgentId:()=>'test-agent'},
  menu:{add(){}},
  route:{add(_,spec){createRoot(document.getElementById('root')).render(React.createElement(spec.component))}}
};
require('../plugins/bundle/petrel/ui/src/index.jsx');
"""
    options = (
        {"entryPoints": [str(UI / "src/index.jsx")]}
        if host
        else {"stdin": {"contents": entry, "resolveDir": str(ROOT / "console")}}
    )
    build = """
const build = require("esbuild").buildSync;
const options=JSON.parse(process.argv[1]);
const compiled=build({...options,bundle:true,format:"iife",write:false,
  target:"es2020",loader:{".css":"text"},charset:"utf8"});
process.stdout.write(compiled.outputFiles[0].contents);
"""
    return subprocess.check_output(
        ["node", "-e", build, json.dumps(options)], cwd=ROOT / "console"
    )


def node(op, **params):
    return {"op": op, "params": params}


class Boundary:
    def __init__(self, host):
        self.project = "project-one"
        self.host = host
        self.script = script(host)
        self.ops = []
        self.errors = []
        self.fail = {}
        self.wrong_id = False
        self.status_body = None

    def dispatch(self, op, args, project, *unused, **kwargs):
        self.ops.append(op)
        if op in self.fail:
            code = self.fail.pop(op)
            return debugger.client.failure(code, "请复核原对象", op)
        cases = {
            "id": "wrong" if self.wrong_id else args.get("case_id"),
            "name": "示例方案",
            "verified": op == "cases.status",
            "running": True,
            "results_loaded": True,
        }
        results = {
            "cases.run": {**cases, "status": "run_requested"},
            "cases.export": {**cases, "status": "export_requested"},
            "cases.status": {**cases, "status": "inspected"},
            "workflows.run": {
                "id": "wf",
                "status": "runner_returned",
                "verified": False,
                "outputs": [{"name": "解释层面", "id": "s-123"}],
            },
            "commands.invoke": {
                "command_id": "Test.Command",
                "invoked": True,
                "verified": False,
            },
            "steps.run": {
                "step": args.get("step"),
                "invoked": True,
                "outputs": {"Result": 123.5},
                "requires_result_check": True,
            },
            "surfaces.plane": {
                "id": "surface1",
                "name": "平面",
                "verified": True,
                "sample_count": 99,
            },
            "surfaces.area": {
                "id": "surface1",
                "in_3d": False,
                "area": 4000,
                "unit": "Ocean native",
            },
            "properties.derive": {
                "id": "property1",
                "name": "派生孔隙度",
                "verified": True,
                "unit": "Ocean native",
                "stats": {
                    "total_cells": 80,
                    "visited_cells": 80,
                    "valid": 70,
                    "missing": 10,
                    "mean": 0.234,
                    "partial": False,
                },
            },
            "geology.check": {
                "kind": "wells",
                "run_id": args.get("checkpoint"),
                "sha256": "a" * 64,
                "ready": True,
                "transfer_status": "ready",
                "verified": False,
            },
        }
        assert op in results, op
        return {"ok": True, "project": project, "result": results[op]}

    def route(self, route):
        req = route.request
        path = urlsplit(req.url).path
        if path == ASSET:
            return route.fulfill(body=self.script, content_type="text/javascript")
        if path == "/petrel" and not self.host:
            return route.fulfill(
                body='<meta charset="utf-8"><div id="root"></div>'
                f'<script src="{ASSET}"></script>',
                content_type="text/html",
            )
        if path.startswith("/api/petrel/"):
            op = path.rsplit("/", 1)[-1]
            if op == "schema":
                return route.fulfill(json=studio.definition())
            if op == "instances" and req.method == "GET":
                return route.fulfill(json={"ok": True, "pids": [1234], "pinned": None})
            if op == "connection":
                return route.fulfill(
                    json={
                        "ok": True,
                        "bridge": {"pid": 1234},
                        "project": self.project,
                        "result": {
                            "open": True,
                            "writable": True,
                            "name": "模拟测试工程",
                        },
                    }
                )
            if op == "library" and req.method == "GET":
                return route.fulfill(json={"ok": True, "result": []})
            if op in ("execute", "debug"):
                body = req.post_data_json
                assert body["project"] == self.project
                with (
                    patch.object(debugger.client, "request", self.dispatch),
                    patch.object(geology, "request", self.dispatch),
                    patch.object(studio, "check_permissions", return_value=None),
                ):
                    if op == "debug":
                        reply = debugger.debug(body, "test-agent")
                    else:
                        assert body["read_only"] is True
                        assert len(body["steps"]) == 1
                        assert body["steps"][0]["op"] == "cases.status"
                        self.status_body = body
                        reply = studio.run(**body, agent_id="test-agent")
                return route.fulfill(json=reply)
            self.errors.append(path)
        elif self.host and req.url.startswith(BASE + "/") and req.method == "GET":
            return route.continue_()
        route.abort()


def run(host, output):
    server = Boundary(host)
    if output:
        output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1440, "height": 930},
            service_workers="block",
        )
        page.route("**/*", server.route)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.set_default_timeout(8000)
        root = page.locator(".pt-root")
        cards = root.locator(".pt-step")
        state = root.locator(".pd-state")
        alert = root.get_by_role("alert", name="待核实写入")
        history = root.locator(".pd-history")

        def btn(name):
            return root.get_by_role("button", name=name, exact=True)

        def load(steps, points=None):
            btn("我的草稿").click()
            doc = {"steps": steps, "breakpoints": points or []}
            root.locator(".pt-catalog textarea").fill(json.dumps(doc))
            btn("导入工作台").click()
            expect(cards).to_have_count(len(steps))

        def viewport(name, width):
            page.set_viewport_size({"width": width, "height": 860})
            settle_layout(root)
            assert root.evaluate(
                """el => [el,...el.querySelectorAll('.pd-evidence,.pd-case,.pt-debug')]
                .every(child=>child.scrollWidth <= child.clientWidth+2)"""
            )
            if output:
                root.screenshot(path=str(output / f"{name}-{width}.png"))

        try:
            page.goto(BASE + "/petrel", wait_until="domcontentloaded")
            expect(btn("提交确认")).to_be_enabled(timeout=60000)
            case = "case-" + "a" * 80
            flow = [
                node("cases.run", case_id=case),
                node("workflows.run", workflow_id="wf", bindings={}),
                node("commands.invoke", command_id="Test.Command"),
                node(
                    "steps.run",
                    step="GetSurfaceArea",
                    parameters={"Surface": {"id": "plane"}, "In3D": True},
                ),
                node("cases.export", case_id="second-case"),
            ]
            load(flow, [2])
            btn("按断点运行").click()
            expect(state).to_contain_text("第 2 步前")
            expect(cards.first).to_contain_text("模拟已提交")
            expect(cards.first.locator(".pt-meta")).not_to_contain_text("已完成")
            check = btn("只读查询模拟状态")
            check.click()
            expect(cards.first).to_contain_text("运行中")
            expect(cards.first).to_contain_text("旧任务")
            assert server.status_body == {
                "project": server.project,
                "read_only": True,
                "steps": [node("cases.status", case_id=case)],
            }
            expect(state).to_contain_text("第 2 步前")
            expect(history.locator(">summary")).to_contain_text("1 条")
            viewport("status", 390)
            server.wrong_id = True
            check.click()
            expect(cards.first).to_contain_text("与原模拟方案不符")
            expect(cards.first.locator(".pd-case")).not_to_contain_text("运行中")
            server.wrong_id = False
            assert server.ops == ["cases.run", "cases.status", "cases.status"]
            btn("继续").click()
            expect(state).to_contain_text("本次执行结束")
            expect(cards.nth(1)).to_contain_text("工作流已返回")
            expect(cards.nth(1)).to_contain_text("解释层面 s-123")
            expect(cards.nth(2)).to_contain_text("命令已触发")
            expect(cards.nth(3)).to_contain_text("原生步骤已调用")
            expect(cards.nth(3)).to_contain_text("Result 123.5")
            expect(cards.nth(4)).to_contain_text("导出已请求")
            expect(root.locator(".pt-debug")).to_contain_text("5 项待核实")
            expect(history.locator(">summary")).to_contain_text("5 条")
            history.locator(">summary").click()
            expect(history).not_to_contain_text("成功")
            expect(history).to_contain_text("模拟已提交")
            history.locator(">summary").click()
            viewport("receipts", 1440)
            server.project = "project-two"
            btn("检测连接").click()
            expect(check).to_have_count(0)
            expect(history).to_have_count(0)
            assert server.ops[3:] == [s["op"] for s in flow[1:]]

            # The new project cannot inherit a previous project's literal ID.
            cards.first.click()
            expect(root.get_by_label("模拟方案 ID", exact=True)).to_have_value("")
            root.get_by_label("模拟方案 ID", exact=True).fill(case)
            btn("按断点运行").click()
            expect(state).to_contain_text("第 2 步前")
            cards.first.click()
            root.get_by_label("模拟方案 ID", exact=True).fill("edited-case")
            expect(check).to_have_count(0)
            expect(history).to_have_count(0)

            root.get_by_label("套用模板").select_option("plane")
            btn("提交确认").click()
            expect(cards.first).to_contain_text("已回读验证")
            expect(cards.first).to_contain_text("节点 99")
            expect(cards.last).to_contain_text("4000")
            load(
                [
                    node(
                        "properties.derive",
                        name="Example",
                        property_id="p",
                        scale=1,
                        offset=0,
                    )
                ]
            )
            btn("提交确认").click()
            expect(cards.first).to_contain_text("已回读验证")
            expect(cards.first).to_contain_text("有效 70")
            expect(cards.first).to_contain_text("均值 0.234")

            load([flow[0]])
            server.fail["cases.run"] = "CASE_UNVERIFIED"
            btn("提交确认").click()
            expect(alert).to_be_visible()
            expect(btn("仅重试第 1 步")).to_have_count(0)
            check.click()
            expect(root.locator(".pd-error")).to_contain_text("运行中")
            expect(btn("提交确认")).to_be_disabled()
            assert server.ops[-2:] == ["cases.run", "cases.status"]
            btn("已核实，重置调试").click()
            expect(alert).to_have_count(0)

            # Keep a failed read retryable and refuse to trust a write
            # returning a different case from its bound upstream reference.
            load(
                [
                    node("cases.status", case_id="bound"),
                    node("cases.run", case_id={"$id": 1}),
                    flow[1],
                ]
            )
            server.fail["cases.status"] = "OCEAN_ERROR"
            btn("提交确认").click()
            btn("仅重试第 1 步").click()
            expect(state).to_contain_text("第 2 步前")
            expect(cards.first).to_contain_text("已查询方案状态")
            server.wrong_id = True
            btn("继续").click()
            expect(root.locator(".pd-error")).to_contain_text("INVALID_RECEIPT")
            expect(alert).to_be_visible()
            server.wrong_id = False
            check.click()
            expect(root.locator(".pd-error")).to_contain_text("运行中")
            assert server.status_body["steps"] == [
                node("cases.status", case_id="bound")
            ]
            assert server.ops[-4:] == [
                "cases.status",
                "cases.status",
                "cases.run",
                "cases.status",
            ]
            btn("已核实，重置调试").click()
            expect(alert).to_have_count(0)

            plane = next(
                t for t in studio.definition()["templates"] if t["id"] == "plane"
            )
            for step, code in [
                (flow[3], "OCEAN_ERROR"),
                (plane["steps"][0], "COMMIT_UNVERIFIED"),
            ]:
                load([step])
                server.fail[step["op"]] = code
                btn("提交确认").click()
                expect(root.locator(".pd-error")).to_contain_text(code)
                expect(alert).to_be_visible()
                expect(btn("仅重试第 1 步")).to_have_count(0)
                btn("已核实，重置调试").click()
                expect(alert).to_have_count(0)

            selection = {
                "dataset": "geo-0123456789abcdef",
                "kind": "wells",
                "checkpoint": "fedcba9876543210",
            }
            load(
                [
                    node("geology.check", **selection, expect="ready"),
                    node("geology.import", **selection),
                ],
                [2],
            )
            btn("按断点运行").click()
            expect(state).to_contain_text("第 2 步前")
            server.fail["geology.import"] = "GEOLOGY_IMPORT_ERROR"
            btn("继续").click()
            expect(root.locator(".pd-error")).to_contain_text("GEOLOGY_IMPORT_ERROR")
            expect(alert).to_contain_text("残留对象")
            expect(btn("仅重试第 2 步")).to_have_count(0)
            expect(btn("仅运行当前")).to_be_disabled()
            history.locator(">summary").click()
            expect(history).to_contain_text("待查残留")
            history.locator(">summary").click()
            viewport("review", 390)
            cards.first.click()
            btn("仅运行当前").click()
            expect(history.locator(">summary")).to_contain_text("3 条")
            expect(alert).to_be_visible()
            page.reload(wait_until="domcontentloaded")
            expect(alert).to_contain_text("残留对象", timeout=60000)
            expect(btn("提交确认")).to_be_disabled()
            assert server.ops[-3:] == [
                "geology.check",
                "geology.import",
                "geology.check",
            ]
            assert not server.errors, server.errors
            print(
                "PASS receipt labels, read-only checks, pause, invalidation, write guards, mobile. Synthetic Ocean only."
            )
        except Exception:
            print("Calls", server.ops, "Errors", server.errors)
            if output and root.count():
                root.screenshot(path=str(output / "failed.png"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    run(args.host, args.output)
