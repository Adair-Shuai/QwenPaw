"""Native fault handoffs using real synthetic exports and an isolated IPC peer."""

import json
from copy import deepcopy
from pathlib import Path

import pytest

from plugins.bundle.petrel import client, geology, pipeline, studio
from plugins.bundle.petrel.geology_specs import TRANSFER
from tests.unit.plugins.petrel import (
    test_geomodel,
    test_log_transfer,
    test_transfer_receipts,
)

base_model = test_geomodel.model
registered = test_geomodel.registered
handoff = test_transfer_receipts.handoff
_group = test_transfer_receipts._group
_step = test_transfer_receipts._step

SUMMARY = {
    "faults": 2,
    "sticks": 3,
    "points": 7,
    "by_fault": {
        "CL_fault1": {"sticks": 2, "points": 4},
        "CL_fault2": {"sticks": 1, "points": 3},
    },
}


@pytest.fixture
def model(base_model):
    (base_model[0] / "faults" / "F2").write_text(
        "X Y Z\n100 10 -80\n100 25 -100\n100 45 -120\n", "ascii"
    )
    return base_model


class FaultHost:
    def __init__(self, directory, tmp_path, dataset):
        self.directory = directory
        self.args = {"dataset": dataset, "checkpoint": directory.name, "kind": "faults"}
        self.calls = []
        self.changed = None
        self.info = {"protocol": 1, "hostVersion": "2022.2", "version": "1.4.0"}
        self.sha = geology.geomodel.digest(directory / "ocean.tsv")
        self.cache = tmp_path / "UGSci/PetrelBridge/Imports" / f"model-{self.sha}.tsv"
        group = json.loads((directory / "export.json").read_bytes())["batch_sha256"]
        before = {"SURFACE": 2, "GRID": 1, "WELL": 6, "LINE": 5, "FAULT": 0}
        batch = "CL_Faults_" + group[:8]
        common = dict(
            batch=batch,
            summary="FAULT=2",
            records=7,
            sha256=self.sha,
            group_sha256=group,
            reference_sha256="f" * 64,
            same_reference=True,
            units="m/m/m/m",
            metric_confirmed=True,
            crs_issue="",
            dirty=True,
            inventory_only=False,
            owned=True,
            same_group=True,
            before=before,
        )
        self.check = dict(
            common,
            after=before.copy(),
            resampled=True,
            verified=False,
            objects=[],
            project_info_available=True,
            unnamed=True,
            writable=True,
            name_blank=True,
            project_file_present=False,
            project_closed=False,
            ready=True,
            already_imported=False,
            blocked_code="",
        )
        self.write = dict(
            common,
            verified=True,
            same_digest=True,
            stage_owned=True,
            content_matches=True,
            after={**before, "FAULT": 2},
            objects=[
                dict(
                    kind="FAULT",
                    name=f"CL_fault{num}",
                    id=f"id-{num}",
                    folder_id="folder",
                    folder_name=batch,
                    sticks=sticks,
                    samples=samples,
                    missing=0,
                    domain="ELEVATION_DEPTH",
                    max_xyz_error_m=0.001,
                    context_free=True,
                    child_signature=str(num) * 64,
                )
                for num, sticks, samples in ((1, 2, 4), (2, 1, 3))
            ],
        )

    def send(self, op, args, project):
        self.calls.append(op)
        assert project == "session"
        if op == "bridge.info":
            assert args == {}
            result = self.info
        else:
            assert op in ("geology.check", "geology.import")
            assert args == {
                "file": self.cache.name,
                "sha256": self.sha,
                "stage": "Faults",
            }
            assert (
                self.cache.read_bytes() == (self.directory / "ocean.tsv").read_bytes()
            )
            result = self.check if op == "geology.check" else self.write
        return {
            "ok": True,
            "result": deepcopy(result),
            "project": "other" if op == self.changed else project,
        }

    def committed(self):
        self.check.update(self.write)
        self.check.update(
            before=self.write["after"], ready=False, already_imported=True
        )

    def request(self, op="geology.import", **values):
        return geology.request(op, {**self.args, **values}, "session", "user")


@pytest.fixture
def host(registered, tmp_path, monkeypatch):
    dataset, steps = registered
    steps[-1]["params"].update(well_tolerance_m=0, batch_name="CL")
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("No IPC during export")
    )
    export = studio.run(steps, "", True, "user")
    assert export["ok"], export
    directory = Path(export["steps"][-1]["result"]["directory"])
    instance = FaultHost(directory, tmp_path, dataset)
    monkeypatch.setattr(client, "request", instance.send)
    return instance


def test_faults_reuse_map_file_and_require_current_project_receipts(host):
    assert studio.definition()["capabilities"]["faults"] is True
    assert set(TRANSFER) == {"surfaces", "wells", "grid"}
    snapshot = {f.name: f.stat().st_mtime_ns for f in host.directory.iterdir()}
    assert len(snapshot) == 23
    assert host.request(checkpoint="")["error"]["code"] == "CHECKPOINT_REQUIRED"
    assert not host.calls
    ready = host.request("geology.check", expect="ready")
    assert ready["ok"], ready
    assert ready["result"]["transfer_status"] == "ready"
    host.calls.clear()
    saved = host.request()
    assert saved["ok"], saved
    assert host.calls == ["bridge.info", "geology.check", "geology.import"]
    host.committed()
    checked = host.request("geology.check", expect="verified")
    assert checked["ok"], checked
    for reply in (ready, saved, checked):
        data = reply["result"]
        assert data["kind"] == "faults" and data["run_id"] == host.directory.name
        assert data["fault_summary"] == SUMMARY and data["records"] == 7
        assert data["sha256"] == host.sha and data["batch"].startswith("CL_Faults_")
    assert not host.request()["ok"] and host.calls.count("geology.import") == 1
    host.check["stage_owned"] = False
    assert (
        host.request("geology.check", expect="verified")["error"]["code"]
        == "IMPORT_UNVERIFIED"
    )
    assert {f.name: f.stat().st_mtime_ns for f in host.directory.iterdir()} == snapshot
    assert list(host.cache.parent.iterdir()) == [host.cache]


def test_faults_gate_rejects_ignored_stage_stale_map_and_unknown_project(host):
    info = host.info
    for change in (
        {"version": "1.3.99"},
        {"version": "1.4.0-beta"},
        {"hostVersion": "2022.1"},
        {"protocol": True},
    ):
        host.info = {**info, **change}
        assert host.request()["error"]["code"] == "BRIDGE_UPGRADE"
    assert set(host.calls) == {"bridge.info"} and not host.cache.exists()
    host.info = {**info, "version": "1.4.0.0"}
    host.changed = "bridge.info"
    assert host.request()["error"]["code"] == "PROJECT_MISMATCH"
    host.changed = "geology.check"
    assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED"
    host.changed = None
    original = deepcopy(host.check)
    for field, value in (
        ("batch", original["batch"].replace("_Faults_", "_Map_")),
        ("group_sha256", "a" * 64),
        ("sha256", "0" * 64),
        ("records", 6),
        ("summary", "SURFACE=2, LINE=5"),
        ("fault_summary", {}),
        ("reference_sha256", ""),
        ("resampled", False),
        ("objects", [{}]),
        ("project_file_present", True),
        ("metric_confirmed", False),
        ("same_group", False),
        ("inventory_only", True),
        ("already_imported", True),
        ("same_reference", False),
    ):
        host.check = {**original, field: value}
        assert not host.request()["ok"], field
    for field, value in (
        ("FAULT", 1),
        ("FAULT", False),
        ("GRID", 0),
        ("SURFACE", 0),
        ("WELL", 0),
    ):
        counts = {**original["before"], field: value}
        host.check = {**original, "before": counts, "after": counts}
        assert not host.request()["ok"], field
    host.check = {
        **original,
        "ready": False,
        "blocked_code": "GEOLOGY_FAULTS_PREREQUISITES",
        "blocked_target": "Grid",
        "blocked_reason": "请核对同一批次的网格。",
    }
    error = host.request()["error"]
    assert error["code"] == "GEOLOGY_FAULTS_PREREQUISITES" and error["target"] == "Grid"
    assert "同一批次的网格" in error["message"]
    host.check = {**original, "inventory_only": True}
    status = host.request("geology.check")["result"]
    assert status["transfer_status"] == "review" and status["ready"] is False
    host.check = original
    host.cache.write_bytes(b"incomplete")
    assert host.request()["error"]["code"] == "EXCHANGE_DAMAGED"
    assert host.request("geology.check")["result"]["exchange_repaired"]
    assert "geology.import" not in host.calls
    host.changed = "geology.import"
    assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED"
    assert host.calls.count("geology.import") == 1


def test_faults_validate_every_object_and_unchanged_prior_inventory(host):
    expected = deepcopy(host.write)
    for key, value in (
        ("name", "CL_fault2"),
        ("name", "CL_trace1"),
        ("kind", "LINE"),
        ("id", ""),
        ("id", "id-2"),
        ("folder_id", "other"),
        ("folder_name", "other"),
        ("context_free", 1),
        ("domain", "TIME"),
        ("max_xyz_error_m", 0.001001),
        ("max_xyz_error_m", float("nan")),
        ("max_xyz_error_m", -1),
        ("child_signature", "a" * 63),
        ("child_signature", "2" * 64),
        ("missing", False),
        ("missing", 1),
        ("sticks", 1),
        ("samples", 3),
    ):
        host.write = deepcopy(expected)
        host.write["objects"][0][key] = value
        assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED", key
    for key, value in (
        ("before", {**expected["before"], "GRID": 2}),
        ("after", {**expected["after"], "LINE": 4}),
        ("after", {**expected["after"], "FAULT": 1}),
        ("objects", expected["objects"][:1]),
        ("reference_sha256", "a" * 64),
        ("same_digest", False),
        ("content_matches", False),
        ("stage_owned", False),
        ("inventory_only", True),
        ("verified", False),
    ):
        host.write = {**expected, key: value}
        assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED", key
    host.write = deepcopy(expected)
    host.committed()
    host.check["objects"][1]["sticks"] += 1
    assert (
        host.request("geology.check", expect="verified")["error"]["code"]
        == "IMPORT_UNVERIFIED"
    )


def _plan(dataset, full):
    kinds = (
        ["surfaces", "wells", "grid"] + (["tops", "logs"] if full else []) + ["faults"]
    )
    return [step for kind in kinds for step in _group(dataset, kind)]


@pytest.mark.parametrize("full", [False, True])
@pytest.mark.parametrize("mode", ["execute", "debug", "pinned"])
def test_faults_handoff_reuses_map_but_not_its_gate_or_write_key(
    full, mode, handoff, tmp_path, monkeypatch
):
    dataset, stages, previous = handoff
    if not full:
        stages[-1]["params"]["well_tolerance_m"] = 0
    steps = _plan(dataset, full)
    if mode == "pinned":
        report = studio.run(stages, "", True, "user")
        run = report["steps"][-1]["result"]["run_id"]
        for item in steps:
            item["params"]["checkpoint"] = run
    else:
        steps = stages + steps
    base = client.request
    faults = logs = None
    sequence = []
    build = geology._faults_exchange

    def inspect(directory, record):
        sequence.append(len(previous))
        return build(directory, record)

    def send(op, args, project):
        nonlocal faults, logs
        if op == "bridge.info":
            if faults is None:
                (directory,) = (geology._folder("user", dataset) / "runs").iterdir()
                faults = FaultHost(directory, tmp_path, dataset)
                if full:
                    logs = test_log_transfer.LogHost(directory, tmp_path, dataset)
                    base(op, args, project)  # Activate the Tops peer.
            return {"ok": True, "result": faults.info, "project": project}
        if "stage" in args:
            assert len([op for op, _ in previous if op == "geology.import"]) == (
                4 if full else 3
            )
            assert not full or "geology.import" in logs.calls
            peer = faults
        elif full and args["file"] == logs.cache.name:
            peer = logs
        else:
            return base(op, args, project)
        reply = peer.send(op, args, project)
        if op == "geology.import":
            peer.committed()
        return reply

    monkeypatch.setattr(client, "request", send)
    monkeypatch.setattr(geology, "_faults_exchange", inspect)
    draft = deepcopy(steps)
    assert pipeline.plan(steps)["ok"] and not sequence and not previous
    if mode == "debug":
        token, rows = "", []
        for n in range(1, len(steps) + 1):
            if n == len(steps) - 2:
                skipped = _step(steps, n + 1, token)
                assert skipped["error"]["source"] == n and not faults.calls
            row = _step(steps, n, token)
            assert row["ok"], row["error"]
            token = row["session"]
            rows += row["steps"]
        assert (
            _step(steps, len(steps) - 1, token)["error"]["code"]
            == "REPEAT_CONFIRM_REQUIRED"
        )
    else:
        result = pipeline.execute(steps, "session", read_only=False, agent_id="user")
        assert result["ok"], result["error"]
        rows = result["steps"]
    assert steps == draft and len(rows) == len(steps)
    assert len({s["result"]["run_id"] for s in rows}) == 1
    assert all(s["result"]["fault_summary"] == SUMMARY for s in rows[-3:])
    assert previous[0][1] == faults.sha
    assert len(list(faults.cache.parent.glob("*.tsv"))) == (5 if full else 3)
    assert sequence == [0, len(previous), len(previous), len(previous)]
    assert faults.calls == [
        "geology.check",
        "geology.check",
        "geology.import",
        "geology.check",
    ]


@pytest.mark.parametrize("pinned", [False, True])
def test_future_faults_preflight_requires_highest_host_before_first_write(
    handoff, pinned
):
    dataset, stages, calls = handoff
    steps = _plan(dataset, True)
    if pinned:
        run = studio.run(stages, "", True, "user")["steps"][-1]["result"]["run_id"]
        for step in steps:
            step["params"]["checkpoint"] = run
    else:
        steps = stages + steps
    error = pipeline.execute(steps, "session", read_only=False, agent_id="user")[
        "error"
    ]
    assert error["code"] == "BRIDGE_UPGRADE" and "1.4.0" in error["message"]
    assert error["index"] == (1 if pinned else 10) and not calls


@pytest.fixture
def no_sticks(model):
    for path in (model[0] / "faults").iterdir():
        path.write_text("X Y Z\n200 100 -120\n", "ascii")


def test_empty_faults_block_first_write_but_allow_ordinary_groups(no_sticks, handoff):
    dataset, stages, calls = handoff
    stages[-1]["params"]["well_tolerance_m"] = 0
    steps = stages + _plan(dataset, False)
    assert pipeline.plan(steps)["ok"]
    result = pipeline.execute(steps, "session", read_only=False, agent_id="user")
    assert result["error"]["code"] == "FAULTS_EMPTY" and result["error"]["index"] == 10
    assert not calls
    previous = pipeline.execute(steps[:-3], "session", read_only=False, agent_id="user")
    assert previous["ok"] and len(previous["steps"]) == 18
    assert len(calls) == 9
