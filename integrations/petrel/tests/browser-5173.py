"""Test the installed standalone local plugin in a fresh Chromium profile.
Only local read checks and offline planning are permitted. Opt in to the model
with --model to generate a draft from an entirely synthetic example. The
optional --live-pid permits one read-only inventory on a blank test project.
"""

import argparse
from pathlib import Path

from acceptance_target import block_other_host, clean_session, select_instance
from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

URL = "http://127.0.0.1:5173/petrel"
DEMO = (
    "创建名为 DemoPlane 的 11×9 节点规则面，起点 X=0、Y=0、Z=-1000，"
    "dx=5、dy=10，两个增量为 0，然后对该面计算投影面积。只要两步草稿，绝不执行。"
)


def run(artifacts, use_model, live_pid=None):
    artifacts.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1480, "height": 936}, locale="zh-CN")
        page.set_default_timeout(15000)
        unexpected, failures, history = [], [], []
        live_token = None
        inventory = [
            "project.info",
            "wells.list",
            "grids.list",
            "surfaces.list",
            "cases.list",
            "workflows.list",
        ]
        page.on("pageerror", lambda error: failures.append(str(error)))

        def guard(route):
            if block_other_host(route, live_pid, unexpected):
                return
            path = route.request.url.split("?")[0]
            if path.endswith("/execute") and live_token and "execute" not in history:
                body = route.request.post_data_json
                if (
                    body.get("project") == live_token
                    and body.get("read_only") is True
                    and [s["op"] for s in body["steps"]] == inventory
                ):
                    history.append("execute")
                    return route.continue_()
            if path.endswith("/execute") or (path.endswith("/draft") and not use_model):
                unexpected.append(path)
                return route.abort()
            history.append(path.split("/")[-1])
            return route.continue_()

        page.route("**/api/petrel/**", guard)
        page.on("dialog", lambda dialog: dialog.accept())
        page.goto(URL, wait_until="domcontentloaded")
        panel = page.locator(".pt-root")
        btn = lambda text: panel.get_by_role("button", name=text, exact=True)
        try:
            expect(panel.locator(".pt-builder")).to_be_visible(timeout=60000)
            expect(btn("离线试算")).to_be_enabled(timeout=40000)
            expect(panel.locator(".pt-step")).to_have_count(2)
            panel.screenshot(path=str(artifacts / "workbench.png"))
            # Dropping an upstream source cannot retarget its dependent step.
            btn("删除第 1 步").click()
            expect(panel.locator(".pt-step")).to_have_count(1)
            expect(panel.locator(".pt-notice")).to_contain_text("请重新绑定第 1 步")
            expect(panel.locator(".pt-step")).to_contain_text("请重新绑定")
            btn("撤销").click()
            expect(panel.locator(".pt-step").last).to_contain_text("引用第 1 步")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("参数校验通过")
            btn("离线试算").click()
            expect(panel.locator(".pt-result")).to_contain_text("4000")
            panel.screenshot(path=str(artifacts / "preview.png"))
            dx = panel.get_by_label("I 向间距", exact=True)
            dx.fill("-1")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("间距必须大于零")
            expect(panel.locator(".pt-step.invalid")).to_have_count(1)
            dx.fill("7")
            btn("离线试算").click()
            expect(panel.locator(".pt-result")).to_contain_text("5600")
            btn("保存").click()
            btn("我的草稿").click()
            expect(panel.locator(".pt-saved")).to_have_count(1)
            btn("查看 JSON").click()
            assert '"project"' not in panel.locator("textarea").input_value()
            btn("导入工作台").click()
            expect(dx).to_have_value("7")
            panel.locator(".pt-step").first.get_by_label("下移").click()
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("INVALID_REFERENCE")
            panel.locator(".pt-step").first.get_by_label("下移").click()
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("参数校验通过")
            btn("新建").click()
            btn("读取工程信息").click()
            btn("校验本步").click()
            expect(panel.locator(".pt-result")).to_contain_text("校验通过")
            btn("原生步骤").click()
            expect(panel.locator(".pt-scope")).to_contain_text("60 个 Ocean 步骤")
            panel.get_by_label("搜索组件").fill("GetSurfaceArea")
            btn("GetSurfaceArea").click()
            expect(panel.locator(".pt-inspector h3")).to_have_text("GetSurfaceArea")
            expect(panel.locator(".pt-step.selected .pt-meta")).to_contain_text(
                "执行原生步骤"
            )
            expect(panel.get_by_label("构造面 ID", exact=True)).to_be_visible()
            expect(panel.get_by_label("面积类型", exact=True)).to_be_visible()
            btn("移除").click()
            expect(panel.locator(".pt-step")).to_have_count(1)
            btn("常用操作").click()
            btn("执行原生步骤").click()
            # An incomplete JSON edit must not block either deletion path.
            draft = panel.locator(".pt-inspector textarea")
            draft.fill("{")
            btn("删除第 1 步").click()
            expect(panel.locator(".pt-step")).to_have_count(1)
            expect(draft).to_have_value("{")
            btn("校验流程").click()
            expect(panel.locator(".pt-notice")).to_contain_text("JSON 参数")
            btn("移除").click()
            expect(panel.locator(".pt-step")).to_have_count(0)
            btn("撤销").click()
            expect(draft).to_have_value("{")
            btn("删除第 1 步").click()
            expect(panel.locator(".pt-empty")).to_be_visible()
            btn("读取工程信息").click()
            btn("创建规则面").click()
            btn("计算构造面面积").click()
            expect(panel.locator(".pt-step").last).to_contain_text("引用第 2 步")
            btn("删除第 1 步").click()
            expect(panel.locator(".pt-step").last).to_contain_text("引用第 1 步")
            btn("撤销").click()
            btn("删除第 2 步").click()
            expect(panel.locator(".pt-step")).to_have_count(2)
            expect(panel.locator(".pt-notice")).to_contain_text("请重新绑定第 2 步")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("INVALID_REFERENCE")
            btn("删除第 2 步").click()
            expect(panel.locator(".pt-step")).to_have_count(1)
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("参数校验通过")
            panel.get_by_label("套用模板").select_option("derive")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("属性 ID")
            panel.get_by_label("属性 ID").fill("example-local")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("校验通过")
            btn("Ocean 接口").click()
            expect(panel.locator(".pt-api-hit").first).to_be_visible(timeout=60000)
            expect(panel.locator(".pt-api-hit").first).to_contain_text("GetSurfaceArea")
            panel.get_by_label("检索接口").fill("WorkflowRunner")
            btn("检索").click()
            expect(panel.locator(".pt-api-hit").first).to_contain_text("WorkflowRunner")
            panel.screenshot(path=str(artifacts / "catalog.png"))
            btn("工作台").click()
            if use_model:
                panel.get_by_label("建模需求").fill(DEMO)
                btn("生成草稿").click()
                expect(panel.locator(".pt-notice")).to_contain_text(
                    "已生成可编辑草稿", timeout=110000
                )
                expect(panel.locator(".pt-step")).to_have_count(2)
                btn("离线试算").click()
                expect(panel.locator(".pt-result")).to_contain_text("4000")
            page.set_viewport_size({"width": 1030, "height": 760})
            settle_layout(panel)
            expect(panel.locator(".pt-inspector")).to_be_visible()
            assert panel.evaluate("(root)=>root.scrollWidth<=root.clientWidth+2"), (
                "horizontal overflow"
            )
            page.set_viewport_size({"width": 412, "height": 870})
            settle_layout(panel)
            assert panel.evaluate("(root)=>root.scrollWidth<=root.clientWidth+2"), (
                "mobile overflow"
            )
            panel.screenshot(path=str(artifacts / "compact.png"))
            page.set_viewport_size({"width": 1480, "height": 936})
            page.reload(wait_until="domcontentloaded")
            expect(panel.locator(".pt-builder")).to_be_visible(timeout=60000)
            btn("我的草稿").click()
            btn("打开").click()
            expect(dx).to_have_value("7")
            if live_pid is not None:
                before = clean_session(page, live_pid)
                select_instance(panel, live_pid)
                live_token = before["project"]
                assert live_token
                btn("工作台").click()
                panel.get_by_label("套用模板").select_option("inventory")
                expect(panel.locator(".pt-step")).to_have_count(6)
                with page.expect_response(
                    "**/api/petrel/execute", timeout=45000
                ) as info:
                    btn("只读运行").click()
                response = info.value.json()
                assert response["ok"] and response["executed"]
                assert [s["op"] for s in response["steps"] if s["ok"]] == inventory
                expect(panel.locator(".pt-result")).to_contain_text(
                    "已收到 Petrel 回执"
                )
                panel.screenshot(path=str(artifacts / "live-inventory.png"))
                after = clean_session(page, live_pid)
                assert (
                    after["bridge"] == before["bridge"]
                    and after["project"] == live_token
                )
                assert not after["result"]["dirty"] and history.count("execute") == 1
                print(
                    "PASS 5173 UI -> 6 read-only receipts on a clean, blank Petrel project"
                )
            assert not unexpected and not failures, (unexpected, failures)
            print(
                "PASS 5173 UI, offline geometry 4000 -> 5600, validation, correction, ID binding, draft reload, native search, catalog, responsive layouts. Model:",
                use_model,
            )
            print("Petrel requests", history)
        except Exception:
            if panel.count():
                panel.screenshot(path=str(artifacts / "error.png"), timeout=3000)
            print(
                "Unexpected",
                unexpected,
                "page errors",
                failures,
                "Petrel requests",
                history,
            )
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--model", action="store_true")
    args.add_argument("--live-pid", type=int)
    args.add_argument(
        "--output",
        type=Path,
        default=Path(__file__).resolve().parents[1] / "build" / "ui",
    )
    options = args.parse_args()
    run(options.output, options.model, options.live_pid)
