"""5173 round trip for a user-selected completed nine-stage reference batch.

This integration test restricts execution to the registered dataset, read-only
project mode, and nine local operations. Explicit --model enables a controlled
AI sensitivity branch. All drafts stay in the fresh test browser.
"""

import hashlib
import json
import re
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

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
OPS = tuple("geology." + name for name in STAGES)
PROMPT = (
    "在当前批次基础上，只把孔隙度估计方法改为 shrink_50，使用同侧井均值与局部插值各占一半。"
    "其他参数保持不变，保留九个本地步骤，在第 8 步和第 9 步前各设置一个断点。"
)
QUESTION = "如何解释整井留出验证的结果？"
LIMITED_PROMPT = (
    "只把第 7 步改为同层限距，搜索半径 1500 米，最少井数 3，其他参数不变。"
    "保留九步流程，在质检和导出前暂停。"
)


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def check(args):
    saved = args.output
    saved.mkdir(parents=True, exist_ok=True)
    original = args.batch.resolve(strict=True)
    meta = json.loads((original / "run.json").read_bytes())
    rid = original.name
    dataset = meta["dataset"]
    assert meta["run_id"] == rid and meta["stage"] == "export"
    assert meta["params"]["properties"].get("estimator", "idw") == "idw"

    def fingerprint():
        return {
            p.name: (p.stat().st_mtime_ns, digest(p))
            for p in original.iterdir()
            if p.is_file()
        }

    before = fingerprint()
    assert all(before[k][1] == v for k, v in meta["hashes"].items())
    with sync_playwright() as lib:
        browser = lib.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1660, "height": 1220},
            locale="zh-CN",
            service_workers="block",
        )
        page.set_default_timeout(40000)
        calls, errors = [], []
        receipts = {}
        allowed = {rid}
        manual = False

        def intercept(route):
            request = route.request
            key = urlsplit(request.url).path.rsplit("/api/petrel/", 1)[-1]
            if request.method == "GET" and key in (
                "datasets",
                "schema",
                "instances",
                "connection",
                "library",
                "model/report",
                "model/preview",
            ):
                return route.continue_()
            data = request.post_data_json if request.method == "POST" else {}
            if (
                (
                    key == "model/validation"
                    or (
                        args.limited
                        and key == "model/support"
                        and data.get("radius_m") == 1500
                    )
                )
                and data.get("dataset") == dataset
                and data.get("run_id") in allowed
            ):
                return route.continue_()
            if args.model and data.get("dataset") == dataset:
                if (
                    key == "model/plan"
                    and data.get("mode") == "ai"
                    and data.get("prompt")
                    == (LIMITED_PROMPT if args.limited else PROMPT)
                    and data.get("basis_run") == rid
                ):
                    return route.continue_()
                if (
                    key == "model/advice"
                    and data.get("prompt") == QUESTION
                    and data.get("run_id") == rid
                    and data.get("include_validation") is True
                ):
                    return route.continue_()
            if key in ("plan", "debug"):
                steps = data.get("steps", [])
                if (
                    tuple(s["op"] for s in steps) == OPS
                    and all(s["params"]["dataset"] == dataset for s in steps)
                    and (key == "plan" or data.get("read_only") is True)
                ):
                    if key == "debug":
                        i = data["index"]
                        if args.limited:
                            params = steps[6]["params"]
                            assert (
                                params["same_k_radius_m"] == 1500
                                and params["min_wells"] == 3
                            )
                        if manual:
                            assert 1 <= i <= 9 and all(
                                not s["params"].get("checkpoint") for s in steps
                            )
                        else:
                            assert (
                                i in (7, 8, 9)
                                and steps[i - 1]["params"].get("checkpoint") == rid
                            )
                        calls.append(i)
                    return route.continue_()
            errors.append("Blocked unexpected Petrel request " + key)
            return route.abort()

        def collect(response):
            path = urlsplit(response.url).path
            if not path.startswith("/api/petrel/"):
                return
            key = path.split("/api/petrel/")[-1]
            if key in (
                "debug",
                "execute",
                "model/plan",
                "model/validation",
                "model/support",
                "model/advice",
            ):
                payload = response.json()
                if not payload.get("ok"):
                    errors.append(payload.get("error", {}).get("code", "no receipt"))
                receipts.setdefault(key, []).append(payload)

        page.route("**/api/petrel/**", intercept)
        page.on("response", collect)
        page.on("pageerror", lambda err: errors.append(str(err)[:200]))
        page.on("dialog", lambda d: d.dismiss())
        page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
        root = page.locator(".pt-root")

        def btn(text):
            return root.get_by_role("button", name=text, exact=True)

        def field(text):
            return root.get_by_label(text, exact=True)

        def choose(batch):
            btn("地质建模").click()
            field("本机建模资料").select_option(dataset)
            expect(field("选择模型批次")).to_be_visible()
            for _ in range(30):
                if field("选择模型批次").locator(f'option[value="{batch}"]').count():
                    break
                earlier = btn("加载更早批次")
                if not earlier.count():
                    break
                options = field("选择模型批次").locator("option")
                total = options.count()
                earlier.click()
                expect(options).not_to_have_count(total)
            field("选择模型批次").select_option(batch)
            expect(root.locator(".pg-id").filter(has_text=batch)).to_be_visible()

        def score(name, batch):
            btn("开始整井留出验证").click()
            expect(root.locator(".pg-validation")).to_be_visible(timeout=180000)
            result = receipts["model/validation"][-1]["result"]
            assert (
                result["run_id"] == batch and result["method"] == "leave_one_well_out"
            )
            assert result["overall"]["poro"]["predicted"] > 0
            root.locator(".pg-validation").locator("..").screenshot(
                path=saved / (name + "-scores.png")
            )
            (saved / (name + "-scores.json")).write_text(
                json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            return result

        result = {"basis": rid}
        try:
            expect(root.locator(".pt-builder")).to_be_visible(timeout=85000)
            if args.model:
                choose(rid)
                initial = score("original", rid)
                root.get_by_role("button", name=re.compile("三维块体检查")).click()
                inspector = root.locator(".g3-inspector")
                expect(inspector.locator("canvas")).to_be_visible()
                active = initial["overall"]["active_cells"]
                expect(inspector).to_contain_text(f"保留 {active:,} 个活动单元")
                inspector.screenshot(path=saved / "model-3d.png")
                btn(QUESTION).click()
                btn("提问").click()
                expect(root.locator(".pg-answer")).to_be_visible(timeout=120000)
                answer = receipts["model/advice"][-1]
                assert not answer["executed"] and any(
                    "整井留出" in d for d in answer["result"]["diagnostics"]
                )
                assert not calls
                print("3D, validation and contextual advice passed", flush=True)
                if args.limited:
                    btn("检查同层井控").click()
                    compare_button = btn("按此半径准备 AI 对照")
                    expect(compare_button).to_be_visible(timeout=120000)
                    control = receipts["model/support"][-1]["result"]
                    assert control["run_id"] == rid
                    radius = field("同层井控半径（米）")
                    radius.fill("1000")
                    expect(compare_button).to_be_disabled()
                    radius.fill("1500")
                    compare_button.click()
                    expect(field("地质建模指令")).to_have_value(LIMITED_PROMPT)
                else:
                    btn("让 AI 调整这批参数").click()
                    field("地质建模指令").fill(PROMPT)
                btn("按指令修改草稿").click()
                expect(root.locator(".pg-proposal")).to_be_visible(timeout=350000)
                plan = receipts["model/plan"][-1]
                assert (
                    plan["mode"] == "ai"
                    and plan["restart_at"] == 7
                    and plan["basis_run"] == rid
                )
                changes = [
                    {
                        "index": 7,
                        "field": "estimator",
                        "before": "idw",
                        "after": "shrink_50",
                    }
                ]
                if args.limited:
                    changes = [
                        {
                            "index": 7,
                            "field": "same_k_radius_m",
                            "before": 0,
                            "after": 1500,
                        },
                        {"index": 7, "field": "min_wells", "before": 1, "after": 3},
                    ]
                assert plan["changes"] == changes, plan["changes"]
                assert (
                    plan["breakpoints"] == [8, 9] and not plan["executed"] and not calls
                )
                root.locator(".pg-proposal").screenshot(
                    path=saved / "revision-proposal.png"
                )
                doc = {
                    "name": "同层限距敏感性对照"
                    if args.limited
                    else "孔隙度估计敏感性对照",
                    "steps": plan["steps"],
                    "breakpoints": plan["breakpoints"],
                }
                (saved / "revision.json").write_text(
                    json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8"
                )
                btn("载入并选中第 7 至 9 步").click()
                expect(field("起始步骤")).to_have_value("7")
                expect(field("结束步骤")).to_have_value("9")
                if args.limited:
                    expect(field("同层搜索半径（米）")).to_have_value("1500")
                    expect(field("最少井数")).to_have_value("3")
                else:
                    expect(field("孔隙度估计")).to_have_value("shrink_50")
                status = root.locator(".pd-state")
                btn("运行第 7 至 9 步").click()
                expect(status).to_contain_text("第 8 步前", timeout=160000)
                assert calls == [7]
                btn("单步").click()
                expect(status).to_contain_text("第 9 步前", timeout=50000)
                assert calls == [7, 8]
                assert receipts["debug"][-1]["steps"][0]["result"]["passed"]
                btn("继续").click()
                expect(status).to_contain_text("本次执行结束", timeout=90000)
                assert calls == [7, 8, 9]
                new = receipts["debug"][-1]["steps"][0]["result"]
                run = new["run_id"]
                assert run != rid and new["stage"] == "export"
                model = Path(new["directory"])
                child = json.loads((model / "run.json").read_bytes())
                assert child["derived_from"] == rid and all(
                    child["params"][s] == meta["params"][s] for s in STAGES[:6]
                )
                assert all(
                    digest(model / (stage + ext)) == before[stage + ext][1]
                    for stage in STAGES[:6]
                    for ext in (".json", ".npz")
                )
                assert digest(model / "properties.csv") != before["properties.csv"][1]
                allowed.add(run)
                btn("查看本次结果").click()
                expect(field("选择模型批次")).to_have_value(run)
                expect(root.locator(".pg-right .pg-id")).to_contain_text(run)
                compare = score("alternate", run)
                if args.limited:
                    assert (
                        compare["same_k_only"]
                        and compare["same_k_radius_m"] == 1500
                        and compare["min_wells"] == 3
                    )
                    btn("检查同层井控").click()
                    expect(btn("按此半径准备 AI 对照")).to_be_visible(timeout=120000)
                    limits = receipts["model/support"][-1]["result"]
                    qc = json.loads((model / "qc.json").read_bytes())
                    assert limits["run_id"] == run and limits["poro"][:3] == [0, 0, 0]
                    assert (
                        limits["active_cells"]
                        == qc["active_cells"]
                        == compare["overall"]["active_cells"]
                    )
                    assert (
                        limits["both_ge3"] + qc["neighborhood"]["missing_lith"]
                        == limits["active_cells"]
                    )
                    # Compare against independent counts in the original coverage
                    # without assuming a fixed mask when candidate ranks change.
                    result["coverage"] = {
                        "original": control["poro"],
                        "new": limits["poro"],
                        "both": limits["both_ge3"],
                    }
                    root.locator(".pg-support").screenshot(
                        path=saved / "restricted-support.png"
                    )
                else:
                    assert (
                        compare["estimator"] == "shrink_50"
                        and compare["overall"]["active_cells"] == active
                    )
                result["revision"] = {
                    "run_id": run,
                    "directory": str(model),
                    "model": plan["model"],
                    "changes": plan["changes"],
                    "attempts": plan["attempts"],
                }
                result["advice"] = {
                    k: answer["result"][k] for k in ("model", "answer", "diagnostics")
                }
                print("AI revision 7-9", run, flush=True)
                btn("工作台").click()
            # Start completely empty. Add every node via the component library,
            # bind a dataset once and validate all actual parameter forms.
            if args.manual:
                manual = True
                btn("新建").click()
                expect(root.locator(".pt-step")).to_have_count(0)
                for i, op in enumerate(OPS):
                    root.locator('.pt-add[title="' + op + '"]').click()
                    expect(root.locator(".pt-step")).to_have_count(i + 1)
                    if i == 0:
                        btn("从资料库选择").click()
                        field("选择已登记资料").select_option(dataset)
                        btn("用于当前步骤").click()
                    expect(field("本机数据集编号")).to_have_value(dataset)
                root.locator(".pt-step-title").nth(3).click()
                expect(field("顶面层位")).to_have_value(
                    meta["params"]["surfaces"]["top"]
                )
                expect(field("底面层位")).to_have_value(
                    meta["params"]["surfaces"]["base"]
                )
                if args.limited:
                    root.locator(".pt-step-title").nth(6).click()
                    field("同层搜索半径（米）").fill("1500")
                    field("最少井数").fill("3")
                field("流程名称").fill("逐项手工建模验收")
                btn("校验流程").click()
                expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
                root.screenshot(path=saved / "by-hand.png")
                start = len(calls)
                btn("本地运行").click()
                expect(root.locator(".pd-state")).to_contain_text(
                    "本次执行结束", timeout=250000
                )
                assert calls[start:] == list(range(1, 10))
                batch = receipts["debug"][start:]
                assert len(batch) == 9 and len({b["session"] for b in batch}) == 1
                assert batch[-1]["completed"] == list(range(1, 10))
                rows = [r["steps"][0] for r in batch]
                assert len(rows) == 9 and rows[7]["result"]["passed"]
                folder = Path(rows[-1]["result"]["directory"])
                assert all(row["result"]["run_id"] == folder.name for row in rows)
                btn("查看本次结果").click()
                expect(field("选择模型批次")).to_have_value(folder.name)
                expect(root.locator(".pg-right .pg-id")).to_contain_text(folder.name)
                exported = [
                    "model.grdecl",
                    "ties.csv",
                    "properties.csv",
                    "ocean.tsv",
                    "ocean_grid.tsv",
                    "ocean_wells.tsv",
                ]
                assert all(
                    digest(folder / f)
                    == (digest(model / f) if args.limited else before[f][1])
                    for f in exported
                )
                result["manual"] = {
                    "run_id": folder.name,
                    "directory": str(folder),
                    "files_identical": exported,
                }
                print("Manual node-by-node", folder.name, flush=True)
            assert not errors, errors
            result["dispatches"] = calls
            assert before == fingerprint()
            (saved / "verified.json").write_text(
                json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print("PASS", calls)
        except BaseException:
            page.screenshot(path=saved / "revision-failure.png")
            print(errors, calls, root.inner_text()[-680:])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--batch", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model", action="store_true")
    parser.add_argument("--manual", action="store_true")
    parser.add_argument(
        "--limited",
        action="store_true",
        help="Exercise same-layer search using the active controls page",
    )
    opts = parser.parse_args()
    if not (opts.manual or opts.model):
        parser.error("Pass --manual, --model or both.")
    if opts.limited and not opts.model:
        parser.error("--limited requires --model")
    check(opts)
