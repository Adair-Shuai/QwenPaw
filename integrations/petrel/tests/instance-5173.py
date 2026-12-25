"""Select a page-local Petrel PID, with all Petrel routes intercepted.

Offline by default. --host mounts the same in-memory bundle in the 5173 shell.
Only synthetic candidates and Ocean operations are used in either mode.
"""

import argparse
import json
import runpy
import time
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).with_name("receipts-5173.py")))
studio, node = shared["studio"], shared["node"]
A, B = 823701, 982719
PID = "x-petrel-pid"


class Instances(shared["Boundary"]):
    def __init__(self, host):
        super().__init__(host)
        self.requests = []
        self.connections = []
        self.pids = [A, B]
        self.pinned = None
        self.old = False
        self.wrong = False
        self.gone = False
        self.conflict = False
        self.hold = False
        self.waiting = None

    def route(self, route):
        req = route.request
        path = urlsplit(req.url).path
        if not path.startswith("/api/petrel/"):
            return super().route(route)
        op = path.removeprefix("/api/petrel/")
        pid = req.headers.get(PID)
        self.requests.append((op, pid))
        if op == "schema" and self.old:
            schema = studio.definition()
            del schema["capabilities"]["instances"]
            return route.fulfill(json=schema)
        if op == "instances":
            return route.fulfill(
                json={"ok": True, "pids": self.pids, "pinned": self.pinned}
            )
        if op == "connection":
            self.connections.append(pid)
            if self.conflict:
                return route.fulfill(
                    status=409,
                    json={
                        "detail": {
                            "code": "PETREL_PID_PINNED",
                            "message": "实例已被环境锁定。",
                            "target": "X-Petrel-Pid",
                        }
                    },
                )
            if self.gone:
                return route.fulfill(
                    json={
                        "ok": False,
                        "error": {
                            "code": "BRIDGE_OFFLINE",
                            "reason": "instance_unavailable",
                            "submitted": False,
                            "target": pid,
                            "message": "所选实例已退出。",
                        },
                    }
                )
            if self.old:
                assert not pid
                return super().route(route)
            assert pid in (str(A), str(B))
            self.project = "project-a" if pid == str(A) else "project-b"
            response = {
                "ok": True,
                "project": self.project,
                "bridge": {"pid": 0 if self.wrong else int(pid)},
                "result": {
                    "open": True,
                    "name": "现场工程" if pid == str(A) else "测试工程",
                    "writable": True,
                },
            }
            if self.hold:
                self.waiting = (route, response)
                return
            return route.fulfill(json=response)
        if op == "preview":
            return route.fulfill(json=studio.preview(req.post_data_json["steps"]))
        if op == "plan":
            return route.fulfill(json=studio.pipeline.plan(req.post_data_json["steps"]))
        if op == "datasets":
            return route.fulfill(json={"ok": True, "result": []})
        if op == "debug":
            assert pid == str(A if self.project == "project-a" else B)
            assert "pid" not in req.post_data_json
        return super().route(route)


def run(host, output):
    assert studio.definition()["capabilities"]["instances"] is True
    server = Instances(host)
    if output:
        output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1440, "height": 910},
            service_workers="block",
        )
        page.route("**/*", server.route)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        prompts = []

        def accept(dialog):
            prompts.append(dialog.message)
            dialog.accept()

        page.on("dialog", accept)
        page.set_default_timeout(9000)
        root = page.locator(".pt-root")
        chooser = root.get_by_label("Petrel 实例 PID", exact=True)
        status = root.locator(".pt-status")
        note = root.locator(".pt-instance-note")

        def btn(text):
            return root.get_by_role("button", name=text, exact=True)

        def go():
            page.goto(shared["BASE"] + "/petrel", wait_until="domcontentloaded")
            expect(btn("检测连接")).to_be_enabled(timeout=60000)

        def snap(label, width):
            page.set_viewport_size({"width": width, "height": 890})
            settle_layout(root)
            assert root.evaluate(
                """el=>[el,...el.querySelectorAll('.pt-instance,.pt-top')]
              .every(n=>n.scrollWidth<=n.clientWidth+2)"""
            )
            if output:
                root.screenshot(path=str(output / f"{label}-{width}.png"))

        try:
            go()
            expect(chooser).to_have_value("")
            expect(note).to_contain_text("选择目标")
            expect(btn("提交确认")).to_be_disabled()
            btn("离线试算").click()
            expect(root.locator(".pt-result")).to_contain_text("离线试算完成")
            assert server.connections == []
            snap("choose", 390)
            chooser.select_option(str(A))
            expect(status).to_have_text("现场工程")
            assert server.connections == [str(A)]
            assert server.requests[-2:] == [
                ("instances", str(A)),
                ("connection", str(A)),
            ]
            start = len(server.requests)
            btn("地质建模").click()
            expect(root.get_by_label("本机资料总目录")).to_be_visible()
            btn("我的草稿").click()
            steps = [
                node("cases.status", case_id="old-case"),
                node("cases.run", case_id={"$id": 1}),
                node(
                    "workflows.run",
                    workflow_id="old-wf",
                    bindings={"Surface": {"id": "old-surface"}, "Scale": 2.1},
                ),
                node(
                    "steps.run",
                    step="GetSurfaceArea",
                    parameters={"Surface": {"id": "old-plane"}, "In3D": True},
                ),
                node(
                    "geology.check",
                    dataset="geo-0123456789abcdef",
                    kind="grid",
                    checkpoint="0123456789abcdef",
                ),
            ]
            entry = root.locator(".pt-catalog textarea")
            entry.fill(
                json.dumps({"name": "跨实例草稿", "steps": steps, "breakpoints": [2]})
            )
            btn("导入工作台").click()
            btn("校验流程").click()
            expect(root.locator(".pt-result")).to_contain_text("校验通过")
            btn("按断点运行").click()
            expect(root.locator(".pd-state")).to_contain_text("第 2 步前")
            assert set(server.requests[start:]) == {
                (op, str(A)) for op in ("datasets", "library", "plan", "debug")
            }
            server.hold = True
            chooser.select_option(str(B))
            expect(chooser).to_be_disabled()
            expect(status).not_to_have_text("现场工程")
            expect(root.locator(".pd-history")).to_have_count(0)
            expect(btn("继续")).to_have_count(0)
            expect(root.locator(".pd-complete")).to_have_count(0)
            expect(btn("取消第 2 步断点")).to_be_visible()
            expect(root.locator(".pt-notice")).to_contain_text("已清除原工程对象 ID")
            deadline = time.monotonic() + 5
            while server.waiting is None and time.monotonic() < deadline:
                page.wait_for_timeout(20)
            assert server.waiting
            route, reply = server.waiting
            route.fulfill(json=reply)
            server.hold = False
            expect(status).to_have_text("测试工程")
            expect(chooser).to_be_enabled()
            snap("selected", 390)
            btn("我的草稿").click()
            btn("导出当前步骤").click()
            doc = json.loads(entry.input_value())
            assert doc["breakpoints"] == [2] and len(doc["steps"]) == 5
            params = [s["params"] for s in doc["steps"]]
            assert params[0]["case_id"] == ""
            assert params[1]["case_id"] == {"$id": 1}
            assert params[2] == {
                "workflow_id": "",
                "bindings": {"Surface": {"id": ""}, "Scale": 2.1},
            }
            assert params[3]["parameters"] == {"Surface": {"id": ""}, "In3D": True}
            assert params[4] == steps[4]["params"]
            assert (
                str(A) not in entry.input_value() and str(B) not in entry.input_value()
            )
            btn("工作台").click()
            btn("保存").click()
            assert server.requests[-1] == ("library", str(B))
            server.pids = [A]
            btn("检测连接").click()
            expect(note).to_contain_text("不会改连")
            expect(chooser).to_have_value(str(B))
            btn("检测连接").click()
            expect(btn("检测连接")).to_be_enabled()
            assert server.connections == [str(A), str(B)]
            expect(btn("仅运行当前")).to_be_disabled()
            server.wrong = True
            chooser.select_option(str(A))
            expect(note).to_contain_text("进程号与选择不符")
            expect(status).to_have_text("离线模式")
            server.wrong = False
            server.gone = True
            btn("检测连接").click()
            expect(note).to_contain_text("所选实例已退出")
            server.gone = False
            server.conflict = True
            btn("检测连接").click()
            expect(note).to_contain_text("环境锁定")
            server.conflict = False
            server.pids = [A, B]
            btn("检测连接").click()
            expect(status).to_have_text("现场工程")
            # The host can change project while keeping the exact same PID.
            btn("我的草稿").click()
            entry.fill(json.dumps({"steps": [steps[0]], "breakpoints": [1]}))
            btn("导入工作台").click()
            case = root.get_by_label("模拟方案 ID", exact=True)
            expect(case).to_have_value("old-case")
            server.fail["cases.status"] = "PROJECT_MISMATCH"
            btn("仅运行当前").click()
            expect(status).to_have_text("离线模式")
            expect(case).to_have_value("")
            expect(btn("取消第 1 步断点")).to_be_visible()
            btn("检测连接").click()
            expect(status).to_have_text("现场工程")
            expect(case).to_have_value("")
            root.get_by_label("套用模板").select_option("plane")
            server.fail["surfaces.plane"] = "COMMIT_UNVERIFIED"
            btn("提交确认").click()
            warning = root.get_by_role("alert", name="待核实写入")
            expect(warning).to_be_visible()
            assert "PID " + str(A) in prompts[-1]
            chooser.select_option(str(B))
            expect(status).to_have_text("测试工程")
            expect(warning).to_be_visible()
            expect(btn("提交确认")).to_be_disabled()
            stored = page.evaluate(
                """JSON.stringify([localStorage,sessionStorage]
                .flatMap(s => Object.entries(s).filter(([k])=>k.startsWith('petrel.'))))"""
            )
            assert str(A) not in stored and str(B) not in stored
            previous = list(server.connections)
            go()
            expect(chooser).to_have_value("")
            expect(warning).to_be_visible()
            assert previous == server.connections
            btn("已核实，重置调试").click()
            server.pinned = B
            go()
            expect(chooser.locator(f'option[value="{A}"]')).to_be_disabled()
            assert previous == server.connections
            chooser.select_option(str(B))
            expect(status).to_have_text("测试工程")
            expect(chooser).to_be_disabled()
            server.pinned = None
            server.pids = [A]
            go()
            expect(chooser).to_have_value(str(A))
            expect(status).to_have_text("现场工程")
            assert server.connections[-1] == str(A)
            server.pids = []
            previous = list(server.connections)
            go()
            expect(chooser).to_have_count(0)
            expect(btn("离线试算")).to_be_enabled()
            expect(btn("提交确认")).to_be_disabled()
            assert previous == server.connections
            server.old = True
            go()
            expect(status).to_have_text("模拟测试工程")
            assert server.requests[-2:] == [("schema", None), ("connection", None)]
            assert server.ops == ["cases.status", "cases.status", "surfaces.plane"]
            assert not server.errors, server.errors
            print(
                "PASS PID isolation, header scope, identity mismatch, reconnect, draft and pending write guards. Synthetic instances only."
            )
        except Exception:
            print("Requests", server.requests, "Errors", server.errors)
            if output and root.count():
                root.screenshot(path=str(output / "instance-failed.png"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    run(args.host, args.output)
