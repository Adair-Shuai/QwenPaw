"""Verify published geology flows, checkpoint binding and transfer drafts.

Use a fresh Chromium profile. The only POST accepted by this test is the
non-executing planner. Library, dataset and project contents are never mutated.
"""

import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def test_library(opts):
    directory = opts.output
    directory.mkdir(parents=True, exist_ok=True)
    blocked, checked, errors = [], [], []
    with sync_playwright() as driver:
        browser = driver.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1640, "height": 1050}, locale="zh-CN"
        )
        page.set_default_timeout(30000)

        def guard(route):
            req = route.request
            path = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
            if req.method == "GET" and path in (
                "schema",
                "datasets",
                "model/report",
                "model/history",
                "model/preview",
                "library",
                "instances",
                "connection",
            ):
                return route.continue_()
            if req.method == "POST" and path == "plan":
                checked.append(req.post_data_json["steps"])
                return route.continue_()
            blocked.append(path)
            return route.abort()

        page.route("**/api/petrel/**", guard)
        page.on("dialog", lambda d: d.dismiss())
        page.on("pageerror", lambda e: errors.append(str(e)[:150]))
        page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
        root = page.locator(".pt-root")
        button = lambda title: root.get_by_role("button", name=title, exact=True)

        def plan(n, points):
            expect(root.locator(".pt-step")).to_have_count(n)
            expect(root.locator(".pt-breakpoint.on")).to_have_count(len(points))
            for p in points:
                expect(
                    root.locator(".pt-step").nth(p - 1).locator(".pt-breakpoint.on")
                ).to_have_count(1)
            size = len(checked)
            button("校验流程").click()
            expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
            assert len(checked) == size + 1
            steps = checked[-1]
            assert len(steps) == n and all(
                s["params"]["dataset"] == opts.dataset for s in steps
            )
            return steps

        def report():
            button("地质建模").click()
            root.get_by_label("本机建模资料", exact=True).select_option(opts.dataset)
            select = root.get_by_label("选择模型批次", exact=True)
            expect(select).to_be_visible()
            # The reference may have fallen off page one after several replays.
            # Exercise the real history cursor and require progress on every page.
            options = select.locator("option")
            while opts.run not in options.evaluate_all("os => os.map(o => o.value)"):
                earlier = button("加载更早批次")
                expect(earlier).to_be_enabled()
                count = options.count()
                with page.expect_response("**/api/petrel/model/history?*") as fetched:
                    earlier.click()
                assert fetched.value.ok
                expect(options.nth(count)).to_be_attached()
            select.select_option(opts.run)
            expect(select).to_have_value(opts.run)
            expect(root.locator(".pg-id").filter(has_text=opts.run)).to_be_visible()

        try:
            expect(root.locator(".pt-builder")).to_be_visible(timeout=80000)
            names = []
            for i, path in enumerate(opts.document):
                doc = json.loads(path.read_text(encoding="utf-8-sig"))
                names.append(doc["name"])
                button("我的草稿").click()
                expect(root.locator(".pt-saved")).to_have_count(0)
                item = root.locator(".pl-record").filter(has_text=doc["name"])
                expect(item).to_have_count(1)
                if i == 0:
                    root.screenshot(path=directory / "library.png")
                item.get_by_role("button", name="载入工作台", exact=True).click()
                expect(root.get_by_label("流程名称")).to_have_value(doc["name"])
                steps = plan(9, doc["breakpoints"])
                assert steps == doc["steps"], (steps, doc["steps"])
                root.locator(".pt-step-title").nth(6).click()
                expect(root.get_by_label("孔隙度估计", exact=True)).to_have_value(
                    doc["steps"][6]["params"].get("estimator", "idw")
                )
            report()
            button("复用这批参数").click()
            steps = plan(9, [8])
            assert steps[0]["op"] == "geology.wells"
            assert all(s["params"]["checkpoint"] == opts.run for s in steps[1:])
            for write, kind in ((False, "all"), (True, "all"), (True, "grid")):
                report()
                root.get_by_label("交接内容").select_option(kind)
                button("生成导入流程" if write else "生成核对流程").click()
                kinds = ["surfaces", "wells", "grid"] if kind == "all" else [kind]
                points = [2 + 3 * j for j in range(len(kinds))] if write else []
                steps = plan(len(kinds) * (3 if write else 1), points)
                expected = []
                for group in kinds:
                    fields = {
                        "dataset": opts.dataset,
                        "checkpoint": opts.run,
                        "kind": group,
                    }
                    expected.append(
                        {
                            "op": "geology.check",
                            "params": {
                                **fields,
                                "expect": "ready" if write else "status",
                            },
                        }
                    )
                    if write:
                        expected.extend(
                            [
                                {"op": "geology.import", "params": fields},
                                {
                                    "op": "geology.check",
                                    "params": {**fields, "expect": "verified"},
                                },
                            ]
                        )
                assert steps == expected, steps
                if write and kind == "all":
                    root.screenshot(path=directory / "handoff.png")
            # A fresh launch with a checkpoint link only displays verified
            # results. The hash cannot trigger imports or select a fallback.
            base = "http://127.0.0.1:5173/petrel#petrel-model="
            addr = base + opts.dataset + "/" + opts.run
            page.goto("about:blank")
            page.goto(addr, wait_until="domcontentloaded")
            expect(root.locator(".pg-id")).to_contain_text(opts.run, timeout=80000)
            select = root.get_by_label("选择模型批次", exact=True)
            expect(select).to_have_value(opts.run)
            expect(root.locator(".gp-view")).to_be_visible()
            earlier = button("加载更早批次")
            if earlier.count():
                available = select.locator("option").count()
                with page.expect_response("**/api/petrel/model/history?*"):
                    earlier.click()
                expect(select.locator("option").nth(available)).to_be_attached()
                expect(select).to_have_value(opts.run)
            page.get_by_role("button", name="刷新", exact=True).last.click()
            expect(select).to_have_value(opts.run)
            page.goto(base + opts.dataset + "/" + "0" * 16)
            expect(button("重试核对这批")).to_be_visible()
            expect(root.locator(".pg-id")).to_have_count(0)
            expect(root.locator(".gp-view")).to_have_count(0)
            expect(button("生成导入流程")).to_have_count(0)
            button("重试核对这批").click()
            expect(button("重试核对这批")).to_be_visible()
            page.goto(base + "geo-" + "0" * 16 + "/" + opts.run)
            expect(root.get_by_role("alert")).to_contain_text("未登记指定资料")
            expect(root.locator(".pg-id")).to_have_count(0)
            page.goto(addr)
            expect(root.locator(".pg-id")).to_contain_text(opts.run)
            assert not blocked and not errors, (blocked, errors)
            result = {
                "workflows": names,
                "checkpoint": opts.run,
                "plans": [len(d) for d in checked],
                "writes": 0,
                "direct_links": ["fresh", "missing-batch", "missing-dataset", "back"],
            }
            (directory / "library-verified.json").write_text(
                json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print("PASS", result)
        except BaseException:
            page.screenshot(path=directory / "library-failure.png")
            print(blocked, errors, len(checked), root.inner_text()[-400:])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    args = ArgumentParser()
    args.add_argument("--dataset", required=True)
    args.add_argument("--run", required=True)
    args.add_argument("--output", type=Path, required=True)
    args.add_argument("--document", type=Path, nargs="+", required=True)
    test_library(args.parse_args())
