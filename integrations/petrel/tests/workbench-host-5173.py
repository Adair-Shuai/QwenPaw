"""Exercise only the six inventory reads via the installed workbench debugger.

Requires a disposable unnamed, unmodified Petrel instance specified by PID.
Disable service workers, reject other instances, all writes and unexpected calls.
Only store assertions and counts, never project tokens, raw replies or objects.
"""

from __future__ import annotations

import argparse
import json
import re
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from acceptance_target import clean_session, select_instance
from playwright.sync_api import expect, sync_playwright

common = runpy.run_path(str(Path(__file__).with_name("workbench-build-5173.py")))
ORIGIN, PREFIX = common["ORIGIN"], common["PREFIX"]
OPS = (
    "project.info",
    "wells.list",
    "grids.list",
    "surfaces.list",
    "cases.list",
    "workflows.list",
)


def inventory(bad):
    return [
        {
            "op": op,
            "params": {}
            if i == 1
            else {"offset": 0, "limit": 0 if bad and i == 4 else 50},
        }
        for i, op in enumerate(OPS, 1)
    ]


class Host(common["Builder"]):
    def __init__(self, opts):
        super().__init__(opts)
        self.pid = opts.live_pid
        self.token = None
        self.bad = True
        self.events = []
        self.segments = []

    def guard(self, route):
        req = route.request
        url = urlsplit(req.url)
        key = url.path.removeprefix(PREFIX)
        self.calls[key] += 1
        trusted = url.scheme + "://" + url.netloc == ORIGIN and url.path.startswith(
            PREFIX
        )
        selected = req.headers.get("x-petrel-pid") == str(self.pid)
        if trusted and req.method == "GET":
            if key in {"schema", "instances", "library"}:
                return route.continue_()
            if key == "connection" and selected:
                return route.continue_()
        if trusted and req.method == "POST" and key in {"plan", "debug"}:
            data = req.post_data_json
            steps_ok = common["matching"](data.get("steps"), inventory(self.bad))
            if key == "plan" and steps_ok:
                return route.continue_()
            if (
                key == "debug"
                and self.permit
                and steps_ok
                and selected
                and self.token
                and data.get("project") == self.token
                and data.get("read_only") is True
                and data.get("repeat") is False
                and (data.get("index"), data.get("end")) == self.permit[0]
            ):
                self.permit.pop(0)
                return route.continue_()
            self.errors.append(
                [key, steps_ok, selected, data.get("index"), data.get("end")]
            )
        self.errors.append("Rejected " + req.method + " " + key)
        return route.abort()

    def receive(self, res):
        if urlsplit(res.url).path != PREFIX + "debug":
            return
        req = res.request.post_data_json
        i = req["index"]
        event = {"index": i, "end": req["end"]}
        body = res.json()
        rows = body.get("steps", [])
        if body["ok"]:
            assert res.ok and body["executed"] is True and len(rows) == 1
            row = rows[0]
            assert row["ok"] is True and row["index"] == i and row["op"] == OPS[i - 1]
            assert isinstance(row["result"], dict) and i in body["completed"]
            event.update(op=row["op"], completed=body["completed"])
            self.executed.append(i)
        else:
            assert body["executed"] is False and not rows
            assert body["error"]["index"] == 4 and i == 3 and self.bad
            event.update(blocked=4, code=body["error"]["code"], executed=False)
        self.events.append(event)

    def pin(self):
        data = clean_session(self.page, self.pid)
        if self.token is None:
            self.token = data["project"]
            self.version = data["bridge"]["version"]
        assert (
            self.token == data["project"] and self.version == data["bridge"]["version"]
        )

    def act(self, label, start, end, status, *, blocked=False):
        self.pin()
        ids = list(range(start, end + 1))
        prev = len(self.events)
        self.permit = [(i, end) for i in (ids[:1] if blocked else ids)]
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + "debug", timeout=55000
        ):
            self.button(label).click()
        expect(self.root.locator(".pd-state")).to_contain_text(status, timeout=55000)
        assert not self.errors and not self.permit, (self.errors, self.permit)
        new = self.events[prev:]
        assert [e["index"] for e in new] == (ids[:1] if blocked else ids)
        assert all(("blocked" in e) == blocked for e in new)
        self.segments.append(
            {"action": label, "receipts": [] if blocked else ids, "status": status}
        )
        self.pin()

    def run(self, browser):
        self.start(browser)
        try:
            self.pin()
            self.page.on("response", self.receive)
            select_instance(self.root, self.pid)
            self.new()
            for op in OPS:
                self.add(op)
            self.bp(3)
            self.bp(6)
            self.choose(4)
            self.field("每页数量").fill("0")
            doc = self.save("空白工程只读调试")
            assert doc["steps"] == inventory(True) and doc["breakpoints"] == [3, 6]
            self.reopen(doc)
            select_instance(self.root, self.pid)
            self.verify(error=4)
            self.act("按断点运行", 1, 2, "第 3 步前")
            self.snap("pause-3")
            self.act("继续", 3, 5, "预检暂停 · 第 3 步前", blocked=True)
            expect(self.card(4)).to_have_class(re.compile(r"\bselected\b"))
            expect(self.field("每页数量")).to_have_value("0")
            self.snap("blocked-4")
            self.field("每页数量").fill("50")
            self.bad = False
            self.verify()
            self.act("单步", 3, 3, "第 4 步前")
            self.act("继续", 4, 5, "第 6 步前")
            self.snap("pause-6")
            self.choose(6)
            self.act("仅运行当前", 6, 6, "本次执行结束")
            expect(self.root.locator(".pt-debug progress")).to_have_attribute(
                "value", "6"
            )
            assert self.executed == list(range(1, 7))
            self.snap("done")
            self.field("起始步骤").select_option("2")
            self.field("结束步骤").select_option("4")
            self.act("运行区间", 2, 2, "第 3 步前")
            self.act("继续", 3, 4, "本次执行结束")
            assert self.executed == [1, 2, 3, 4, 5, 6, 2, 3, 4]
            expect(self.root.locator(".pt-debug progress")).to_have_attribute(
                "value", "4"
            )
            self.snap("range-2-4")
            self.pin()
            assert not self.errors and not self.dialogs and self.calls["execute"] == 0
            assert self.calls["debug"] == len(self.events) == 10
            record = {
                "browser": "Chromium " + browser.version,
                "url": ORIGIN + "/petrel",
                "bridge": self.version,
                "unnamed_clean_same_session": True,
                "breakpoints": doc["breakpoints"],
                "actions": self.segments,
                "events": self.events,
                "requests": self.calls,
                "errors": self.errors,
            }
            with (self.out / "verified.json").open("x", encoding="utf-8") as f:
                json.dump(record, f, ensure_ascii=False, indent=2)
            print("PASS pinned clean desktop, no writes", self.executed, self.calls)
        except Exception:
            print("Failed", self.calls, self.errors, self.events)
            if self.root.count():
                self.snap("failed")
            raise
        finally:
            self.ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live-pid", type=int, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.set_defaults(ai=False, run_local=False, document=None)
    with sync_playwright() as play:
        engine = play.chromium.launch()
        try:
            Host(parser.parse_args()).run(engine)
        finally:
            engine.close()
