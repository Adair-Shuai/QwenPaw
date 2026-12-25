"""Test installed Petrel advice in the real 5173 workbench, without a project.

No model call, simulator submission, IPC, upload or shared draft mutation.
Only the real assistant status, explicitly listed local questions and cleanup
of these newly created in-memory test conversations are allowed.
"""

import argparse
import json
from pathlib import Path
import runpy
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

shared = runpy.run_path(str(Path(__file__).with_name("simulation-workbench.py")))
BASE = shared["BASE"]
Page = shared["ReadOnlyPage"]

CHECKS = [
    ("cases.list", "这个节点该怎么核对？", "domain", "方案 ID"),
    ("cases.status", "这个节点该怎么核对？", "domain", "未保存标记"),
    ("cases.export", "这个节点该怎么核对？", "domain", "EQUIL"),
    ("cases.run", "这个节点该怎么核对？", "domain", "进程退出码"),
    ("cases.results", "这个节点该怎么核对？", "domain", "SMSPEC"),
    ("cases.series", "这个节点该怎么核对？", "domain", "同一时刻"),
    ("cases.series", "ECLIPSE E100 计算日志 PRT 有 RVCONSTT", "practice", "不要盲删"),
    ("cases.series", "GetErrors 返回零但工程置脏", "domain", "不要自动保存"),
    ("cases.series", "EGRID 与 INIT 动态场切片", "domain", "活动格"),
    (
        "cases.series", "E300 的 WCONPROD 目标 GRAT 能用 WGPR 核对吗",
        "domain", "GRAT 用第 6 项气量，按井核对 WGPR",
    ),
    (
        "cases.series", "E300 的 WCONPROD 使用 WGRA",
        "domain", "WGRA 用第 13 项湿气量，按井核对 WWGPR",
    ),
    ("cases.series", "井控切换后无法注入", "domain", "WSTAT"),
    ("cases.series", "WSTAT 井状态可以算平均吗", "domain", "WSTAT 是分类码"),
    ("cases.export", "E100 双井导出 BHPReferenceDepth 设置", "practice", "正深"),
    ("cases.series", "Ocean 的 WPI 采液指数单位怎么核对", "practice", "SM3/D/B"),
    ("cases.series", "压力迭代次数 MLINEARP 能转为 bar 吗", "domain", "MLINEARP 是压力迭代次数"),
    ("cases.series", "CVCRIT 调整后 CPR 警告变少，可以直接用于生产吗", "domain", "超差点"),
    ("commands.list", "命令目录登记等于能执行吗", "domain", "只证明已登记"),
    ("commands.check", "CanExecute 会改变工程状态吗", "domain", "未保存标记"),
    ("commands.check", "COMMAND_CONTEXT_UNAVAILABLE 是已禁用吗", "domain", "无法评估"),
    ("commands.check", "遇到 COMMAND_STATE_CHANGED 能自动重试吗", "domain", "只复查原实例和工程"),
    ("commands.invoke", "COMMAND_UNSAFE_PROBE 可以直接改执行吗", "domain", "阻止该命令的检查和调用"),
]


class Advice(Page):
    def __init__(self, output):
        super().__init__(
            argparse.Namespace(
                installed=True,
                host=True,
                output=output,
                snapshot=None,
                replay=None,
            )
        )
        self.new_chats = set()
        self.checks = []
        self.sequence = []

    def guard(self, route):
        req = route.request
        url = urlsplit(req.url)
        if url.netloc != "127.0.0.1:5173" or url.scheme != "http":
            return route.abort()
        if url.path == "/api/petrel/instances":
            return route.fulfill(json=dict(ok=True, pids=[], pinned=None))
        if url.path == "/api/petrel/assistant" and req.method == "POST":
            payload = req.post_data_json
            action = payload.get("action")
            assert req.headers.get("x-agent-id") == "petrel"
            if payload == {"action": "status"}:
                return route.continue_()
            if action == "clear_chat":
                conversation = payload["conversation"]
                assert conversation in self.new_chats
                response = route.fetch()
                assert response.ok and response.json()["ok"]
                self.new_chats.remove(conversation)
                return route.fulfill(response=response)
            if action == "ask":
                op, question, source, token = CHECKS[len(self.checks)]
                assert payload == dict(
                    action="ask",
                    question=question,
                    source=source,
                    op=op,
                    ops=self.sequence,
                    selected_index=len(self.sequence),
                    use_model=False,
                )
                response = route.fetch(timeout=95000)
                assert response.ok
                data = response.json()
                assert data["ok"] and data["executed"] is False
                result = data["result"]
                assert result["mode"] == "local" and result["turn"] == 1
                assert result["context"]["选中操作"] == op
                assert token in result["answer"].splitlines()[0], op
                self.new_chats.add(result["conversation"])
                self.checks.append(
                    dict(
                        op=op,
                        source=source,
                        position=len(self.sequence),
                        topic=result["context"]["主题"][0],
                        expected=token,
                    )
                )
                return route.fulfill(response=response)
        return super().guard(route)

    def run_advice(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            page = browser.new_page(
                locale="zh-CN",
                viewport=dict(width=1580, height=970),
                service_workers="block",
            )
            page.add_init_script("""
                localStorage.setItem('qwenpaw-last-used-agent','petrel');
                sessionStorage.setItem('qwenpaw-agent-storage',
                 JSON.stringify({state:{selectedAgent:'petrel'},version:0}));
            """)
            page.set_default_timeout(95000)
            page.route("**/*", self.guard)
            page.on("pageerror", lambda e: self.errors.append(type(e).__name__))
            page.on(
                "dialog",
                lambda d: d.accept() if "新建" in d.message else d.dismiss(),
            )
            self.page, self.root = page, page.locator(".pt-root")
            page.goto(BASE + "/petrel", wait_until="domcontentloaded")
            self.root.get_by_title("新建空白流程").click()
            assert self.verified_asset
            for idx, (op, question, source, expected) in enumerate(CHECKS):
                if not self.sequence or self.sequence[-1] != op:
                    if self.sequence:
                        self.click("工作台")
                    self.root.locator(f'.pt-add[title="{op}"]').click()
                    self.sequence.append(op)
                    self.click("Petrel 智能体")
                self.root.get_by_label("助手知识范围").select_option(source)
                editor = self.root.get_by_label("向 Petrel 助手提问")
                editor.fill(question)
                editor.press("Control+Enter")
                reply = self.root.locator(".pa-reply")
                expect(reply).to_contain_text(expected, timeout=95000)
                assert len(self.checks) == idx + 1
                if idx in (3, 6, 7, 9, 10, 12, 13, 14, 15, 16, 18, 21):
                    # Keep user case history outside the captured region.
                    self.root.locator("section.pa-chat").screenshot(
                        path=self.out / f"advice-{idx + 1}.png"
                    )
                self.click("新建对话")
                expect(reply).to_have_count(0)
                assert not self.new_chats
            assert self.checks and not self.errors, self.errors
            browser.close()
        evidence = dict(
            checked_asset=self.verified_asset,
            requests=self.checks,
            project_actions=0,
            use_model=False,
        )
        (self.out / "evidence.json").write_text(
            json.dumps(evidence, indent=2, ensure_ascii=False), "utf-8"
        )
        print("PASS installed Petrel local advice", len(self.checks))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True, type=Path)
    Advice(parser.parse_args().output).run_advice()
