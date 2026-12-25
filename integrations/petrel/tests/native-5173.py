"""Exercise native node creation in the installed 5173 UI, with writes blocked."""

import argparse
import json
from pathlib import Path

from acceptance_target import block_other_host, clean_session, select_instance
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[3]
BASE = "http://127.0.0.1:5173"
DIRECT = json.loads(
    (ROOT / "plugins/bundle/petrel/ui/src/native-inputs.json").read_bytes()
)
SAMPLE = ["ConvertHorizonToSurface", "DefineObjectiveFunction", "DepthConvert3DGrid"]


def run(output, live_pid):
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1536, "height": 1010}, locale="zh-CN"
        )
        page.set_default_timeout(12000)
        errors, requests, reads = [], [], []
        token = None

        def session():
            return clean_session(page, live_pid)["project"]

        if live_pid is not None:
            token = session()

        def guard(route):
            if block_other_host(route, live_pid, errors):
                return
            req = route.request
            path = req.url.split("?")[0].split("/")[-1]
            if req.method == "POST":
                body = req.post_data_json
                if path == "plan":
                    requests.append(body)
                elif (
                    path == "execute"
                    and token
                    and not reads
                    and body
                    == {
                        "project": token,
                        "read_only": True,
                        "steps": [
                            {
                                "op": "workflows.list",
                                "params": {"limit": 50, "offset": 0},
                            }
                        ],
                    }
                ):
                    reads.append("workflows.list")
                else:
                    errors.append("Unexpected POST " + path)
                    return route.abort()
            return route.continue_()

        page.route("**/api/petrel/**", guard)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "dialog", lambda d: d.accept() if "未保存" in d.message else d.dismiss()
        )
        page.goto(BASE + "/petrel", wait_until="domcontentloaded")
        panel = page.locator(".pt-root")
        cards = panel.locator(".pt-step")
        title = panel.locator(".pt-inspector h3")
        btn = lambda n: panel.get_by_role("button", name=n, exact=True)
        field = lambda n: panel.get_by_label(n, exact=True)
        try:
            expect(btn("原生步骤")).to_be_enabled(timeout=60000)
            if token:
                select_instance(panel, live_pid)
                assert session() == token
            btn("原生步骤").click()
            for i, step in enumerate(SAMPLE, 3):
                btn(step).click()
                expect(cards).to_have_count(i)
                expect(cards.last.locator(".pt-step-title")).to_contain_text(step)
                expect(title).to_have_text(step)
                expect(cards.last).not_to_contain_text("查看步骤参数")
                if i == 3:
                    expect(field("层位 ID")).to_be_visible()
                    expect(field("模板面来源")).to_be_visible()
                    expect(field("填充断层")).to_be_visible()
                    expect(field("按三角形采样")).to_be_visible()
                else:
                    expect(field("原生工作流 ID")).to_have_value("")
            panel.screenshot(path=str(output / "native-workflow.png"))
            if token:
                btn("读取工程工作流").click()
                expect(field("选择已配置的工作流")).to_be_visible()
                expect(field("原生工作流 ID")).to_have_value("")
                assert reads == ["workflows.list"]
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("层位 ID")
            expect(title).to_have_text(SAMPLE[0])
            panel.screenshot(path=str(output / "native-form.png"))
            field("层位 ID").fill("horizon:sample")
            field("模板面来源").select_option("1")
            field("填充断层").select_option("false")
            field("按三角形采样").select_option("true")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("需先绑定")
            expect(title).to_have_text(SAMPLE[1])
            field("原生工作流 ID").fill("demo-workflow-A")
            cards.last.click()
            field("原生工作流 ID").fill("demo-workflow-B")
            btn("校验流程").click()
            expect(panel.locator(".pt-result")).to_contain_text("参数校验通过")
            wire = requests[-1]["steps"]
            assert wire[2] == {
                "op": "steps.run",
                "params": {
                    "step": SAMPLE[0],
                    "parameters": {
                        "Horizon": {"id": "horizon:sample"},
                        "TemplateSurface": {"$id": 1},
                        "FillInFault": False,
                        "SampleByTriangles": True,
                    },
                },
            }
            assert wire[3:] == [
                {
                    "op": "workflows.run",
                    "params": {"workflow_id": "demo-workflow-" + k, "bindings": {}},
                }
                for k in ["A", "B"]
            ]
            cards.last.get_by_label("上移").click()
            expect(cards.nth(3)).to_contain_text(SAMPLE[2])
            btn("保存").click()
            page.reload(wait_until="domcontentloaded")
            expect(btn("我的草稿")).to_be_enabled(timeout=45000)
            btn("我的草稿").click()
            btn("查看 JSON").click()
            textarea = panel.locator(".pt-catalog textarea")
            saved = json.loads(textarea.input_value())
            assert saved["workflowSteps"] == {"4": SAMPLE[2], "5": SAMPLE[1]}
            assert saved["steps"] == wire[:3] + wire[3:][::-1]
            assert "project" not in saved
            btn("导入工作台").click()
            expect(cards.last).to_contain_text(SAMPLE[1])
            cards.nth(2).click()
            expect(field("模板面来源")).to_have_value("1")
            panel.screenshot(path=str(output / "native-bound.png"))
            # Preserve read-only intent on old drafts. Upgrade one chosen node at a time.
            btn("我的草稿").click()
            textarea.fill(
                json.dumps(
                    {
                        "steps": [
                            {"op": "steps.describe", "params": {"step": s}}
                            for s in SAMPLE[:2]
                        ]
                    }
                )
            )
            btn("导入工作台").click()
            expect(btn("只读运行")).to_be_visible()
            expect(cards.first).to_contain_text("查看步骤参数")
            btn("改为执行节点").click()
            expect(field("层位 ID")).to_be_visible()
            expect(cards.first).to_contain_text("执行原生步骤")
            expect(cards.last).to_contain_text("查看步骤参数")
            cards.last.click()
            btn("改为工作流节点").click()
            expect(field("原生工作流 ID")).to_have_value("")
            expect(cards.last).to_contain_text(SAMPLE[1])
            print(
                "PASS screenshot sequence, input types, plan payload, persistence, explicit conversion",
                flush=True,
            )

            btn("新建").click()
            btn("原生步骤").click()
            entries = panel.locator(".pt-lib .pt-add")
            expect(entries).to_have_count(60)
            all_names = entries.evaluate_all(
                "(items)=>items.map(item=>item.getAttribute('aria-label'))"
            )
            assert len(set(all_names)) == 60 and set(DIRECT) <= set(all_names)
            for step in all_names:
                btn(step).click()
                expect(title).to_have_text(step)
                expect(cards).to_have_count(1)
                expect(cards.first).to_contain_text(step)
                if step in DIRECT:
                    expect(cards.first).to_contain_text("执行原生步骤")
                    expect(panel.locator(".pt-native-form .pt-field")).to_have_count(
                        len(DIRECT[step])
                    )
                else:
                    expect(cards.first).to_contain_text("待绑定 Petrel 工作流")
                    expect(field("原生工作流 ID")).to_have_value("")
                btn("删除第 1 步").click()
            expect(cards).to_have_count(0)
            if token:
                assert session() == token
            assert not errors, errors
            print(
                "PASS 60 native buttons, 16 input contracts, 44 workflow nodes; reads",
                reads,
                "no writes",
            )
        except Exception:
            if panel.count():
                panel.screenshot(path=str(output / "native-error.png"), timeout=3500)
            print("Errors", errors)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live-pid", type=int)
    parser.add_argument(
        "--output", type=Path, default=ROOT / "integrations/petrel/build/ui-native"
    )
    args = parser.parse_args()
    run(args.output, args.live_pid)
