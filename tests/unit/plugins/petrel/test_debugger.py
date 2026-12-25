"""Debugger sessions own receipts and do not auto-replay uncertain writes."""

import json
from collections import OrderedDict
from contextlib import nullcontext
from copy import deepcopy
from threading import Event, Thread
from types import SimpleNamespace

import pytest

from plugins.bundle.petrel import client, debugger, geology, pipeline, studio
from tests.unit.plugins.petrel import test_fault_transfer

base_model = test_fault_transfer.base_model
model = test_fault_transfer.model
registered = test_fault_transfer.registered
fault_host = test_fault_transfer.host


@pytest.fixture(autouse=True)
def isolated_debug_sessions(monkeypatch):
    # Session limits, locks and write receipts belong to a single test.
    monkeypatch.setattr(debugger, "_SESSIONS", OrderedDict())


@pytest.fixture
def bridge(monkeypatch):
    calls = []
    settings = {
        "petrel_" + op.replace(".", "_"): SimpleNamespace(enabled=True)
        for op in studio.OPERATIONS
    }
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda name: SimpleNamespace(tools=SimpleNamespace(builtin_tools=settings)),
    )

    def post(op, args, project):
        calls.append((op, args, project))
        return {
            "ok": True,
            "project": project,
            "result": {"id": "real-surface-id", "area": 4000},
        }

    monkeypatch.setattr(client, "request", post)
    return calls, settings


def _example():
    return next(s["steps"] for s in pipeline.templates() if s["id"] == "plane")


def _step(steps, index=1, session="", end=None, **extra):
    scope = {
        "steps": steps,
        "project": "qa",
        "read_only": False,
        "session": session,
        "index": index,
        "end": end or index,
    }
    return debugger.debug({**scope, **extra}, "field")


def test_debug_single_segment_binds_only_prior_server_receipts(bridge):
    calls, _ = bridge
    steps = _example()
    original = deepcopy(steps)
    assert _step(steps, 2)["error"]["code"] == "MISSING_DEPENDENCY"
    assert not _step(steps, 2, completed=[1], receipts=[{"result": {"id": "fake"}}])[
        "ok"
    ]
    assert not calls
    one = _step(steps, 1, end=2)
    assert one["supports_invalidation"] is True
    assert one["ok"] and one["completed"] == [1] and len(one["steps"]) == 1
    assert len(calls) == 1
    two = _step(steps, 2, one["session"], read_only=True)
    assert two["ok"] and two["completed"] == [1, 2]
    assert calls[-1][1]["surface_id"] == "real-surface-id"
    assert steps == original
    assert "real-surface-id" not in json.dumps(steps)


def test_debug_rechecks_permission_project_agent_and_segment(bridge):
    calls, settings = bridge
    steps = _example() + [{"op": "missing.future"}]
    assert _step(steps, 1, read_only=True)["error"]["code"] == "READ_ONLY"
    assert _step(steps, 1, end=3)["error"]["index"] == 3
    settings["petrel_surfaces_area"].enabled = False
    assert _step(steps, 1, end=2)["error"]["code"] == "TOOL_DISABLED"
    assert not calls
    first = _step(steps)
    assert first["ok"]
    sess = first["session"]
    assert _step(steps, 2, sess)["error"]["index"] == 2
    assert (
        _step(steps, 2, sess, project="elsewhere")["error"]["code"]
        == "PROJECT_MISMATCH"
    )
    assert (
        debugger.debug(
            {"index": 2, "session": sess, "steps": steps, "project": "qa"}, "other"
        )["error"]["code"]
        == "SESSION_EXPIRED"
    )
    assert len(calls) == 1
    settings["petrel_surfaces_area"].enabled = True
    assert _step(steps, 2, sess)["ok"]
    assert len(calls) == 2


def test_debug_prefix_edit_invalidates_suffix_and_preserves_replay_guard(bridge):
    calls, _ = bridge
    steps = _example()
    token = _step(steps)["session"]
    assert _step(steps, 2, token)["ok"]
    assert _step(steps, 1, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert len(calls) == 2
    steps[0]["params"]["nx"] += 1
    changed = _step(steps, 2, token)
    assert not changed["completed"] and changed["error"]["code"] == "MISSING_DEPENDENCY"
    steps[0]["params"]["nx"] -= 1
    assert _step(steps, 1, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert _step(steps, 1, token, repeat=True)["completed"] == [1]
    assert len(calls) == 3


def test_replay_guard_follows_the_command_across_reordering_and_copies(bridge):
    calls, _ = bridge
    write = _example()[0]
    token = _step([write])["session"]
    moved = [{"op": "project.info"}, deepcopy(write)]
    moved[1]["params"].update(dx=5, x0=-0.0)
    assert _step(moved, 2, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert _step([write, write], 2, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    denied = _step(moved, 2, token, read_only=True, repeat=True)
    assert denied["error"]["code"] == "READ_ONLY" and len(calls) == 1
    assert _step(moved, 2, token, repeat=True)["ok"]
    moved[1]["params"]["name"] = "different"
    assert _step(moved, 2, token)["ok"]
    assert len(calls) == 3


def test_replay_guard_uses_bound_object_ids(bridge):
    calls, _ = bridge
    step = {
        "op": "workflows.run",
        "params": {"workflow_id": "wf", "bindings": {"Surface": {"$id": 1}}},
    }
    steps = [_example()[0], step]
    token = _step(steps, end=2)["session"]
    assert _step(steps, 2, token)["ok"]
    step["params"]["bindings"]["Surface"] = {"id": "real-surface-id"}
    assert _step([step], 1, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    step["params"]["bindings"]["Surface"] = {"id": "another-id"}
    assert _step([step], 1, token)["ok"]
    assert len(calls) == 3


@pytest.mark.parametrize("edit", [{}, {"invalidate_from": 2}])
def test_removing_the_first_identical_node_cannot_rebind_its_receipt(
    bridge, monkeypatch, edit
):
    calls, _ = bridge

    def execute(op, args, project):
        calls.append((op, args))
        return {"ok": True, "project": project, "result": {"id": f"obj-{len(calls)}"}}

    monkeypatch.setattr(client, "request", execute)
    plane, area = _example()
    area["params"]["surface_id"] = {"$id": 3}
    steps = [{"op": "project.info"}, plane, deepcopy(plane), area]
    token = _step(steps)["session"]
    assert _step(steps, 2, token)["ok"]
    assert _step(steps, 3, token, repeat=True)["ok"]
    assert _step(steps, 4, token)["ok"]
    assert calls[-1][1]["surface_id"] == "obj-3"
    del steps[1]
    area["params"]["surface_id"] = {"$id": 2}
    response = _step(steps, 3, token, **edit)
    assert response["error"]["code"] == "MISSING_DEPENDENCY"
    assert response["completed"] == [1] and len(calls) == 4
    assert _step(steps, 2, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert _step(steps, 2, token, repeat=True)["ok"]
    assert _step(steps, 3, token)["ok"]
    assert calls[-1][1]["surface_id"] == "obj-5"


def test_swapping_duplicates_drops_checkpoints_and_never_extends_prefix(
    bridge, monkeypatch
):
    dataset = "geo-0123456789abcdef"
    batches = []

    def stage(op, args, project, agent, context):
        batches.append(context.get(dataset))
        return {"ok": True, "project": project, "result": {"run_id": "a" * 16}}

    monkeypatch.setattr(geology, "request", stage)
    wells = {"op": "geology.wells", "params": {"dataset": dataset}}
    steps = [
        {"op": "project.info"},
        wells,
        deepcopy(wells),
        {"op": "geology.trajectories", "params": {"dataset": dataset}},
    ]
    token = _step(steps)["session"]
    assert _step(steps, 2, token)["ok"]
    steps[1], steps[2] = steps[2], steps[1]
    assert _step(steps, 4, token, invalidate_from=2)["completed"] == [1, 4]
    assert batches == [None, None]
    steps[0] = {"op": "wells.list"}
    assert _step(steps, 2, token, invalidate_from=5)["completed"] == [2]


def test_explicit_removal_preserves_unaffected_identical_prefix(bridge):
    first = {"op": "project.info"}
    steps = [first, deepcopy(first), deepcopy(first), {"op": "wells.list"}]
    token = _step(steps)["session"]
    assert _step(steps, 2, token)["completed"] == [1, 2]
    del steps[1]
    assert _step(steps, 3, token, invalidate_from=2)["completed"] == [1, 3]


@pytest.fixture
def offline_stages(bridge, monkeypatch, tmp_path):
    """Run the real stage selection logic, without opening any model or project."""
    dataset = "geo-0123456789abcdef"
    seen = []

    def advance(stage, source, path, folder, values, context):
        seen.append((stage, context.get(dataset)))
        if stage == "wells":
            context[dataset] = "b" * 16
        return {"run_id": context[dataset]}

    monkeypatch.setattr(geology, "_folder", lambda *_: tmp_path)
    monkeypatch.setattr(geology, "_lock", lambda *_: nullcontext())
    monkeypatch.setattr(geology, "_read", lambda *_: {"path": str(tmp_path)})
    monkeypatch.setattr(geology, "_directory", lambda *_: tmp_path)
    monkeypatch.setattr(geology, "_advance", advance)
    steps = [
        {"op": "geology." + stage, "params": {"dataset": dataset}}
        for stage in ("wells", "trajectories", "logs")
    ]
    return steps, seen


@pytest.mark.parametrize("original", ["", "c" * 16])
def test_new_trajectory_pin_cannot_be_ignored_after_running_wells(
    offline_stages, original
):
    steps, seen = offline_stages
    steps[1]["params"]["checkpoint"] = original
    token = _step(steps)["session"]
    steps[1]["params"]["checkpoint"] = "a" * 16
    for edit in ({"invalidate_from": 2}, {}):
        result = _step(steps, 2, token, **edit)
        assert not result["ok"] and result["completed"] == [1]
        assert result["error"]["code"] == "STALE_INPUTS"
        assert result["error"]["target"] == "checkpoint"
        assert result["error"]["requested_run"] == "a" * 16
        assert result["error"]["current_run"] == "b" * 16
    assert seen == [("wells", None)]
    # A fresh partial run now really starts at the explicitly selected batch.
    assert _step(steps, 2)["ok"]
    assert seen[-1] == ("trajectories", "a" * 16)


def test_original_trajectory_pin_continues_batch_across_breaks(offline_stages):
    steps, seen = offline_stages
    for step in steps[1:]:
        step["params"]["checkpoint"] = "a" * 16
    # First segment ends before trajectories. The unchanged saved pin belongs
    # to this plan, even if the user stepped through it one node at a time.
    token = _step(steps, end=1)["session"]
    assert _step(steps, 2, token)["ok"]
    assert _step(steps, 3, token)["ok"]
    expected = [("wells", None), ("trajectories", "b" * 16), ("logs", "b" * 16)]
    assert seen == expected
    seen.clear()
    assert pipeline.execute(steps, "qa", agent_id="field")["ok"]
    assert seen == expected


def test_bridge_offline_read_reuses_write_in_same_session(bridge, monkeypatch):
    calls, _ = bridge
    steps = _example()
    token = _step(steps, end=2)["session"]
    with monkeypatch.context() as partial:
        partial.setattr(
            client, "request", lambda *_: client.failure("BRIDGE_OFFLINE", "断线", "op")
        )
        offline = _step(steps, 2, token, read_only=True)
    assert offline["session"] == token and offline["completed"] == [1]
    assert _step(steps, 2, token, read_only=True)["completed"] == [1, 2]
    assert calls[-1][1]["surface_id"] == "real-surface-id"
    assert _step(steps, 1, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert len(calls) == 2


def test_import_replay_guard_uses_effective_batch_and_kind(bridge, monkeypatch):
    dataset = "geo-0123456789abcdef"
    imports = []

    def exchange(op, args, project, agent, context):
        run_id = args.get("checkpoint") or context[dataset]
        result = {"run_id": run_id}
        if op == "geology.check":
            result.update(
                kind=args["kind"], ready=True, transfer_status="ready", sha256="0" * 64
            )
        if op == "geology.import":
            imports.append((run_id, args["kind"]))
        return {"ok": True, "project": project, "result": result}

    monkeypatch.setattr(geology, "request", exchange)
    a, b = "a" * 16, "b" * 16
    steps = [
        {"op": "geology.export", "params": {"dataset": dataset, "checkpoint": a}},
        {
            "op": "geology.check",
            "params": {"dataset": dataset, "kind": "grid", "expect": "ready"},
        },
        {"op": "geology.import", "params": {"dataset": dataset, "kind": "grid"}},
    ]
    token = _step(steps, end=3)["session"]
    assert _step(steps, 2, token)["ok"]
    assert _step(steps, 3, token)["ok"]
    steps[2]["params"]["checkpoint"] = a
    assert _step(steps, 3, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    del steps[2]["params"]["checkpoint"]
    steps[0]["params"]["checkpoint"] = b
    assert _step(steps, 1, token)["completed"] == [1]
    assert _step(steps, 2, token)["ok"]
    assert _step(steps, 3, token)["ok"]
    steps[2]["params"]["kind"] = "wells"
    assert _step(steps, 3, token)["error"]["target"] == "geology.check"
    steps[1]["params"]["kind"] = "wells"
    assert _step(steps, 2, token)["ok"]
    assert _step(steps, 3, token)["ok"]
    assert imports == [(a, "grid"), (b, "grid"), (b, "wells")]


@pytest.mark.parametrize(
    "code",
    [
        "COMMIT_UNVERIFIED",
        "OUTCOME_UNKNOWN",
        "CASE_UNVERIFIED",
        "IMPORT_UNVERIFIED",
        "GEOLOGY_IMPORT_ERROR",
        "OCEAN_ERROR",
        "DUPLICATE_REQUEST",
        "WORKFLOW_UNVERIFIED",
    ],
)
def test_uncertain_debug_mutation_cannot_be_resubmitted(bridge, monkeypatch, code):
    calls, _ = bridge

    def lost(*args):
        calls.append(args)
        return client.failure(code, "verify first", "object", project="secret")

    monkeypatch.setattr(client, "request", lost)
    steps = _example()
    response = _step(steps)
    assert response["error"]["code"] == code and "secret" not in json.dumps(response)
    assert not response["completed"]
    assert (
        _step(steps, 1, response["session"], repeat=True)["error"]["code"]
        == "OUTCOME_UNKNOWN"
    )
    moved = [{"op": "project.info"}, steps[0]]
    after_edit = _step(moved, 2, response["session"], repeat=True, invalidate_from=1)
    assert after_edit["error"]["code"] == "OUTCOME_UNKNOWN"
    assert len(calls) == 1


@pytest.mark.parametrize("step", ["workflows.run", "steps.run"])
def test_debug_numeric_replay_guard_survives_nested_json_changes(
    bridge, monkeypatch, step
):
    calls, _ = bridge
    if step == "workflows.run":
        params = {"workflow_id": "w", "bindings": {"Depth": 1.0, "Offset": -0.0}}
        changed = {"workflow_id": "w", "bindings": {"Depth": 1, "Offset": 0}}
    else:
        args = {
            "Surface": {"id": "surface1"},
            "Boundary": {"id": "line1"},
            "MinZ": -0.0,
            "IncZ": 1.0,
            "MaxZ": 5.0,
            "UseFastComputation": True,
        }
        params = {"step": "VolumeAndAreaVersusDepth", "parameters": args}
        changed = {**params, "parameters": {**args, "MinZ": 0, "IncZ": 1, "MaxZ": 5}}
    original = [{"op": step, "params": params}]
    edited = [{"op": step, "params": changed}]
    expected = json.dumps(original)
    first = _step(original)
    assert first["ok"] and json.dumps(original) == expected
    assert json.dumps(calls[0][1]) == json.dumps(params)
    repeated = _step(edited, session=first["session"])
    assert repeated["error"]["code"] == "REPEAT_CONFIRM_REQUIRED" and len(calls) == 1

    def lost(op, args, project):
        calls.append((op, args, project))
        return client.failure("OUTCOME_UNKNOWN", "check", "step")

    monkeypatch.setattr(client, "request", lost)
    uncertain = _step(edited)
    assert uncertain["error"]["code"] == "OUTCOME_UNKNOWN"
    again = _step(original, session=uncertain["session"], repeat=True)
    assert again["error"]["code"] == "OUTCOME_UNKNOWN" and len(calls) == 2


def test_nested_replay_keys_preserve_distinct_types_and_values():
    def key(value):
        return debugger._write_key(
            "workflows.run", {"workflow_id": "wf", "bindings": {"A": value}}
        )

    distinct = [
        0,
        1,
        False,
        True,
        "1",
        1.001,
        {"id": "1"},
        {"date": "2020-01-01"},
        "2020-01-01",
        2**53,
        2**53 + 1,
    ]
    assert len({key(value) for value in distinct}) == len(distinct)
    assert key(1) == key(1.0) and key(0) == key(-0.0)


def _fault_plan(host):
    return [
        {"op": "geology.check", "params": {**host.args, "expect": "ready"}},
        {"op": "geology.import", "params": dict(host.args)},
        {"op": "geology.check", "params": {**host.args, "expect": "verified"}},
    ]


def test_optional_import_failed_read_retains_session_and_allows_fresh_check(
    fault_host, monkeypatch
):
    host = fault_host
    steps = _fault_plan(host)
    step = test_fault_transfer._step
    token = step(steps, 1)["session"]
    for failed, code in (
        ("bridge.info", "OCEAN_ERROR"),
        ("bridge.info", "INVALID_RECEIPT"),
        ("geology.check", "RESPONSE_TOO_LARGE"),
        ("geology.check", "BRIDGE_IO"),
        ("geology.check", "IMPORT_UNVERIFIED"),
    ):

        def broken(op, args, project, failed=failed, code=code):
            outcome = host.send(op, args, project)
            if op != failed:
                return outcome
            if code == "IMPORT_UNVERIFIED":
                data = outcome["result"]
                data["batch"] = data["batch"].replace("_Faults_", "_Map_")
                return outcome
            if code == "BRIDGE_IO":
                raise OSError("lost read")
            if code == "INVALID_RECEIPT":
                return None
            return client.failure(code, "check", "stage")

        with monkeypatch.context() as patch:
            patch.setattr(client, "request", broken)
            refusal = step(steps, 2, token)
        assert not refusal["ok"] and refusal["session"] == token
        assert refusal["completed"] == [1] and "geology.import" not in host.calls
        for error in (refusal["error"], refusal["steps"][0]["error"]):
            assert error["code"] == code and error["submitted"] is False
            assert error["preflight_op"] == failed
        assert step(steps, 1, token)["ok"]
    assert step(steps, 2, token)["ok"]
    host.committed()
    assert step(steps, 3, token)["ok"]
    assert step(steps, 2, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert host.calls.count("geology.import") == 1


def test_import_attempt_cannot_forge_safe_preflight_failure(fault_host, monkeypatch):
    host = fault_host
    steps = _fault_plan(host)
    step = test_fault_transfer._step
    for action, code in (
        ("geology.import", "IMPORT_UNVERIFIED"),
        ("geology.import", "INVALID_RECEIPT"),
        ("geology.import", "OUTCOME_UNKNOWN"),
        ("geology.import", "OCEAN_ERROR"),
        ("geology.check", "COMMIT_UNVERIFIED"),
    ):
        token = step(steps, 1)["session"]
        sent = host.calls.count("geology.import")

        def unsafe(op, args, project, action=action, code=code):
            outcome = host.send(op, args, project)
            if op != action:
                return outcome
            if code == "IMPORT_UNVERIFIED":
                outcome["result"]["content_matches"] = False
                return outcome
            if code == "INVALID_RECEIPT":
                return {"ok": False}
            if code == "OUTCOME_UNKNOWN":
                raise OSError("lost write")
            return client.failure(
                code,
                "verify",
                "geology.check",
                submitted=False,
                preflight_op="geology.check",
                committed=op == "geology.check",
            )

        with monkeypatch.context() as patch:
            patch.setattr(client, "request", unsafe)
            refusal = step(steps, 2, token)
        assert refusal["error"]["code"] == code
        assert "preflight_op" not in refusal["error"]
        assert "submitted" not in refusal["error"]
        assert step(steps, 1, token)["ok"]
        retry = step(steps, 2, token, repeat=True)
        assert retry["error"]["code"] == "OUTCOME_UNKNOWN"
        assert host.calls.count("geology.import") == sent + (action == "geology.import")


def test_debug_cursor_is_single_flight_but_unrelated_invalid_drafts_do_not_block(
    bridge, monkeypatch
):
    steps = [
        {"op": "unready", "params": {"unknown": ""}},
        {"op": "project.info"},
        {"op": "wells.list"},
    ]
    session = _step(steps, 2)["session"]
    start, finish = Event(), Event()
    results = []

    def slow(*args):
        start.set()
        assert finish.wait(5)
        return {"ok": True, "result": {"items": []}, "project": "qa"}

    monkeypatch.setattr(client, "request", slow)
    task = Thread(target=lambda: results.append(_step(steps, 3, session)))
    task.start()
    try:
        assert start.wait(5)
        assert _step(steps, 3, session)["error"]["code"] == "DEBUG_BUSY"
    finally:
        finish.set()
        task.join(5)
    assert results[0]["completed"] == [2, 3]


def test_debug_range_invariants_and_expiry(bridge, monkeypatch):
    steps = _example()
    for extra in [
        {"index": True},
        {"end": 3},
        {"index": 2, "end": 1},
        {"repeat": 1},
        {"read_only": 0},
        {"index": 0},
        {"invalidate_from": True},
        {"invalidate_from": None},
        {"invalidate_from": 0},
        {"invalidate_from": 4},
    ]:
        assert not debugger.debug(
            {"steps": steps, "index": 1, "project": "qa", **extra}, "field"
        )["ok"]
    session = _step(steps)["session"]
    debugger._SESSIONS[session].last -= debugger._TTL + 1
    assert _step(steps, 2, session)["error"]["code"] == "SESSION_EXPIRED"
