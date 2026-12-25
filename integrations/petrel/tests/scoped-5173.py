"""Exercise the whole Petrel editor with the real scoped proposal engine.

Completely offline. The 5173 React entry is built in memory. Chromium never
connects to a host, the provider and permissions are synthetic, and all other
Petrel POSTs apart from empty case hints are forbidden.
"""

import argparse
import asyncio
import copy
import json
import runpy
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).with_name("receipts-5173.py")))
from plugins.bundle.petrel import (  # noqa: E402 - bootstrap path above
    client,
    geology,
    router,
    scoped_edit,
    studio,
)


def trial():
    dataset = "geo-0123456789abcdef"
    stages = (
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
    steps = [
        {"op": "geology." + stage, "params": {"dataset": dataset}}
        for stage in stages
    ]
    steps[0]["params"]["x_prefix"] = 23000000
    steps[3]["params"].update(nx=60, ny=72, top="d2-1", base="d5-1")
    steps[5]["params"].update(nz=10, min_thickness=2.5)
    steps[6]["params"].update(
        neighbors=8, estimator="shrink_50", max_porosity_pct=39
    )
    steps[8]["params"].update(
        well_tolerance_m=0.01, batch_name="KEEP", mapaxes=True
    )
    for kind in ("surfaces", "wells", "grid", "tops", "logs", "faults"):
        params = {
            "dataset": dataset,
            "kind": kind,
            "checkpoint": "bbbbbbbbbbbbbbbb",
        }
        for expect_ in ("ready", None, "verified"):
            steps.append(
                {
                    "op": "geology.check" if expect_ else "geology.import",
                    "params": (
                        dict(params, expect=expect_) if expect_ else params
                    ),
                }
            )
    return {
        "name": "合成六组交接",
        "steps": steps,
        "breakpoints": [7, 9, 10, 11, 12, 14, 17, 20, 23, 26],
    }


class Offline:
    def __init__(self, pool):
        self.pool = pool
        self.bundle = shared["script"](False)
        self.requests = []
        self.errors = []
        self.fault = None
        self.models = 0

    def propose(self, body):
        def forbidden(*args, **kwargs):
            raise AssertionError("Scoped preview tried to execute a step")

        async def suggest(model, prompt, system):
            self.models += 1
            assert (model, prompt) == ("synthetic", "让属性分布再平滑一些")
            assert "geology.properties" in system
            assert all(
                x not in system
                for x in ("geo-", "KEEP", "23000000", "geology.import")
            )
            return json.dumps(
                {"changes": [{"index": 7, "field": "neighbors", "value": 12}]}
            )

        with (
            patch.object(client, "request", forbidden),
            patch.object(geology, "request", forbidden),
            patch.object(studio, "check_permissions", return_value=None),
            patch.object(
                router, "active_model", return_value=("synthetic", "offline")
            ),
            patch.object(router, "_call_model", suggest),
        ):
            return asyncio.run(scoped_edit.propose("test-agent", body))

    def serve(self, route):
        req = route.request
        url = urlsplit(req.url)
        path = url.path
        if url.netloc != "scoped.invalid":
            self.errors.append("Unexpected host")
            return route.abort()
        if req.method == "GET":
            if path == "/petrel":
                return route.fulfill(
                    content_type="text/html",
                    body='<meta charset="utf-8"><div id="root"></div>'
                    f'<script src="{shared["ASSET"]}"></script>',
                )
            if path == shared["ASSET"]:
                return route.fulfill(
                    content_type="text/javascript", body=self.bundle
                )
            if path == "/api/petrel/schema":
                return route.fulfill(json=studio.definition())
            if path == "/api/petrel/instances":
                return route.fulfill(
                    json={"ok": True, "pids": [], "pinned": None}
                )
            if path == "/api/petrel/library":
                return route.fulfill(json={"ok": True, "result": []})
        if req.method == "POST":
            body = req.post_data_json
            if (
                path == "/api/petrel/assistant"
                and body.get("action") == "hints"
            ):
                return route.fulfill(
                    json={"ok": True, "result": {"cases": []}}
                )
            if path == "/api/petrel/edit":
                assert req.headers.get("x-agent-id") == "test-agent"
                self.requests.append(body)
                reply = self.pool.submit(self.propose, body).result(timeout=15)
                fault, self.fault = self.fault, None
                if fault == "transport":
                    return route.abort()
                if fault == "corrupt":
                    # Simulate a stale or malformed server response. A valid
                    # first edit must not be applied if a later one is unsafe.
                    reply["changes"].append(
                        {
                            "index": 11,
                            "op": "geology.import",
                            "field": "kind",
                            "before": "surfaces",
                            "after": "logs",
                            "was_set": True,
                        }
                    )
                return route.fulfill(json=reply)
        self.errors.append(f"{req.method} {path}")
        return route.abort()


def exercise(page, boundary, output):
    page.set_default_timeout(8000)
    page.on("pageerror", lambda error: boundary.errors.append(str(error)))

    def confirm(dialog):
        if dialog.type == "confirm" and "当前草稿尚未保存" in dialog.message:
            return dialog.accept()
        boundary.errors.append("Unexpected dialog")
        dialog.dismiss()

    page.on("dialog", confirm)
    root = page.locator(".pt-root")
    panel = root.locator(".pt-scope")
    entry = root.locator(".pt-import").locator("..").locator("textarea")
    titles = root.locator(".pt-step-title")

    def button(label):
        return root.get_by_role("button", name=label, exact=True)

    def select(label, value):
        root.get_by_label(label, exact=True).select_option(str(value))

    def load(doc):
        button("我的草稿").click()
        entry.fill(json.dumps(doc, ensure_ascii=False))
        button("导入工作台").click()
        expect(titles).to_have_count(len(doc["steps"]))

    def check_export(expected):
        button("我的草稿").click()
        entry.fill("")
        button("导出当前步骤").click()
        actual = json.loads(entry.input_value())
        assert actual == expected, (actual, expected)
        button("工作台").click()

    def edit(i):
        titles.nth(i - 1).click()
        button("局部修改").click()
        expect(panel).to_be_visible()

    def predict(prompt):
        root.get_by_label("局部修改指令", exact=True).fill(prompt)
        button("预览改参").click()

    def inspect_layout(tag, width):
        page.set_viewport_size({"width": width, "height": 900})
        panel.scroll_into_view_if_needed()
        assert panel.evaluate(
            """el=>[el,...el.querySelectorAll('select,.scope-result,.scope-line')]
          .every(e=>e.clientWidth>0 && e.scrollWidth<=e.clientWidth+2)"""
        )
        if output:
            panel.screenshot(path=output / f"{tag}-{width}.png")

    page.goto("http://scoped.invalid/petrel", wait_until="domcontentloaded")
    expect(button("局部修改")).to_be_enabled(timeout=20000)
    doc = trial()
    load(doc)
    edit(7)
    predict("邻点数改为6，其余不变")
    expect(panel).to_contain_text("8 → 6")
    expect(panel).to_contain_text("此前 6 步")
    expect(panel).to_contain_text("后续仍有指定批次")
    inspect_layout("preview", 1440)
    inspect_layout("preview", 390)
    assert (boundary.requests[-1]["start"], boundary.requests[-1]["end"]) == (
        7,
        7,
    )
    button("放弃预览").click()
    check_export(doc)
    page.set_viewport_size({"width": 1440, "height": 900})
    if not panel.is_visible():
        button("局部修改").click()
    predict("邻点数改为6，其余不变")
    expect(button("应用到草稿")).to_be_visible()
    # Reverting a breakpoint must not restore the expired proposal.
    button("设置第 6 步断点").click()
    button("取消第 6 步断点").click()
    expect(panel).to_contain_text("请重新预览")
    expect(button("应用到草稿")).to_have_count(0)
    predict("邻点数改为6，其余不变")
    button("应用到草稿").click()
    expect(button("撤销修改")).to_be_visible()
    changed = copy.deepcopy(doc)
    changed["steps"][6]["params"]["neighbors"] = 6
    check_export(changed)
    button("撤销修改").click()
    check_export(doc)
    if not panel.is_visible():
        button("局部修改").click()
    select("选区起点", 6)
    select("选区终点", 7)
    select("改参范围", "range")
    predict("第 4 步 nx 改为 90")
    expect(panel.get_by_role("alert")).to_contain_text("选区外")
    expect(button("应用到草稿")).to_have_count(0)
    button("定位第 6 步").click()
    expect(titles.nth(5)).to_have_attribute("aria-current", "step")
    predict("纵向层数改为 12，邻点数改为 6")
    expect(panel).to_contain_text("从第 6 步")
    assert (boundary.requests[-1]["start"], boundary.requests[-1]["end"]) == (
        6,
        7,
    )
    button("应用到草稿").click()
    changed["steps"][5]["params"]["nz"] = 12
    check_export(changed)
    button("撤销修改").click()
    if not panel.is_visible():
        button("局部修改").click()
    select("改参范围", "all")
    boundary.fault = "corrupt"
    predict("网格改为 80×96×12，邻点数改为6")
    expect(panel.get_by_role("alert")).to_contain_text("差异不符合")
    expect(button("应用到草稿")).to_have_count(0)
    boundary.fault = "transport"
    button("只重试本次改参").click()
    expect(panel.get_by_role("alert")).to_contain_text("未收到完整预览")
    button("只重试本次改参").click()
    expect(panel).to_contain_text("从第 4 步")
    assert (
        boundary.requests[-1] == boundary.requests[-2] == boundary.requests[-3]
    )
    assert (boundary.requests[-1]["start"], boundary.requests[-1]["end"]) == (
        1,
        27,
    )
    button("应用到草稿").click()
    changed["steps"][3]["params"].update(nx=80, ny=96)
    check_export(changed)
    if not panel.is_visible():
        button("局部修改").click()
    titles.nth(10).click()
    expect(button("预览改参")).to_be_disabled()
    expect(panel).to_contain_text("没有可调整")
    titles.nth(6).click()
    select("改参方式", "ai")
    predict("让属性分布再平滑一些")
    expect(panel).to_contain_text("专家建议")
    expect(panel).to_contain_text("6 → 12")
    assert boundary.requests[-1]["mode"] == "ai" and boundary.models == 1
    button("放弃预览").click()
    check_export(changed)
    # Parameter references, unfinished JSON and explicit bindings survive.
    mixed = {
        "name": "规则面与下游",
        "steps": [
            {
                "op": "surfaces.plane",
                "params": {
                    "name": "草稿面",
                    "nx": 20,
                    "ny": 30,
                    "x0": 0,
                    "y0": 0,
                    "z0": 0,
                    "dx": "",
                    "dy": 8,
                },
            },
            {"op": "surfaces.area", "params": {"surface_id": {"$id": 1}}},
            {"op": "wells.list", "params": {}},
            {
                "op": "steps.run",
                "params": {"step": "Unfinished", "parameters": '{"input":'},
            },
        ],
        "breakpoints": [1, 4],
    }
    load(mixed)
    for i, prompt, key, value in [
        (1, "I 向间距改为 12", "dx", 12),
        (2, "改为投影面积", "in_3d", False),
        (3, "每页 20 条", "limit", 20),
    ]:
        if not panel.is_visible():
            button("局部修改").click()
        titles.nth(i - 1).click()
        predict(prompt)
        button("应用到草稿").click()
        mixed["steps"][i - 1]["params"][key] = value
        check_export(mixed)
    assert not boundary.errors, boundary.errors


def run(output):
    if output:
        output.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=1) as pool, sync_playwright() as pw:
        boundary = Offline(pool)
        browser = pw.chromium.launch(headless=True)
        try:
            context = browser.new_context(
                locale="zh-CN",
                service_workers="block",
                viewport={"width": 1440, "height": 900},
            )
            context.route("**/*", boundary.serve)
            exercise(context.new_page(), boundary, output)
        finally:
            browser.close()
    print(
        f"PASS scoped proposals, {len(boundary.requests)} previews, "
        "no Petrel, network or live model."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    run(parser.parse_args().output)
