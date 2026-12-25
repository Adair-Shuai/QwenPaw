"""Real archived well logs and execution plans, with only the IPC peer replaced."""

import hashlib
import json
from copy import deepcopy
from pathlib import Path

import pytest

from plugins.bundle.petrel import client, geology, pipeline, studio
from plugins.bundle.petrel.geomodel.log_export import build_logs
from plugins.bundle.petrel.geology_specs import TRANSFER
from tests.unit.plugins.petrel import test_geomodel, test_transfer_receipts

model = test_geomodel.model
registered = test_geomodel.registered
handoff = test_transfer_receipts.handoff
_group = test_transfer_receipts._group
_step = test_transfer_receipts._step

SUMMARY = {
    "wells": 6,
    "curves": 12,
    "samples": 30,
    "versions": {
        "PORO": {"wells": 6, "samples": 18},
        "LITH": {"wells": 6, "samples": 12},
    },
}


class LogHost:
    def __init__(self, directory, tmp_path, dataset):
        self.directory = directory
        self.args = {"dataset": dataset, "checkpoint": directory.name, "kind": "logs"}
        record = json.loads((directory / "run.json").read_bytes())
        self.payload = build_logs(directory, record)
        sha = hashlib.sha256(self.payload).hexdigest()
        self.cache = tmp_path / "UGSci/PetrelBridge/Imports" / f"model-{sha}.tsv"
        self.calls = []
        self.changed = None
        self.info = {
            "version": "1.3.0",
            "protocol": 1,
            "hostVersion": "2022.2",
            "pid": 123,
        }
        group = json.loads((directory / "export.json").read_bytes())["batch_sha256"]
        before = {"WELL": 6, "GRID": 1, "LOG": 0, "WELL_LOG": 0}
        base = dict(
            batch="CL_Logs_" + group[:8],
            summary="LOG=2",
            records=30,
            sha256=sha,
            group_sha256=group,
            logs_sha256=record["hashes"]["logs.npz"],
            wells_sha256=record["hashes"]["ocean_wells.tsv"],
            reference_sha256="d" * 64,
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
            base,
            resampled=True,
            after=before.copy(),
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
            base,
            verified=True,
            same_digest=True,
            stage_owned=True,
            content_matches=True,
            after={**before, "LOG": 2, "WELL_LOG": 12},
            objects=[
                dict(
                    id="id-" + curve,
                    kind="LOG",
                    name="CL_" + name,
                    curve=curve,
                    wells=6,
                    samples=samples,
                    missing=0,
                    max_md_error_m=0.001,
                    native_domain="MD",
                    native_index_verified=True,
                    max_value_error=err,
                    child_signature=signature * 64,
                )
                for curve, name, samples, err, signature in (
                    ("PORO", "PROS", 18, 1e-6, "e"),
                    ("LITH", "LITH_CODE", 12, 0, "f"),
                )
            ],
        )

    def send(self, op, args, project):
        self.calls.append(op)
        assert project == "session"
        if op == "bridge.info":
            assert not args
            result = self.info
        else:
            assert args == {"file": self.cache.name, "sha256": self.check_digest}
            assert self.cache.read_bytes() == self.payload
            assert op in ("geology.check", "geology.import")
            result = self.check if op == "geology.check" else self.write
        return {
            "ok": True,
            "project": "changed" if self.changed == op else project,
            "result": deepcopy(result),
        }

    @property
    def check_digest(self):
        return hashlib.sha256(self.payload).hexdigest()

    def committed(self):
        self.check.update(self.write)
        self.check.update(
            before=self.write["after"], ready=False, already_imported=True
        )

    def request(self, op="geology.import", **params):
        return geology.request(op, {**self.args, **params}, "session", "user")


@pytest.fixture
def host(registered, tmp_path, monkeypatch):
    dataset, steps = registered
    steps[-1]["params"].update(well_tolerance_m=0.01, batch_name="CL")
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("No IPC during local export")
    )
    report = studio.run(steps, "", True, "user")
    assert report["ok"]
    directory = Path(report["steps"][-1]["result"]["directory"])
    instance = LogHost(directory, tmp_path, dataset)
    monkeypatch.setattr(client, "request", instance.send)
    return instance


def test_optional_logs_keep_export_immutable_and_verify_both_versions(host):
    assert studio.definition()["capabilities"]["logs"] is True
    assert set(TRANSFER) == {"surfaces", "wells", "grid"}
    snapshot = {p.name: p.stat().st_mtime_ns for p in host.directory.iterdir()}
    assert len(snapshot) == 23  # 22 ordinary files and the manifest.
    assert host.request(checkpoint="")["error"]["code"] == "CHECKPOINT_REQUIRED"
    assert not host.calls
    prepared = host.request("geology.check", expect="ready")
    assert prepared["ok"] and prepared["result"]["transfer_status"] == "ready"
    assert host.calls == ["bridge.info", "geology.check"]
    host.calls.clear()
    response = host.request()
    assert response["ok"], response
    assert host.calls == ["bridge.info", "geology.check", "geology.import"]
    host.committed()
    verified = host.request("geology.check", expect="verified")
    assert verified["ok"] and verified["result"]["transfer_status"] == "verified"
    for row in (prepared, response, verified):
        result = row["result"]
        assert result["log_summary"] == SUMMARY and result["records"] == 30
        assert result["kind"] == "logs" and result["run_id"] == host.directory.name
        assert result["sha256"] == host.check_digest
        assert "CL_A0" not in json.dumps(result)
    assert snapshot == {p.name: p.stat().st_mtime_ns for p in host.directory.iterdir()}
    assert host.calls.count("geology.import") == 1


def test_logs_gate_rejects_older_hosts_switched_project_or_damaged_cache(host):
    info = host.info
    for change in (
        {"version": "1.2.99"},
        {"version": "1.3.0-beta"},
        {"version": "1.3"},
        {"hostVersion": "2022.1"},
        {"protocol": 2},
        {"protocol": True},
    ):
        host.info = {**info, **change}
        assert host.request()["error"]["code"] == "BRIDGE_UPGRADE"
    assert set(host.calls) == {"bridge.info"} and not host.cache.exists()
    host.info = {**info, "version": "1.3.0.0"}
    host.changed = "bridge.info"
    assert host.request()["error"]["code"] == "PROJECT_MISMATCH"
    host.changed = "geology.check"
    assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED"
    host.changed = None
    host.cache.write_bytes(b"truncated")
    assert host.request()["error"]["code"] == "EXCHANGE_DAMAGED"
    assert host.cache.read_bytes() == b"truncated"
    assert host.request("geology.check")["result"]["exchange_repaired"]
    assert "geology.import" not in host.calls
    host.changed = "geology.import"
    assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED"
    assert host.calls.count("geology.import") == 1


def test_logs_ready_binds_wells_group_and_stage_three_samples(host):
    original = deepcopy(host.check)
    for field, value in (
        ("group_sha256", "0" * 64),
        ("wells_sha256", "a" * 64),
        ("logs_sha256", "f" * 64),
        ("sha256", "0" * 64),
        ("summary", "LOG=1"),
        ("records", 29),
        ("log_summary", {}),
        ("verified", True),
        ("inventory_only", True),
        ("ready", False),
        ("objects", [{}]),
        ("already_imported", True),
        ("after", {}),
        ("same_reference", False),
        ("project_file_present", True),
    ):
        host.check = {**original, field: value}
        assert not host.request()["ok"], field
    for suffix in ("PREREQUISITES", "TRAJECTORY", "UNAVAILABLE", "MISMATCH"):
        code = "GEOLOGY_LOGS_" + suffix
        host.check = {
            **original,
            "ready": False,
            "blocked_code": code,
            "blocked_target": "CL_PROS",
            "blocked_reason": "请核对目标井。",
        }
        error = host.request()["error"]
        assert error["code"] == code and error["target"] == "CL_PROS"
        assert "核对目标井" in error["message"]
    host.check = {**original, "inventory_only": True}
    status = host.request("geology.check")["result"]
    assert status["transfer_status"] == "review" and status["ready"] is False
    assert "geology.import" not in host.calls


def test_log_readback_requires_identity_counts_precision_and_no_missing_points(host):
    expected = deepcopy(host.write)
    bad_rows = [
        (0, "id", ""),
        (0, "id", "id-LITH"),
        (0, "kind", "GRID"),
        (1, "curve", "PORO"),
        (0, "name", "OTHER_PROS"),
        (0, "child_signature", "invalid"),
        (1, "child_signature", "e" * 64),
        (0, "wells", 5),
        (1, "samples", 11),
        (1, "missing", 1),
        (0, "missing", False),
        (1, "max_md_error_m", 0.0010001),
        (0, "native_domain", "TVD"),
        (1, "native_index_verified", False),
        (0, "native_index_verified", 1),
        (0, "max_value_error", 1.00001e-6),
        (1, "max_value_error", 1e-14),
        (1, "max_value_error", float("nan")),
    ]
    for pos, name, value in bad_rows:
        host.write = deepcopy(expected)
        host.write["objects"][pos][name] = value
        host.calls.clear()
        error = host.request()["error"]
        assert error["code"] == "IMPORT_UNVERIFIED" and error["retryable"] is False
        assert host.calls.count("geology.import") == 1
    for key, value in (
        ("objects", expected["objects"][:1]),
        ("reference_sha256", "a" * 64),
        ("before", {**expected["before"], "GRID": 0}),
        ("after", {**expected["after"], "WELL_LOG": 11}),
        ("after", {**expected["after"], "LOG": 1}),
        ("after", {**expected["after"], "WELL": 5}),
        ("same_digest", False),
        ("content_matches", False),
    ):
        host.write = {**expected, key: value}
        assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED", key
    host.write = deepcopy(expected)
    host.committed()
    host.check["objects"][1]["samples"] += 1
    assert (
        host.request("geology.check", expect="verified")["error"]["code"]
        == "IMPORT_UNVERIFIED"
    )


@pytest.mark.parametrize("mode", ["execute", "debug"])
def test_five_group_handoff_pins_logs_at_first_ready_and_reads_back(
    mode, handoff, tmp_path, monkeypatch
):
    dataset, steps, previous = handoff
    for group in ("surfaces", "wells", "grid", "tops", "logs"):
        steps.extend(_group(dataset, group))
    base = client.request
    host = None
    sequence = []

    def send(op, args, project):
        nonlocal host
        if op == "bridge.info":
            if host is None:
                (directory,) = (geology._folder("user", dataset) / "runs").iterdir()
                host = LogHost(directory, tmp_path, dataset)
            response = base(op, args, project)
            response["result"]["version"] = "1.3.0"
            return response
        if args["file"] == host.cache.name:
            assert len([o for o, _ in previous if o == "geology.import"]) == 4
            response = host.send(op, args, project)
            if op == "geology.import":
                host.committed()
            return response
        return base(op, args, project)

    build = geology._logs_exchange

    def count(directory, record):
        sequence.append(len(previous))
        return build(directory, record)

    monkeypatch.setattr(geology, "_logs_exchange", count)
    monkeypatch.setattr(client, "request", send)
    draft = deepcopy(steps)
    assert pipeline.plan(steps)["ok"] and not sequence
    if mode == "execute":
        reply = pipeline.execute(steps, "session", read_only=False, agent_id="user")
        assert reply["ok"], reply["error"]
        rows = reply["steps"]
    else:
        token, rows = "", []
        for index in range(1, 25):
            if index == 22:
                miss = _step(steps, 23, token)
                assert miss["error"]["source"] == 22 and not host.calls
            row = _step(steps, index, token)
            assert row["ok"], row["error"]
            token = row["session"]
            rows += row["steps"]
        assert _step(steps, 23, token)["error"]["code"] == "REPEAT_CONFIRM_REQUIRED"
    assert len(rows) == 24 and steps == draft
    assert len(set(row["result"]["run_id"] for row in rows)) == 1
    assert all(row["result"]["log_summary"] == SUMMARY for row in rows[-3:])
    assert sequence == [0, len(previous), len(previous), len(previous)]
    assert host.calls == [
        "geology.check",
        "geology.check",
        "geology.import",
        "geology.check",
    ]


@pytest.mark.parametrize("issue", ["LOGS_PRECISION", "BRIDGE_UPGRADE"])
def test_future_logs_stop_earlier_writes_on_legacy_trajectory_or_host(handoff, issue):
    dataset, stages, calls = handoff
    logs = _group(dataset, "logs")
    steps = (
        stages
        + _group(dataset)
        + _group(dataset, "wells")
        + _group(dataset, "grid")
        + logs
    )
    assert pipeline.plan(steps)["ok"]
    if issue == "LOGS_PRECISION":
        stages[-1]["params"]["well_tolerance_m"] = 0
    legacy = pipeline.execute(steps, "session", read_only=False, agent_id="user")
    assert legacy["error"]["code"] == issue and legacy["error"]["index"] == 10
    assert not calls
