"""Verify that the exported local model viewer is self-contained.

The browser runs with network disabled. Check that all model links target the
expected files and that changing cases and diagnostics updates the real canvas.
"""

import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import url2pathname

from playwright.sync_api import expect, sync_playwright


def check(path, output):
    path = path.resolve(strict=True)
    output.mkdir(exist_ok=True, parents=True)
    errors = []
    evidence = []
    with sync_playwright() as driver:
        browser = driver.chromium.launch(headless=True)
        page = browser.new_page(
            offline=True,
            viewport={"width": 1376, "height": 1000},
            locale="zh-CN",
            service_workers="block",
        )
        page.on("pageerror", lambda exc: errors.append(str(exc)[:200]))
        page.on(
            "request",
            lambda req: (
                errors.append("network request: " + req.url[:90])
                if urlsplit(req.url).scheme != "file"
                else None
            ),
        )
        page.on(
            "console",
            lambda msg: errors.append(msg.text[:200]) if msg.type == "error" else None,
        )
        page.on("dialog", lambda d: (errors.append(d.type), d.dismiss()))
        page.set_default_timeout(16000)
        try:
            page.goto(path.as_uri())
            expect(page.locator(".gp-view")).to_be_visible()
            buttons = page.locator(".switcher button")
            count = buttons.count()
            assert count > 0
            view = page.locator(".gp-view")
            panel = page.get_by_role("region", name="半径对照")
            status = panel.locator("p[aria-live]")
            for pos in range(count):
                button = buttons.nth(pos)
                button.click()
                expect(button).to_have_attribute("aria-pressed", "true")
                expect(view.locator("canvas").first).to_be_visible()
                links = page.locator(".files a")
                assert links.count() >= 4
                linked = {}
                for element in links.all():
                    href = element.evaluate("a=>a.href")
                    url = urlsplit(href)
                    assert url.scheme == "file" and not url.netloc
                    file = Path(url2pathname(url.path)).resolve(strict=True)
                    assert file.is_relative_to(path.parent)
                    linked[file.name] = element.inner_text()
                    if file.name == "qc.json":
                        qc = json.loads(file.read_bytes())
                        assert qc["passed"]
                        run = json.loads((file.parent / "run.json").read_bytes())
                    if file.name == "model.grdecl":
                        assert file.stat().st_size > 0
                        export = json.loads((file.parent / "export.json").read_bytes())
                mapped = export["params"].get("mapaxes", False)
                primary = "MAPAXES 网格" if mapped else "绝对坐标网格"
                assert primary + " · 原版" in linked["model.grdecl"]
                if "precision.json" in linked:
                    if mapped:
                        assert "绝对坐标网格" in linked["model-absolute.grdecl"]
                    else:
                        assert "MAPAXES 网格" in linked["model-mapaxes.grdecl"]
                track = page.locator("[data-review-track]")
                expect(track).to_contain_text(f"{export['well_stations']:,} 站")
                if export["params"].get("well_tolerance_m", 0) > 0:
                    error = export["well_station_qc"]["max_station_error_m"]
                    expect(track).to_contain_text(f"{error * 1000:,.3f} 毫米")
                header = page.locator(".headline")
                expect(header).to_contain_text(f"{qc['active_cells']:,}")
                expect(header).to_contain_text(f"{qc['porosity_mean']:.2%}")
                link = page.locator("a.launch").get_attribute("href")
                assert unquote(link) == (
                    "http://127.0.0.1:5173/petrel#petrel-model="
                    + run["dataset"]
                    + "/"
                    + run["run_id"]
                )
                if pos == 0:
                    page.evaluate("scrollTo(0,0)")
                    page.screenshot(path=output / "overview.png", full_page=True)
                view.get_by_role("button", name="孔隙度井数", exact=True).click()
                expect(view.locator(".gp-sect-head")).to_contain_text("孔隙度井数")
                panel.get_by_label("井控属性").select_option("lith")
                expect(panel.locator(".counts li")).to_have_count(4)
                view.locator(".g3-toggle").click()
                view.get_by_label("三维着色属性").select_option("poroWells")
                canvas = view.locator(".g3-stage canvas")
                expect(canvas).to_be_visible()
                stats = []
                for radius in (1500, 750, 1500):
                    panel.get_by_role("button", name=f"{radius:,} 米").click()
                    expect(view.locator(".g3-reading")).to_contain_text(
                        f"{radius} 米内"
                    )
                    expect(header).to_contain_text(f"{radius:,} 米内")
                    assert len(canvas.screenshot()) > 3000
                    stats.append(status.inner_text())
                assert stats[0] == stats[2]
                if pos == 0:
                    view.locator(".g3-inspector").screenshot(path=output / "volume.png")
                panel.locator("summary").click()
                assert panel.locator("tbody tr").count() > 0
                panel.locator("summary").click()
                evidence.append(
                    {
                        "run": run["run_id"],
                        "active": qc["active_cells"],
                        "ranges": stats[:2],
                    }
                )
            assert len({e["run"] for e in evidence}) == count
            if count > 1:
                page.locator(".comparison tbody button").first.click()
                expect(buttons.first).to_have_attribute("aria-pressed", "true")
            for width in (320, 390, 768, 1024, 1280):
                page.set_viewport_size({"width": width, "height": 890})
                page.evaluate("scrollTo(0,0)")
                page.evaluate(
                    "() => new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))"
                )
                actual = page.evaluate("document.documentElement.scrollWidth")
                assert actual <= width + 1, (actual, width)
                if width == 390:
                    page.screenshot(path=output / "compact.png")
            page.emulate_media(color_scheme="dark")
            page.screenshot(path=output / "dark.png")
            if errors:
                raise RuntimeError(errors)
            (output / "verified.json").write_text(
                json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            print(f"{count} cases, no network or page errors")
        except Exception:
            print(errors)
            print(page.locator("main").inner_text()[:650])
            page.screenshot(path=output / "failure.png")
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("page", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    check(args.page, args.output)
