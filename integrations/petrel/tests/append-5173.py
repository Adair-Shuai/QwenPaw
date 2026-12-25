"""Offline React workbench and real Python planner/debugger, no services.

Every browser request is intercepted. Only synthetic datasets, AI responses
and native receipts are used, including approval failures.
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
studio, node = shared["studio"], shared["node"]
DATASET, RUN = tops["DATASET"], tops["RUN"]
OLD = "456789abcdef0123"
STAGES = (
    "wells trajectories logs surfaces constraints grid properties qc export".split()
)
KINDS = ["surfaces", "wells", "grid", "tops"]


def model(ai=False):
    rows = [node("geology." + s, dataset=DATASET) for s in STAGES]
    rows[3]["params"].update(top="d3-1", base="d4-1", nx=61, ny=71)
    rows[6]["params"].update(estimator="well_mean", neighbors=7)
    if ai:
        for row in rows[1:]:
            row["params"]["checkpoint"] = OLD
        rows[-1]["params"].update(well_tolerance_m=0.01, batch_name="AI_D3")
    return rows


class Boundary(tops["Boundary"]):
    def __init__(self):
        super().__init__(False)
        self.calls = []
        self.indices = []
        self.issue = None
        self.markers = 13
        self.wrong_run = False
        self.offline_schema = False

    def route(self, route):
        req = route.request
        path = urlsplit(req.url).path
        op = path.removeprefix("/api/petrel/")
        if path.startswith("/api/petrel/"):
            self.calls.append(op)
        if op == "schema" and self.offline_schema:
            data = studio.definition()
            data["operations"]["geology.check"]["fields"].pop("checkpoint")
            return route.fulfill(json=data)
        if op == "datasets" and req.method == "GET":
            row = dict(
                dataset=DATASET,
                name="示例",
                profile={"depths": ["d3-1", "d4-1"], "interval": ["d3-1", "d4-1"]},
                runs=[],
            )
            return route.fulfill(json={"ok": True, "result": [row]})
        if op == "model/plan":
            ai = req.post_data_json["mode"] == "ai"
            return route.fulfill(
                json=dict(
                    ok=True,
                    name="井控对照",
                    steps=model(ai),
                    breakpoints=[8, 9],
                    attempts=1,
                    model="示例",
                    **({"basis_run": OLD, "restart_at": 7} if ai else {}),
                )
            )
        if op == "plan":
            assert set(req.post_data_json) == {"steps"}
            steps = req.post_data_json["steps"]
            self.calls[-1] = f"plan/{len(steps)}"
            return route.fulfill(json=studio.pipeline.plan(steps))
        if op == "debug":
            data = req.post_data_json
            i = data["index"]
            row = data["steps"][i - 1]
            assert req.headers.get("x-petrel-pid") == "1234"
            assert data["read_only"] is (row["op"] != "geology.import")
            assert not data["repeat"]
            if i > 9:
                assert row["params"]["checkpoint"] == ""
                assert data["session"]
            self.indices.append(i)
            return shared["Boundary"].route(self, route)
        return super().route(route)

    def dispatch(self, op, args, project, agent, context):
        stage = op.split(".")[1]
        if stage in STAGES:
            result = {"stage": stage, "run_id": RUN, "summary": {"passed": True}}
            if stage == "export":
                result["well_station_qc"] = {
                    "mode": "adaptive",
                    "markers": self.markers,
                }
            return {"ok": True, "project": project, "result": result}
        if context.get(DATASET) != RUN or args.get("checkpoint") != RUN:
            self.errors.append("Not bound to the current export")
        if op == "geology.import" and context.get("_ready_sha256") != "c" * 64:
            self.errors.append("Missing verified check digest")
        if op == "geology.import" and self.issue:
            code, self.issue = self.issue, None
            if isinstance(code, dict):
                return {"ok": False, "error": code}
            return {
                "ok": False,
                "error": {
                    "code": code,
                    "target": "geology.check" if code == "STALE_INPUTS" else op,
                    "message": "Test interruption",
                },
            }
        reply = super().dispatch(op, args, project, agent, context)
        reply["result"]["sha256"] = "c" * 64
        if self.wrong_run:
            reply["result"]["run_id"] = OLD
        return reply


def run(output):
    server = Boundary()
    if output:
        output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1440, "height": 940},
            service_workers="block",
        )
        page.route("**/*", server.route)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        page.set_default_timeout(8500)
        root = page.locator(".pt-root")
        state = root.locator(".pd-state")
        cards = root.locator(".pt-step")
        selection = root.get_by_label("追加交接内容")
        entry = root.locator(".pt-catalog textarea")
        approve = []
        cancel = False

        def confirm(dialog):
            if "60 秒" in dialog.message:
                approve.append(dialog.message)
                if cancel:
                    return dialog.dismiss()
            dialog.accept()

        page.on("dialog", confirm)

        def btn(name):
            return root.get_by_role("button", name=name, exact=True)

        add = btn("追加 Petrel 交接")

        def go():
            page.goto(shared["BASE"] + "/petrel", wait_until="domcontentloaded")
            expect(btn("检测连接")).to_be_enabled()

        def open_draft(steps):
            btn("我的草稿").click()
            entry.fill(json.dumps(dict(name="示例", steps=steps)))
            btn("导入工作台").click()
            expect(cards).to_have_count(len(steps))

        def read():
            btn("我的草稿").click()
            btn("导出当前步骤").click()
            data = json.loads(entry.input_value())
            btn("工作台").click()
            return data

        def snap(label, width):
            page.set_viewport_size({"width": width, "height": 940})
            settle_layout(root)
            assert root.evaluate(
                """el=>[el,...el.querySelectorAll('.pt-builder,.pt-handoff,.pt-actions,.pt-debug')]
                .every(n=>n.scrollWidth<=n.clientWidth+2)"""
            ), label
            if output:
                root.locator(".pt-builder").screenshot(
                    path=str(output / f"{label}-{width}.png")
                )

        def append(count):
            old = read()
            selection.select_option("all_tops" if count == 21 else "all")
            before = len(server.calls)
            add.click()
            expect(cards).to_have_count(count)
            expect(add).to_have_count(0)
            assert server.calls[before:] == ["plan/9", f"plan/{count}"]
            doc = read()
            assert doc["steps"][:9] == old["steps"]
            assert doc["name"] == old["name"]
            assert doc["breakpoints"] == old.get("breakpoints", []) + [
                10,
                *range(11, count, 3),
            ]
            for n in range(9, count, 3):
                args = {
                    "dataset": DATASET,
                    "checkpoint": "",
                    "kind": KINDS[(n - 9) // 3],
                }
                assert doc["steps"][n : n + 3] == [
                    node("geology.check", **args, expect="ready"),
                    node("geology.import", **args),
                    node("geology.check", **args, expect="verified"),
                ]
            return old

        def halted(index):
            expect(state).to_contain_text(f"第 {index} 步前")

        try:
            server.online = False
            go()
            expect(add).to_have_count(0)
            btn("地质建模").click()
            btn("手工搭建").click()
            btn("载入九步手工流程").click()
            expect(selection).to_have_value("all")
            snap("manual", 1440)
            snap("manual", 390)
            selection.select_option("all_tops")
            expect(add).to_be_disabled()
            btn("调整第 9 步").click()
            expect(root.get_by_label("Ocean 井轨迹采样")).to_have_value("0")
            selection.select_option("all")
            old = append(18)
            assert old["breakpoints"] == [8, 9]
            snap("appended", 390)
            btn("撤回追加").click()
            assert read() == old
            assert (
                not server.ops
                and not server.indices
                and "connection" not in server.calls
            )
            bad = model()
            bad[5]["params"]["nz"] = 0
            open_draft(bad)
            add.click()
            expect(root.locator(".pt-notice")).to_contain_text("第 6 步")
            expect(cards.nth(5).locator(".pt-step-title")).to_have_attribute(
                "aria-current", "step"
            )
            assert server.calls[-1] == "plan/9"
            mixed = model()
            mixed[4]["params"]["dataset"] = "geo-ffffffffffffffff"
            open_draft(mixed)
            add.click()
            expect(root.locator(".pt-notice")).to_contain_text("数据集与第 1 步不一致")
            expect(cards).to_have_count(9)
            open_draft(model()[:-1])
            expect(add).to_have_count(0)
            broken = model()
            broken[1], broken[2] = broken[2], broken[1]
            open_draft(broken)
            expect(add).to_have_count(0)
            server.legacy = True
            go()
            open_draft(model())
            expect(selection.locator("option")).to_have_count(1)
            server.legacy = False
            server.offline_schema = True
            go()
            open_draft(model())
            expect(add).to_have_count(0)
            server.offline_schema = False
            server.online = True
            go()
            page.set_viewport_size({"width": 1440, "height": 940})
            btn("地质建模").click()
            btn("AI 生成建模草稿").click()
            btn("载入并选中第 7 至 9 步").click()
            selection.select_option("all_tops")
            snap("ai", 1440)
            original = append(21)
            assert original["steps"] == model(True)
            expect(root.get_by_label("起始步骤")).to_have_value("7")
            expect(root.get_by_label("结束步骤")).to_have_value("21")
            expect(btn("仅运行当前")).to_be_disabled()
            cards.nth(10).click()
            expect(btn("仅运行当前")).to_be_disabled()
            expect(root.locator(".pt-inspector")).to_contain_text("运行第 9 步导出")
            assert not server.indices
            btn("运行区间").click()
            for i in (8, 9, 10):
                halted(i)
                assert server.indices == list(range(7, i))
                assert not approve
                btn("继续").click()
            halted(11)
            assert server.indices == [7, 8, 9, 10] and not approve
            cancel = True
            btn("继续").click()
            halted(11)
            assert len(approve) == 1 and server.indices[-1] == 10
            cancel = False
            server.issue = "APPROVAL_TIMEOUT"
            btn("继续").click()
            failure = root.locator(".pd-error")
            for text in (
                "APPROVAL_TIMEOUT",
                "PID 1234",
                "60 秒",
                "锁屏",
                "第 11 步未提交",
            ):
                expect(failure).to_contain_text(text)
            expect(btn("仅重试第 11 步")).to_be_enabled()
            btn("定位第 11 步").click()
            snap("timeout", 390)
            btn("仅复查第 10 步").click()
            expect(state).to_contain_text("等待手动重试第 11 步")
            expect(cards.nth(10).locator(".pt-step-title")).to_have_attribute(
                "aria-current", "step"
            )
            assert server.indices[-2:] == [11, 10] and len(approve) == 2
            btn("仅重试第 11 步").click()
            halted(12)
            assert server.indices[-2:] == [10, 11] and len(approve) == 3
            for i in (14, 17, 20):
                btn("继续").click()
                halted(i)
                assert server.indices[-1] == i - 1
            btn("继续").click()
            expect(state).to_contain_text("本次执行结束")
            assert server.indices == [7, 8, 9, 10, 11, *range(10, 22)]
            assert len(approve) == 6 and all("PID 1234" in s for s in approve)
            expect(cards.last).to_contain_text("已回读验证")
            btn("保存").click()
            go()
            btn("我的草稿").click()
            root.locator(".pt-saved").first.get_by_role(
                "button", name="打开", exact=True
            ).click()
            expect(cards).to_have_count(21)
            cards.nth(9).click()
            expect(btn("仅运行当前")).to_be_disabled()
            cards.nth(8).click()
            server.markers = 0
            btn("仅运行当前").click()
            expect(cards.nth(8)).to_have_class("pt-step selected pd-complete")
            cards.nth(9).click()
            expect(root.locator(".pt-inspector")).to_contain_text("缺少实测井分层")
            expect(btn("仅运行当前")).to_be_disabled()
            assert server.indices[-1] == 9
            server.markers = 13
            cards.nth(8).click()
            btn("仅运行当前").click()
            expect(btn("检测连接")).to_be_enabled()
            cards.nth(9).click()
            server.wrong_run = True
            btn("仅运行当前").click()
            expect(btn("检测连接")).to_be_enabled()
            cards.nth(10).click()
            expect(btn("仅运行当前")).to_be_disabled()
            assert len(approve) == 6
            # A completed export can be used immediately, without silently
            # repeating the nine local stages. A removed write breakpoint
            # still cannot bundle the preflight and the import in one click.
            server.wrong_run = False
            open_draft(model())
            btn("调试").click()
            cards.nth(8).click()
            btn("仅运行当前").click()
            expect(cards.nth(8)).to_contain_text("已完成")
            append(18)
            expect(root.get_by_label("起始步骤")).to_have_value("10")
            cards.nth(10).click()
            expect(btn("仅运行当前")).to_be_disabled()
            btn("取消第 11 步断点").click()
            btn("运行区间").click()
            halted(10)
            btn("继续").click()
            halted(11)
            assert server.indices[-2:] == [9, 10] and len(approve) == 6
            server.issue = "APPROVAL_OWNER_UNAVAILABLE"
            btn("继续").click()
            expect(failure).to_contain_text("确认窗口不可用")
            expect(btn("仅复查第 10 步")).to_be_enabled()
            expect(btn("仅重试第 11 步")).to_be_enabled()
            assert server.indices[-1] == 11 and len(approve) == 7
            server.issue = "STALE_INPUTS"
            btn("仅重试第 11 步").click()
            expect(failure).to_contain_text("STALE_INPUTS")
            expect(btn("仅重试第 11 步")).to_have_count(0)
            expect(btn("仅运行当前")).to_be_disabled()
            btn("仅复查第 10 步").click()
            expect(btn("仅重试第 11 步")).to_be_enabled()
            assert server.indices[-2:] == [11, 10] and len(approve) == 8

            # The internal, read-only recheck can fail before any transaction.
            # It is safe to repeat the check. Never replay the write with it.
            for number, (op, code) in enumerate([
                    ("geology.check", "IMPORT_UNVERIFIED"),
                    ("bridge.info", "OCEAN_ERROR"),
            ], 9):
                server.issue={
                    "code":code,"preflight_op":op,"target":op,
                    "submitted":False,"message":"只读预检未通过",
                }
                btn("仅重试第 11 步").click()
                expect(failure).to_contain_text("本次未提交")
                expect(root.get_by_label("待核实写入")).to_have_count(0)
                expect(btn("仅重试第 11 步")).to_have_count(0)
                expect(btn("仅运行当前")).to_be_disabled()
                snap("preflight-"+str(number), 1440 if number==9 else 390)
                btn("仅复查第 10 步").click()
                expect(btn("仅重试第 11 步")).to_be_enabled()
                assert server.indices[-2:]==[11,10] and len(approve)==number
            server.issue = "IMPORT_UNVERIFIED"
            btn("仅重试第 11 步").click()
            expect(root.get_by_label("待核实写入")).to_contain_text("写入结果未确认")
            expect(btn("仅重试第 11 步")).to_have_count(0)
            expect(btn("仅运行当前")).to_be_disabled()
            assert server.indices[-1]==11 and len(approve)==11
            snap("uncertain", 1440)
            btn("我的草稿").click()
            root.locator(".px-history summary").click()
            expect(root.locator(".px-history")).to_contain_text("写入前核对失败 × 2")
            expect(root.locator(".px-history")).to_contain_text("工程提交 · 待复核")
            btn("工作台").click()
            expect(root.get_by_label("待核实写入")).to_be_visible()
            assert not server.errors, server.errors
            print(
                "PASS offline manual / AI append, planner, 18/21 steps, undo, scope, approvals, live receipt guards and 390px."
            )
        except Exception:
            print(
                "Calls", server.calls, "Steps", server.indices, "Errors", server.errors
            )
            if output and root.count():
                root.screenshot(path=str(output / "append-error.png"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
