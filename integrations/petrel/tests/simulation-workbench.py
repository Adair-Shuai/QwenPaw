"""Full-page read-only Petrel post-processing tests.

Use --installed to load the actual extension and schema from 5173. Without
--replay, only local file functionality is tested. --replay substitutes
recorded ProjectResults vectors on an isolated test page, while exercising the
real pipeline, pagination and browser. No live case or model call is allowed.
"""

import argparse
import csv
from collections import Counter
from hashlib import sha256
import json
import math
import re
from pathlib import Path
import runpy
from unittest.mock import patch
from urllib.parse import urlsplit
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright
from petrel_layout import settle_layout

shared = runpy.run_path(str(Path(__file__).with_name("receipts-5173.py")))
from plugins.bundle.petrel import client, pipeline, studio

BASE, ASSET, UI = (shared[k] for k in ("BASE", "ASSET", "UI"))
SAFE = {"cases.list", "cases.status", "cases.results", "cases.series"}
H, F = "XM_FIX67_HIST26", "XM_UGS_WG5"


class ReadOnlyPage:
    def __init__(self, args):
        self.args = args
        self.ops = Counter()
        self.dirty = False
        self.change_flag = False
        self.errors = []
        self.payloads = {}
        self.replayed = {}
        self.out = args.output
        self.out.mkdir(parents=True, exist_ok=False)
        self.page = None
        self.session = "offline-results"
        self.bundle = None if args.installed else shared["script"](args.host)
        self.verified_asset = False
        self.directory = []
        self.snapshot = args.snapshot
        if args.replay:
            for identifier, path in zip(("H", "F"), args.replay):
                body = json.loads(path.read_text("utf-8-sig"))
                self.replayed[identifier] = body
                self.directory.append({"id": identifier, "name": body["case"]})
            if args.ocean_pair:
                doc = json.loads(args.ocean_pair.read_text("utf-8-sig"))
                assert doc["case"] == "TINY100" and len(doc["series"]) == 78
                assert len(doc["dates"]) == 8
                curves = []
                for item in doc["series"]:
                    assert item["sdk_page_matches_bridge"] and not item["bridge_verified_unit"]
                    assert len(item["e100"]) == len(item["raw"]) == len(doc["dates"])
                    curves.append(dict(
                        item, dates=doc["dates"], template=None,
                        category=item["category"].removeprefix("WELL:"),
                    ))
                self.replayed["E"] = dict(case=doc["case"], curves=curves)
                self.directory.append({"id": "E", "name": doc["case"]})
            self.directory += [
                {"id": "V", "name": "Empty QA"},
                {"id": "R", "name": "Running QA"},
                {"id": "N", "name": "Unsaved QA"},
            ]

    def dispatch(self, op, args, project):
        assert project == self.session and op in SAFE
        key = args.get("case_id")
        start, n = args.get("offset", 0), args.get("limit", 50)
        assert 1 <= n <= 200
        self.ops[op] += 1

        def part(rows):
            return dict(
                items=rows[start : start + n],
                offset=start,
                has_more=start + n < len(rows),
            )

        if op == "cases.list":
            res = part(self.directory)
        elif op == "cases.status":
            row = next(x for x in self.directory if x["id"] == key)
            res = dict(
                **row,
                status="inspected",
                running=key == "R",
                can_run=True,
                can_export=True,
                simulator_available=True,
                results_loaded=key not in ("V", "N"),
                verified=True,
                simulator="ECLIPSE100" if key == "E" else "ECLIPSE300" if key != "V" else None,
                project_saved=key != "N",
                export_path_known=key != "N",
            )
        else:
            assert key in self.replayed
            source = self.replayed[key]
            cat = args.get("category", "FIELD")
            assert cat == "FIELD" or cat.startswith("WELL:")
            wells = sorted(
                {c["category"] for c in source["curves"]} - {"FIELD"}
            )
            rows = [
                c
                for c in source["curves"]
                if c["category"] == cat.removeprefix("WELL:")
            ]
            if not rows:
                return client.failure(
                    "SERIES_NOT_UNIQUE", "no matching well", key
                )
            common = dict(
                scope="FIELD" if cat == "FIELD" else "WELL",
                unit_verified=False,
                provider="project_results",
            )
            if op == "cases.results":
                data = [
                    dict(
                        metric=c["metric"],
                        name=c["name"],
                        categories=[cat],
                        sample_count=None,
                    )
                    for c in rows
                ]
                res = dict(
                    **part(data),
                    **common,
                    well_names=wells,
                    has_more_wells=False,
                )
            else:
                match = [c for c in rows if c["metric"] == args["metric"]]
                assert len(match) == 1
                c = match[0]
                data = [
                    dict(date=t, raw=v)
                    for t, v in zip(c["dates"], c["raw"], strict=True)
                ]
                res = dict(
                    **part(data),
                    **common,
                    total=len(data),
                    case_id=key,
                    category=cat,
                    template=None,
                    metric=c["metric"],
                    name=c["name"],
                )
        return dict(id=uuid4().hex, ok=True, v=1, project=project, result=res)

    def guard(self, route):
        req = route.request
        u = urlsplit(req.url)
        if u.netloc != "127.0.0.1:5173":
            return route.abort()
        if u.path == ASSET:
            if self.args.installed:
                res = route.fetch()
                assert res.ok
                assert (
                    sha256(res.body()).digest()
                    == sha256((UI / "dist/index.js").read_bytes()).digest()
                )
                self.verified_asset = True
                return route.fulfill(response=res)
            return route.fulfill(
                content_type="text/javascript", body=self.bundle
            )
        if u.path == "/petrel" and not self.args.host:
            return route.fulfill(
                content_type="text/html",
                body='<meta charset="utf-8"><style>body{margin:0}#root{height:100vh}</style>'
                f'<div id="root"></div><script src="{ASSET}"></script>',
            )
        if u.path.startswith("/api/petrel/"):
            op = u.path.split("/")[-1]
            if req.method == "GET":
                if op == "schema":
                    if self.args.installed:
                        return route.continue_()
                    return route.fulfill(json=studio.definition())
                if op == "library":
                    return route.fulfill(json=dict(ok=True, result=[]))
                if op == "instances":
                    if self.args.replay or not self.args.installed:
                        pids = [3201] if self.args.replay else []
                        return route.fulfill(
                            json=dict(ok=True, pids=pids, pinned=None)
                        )
                    return route.continue_()
                if op == "connection":
                    if not self.args.replay:
                        # Do not let automatic discovery touch a live project.
                        return route.fulfill(
                            json=dict(
                                ok=False,
                                error=dict(
                                    code="BRIDGE_OFFLINE",
                                    message="本机文件测试",
                                ),
                            )
                        )
                    return route.fulfill(
                        json=dict(
                            ok=True,
                            bridge=dict(pid=3201, version="1.5.0"),
                            project=self.session,
                            result=dict(
                                open=True, writable=False, name="只读回放 QA", dirty=self.dirty
                            ),
                        )
                    )
            if self.args.replay and req.method == "POST" and op == "execute":
                body = req.post_data_json
                assert req.headers.get("x-petrel-pid") == "3201"
                assert (
                    body.get("read_only") is True
                    and body["project"] == self.session
                )
                assert all(step["op"] in SAFE for step in body["steps"])
                with patch.object(client, "_request_once", self.dispatch):
                    reply = pipeline.execute(
                        body["steps"], body["project"], read_only=True
                    )
                if self.change_flag and any(s["op"]=="cases.status" for s in body["steps"]):
                    self.change_flag=False
                    self.dirty=True
                return route.fulfill(json=reply)
            self.errors.append("unexpected request " + op)
            return route.abort()
        if self.args.host and req.method == "GET":
            return route.continue_()
        return route.abort()

    def button(self, name):
        return self.root.get_by_role("button", name=name, exact=True)

    def click(self, name):
        self.button(name).click()

    def field(self, name):
        pane = self.root if name == "流程名称" else self.view
        return pane.get_by_label(name, exact=True)

    def capture(self, name):
        self.page.screenshot(
            path=str(self.out / (name + ".png")), animations="disabled"
        )

    def output(self, filename, button="导出所选时段 CSV"):
        with self.page.expect_download() as info:
            self.click(button)
        path = self.out / (filename + ".csv")
        info.value.save_as(str(path))
        with path.open(encoding="utf-8-sig", newline="") as stream:
            rows = list(csv.DictReader(stream))
        self.payloads[filename] = dict(
            size=path.stat().st_size,
            sha256=sha256(path.read_bytes()).hexdigest(),
            rows=len(rows),
        )
        return rows

    def expect_chart(self, vectors, label):
        expect(self.view.locator(".sim-plot svg")).to_be_visible(timeout=60000)
        expect(self.view.locator(".sim-stats")).to_have_count(vectors)
        expect(self.view.locator(".sim-title h2")).to_contain_text(label)
        expect(self.view.locator(".sim-working")).to_have_count(0)

    def assert_compact_chart(self):
        settle_layout(self.root)
        for el in (
            self.root,
            self.view,
            self.view.locator(".sim-layout"),
            self.view.locator(".sim-details"),
        ):
            assert el.evaluate("e=>e.scrollWidth<=e.clientWidth+2"), str(el)
        # Check all four labels and the actual drawn SVG elements. Checking
        # only the outer panel misses clipped end dates in a resized sidebar.
        errors = self.root.evaluate("""el=>{
            const group=el.querySelector('.sim-head [role=group]'),
              buttons=[...group.querySelectorAll('button')], errors=[];
            if(buttons.length!==4)errors.push('missing source');
            buttons.forEach(b=>{
              if(!b.clientWidth||b.scrollWidth>b.clientWidth+1)errors.push(b.textContent);
            });
            const charts=el.querySelectorAll('.sim-page:not([hidden]) .sim-plot svg');
            if(!charts.length)errors.push('missing graph');
            for(const chart of charts) {
                const box=chart.getBoundingClientRect();
                const times=[];
                for(const node of chart.querySelectorAll('text,path')) {
                    const r=node.getBoundingClientRect();
                    if(r.left<box.left-1||r.right>box.right+1 ||
                       r.top<box.top-1||r.bottom>box.bottom+1) {
                       errors.push([node.tagName,node.textContent,Math.round(r.left-box.left),
                                    Math.round(r.right-box.right)]);
                    }
                    if(node.matches('svg > text'))times.push(r);
                }
                for(let i=1;i<times.length;i++){
                    const a=times[i-1],b=times[i];
                    if(a.right>b.left&&a.bottom>b.top)errors.push('overlapping ticks');
                }
            }
            return errors;
        }""")
        assert not errors, errors

    def narrow(self, name):
        self.page.set_viewport_size({"width": 390, "height": 844})
        self.page.wait_for_function(
            "() => document.querySelector('.pt-sim').clientWidth < 600"
        )
        self.assert_compact_chart()
        self.view.locator(".sim-details").scroll_into_view_if_needed()
        self.capture(name)
        # The host's sidebar leaves as little as 192 px of content during
        # transitions. Exercise the same width deterministically after settling.
        previous = self.root.evaluate("e=>e.style.maxWidth")
        try:
            self.root.evaluate("e=>e.style.maxWidth='224px'")
            self.assert_compact_chart()
            assert self.root.locator(".pt-sim").evaluate(
                "e=>e.clientWidth<=194"
            )
            self.root.locator(".sim-plot").first.scroll_into_view_if_needed()
            self.capture(name + "-panel")
        finally:
            self.root.evaluate("(e,v)=>e.style.maxWidth=v", previous)
            self.page.set_viewport_size({"width": 1580, "height": 970})
            settle_layout(self.root)

    def ocean_native(self):
        # Replay only the separately captured actual values and dates.
        # Selection, charts, conversions and CSV are the mounted workbench.
        self.field("模拟方案").select_option("E")
        self.click("检查状态与结果")
        all_rows = self.replayed["E"]["curves"]
        for cat, length in (("FIELD", 30), ("QAINJ", 24), ("QAPROD", 24)):
            if cat != "FIELD":
                self.field("单井精确名称").fill(cat)
                self.click("查此井")
            rows = [v for v in all_rows if v["category"] == cat]
            assert len(rows) == length
            for v in rows:
                code = v["keyword"]
                self.field("搜索结果指标").fill(code)
                expect(self.view.locator(".sim-items button")).to_have_count(1)
                self.click("查看曲线")
                self.expect_chart(1, code)
                unit = self.field("显示单位")
                factors = unit.locator("option").count()
                if v["file_unit"] == "BARSA":
                    assert factors == 3
                if factors > 1:
                    unit.select_option("1")
                if code == "WSTAT":
                    assert factors == 1
                    expect(self.view.locator(".sim-states")).to_contain_text("状态码 3")
                    expect(self.view.locator(".sim-states")).to_contain_text("7 点")
                if code == "WPI":
                    assert factors == 1
                    expect(self.view).to_contain_text("请核实采液指数 WPI 的量纲")
                    if cat == "QAPROD":
                        self.capture("ocean-native-wpi")
                if code == "WWIR" and cat == "QAINJ":
                    assert factors == 2
                    self.capture("ocean-native-injection")
                records = self.output(f"ocean-native-{code}-{cat}")
                assert len(records) == 8
                for j, row in enumerate(records):
                    assert row["date"] == v["dates"][j] and row["keyword"] == code
                    assert row["metric"] == v["metric"] and row["unit"] == "unverified"
                    assert row["category"] == ("FIELD" if cat == "FIELD" else "WELL:" + cat)
                    assert float(row["raw"]) == v["raw"][j]
                    if factors > 1:
                        assert math.isclose(float(row["display"]), v["e100"][j], rel_tol=1e-7, abs_tol=1e-9)
                    else:
                        assert float(row["display"]) == v["raw"][j]

    def ocean(self):
        self.click("读取方案目录")
        self.field("模拟方案").select_option("N")
        self.click("检查状态与结果")
        expect(
            self.view.get_by_text("工程未保存且无输出路径", exact=False)
        ).to_be_visible()
        self.field("模拟方案").select_option("V")
        self.click("检查状态与结果")
        expect(
            self.view.get_by_text("空间结果可能单独存在", exact=False)
        ).to_be_visible()
        self.field("模拟方案").select_option("R")
        self.click("检查状态与结果")
        expect(
            self.view.get_by_text("方案正在运行", exact=False)
        ).to_be_visible()
        assert self.ops["cases.results"] == 0
        if self.args.ocean_pair:
            self.ocean_native()
        self.field("模拟方案").select_option("H")
        self.click("检查状态与结果")
        self.field("搜索结果指标").fill("FPR")
        self.click("查看曲线")
        self.expect_chart(1, "平均压力")
        expect(self.view.locator(".sim-stats")).to_contain_text(
            "4,968 个有效点"
        )
        self.field("显示单位").select_option("1")
        self.capture("ocean-pressure")
        csv = self.output("history-ocean-pressure")
        row = next(
            c
            for c in self.replayed["H"]["curves"]
            if c["metric"] == "PRESSURE" and c["category"] == "FIELD"
        )
        assert len(csv) == len(row["dates"])
        for r, d, v in zip(csv, row["dates"], row["raw"], strict=True):
            assert r["date"] == d and float(r["raw"]) == v
            assert r["unit"] == "unverified" and math.isclose(
                float(r["display"]), v / 1e5
            )
        self.field("模拟方案").select_option("F")
        self.click("检查状态与结果")
        self.field("搜索结果指标").fill("FPR")
        self.click("加入对比")
        self.expect_chart(2, "平均压力")
        self.capture("ocean-overlay")
        for code in ("NCPRLINS", "NLINEARP", "MSUMLINP", "MLINEARP"):
            self.field("搜索结果指标").fill(code)
            expect(self.view.locator(".sim-items button")).to_have_count(1)
            self.click("查看曲线")
            self.expect_chart(1, "压力迭代次数")
            expect(self.field("显示单位").locator("option")).to_have_count(1)
        self.field("搜索结果指标").fill("压力迭代次数")
        expect(self.view.locator(".sim-items button")).to_have_count(4)
        self.capture("ocean-pressure-iterations")
        rows = self.output("ocean-pressure-iterations")
        original = next(
            c for c in self.replayed["F"]["curves"]
            if c["metric"] == "NUMBER_PRESSURE_ITERATIONS"
        )
        assert len(rows) == len(original["raw"])
        for r, raw in zip(rows, original["raw"], strict=True):
            assert r["keyword"] == "MLINEARP" and r["unit"] == "unverified"
            assert float(r["display"]) == float(r["raw"]) == raw
        self.field("单井精确名称").fill("no-such-well")
        self.click("查此井")
        expect(self.view.get_by_role("alert")).to_contain_text(
            "SERIES_NOT_UNIQUE"
        )
        self.field("单井精确名称").fill("BS82-2")
        self.click("查此井")
        self.field("搜索结果指标").fill("WBHP")
        self.click("查看曲线")
        self.expect_chart(1, "井底压力")
        expect(self.view.locator(".sim-stats")).to_contain_text(
            "2,872 个有效点"
        )
        expect(
            self.view.get_by_text("所选时段均为零", exact=False)
        ).to_be_visible()
        self.capture("ocean-well")
        self.narrow("ocean-mobile")
        self.click("将完整曲线统计加入工作台")
        cards = self.root.locator(".pt-step")
        expect(cards).to_have_count(2)
        expect(cards.nth(1)).to_contain_text("引用第 1 步")
        self.field("流程名称").fill("Recovery — full series QA")
        self.click("保存")
        expect(
            self.root.get_by_text("已保存到此浏览器", exact=False)
        ).to_be_visible()
        self.click("我的草稿")
        self.root.locator(".pt-saved").get_by_role(
            "button", name="打开", exact=True
        ).click()
        self.click("只读运行")
        expect(self.root.locator(".pt-result")).to_contain_text(
            "全曲线统计", timeout=60000
        )
        expect(self.root.locator(".pt-result")).to_contain_text("零值 2872")
        self.capture("ocean-reused")
        self.click("数模与后处理")
        self.expect_chart(1, "井底压力")
        self.field("搜索结果指标").fill("WSTAT")
        self.click("查看曲线")
        self.expect_chart(1, "井状态")
        expect(self.view.locator(".sim-states")).to_contain_text("状态码 3")
        expect(self.view.locator(".sim-states")).to_contain_text("2872 点")
        self.click("将完整曲线统计加入工作台")
        expect(cards).to_have_count(4)
        expect(cards.last).to_contain_text("引用第 3 步")
        self.click("只读运行")
        expect(self.root.locator(".pt-result")).to_contain_text(
            "井状态码采样点数", timeout=60000
        )
        expect(self.root.locator(".pt-result")).to_contain_text("3 × 2872")
        self.capture("ocean-states")
        self.click("数模与后处理")
        self.expect_chart(1, "井状态")
        self.change_flag = True
        before = self.ops.copy()
        self.click("复查当前方案")
        expect(self.view.get_by_role("alert")).to_contain_text("PROJECT_READ_PAUSED")
        assert self.ops == before + Counter({"cases.status":1})
        expect(self.view.locator(".sim-plot")).to_have_count(0)
        self.capture("ocean-guard")
        self.click("仅复查工程状态")
        expect(self.view.get_by_text("已复查 · 工程有未保存状态")).to_be_visible()
        assert self.ops == before + Counter({"cases.status":1})
        expect(self.button("读取方案目录")).to_be_enabled()

    def local(self):
        self.click("本机摘要")
        pick = self.field("本机摘要文件")
        hx, fx = [self.snapshot / n / n for n in (H, F)]
        pick.set_input_files(
            [hx.with_suffix(".SMSPEC"), fx.with_suffix(".S0001")]
        )
        expect(self.view.get_by_role("alert")).to_contain_text("缺少与")
        pick.set_input_files(
            [hx.with_suffix(s) for s in (".SMSPEC", ".S0001", ".S0003")]
        )
        expect(self.view.get_by_role("alert")).to_contain_text(
            "报告号重复或不连续"
        )
        for i, stem in enumerate([hx, fx]):
            files = [
                stem.with_suffix(".SMSPEC"),
                *sorted(
                    stem.parent.glob(stem.name + ".S[0-9][0-9][0-9][0-9]")
                ),
            ]
            pick.set_input_files(files)
            expect(self.view.locator(".sim-status")).to_contain_text(
                ("4,968" if not i else "2,872") + " 个时点", timeout=120000
            )
            expect(self.view.locator(".sim-error")).to_have_count(0)
            if not i:
                self.field("搜索结果指标").fill("WWGPR BS80-1")
                self.click("查看曲线")
                self.expect_chart(1, "湿气产率")
                expect(self.view.locator(".sim-basis")).to_contain_text(
                    "GRAT 用第 6 项气量，按井核对 WGPR"
                )
                expect(self.view.locator(".sim-basis")).to_contain_text(
                    "WGRA 用第 13 项湿气量，按井核对 WWGPR"
                )
                self.field("搜索结果指标").fill("WGPR BS80-1")
                self.click("加入对比")
                expect(self.view.get_by_role("alert")).to_contain_text(
                    "SERIES_INCOMPATIBLE"
                )
                self.expect_chart(1, "湿气产率")
            else:
                self.field("搜索结果指标").fill("WWGPR")
                expect(self.view.locator(".sim-directory")).to_contain_text(
                    "没有 WWGPR 列"
                )
                expect(self.button("查看曲线")).to_have_count(0)
            self.field("搜索结果指标").fill("FPR")
            self.click("查看曲线" if not i else "加入对比")
            self.expect_chart(i + 1, "平均压力")
            if not i:
                self.capture("history-local")
        expect(self.view.locator(".sim-status")).to_contain_text("XM_UGS_SEED")
        expect(self.view.locator(".sim-diff")).to_contain_text(
            "没有共同采样时刻"
        )
        self.capture("local-comparison")
        self.field("显示单位").select_option("1")
        all_rows = self.output("local-pressure")
        assert Counter(r["case"] for r in all_rows) == {H: 4968, F: 2872}
        assert all(
            r["keyword"] == "FPR" and r["unit"] == "BARSA" for r in all_rows
        )
        assert all(
            math.isclose(float(r["display"]), float(r["raw"]) / 10)
            for r in all_rows
        )
        assert float(all_rows[4967]["raw"]) == 274.4791564941406
        assert float(all_rows[-1]["raw"]) == 211.12100219726562
        self.field("开始日期").fill("2026-09-06")
        self.field("截止日期").fill("2026-09-09")
        short = self.output("local-selected")
        assert len(short) == 31 and short[0]["case"] == H
        assert all(
            "2026-09-06" <= row["date"][:10] <= "2026-09-09" for row in short
        )
        self.field("开始日期").fill("2026-09-10")
        expect(self.button("导出所选时段 CSV")).to_be_disabled()
        self.click("全部时段")
        self.field("搜索结果指标").fill("FGPR")
        self.click("加入对比")
        expect(self.view.get_by_role("alert")).to_contain_text(
            "SERIES_INCOMPATIBLE"
        )
        self.click("查看曲线")
        self.expect_chart(1, "产气速率")
        expect(self.view.locator(".sim-basis")).to_contain_text("FWGPR")
        expect(self.view.locator(".sim-basis")).to_contain_text(
            "全场气量看 FGPR，湿气量看 FWGPR"
        )
        self.capture("rate-basis")
        self.narrow("local-mobile")
        self.click("动态场切片")
        section = self.root.locator(".pt-slice")
        section.locator("input[type=file]").set_input_files(
            [
                fx.with_suffix(s)
                for s in (".INIT", ".EGRID", ".X0070", ".X0390")
            ]
        )
        expect(section.locator("canvas")).to_be_visible(timeout=120000)
        expect(section.locator(".pt-slice-status")).to_contain_text("46,750")
        self.capture("local-slice")
        self.click("计算日志")
        self.field("选择 PRT 日志").set_input_files(fx.with_suffix(".PRT"))
        expect(self.view.locator(".pt-log")).to_contain_text(
            "Final cpu 行", timeout=120000
        )
        expect(self.view.locator(".pt-log")).to_contain_text("77")
        self.capture("local-log")
        well_logs = self.view.locator(".pt-log-wells")
        expect(well_logs).to_contain_text("231")
        well_logs.get_by_role("button", name="无法流动关井 · 1").click()
        entry = self.view.locator(".pt-log-event")
        expect(entry).to_have_count(1)
        for text in ("HK6", "注入井", "无法注入", "398796", "398797", "334 天", "#335"):
            expect(entry).to_contain_text(text)
        expect(self.view.locator(".pt-log-step")).to_contain_text("#335")
        self.field("筛选井控井名").select_option("HK6")
        self.field("筛选井控类型").select_option("change")
        switched = entry.filter(has_text="390062")
        expect(switched).to_contain_text("GAS → BHP")
        switched.click()
        expect(self.view.locator(".pt-log-step")).to_contain_text("#327")
        self.field("筛选井控类型").select_option("blocked")
        entry.click()
        expect(self.view.locator(".pt-log-step")).to_contain_text("#335")
        link = self.view.locator(".pt-log-samples")
        expect(link).to_contain_text(F)
        self.click("核对同井时点")
        expect(link.locator("thead")).to_contain_text("其后首点 · 后续报告末点")
        for date in ("2027-08-06", "2027-08-07", "2027-08-08"):
            expect(link.locator("thead")).to_contain_text(date)
        states = link.locator("tr").filter(has_text="WSTAT").locator("td")
        assert states.all_inner_texts() == ["2 · 注入", "3 · 关井", "3 · 关井"]
        for name, raw in (
            ("WBHP", [305, 305.01947021484375, 0]),
            ("WGIR", [1532.435546875, 0, 0]),
        ):
            cells = link.locator("tr").filter(has_text=name).locator("td")
            assert [float(v) for v in cells.evaluate_all("a=>a.map(e=>e.title)")] == raw
        expect(link).to_contain_text("零井底压力不能代表地层压力")
        link.scroll_into_view_if_needed()
        self.capture("well-samples")
        self.page.set_viewport_size({"width": 390, "height": 844})
        settle_layout(self.root)
        link.scroll_into_view_if_needed()
        for elem in (self.view, self.view.locator(".pt-log"), link):
            assert elem.evaluate("e => e.scrollWidth <= e.clientWidth+2"), str(elem)
        assert link.locator(".pt-log-window").evaluate(
            "e=>e.scrollWidth <= e.clientWidth + 1 && e.querySelector('tbody th').clientWidth >= e.clientWidth - 4"
        )
        expect(link.locator("tbody td").first).to_have_attribute("data-sample", re.compile("2027-08-06"))
        link.evaluate("""e=>{
            const host=e.closest('.pt-log');
            host.scrollTop += e.getBoundingClientRect().top - host.getBoundingClientRect().top - 5;
        }""")
        self.capture("well-samples-mobile")
        self.page.set_viewport_size({"width": 1580, "height": 970})
        settle_layout(self.root)
        self.click("改选本机摘要")
        self.field("本机算例").select_option(label=H)
        self.click("计算日志")
        expect(link.locator("table")).to_have_count(0)
        self.click("核对同井时点")
        expect(link.get_by_role("alert")).to_contain_text("算例名不同")
        expect(link.locator("table")).to_have_count(0)
        self.click("改选本机摘要")
        self.field("本机算例").select_option(label=F)
        self.click("计算日志")
        expect(link.get_by_role("alert")).to_have_count(0)
        self.click("核对同井时点")
        expect(link.locator("table")).to_be_visible()
        self.click("收起核对")
        entry.scroll_into_view_if_needed()
        self.capture("well-blocked")
        self.page.set_viewport_size({"width": 390, "height": 844})
        settle_layout(self.root)
        entry.scroll_into_view_if_needed()
        for elem in (self.view, self.view.locator(".pt-log"), entry):
            assert elem.evaluate("e => e.scrollWidth <= e.clientWidth+2"), str(elem)
        self.capture("well-blocked-mobile")
        self.page.set_viewport_size({"width": 1580, "height": 970})
        settle_layout(self.root)
        self.field("筛选井控井名").select_option("HK7")
        expect(link).to_have_count(0)
        expect(entry).to_have_count(0)
        self.field("筛选井控类型").select_option("change")
        assert entry.count() > 0
        assert all("HK7" in row for row in entry.all_inner_texts())
        self.field("筛选诊断").select_option("messages")
        expect(self.view.locator(".pt-log-filters")).to_contain_text("364")
        expect(self.field("筛选井控井名")).to_have_count(0)
        self.field("筛选诊断").select_option("wells")
        expect(self.field("筛选井控井名")).to_have_value("")
        expect(self.view.locator(".pt-log-filters")).to_contain_text("231")
        self.click("本机摘要")
        self.expect_chart(1, "产气速率")
        self.click("工作台")
        self.click("数模与后处理")
        self.expect_chart(1, "产气速率")

    def trial(self, report):
        details = json.loads(report.read_text("utf-8-sig"))
        label, reference = details["job"], details["source_case"]
        assert label in ("LJHQA3D", "LJHQA92D", "LJHQC390") and reference in (
            H,
            F,
        )
        directory = report.parent / "jobs" / label
        assert not directory.is_symlink()
        status = json.loads((directory / "exit.json").read_text("utf-8-sig"))
        assert status["solver_complete"] and status["code"] == 0
        for suffix, digest in details["new_summary_sha256"].items():
            assert (
                sha256((directory / (label + suffix)).read_bytes()).hexdigest()
                == digest
            )
        paired = details["equal_timestamps"]
        self.field("本机算例").select_option(label=reference)
        self.field("搜索结果指标").fill("FPR")
        self.click("查看曲线")
        self.expect_chart(1, "平均压力")
        self.field("本机摘要文件").set_input_files(
            [
                directory / (label + ".SMSPEC"),
                *sorted(directory.glob(label + ".S[0-9][0-9][0-9][0-9]")),
            ]
        )
        expect(self.view.locator(".sim-status")).to_contain_text(
            f"{paired['actual_samples']:,} 个时点", timeout=120000
        )
        expect(self.view.locator(".sim-error")).to_have_count(0)
        if label == "LJHQA92D":
            expect(self.view.locator(".sim-status")).to_contain_text("预留列")
            self.field("搜索结果指标").fill("WBHP")
            rows = self.view.locator(".sim-items button")
            expect(rows).to_have_count(14)
            expect(
                self.view.locator(".sim-items button:disabled")
            ).to_have_count(13)
            expect(
                self.view.locator(".sim-items button:enabled")
            ).to_contain_text("BS80-1")
        self.field("搜索结果指标").fill("FPR")
        self.click("加入对比")
        self.expect_chart(2, "平均压力")
        expect(self.view.locator(".sim-diff")).to_contain_text(
            f"有效配对 {paired['pairs']}"
        )
        self.field("显示单位").select_option("1")
        self.click("共同日期")
        expect(self.field("截止日期")).to_have_value(
            details["last_actual"][:10]
        )
        self.click("查看差值图")
        expect(self.view.locator(".sim-diff svg path")).to_have_attribute(
            "d", re.compile("^M")
        )
        rows = self.output(label + "-paired", "导出同刻差值 CSV")
        assert len(rows) == paired["pairs"] > 0
        ref = paired["field"]["FPR"]
        for row in rows:
            assert row["base"] == reference and row["comparison"] == label
            assert (
                row["base_date"] == row["comparison_date"]
                and row["original_unit"] == "BARSA"
            )
            assert float(row["comparison_raw"]) - float(
                row["base_raw"]
            ) == float(row["delta_raw"])
            assert math.isclose(
                float(row["delta_display"]), float(row["delta_raw"]) / 10
            )
        differences = [float(row["delta_raw"]) for row in rows]
        assert (
            max(map(abs, differences)) == ref["max_abs"]
            and differences[-1] == ref["last_delta"]
        )
        assert math.isclose(
            math.sqrt(sum(x * x for x in differences) / len(differences)),
            ref["rms"],
        )
        self.view.locator(".sim-diff").scroll_into_view_if_needed()
        self.capture(label + "-comparison")
        self.narrow(label + "-mobile")
        self.click("收起差值图")
        self.click("全部时段")
        self.click("移除")
        self.expect_chart(1, "平均压力")
        expect(self.view.locator(".sim-diff")).to_have_count(0)
        well = "BS80-1" if reference == H else "HK6"
        self.field("本机算例").select_option(label=reference)
        self.field("搜索结果指标").fill("WSTAT " + well)
        self.click("查看曲线")
        self.expect_chart(1, "井状态")
        self.field("本机摘要文件").set_input_files(
            [
                directory / (label + ".SMSPEC"),
                *sorted(directory.glob(label + ".S[0-9][0-9][0-9][0-9]")),
            ]
        )
        expect(self.view.locator(".sim-status")).to_contain_text(
            f"{paired['actual_samples']:,} 个时点", timeout=120000
        )
        expect(self.field("本机算例").locator("option:checked")).to_have_text(label)
        self.field("搜索结果指标").fill("WSTAT " + well)
        self.click("加入对比")
        self.expect_chart(2, "井状态")
        expect(self.view.locator(".sim-diff")).to_contain_text("状态不同")
        expect(self.view.locator(".sim-diff")).not_to_contain_text("平均差")
        evidence = json.loads(
            (report.parent / (label + "-all.json")).read_text("utf-8-sig")
        )
        status = evidence["curves"]["results"]["WSTAT:" + well]
        records = self.output(label + "-states", "导出同刻井状态 CSV")
        assert len(records) == status["paired"] == len(rows)
        assert sum(r["match"] == "0" for r in records) == status["different"]
        for r in records:
            assert r["category"] == well and r["base_date"] == r["comparison_date"]
            assert r["match"] == str(int(r["base_state"] == r["comparison_state"]))
        self.capture(label + "-states")
        self.click("移除")

    def tiny(self, failure, success):
        """Two closed 2x2x2 E100 outputs. Both processes returned zero."""
        def stem(path):
            receipt=json.loads((path/"exit.json").read_text("utf-8-sig"))
            assert receipt["case"]=="TINY100" and receipt["code"]==0 and receipt["unchanged"]
            return path/"TINY100"
        original, fixed = stem(failure), stem(success)
        assert not original.with_suffix(".S0001").exists()
        self.click("计算日志")
        panel=self.view.locator(".pt-log")
        picker=self.field("选择 PRT 日志")
        picker.set_input_files(original.with_suffix(".PRT"))
        expect(panel.locator(".pt-log-state")).to_contain_text("检测到运行错误")
        expect(panel.locator(".pt-log-state")).to_contain_text("RVCONSTT")
        expect(panel.locator(".pt-log-summary").first).to_contain_text("错误 1")
        error=panel.locator(".pt-log-event").filter(has_text="RVCONSTT")
        expect(error).to_have_count(1)
        expect(error).to_contain_text("2024-01-01")
        assert "TINY100" not in panel.inner_text()
        self.capture("e100-rejected")
        picker.set_input_files(fixed.with_suffix(".PRT"))
        expect(panel.locator(".pt-log-state")).to_contain_text("需复核")
        expect(panel.locator(".pt-log-step")).to_contain_text("#1 · 2024-01-04 · 第 3 天")
        expect(panel.locator(".pt-log-summary").first).to_contain_text("错误 0")
        expect(panel.locator(".pt-log-event")).to_contain_text("未定义井")
        assert "RVCONSTT" not in panel.inner_text()
        self.capture("e100-complete")
        self.click("本机摘要")
        pick=self.field("本机摘要文件")
        pick.set_input_files([original.with_suffix(".SMSPEC")])
        expect(self.view.get_by_role("alert")).to_contain_text("缺少与")
        pick.set_input_files([fixed.with_suffix(s) for s in (".SMSPEC",".S0001")])
        expect(self.view.locator(".sim-status")).to_contain_text("模拟器代码 100")
        expect(self.view.locator(".sim-status")).to_contain_text("3 个时点")
        self.field("搜索结果指标").fill("FPR")
        self.click("查看曲线")
        self.expect_chart(1,"平均压力")
        rows=self.output("tiny-pressure")
        assert [r["date"][:10] for r in rows] == ["2024-01-01","2024-01-02","2024-01-04"]
        assert all(r["unit"]=="BARSA" and abs(float(r["raw"])-150)<0.01 for r in rows)
        self.capture("e100-pressure")
        self.click("动态场切片")
        section=self.root.locator(".pt-slice")
        section.locator("input[type=file]").set_input_files(
            [fixed.with_suffix(s) for s in (".INIT",".X0000",".X0001")]
        )
        expect(section.locator(".pt-slice-model")).to_contain_text("2 × 2 × 2")
        expect(section.locator("canvas")).to_be_visible()
        self.capture("e100-slice")

    def close_summary(self, name):
        """Release one in-memory selection. Never touch its files or Petrel."""
        listing = self.field("本机算例")
        options = listing.locator("option")
        before = options.all_text_contents()
        assert before.count(name) == 1
        listing.select_option(label=name)
        expect(listing.locator("option:checked")).to_have_text(name)
        self.click("移除")
        expect(options).to_have_count(len(before) - 1)
        assert options.all_text_contents() == [s for s in before if s != name]
        expect(self.view.get_by_role("alert")).to_have_count(0)

    def pulse(self, reference, native=False):
        """Independent 8-cell, 2-well case. Verify actual browser exports."""
        doc = json.loads(reference.read_text("utf-8-sig"))
        assert doc["name"] == ("TINY100" if native else "PULSE1")
        prefix = "native-pulse-" if native else "pulse-"
        folder = reference.parent / "jobs" / ("PULSE2" if native else "PULSE1")
        receipt = json.loads((folder / "exit.json").read_text("utf-8-sig"))
        assert receipt["unchanged"] and receipt["terminal"] and not receipt["code"]
        assert not any(receipt["counts"].values())
        for name, info in receipt["outputs"].items():
            assert Path(name).name == name
            src = folder / name
            assert sha256(src.read_bytes()).hexdigest() == info["sha256"]
        stem = folder / doc["name"]
        self.click("计算日志")
        panel = self.view.locator(".pt-log")
        self.field("选择 PRT 日志").set_input_files(stem.with_suffix(".PRT"))
        expect(panel.locator(".pt-log-state")).to_contain_text("已见终止记录")
        expect(panel.locator(".pt-log-state")).not_to_contain_text("需复核")
        expect(panel.locator(".pt-log-step")).to_contain_text("#6 · 2024-01-13 · 第 12 天")
        expect(panel.locator(".pt-log-wells")).to_contain_text("2 口井 · 8 条")
        self.click("查看井控事件")
        entries = panel.locator(".pt-log-event")
        expect(entries).to_have_count(8)
        for i, event in enumerate(doc["events"]):
            entry = entries.nth(i)
            for term in (event["well"], str(event["line"]), event["date"]):
                expect(entry).to_contain_text(term)
            entry.click()
            expect(panel.locator(".pt-log-step")).to_contain_text(
                f"#{event['following']} ·"
            )
        self.field("筛选井控井名").select_option("QAINJ")
        for kind, size, label in (
            ("open", 2, "开井 · 水量控制"),
            ("close", 1, "关井"),
            ("change", 1, "井控切换 至 BHP"),
        ):
            self.field("筛选井控类型").select_option(kind)
            expect(entries).to_have_count(size)
            expect(entries.first).to_contain_text(label)
        entries.first.click()
        expect(panel.locator(".pt-log-step")).to_contain_text("#5 · 2024-01-12")
        self.capture(prefix + "events")

        self.click("本机摘要")
        selected = [stem.with_suffix(".SMSPEC")] + sorted(folder.glob(stem.name + ".S[0-9]*"))
        expect(self.button("选择文件")).to_be_enabled()
        if native and self.args.tiny:
            # The two valid TINY100 exports deliberately share a basename,
            # but hold different cases. A duplicate must not replace the first.
            listing = self.field("本机算例")
            before = listing.locator("option").all_text_contents()
            current = listing.input_value()
            self.field("本机摘要文件").set_input_files(selected)
            expect(self.view.get_by_role("alert")).to_contain_text("已打开同名结果")
            assert listing.input_value() == current
            assert listing.locator("option").all_text_contents() == before
            self.capture("duplicate-summary")
            listing.select_option(label=stem.name)
            expect(self.view.locator(".sim-status")).to_contain_text("3 个时点")
            self.close_summary(stem.name)
        expect(self.button("选择文件")).to_be_enabled()
        self.field("本机摘要文件").set_input_files(selected)
        expect(self.view.locator(".sim-status")).to_contain_text("8 个时点")
        expect(self.field("本机算例").locator("option:checked")).to_have_text(stem.name)
        expect(self.view.locator(".sim-working")).to_have_count(0)
        self.click("计算日志")
        link = panel.locator(".pt-log-samples")
        expect(link).to_contain_text(stem.name)
        self.click("核对同井时点")
        expect(link.locator("thead")).to_contain_text("2024-01-12")
        cols = doc["columns"]
        for name in ("WBHP", "WWIR"):
            cells = link.locator("tr").filter(has_text=name).locator("td")
            values = [float(t) for t in cells.evaluate_all("a=>a.map(e=>e.title)")]
            assert values == cols[name + ":QAINJ"]["values"][-3:]
        link.scroll_into_view_if_needed()
        self.capture(prefix + "bhp-samples")
        self.field("筛选井控类型").select_option("close")
        entries.first.click()
        expect(link.locator("table")).to_have_count(0)
        self.click("核对同井时点")
        states = link.locator("tr").filter(has_text="WSTAT").locator("td")
        assert states.all_inner_texts() == ["2 · 注入", "3 · 关井", "2 · 注入"]
        self.capture(prefix + "shut-samples")
        self.click("本机摘要")
        for keyword, label in (
            ("WOPR:QAPROD", "产油速率"),
            ("WWIR:QAINJ", "注水速率"),
            ("WSTAT:QAPROD", "井状态"),
            ("WSTAT:QAINJ", "井状态"),
            ("WBHP:QAINJ", "井底压力"),
            ("WBHP:QAPROD", "井底压力"),
        ):
            code, well = keyword.split(":")
            self.field("搜索结果指标").fill(code + " " + well)
            self.click("查看曲线")
            self.expect_chart(1, label)
            records = self.output(prefix + code + "-" + well)
            assert len(records) == len(cols["TIME"]["values"]) == 8
            assert [float(row["raw"]) for row in records] == cols[keyword]["values"]
            assert all(row["keyword"] == code and row["case"] == stem.name for row in records)
            assert all(well in row["category"] for row in records)
            if code == "WSTAT":
                assert all(row["unit"] == "" and row["display_unit"] == "井状态码（原值）" for row in records)
                expect(self.view.locator(".sim-states")).to_contain_text("3 · 关井")
                expect(self.view.locator(".sim-states")).to_contain_text("7 点")
                expect(self.view.locator(".sim-stats")).not_to_contain_text("样本均值")
                path = self.view.locator(".sim-plot path").get_attribute("d")
                assert "V" in path and "L" not in path
                self.view.locator(".sim-table summary").click()
                expect(self.view.locator(".sim-table tbody")).to_contain_text("3 · 关井")
                self.view.locator(".sim-table summary").click()
                if well == "QAINJ":
                    self.capture(prefix + "state")
                    self.narrow(prefix + "state-mobile")
            assert [row["date"][:10] for row in records] == [
                f"2024-01-{int(day)+1:02d}" for day in cols["TIME"]["values"]
            ]
        self.field("搜索结果指标").fill("WBHP QAINJ")
        self.click("加入对比")
        self.expect_chart(2, "井底压力")
        self.capture(prefix + "pressure")
        self.click("动态场切片")
        block = self.root.locator(".pt-slice")
        block.locator("input[type=file]").set_input_files(
            [stem.with_suffix(".INIT")] + sorted(folder.glob(stem.name + ".X[0-9]*"))
        )
        expect(block.locator(".pt-slice-model")).to_contain_text(stem.name)
        expect(block.locator(".pt-slice-model")).to_contain_text("7 份报告")
        block.get_by_role("combobox", name="报告与日期", exact=True).select_option("6")
        block.get_by_role("combobox", name="动态场", exact=True).select_option("SWAT")
        expect(block.locator("canvas")).to_be_visible()
        expect(block.locator(".pt-slice-status")).to_contain_text("8 / 8")
        hi = block.locator(".pt-slice-ticks [title]").last
        expect(hi).to_have_attribute("title", re.compile(r"^0\.20"))
        values = doc["reports"][-1]["SWAT"]["raw"]
        assert float(hi.get_attribute("title")) in [max(values[:4]), max(values[4:])]
        self.capture(prefix + "slice")

    def compare_pulses(self, reference, other):
        """Keep different templates separate. Only compare equal well and dates."""
        base = json.loads(reference.read_text("utf-8-sig"))
        alt = json.loads(other.read_text("utf-8-sig"))
        self.click("本机摘要")
        for keyword, label in (
            ("WSTAT:QAINJ", "井状态"),
            ("WOPR:QAPROD", "产油速率"),
            ("WWIR:QAINJ", "注水速率"),
            ("WBHP:QAINJ", "井底压力"),
        ):
            code, well = keyword.split(":")
            for i, item in enumerate((base, alt)):
                self.field("本机算例").select_option(label=item["name"])
                self.field("搜索结果指标").fill(f"{code} {well}")
                self.click("查看曲线" if i == 0 else "加入对比")
                self.expect_chart(i + 1, label)
            is_state = code == "WSTAT"
            panel = self.view.locator(".sim-diff")
            expect(panel).to_contain_text("有效配对 8")
            if is_state:
                expect(panel).to_contain_text("状态相同 8 · 状态不同 0")
                expect(self.button("查看差值图")).to_have_count(0)
            else:
                self.click("查看差值图")
                expect(panel.locator("svg path")).to_have_attribute("d", re.compile("^M"))
            records = self.output(
                "pair-" + code + "-" + well,
                "导出同刻井状态 CSV" if is_state else "导出同刻差值 CSV",
            )
            assert len(records) == 8
            for i, row in enumerate(records):
                assert row["base"] == base["name"] and row["comparison"] == alt["name"]
                assert row["category"] == well and row["base_date"] == row["comparison_date"]
                assert row["keyword"] == code
                a, b = (doc["columns"][keyword]["values"][i] for doc in (base, alt))
                if is_state:
                    assert row["match"] == "1" and a == b
                    assert a == float(row["base_state"]) == float(row["comparison_state"])
                else:
                    assert float(row["base_raw"]) == a
                    assert float(row["comparison_raw"]) == b
                    assert float(row["delta_raw"]) == b - a
            panel.scroll_into_view_if_needed()
            self.capture("pair-" + code)
            if not is_state:
                self.click("收起差值图")

    def run(self):
        with sync_playwright() as pw:
            browser = pw.chromium.launch()
            page = browser.new_page(
                locale="zh-CN",
                viewport=dict(width=1580, height=970),
                service_workers="block",
                accept_downloads=True,
            )
            page.add_init_script("""
              localStorage.setItem('qwenpaw-last-used-agent','petrel');
              sessionStorage.setItem('qwenpaw-agent-storage', JSON.stringify({state:{selectedAgent:'petrel'},version:0}));
            """)
            page.set_default_timeout(20000)
            page.route("**/*", self.guard)
            page.on("pageerror", lambda e: self.errors.append(str(e)[:200]))
            page.on(
                "dialog",
                lambda d: d.accept() if "新建" in d.message else d.dismiss(),
            )
            self.page, self.root = page, page.locator(".pt-root")
            self.view = self.root.locator(".sim-page:not([hidden])")
            try:
                page.goto(
                    BASE + "/petrel",
                    wait_until="domcontentloaded",
                    timeout=60000,
                )
                expect(self.button("数模与后处理")).to_be_enabled(
                    timeout=60000
                )
                if self.args.installed:
                    assert self.verified_asset
                if self.args.replay:
                    self.root.get_by_title("新建空白流程").click()
                self.click("数模与后处理")
                if self.args.replay:
                    self.ocean()
                if self.snapshot:
                    self.local()
                    for trial in self.args.trial:
                        self.trial(trial)
                if self.args.tiny:
                    self.tiny(*self.args.tiny)
                if self.snapshot and (self.args.pulse or self.args.native_pulse):
                    self.click("本机摘要")
                    if self.args.tiny:
                        expect(self.button("选择文件")).to_be_disabled()
                    for label in (H, F):
                        self.close_summary(label)
                    expect(self.button("选择文件")).to_be_enabled()
                if self.args.pulse:
                    self.pulse(self.args.pulse)
                if self.args.native_pulse:
                    self.pulse(self.args.native_pulse, native=True)
                    if self.args.pulse:
                        self.compare_pulses(self.args.pulse, self.args.native_pulse)
                assert not self.errors, self.errors
                evidence = dict(
                    host=self.args.host,
                    installed=self.args.installed,
                    checked_asset=self.verified_asset,
                    replay=bool(self.args.replay),
                    synthetic_status=bool(self.args.replay),
                    ocean_pair=bool(self.args.ocean_pair),
                    e100_pair=bool(self.args.tiny),
                    e100_flow=bool(self.args.pulse),
                    e100_native=bool(self.args.native_pulse),
                    duplicate_summary_recovered=bool(self.args.tiny and self.args.native_pulse),
                    local_files=bool(self.snapshot),
                    real_project_requests=0,
                    writes=0,
                    replay_ops=dict(self.ops),
                    csv=self.payloads,
                )
                (self.out / "evidence.json").write_text(
                    json.dumps(evidence, indent=2), "utf8"
                )
                print("PASS", evidence, flush=True)
            except Exception:
                self.capture("failure")
                print("FAIL", self.errors[:3], self.ops, flush=True)
                raise
            finally:
                browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--host", action="store_true")
    parser.add_argument("--installed", action="store_true")
    parser.add_argument("--snapshot", type=Path, help="isolated .sim snapshot")
    parser.add_argument(
        "--replay",
        type=Path,
        nargs=2,
        help="two captured Ocean curves.json files",
    )
    parser.add_argument(
        "--trial",
        type=Path,
        action="append",
        default=[],
        help="completed rerun comparison JSON beside jobs/",
    )
    parser.add_argument("--tiny",type=Path,nargs=2,help="two private closed E100 folders, failed followed by corrected")
    parser.add_argument("--pulse", type=Path, help="independent PULSE1 reference JSON")
    parser.add_argument("--native-pulse", type=Path, help="independent PairF / PULSE2 reference JSON")
    parser.add_argument("--ocean-pair", type=Path, help="captured E100 Ocean pair, with --replay")
    args = parser.parse_args()
    if args.ocean_pair and not args.replay:
        parser.error("Supply --replay with --ocean-pair")
    if args.trial and not args.snapshot:
        parser.error("Supply --snapshot with --trial")
    if not (args.snapshot or args.replay or args.tiny or args.pulse or args.native_pulse):
        parser.error("Select --snapshot, --replay, --tiny or --pulse/--native-pulse")
    args.host = args.host or args.installed
    ReadOnlyPage(args).run()
