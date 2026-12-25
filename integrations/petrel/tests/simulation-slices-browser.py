"""Offline Playwright smoke test with real host React and in-memory binary fixtures.

python simulation-slices-browser.py [--executable <local Chromium>] [--snapshot <isolated .sim>]
No browser profile, server, external URL, model mutation or deployment is needed.
"""

import argparse
import base64
import json
from pathlib import Path
import subprocess

from playwright.sync_api import expect, sync_playwright


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--executable")
    parser.add_argument("--snapshot", type=Path)
    args = parser.parse_args()
    fixture = json.loads(
        subprocess.check_output(
            ["node", str(Path(__file__).with_name("simulation-slices.cjs")), "--fixture"]
        )
    )
    failures = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=args.executable,
            headless=True,
            args=["--disable-background-networking", "--disable-sync"],
        )
        context = browser.new_context(offline=True, viewport={"width": 1230, "height": 850})
        context.route("**/*", lambda route: route.abort())
        page = context.new_page()
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.on("request", lambda request: failures.append(request.url))
        page.set_content(
            '<!doctype html><style>body{margin:0}#root{height:100vh}</style><div id="root"></div>'
        )
        page.add_style_tag(content=fixture["style"])
        page.add_script_tag(content=fixture["script"])
        section = page.locator(".pt-slice")
        picker = section.locator("input[type=file]")
        field = section.locator("select").nth(1)
        report = section.locator("select").first
        canvas = section.locator("canvas")
        output = section.locator("output")
        alert = section.get_by_role("alert")

        def select(*names):
            picker.set_input_files(
                [
                    {
                        "name": name,
                        "mimeType": "application/octet-stream",
                        "buffer": base64.b64decode(fixture["files"][name]),
                    }
                    for name in names
                ]
            )

        select("A.INIT", "FOREIGN.EGRID", "A.X0001")
        expect(alert).to_contain_text("主文件名不同")
        expect(canvas).to_have_count(0)
        select("A.INIT", "A.X0003")
        expect(alert).to_contain_text("PRESSURE")
        expect(canvas).to_have_count(0)
        select("A.INIT", "A.EGRID", "A.X0002", "A.X0001")
        expect(canvas).to_be_visible()
        expect(report).to_have_value("0")
        expect(output).to_have_text("104 bar")
        canvas.click(position={"x": 5, "y": 5})
        expect(output).to_have_text("100 bar")
        canvas.press("ArrowRight")
        expect(output).to_have_text("非活动格")
        canvas.press("ArrowRight")
        expect(output).to_have_text("102 bar")
        field.select_option("SGAS")
        expect(field).to_have_value("SGAS")
        expect(canvas).to_be_visible()
        expect(output).to_contain_text("0.25 小数")
        canvas.click(position={"x": 5, "y": 5})
        expect(output).to_contain_text("0 小数")
        field.select_option("SOIL")
        expect(section.locator(".pt-slice-ticks")).to_contain_text("恒定值")
        field.select_option("SWAT")
        expect(output).to_have_text("1 小数（无量纲）")
        field.select_option("PRESSURE")
        report.select_option("1")
        expect(output).to_have_text("200 bar")
        section.get_by_role("button", name="I", exact=True).click()
        expect(canvas).to_have_attribute("width", "2")
        layer = section.get_by_label("I 层号", exact=True)
        layer.fill("3")
        layer.press("Enter")
        canvas.click(position={"x": 5, "y": 5})
        expect(output).to_have_text("202 bar")
        page.evaluate("renderSlices(false)")
        expect(section).to_be_hidden()
        page.evaluate("renderSlices(true)")
        expect(section).to_be_visible()
        expect(output).to_have_text("202 bar")
        expect(layer).to_have_value("3")
        page.set_viewport_size({"width": 360, "height": 690})
        page.evaluate("document.documentElement.dataset.theme='dark'")
        for el in [section, section.locator(".pt-slice-results")]:
            assert el.evaluate("(el) => el.scrollWidth <= el.clientWidth + 1")
        assert section.evaluate("(el) => getComputedStyle(el).overflowY") == "auto"
        expect(canvas).to_be_visible()
        select("A.INIT", "A.X0001")
        expect(section.locator(".pt-slice-caution")).to_contain_text("未经 ACTNUM")
        expect(output).to_have_text("104 bar")
        select("A.INIT", "FOREIGN.EGRID", "A.X0001")
        expect(alert).to_contain_text("主文件名不同")
        expect(canvas).to_have_count(0)
        if args.snapshot:
            for name, x in [("XM_FIX67_HIST26", "X0000"), ("XM_UGS_WG5", "X0070")]:
                stem = args.snapshot / name / name
                paths = [stem.with_suffix(".INIT"), stem.with_suffix("." + x)]
                if name == "XM_UGS_WG5":
                    paths.append(stem.with_suffix(".EGRID"))
                picker.set_input_files(paths)
                expect(canvas).to_be_visible(timeout=60000)
                expect(section.locator(".pt-slice-status")).to_contain_text("46,750")
                expect(section.locator(".pt-slice-status")).to_contain_text("1,900,597")
                expect(section.get_by_label("K 层号", exact=True)).to_have_value("67")
                field.select_option("SGAS")
                expect(canvas).to_be_visible(timeout=60000)
                expect(section.locator(".pt-slice-info")).to_contain_text("小数")
                print(name, "K67", output.inner_text().split(" ")[0])
        browser.close()
    assert not failures, failures
    print("Browser slices: picker, cell, keyboard, report, tab, dark mobile and errors passed")


if __name__ == "__main__":
    main()
