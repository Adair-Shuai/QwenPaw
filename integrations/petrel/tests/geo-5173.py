"""Real, local-only 5173 acceptance test. Uses a new, isolated browser context.

Requires a registered dataset in this expert. Makes local scratch outputs only.
The optional AI test sends a generic instruction to the configured model. No
project operations, imports, settings changes or persistent user drafts.
"""

import hashlib
import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import Error as BrowserError
from playwright.sync_api import expect, sync_playwright

LOCAL = tuple(
    "geology." + s
    for s in (
        "wells",
        "trajectories",
        "logs",
        "surfaces",
        "constraints",
        "grid",
        "properties",
        "qc",
        "export",
    )
)
PROMPT = (
    "使用有井点控制的建议层段，建立 64×72×8 地质模型，保留默认的数值参数。"
    "用留井验证自动选择校正半径，采用断层屏障和边界约束，赋孔隙度和岩性。"
    "必须生成九个本地步骤，质检后导出，在第 8 步和第 9 步前各设置一个断点。"
)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(output, dataset, ai):
    output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as toolkit:
        browser = toolkit.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1640, "height": 990}, locale="zh-CN")
        page.set_default_timeout(24000)
        errors = []
        requests = []
        plans = []
        completed = []

        def guard(route):
            request = route.request
            u = urlsplit(request.url)
            key = u.path.rsplit("/api/petrel/", 1)[-1]
            if request.method == "GET" and key in (
                "instances",
                "connection",
                "schema",
                "datasets",
                "library",
                "knowledge",
                "model/report",
                "model/preview",
            ):
                return route.continue_()
            data = request.post_data_json if request.method == "POST" else {}
            if (
                key == "model/plan"
                and data.get("dataset") == dataset
                and (
                    data.get("mode") == "manual"
                    or (ai and data.get("mode") == "ai" and data["prompt"] == PROMPT)
                )
            ):
                return route.continue_()
            if key in ("debug", "plan", "execute"):
                steps = data["steps"]
                if (
                    tuple(s["op"] for s in steps) == LOCAL
                    and all(
                        s.get("params", {}).get("dataset") == dataset for s in steps
                    )
                    and (key == "plan" or data.get("read_only") is True)
                ):
                    if key != "plan":
                        requests.append(data.get("index", 0))
                    return route.continue_()
            errors.append("Blocked unexpected call " + key)
            return route.abort()

        def response(r):
            path = urlsplit(r.url).path
            if not path.startswith("/api/petrel/"):
                return
            key = path.split("/api/petrel/")[-1]
            if key in ("model/plan", "debug", "execute"):
                try:
                    data = r.json()
                    if not data.get("ok"):
                        errors.append(
                            data.get("error", {}).get("code", "unexpected error")
                        )
                    elif key == "model/plan":
                        plans.append(data)
                    else:
                        completed.extend(data["steps"])
                except (ValueError, KeyError, TypeError, BrowserError) as exc:
                    errors.append(str(exc)[:180])

        page.route("**/api/petrel/**", guard)
        page.on("response", response)
        page.on("pageerror", lambda e: errors.append(str(e)[:180]))
        page.on("dialog", lambda d: d.dismiss())
        page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
        root = page.locator(".pt-root")

        def button(text):
            return root.get_by_role("button", name=text, exact=True)

        def geology():
            button("地质建模").click()
            choose = root.get_by_label("本机建模资料", exact=True)
            choose.select_option(dataset)

        def execute(name):
            state = root.locator(".pd-state")
            expect(root.locator(".pt-step")).to_have_count(9)
            expect(root.locator(".pt-breakpoint.on")).to_have_count(2)
            root.get_by_label("流程名称").fill(name)
            button("保存").click()
            expect(root.locator(".pt-notice")).to_contain_text("已保存")
            button("我的草稿").click()
            root.locator(".pt-saved").filter(has_text=name).get_by_role(
                "button", name="打开", exact=True
            ).click()
            expect(root.locator(".pt-breakpoint.on")).to_have_count(2)
            button("校验流程").click()
            expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
            start = len(requests)
            button("按断点运行").click()
            expect(state).to_contain_text("第 8 步前", timeout=150000)
            assert requests[start:] == list(range(1, 8)), requests
            root.screenshot(path=output / (name + "-pause.png"))
            button("单步").click()
            expect(state).to_contain_text("第 9 步前", timeout=40000)
            assert requests[start:] == list(range(1, 9)), requests
            assert completed[-1]["op"] == "geology.qc"
            q = completed[-1]["result"]
            assert q["passed"] and q["inverted_cells"] == 0 and q["active_cells"] > 0
            button("继续").click()
            expect(root.locator("progress")).to_have_attribute(
                "value", "9", timeout=60000
            )
            expect(state).to_contain_text("本次执行结束")
            assert requests[start:] == list(range(1, 10)), requests
            r = completed[-1]["result"]
            assert r["stage"] == "export" and r["run_id"] == q["run_id"]
            root.screenshot(path=output / (name + "-done.png"))
            files = {
                k: sha(Path(r["directory"]) / k)
                for k in r["files"]
                if k != "export.json"
            }
            assert len(files) == 6
            return {
                "run_id": r["run_id"],
                "directory": r["directory"],
                "files": files,
                "active": q["active_cells"],
                "inverted": q["inverted_cells"],
                "poro": q["porosity_mean"],
            }

        results = {}
        try:
            expect(root.locator(".pt-builder")).to_be_visible(timeout=60000)
            if ai:
                geology()
                root.get_by_label("地质建模指令").fill(PROMPT)
                button("AI 生成建模草稿").click()
                expect(root.locator(".pg-proposal")).to_be_visible(timeout=340000)
                assert plans[-1]["breakpoints"] == [8, 9] and plans[-1]["mode"] == "ai"
                assert not requests
                root.screenshot(path=output / "ai-proposal.png")
                button("载入工作台 · 9 步").click()
                results["ai"] = execute("AI")
                results["ai"]["model"] = plans[-1]["model"]
                print("AI", results["ai"]["run_id"], flush=True)
                root.get_by_label("起始步骤").select_option("6")
                root.get_by_label("结束步骤").select_option("7")
                button("运行区间").click()
                expect(root.locator("progress")).to_have_attribute(
                    "value", "7", timeout=50000
                )
                assert (
                    requests[-2:] == [6, 7]
                    and completed[-1]["result"]["run_id"] != results["ai"]["run_id"]
                )
                root.locator(".pt-step-title").nth(7).click()
                button("仅运行当前").click()
                expect(root.locator("progress")).to_have_attribute(
                    "value", "8", timeout=40000
                )
                assert requests[-1:] == [8] and completed[-1]["result"]["passed"]
                print("Single node and partial range passed", flush=True)
            geology()
            button("手工搭建").click()
            button("载入九步手工流程").click()
            expect(root.locator(".pt-step")).to_have_count(9)
            assert plans[-1]["mode"] == "manual"
            results["manual"] = execute("Manual")
            print("Manual", results["manual"]["run_id"], flush=True)
            if ai:
                assert results["ai"]["files"] == results["manual"]["files"]
            geology()
            expect(root.locator(".gp-view canvas").first).to_be_visible(timeout=25000)
            page.set_viewport_size({"width": 1590, "height": 1550})
            root.locator(".gp-view").get_by_text("孔隙度", exact=True).first.click()
            root.get_by_label("显示层", exact=True).focus()
            root.get_by_label("显示层", exact=True).press("ArrowRight")
            root.locator(".gp-view").screenshot(path=output / "real-porosity.png")
            button("PillarGridRoot").click()
            expect(root.locator(".pg-sources")).to_contain_text(
                "Ocean API", timeout=120000
            )
            root.get_by_text("本机文件与节点回执", exact=True).click()
            expect(root.get_by_label("模型输出目录")).to_have_value(
                results["manual"]["directory"]
            )
            assert not errors, errors
            results["requests"] = requests
            (output / "verified.json").write_text(
                json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print("PASS", requests)
        except BaseException:
            page.screenshot(path=output / "failure.png")
            print("Calls", requests, "errors", errors)
            print(root.inner_text()[-720:] if root.count() else "No plugin")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    args = ArgumentParser()
    args.add_argument("--dataset", required=True)
    args.add_argument("--output", required=True, type=Path)
    args.add_argument("--model", action="store_true")
    opts = args.parse_args()
    check(opts.output, opts.dataset, opts.model)
