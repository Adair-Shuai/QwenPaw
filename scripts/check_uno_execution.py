# -*- coding: utf-8 -*-
"""Run Uno's five-step mission with a real loopback model and verify exports."""
import argparse
import asyncio
import hashlib
import io
import json
import logging
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import time
from uuid import uuid4
from xml.etree.ElementTree import fromstring
from zipfile import ZipFile

from check_uno_board import _model_requests
from check_uno_missions import GOAL
from check_uno_review import local_test_model
from uno_fixture import PROJECT, host

BASE = "/api/uno/missions"
EXPECTED = [
    ("research", "", []),
    ("write", "default", [1]),
    ("write", "reviewer", [1]),
    ("synthesize", "default", [2, 3]),
    ("check", "reviewer", [4]),
]


def verify_export(extension, data):
    if extension == "md":
        content = data.decode("utf-8")
    else:
        with ZipFile(io.BytesIO(data)) as package:
            assert not package.testzip()
            expected = {
                "docx": "word/document.xml",
                "xlsx": "xl/workbook.xml",
                "pptx": "ppt/presentation.xml",
            }[extension]
            assert expected in package.namelist()
            trees = [
                fromstring(package.read(name))
                for name in package.namelist()
                if name.endswith((".xml", ".rels"))
            ]
            content = "".join("".join(tree.itertext()) for tree in trees)
    for token in ("青山项目", "18%", "21%"):
        assert token in content, (extension, token)
    assert "unrelated-owner" not in content
    return {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


async def _download_exports(api, args, url, receipt, result):
    exports = result["exports"] = {}
    for extension in ("docx", "pptx", "xlsx", "md"):
        download = await api.get(
            url + "/export/" + extension,
            params={"version": receipt["version"]},
        )
        download.raise_for_status()
        facts = verify_export(extension, download.content)
        destination = args.exports / ("uno-mission." + extension)
        destination.write_bytes(download.content)
        exports[extension] = facts
        print("EXPORT", extension, facts, flush=True)


async def exercise(api, args, calls):
    result = {
        "sha256": hashlib.sha256(args.archive.read_bytes()).hexdigest(),
        "model": args.model_id,
    }
    started = time.perf_counter()
    preview = await api.post(
        BASE + "/plan",
        json={"goal": GOAL, "language": "zh"},
    )
    preview.raise_for_status()
    steps = preview.json()["steps"]
    assert [
        (s["kind"], s["agent_id"], s["depends_on"]) for s in steps
    ] == EXPECTED, steps
    assert not calls
    print("Verified task dependencies", flush=True)
    job = uuid4().hex
    submitted = await api.post(
        BASE,
        json={
            **preview.json(),
            "request_id": job,
            "goal": GOAL,
            "language": "zh",
        },
    )
    submitted.raise_for_status()
    assert submitted.json()["id"] == job
    url = BASE + "/" + job
    last = None
    timeline = result["timeline"] = []
    async with asyncio.timeout(490):
        while True:
            response = await api.get(url)
            response.raise_for_status()
            receipt = response.json()
            assert receipt["id"] == job
            assert "unrelated-owner" not in str(receipt)
            statuses = [s["status"] for s in receipt["steps"]]
            if statuses != last:
                event = {
                    "seconds": round(time.perf_counter() - started, 2),
                    "statuses": statuses,
                    "model_calls": len(calls),
                }
                timeline.append(event)
                print("PROGRESS", event, flush=True)
                last = statuses
            if receipt["status"] not in ("running", "queued"):
                break
            await asyncio.sleep(1.5)
    result["receipt"] = receipt
    result["model_calls"] = len(calls)
    result["overlap_observed"] = any(
        t["statuses"][1:3] == ["running"] * 2 for t in timeline
    )
    args.report.write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    assert receipt["status"] == "completed", [
        s["code"] for s in receipt["steps"]
    ]
    assert receipt["completed"] == 5
    steps = receipt["steps"]
    assert all(
        s["output"].strip()
        and s["attempt"] == 1
        and s["status"] == "completed"
        for s in steps
    )
    assert all(token in steps[0]["output"] for token in ("18%", "21%"))
    assert {i["agent_id"] for i in steps[0]["items"]} == {
        "default",
        "reviewer",
    }
    assert all(not s["items"] for s in steps[1:]) and len(calls) == 4
    await _download_exports(api, args, url, receipt, result)
    assert len(calls) == 4
    return result


async def launch(stage, args, key):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, _, _headers):
        with local_test_model(stage, args.model_url, args.model_id, key):
            with _model_requests() as calls:
                return await exercise(api, args, calls)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--model-id", required=True)
    parser.add_argument("--model-url", required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--exports", type=Path, required=True)
    key = os.environ.pop("UNO_REVIEW_TEST_KEY", "")
    options = parser.parse_args()
    options.archive = options.archive.resolve(strict=True)
    options.dist = options.dist.resolve(strict=True)
    options.exports = options.exports.resolve()
    options.exports.mkdir(exist_ok=True, parents=True)
    options.report = options.report.resolve()
    options.report.parent.mkdir(exist_ok=True, parents=True)
    previous = Path.cwd()
    with TemporaryDirectory(
        prefix="uno-mission-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            outcome = asyncio.run(launch(Path(tmp).resolve(), options, key))
        finally:
            logging.shutdown()
            os.chdir(previous)
    options.report.write_text(
        json.dumps(outcome, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("UNO_REAL_MISSION_PASS", flush=True)


if __name__ == "__main__":
    main()
