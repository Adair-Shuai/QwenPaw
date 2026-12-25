"""Run real local scenario branches over a synthetic survey, offline."""

import json
import os
import threading
from copy import deepcopy
from pathlib import Path

import numpy as np
import pytest

from plugins.bundle.petrel import client, composition, geology, geomodel, studio
from tests.unit.plugins.petrel import test_geomodel

model = test_geomodel.model
registered = test_geomodel.registered


@pytest.fixture(autouse=True)
def no_host(monkeypatch):
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("local branches cannot use Petrel")
    )


def config_for(registered, last="export"):
    dataset, steps = registered
    receipt = studio.run(steps[: geomodel.STAGES.index(last) + 1], "", True, "user")
    assert receipt["ok"], receipt
    return {
        "dataset": dataset,
        "checkpoint": receipt["steps"][-1]["result"]["run_id"],
        "start": "properties",
        "end": "qc",
        "workers": 2,
        "items": [{"id": "case1"}, {"id": "case2"}],
    }


def compose(config, mode="run", **args):
    body = {"mode": mode, "config": config, **args}
    original = deepcopy(body)
    answer = composition.compose("user", body)
    assert original == body
    assert answer["ok"], answer
    json.dumps(answer, allow_nan=False)
    return answer["result"]


def snapshot(folder):
    return {
        p.relative_to(folder): geomodel.digest(p)
        for p in folder.rglob("*")
        if p.is_file()
    }


def report(config, key):
    answer = geology.report("user", config["dataset"], key)
    assert answer["ok"], answer
    return answer["result"]


def test_preview_parallel_real_grid_branches_do_not_become_implicit_latest(
    registered, monkeypatch
):
    config = config_for(registered, last="grid")
    config.update(
        params={"properties": {"max_porosity_pct": {"ref": "item.value.limit"}}},
        items=[
            {"id": "full", "value": {"limit": 40}},
            {"id": "low", "value": {"limit": 10}},
        ],
    )
    dataset = config["dataset"]
    folder = geology._folder("user", dataset)
    original = snapshot(folder)
    preview = compose(config, "preview")
    assert preview["counts"]["ready"] == 2
    assert preview["items"][1]["params"]["properties"]["max_porosity_pct"] == 10
    assert snapshot(folder) == original

    barrier = threading.Barrier(2, timeout=10)
    workers = set()
    advance = geology._advance

    def observe(stage, source, path, workspace, values, context):
        if stage == "properties":
            workers.add((threading.get_ident(), workspace))
            barrier.wait()
            with pytest.raises(geology.Issue, match="仍有节点"), geology._lock(folder):
                pytest.fail("missing dataset lock")
        return advance(stage, source, path, workspace, values, context)

    monkeypatch.setattr(geology, "_advance", observe)
    result = compose(config)
    assert result["workers"] == len(workers) == 2, [
        r.get("error") for r in result["items"]
    ]
    assert len({w[0] for w in workers}) == len({w[1] for w in workers}) == 2
    assert result["counts"] == {"ready": 0, "completed": 2, "paused": 0, "failed": 0}
    full, low = result["items"]
    assert [full["id"], low["id"]] == ["full", "low"]
    assert full["metrics"]["active_cells"] == 32
    assert low["metrics"]["active_cells"] == 16
    assert low["metrics"]["porosity_mean"] == pytest.approx(0.05)
    now = snapshot(folder)
    assert all(now[name] == digest for name, digest in original.items())
    assert not list(folder.parent.glob(".compose-*"))
    visible = geology.datasets("user")["result"][0]["runs"]
    assert {x["run_id"] for x in visible} == {
        full["run_id"],
        low["run_id"],
        config["checkpoint"],
    }
    for row in (full, low):
        record = report(config, row["run_id"])
        assert record["derived_from"] == config["checkpoint"]
        assert record["composition"]["id"] == row["id"]
        assert (
            record["details"]["qc"]["pore_volume_m3"]
            == row["metrics"]["pore_volume_m3"]
        )
        with np.load(Path(record["directory"]) / "properties.npz") as arrays:
            assert arrays["actnum"].sum() == row["metrics"]["active_cells"]
    # An ordinary local continuation still targets the original, incomplete grid.
    answer = geology.request("geology.qc", {"dataset": dataset}, "", "user")
    assert answer["error"]["code"] == "MISSING_DEPENDENCY"
    assert answer["error"]["stage"] == "properties"


def test_well_controls_stop_before_export_and_only_retry_preserves_every_run(
    registered,
):
    config = config_for(registered)
    config.update(
        end="export",
        params={
            "properties": {"max_porosity_pct": 10},
            "export": {"batch_name": {"ref": "source.run_id"}},
        },
        items=[{"id": "left", "well": "a0"}, {"id": "right", "well": "A5"}],
        conditions=[
            {"ref": "well.poro_cells", "op": ">=", "value": 1},
            {
                "ref": "qc.inverted_cells",
                "op": "==",
                "value": {"ref": "source.qc.inverted_cells"},
            },
        ],
    )
    left, right = compose(config)["items"]
    assert left["status"] == "completed"
    assert left["metrics"]["well_poro_cells"] == 2
    assert left["metrics"]["well_poro_samples"] == 3
    assert left["metrics"]["well_lith_cells"] == 2
    assert left["params"]["export"]["batch_name"] == config["checkpoint"]
    first = report(config, left["run_id"])
    assert first["stage"] == "export"
    assert first["details"]["export"]["batch_names"]["Map"].startswith(
        config["checkpoint"]
    )
    assert right["stage"] == "properties" and right["status"] == "paused"
    assert right["checks"][0]["actual"] == 0
    assert right["error"]["code"] == "COMPOSITION_PAUSED"
    assert right["error"]["target"] == "conditions.0"
    paused = report(config, right["run_id"])
    assert paused["composition"]["status"] == "paused"
    assert not (Path(paused["directory"]) / "qc.json").exists()
    assert not (Path(paused["directory"]) / "ocean.tsv").exists()
    folder = geology._folder("user", config["dataset"])
    before = snapshot(folder)
    config["items"][1]["params"] = {"properties": {"max_porosity_pct": 40}}
    result = compose(config, only="right")
    assert result["workers"] == len(result["items"]) == 1
    retried = result["items"][0]
    assert retried["id"] == "right" and retried["status"] == "completed"
    assert retried["run_id"] not in {
        left["run_id"],
        right["run_id"],
        config["checkpoint"],
    }
    assert retried["metrics"]["well_poro_cells"] == 2
    after = snapshot(folder)
    assert all(after[name] == digest for name, digest in before.items())
    assert len(list((folder / "runs").iterdir())) == 4
    # A gate on a copied upstream result still runs before any local export.
    config.update(
        start="export",
        params={},
        items=[{"id": "blocked"}],
        conditions=[{"ref": "qc.active_cells", "op": ">", "value": 32}],
    )
    for mode in ("preview", "run"):
        row = compose(config, mode)["items"][0]
        assert row["status"] == "paused" and "run_id" not in row
    assert snapshot(folder) == after


def test_use_new_upstream_values_not_old_results_and_replay_from_wells(registered):
    config = config_for(registered)
    config.update(
        start="wells",
        params={
            "wells": {"x_prefix": {"ref": "source.wells.params.x_prefix"}},
            "surfaces": {
                "nx": {"ref": "item.value"},
                "ny": {"ref": "source.surfaces.ny"},
            },
            "grid": {"nz": {"ref": "surfaces.nx"}},
            "properties": {"ref": "source.properties.params"},
        },
        items=[{"id": "zone", "top": "d3-1", "base": "d4-1", "value": 6}],
        conditions=[
            {
                "ref": "qc.active_cells",
                "op": "==",
                "value": {"ref": "grid.active_cells"},
            }
        ],
    )
    preview = compose(config, "preview")["items"][0]
    assert preview["params"]["grid"]["nz"] == {"ref": "surfaces.nx"}
    row = compose(config)["items"][0]
    assert row["status"] == "completed", row
    assert row["params"]["grid"]["nz"] == 6
    assert row["metrics"]["active_cells"] == 6 * 4 * 6
    actual = report(config, row["run_id"])
    assert actual["details"]["surfaces"]["top"]["zone"] == "d3-1"
    assert actual["details"]["surfaces"]["base"]["zone"] == "d4-1"
    assert (
        actual["details"]["properties"]["params"]
        == report(config, config["checkpoint"])["params"]["properties"]
    )
    assert actual["derived_from"] == config["checkpoint"]


def test_branch_error_is_scoped_and_retry_uses_pinned_checkpoint(registered):
    config = config_for(registered)
    config.update(
        params={"properties": {"neighbors": {"ref": "item.value"}}},
        items=[
            {"id": "ok", "value": 3},
            {"id": "bad", "value": 100},
            {"id": "missing", "well": "A10", "value": 2},
            {
                "id": "empty",
                "value": 1,
                "params": {"properties": {"max_porosity_pct": 1}},
            },
        ],
    )
    good, invalid, missing, unsupported = compose(config)["items"]
    assert good["status"] == "completed"
    assert invalid["error"]["code"] == "INVALID_ARGUMENT"
    assert missing["error"]["code"] == "COMPOSITION_WELL"
    assert unsupported["error"]["code"] == "MODEL_VALIDATION"
    assert unsupported["error"]["target"] == "geology.properties"
    assert all(
        row["status"] == "failed" and "run_id" not in row
        for row in (invalid, missing, unsupported)
    )
    config["items"][1]["value"] = 4
    row = compose(config, only="bad")["items"][0]
    assert row["status"] == "completed"
    assert report(config, row["run_id"])["derived_from"] == config["checkpoint"]
    assert geology.datasets("user")["result"][0]["run_count"] == 3


def test_distinct_intervals_recompute_geology_and_qc_can_veto_export(model, request):
    src, _ = model
    top = (src / "surfaces" / "d4_depth.csv").read_text(encoding="utf-8")
    (src / "surfaces" / "d5_depth.csv").write_text(
        top.replace(",120", ",140"), encoding="utf-8"
    )
    with (src / "tops" / "markers.csv").open("a", encoding="utf-8") as markers:
        for n in range(6):
            markers.write(f"\nA{n},d5-1,151")
            with (src / "logs" / f"A{n}.txt").open("a", encoding="ascii") as log:
                log.write("135 30\n144 30\n")
    config = config_for(request.getfixturevalue("registered"))
    config.update(
        start="surfaces",
        end="export",
        params={"properties": {"ref": "item.value"}},
        items=[
            {"id": "d3", "top": "d3-1", "base": "d4-1", "value": {"neighbors": 5}},
            {"id": "d4", "top": "d4-1", "base": "d5-1", "value": {"neighbors": 6}},
        ],
        conditions=[{"ref": "qc.porosity_mean", "op": "<", "value": 0.25}],
    )
    upper, lower = compose(config)["items"]
    assert upper["stage"] == "export" and upper["status"] == "completed"
    assert upper["metrics"]["porosity_mean"] == pytest.approx(0.125)
    assert lower["stage"] == "qc" and lower["status"] == "paused"
    assert lower["checks"][0]["actual"] == pytest.approx(0.30)
    assert lower["params"]["properties"]["neighbors"] == 6
    new = report(config, lower["run_id"])
    assert new["details"]["surfaces"]["top"]["zone"] == "d4-1"
    assert new["details"]["surfaces"]["base"]["zone"] == "d5-1"
    assert "export" not in new["details"]
    assert not (Path(new["directory"]) / "model.grdecl").exists()


def test_explicit_parent_cannot_skip_dependencies_or_fall_back_to_newer_run(registered):
    config = config_for(registered, "logs")
    complete = config_for(registered)
    folder = geology._folder("user", config["dataset"])
    before = snapshot(folder)
    for mode in ("preview", "run"):
        blocked = composition.compose("user", {"mode": mode, "config": config})
        assert blocked["error"]["code"] == "MISSING_DEPENDENCY"
        assert blocked["error"]["stage"] == "surfaces"
        complete["conditions"] = [{"ref": "well.poro_cells", "op": ">", "value": 0}]
        row = compose(complete, mode, only="case1")["items"][0]
        assert row["error"]["code"] == "COMPOSITION_WELL"
        assert row["status"] == "failed" and "run_id" not in row
    assert snapshot(folder) == before


def test_source_verification_permissions_and_changed_files(
    registered, model, monkeypatch
):
    config = config_for(registered)
    folder = geology._folder("user", config["dataset"])
    before = snapshot(folder)
    body = {"mode": "run", "config": config}
    assert composition.compose("other", body)["error"]["code"] == "MISSING_CHECKPOINT"
    assert (
        composition.compose("user", {**body, "only": "wrong"})["error"]["target"]
        == "only"
    )
    with monkeypatch.context() as patch:

        def deny(steps, agent):
            assert (
                steps == [{"op": "geology.properties"}, {"op": "geology.qc"}]
                and agent == "user"
            )
            return client.failure("TOOL_DISABLED", "已停用", "petrel_geology_qc")

        patch.setattr(studio, "check_permissions", deny)
        assert composition.compose("user", body)["error"]["code"] == "TOOL_DISABLED"
    with geology._lock(folder):
        assert composition.compose("user", body)["error"]["code"] == "DATASET_BUSY"
    with composition._RUNNING:
        assert composition.compose("user", body)["error"]["code"] == "COMPOSITION_BUSY"
    assert snapshot(folder) == before
    # Even a later file which would not be copied invalidates the parent.
    deck = folder / "runs" / config["checkpoint"] / "model.grdecl"
    old = deck.read_bytes()
    deck.write_bytes(b"tampered")
    assert composition.compose("user", body)["error"]["code"] == "INVALID_CHECKPOINT"
    deck.write_bytes(old)
    (model[0] / "extra.csv").write_text("changed", encoding="ascii")
    assert composition.compose("user", body)["error"]["code"] == "SOURCE_CHANGED"
    assert snapshot(folder) == before


def test_changed_input_during_run_discards_pending_outputs(
    registered, model, monkeypatch
):
    config = config_for(registered)
    folder = geology._folder("user", config["dataset"])
    advance = geology._advance
    before = snapshot(folder)

    def mutate(*args):
        result = advance(*args)
        if args[0] == "qc":
            (model[0] / "survey-added.txt").write_text("new", encoding="ascii")
        return result

    monkeypatch.setattr(geology, "_advance", mutate)
    answer = composition.compose(
        "user", {"mode": "run", "config": config, "only": "case1"}
    )
    assert answer["error"]["code"] == "SOURCE_CHANGED"
    assert snapshot(folder) == before
    assert not list(folder.parent.glob(".compose-*"))


def test_nonresident_data_uses_verified_arrays_only_for_properties_and_qc(
    registered, model, monkeypatch
):
    config = config_for(registered)
    mapping = [{"zone": f"d{i}-1", "file": f"d{i}_depth.csv"} for i in (3, 4)]
    custom = geology.register("user", str(model[0]), mapping)
    assert custom["ok"], custom
    original = Path.open

    def refuse_raw_reads(path, *args, **kwargs):
        if path.is_relative_to(model[0]):
            pytest.fail("a checkpoint-only stage opened a raw data file")
        return original(path, *args, **kwargs)

    monkeypatch.setattr(Path, "open", refuse_raw_reads)
    monkeypatch.setattr(composition, "_nonresident", lambda _: 3)
    preview = compose(config, "preview")
    assert preview["source_validation"] == "checkpoint"
    assert preview["nonresident"] == 3
    result = compose(config, only="case1")
    assert result["source_validation"] == "checkpoint"
    assert "未重读" in result["note"]
    row = result["items"][0]
    assert row["status"] == "completed"
    record = report(config, row["run_id"])
    assert record["composition"]["source_validation"] == "checkpoint"
    original_run = report(config, config["checkpoint"])
    assert all(original_run["hashes"][k] == v for k, v in record["hashes"].items())
    for override in [
        {"start": "logs"},
        {"end": "export"},
        {"dataset": custom["result"]["dataset"]},
    ]:
        answer = composition.compose(
            "user", {"mode": "run", "config": {**config, **override}}
        )
        assert answer["error"]["code"] == "SOURCE_NOT_LOCAL"
        assert answer["error"]["nonresident"] == 3
    # Offline status does not relax verification of the historical arrays.
    (Path(original_run["directory"]) / "grid.npz").write_bytes(b"bad")
    blocked = composition.compose("user", {"mode": "preview", "config": config})
    assert blocked["error"]["code"] == "INVALID_CHECKPOINT"


def test_resident_inputs_require_full_digest_even_for_attribute_only_runs(
    registered, model, monkeypatch
):
    config = config_for(registered)
    config["items"] = [{"id": "one"}]
    folder = geology._folder("user", config["dataset"])
    before = snapshot(folder)
    assert compose(config, "preview")["source_validation"] == "full"
    with monkeypatch.context() as patch:
        changes = iter([0, 1])
        patch.setattr(composition, "_nonresident", lambda _: next(changes))
        blocked = composition.compose("user", {"mode": "run", "config": config})
        assert blocked["error"]["code"] == "SOURCE_NOT_LOCAL"
        assert snapshot(folder) == before

    path = model[0] / "logs" / "A0.txt"
    stat = path.stat()
    contents = path.read_bytes()
    path.write_bytes(contents.replace(b"114 5", b"114 6"))
    os.utime(path, ns=(stat.st_atime_ns, stat.st_mtime_ns))
    assert path.stat().st_size == stat.st_size and path.read_bytes() != contents
    # The metadata signature alone cannot reveal a same-size/same-time edit.
    geology._audit(geology._read(folder / "source.json"), model[0], False)
    blocked = composition.compose("user", {"mode": "run", "config": config})
    assert blocked["error"]["code"] == "SOURCE_CHANGED"
    assert snapshot(folder) == before


@pytest.mark.parametrize(
    "change",
    [
        {"checkpoint": ""},
        {"dataset": "../bad"},
        {"workers": True},
        {"workers": 3},
        {"project": "foreign"},
        {"start": "geology.import"},
        {"end": "grid"},
        {"conditions": [{"ref": "source.path", "op": "==", "value": "x"}]},
        {"conditions": [{"ref": "qc.active_cells", "op": "exec", "value": 0}]},
        {"conditions": [{"ref": "qc.active_cells", "op": ">", "value": float("nan")}]},
        {"params": {"import": {"kind": "grid"}}},
        {"params": {"properties": {"dataset": "foreign"}}},
        {"params": {"properties": {"neighbors": {"ref": "qc.active_cells"}}}},
        {"params": {"properties": {"neighbors": {"ref": "source.__class__"}}}},
        {"items": []},
        {"items": [{"id": "dup"}, {"id": "dup"}]},
        {"items": [{"id": "../target"}]},
        {"items": [{"id": str(i)} for i in range(9)]},
    ],
)
def test_definition_is_bounded_pure_and_local_only(change):
    config = {
        "dataset": "geo-" + "a" * 16,
        "checkpoint": "b" * 16,
        "start": "properties",
        "end": "qc",
        "items": [{"id": "one"}],
    }
    assert composition.validate_config(config) == config
    with pytest.raises(geology.Issue) as exc:
        composition.validate_config({**config, **change})
    assert exc.value.response["error"]["code"] == "INVALID_COMPOSITION"
