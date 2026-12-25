"""Exercise the offline host command catalog, then plan sample drafts via 5173.
No command execution, model calls, writes, or connections to an open project.
"""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def only_pages(browser, folder, samples):
    """Use a fresh context. Allow metadata and exact command-check planning only."""
    calls = Counter()
    errors = []
    loaded = []
    context = browser.new_context(
        viewport={"width": 1510, "height": 982}, locale="zh-CN", service_workers="block"
    )
    page = context.new_page()
    page.add_init_script("""
      localStorage.setItem("qwenpaw-last-used-agent","petrel");
      sessionStorage.setItem("qwenpaw-agent-storage",JSON.stringify({state:{selectedAgent:"petrel"},version:0}));
    """)

    def guard(route):
        req = route.request
        base = urlsplit(req.url)
        key = base.path.removeprefix("/api/petrel/")
        calls[key] += 1
        if (base.scheme, base.netloc) == ("http", "127.0.0.1:5173"):
            if req.method == "GET" and key == "instances":
                return route.fulfill(json={"ok": True, "pids": [], "pinned": None})
            if req.method == "GET" and key in (
                "schema",
                "library",
                "datasets",
            ):
                return route.continue_()
            if req.method == "GET" and key == "connection":
                return route.abort()
            if req.method == "POST" and key == "plan":
                payload = req.post_data_json
                if payload == {
                    "steps": [
                        {"op": "commands.check", "params": {"command_id": expected_id}}
                    ]
                }:
                    return route.continue_()
        errors.append(key)
        return route.abort()

    def dialog(d):
        if d.type == "confirm" and d.message == "当前草稿尚未保存，确定替换？":
            d.accept()
        else:
            errors.append("unexpected dialog")
            d.dismiss()

    page.route("**/api/petrel/**", guard)
    page.on("dialog", dialog)
    page.on("pageerror", lambda err: errors.append(str(err)[:100]))
    page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
    panel = page.locator(".pt-root")

    def button(name):
        return panel.get_by_role("button", name=name, exact=True)

    try:
        for expected_id, filename in samples.items():
            button("我的草稿").click(timeout=65000)
            panel.locator("input[type=file]").set_input_files(str(folder / filename))
            expect(panel.locator(".pt-step")).to_have_count(1)
            expect(panel.locator(".pt-breakpoint.on")).to_have_count(1)
            expect(panel.locator(".pt-step")).to_contain_text("检查命令")
            expect(panel.get_by_label("命令 ID", exact=True)).to_have_value(expected_id)
            with page.expect_response("**/api/petrel/plan") as reply:
                button("校验流程").click()
            data = reply.value.json()
            assert (
                data["ok"]
                and data["executed"] is False
                and data["requires_confirmation"] is False
            )
            assert data["steps"] == read(folder / filename)["steps"]
            expect(panel.locator(".pt-result")).to_contain_text("参数校验通过")
            if expected_id == "ViewWorkflow":
                panel.screenshot(path=folder.parent / "check-5173.png")
            loaded.append(expected_id)
        assert not errors and calls["plan"] == len(samples)
    finally:
        context.close()
    return {"calls": calls, "loaded": loaded}


def check(catalog, host, checks, output, workbench):
    inventory = read(host)
    ids = inventory["commands"]
    positions = {name: index for index, name in enumerate(ids)}
    report = read(checks)
    assert report["catalog_sha256"] == digest(host) and report["total"] == len(
        positions
    ) == len(ids)
    rejected = {entry["id"] for entry in report["rejected"]}
    checked = {entry["command_id"] for entry in report["checks"]}
    planned = set(ids) - rejected
    selected = (
        checked
        | {max(planned, key=len), min(planned, key=len)}
        | {x for x in planned if "/" in x}
    )
    output.mkdir(parents=True, exist_ok=False)
    drafts = output / "drafts"
    drafts.mkdir()
    actual = {}
    samples = {}
    blocked = set()
    errors = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        context = browser.new_context(
            viewport={"width": 1480, "height": 984},
            accept_downloads=True,
            locale="zh-CN",
            service_workers="block",
            color_scheme="light",
        )
        page = context.new_page()
        page.on("pageerror", lambda err: errors.append(str(err)[:110]))
        page.on(
            "request",
            lambda req: (
                errors.append("unexpected request")
                if not req.url.startswith(("file:", "blob:"))
                else None
            ),
        )
        page.set_default_timeout(13000)
        cards = page.locator("#items .item")
        detail = page.locator("#detail")
        summary = page.locator("#summary")

        def button(name):
            return page.get_by_role("button", name=name, exact=True)

        def dimensions():
            assert page.evaluate(
                "document.documentElement.scrollWidth<=window.innerWidth+1"
            )
            assert detail.evaluate("e=>e.scrollWidth<=e.clientWidth+1")

        query = page.locator("#query")
        pick = page.locator("#filter")
        try:
            page.goto(catalog.resolve(strict=True).as_uri() + "#commands")
            expect(summary).to_have_text(f"{len(ids):,} 项")
            query.fill("井分层")
            expect(cards.first).to_contain_text("Welltops")
            query.fill("断层")
            expect(detail).to_contain_text("断层")
            assert "default" not in cards.first.inner_text().lower()
            query.fill("ViewWorkflow")
            expect(detail.locator(".code")).to_have_text("ViewWorkflow")
            expect(detail).to_contain_text(
                "SimpleCommand"
                if next(
                    x for x in report["checks"] if x["command_id"] == "ViewWorkflow"
                )["supported"]
                else "未适配"
            )
            page.screenshot(path=output / "command.png")
            button("查看 commands.check").click()
            expect(detail).to_contain_text("petrel_commands_check")
            button("浏览现场命令 ID").click()
            for group, count in (
                ("blocked", len(rejected)),
                ("checked", len(checked)),
                ("planned", len(planned) - len(checked)),
            ):
                pick.select_option(group)
                expect(summary).to_have_text(f"{count:,} 项")
            button("重置").click()
            page.set_viewport_size({"width": 375, "height": 820})
            page.emulate_media(color_scheme="dark")
            query.fill(max(planned, key=len))
            expect(detail.locator(".code")).to_have_text(max(planned, key=len))
            dimensions()
            page.screenshot(path=output / "commands-375.png", full_page=True)
            page.set_viewport_size({"width": 1480, "height": 984})
            page.emulate_media(color_scheme="light")
            button("重置").click()
            expect(summary).to_have_text(f"{len(ids):,} 项")
            pages = 0
            while True:
                pages += 1
                for j in range(cards.count()):
                    cards.nth(j).click()
                    shown = detail.locator(".code").text_content()
                    if shown.startswith('"'):
                        key = json.loads(shown)
                        assert key in rejected and key not in blocked
                        expect(button("下载上下文检查草稿")).to_have_count(0)
                        expect(detail).to_contain_text("校验未通过")
                        blocked.add(key)
                        if len(blocked) == 1:
                            page.screenshot(path=output / "preserve-spaces.png")
                        continue
                    assert shown in planned and shown not in actual
                    expect(detail).to_contain_text("可能触发未保存标记")
                    with page.expect_download() as dl:
                        button("下载上下文检查草稿").click()
                    filename = f"Petrel-Check-{positions[shown] + 1:04d}.json"
                    assert dl.value.suggested_filename == filename
                    temp = dl.value.path()
                    doc = read(temp)
                    assert doc == {
                        "name": ("检查命令 · " + shown)[:120],
                        "steps": [
                            {"op": "commands.check", "params": {"command_id": shown}}
                        ],
                        "breakpoints": [1],
                    }
                    actual[shown] = digest(temp)
                    if shown in selected:
                        dl.value.save_as(drafts / filename)
                        samples[shown] = filename
                    if len(actual) % 250 == 0:
                        print("Checked", len(actual), "context check drafts", flush=True)
                if button("下一页").is_disabled():
                    break
                button("下一页").click()
                assert pages <= len(ids)
            assert (
                set(actual) == planned
                and blocked == rejected
                and selected == set(samples)
                and not errors
            )
            assert pages == (len(ids) + 49) // 50
        except Exception:
            page.screenshot(path=output / "command-qa-error.png")
            print(errors[:3], len(actual))
            raise
        finally:
            context.close()
        live = only_pages(browser, drafts, samples) if workbench else None
        browser.close()
    results = {
        "catalog": digest(catalog),
        "host": digest(host),
        "checks": digest(checks),
        "downloads": actual,
        "blocked": sorted(blocked),
        "templates": samples,
        "workbench": live,
        "pages": pages,
        "invoked": False,
        "network": 0,
    }
    with (output / "commands-verified.json").open("x", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=2)
    print(
        "Verified",
        len(planned),
        "check-only JSON files and",
        len(blocked),
        "blocked IDs. Samples",
        len(samples),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ["catalog", "host", "checks", "output"]:
        parser.add_argument(name, type=Path)
    parser.add_argument("--workbench", action="store_true")
    args = parser.parse_args()
    check(args.catalog, args.host, args.checks, args.output, args.workbench)
