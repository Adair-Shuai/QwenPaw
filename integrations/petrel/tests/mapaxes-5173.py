"""Exercise an isolated, single-node local export in the running workbench.

Only the ninth stage of the selected verified dataset may run. No host writes.
Add --model to compare a real assistant revision with the manual shortcut.
"""

import hashlib
import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

PROMPT = "只把第 9 步的 GRDECL 改为局部原点，启用 MAPAXES，其他参数保持不变。保留九步流程，保留原有断点。"
OPS = tuple(
    "geology." + s
    for s in [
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
)


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def check(args):
    source = args.batch.resolve(strict=True)
    meta = json.loads((source / "run.json").read_bytes())
    did, rid = meta["dataset"], meta["run_id"]
    assert (
        source.name == rid
        and meta["stage"] == "export"
        and not meta["params"]["export"].get("mapaxes")
    )
    assert all(digest(source / name) == sha for name, sha in meta["hashes"].items())
    args.output.mkdir(exist_ok=True, parents=True)
    expected = digest(args.expected)
    url = f"http://127.0.0.1:5173/petrel#petrel-model={did}/{rid}"
    evidence = {"source": rid, "expected": expected, "cases": {}}
    errors = []
    with sync_playwright() as driver:
        browser = driver.chromium.launch(headless=True)

        def check_page(mode):
            page = browser.new_page(
                locale="zh-CN",
                viewport={"width": 1620, "height": 1250},
                service_workers="block",
            )
            page.set_default_timeout(50000)
            receipts = {}
            sent = []

            def block(route):
                req = route.request
                key = urlsplit(req.url).path.split("/api/petrel/")[-1]
                if req.method == "GET" and key in (
                    "schema",
                    "datasets",
                    "instances",
                    "connection",
                    "library",
                    "model/report",
                    "model/preview",
                ):
                    return route.continue_()
                if req.method == "POST":
                    data = req.post_data_json
                    if (
                        mode == "ai"
                        and key == "model/plan"
                        and data["prompt"] == PROMPT
                        and data["basis_run"] == rid
                        and data["dataset"] == did
                    ):
                        return route.continue_()
                    if key in ("plan", "debug"):
                        steps = data["steps"]
                        assert tuple(s["op"] for s in steps) == OPS
                        assert all(s["params"]["dataset"] == did for s in steps)
                        params = steps[-1]["params"]
                        if (
                            params.get("checkpoint") == rid
                            and params.get("mapaxes") is True
                            and all(
                                params.get(k) == v
                                for k, v in meta["params"]["export"].items()
                                if k != "mapaxes"
                            )
                        ):
                            if key == "plan":
                                return route.continue_()
                            if (
                                data.get("read_only") is True
                                and data["index"] == 9
                                and not sent
                            ):
                                sent.append(data["index"])
                                return route.continue_()
                errors.append("blocked " + key)
                return route.abort()

            def collect(response):
                key = urlsplit(response.url).path.split("/api/petrel/")[-1]
                if key in ("debug", "model/plan"):
                    res = response.json()
                    if not res["ok"]:
                        errors.append((res.get("error") or {}).get("code", "no result"))
                    receipts[key] = res

            page.route("**/api/petrel/**", block)
            page.on("response", collect)
            page.on("pageerror", lambda exc: errors.append(str(exc)[:200]))
            page.on("dialog", lambda d: (errors.append(d.type), d.dismiss()))
            root = page.locator(".pt-root")
            btn = lambda name: root.get_by_role("button", name=name, exact=True)
            field = lambda name: root.get_by_label(name, exact=True)
            try:
                page.goto(url, wait_until="domcontentloaded")
                expect(root.locator(".pg-right .pg-id")).to_contain_text(
                    rid, timeout=120000
                )
                if mode == "manual":
                    root.locator("summary").filter(has_text="GRDECL 坐标").click()
                    btn("准备 MAPAXES 版 · 仅第 9 步").click()
                else:
                    btn("让 AI 调整这批参数").click()
                    field("地质建模指令").fill(PROMPT)
                    btn("按指令修改草稿").click()
                    expect(root.locator(".pg-proposal")).to_be_visible(timeout=340000)
                    plan = receipts["model/plan"]
                    assert plan["breakpoints"] == [8], (
                        "Preserve checkpoint draft breakpoint"
                    )
                    assert (
                        not plan["executed"]
                        and plan["mode"] == "ai"
                        and plan["basis_run"] == rid
                        and plan["restart_at"] == 9
                    )
                    assert plan["changes"] == [
                        {"index": 9, "field": "mapaxes", "before": False, "after": True}
                    ]
                    doc = {
                        "name": "MAPAXES 兼容网格",
                        "steps": plan["steps"],
                        "breakpoints": plan["breakpoints"],
                    }
                    (args.output / "proposal.json").write_text(
                        json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf8"
                    )
                    evidence["assistant"] = {
                        "model": plan["model"],
                        "changes": plan["changes"],
                        "attempts": plan["attempts"],
                    }
                    root.locator(".pg-proposal").screenshot(
                        path=args.output / "ai-proposal.png"
                    )
                    btn("载入并选中第 9 步").click()
                expect(field("起始步骤")).to_have_value("9")
                expect(field("结束步骤")).to_have_value("9")
                expect(field("GRDECL 使用局部原点与 MAPAXES")).to_have_value("true")
                assert not sent
                root.screenshot(path=args.output / (mode + "-single.png"))
                btn("仅运行当前").click()
                expect(root.locator(".pd-state")).to_contain_text(
                    "本次执行结束", timeout=160000
                )
                assert sent == [9] and receipts["debug"]["completed"] == [9]
                result = receipts["debug"]["steps"][0]["result"]
                folder = Path(result["directory"])
                new = json.loads((folder / "run.json").read_bytes())
                assert folder.name == result["run_id"] and new["derived_from"] == rid
                assert new["params"]["export"]["mapaxes"] is True
                for name, sha in new["hashes"].items():
                    assert sha == digest(folder / name)
                    assert (sha == meta["hashes"][name]) == (
                        name not in ("model.grdecl", "export.json")
                    )
                assert digest(folder / "model.grdecl") == expected
                btn("查看本次结果").click()
                expect(root.locator(".pg-right .pg-id")).to_contain_text(folder.name)
                root.locator("summary").filter(has_text="GRDECL 坐标").click()
                expect(btn("准备绝对坐标版 · 仅第 9 步")).to_be_visible()
                assert not errors, errors
                evidence["cases"][mode] = {
                    "dispatches": sent,
                    "run_id": folder.name,
                    "origin": json.loads((folder / "export.json").read_bytes())[
                        "grdecl_origin_m"
                    ],
                    "unchanged_files": len(new["hashes"]) - 2,
                }
                print("single export", mode, folder.name, "verified", flush=True)
            except BaseException:
                print(errors, sent, root.inner_text()[-420:])
                page.screenshot(path=args.output / (mode + "-failure.png"))
                raise
            finally:
                page.close()

        for mode in ["ai", "manual"] if args.model else ["manual"]:
            check_page(mode)
        browser.close()
    assert all(digest(source / name) == sha for name, sha in meta["hashes"].items())
    assert json.loads((source / "run.json").read_bytes()) == meta
    (args.output / "verified.json").write_text(
        json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf8"
    )


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    for option in ("batch", "output", "expected"):
        parser.add_argument("--" + option, type=Path, required=True)
    parser.add_argument("--model", action="store_true")
    check(parser.parse_args())
