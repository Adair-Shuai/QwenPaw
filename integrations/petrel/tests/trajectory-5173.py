"""Verify the two workbench paths for an adaptive, one-node export.

By default, only prepare and validate. --run allows one local export per mode.
Provide a completed legacy-sampled batch and independently computed metrics.
No project operations, model edits, workflow saves, or unpinned runs.
"""

import argparse
import hashlib
import json
import math
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

PROMPT = (
    "只把第 9 步的 Ocean 井轨迹导出改为按 1 厘米偏差加密，其他参数不变。"
    "保留九步和原有断点。"
)
EXPECTED = {"index": 9, "field": "well_tolerance_m", "before": 0, "after": 0.01}
STAGES = (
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
EXCHANGE = ("ocean.tsv", "ocean_wells.tsv", "ocean_grid.tsv")


def read(file):
    return json.loads(file.read_bytes())


def sha(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def save(file, value):
    with file.open("x", encoding="utf8") as fp:
        json.dump(value, fp, ensure_ascii=False, indent=2, allow_nan=False)


def verify_export(path, result, original, expected):
    base = path.parent / result["run_id"]
    assert base != path and base.resolve() == Path(result["directory"]).resolve()
    child = read(base / "run.json")
    assert child["run_id"] == base.name and child["derived_from"] == path.name
    params = {**original["params"]["export"], "well_tolerance_m": 0.01}
    assert child["params"] == {**original["params"], "export": params}
    assert set(child["hashes"]) == set(original["hashes"])
    for name, value in child["hashes"].items():
        assert sha(base / name) == value
        assert (value != original["hashes"][name]) == (
            name in (*EXCHANGE, "export.json")
        )
    for name in EXCHANGE:
        before = (path / name).read_bytes().split(b"\n", 1)
        after = (base / name).read_bytes().split(b"\n", 1)
        assert before[0] != after[0] and after[0].endswith(
            result["batch_sha256"].encode()
        )
        if name != "ocean_wells.tsv":
            assert before[1] == after[1]
    stats = result["well_station_qc"]
    assert read(base / "export.json")["well_station_qc"] == stats
    assert stats["mode"] == "adaptive" and stats["max_station_error_m"] <= 0.01
    assert stats["markers"] == expected["markers"]
    scheme = expected["schemes"]["0.01+markers"]
    assert (base / "ocean_wells.tsv").stat().st_size == scheme["bytes"]
    assert result["well_stations"] == scheme["stations"]
    for field, target in [
        ("station", "linear_after_tsv"),
        ("marker", "linear_markers"),
    ]:
        assert math.isclose(
            stats[f"max_{field}_error_m"],
            scheme["accuracy"][target]["distance_m"],
            abs_tol=1e-9,
        )
    return {
        "run_id": child["run_id"],
        "dispatches": [9],
        "stats": stats,
        "unchanged": len(child["hashes"]) - 4,
        "saved_stations": result["well_stations"],
        "hashes": child["hashes"],
    }


def visit(args):
    src = args.batch.resolve(strict=True)
    original, reference = read(src / "run.json"), read(args.metrics)
    assert original["stage"] == "export" and not original["params"]["export"].get(
        "well_tolerance_m"
    )
    did, rid = original["dataset"], original["run_id"]
    assert rid == src.name and reference["previous_tsv_match"] is True
    assert (
        reference["hashes"]["ocean_wells.tsv"] == original["hashes"]["ocean_wells.tsv"]
    )
    assert all(sha(src / f) == v for f, v in original["hashes"].items())
    args.output.mkdir(parents=True, exist_ok=False)
    summary = {"source": rid, "cases": {}, "host_writes": 0}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)

        def check_mode(mode):
            evidence = summary["cases"][mode] = {}
            page = browser.new_page(
                viewport={"width": 1480, "height": 1190},
                locale="zh-CN",
                service_workers="block",
            )
            page.set_default_timeout(100000)
            errors, posts, sent = [], [], []

            def local(data, *, strict):
                if [r["op"] for r in data["steps"]] != ["geology." + s for s in STAGES]:
                    return False
                for r, stage in zip(data["steps"], STAGES, strict=True):
                    p = r["params"]
                    if (
                        p.get("dataset") != did
                        or stage != "wells"
                        and p.get("checkpoint") != rid
                    ):
                        return False
                    if stage != "export":
                        continue
                    for k, value in original["params"]["export"].items():
                        if p.get(k) != value:
                            return False
                    if p.get("mapaxes", False) != original["params"]["export"].get(
                        "mapaxes", False
                    ):
                        return False
                    if strict and p.get("well_tolerance_m") != 0.01:
                        return False
                return True

            def guard(route):
                req = route.request
                key = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
                if req.method == "GET" and key in {
                    "schema",
                    "instances",
                    "connection",
                    "datasets",
                    "library",
                    "model/preview",
                    "model/report",
                    "model/history",
                }:
                    return route.continue_()
                if req.method == "POST":
                    data = req.post_data_json
                    posts.append(key)
                    if (
                        key == "model/plan"
                        and mode == "ai"
                        and (
                            data.get("prompt") == PROMPT
                            and data.get("basis_run") == rid
                            and data.get("dataset") == did
                            and posts.count(key) == 1
                        )
                    ):
                        return route.continue_()
                    if key == "plan" and local(data, strict=False):
                        return route.continue_()
                    if (
                        key == "debug"
                        and args.run
                        and not sent
                        and (
                            data["index"] == 9
                            and data["read_only"] is True
                            and local(data, strict=True)
                        )
                    ):
                        sent.append(9)
                        save(
                            args.output / f"{mode}-requested.json",
                            {"source": rid, "node": 9},
                        )
                        return route.continue_()
                errors.append("blocked " + key)
                return route.abort()

            page.route("**/api/petrel/**", guard)
            page.on("pageerror", lambda e: errors.append(str(e)[:120]))
            page.on("dialog", lambda d: (errors.append(d.type), d.dismiss()))
            root = page.locator(".pt-root")
            btn = lambda title: root.get_by_role("button", name=title, exact=True)
            field = lambda title: root.get_by_label(title, exact=True)
            try:
                page.goto(
                    f"http://127.0.0.1:5173/petrel#petrel-model={did}/{rid}",
                    wait_until="domcontentloaded",
                )
                expect(root.locator(".pg-right .pg-id")).to_contain_text(
                    rid, timeout=120000
                )
                if mode == "manual":
                    root.locator(".pg-sampling summary").click()
                    btn("准备 1 厘米版 · 仅第 9 步").click()
                else:
                    btn("让 AI 调整这批参数").click()
                    field("地质建模指令").fill(PROMPT)
                    with page.expect_response(
                        "**/api/petrel/model/plan", timeout=350000
                    ) as response:
                        btn("按指令修改草稿").click()
                    draft = response.value.json()
                    if not draft["ok"]:
                        print(
                            "AI",
                            draft["error"].get("code"),
                            draft["error"].get("message", "")[:180],
                        )
                    assert draft["ok"] and draft["executed"] is False
                    assert draft["basis_run"] == rid and draft["changes"] == [EXPECTED]
                    assert draft["breakpoints"] == [8] and draft["restart_at"] == 9
                    assert local(draft, strict=True)
                    proposal = root.locator(".pg-proposal")
                    expect(proposal).to_contain_text("偏差 ≤ 0.01 m")
                    evidence["assistant"] = {
                        k: draft[k]
                        for k in (
                            "attempts",
                            "changes",
                            "model",
                            "restart_at",
                            "breakpoints",
                            "executed",
                        )
                    }
                    proposal.screenshot(path=args.output / "proposal.png")
                    btn("载入并选中第 9 步").click()
                expect(field("起始步骤")).to_have_value("9")
                expect(field("结束步骤")).to_have_value("9")
                expect(field("Ocean 井轨迹采样")).to_have_value("adaptive")
                distance = field("最大三维偏差（米）")
                expect(distance).to_have_value("0.01")
                if mode == "manual":
                    field("Ocean 井轨迹采样").select_option("-1")
                    expect(distance).to_have_count(0)
                    field("Ocean 井轨迹采样").select_option("0")
                    field("Ocean 井轨迹采样").select_option("adaptive")
                    distance.fill("0.00001")
                    btn("校验流程").click()
                    expect(root.locator(".pt-result")).to_contain_text("0.0001")
                    distance.fill("")
                    distance.press_sequentially("0.01", delay=35)
                    expect(distance).to_have_value("0.01")
                with page.expect_response("**/api/petrel/plan") as response:
                    btn("校验流程").click()
                checked = response.value.json()
                assert (
                    checked["ok"]
                    and local(checked, strict=True)
                    and not checked["requires_confirmation"]
                )
                doc = {
                    "name": "1 厘米井轨迹",
                    "steps": checked["steps"],
                    "breakpoints": [8],
                }
                save(args.output / f"{mode}-validated.json", doc)
                if mode == "manual":
                    for width in (360, 1480):
                        page.set_viewport_size({"width": width, "height": 1190})
                        settle_layout(root)
                        assert root.evaluate("el=>el.scrollWidth<=el.clientWidth+2")
                        assert root.locator(".pt-decision").evaluate(
                            "el=>el.scrollWidth<=el.clientWidth+2"
                        )
                root.screenshot(path=args.output / f"{mode}-only.png")
                assert not sent and not errors
                if args.run:
                    with page.expect_response(
                        "**/api/petrel/debug", timeout=200000
                    ) as response:
                        btn("仅运行当前").click()
                    data = response.value.json()
                    assert data["ok"] and data["completed"] == sent == [9]
                    result = data["steps"][0]["result"]
                    evidence.update(verify_export(src, result, original, reference))
                    save(args.output / f"{mode}-result.json", evidence)
                    btn("查看本次结果").click()
                    expect(root.locator(".pg-right .pg-id")).to_contain_text(
                        result["run_id"]
                    )
                    card = root.locator(".pg-sampling")
                    card.locator("summary").click()
                    expect(card).to_contain_text("文本回读最大偏差")
                    expect(btn("准备全部测站版 · 仅第 9 步")).to_be_visible()
                    card.screenshot(path=args.output / f"{mode}-readback.png")
                evidence["posts"] = posts
                assert not errors, errors
                print("PASS", mode, posts, evidence.get("run_id"), flush=True)
            except Exception:
                print("Failed", mode, errors, posts, sent)
                page.screenshot(path=args.output / f"{mode}-failure.png")
                raise
            finally:
                page.close()

        for mode in args.modes:
            check_mode(mode)
        browser.close()
    assert all(sha(src / f) == v for f, v in original["hashes"].items())
    assert read(src / "run.json") == original
    if len(args.modes) == 2:
        assert read(args.output / "ai-validated.json") == read(
            args.output / "manual-validated.json"
        )
        if args.run:
            assert (
                summary["cases"]["ai"]["hashes"] == summary["cases"]["manual"]["hashes"]
            )
    save(args.output / "verified.json", summary)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("batch", "metrics", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument(
        "--modes", nargs="+", choices=("ai", "manual"), default=["manual"]
    )
    parser.add_argument("--run", action="store_true")
    options = parser.parse_args()
    assert len(set(options.modes)) == len(options.modes)
    visit(options)
