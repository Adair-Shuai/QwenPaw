# -*- coding: utf-8 -*-
"""Open only a temporary local host and a fresh browser, with synthetic APIs.

Use python -B tests/browser.py --console <host-console> --out <report-dir>.
Use an existing production dist. This test does not build the console.
"""
import argparse
from importlib import import_module
import json
import sys
import time
from pathlib import Path
from typing import TypedDict
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


class BrowserReport(TypedDict, total=False):
    scripts: list[str]
    calls: list[str]
    errors: list[str]
    missing_token: list[str]
    blocked_external: int
    via_more: bool
    pinned_badge: bool
    recovered_badge: bool
    keyboard_sources: bool
    ready_ms: float
    menu: list[str]
    question: dict[str, object]
    source_visible: bool


parser = argparse.ArgumentParser()
parser.add_argument("--console", required=True, type=Path)
parser.add_argument("--out", required=True, type=Path)
parser.add_argument("--native", action="store_true")
parser.add_argument(
    "--pin",
    action="store_true",
    help="Pin Uno in an ephemeral browser and wait for its real badge timer",
)
parser.add_argument(
    "--simple",
    action="store_true",
    help="Test without the UGSci plugin",
)
parser.add_argument(
    "--direct",
    action="store_true",
    help="Open /uno without a sidebar click",
)
parser.add_argument("--style", default="dual-sidebar")
parser.add_argument("--width", default=1360, type=int)
args = parser.parse_args()
console = args.console.resolve()
out = args.out.resolve()
out.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(console / "scripts"))
fixture = import_module("check_expert_chat_performance")
BODY, CHAT = fixture.BODY, fixture.CHAT

entry = Path(__file__).resolve().parents[1] / "dist/index.js"
plugins = {"uno": entry}
if not args.simple:
    plugins["ugsci"] = console.parent / "plugins/bundle/ugsci/ui/dist/index.js"
assert all(f.is_file() for f in plugins.values())
now = int(time.time())
source = {
    "agent_id": "default",
    "agent_name": "研究员",
    "title": "青山进展",
    "excerpt": BODY,
    "kind": "message",
    "role": "user",
    "chat_id": CHAT["id"],
    "message_id": "perf-user",
    "updated_at": now,
}
prefs = {
    "include_memory": True,
    "proactive": True,
    "watch_topics": [],
    "excluded_agent_ids": [],
    "completion_alerts": False,
    "quiet_start": None,
    "quiet_end": None,
}
report: BrowserReport = {
    "scripts": [],
    "calls": [],
    "errors": [],
    "missing_token": [],
    "blocked_external": 0,
}
dist = console / "dist"
assert (dist / "index.html").is_file()


def handle(route):
    target = urlsplit(route.request.url)
    if target.netloc != urlsplit(origin).netloc:
        report["blocked_external"] += 1
        return route.abort()
    path = target.path
    if path in ["/uno", "/settings/ugsci", "/settings/general"]:
        return route.fulfill(
            path=str(dist / "index.html"),
            content_type="text/html",
        )
    if path == "/api/frontend_plugin":
        return route.fulfill(
            json=[
                {
                    "id": key,
                    "name": key,
                    "version": "1.0.0",
                    "status": "active",
                    "plugin_type": "general",
                    "enabled": True,
                    "frontend_entry": "ui/dist/index.js",
                }
                for key in plugins
            ],
        )
    for key, file in plugins.items():
        if path == f"/api/frontend_plugin/{key}/files/ui/dist/index.js":
            report["scripts"].append(key)
            return route.fulfill(
                path=str(file),
                content_type="text/javascript",
            )
    if path.startswith("/api/") or path.endswith(
        ("/thinking", "/user-messages"),
    ):
        return _api_response(route, path)
    return route.continue_()


def _api_response(route, path):
    if path in (
        "/api/chats/groups",
        "/api/skills",
        "/api/agents/default/skills",
        "/api/loops",
    ):
        return route.fulfill(body="[]", content_type="application/json")
    if path == "/api/ugsci/genui/config":
        return route.fulfill(
            json={
                "enabled": True,
                "persisted_enabled": True,
                "overridden": False,
                "channels": ["response.append"],
                "allow_html": False,
                "allow_actions": [],
            },
        )
    if path == "/api/chats/thinking-default" or path.endswith("/thinking"):
        return route.fulfill(
            json={
                "model": None,
                "control": {
                    "kind": "unknown",
                    "efforts": [],
                    "supports_off": False,
                },
                "value": {"level": "inherit"},
                "effective": {"level": "inherit"},
                "source": "model",
                "reason": None,
            },
        )
    if (
        path.endswith("/user-messages")
        or path == "/api/tool-calls/perf-session"
    ):
        return route.fulfill(json={"items": [], "total": 0})
    if path.startswith("/api/uno/"):
        return _uno_response(route, path)
    return fixture.api_fixture(route)


def _uno_response(route, path):
    report["calls"].append(path)
    if route.request.headers.get("authorization") != "Bearer fixture-token":
        report["missing_token"].append(path)
    common = {
        "issues": [],
        "limited": False,
        "generated_at": now,
        "items": [source],
    }
    if path.endswith("/attention"):
        if args.pin and not args.native and report["calls"].count(path) == 2:
            return route.fulfill(status=404, json={"detail": "Not Found"})
        return route.fulfill(json={"quiet": False, "count": 2})
    if path.endswith("/overview"):
        return route.fulfill(
            json={
                **common,
                "agents": [
                    {
                        "agent_id": "default",
                        "name": "研究员",
                        "status": "idle",
                        "chat_count": 1,
                        "running_count": 0,
                        "updated_at": now,
                    },
                ],
                "proactive": True,
                "include_memory": prefs["include_memory"],
                "attention": [],
                "task_receipts": False,
            },
        )
    if path.endswith("/settings"):
        if route.request.method == "PUT":
            update = route.request.post_data_json
            assert update["expected"] == prefs
            prefs.update(update["preferences"])
        return route.fulfill(
            json={
                "agents": {"default": "研究员"},
                "preferences": prefs,
                "task_receipts": False,
            },
        )
    if path.endswith("/ask"):
        report["question"] = route.request.post_data_json
        return route.fulfill(
            json={
                **common,
                "answer": "我找到了青山的原始提问。[1]",
                "mode": "local",
            },
        )
    return route.fulfill(status=404)


with fixture.serve(dist) as origin, sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    try:
        with browser.new_context(
            locale="zh-CN",
            viewport={"width": args.width, "height": 850},
            service_workers="block",
        ) as context:
            context.route("**/*", handle)
            context.add_init_script(
                "localStorage.setItem('language','zh');"
                "localStorage.setItem('qwenpaw_auth_token','fixture-token');"
                "localStorage.setItem('qwenpaw-page-style',"
                + json.dumps(args.style)
                + ");",
            )
            page = context.new_page()
            if args.pin and not args.native:
                page.clock.install()
            page.set_default_timeout(12500)
            page.on(
                "pageerror",
                lambda error: report["errors"].append(str(error)[:220]),
            )
            page.on(
                "console",
                lambda line: report["errors"].append(line.text[:200])
                if "Failed to load resource" not in line.text
                and line.type == "error"
                else None,
            )
            page.on(
                "response",
                lambda response: print(
                    "Missing fixture",
                    urlsplit(response.url).path,
                    flush=True,
                )
                if response.status == 404
                else None,
            )
            try:
                start = time.perf_counter()
                page.goto(
                    origin + ("/uno" if args.direct else "/chat"),
                    wait_until="commit",
                )
                if not args.direct:
                    page.wait_for_function(
                        "() => window.QwenPaw?.menu?.snapshot()?.some("
                        "m=>m.id==='uno.assistant'||m.id==='core.uno')",
                    )
                    launch = page.get_by_role(
                        "button",
                        name="Uno",
                        exact=True,
                    ).first
                    if (
                        not launch.is_visible()
                        and args.style == "dual-sidebar"
                    ):
                        page.get_by_role(
                            "button",
                            name="更多",
                            exact=True,
                        ).first.click()
                        launch = page.get_by_text("Uno", exact=True).first
                        report["via_more"] = True
                    launch.wait_for()
                    if args.pin:
                        launch.hover()
                        page.get_by_role(
                            "button",
                            name="固定到侧边栏 Uno",
                            exact=True,
                        ).click()
                        page.keyboard.press("Escape")
                        launch = (
                            page.get_by_role(
                                "group",
                                name="自定义入口",
                            )
                            .get_by_role("button")
                            .filter(
                                has=page.get_by_text("Uno", exact=True),
                            )
                        )
                        launch.wait_for()
                        page.get_by_role(
                            "status",
                            name="Uno 有 2 条提醒",
                        ).first.wait_for(timeout=37500)
                        report["pinned_badge"] = True
                        assert report["calls"].count("/api/uno/attention") == 1
                        if not args.native:
                            badge = page.get_by_role(
                                "status",
                                name="Uno 有 2 条提醒",
                            ).first
                            page.clock.fast_forward(90_100)
                            badge.wait_for(state="hidden")
                            assert (
                                report["calls"] == ["/api/uno/attention"] * 2
                            )
                            page.clock.fast_forward(180_100)
                            badge.wait_for()
                            assert (
                                report["calls"] == ["/api/uno/attention"] * 3
                            )
                            report["recovered_badge"] = True
                    page.wait_for_timeout(300)
                    page.screenshot(path=str(out / "entry.png"))
                    start = time.perf_counter()
                    launch.click()
                field = page.get_by_role("textbox", name="向 Uno 提问")
                field.wait_for()
                report["ready_ms"] = round(
                    (time.perf_counter() - start) * 1000,
                    1,
                )
                report["menu"] = page.evaluate(
                    "() => window.QwenPaw.menu.snapshot().filter("
                    "m=>m.id==='uno.assistant'||m.id==='core.uno')"
                    ".map(m=>m.id)",
                )
                assert report["menu"] == (
                    ["core.uno"] if args.native else ["uno.assistant"]
                )
                assert "uno" in report["scripts"]
                assert report["calls"].count("/api/uno/overview") == 1
                page.wait_for_timeout(300)
                page.screenshot(path=str(out / "brief.png"))
                if not args.native:
                    page.get_by_text("可核实会话进展和审批。当前版本不提供独立的后台任务回执。").wait_for()
                    page.get_by_role("link", name="Uno 设置").click()
                    toggle = page.get_by_role("switch", name="检索专家记忆")
                    toggle.wait_for()
                    page.get_by_role(
                        "heading",
                        name="UGSci 设置",
                        exact=True,
                    ).last.wait_for()
                    assert (
                        page.get_by_role(
                            "heading",
                            name="Uno",
                            exact=True,
                        ).count()
                        == 1
                    )
                    assert page.get_by_role(
                        "switch",
                        name="后台任务完成提醒",
                    ).is_disabled()
                    if not args.simple:
                        assert (
                            "GenUI" in page.locator("body").inner_text()
                            or "生成式界面" in page.locator("body").inner_text()
                        )
                    toggle.click()
                    page.get_by_text("Uno 设置已生效。").wait_for()
                    page.screenshot(path=str(out / "settings.png"))
                    page.get_by_role(
                        "button",
                        name="打开 Uno",
                        exact=True,
                    ).click()
                    field.wait_for()
                    assert (
                        page.get_by_role("button", name="最近记录了哪些重要记忆？").count()
                        == 0
                    )
                field.fill("查一下青山的进展")
                field.press("Enter")
                citation = page.get_by_role(
                    "button",
                    name="查看来源 1",
                    exact=True,
                )
                citation.wait_for()
                if not args.native:
                    sources = page.locator("article details").first
                    assert sources.locator("details").count() == 0
                    summary = sources.locator(":scope > summary")
                    summary.press("Enter")
                    sources.locator("details").first.wait_for(state="attached")
                    summary.press("Space")
                    assert not sources.evaluate("(group) => group.open")
                    report["keyboard_sources"] = True
                citation.click()
                assert report["question"] == {
                    "question": "查一下青山的进展",
                    "language": "zh",
                    "use_model": False,
                }
                page.locator("article details[open] details[open]").wait_for()
                page.screenshot(path=str(out / "answer.png"))
                page.get_by_role("link", name="打开原会话 · 青山进展").click()
                page.get_by_text(BODY, exact=True).filter(
                    visible=True,
                ).first.wait_for()
                assert CHAT["id"] in page.url
                page.wait_for_timeout(300)
                report["source_visible"] = True
                page.screenshot(path=str(out / "source.png"))
                assert not report["errors"], report["errors"]
                assert not report["missing_token"], report["missing_token"]
                print(json.dumps(report, ensure_ascii=False), flush=True)
            except Exception:
                page.screenshot(path=str(out / "failure.png"))
                (out / "failure.txt").write_text(
                    page.locator("body").aria_snapshot(),
                    encoding="utf8",
                )
                raise
            finally:
                (out / "report.json").write_text(
                    json.dumps(report, indent=2, ensure_ascii=False),
                    encoding="utf8",
                )
    finally:
        browser.close()
