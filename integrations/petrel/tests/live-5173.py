"""Read-only acceptance against an explicitly selected, empty Petrel test instance.

Start a separate Petrel session, create a blank unsaved project and pass its PID.
No writes, workflow runs, model calls, credentials or project tokens in reports.
"""

import argparse
import json
from collections import Counter
from pathlib import Path
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("Local Petrel endpoints must not redirect")


def run(pid, output):
    http = build_opener(ProxyHandler({}), NoRedirect())

    def api(path, body=None):
        req = Request(
            "http://127.0.0.1:5173/api/petrel/" + path,
            data=None if body is None else json.dumps(body).encode(),
            headers={
                "X-Petrel-Studio": "1",
                "X-Petrel-Pid": str(pid),
                "Content-Type": "application/json",
                "X-Agent-Id": "default",
            },
        )
        with http.open(req, timeout=50) as response:
            return json.load(response)

    def session():
        current = api("connection")
        if not current["ok"]:
            raise RuntimeError(current["error"])
        metadata = current["result"]
        if (
            current["bridge"]["pid"] != pid
            or not current["project"]
            or not metadata["open"]
            or metadata.get("unnamed") is not True
            or metadata["dirty"]
        ):
            raise RuntimeError(
                "Only a clean, unnamed project on the chosen PID is allowed"
            )
        return current["project"], current["bridge"]

    token, bridge = session()
    schema = api("schema")
    inventory = next(t["steps"] for t in schema["templates"] if t["id"] == "inventory")
    expected_ops = [
        "project.info",
        "wells.list",
        "grids.list",
        "surfaces.list",
        "cases.list",
        "workflows.list",
    ]
    if [s["op"] for s in inventory] != expected_ops:
        raise RuntimeError("Unexpected inventory operations")

    def read(steps, project=token):
        for step in steps:
            if step["op"] not in expected_ops + [
                "steps.list",
                "commands.list",
                "steps.describe",
                "steps.validate",
                "workflows.describe",
                "seismic.list",
                "polylines.list",
            ]:
                raise RuntimeError("Only enumerated read operations are permitted")
        return api("execute", {"steps": steps, "project": project, "read_only": True})

    def single(op, **params):
        return read([{"op": op, "params": params}])

    stale = read(inventory[:1], "invalid-test-session")
    assert not stale["ok"] and stale["error"]["code"] == "PROJECT_MISMATCH", stale
    info = read(inventory)
    assert (
        info["ok"] and len(info["steps"]) == 6 and not info["requires_confirmation"]
    ), info.get("error")
    counts = {s["op"]: len(s["result"]["items"]) for s in info["steps"][1:]}
    if any(counts[key] for key in expected_ops[1:-1]):
        raise RuntimeError("Non-empty test project")
    print("Verified stale session rejection and six-step inventory", counts, flush=True)
    for op in ("seismic.list", "polylines.list"):
        objects = single(op, limit=1)
        assert objects["ok"] and not objects["steps"][0]["result"]["items"], op
    workflows = info["steps"][-1]["result"]["items"]
    if workflows:
        template = single("workflows.describe", workflow_id=workflows[0]["id"])
        assert (
            template["ok"]
            and template["steps"][0]["result"]["id"] == workflows[0]["id"]
        )

    catalog = single("steps.list", limit=200)
    assert catalog["ok"], catalog.get("error")
    names = [entry["id"] for entry in catalog["steps"][0]["result"]["items"]]
    assert sorted(names) == sorted(schema["native_steps"]) and len(set(names)) == 60
    descriptions = {}
    for name in names:
        result = single("steps.describe", step=name)
        if result["ok"]:
            descriptions[name] = result["steps"][0]["result"]
        else:
            error = result["error"]
            if error["code"] not in ("STEP_UNAVAILABLE", "OCEAN_ERROR"):
                raise RuntimeError(error)
            descriptions[name] = {"error": {k: error[k] for k in ("code", "message")}}
    summary = Counter(
        (
            item["error"]["code"]
            if "error" in item
            else ("bindable" if item["can_bind"] else "native_inputs")
        )
        for item in descriptions.values()
    )
    print("Native parameter packages", dict(summary), flush=True)
    profile = (
        Path(__file__).resolve().parents[3]
        / "plugins/bundle/petrel/ui/src/native-inputs.json"
    )
    actual = {
        name: {
            field["name"]: (
                field["type"].split(".")[-1]
                if field["format"] == "object_id"
                else field["format"]
            )
            for field in item["fields"]
            if not field["output"]
        }
        for name, item in descriptions.items()
        if item.get("can_bind")
    }
    assert actual == json.loads(
        profile.read_bytes()
    ), "Ocean inputs differ from UI forms"
    print("Matched all direct form inputs against the live host.", flush=True)
    unbindable = []
    for name, item in descriptions.items():
        if "error" not in item and not item["can_bind"]:
            assert item["next"] == "workflows.describe" and item["reason"]
            blocked = single("steps.validate", step=name, parameters={})
            assert (
                not blocked["ok"]
                and blocked["error"]["code"] == "STEP_REQUIRES_WORKFLOW"
            ), (name, blocked.get("error"))
            unbindable.append(name)
    missing = single("steps.validate", step="GetSurfaceArea", parameters={})
    assert not missing["ok"] and missing["error"]["code"] == "INVALID_ARGUMENT"
    validated = single("steps.validate", step="RecalculateSavedSearches", parameters={})
    assert validated["ok"] and validated["steps"][0]["result"]["executed"] is False
    print(
        "Confirmed direct parameter binding refused for",
        len(unbindable),
        "native-only steps",
        flush=True,
    )
    commands = []
    for offset in range(0, 100000, 200):
        page = single("commands.list", offset=offset, limit=200)
        assert page["ok"], page.get("error")
        data = page["steps"][0]["result"]
        commands.extend(row["id"] for row in data["items"])
        if not data["has_more"]:
            break
    else:
        raise RuntimeError("Unexpected number of commands")
    assert session() == (token, bridge)
    print("Commands", len(commands), "distinct", len(set(commands)), flush=True)
    output.mkdir(parents=True, exist_ok=True)
    report = {
        "bridge": bridge,
        "read_only": True,
        "dirty_before": False,
        "dirty_after": False,
        "inventory_counts": counts,
        "stale_token_rejected": True,
        "workflow_inspected": bool(workflows),
        "native_only_validation_refusals": len(unbindable),
        "summary": dict(summary),
        "native_steps": descriptions,
        "command_count": len(commands),
        "commands": commands,
    }
    (output / "Petrel-live-catalog.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    area = descriptions["GetSurfaceArea"]
    assert area["can_bind"] and {f["name"] for f in area["fields"]} == {
        "Surface",
        "In3D",
        "Result",
    }
    assert "OCEAN_ERROR" not in summary, summary
    print("PASS same instance and project token, still clean. No mutations submitted.")


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--pid", type=int, required=True)
    args.add_argument(
        "--output", type=Path, default=Path(__file__).resolve().parents[1] / "build"
    )
    options = args.parse_args()
    run(options.pid, options.output)
