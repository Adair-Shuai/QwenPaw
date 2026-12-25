"""Headless, offline E300 log UI test. Optionally pass --prt <isolated HIST26 PRT>."""

import argparse
import json
from pathlib import Path
import subprocess

from playwright.sync_api import expect, sync_playwright


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--executable")
    parser.add_argument("--prt", type=Path)
    args = parser.parse_args()
    source = json.loads(
        subprocess.check_output(
            ["node", str(Path(__file__).with_name("simulation-log.cjs")), "--fixture"]
        )
    )
    failures = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=args.executable,
            headless=True,
            args=["--disable-background-networking", "--disable-sync"],
        )
        context = browser.new_context(offline=True, viewport={"width": 1150, "height": 850})
        context.route("**/*", lambda route: route.abort())
        page = context.new_page()
        page.on("pageerror", lambda error: failures.append(str(error)))
        page.on("request", lambda request: failures.append(request.url))
        page.set_content(
            '<!doctype html><style>body{margin:0}#root{height:100vh}</style><div id="root"></div>'
        )
        page.add_style_tag(content=source["css"])
        page.add_script_tag(content=source["js"])
        panel = page.locator(".pt-log")
        picker = panel.locator("input[type=file]")
        state = panel.locator(".pt-log-state")
        events = panel.locator(".pt-log-event")
        choose = panel.get_by_label("筛选诊断")

        def select(which, name="PRIVATE_NAME.PRT"):
            picker.set_input_files(
                {
                    "name": name,
                    "mimeType": "text/plain",
                    "buffer": source["files"][which].encode(),
                }
            )

        select("good")
        expect(state).to_contain_text("已见终止记录")
        expect(events).to_have_count(0)
        select("review")
        expect(state).to_contain_text("需复核")
        expect(events).to_have_count(2)
        for token in ["AliceSensitive", "ABC123", "private-dir", "PRIVATE_NAME", "LICENSE"]:
            assert token not in panel.inner_text()
        panel.get_by_role("button", name="最高 32.1 倍 · 行 6").click()
        expect(events).to_have_count(1)
        expect(events.first).to_contain_text("2026-09-06")
        expect(events.first).to_have_attribute("aria-pressed", "true")
        choose.select_option("messages")
        expect(events.first).to_contain_text("吞吐比超限")
        page.evaluate("renderLog(false)")
        expect(panel).to_be_hidden()
        page.evaluate("renderLog(true)")
        expect(choose).to_have_value("messages")
        page.set_viewport_size({"width": 360, "height": 700})
        page.evaluate("document.documentElement.dataset.theme='dark'")
        assert panel.evaluate("(e) => e.scrollWidth <= e.clientWidth + 1")
        assert panel.evaluate("(e) => getComputedStyle(e).overflowY") == "auto"
        select("truncated")
        expect(state).to_contain_text("终止证据不足")
        select("failure")
        expect(state).to_contain_text("检测到运行错误")
        select("e100")
        expect(state).to_contain_text("无法判定")
        expect(panel.locator(".pt-log-facts")).to_have_count(0)
        select("good", "PRIVATE_NAME.TXT")
        expect(panel.get_by_role("alert")).to_contain_text("重新选择")
        select("review")
        expect(state).to_contain_text("需复核")
        if args.prt:
            picker.set_input_files(args.prt)
            peak = panel.get_by_role("button", name="最高 503.7 倍 · 行 28370")
            expect(peak).to_be_visible(timeout=30000)
            expect(panel.locator(".pt-log-facts")).to_contain_text("2026-09-06")
            expect(events).to_have_count(16)
            panel.get_by_role("button", name="下一页").click()
            expect(panel.locator(".pt-log-navigation")).to_contain_text("17–32")
            peak.click()
            expect(events.first).to_contain_text("1994-10-27")
            expect(panel.locator(".pt-log-step")).to_contain_text("1994-11-01")
            panel.get_by_role("button", name="下个报告").click()
            expect(panel.locator(".pt-log-step")).to_contain_text("#2 ·")
            assert panel.evaluate("(e) => e.scrollWidth <= e.clientWidth + 1")
        browser.close()
    assert not failures, failures
    print("PRT browser: private, offline, review, partial, failed, mobile, filtering passed")


if __name__ == "__main__":
    main()
