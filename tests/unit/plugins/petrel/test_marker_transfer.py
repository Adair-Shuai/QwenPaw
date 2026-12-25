"""Exercise model checkpoints, real exchange bytes and import gates offline."""

import hashlib
import json
from copy import deepcopy
from pathlib import Path

import pytest

from plugins.bundle.petrel import client, geology, studio
from plugins.bundle.petrel.geology_specs import TRANSFER
from plugins.bundle.petrel.geomodel.marker_export import build_markers
from tests.unit.plugins.petrel import test_geomodel

model = test_geomodel.model
registered = test_geomodel.registered


class Host:
    """Only the named-pipe boundary is replaced. All file handling is real."""

    def __init__(self, directory, dataset, tmp_path):
        self.directory = directory
        record = json.loads((directory / "run.json").read_bytes())
        self.args = {"dataset": dataset, "checkpoint": directory.name, "kind": "tops"}
        self.payload = build_markers(directory, record)
        sha = hashlib.sha256(self.payload).hexdigest()
        self.cache = tmp_path / "UGSci/PetrelBridge/Imports" / f"model-{sha}.tsv"
        self.calls = []
        self.info = {
            "version": "1.2.0",
            "hostVersion": "2022.2",
            "protocol": 1,
            "pid": 123,
        }
        group = json.loads((directory / "export.json").read_bytes())["batch_sha256"]
        self.snapshot = {"WELL": 6, "GRID": 1, "MARKER": 0}
        base = {
            "batch": "CL_Tops_" + group[:8],
            "records": 11,
            "group_sha256": group,
            "sha256": sha,
            "wells_sha256": record["hashes"]["ocean_wells.tsv"],
            "logs_sha256": record["hashes"]["logs.npz"],
            "reference_sha256": "c" * 64,
            "dirty": True,
            "units": "m/m/m/m",
            "metric_confirmed": True,
            "crs_issue": "",
            "same_reference": True,
            "inventory_only": False,
            "owned": True,
            "same_group": True,
            "before": self.snapshot,
        }
        self.check = {
            **base,
            "resampled": True,
            "after": self.snapshot,
            "objects": [],
            "verified": False,
            "project_info_available": True,
            "unnamed": True,
            "name_blank": True,
            "project_file_present": False,
            "project_closed": False,
            "writable": True,
            "ready": True,
            "already_imported": False,
            "blocked_code": "",
        }
        self.write = {
            **base,
            "verified": True,
            "same_digest": True,
            "stage_owned": True,
            "content_matches": True,
            "after": {**self.snapshot, "MARKER": 11},
            "objects": [
                {
                    "id": "collection",
                    "kind": "TOPS",
                    "name": "CL_Tops",
                    "samples": 11,
                    "wells": 6,
                    "horizon_count": 2,
                    "horizons": [
                        {"name": "d3-1", "samples": 6, "id": "h3"},
                        {"name": "d4-1", "samples": 5, "id": "h4"},
                    ],
                    "zone_count": 1,
                    "missing_pairs": 1,
                    "missing_zones_excluded": True,
                    "max_trajectory_error_m": 0.001,
                    "max_marker_error_m": 0.0,
                    "max_md_error_m": 0.0,
                }
            ],
        }
        self.project_change = None
        self.failure = {}

    def send(self, op, args, project):
        self.calls.append(op)
        assert project == "session"
        if op == "bridge.info":
            assert args == {}
            body = self.info
        else:
            assert set(args) == {"file", "sha256"}
            assert args["file"] == self.cache.name
            assert self.cache.read_bytes() == self.payload
            assert args["sha256"] == hashlib.sha256(self.payload).hexdigest()
            body = self.check if op == "geology.check" else self.write
        if op in self.failure:
            return self.failure[op]
        return {
            "ok": True,
            "project": "changed" if op == self.project_change else project,
            "result": deepcopy(body),
        }

    def request(self, op="geology.import", **params):
        return geology.request(op, {**self.args, **params}, "session", "user")


@pytest.fixture
def host(registered, tmp_path, monkeypatch):
    dataset, steps = registered
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("Local model must not access Petrel")
    )
    steps[-1]["params"].update(well_tolerance_m=0.01, batch_name="CL")
    result = studio.run(steps, "", True, "user")
    assert result["ok"], result
    instance = Host(Path(result["steps"][-1]["result"]["directory"]), dataset, tmp_path)
    monkeypatch.setattr(client, "request", instance.send)
    return instance


def test_optional_tops_are_generated_and_gated_without_changing_the_model(host):
    assert studio.definition()["capabilities"]["tops"] is True
    assert set(TRANSFER) == {"surfaces", "wells", "grid"}
    original = {p.name: p.stat().st_mtime_ns for p in host.directory.iterdir()}
    assert len(original) == 23  # 22 immutable outputs plus run.json
    assert host.request(checkpoint="")["error"]["code"] == "CHECKPOINT_REQUIRED"
    assert not host.calls
    assert (
        host.request("geology.check", expect="ready")["result"]["transfer_status"]
        == "ready"
    )
    assert host.calls == ["bridge.info", "geology.check"]
    host.calls.clear()
    host.info["version"] = "1.2.0.0"
    posted = host.request()
    assert posted["ok"], posted
    result = posted["result"]
    assert result["transfer_status"] == "verified"
    assert result["marker_summary"] == {
        "horizons": {"d3-1": 6, "d4-1": 5},
        "picks": 11,
        "wells": 6,
        "complete_wells": 5,
        "incomplete_wells": 1,
        "missing_pairs": 1,
        "missing_by_horizon": {"d3-1": 0, "d4-1": 1},
    }
    assert host.calls == ["bridge.info", "geology.check", "geology.import"]
    host.check.update(host.write)
    host.check.update(
        before=host.write["after"],
        ready=False,
        already_imported=True,
        blocked_code="NAME_CONFLICT",
    )
    verified = host.request("geology.check", expect="verified")
    assert (
        verified["ok"]
        and verified["result"]["marker_summary"] == result["marker_summary"]
    )
    assert not host.request()["ok"]
    assert host.calls.count("geology.import") == 1
    assert original == {p.name: p.stat().st_mtime_ns for p in host.directory.iterdir()}


def test_only_compatible_version_envelope_and_same_project_can_proceed(host):
    original = host.info.copy()
    for changed in [
        {"version": "1.1.99.99"},
        {"version": "1.2"},
        {"version": "1.2.0-beta"},
        {"version": None},
        {"hostVersion": "2021.1"},
        {"protocol": 2},
        {"protocol": True},
    ]:
        host.info = {**original, **changed}
        assert host.request()["error"]["code"] == "BRIDGE_UPGRADE"
    assert set(host.calls) == {"bridge.info"} and not host.cache.exists()
    host.info = {**original, "version": "1.10.0"}
    host.project_change = "bridge.info"
    assert host.request()["error"]["code"] == "PROJECT_MISMATCH"
    host.project_change = "geology.check"
    assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED"
    assert "geology.import" not in host.calls
    host.project_change = "geology.import"
    assert host.request()["error"]["code"] == "IMPORT_UNVERIFIED"
    assert host.calls.count("geology.import") == 1


def test_tops_requires_consistent_live_check_and_preserves_block_targets(host):
    original = host.check.copy()
    for key, value in (
        ("ready", False),
        ("owned", False),
        ("same_group", False),
        ("same_reference", False),
        ("group_sha256", "a" * 64),
        ("sha256", "b" * 64),
        ("logs_sha256", "a" * 64),
        ("wells_sha256", "b" * 64),
        ("records", 10),
        ("batch", "different"),
        ("marker_summary", {}),
        ("inventory_only", True),
        ("already_imported", True),
        ("verified", True),
        ("resampled", False),
        ("after", {}),
        ("objects", [{"id": "unexpected"}]),
    ):
        host.check = {**original, key: value}
        assert not host.request()["ok"], key
    for suffix in ("PREREQUISITES", "TRAJECTORY", "UNAVAILABLE"):
        code = "GEOLOGY_TOPS_" + suffix
        host.check = {
            **original,
            "blocked_code": code,
            "blocked_reason": "请先核对目标井",
            "blocked_target": "T_A",
        }
        error = host.request()["error"]
        assert (
            error["code"] == code
            and error["target"] == "T_A"
            and "目标井" in error["message"]
        )
    assert "geology.import" not in host.calls


def test_unverified_or_uncertain_mutations_are_never_replayed(host):
    original = deepcopy(host.write)
    for changed in [
        {"verified": False},
        {"same_group": False},
        {"same_digest": False},
        {"inventory_only": True},
        {"before": {}},
        {"reference_sha256": "b" * 64},
        {"group_sha256": "f" * 64},
        {"logs_sha256": "4" * 64},
        {"wells_sha256": "5" * 64},
        {"records": 12},
        {"objects": original["objects"] * 2},
        *[
            {"objects": [{**original["objects"][0], k: v}]}
            for k, v in (
                ("id", ""),
                ("samples", True),
                ("kind", "WELL"),
                ("name", "altered"),
                ("wells", 5),
                ("horizon_count", 1),
                ("horizons", list(reversed(original["objects"][0]["horizons"]))),
                ("missing_pairs", 0),
                ("missing_zones_excluded", False),
                ("max_trajectory_error_m", 0.0011),
                ("max_marker_error_m", float("nan")),
                ("max_md_error_m", -0.1),
            )
        ],
    ]:
        host.calls.clear()
        host.write = {**original, **changed}
        error = host.request()["error"]
        assert error["code"] == "IMPORT_UNVERIFIED" and error["retryable"] is False
        assert host.calls == ["bridge.info", "geology.check", "geology.import"]
    for code in ("GEOLOGY_TOPS_TRAJECTORY", "COMMIT_UNVERIFIED", "OUTCOME_UNKNOWN"):
        host.calls.clear()
        response = client.failure(code, "请人工核对", "T_A", retryable=False)
        host.failure["geology.import"] = response
        assert host.request() == response
        assert host.calls.count("geology.import") == 1


def test_tops_repair_is_only_for_the_selected_check_and_never_for_a_write(host):
    assert host.request("geology.check")["ok"]
    other = host.cache.with_name("model-" + "1" * 64 + ".tsv")
    other.write_bytes(b"leave alone")
    host.cache.write_bytes(b"truncated")
    host.calls.clear()
    assert host.request()["error"]["code"] == "EXCHANGE_DAMAGED"
    assert host.calls == ["bridge.info"] and host.cache.read_bytes() == b"truncated"
    assert host.request("geology.check")["result"]["exchange_repaired"]
    assert (
        host.cache.read_bytes() == host.payload and other.read_bytes() == b"leave alone"
    )
    host.cache.unlink()
    host.cache.hardlink_to(other)
    assert host.request("geology.check")["error"]["code"] == "INVALID_DIRECTORY"
    assert other.read_bytes() == b"leave alone"
    host.calls.clear()
    (host.directory / "logs.npz").write_bytes(b"changed")
    assert host.request()["error"]["code"] == "INVALID_CHECKPOINT"
    assert not host.calls


def test_catalog_only_is_never_readback_evidence(host, monkeypatch):
    host.check.update(host.write)
    host.check.update(
        inventory_only=True,
        before=host.write["after"],
        ready=True,
        already_imported=True,
    )
    result = host.request("geology.check")["result"]
    assert (
        not result["verified"]
        and not result["ready"]
        and result["transfer_status"] == "review"
    )
    assert "仅核对目录" in result["inventory_note"]
    assert (
        "仅核对目录"
        in host.request("geology.check", expect="verified")["error"]["message"]
    )
    assert not host.request()["ok"]
    assert "geology.import" not in host.calls

    def old_group(op, args, project):
        assert op == "geology.check"
        return {
            "ok": True,
            "result": {
                "sha256": args["sha256"],
                "inventory_only": True,
                "ready": True,
                "verified": True,
            },
        }

    monkeypatch.setattr(client, "request", old_group)
    assert (
        host.request("geology.check", kind="grid")["result"]["transfer_status"]
        == "review"
    )
