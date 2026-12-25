"""Exercise the generated offline catalog and optional 5173 draft imports. Never execute."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

SOURCE = Path(__file__).resolve().parents[3] / "plugins/bundle/petrel"


def read(file):
    return json.loads(file.read_text(encoding="utf-8-sig"))


def digest(file):
    return hashlib.sha256(file.read_bytes()).hexdigest()


def dimensions(page):
    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1")
    assert page.locator("#detail").evaluate("e=>e.scrollWidth<=e.clientWidth+1")


def try_import(browser, files, direct):
    context = browser.new_context(
        viewport={"width": 1560, "height": 990}, locale="zh-CN", service_workers="block"
    )
    p = context.new_page()
    p.add_init_script("""
      localStorage.setItem("qwenpaw-last-used-agent","petrel");
      sessionStorage.setItem("qwenpaw-agent-storage",JSON.stringify({state:{selectedAgent:"petrel"},version:0}));
    """)
    errors = []

    def guard(route):
        req = route.request
        url = urlsplit(req.url)
        key = url.path.removeprefix("/api/petrel/")
        if (url.scheme, url.netloc) != ("http", "127.0.0.1:5173"):
            errors.append("Unexpected origin")
            return route.abort()
        if req.method == "GET" and key == "connection":
            return route.abort()
        if req.method == "GET" and key == "instances":
            return route.fulfill(json={"ok": True, "pids": [], "pinned": None})
        if req.method == "GET" and key in (
            "schema",
            "library",
            "datasets",
        ):
            return route.continue_()
        errors.append(key)
        return route.abort()

    def replace(d):
        if d.type == "confirm" and "当前草稿尚未保存，确定替换" in d.message:
            return d.accept()
        errors.append(d.type)
        return d.dismiss()

    p.on("pageerror", lambda e: errors.append(str(e)[:120]))
    p.on("dialog", replace)
    p.route("**/api/petrel/**", guard)
    p.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
    root = p.locator(".pt-root")
    btn = lambda name: root.get_by_role("button", name=name, exact=True)
    try:
        for name, file in files.items():
            btn("我的草稿").click(timeout=110000)
            root.locator("input[type=file]").set_input_files(str(file))
            expect(root.locator(".pt-step")).to_have_count(1)
            expect(root.locator(".pt-step-title > span:last-child")).to_have_text(name)
            expect(root.locator(".pt-inspector h3")).to_have_text(name)
            expect(root.locator(".pt-breakpoint.on")).to_have_count(1)
            expect(root.locator(".pt-step")).not_to_contain_text("查看步骤参数")
            if name in direct:
                expect(root.get_by_label("原生工作流 ID", exact=True)).to_have_count(0)
                if direct[name]:
                    expect(root.locator(".pt-native-form")).to_be_visible()
                else:
                    expect(root.locator(".pt-inspector")).to_contain_text(
                        "无需额外参数"
                    )
            else:
                expect(root.get_by_label("原生工作流 ID", exact=True)).to_have_value("")
            if name in (
                "ConvertHorizonToSurface",
                "FaciesModeling",
                "DepthConvert3DGrid",
            ):
                root.screenshot(path=file.parent.parent / (name + "-5173.png"))
                btn("移除").click()
                expect(root.locator(".pt-step")).to_have_count(0)
                btn("撤销").click()
                expect(root.locator(".pt-step-title > span:last-child")).to_have_text(
                    name
                )
                expect(root.locator(".pt-breakpoint.on")).to_have_count(1)
            assert not errors, errors
    except BaseException:
        print("Import failed", name, errors)
        p.screenshot(path=file.parent.parent / "failure-5173.png")
        raise
    finally:
        context.close()
    print("5173 tested", len(files), "draft imports, delete and undo", flush=True)


def test(args):
    root = args.catalog.resolve(strict=True)
    out = args.output
    out.mkdir(parents=True, exist_ok=False)
    drafts = out / "drafts"
    drafts.mkdir()
    registry = read(root.parent / "Petrel-tools.json")
    direct = read(SOURCE / "ui/src/native-inputs.json")
    files = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": 1450, "height": 940},
            locale="zh-CN",
            accept_downloads=True,
            service_workers="block",
            color_scheme="light",
        )
        p = context.new_page()
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)[:180]))
        p.on(
            "console",
            lambda m: errors.append(m.text[:180]) if m.type == "error" else None,
        )
        p.on(
            "request",
            lambda req: (
                errors.append("Request outside file")
                if not req.url.startswith(("file:", "blob:"))
                else None
            ),
        )
        p.set_default_timeout(10000)
        by = lambda name: p.locator("#" + name)
        btn = lambda name: p.get_by_role("button", name=name, exact=True)
        item = by("items").locator(".item")
        choice = by("detail")
        try:
            p.goto(root.as_uri())
            expect(by("summary")).to_have_text("60 项")
            expect(item).to_have_count(50)
            dimensions(p)
            p.screenshot(path=out / "native.png")
            btn("下一页").click()
            expect(item).to_have_count(10)
            btn("上一页").click()
            for key, count in (("direct", 16), ("workflow", 44)):
                by("filter").select_option(key)
                expect(item).to_have_count(count)
                for i in range(count):
                    item.nth(i).click()
                    name = choice.locator(".code").inner_text()
                    assert name not in files and name in registry["native_steps"]
                    assert (name in direct) == (key == "direct")
                    if name in direct:
                        assert choice.locator(".spec code").all_text_contents() == list(
                            direct[name]
                        )
                    with p.expect_download() as d:
                        btn("下载节点草稿").click()
                    assert d.value.suggested_filename == name + ".json"
                    file = drafts / d.value.suggested_filename
                    d.value.save_as(file)
                    doc = read(file)
                    assert doc["name"] == name and doc["breakpoints"] == [1]
                    if key == "direct":
                        assert doc["steps"] == [
                            {
                                "op": "steps.run",
                                "params": {"step": name, "parameters": {}},
                            }
                        ]
                        assert "workflowSteps" not in doc
                    else:
                        assert doc["steps"] == [
                            {
                                "op": "workflows.run",
                                "params": {"workflow_id": "", "bindings": {}},
                            }
                        ]
                        assert doc["workflowSteps"] == {"1": name}
                    files[name] = file
                    dimensions(p)
                    assert not errors, errors
            assert files.keys() == registry["native_steps"].keys()
            btn("重置").click()
            by("query").fill("相建模")
            expect(choice).to_contain_text("FaciesModeling")
            expect(choice).to_contain_text("workflow_id")
            btn("查找注册声明").click()
            expect(choice).to_contain_text("Workstep FaciesModeling")
            btn("FaciesModeling").click()
            btn("查看 workflows.run").click()
            expect(choice).to_contain_text("petrel_workflows_run")
            btn("重置").click()
            total = len(registry["tools"])
            assert total >= 53 and {
                "petrel_experience", "petrel_edit_preview", "petrel_experiment"
            } <= registry["tools"].keys()
            expect(by("summary")).to_have_text(f"{total:,} 项")
            seen = set()
            for i in range(total):
                if i and i % 50 == 0:
                    btn("下一页").click()
                    expect(item).to_have_count(min(total - i, 50))
                item.nth(i % 50).click()
                tool = choice.locator(".code").inner_text()
                assert tool not in seen
                seen.add(tool)
                expected = registry["tools"][tool]
                if expected.get("operation") in ("commands.check", "commands.invoke"):
                    expect(choice).to_contain_text("可能触发未保存标记")
                expect(choice).to_contain_text(expected["description"])
                assert choice.locator(".spec code").all_text_contents() == list(
                    expected["input_schema"].get("properties", {})
                )
                dimensions(p)
            assert seen == registry["tools"].keys()
            by("query").fill("same_k_radius_m")
            expect(choice).to_contain_text("petrel_geology_properties")
            p.screenshot(path=out / "tool.png")
            by("sections").get_by_role("button", name="Ocean").click()
            expect(by("summary")).to_have_text("43,472 项")
            by("filter").select_option("Type")
            expect(by("summary")).to_have_text("5,726 项")
            assert by("library").locator("option").count() == 41
            by("filter").select_option("Property")
            by("library").select_option("Slb.Ocean.Petrel.Well")
            by("query").fill("WorkingTrajectory")
            expect(choice).to_contain_text("System.Object WorkingTrajectory")
            dimensions(p)
            p.screenshot(path=out / "ocean.png")
            by("query").fill("no-match-with-<script>")
            expect(by("summary")).to_have_text("0 项")
            expect(choice).to_contain_text("没有匹配项")
            btn("重置").click()
            by("query").fill("Borehole Transform3")
            expect(choice).to_contain_text("Transform3")
            p.emulate_media(color_scheme="dark")
            dimensions(p)
            p.screenshot(path=out / "dark.png")
            p.set_viewport_size({"width": 375, "height": 820})
            dimensions(p)
            for i in (2, 1, 0):
                by("sections").locator("button").nth(i).click()
                item.first.click()
                dimensions(p)
            p.screenshot(path=out / "phone.png", full_page=True)
            btn("查看数据来源").click()
            expect(by("origin")).to_be_visible()
            for f in ("Petrel-tools.json", "Petrel-Ocean-2022.2.tsv"):
                expect(by("origin")).to_contain_text(digest(root.parent / f))
            btn("知道了").click()
            assert not errors, errors
            print(
                f"PASS catalog, 60 downloads, {total} tools, search, filters, responsive, offline",
                flush=True,
            )
        except BaseException:
            print("Errors", errors)
            p.screenshot(path=out / "failure.png")
            raise
        finally:
            context.close()
        if args.workbench:
            try_import(browser, files, direct)
        browser.close()
    result = {
        "sha256": digest(root),
        "workbench": args.workbench,
        "tools": sorted(seen),
        "templates": {s: digest(f) for s, f in files.items()},
        "direct": sorted(direct),
        "executed": False,
        "catalog_network": 0,
    }
    with (out / "verified.json").open("x", encoding="utf8") as fp:
        json.dump(result, fp, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("catalog", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "--workbench",
        action="store_true",
        help="Import each download into an isolated 5173 browser profile",
    )
    test(parser.parse_args())
