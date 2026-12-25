"""Run the fault handoff UI against an isolated, synthetic Ocean boundary.

The React page uses the real local planner and debugger. Every browser
request is intercepted and no real project, data or server is used.
"""

import argparse
import json
import runpy
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

logs = runpy.run_path(str(Path(__file__).with_name("logs-5173.py")))
shared = logs["shared"]
DATASET, RUN = logs["DATASET"], logs["RUN"]
SIX = [*logs["KINDS"], "faults"]
FOUR = [*SIX[:3], "faults"]
GROUP = "9" * 64
BATCH = "Demo_Faults_" + GROUP[:8]
FAULTS = {
    "Demo_fault1": {"sticks": 2, "points": 6},
    "Demo_fault3": {"sticks": 1, "points": 4},
}


class Boundary(logs["Boundary"]):
    version = "1.4.0.0"
    sticks = 3
    old_schema = False
    problem = None

    def route(self, route):
        op = urlsplit(route.request.url).path.removeprefix("/api/petrel/")
        if op == "schema" and self.old_schema:
            schema = shared["studio"].definition()
            schema["capabilities"].pop("faults")
            return route.fulfill(json=schema)
        if op == "model/report":

            def report(json):
                json["result"]["details"]["constraints"] = {
                    "sticks": self.sticks,
                    "faults": 3,
                }
                return route.fulfill(json=json)

            return super().route(SimpleNamespace(request=route.request, fulfill=report))
        return super().route(route)

    def dispatch(self, op, args, project, agent, context):
        response = super().dispatch(op, args, project, agent, context)
        r = response["result"]
        if op == "geology.constraints":
            r["sticks"] = self.sticks
        if op == "geology.export":
            r["well_station_qc"]["mode"] = self.mode
        if args.get("kind") == "surfaces":
            r.update(batch="Demo_Map_" + GROUP[:8], group_sha256=GROUP)
        if args.get("kind") != "faults":
            return response
        before = {"SURFACE": 2, "WELL": 7, "GRID": 1, "FAULT": 0}
        if r["verified"] and op == "geology.check":
            before["FAULT"] = 2
        r.update(
            batch=BATCH,
            group_sha256=GROUP,
            records=10,
            summary="FAULT=2",
            fault_summary={"faults": 2, "sticks": 3, "points": 10, "by_fault": FAULTS},
            before=before,
            after=dict(before, FAULT=2 if r["verified"] else 0),
            objects=[],
        )
        if self.problem:
            code, self.problem = self.problem, None
            r.update(
                transfer_status="review", ready=False, verified=False, blocked_code=code
            )
            return {
                "ok": False,
                "error": {
                    "code": "GEOLOGY_NOT_READY" if code == "NAME_CONFLICT" else code,
                    "target": "faults",
                    "message": "需要复查",
                    "check": r,
                    "retryable": False,
                },
            }
        if r["verified"]:
            for i, (name, data) in enumerate(FAULTS.items(), start=1):
                r["objects"].append(
                    {
                        "kind": "FAULT",
                        "name": name,
                        "id": f"fault-{i}",
                        "folder_id": "folder-" + "1" * 75,
                        "folder_name": BATCH,
                        "sticks": data["sticks"],
                        "samples": data["points"],
                        "missing": 0,
                        "domain": "ELEVATION_DEPTH",
                        "context_free": True,
                        "max_xyz_error_m": 0.000125,
                        "child_signature": str(i) * 64,
                    }
                )
        if self.broken == "map":
            r["batch"] = "Demo_Map_" + GROUP[:8]
        if self.broken == "points":
            r["fault_summary"]["points"] += 1
        if self.broken == "sha":
            r["sha256"] = "4" * 64
        if r["objects"]:
            first = r["objects"][0]
            if self.broken == "xyz":
                first["max_xyz_error_m"] = 0.0011
            if self.broken == "folder":
                first["folder_id"] = "foreign"
            if self.broken == "count":
                r["after"]["WELL"] += 1
            if self.broken == "domain":
                first["domain"] = "TIME"
        return response


def run(output):
    server = Boundary()
    assert shared["studio"].definition()["capabilities"]["faults"] is True
    if output:
        output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1450, "height": 940},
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
        page.set_default_timeout(8000)
        root = page.locator(".pt-root")
        selection = root.get_by_label("交接内容", exact=True)
        content = root.get_by_label("载入内容", exact=True)
        cards = root.locator(".pt-step")
        status = root.locator(".pd-state")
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
            page.set_viewport_size({"width": width, "height": 940})
            settle_layout(root)
            overflow = root.evaluate("""el=>[el,...el.querySelectorAll(
              '.pt-debug,.pg-card,.pt-handoff,.pd-tops,.pg-load,.pt-step,.pt-step-title,.pt-meta,.pt-builder,.pt-inspector')]
              .filter(x=>x.scrollWidth>x.clientWidth+2||x.matches('.pt-step-title,.pt-meta')&&x.scrollHeight>x.clientHeight+2)
              .map(x=>x.className)""")
            assert not overflow, (label, width, overflow)
            if output:
                if label == "proposal":
                    content.scroll_into_view_if_needed()
                elif label == "handoff":
                    selection.scroll_into_view_if_needed()
                else:
                    cards.last.scroll_into_view_if_needed()
                root.screenshot(path=str(output / f"{label}-{width}.png"))

        def verify_doc(kinds, write=True, draft=False):
            offset = 9 if draft else 0
            expect(cards).to_have_count(offset + len(kinds) * (3 if write else 1))
            doc = exported()
            expected = []
            for kind in kinds:
                p = {
                    "dataset": DATASET,
                    "kind": kind,
                    "checkpoint": "" if draft else RUN,
                }
                expected.append(
                    {
                        "op": "geology.check",
                        "params": dict(p, expect="ready" if write else "status"),
                    }
                )
                if write:
                    expected.extend(
                        [
                            {"op": "geology.import", "params": p},
                            {
                                "op": "geology.check",
                                "params": dict(p, expect="verified"),
                            },
                        ]
                    )
            assert doc["steps"][offset:] == expected
            if write:
                stops = ([8, 9, 10] if draft else []) + list(
                    range(offset + 2, len(doc["steps"]), 3)
                )
                assert doc["breakpoints"] == stops
            return doc

        def run_all(doc):
            server.indices.clear()
            server.ops.clear()
            prompts.clear()
            btn("按断点运行").click()
            for i in doc["breakpoints"]:
                expect(status).to_contain_text(f"第 {i} 步前")
                assert server.indices == list(range(1, i))
                btn("继续").click()
            expect(status).to_contain_text("本次执行结束")
            expect(cards.last).to_contain_text("已回读原生断层解释")
            expect(cards.last).to_contain_text("已回读验证")
            assert server.indices == list(range(1, len(doc["steps"]) + 1))
            assert len(prompts) == sum(
                s["op"] == "geology.import" for s in doc["steps"]
            )
            assert all(
                text in prompts[-1]
                for text in (
                    BATCH,
                    "原生断层解释",
                    "2 条断层",
                    "3 根棒",
                    "10 个点",
                    "PID 1234",
                )
            )
            assert server.ops[-3:] == [
                ("geology.check", "faults", "ready"),
                ("geology.import", "faults", None),
                ("geology.check", "faults", "verified"),
            ]

        check, write = btn("生成核对流程"), btn("生成导入流程")
        try:
            server.old_schema = True
            open_page()
            expect(selection.locator("option[value*=faults]")).to_have_count(0)
            server.old_schema = False
            server.version = "1.3.0"
            open_page("all_logs")
            expect(write).to_be_enabled()
            for key in ("faults", "base_faults", "all_faults"):
                selection.select_option(key)
                expect(write).to_be_disabled()
                expect(check).to_be_disabled()
                expect(root.locator(".pt-geology")).to_contain_text("Bridge 1.4.0")
            server.version = "1.4.0"
            server.sticks = 0
            open_page("faults")
            expect(write).to_be_disabled()
            expect(root.locator(".pt-geology")).to_contain_text("没有有效断层棒")
            server.sticks = 3
            server.mode = "legacy"
            server.markers = 0
            server.empty = True
            server.saved = True
            open_page("faults")
            expect(write).to_be_disabled()
            check.click()
            verify_doc(["faults"], False)
            btn("只读运行").click()
            expect(cards.first).to_contain_text("仅盘点目录")
            expect(cards.first).not_to_contain_text("已回读验证")
            server.saved = False
            open_page("all_faults")
            expect(write).to_be_disabled()
            selection.select_option("base_faults")
            expect(write).to_be_enabled()
            expect(root.locator(".pt-geology")).to_contain_text(
                "无需井分层、测井或轨迹加密"
            )
            expect(root.locator(".pt-geology")).to_contain_text("排除迹线和边界")
            layout("handoff", 390)
            write.click()
            fixed = verify_doc(FOUR)
            for i, phase in enumerate(("导入前核对", "写入", "导入后回读")):
                expect(cards.nth(9 + i).locator(".pt-meta")).to_contain_text(
                    "原生断层解释 · " + phase
                )
            layout("fixed", 390)
            run_all(fixed)
            cards.last.get_by_text("深度域 · 最大 XYZ 偏差", exact=False).first.click()
            expect(cards.last).to_contain_text("0.125 mm")
            expect(cards.last).to_contain_text("Demo_fault3")
            layout("readback", 390)
            layout("readback", 1450)
            # Selecting an old Bridge after drafting must also block the first group.
            server.version = "1.3.0"
            btn("检测连接").click()
            cards.first.click()
            expect(btn("仅运行当前")).to_be_disabled()
            expect(root.locator(".pt-inspector")).to_contain_text("Bridge 1.4.0")
            assert server.indices == list(range(1, 13))
            server.version = "1.4.0.0"
            open_page("faults")
            write.click()
            verify_doc(["faults"])
            cards.nth(1).click()
            expect(btn("仅运行当前")).to_be_disabled()
            btn("前往核对本组").click()
            retry = btn("仅复查第 1 步原生断层解释")
            prompts.clear()
            for i, code in enumerate(
                (
                    "FAULTS_EMPTY",
                    "GEOLOGY_FAULTS_PREREQUISITES",
                    "GEOLOGY_FAULTS_MISMATCH",
                    "GEOLOGY_FAULTS_INVALID",
                    "NAME_CONFLICT",
                )
            ):
                server.problem = code
                (btn("按断点运行") if not i else retry).click()
                expect(errors).to_contain_text(
                    code if code != "NAME_CONFLICT" else "即使为空也不会复用"
                )
                btn("定位第 1 步").click()
            for fault in ("map", "points"):
                server.broken = fault
                retry.click()
                expect(errors).to_contain_text("FAULTS_RECEIPT")
            assert not prompts
            server.broken = None
            retry.click()
            expect(status).to_contain_text("第 2 步前")
            server.problem = "GEOLOGY_FAULTS_UNAVAILABLE"
            btn("继续").click()
            expect(errors).to_contain_text("GEOLOGY_FAULTS_UNAVAILABLE")
            expect(btn("仅运行当前")).to_be_disabled()
            expect(btn("仅重试第 2 步")).to_have_count(0)
            retry.click()
            expect(status).to_contain_text("第 2 步前")
            assert server.ops[-2:] == [
                ("geology.import", "faults", None),
                ("geology.check", "faults", "ready"),
            ]
            btn("保存").click()
            page.reload(wait_until="domcontentloaded")
            btn("我的草稿").click()
            root.locator(".pt-saved").first.get_by_role(
                "button", name="打开", exact=True
            ).click()
            cards.nth(1).click()
            expect(btn("仅运行当前")).to_be_disabled()
            btn("删除第 1 步").click()
            btn("添加原生断层解释预检步骤").click()
            expect(root.get_by_label("核对条件", exact=True)).to_have_value("ready")
            expect(root.get_by_label("导入内容", exact=True)).to_have_value("faults")
            alert = root.get_by_role("alert", name="待核实写入")
            for fault in ("sha", "folder", "xyz", "count", "domain"):
                open_page("faults")
                write.click()
                btn("按断点运行").click()
                expect(status).to_contain_text("第 2 步前")
                server.broken = fault
                btn("继续").click()
                expect(errors).to_contain_text("IMPORT_UNVERIFIED")
                expect(alert).to_contain_text("请勿重复导入")
                expect(btn("仅运行当前")).to_be_disabled()
                server.broken = None
                cards.last.click()
                btn("仅运行当前").click()
                expect(cards.last).to_contain_text("已回读验证")
                assert server.indices[-3:] == [1, 2, 3]
                btn("已核实，重置调试").click()
            server.mode = "adaptive"
            server.markers = 13
            server.empty = False
            open_page("all_faults")
            check.click()
            verify_doc(SIX, False)
            open_page("all_faults")
            write.click()
            verify_doc(SIX)
            # Draft generation must never ask the LLM for an import or send its parameters.
            server.draft = True
            for choice, kinds in (("base_faults", FOUR), ("all_faults", SIX)):
                server.mode_case = (
                    "missing_precision" if choice == "base_faults" else "template"
                )
                server.mode = "legacy" if choice == "base_faults" else "adaptive"
                server.indices.clear()
                open_page()
                btn("建模与井分层交接").click()
                btn("AI 生成建模草稿").click()
                expect(content).to_have_value("local")
                content.select_option(choice)
                expect(root.locator(".pg-proposal")).to_contain_text("不推算断距")
                size = 9 + 3 * len(kinds)
                layout("proposal", 390)
                btn(f"载入工作台 · {size} 步").click()
                doc = verify_doc(kinds, draft=True)
                layout("draft", 390)
                layout("draft", 905)
                btn("地质建模").click()
                btn("用工作台当前流程继续编排").click()
                root.get_by_label("地质建模指令", exact=True).fill(
                    "只把邻点数改为 6，其他参数不变，保留原断点。"
                )
                btn("按指令修改草稿").click()
                expect(content).to_have_value("local")
                assert server.models[-1]["previous"] == doc["steps"][:9]
                assert server.models[-1]["previous_breakpoints"] == [8, 9]
                btn("工作台").click()
                btn("撤回追加").click()
                expect(cards).to_have_count(9)
                assert exported()["steps"] == doc["steps"][:9]
                root.get_by_label("追加交接内容", exact=True).select_option(choice)
                btn("追加 Petrel 交接").click()
                assert verify_doc(kinds, draft=True)["steps"] == doc["steps"]
                assert not server.indices
                run_all(doc)
            assert not server.errors, server.errors
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
    print(
        "PASS isolated fault handoff, four/six groups, MD-independent faults, scope, readback, AI, 390px."
    )
