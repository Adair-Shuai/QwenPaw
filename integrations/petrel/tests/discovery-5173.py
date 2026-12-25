"""Component discovery in the full Petrel React workbench.

The default suite uses a reserved .invalid origin and synthetic responses.
--installed additionally tests the 5173 extension and its actual menu and
Ocean declarations. Suppress project discovery, writes and all model calls.
"""

import argparse
import copy
import hashlib
import json
import runpy
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).with_name("receipts-5173.py")))
DIRECT = json.loads((shared["UI"] / "src/native-inputs.json").read_bytes())
URL = "http://discovery.invalid/petrel"


class Fixture:
    def __init__(self):
        self.schema = shared["studio"].definition()
        self.bundle = shared["script"](False)
        self.errors = []
        self.catalog = []
        self.reads = []
        self.online = False

    def serve(self, route):
        req = route.request
        url = urlsplit(req.url)
        path = url.path
        if url.netloc != "discovery.invalid":
            self.errors.append("Unexpected destination")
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
                return route.fulfill(json=self.schema)
            if path == "/api/petrel/instances":
                return route.fulfill(
                    json=dict(
                        ok=True,
                        pids=[1234] if self.online else [],
                        pinned=None,
                    )
                )
            if path == "/api/petrel/connection" and self.online:
                return route.fulfill(
                    json=dict(
                        ok=True,
                        project="synthetic",
                        result=dict(open=True, writable=False, name="Fixture"),
                        bridge=dict(pid=1234, version="1.4.0"),
                    )
                )
            if path == "/api/petrel/catalog":
                query = parse_qs(url.query)["query"][0]
                self.catalog.append(query)
                return route.fulfill(
                    json=dict(
                        ok=True,
                        result=dict(
                            assemblies={},
                            counts={},
                            complete=True,
                            total=0,
                            offset=0,
                            has_more=False,
                            items=[],
                        ),
                    )
                )
        if req.method == "POST":
            body = req.post_data_json
            if (
                path == "/api/petrel/assistant"
                and body.get("action") == "hints"
            ):
                return route.fulfill(json=dict(ok=True, result=dict(cases=[])))
            if path == "/api/petrel/execute" and self.online:
                assert body.get("read_only") is True
                assert body["project"] == "synthetic"
                assert req.headers.get("x-petrel-pid") == "1234"
                (row,) = body["steps"]
                op, p = row["op"], row["params"]
                if op == "commands.check":
                    assert p["command_id"] == "example.reader"
                    result = dict(
                        command_id=p["command_id"],
                        supported=False,
                        enabled=True,
                        invoked=False,
                        verified=True,
                    )
                elif op == "steps.describe":
                    assert p["step"] == "HistoryMatchAnalysis"
                    result = dict(
                        step=p["step"],
                        can_bind=False,
                        fields=[],
                        next="workflows.describe",
                    )
                elif op == "workflows.describe":
                    assert p["workflow_id"] == "workflow-A"
                    result = dict(
                        id="workflow-A", valid=False, inputs=[], outputs=[]
                    )
                elif op == "cases.results":
                    assert p["case_id"] == "case-A"
                    attempt = self.reads.count(op)
                    if attempt < 2:
                        self.reads.append(op)
                        code = (
                            "OTHER_ERROR"
                            if not attempt
                            else "RESULTS_NOT_LOADED"
                        )
                        return route.fulfill(
                            json=dict(
                                ok=False,
                                executed=True,
                                steps=[],
                                error=dict(
                                    code=code,
                                    message="RESULTS_NOT_LOADED",
                                    index=1,
                                    target=p["case_id"],
                                ),
                            )
                        )
                    result = dict(items=[], offset=0, has_more=False)
                else:
                    raise AssertionError("Unexpected host operation")
                self.reads.append(op)
                return route.fulfill(
                    json=dict(
                        ok=True,
                        executed=True,
                        project="synthetic",
                        steps=[dict(index=1, op=op, ok=True, result=result)],
                    )
                )
        self.errors.append(f"{req.method} {path}")
        route.abort()


class InstalledPalette:
    """Use actual JS, schema and a bounded offline-reference query on 5173."""

    def __init__(self):
        self.schema = None
        self.errors = []
        self.catalog = []
        self.reads = []
        self.total = 0
        self.asset = None
        self.passed = []

    def serve(self, route):
        req = route.request
        url = urlsplit(req.url)
        path = url.path
        if url.scheme != "http" or url.netloc != "127.0.0.1:5173":
            return route.abort()
        if req.method != "GET":
            if path.startswith("/api/petrel/"):
                self.errors.append("Blocked " + path)
            return route.abort()
        if path == shared["ASSET"]:
            res = route.fetch()
            assert res.ok
            js = res.body()
            assert js == (shared["UI"] / "dist/index.js").read_bytes()
            self.asset = hashlib.sha256(js).hexdigest()
            return route.fulfill(response=res)
        if not path.startswith("/api/petrel/"):
            return route.continue_()
        if path == "/api/petrel/schema":
            res = route.fetch(timeout=60000)
            assert res.ok
            self.schema = res.json()
            assert self.schema["ok"]
            assert set(self.schema["operations"]) == set(
                shared["studio"].definition()["operations"]
            )
            assert self.schema["native_steps"] == shared["studio"].definition()["native_steps"]
            return route.fulfill(response=res)
        if path == "/api/petrel/instances":
            return route.fulfill(json=dict(ok=True, pids=[], pinned=None))
        if path == "/api/petrel/connection":
            return route.fulfill(
                json=dict(ok=False, error=dict(code="BRIDGE_OFFLINE", message="QA"))
            )
        if path == "/api/petrel/library":
            return route.fulfill(json=dict(ok=True, result=[]))
        if path == "/api/petrel/catalog":
            query = parse_qs(url.query)
            assert query == {"query": ["Workstep"], "offset": ["0"]}
            self.catalog.append(query["query"][0])
            res = route.fetch(timeout=95000)
            assert res.ok
            values = res.json()
            assert values["ok"]
            self.total = values["result"]["total"]
            self.counts = values["result"]["counts"]
            assert self.total > 0
            return route.fulfill(response=res)
        self.errors.append(path)
        route.abort()


def run_installed(output):
    out = output / "installed" if output else None
    if out:
        out.mkdir(parents=True, exist_ok=False)
    server = InstalledPalette()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        try:
            page = browser.new_page(
                locale="zh-CN",
                service_workers="block",
                viewport={"width": 1600, "height": 985},
            )
            page.add_init_script("""
                localStorage.setItem('qwenpaw-last-used-agent','petrel');
                sessionStorage.setItem('qwenpaw-agent-storage',
                    JSON.stringify({state:{selectedAgent:'petrel'},version:0}));
            """)
            exercise(page, server, out)
            assert not server.errors, server.errors
            assert not server.reads and server.asset
            assert server.catalog == ["Workstep"]
            assert sorted(server.passed) == sorted(
                list(server.schema["operations"]) + server.schema["native_steps"]
            )
            if out:
                evidence = dict(
                    asset=server.asset,
                    actions=server.passed,
                    inventory=server.inventory,
                    direct=sorted(DIRECT),
                    declarations=server.counts,
                    workstep_matches=server.total,
                    project_actions=0,
                    submitted_adapter_requests=0,
                )
                (out / "verified.json").write_text(json.dumps(
                    evidence, ensure_ascii=False, indent=2
                ), encoding="utf8")
        finally:
            browser.close()
    print(
        "PASS installed 5173 menu and local Ocean index",
        len(server.passed), "entries", server.total, "Workstep matches"
    )


def exercise(page, server, output):
    live = isinstance(server, InstalledPalette)
    page.set_default_timeout(45000 if live else 7000)
    page.on("pageerror", lambda e: server.errors.append(str(e)))
    page.add_init_script("""
      Object.defineProperty(navigator,"clipboard",{value:{
        writeText:async text=>{
          if(window.refuse) throw Error("Synthetic refusal");
          window.localCopy=text;
        }
      }});
    """)

    def respond(dialog):
        if dialog.type == "confirm" and "确定新建" in dialog.message:
            return dialog.accept()
        if (
            dialog.type == "confirm"
            and "含 1 个命令检查步骤" in dialog.message
            and "未保存标记" in dialog.message
        ):
            return dialog.accept()
        server.errors.append("Unexpected dialog")
        dialog.dismiss()

    page.on("dialog", respond)
    page.route("**/*", server.serve)
    root = page.locator(".pt-root")
    lib = root.locator(".pt-lib")
    entries = lib.locator(".pt-add")
    query = lib.get_by_label("搜索组件", exact=True)
    cards = root.locator(".pt-step")
    guide = lib.get_by_label("当前步骤补齐路径", exact=True)
    title = root.locator(".pt-inspector h3")

    def btn(name):
        return root.get_by_role("button", name=name, exact=True)

    def field(name):
        return root.get_by_label(name, exact=True)

    def boot():
        page.goto(
            shared["BASE"] + "/petrel" if live else URL,
            wait_until="domcontentloaded",
        )
        expect(btn("常用操作")).to_be_enabled(timeout=30000)
        btn("新建").click()
        expect(cards).to_have_count(0)

    def capture(name, width):
        page.set_viewport_size({"width": width, "height": 920})
        lib.scroll_into_view_if_needed()
        assert lib.evaluate("""el=>[el,...el.querySelectorAll(
           ".pt-panehead,.pt-scroll,.ol-guide,.pt-add"
         )].every(e=>e.scrollWidth<=e.clientWidth+2)""")
        if output:
            lib.screenshot(path=output / f"{name}-{width}.png")

    def click_and_remove(key):
        lib.locator(f'.pt-add[title="{key}"]').click()
        expect(cards).to_have_count(1)
        expect(title).to_be_visible()
        btn("删除第 1 步").click()
        expect(cards).to_have_count(0)

    boot()
    ops = server.schema["operations"]
    names = server.schema["native_steps"]
    assert len(ops) >= 40 and len(names) == 60 and len(DIRECT) == 16
    assert set(entries.evaluate_all("els=>els.map(e=>e.title)")) == set(ops)
    expect(entries).to_have_count(len(ops))
    capture("operations", 1440)
    def read_options(native):
        if not live:
            return []
        # Only public labels and field names. Do not capture defaults, values
        # from edits, active target IDs, server paths, or user search strings.
        captured = entries.evaluate_all("""els=>els.map(e=>({
          key:e.title, title:e.getAttribute("aria-label"),
          description:e.querySelector("small.ol-cn")?.textContent||"",
          status:e.querySelector("span > small:last-child")?.textContent||"",
          group:e.parentElement.querySelector("h4").textContent,
          disabled:e.disabled
        }))""")
        for row in captured:
            key = row["key"]
            assert not row["disabled"] and row["status"] and row["group"]
            row["native"] = native
            if native:
                assert row["description"]
                row["path"] = "steps.run" if key in DIRECT else "workflows.run"
                row["fields"] = list(DIRECT[key]) if key in DIRECT else ["workflow_id", "bindings"]
                assert ("直接填参" if key in DIRECT else "绑定工作流") in row["status"]
            else:
                row["path"] = key
                row["fields"] = [k for k in ops[key]["fields"] if k != "project"]
        return captured

    if live:
        server.inventory = read_options(False)
    for op in ops:
        click_and_remove(op)
        if live:
            server.passed.append(op)
    btn("原生步骤").click()
    expect(entries).to_have_count(60)
    expect(lib.locator(".pt-scope")).to_contain_text("60 个 Ocean 步骤")
    assert (
        entries.evaluate_all("els=>els.map(e=>e.getAttribute('aria-label'))")
        == names
    )
    expect(lib.locator(".pt-add .ol-cn")).to_have_count(60)
    if live:
        server.inventory.extend(read_options(True))
        assert sorted(row["key"] for row in server.inventory) == sorted([*ops, *names])
    for step in names:
        btn(step).click()
        expect(title).to_have_text(step)
        if step in DIRECT:
            expect(btn(step)).to_contain_text("直接填参")
            expect(root.locator(".pt-native-form .pt-field")).to_have_count(
                len(DIRECT[step])
            )
        else:
            expect(btn(step)).to_contain_text("绑定工作流")
            expect(cards).to_contain_text("待绑定 Petrel 工作流")
            expect(field("原生工作流 ID")).to_have_value("")
        btn("删除第 1 步").click()
        expect(cards).to_have_count(0)
        if live:
            server.passed.append(step)
    assert not server.errors, server.errors
    assert not server.reads and not server.catalog
    btn("常用操作").click()
    query.fill("petrel_cases_list")
    expect(entries).to_have_count(1)
    expect(btn("模拟方案目录")).to_be_visible()
    query.fill("数模 动态曲线")
    expect(btn("读取结果曲线")).to_be_visible()
    expect(btn("读取结果曲线")).to_contain_text("相关词 · 动态曲线")
    query.fill("历史拟和")
    btn("试搜 · 历史拟合分析").click()
    expect(btn("HistoryMatchAnalysis")).to_be_visible()
    expect(cards).to_have_count(0)
    btn("常用操作").click()
    query.fill("历史拟合")
    btn("查看1项原生步骤匹配").click()
    expect(query).to_have_value("历史拟合")
    btn("HistoryMatchAnalysis").click()
    expect(guide).to_contain_text("完整工作流")
    btn("补填 原生工作流 ID").click()
    expect(field("原生工作流 ID")).to_be_focused()
    field("原生工作流 ID").fill("synthetic-private-workflow")
    expect(btn("补填 原生工作流 ID")).to_have_count(0)
    btn("缺少操作？").click()
    lib.get_by_text("生成适配需求", exact=True).click()
    template = field("本地适配需求")
    note = json.loads(template.input_value())
    assert note["操作"] == "HistoryMatchAnalysis"
    assert "完整工作流" in note["支持路径"]
    assert "synthetic-private-workflow" not in template.input_value()
    btn("添加步骤参数查询").click()
    expect(cards).to_have_count(2)
    expect(cards.last).to_contain_text("查看步骤参数")
    expect(field("原生步骤")).to_have_value("HistoryMatchAnalysis")
    assert not server.reads
    btn("新建").click()
    btn("原生步骤").click()
    query.fill("投影面积")
    btn("GetSurfaceArea").click()
    btn("补填 构造面 ID").click()
    expect(field("构造面 ID")).to_be_focused()
    field("构造面 ID").fill("private-surface")
    btn("补填 面积类型").click()
    expect(field("面积类型")).to_be_focused()
    field("面积类型").select_option("false")
    expect(guide).to_have_count(0)
    btn("常用操作").click()
    btn("网格属性与层位").click()
    btn("局部修改").click()
    btn("补填 网格 ID").click()
    expect(field("网格 ID")).to_be_focused()
    btn("查找只读来源").click()
    expect(btn("角点网格目录")).to_be_visible()
    expect(cards).to_have_count(2)
    query.fill("unlisted-private-command-xyz")
    expect(lib).to_contain_text("未找到匹配组件")
    expect(btn("执行命令")).to_have_count(0)
    expect(btn("试搜 · 执行命令")).to_have_count(0)
    expect(btn("试搜 · 检查命令")).to_be_visible()
    lib.get_by_text("生成适配需求", exact=True).click()
    field("输入类型").select_option("模拟方案")
    field("期望输出").select_option("统计量或曲线")
    btn("复制适配需求").click()
    expect(lib).to_contain_text("已复制到剪贴板，未发送")
    text = page.evaluate("window.localCopy")
    assert text == template.input_value() and "private" not in text
    assert json.loads(text)["输入类型"] == "模拟方案"
    assert json.loads(text)["期望输出"] == "统计量或曲线"
    page.evaluate("window.refuse=true")
    btn("复制适配需求").click()
    expect(lib).to_contain_text("手动复制")
    expect(template).to_be_focused()
    capture("request", 390)
    btn("添加命令目录").click()
    expect(cards.last).to_contain_text("命令目录")
    assert not server.reads
    btn("查 Ocean 声明").click()
    if live:
        pane = root.locator(".pt-catalog")
        expect(pane).to_contain_text("匹配 ", timeout=100000)
        expect(pane).to_contain_text(f"匹配 {server.total} 项")
        assert server.total > 0
    else:
        expect(root.locator(".pt-catalog")).to_contain_text("匹配 0 项")
    assert server.catalog == ["Workstep"]
    btn("工作台").click()
    expect(cards).to_have_count(3)
    capture("mobile", 390)
    if live:
        return

    # Schema evolution: preserve the existing route and expose new sections.
    page.set_viewport_size({"width": 1440, "height": 920})
    for op, label in (
        ("cases.preview_fixture", "方案预览"),
        ("simulation.setup_fixture", "数模设置"),
        ("results.summary_fixture", "后处理摘要"),
        ("demo.unavailable", "仅有声明"),
    ):
        ops[op] = dict(
            copy.deepcopy(ops["project.info"]),
            operation=op,
            display_name=label,
            available=op != "demo.unavailable",
        )
    del ops["workflows.run"]
    boot()
    for op, label, group in (
        ("cases.preview_fixture", "方案预览", "数值模拟"),
        ("simulation.setup_fixture", "数模设置", "数值模拟"),
        ("results.summary_fixture", "后处理摘要", "结果与后处理"),
    ):
        expect(btn(label).locator("..").locator("h4")).to_have_text(group)
        click_and_remove(op)
    expect(btn("仅有声明")).to_be_disabled()
    expect(btn("仅有声明")).to_contain_text("缺少适配")
    btn("查看替代路径 仅有声明").click()
    lib.get_by_text("生成适配需求", exact=True).click()
    assert json.loads(template.input_value())["操作"] == "demo.unavailable"
    expect(cards).to_have_count(0)
    btn("原生步骤").click()
    expect(btn("HistoryMatchAnalysis")).to_be_disabled()
    expect(btn("GetSurfaceArea")).to_be_enabled()
    expect(cards).to_have_count(0)

    # Only explicitly requested reads can reach synthetic receipts.
    server.online = True
    boot()
    query.fill("命令检查")
    btn("检查命令").click()
    btn("补填 命令 ID").click()
    expect(field("命令 ID")).to_be_focused()
    field("命令 ID").fill("example.reader")
    expect(cards.last).to_contain_text("上下文检查")
    expect(root.get_by_label("命令安全提示")).to_contain_text("未保存标记")
    btn("检查命令上下文").click()
    expect(guide).to_contain_text("本次检查不支持直接调用")
    field("命令 ID").fill("different.reader")
    expect(guide).not_to_contain_text("本次检查不支持直接调用")
    btn("新建").click()
    query.fill("steps.describe")
    btn("查看步骤参数").click()
    field("原生步骤").select_option("HistoryMatchAnalysis")
    btn("只读运行").click()
    expect(guide).to_contain_text("当前步骤不能直接传参")
    btn("查找工作流查询").click()
    expect(query).to_have_value("workflows.list")
    expect(cards).to_have_count(1)
    btn("新建").click()
    query.fill("workflows.describe")
    btn("检查原生工作流").click()
    field("原生工作流 ID").fill("workflow-A")
    btn("只读运行").click()
    expect(guide).to_contain_text("工作流未通过 Petrel 检查")
    btn("新建").click()
    query.fill("cases.results")
    btn("模拟结果目录").click()
    field("模拟方案 ID").fill("case-A")
    btn("只读运行").click()
    expect(root.locator(".pt-result")).to_contain_text("OTHER_ERROR")
    expect(guide).to_have_count(0)
    btn("只读运行").click()
    expect(guide).to_contain_text("模拟结果尚未载入")
    btn("只读运行").click()
    expect(guide).to_have_count(0)
    assert (
        server.reads
        == ["commands.check", "steps.describe", "workflows.describe"]
        + ["cases.results"] * 3
    )
    assert not server.errors, server.errors


def run(output):
    if output:
        output.mkdir(parents=True, exist_ok=True)
    server = Fixture()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        try:
            page = browser.new_page(
                locale="zh-CN",
                service_workers="block",
                viewport={"width": 1440, "height": 920},
            )
            exercise(page, server, output)
        finally:
            browser.close()
    print(
        "PASS registered operations, 60 native nodes, repair, discovery, "
        "private request template, synthetic read-only evidence and mobile."
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    parser.add_argument("--installed", action="store_true")
    args = parser.parse_args()
    run(args.output)
    if args.installed:
        run_installed(args.output)
