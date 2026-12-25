"""Mounted 5173 controls for survey QC and individually bound curve decisions.

Use a real, pre-registered three-curve reference and a matching independent
scenario JSON. The only optional model call is a fixed public question.
No model, workflow, dataset, or project writes are allowed.
"""

import json
import math
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

QUESTION = "如何判断逐井单位试算的影响？"


def visit(o):
    spec = json.loads(o.scenarios.read_text("utf-8"))
    ref = spec["models"][o.case]["variants"][o.code]
    order = spec["well_order"]
    selection = [ref["policies"][name] for name in order]
    target = {"dataset": o.dataset, "run_id": o.run}
    address = "http://127.0.0.1:5173/petrel#petrel-model=" + o.dataset + "/" + o.run
    result, errors, plans, posts = {}, {}, [], []
    o.output.mkdir(parents=True, exist_ok=False)
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1540, "height": 1120},
            service_workers="block",
            locale="zh-CN",
        )
        page.set_default_timeout(95000)

        def restrict(route):
            req = route.request
            p = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
            if req.method == "GET" and p in (
                "instances",
                "connection",
                "schema",
                "datasets",
                "model/history",
                "model/preview",
                "model/report",
                "library",
            ):
                return route.continue_()
            if req.method == "POST":
                args = req.post_data_json
                posts.append(p)
                if p == "model/surveys" and args == target:
                    return route.continue_()
                if p == "model/units/trial" and args == {
                    **target,
                    "selections": selection,
                }:
                    return route.continue_()
                if p == "model/units/inspect" and args == {
                    **target,
                    "well_units": result.get("binding"),
                }:
                    return route.continue_()
                if p == "plan":
                    plans.append(args["steps"])
                    return route.continue_()
                if (
                    o.model
                    and p == "model/advice"
                    and args
                    == {
                        **target,
                        "prompt": QUESTION,
                        "include_validation": False,
                        "include_surveys": True,
                        "individual_units": selection,
                    }
                ):
                    return route.continue_()
            errors[p] = "blocked"
            return route.abort()

        page.route("**/api/petrel/**", restrict)
        page.on("dialog", lambda d: (errors.update({"dialog": d.type}), d.dismiss()))
        page.on("pageerror", lambda e: errors.update({"page": str(e)[:175]}))
        root = page.locator(".pt-root")
        btn = lambda key: root.get_by_role("button", name=key, exact=True)
        label = lambda a: root.get_by_label(a, exact=True)

        def survey_test():
            card = root.locator(".pg-survey")
            card.locator("summary").first.click()
            with page.expect_response("**/api/petrel/model/surveys") as msg:
                btn("检查本批井轨迹").click()
            info = msg.value.json()
            assert info["ok"], info.get("error", {}).get("code")
            audit = info["result"]
            stats = audit["summary"]
            assert stats["wells"] == len(audit["wells"])
            assert (
                stats["valid_stations"] + stats["vertical_start_assumed"]
                == stats["model_stations"]
            )
            assert stats["invalid_stations"] == sum(
                w["invalid_stations"] for w in audit["wells"]
            )
            assert stats["large_turn_wells"] and stats["long_equal_wells"]
            result["survey"] = stats
            result["thresholds"] = audit["thresholds"]
            select = label("测斜筛选条件")
            well = label("查看测斜井")
            expect(card.locator(".pg-well")).to_be_visible()
            for mode, field in [
                ("equal", "long_equal_wells"),
                ("invalid", "invalid_wells"),
                ("start", "vertical_start_assumed"),
                ("all", "wells"),
            ]:
                select.select_option(mode)
                expect(well.locator("option")).to_have_count(stats[field])
            chosen = next(
                w
                for w in audit["wells"]
                if w["equal_run"]
                and w["equal_run"]["count"] >= audit["thresholds"]["equal_run"]
            )
            label("按井名筛查").fill(chosen["name"].lower())
            well.select_option(chosen["name"])
            expect(card.locator(".pg-well")).to_contain_text("井斜与方位非零同值")
            label("按井名筛查").fill("zznomatchxx")
            expect(card).to_contain_text("无匹配井")
            label("按井名筛查").fill("")
            select.select_option("equal")
            card.screenshot(path=o.output / "survey.png")
            return card

        try:
            page.goto(address, wait_until="domcontentloaded")
            expect(root.locator(".pg-id")).to_contain_text(o.run, timeout=90000)
            card = survey_test()
            units = root.locator(".pg-review").filter(has_text="孔隙度单位试算")
            units.locator("summary").first.click()
            individual = units.locator(".pg-individual")
            individual.locator("summary").first.click()
            for name, choice in zip(order, selection, strict=True):
                label(name + " 孔隙度解释").select_option(choice)
            with page.expect_response("**/api/petrel/model/units/trial") as msg:
                btn("试算这组选择").click()
            info = msg.value.json()
            assert info["ok"], info.get("error", {}).get("code")
            v = info["result"]
            result["binding"] = v["params"]["well_units"]
            assert result["binding"] and v["current"] == "exclude"
            assert v["pore_volume_m3"] == ref["metrics"]["pore_volume_m3"]
            assert v["active_cells"] == ref["metrics"]["active_cells"]
            assert v["gt_1pp"] == ref["metrics"]["overlap"]["absolute_change_gt_1pp"]
            assert math.isclose(
                v["pore_delta_m3"],
                v["pore_common_delta_m3"] + v["pore_added_m3"] - v["pore_removed_m3"],
                abs_tol=1e-6,
            )
            for name, row in zip(order, v["rows"], strict=True):
                assert row["after"]["samples"] == ref["added_by_well"][name]["samples"]
            result["trial"] = {k: v[k] for k in v if k not in ("params", "dataset")}
            expect(individual).to_contain_text("共同格贡献")
            expect(btn("将试算设置带入第 3 步")).to_be_enabled()
            units.screenshot(path=o.output / "individual.png")
            for width in (360, 320, 1540):
                page.set_viewport_size({"width": width, "height": 1600})
                settle_layout(root)
                for c in (card, individual):
                    assert c.evaluate(
                        "(el)=>el.scrollWidth<=el.clientWidth+2 && el.getBoundingClientRect().right<=innerWidth+1"
                    ), (width, c.evaluate("el=>[el.className,el.clientWidth,el.scrollWidth]"))
                if width == 360:
                    individual.screenshot(path=o.output / "compact.png")
                    card.screenshot(path=o.output / "survey-compact.png")
            if o.model:
                btn(QUESTION).click()
                with page.expect_response(
                    "**/api/petrel/model/advice", timeout=127000
                ) as advice:
                    btn("提问").click()
                answer = advice.value.json()
                assert answer["ok"] and answer["executed"] is False
                diag = answer["result"]["diagnostics"]
                assert "逐井试算" in str(diag) and "方向突变" in str(diag)
                assert all(
                    k not in str(diag)
                    for k in [*order, o.run, o.dataset, result["binding"]]
                )
                result["advice"] = {
                    "model": answer["result"]["model"],
                    "diagnostics": diag,
                    "executed": False,
                    "answered": bool(answer["result"]["answer"]),
                }
                expect(root.locator(".pg-answer")).to_be_visible()
            btn("将试算设置带入第 3 步").click()
            expect(root.locator('.pt-step-title[aria-current="step"]')).to_contain_text(
                "整理测井与岩性"
            )
            expect(label("未标单位的小值孔隙度")).to_be_disabled()
            with page.expect_response("**/api/petrel/model/units/inspect") as reply:
                btn("核对逐井设置").click()
            response = reply.value.json()
            assert response["ok"] and response["result"]["rows"] == [
                {"well": name, "policy": choice}
                for name, choice in zip(order, selection, strict=True)
            ]
            for name in order:
                expect(root.locator(".pt-decision")).to_contain_text(name)
            btn("校验流程").click()
            expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
            assert len(plans) == 1 and len(plans[0]) == 9
            assert plans[0][2]["params"]["well_units"] == result["binding"]
            assert plans[0][2]["params"]["checkpoint"] == o.run
            root.screenshot(path=o.output / "stage3.png")
            btn("清除逐井设置").click()
            expect(label("未标单位的小值孔隙度")).to_be_enabled()
            expect(label("未标单位的小值孔隙度")).to_have_value("exclude")
            expect(root.locator(".pt-decision")).to_have_count(0)
            assert not errors, errors
            result.pop("binding")
            result.update(
                {
                    "run": o.run,
                    "posts": posts,
                    "writes": 0,
                    "case": o.case,
                    "code": o.code,
                }
            )
            (o.output / "verified.json").write_text(
                json.dumps(result, ensure_ascii=False, indent=2), "utf-8"
            )
            print(
                "PASS survey, scope filters, exact per-well QA, decision inspection, plan, reset, no writes",
                posts,
            )
        except BaseException:
            print("Errors", errors, posts)
            page.screenshot(path=o.output / "error.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser()
    for key in ("run", "dataset", "code", "case"):
        parser.add_argument("--" + key, required=True)
    for key in ("output", "scenarios"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--model", action="store_true")
    visit(parser.parse_args())
