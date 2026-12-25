"""Real 5173 comparison and porosity assumptions. No model or project writes.

Exercise current, alternate, incompatible and missing references through the
mounted controls. Optional adviser gets one fixed, non-private question.
"""

import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

QUESTION = "怎样解释这两批模型的差异？"


def exercise(opts):
    out = opts.output
    out.mkdir(exist_ok=False, parents=True)
    addr = "http://127.0.0.1:5173/petrel#petrel-model=" + opts.dataset + "/"
    target = {"dataset": opts.dataset, "run_id": opts.run}
    allowed = (opts.manual, opts.alternative, opts.other, "0" * 16)
    errors, requests, results = [], [], {}
    with sync_playwright() as driver:
        browser = driver.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1600, "height": 1100},
            service_workers="block",
            locale="zh-CN",
        )
        page.set_default_timeout(60000)

        def guard(route):
            req = route.request
            path = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
            if req.method == "GET" and path in (
                "instances",
                "connection",
                "schema",
                "datasets",
                "model/report",
                "model/preview",
                "model/history",
                "library",
            ):
                return route.continue_()
            if req.method == "POST":
                body = req.post_data_json
                if path == "model/compare" and any(
                    body == {**target, "reference_id": rid} for rid in allowed
                ):
                    requests.append(body["reference_id"])
                    return route.continue_()
                if path == "model/units" and body == target:
                    requests.append("units")
                    return route.continue_()
                if (
                    opts.model
                    and path == "model/advice"
                    and body
                    == {
                        **target,
                        "prompt": QUESTION,
                        "include_units": True,
                        "reference_id": opts.alternative,
                        "include_validation": False,
                    }
                ):
                    requests.append("advice")
                    return route.continue_()
            errors.append("blocked " + path)
            return route.abort()

        page.route("**/api/petrel/**", guard)
        page.on("pageerror", lambda e: errors.append(str(e)[:140]))
        page.on("dialog", lambda d: (errors.append(d.type), d.dismiss()))
        page.goto(addr + opts.run, wait_until="domcontentloaded")
        root = page.locator(".pt-root")
        select = root.get_by_label("基准批次号或链接", exact=True)
        check = root.locator(".pg-review").filter(
            has=page.locator('select[aria-label="选择对比基准"]')
        )
        units = root.locator(".pg-review").filter(has_text="孔隙度单位试算")
        btn = lambda label: root.get_by_role("button", name=label, exact=True)

        def compare(ref, as_link=False):
            select.fill(addr + ref if as_link else ref)
            expect(check.locator(".pg-comparison")).to_have_count(0)
            with page.expect_response("**/api/petrel/model/compare") as resp:
                btn("开始对比").click()
            payload = resp.value.json()
            if ref == "0" * 16:
                assert payload["error"]["code"] == "MISSING_CHECKPOINT"
                expect(check.get_by_role("alert")).to_contain_text("基准批次核对失败")
                expect(btn("重试所选基准")).to_be_visible()
                with page.expect_response("**/api/petrel/model/compare"):
                    btn("重试所选基准").click()
                expect(btn("重试所选基准")).to_be_visible()
                return {}
            assert payload["ok"], payload.get("error", {}).get("code")
            data = payload["result"]
            assert data["run_id"] == opts.run and data["reference_id"] == ref
            assert data["dataset"] == opts.dataset
            expect(check.locator(".pg-comparison")).to_contain_text(ref[:8])
            return data

        try:
            expect(root.locator(".pg-id")).to_contain_text(opts.run, timeout=90000)
            check.locator("summary").first.click()
            for invalid in (opts.run, "abc", "http://example.invalid/" + opts.other):
                select.fill(invalid)
                btn("开始对比").click()
                expect(check.get_by_role("alert")).to_be_visible()
            assert not requests
            compare("0" * 16)
            first = compare(opts.manual)
            assert first["comparable"] and first["comparison"]["pore_delta_m3"] == 0
            assert first["comparison"]["lith_changed"] == 0
            other = compare(opts.other)
            assert (
                not other["comparable"]
                and not other["layers"]
                and other["comparison"] is None
            )
            expect(check.locator(".pg-warning")).to_contain_text("无法按单元比较")
            check.screenshot(path=out / "different.png")
            alternative = compare(opts.alternative, True)
            c = alternative["comparison"]
            assert (
                c["common_cells"] and c["added_cells"] > 0 and c["removed_cells"] == 0
            )
            assert c["lith_changed"] > 0
            assert (
                sum(v["common_cells"] for v in alternative["layers"])
                == c["common_cells"]
            )
            check.locator("summary").last.click()
            expect(check.get_by_role("table").nth(1).locator("tbody tr")).to_have_count(
                len(alternative["layers"])
            )
            check.screenshot(path=out / "comparison.png")
            results["comparison"] = alternative
            units.locator("summary").first.click()
            with page.expect_response("**/api/petrel/model/units") as resp:
                btn("试算三种单位口径").click()
            response = resp.value.json()
            assert response["ok"]
            report = response["result"]
            assert report["run_id"] == opts.run and report["dataset"] == opts.dataset
            expect(units.get_by_role("table").locator("tbody tr")).to_have_count(3)
            expected = json.loads(opts.rebuild.read_text("utf-8"))
            assert expected["run_id"] == opts.run
            for item in report["variants"]:
                ref = expected["variants"][item["policy"]]
                assert item["pore_volume_m3"] == ref["pore_volume_m3"]
                assert item["active_cells"] == ref["active_cells"]
                assert item["gt_1pp"] == ref["overlap"]["absolute_change_gt_1pp"]
                assert abs(item["delta_pct"] - ref["change_pct"]) < 1e-9
            units.screenshot(path=out / "units.png")
            results["units"] = report
            if opts.model:
                btn(QUESTION).click()
                with page.expect_response(
                    "**/api/petrel/model/advice", timeout=120000
                ) as reply:
                    btn("提问").click()
                data = reply.value.json()
                assert data["ok"] and data["executed"] is False
                notes = data["result"]["diagnostics"]
                assert any("试算小值孔隙度" in n for n in notes)
                assert any("同网格对比" in n for n in notes)
                assert any("活动范围发生变化" in n for n in notes)
                expect(root.locator(".pg-answer")).to_be_visible()
                results["adviser"] = {
                    "model": data["result"]["model"],
                    "diagnostics": notes,
                    "answered": bool(data["result"]["answer"]),
                    "executed": False,
                }
            for width in (390, 1360):
                page.set_viewport_size({"width": width, "height": 1040})
                settle_layout(root)
                for card in (check, units):
                    expect(card).to_be_visible()
                    assert card.evaluate("(el)=>el.scrollWidth<=el.clientWidth+2")
                    assert card.evaluate(
                        "(el)=>el.getBoundingClientRect().right<=innerWidth+2"
                    )
                if width == 390:
                    units.screenshot(path=out / "compact.png")
            btn("到第 3 步核对单位").click()
            expect(root.locator('.pt-step-title[aria-current="step"]')).to_contain_text(
                "整理测井与岩性"
            )
            expect(root.get_by_label("未标单位的小值孔隙度", exact=True)).to_have_value(
                "exclude"
            )
            expect(root.locator(".pt-step")).to_have_count(9)
            expect(btn("运行区间")).to_be_visible()
            root.screenshot(path=out / "check-step3.png")
            assert requests == [
                "0" * 16,
                "0" * 16,
                opts.manual,
                opts.other,
                opts.alternative,
                "units",
            ] + (["advice"] if opts.model else [])
            assert not errors, errors
            results.update(
                {
                    "writes": 0,
                    "requests": requests,
                    "selected": 3,
                    "range_end": 9,
                    "cross_grid_rejected": True,
                    "manual_pore_delta_m3": 0,
                    "verified_against_rebuilds": 3,
                }
            )
            (out / "verified.json").write_text(
                json.dumps(results, ensure_ascii=False, allow_nan=False, indent=2),
                "utf-8",
            )
            print(
                "PASS",
                opts.run,
                "real comparison, 3 units, reference retry, step 3 and responsive layout",
            )
        except BaseException:
            page.screenshot(path=out / "error.png")
            print("API requests", requests, "errors", errors)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser()
    for name in ["dataset", "run", "manual", "other", "alternative"]:
        parser.add_argument("--" + name, required=True)
    parser.add_argument("--rebuild", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model", action="store_true")
    exercise(parser.parse_args())
