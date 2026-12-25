"""Build and repair workflows in a disposable Chromium profile on live 5173.

No access to open Petrel projects, registered library changes or real host actions.
By default only the live schema, library, plan, preview and data listing are used.
Pass --document with a previously reviewed 21-node handoff to additionally
build that model from individual components. With --run-local it will run the
nine local stages in a new batch but will never execute any handoff nodes.
Only --ai submits a fixed generic instruction to the current agent.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ORIGIN = "http://127.0.0.1:5173"
PREFIX = "/api/petrel/"
LOCAL = tuple(
    "geology." + s
    for s in (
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
)
PROMPT = (
    "只生成两个步骤。第一步创建名为 Builder_Check 的规则面，起点 X=0、Y=0、"
    "Z=-1000，I 向 11 个节点、J 向 9 个节点，间距 5 和 10，两向标高增量为 0。"
    "第二步引用第 1 步的面，计算投影面积，in_3d=false。不要执行。"
)


def digest(doc):
    return hashlib.sha256(
        json.dumps(
            doc, sort_keys=True, ensure_ascii=False, separators=(",", ":")
        ).encode()
    ).hexdigest()


def normalized(doc):
    return {"workflowSteps": {}, "breakpoints": [], **doc}


def button(scope, label):
    return scope.get_by_role("button", name=label, exact=True)


def matching(a, b):
    if isinstance(b, dict):
        return (
            type(a) is dict
            and a.keys() == b.keys()
            and all(matching(a[k], b[k]) for k in b)
        )
    if isinstance(b, list):
        return (
            type(a) is list
            and len(a) == len(b)
            and all(matching(x, y) for x, y in zip(a, b))
        )
    if type(b) in (int, float):
        return type(a) in (int, float) and math.isfinite(a) and a == b
    return type(a) is type(b) and a == b


class Builder:
    def __init__(self, opts):
        self.out = opts.output.resolve()
        self.out.mkdir(parents=True, exist_ok=False)
        self.calls, self.errors, self.checks, self.dialogs = Counter(), [], {}, []
        self.ai = opts.ai
        self.local = opts.run_local
        self.permit = []
        self.executed = []
        self.test = None
        if opts.document:
            doc = normalized(json.loads(opts.document.read_text("utf-8-sig")))
            self.test = doc
            self.source = doc["steps"][0]["params"]["dataset"]
            if not (
                re.fullmatch(r"geo-[a-f0-9]{16}", self.source)
                and len(doc["steps"]) == 21
                and doc["breakpoints"] == [8, 9, 10, 11, 14, 17, 20]
                and tuple(s["op"] for s in doc["steps"][:9]) == LOCAL
                and all(
                    s["op"].startswith("geology.")
                    and s["params"]["dataset"] == self.source
                    and not s["params"].get("checkpoint")
                    and "project" not in s["params"]
                    for s in doc["steps"]
                )
            ):
                raise ValueError("Expected a checked 21-step template for this study")
        elif self.local:
            raise ValueError("--run-local requires --document")

    def guard(self, route):
        req = route.request
        url = urlsplit(req.url)
        key = url.path.removeprefix(PREFIX)
        self.calls[key] += 1
        trusted = url.scheme + "://" + url.netloc == ORIGIN and url.path.startswith(
            PREFIX
        )
        if trusted and req.headers.get("x-agent-id") != "petrel":
            self.errors.append("wrong agent on " + key)
            return route.abort()
        if trusted and req.method == "GET":
            if key == "instances":
                return route.fulfill(json=dict(ok=True, pids=[], pinned=None))
            if key in {"schema", "datasets", "library"}:
                return route.continue_()
            if key == "connection":
                return route.fulfill(
                    json={
                        "ok": False,
                        "error": {
                            "code": "BRIDGE_OFFLINE",
                            "message": "独立工作台搭建测试。",
                        },
                    }
                )
        if trusted and req.method == "POST":
            data = req.post_data_json
            if key in {"plan", "preview"}:
                return route.continue_()
            if (
                key == "draft"
                and self.ai
                and data == {"prompt": PROMPT}
                and self.calls[key] == 1
            ):
                return route.continue_()
            if key == "debug" and self.local and self.permit:
                i = self.permit[0]
                steps = data.get("steps")
                if (
                    data.get("read_only") is True
                    and data.get("project") == ""
                    and data.get("repeat") is False
                    and data.get("index") == i
                    and i <= data.get("end", 0) <= 9
                    and not req.headers.get("x-petrel-pid")
                    and matching(steps, self.test["steps"][:9])
                ):
                    self.permit.pop(0)
                    self.executed.append(i)
                    return route.continue_()
        self.errors.append("unexpected request " + req.method + " " + key)
        return route.abort()

    def dialog(self, d):
        if (
            self.dialogs
            and self.dialogs[0][0] == d.type
            and d.message.startswith(self.dialogs[0][1])
        ):
            _, _, reply = self.dialogs.pop(0)
            if reply is False:
                return d.dismiss()
            return d.accept(reply if type(reply) is str else None)
        self.errors.append("unexpected " + d.type)
        d.dismiss()

    def capture_asset(self, route):
        req = route.request
        url = urlsplit(req.url)
        assert url.scheme + "://" + url.netloc == ORIGIN
        assert req.method == "GET"
        response = route.fetch()
        assert response.ok
        digest = hashlib.sha256(response.body()).hexdigest()
        assert self.checks.setdefault("workbench_sha256", digest) == digest
        return route.fulfill(response=response)

    def start(self, browser):
        self.ctx = browser.new_context(
            viewport={"width": 1480, "height": 990},
            locale="zh-CN",
            service_workers="block",
            accept_downloads=True,
        )
        # Pin the Petrel expert before the live host starts. Never use another
        # expert's workspace when reopening the checked local dataset.
        self.ctx.add_init_script("""
          localStorage.setItem('qwenpaw-last-used-agent','petrel');
          sessionStorage.setItem('qwenpaw-agent-storage', JSON.stringify({state:{selectedAgent:'petrel'},version:0}));
        """)
        self.ctx.route("**/api/petrel/**", self.guard)
        self.ctx.route(
            "**/api/frontend_plugin/petrel/files/ui/dist/index.js*",
            self.capture_asset,
        )
        self.page = self.ctx.new_page()
        self.page.set_default_timeout(12000)
        self.page.on("dialog", self.dialog)
        self.page.on("pageerror", lambda e: self.errors.append(type(e).__name__))
        self.root = self.page.locator(".pt-root")
        self.list = self.root.locator(".pt-step")
        self.notice = self.root.locator(".pt-notice")
        self.main = self.root.locator(".pt-builder")
        self.result = self.root.locator(".pt-result")
        self.inspector = self.root.locator(".pt-inspector")
        self.history = self.root.locator(".px-history")
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + "schema", timeout=60000
        ) as response:
            self.page.goto(ORIGIN + "/petrel", wait_until="domcontentloaded")
        self.schema = response.value.json()
        expect(self.main).to_be_visible(timeout=60000)
        expect(self.button("检测连接")).to_be_enabled()
        assert len(self.schema["operations"]) == 40
        return self

    def button(self, label):
        return button(self.root, label)

    def field(self, label):
        return self.root.get_by_label(label, exact=True)

    def snap(self, name):
        self.root.screenshot(path=self.out / (name + ".png"))

    def card(self, n):
        return self.list.nth(n - 1)

    def choose(self, n):
        self.card(n).locator(".pt-step-title").click()

    def new(self, dirty=False):
        if dirty:
            self.dialogs.append(("confirm", "确定新建", True))
        self.button("新建").click()
        expect(self.list).to_have_count(0)
        assert not self.dialogs and not self.errors

    def add(self, op):
        before = self.list.count()
        self.root.locator('.pt-add[title="' + op + '"]').click()
        expect(self.list).to_have_count(before + 1)
        expect(self.list.last).to_have_class(re.compile(r"\bselected\b"))

    def bp(self, n):
        self.card(n).locator(".pt-step-title").press("F9")
        expect(self.card(n).locator(".pt-breakpoint")).to_have_attribute(
            "aria-pressed", "true"
        )

    def exported(self):
        self.button("我的草稿").click()
        self.button("导出当前步骤").click()
        out = normalized(
            json.loads(self.root.locator(".pt-catalog>textarea").input_value())
        )
        self.button("工作台").click()
        return out

    def verify(self, mode="plan", error=None):
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + mode
        ) as r:
            self.button({"plan": "校验流程", "preview": "离线试算"}[mode]).click()
        response = r.value
        reply = response.json()
        if error:
            assert reply["ok"] is False and reply["error"]["index"] == error, (
                mode,
                error,
                reply.get("error"),
            )
            expect(self.result).to_contain_text(reply["error"]["code"])
            expect(self.card(error)).to_have_class(re.compile("invalid"))
        else:
            assert response.ok and reply["ok"] is True and reply["executed"] is False, (
                mode,
                reply.get("error"),
            )
            expect(self.result).to_contain_text(
                "离线试算完成" if mode == "preview" else "参数校验通过"
            )
        return reply

    def save(self, name):
        self.field("流程名称").fill(name)
        self.button("保存").click()
        expect(self.notice).to_contain_text("已保存到此浏览器")
        return self.exported()

    def reopen(self, before):
        self.page.reload(wait_until="domcontentloaded")
        expect(self.main).to_be_visible(timeout=60000)
        self.button("我的草稿").click()
        row = self.root.locator(".pt-saved").filter(
            has=self.page.get_by_text(before["name"], exact=True)
        )
        button(row, "打开").click()
        expect(self.list).to_have_count(len(before["steps"]))
        assert matching(self.exported(), before)

    def inventory(self):
        self.new()
        expect(self.button("保存")).to_be_enabled()
        self.button("保存").click()
        expect(self.notice).to_contain_text("至少添加")
        for op in self.schema["operations"]:
            self.add(op)
        self.root.locator('.pt-add[title="bridge.info"]').click()
        expect(self.notice).to_contain_text("最多 40")
        doc = self.exported()
        assert [s["op"] for s in doc["steps"]] == list(self.schema["operations"])
        self.snap("operations")
        self.checks["all_components_and_limit"] = len(doc["steps"])
        for n in range(40, 0, -1):
            self.button(f"删除第 {n} 步").click()
            expect(self.list).to_have_count(n - 1)
        expect(self.button("校验流程")).to_be_disabled()
        self.button("撤销").click()
        expect(self.list).to_have_count(1)
        self.new(True)

    def plane(self):
        fields = {
            "对象名称": "Builder_Private_35",
            "I 向节点数": 11,
            "J 向节点数": 9,
            "起点 X": 0,
            "起点 Y": 0,
            "起点标高 Z": -1000,
            "I 向间距": -5,
            "J 向间距": 10,
            "I 向标高增量": -2.5,
        }
        self.add("surfaces.plane")
        for label, value in fields.items():
            self.field(label).fill(str(value))
        self.add("surfaces.area")
        expect(self.field("构造面 ID")).to_have_value("1")
        self.field("面积类型").select_option("false")
        self.add("surfaces.area")
        expect(self.field("构造面 ID")).to_have_value("2")
        self.bp(3)
        bad = self.verify(error=1)
        assert "dx" in bad["error"]["errors"]
        self.button("定位第 1 步").click()
        self.snap("wrong-spacing")
        self.field("I 向间距").fill("5")
        self.verify()
        reply = self.verify("preview")
        results = [r["result"] for r in reply["steps"]]
        assert results[0]["sample_count"] == 99
        assert results[1]["area"] == 4000 and results[1]["source_step"] == 1
        assert (
            math.isclose(results[2]["area"], math.hypot(4000, 2000))
            and results[2]["source_step"] == 2
        )
        self.checks["chained_areas"] = [r["area"] for r in results[1:]]
        self.snap("area")
        before = self.save("交叉复核 · 同一面两种面积")
        self.reopen(before)
        self.verify("preview")
        button(self.card(2), "上移").click()
        assert self.verify(error=1)["error"]["code"] == "INVALID_REFERENCE"
        button(self.card(1), "下移").click()
        assert matching(before, self.exported())
        self.button("删除第 2 步").click()
        expect(self.card(2)).to_contain_text("请重新绑定")
        expect(self.card(2).locator(".pt-breakpoint")).to_have_attribute(
            "aria-pressed", "true"
        )
        self.snap("unbound")
        assert self.verify(error=2)["error"]["code"] == "INVALID_REFERENCE"
        self.field("构造面 ID").select_option("1")
        assert (
            self.verify("preview")["steps"][-1]["result"]["area"] == results[-1]["area"]
        )
        self.dialogs.append(("prompt", "请输入新的流程名称", "两步复用样例"))
        self.button("另存为").click()
        expect(self.notice).to_contain_text("已保存")
        self.reopen(self.exported())
        self.checks["model_repaired_and_reopened"] = True

    def native(self):
        self.add("workflows.run")
        self.field("原生工作流 ID").fill("Builder_Host_Check")
        bindings = self.field("工作流变量 · JSON")
        bindings.fill('{"Bound":{"$id":2}}')
        expect(self.card(3)).to_contain_text("引用第 2 步")
        self.button("原生步骤").click()
        self.add("GetSurfaceArea")
        self.field("面积类型").select_option("false")
        expect(self.card(4)).to_contain_text("引用第 2 步")
        for op in (
            "ConvertHorizonToSurface",
            "DefineObjectiveFunction",
            "DepthConvert3DGrid",
        ):
            self.add(op)
            expect(self.list.last.locator(".pt-step-title")).to_contain_text(op)
            expect(self.list.last).not_to_contain_text("查看步骤参数")
        self.button("校验流程").click()
        expect(self.result).to_contain_text("未完成")
        self.choose(5)
        self.field("层位 ID").fill("horizon:sample")
        self.field("模板面来源").select_option("1")
        self.field("填充断层").select_option("false")
        self.field("按三角形采样").select_option("true")
        for i in (6, 7):
            self.choose(i)
            self.field("原生工作流 ID").fill("BuilderWork" + str(i))
        self.bp(6)
        self.verify()
        spec = self.exported()
        assert spec["workflowSteps"] == {
            "6": "DefineObjectiveFunction",
            "7": "DepthConvert3DGrid",
        }
        self.snap("native")
        button(self.card(6), "下移").click()
        moved = self.exported()
        assert moved["workflowSteps"] == {
            "7": "DefineObjectiveFunction",
            "6": "DepthConvert3DGrid",
        }
        assert moved["breakpoints"] == [2, 7]
        self.button("删除第 2 步").click()
        expect(self.card(2)).to_contain_text("请重新绑定")
        expect(self.card(3)).to_contain_text("请重新绑定")
        expect(self.card(4)).to_contain_text("引用第 1 步")
        self.button("撤销").click()
        assert matching(moved, self.exported())
        self.choose(3)
        bindings.fill('{"Bound":{"$id":2}')
        self.button("删除第 1 步").click()
        expect(self.notice).to_contain_text("未删除第 1 步")
        expect(self.list).to_have_count(7)
        bindings.fill('{"Bound":{"$id":2}}')
        got = self.save("原生组件混合搭建")
        self.reopen(got)
        self.verify()
        assert matching(got["steps"], moved["steps"])
        self.checks["native_reference_repair"] = digest(got)
        self.button("我的草稿").click()
        damaged = json.loads(json.dumps(got))
        damaged["steps"][3]["params"]["parameters"]["UnknownOption"] = True
        self.root.locator(".pt-catalog>textarea").fill(
            json.dumps(damaged, ensure_ascii=False)
        )
        self.button("导入工作台").click()
        self.button("校验流程").click()
        expect(self.result).to_contain_text("UnknownOption")
        self.button("移除参数 UnknownOption").click()
        self.verify()
        assert matching(got, self.exported())
        self.button("我的草稿").click()
        malformed = (
            {"op": ["project.info"]},
            {"op": "surfaces.plane", "params": {"name": {"$id": 1}}},
        )
        for step in malformed:
            self.root.locator(".pt-catalog>textarea").fill(
                json.dumps({"steps": [step]})
            )
            self.dialogs.append(("confirm", "当前草稿尚未保存", True))
            self.button("导入工作台").click()
            expect(self.notice).to_contain_text("无法导入")
            if self.dialogs:
                self.dialogs.clear()
            self.button("工作台").click()
            assert matching(self.exported(), got)
            self.button("我的草稿").click()
        self.button("工作台").click()
        self.checks["malformed_rejected"] = len(malformed)
        self.new(True)
        if self.button("常用操作").is_visible():
            self.button("常用操作").click()

    def build_model(self):
        if not self.test:
            return
        self.add(LOCAL[0])
        self.button("从资料库选择").click()
        self.field("选择已登记资料").select_option(self.source)
        self.button("用于当前步骤").click()
        for key in LOCAL[1:]:
            self.add(key)
        self.bp(8)
        self.bp(9)
        self.choose(9)
        self.field("追加交接内容").select_option("all_tops")
        expect(self.button("追加 Petrel 交接")).to_be_disabled()
        self.snap("coarse")
        self.field("Ocean 井轨迹采样").select_option("adaptive")
        expect(self.field("最大三维偏差（米）")).to_have_value("0.01")
        self.choose(7)
        self.field("邻点数").fill("0")
        self.verify(error=7)
        self.field("邻点数").fill("8")
        self.verify()
        manual = self.save("从空白搭建 · 九步")
        assert matching(manual["steps"], self.test["steps"][:9]) and manual[
            "breakpoints"
        ] == [8, 9]
        self.reopen(manual)
        for kind, n in [
            ("all", 18),
            ("all_tops", 21),
            ("base_faults", 21),
            ("all_logs", 24),
            ("all_faults", 27),
        ]:
            self.field("追加交接内容").select_option(kind)
            self.button("追加 Petrel 交接").click()
            expect(self.list).to_have_count(n)
            self.verify()
            expanded = self.exported()
            assert matching(expanded["steps"][:9], manual["steps"])
            assert expanded["breakpoints"] == [8, 9, 10] + list(range(11, n, 3))
            if kind == "all_tops":
                assert matching(expanded, {**self.test, "name": manual["name"]})
            params = [s["params"] for s in expanded["steps"][9:]]
            assert all(
                p["dataset"] == self.source and not p.get("checkpoint") for p in params
            )
            assert all(
                [p.get("expect") for p in params[i : i + 3]]
                == ["ready", None, "verified"]
                for i in range(0, len(params), 3)
            )
            self.checks[kind] = {
                "count": n,
                "steps": digest(expanded["steps"]),
                "groups": [p["kind"] for p in params[::3]],
                "breakpoints": expanded["breakpoints"],
            }
            if kind in ("all_tops", "all_faults"):
                self.snap(f"manual-{n}")
            self.button("撤回追加").click()
            assert matching(self.exported(), manual)
        self.reopen(manual)
        self.verify()
        self.checks["blank_to_local"] = digest(manual)
        if self.local:
            self.execute_local()
        self.new()

    def execute_local(self):
        state = self.root.locator(".pd-state")
        assert matching(self.exported()["steps"], self.test["steps"][:9])
        self.permit = list(range(1, 8))
        self.button("按断点运行").click()
        expect(state).to_contain_text("第 8 步前", timeout=240000)
        assert self.executed == list(range(1, 8)) and not self.permit
        self.snap("before-8")
        self.permit = [8]
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + "debug", timeout=100000
        ) as qc:
            self.button("单步").click()
        expect(state).to_contain_text("第 9 步前", timeout=100000)
        stats = qc.value.json()["steps"][0]["result"]
        assert (
            stats["passed"]
            and stats["inverted_cells"] == 0
            and stats["active_cells"] == 23964
        )
        self.permit = [9]
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + "debug", timeout=100000
        ) as out:
            self.button("仅运行当前").click()
        expect(self.root.locator("progress")).to_have_attribute(
            "value", "9", timeout=100000
        )
        result = out.value.json()["steps"][0]["result"]
        assert result["stage"] == "export" and result["run_id"] == stats["run_id"]
        assert self.executed == list(range(1, 10)) and not self.permit
        self.checks["local"] = {
            "id": result["run_id"],
            "active": stats["active_cells"],
            "inverted": stats["inverted_cells"],
            "executed": self.executed,
        }
        self.snap("local-done")

    def agent(self):
        if not self.ai:
            return
        self.field("建模需求").fill(PROMPT)
        with self.page.expect_response(
            lambda r: urlsplit(r.url).path == PREFIX + "draft", timeout=130000
        ) as response:
            self.button("生成草稿").click()
        reply = response.value.json()
        assert reply["ok"] and reply["validation"]["ok"] and reply["executed"] is False
        expect(self.list).to_have_count(2)
        self.verify()
        assert self.verify("preview")["steps"][1]["result"]["area"] == 4000
        self.add("surfaces.area")
        self.bp(3)
        self.verify()
        assert self.verify("preview")["steps"][2]["result"]["area"] == 4000
        doc = self.save("AI 生成 · 人工追加")
        self.reopen(doc)
        self.snap("ai-updated")
        self.checks["agent_then_manual"] = digest(doc)

    def journal(self):
        self.button("我的草稿").click()
        self.history.locator("summary").click()
        expect(self.history).to_contain_text("引用无效")
        expect(self.history).to_contain_text("离线试算 · 已通过")
        assert not any(
            x in self.history.inner_text()
            for x in (
                "Builder_Private_35",
                "BuilderWork",
                "Builder_Host_Check",
                "geo-",
                PROMPT,
            )
        )
        self.snap("experience")
        self.button("只看未通过和待复核").click()
        expect(self.history).not_to_contain_text("· 已通过")
        self.button("显示全部").click()
        old = self.history.locator(".px-lesson").all_inner_texts()
        self.button("暂停记录").click()
        expect(self.button("恢复记录")).to_be_visible()
        self.button("工作台").click()
        if not self.list.count():
            self.field("套用模板").select_option("plane")
        self.verify()
        self.button("我的草稿").click()
        self.history.locator("summary").click()
        assert self.history.locator(".px-lesson").all_inner_texts() == old
        self.button("恢复记录").click()
        expect(self.button("暂停记录")).to_be_visible()
        self.dialogs.append(("confirm", "清空当前浏览器", False))
        self.button("清空搭建经验").click()
        self.checks["journal"] = {"categories": len(old), "paused_muted": True}
        self.dialogs.append(("confirm", "清空当前浏览器", True))
        self.button("清空搭建经验").click()
        expect(self.history.locator(".px-lesson")).to_have_count(0)
        self.page.reload(wait_until="domcontentloaded")
        self.button("我的草稿").click()
        expect(self.history).to_contain_text("0 条")
        expect(self.root.locator(".pt-saved").first).to_be_visible()

    def run(self, browser):
        self.start(browser)
        try:
            for name in (
                "inventory",
                "plane",
                "native",
                "build_model",
                "agent",
                "journal",
            ):
                print(name, flush=True)
                getattr(self, name)()
                assert not self.errors and not self.dialogs, (self.errors, self.dialogs)
            assert self.calls["execute"] == 0 and self.calls["debug"] == (
                9 if self.local else 0
            )
            assert self.calls["draft"] == int(self.ai)
            record = {
                "browser": "Chromium " + browser.version,
                "url": ORIGIN + "/petrel",
                "checks": self.checks,
                "requests": self.calls,
                "errors": self.errors,
            }
            with (self.out / "verified.json").open("x", encoding="utf-8") as f:
                json.dump(record, f, ensure_ascii=False, indent=2)
            print("Builder passed", self.calls, flush=True)
        except Exception:
            print("Failed", self.calls, self.errors)
            if self.root.count():
                self.snap("failed")
            raise
        finally:
            self.ctx.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--document", type=Path)
    parser.add_argument("--run-local", action="store_true")
    parser.add_argument("--ai", action="store_true")
    with sync_playwright() as play:
        engine = play.chromium.launch()
        try:
            Builder(parser.parse_args()).run(engine)
        finally:
            engine.close()
