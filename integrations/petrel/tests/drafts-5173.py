"""Exercise two draft editors in one disposable Chromium context.

Use the 5173 shell with an in-memory bundle, or --offline for a local
React mount. In --installed mode the actual deployed JS and schema must
match the source build. No Petrel project connections or writes are allowed.
"""

import argparse
import hashlib
import json
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).with_name("receipts-5173.py")))
URL = shared["BASE"] + "/petrel"


class Editor:
    def __init__(self, context, errors):
        self.page = context.new_page()
        self.page.add_init_script("""addEventListener('storage', e => {
          if(window.pauseDrafts && e.key?.startsWith("petrel.studio.v1."))e.stopImmediatePropagation();
        },true)""")
        self.page.set_default_timeout(12000)
        self.page.on("pageerror", lambda e: errors.append(str(e)))
        self.prompts = []
        self.confirmations = []

        def respond(dialog):
            if dialog.type == "prompt" and self.prompts:
                return dialog.accept(self.prompts.pop(0))
            if dialog.type == "confirm" and "Petrel" not in dialog.message:
                self.confirmations.append(dialog.message)
                return dialog.accept()
            errors.append("Unexpected dialog " + dialog.type)
            dialog.dismiss()

        self.page.on("dialog", respond)
        self.root = self.page.locator(".pt-root")
        self.saved = self.root.locator(".pt-saved")
        self.entry = self.root.locator(".pt-catalog textarea")
        self.notice = self.root.locator(".pt-notice")
        self.name = self.root.get_by_label("流程名称", exact=True)
        self.dx = self.root.get_by_label("I 向间距", exact=True)
        self.reload()

    def reload(self):
        self.page.goto(URL, wait_until="domcontentloaded")
        expect(self.btn("检测连接")).to_be_enabled(timeout=60000)

    def btn(self, label):
        return self.root.get_by_role("button", name=label, exact=True)

    def item(self, name):
        return self.saved.filter(has=self.page.get_by_text(name, exact=True))

    def action(self, name, action):
        self.item(name).get_by_role("button", name=action, exact=True).click()

    def save(self, name):
        self.name.fill(name)
        self.btn("保存").click()
        expect(self.notice).to_contain_text("已保存到此浏览器")

    def json(self, name):
        self.action(name, "查看 JSON")
        return json.loads(self.entry.input_value())

    def paste(self, doc):
        self.entry.fill(json.dumps(doc, ensure_ascii=False))
        self.btn("导入工作台").click()

    def upload(self, doc):
        self.root.locator("input[type=file]").set_input_files(
            {
                "name": "synthetic.json",
                "mimeType": "application/json",
                "buffer": json.dumps(doc).encode(),
            }
        )


def run(output, offline, installed=False):
    schema = shared["studio"].definition()
    hits = {"bundle": 0, "schema": 0}
    if installed:
        source = (
            Path(__file__).resolve().parents[3]
            / "plugins/bundle/petrel/ui/dist/index.js"
        )
        asset = source.read_bytes()
    else:
        asset = shared["script"](not offline)
    errors = []
    if output:
        output.mkdir(parents=True, exist_ok=True)

    def boundary(route):
        req = route.request
        url = urlsplit(req.url)
        if url.netloc != "127.0.0.1:5173":
            return route.abort()
        if (
            installed
            and req.method == "GET"
            and url.path in {shared["ASSET"], "/api/petrel/schema"}
        ):
            response = route.fetch(max_redirects=0)
            if url.path == shared["ASSET"]:
                hits["bundle"] += 1
                valid = response.ok and response.body() == asset
            else:
                hits["schema"] += 1
                valid = response.ok and response.json() == schema
            if not valid:
                errors.append("Deployed workbench mismatch " + url.path)
                return route.abort()
            return route.fulfill(response=response)
        if url.path == shared["ASSET"]:
            return route.fulfill(body=asset, content_type="text/javascript")
        if url.path.startswith("/api/petrel"):
            fixtures = {
                "/api/petrel/schema": schema,
                "/api/petrel/instances": {"ok": True, "pids": [], "pinned": None},
                "/api/petrel/library": {"ok": True, "result": []},
            }
            if req.method == "GET" and url.path in fixtures:
                return route.fulfill(json=fixtures[url.path])
            errors.append(f"Unexpected request {req.method} {url.path}")
            return route.abort()
        if offline and url.path == "/petrel":
            return route.fulfill(
                content_type="text/html",
                body='<meta charset="utf-8"><div id="root"></div>'
                + f'<script src="{shared["ASSET"]}"></script>',
            )
        if not offline and req.method in ("GET", "HEAD"):
            return route.continue_()
        return route.abort()

    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        context = browser.new_context(
            locale="zh-CN",
            viewport={"width": 1430, "height": 950},
            service_workers="block",
        )
        context.route("**/*", boundary)
        a, b = Editor(context, errors), Editor(context, errors)
        try:
            # Exercise a genuinely stale list, even if storage events are delayed.
            b.page.evaluate("window.pauseDrafts=true")
            a.save("LEFT")
            b.save("RIGHT")
            a.btn("我的草稿").click()
            b.btn("我的草稿").click()
            expect(a.saved).to_have_count(2)
            expect(b.saved).to_have_count(2)
            b.page.evaluate("window.pauseDrafts=false")
            # Both editors open one revision. Only the first save may replace it.
            for editor in (a, b):
                editor.action("LEFT", "打开")
            b.dx.fill("9")
            a.dx.fill("7")
            a.save("LEFT")
            b.btn("保存").click()
            expect(b.notice).to_contain_text("未覆盖其他版本")
            expect(b.dx).to_have_value("9")
            b.prompts.append("BRANCH")
            b.btn("另存为").click()
            expect(b.name).to_have_value("BRANCH")
            a.btn("我的草稿").click()
            expect(a.saved).to_have_count(3)
            assert a.json("LEFT")["steps"][0]["params"]["dx"] == 7
            assert a.json("BRANCH")["steps"][0]["params"]["dx"] == 9
            b.btn("我的草稿").click()
            b.prompts.extend(["COPY", "NEW COPY"])
            b.action("RIGHT", "复制")
            expect(a.item("COPY")).to_have_count(1)
            b.action("COPY", "改名")
            expect(a.item("NEW COPY")).to_have_count(1)
            expect(a.item("COPY")).to_have_count(0)
            # A stale delete is as unsafe as a stale save.
            b.page.evaluate("window.pauseDrafts=true")
            a.prompts.append("RENAMED")
            a.action("NEW COPY", "改名")
            expect(a.item("RENAMED")).to_have_count(1)
            b.action("NEW COPY", "删除")
            expect(b.notice).to_contain_text("未覆盖其他版本")
            expect(b.item("RENAMED")).to_have_count(1)
            b.page.evaluate("window.pauseDrafts=false")
            a.action("RENAMED", "删除")
            expect(b.saved).to_have_count(3)
            expect(b.item("RENAMED")).to_have_count(0)
            a.reload()
            a.btn("我的草稿").click()
            expect(a.saved).to_have_count(3)

            # Import must validate every row before replacing unsaved edits.
            a.action("LEFT", "打开")
            a.dx.fill("11")
            a.btn("设置第 2 步断点").click()
            a.btn("我的草稿").click()
            before = list(a.confirmations)
            invalid = [
                {"op": ["project.info"]},
                {"op": "surfaces.plane", "params": {"name": {"$id": 1}}},
                {"op": "surfaces.plane", "params": {"nx": []}},
                {"op": "surfaces.area", "params": {"surface_id": {"$id": []}}},
                {
                    "op": "steps.run",
                    "params": {
                        "step": "GetSurfaceArea",
                        "parameters": {"Surface": {"id": {}}},
                    },
                },
                {"op": "geology.export", "params": {"dataset": {"id": "bad"}}},
                {"op": "workflows.run", "params": {"project": "disallowed"}},
            ]
            for i, row in enumerate(invalid):
                (a.paste if i % 2 else a.upload)(
                    {"steps": [{"op": "project.info"}, row]}
                )
                expect(a.notice).to_contain_text("无法导入")
                expect(a.notice).to_contain_text("第 2 步")
                expect(a.root).to_have_count(1)
            assert a.confirmations == before
            a.btn("工作台").click()
            expect(a.dx).to_have_value("11")
            expect(a.btn("取消第 2 步断点")).to_be_visible()
            if output:
                a.root.screenshot(path=output / "preserved.png")

            # Incomplete browser drafts are permitted, never sent to an executor.
            native = shared["UI"] / "src" / "native-inputs.json"
            direct = json.loads(native.read_text(encoding="utf8"))
            label = next(s for s in schema["native_steps"] if s not in direct)
            doc = {
                "name": "待完善",
                "breakpoints": [2, 4],
                "workflowSteps": {"3": label},
                "steps": [
                    {"op": "surfaces.plane", "params": {"name": "A"}},
                    {
                        "op": "steps.run",
                        "params": {
                            "step": "GetSurfaceArea",
                            "parameters": {"Surface": {"$id": 1}, "In3D": False},
                        },
                    },
                    {
                        "op": "workflows.run",
                        "params": {
                            "workflow_id": "",
                            "bindings": '{"Surface":{"$id":1},',
                        },
                    },
                    {"op": "surfaces.area", "params": {"surface_id": {"$id": 0}}},
                    {
                        "op": "geology.export",
                        "params": {
                            "dataset": "geo-0123456789abcdef",
                            "well_tolerance_m": 0.01,
                            "restore_prefix": True,
                        },
                    },
                ],
            }
            a.btn("我的草稿").click()
            a.paste(doc)
            expect(a.notice).to_contain_text("尚未通过校验")
            a.save(doc["name"])
            expect(a.notice).to_contain_text("JSON 未完成")
            a.reload()
            a.btn("我的草稿").click()
            assert a.json(doc["name"]) == doc
            a.action(doc["name"], "打开")
            a.root.locator(".pt-step").nth(2).click()
            expect(a.root.locator(".pt-inspector textarea")).to_have_value(
                doc["steps"][2]["params"]["bindings"]
            )
            a.btn("我的草稿").click()
            a.btn("导出当前步骤").click()
            assert json.loads(a.entry.input_value()) == doc
            a.upload(doc)
            expect(a.name).to_have_value(doc["name"])
            expect(a.root.locator(".pt-step").nth(3)).to_contain_text("请重新绑定")

            # Old Chromium without Web Locks must still merge a stale list.
            b.page.evaluate("""() => {
                Object.defineProperty(navigator,"locks",{value:undefined});
                window.pauseDrafts=true;
            }""")
            a.save("LOCKED")
            b.btn("工作台").click()
            b.save("FALLBACK")
            a.btn("我的草稿").click()
            expect(a.item("LOCKED")).to_have_count(1)
            expect(a.item("FALLBACK")).to_have_count(1)

            # Only synthetic storage inside this private test context is touched.
            key = b.page.evaluate(
                """() => Object.keys(localStorage).find(k=>
              k.startsWith("petrel.studio.v1.") && localStorage[k].includes('"FALLBACK"'))"""
            )
            assert key
            broken = {"name": "旧格式", "steps": [invalid[0]]}
            b.page.evaluate(
                """([k,d])=>localStorage.setItem(k,
              JSON.stringify([d,...JSON.parse(localStorage[k])]))""",
                [key, broken],
            )
            expect(a.root.get_by_text("1 份异常草稿", exact=False)).to_be_visible()
            a.root.locator(".pt-catalog details summary").filter(
                has_text="异常草稿"
            ).click()
            a.btn("查看原文").click()
            assert json.loads(a.entry.input_value()) == broken
            a.action("LOCKED", "删除")
            expect(a.item("LOCKED")).to_have_count(0)
            assert broken in b.page.evaluate("k=>JSON.parse(localStorage[k])", key)
            if output:
                a.root.screenshot(path=output / "drafts.png")
            b.page.evaluate('k=>localStorage.setItem(k,"{")', key)
            expect(
                a.root.get_by_text("浏览器草稿列表格式异常", exact=False)
            ).to_be_visible()
            a.btn("工作台").click()
            a.btn("保存").click()
            expect(a.notice).to_contain_text("草稿列表格式异常")
            assert b.page.evaluate("k=>localStorage[k]", key) == "{"
            assert not errors, errors
            if installed:
                assert all(hits.values())
                print("Deployed bundle", hashlib.sha256(asset).hexdigest(), hits)
            if output:
                with (output / "verified.json").open("x", encoding="utf-8") as f:
                    json.dump(
                        {
                            "mode": "installed"
                            if installed
                            else "offline"
                            if offline
                            else "in-memory",
                            "reads": hits,
                            "errors": errors,
                            "tabs": 2,
                            "asset": hashlib.sha256(asset).hexdigest()
                            if installed
                            else None,
                        },
                        f,
                        indent=2,
                    )
        finally:
            context.close()
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--offline", action="store_true")
    modes.add_argument("--installed", action="store_true")
    args = parser.parse_args()
    run(args.output, args.offline, args.installed)
    print(
        "PASS draft isolation, stale edits, no-lock fallback, malformed imports, native metadata, breakpoints and reloading. No Petrel calls."
    )
