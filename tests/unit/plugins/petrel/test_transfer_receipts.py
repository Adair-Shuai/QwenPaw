"""Offline handoffs with real model batches, isolated sessions and a fake IPC peer."""

import hashlib
import json
from collections import OrderedDict
from copy import deepcopy
from pathlib import Path
from types import SimpleNamespace

import pytest

from plugins.bundle.petrel import client, debugger, geology, pipeline
from tests.unit.plugins.petrel import test_geomodel, test_marker_transfer

model = test_geomodel.model
registered = test_geomodel.registered
_CLIENT_REQUEST = client.request


def _group(dataset, kind="surfaces"):
    args = {"dataset": dataset, "kind": kind}
    return [
        {"op": "geology.check", "params": {**args, "expect": "ready"}},
        {"op": "geology.import", "params": args},
        {"op": "geology.check", "params": {**args, "expect": "verified"}},
    ]


def _step(steps, index, session="", **extra):
    body = dict(
        steps=steps, index=index, session=session, project="session", read_only=False
    )
    return debugger.debug({**body, **extra}, "user")


@pytest.fixture
def handoff(registered, monkeypatch, tmp_path):
    dataset, steps = registered
    steps[-1]["params"].update(well_tolerance_m=0.01, batch_name="CL")
    monkeypatch.setattr(debugger, "_SESSIONS", OrderedDict())
    calls, imported = [], set()
    tops = None

    def send(op, args, project):
        nonlocal tops
        assert project == "session"
        if op == "bridge.info":
            if tops is None:
                (directory,) = (geology._folder("user", dataset) / "runs").iterdir()
                tops = test_marker_transfer.Host(directory, dataset, tmp_path)
            return tops.send(op, args, project)
        assert op in ("geology.check", "geology.import")
        path = tmp_path / "UGSci/PetrelBridge/Imports" / args["file"]
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        assert args == {"file": f"model-{digest}.tsv", "sha256": digest}
        calls.append((op, digest))
        if tops and path == tops.cache:
            response = tops.send(op, args, project)
            if op == "geology.import":
                tops.check.update(tops.write)
                tops.check.update(
                    before=tops.write["after"], ready=False, already_imported=True
                )
            return response
        if op == "geology.import":
            imported.add(digest)
        verified = digest in imported
        result = dict(
            sha256=digest,
            verified=verified,
            ready=not verified,
            units="m/m/m/m",
            same_group=True,
            owned=True,
            metric_confirmed=True,
            same_reference=True,
            unnamed=True,
            name_blank=True,
            writable=True,
            project_info_available=True,
            project_file_present=False,
            project_closed=False,
            already_imported=verified,
            same_digest=verified,
            stage_owned=verified,
            content_matches=verified,
            objects=[{"id": digest}],
        )
        return {"ok": True, "project": project, "result": result}

    monkeypatch.setattr(client, "request", send)
    return dataset, steps, calls


@pytest.mark.parametrize("count", [3, 4])
def test_pipeline_transfer_uses_same_export_for_every_group(handoff, count):
    dataset, steps, calls = handoff
    for kind in ("surfaces", "wells", "grid", "tops")[:count]:
        steps.extend(_group(dataset, kind))
    result = pipeline.execute(steps, "session", read_only=False, agent_id="user")
    assert result["ok"], result["error"]
    rows = result["steps"]
    assert len(rows) == 9 + 3 * count
    assert len({s["result"]["run_id"] for s in rows}) == 1
    assert [s["result"]["transfer_status"] for s in rows[9:]] == [
        "ready",
        "verified",
        "verified",
    ] * count
    assert len({sha for op, sha in calls if op == "geology.import"}) == count
    assert all(not s["params"].get("checkpoint") for s in steps[9:])


def test_transfer_rejects_missing_invalidated_or_skipped_export(handoff):
    dataset, stages, calls = handoff
    steps = stages + _group(dataset)
    token = ""
    for n in range(1, 10):
        result = _step(steps, n, token)
        assert result["ok"], result["error"]
        token = result["session"]
    # The exact requested batch exists, even for a fresh session or an edit
    # whose parameters are equivalent to the old export. It is not a receipt.
    for index, end in ((10, 10), (10, 12), (11, 12), (12, 12)):
        blocked = _step(steps, index, end=end)
        assert not blocked["ok"] and blocked["error"]["target"] == "geology.export"
        assert blocked["error"]["source"] == 9
    assert not calls
    assert _step(steps, 10, token)["ok"]
    missing = _step(steps, 11, token, invalidate_from=10)
    assert missing["error"]["target"] == "geology.check"
    assert missing["error"]["source"] == 10
    assert _step(steps, 10, token)["ok"]
    changed = deepcopy(steps)
    changed[8]["params"]["batch_name"] = "OTHER"
    for plan in (changed, steps):
        failure = _step(plan, 11, token)
        assert failure["error"]["target"] == "geology.export"
        assert failure["completed"] == list(range(1, 9))
    assert [op for op, _ in calls] == ["geology.check"] * 2


def test_transfer_binds_original_export_across_newer_heads_and_retries(handoff):
    dataset, stages, calls = handoff
    steps = stages + _group(dataset)
    token = ""
    for n in range(1, 10):
        result = _step(steps, n, token)
        assert result["ok"]
        token = result["session"]
    original = result["steps"][0]["result"]["run_id"]
    # A separate execution has a newer head with identical model parameters.
    other = pipeline.execute(stages, "", agent_id="user")
    newer = other["steps"][-1]["result"]["run_id"]
    assert original != newer
    assert _step(steps, 11, token)["error"]["target"] == "geology.check"
    for n in (10, 11, 12):
        row = _step(steps, n, token, end=12)
        assert row["ok"], row["error"]
        assert row["steps"][0]["result"]["run_id"] == original
    assert _step(steps, 11, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    steps[10]["params"]["checkpoint"] = original
    assert _step(steps, 11, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert len(calls) == 3
    latest = _step([{"op": "geology.check", "params": {"dataset": dataset}}], 1)
    assert latest["steps"][0]["result"]["run_id"] == newer


def test_status_is_never_an_implicit_import_permit(handoff):
    dataset, stages, calls = handoff
    latest = pipeline.execute(stages, "", agent_id="user")["steps"][-1]["result"]
    check, write, _ = _group(dataset)
    check["params"]["expect"] = "status"
    for prefix in ([], stages):
        plan = prefix + [check, write]
        result = pipeline.execute(plan, "session", read_only=False, agent_id="user")
        assert not result["ok"] and not result["executed"]
        assert result["error"]["target"] in ("checkpoint", "geology.check")
    assert not calls
    # Even when the host reports ready, read-only status cannot authorize a
    # subsequent unpinned request in a shared internal context.
    context = {}
    status = geology.request(
        "geology.check", check["params"], "session", "user", context
    )
    assert status["result"]["transfer_status"] == "ready"
    denied = geology.request(
        "geology.import", write["params"], "session", "user", context
    )
    assert denied["error"]["code"] == "CHECKPOINT_REQUIRED"
    assert len(calls) == 1
    write["params"]["checkpoint"] = latest["run_id"]
    pinned = pipeline.execute([write], "session", read_only=False, agent_id="user")
    assert pinned["ok"] and calls[-1][0] == "geology.import"


def _replace_exchange_and_manifest(folder):
    exchange = folder / "ocean.tsv"
    exchange.write_bytes(exchange.read_bytes() + b"\n")
    manifest = folder / "run.json"
    data = json.loads(manifest.read_bytes())
    data["hashes"]["ocean.tsv"] = hashlib.sha256(exchange.read_bytes()).hexdigest()
    manifest.write_text(json.dumps(data), "utf-8")


def test_handoff_rechecks_ready_digest_even_if_batch_manifest_changes(handoff):
    dataset, stages, calls = handoff
    prior = pipeline.execute(stages, "", agent_id="user")["steps"][-1]["result"]
    # Start at export from a pinned parent, as in a partial rerun.
    stages[-1]["params"]["checkpoint"] = prior["run_id"]
    steps = stages + _group(dataset)
    export = _step(steps, 9, end=12)
    token = export["session"]
    child = export["steps"][0]["result"]
    assert child["run_id"] != prior["run_id"]
    assert _step(steps, 10, token)["ok"]
    _replace_exchange_and_manifest(Path(child["directory"]))
    blocked = _step(steps, 11, token)
    assert blocked["error"]["code"] == "STALE_INPUTS"
    assert blocked["error"]["target"] == "geology.check"
    assert [op for op, _ in calls] == ["geology.check"]


@pytest.mark.parametrize("mode", ["execute", "debug"])
def test_pinned_handoff_rechecks_preflight_digest(handoff, monkeypatch, mode):
    dataset, stages, calls = handoff
    batch = pipeline.execute(stages, "", agent_id="user")["steps"][-1]["result"]
    steps = _group(dataset)
    for step in steps:
        step["params"]["checkpoint"] = batch["run_id"]
    send = client.request

    def change_after_check(op, args, project):
        reply = send(op, args, project)
        if op == "geology.check" and len(calls) == 1:
            _replace_exchange_and_manifest(Path(batch["directory"]))
        return reply

    monkeypatch.setattr(client, "request", change_after_check)
    if mode == "execute":
        blocked = pipeline.execute(steps, "session", read_only=False, agent_id="user")
    else:
        first = _step(steps, 1, read_only=True)
        assert first["ok"]
        blocked = _step(steps, 2, first["session"])
    assert blocked["error"]["code"] == "STALE_INPUTS"
    assert blocked["error"]["target"] == "geology.check"
    assert blocked["error"]["index"] == 2
    assert [op for op, _ in calls] == ["geology.check"]


def test_pinned_handoff_requires_current_matching_ready_receipt(handoff):
    dataset, stages, calls = handoff
    batch = pipeline.execute(stages, "", agent_id="user")["steps"][-1]["result"]
    ready, write, verified = _group(dataset)
    for row in (ready, write, verified):
        row["params"]["checkpoint"] = batch["run_id"]
    unrelated = _group(dataset, "wells")[0]
    unrelated["params"]["checkpoint"] = batch["run_id"]
    steps = [ready, unrelated, write, verified]
    assert pipeline.plan(steps)["ok"]
    for n in (3, 4):
        skipped = _step(steps, 3, end=n)
        assert skipped["error"]["code"] == "MISSING_DEPENDENCY"
        assert skipped["error"]["source"] == 1
        assert skipped["error"]["target"] == "geology.check"
    status = deepcopy(ready)
    status["params"]["expect"] = "status"
    other = deepcopy(ready)
    other["params"]["checkpoint"] = "0" * 16
    for middle in (status, verified, write, other):
        invalid = pipeline.plan([ready, middle, write])
        assert invalid["error"]["target"] == "geology.check"
        assert invalid["error"]["index"] == 3
    assert not calls
    # An unpinned standalone read may resolve a newer batch. Matching file
    # contents alone do not qualify that receipt for the original batch.
    newer = pipeline.execute(stages, "", agent_id="user")["steps"][-1]["result"]
    assert newer["run_id"] != batch["run_id"]
    mixed = [_group(dataset)[0], write]
    mismatch = pipeline.execute(mixed, "session", read_only=False, agent_id="user")
    assert mismatch["steps"][0]["result"]["run_id"] == newer["run_id"]
    assert mismatch["error"]["source"] == 1 and mismatch["error"]["index"] == 2
    assert [op for op, _ in calls] == ["geology.check"]
    token = _step(steps, 1, read_only=True)["session"]
    assert _step(steps, 3, token, invalidate_from=1)["error"]["source"] == 1
    assert _step(steps, 1, token, read_only=True)["ok"]
    assert _step(steps, 3, token)["ok"]
    assert _step(steps, 4, token, read_only=True)["ok"]
    assert _step([write, write], 2, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert [op for op, _ in calls].count("geology.import") == 1


def test_uncertain_handoff_cannot_replay_as_pinned_import(handoff, monkeypatch):
    dataset, stages, calls = handoff
    steps = stages + _group(dataset)
    token = ""
    for n in range(1, 11):
        row = _step(steps, n, token)
        assert row["ok"], row["error"]
        token = row["session"]
    run_id = row["steps"][0]["result"]["run_id"]
    attempted = []

    def lost(pid, payload, timeout):
        assert pid == 123
        frame = json.loads(payload)
        attempted.append((frame["op"], frame["args"]["sha256"]))
        raise OSError("simulated connection loss after submit")

    # Fail at the transport boundary so the production client classifies
    # the broken pipe and the debugger sees its real uncertainty receipt.
    monkeypatch.setattr(client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.setattr(client, "_connected_pids", lambda: [123])
    monkeypatch.delenv("UGSCI_PETREL_PID", raising=False)
    monkeypatch.setattr(client, "_transact", lost)
    monkeypatch.setattr(client, "request", _CLIENT_REQUEST)
    assert _step(steps, 11, token)["error"]["code"] == "OUTCOME_UNKNOWN"
    assert _step(steps, 11, token, repeat=True)["error"]["code"] == "OUTCOME_UNKNOWN"
    pinned = deepcopy(steps[10])
    pinned["params"]["checkpoint"] = run_id
    assert _step([pinned], 1, token, repeat=True)["error"]["code"] == "OUTCOME_UNKNOWN"
    assert attempted == [("geology.import", calls[0][1])]


def test_implicit_handoff_requires_matched_dataset_and_gate(handoff):
    dataset, stages, calls = handoff
    other = "geo-ffffffffffffffff"
    assert dataset != other
    for n in (10, 11, 12):
        result = _step(stages + _group(other), n)
        assert result["error"]["target"] == "geology.export"
    ready, write, _ = _group(dataset)
    ready["params"]["checkpoint"] = "b" * 16
    assert pipeline.plan(stages + [ready, write])["error"]["target"] == "geology.check"
    write["params"]["checkpoint"] = "b" * 16
    assert pipeline.plan([ready, write])["ok"]
    assert not calls


def test_revision_handoff_uses_derived_export_after_breakpoint(handoff):
    dataset, stages, calls = handoff
    original = pipeline.execute(stages, "", agent_id="user")
    run = original["steps"][-1]["result"]["run_id"]
    # AI revisions pin the starting batch on every local node except wells.
    for stage in stages[1:]:
        stage["params"]["checkpoint"] = run
    stages[6]["params"]["neighbors"] = 6
    steps = stages + _group(dataset)
    session = ""
    ids = []
    for n in range(7, 13):
        row = _step(steps, n, session, end=9 if n <= 9 else 12)
        assert row["ok"], row["error"]
        session = row["session"]
        ids.append(row["steps"][0]["result"]["run_id"])
    assert len(set(ids)) == 1 and run not in ids
    assert [op for op, _ in calls] == [
        "geology.check",
        "geology.import",
        "geology.check",
    ]


@pytest.mark.parametrize("issue", ["TOPS_PRECISION", "TOPS_EMPTY"])
def test_four_group_handoff_preflights_actual_tops_before_first_write(
    handoff, model, issue
):
    dataset, stages, calls = handoff
    if issue == "TOPS_PRECISION":
        stages[-1]["params"]["well_tolerance_m"] = 0
    else:
        # Nonzero aggregate markers cannot prove that every requested group exists.
        markers = model[0] / "tops" / "markers.csv"
        markers.write_text(
            "\n".join(
                line
                for line in markers.read_text("utf-8").splitlines()
                if "d4-1" not in line
            ),
            "utf-8",
        )
        assert geology.register("user", str(model[0]))["ok"]
    tail = [
        step
        for kind in ("surfaces", "wells", "grid", "tops")
        for step in _group(dataset, kind)
    ]
    assert pipeline.plan(stages + tail)["ok"]
    result = pipeline.execute(
        stages + tail, "session", read_only=False, agent_id="user"
    )
    assert result["error"]["index"] == 10 and result["error"]["code"] == issue
    run = result["steps"][8]["result"]["run_id"]
    for row in tail:
        row["params"]["checkpoint"] = run
    assert _step(tail, 1)["error"]["code"] == issue
    skipped = _step(tail, 2)
    assert skipped["error"]["code"] == "MISSING_DEPENDENCY"
    assert skipped["error"]["source"] == 1
    # Without a preceding gate, the first pinned write still preflights Tops.
    assert _step(tail[1:], 1)["error"]["code"] == issue
    assert not calls
    status = deepcopy(tail)
    status[0]["params"]["expect"] = "status"
    assert _step(status, 1, read_only=True)["ok"]
    ordinary = pipeline.execute(tail[:9], "session", read_only=False, agent_id="user")
    assert ordinary["ok"], ordinary["error"]
    assert sum(op == "geology.import" for op, _ in calls) == 3


def test_tops_preflight_reuses_only_verified_current_manifest(handoff, monkeypatch):
    dataset, stages, calls = handoff
    steps = (
        stages + _group(dataset) + _group(dataset, "wells") + _group(dataset, "tops")
    )
    original = geology._tops_exchange
    validations = []

    def verify(directory, record):
        validations.append(directory)
        return original(directory, record)

    monkeypatch.setattr(geology, "_tops_exchange", verify)
    session = ""
    for n in range(1, 14):
        row = _step(steps, n, session)
        assert row["ok"], row["error"]
        session = row["session"]
    assert len(validations) == 1
    folder = validations[0]
    logs = folder / "logs.npz"
    data = logs.read_bytes()
    logs.write_bytes(data + b"drift")
    assert _step(steps, 14, session)["error"]["code"] == "INVALID_CHECKPOINT"
    assert len(calls) == 4 and len(validations) == 1
    logs.write_bytes(data)
    manifest = folder / "run.json"
    batch = json.loads(manifest.read_bytes())
    batch["updated_ns"] += 1
    manifest.write_text(json.dumps(batch), "utf-8")
    assert _step(steps, 14, session)["ok"]
    assert validations == [folder, folder]
