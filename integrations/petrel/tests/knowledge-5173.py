"""Exercise mounted help filters, local-only search and opt-in scoped adviser.

Requires indexed local Petrel + Ocean API and ECLIPSE suite HTML pages.
Reads no project objects. Does not save user questions, excerpts or AI text.
"""

import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from petrel_layout import settle_layout
from playwright.sync_api import expect, sync_playwright

QUESTION = "如何核对相对渗透率和毛管压力的实验条件？"
MISS = "zzneverdocumentedzz"
SCOPE = "SCAL"


def run(opts):
    out = opts.output
    out.mkdir(parents=True, exist_ok=False)
    questions, errors, counts, queries = [], [], {}, {}
    with sync_playwright() as drv:
        browser = drv.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1560, "height": 1060},
            service_workers="block",
            locale="zh-CN",
        )
        page.set_default_timeout(95000)

        def restrict(route):
            req = route.request
            path = urlsplit(req.url).path.split("/api/petrel/")[-1]
            if req.method == "GET" and path == "connection":
                return route.fulfill(
                    json={
                        "ok": False,
                        "error": {
                            "code": "BRIDGE_OFFLINE",
                            "message": "知识库测试不连接工程。",
                        },
                    }
                )
            if req.method == "GET" and path in {
                "knowledge",
                "datasets",
                "schema",
                "instances",
                "library",
                "model/report",
                "model/history",
                "model/preview",
            }:
                return route.continue_()
            if req.method == "POST" and path == "model/advice":
                body = req.post_data_json
                if body == {"kind": SCOPE, "prompt": MISS} or (
                    opts.model and body == {"kind": SCOPE, "prompt": QUESTION}
                ):
                    questions.append(body["prompt"])
                    return route.continue_()
            errors.append(f"blocked {path}")
            return route.abort()

        page.route("**/api/petrel/**", restrict)
        page.on("dialog", lambda d: (errors.append("dialog"), d.dismiss()))
        page.on("pageerror", lambda e: errors.append(type(e).__name__))
        page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
        root = page.locator(".pt-root")
        root.get_by_role("button", name="地质建模", exact=True).click()
        card = root.locator("section.pg-card").filter(
            has=page.get_by_role("heading", name="本机知识库", exact=True)
        )
        search = card.get_by_label("手册与接口关键词", exact=True)
        sources = card.get_by_label("资料来源", exact=True)
        results = card.locator(".pg-sources details")
        ask = card.get_by_role("button", name="请 AI 解答", exact=True)

        def lookup(term, scope=""):
            search.fill(term)
            with page.expect_response(
                "**/api/petrel/knowledge?*", timeout=130000
            ) as response:
                if not counts or sources.input_value() == scope:
                    search.press("Enter")
                else:
                    sources.select_option(scope)
            payload = response.value.json()
            assert payload.get("ok"), payload.get("error", {}).get("code")
            info = payload["result"]
            assert info["kind"] == scope
            hits = info["items"]
            assert hits and (not scope or all(r["kind"] == scope for r in hits))
            if not scope and term in {
                "井分层",
                "原生步骤绑定输入",
                "断点续跑和分组交接",
                "搭建工作流时删除节点",
                "双标签草稿冲突",
                "区间调试",
                "写入结果未知",
                "连续引用",
            }:
                required = {
                    "井分层": ("Marker.Point", "Marker.MD", "不补点"),
                    "原生步骤绑定输入": ("常用操作", "对象输入"),
                    "断点续跑和分组交接": ("追加 Petrel 交接", "禁止重发"),
                    "搭建工作流时删除节点": ("重新绑定", "立即撤销", "校验本步"),
                    "双标签草稿冲突": ("另存", "不恢复工程令牌"),
                    "区间调试": ("执行前断点", "不会自动补跑"),
                    "写入结果未知": ("先只读核对", "禁止自动重发"),
                    "连续引用": ("同一个面", "三维表面积"),
                }
                assert hits[0]["kind"] == "建模检查"
                assert all(token in hits[0]["note"] for token in required[term])
            assert len(info["counts"]) >= 5
            counts.update(info["counts"])
            expect(results).to_have_count(len(hits))
            expect(sources).to_have_value(scope)
            if scope:
                expect(results.first.locator("em")).to_have_text(scope)
            queries[(scope or "全部") + " / " + term] = len(hits)

        try:
            lookup("相渗")
            expect(sources.locator("option")).to_have_count(len(counts) + 1)
            for kind, keyword in [
                ("Petrel", "分层"),
                ("", "井分层"),
                ("Petrel", "井分层"),
                ("Ocean API", "井集合"),
                ("Ocean API", "CreateMarker"),
                ("", "测井曲线"),
                ("Ocean API", "WellLogVersion"),
                ("Ocean API", "WellLogSample"),
                ("Ocean API", "SetSamples"),
                ("", "原生断层解释"),
                ("Ocean API", "FaultInterpretation"),
                ("Ocean API", "CreateFaultInterpretation"),
                ("Ocean API", "FaultInterpretationPolyline"),
                ("", "原生步骤绑定输入"),
                ("", "断点续跑和分组交接"),
                ("", "搭建工作流时删除节点"),
                ("", "双标签草稿冲突"),
                ("", "区间调试"),
                ("", "写入结果未知"),
                ("", "连续引用"),
                ("Ocean API", "PillarGridRoot"),
                ("ECLIPSE", "PVTO"),
                ("ECLIPSE 技术说明", "毛管压力"),
                ("SCHEDULE", "井控"),
                ("PVTi", "相态"),
                ("", "完井"),
                (SCOPE, "相对渗透率"),
            ]:
                lookup(keyword, kind)
            assert not questions
            for width in [1550, 360, 1320]:
                page.set_viewport_size({"width": width, "height": 930})
                settle_layout(root)
                expect(card).to_be_visible()
                assert card.evaluate(
                    "(el)=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth+1"
                )
                for item in (sources, ask, search):
                    assert item.evaluate(
                        "(el)=>el.getBoundingClientRect().right<=innerWidth+1"
                    )
                if width in (1550, 360):
                    # Capture only header and search controls, without manual titles, source or excerpts.
                    card.scroll_into_view_if_needed()
                    region = card.bounding_box()
                    card_height = (
                        card.locator(".pg-sources").bounding_box()["y"] - region["y"]
                    )
                    if 0 <= region["y"] and region["y"] + card_height <= 930:
                        page.screenshot(
                            path=out / f"help-{width}.png",
                            clip={**region, "height": card_height},
                        )
            search.fill(MISS)
            expect(results).to_have_count(0)
            with page.expect_response("**/api/petrel/model/advice") as miss:
                ask.click()
            assert miss.value.json()["error"]["code"] == "NO_REFERENCE"
            expect(card.get_by_role("alert")).to_contain_text("还未发送")
            expect(card.get_by_role("button", name="重试 AI 解答")).to_be_visible()
            assert questions == [MISS]
            resolved = {}
            if opts.model:
                search.fill(QUESTION)
                with page.expect_response(
                    "**/api/petrel/model/advice", timeout=115000
                ) as answer:
                    ask.click()
                payload = answer.value.json()
                assert payload.get("ok") and payload["executed"] is False
                result = payload["result"]
                assert result["answer"] and not result["diagnostics"]
                refs = result["references"]
                assert (
                    refs["kind"] == SCOPE
                    and refs["items"]
                    and all(hit["kind"] == SCOPE for hit in refs["items"])
                )
                expect(card.locator(".pg-book-answer")).to_be_visible()
                expect(results).to_have_count(len(refs["items"]))
                resolved = {
                    "model": result["model"],
                    "collection": SCOPE,
                    "n_hits": len(refs["items"]),
                    "answered": True,
                    "executed": False,
                }
                assert questions == [MISS, QUESTION]
                search.fill("井控")
                expect(card.locator(".pg-book-answer")).to_have_count(0)
            assert not errors, errors
            receipt = {
                "counts": counts,
                "total": sum(counts.values()),
                "queries": queries,
                "scope_miss_prevented": True,
                "adviser": resolved,
                "widths": [1550, 360, 1320],
                "writes": 0,
            }
            (out / "verified.json").write_text(
                json.dumps(receipt, ensure_ascii=False, indent=2), "utf-8"
            )
            print(
                f"OK {len(counts)} sources, {receipt['total']} entries, {len(queries)} local queries, answer {bool(resolved)}"
            )
        finally:
            browser.close()


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--model", action="store_true")
    run(parser.parse_args())
