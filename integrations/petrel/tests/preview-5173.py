"""Render an isolated grid readback using the 5173 host's React and page shell."""

import argparse
import hashlib
import json
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tempfile
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
UI = ROOT / "plugins/bundle/petrel/ui"


def bundle():
    wrapper = """
import css from "./style.css";
import {GeoPreview} from "./GeoPreview.jsx";
const qp=window.QwenPaw, React=qp.host.React;
const api=(path,agent)=>fetch(qp.host.getApiUrl("/petrel/"+path)).then(r=>r.json());
function Page(){
  return <div className="pt-root"><style>{css}</style><div style={{width:"100%",maxWidth:760,margin:"auto"}}>
    <GeoPreview api={api} agent="test-agent" dataset="geo-0123456789abcdef" runId="test-run"/>
  </div></div>
}
qp.route.add("petrel",{id:"petrel.studio",path:"/petrel",component:Page,meta:{
  domain:"workspace",title:"Petrel 建模",scope:"agent",layout:"workbench",navigation:"rail"
}});
"""
    script = """
const esbuild=require(require.resolve("esbuild",{paths:[require("path").resolve("../../../../console")]}));
esbuild.build({stdin:{contents:require("fs").readFileSync(0,"utf-8"),loader:"jsx",resolveDir:process.cwd()+"/src"},
bundle:true,write:false,format:"iife",loader:{".css":"text"},charset:"utf8"})
.then(r=>process.stdout.write(r.outputFiles[0].contents))
"""
    return subprocess.check_output(
        ["node", "-e", script], input=wrapper.encode(), cwd=UI
    )


def verified_batch(directory, read_preview):
    info = json.loads((directory / "run.json").read_bytes())
    for stage in ("wells", "grid", "surfaces", "constraints", "properties"):
        key = stage + ".npz"
        file = directory / key
        assert file.is_file() and not file.is_symlink()
        assert info["hashes"][key] == hashlib.sha256(file.read_bytes()).hexdigest()
    return read_preview(directory)


def inspect_volume(page, root, data, output, tag):
    page.set_viewport_size({"width": 1480, "height": 1100})
    toggle = root.get_by_role("button", name=re.compile("三维块体检查"))
    toggle.click()
    block = root.locator(".g3-inspector")
    canvas = block.locator("canvas")
    expect(canvas).to_be_visible()
    field = lambda name: block.get_by_label(name, exact=True)
    button = lambda name: block.get_by_role("button", name=name, exact=True)

    def settle():
        page.evaluate(
            "()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))"
        )

    def check_image():
        settle()
        return canvas.evaluate("""c=>{
          const px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          let pixels=0,hash=0;
          for(let p=0;p<px.length;p+=4)if(px[p+3]){
            pixels++;
            hash=Math.imul(31,hash)+px[p]+px[p+1]*256+px[p+2]*65536|0;
          }
          return [pixels,hash];
        }""")

    def slider(title, value):
        field(title).evaluate(
            """(el,value)=>{
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);
          el.dispatchEvent(new Event('input',{bubbles:true}));
        }""",
            value,
        )

    count = sum(v is not None for v in data["porosity_pct"])
    expect(block).to_contain_text(f"保留 {count:,} 个活动单元")
    init = check_image()
    assert init[0] > 18000, init
    if output:
        block.screenshot(path=str(output / f"{tag}-3d.png"))
    canvas.scroll_into_view_if_needed()
    box = canvas.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 68, y + 15, steps=6)
    page.mouse.up()
    assert check_image() != init
    canvas.press("Home")
    assert check_image() == init
    canvas.press("+")
    assert check_image()[0] > init[0]
    canvas.press("Home")
    slider("深度夸张", 18)
    assert check_image() != init
    field("三维着色属性").select_option("lith")
    before = check_image()
    field("三维着色属性").select_option("poro")
    assert check_image() != before
    button("重置视图").click()
    button("俯视").click()
    settle()
    # Pick a filled interior pixel of the actual top surface, away from
    # the direction glyph and scale bar. Verify the shared I/J/K readout.
    px, py = canvas.evaluate("""c=>{
      const w=c.width,h=c.height,buf=c.getContext("2d").getImageData(0,0,w,h).data;
      for(let y=Math.round(h*.3);y<h*.8;y+=2)
        for(let x=Math.round(w*.25);x<w*.8;x+=2){
          const p=y*w+x;
          if([p,p-4,p+4,p-4*w,p+4*w].every(k=>buf[4*k+3]))return [x/c.width,y/c.height]
        }
      throw Error("No selectable top face");
    }""")
    canvas.click(position={"x": box["width"] * px, "y": box["height"] * py})
    expect(block.locator(".g3-reading")).to_contain_text("选中")
    ijk = re.search(
        r"I (\d+) · J (\d+) · K (\d+)", block.locator(".g3-reading").inner_text()
    )
    i, j, k = map(int, ijk.groups())
    expect(root.locator(".gp-readout")).to_contain_text(ijk.group(0))
    nx, ny = len(data["i"]), len(data["j"])
    p = (k - 1) * nx * ny + data["j"].index(j) * nx + data["i"].index(i)
    value = data["porosity_pct"][p]
    assert value is not None
    actual = float(
        re.search(r"孔隙度 ([0-9.]+)%", block.locator(".g3-reading").inner_text())[1]
    )
    assert abs(actual - value) <= 0.00051

    button("重置视图").click()
    field("剖切方向").select_option("i")
    position = nx // 2
    slider("剖切位置", position)
    kept = sum(
        v is not None and n % nx <= position for n, v in enumerate(data["porosity_pct"])
    )
    expect(block).to_contain_text(f"保留 {kept:,} 个活动单元")
    assert check_image() != init
    if output:
        block.screenshot(path=str(output / f"{tag}-cut.png"))
    field("剖切方向").select_option("j")
    field("保留范围").select_option("one")
    slider("剖切位置", ny // 2)
    jcount = sum(
        v is not None and n // nx % ny == ny // 2
        for n, v in enumerate(data["porosity_pct"])
    )
    expect(block).to_contain_text(f"保留 {jcount:,} 个活动单元")
    field("剖切方向").select_option("k")
    field("保留范围").select_option("one")
    slider("剖切位置", data["nz"] - 1)
    kcount = sum(v is not None for v in data["porosity_pct"][-nx * ny :])
    expect(block).to_contain_text(f"保留 {kcount:,} 个活动单元")
    page.set_viewport_size({"width": 412, "height": 1030})
    page.wait_for_function("""()=>{
      const x=document.querySelector('.g3-inspector');
      return x.clientWidth>245 && x.clientWidth<412 && x.scrollWidth<=x.clientWidth+2
    }""")
    if output:
        block.screenshot(path=str(output / f"{tag}-mobile.png"))
    toggle.click()
    expect(root.locator("canvas")).to_have_count(2)
    print(
        f"PASS {tag}: {count} active, I/J/K cuts {kept}/{jcount}/{kcount}, camera and property readback"
    )


def run(output, batches=()):
    fixture = runpy.run_path(
        str(ROOT / "tests/unit/plugins/petrel/test_geo_preview.py")
    )
    with tempfile.TemporaryDirectory() as temp:
        fixture["model"](Path(temp))
        data = fixture["read_preview"](Path(temp))
    script = bundle()
    errors = []
    calls = []

    def guard(route):
        uri = urlsplit(route.request.url)
        if (
            route.request.method != "GET"
            or not uri.path.endswith("/model/preview")
            or parse_qs(uri.query)
            != {"dataset": ["geo-0123456789abcdef"], "run_id": ["test-run"]}
        ):
            errors.append(uri.path)
            return route.abort()
        calls.append(uri.path)
        return route.fulfill(json={"ok": True, "result": data})

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1480, "height": 1100},
            locale="zh-CN",
            service_workers="block",
        )
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route(
            "**/*",
            lambda r: (
                r.continue_()
                if urlsplit(r.request.url).hostname in ("127.0.0.1", "localhost")
                else r.abort()
            ),
        )
        page.route(
            "**/api/frontend_plugin/petrel/files/ui/dist/index.js*",
            lambda route: route.fulfill(body=script, content_type="text/javascript"),
        )
        page.route("**/api/petrel/**", guard)
        page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
        root = page.locator(".gp-view")
        charts = root.locator("canvas")
        info = root.locator(".gp-readout")
        btn = lambda n: root.get_by_role("button", name=n, exact=True)
        try:
            expect(charts).to_have_count(2, timeout=45000)
            expect(root).to_contain_text("32 × 21 × 5")
            first = charts.first.evaluate("(c)=>c.toDataURL()")
            btn("总厚度").click()
            page.wait_for_function(
                "image=>document.querySelector('.gp-view canvas').toDataURL()!==image",
                arg=first,
            )
            btn("孔隙度").click()
            btn("下一层").click()
            expect(info).to_contain_text("K 2")
            charts.first.press("ArrowRight")
            expect(info).to_contain_text("I 17")
            charts.first.press("ArrowDown")
            expect(info).to_contain_text("J 10")
            charts.last.press("ArrowDown")
            expect(info).to_contain_text("K 3")
            index = (2 * 21 + 9) * 32 + 16
            expect(info).to_contain_text(str(round(data["porosity_pct"][index], 3)))
            btn("岩性代码").click()
            expect(root.locator(".gp-sect-head")).to_contain_text("岩性代码")
            btn("断层").click()
            expect(btn("断层")).to_have_attribute("aria-pressed", "false")
            btn("断层").click()
            charts.first.hover(position={"x": 300, "y": 120})
            expect(info).to_contain_text("指向")
            charts.first.click(position={"x": 300, "y": 120})
            expect(info).to_contain_text("选中")
            # The first column has the shallowest K=1 at this station.
            # Click through the actual rendered depth interval on the section.
            section = charts.last.bounding_box()
            charts.last.click(
                position={
                    "x": section["width"] * 82 / 660,
                    "y": section["height"] * 18 / 190,
                }
            )
            expect(info).to_contain_text("I 1 · J 15 · K 1")
            charts.first.click(position={"x": 300, "y": 120})
            btn("顶面深度").click()
            if output:
                output.mkdir(parents=True, exist_ok=True)
                root.screenshot(path=str(output / "geo-preview.png"))
            page.set_viewport_size({"width": 412, "height": 1100})
            expect(charts.last).to_be_visible()
            page.wait_for_function("""()=>{
              const x=document.querySelector('.gp-view');
              return x.clientWidth>270 && x.clientWidth<412 && x.scrollWidth<=x.clientWidth+2
            }""")
            assert root.evaluate("x=>x.scrollWidth<=x.clientWidth+2")
            if output:
                root.screenshot(path=str(output / "geo-preview-412.png"))
            btn("刷新预览").click()
            expect(charts).to_have_count(2)
            inspect_volume(page, root, data, output, "fixture")
            for counter, directory in enumerate(batches, 1):
                data = verified_batch(directory, fixture["read_preview"])
                page.set_viewport_size({"width": 1480, "height": 1100})
                page.reload(wait_until="domcontentloaded")
                expect(charts).to_have_count(2, timeout=45000)
                inspect_volume(page, root, data, output, f"batch-{counter}")
            assert len(calls) >= 2 and not errors, errors
            print(
                "PASS linked map, section, layer and cell readout, overlays, mobile, isolated local NPZs"
            )
        finally:
            if errors:
                print(errors)
            browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path)
    parser.add_argument("--batch", action="append", type=Path, default=[])
    args = parser.parse_args()
    run(args.output, args.batch)
