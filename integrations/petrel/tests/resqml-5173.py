"""Read existing runs at 5173, force a stale receipt, retry and verify downloads.

The sole intentional fault is a stale SHA-256 sent to the real handler on the
first request. No server responses are mocked. Never import or execute a run.
"""

import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

QUESTION = "如何用 RESQML 交接网格、岩性和井轨迹？"
PROMPT = (
    "建立 D3 到 D4 静态地质模型，64×72×8，井轨迹按 1 厘米最大偏差导出，"
    "提供 RESQML 交换包，在质检和导出前暂停。"
)


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def inspect_package(folder, path, record, profile):
    run = record["run_id"]
    stem = "model-" + run + "-" + profile
    with ZipFile(path) as files:
        assert sorted(files.namelist()) == [
            "README.txt",
            "manifest.json",
            stem + ".epc",
            stem + ".h5",
        ]
        assert files.testzip() is None
        info = json.loads(files.read("manifest.json"))
        assert (
            info["profile"] == profile
            and info["run_id"] == run
            and info["stem"] == stem
        )
        assert info["source_export_sha256"] == record["hashes"]["export.json"]
        assert info["bulk_volume_m3"] > info["pore_volume_m3"] > 0
        assert "BULKVOL" in files.read("README.txt").decode("utf-8-sig")
        folder.mkdir()
        for item in files.namelist():
            target = folder / item
            with target.open("xb") as f:
                f.write(files.read(item))
            if item.startswith(stem):
                assert digest(target) == info["sha256"][item]
    return info["sha256"][stem + ".h5"]


def run(args):
    out = args.output
    batch = args.batch
    before = {p.name: digest(p) for p in batch.iterdir() if p.is_file()}
    record = json.loads((batch / "run.json").read_bytes())
    rid, dataset = record["run_id"], record["dataset"]
    assert re.fullmatch(r"[0-9a-f]{16}", rid) and re.fullmatch(
        r"geo-[0-9a-f]{16}", dataset
    )
    assert record["stage"] == "export" and all(
        before[n] == v for n, v in record["hashes"].items()
    )
    out.mkdir(parents=True, exist_ok=False)
    url = f"http://127.0.0.1:5173/petrel#petrel-model={dataset}/{rid}"
    target = {"dataset": dataset, "run_id": rid}
    log = {**target, "downloads": {}, "widths": {}, "writes": 0}
    errors, requests = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1550, "height": 1070},
            service_workers="block",
            locale="zh-CN",
            accept_downloads=True,
        )
        page.set_default_timeout(50000)

        def guard(route):
            req = route.request
            path = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
            if req.method == "GET" and path in (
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
                body = req.post_data_json
                requests.append(path)
                if (
                    path == "model/resqml"
                    and body
                    == {
                        **target,
                        "profile": body.get("profile"),
                        "export_sha256": record["hashes"]["export.json"],
                    }
                    and body["profile"] in ("petrel2022", "eml")
                ):
                    if requests.count(path) == 1:
                        return route.continue_(
                            post_data=json.dumps({**body, "export_sha256": "0" * 64})
                        )
                    return route.continue_()
                if (
                    args.model
                    and path == "model/advice"
                    and body
                    == {
                        **target,
                        "prompt": QUESTION,
                        "include_validation": False,
                    }
                ):
                    return route.continue_()
                if (
                    args.model
                    and path == "model/plan"
                    and body == {"dataset": dataset, "mode": "ai", "prompt": PROMPT}
                ):
                    return route.continue_()
            errors.append(path)
            return route.abort()

        page.route("**/api/petrel/**", guard)
        page.on("pageerror", lambda e: errors.append(str(e)[:180]))
        root = page.locator(".pt-root")
        btn = lambda name: root.get_by_role("button", name=name, exact=True)
        card = root.locator(".pg-resqml")
        try:
            page.goto(url, wait_until="domcontentloaded")
            expect(root.locator(".pg-id").filter(has_text=rid)).to_be_visible(
                timeout=92000
            )
            card.locator("summary").click()
            expect(card).to_contain_text("BULKVOL")
            expect(card).to_contain_text("纯英文短路径")
            select = card.get_by_label("RESQML 接收端", exact=True)
            expect(select).to_have_value("petrel2022")
            with page.expect_response("**/api/petrel/model/resqml") as error:
                btn("下载 RESQML 2.0.1").click()
            failure = error.value.json()
            assert failure["error"]["code"] == "STALE_INPUTS", failure
            expect(card.get_by_role("alert")).to_contain_text(rid)
            log["stale"] = failure["error"]["code"]
            card.screenshot(path=out / "repair.png")
            for profile in ("petrel2022", "eml"):
                if profile == "eml":
                    select.select_option(profile)
                    expect(card.get_by_role("status")).to_have_count(0)
                label = (
                    "重试下载这批" if profile == "petrel2022" else "下载 RESQML 2.0.1"
                )
                with (
                    page.expect_download() as saved,
                    page.expect_response("**/api/petrel/model/resqml") as result,
                ):
                    btn(label).click()
                response = result.value
                assert response.ok and response.headers["x-petrel-run"] == rid
                assert response.headers["x-petrel-profile"] == profile
                assert "no-store" in response.headers["cache-control"]
                download = saved.value
                assert (
                    download.suggested_filename == f"Petrel-{rid}-{profile}-RESQML.zip"
                )
                target_zip = out / download.suggested_filename
                download.save_as(target_zip)
                token = digest(target_zip)
                assert token == response.headers["x-petrel-sha256"]
                expect(card.get_by_role("alert")).to_have_count(0)
                expect(card.get_by_role("status")).to_contain_text(token)
                h5 = inspect_package(out / profile, target_zip, record, profile)
                log["downloads"][profile] = {
                    "zip": token,
                    "hdf5": h5,
                    "size": target_zip.stat().st_size,
                }
                card.screenshot(path=out / (profile + ".png"))
            assert (
                log["downloads"]["petrel2022"]["hdf5"]
                == log["downloads"]["eml"]["hdf5"]
            )
            for width in (360, 320, 1550):
                page.set_viewport_size({"width": width, "height": 1050})
                settle_layout(root)
                card.scroll_into_view_if_needed()
                values = card.evaluate(
                    "el=>[el.clientWidth,el.scrollWidth,document.documentElement.scrollWidth]"
                )
                log["widths"][str(width)] = values
                assert (
                    values[0] >= 120
                    and values[1] <= values[0] + 1
                    and values[2] <= width + 1
                ), values
                if width == 320:
                    card.screenshot(path=out / "narrow.png")
            if args.model:
                btn(QUESTION).click()
                with page.expect_response(
                    "**/api/petrel/model/advice", timeout=140000
                ) as qa:
                    btn("提问").click()
                advised = qa.value.json()
                assert advised["ok"] and advised["executed"] is False, advised.get(
                    "error"
                )
                advice = advised["result"]
                assert "RESQML" in str(advice["diagnostics"]) and rid not in str(
                    advice["diagnostics"]
                )
                log["advice"] = {
                    k: advice[k] for k in ("model", "answer", "diagnostics")
                }
                log["advice"]["executed"] = False
                expect(root.locator(".pg-answer")).to_be_visible()
                root.get_by_label("地质建模指令", exact=True).fill(PROMPT)
                with page.expect_response(
                    "**/api/petrel/model/plan", timeout=210000
                ) as plan:
                    btn("AI 生成建模草稿").click()
                draft = plan.value.json()
                assert draft["ok"] and draft["executed"] is False, draft.get("error")
                steps = draft["steps"]
                assert len(steps) == 9 and draft["breakpoints"] == [8, 9]
                assert [s["op"] for s in steps] == [
                    "geology." + k
                    for k in (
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
                ]
                assert steps[-1]["params"].get("well_tolerance_m") == 0.01
                assert (
                    steps[3]["params"]["nx"],
                    steps[3]["params"]["ny"],
                    steps[5]["params"]["nz"],
                ) == (64, 72, 8)
                assert (
                    steps[3]["params"]["top"] == "d3-1"
                    and steps[3]["params"]["base"] == "d4-1"
                )
                assert not {"format", "profile", "resqml", "path"}.intersection(
                    steps[-1]["params"]
                )
                log["plan"] = {
                    k: draft[k]
                    for k in ("steps", "attempts", "breakpoints", "executed", "model")
                }
                expect(root.locator(".pg-proposal")).to_contain_text(
                    "可在该批次下载 RESQML 交换包"
                )
            assert not errors, errors
            assert requests == ["model/resqml"] * 3 + (
                ["model/advice", "model/plan"] if args.model else []
            )
            assert before == {p.name: digest(p) for p in batch.iterdir() if p.is_file()}
            log["post"] = requests
            log["before_and_after"] = before
            (out / "verified.json").write_text(
                json.dumps(log, ensure_ascii=False, indent=2, allow_nan=False) + "\n",
                encoding="utf8",
            )
            print("PASS", rid, requests, log["widths"])
        except BaseException:
            print("errors", errors, requests)
            page.screenshot(path=out / "error.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--batch", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--model", action="store_true")
    args = parser.parse_args()
    if args.output.resolve().is_relative_to(args.batch.resolve()):
        raise ValueError("Select a separate output folder.")
    run(args)
