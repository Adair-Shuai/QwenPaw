"""Check the installed AI proposal and the opt-in five-group handoff.

Requires a reviewed 24-step document, matching run.json, a new output
directory and an explicit PID for an independent blank Petrel test project.
With Bridge 1.2.0/1.2.1 the proposal must be blocked before it can load.
With Bridge 1.3.0 or 1.4.0 the default only checks the draft. --to-check allows
nine local stages and a single read-only preflight at step 10, never an
import. No draft saves, approval dialogs or retries are permitted.
"""

import argparse
import json
import re
import runpy
import traceback
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

original = runpy.run_path(str(Path(__file__).with_name("ai-handoff-live-5173.py")))
BASE, PROMPT = original["BASE"], original["PROMPT"]
LOCAL, EXPORTS = original["LOCAL"], original["EXPORTS"]
read, sha, save = original["read"], original["sha"], original["save"]
STOPS = [*original["STOPS"], 23]
KINDS = ("surfaces", "wells", "grid", "tops", "logs")


def reviewed(args, *, faults=False):
    if not __debug__ or not 1 <= args.pid <= 4294967295:
        raise ValueError("Use Python without -O and specify a dedicated test PID")
    if args.output.resolve().is_relative_to(args.reference.parent.resolve()):
        raise ValueError("Output must be outside the reference model")
    doc, source = read(args.document), read(args.reference)
    dataset, steps = source["dataset"], doc["steps"]
    assert re.fullmatch(r"geo-[0-9a-f]{16}", dataset)
    assert source["stage"] == "export" and len(source["hashes"]) == 22
    assert len(steps) == (27 if faults else 24)
    assert doc["breakpoints"] == ([*STOPS, 26] if faults else STOPS)
    assert all(
        row["params"]["dataset"] == dataset and not row["params"].get("checkpoint")
        for row in steps
    )
    assert [row["op"] for row in steps[:9]] == ["geology." + k for k in LOCAL]
    assert steps[8]["params"]["well_tolerance_m"] == 0.01
    for i, kind in enumerate((*KINDS, "faults") if faults else KINDS):
        params = {"dataset": dataset, "checkpoint": "", "kind": kind}
        assert steps[9 + 3 * i : 12 + 3 * i] == [
            {"op": "geology.check", "params": dict(params, expect="ready")},
            {"op": "geology.import", "params": params},
            {"op": "geology.check", "params": dict(params, expect="verified")},
        ]
    files = [*EXPORTS, "wells.npz", "logs.npz"]
    if faults:
        files.append("constraints.npz")
    for name in files:
        assert sha(args.reference.parent / name) == source["hashes"][name]
    return steps, source


def evidence(row, source, *, faults=False):
    """Review the requested run without disclosing well names or samples."""
    i, result = row["index"], row["result"]
    run = result["run_id"]
    assert re.fullmatch(r"[0-9a-f]{16}", run) and run != source["run_id"]
    event = {"index": i, "op": row["op"], "run_id": run}
    if i == 3:
        samples = {key: result[key]["samples"] for key in ("pros", "lith")}
        assert all(type(n) is int and n >= 0 for n in samples.values())
        assert sum(samples.values()) > 0
        event.update(accepted_samples=samples)
    elif faults and i == 5:
        assert type(result["sticks"]) is int and result["sticks"] > 0
        event.update(archived_sticks=result["sticks"])
    elif i == 8:
        assert result["passed"] is True and result["inverted_cells"] == 0
        event.update(passed=True, inverted_cells=0)
    elif i == 9:
        qc = result["well_station_qc"]
        assert qc["mode"] == "adaptive" and qc["markers"] > 0
        directory = Path(result["directory"])
        meta = read(directory / "run.json")
        assert meta["run_id"] == run and meta["dataset"] == source["dataset"]
        assert meta["stage"] == "export" and meta["params"] == source["params"]
        assert len(meta["hashes"]) == 22
        matches = [k for k, v in source["hashes"].items() if meta["hashes"][k] == v]
        assert set(source["hashes"]) - set(matches) <= {"qc.json", "export.json"}
        files = [*EXPORTS, "wells.npz", "logs.npz"]
        if faults:
            files.append("constraints.npz")
        for k in files:
            assert k in matches and sha(directory / k) == source["hashes"][k]
        event.update(
            reference_matches=matches,
            matched_exports={k: source["hashes"][k] for k in files},
            trajectory=qc["mode"],
            markers=qc["markers"],
        )
    elif i == 10:
        assert result["kind"] == "surfaces" and result["transfer_status"] == "ready"
        assert result["ready"] is True and result["metric_confirmed"] is True
        assert result["sha256"].lower() == source["hashes"]["ocean.tsv"]
        assert result["inventory_only"] is False and result["before"] == result["after"]
        assert result["before"] and all(v == 0 for v in result["before"].values())
        event.update(
            kind="surfaces", sha256=result["sha256"].lower(), ready=True, empty=True
        )
    return event


def check(args, *, faults=False):
    expected, source = reviewed(args, faults=faults)
    count = len(expected)
    expected_stops = [*STOPS, 26] if faults else STOPS
    versions = ("1.4.",) if faults else ("1.3.", "1.4.")
    dataset = source["dataset"]
    checksums = (sha(args.document), sha(args.reference))
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=False)
    errors, requested, validated, events, stops = [], [], [], [], []
    project = cursor = ""
    bridge = {}
    pid = str(args.pid)
    until = 0
    armed = False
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
            host = body["bridge"]
            assert (
                body["ok"]
                and host["pid"] == args.pid
                and host["hostVersion"] == "2022.2"
            )
            assert host["protocol"] == 1 and re.fullmatch(
                r"1\.(?:2\.[01]|[34]\.0)(?:\.0)?", host["version"]
            )
            assert body["project"] and (not project or body["project"] == project)
            assert not bridge or bridge == host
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
            project, bridge = body["project"], host

        def capture(body, i):
            nonlocal cursor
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
            event = evidence(row, source, faults=faults)
            assert not events or events[0]["run_id"] == event["run_id"]
            events.append(event)
            print("verified", i, row["op"], event["run_id"], flush=True)

        def guard(route):
            req = route.request
            url = urlsplit(req.url)
            key = url.path.removeprefix("/api/petrel/")
            picked = req.headers.get("x-petrel-pid")
            try:
                assert (url.scheme, url.netloc) == ("http", "127.0.0.1:5173")
                assert url.path == "/api/petrel/" + key
                assert not picked or picked == pid
                if req.method == "GET":
                    assert key in (
                        "schema",
                        "datasets",
                        "instances",
                        "library",
                        "model/history",
                        "model/report",
                        "model/preview",
                    ) or (key == "connection" and picked == pid)
                    return route.continue_()
                assert (
                    req.method == "POST"
                    and not errors
                    and picked == pid
                    and not url.query
                )
                body = req.post_data_json
                i = None
                if key == "model/plan":
                    assert not requested and body["mode"] == "ai"
                    assert body["prompt"] == PROMPT and body["dataset"] == dataset
                    assert not body.get("previous") and not body.get("basis_run")
                    requested.append(key)
                elif key == "plan":
                    assert bridge["version"].startswith(versions) and requested == [
                        "model/plan"
                    ]
                    assert len(validated) < 2
                    size = (9, count)[len(validated)]
                    assert body == {"steps": expected[:size]}
                    validated.append(size)
                else:
                    assert (
                        key == "debug"
                        and armed
                        and args.to_check
                        and validated == [9, count]
                    )
                    i = len(events) + 1
                    assert (
                        1 <= i <= until <= 10
                        and body["index"] == i
                        and body["end"] == until
                    )
                    assert (
                        body["steps"] == expected
                        and expected[i - 1]["op"] != "geology.import"
                    )
                    assert body["read_only"] is True and body["repeat"] is False
                    assert (
                        body["project"] == project and body.get("session", "") == cursor
                    )
                response = route.fetch(
                    max_redirects=0, timeout=340000 if key == "model/plan" else 240000
                )
                assert response.status == 200
                if i is not None:
                    capture(response.json(), i)
                return route.fulfill(response=response)
            except Exception as exc:  # noqa: BLE001 - deny unexpected requests in the QA browser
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
            blocked = not bridge["version"].startswith(versions)
            page.goto(BASE + "/petrel", wait_until="domcontentloaded")
            picker = root.get_by_label("Petrel 实例 PID", exact=True)
            expect(picker).to_be_visible(timeout=90000)
            if picker.input_value() != pid:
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
            assert plan["ok"] and plan["executed"] is False and plan["mode"] == "ai", (
                plan.get("error", {}).get("code")
            )
            assert requested == ["model/plan"] and 1 <= plan["attempts"] <= 3
            draft = {
                k: plan[k]
                for k in ("steps", "breakpoints", "attempts", "executed", "model")
            }
            save(output / "draft.json", draft)
            assert draft["breakpoints"] == [8, 9] and draft["steps"] == expected[:9], (
                "Review the nine AI stages before any local computation"
            )
            choose = root.get_by_label("载入内容", exact=True)
            expect(choose).to_have_value("local")
            expect(btn("载入工作台 · 9 步")).to_be_enabled()
            for value, size in (("all", 18), ("all_tops", 21)):
                choose.select_option(value)
                expect(btn(f"载入工作台 · {size} 步")).to_be_enabled()
            choose.select_option("all_logs")
            proposal = root.locator(".pg-proposal")
            for phrase in (
                "测井曲线",
                "每次写入前暂停",
                "仅改草稿，不执行",
                "PORO",
                "LITH",
                "0 有效",
            ):
                expect(proposal).to_contain_text(phrase)
            if faults:
                logs = btn("载入工作台 · 24 步")
                if bridge["version"].startswith("1.2."):
                    expect(logs).to_be_disabled()
                    expect(proposal).to_contain_text("Bridge 1.3.0")
                else:
                    expect(logs).to_be_enabled()
                choose.select_option("base_faults")
                expect(proposal).to_contain_text("无需井分层、测井或轨迹加密")
                base = btn("载入工作台 · 21 步")
                if blocked:
                    expect(base).to_be_disabled()
                    expect(proposal).to_contain_text("Bridge 1.4.0")
                else:
                    expect(base).to_be_enabled()
                choose.select_option("all_faults")
                for phrase in (
                    "原生断层解释",
                    "断层解释棒",
                    "断层面",
                    "断距",
                    "断裂网格",
                    "每次写入前暂停",
                    "仅改草稿，不执行",
                    "PORO",
                    "LITH",
                    "0 有效",
                ):
                    expect(proposal).to_contain_text(phrase)
            load = btn(f"载入工作台 · {count} 步")
            if blocked:
                expect(load).to_be_disabled()
                expect(proposal).to_contain_text(
                    "Bridge 1.4.0" if faults else "Bridge 1.3.0"
                )
            else:
                expect(load).to_be_enabled()
            proposal.screenshot(path=output / "proposal.png")
            if not blocked:
                load.click()
                expect(root.locator(".pt-step")).to_have_count(count)
                expect(root.locator(".pt-breakpoint.on")).to_have_count(
                    len(expected_stops)
                )
                assert validated == [9, count] and not errors
                for j in expected_stops:
                    expect(btn(f"取消第 {j} 步断点")).to_have_count(1)
                btn("我的草稿").click()
                btn("导出当前步骤").click()
                actual = json.loads(root.locator(".pt-catalog textarea").input_value())
                assert (
                    actual["steps"] == expected
                    and actual["breakpoints"] == expected_stops
                )
                save(output / f"draft-{count}.json", actual)
                btn("工作台").click()
                preview("loaded")
                if args.to_check:
                    checked_host()
                    armed = True
                    for stop in expected_stops[:4]:
                        until = stop - 1
                        btn("按断点运行" if not stops else "继续").click()
                        expect(root.locator(".pd-state")).to_contain_text(
                            f"第 {stop} 步前", timeout=245000
                        )
                        assert not errors and len(events) == until
                        stops.append(stop)
                        preview("before-" + str(stop))
                    armed = False
            checked_host()
            assert not errors and validated == ([] if blocked else [9, count])
            assert len(events) == (10 if args.to_check and not blocked else 0)
            assert checksums == (sha(args.document), sha(args.reference))
            save(
                output / "verified.json",
                {
                    "bridge": bridge,
                    "stops": stops,
                    "events": events,
                    "project_writes": 0,
                    "same_clean_project": True,
                    "reference": source["run_id"],
                    "reference_sha256": checksums[1],
                    "checked_draft": checksums[0],
                    "validated": validated,
                    "prompt": PROMPT,
                    "ai_attempts": draft["attempts"],
                    "blocked_old_bridge": blocked,
                    "requested_to_check": args.to_check,
                },
            )
            print(
                "PASS AI template, immutable nine-stage prefix,",
                (
                    "old bridge blocked before load"
                    if blocked
                    else f"{count}-step handoff"
                ),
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
