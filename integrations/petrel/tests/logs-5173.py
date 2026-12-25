"""Offline Petrel UI, real planner and debugger with synthetic Ocean receipts.

All requests, including the shell, are intercepted. No real host or data.
"""

import argparse
import json
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

ai = runpy.run_path(str(Path(__file__).with_name("ai-handoff-5173.py")))
fixture = ai["fixture"]
tops = fixture["tops"]
shared = fixture["shared"]
DATASET, RUN = tops["DATASET"], tops["RUN"]
KINDS = [*fixture["KINDS"], "logs"]


class Boundary(ai["Planner"]):
    version = "1.3.0.0"
    prior = False
    draft = False
    lith_only = False
    empty = False
    broken = None

    def __init__(self):
        super().__init__()
        self.online = True

    def route(self, route):
        req = route.request
        op = urlsplit(req.url).path.removeprefix("/api/petrel/")
        if op == "schema" and self.prior:
            schema = shared["studio"].definition()
            schema["capabilities"].pop("logs")
            return route.fulfill(json=schema)
        if op == "datasets" and not self.draft:
            return tops["Boundary"].route(self, route)
        if op == "model/report":
            qc = {"mode": self.mode, "markers": self.markers}
            export = {
                "nx": 2,
                "ny": 2,
                "nz": 1,
                "well_stations": 120,
                "well_station_qc": qc,
            }
            none = {"wells": 0, "samples": 0}
            logs = {
                "pros": (
                    none
                    if self.empty or self.lith_only
                    else {"wells": 2, "samples": 6, "rejected": 1, "duplicates": 2}
                ),
                "lith": none if self.empty else {"wells": 2, "samples": 6},
                "ambiguous_pros": {"action": "exclude", "wells": 1},
            }
            report = {
                "run_id": RUN,
                "dataset": DATASET,
                "params": {"export": {"well_tolerance_m": 0.01}},
                "hashes": {"export.json": "a" * 64},
                "details": {"export": export, "logs": logs},
                "elapsed": {"export": 1.0},
                "fingerprint": "b" * 64,
                "directory": "offline",
            }
            return route.fulfill(json={"ok": True, "result": report})
        if op == "debug":
            body = req.post_data_json
            i = body["index"]
            row = body["steps"][i - 1]
            assert body["read_only"] is (row["op"] != "geology.import")
            assert req.headers.get("x-petrel-pid") == "1234"
            assert not body["repeat"]
            if not self.draft or i > 9:
                assert row["params"]["checkpoint"] == ("" if self.draft else RUN)
            self.indices.append(i)
            return shared["Boundary"].route(self, route)
        return super().route(route)

    def dispatch(self, op, args, project, agent, context):
        if op.split(".")[1] in fixture["STAGES"]:
            return super().dispatch(op, args, project, agent, context)
        if self.draft:
            assert context.get(DATASET) == RUN
        assert args["checkpoint"] == RUN
        if op == "geology.import":
            assert context["_ready_sha256"] == "a" * 64
        reply = tops["Boundary"].dispatch(self, op, args, project)
        if args["kind"] != "logs":
            return reply
        rows = {"LITH": {"wells": 2, "samples": 6}}
        if not self.lith_only:
            rows["PORO"] = {"wells": 2, "samples": 6}
        summary = {
            "wells": 2 if self.lith_only else 3,
            "curves": len(rows) * 2,
            "samples": len(rows) * 6,
            "versions": rows,
        }
        data = reply["result"]
        data.update(
            log_summary=summary,
            wells_sha256="d" * 64,
            logs_sha256="e" * 64,
            records=summary["samples"],
            objects=[],
        )
        if self.failure:
            code, self.failure = self.failure, None
            data.update(blocked_code=code, ready=False, transfer_status="review")
            return {
                "ok": False,
                "error": {
                    "code": code,
                    "message": "请核对测井资料",
                    "target": "logs",
                    "retryable": False,
                    "check": data,
                },
            }
        if data["verified"]:
            for curve, row in rows.items():
                data["objects"].append(
                    dict(
                        **row,
                        curve=curve,
                        kind="LOG",
                        name="Demo_" + curve,
                        id="log-" + curve + "1" * 90,
                        missing=0,
                        native_domain="MD",
                        native_index_verified=True,
                        max_md_error_m=0.0002,
                        max_value_error=0 if curve == "LITH" else 1e-7,
                        child_signature=("f" if curve == "PORO" else "b") * 64,
                    )
                )
        if self.broken == "summary":
            data["log_summary"]["samples"] += 1
        if self.broken == "value" and data["objects"]:
            data["objects"][0]["max_value_error"] = 1e-8  # LITH must be exact
        if self.broken == "index" and data["objects"]:
            data["objects"][0]["native_index_verified"] = False
        if self.broken == "domain" and data["objects"]:
            data["objects"][0]["native_domain"] = "TVD"
        if self.broken == "digest":
            data["logs_sha256"] = "9" * 64
        return reply


def run(output):
    server = Boundary()
    assert shared["studio"].definition()["capabilities"]["logs"] is True
    if output:
        output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1430, "height": 920},
            service_workers="block",
        )
        page.route("**/*", server.route)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        prompts = []

        def confirm(dialog):
            if "60 秒" in dialog.message:
                prompts.append(dialog.message)
            dialog.accept()

        page.on("dialog", confirm)
        page.set_default_timeout(7000)
        root = page.locator(".pt-root")
        cards = root.locator(".pt-step")
        status = root.locator(".pd-state")
        selection = root.get_by_label("交接内容", exact=True)
        errors = root.locator(".pd-error")

        def btn(label):
            return root.get_by_role("button", name=label, exact=True)

        def open_page(choice=None):
            page.goto(shared["BASE"] + "/petrel", wait_until="domcontentloaded")
            btn("地质建模").click()
            if not server.draft:
                expect(selection).to_have_value("all")
            if choice:
                selection.select_option(choice)

        def exported():
            btn("我的草稿").click()
            btn("导出当前步骤").click()
            doc = json.loads(root.locator(".pt-catalog textarea").input_value())
            btn("工作台").click()
            return doc

        def layout(label, width):
            page.set_viewport_size({"width": width, "height": 920})
            settle_layout(root)
            overflow = root.evaluate("""el=>[el,...el.querySelectorAll(
             '.pt-debug,.pg-card,.pt-handoff,.pd-tops,.pg-load,.pt-inspector,.pt-builder')]
             .filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>x.className)""")
            assert not overflow, (label, width, overflow)
            if output:
                if label == "source":
                    selection.scroll_into_view_if_needed()
                if label == "proposal":
                    root.get_by_label(
                        "载入内容", exact=True
                    ).scroll_into_view_if_needed()
                root.screenshot(path=str(output / f"{label}-{width}.png"))

        write = btn("生成导入流程")
        check = btn("生成核对流程")
        try:
            # Capability, project and precision gates, including a batch with no tops.
            server.prior = True
            open_page()
            expect(
                selection.locator("option[value=logs],option[value=all_logs]")
            ).to_have_count(0)
            server.prior = False
            server.version = "1.2.0"
            open_page("all_tops")
            expect(write).to_be_enabled()
            selection.select_option("logs")
            expect(root.locator(".pt-geology")).to_contain_text("Bridge 1.3.0")
            expect(write).to_be_disabled()
            expect(check).to_be_disabled()
            server.version = "1.3.0.0"
            server.mode = "legacy"
            open_page("logs")
            expect(write).to_be_disabled()
            expect(root.locator(".pt-geology")).to_contain_text("按偏差加密")
            server.mode = "full"
            server.empty = True
            open_page("logs")
            expect(write).to_be_disabled()
            expect(root.locator(".pt-geology")).to_contain_text("没有可用")
            server.empty = False
            server.saved = True
            open_page("logs")
            expect(write).to_be_disabled()
            check.click()
            expect(cards).to_have_count(1)
            btn("只读运行").click()
            expect(cards.first).to_contain_text("仅盘点目录")
            expect(cards.first).not_to_contain_text("已回读验证")
            server.saved = False
            server.markers = 0
            open_page("all_logs")
            expect(write).to_be_disabled()
            selection.select_option("logs")
            expect(write).to_be_enabled()
            expect(root.locator(".pt-geology")).to_contain_text("剔除 1 行，重复 2 行")
            expect(root.locator(".pt-geology")).to_contain_text("0 有效")
            layout("source", 1430)
            layout("source", 390)
            write.click()
            expect(cards).to_have_count(3)
            cards.nth(1).click()
            expect(btn("仅运行当前")).to_be_disabled()
            btn("前往核对本组").click()
            expect(cards.first.locator(".pt-step-title")).to_have_attribute(
                "aria-current", "step"
            )
            assert not prompts
            retry = btn("仅复查第 1 步测井曲线")
            for i, code in enumerate(
                (
                    "LOGS_PRECISION",
                    "GEOLOGY_LOGS_PREREQUISITES",
                    "GEOLOGY_LOGS_TRAJECTORY",
                    "GEOLOGY_LOGS_UNAVAILABLE",
                    "GEOLOGY_LOGS_MISMATCH",
                )
            ):
                server.failure = code
                (btn("按断点运行") if not i else retry).click()
                expect(errors).to_contain_text(code)
                expect(errors).to_contain_text("4 条曲线")
                btn("定位第 1 步").click()
                assert not prompts
            server.broken = "summary"
            retry.click()
            expect(errors).to_contain_text("LOGS_RECEIPT")
            server.broken = None
            retry.click()
            expect(status).to_contain_text("第 2 步前")
            expect(cards.first).to_contain_text("3 口井 · 4 条曲线 · 12 个样本")
            server.failure = "GEOLOGY_LOGS_TRAJECTORY"
            btn("继续").click()
            expect(errors).to_contain_text("GEOLOGY_LOGS_TRAJECTORY")
            expect(btn("仅运行当前")).to_be_disabled()
            expect(btn("仅重试第 2 步")).to_have_count(0)
            retry.click()
            expect(status).to_contain_text("第 2 步前")
            assert server.ops[-2:] == [
                ("geology.import", "logs", None),
                ("geology.check", "logs", "ready"),
            ]
            btn("继续").click()
            expect(status).to_contain_text("本次执行结束")
            expect(cards.last).to_contain_text("已回读测井曲线")
            expect(cards.last).to_contain_text("已回读验证")
            cards.last.get_by_text("版本 Demo_LITH", exact=False).first.click()
            expect(cards.last).to_contain_text("原生 MD 索引已核对")
            expect(cards.last).to_contain_text("测深最大偏差 0.2 mm")
            assert len(prompts) == 2 and all(
                all(
                    text in s
                    for text in (
                        "0 有效",
                        "4 条曲线",
                        "PORO 6 点",
                        "LITH 6 点",
                        RUN,
                        "PID 1234",
                    )
                )
                for s in prompts
            )
            layout("readback", 390)
            layout("readback", 1430)

            # A version may be absent. A saved draft never saves the authorization.
            server.lith_only = True
            open_page("logs")
            write.click()
            btn("按断点运行").click()
            expect(status).to_contain_text("第 2 步前")
            expect(cards.first).to_contain_text("PORO 无有效样本，已省略")
            btn("继续").click()
            expect(cards.last).to_contain_text("已回读验证")
            btn("保存").click()
            page.reload(wait_until="domcontentloaded")
            btn("我的草稿").click()
            root.locator(".pt-saved").first.get_by_role(
                "button", name="打开", exact=True
            ).click()
            cards.nth(1).click()
            expect(btn("仅运行当前")).to_be_disabled()
            btn("删除第 1 步").click()
            btn("添加测井曲线预检步骤").click()
            expect(cards).to_have_count(3)
            expect(root.get_by_label("导入内容", exact=True)).to_have_value("logs")
            expect(root.get_by_label("核对条件", exact=True)).to_have_value("ready")

            # A malformed successful write response cannot unlock another import.
            server.lith_only = False
            alert = root.get_by_role("alert", name="待核实写入")
            for fault in ("value", "digest", "index", "domain"):
                open_page("logs")
                write.click()
                btn("按断点运行").click()
                expect(status).to_contain_text("第 2 步前")
                server.broken = fault
                btn("继续").click()
                expect(errors).to_contain_text("IMPORT_UNVERIFIED")
                expect(alert).to_contain_text("请勿重复导入")
                expect(btn("仅运行当前")).to_be_disabled()
                assert server.indices[-2:] == [1, 2]
                server.broken = None
                cards.last.click()
                btn("仅运行当前").click()
                expect(cards.last).to_contain_text("已回读验证")
                expect(alert).to_be_visible()
                btn("已核实，重置调试").click()
                expect(alert).to_have_count(0)

            # Fixed-batch transfer defaults still select the original three groups.
            server.mode = "adaptive"
            server.markers = 13
            open_page("all_logs")
            check.click()
            expect(cards).to_have_count(5)
            doc = exported()
            assert doc["steps"] == [
                fixture["node"](
                    "geology.check",
                    dataset=DATASET,
                    checkpoint=RUN,
                    kind=kind,
                    expect="status",
                )
                for kind in KINDS
            ]
            open_page("all_logs")
            write.click()
            expect(cards).to_have_count(15)
            doc = exported()
            assert doc["breakpoints"] == [2, 5, 8, 11, 14]
            assert all(row["params"]["checkpoint"] == RUN for row in doc["steps"])
            assert [s["params"]["kind"] for s in doc["steps"][1::3]] == KINDS

            # The AI prompt and subsequent revisions stay within nine local stages.
            server.draft = True
            server.indices.clear()
            server.ops.clear()
            prompts.clear()
            open_page()
            btn("建模与井分层交接").click()
            btn("AI 生成建模草稿").click()
            content = root.get_by_label("载入内容", exact=True)
            expect(content).to_have_value("local")
            content.select_option("all_logs")
            expect(root.locator(".pg-proposal")).to_contain_text("测井曲线")
            layout("proposal", 390)
            btn("载入工作台 · 24 步").click()
            expect(cards).to_have_count(24)
            combined = exported()
            assert combined["breakpoints"] == [8, 9, 10, 11, 14, 17, 20, 23]
            assert combined["steps"][:9] == ai["proposal"](server.models[0])["steps"]
            assert all(s["params"]["checkpoint"] == "" for s in combined["steps"][9:])
            assert [s["params"]["kind"] for s in combined["steps"][10::3]] == KINDS
            btn("地质建模").click()
            btn("用工作台当前流程继续编排").click()
            root.get_by_label("地质建模指令", exact=True).fill(
                "只把邻点数改为 6，其他参数不变，保留原断点。"
            )
            btn("按指令修改草稿").click()
            expect(content).to_have_value("local")
            assert server.models[-1]["previous"] == combined["steps"][:9]
            assert server.models[-1]["previous_breakpoints"] == [8, 9]
            btn("工作台").click()
            btn("撤回追加").click()
            expect(cards).to_have_count(9)
            local = exported()
            assert local["steps"] == combined["steps"][:9] and local["breakpoints"] == [
                8,
                9,
            ]
            chooser = root.get_by_label("追加交接内容")
            expect(chooser).to_have_value("all")
            chooser.select_option("all_logs")
            btn("追加 Petrel 交接").click()
            expect(cards).to_have_count(24)
            again = exported()
            assert (
                again["breakpoints"] == combined["breakpoints"]
                and again["steps"] == combined["steps"]
            )
            assert not server.ops and not prompts and not server.indices
            page.set_viewport_size({"width": 1430, "height": 920})
            btn("按断点运行").click()
            for i in combined["breakpoints"]:
                expect(status).to_contain_text(f"第 {i} 步前")
                assert server.indices == list(range(1, i))
                btn("继续").click()
            expect(status).to_contain_text("本次执行结束")
            expect(cards.last).to_contain_text("已回读测井曲线")
            assert server.indices == list(range(1, 25))
            assert len(prompts) == 5 and "LITH 6 点" in prompts[-1]
            assert server.ops == [
                (op, kind, e)
                for kind in KINDS
                for op, e in (
                    ("geology.check", "ready"),
                    ("geology.import", None),
                    ("geology.check", "verified"),
                )
            ]
            assert not server.errors, server.errors
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
    print("PASS optional log handoff with synthetic receipts and no live requests.")
