"""Real 5173 AI revision on a selected completed D2–D5 advanced case.

Draft only unless --run-range is given. That flag permits just the three
specified local operations in a fresh derived batch. Never run Ocean writes.
All prompts are fixed. The draft lives in an isolated Chromium context.
"""

import copy
import hashlib
import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROUNDS = (
    ("只保留前 3 步，其他参数不变，第 3 步前暂停。", 3, [3], None, {}),
    ("补全9步，恢复原有完整流程，所有参数和断点都保持原样。", 9, [3], None, {}),
    (
        "只把邻点数改为 7，保留同层限距和 MAPAXES，其他参数不变，原来的断点不要动。",
        9,
        [3],
        7,
        {"neighbors": 7},
    ),
    (
        "只把邻点数改回 6，其他参数不变。保留原有断点，在第 8 步和第 9 步前各加一个断点。",
        9,
        [3, 8, 9],
        None,
        {"neighbors": 6},
    ),
    (
        "只把 GRDECL 改为绝对坐标，关闭 MAPAXES，其他参数不变，保留九步和所有断点。",
        9,
        [3, 8, 9],
        9,
        {"mapaxes": False},
    ),
    (
        "只把邻点数改为 7，其他参数不动，原来的断点不要动。",
        9,
        [3, 8, 9],
        7,
        {"neighbors": 7},
    ),
    (
        "只把邻点数改回 6，其他参数保持不变，保留所有断点。",
        9,
        [3, 8, 9],
        None,
        {"neighbors": 6},
    ),
)


def read(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def save(p, value):
    with p.open("x", encoding="utf8") as f:
        json.dump(value, f, ensure_ascii=False, indent=2, allow_nan=False)


def verify_range(case, reference, steps, responses, folder):
    indices = [7, 8, 9]
    assert len(responses) == 3 and len({r["session"] for r in responses}) == 1
    assert all(
        r["ok"]
        and r["executed"]
        and len(r["steps"]) == 1
        and r["completed"] == indices[:i]
        for i, r in enumerate(responses, 1)
    )
    rows = [r["steps"][0]["result"] for r in responses]
    assert rows[1]["passed"] and rows[1]["inverted_cells"] == 0
    dest = Path(rows[-1]["directory"]).resolve(strict=True)
    assert dest.parent == reference.resolve(strict=True).parent.parent
    assert dest.name != case["run_id"] and all(k["run_id"] == dest.name for k in rows)
    meta = read(dest / "run.json")
    assert (
        meta["derived_from"] == case["run_id"]
        and meta["run_id"] == dest.name
        and meta["stage"] == "export"
        and meta["fingerprint"] == case["fingerprint"]
        and meta["dataset"] == case["dataset"]
        and len(meta["hashes"]) == 22
    )
    params = copy.deepcopy(case["params"])
    params["properties"]["neighbors"] = 7
    # The transport contract includes false. GRDECL checkpoints omit this
    # default to preserve the identity of pre-MAPAXES absolute decks.
    assert steps[-1]["params"]["mapaxes"] is False
    del params["export"]["mapaxes"]
    assert meta["params"] == params
    reused = []
    for step in steps[:6]:
        for suffix in (".json", ".npz"):
            key = step["op"].split(".")[1] + suffix
            assert (
                case["hashes"][key]
                == meta["hashes"][key]
                == digest(reference.parent / key)
            )
            reused.append(key)
    for key, expected in meta["hashes"].items():
        assert Path(key).name == key and digest(dest / key) == expected
    save(
        folder / "workflow.json",
        {"name": "D2–D5 · 重载后区间验证", "steps": steps, "breakpoints": [3, 8, 9]},
    )
    return {
        "indices": indices,
        "breakpoints": [8, 9],
        "run_id": dest.name,
        "derived_from": case["run_id"],
        "run_sha256": digest(dest / "run.json"),
        "workflow_sha256": digest(folder / "workflow.json"),
        "reused": reused,
        "active_cells": rows[1]["active_cells"],
        "inverted_cells": rows[1]["inverted_cells"],
        "hashes": meta["hashes"],
    }


def check(args):
    case = read(args.reference)
    base = read(args.document)["steps"]
    run = case["run_id"]
    dataset = case["dataset"]
    before = digest(args.reference)
    assert len(base) == 9 and case["stage"] == "export"
    if args.run_range:
        assert (
            args.reference.parent.name == run
            and args.reference.parent.parent.name == "runs"
        )
    assert (
        base[8]["params"]["mapaxes"] is True
        and base[8]["params"]["well_tolerance_m"] == 0.01
    )
    assert base[6]["params"]["neighbors"] == 6 and base[6]["params"]["min_wells"] == 3
    assert base[6]["params"]["same_k_radius_m"] == 1500
    for i, step in enumerate(base):
        assert step["params"]["dataset"] == dataset and not step["params"].get(
            "checkpoint"
        )
        assert step["op"].startswith("geology.")
        if i:
            step["params"]["checkpoint"] = run
    args.output.mkdir(parents=True, exist_ok=False)
    sent = []
    errors = []
    plans = []
    results = []
    dispatches, receipts = [], []
    executable = None
    derived = None
    with sync_playwright() as toolkit:
        browser = toolkit.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1640, "height": 1110},
            locale="zh-CN",
            service_workers="block",
        )
        page.set_default_timeout(45000)

        def guard(route):
            req = route.request
            key = urlsplit(req.url).path.split("/api/petrel/")[-1]
            if req.method == "GET" and key in (
                "schema",
                "instances",
                "connection",
                "datasets",
                "library",
                "model/report",
                "model/history",
                "model/preview",
            ):
                return route.continue_()
            if req.method == "POST":
                body = req.post_data_json
                if (
                    key == "model/plan"
                    and len(sent) < len(ROUNDS)
                    and body.get("dataset") == dataset
                    and body.get("mode") == "ai"
                    and body.get("prompt") == ROUNDS[len(sent)][0]
                    and body.get("basis_run") == (run if len(sent) < 5 else None)
                ):
                    sent.append(body)
                    return route.continue_()
                if key == "plan" and [s["op"] for s in body["steps"]] == [
                    s["op"] for s in base
                ]:
                    plans.append(body["steps"])
                    return route.continue_()
                if (
                    key == "debug"
                    and args.run_range
                    and executable is not None
                    and len(dispatches) < 3
                    and len(sent) == 6
                    and body.get("steps") == executable
                    and body.get("index") == body.get("end") == 7 + len(dispatches)
                    and body.get("repeat") is False
                    and body.get("read_only") is True
                ):
                    dispatches.append(body["index"])
                    return route.continue_()
            if key == "debug" and req.method == "POST":
                print(
                    "Blocked",
                    body.get("index"),
                    body.get("end"),
                    body.get("repeat"),
                    body.get("read_only"),
                    body.get("steps") == executable,
                    flush=True,
                )
            errors.append("unexpected " + key)
            return route.abort()

        def observe(resp):
            if urlsplit(resp.url).path.endswith("/api/petrel/debug"):
                payload = resp.json()
                receipts.append(payload)
                if not payload["ok"]:
                    errors.append(payload.get("error", {}).get("code"))
                    print(
                        "Rejected",
                        errors[-1],
                        payload.get("error", {}).get("target"),
                        flush=True,
                    )

        page.route("**/api/petrel/**", guard)
        page.on("response", observe)
        page.on("pageerror", lambda e: errors.append(str(e)[:180]))
        page.on("dialog", lambda e: (errors.append(e.type), e.dismiss()))
        root = page.locator(".pt-root")
        btn = lambda name: root.get_by_role("button", name=name, exact=True)
        field = lambda name: root.get_by_label(name, exact=True)

        def revision(index):
            instruction, size, points, restart, edits = ROUNDS[index]
            field("地质建模指令").fill(instruction)
            with page.expect_response(
                "**/api/petrel/model/plan", timeout=360000
            ) as resp:
                btn("按指令修改草稿").click()
            reply = resp.value.json()
            keys = (
                "model",
                "attempts",
                "restart_at",
                "breakpoints",
                "changes",
                "previous_count",
                "executed",
                "repairs",
            )
            report = {k: reply.get(k) for k in keys}
            report.update(
                round=index + 1,
                prompt=instruction,
                steps=len(reply.get("steps", [])),
                pinned=bool(reply.get("basis_run")),
            )
            save(args.output / f"round-{index + 1}.json", report)
            print(
                index + 1,
                report["steps"],
                report["breakpoints"],
                report["restart_at"],
                report["changes"],
                str(reply.get("error", ""))[:120],
                flush=True,
            )
            assert (
                reply["ok"] and reply["mode"] == "ai" and reply["executed"] is False
            ), report
            prior = sent[-1]
            assert reply["basis_run"] == (run if index < 6 else None)
            assert prior["previous_breakpoints"] == (
                [8] if not index else ROUNDS[index - 1][2]
            )
            assert (
                reply["previous_count"]
                == len(prior["previous"])
                == (ROUNDS[index - 1][1] if index else 9)
            )
            assert reply["breakpoints"] == points and reply["restart_at"] == restart
            assert {c["field"]: c["after"] for c in reply["changes"]} == edits
            want = copy.deepcopy(base[:size])
            if index in (2, 5):
                want[6]["params"]["neighbors"] = 7
            if index >= 4:
                want[8]["params"]["mapaxes"] = False
            if index == 6:
                for step in want[1:]:
                    step["params"]["checkpoint"] = ""
            assert reply["steps"] == want, "Unexpected parameter or binding change"
            proposal = root.locator(".pg-proposal")
            expect(proposal).to_contain_text(f"{size} 个节点")
            expect(proposal.locator(".pg-diff")).to_contain_text(
                "断点 " + "、".join(map(str, points))
            )
            if index in (1, 4, 5):
                proposal.screenshot(path=args.output / f"proposal-{index + 1}.png")
            results.append(report)
            return want

        try:
            page.goto(
                f"http://127.0.0.1:5173/petrel#petrel-model={dataset}/{run}",
                wait_until="domcontentloaded",
            )
            expect(root.locator(".pg-right .pg-id")).to_contain_text(
                run, timeout=110000
            )
            btn("让 AI 调整这批参数").click()
            for i in range(5):
                absolute = revision(i)
            btn("载入并选中第 9 步").click()
            expect(field("起始步骤")).to_have_value("9")
            expect(field("结束步骤")).to_have_value("9")
            expect(field("最大三维偏差（米）")).to_have_value("0.01")
            expect(root.locator(".pt-breakpoint.on")).to_have_count(3)
            field("流程名称").fill("临时 · 多轮参数复核")
            btn("保存").click()
            expect(root.locator(".pt-notice")).to_contain_text("已保存")
            page.reload(wait_until="domcontentloaded")
            btn("我的草稿").click(timeout=110000)
            root.locator(".pt-saved").filter(
                has_text="临时 · 多轮参数复核"
            ).get_by_role("button", name="打开", exact=True).click()
            expect(root.locator(".pt-breakpoint.on")).to_have_count(3)
            btn("校验流程").click()
            expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
            assert plans[-1] == absolute
            btn("地质建模").click()
            btn("用工作台当前流程继续编排").click()
            branch = revision(5)
            expect(root.locator(".pg-proposal")).to_contain_text("从第 7 步开始有变化")
            if args.run_range:
                btn("载入并选中第 7 至 9 步").click()
                expect(field("起始步骤")).to_have_value("7")
                expect(field("结束步骤")).to_have_value("9")
                btn("校验流程").click()
                expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
                assert plans[-1] == branch and len(plans) >= 2 and not errors
                expect(field("起始步骤")).to_have_value("7")
                expect(field("结束步骤")).to_have_value("9")
                executable = branch
                status = root.locator(".pd-state")
                btn("运行区间").click()
                for stop in (8, 9):
                    expect(status.or_(root.locator(".pd-error")).last).to_contain_text(
                        f"第 {stop} 步前", timeout=90000
                    )
                    assert dispatches == list(range(7, stop)) and len(receipts) == len(
                        dispatches
                    )
                    root.screenshot(path=args.output / f"before-{stop}.png")
                    btn(f"从第 {stop} 步继续").click()
                expect(status).to_contain_text("本次执行结束", timeout=180000)
                assert dispatches == [7, 8, 9]
                executable = None
                derived = verify_range(
                    case, args.reference, branch, receipts, args.output
                )
                save(args.output / "range.json", derived)
                print("Verified local steps 7-9", derived["run_id"], flush=True)
                btn("查看本次结果").click()
                expect(root.locator(".pg-right .pg-id")).to_contain_text(
                    derived["run_id"]
                )
            btn("解除批次关联，保留参数与断点").click()
            expect(root.locator(".pt-notice")).to_contain_text("已解除批次关联")
            revision(6)
            assert len(sent) == len(ROUNDS) and not errors
            assert digest(args.reference) == before
            save(
                args.output / "verified.json",
                {
                    "rounds": results,
                    "reference_sha256": before,
                    "document_sha256": digest(args.document),
                    "reloaded": True,
                    "post_operations": ["model/plan", "plan"]
                    + (["debug"] if derived else []),
                    "local_steps": dispatches,
                    "range_sha256": digest(args.output / "range.json")
                    if derived
                    else None,
                    "project_writes": 0,
                },
            )
            print(
                "PASS seven AI revisions, parameter and stop preservation, reload, verified reference and unbinding"
            )
        except BaseException:
            print("calls", len(sent), len(plans), errors, dispatches)
            page.screenshot(path=args.output / "failure.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument(
        "--run-range",
        action="store_true",
        help="Run local steps 7–9 on a live reference in the data registry",
    )
    for option in ("reference", "document", "output"):
        parser.add_argument("--" + option, type=Path, required=True)
    check(parser.parse_args())
