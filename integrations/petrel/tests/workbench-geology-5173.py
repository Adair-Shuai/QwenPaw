"""Build from the actual 5173 geology assistant, then debug as two ranges.

Requires a checked AI 21-step reference, a 27-step variant and an exported
local reference batch. --run-local creates one local nine-stage batch. The
test never targets a Petrel process, writes to a project, or updates the library.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import runpy
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
shared = runpy.run_path(str(HERE / "workbench-build-5173.py"))
PROMPT = "请从井头开始完整建模并导出，按推荐的深度面区间建立 64×72×8 网格，考虑断层和边界，按井样本赋值。在质检和导出前各设断点。第 9 步 Ocean 井轨迹导出按 1 厘米偏差加密。"
PREFIX = shared["PREFIX"]
matching = shared["matching"]
EXPECTED_FILES = (
    {s.split(".")[1] + ".json" for s in shared["LOCAL"]}
    | {s.split(".")[1] + ".npz" for s in shared["LOCAL"][:7]}
    | {
        "ocean.tsv",
        "ocean_wells.tsv",
        "ocean_grid.tsv",
        "model.grdecl",
        "properties.csv",
        "ties.csv",
    }
)


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def check_run(directory):
    root = directory.resolve(strict=True)
    doc = read(root / "run.json")
    assert set(doc["hashes"]) == EXPECTED_FILES and doc["stage"] == "export"
    for name, value in doc["hashes"].items():
        file = root / name
        assert file.resolve(strict=True) == file and file.is_file()
        assert hashlib.sha256(file.read_bytes()).hexdigest() == value, name
    return doc


class GeologicalAssistant(shared["Builder"]):
    def __init__(self, opts):
        opts.ai = False
        super().__init__(opts)
        self.extended = read(opts.extended)
        assert len(self.extended["steps"]) == 27
        assert matching(self.extended["steps"][:9], self.test["steps"][:9])
        self.reference = opts.reference.resolve(strict=True)
        self.base = check_run(self.reference)
        assert (
            self.base["dataset"] == self.source
            and self.base["run_id"] == self.reference.name
        )

    def guard(self, route):
        req = route.request
        u = urlsplit(req.url)
        if u.scheme + "://" + u.netloc == shared["ORIGIN"] and u.path.startswith(
            PREFIX
        ):
            key = u.path.removeprefix(PREFIX)
            if req.headers.get("x-agent-id") != "petrel":
                self.errors.append("wrong agent on " + key)
                return route.abort()
            if req.method == "GET" and key in {
                "model/history",
                "model/preview",
                "model/report",
            }:
                self.calls[key] += 1
                return route.continue_()
            if req.method == "POST" and key == "model/plan":
                data = req.post_data_json
                if (
                    data == {"mode": "ai", "dataset": self.source, "prompt": PROMPT}
                    and not self.calls[key]
                ):
                    self.calls[key] += 1
                    return route.continue_()
        return super().guard(route)

    def compose(self):
        self.button("地质建模").click()
        self.field("本机建模资料").select_option(self.source)
        self.button("建模与井分层交接").click()
        expect(self.field("地质建模指令")).to_have_value(PROMPT)
        with self.page.expect_response(
            "**/api/petrel/model/plan", timeout=300000
        ) as handle:
            self.button("AI 生成建模草稿").click()
        plan = handle.value.json()
        assert plan.get("ok") and plan["mode"] == "ai" and plan["executed"] is False, (
            plan.get("error", {}).get("code")
        )
        assert matching(plan["steps"], self.test["steps"][:9]) and plan[
            "breakpoints"
        ] == [8, 9]
        assert 1 <= plan["attempts"] <= 3 and plan["model"]
        self.checks["draft"] = {
            k: plan[k] for k in ("mode", "executed", "attempts", "model", "breakpoints")
        }
        expect(self.field("载入内容")).to_have_value("local")
        self.field("载入内容").select_option("all_faults")
        expect(self.button("载入工作台 · 27 步")).to_be_enabled()
        self.root.locator(".pg-proposal").screenshot(path=self.out / "proposal.png")
        self.button("载入工作台 · 27 步").click()
        expect(self.list).to_have_count(27)
        self.verify()
        combined = self.exported()
        assert matching(combined["steps"], self.extended["steps"])
        assert (
            combined["breakpoints"]
            == self.extended["breakpoints"]
            == [8, 9, 10, 11, 14, 17, 20, 23, 26]
        )
        self.snap("combined")
        self.checks["combined"] = {
            "steps": shared["digest"](combined["steps"]),
            "breakpoints": combined["breakpoints"],
        }
        self.button("撤回追加").click()
        expect(self.list).to_have_count(9)
        local = self.save("AI 编排 · 九步区间调试")
        assert local["breakpoints"] == [8, 9] and matching(
            local["steps"], plan["steps"]
        )
        self.reopen(local)
        self.verify()
        self.field("结束步骤").select_option("6")
        self.checks["local"] = shared["digest"](local["steps"])
        print("Validated AI draft, six groups, restored local nine steps", flush=True)

    def ranges(self):
        state = self.root.locator(".pd-state")
        progress = self.root.locator("progress")
        self.permit = list(range(1, 7))
        self.button("运行区间").click()
        expect(progress).to_have_attribute("value", "6", timeout=300000)
        expect(state).to_contain_text("本次执行结束")
        assert self.executed == list(range(1, 7)) and not self.permit
        self.field("结束步骤").select_option("9")
        self.field("起始步骤").select_option("7")
        self.snap("range")
        self.permit = [7]
        self.button("运行区间").click()
        expect(state).to_contain_text("第 8 步前", timeout=120000)
        assert self.executed == list(range(1, 8)) and not self.permit
        self.snap("pause-8")
        self.permit = [8]
        with self.page.expect_response("**/api/petrel/debug", timeout=90000) as handle:
            self.button("单步").click()
        qc = handle.value.json()["steps"][0]["result"]
        assert (
            qc["passed"] and qc["active_cells"] == 23964 and qc["inverted_cells"] == 0
        )
        expect(state).to_contain_text("第 9 步前", timeout=40000)
        self.snap("pause-9")
        self.permit = [9]
        with self.page.expect_response("**/api/petrel/debug", timeout=90000) as handle:
            self.button("继续").click()
        reply = handle.value.json()
        expect(progress).to_have_attribute("value", "9", timeout=60000)
        expect(state).to_contain_text("本次执行结束")
        assert self.executed == list(range(1, 10)) and not self.permit
        assert reply["completed"] == self.executed and reply["ok"]
        result = reply["steps"][0]["result"]
        rid = result["run_id"]
        assert (
            re.fullmatch("[0-9a-f]{16}", rid)
            and rid == qc["run_id"] != self.base["run_id"]
        )
        new = self.reference.parent / rid
        assert Path(result["directory"]).resolve(strict=True) == new
        proof = check_run(new)
        assert proof["run_id"] == rid and proof["dataset"] == self.source
        assert matching(proof["params"], self.base["params"])
        assert matching(proof["hashes"], self.base["hashes"])
        assert matching(check_run(self.reference), self.base)
        self.snap("done")
        self.checks["batch"] = {
            "id": rid,
            "reference": self.base["run_id"],
            "executed": self.executed,
            "active": qc["active_cells"],
            "inverted": qc["inverted_cells"],
            "hashes": proof["hashes"],
            "ranges": [[1, 6], [7, 9]],
            "stopped": [8, 9],
        }

    def run(self, browser):
        self.start(browser)
        try:
            self.compose()
            if self.local:
                self.ranges()
            self.button("我的草稿").click()
            self.history.locator("summary").click()
            expect(self.history).to_contain_text("AI 草稿 · 已通过")
            if self.local:
                expect(self.history).to_contain_text("本地计算 · 已通过")
            assert not self.errors and not self.dialogs and not self.calls["execute"]
            assert (
                self.calls["debug"] == (9 if self.local else 0)
                and self.calls["model/plan"] == 1
            )
            with (self.out / "verified.json").open("x", encoding="utf-8") as out:
                json.dump(
                    {
                        "browser": "Chromium " + browser.version,
                        "url": shared["ORIGIN"] + "/petrel",
                        "checks": self.checks,
                        "requests": self.calls,
                        "errors": self.errors,
                    },
                    out,
                    indent=2,
                    ensure_ascii=False,
                )
            print("AI workflow passed", self.calls)
        except Exception:
            print("AI workflow failed", self.calls, self.errors, self.executed)
            if self.root.count():
                self.snap("failed")
            raise
        finally:
            self.ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("output", "document", "extended", "reference"):
        parser.add_argument("--" + key, required=True, type=Path)
    parser.add_argument("--run-local", action="store_true")
    with sync_playwright() as pw:
        engine = pw.chromium.launch()
        try:
            GeologicalAssistant(parser.parse_args()).run(engine)
        finally:
            engine.close()
