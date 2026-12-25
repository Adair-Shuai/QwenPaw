"""Exercise 1.13 on the local workbench. No bridge, no Petrel execution.

Requires the dedicated 'petrel' expert, a checked six-group study file and a
new QA directory. Explicit options enable a sanitized AI request, local
calculation and saving named definitions in that expert's own library.
"""

import argparse
import copy
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


LOCAL = ["geology." + s for s in (
    "wells", "trajectories", "logs", "surfaces", "constraints",
    "grid", "properties", "qc", "export",
)]
API = "/api/petrel/"
URL = "http://127.0.0.1:5173/petrel"


class Lab:
    revise_prompt = (
        "请保留前六步和其他参数，只把第七步属性建模的邻点数从8改成6，"
        "保留原有估计方法、全部断点及导出参数。"
    )

    def __init__(self, args):
        self.args = args
        self.directory = Path(args.output).resolve()
        self.directory.mkdir(parents=True, exist_ok=False)
        self.doc = json.loads(Path(args.file).read_text("utf-8-sig"))
        self.local = self.doc["steps"][:9]
        assert [s["op"] for s in self.local] == LOCAL
        assert len(self.doc["steps"]) == 27
        self.data = self.local[0]["params"]["dataset"]
        assert all(s["params"]["dataset"] == self.data for s in self.doc["steps"])
        assert all(not s["params"].get("checkpoint") for s in self.doc["steps"])
        self.errors = []
        self.events = []
        self.base = args.checkpoint
        self.prefix = "D3–D4 · "

    def guard(self, route):
        req = route.request
        url = urlsplit(req.url)
        if url.netloc != "127.0.0.1:5173" or not url.path.startswith(API):
            return route.abort()
        op = url.path[len(API):]
        if op == "connection":
            return route.fulfill(json={"ok": False, "error": {
                "code": "BRIDGE_OFFLINE", "message": "本机工作台验收，未访问工程。"
            }})
        if req.headers.get("x-agent-id") != "petrel":
            self.errors.append("wrong agent on " + op)
            return route.abort()
        if req.method == "GET" and op in (
            "schema", "datasets", "library", "experiments", "instances",
            "model/report", "model/history", "model/preview",
        ):
            return route.continue_()
        if req.method == "POST":
            body = req.post_data_json
            if op == "plan":
                return route.continue_()
            if (op == "model/plan" and self.args.model and self.args.recompose
                    and body.get("mode") == "ai" and body.get("dataset") == self.data
                    and body.get("previous") == self.local
                    and body.get("prompt") == self.revise_prompt):
                return route.continue_()
            if op == "edit" and (self.args.model or body.get("mode") != "ai"):
                return route.continue_()
            if op == "assistant" and body.get("action") in ("hints", "status", "ask"):
                if self.args.model or not body.get("use_model"):
                    return route.continue_()
            if self.args.save and op in ("library", "experiments"):
                if body.get("action") == "create" and body["doc"]["name"].startswith(self.prefix):
                    return route.continue_()
            if op == "debug" and self.args.compute and not self.args.checkpoint:
                if (not body.get("project") and body.get("steps") == self.local
                        and 1 <= body["index"] <= 9 and body["end"] <= 9):
                    return route.continue_()
            if op == "compose":
                c = body["config"]
                if (body["mode"] == "preview" or self.args.compute) and (
                    c["dataset"] == self.data and c["checkpoint"] == self.base
                    and c["start"] == "properties" and c["end"] == "qc"
                ):
                    return route.continue_()
        self.errors.append("disallowed " + op)
        return route.abort()

    def mark(self, tag, **info):
        self.events.append(dict(check=tag, **info))
        print(self.events[-1], flush=True)
        self.report()

    def report(self):
        (self.directory / "verification.json").write_text(
            json.dumps(dict(checks=self.events, errors=self.errors), ensure_ascii=False, indent=2),
            encoding="utf-8"
        )

    def button(self, name):
        return self.root.get_by_role("button", name=name, exact=True)

    def field(self, name):
        return self.root.get_by_label(name, exact=True)

    def click(self, name):
        self.button(name).click()

    def call(self, op, action):
        with self.page.expect_response(
            lambda r: (
                urlsplit(r.url).path == API + op and r.request.method == "POST"
                and (op != "assistant" or r.request.post_data_json["action"] == "ask")
            ),
            timeout=180000,
        ) as receipt:
            action()
        data = receipt.value.json()
        assert data.get("ok"), (op, data.get("error", {}).get("code"), data.get("error", {}).get("message"))
        return data

    def load(self, doc):
        self.click("我的草稿")
        self.root.locator("input[type=file]").set_input_files({
            "name":"local.json", "mimeType":"application/json",
            "buffer":json.dumps(doc,ensure_ascii=False).encode(),
        })
        expect(self.rows).to_have_count(len(doc["steps"]), timeout=20000)
        assert not self.errors, self.errors

    def exported(self):
        self.click("我的草稿")
        self.click("导出当前步骤")
        doc = json.loads(self.root.locator("textarea").input_value())
        self.click("工作台")
        return doc

    def picture(self, name):
        self.root.screenshot(path=self.directory / (name + ".png"), timeout=30000)

    def baseline(self):
        self.load({"name":self.prefix+"本机基线","steps":self.local})
        total = []
        def listen(r):
            if urlsplit(r.url).path == API + "debug":
                total.append(r)
        self.page.on("response", listen)
        self.click("本地运行")
        for _ in range(240):
            self.page.wait_for_timeout(500)
            if self.errors or len(total) == 9:
                break
            if total and not total[-1].json().get("ok"):
                raise AssertionError(total[-1].json().get("error"))
        self.page.remove_listener("response", listen)
        assert len(total) == 9, (len(total), self.errors)
        runs = []
        for i,r in enumerate(total):
            receipt = r.json()
            assert receipt["ok"] and receipt["steps"][0]["index"] == i+1
            runs.append(receipt["steps"][0]["result"]["run_id"])
        assert len(set(runs)) == 1
        self.base = runs[0]
        self.mark("9-step baseline", run=self.base)
        self.picture("01-baseline")

    def edit(self):
        self.load(self.doc)
        self.rows.nth(11).locator(".pt-step-title").press("F9")
        expect(self.rows.nth(11).locator(".pt-breakpoint")).to_have_attribute("aria-pressed","true")
        self.click("地质建模")
        expect(self.button("用工作台当前流程继续编排")).to_be_visible(timeout=30000)
        self.click("工作台")
        self.click("收起交接")
        expect(self.root.locator(".ps-group.folded")).to_have_count(6)
        expect(self.root.locator(".pt-step:visible")).to_have_count(9)
        self.rows.nth(6).click()
        self.click("局部修改")
        self.field("局部修改指令").fill("仅把第 7 步的邻点数改为 6，其他参数不变")
        if self.args.model:
            self.field("改参方式").select_option("ai")
        result=self.call("edit", lambda:self.click("预览改参"))
        assert result["mode"] == ("ai" if self.args.model else "local")
        assert len(result["changes"])==1 and result["changes"][0]["after"]==6
        expect(self.button("应用到草稿")).to_be_enabled(timeout=15000)
        self.picture("02-edit")
        self.click("应用到草稿")
        self.click("展开交接")
        target = copy.deepcopy(self.doc)
        target["breakpoints"] = sorted(set(target["breakpoints"]) | {12})
        target["steps"][6]["params"]["neighbors"] = 6
        after=self.exported()
        assert after["steps"]==target["steps"] and after["breakpoints"]==target["breakpoints"]
        self.click("撤销修改")
        before=self.exported()
        assert before["steps"]==self.doc["steps"] and before["breakpoints"]==target["breakpoints"]
        self.mark("27 steps, F9, collapse, scoped change and undo", mode=result["mode"], model=result.get("model"))
        self.click("返回参数")
        self.rows.nth(6).click()
        self.click("子流程")
        self.field("选区起点").select_option("7")
        self.field("选区终点").select_option("8")
        if self.args.save:
            self.field("子流程名").fill(self.prefix+"属性赋值与质检")
            saved=self.call("library",lambda:self.click("保存选区"))
            assert any(r["id"]==saved["saved"] and len(r["doc"]["steps"])==2 for r in saved["result"])
            self.field("子流程插入位置").select_option("end")
            self.click("插入子流程")
        else:
            self.click("复制到选区后")
        expect(self.rows).to_have_count(29)
        self.click("撤销修改")
        expect(self.rows).to_have_count(27)
        assert self.exported()==before
        self.mark("insert section and undo",saved=self.args.save)

    def recompose(self):
        """Reproduce the 'keep the first six steps' regression in a fresh tab."""
        self.load(self.doc)
        self.rows.nth(11).locator(".pt-step-title").press("F9")
        before = self.exported()
        assert 12 in before["breakpoints"] and before["steps"] == self.doc["steps"]
        self.click("地质建模")
        self.click("用工作台当前流程继续编排")
        self.field("地质建模指令").fill(self.revise_prompt)
        result = self.call("model/plan", lambda: self.click("按指令修改草稿"))
        assert len(result["steps"]) == 9 and not result.get("executed")
        assert result["changes"] == [
            {"index": 7, "field": "neighbors", "before": 8, "after": 6},
        ]
        merge = self.button("应用到原流程 · 保留断点和后续节点")
        merge.scroll_into_view_if_needed()
        self.picture("08-merge")
        merge.click()
        expect(self.rows).to_have_count(27)
        target = copy.deepcopy(before)
        target["steps"][6]["params"]["neighbors"] = 6
        assert self.exported() == target
        self.click("撤销修改")
        assert self.exported() == before
        self.mark("AI revision on 27 steps, exact merge and undo",
                  model=result.get("model"), changes=result["changes"],
                  breakpoints=target["breakpoints"])

    def assistant(self):
        self.click("Petrel 智能体")
        self.field("向 Petrel 助手提问").fill("井控不足时怎样检查孔隙度估计过度平滑？")
        if self.args.model:
            self.root.get_by_role("checkbox",name="使用当前专家模型").check()
        d=self.call("assistant",lambda:self.click("提问"))["result"]
        assert d["turn"]>=1 and d["answer"]
        self.mark("expert", mode=d["mode"], references=len(d["references"]), diagnostic=bool(d.get("diagnostic")))
        expect(self.root.locator(".pa-badge").filter(has_text=f"第 {d['turn']} 轮")).to_be_visible()
        self.picture("03-agent")
        self.click("工作台")

    def experiments(self):
        self.click("返回参数")
        self.rows.nth(6).click()
        self.click("局部修改")
        self.field("改参范围").select_option("all")
        self.field("局部修改指令").fill("比较三种孔隙度估计法")
        self.click("带入组合试验")
        expect(self.field("选区起点")).to_have_value("7")
        expect(self.field("选区终点")).to_have_value("8")
        self.field("试验批次号").locator("xpath=..").locator("summary").click()
        self.field("试验批次号").fill(self.base)
        self.field("通过条件").select_option("qc.active_cells")
        self.field("条件阈值").fill("1")
        self.field("试验名称").fill(self.prefix+"三种孔隙度估计对照")
        if self.args.save:
            self.call("experiments",lambda:self.click("保存试验"))
        plan=self.call("compose",lambda:self.click("核对方案"))["result"]
        assert plan["counts"]["ready"]==3 and plan["workers"]==2
        self.mark("preview", ready=3, evidence=plan["source_validation"])
        if not self.args.compute:
            return
        result=self.call("compose",lambda:self.click("执行全部方案"))["result"]
        assert result["counts"]["completed"]==3
        metrics=[r["metrics"] for r in result["items"]]
        assert all(r["active_cells"]==23964 and r["inverted_cells"]==0 for r in metrics)
        assert len({r["run_id"] for r in result["items"]})==3
        self.mark("parallel",workers=result["workers"],source=result["source_validation"],
                  runs=[r["run_id"] for r in result["items"]],metrics=metrics)
        expect(self.root.locator(".ps-result")).to_have_count(3)
        self.root.locator(".ps-result").first.scroll_into_view_if_needed()
        self.picture("04-comparison")
        self.field("条件阈值").fill("99999")
        self.call("compose",lambda:self.click("核对方案"))
        card=self.root.locator(".ps-result").first
        partial=self.call("compose",lambda:card.get_by_text("只运行",exact=False).click())["result"]
        assert partial["counts"]["paused"]==1 and partial["items"][0]["stage"]=="qc"
        self.mark("condition paused",code=partial["items"][0]["error"]["code"])
        self.field("条件阈值").fill("1")
        self.call("compose",lambda:self.click("核对方案"))
        single=self.call("compose",lambda:card.get_by_text("只运行",exact=False).click())["result"]
        assert single["counts"]["completed"]==1 and single["items"][0]["id"]==partial["items"][0]["id"]
        self.mark("only repaired scenario",scenario=single["items"][0]["id"])

    def run(self):
        with sync_playwright() as p:
            browser=p.chromium.launch()
            context=browser.new_context(viewport={"width":1580,"height":1060},locale="zh-CN",service_workers="block")
            context.add_init_script("""
              localStorage.setItem('qwenpaw-last-used-agent','petrel');
              sessionStorage.setItem('qwenpaw-agent-storage',JSON.stringify({state:{selectedAgent:'petrel'},version:0}));
            """)
            context.route("**/api/petrel/**",self.guard)
            self.page=context.new_page()
            self.page.set_default_timeout(30000)
            self.page.on("pageerror",lambda err:self.errors.append(str(err)[:120]))
            self.page.on("dialog",lambda d:d.accept() if "当前草稿尚未保存" in d.message else d.dismiss())
            self.root=self.page.locator(".pt-root")
            self.rows=self.root.locator(".pt-step")
            try:
                self.page.goto(URL, wait_until="domcontentloaded")
                expect(self.button("Petrel 智能体")).to_be_visible(timeout=60000)
                self.mark("open",agent="petrel")
                if self.args.recompose:
                    self.recompose()
                    assert not self.errors, self.errors
                    self.mark("pass", bridge_calls=0)
                    return
                if self.args.compute and not self.args.checkpoint:
                    self.baseline()
                if not self.args.trials_only:
                    self.edit()
                    self.assistant()
                else:
                    self.load(self.doc)
                    self.rows.nth(6).click()
                    self.click("子流程")
                if self.base:
                    self.experiments()
                assert not self.errors,self.errors
                self.mark("pass",bridge_calls=0)
            except Exception:
                self.report()
                print("guard",self.errors,flush=True)
                if self.root.count():
                    print("notice",self.root.locator(".pt-notice").all_text_contents()[:1],flush=True)
                    self.picture("error")
                raise
            finally:
                context.close()
                browser.close()


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("file")
    parser.add_argument("output")
    parser.add_argument("--model",action="store_true")
    parser.add_argument("--save",action="store_true")
    parser.add_argument("--compute",action="store_true")
    parser.add_argument("--trials-only",action="store_true")
    parser.add_argument("--recompose", action="store_true",
                        help="Test AI revision of a hand-edited draft without running it")
    parser.add_argument("--checkpoint")
    opt=parser.parse_args()
    if opt.recompose and (not opt.model or opt.compute or opt.save or opt.trials_only):
        parser.error("--recompose requires --model and tests only an unsaved draft")
    if opt.checkpoint and not re.fullmatch("[0-9a-f]{16}",opt.checkpoint):
        parser.error("invalid checkpoint")
    Lab(opt).run()
