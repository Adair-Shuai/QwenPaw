"""The standalone Petrel pipeline, driven through the real JSON client."""

import json
from types import SimpleNamespace

import pytest

from plugins.bundle.petrel import client, pipeline

PROJECT = "session#42"


def template(key):
    return next(t["steps"] for t in pipeline.templates() if t["id"] == key)


@pytest.fixture
def bridge(monkeypatch):
    # Disconnect process discovery and transport, leaving the actual
    # operation registry, argument validation and wire protocol in use.
    monkeypatch.setattr(client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.setattr(client, "_connected_pids", lambda: [123])
    monkeypatch.delenv("UGSCI_PETREL_PID", raising=False)
    state = SimpleNamespace(calls=[], override={})

    def transact(pid, payload, timeout):
        assert pid == 123
        frame = json.loads(payload)
        state.calls.append(frame)
        op, args = frame["op"], frame["args"]
        if op in ("surfaces.plane", "surfaces.area"):
            result = {"id": "surface#7", "area": 4000}
        elif op == "properties.derive":
            result = {"id": "property#8"}
        elif op in ("workflows.describe", "workflows.run"):
            result = {"id": args["workflow_id"]}
        else:
            result = {"items": []}
        body = {
            "v": 1,
            "id": frame["id"],
            "ok": True,
            "project": PROJECT,
            "result": result,
        }
        if op in state.override:
            body.update(state.override[op]())
        return json.dumps(body).encode() + b"\n"

    monkeypatch.setattr(client, "_transact", transact)
    return state


@pytest.mark.parametrize("key", ["inventory", "plane", "derive", "workflow"])
def test_standalone_templates_bind_one_session_and_execute(bridge, key):
    steps = template(key)
    if key in ("derive", "workflow"):
        assert not pipeline.plan(steps)["ok"]
        field = "property_id" if key == "derive" else "workflow_id"
        steps[0]["params"][field] = "selected"
        assert template(key)[0]["params"][field] == ""
    checked = pipeline.plan(steps)
    writing = key != "inventory"
    assert checked["ok"] and not checked["executed"]
    assert checked["requires_confirmation"] is writing
    assert "project" not in [k for s in checked["steps"] for k in s["params"]]
    assert pipeline.plan(checked["steps"]) == checked
    if writing:
        denied = pipeline.execute(steps, PROJECT)
        assert denied["error"]["code"] == "READ_ONLY" and not denied["executed"]
    assert not bridge.calls
    report = pipeline.execute(checked["steps"], PROJECT, read_only=not writing)
    assert report["ok"] and report["executed"] and not report["error"]
    assert PROJECT not in json.dumps(report)
    assert [s["op"] for s in report["steps"]] == [s["op"] for s in steps]
    assert [s["index"] for s in report["steps"]] == list(range(1, len(steps) + 1))
    assert len({f["id"] for f in bridge.calls}) == len(steps)
    assert [s["request_id"] for s in report["steps"]] == [f["id"] for f in bridge.calls]
    assert all(
        f["project"] == PROJECT and "project" not in f["args"] for f in bridge.calls
    )
    if key == "plane":
        assert bridge.calls[-1]["args"] == {"surface_id": "surface#7", "in_3d": False}
    if key == "derive":
        assert bridge.calls[-1]["args"]["property_id"] == "property#8"
    if key == "workflow":
        assert all(f["args"]["workflow_id"] == "selected" for f in bridge.calls)


def test_object_references_bind_inputs_without_mutating_saved_steps(bridge):
    package = {
        "step": "GetSurfaceArea",
        "parameters": {"Surface": {"$id": 1}, "In3D": True},
    }
    derive = template("derive")[0]
    derive["params"]["property_id"] = "source"
    steps = [
        template("plane")[0],
        {"op": "steps.validate", "params": package},
        {"op": "steps.run", "params": package},
        derive,
        {"op": "workflows.describe", "params": {"workflow_id": "workflow#2"}},
        {
            "op": "workflows.run",
            "params": {
                "workflow_id": {"$id": 5},
                "bindings": {
                    "Top": {"$id": 1},
                    "Base": {"$id": 1},
                    "Prop": {"$id": 4},
                    "Start": {"date": "2024-01-01"},
                    "Scale": 1.5,
                },
            },
        },
    ]
    original = json.dumps(steps)
    result = pipeline.execute(steps, PROJECT, read_only=False)
    assert result["ok"], result
    assert json.dumps(steps) == original
    for frame in bridge.calls[1:3]:
        assert frame["args"]["parameters"] == {
            "Surface": {"id": "surface#7"},
            "In3D": True,
        }
    assert bridge.calls[-1]["args"] == {
        "workflow_id": "workflow#2",
        "bindings": {
            "Top": {"id": "surface#7"},
            "Base": {"id": "surface#7"},
            "Prop": {"id": "property#8"},
            "Start": {"date": "2024-01-01"},
            "Scale": 1.5,
        },
    }


@pytest.mark.parametrize(
    "bad",
    [
        {"op": "arbitrary.call"},
        {"op": "wells.list", "params": {"limit": 0}},
        {"op": "grids.list", "params": {"project": PROJECT}},
        {"op": "cases.run", "params": {"case_id": {"$id": 1}}},
        {"op": "surfaces.area", "params": {"surface_id": {"$id": 2}}},
        {"op": "surfaces.area", "params": {"surface_id": {"$id": True}}},
        {"op": "surfaces.area", "params": {"surface_id": {"$id": 1, "unsafe": 1}}},
        {"op": "surfaces.area", "params": {"surface_id": {"$id": 0}}},
        {
            "op": "steps.run",
            "params": {"step": "GetSurfaceArea", "parameters": {"Surface": {"$id": 3}}},
        },
        {
            "op": "workflows.run",
            "params": {"workflow_id": "f", "bindings": {"X": {"$id": 2}}},
        },
        {
            "op": "workflows.run",
            "params": {"workflow_id": "f", "bindings": {"X": {"$id": 3}}},
        },
        {
            "op": "steps.validate",
            "params": {"step": "step", "parameters": {"X": {"id": {"$id": 1}}}},
        },
        {"op": "steps.describe", "params": {"step": "unknown-step"}},
        {
            "op": "steps.run",
            "params": {
                "step": "GetSurfaceArea",
                "parameters": {"Surface": {"$id": 1}, "In3D": "false"},
            },
        },
        {
            "op": "workflows.run",
            "params": {"workflow_id": "f", "bindings": {"X": "a" * 2049}},
        },
        {
            "op": "workflows.run",
            "params": {
                "workflow_id": "f",
                "bindings": {str(i): "a" * 2048 for i in range(17)},
            },
        },
    ],
)
def test_invalid_late_step_blocks_every_submission(bridge, bad):
    steps = [
        template("plane")[0],
        {"op": "surfaces.list"},
        {"op": "workflows.describe", "params": {"workflow_id": "w"}},
        bad,
    ]
    report = pipeline.execute(steps, PROJECT, read_only=False)
    assert not report["ok"] and not report["executed"] and not report["steps"]
    assert report["error"]["index"] == 4
    assert not bridge.calls


def test_strict_top_level_controls_and_input_snapshot(bridge):
    steps = template("plane")
    for bad in [None, [], [{}], [steps[0]] * 41, [dict(steps[0], project=PROJECT)]]:
        assert not pipeline.execute(bad, PROJECT, read_only=False)["ok"]
    for bad in [None, "", " ", "$project"]:
        assert not pipeline.execute(steps, bad, read_only=False)["ok"]
    for bad in [None, "false", 0]:
        assert not pipeline.execute(steps, PROJECT, read_only=bad)["ok"]
    assert not bridge.calls

    def change_original():
        steps[1]["params"]["surface_id"] = "wrong"
        return {}

    bridge.override["surfaces.plane"] = change_original
    assert pipeline.execute(steps, PROJECT, read_only=False)["ok"]
    assert bridge.calls[-1]["args"]["surface_id"] == "surface#7"


@pytest.mark.parametrize(
    "outcome,code",
    [
        (
            {
                "ok": False,
                "error": {
                    "code": "PROJECT_MISMATCH",
                    "message": "Changed",
                    "target": "project",
                },
            },
            "PROJECT_MISMATCH",
        ),
        (
            {
                "ok": False,
                "error": {
                    "code": "CANCELLED",
                    "message": "Declined",
                    "target": "surfaces.plane",
                },
            },
            "CANCELLED",
        ),
        ({"project": "different-session"}, "OUTCOME_UNKNOWN"),
        ({"result": {"id": ""}}, "MISSING_OBJECT_ID"),
        ({"result": {"items": [{"id": "never-pick-first"}]}}, "MISSING_OBJECT_ID"),
        (None, "OUTCOME_UNKNOWN"),
    ],
)
def test_failed_write_stops_without_retry_or_guessing_ids(bridge, outcome, code):
    def inject():
        if outcome is None:
            raise TimeoutError("No receipt")
        return outcome

    bridge.override["surfaces.plane"] = inject
    steps = template("plane")
    steps.insert(1, {"op": "cases.list"})
    report = pipeline.execute(steps, PROJECT, read_only=False)
    assert report["executed"] and not report["ok"]
    assert report["error"]["index"] == 1 and report["error"]["code"] == code
    assert PROJECT not in json.dumps(report)
    assert len(bridge.calls) == len(report["steps"]) == 1


def test_read_only_session_change_stops_and_preserves_completed_receipts(bridge):
    bridge.override["wells.list"] = lambda: {"project": "project#new"}
    result = pipeline.execute(template("inventory"), PROJECT)
    assert not result["ok"] and result["error"]["index"] == 2
    assert result["steps"][0]["ok"] and not result["steps"][1]["ok"]
    assert [frame["op"] for frame in bridge.calls] == ["project.info", "wells.list"]
