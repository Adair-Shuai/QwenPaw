"""Exercise actual checkpoint links, radius controls, map, section and 3D.

Only local reads, spatial diagnostics and optionally a fixed, non-private
question are permitted. No flow execution, source change or project write.
"""

import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

QUESTION = "如何判断同层井控不足和空间外推的风险？"


def check(opts):
    opts.output.mkdir(parents=True, exist_ok=True)
    errors, dialog, receipts = [], [], {}
    target = {"dataset": opts.dataset, "run_id": opts.run}
    model_url = (
        "http://127.0.0.1:5173/petrel#petrel-model=" + opts.dataset + "/" + opts.run
    )
    with sync_playwright() as driver:
        browser = driver.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1660, "height": 1800},
            locale="zh-CN",
            service_workers="block",
        )
        page.set_default_timeout(40000)

        def guard(route):
            req = route.request
            key = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
            if req.method == "GET" and key in (
                "instances",
                "connection",
                "schema",
                "datasets",
                "model/report",
                "model/preview",
            ):
                return route.continue_()
            if req.method == "POST":
                data = req.post_data_json
                if key == "model/support" and data in (
                    {**target, "radius_m": 1500},
                    {**target, "radius_m": 750},
                ):
                    return route.continue_()
                if (
                    opts.model
                    and key == "model/advice"
                    and data
                    == {
                        **target,
                        "prompt": QUESTION,
                        "support_radius_m": 1500,
                        "include_validation": False,
                    }
                ):
                    return route.continue_()
            errors.append("blocked " + key)
            return route.abort()

        def collect(resp):
            group = urlsplit(resp.url).path.split("/api/petrel/")[-1]
            if group in ("model/support", "model/preview", "model/advice"):
                data = resp.json()
                if not data.get("ok"):
                    errors.append(data.get("error", {}).get("code", "empty response"))
                    return
                receipts.setdefault(group, []).append(data["result"])

        page.route("**/api/petrel/**", guard)
        page.on("response", collect)
        page.on("pageerror", lambda e: errors.append(str(e)[:220]))
        page.on("dialog", lambda d: (dialog.append(d.type), d.dismiss()))
        page.goto(model_url, wait_until="domcontentloaded")
        root = page.locator(".pt-root")
        btn = lambda name: root.get_by_role("button", name=name, exact=True)
        field = lambda name: root.get_by_label(name, exact=True)
        panel = root.locator(".pg-support")
        view = root.locator(".gp-view")

        def check_response(radius):
            data = receipts["model/support"][-1]
            grid = receipts["model/preview"][0]
            assert data["radius_m"] == radius
            assert all(data[k] == v for k, v in target.items())
            assert data["active_cells"] == grid["active_count"]
            sample = data["map"]
            assert sample["i"] == grid["i"] and sample["j"] == grid["j"]
            for key in ("poro", "lith"):
                values = sample[key]
                assert len(values) == len(grid["porosity_pct"])
                assert all(
                    (v is None) == (p is None)
                    for v, p in zip(values, grid["porosity_pct"], strict=True)
                )
                assert sum(data[key]) == data["active_cells"]
                for i in range(4):
                    assert sum(row[key][i] for row in data["layers"]) == data[key][i]
                if grid["nx"] == len(grid["i"]) and grid["ny"] == len(grid["j"]):
                    bins = [0] * 4
                    for v in values:
                        if v is not None:
                            bins[min(3, v)] += 1
                    assert bins == data[key]
            assert data["both_ge3"] == sum(r["both_ge3"] for r in data["layers"])
            expect(panel).to_contain_text(f"{data['both_ge3']:,}")
            return data

        try:
            expect(root.locator(".pg-right .pg-id")).to_contain_text(
                opts.run, timeout=100000
            )
            expect(btn("孔隙度井数")).to_have_count(0)
            expect(panel).to_be_visible()
            expect(view.locator("canvas").first).to_be_visible()
            radius = field("同层井控半径（米）")
            radius.fill("0")
            btn("检查同层井控").click()
            expect(panel.get_by_role("alert")).to_contain_text("20,000")
            assert "model/support" not in receipts
            radius.fill("1500")
            btn("检查同层井控").click()
            expect(btn("孔隙度井数")).to_be_visible(timeout=80000)
            a = check_response(1500)
            btn("孔隙度井数").click()
            expect(view.locator(".gp-sect-head")).to_contain_text("孔隙度井数")
            expect(view.locator(".gp-legend").first).to_contain_text("≥ 3 口")
            picture = view.locator("canvas").first
            expect(picture).to_have_attribute(
                "aria-label", "孔隙度井数平面图，方向键选择单元"
            )
            expect(view.locator(".gp-readout")).to_contain_text("岩性井数 (口)")
            panel.screenshot(path=opts.output / "support.png")
            view.screenshot(path=opts.output / "map.png")
            btn("岩性井数").click()
            expect(view.locator(".gp-sect-head")).to_contain_text("岩性井数")
            root.locator(".g3-toggle").click()
            field("三维着色属性").select_option("poroWells")
            expect(root.locator(".g3-reading")).to_contain_text("1500 米内")
            cube = root.locator(".g3-stage canvas")
            cube.scroll_into_view_if_needed()
            expect(cube).to_be_visible()

            # Render two real data channels. Directly compare their visible canvases.
            def image_bytes():
                page.evaluate(
                    "() => new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))"
                )
                return cube.screenshot()

            poro = image_bytes()
            field("三维着色属性").select_option("lithWells")
            lith = image_bytes()
            assert len(poro) > 3000 and len(lith) > 3000
            if a["map"]["poro"] != a["map"]["lith"]:
                assert lith != poro, "no change in 3D display"
            root.locator(".g3-inspector").screenshot(path=opts.output / "cube.png")
            if opts.model:
                btn(QUESTION).click()
                btn("提问").click()
                expect(root.locator(".pg-answer")).to_be_visible(timeout=330000)
                result = receipts["model/advice"][-1]
                assert any("同一 K 层" in v for v in result["diagnostics"])
                (opts.output / "answer.json").write_text(
                    json.dumps(
                        {k: result[k] for k in ("answer", "model", "diagnostics")},
                        ensure_ascii=False,
                        indent=2,
                    ),
                    encoding="utf-8",
                )
            radius.fill("750")
            expect(panel).to_contain_text("尚未按新半径检查")
            btn("重新检查井控").click()
            expect(panel.locator(".pg-coverage b").first).to_contain_text("750 米内")
            expect(root.locator(".g3-reading")).to_contain_text("750 米内")
            b = check_response(750)
            assert a["both_ge3"] >= b["both_ge3"]
            for key in ("poro", "lith"):
                assert a[key][0] <= b[key][0]
                assert all(
                    x is None or x >= y
                    for x, y in zip(a["map"][key], b["map"][key], strict=True)
                )
            for width in (1150, 440):
                page.set_viewport_size({"width": width, "height": 860})
                settle_layout(root)
                assert root.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2")
                assert view.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2")
            assert not errors and not dialog, (errors, dialog)
            assert len(receipts["model/support"]) == 2
            values = [{k: v for k, v in x.items() if k != "map"} for x in (a, b)]
            (opts.output / "checked.json").write_text(
                json.dumps(values, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print("PASS", opts.run, a["active_cells"], a["both_ge3"], b["both_ge3"])
        except BaseException:
            page.screenshot(path=opts.output / "support-failure.png")
            print(errors, dialog, list(receipts), root.inner_text()[-280:])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--dataset", required=True)
    parser.add_argument("--run", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model", action="store_true")
    check(parser.parse_args())
