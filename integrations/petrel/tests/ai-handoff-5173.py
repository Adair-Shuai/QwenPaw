"""Offline browser check of the optional handoff in a local AI proposal.

The template uses the real local instruction parser, decoder and planner.
Model replies and the complete browser boundary are synthetic.
"""

import argparse
import json
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

fixture = runpy.run_path(str(Path(__file__).with_name("append-5173.py")))
from plugins.bundle.petrel import modeling_agent, model_revision

DATASET = fixture["DATASET"]
STAGES = fixture["STAGES"]
PROFILE = dict(interval=["d3-1", "d4-1"], depths=["d3-1", "d4-1"], x_prefix=21000000)


def proposal(body):
    prompt = body["prompt"]
    old = body.get("previous", [])
    reply = [dict(op="geology." + name) for name in STAGES]
    if old:
        reply[6]["params"] = dict(neighbors=6)
    draft = json.dumps(dict(steps=reply, breakpoints=[8, 9]))
    steps, points, reason = modeling_agent._decode(
        draft, DATASET, PROFILE, modeling_agent._safe_previous(old), prompt
    )
    steps, points, revision = model_revision.finish(
        steps,
        points,
        old,
        [],
        body.get("previous_breakpoints", []),
        body,
        tolerance=model_revision.trajectory_tolerance(prompt, len(old)),
    )
    return modeling_agent._document(
        "ai", steps, points, reason, model="示例", attempts=1, **revision
    )


class Planner(fixture["Boundary"]):
    def __init__(self):
        super().__init__()
        self.online = False
        self.models = []
        self.mode_case = "template"
        self.reject_combined = False

    def route(self, route):
        req = route.request
        path = urlsplit(req.url).path
        if path == "/api/petrel/model/plan":
            self.calls.append("model/plan")
            body = req.post_data_json
            self.models.append(body)
            if self.mode_case == "historical":
                result = dict(
                    ok=True,
                    steps=fixture["model"](True),
                    name="对照",
                    breakpoints=[4, 6, 8, 9],
                    restart_at=7,
                    basis_run=fixture["OLD"],
                )
            else:
                result = proposal(body)
                if self.mode_case == "inject":
                    result["steps"][-1] = fixture["node"](
                        "geology.import", dataset=DATASET, kind="grid"
                    )
                if self.mode_case == "missing_precision":
                    result["steps"][-1]["params"]["well_tolerance_m"] = 0
            return route.fulfill(json=result)
        if (
            path == "/api/petrel/plan"
            and self.reject_combined
            and len(req.post_data_json["steps"]) > 9
        ):
            self.calls.append("rejected")
            return route.fulfill(
                json={"ok": False, "error": {"index": 10, "message": "本地核对失败"}}
            )
        return super().route(route)


def run(output):
    server = Planner()
    if output:
        output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1450, "height": 910},
            service_workers="block",
        )
        page.route("**/*", server.route)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        dialogs = []

        def confirm(dialog):
            dialogs.append(dialog.message)
            dialog.accept()

        page.on("dialog", confirm)
        page.set_default_timeout(8000)
        root = page.locator(".pt-root")
        field = root.get_by_label("地质建模指令", exact=True)
        content = root.get_by_label("载入内容", exact=True)
        preview = root.locator(".pg-proposal")
        cards = root.locator(".pt-step")

        def btn(label):
            return root.get_by_role("button", name=label, exact=True)

        def begin(case="template"):
            server.mode_case = case
            page.goto(
                fixture["shared"]["BASE"] + "/petrel", wait_until="domcontentloaded"
            )
            btn("地质建模").click()
            count = len(server.models)
            btn("建模与井分层交接").click()
            assert len(server.models) == count
            text = field.input_value()
            assert "1 厘米" in text and "质检和导出前各设断点" in text
            btn("AI 生成建模草稿").click()
            if case != "inject":
                expect(content).to_have_value("local")
                expect(btn("载入工作台 · 9 步")).to_be_enabled()

        def snap(width):
            page.set_viewport_size({"width": width, "height": 910})
            settle_layout(root)
            content.scroll_into_view_if_needed()
            assert root.evaluate(
                """el=>[el,...el.querySelectorAll('.pg-left,.pg-card,.pg-load,.pg-proposal')]
              .every(x=>x.scrollWidth<=x.clientWidth+2)"""
            )
            if output:
                preview.screenshot(path=str(output / f"load-{width}.png"))

        def exported():
            btn("我的草稿").click()
            btn("导出当前步骤").click()
            doc = json.loads(root.locator(".pt-catalog textarea").input_value())
            btn("工作台").click()
            return doc

        try:
            begin()
            content.select_option("all_tops")
            expect(preview).to_contain_text("实测井分层")
            expect(preview).to_contain_text("每次写入前暂停")
            expect(preview).to_contain_text("仅改草稿，不执行")
            snap(1450)
            snap(390)
            server.reject_combined = True
            btn("载入工作台 · 21 步").click()
            expect(root.get_by_role("alert")).to_contain_text("第 10 步")
            expect(content).to_have_value("all_tops")
            server.reject_combined = False
            before = len(server.calls)
            btn("载入工作台 · 21 步").click()
            expect(cards).to_have_count(21)
            assert server.calls[before:] == ["plan/9", "plan/21"]
            assert not dialogs
            doc = exported()
            assert doc["breakpoints"] == [8, 9, 10, 11, 14, 17, 20]
            assert doc["steps"][8]["params"]["well_tolerance_m"] == 0.01
            assert doc["steps"][:9] == proposal(server.models[0])["steps"]
            for i, kind in enumerate(fixture["KINDS"]):
                triple = doc["steps"][9 + 3 * i : 12 + 3 * i]
                assert [(r["op"], r["params"].get("expect")) for r in triple] == [
                    ("geology.check", "ready"),
                    ("geology.import", None),
                    ("geology.check", "verified"),
                ]
                assert all(
                    r["params"]["kind"] == kind and r["params"]["checkpoint"] == ""
                    for r in triple
                )
            btn("地质建模").click()
            expect(content).to_have_value("local")
            btn("用工作台当前流程继续编排").click()
            field.fill("只把邻点数改为 6，其他参数不变，保留原断点。")
            btn("按指令修改草稿").click()
            expect(content).to_have_value("local")
            assert server.models[-1]["previous"] == doc["steps"][:9]
            assert server.models[-1]["previous_breakpoints"] == [8, 9]
            content.select_option("all")
            btn("载入工作台 · 18 步").click()
            expect(cards).to_have_count(18)
            btn("撤回追加").click()
            expect(cards).to_have_count(9)
            revised = exported()
            assert revised["steps"][6]["params"]["neighbors"] == 6
            assert revised["steps"][8] == doc["steps"][8]
            assert revised["breakpoints"] == [8, 9]
            begin("historical")
            expect(btn("载入并选中第 7 至 9 步")).to_be_enabled()
            content.select_option("all")
            btn("载入并选中第 7 至 18 步").click()
            expect(cards).to_have_count(18)
            expect(root.get_by_label("起始步骤")).to_have_value("7")
            expect(root.get_by_label("结束步骤")).to_have_value("18")
            held = exported()
            assert held["steps"][:9] == fixture["model"](True)
            assert held["breakpoints"] == [4, 6, 8, 9, 10, 11, 14, 17]
            assert all(s["params"]["checkpoint"] == "" for s in held["steps"][9:])
            begin("inject")
            expect(root.get_by_role("alert")).to_contain_text("AI 只能生成")
            expect(content).to_have_count(0)
            begin("missing_precision")
            content.select_option("all_tops")
            expect(btn("载入工作台 · 21 步")).to_be_disabled()
            expect(preview).to_contain_text("第 9 步")
            content.select_option("local")
            btn("载入工作台 · 9 步").click()
            expect(cards).to_have_count(9)
            assert "connection" not in server.calls
            server.online = True
            server.version = "1.1.2"
            begin()
            content.select_option("all_tops")
            expect(btn("载入工作台 · 21 步")).to_be_disabled()
            expect(preview).to_contain_text("1.2.0")
            content.select_option("all")
            expect(btn("载入工作台 · 18 步")).to_be_enabled()
            assert (
                not server.indices and not server.ops and not server.errors
            ), server.errors
            assert not {"execute", "debug"}.intersection(server.calls)
            assert all("60 秒" not in text for text in dialogs)
            print(
                "PASS AI template, 9/18/21, real parser + planner, revision, scope, digest-free drafts, old bridge and 390px."
            )
        except Exception:
            print("Calls", server.calls, "Errors", server.errors)
            if output and root.count():
                root.screenshot(path=str(output / "ai-error.png"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
