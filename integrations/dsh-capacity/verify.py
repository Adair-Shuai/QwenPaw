"""Run on the installed offline payload inside a disposable profile."""
import argparse
import io
import json
import os
import queue
import subprocess
import threading
from pathlib import Path
from zipfile import ZipFile

import httpx
from playwright.sync_api import sync_playwright


def sample():
    return {
        "schema_version": 2, "case_name": "合成测试库", "cycle_id": "2025-2026",
        "start_state": "2025-10-01", "end_state": "2026-03-01",
        "pressure_basis": "absolute", "non_overlapping": True,
        "standard": {"temperature":293.15,"pressure":0.101325,"z":1,"source":"合成计量标准"},
        "book_inventory":110, "sources":{"book_inventory":"合成台账"},
        "units":[{"name":"东区","source":"合成单元边界","parameters":{
            "produced_gas":25,"injection_end_pressure":20,"injection_end_z":1,
            "evaluation_pressure":15,"evaluation_z":1,"minimum_pressure":10,
            "minimum_z":1,"maximum_pressure":22,"maximum_z":1,"temperature":320
        },"conditions":{"water_drive":"none","fluid":"dry_gas","pressure_representative":True,
            "closed_during_segment":True,"interference":"weak"}}]
    }


def verify(folder, output):
    # Redirect only the OS browser launch to the QA browser and replace paid inference.
    bootstrap = """import worker,asyncio
from tempfile import TemporaryDirectory
tmp = TemporaryDirectory()
worker.service.ROOT = worker.Path(tmp.name)
worker.webbrowser.open=lambda url:worker.bridge.send({'testUrl':url}) or True
asyncio.run(worker.main())"""
    proc = subprocess.Popen([folder/"runtime/python.exe","-B","-u","-c",bootstrap],
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd=folder)
    inbox = queue.Queue()
    def write(obj):
        proc.stdin.write((json.dumps(obj)+"\n").encode())
        proc.stdin.flush()
    def receive():
        for line in proc.stdout:
            x = json.loads(line)
            if x.get("kind") == "ask":
                response = '{"reply":"合成证据已收到","changes":[]}' if "changes" in x["prompt"] else "合成审查意见，待复核"
                write({"id":x["id"],"text":response})
            else:
                inbox.put(x)
    threading.Thread(target=receive,daemon=True).start()
    try:
        write({"action":"open","id":"open","args":{}})
        url=inbox.get(timeout=30)["testUrl"]
        assert inbox.get(timeout=5)["id"]=="open"
        host, token=url.split("#")
        assert host.startswith("http://127.0.0.1:")
        with httpx.Client(base_url=host+"storage-capacity/",trust_env=False,verify=False) as api:
            assert api.get("cases").status_code==403
            api.headers["X-Capacity"]=token
            assert len(api.get("catalog").json()["workflow"])==12
            entry=api.post("cases").json()
            path="cases/"+entry["id"]
            case=sample()
            res=api.put(path,json={"revision":1,"case":case})
            assert res.status_code==200,res.text[:180]
            upload=api.post(path+"/documents",data={"revision":"2"},files={"files":("input.csv",b"name,volume\nA,25\n","text/csv")})
            assert upload.status_code==200,upload.text[:180]
            doc=upload.json()["case"]["documents"][0]
            assert api.get(path+"/documents/"+doc["id"]+"/original").content==b"name,volume\nA,25\n"
            chat=api.post(path+"/assistant",json={"revision":3,"message":"检查资料","document_ids":[doc["id"]]})
            assert chat.status_code==200 and "合成证据已收到" in chat.text,chat.text[:140]
            rev=api.get(path).json()["revision"]
            result=api.post(path+"/evaluate",json={"revision":rev}).json()
            values={v["key"]:v["value"] for v in result["metrics"]}
            assert result["status"]=="calculated" and abs(values["effective_inventory"]-100)<1e-6,values
            review=api.post(path+"/review",json={"revision":rev})
            assert "合成审查意见" in review.text,review.text[:180]
            for fmt in ("html","md","docx","json","zip"):
                data=api.get(path+"/report?format="+fmt)
                assert data.status_code==200 and len(data.content)>100
                if fmt=="docx":
                    assert result["fingerprint"].encode() in ZipFile(io.BytesIO(data.content)).read("word/document.xml")
                if fmt=="zip":
                    assert json.loads(ZipFile(io.BytesIO(data.content)).read("evaluation.json"))["fingerprint"]==result["fingerprint"]
            print("PASS auth, 12 nodes, CSV, assistant, evaluation, review and 5 report formats")
            with sync_playwright() as pw:
                browser=pw.chromium.launch(channel="chrome",headless=True)
                page=browser.new_page(viewport={"width":1560,"height":940})
                errors=[]
                page.on("pageerror",lambda exc:errors.append(str(exc)))
                page.goto(url)
                page.locator(".sc-project-select select").select_option(entry["id"],timeout=8000)
                page.get_by_role("heading",name="合成测试库",exact=True).wait_for(timeout=6000)
                page.get_by_role("button",name="运行计算",exact=True).click()
                page.wait_for_timeout(650)
                page.screenshot(path=output)
                print("UI",page.locator("body").inner_text()[:240])
                assert not errors,errors
                assert page.locator(".sc-alert").count()==0
                page.locator(".sc-step-text").filter(has_text="报告与归档").click(timeout=4000)
                page.get_by_role("button",name="预览报告",exact=True).click(timeout=4000)
                page.frame_locator(".sc-report-preview").locator("body").get_by_text("合成测试库",exact=False).first.wait_for(timeout=5000)
                assert not errors,errors
                browser.close()
            case["units"][0]["parameters"]["evaluation_pressure"]=14
            assert api.put(path,json={"revision":rev,"case":case}).status_code==200
            assert api.get(path+"/report?format=zip").status_code==409
            print("PASS Chrome workbench, outdated report blocked")
    finally:
        proc.stdin.close()
        proc.wait(8)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("folder",type=Path)
    parser.add_argument("screenshot")
    args=parser.parse_args()
    verify(args.folder.resolve(),args.screenshot)
