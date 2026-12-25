"""Verify saved local workflows execute from the library on 5173.

Each explicitly selected document must match a previously verified reference
run. Only the nine local static-model operations are accepted. No connections
to a Petrel project and no raw files are sent in HTTP requests.
"""

import hashlib
import json
from argparse import ArgumentParser
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

STAGES = (
    ["wells", "trajectories", "logs", "surfaces", "constraints", "grid", "properties", "qc", "export"]
)
FILES = (
    "model.grdecl",
    "properties.csv",
    "ties.csv",
    "ocean.tsv",
    "ocean_wells.tsv",
    "ocean_grid.tsv",
)
ENDPOINT = "http://127.0.0.1:5173/api/petrel/"


def api(path, body=None):
    if path not in ("library", "plan", "execute"):
        raise ValueError(path)
    req = Request(
        ENDPOINT + path,
        data=json.dumps(body).encode("utf-8") if body is not None else None,
        headers={
            "Content-Type": "application/json",
            "X-Agent-Id": "default",
            "X-Petrel-Studio": "1",
        },
    )
    with build_opener(ProxyHandler({})).open(req, timeout=420) as handle:
        reply = json.load(handle)
    if not reply.get("ok"):
        error = reply.get("error", {})
        raise ValueError((error.get("code"), error.get("message")))
    return reply


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def hashes(folder):
    return {
        key: hashlib.sha256((folder / key).read_bytes()).hexdigest() for key in FILES
    }


def replay(document, ref, out):
    doc = read(document)
    original = read(ref / "run.json")
    source = original["dataset"]
    assert ref.name == original["run_id"] and original["stage"] == "export"
    before = {f.name: f.stat().st_mtime_ns for f in ref.iterdir()}
    checked = hashes(ref)
    assert all(original["hashes"][k] == h for k, h in checked.items())
    matches = [
        f for f in api("library")["result"] if not f["archived"] and f["doc"] == doc
    ]
    if len(matches) != 1:
        raise ValueError("Choose one matching previously saved document")
    steps = matches[0]["doc"]["steps"]
    allowed = ["geology." + k for k in STAGES]
    if [s["op"] for s in steps] != allowed or not all(
        s["params"]["dataset"] == source for s in steps
    ):
        raise ValueError("Local execution only, one dataset per flow")
    plan = api("plan", {"steps": steps})
    if plan.get("requires_confirmation") or [s["op"] for s in plan["steps"]] != allowed:
        raise ValueError("Unsafe or mismatched plan")
    reply = api("execute", {"steps": steps, "project": "", "read_only": True})
    assert reply["executed"] and not reply.get("requires_confirmation")
    events = reply["steps"]
    assert [s["op"] for s in events] == allowed
    assert all(r["index"] == i and r["ok"] for i, r in enumerate(events, 1))
    assert events[7]["result"]["passed"] and events[7]["result"]["inverted_cells"] == 0
    folder = Path(events[-1]["result"]["directory"]).resolve(strict=True)
    record = read(folder / "run.json")
    assert ref.parent == folder.parent and ref != folder
    assert record["fingerprint"] == original["fingerprint"]
    assert record["params"] == original["params"], "Plan defaults or values changed"
    assert {s["result"]["run_id"] for s in events} == {folder.name}
    assert checked == hashes(folder) == hashes(ref)
    assert all(record["hashes"][k] == h for k, h in checked.items())
    assert before == {f.name: f.stat().st_mtime_ns for f in ref.iterdir()}
    result = {
        "workflow": doc["name"],
        "revision": matches[0]["revision"],
        "source": ref.name,
        "replayed": folder.name,
        "source_unchanged": True,
        "export_hashes": checked,
        "stages": [r["op"] for r in events],
        "active": events[7]["result"]["active_cells"],
        "breakpoints": doc["breakpoints"],
        "read_only": True,
    }
    with out.open("x", encoding="utf-8") as dest:
        json.dump(result, dest, indent=2, ensure_ascii=False)
    print(doc["name"], ref.name, folder.name, "all six exports identical")


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--document", type=Path, required=True)
    parser.add_argument("--reference", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    opts = parser.parse_args()
    if opts.output.exists():
        raise FileExistsError("Choose an unused result path")
    replay(opts.document, opts.reference.resolve(strict=True), opts.output)
