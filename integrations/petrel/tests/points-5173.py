"""Read-only real 5173 check for one metre-based Point Well Data file.

An independent parser compares source lines and saved trajectories against
the actual UI response. No changes, registrations or executions. Only a
fixed general question can be sent with --model.
"""

import argparse
import hashlib
import json
import math
import re
import shlex
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit

import numpy as np
from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

QUESTION = "井点和轨迹在同一测深有偏差，如何复核？"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def process(points, batch):
    document = json.loads((batch / "run.json").read_bytes())
    for key in ("wells.npz", "wells.json", "trajectories.npz", "trajectories.json"):
        assert document["hashes"][key] == digest(batch / key)
    meta = json.loads((batch / "wells.json").read_bytes())
    reference = {}
    with (
        np.load(batch / "wells.npz", allow_pickle=False) as w,
        np.load(batch / "trajectories.npz", allow_pickle=False) as t,
    ):
        names, ids, path, bounds = (
            w["names"].tolist(),
            t["ids"],
            t["track"],
            t["bounds"],
        )
        for name, start, stop in zip(ids, bounds[:-1], bounds[1:], strict=True):
            reference[names[name]] = path[start:stop]
    lines = points.read_text(encoding="utf-8-sig").splitlines()
    assert lines[:4] == [
        "# Petrel Point Well Data format",
        "# Unit in X and Y direction: m",
        "# Unit in depth: m",
        "VERSION 1",
    ]
    start = lines.index("END HEADER") + 1
    columns = lines[lines.index("BEGIN HEADER") + 1 : start - 1]
    pos = [columns.index(k) for k in ["X", "Y", "Z", "MD", "Well"]]
    grouped = defaultdict(list)
    for number, line in enumerate(lines[start:], start + 1):
        if not line.strip():
            continue
        fields = shlex.split(line)
        x, y, z, md, name = [fields[i] for i in pos]
        measured = float(md)
        observed = np.array([float(x) - meta["x_prefix"], float(y), -float(z)])
        name = name.upper()
        track = reference[name]
        gap = None
        if track[0, 0] <= measured <= track[-1, 0]:
            i = max(1, int(np.searchsorted(track[:, 0], measured)))
            a, b = track[i - 1 : i + 1]
            weight = (measured - a[0]) / (b[0] - a[0])
            gap = a[1:] + weight * (b[1:] - a[1:]) - observed
        grouped[name].append((number, measured, observed, gap))
    target = {"dataset": document["dataset"], "run_id": document["run_id"]}
    assert re.fullmatch("geo-[a-f0-9]{16}", target["dataset"]) and re.fullmatch(
        "[a-f0-9]{16}", target["run_id"]
    )
    return grouped, target


def verify(rows, value):
    matched = {line: (md, *delta) for line, md, _, delta in rows if delta is not None}
    distances = {i: math.hypot(*v[1:]) for i, v in matched.items()}
    assert value["rows"] == len(rows)
    assert value["matched"] == len(matched) > 0
    assert value["distinct_md"] == len({r[1] for r in rows})
    assert value["matched_md"] == len({r[0] for r in matched.values()})
    assert value["constant_xy"] == (len({tuple(r[2][:2]) for r in rows}) == 1)
    assert value["outside"] == len(rows) - len(matched)
    assert value["above"] == sum(v > 3 for v in distances.values())
    peak = value["max_line"]
    assert math.isclose(max(distances.values()), distances[peak], abs_tol=1e-8)
    assert math.isclose(distances[peak], value["max_m"], abs_tol=1e-8)
    assert math.isclose(
        np.median(list(distances.values())), value["median_m"], abs_tol=1e-8
    )
    np.testing.assert_allclose(
        matched[peak], [value["max_md"], *value["max_delta_m"]], rtol=0, atol=1e-8
    )
    seq = value["profile"]
    lo, hi = seq["from_md"], seq["to_md"]
    peaks = seq["peaks"]
    assert lo == min(x[0] for x in matched.values()) and hi == max(
        x[0] for x in matched.values()
    )
    assert 2 <= len(peaks) <= 32
    for j, row in enumerate(peaks):
        want = {
            l: distances[l]
            for l, (md, *_) in matched.items()
            if min(len(peaks) - 1, math.floor(len(peaks) * (md - lo) / (hi - lo))) == j
        }
        if not want:
            assert row is None
            continue
        n, md, distance, *value_delta = row
        assert n in want and math.isclose(distance, max(want.values()), abs_tol=1e-8)
        np.testing.assert_allclose(matched[n], [md, *value_delta], rtol=0, atol=1e-8)
    return {k: v for k, v in value.items() if k != "profile"} | {
        "peak_bins": sum(bool(p) for p in peaks)
    }


def visit(args):
    out = args.output
    inputs = (
        args.points,
        args.batch / "run.json",
        args.batch / "trajectories.npz",
        args.batch / "wells.npz",
    )
    hashes = {p: digest(p) for p in inputs}
    groups, target = process(args.points, args.batch)
    out.mkdir(parents=True, exist_ok=False)
    url = (
        "http://127.0.0.1:5173/petrel#petrel-model="
        + target["dataset"]
        + "/"
        + target["run_id"]
    )
    requests, errors = [], []
    result = {
        "run": target["run_id"],
        "points_sha256": hashes[args.points],
        "reference_sha256": hashes[args.batch / "run.json"],
        "wells": {},
        "writes": 0,
    }
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1540, "height": 1190},
            service_workers="block",
            locale="zh-CN",
        )
        page.set_default_timeout(55000)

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
                if path == "model/surveys" and body == target:
                    return route.continue_()
                if (
                    args.model
                    and path == "model/advice"
                    and body
                    == {
                        **target,
                        "prompt": QUESTION,
                        "include_validation": False,
                        "include_surveys": True,
                    }
                ):
                    return route.continue_()
            errors.append(path)
            return route.abort()

        page.route("**/api/petrel/**", guard)
        page.on("pageerror", lambda e: errors.append(str(e)[:160]))
        root = page.locator(".pt-root")
        btn = lambda s: root.get_by_role("button", name=s, exact=True)
        label = lambda s: root.get_by_label(s, exact=True)
        try:
            page.goto(url, wait_until="domcontentloaded")
            expect(root.locator(".pg-id")).to_contain_text(
                target["run_id"], timeout=90000
            )
            card = root.locator(".pg-survey")
            card.locator("summary").first.click()
            with page.expect_response("**/api/petrel/model/surveys") as response:
                btn("检查本批井轨迹").click()
            payload = response.value.json()
            assert payload["ok"], payload.get("error", {}).get("code")
            summary = payload["result"]["point_check"]
            assert len(summary["files"]) == 1 and not summary["issues"]
            assert summary["files"][0]["file"] == args.points.name
            assert summary["wells"] == len(groups) and summary["threshold_m"] == 3
            result["summary"] = summary
            seen = {
                r["name"]: r["well_points"][0]
                for r in payload["result"]["wells"]
                if r.get("well_points")
            }
            assert set(groups) == set(seen)
            for key in ("rows", "matched", "outside", "above"):
                assert summary[key] == sum(v[key] for v in seen.values())
            label("按井名筛查").fill("not-a-well")
            btn("查看井点对照 · " + str(len(groups)) + " 口井").click()
            expect(label("按井名筛查")).to_have_value("")
            expect(label("测斜筛选条件")).to_have_value("points")
            select = label("查看测斜井")
            expect(select.locator("option")).to_have_count(len(groups))
            record = card.locator(".pg-point-record")
            bars = record.locator(".pg-point-bars button")
            line = record.locator(".pg-point-value")
            for i, (name, v) in enumerate(seen.items(), 1):
                result["wells"][name] = verify(groups[name], v)
                select.select_option(name)
                expected = "第 " + format(v["max_line"], ",") + " 行"
                expect(line).to_contain_text(expected)
                expect(bars).to_have_count(result["wells"][name]["peak_bins"])
                if v["outside"]:
                    expect(record).to_contain_text("越界 " + str(v["outside"]) + " 条")
                if v["constant_xy"]:
                    expect(record).to_contain_text("共用同一平面位置")
                first = bars.first.get_attribute("aria-label")
                last = bars.last.get_attribute("aria-label")
                assert first != last
                bars.first.click()
                expect(line).to_contain_text(first)
                bars.first.press("ArrowRight")
                expect(bars.nth(1)).to_have_attribute("aria-pressed", "true")
                bars.nth(1).press("End")
                expect(line).to_contain_text(last)
                bars.last.press("ArrowLeft")
                expect(bars.nth(-2)).to_have_attribute("aria-pressed", "true")
                bars.nth(-2).press("Home")
                expect(line).to_contain_text(first)
                if expected in first:
                    bars.last.click()
                btn("定位最大差").click()
                expect(line).to_contain_text(expected)
                expect(btn("定位最大差")).to_be_disabled()
                record.screenshot(path=out / f"well-{i}.png")
            select.select_option(max(seen, key=lambda k: seen[k]["max_m"]))
            card.screenshot(path=out / "overview.png")
            for width in (360, 320, 1540):
                page.set_viewport_size({"width": width, "height": 1510})
                settle_layout(root)
                for element in (card, record):
                    assert element.evaluate(
                        "el=>el.scrollWidth<=el.clientWidth+2 && el.getBoundingClientRect().right<=innerWidth+1"
                    )
                if width == 360:
                    record.screenshot(path=out / "compact.png")
            if args.model:
                btn(QUESTION).click()
                with page.expect_response(
                    "**/api/petrel/model/advice", timeout=131000
                ) as resp:
                    btn("提问").click()
                data = resp.value.json()
                assert data["ok"] and data["executed"] is False
                info = data["result"]
                notes = str(info["diagnostics"])
                assert "相同测深的位置有差异" in notes and "井点超出有效轨迹" in notes
                assert not any(
                    k in notes
                    for k in [
                        *groups,
                        target["run_id"],
                        target["dataset"],
                        args.points.name,
                    ]
                )
                expect(root.locator(".pg-answer")).to_be_visible()
                result["advice"] = {
                    "executed": False,
                    "model": info["model"],
                    "diagnostics": info["diagnostics"],
                    "answer": info["answer"],
                }
            assert not errors, errors
            assert hashes == {p: digest(p) for p in inputs}
            result["requests"] = requests
            assert requests == ["model/surveys"] + (
                ["model/advice"] if args.model else []
            )
            with (out / "verified.json").open("x", encoding="utf-8") as f:
                json.dump(result, f, ensure_ascii=False, indent=2, allow_nan=False)
            print(
                "PASS",
                summary["rows"],
                "rows",
                len(seen),
                "well profiles, line, peaks, keyboard, widths, POST",
                requests,
            )
        except BaseException:
            print("errors", errors, requests)
            page.screenshot(path=out / "error.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    for key in ("points", "batch", "output"):
        p.add_argument("--" + key, type=Path, required=True)
    p.add_argument("--model", action="store_true")
    opts = p.parse_args()
    if any(
        opts.output.resolve().is_relative_to(base.resolve())
        for base in (opts.points.parent, opts.batch)
    ):
        raise ValueError("Please use a new, separate output directory")
    visit(opts)
