"""Isolated browser check of pinned preflights, using the real Python debugger.

All requests, including the entry page, are intercepted. The simulated exchange
changes only a string in memory and never opens model files or contacts Petrel.
"""

import argparse
import json
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

tops = runpy.run_path(str(Path(__file__).with_name("tops-5173.py")))
shared = tops["shared"]
RUN = tops["RUN"]
OTHER = "9" * 16


def step(action, expect=None, checkpoint=RUN, kind="wells"):
    params = {"dataset": tops["DATASET"], "checkpoint": checkpoint}
    if kind:
        params["kind"] = kind
    if expect:
        params["expect"] = expect
    return shared["node"]("geology." + action, **params)


class Exchange(tops["Boundary"]):
    def __init__(self):
        super().__init__(False)
        self.events = []
        self.submitted = []
        self.digest = "a" * 64
        self.bad_response = {}
        self.timeout = False

    def route(self, route):
        req = route.request
        if urlsplit(req.url).path == "/api/petrel/debug":
            body = req.post_data_json
            index = body["index"]
            op = body["steps"][index - 1]["op"]
            assert body["read_only"] is (op == "geology.check")
            assert req.headers["x-petrel-pid"] == "1234"
            self.events.append((index, body["end"], body["read_only"]))
            return shared["Boundary"].route(self, route)
        return super().route(route)

    def dispatch(self, op, args, project, agent, context):
        if op == "geology.import":
            expected = context.get("_ready_sha256")
            if expected and expected != self.digest:
                return {
                    "ok": False,
                    "error": {
                        "code": "STALE_INPUTS",
                        "message": "交换文件摘要已改变。",
                        "target": "geology.check",
                    },
                }
            if self.timeout:
                self.timeout = False
                return {
                    "ok": False,
                    "error": {
                        "code": "APPROVAL_TIMEOUT",
                        "message": "Approval expired.",
                        "target": op,
                    },
                }
            self.submitted.append((args["checkpoint"], expected))
        reply = super().dispatch(op, args, project, agent, context)
        reply["result"]["sha256"] = self.digest
        if op == "geology.check":
            reply["result"].update(self.bad_response)
        return reply


def run(output):
    server = Exchange()
    if output:
        output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1390, "height": 920},
            service_workers="block",
        )
        page.route("**/*", server.route)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        approvals = []

        def confirm(dialog):
            if "60 秒" in dialog.message:
                approvals.append(dialog.message)
            dialog.accept()

        page.on("dialog", confirm)
        page.set_default_timeout(7000)
        root = page.locator(".pt-root")
        cards = root.locator(".pt-step")
        inspector = root.locator(".pt-inspector")
        status = root.locator(".pd-state")
        failed = root.locator(".pd-error")

        def button(name):
            return root.get_by_role("button", name=name, exact=True)

        only = button("仅运行当前")
        ready = step("check", "ready")
        write = step("import")

        def load(steps):
            button("我的草稿").click()
            root.locator(".pt-catalog textarea").fill(json.dumps({"steps": steps}))
            button("导入工作台").click()
            expect(cards).to_have_count(len(steps))
            button("调试").click()
            expect(only).to_be_visible()

        def selected(n):
            expect(cards.nth(n - 1).locator(".pt-step-title")).to_have_attribute(
                "aria-current", "step"
            )

        def recheck():
            # A different selection must not redirect the repair or its retry.
            cards.nth(2).click()
            selected(3)
            n = len(server.events)
            dialogs = len(approvals)
            button("仅复查第 1 步").click()
            expect(status).to_contain_text("等待手动重试第 2 步")
            selected(2)
            assert server.events[n:] == [(1, 1, True)]
            assert not server.submitted and len(approvals) == dialogs
            expect(button("仅重试第 2 步")).to_be_enabled()

        try:
            page.goto(shared["BASE"] + "/petrel", wait_until="domcontentloaded")
            expect(root.locator(".pt-status")).to_have_text("测试工程")
            for steps, reason in [
                ([step("check", "status"), write], "必须允许导入"),
                ([step("check", "ready", OTHER), write], "批次与本组导入不一致"),
                ([ready, step("check", "verified"), write], "必须允许导入"),
                ([ready, write, write], "不能复用更早的预检"),
            ]:
                load(steps)
                cards.last.click()
                expect(only).to_be_disabled()
                expect(inspector).to_contain_text(reason)
            assert not server.events and not approvals
            # An unrelated group must not hide the actual preflight. Omitted
            # kind is the server's default surfaces group.
            load(
                [
                    step("check", "ready", kind=None),
                    ready,
                    step("import", kind="surfaces"),
                ]
            )
            cards.last.click()
            expect(only).to_be_disabled()
            button("前往第 1 步核对").click()
            selected(1)
            assert not server.events
            for bad in (
                {"sha256": "invalid"},
                {"run_id": OTHER},
                {"inventory_only": True},
            ):
                server.bad_response = bad
                cards.first.click()
                only.click()
                expect(button("检测连接")).to_be_enabled()
                cards.last.click()
                expect(only).to_be_disabled()
            server.bad_response = {}
            cards.first.click()
            only.click()
            expect(button("检测连接")).to_be_enabled()
            cards.last.click()
            expect(only).to_be_enabled()
            assert server.events == [(1, 1, True)] * 4 and not approvals
            # A blank check can also guard a pinned write when the actual
            # batch matches. Even without saved breakpoints, split the calls.
            load([step("check", "ready", ""), write, step("check", "verified")])
            button("运行区间").click()
            expect(status).to_contain_text("第 2 步前")
            assert not approvals and not server.submitted
            server.digest = "b" * 64
            button("继续").click()
            expect(failed).to_contain_text("STALE_INPUTS")
            expect(only).to_be_disabled()
            expect(button("仅重试第 2 步")).to_have_count(0)
            expect(inspector).to_contain_text("请先运行第 1 步")
            recheck()
            server.timeout = True
            button("仅重试第 2 步").click()
            expect(failed).to_contain_text("APPROVAL_TIMEOUT")
            selected(2)
            page.set_viewport_size({"width": 390, "height": 880})
            settle_layout(root)
            assert root.evaluate(
                """el=>[el,...el.querySelectorAll('.pt-debug,.pt-inspector')]
               .every(x=>x.scrollWidth<=x.clientWidth+2)"""
            )
            if output:
                root.locator(".pt-builder").screenshot(
                    path=str(output / "pinned-390.png")
                )
            recheck()
            button("仅重试第 2 步").click()
            expect(status).to_contain_text("第 3 步前")
            assert server.submitted == [(RUN, server.digest)] and len(approvals) == 3
            assert server.events[-5:] == [
                (2, 3, False),
                (1, 1, True),
                (2, 2, False),
                (1, 1, True),
                (2, 2, False),
            ]
            # Explicit standalone imports have no preflight to skip.
            load([write])
            expect(only).to_be_enabled()
            only.click()
            expect(status).to_contain_text("本次执行结束")
            assert server.submitted[-1] == (RUN, None) and len(approvals) == 4
            assert not server.errors, server.errors
            print(
                "PASS pinned preflight, exact batch and digest, stale lockout, read-only rechecks, targeted retries and standalone import."
            )
        except Exception:
            print("Calls", server.events, "Errors", server.errors)
            if output and root.count():
                root.screenshot(path=str(output / "pinned-error.png"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
