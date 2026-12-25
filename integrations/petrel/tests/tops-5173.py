"""Verify the opt-in fourth handoff group using synthetic bridge data only.

The default mount is entirely offline. --host uses the 5173 shell while still
intercepting all Petrel requests. The Python debugger binds real step inputs.
"""

import argparse
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).with_name("receipts-5173.py")))
studio = shared["studio"]
DATASET, RUN = "geo-0123456789abcdef", "fedcba9876543210"
COUNTS = {
    "wells": 7,
    "picks": 13,
    "horizons": {"D3-1": 7, "D4-1": 6},
    "incomplete_wells": 1,
    "missing_pairs": 1,
    "missing_by_horizon": {"D3-1": 0, "D4-1": 1},
}
TOPS = {
    "kind": "TOPS",
    "name": "示例井分层",
    "id": "tops-" + "a" * 100,
    "samples": 13,
    "wells": 7,
    "horizon_count": 2,
}


class Boundary(shared["Boundary"]):
    version = "1.2.0"
    saved = False
    mode = "adaptive"
    online = True
    inventory = False
    legacy = False
    failure = None

    def route(self, route):
        path = urlsplit(route.request.url).path
        if path == "/api/petrel/schema" and self.legacy:
            schema = studio.definition()
            schema["capabilities"].pop("tops", None)
            schema["capabilities"].pop("logs", None)
            schema["capabilities"].pop("faults", None)
            return route.fulfill(json=schema)
        if path == "/api/petrel/instances" and route.request.method == "GET":
            return route.fulfill(
                json={
                    "ok": True,
                    "pids": [1234] if self.online else [],
                    "pinned": None,
                }
            )
        if path == "/api/petrel/connection":
            if not self.online:
                return route.fulfill(
                    json={"ok": False, "error": {"code": "BRIDGE_OFFLINE"}}
                )
            return route.fulfill(
                json={
                    "ok": True,
                    "project": self.project,
                    "bridge": {
                        "pid": 1234,
                        "version": self.version,
                        "protocol": 1,
                        "hostVersion": "2022.2",
                    },
                    "result": {
                        "open": True,
                        "writable": True,
                        "name": "测试工程",
                        "project_file_present": self.saved,
                        "unnamed": not self.saved,
                        "project_info_available": True,
                        "name_blank": not self.saved,
                        "project_closed": False,
                    },
                }
            )
        if path == "/api/petrel/datasets":
            return route.fulfill(
                json={
                    "ok": True,
                    "result": [
                        {
                            "dataset": DATASET,
                            "name": "离线数据",
                            "profile": {},
                            "count": 3,
                            "runs": [
                                {
                                    "run_id": RUN,
                                    "params": {},
                                    "stage": "export",
                                    "updated": "2026-01-01",
                                }
                            ],
                        }
                    ],
                }
            )
        if path == "/api/petrel/model/report":
            out = {"nx": 2, "ny": 2, "nz": 1, "well_stations": 120}
            if self.mode:
                out["well_station_qc"] = {"mode": self.mode, "markers": 13}
            return route.fulfill(
                json={
                    "ok": True,
                    "result": {
                        "run_id": RUN,
                        "dataset": DATASET,
                        "params": {"export": {"well_tolerance_m": 0.01}},
                        "hashes": {"export.json": "a" * 64},
                        "details": {"export": out},
                        "elapsed": {"export": 1.0},
                        "fingerprint": "b" * 64,
                        "directory": "offline",
                    },
                }
            )
        if path == "/api/petrel/debug":
            body = route.request.post_data_json
            row = body["steps"][body["index"] - 1]
            assert body["read_only"] is (row["op"] == "geology.check")
            assert (
                row["params"]["dataset"] == DATASET
                and row["params"]["checkpoint"] == RUN
            )
        return super().route(route)

    def dispatch(self, op, args, project, *unused, **kwargs):
        kind = args["kind"]
        self.ops.append((op, kind, args.get("expect")))
        if kind == "tops" and self.failure:
            code, self.failure = self.failure, None
            return {
                "ok": False,
                "error": {
                    "code": code,
                    "target": "tops",
                    "message": "核对失败",
                    "retryable": False,
                    "check": {"blocked_code": code, "marker_summary": COUNTS},
                },
            }
        verified = op == "geology.import" or args.get("expect") == "verified"
        result = {
            "run_id": RUN,
            "sha256": "a" * 64,
            "kind": kind,
            "verified": verified,
            "ready": not verified,
            "content_matches": verified,
            "transfer_status": "verified" if verified else "ready",
        }
        if kind == "tops":
            result.update(marker_summary=COUNTS, objects=[TOPS] if verified else [])
        if self.inventory or self.saved:
            result.update(
                inventory_only=True,
                content_matches=False,
                verified=False,
                ready=False,
                transfer_status="review",
            )
        return {"ok": True, "project": project, "result": result}


def run(host, output):
    server = Boundary(host)
    assert studio.definition()["capabilities"]["tops"] is True
    if output:
        output.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            locale="zh-CN",
            viewport={"width": 1400, "height": 920},
            service_workers="block",
        )
        page.route("**/*", server.route)
        prompts = []

        def confirm(dialog):
            prompts.append(dialog.message)
            dialog.accept()

        page.on("dialog", confirm)
        page.on("pageerror", lambda e: server.errors.append(str(e)))
        page.set_default_timeout(10000)
        root = page.locator(".pt-root")
        cards = root.locator(".pt-step")
        status = root.locator(".pd-state")
        selection = root.get_by_label("交接内容", exact=True)

        def btn(text):
            return root.get_by_role("button", name=text, exact=True)

        def refresh():
            page.goto(shared["BASE"] + "/petrel", wait_until="domcontentloaded")
            expect(btn("地质建模")).to_be_enabled(timeout=60000)
            btn("地质建模").click()
            expect(selection).to_have_value("all")

        def viewport(name, width):
            page.set_viewport_size({"width": width, "height": 840})
            settle_layout(root)
            if selection.count():
                selection.scroll_into_view_if_needed()
            else:
                cards.nth(9 if name == "preflight" else 11).scroll_into_view_if_needed()
            assert root.evaluate(
                """el=>[el,...el.querySelectorAll('.pd-tops,.pt-debug,.pg-card')]
              .every(x=>x.scrollWidth<=x.clientWidth+2)"""
            )
            if output:
                root.screenshot(path=str(output / f"{name}-{width}.png"))

        try:
            refresh()
            btn("生成导入流程").click()
            expect(cards).to_have_count(9)
            for i in (2, 5, 8):
                expect(btn(f"取消第 {i} 步断点")).to_be_visible()
            assert not server.ops
            refresh()
            selection.select_option("all_tops")
            expect(root.locator(".pt-geology")).to_contain_text("D 组实测井分层")
            btn("生成导入流程").click()
            expect(cards).to_have_count(12)
            expect(btn("取消第 11 步断点")).to_be_visible()
            cards.nth(10).click()
            expect(btn("仅运行当前")).to_be_disabled()
            btn("前往核对本组").click()
            expect(cards.nth(9).locator(".pt-step-title")).to_have_attribute(
                "aria-current", "step"
            )
            btn("按断点运行").click()
            for i in (2, 5, 8, 11):
                expect(status).to_contain_text(f"第 {i} 步前")
                if i != 11:
                    btn("继续").click()
            expect(cards.nth(9)).to_contain_text("D4-1")
            expect(cards.nth(9)).to_contain_text("缺少 1 个井层组合")
            assert len(server.ops) == 10
            viewport("preflight", 390)
            btn("继续").click()
            expect(status).to_contain_text("本次执行结束")
            expect(cards.last).to_contain_text("井分层集合")
            expect(cards.last).to_contain_text("7 口井 · 2 个层位 · 13 个点")
            expect(cards.last).to_contain_text("已回读验证")
            assert "13 个实测点" in prompts[-1] and len(prompts) == 4
            viewport("verified", 390)
            assert server.ops == [
                (op, kind, e)
                for kind in ("surfaces", "wells", "grid", "tops")
                for op, e in (
                    ("geology.check", "ready"),
                    ("geology.import", None),
                    ("geology.check", "verified"),
                )
            ]
            server.ops.clear()
            refresh()
            selection.select_option("tops")
            btn("生成导入流程").click()
            expect(cards).to_have_count(3)
            for i, code in enumerate(
                (
                    "GEOLOGY_TOPS_PREREQUISITES",
                    "GEOLOGY_TOPS_TRAJECTORY",
                    "GEOLOGY_TOPS_UNAVAILABLE",
                    "TOPS_PRECISION",
                    "TOPS_MAPPING",
                )
            ):
                server.failure = code
                btn("按断点运行" if not i else "仅复查第 1 步井分层").click()
                expect(root.locator(".pd-error")).to_contain_text(code)
                expect(root.locator(".pd-error")).to_contain_text("D3-1")
                btn("定位第 1 步").click()
                assert server.ops == [("geology.check", "tops", "ready")] * (i + 1)
            btn("仅复查第 1 步井分层").click()
            expect(status).to_contain_text("第 2 步前")
            server.failure = "GEOLOGY_TOPS_PREREQUISITES"
            btn("继续").click()
            expect(root.locator(".pd-error")).to_contain_text(
                "GEOLOGY_TOPS_PREREQUISITES"
            )
            expect(btn("仅重试第 2 步")).to_have_count(0)
            expect(btn("仅运行当前")).to_be_disabled()
            btn("仅复查第 1 步井分层").click()
            expect(status).to_contain_text("第 2 步前")
            assert server.ops[-2:] == [
                ("geology.import", "tops", None),
                ("geology.check", "tops", "ready"),
            ]
            btn("保存").click()
            page.reload(wait_until="domcontentloaded")
            btn("我的草稿").click()
            root.locator(".pt-saved").first.get_by_role(
                "button", name="打开", exact=True
            ).click()
            cards.nth(1).click()
            expect(btn("仅运行当前")).to_be_disabled()
            expect(root.locator(".pt-inspector")).to_contain_text(
                "分层需核实原三组和井轨迹"
            )
            btn("删除第 1 步").click()
            btn("添加井分层预检步骤").click()
            expect(cards).to_have_count(3)
            expect(root.get_by_label("核对条件", exact=True)).to_have_value("ready")
            expect(root.get_by_label("导入内容", exact=True)).to_have_value("tops")
            btn("仅运行当前").click()
            expect(cards.first).to_contain_text("可导入")
            cards.nth(1).click()
            expect(btn("仅运行当前")).to_be_enabled()
            server.project = "other-project"
            btn("检测连接").click()
            expect(btn("仅运行当前")).to_be_disabled()
            expect(root.locator(".pd-history")).to_have_count(0)
            server.ops.clear()
            server.inventory = True
            btn("按断点运行").click()
            expect(cards.first).to_contain_text("仅盘点目录")
            expect(btn("继续")).to_be_disabled()
            expect(cards.first).not_to_contain_text("已回读验证")
            server.saved = True
            refresh()
            selection.select_option("tops")
            expect(btn("生成导入流程")).to_be_disabled()
            btn("生成核对流程").click()
            btn("只读运行").click()
            expect(cards.first).to_contain_text("未核验几何")
            expect(cards.first).not_to_contain_text("同批次对象已回读")
            assert server.ops == [
                ("geology.check", "tops", "ready"),
                ("geology.check", "tops", "status"),
            ]
            server.saved = server.inventory = False
            server.version = "1.1.2"
            refresh()
            selection.select_option("tops")
            expect(btn("生成导入流程")).to_be_disabled()
            expect(root.locator(".pg-warning")).to_contain_text("1.2.0")
            server.online = False
            refresh()
            selection.select_option("all_tops")
            btn("生成导入流程").click()
            expect(cards).to_have_count(12)
            server.online = True
            server.version = "1.2.0.0"
            server.mode = None
            refresh()
            selection.select_option("tops")
            expect(btn("生成导入流程")).to_be_disabled()
            expect(root.locator(".pg-warning")).to_contain_text("第 9 步")
            server.mode = "full"
            refresh()
            selection.select_option("tops")
            expect(btn("生成导入流程")).to_be_enabled()
            viewport("single", 390)
            server.legacy = True
            refresh()
            expect(selection.locator('option[value="tops"]')).to_have_count(0)
            assert not server.errors, server.errors
            print(
                "PASS three/four groups, tops-only preflight, readback, scoped checks, saved project, legacy, recovery, mobile. Synthetic Ocean only."
            )
        except Exception:
            print("Calls", server.ops, "Errors", server.errors)
            if output and root.count():
                root.screenshot(path=str(output / "tops-failed.png"))
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--host", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    run(args.host, args.output)
