"""Exercise the installed AI template on 5173 in a private browser.

Takes a trusted, already reviewed 21-step local workflow and the matching
nine-stage run.json. An explicit --pid is required and must identify a
separate, blank and unsaved Petrel test project. Only --to-check permits
local computations and the first read-only geology.check. No imports,
project changes, draft saves or approval dialogs are allowed at any time.
"""

import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

BASE = "http://127.0.0.1:5173"
PROMPT = "请从井头开始完整建模并导出，按推荐的深度面区间建立 64×72×8 网格，考虑断层和边界，按井样本赋值。在质检和导出前各设断点。第 9 步 Ocean 井轨迹导出按 1 厘米偏差加密。"
LOCAL = [
    "wells",
    "trajectories",
    "logs",
    "surfaces",
    "constraints",
    "grid",
    "properties",
    "qc",
    "export",
]
EXPORTS = [
    "model.grdecl",
    "properties.csv",
    "ties.csv",
    "ocean.tsv",
    "ocean_wells.tsv",
    "ocean_grid.tsv",
]
STOPS = [8, 9, 10, 11, 14, 17, 20]


def read(path):
    return json.loads(path.read_bytes())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save(f, value):
    with f.open("x", encoding="utf-8") as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2, allow_nan=False)


def check(args):
    doc = read(args.document)
    paths = read(args.reference)
    expected = doc["steps"]
    dataset = paths["dataset"]
    output = args.output.resolve()
    if (
        not __debug__
        or args.pid <= 0
        or output.is_relative_to(args.reference.parent.resolve())
    ):
        raise ValueError(
            "Provide a dedicated test PID and new output folder away from the model"
        )
    assert len(expected) == 21 and doc["breakpoints"] == STOPS
    assert all(
        x["params"]["dataset"] == dataset and not x["params"].get("checkpoint")
        for x in expected
    )
    assert [x["op"] for x in expected[:9]] == ["geology." + k for k in LOCAL]
    assert re.fullmatch(r"geo-[0-9a-f]{16}", dataset)
    assert paths["stage"] == "export" and len(paths["hashes"]) == 22
    for k in EXPORTS:
        assert sha(args.reference.parent / k) == paths["hashes"][k]
    for j, kind in enumerate(("surfaces", "wells", "grid", "tops")):
        check1, action, check2 = expected[9 + 3 * j : 12 + 3 * j]
        params = {"dataset": dataset, "kind": kind, "checkpoint": ""}
        assert action == {"op": "geology.import", "params": params}
        for check_row, condition in ((check1, "ready"), (check2, "verified")):
            assert check_row == {
                "op": "geology.check",
                "params": {**params, "expect": condition},
            }
    output.mkdir(parents=True, exist_ok=False)
    requested, validated, errors, stops, events = [], [], [], [], []
    pid = str(args.pid)
    project = cursor = run = ""
    bridge = {}
    until = 0
    with sync_playwright() as toolkit:
        browser = toolkit.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1660, "height": 1110},
            locale="zh-CN",
            service_workers="block",
        )
        page.set_default_timeout(40000)
        root = page.locator(".pt-root")

        def btn(label):
            return root.get_by_role("button", name=label, exact=True)

        def checked_host():
            nonlocal project, bridge
            reply = page.request.get(
                BASE + "/api/petrel/connection",
                headers={
                    "X-Petrel-Pid": pid,
                    "X-Agent-Id": "default",
                    "X-Petrel-Studio": "1",
                },
                max_redirects=0,
            )
            assert reply.status == 200
            body = reply.json()
            assert (
                body["ok"]
                and body["bridge"]["pid"] == args.pid
                and body["bridge"]["hostVersion"] == "2022.2"
            )
            assert body["bridge"]["protocol"] == 1 and body["bridge"]["version"] in (
                "1.2.0",
                "1.2.1",
                "1.3.0",
                "1.4.0",
            )
            assert body["project"] and (not project or project == body["project"])
            assert not bridge or bridge == body["bridge"]
            project = body["project"]
            bridge = body["bridge"]
            p = body["result"]
            assert all(
                p[k] is True
                for k in (
                    "open",
                    "name_blank",
                    "unnamed",
                    "project_info_available",
                    "writable",
                )
            )
            assert all(
                p[k] is False
                for k in ("project_closed", "project_file_present", "dirty")
            )

        def capture(body, i):
            nonlocal cursor, run
            assert (
                body["ok"]
                and body["executed"]
                and body["completed"] == list(range(1, i + 1))
            )
            assert body["session"] and (not cursor or cursor == body["session"])
            cursor = body["session"]
            [row] = body["steps"]
            assert (
                row["ok"] and row["index"] == i and row["op"] == expected[i - 1]["op"]
            )
            result = row["result"]
            assert result["run_id"] and (not run or result["run_id"] == run)
            run = result["run_id"]
            event = {"index": i, "op": row["op"], "run_id": run}
            if i == 8:
                assert result["passed"] is True and result["inverted_cells"] == 0
                event.update(passed=True, inverted_cells=0)
            elif i == 9:
                folder = Path(result["directory"])
                meta = read(folder / "run.json")
                assert (
                    meta["run_id"] == run
                    and run != paths["run_id"]
                    and meta["params"] == paths["params"]
                )
                assert len(meta["hashes"]) == 22
                matches = [
                    k for k, v in paths["hashes"].items() if meta["hashes"][k] == v
                ]
                assert set(paths["hashes"]) - set(matches) <= {"qc.json", "export.json"}
                for k in EXPORTS:
                    assert k in matches and sha(folder / k) == paths["hashes"][k]
                event.update(
                    reference_matches=matches,
                    matched_exports={k: paths["hashes"][k] for k in EXPORTS},
                )
            elif i == 10:
                assert (
                    result["kind"] == "surfaces"
                    and result["transfer_status"] == "ready"
                    and result["ready"] is True
                )
                assert (
                    result["sha256"].lower() == paths["hashes"]["ocean.tsv"]
                    and result["metric_confirmed"]
                )
                assert (
                    result["inventory_only"] is False
                    and result["before"] == result["after"]
                )
                assert all(v == 0 for v in result["before"].values())
                event.update(
                    kind="surfaces",
                    sha256=result["sha256"].lower(),
                    ready=True,
                    empty=True,
                )
            events.append(event)
            print("verified", i, event["op"], run, flush=True)

        def guard(route):
            req = route.request
            key = urlsplit(req.url).path.split("/api/petrel/")[-1]
            picked = req.headers.get("x-petrel-pid")
            try:
                assert urlsplit(req.url).netloc == "127.0.0.1:5173"
                if req.method == "GET":
                    assert key in (
                        "datasets",
                        "schema",
                        "instances",
                        "library",
                        "model/history",
                        "model/report",
                        "model/preview",
                    ) or (key == "connection" and picked == pid)
                    return route.continue_()
                assert req.method == "POST" and not errors
                body = req.post_data_json
                if key == "model/plan":
                    assert (
                        not requested
                        and body["mode"] == "ai"
                        and body["prompt"] == PROMPT
                        and body["dataset"] == dataset
                    )
                    assert not body.get("previous") and not body.get("basis_run")
                    requested.append(key)
                    return route.continue_()
                if key == "plan":
                    assert body["steps"] in (expected[:9], expected)
                    validated.append(len(body["steps"]))
                    return route.continue_()
                assert key == "debug" and args.to_check and picked == pid
                i = len(events) + 1
                assert 1 <= i <= until <= 10 and validated[:2] == [9, 21]
                assert (
                    body["steps"] == expected
                    and body.get("index") == i
                    and body.get("end") == until
                )
                assert body.get("repeat") is False and body["read_only"] is True
                assert body["project"] == project and body.get("session", "") == cursor
                assert expected[i - 1]["op"] != "geology.import"
                # Record the receipt before the page can request the next step.
                # No retries, redirects, or access to a mutation endpoint.
                response = route.fetch(max_redirects=0, timeout=240000)
                capture(response.json(), i)
                return route.fulfill(response=response)
            except Exception as exc:  # noqa: BLE001 - deny unexpected requests in this QA browser
                import traceback

                errors.append(
                    [
                        key,
                        type(exc).__name__,
                        traceback.extract_tb(exc.__traceback__)[-1].lineno,
                    ]
                )
                print("denied", errors[-1], flush=True)
                return route.abort()

        def preview(name):
            root.screenshot(path=output / (name + ".png"), timeout=20000)

        page.route("**/api/petrel/**", guard)
        page.on("dialog", lambda d: (errors.append(d.type), d.dismiss()))
        page.on("pageerror", lambda err: errors.append(type(err).__name__))
        try:
            checked_host()
            page.goto(BASE + "/petrel", wait_until="domcontentloaded")
            picker = root.get_by_label("Petrel 实例 PID", exact=True)
            expect(picker).to_be_visible(timeout=90000)
            picker.select_option(pid)
            expect(root.locator(".pt-status")).to_have_text("未命名工程")
            btn("地质建模").click()
            root.get_by_label("本机建模资料", exact=True).select_option(dataset)
            btn("建模与井分层交接").click()
            expect(root.get_by_label("地质建模指令", exact=True)).to_have_value(PROMPT)
            with page.expect_response(
                "**/api/petrel/model/plan", timeout=345000
            ) as answer:
                btn("AI 生成建模草稿").click()
            plan = answer.value.json()
            assert plan["ok"] and not plan["executed"] and plan["mode"] == "ai", (
                plan.get("error", {}).get("code")
            )
            assert requested == ["model/plan"] and 1 <= plan["attempts"] <= 3
            draft = {
                k: plan[k]
                for k in ("steps", "breakpoints", "attempts", "executed", "model")
            }
            save(output / "draft.json", draft)
            assert draft["breakpoints"] == [8, 9]
            assert draft["steps"] == expected[:9], (
                "Verify the nine user-approved modeling parameters before executing"
            )
            choose = root.get_by_label("载入内容", exact=True)
            expect(choose).to_have_value("local")
            expect(btn("载入工作台 · 9 步")).to_be_enabled()
            choose.select_option("all")
            expect(btn("载入工作台 · 18 步")).to_be_enabled()
            choose.select_option("all_tops")
            expect(root.locator(".pg-proposal")).to_contain_text("每次写入前暂停")
            expect(btn("载入工作台 · 21 步")).to_be_enabled()
            root.locator(".pg-proposal").screenshot(path=output / "proposal.png")
            btn("载入工作台 · 21 步").click()
            expect(root.locator(".pt-step")).to_have_count(21)
            expect(root.locator(".pt-breakpoint.on")).to_have_count(len(STOPS))
            assert validated == [9, 21] and not errors
            for j in STOPS:
                expect(btn(f"取消第 {j} 步断点")).to_have_count(1)
            btn("我的草稿").click()
            btn("导出当前步骤").click()
            actual = json.loads(root.locator(".pt-catalog textarea").input_value())
            assert actual["steps"] == expected and actual["breakpoints"] == STOPS
            save(output / "draft-21.json", actual)
            btn("工作台").click()
            preview("loaded")
            print("validated", validated, "AI attempts", draft["attempts"], flush=True)
            if args.to_check:
                for stop in STOPS[:4]:
                    until = stop - 1
                    btn("按断点运行" if not stops else "继续").click()
                    expect(root.locator(".pd-state")).to_contain_text(
                        f"第 {stop} 步前", timeout=150000
                    )
                    assert not errors and len(events) == until
                    stops.append(stop)
                    preview("before-" + str(stop))
            checked_host()
            assert not errors and len(events) == (10 if args.to_check else 0)
            save(
                output / "verified.json",
                {
                    "bridge": bridge,
                    "stops": stops,
                    "events": events,
                    "project_writes": 0,
                    "same_clean_project": True,
                    "reference": paths["run_id"],
                    "reference_sha256": sha(args.reference),
                    "checked_draft": sha(args.document),
                    "validated": validated,
                    "prompt": PROMPT,
                    "ai_attempts": draft["attempts"],
                },
            )
            print(
                "PASS AI template, immutable nine-step prefix, local 21-step handoff",
                stops,
                flush=True,
            )
        except Exception:
            print("failure", errors, validated, len(events), flush=True)
            page.screenshot(path=output / "failure.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ("document", "reference", "output"):
        parser.add_argument("--" + field, type=Path, required=True)
    parser.add_argument("--pid", type=int, required=True)
    parser.add_argument("--to-check", action="store_true")
    check(parser.parse_args())
