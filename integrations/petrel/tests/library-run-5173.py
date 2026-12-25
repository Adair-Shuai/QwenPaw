"""Run an explicitly chosen, strictly local, saved model in the actual workbench."""

import hashlib
import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

LOCAL = [
    "geology.wells",
    "geology.trajectories",
    "geology.logs",
    "geology.surfaces",
    "geology.constraints",
    "geology.grid",
    "geology.properties",
    "geology.qc",
    "geology.export",
]


def read(path):
    return json.loads(path.read_bytes())


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def compare(original, current, peer=None):
    old = read(original / "run.json")
    new = read(current / "run.json")
    assert new["fingerprint"] == old["fingerprint"]
    assert new["params"] == old["params"]
    assert current.parent == (peer or original).parent
    assert current != original and current != peer
    if peer:
        assert new["dataset"] == old["dataset"] == read(peer / "run.json")["dataset"]
        assert new["hashes"] == old["hashes"] and len(old["hashes"]) == 22
    assert new["run_id"] == current.name and new["stage"] == "export"
    report = {}
    for name, expected in old["hashes"].items():
        assert Path(name).name == name and name not in (".", "..")
        key = current / name
        source = original / name
        assert digest(source) == expected
        assert new["hashes"][name] == digest(key)
        if expected == new["hashes"][name]:
            continue
        if name.endswith(".tsv"):
            now = key.read_bytes().split(b"\n", 1)
            before = source.read_bytes().split(b"\n", 1)
            assert len(now) == 2 and now[1] == before[1]
            assert now[0].endswith(
                read(current / "export.json")["batch_sha256"].encode()
            )
            assert before[0].endswith(
                read(original / "export.json")["batch_sha256"].encode()
            )
            report[name] = "exchange group header only"
        elif name.endswith(".json"):
            a, b = read(source), read(key)
            for doc in (a, b):
                doc.pop("parent", None)
                if name == "export.json":
                    doc.pop("batch_names")
                    doc.pop("batch_sha256")
            assert a == b
            report[name] = "numeric encoding or dependent identifier only"
        else:
            raise AssertionError("Numerical export or array changed: " + name)
    return report


def run(args):
    doc = read(args.document)
    ref = args.reference.resolve(strict=True)
    saved = read(ref / "run.json")
    target = saved["dataset"]
    indices = doc["breakpoints"]
    peer = args.workspace_peer.resolve(strict=True) if args.workspace_peer else None
    if peer:
        # The reference came from a separate workspace. Bind the live output
        # to a known batch's sibling directory and require every byte to match.
        anchor = read(peer / "run.json")
        assert peer.name == anchor["run_id"] and anchor["stage"] == "export"
        assert (
            anchor["dataset"] == target
            and anchor["fingerprint"] == saved["fingerprint"]
        )
        assert not any(s["params"].get("checkpoint") for s in doc["steps"])
        assert ref.parent != peer.parent and len(saved["hashes"]) == 22
        for file, expected in saved["hashes"].items():
            assert (ref / file).resolve(strict=True).parent == ref
            assert digest(ref / file) == expected
    assert [s["op"] for s in doc["steps"]] == LOCAL
    assert all(s["params"]["dataset"] == target for s in doc["steps"])
    assert indices and sorted(set(indices)) == indices
    errors, sent, received = [], [], []
    args.output.mkdir(parents=True, exist_ok=False)
    with sync_playwright() as lib:
        browser = lib.chromium.launch(headless=True)
        page = browser.new_page(
            viewport={"width": 1630, "height": 1100},
            locale="zh-CN",
            service_workers="block",
        )
        page.set_default_timeout(50000)

        def guard(route):
            req = route.request
            path = urlsplit(req.url).path.rsplit("/api/petrel/", 1)[-1]
            if req.method == "GET" and path in (
                "schema",
                "library",
                "datasets",
                "model/report",
                "model/preview",
                "instances",
                "connection",
            ):
                return route.continue_()
            if req.method == "POST" and path in ("plan", "debug"):
                body = req.post_data_json
                if body.get("steps") == doc["steps"]:
                    if path == "plan":
                        return route.continue_()
                    if body.get("read_only") is True and body["index"] == len(sent) + 1:
                        sent.append(body["index"])
                        return route.continue_()
            errors.append(path)
            return route.abort()

        def observe(resp):
            if urlsplit(resp.url).path.endswith("/api/petrel/debug"):
                payload = resp.json()
                if payload.get("ok"):
                    received.append(payload)
                else:
                    errors.append(payload.get("error", {}).get("code"))

        page.on("pageerror", lambda e: errors.append(str(e)[:130]))
        page.on("response", observe)
        page.on("dialog", lambda d: (errors.append(d.type), d.dismiss()))
        page.route("**/api/petrel/**", guard)
        page.goto("http://127.0.0.1:5173/petrel", wait_until="domcontentloaded")
        root = page.locator(".pt-root")
        btn = lambda name: root.get_by_role("button", name=name, exact=True)
        status = root.locator(".pd-state")
        try:
            btn("我的草稿").click(timeout=95000)
            item = root.locator(".pl-record").filter(has_text=doc["name"])
            item.get_by_role("button", name="载入工作台").click()
            expect(root.locator(".pt-step")).to_have_count(9)
            btn("校验流程").click()
            expect(root.locator(".pt-result")).to_contain_text("参数校验通过")
            btn("按断点运行").click()
            for stop in indices:
                expect(status).to_contain_text(f"第 {stop} 步前", timeout=250000)
                assert sent == list(range(1, stop)) and len(received) == len(sent)
                root.screenshot(path=args.output / f"before-{stop}.png")
                btn(f"从第 {stop} 步继续").click()
            expect(status).to_contain_text("本次执行结束", timeout=240000)
            assert sent == list(range(1, 10)) and len(received) == 9
            assert len({r["session"] for r in received}) == 1
            assert all(r["completed"] == sent[:i] for i, r in enumerate(received, 1))
            assert received[7]["steps"][0]["result"]["passed"]
            output = Path(received[-1]["steps"][0]["result"]["directory"]).resolve(
                strict=True
            )
            assert all(
                r["steps"][0]["result"]["run_id"] == output.name for r in received
            )
            diff = compare(ref, output, peer)
            btn("查看本次结果").click()
            expect(root.locator(".pg-right .pg-id")).to_contain_text(output.name)
            expect(root.locator(".gp-view")).to_be_visible()
            assert not errors, errors
            summary = {
                "name": doc["name"],
                "steps": sent,
                "breakpoints": indices,
                "run_id": output.name,
                "compared": ref.name,
                "differences": diff,
                "read_only": True,
            }
            (args.output / "verified.json").write_text(
                json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf8"
            )
            print("PASS", doc["name"], output.name, indices)
        except BaseException:
            page.screenshot(path=args.output / "failure.png")
            print(errors, sent, len(received), root.inner_text()[-380:])
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    opt = ArgumentParser()
    opt.add_argument("--document", type=Path, required=True)
    opt.add_argument("--reference", type=Path, required=True)
    opt.add_argument(
        "--workspace-peer",
        type=Path,
        help="For a separate reference, provide a live sibling batch from the same dataset. Requires all 22 hashes to match.",
    )
    opt.add_argument("--output", type=Path, required=True)
    run(opt.parse_args())
