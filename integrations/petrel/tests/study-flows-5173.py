"""Reopen private study flows in isolated Chromium sessions on the live 5173 UI.

Loads the supplied study, not an arbitrary plugin or an existing browser profile.
Only schema and dataset metadata, instance discovery, library reads and plan
validation may reach the Petrel API. Execution, AI and writes are blocked.
Browser drafts live only in the disposable first context. The second context
checks that the already-existing library works independently of those drafts.
"""

import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

URL = "http://127.0.0.1:5173/petrel"
PREFIX = "/api/petrel/"
EXTRA = {"Petrel交接流程/full-manual.json", "检查/5173-1.6.4/区间复用/workflow.json"}


def compare(a, b, location):
    # JS serializes 1.0 as 1, but neither value can be substituted for True.
    if type(a) in (int, float) and type(b) in (int, float) and a == b:
        return
    if type(a) != type(b):
        raise AssertionError("Type changed " + location)
    if isinstance(a, dict):
        if a.keys() != b.keys():
            raise AssertionError("Keys changed " + location)
        for k, v in a.items():
            compare(v, b[k], location + "/" + k)
    elif isinstance(a, list):
        if len(a) != len(b):
            raise AssertionError("Length changed " + location)
        for k, v in enumerate(a):
            compare(v, b[k], location + "/" + str(k))
    elif a != b:
        raise AssertionError("Value changed " + location)


def normalized(doc):
    return {"workflowSteps": {}, "breakpoints": [], **doc}


def private_doc(fp, root):
    if not fp.resolve(strict=True).is_relative_to(root):
        raise ValueError("Flow must be in the supplied study folder")
    data = fp.read_bytes()
    spec = normalized(json.loads(data.decode("utf-8-sig")))
    if set(spec) != {"name", "steps", "workflowSteps", "breakpoints"} or not all(
        item["op"].startswith("geology.") and "project" not in item["params"]
        for item in spec["steps"]
    ):
        raise ValueError("Expected a study definition only")
    return {
        "path": fp.relative_to(root).as_posix(),
        "sha256": hashlib.sha256(data).hexdigest(),
        "doc": spec,
    }


def canonical_hash(doc):
    def number(v):
        if isinstance(v, dict):
            return {k: number(value) for k, value in v.items()}
        if isinstance(v, list):
            return [number(entry) for entry in v]
        if isinstance(v, float) and v.is_integer():
            return int(v)
        return v

    v = json.dumps(
        number(normalized(doc)),
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    )
    return hashlib.sha256(v.encode("utf-8")).hexdigest()


class Exercise:
    def __init__(self, folder, output):
        self.folder = folder.resolve(strict=True)
        self.output = output.resolve()
        if self.output.is_relative_to(self.folder):
            raise ValueError("Use a new output folder outside the study")
        files = (
            sorted((self.folder / "流程").glob("*.json"))
            + sorted(
                p
                for p in (self.folder / "Petrel交接流程").rglob("*.json")
                if not p.name.startswith("library")
            )
            + [self.folder / "检查/5173-1.6.4/区间复用/workflow.json"]
        )
        self.rows = [private_doc(p, self.folder) for p in files]
        if (
            len(self.rows) != 22
            or len({entry["doc"]["name"] for entry in self.rows}) != 22
        ):
            raise ValueError("Expected the 22 different workflows in the study")
        self.errors = []
        self.calls = Counter()
        self.output.mkdir(parents=True, exist_ok=False)

    def guard(self, route):
        req = route.request
        url = urlsplit(req.url)
        op = url.path.removeprefix(PREFIX)
        self.calls[op] += 1
        trusted = (url.scheme, url.netloc) == (
            "http",
            "127.0.0.1:5173",
        ) and url.path.startswith(PREFIX)
        if trusted and (
            (
                req.method == "GET"
                and op in {"schema", "instances", "datasets", "library"}
            )
            or (req.method == "POST" and op == "plan")
        ):
            return route.continue_()
        if trusted and req.method == "GET" and op == "connection":
            return route.fulfill(
                json={
                    "ok": False,
                    "error": {"code": "BRIDGE_OFFLINE", "message": "仅检查流程定义。"},
                }
            )
        self.errors.append("blocked " + req.method + " " + op)
        return route.abort()

    def start(self, browser):
        context = browser.new_context(
            viewport={"width": 1490, "height": 1060},
            locale="zh-CN",
            service_workers="block",
        )
        context.route("**/api/petrel/**", self.guard)
        self.page = context.new_page()
        self.page.set_default_timeout(17000)
        self.page.on("dialog", self.block_dialog)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)[:130]))
        self.panel = self.page.locator(".pt-root")
        self.page.goto(URL, wait_until="domcontentloaded")
        self.open_shelf()
        expect(self.panel.locator(".pt-saved")).to_have_count(0)
        return context

    def block_dialog(self, d):
        self.errors.append("unexpected dialog " + d.type)
        d.dismiss()

    def button(self, label):
        return self.panel.get_by_role("button", name=label, exact=True)

    def open_shelf(self):
        expect(self.panel.locator(".pt-builder")).to_be_visible(timeout=60000)
        self.button("我的草稿").click()
        expect(self.panel.locator(".pl-record").first).to_be_visible(timeout=30000)

    def check_open(self, entry, mode):
        spec = entry["doc"]
        expect(self.panel.locator(".pt-step")).to_have_count(len(spec["steps"]))
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + "plan"
        ) as receipt:
            self.button("校验流程").click()
        reply = receipt.value
        if not reply.ok or reply.json().get("ok") is not True:
            raise AssertionError("Validation rejected " + entry["path"])
        compare(reply.request.post_data_json, {"steps": spec["steps"]}, "plan")
        expect(self.panel.locator(".pt-result")).to_contain_text("参数校验通过")
        if mode == "file":
            if entry["path"] in {
                "Petrel交接流程/full-manual.json",
                "Petrel交接流程/六组/full.json",
            }:
                self.panel.screenshot(
                    path=self.output
                    / ("manual-21.png" if len(spec["steps"]) == 21 else "ai-27.png")
                )
            self.button("保存").click()
            expect(self.panel.locator(".pt-notice")).to_contain_text("已保存到此浏览器")
        self.button("我的草稿").click()
        self.button("导出当前步骤").click()
        exported = normalized(json.loads(self.panel.locator("textarea").input_value()))
        compare(spec, exported, mode + " export")
        entry[mode] = canonical_hash(exported)
        if self.errors:
            raise AssertionError(self.errors)

    def run(self, browser):
        first = self.start(browser)
        for entry in self.rows:
            self.panel.locator("input[type=file]").set_input_files(
                self.folder / entry["path"]
            )
            self.check_open(entry, "file")
        self.page.reload(wait_until="domcontentloaded")
        self.open_shelf()
        saved = self.panel.locator(".pt-saved")
        expect(saved).to_have_count(len(self.rows))
        names = saved.locator("b").all_text_contents()
        for entry in self.rows:
            row = saved.nth(names.index(entry["doc"]["name"]))
            row.get_by_role("button", name="打开", exact=True).click()
            self.check_open(entry, "reloaded")
        first.close()
        second = self.start(browser)
        for entry in self.rows:
            if entry["path"] in EXTRA:
                continue
            marker = self.page.get_by_text(entry["doc"]["name"], exact=True)
            record = self.panel.locator(".pl-record").filter(has=marker)
            expect(record).to_have_count(1)
            record.get_by_role("button", name="载入工作台", exact=True).click()
            self.check_open(entry, "library")
        second.close()
        if self.errors or self.calls["plan"] != 64:
            raise AssertionError((self.calls, self.errors))
        for entry in self.rows:
            doc = entry.pop("doc")
            entry.update(
                name=doc["name"],
                steps=len(doc["steps"]),
                breakpoints=doc["breakpoints"],
            )
        report = {
            "url": URL,
            "browser": "Chromium " + browser.version,
            "contexts": 2,
            "requests": self.calls,
            "errors": self.errors,
            "inputs": self.rows,
            "expected_digests": "Canonical JSON exported from UI. Sort keys, preserve booleans, express integral numbers as integers, include workflowSteps and breakpoints.",
        }
        with (self.output / "verified.json").open("x", encoding="utf-8") as f:
            json.dump(report, f, ensure_ascii=False, indent=2)
        print(
            "22 file imports, 22 drafts after reload and 20 library templates validated. Requests:",
            self.calls,
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--folder", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    suite = Exercise(args.folder, args.output)
    with sync_playwright() as play:
        browser = play.chromium.launch()
        try:
            suite.run(browser)
        finally:
            browser.close()
