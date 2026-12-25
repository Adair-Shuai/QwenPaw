"""Exercise the native DSH bundle in a disposable Web profile without model access."""

import os, re, time, subprocess, psutil, pathlib
from playwright.sync_api import sync_playwright
import tempfile, json, zipfile

root = pathlib.Path(__file__).resolve().parents[2]
sandbox = tempfile.TemporaryDirectory(
    dir=root / ".codex-tmp", ignore_cleanup_errors=True
)
base = pathlib.Path(sandbox.name)
home = base / "dsh"
os.environ.update(DSH_HOME=str(home), TMP=str(base), TEMP=str(base))
cli = (
    pathlib.Path(os.getenv("LOCALAPPDATA"))
    / "Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd"
)
name = "dsh-plugin-ugsci-capacity"
with zipfile.ZipFile(root / "dist/UGSci-Capacity-Plugin-1.1.0-win64.zip") as z:
    z.extractall(base)
subprocess.run(
    [str(cli), "web", "--dump-config"], stdout=subprocess.DEVNULL, check=True
)
subprocess.run(
    [str(cli), "plugin", "--profile", "web", "add", "link:" + str(base / name)],
    check=True,
)
manifest = home / "profiles/web/package.json"
data = json.loads(manifest.read_text(encoding="utf8"))
data["dsh"]["profile"]["bundles"].append(name)
manifest.write_text(json.dumps(data), encoding="utf8")
log = base / "panel.log"


def out(s):
    print(re.sub(r"https?://[^\s]+|[A-Za-z0-9_-]{45,}", "[redacted]", s)[:300])


with log.open("wb") as f:
    p = subprocess.Popen(
        [str(cli), "web", "--no-open", "--host", "127.0.0.1", "--port", "0"],
        stdout=f,
        stderr=f,
        cwd=base,
        creationflags=subprocess.CREATE_NO_WINDOW,
    )
    try:
        for _ in range(110):
            msg = log.read_text("utf8", errors="replace")
            m = re.search(r"dsh web: (http://127\.0\.0\.1:\d+/\S+)", msg)
            if m or p.poll() != None:
                break
            time.sleep(0.2)
        if not m:
            out(msg)
            raise RuntimeError("No DSH")
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            page = browser.new_page(
                viewport={"width": 1296, "height": 820}, locale="zh-CN"
            )
            page.set_default_timeout(5000)
            page.on("pageerror", lambda e: out(str(e)))
            page.on(
                "console",
                lambda m: (
                    out(m.text) if m.type == "error" or "ugsci" in m.text else None
                ),
            )
            page.on(
                "response",
                lambda r: (
                    out(str(r.status) + " " + r.url.split("?")[0].split("/")[-1])
                    if "ugsci" in r.url or r.status >= 400
                    else None
                ),
            )
            try:
                page.goto(m[1], wait_until="domcontentloaded")
                page.wait_for_timeout(2300)
                if page.get_by_text("继续", exact=True).count():
                    page.get_by_text("继续", exact=True).last.click()
                if page.get_by_text("开始使用", exact=True).count():
                    page.keyboard.press("Escape")
                page.wait_for_timeout(500)
                panel = page.get_by_text("库容评估", exact=True).first
                panel.click(timeout=4000)
                page.wait_for_timeout(1800)
                if page.get_by_text("开始使用", exact=True).count():
                    page.mouse.click(798, 353)
                page.wait_for_timeout(350)
                assert page.locator(".uc-home").is_visible()
                page.screenshot(path=base / "panelhome.png")
                page.locator(".uc-primary").click()
                page.locator(".sc-header h2").wait_for()
                page.wait_for_timeout(500)
                page.screenshot(path=root / ".codex-tmp/capacity-build/qa-editor.png")
                field = page.locator(".sc-body .sc-field input").first
                field.fill("合成界面测试库")
                page.get_by_text("插件", exact=True).first.click()
                page.locator(".ugsci-native").wait_for(state="detached")
                panel.click()
                assert field.input_value() == "合成界面测试库"
                print("PASS navigation with edits")
                field.press("Control+s")
                page.locator(".sc-header").get_by_text("已保存", exact=False).wait_for()
                page.locator(".sc-step-text").filter(has_text="资料整理").click()
                with page.expect_response(
                    lambda r: r.url.endswith("/documents")
                    and r.request.method == "POST"
                ) as upload:
                    page.locator('input[aria-label="上传评估资料"]').set_input_files(
                        {
                            "name": "资料.csv",
                            "mimeType": "text/csv",
                            "buffer": b"name,volume\nzone,45\n",
                        }
                    )
                assert upload.value.status == 200
                print("PASS upload")
                page.locator(".uc-calculate").click()
                page.locator(".sc-step-text").filter(has_text="报告与归档").click()
                page.get_by_role("button", name="预览报告", exact=True).click()
                page.frame_locator(".sc-report-preview").locator("body").get_by_text(
                    "合成界面测试库", exact=False
                ).first.wait_for()
                with page.expect_download() as output:
                    page.get_by_role("button", name="导出 Word", exact=True).click()
                assert output.value.path().stat().st_size > 500
                print("PASS report")
                page.emulate_media(color_scheme="dark")
                page.set_viewport_size({"width": 1024, "height": 720})
                page.locator(".sc-step-text").filter(has_text="评估范围").click()
                page.wait_for_timeout(500)
                page.screenshot(path=root / ".codex-tmp/capacity-build/qa-narrow.png")
                page.locator(".uc-return").click()
                page.get_by_role("searchbox", name="搜索项目").fill("合成界面测试库")
                page.locator(".uc-list button").first.click()
                page.get_by_role("button", name="评估助手", exact=True).click()
                page.locator(".sc-assistant").wait_for()
                page.locator(".sc-assistant textarea").press("Escape")
                page.locator(".sc-assistant").wait_for(state="hidden")
                assert list(
                    (home / "extensions/ugsci-capacity/web/project-data").rglob(
                        "draft.json"
                    )
                )
                print(
                    "PASS search reopen, assistant, shortcuts and isolated project path"
                )
            finally:
                page.screenshot(path=root / ".codex-tmp/capacity-build/finalqa.png")
                browser.close()
    finally:
        if p.poll() is None:
            for x in reversed(psutil.Process(p.pid).children(recursive=True)):
                try:
                    x.terminate()
                except psutil.NoSuchProcess:
                    pass
            p.terminate()
            p.wait(5)
