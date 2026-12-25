"""Depth-domain geology regression on a small reproducible survey, without a host."""

import hashlib
import json
import math
import runpy
from pathlib import Path

import numpy as np
import pytest

from plugins.bundle.petrel.geomodel import STAGES, parameters, run_stage
from plugins.bundle.petrel.geomodel.attributes import blocked
from plugins.bundle.petrel.geomodel.observations import minimum_curvature, normalize_x


@pytest.fixture
def model(tmp_path):
    src, out = tmp_path / "raw", tmp_path / "project"
    for part in (
        "wellheads",
        "surveys",
        "logs",
        "lithology",
        "tops",
        "surfaces",
        "faults",
    ):
        (src / part).mkdir(parents=True)
    heads = ["井名,X,Y,补心海拔"]
    tops = ["well,surface,md"]
    for i, (x, y) in enumerate(
        ((50, 50), (150, 50), (50, 250), (250, 50), (350, 350), (350, 250))
    ):
        name = f"A{i}"
        heads.append(f"{name},{21000000 + x},{y},10")
        tops.extend((f"{name},d3-1,111", f"{name},d4-1,131"))
        (src / "surveys" / f"{name}.csv").write_text(
            "MD(m),INC,AZI\n0,0,0\n10,-999,0\n100,0,0\n100,0,0\n200,0,0\n", "utf-8"
        )
        phi = 5 if x < 200 else 20
        lit = 2 if x < 200 else 6
        (src / "logs" / f"{name}.txt").write_text(
            f"Depth Pros\n114 {phi}\n114 {phi}\n112 0\n122 {phi}\n129 {phi}\n", "ascii"
        )
        (src / "lithology" / f"{name}.tsv").write_text(
            f"Depth\tLith\n114\t{lit}\n128\t{lit}\n", "utf-16"
        )
    (src / "wellheads" / "all.csv").write_text(
        "\n".join(heads + [heads[-1]]), "gb18030"
    )
    (src / "tops" / "markers.csv").write_text(
        "\n".join(tops + ["A0,d4-1,132"]), "utf-8"
    )
    for horizon, depth in ((3, 100), (4, 120)):
        rows = [
            f"{x},{y},{depth}" for y in range(0, 401, 100) for x in range(0, 401, 100)
        ]
        (src / "surfaces" / f"d{horizon}_depth.csv").write_text(
            "X,Y,Depth(m)\n" + "\n".join(rows), "utf-8"
        )
    (src / "boundary.csv").write_text("X,Y\n0,0\n400,0\n400,400\n0,400\n", "ascii")
    (src / "faults" / "F1").write_text(
        'FFASCI 0 1 "LINES" 0 1e+10\nFFATTR 0 1\n->1\n200 0 -80\n200 0 -140\n'
        "->2\n200 400 -80\n200 400 -140\n",
        "ascii",
    )
    return src, out


def execute(model, last="export", params=None):
    configs = {
        "surfaces": {"nx": 4, "ny": 4},
        "grid": {"nz": 2},
        "export": {"batch_name": "TEST", "restore_prefix": True},
    }
    stats = {}
    for stage in STAGES:
        config = {**configs.get(stage, {}), **(params or {}).get(stage, {})}
        info = run_stage(stage, *model, config)
        assert info == json.loads((model[1] / (stage + ".json")).read_text("utf-8"))
        stats[stage] = info
        if stage == last:
            break
    return stats


def test_reproducible_pore_volume_does_not_depend_on_blas_reduction(model):
    from plugins.bundle.petrel.geomodel.attributes import _pore_volume
    from plugins.bundle.petrel.geomodel.geometry import cell_centers

    # This positive sum loses low-order terms under naive reduction.
    v = np.r_[2.0**54, np.ones(10007), 2.0**-25]
    phi = np.full_like(v, 0.25)
    expected = math.fsum(float(a) * float(b) for a, b in zip(v, phi))
    assert _pore_volume(v, phi) == _pore_volume(v[::-1], phi[::-1]) == expected
    assert _pore_volume(v[:0], phi[:0]) == 0
    with pytest.raises(ValueError):
        _pore_volume(v, phi[:1])
    _, out = model
    result = execute(model, "qc", {"surfaces": {"nx": 21, "ny": 23}})
    with (
        np.load(out / "surfaces.npz") as s,
        np.load(out / "grid.npz") as g,
        np.load(out / "properties.npz") as a,
    ):
        active = a["actnum"]
        height = cell_centers(np.diff(g["z"], axis=0))[active]
        dx, dy = s["x"][1] - s["x"][0], s["y"][1] - s["y"][0]
        cells = height * dx * dy
        assert result["qc"]["pore_volume_m3"] == math.fsum(
            float(b) * float(p) for b, p in zip(cells, a["poro"][active])
        )


def test_integrated_readback_and_independent_well_cv(model):
    src, out = model

    def inputs():
        return {
            f: hashlib.sha256(f.read_bytes()).digest()
            for f in src.rglob("*")
            if f.is_file()
        }

    initial = inputs()
    results = execute(model)
    assert initial == inputs()
    assert results["wells"]["duplicates"] == 1
    assert results["trajectories"]["invalid_stations"] == 6
    assert results["trajectories"]["duplicate_stations"] == 6
    logs = results["logs"]
    assert logs["conflicting_markers"] == 1 and logs["pros"]["zero_pros"] == 6
    assert logs["pros"]["duplicates"] == 6 and logs["lith"]["wells"] == 6
    assert results["constraints"]["fault_segments"] == 1
    assert results["properties"]["poro"]["blocked_pairs"] > 0
    qc = results["qc"]
    assert qc["active_cells"] == 32 and qc["inverted_cells"] == 0
    assert qc["porosity_min"] == pytest.approx(0.05)
    assert qc["porosity_max"] == pytest.approx(0.2)
    # Opposite sides contain disjoint control values despite overlapping neighbor radii.
    with np.load(out / "properties.npz") as a:
        np.testing.assert_allclose(a["poro"][:, :, :2], 0.05)
        np.testing.assert_allclose(a["poro"][:, :, 2:], 0.20)
        assert set(a["lith"].ravel()) == {2, 6}
    for zone, n in (("top", 6), ("base", 5)):
        cv = qc["cross_validation"][zone]
        assert cv["wells"] == cv["samples"] == n
        assert cv["folds"] == 5 and cv["nested"]
        assert cv["before_mae_m"] == pytest.approx(1)
        assert cv["after_mae_m"] < cv["before_mae_m"]
        assert cv["selected_radius_m"] > 0
    assert results["export"]["prefix_added"] == 21000000
    script = (
        Path(__file__).resolve().parents[4] / "integrations/petrel/tests/geometry-qa.py"
    )
    readback = runpy.run_path(str(script))["readback"]
    assert readback(out)["checked"]
    # This check must actually read the deck and not trust the stage's existing success flag.
    file = out / "model.grdecl"
    file.write_text(file.read_text("ascii").replace("4 4 2 1 F", "5 4 2 1 F"), "ascii")
    with pytest.raises(ValueError, match="SPECGRID"):
        readback(out)


def test_minimum_curvature_vertical_and_quarter_turn():
    # A 90 degree north-to-east arc of radius 10 m displaces 10 m along each axis.
    p = minimum_curvature(np.array([[0, 90, 0], [5 * np.pi, 90, 90]]), [100, 200, 30])
    np.testing.assert_allclose(p[-1, 1:], [110, 210, -30])
    p = minimum_curvature(np.array([[0, 0, 0], [800, 0, 270]]), [123, 456, 50])
    np.testing.assert_allclose(p[-1], [800, 123, 456, 750])
    with pytest.raises(ValueError):
        minimum_curvature(np.array([[1, 0, 0], [1, 0, 180]]), [0, 0, 0])


def test_finite_fault_and_prefix():
    rays = np.array([[0.0, 0.0], [0.0, 5.0]])
    faults = np.array([[[2.0, -1.0, 0], [2.0, 1.0, 0]]])
    assert blocked(rays, rays + [4, 0], faults).tolist() == [True, False]
    with pytest.raises(ValueError, match="前缀"):
        normalize_x([21_110_000, 110_000], 21_000_000)


def test_thin_columns_masked_and_stale_outputs_rejected(model):
    src, out = model
    path = src / "surfaces" / "d4_depth.csv"
    path.write_text(
        path.read_text("ascii").replace("200,200,120", "200,200,95"), "ascii"
    )
    stats = execute(model, "grid", {"surfaces": {"tie_radius": 0}})
    assert stats["grid"]["inverted_input_pillars"] == 1
    with np.load(out / "grid.npz") as g:
        assert not g["active"][1:3, 1:3].any()
        assert (np.diff(g["z"], axis=0) > 0).all()
    run_stage("surfaces", src, out, {"nx": 8, "ny": 4})
    with pytest.raises(ValueError, match="constraints"):
        run_stage("grid", src, out, {})
    (out / "wells.npz").write_bytes(b"corrupt")
    with pytest.raises(ValueError, match="wells"):
        run_stage("trajectories", src, out, {})


def test_no_time_or_foreign_unit_in_depth_model(model):
    src, out = model
    execute(model, "logs")
    path = src / "surfaces" / "d3_depth.csv"
    text = path.read_text("ascii")
    path.write_text(text.replace("Depth(m)", "time"), "ascii")
    with pytest.raises(ValueError, match="时间域"):
        run_stage("surfaces", src, out, {})
    path.write_text(text.replace("Depth(m)", "Depth(ft)"), "ascii")
    with pytest.raises(ValueError, match="单位"):
        run_stage("surfaces", src, out, {})
    with pytest.raises(ValueError, match="独立"):
        run_stage("wells", src, src / "trial", {})


@pytest.mark.parametrize(
    "stage,args",
    [
        ("grid", {"nz": True}),
        ("grid", {"nz": 2.1}),
        ("surfaces", {"nx": 201}),
        ("surfaces", {"tie_radius": float("nan")}),
        ("surfaces", {"top": "d3-2"}),
        ("properties", {"neighbors": -1}),
        ("export", {"batch_name": "../bad"}),
        ("export", {"restore_prefix": 1}),
        ("logs", {"script": "bad"}),
        ("wrong", {}),
    ],
)
def test_numeric_and_filename_validation(stage, args):
    with pytest.raises(ValueError):
        parameters(stage, args)


@pytest.mark.parametrize(
    ("action", "value"), [("exclude", None), ("fraction", 18.0), ("percent", 0.18)]
)
def test_ambiguous_porosity_units_only_affect_unlabelled_wells(model, action, value):
    src, out = model
    (src / "logs" / "A0.txt").write_text("MD Pros\n114 0.18\n121 0.10\n", "ascii")
    (src / "logs" / "A1.txt").write_text("MD Pros(%)\n114 0.18\n", "ascii")
    result = execute(model, "logs", {"logs": {"ambiguous_pros": action}})
    issue = result["logs"]["ambiguous_pros"]
    assert issue["wells"] == 1 and issue["samples"] == 2
    assert issue["action"] == action and issue["details"][0]["well"] == "A0"
    with np.load(out / "logs.npz") as data:
        samples = data["pros"]
        assert samples[samples[:, 0] == 1, 5].tolist() == [0.18]
        ambiguous = samples[samples[:, 0] == 0, 5]
        if value is None:
            assert not len(ambiguous)
        else:
            assert ambiguous[0] == pytest.approx(value)


def test_multizone_interfaces_reject_cross_layer_support(model):
    src, out = model
    for group, level in ((2, 80), (5, 140)):
        values = [
            f"{x},{y},{level}" for y in range(0, 401, 100) for x in range(0, 401, 100)
        ]
        (src / "surfaces" / f"d{group}_depth.csv").write_text(
            "X,Y,Depth(m)\n" + "\n".join(values), "ascii"
        )
    for i in range(6):
        # MD 110.5 lies below the raw d3 surface but above the actual d3 well pick.
        (src / "logs" / f"A{i}.txt").write_text(
            "MD Pros\n95 9\n110.5 38\n114 15\n127 16\n136 21\n", "ascii"
        )
    cfg = {
        "surfaces": {
            "top": "d2-1",
            "base": "d5-1",
            "honor_intermediate": True,
            "tie_radius": 0,
        },
        "grid": {"nz": 6},
    }
    result = execute(model, params=cfg)
    assert result["surfaces"]["order"] == ["top", "d3-1", "d4-1", "base"]
    assert result["properties"]["poro"]["empty_layers"] == [2, 6]
    assert sum(item["active_cells"] for item in result["qc"]["intervals"]) == 64
    assert sum(
        item["bulk_volume_m3"] for item in result["qc"]["intervals"]
    ) == pytest.approx(6400000.0)
    assert result["qc"]["intervals"][1]["poro_samples_per_k"] == [6, 6]
    with np.load(out / "properties.npz") as a:
        assert not a["actnum"][[1, 5]].any()
        with np.load(out / "grid.npz") as grid:
            from plugins.bundle.petrel.geomodel.geometry import cell_centers

            volumes = cell_centers(np.diff(grid["z"], axis=0)) * 10000.0
            for interval in result["qc"]["intervals"]:
                section = slice(interval["first_k"] - 1, interval["last_k"])
                mask = a["actnum"][section]
                cell_pore = volumes[section][mask] * a["poro"][section][mask]
                assert interval["pore_volume_m3"] == math.fsum(cell_pore)
        for k, v in ((0, 0.09), (2, 0.15), (3, 0.16), (4, 0.21)):
            np.testing.assert_allclose(a["poro"][k], v)
        assert np.isnan(a["lith"][4]).all()
    script = (
        Path(__file__).resolve().parents[4] / "integrations/petrel/tests/geometry-qa.py"
    )
    assert runpy.run_path(str(script))["readback"](out)["active"] == 64
    with pytest.raises(ValueError, match="至少为 3"):
        run_stage("grid", src, out, {"nz": 2})


def test_single_group_parameter_compatibility():
    assert parameters("surfaces", {}) == parameters(
        "surfaces", {"honor_intermediate": False}
    )
    assert parameters("logs", {})["ambiguous_pros"] == "exclude"
    with pytest.raises(ValueError):
        parameters("logs", {"ambiguous_pros": "auto"})


def test_one_well_does_not_populate_entire_fault_block(model):
    src, out = model
    for i in range(1, 6):
        (src / "logs" / f"A{i}.txt").write_text("MD Pros\n112 0\n", "ascii")
    result = execute(model)
    assert result["qc"]["active_cells"] == 2
    assert result["properties"]["poro"]["only_well_cells"]
    with np.load(out / "properties.npz") as data:
        np.testing.assert_array_equal(
            np.argwhere(data["actnum"]), [[0, 0, 0], [1, 0, 0]]
        )


@pytest.fixture
def registered(model, monkeypatch, tmp_path):
    from plugins.bundle.petrel import geology, modeling_agent, studio

    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "workspace"))
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    monkeypatch.setattr(studio, "check_permissions", lambda *args: None)
    info = geology.register("user", str(model[0]))
    assert info["ok"], info
    profile = info["result"]["profile"]
    assert profile["wells"] == 6 and profile["interval"] == ("d3-1", "d4-1")
    dataset = info["result"]["dataset"]
    steps = modeling_agent._local_defaults(dataset, profile)
    steps[3]["params"].update(nx=4, ny=4)
    steps[5]["params"]["nz"] = 2
    return dataset, steps


def test_model_registry_execution_and_resumable_checkpoints(
    registered, model, monkeypatch
):
    from plugins.bundle.petrel import client, debugger, geology, studio

    dataset, steps = registered
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("local geostages cannot call IPC")
    )
    assert not geology.datasets("other")["result"]
    assert not geology.register("user", "../anything")["ok"]
    assert not geology.register("user", r"\\server\folder")["ok"]
    assert not geology.register("user", str(geology.root()))["ok"]
    assert not geology.request("geology.wells", {"dataset": dataset}, "", "other")["ok"]
    assert not geology.report("user", dataset, "../source.json")["ok"]
    snapshot = studio.run(steps, "", True, "user")
    assert snapshot["ok"], snapshot
    results = snapshot["steps"]
    assert results[7]["result"]["passed"]
    assert all(i["result"]["elapsed_s"] >= 0 for i in results)
    out = Path(results[-1]["result"]["directory"])
    rid = results[0]["result"]["run_id"]
    assert out.name == rid and not out.is_relative_to(model[0])
    report = geology.report("user", dataset, rid)["result"]
    assert report["stage"] == "export" and set(report["params"]) == set(STAGES)
    assert geology.preview("user", dataset, rid)["result"]["nz"] == 2
    assert not geology.report("other", dataset, rid)["ok"]
    old = hashlib.sha256((out / "model.grdecl").read_bytes()).digest()
    steps[5]["params"]["nz"] = 3
    # A downstream node cannot silently use a different edited grid.
    stale = debugger.debug({"steps": steps, "index": 7}, "user")
    assert (
        stale["error"]["code"] == "STALE_INPUTS"
        and stale["error"]["target"] == "geology.grid"
    )
    # A saved checkpoint supports branching without replaying earlier work.
    steps[5]["params"].update(checkpoint=rid)
    start = debugger.debug({"steps": steps, "index": 6, "end": 7}, "user")
    assert start["ok"] and start["completed"] == [6]
    child = start["steps"][0]["result"]["run_id"]
    assert child != rid
    resumed = debugger.debug(
        {"steps": steps, "index": 7, "session": start["session"]}, "user"
    )
    assert resumed["ok"] and resumed["steps"][0]["result"]["run_id"] == child
    assert geology.report("user", dataset, child)["result"]["derived_from"] == rid
    assert old == hashlib.sha256((out / "model.grdecl").read_bytes()).digest()
    assert not geology.report("user", dataset, child)["result"]["details"].get("export")
    (out / "grid.npz").write_bytes(b"corrupt")
    assert geology.report("user", dataset, rid)["error"]["code"] == "INVALID_CHECKPOINT"
    assert not geology.preview("user", dataset, rid)["ok"]
    assert geology.preview("user", dataset, child)["ok"]


def test_checkpoint_keeps_branch_but_rejects_other_batch(registered):
    from plugins.bundle.petrel import debugger, geology, studio

    dataset, steps = registered
    parent = studio.run(steps, "", True, "user")
    assert parent["ok"], parent
    rid = parent["steps"][-1]["result"]["run_id"]
    for step in steps[1:]:
        step["params"]["checkpoint"] = rid

    # Replaying from the first stage creates one new run, even though the
    # document carries a starting checkpoint for partial runs.
    replay = studio.run(steps, "", True, "user")
    assert replay["ok"], replay
    other = replay["steps"][-1]["result"]["run_id"]
    assert other != rid
    assert {row["result"]["run_id"] for row in replay["steps"]} == {other}

    def run(index, session=""):
        return debugger.debug(
            {"steps": steps, "index": index, "session": session}, "user"
        )

    start = run(6)
    assert start["ok"], start
    token = start["session"]
    child = start["steps"][0]["result"]["run_id"]
    assert child not in (rid, other)
    steps[6]["params"]["checkpoint"] = other
    mismatch = run(7, token)
    assert not mismatch["ok"] and mismatch["completed"] == [6]
    assert mismatch["error"]["code"] == "STALE_INPUTS"
    assert mismatch["error"]["target"] == "checkpoint"
    assert mismatch["error"]["current_run"] == child
    assert mismatch["error"]["requested_run"] == other
    assert geology.report("user", dataset, child)["result"]["stage"] == "grid"
    steps[6]["params"]["checkpoint"] = rid
    for i in range(7, 10):
        resumed = run(i, token)
        assert resumed["ok"] and resumed["steps"][0]["result"]["run_id"] == child
    assert geology.report("user", dataset, child)["result"]["derived_from"] == rid


def test_browser_and_library_numeric_parameters_reproduce_exchange(registered):
    from plugins.bundle.petrel import library, studio

    _, steps = registered
    steps[0]["params"]["x_prefix"] = 21000000.0
    steps[3]["params"].update(tie_radius=2500.0, max_tie=80.0)
    steps[4]["params"]["fault_buffer"] = -0.0
    steps[5]["params"]["min_thickness"] = 1.0
    steps[6]["params"]["max_porosity_pct"] = 40.0
    saved = json.loads(library._sanitize({"name": "test", "steps": steps}))
    browser = json.loads(
        json.dumps(saved["steps"]),
        parse_float=lambda v: int(float(v)) if float(v).is_integer() else float(v),
    )
    assert json.dumps(browser) != json.dumps(saved["steps"])
    assert parameters("surfaces", {"tie_radius": 0.25})["tie_radius"] == 0.25
    results = []
    for flow in (browser, saved["steps"]):
        response = studio.run(flow, "", True, "user")
        assert response["ok"], response
        folder = Path(response["steps"][-1]["result"]["directory"])
        results.append(json.loads((folder / "run.json").read_bytes()))
    assert results[0]["run_id"] != results[1]["run_id"]
    assert results[0]["hashes"] == results[1]["hashes"]


def test_history_cursor_keeps_older_batches_after_new_run(registered):
    from plugins.bundle.petrel import geology

    dataset, steps = registered
    ids = []
    for _ in range(23):
        row = geology.request("geology.wells", steps[0]["params"], "", "user")
        assert row["ok"], row
        ids.append(row["result"]["run_id"])
    current = geology.datasets("user")["result"][0]
    assert current["run_count"] == 23
    assert len(current["runs"]) == 20
    last = current["runs"][-1]["run_id"]
    assert geology.request("geology.wells", steps[0]["params"], "", "user")["ok"]
    assert not geology.history("other", dataset, last)["ok"]
    page = geology.history("user", dataset, last)["result"]
    assert page["dataset"] == dataset and page["before"] == last and not page["more"]
    all_rows = current["runs"] + page["runs"]
    assert [r["run_id"] for r in all_rows] == ids[::-1]
    assert not any("directory" in r for r in page["runs"])
    assert (
        geology.history("user", dataset, "../wrong")["error"]["code"]
        == "HISTORY_CHANGED"
    )


def test_model_source_changes_and_exclusive_execution(registered, model):
    from plugins.bundle.petrel import geology

    dataset, steps = registered
    with geology._lock(geology._folder("user", dataset)):
        assert (
            geology.request("geology.wells", steps[0]["params"], "", "user")["error"][
                "code"
            ]
            == "DATASET_BUSY"
        )
    path = model[0] / "logs" / "A0.txt"
    path.write_text(path.read_text() + "115 5\n", encoding="ascii")
    assert (
        geology.request("geology.wells", steps[0]["params"], "", "user")["error"][
            "code"
        ]
        == "SOURCE_CHANGED"
    )
    assert geology.register("user", str(model[0]))["ok"]
    assert geology.request("geology.wells", steps[0]["params"], "", "user")["ok"]


def test_only_verified_transfer_files_reach_bridge(registered, monkeypatch, tmp_path):
    from plugins.bundle.petrel import client, geology, studio

    dataset, steps = registered
    calls = []

    def send(op, args, project):
        calls.append(op)
        assert set(args) == {"file", "sha256"} and project == "session"
        f = tmp_path / "UGSci" / "PetrelBridge" / "Imports" / args["file"]
        assert f.name == "model-" + args["sha256"] + ".tsv"
        assert hashlib.sha256(f.read_bytes()).hexdigest() == args["sha256"]
        return {
            "ok": True,
            "project": project,
            "result": {"sha256": args["sha256"], "verified": False, "ready": True},
        }

    monkeypatch.setattr(client, "request", send)
    result = studio.run(steps, "", True, "user")
    rid = result["steps"][-1]["result"]["run_id"]
    args = {"dataset": dataset, "kind": "grid"}
    assert (
        not geology.request("geology.import", args, "session", "user")["ok"]
        and not calls
    )
    args["checkpoint"] = rid
    assert not geology.request("geology.import", args, "", "user")["ok"]
    assert not geology.request(
        "geology.check", dict(args, kind="../anything"), "session", "user"
    )["ok"]
    assert not calls
    assert geology.request("geology.check", args, "session", "user")["result"]["ready"]
    assert (
        geology.request("geology.import", args, "session", "user")["error"]["code"]
        == "IMPORT_UNVERIFIED"
    )
    assert calls == ["geology.check", "geology.import"]
    out = Path(result["steps"][-1]["result"]["directory"])
    (out / "ocean_grid.tsv").write_text("changed", "utf-8")
    assert (
        geology.request("geology.import", args, "session", "user")["error"]["code"]
        == "INVALID_CHECKPOINT"
    )
    assert len(calls) == 2


def test_exchange_staging_recovers_partial_copy_only_during_check(
    registered, monkeypatch, tmp_path
):
    from plugins.bundle.petrel import client, geology, studio

    dataset, steps = registered
    completed = studio.run(steps, "", True, "user")["steps"][-1]["result"]
    batch = Path(completed["directory"])
    original = (batch / "ocean.tsv").read_bytes()
    sha = hashlib.sha256(original).hexdigest()
    args = {"dataset": dataset, "checkpoint": batch.name, "kind": "surfaces"}
    target = tmp_path / "UGSci/PetrelBridge/Imports" / f"model-{sha}.tsv"
    requests = []

    def verify(op, request, session):
        assert request == {"file": target.name, "sha256": sha}
        assert session == "session" and target.read_bytes() == original
        requests.append(op)
        return {"ok": True, "result": {"sha256": sha, "ready": True}}

    def interrupt(src, dst):
        dst.write(src.read(10))
        raise OSError("disk full")

    def send(op="geology.check"):
        return geology.request(op, args, "session", "user")

    monkeypatch.setattr(client, "request", verify)
    with monkeypatch.context() as m:
        m.setattr(geology.shutil, "copyfileobj", interrupt)
        assert send()["error"]["code"] == "DATA_IO"
    assert not requests and not list(target.parent.iterdir())
    target.write_bytes(original[:13])
    assert send("geology.import")["error"]["code"] == "EXCHANGE_DAMAGED"
    assert not requests and target.read_bytes() == original[:13]
    with monkeypatch.context() as m:
        m.setattr(geology.shutil, "copyfileobj", lambda _, dst: dst.write(b"short"))
        assert send()["error"]["code"] == "INVALID_CHECKPOINT"
    assert not requests and target.read_bytes() == original[:13]
    assert send()["result"]["exchange_repaired"] is True
    assert "exchange_repaired" not in send()["result"]
    assert requests == ["geology.check", "geology.check"]
    assert (batch / "ocean.tsv").read_bytes() == target.read_bytes() == original
    assert list(target.parent.iterdir()) == [target]


def test_exchange_staging_rejects_non_file_and_linked_destinations(
    tmp_path, monkeypatch
):
    from plugins.bundle.petrel import geology

    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    src = tmp_path / "ocean.tsv"
    src.write_bytes(b"verified source")
    sha = hashlib.sha256(src.read_bytes()).hexdigest()
    record = {"hashes": {src.name: sha}}
    target = tmp_path / "UGSci/PetrelBridge/Imports" / f"model-{sha}.tsv"
    target.mkdir(parents=True)
    with pytest.raises(geology.Issue, match="独立普通"):
        geology._stage_file(tmp_path, record, "surfaces", repair=True)
    target.rmdir()
    other = tmp_path / "user.tsv"
    other.write_bytes(b"independent file")
    target.hardlink_to(other)
    with pytest.raises(geology.Issue, match="独立普通"):
        geology._stage_file(tmp_path, record, "surfaces", repair=True)
    assert target.read_bytes() == other.read_bytes() == b"independent file"
    with pytest.raises(geology.Issue, match="记录无效"):
        geology._stage_file(
            tmp_path, {"hashes": {src.name: "../user"}}, "surfaces", repair=True
        )


def test_transfer_preflight_needs_consistent_live_workspace_evidence(
    registered, monkeypatch
):
    from plugins.bundle.petrel import client, geology, studio

    dataset, steps = registered
    batch = studio.run(steps, "", True, "user")["steps"][-1]["result"]
    args = {"dataset": dataset, "checkpoint": batch["run_id"], "kind": "wells"}
    evidence = {
        "ready": True,
        "owned": True,
        "writable": True,
        "unnamed": True,
        "name_blank": True,
        "project_file_present": False,
        "project_closed": False,
        "project_info_available": True,
        "metric_confirmed": True,
        "units": "m/m/m/m",
        "same_reference": True,
        "same_group": True,
        "already_imported": False,
        "blocked_code": "",
    }

    def send(op, transfer, project):
        assert op == "geology.check" and project == "test"
        return {"ok": True, "result": {**evidence, "sha256": transfer["sha256"]}}

    def check(expect="ready"):
        return geology.request(
            "geology.check", {**args, "expect": expect}, "test", "user"
        )

    monkeypatch.setattr(client, "request", send)
    assert check()["result"]["transfer_status"] == "ready"
    for key in (
        "writable",
        "owned",
        "name_blank",
        "project_info_available",
        "metric_confirmed",
        "project_file_present",
        "project_closed",
        "already_imported",
        "same_reference",
        "same_group",
        "unnamed",
    ):
        evidence[key] = not evidence[key]
        assert check()["error"]["code"] == "GEOLOGY_NOT_READY"
        assert check("status")["result"]["transfer_status"] == "review"
        evidence[key] = not evidence[key]
    evidence.update(blocked_code="GEOLOGY_PRIOR_SOURCE", blocked_target="Map")
    err = check()["error"]
    assert err["code"] == "GEOLOGY_NOT_READY" and "层面" in err["message"]
    assert err["check"]["blocked_target"] == "Map"
    evidence.update(
        blocked_code="GEOLOGY_INITIAL_DIRTY",
        dirty=True,
        reference_sha256="f" * 64,
        resampled=True,
        before={"wells": 0},
        after={"wells": 0},
    )
    assert "未保存" in check()["error"]["message"]
    evidence.update(
        blocked_code="GEOLOGY_CRS_UNAVAILABLE",
        metric_confirmed=False,
        crs_issue="NativeSurfaceUnit",
    )
    assert "NativeSurfaceUnit" in check()["error"]["message"]
    evidence.update(blocked_code="", crs_issue="", metric_confirmed=True, dirty=False)
    assert check()["result"]["transfer_status"] == "ready"
    for key, invalid in (
        ("after", {"wells": 1}),
        ("resampled", False),
        ("reference_sha256", ""),
    ):
        saved = evidence[key]
        evidence[key] = invalid
        assert "回读" in check()["error"]["message"]
        assert check("status")["result"]["transfer_status"] == "review"
        evidence[key] = saved
    evidence.update({key: True for key in geology._VERIFICATION})
    well = {"working_verified": True, "samples": 16, "md_samples": 6}
    evidence.update(ready=False, already_imported=True, objects=[well])
    assert check("verified")["result"]["transfer_status"] == "verified"
    for invalid in (
        {"working_verified": False},
        {"samples": 4},
        {"md_samples": True},
        {"md_samples": 1},
        {"md_samples": None},
        {"md_samples": 9},
    ):
        evidence["objects"] = [well, {**well, **invalid}]
        assert check("verified")["error"]["code"] == "IMPORT_UNVERIFIED"

    # A write changes the inventory by design. Its separate check must
    # re-sample the new state and prove the same working trajectories.
    receipt = {**evidence, "objects": [well], "after": {"wells": 1}}
    del receipt["resampled"]
    assert geology._readback_consistent("geology.import", receipt)
    assert not geology._readback_consistent("geology.check", receipt)


@pytest.fixture
def custom_horizons(model):
    mapping = []
    for i, label in enumerate(("t1", "中层_2", "UNPICKED"), start=1):
        path = model[0] / "surfaces" / f"raw_depth_T{i}.dat"
        rows = [
            f"{x} {y} {90 + 10 * i}"
            for y in range(0, 401, 100)
            for x in range(0, 401, 100)
        ]
        path.write_text("X Y TVDSS(m)\n" + "\n".join(rows), "ascii")
        mapping.append({"zone": label, "file": path.name})
    markers = model[0] / "tops" / "markers.csv"
    with markers.open("a", encoding="utf-8") as stream:
        for i in range(6):
            stream.write(f"\nA{i},T1,111\nA{i},中层_2,121")
    return mapping


def test_custom_horizons_never_fall_back_to_d_picks(model, custom_horizons):
    import csv

    from plugins.bundle.petrel.geomodel import normalize_horizons

    src, out = model
    assert normalize_horizons(src, None) == normalize_horizons(src, []) == []
    mapping = normalize_horizons(src, custom_horizons)
    assert mapping == custom_horizons
    params = {
        "surfaces": {
            "top": "d1-1",
            "base": "d3-1",
            "honor_intermediate": True,
            "nx": 4,
            "ny": 4,
            "tie_radius": 0,
        },
        "grid": {"nz": 2},
    }
    stats = {}
    for stage in STAGES:
        stats[stage] = run_stage(
            stage, src, out, params.get(stage, {}), horizons=mapping
        )
        assert stats[stage]["horizons"] == mapping
    assert stats["logs"]["unmapped_markers"] == 13
    assert stats["logs"]["conflicting_markers"] == 0
    s = stats["surfaces"]
    assert s["top"]["source_zone"] == "t1" and s["top"]["ties"] == 6
    assert s["d2-1"]["source_zone"] == "中层_2" and s["d2-1"]["ties"] == 6
    # Raw d3-1 and d4-1 are unrelated. Never use them for the missing slot-3 picks.
    assert s["base"]["source_zone"] == "UNPICKED" and s["base"]["ties"] == 0
    assert s["base"]["source"] == "raw_depth_T3.dat"
    assert stats["qc"]["intervals"][1]["first_k"] == 2
    with np.load(out / "grid.npz") as grid:
        np.testing.assert_allclose(grid["z"][:, 0, 0], [100, 110, 120])
    with (out / "ties.csv").open(encoding="utf-8-sig") as stream:
        labels = {(r["zone"], r["source_zone"]) for r in csv.DictReader(stream)}
    assert labels == {("d1-1", "t1"), ("d2-1", "中层_2")}
    assert "CL_d3-1" in (out / "ocean.tsv").read_text("utf-8")
    with pytest.raises(ValueError, match="映射已改变"):
        run_stage("export", src, out, {}, horizons=mapping[::-1])
    with pytest.raises(ValueError, match="槽"):
        run_stage("surfaces", src, out, {"base": "d4-1"}, horizons=mapping)


@pytest.mark.parametrize(
    "bad",
    [
        {"file": "../raw_depth_T2.dat"},
        {"file": r"..\raw_depth_T2.dat"},
        {"file": "C:raw_depth_T2.dat"},
        {"file": "missing.dat"},
        {"file": "RAW_DEPTH_T1.DAT"},
        {"zone": "T1"},
        {"zone": "t 2"},
        {"zone": "A" * 25},
        {"zone": "T.2"},
        {"other": "unused"},
    ],
)
def test_invalid_horizon_fields(model, custom_horizons, bad):
    from plugins.bundle.petrel.geomodel import normalize_horizons

    custom_horizons[1].update(bad)
    with pytest.raises(ValueError):
        normalize_horizons(model[0], custom_horizons)


@pytest.mark.parametrize("header", ["X Y time", "X Y depth(ft)", "X Y TWT", "X Y Z"])
def test_custom_horizon_rejects_wrong_domain_or_units(model, custom_horizons, header):
    from plugins.bundle.petrel.geomodel import normalize_horizons

    path = model[0] / "surfaces" / custom_horizons[0]["file"]
    path.write_text(header + "\n0 0 30\n", "ascii")
    with pytest.raises(ValueError):
        normalize_horizons(model[0], custom_horizons)


def test_mapping_rejects_link_and_bad_surface_count(
    model, custom_horizons, monkeypatch
):
    from plugins.bundle.petrel.geomodel import normalize_horizons

    src = model[0]
    for bad in (custom_horizons[:1], custom_horizons * 3, "not a list"):
        with pytest.raises(ValueError):
            normalize_horizons(src, bad)
    # Windows may prohibit creating symlinks. Use real tables and override the link bit only.
    original = Path.is_symlink
    unsafe = src / "surfaces" / custom_horizons[1]["file"]
    monkeypatch.setattr(Path, "is_symlink", lambda p: p == unsafe or original(p))
    with pytest.raises(ValueError, match="链接"):
        normalize_horizons(src, custom_horizons)


def test_explicit_layout_through_workbench(
    model, custom_horizons, monkeypatch, tmp_path
):
    from plugins.bundle.petrel import geology, modeling_agent, studio

    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "workspace"))
    monkeypatch.setattr(studio, "check_permissions", lambda *args: None)
    auto = geology.register("user", str(model[0]))["result"]
    info = geology.register("user", str(model[0]), custom_horizons)["result"]
    assert info["dataset"] != auto["dataset"]
    assert info["profile"]["interval"] == ("d1-1", "d2-1")
    assert info["profile"]["picked"] == ["d1-1", "d2-1"]
    rows = modeling_agent._local_defaults(info["dataset"], info["profile"])
    rows[3]["params"].update(nx=4, ny=4)
    rows[5]["params"].update(nz=2)
    data = studio.run(rows, "", True, "user")
    assert data["ok"], data.get("error")
    assert data["steps"][3]["result"]["top"]["source_zone"] == "t1"
    assert data["steps"][3]["result"]["base"]["source_zone"] == "中层_2"
    assert data["steps"][7]["result"]["passed"]


def test_well_metrics_are_rechecked_before_cache_use(registered):
    from plugins.bundle.petrel import geology, studio

    dataset, steps = registered
    run = studio.run(steps, "", True, "user")
    rid = run["steps"][-1]["result"]["run_id"]
    report = geology.validate_wells("user", dataset, rid)
    assert report["ok"] and report["result"]["method"] == "leave_one_well_out"
    assert report["result"]["run_id"] == rid
    assert not geology.validate_wells("other", dataset, rid)["ok"]
    assert geology.validate_wells("user", dataset, rid)["result"] == report["result"]
    out = Path(run["steps"][-1]["result"]["directory"])
    (out / "properties.npz").write_bytes(b"changed")
    assert (
        geology.validate_wells("user", dataset, rid)["error"]["code"]
        == "INVALID_CHECKPOINT"
    )


def test_radius_support_respects_source_batch_and_ownership(registered):
    from plugins.bundle.petrel import geology, studio

    dataset, steps = registered
    run = studio.run(steps, "", True, "user")
    out = Path(run["steps"][-1]["result"]["directory"])
    rid = out.name
    args = ("user", dataset, rid)
    before = {p.name: p.stat().st_mtime_ns for p in out.iterdir()}
    for invalid in (True, None, [], 0, "1500", float("inf"), float("nan"), 20001):
        failure = geology.check_support(*args, invalid)
        assert not failure["ok"] and failure["error"]["code"] == "INVALID_RADIUS"
    first = geology.check_support(*args, 100)
    second = geology.check_support(*args, 1500)
    assert first["ok"] and second["ok"], (first, second)
    data = second["result"]
    assert data["run_id"] == rid and data["dataset"] == dataset
    assert data["radius_m"] == 1500 and first["result"]["radius_m"] == 100
    assert sum(data["poro"]) == data["active_cells"] == sum(data["lith"])
    assert data["map"]["i"] == geology.preview(*args)["result"]["i"]
    assert not geology.check_support("other", dataset, rid)["ok"]
    assert before == {p.name: p.stat().st_mtime_ns for p in out.iterdir()}
    (out / "constraints.npz").write_bytes(b"changed")
    assert geology.check_support(*args)["error"]["code"] == "INVALID_CHECKPOINT"


def test_saved_run_identity_must_match_requested_location(registered):
    import json

    from plugins.bundle.petrel import geology, studio

    dataset, steps = registered
    first = studio.run(steps, "", True, "user")["steps"][-1]["result"]
    second = studio.run(steps, "", True, "user")["steps"][-1]["result"]
    rid = first["run_id"]
    file = Path(first["directory"]) / "run.json"
    record = json.loads(file.read_bytes())
    record["run_id"] = second["run_id"]
    file.write_text(json.dumps(record), encoding="utf-8")
    for fn in (geology.report, geology.preview, geology.validate_wells):
        assert fn("user", dataset, rid)["error"]["code"] == "INVALID_CHECKPOINT"
    assert (
        geology.request(
            "geology.qc", {"dataset": dataset, "checkpoint": rid}, "", "user"
        )["error"]["code"]
        == "INVALID_CHECKPOINT"
    )
    assert geology.report("user", dataset, second["run_id"])["ok"]


def test_import_needs_same_group_digest_and_tracked_objects(registered, monkeypatch):
    from plugins.bundle.petrel import client, geology, studio

    dataset, steps = registered
    rid = studio.run(steps, "", True, "user")["steps"][-1]["result"]["run_id"]
    args = {"dataset": dataset, "kind": "wells", "checkpoint": rid}
    result = {
        k: True
        for k in (
            "verified",
            "same_group",
            "same_digest",
            "owned",
            "stage_owned",
            "content_matches",
            "same_reference",
            "metric_confirmed",
        )
    }
    result.update(objects=[{"id": "test-well"}], units="m/m/m/m")

    def send(op, transfer, project):
        return {
            "ok": True,
            "project": project,
            "result": {**result, "sha256": transfer["sha256"]},
        }

    monkeypatch.setattr(client, "request", send)
    assert geology.request(
        "geology.check", {**args, "expect": "verified"}, "test", "user"
    )["ok"]
    assert geology.request("geology.import", args, "test", "user")["ok"]
    for key in (
        "same_group",
        "same_digest",
        "owned",
        "stage_owned",
        "content_matches",
        "same_reference",
        "metric_confirmed",
        "objects",
        "units",
    ):
        saved = result.pop(key)
        for op in ("geology.import", "geology.check"):
            bad = geology.request(op, args, "test", "user")
            assert (
                bad["error"]["code"] == "IMPORT_UNVERIFIED"
                and bad["error"]["retryable"] is False
            )
        result[key] = saved
    result.update(
        verified=False,
        same_group=False,
        same_digest=False,
        stage_owned=False,
        already_imported=True,
    )
    status = geology.request("geology.check", args, "test", "user")
    assert (
        status["ok"]
        and status["result"]["content_matches"]
        and not status["result"]["verified"]
    )
    for expect in ("ready", "verified"):
        error = geology.request(
            "geology.check", {**args, "expect": expect}, "test", "user"
        )["error"]
        assert error["code"] == "GEOLOGY_NOT_READY" and "其他批次" in error["message"]


def test_standalone_review_reads_only_matching_verified_model(
    registered, monkeypatch, tmp_path
):
    from integrations.petrel.offline_review import snapshot
    from plugins.bundle.petrel import client, studio

    dataset, steps = registered
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("local review cannot call IPC")
    )
    response = studio.run(steps, "", True, "user")
    assert response["ok"], response
    folder = Path(response["steps"][-1]["result"]["directory"])
    file = tmp_path / "导出 流程.json"
    file.write_text(json.dumps({"steps": steps}), encoding="utf8")
    before = {
        f: (hashlib.sha256(f.read_bytes()).digest(), f.stat().st_mtime_ns)
        for f in folder.glob("*")
        if f.is_file()
    }
    item = snapshot("test", folder, file, tmp_path.resolve())
    assert item["dataset"] == dataset
    assert item["summary"]["active_cells"] == item["grid"]["active_count"]
    assert [c["radius_m"] for c in item["coverage"]] == [1500, 750]
    assert {w[2] for w in item["grid"]["wells"]} == {f"#{n:03}" for n in range(1, 7)}
    assert str(tmp_path) not in json.dumps(item, ensure_ascii=False)
    assert "%20" in item["links"]["workflow"] and len(item["links"]) == 5
    assert before == {
        f: (hashlib.sha256(f.read_bytes()).digest(), f.stat().st_mtime_ns)
        for f in folder.glob("*")
        if f.is_file()
    }
    assert snapshot("test", folder, "-", tmp_path / "outside")["links"] == {}
    steps[5]["params"]["nz"] += 1
    file.write_text(json.dumps({"steps": steps}), encoding="utf8")
    with pytest.raises(ValueError, match="grid"):
        snapshot("test", folder, file, tmp_path.resolve())
    steps[5]["params"]["dataset"] = "geo-0000000000000000"
    file.write_text(json.dumps({"steps": steps}), encoding="utf8")
    with pytest.raises(ValueError, match="数据集"):
        snapshot("test", folder, file, tmp_path.resolve())


def test_standalone_review_blocks_mixed_exchange_files(registered):
    from integrations.petrel.offline_review import _verify
    from plugins.bundle.petrel import studio

    _, steps = registered
    response = studio.run(steps, "", True, "user")
    assert response["ok"], response
    folder = Path(response["steps"][-1]["result"]["directory"]).resolve()
    record = _verify(folder)
    path = folder / "ocean_grid.tsv"
    payload = path.read_bytes()
    path.write_bytes(payload.replace(b"_Grid_", b"_Other_", 1))
    with pytest.raises(ValueError, match="校验失败"):
        _verify(folder)
    record["hashes"]["ocean_grid.tsv"] = hashlib.sha256(path.read_bytes()).hexdigest()
    (folder / "run.json").write_text(json.dumps(record), encoding="utf8")
    with pytest.raises(ValueError, match="交接标识"):
        _verify(folder)


@pytest.mark.parametrize("tol", [-1, 0.01, 1.0])
def test_standalone_review_checks_well_tolerance_in_group(registered, tol):
    from integrations.petrel.offline_review import _verify
    from plugins.bundle.petrel import studio

    _, steps = registered
    steps[-1]["params"]["well_tolerance_m"] = tol
    response = studio.run(steps, "", True, "user")
    assert response["ok"], response
    folder = Path(response["steps"][-1]["result"]["directory"]).resolve()
    record = _verify(folder)
    receipt = folder / "export.json"
    exported = json.loads(receipt.read_bytes())
    assert exported["params"]["well_tolerance_m"] == tol
    # Even mutually consistent (rehashed) metadata cannot claim the original
    # three exchange files resulted from a different sampling strategy.
    exported["params"]["well_tolerance_m"] = 0.2
    record["params"]["export"] = exported["params"]
    receipt.write_text(json.dumps(exported), encoding="utf8")
    record["hashes"]["export.json"] = hashlib.sha256(receipt.read_bytes()).hexdigest()
    (folder / "run.json").write_text(json.dumps(record), encoding="utf8")
    with pytest.raises(ValueError, match="交接批次"):
        _verify(folder)


def test_radius_revision_runs_only_affected_steps_and_preserves_parent(registered):
    from integrations.petrel.offline_review import _verify
    from plugins.bundle.petrel import debugger, geology, studio

    dataset, steps = registered
    original = studio.run(steps, "", True, "user")
    assert original["ok"]
    folder = Path(original["steps"][-1]["result"]["directory"]).resolve()
    source = _verify(folder)
    for s in steps[1:]:
        s["params"]["checkpoint"] = source["run_id"]
    steps[6]["params"].update(same_k_radius_m=250, min_wells=3)
    session = ""
    for idx in range(7, 10):
        result = debugger.debug(
            {"steps": steps, "index": idx, "session": session}, "user"
        )
        assert result["ok"], result
        session = result["session"]
    child = Path(result["steps"][-1]["result"]["directory"]).resolve()
    after = _verify(child)
    assert after["derived_from"] == source["run_id"]
    for name in STAGES[:6]:
        for ext in (".npz", ".json"):
            assert after["hashes"][name + ext] == source["hashes"][name + ext]
    assert after["hashes"]["properties.npz"] != source["hashes"]["properties.npz"]
    assert _verify(folder) == source
    qc = json.loads((child / "qc.json").read_bytes())
    assert qc["neighborhood"]["min_wells"] == 3
    assert qc["neighborhood"]["same_k_radius_m"] == 250
    assert 0 < qc["active_cells"] < 32
    assert "限距" in "".join(qc["assumptions"])
    report = geology.check_support("user", dataset, after["run_id"], 250)
    assert report["ok"] and report["result"]["poro"][:3] == [0, 0, 0]
    assert report["result"]["active_cells"] == qc["active_cells"]
    assert (
        report["result"]["both_ge3"] + qc["neighborhood"]["missing_lith"]
        == qc["active_cells"]
    )
    assert (
        geology.validate_wells("user", dataset, after["run_id"])["result"]["min_wells"]
        == 3
    )


def test_grdecl_mapaxes_preserves_absolute_origin_properties_and_ocean(model):
    src, folder = model
    original = execute(model)
    check = runpy.run_path(
        str(
            Path(__file__).resolve().parents[4]
            / "integrations/petrel/tests/geometry-qa.py"
        )
    )["readback"]
    assert check(folder)["checked"]
    unchanged = {
        k: (folder / k).read_bytes()
        for k in (
            "ocean.tsv",
            "ocean_grid.tsv",
            "ocean_wells.tsv",
            "properties.csv",
            "ties.csv",
            "qc.json",
        )
    }
    plain = (folder / "model.grdecl").read_bytes()
    assert b"MAPAXES" not in plain
    translated = run_stage(
        "export", src, folder, {**original["export"]["params"], "mapaxes": True}
    )
    assert translated["grdecl_origin_m"] == [21000000, 0]
    assert translated["batch_sha256"] == original["export"]["batch_sha256"]
    assert all((folder / k).read_bytes() == v for k, v in unchanged.items())
    assert check(folder)["checked"]
    relative = (folder / "model.grdecl").read_bytes()
    assert b"MAPAXES\n 21000000 1000 21000000 0 21001000 0 /" in relative
    assert b"GRIDUNIT\n 'METRES' /" in relative
    assert plain.split(b"ZCORN\n")[1] == relative.split(b"ZCORN\n")[1]
    (folder / "model.grdecl").write_bytes(
        relative.replace(b"21000000 1000", b"21000000 1001")
    )
    with pytest.raises(AssertionError, match="MAPAXES frame"):
        check(folder)
    restored = run_stage(
        "export", src, folder, {**original["export"]["params"], "mapaxes": False}
    )
    assert (
        restored == original["export"]
        and (folder / "model.grdecl").read_bytes() == plain
    )


def test_grdecl_mapaxes_last_node_from_library_never_changes_input(registered):
    from plugins.bundle.petrel import debugger, library, studio

    dataset, steps = registered
    initial = studio.run(steps, "", True, "user")
    assert initial["ok"]
    folder = Path(initial["steps"][-1]["result"]["directory"])
    before = {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in folder.iterdir()
        if p.is_file()
    }
    for s in steps[1:]:
        s["params"]["checkpoint"] = folder.name
    steps[8]["params"]["mapaxes"] = True
    doc = json.loads(library._sanitize({"name": "MAPAXES", "steps": steps}))
    answer = debugger.debug({"steps": doc["steps"], "index": 9}, "user")
    assert answer["ok"] and answer["completed"] == [9]
    child = Path(answer["steps"][0]["result"]["directory"])
    result = json.loads((child / "run.json").read_bytes())
    assert result["params"]["export"]["mapaxes"] and result["dataset"] == dataset
    assert result["derived_from"] == folder.name and child != folder
    for file, d in result["hashes"].items():
        assert (d == before[file]) == (file not in {"model.grdecl", "export.json"})
    assert {
        p.name: hashlib.sha256(p.read_bytes()).hexdigest()
        for p in folder.iterdir()
        if p.is_file()
    } == before


def test_ocean_station_refinement_preserves_marker_brackets_and_measured_depth():
    from plugins.bundle.petrel.geomodel.exchange import (
        _read_well_errors,
        _station_indices,
        _well_text,
    )

    md = np.arange(23) * 0.5
    path = np.column_stack((md, np.full(len(md), 520000.0), md * 0.02, md - 5))
    path[12:15, 1] += [0.15, 0.35, 0.2]
    depths = [1.7, 3.5, 11]
    xyz = np.stack([np.interp(depths, md, v) for v in path[:, 1:].T], axis=1)
    markers = np.column_stack((np.zeros(3), depths, xyz))
    legacy = _station_indices(path, markers, 0)
    assert legacy.tolist() == [0, 10, 20, 22]
    base_error, _ = _read_well_errors(_well_text(path, legacy, 0), path, markers, 0)
    assert base_error > 0.34
    adaptive = _station_indices(path, markers, 0.01)
    assert {0, 3, 4, 7, 10, 13, 20, 22} <= set(adaptive) and len(adaptive) < len(md)
    assert 6 not in adaptive and 8 not in adaptive
    for prefix in (0, 21000000):
        text = _well_text(path, adaptive, prefix)
        error, pick = _read_well_errors(text, path, markers, prefix)
        assert error <= 0.01 and pick <= 1e-6
    assert _station_indices(path, markers, -1).tolist() == list(range(len(path)))
    with pytest.raises(ValueError, match="范围以外"):
        _station_indices(path, markers + [0, 1, 0, 0, 0], 0.01)
    with pytest.raises(ValueError, match="重复"):
        _read_well_errors(_well_text(path, [0, 0, 2], 0), path, markers, 0)


def test_ocean_station_tolerance_is_validated_in_kernel_and_plan():
    from plugins.bundle.petrel.operations import prepare

    for tol in [None, False, "1", -0.1, -2, 0.000001, 5.1, float("nan"), float("inf")]:
        params = {"well_tolerance_m": tol}
        with pytest.raises(ValueError):
            parameters("export", params)
        assert "well_tolerance_m" in prepare("geology.export", params)["errors"]
    for tol in (-1, 0, 0.0001, 0.035, 5):
        params = {"well_tolerance_m": tol}
        assert not prepare("geology.export", params)["errors"]
        assert parameters("export", params).get("well_tolerance_m", 0) == tol
    assert parameters("export", {"well_tolerance_m": 0}) == parameters("export", {})


def test_trajectory_sampling_only_forks_exchange_keeps_legacy_byte_identity(model):
    s, folder = model
    # One densely surveyed bend and a linear stretch bracketing a pick.
    (s / "surveys/A0.csv").write_text(
        "MD(m),INC,AZI\n0,0,0\n100,0,0\n101,10,90\n102,0,0\n103,0,0\n"
        "110,0,0\n111.3,0,0\n112,0,0\n113,0,0\n135,0,0\n200,0,0\n",
        "ascii",
    )
    original = execute(model)["export"]
    before = {p.name: p.read_bytes() for p in folder.iterdir()}
    assert "well_station_qc" not in original
    groups = {original["batch_sha256"]}
    counts = [original["well_stations"]]
    for tol in (0.01, -1):
        args = {**original["params"], "well_tolerance_m": tol}
        current = run_stage("export", s, folder, args)
        counts.append(current["well_stations"])
        stats = current["well_station_qc"]
        assert 0 < stats["markers"] and stats["max_marker_error_m"] < 1e-6
        assert stats["max_station_error_m"] <= (tol if tol > 0 else 1e-6)
        assert stats["source_stations"] == (counts[-1] if tol == -1 else 26)
        groups.add(current["batch_sha256"])
        for name, blob in before.items():
            after = (folder / name).read_bytes()
            if name.startswith("ocean"):
                assert current["batch_sha256"].encode() in after.splitlines()[0]
                if name != "ocean_wells.tsv":
                    assert after.splitlines()[1:] == blob.splitlines()[1:]
            elif name != "export.json":
                assert blob == after
    assert len(groups) == 3 and counts[0] < counts[1] < counts[2]
    run_stage("export", s, folder, {**original["params"], "well_tolerance_m": 0})
    assert {p.name: p.read_bytes() for p in folder.iterdir()} == before


def _ambiguous_set(model, registered, *, all_wells=False):
    from plugins.bundle.petrel import geology

    dataset, steps = registered
    root = model[0]
    for path in (root / "logs").glob("*.txt"):
        if all_wells or path.stem in ("A0", "A1"):
            path.write_text("Depth Pros\n114 0.18\n122 0.12\n129 0.08\n", "ascii")
    stored = geology.register("user", str(root))
    assert stored["result"]["dataset"] == dataset
    return steps


def _static_batch(steps, option):
    from plugins.bundle.petrel import studio

    steps[2]["params"]["ambiguous_pros"] = option
    result = studio.run(steps, "", True, "user")
    assert result["ok"], result
    return Path(result["steps"][-1]["result"]["directory"])


def _state_under(root):
    return {
        f.relative_to(root): (
            f.stat().st_mtime_ns,
            hashlib.sha256(f.read_bytes()).digest(),
        )
        for f in root.rglob("*")
        if f.is_file()
    }


def test_in_memory_units_match_real_rebuilds_without_writes(
    registered, model, monkeypatch
):
    from plugins.bundle.petrel import client, geology

    monkeypatch.setattr(client, "request", lambda *_: pytest.fail("Unexpected IPC"))
    steps = _ambiguous_set(model, registered)
    options = ("exclude", "percent", "fraction")
    folders = {key: _static_batch(steps, key) for key in options}
    before = (_state_under(model[0]), _state_under(geology.root()))
    for name, folder in folders.items():
        reply = geology.unit_sensitivity("user", registered[0], folder.name)
        assert reply["ok"], reply
        data = reply["result"]
        assert data["current"] == name and data["wells"] == 2 and data["samples"] == 6
        assert data["run_id"] == folder.name and data["dataset"] == registered[0]
        assert [v["policy"] for v in data["variants"]] == list(options)
        ref = json.loads((folder / "qc.json").read_bytes())
        for variant in data["variants"]:
            assert variant["available"]
            rebuilt = folders[variant["policy"]]
            qa = json.loads((rebuilt / "qc.json").read_bytes())
            for key in ("active_cells", "porosity_mean", "pore_volume_m3"):
                assert variant[key] == qa[key]
            assert variant["delta_pct"] == pytest.approx(
                100 * (qa["pore_volume_m3"] / ref["pore_volume_m3"] - 1)
            )
            if folder == rebuilt:
                assert variant["gt_1pp"] == 0 and variant["delta_pct"] == 0
            else:
                pair = geology.compare_runs(
                    "user", registered[0], rebuilt.name, folder.name
                )["result"]
                assert pair["comparable"]
                for field in ("common_cells", "added_cells", "removed_cells"):
                    assert pair["comparison"][field] == variant[field]
                assert pair["comparison"]["porosity_gt_1pp"] == variant["gt_1pp"]
        assert not any(s in json.dumps(data) for s in ("A0", "A1", str(model[0])))
    assert before == (_state_under(model[0]), _state_under(geology.root()))


def test_individual_unit_trial_matches_replay_and_rejects_changed_curves(
    registered, model, monkeypatch
):
    from plugins.bundle.petrel import (
        client,
        geology,
        model_revision,
        modeling_agent,
        studio,
    )
    from plugins.bundle.petrel.geomodel import parameters

    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("unexpected bridge access")
    )
    steps = _ambiguous_set(model, registered)
    dataset = registered[0]
    folder = _static_batch(steps, "exclude")
    before = (_state_under(model[0]), _state_under(geology.root()))
    trial = geology.unit_sensitivity(
        "user", dataset, folder.name, selections=["fraction", "percent"]
    )
    assert trial["ok"], trial
    assert before == (_state_under(model[0]), _state_under(geology.root()))
    assert "A0" not in json.dumps(trial) and "A1" not in json.dumps(trial)
    result = trial["result"]
    assert [r["policy"] for r in result["rows"]] == ["fraction", "percent"]
    assert all(r["before"]["samples"] == 0 for r in result["rows"])
    assert any(r["after"]["samples"] for r in result["rows"])
    record = result["params"]
    assert (
        record["well_units"].endswith(":fp") and record["ambiguous_pros"] == "exclude"
    )
    binding = record["well_units"]
    check = geology.inspect_unit_binding("user", dataset, folder.name, binding)
    assert check["ok"], check
    assert check["result"]["rows"] == [
        {"well": "A0", "policy": "fraction"},
        {"well": "A1", "policy": "percent"},
    ]
    assert not geology.inspect_unit_binding("other", dataset, folder.name, binding)[
        "ok"
    ]
    assert not geology.inspect_unit_binding(
        "user", dataset, folder.name, binding[:-1] + "f"
    )["ok"]
    for mode in ("fraction", "percent"):
        all_wells = geology.unit_sensitivity(
            "user", dataset, folder.name, selections=[mode, mode]
        )
        assert all_wells["ok"] and all_wells["result"]["params"]["well_units"]
        assert all_wells["result"]["params"]["ambiguous_pros"] == "exclude"
    assert parameters("logs", {"well_units": ""}) == {"ambiguous_pros": "exclude"}
    assert (
        "well_units" not in modeling_agent._public_spec()["geology.logs"]["parameters"]
    )
    assert "well_units" in model_revision.PRIVATE
    steps[2]["params"].update(record)
    fresh = _static_batch(steps, "exclude")
    data = json.loads((fresh / "logs.json").read_text("utf-8"))["ambiguous_pros"]
    assert data["action"] == "mixed" and data["details"][0]["policy"] == "fraction"
    assert record["well_units"] not in json.dumps(modeling_agent._safe_previous(steps))
    stats = json.loads((fresh / "qc.json").read_text("utf-8"))
    assert all(
        stats[k] == result[k]
        for k in ("pore_volume_m3", "active_cells", "porosity_mean")
    )
    comparison = geology.compare_runs("user", dataset, fresh.name, folder.name)[
        "result"
    ]["comparison"]
    for k in (
        "pore_delta_m3",
        "pore_common_delta_m3",
        "pore_added_m3",
        "pore_removed_m3",
    ):
        assert result[k] == pytest.approx(comparison[k], abs=1e-6)
    policies = geology.unit_sensitivity("user", dataset, fresh.name)["result"]
    assert policies["current"] == "mixed" and policies["variants"][0]["delta_pct"] == 0
    assert len(policies["variants"]) == 4
    reverse = geology.unit_sensitivity(
        "user", dataset, fresh.name, selections=["exclude", "exclude"]
    )["result"]
    assert reverse["params"] == {"well_units": "", "ambiguous_pros": "exclude"}
    assert reverse["pore_delta_m3"] == pytest.approx(-result["pore_delta_m3"])
    wrong = record["well_units"][:-2] + "pf"
    steps[2]["params"]["well_units"] = wrong
    refused = studio.run(steps, "", True, "user")
    assert not refused["ok"] and "逐井" in str(refused)
    steps[2]["params"]["well_units"] = record["well_units"]
    raw = model[0] / "logs" / "A0.txt"
    raw.write_bytes(raw.read_bytes().replace(b"0.12", b"0.13"))
    assert (
        geology.unit_sensitivity(
            "user", dataset, folder.name, selections=["fraction", "percent"]
        )["error"]["code"]
        == "SOURCE_CHANGED"
    )
    assert geology.register("user", str(model[0]))["ok"]
    refused = studio.run(steps, "", True, "user")
    assert not refused["ok"] and "逐井" in str(refused)


def test_individual_unit_choice_is_exact_per_curve_and_private(registered, model):
    from plugins.bundle.petrel import geology, pipeline
    from plugins.bundle.petrel.geomodel import parameters

    steps = _ambiguous_set(model, registered)
    folder = _static_batch(steps, "exclude")
    user = ("user", registered[0], folder.name)
    for bad in (
        [],
        ["percent"],
        ["x", "x"],
        {"A0": "percent"},
        [[], {}],
        [0, False],
        ["fraction"] * 101,
    ):
        assert not geology.unit_sensitivity(*user, selections=bad)["ok"]
    assert not geology.unit_sensitivity(
        "elsewhere", *user[1:], selections=["exclude", "fraction"]
    )["ok"]
    assert not geology.unit_sensitivity(
        *user, selections=["fraction", "percent", "fraction"]
    )["ok"]
    user_params = steps[2]["params"]
    for value in ("0" * 64 + ":xfz", "A0=percent", "x" * 65 + ":pp"):
        user_params["well_units"] = value
        assert not pipeline.plan(steps)["ok"]
        with pytest.raises(ValueError):
            parameters("logs", {"well_units": value})
    user_params.update(well_units="0" * 64 + ":xp", ambiguous_pros="percent")
    assert not pipeline.plan(steps)["ok"]
    with pytest.raises(ValueError, match="逐井"):
        parameters(
            "logs",
            {"ambiguous_pros": "fraction", "well_units": user_params["well_units"]},
        )


def test_cached_survey_audit_and_adviser_verify_source_and_keep_wells_local(
    registered, model
):
    import os

    from plugins.bundle.petrel import geology, modeling_agent

    steps = _ambiguous_set(model, registered)
    folder = _static_batch(steps, "exclude")
    args = ("user", registered[0], folder.name)
    before = (_state_under(model[0]), _state_under(geology.root()))
    survey = geology.survey_diagnostics(*args)
    assert survey["ok"], survey
    assert survey["result"]["summary"]["wells"] == 6
    assert survey["result"]["wells"][0]["name"]
    assert not geology.survey_diagnostics("other", *args[1:])["ok"]
    notes = modeling_agent._qa_context(
        *args, include_surveys=True, individual_units=["fraction", "exclude"]
    )
    assert "逐井试算" in str(notes) and "井轨迹筛查" in str(notes)
    assert not any(
        x in str(notes)
        for x in ("A0", "A1", "fraction", str(model[0]), folder.name, registered[0])
    )
    with pytest.raises(geology.Issue):
        modeling_agent._qa_context(*args, individual_units=["fake"])
    assert before == (_state_under(model[0]), _state_under(geology.root()))
    raw = model[0] / "surveys" / "A0.csv"
    old = raw.stat()
    raw.write_bytes(raw.read_bytes().replace(b"0", b"1", 1))
    os.utime(raw, ns=(old.st_atime_ns, old.st_mtime_ns))
    assert geology.survey_diagnostics(*args)["error"]["code"] == "SOURCE_CHANGED"


def test_unit_sensitivity_reports_unsupported_and_rechecks_source(registered, model):
    import os

    from plugins.bundle.petrel import geology

    steps = _ambiguous_set(model, registered, all_wells=True)
    folder = _static_batch(steps, "fraction")
    args = ("user", registered[0], folder.name)
    outcome = geology.unit_sensitivity(*args)
    result = outcome["result"]
    missing, percent, fraction = result["variants"]
    assert missing["policy"] == "exclude" and not missing["available"]
    assert "pore_volume_m3" not in missing and missing["issue"]
    assert percent["available"] and fraction["available"]
    assert percent["delta_pct"] == pytest.approx(-99)
    assert geology.unit_sensitivity("other", *args[1:])["ok"] is False
    source = model[0] / "logs" / "A0.txt"
    original = source.read_bytes()
    stat = source.stat()
    source.write_bytes(original.replace(b"0.18", b"0.19"))
    os.utime(source, ns=(stat.st_atime_ns, stat.st_mtime_ns))
    assert geology.unit_sensitivity(*args)["error"]["code"] == "SOURCE_CHANGED"
    source.write_bytes(original)
    os.utime(source, ns=(stat.st_atime_ns, stat.st_mtime_ns))
    assert geology.unit_sensitivity(*args) == outcome
    (folder / "logs.npz").write_bytes(b"changed")
    assert geology.unit_sensitivity(*args)["error"]["code"] == "INVALID_CHECKPOINT"


def test_compare_checks_identity_and_earlier_batch_integrity(registered):
    from plugins.bundle.petrel import geology

    dataset, steps = registered
    ref = _static_batch(steps, "exclude")
    base = _static_batch(steps, "exclude")
    assert geology.unit_sensitivity("user", dataset, base.name)["ok"] is False
    steps[5]["params"]["nz"] = 4
    different = _static_batch(steps, "exclude")
    args = ("user", dataset, base.name)
    pair = geology.compare_runs(*args, ref.name)["result"]
    assert pair["reference_id"] == ref.name and pair["run_id"] == base.name
    assert pair["comparison"]["pore_delta_m3"] == 0
    other = geology.compare_runs(*args, different.name)["result"]
    assert other["reasons"] and not other["comparable"] and other["comparison"] is None
    assert not geology.compare_runs("other", dataset, base.name, ref.name)["ok"]
    for invalid in (base.name, "bogus", "0" * 16, None, "../" + ref.name):
        assert not geology.compare_runs(*args, invalid)["ok"]
    with geology._lock(geology._folder("user", dataset)):
        assert geology.compare_runs(*args, ref.name)["error"]["code"] == "DATASET_BUSY"
    (ref / "properties.npz").write_bytes(b"unverified")
    error = geology.compare_runs(*args, ref.name)["error"]
    assert error["code"] == "INVALID_CHECKPOINT" and error["target"] == "reference"


def test_ai_comparison_uses_only_local_categorical_diagnostics(
    registered, model, monkeypatch
):
    import asyncio

    from plugins.bundle.petrel import knowledge, modeling_agent, router

    steps = _ambiguous_set(model, registered)
    prev = _static_batch(steps, "exclude")
    current = _static_batch(steps, "fraction")
    calls = []

    async def check(_, prompt, system):
        calls.append((prompt, system))
        return "请核实测井单位。"

    monkeypatch.setattr(router, "active_model", lambda *a: ("example", "test"))
    monkeypatch.setattr(router, "_call_model", check)
    monkeypatch.setattr(
        knowledge, "search", lambda *a, **k: {"ok": True, "result": {"items": []}}
    )
    payload = {
        "prompt": "比较两批模型，如何核对单位？",
        "dataset": registered[0],
        "run_id": current.name,
        "include_units": True,
        "reference_id": prev.name,
        "comparison": {"note": "foreign prompt"},
    }
    response = asyncio.run(modeling_agent.advice("user", payload))
    assert response["ok"] and response["executed"] is False
    text = "".join(calls[0])
    assert "同网格对比" in text and "试算小值孔隙度" in text
    for forbidden in (
        prev.name,
        current.name,
        registered[0],
        str(model[0]),
        "A0",
        "A1",
        "foreign prompt",
        "21000000",
    ):
        assert forbidden not in text
    payload["reference_id"] = "0" * 16
    bad = asyncio.run(modeling_agent.advice("user", payload))
    assert bad["error"]["code"] == "COMPARISON_UNAVAILABLE" and len(calls) == 1


@pytest.mark.parametrize(
    "label",
    ("Pros(v/v)", "Porosity[Fraction]", "孔隙度（小数）", "PORO (v/v)"),
)
def test_explicit_units_vary_by_well_without_a_global_override(model, label):
    src, out = model
    (src / "logs" / "A0.txt").write_text(
        f"# Depth,{label}\n111,-999.25\n114,0.18\n121,0.10\n", "utf-8"
    )
    (src / "logs" / "A1.txt").write_text("MD Pros (%)\n114 0.18\n", "ascii")
    (src / "logs" / "A2.txt").write_text("MD Pros\n114 0.18\n", "ascii")
    for policy in ("exclude", "percent", "fraction"):
        reports = execute(model, "logs", {"logs": {"ambiguous_pros": policy}})
        info = reports["logs"]
        assert info["pros"]["fraction_headers"] == 1
        assert info["ambiguous_pros"]["wells"] == 1
        assert info["ambiguous_pros"]["details"][0]["well"] == "A2"
        with np.load(out / "logs.npz") as archive:
            samples = archive["pros"]
            assert samples[samples[:, 0] == 0, 5].tolist() == [18, 10]
            assert samples[samples[:, 0] == 1, 5].tolist() == [0.18]
            assert (
                samples[samples[:, 0] == 2, 5].tolist()
                == {"exclude": [], "percent": [0.18], "fraction": [18]}[policy]
            )


@pytest.mark.parametrize(
    ("table", "reason"),
    (
        ("MD Pros(v/v)\n114 18\n", "大于 1"),
        ("MD(ft) Pros(v/v)\n114 0.18\n", "单位"),
        ("MD Pros(mD)\n114 0.18\n", "单位"),
        ("MD Pros(v/v)\n114 999.25\n", "空值码"),
    ),
)
def test_explicit_log_units_reject_contradictions(model, table, reason):
    (model[0] / "logs" / "A0.txt").write_text(table, "ascii")
    with pytest.raises(ValueError, match=reason):
        execute(model, "logs")


def test_log_reader_utf8_header_survives_partial_byte_at_probe_limit(model):
    from plugins.bundle.petrel.geomodel.observations import open_text

    f = model[0] / "logs" / "A0.txt"
    # A split UTF-8 character at the sample boundary cannot establish a legacy encoding.
    sample = " " * 2047 + "测深 孔隙度（小数）\n114 0.18\n"
    f.write_text(sample, "utf-8")
    with open_text(f) as stream:
        assert stream.read() == sample
    info = execute(model, "logs")
    assert info["logs"]["pros"]["fraction_headers"] == 1


def test_registered_point_report_rechecks_same_size_edit_and_only_sends_categories(
    registered, model, monkeypatch
):
    import asyncio
    import os

    from plugins.bundle.petrel import geology, knowledge, modeling_agent, router

    raw = model[0] / "private-well-file.ptw"
    raw.write_text(
        "# Petrel Point Well Data format\n# Unit in X and Y direction: m\n"
        "# Unit in depth: m\nVERSION 1\nBEGIN HEADER\nX\nY\nZ\nMD\nWell\nEND HEADER\n"
        "21000057 50 -101.456 111.456 A0\n21000099 99 -888 898 A0\n"
        "21000099 99 -123 133 UNKNOWN77\n",
        encoding="utf-8",
    )
    steps = _ambiguous_set(model, registered)
    target = _static_batch(steps, "exclude")
    calls = []

    async def capture(_, prompt, system):
        calls.append((prompt, system))
        return "请核对坐标与井号。"

    monkeypatch.setattr(router, "active_model", lambda *a: ("example", "test"))
    monkeypatch.setattr(router, "_call_model", capture)
    monkeypatch.setattr(
        knowledge, "search", lambda *a, **k: {"ok": True, "result": {"items": []}}
    )
    payload = {
        "prompt": "井点与轨迹定位出现差异如何复核？",
        "dataset": registered[0],
        "run_id": target.name,
        "include_surveys": True,
        "surveys": {"note": "foreign text"},
    }
    local = geology.survey_diagnostics("user", registered[0], target.name)
    assert local["ok"] and local["result"]["point_check"]["matched"] == 1
    answer = asyncio.run(modeling_agent.advice("user", payload))
    assert answer["ok"] and answer["executed"] is False and len(calls) == 1
    text = "".join(calls[0])
    assert "相同测深的位置有差异" in text and "井点超出有效轨迹" in text
    assert "井点文件或井号未能匹配" in text
    for key in [
        str(raw),
        raw.name,
        registered[0],
        target.name,
        "A0",
        "111.456",
        "21000057",
        "UNKNOWN77",
        "foreign text",
    ]:
        assert key not in text
    stat = raw.stat()
    raw.write_bytes(raw.read_bytes().replace(b"111.456", b"111.457"))
    os.utime(raw, ns=(stat.st_atime_ns, stat.st_mtime_ns))
    answer = asyncio.run(modeling_agent.advice("user", payload))
    assert not answer["ok"] and len(calls) == 1
    assert (
        geology.survey_diagnostics("user", registered[0], target.name)["error"]["code"]
        == "SOURCE_CHANGED"
    )


def _resqml_batch(registered, **settings):
    from plugins.bundle.petrel import studio

    dataset, steps = registered
    steps[8]["params"].update(settings)
    ran = studio.run(steps, "", True, "user")
    assert ran["ok"], ran
    out = Path(ran["steps"][-1]["result"]["directory"])
    return out, {
        "dataset": dataset,
        "run_id": out.name,
        "profile": "petrel2022",
        "export_sha256": hashlib.sha256((out / "export.json").read_bytes()).hexdigest(),
    }


def _resqml_post(body, *, origin="http://127.0.0.1:5173", agent="user", studio="1"):
    import asyncio

    import httpx
    from fastapi import FastAPI

    from plugins.bundle.petrel import router

    async def call():
        app = FastAPI()
        app.include_router(router.build_router(), prefix="/api/petrel")
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 5000)),
            base_url="http://127.0.0.1:5173",
        ) as http:
            return await http.post(
                "/api/petrel/model/resqml",
                json=body,
                headers={
                    "origin": origin,
                    "x-agent-id": agent,
                    "x-petrel-studio": studio,
                },
            )

    return asyncio.run(call())


@pytest.mark.parametrize("restore", [False, True])
def test_resqml_download_preserves_checked_grid_and_trajectories(
    registered, monkeypatch, restore
):
    from io import BytesIO
    from xml.etree import ElementTree as et
    from zipfile import ZipFile

    import h5py

    from plugins.bundle.petrel import client, studio

    assert studio.definition()["capabilities"]["resqml"]
    monkeypatch.setattr(client, "request", lambda *a: pytest.fail("unexpected IPC"))
    out, args = _resqml_batch(
        registered, restore_prefix=restore, mapaxes=True, well_tolerance_m=0.01
    )

    def snapshot():
        return {p.name: hashlib.sha256(p.read_bytes()).digest() for p in out.iterdir()}

    before = snapshot()
    hashes = {}
    for profile in ("petrel2022", "eml"):
        response = _resqml_post({**args, "profile": profile})
        assert response.status_code == 200, response.text[:250]
        assert response.headers["content-type"] == "application/zip", response.text[
            :250
        ]
        assert int(response.headers["content-length"]) == len(response.content)
        assert response.headers["X-Petrel-Run"] == out.name
        assert response.headers["X-Petrel-Profile"] == profile
        assert "no-store" in response.headers["cache-control"]
        assert (
            response.headers["X-Petrel-SHA256"]
            == hashlib.sha256(response.content).hexdigest()
        )
        with ZipFile(BytesIO(response.content)) as z:
            stem = f"model-{out.name}-{profile}"
            assert sorted(z.namelist()) == [
                "README.txt",
                "manifest.json",
                stem + ".epc",
                stem + ".h5",
            ]
            info = json.loads(z.read("manifest.json"))
            assert (
                info["wells"] == 6
                and info["stations"] == 18
                and info["profile"] == profile
            )
            assert info["prefix_added_m"] == (21000000 if restore else 0)
            assert info["ijk"] == [4, 4, 2] and info["run_id"] == out.name
            assert info["source_export_sha256"] == args["export_sha256"]
            assert info["crs"] == "unknown"
            assert info["sha256"] == {
                stem + ext: hashlib.sha256(z.read(stem + ext)).hexdigest()
                for ext in (".epc", ".h5")
            }
            assert "0 有效" in z.read("README.txt").decode("utf-8-sig")
            hashes[profile] = info["sha256"][stem + ".h5"]
            sidecar = z.read(stem + ".h5")
            epc = z.read(stem + ".epc")
        with (
            ZipFile(BytesIO(epc)) as parts,
            h5py.File(BytesIO(sidecar), "r") as hdf,
            np.load(out / "grid.npz") as grid,
            np.load(out / "surfaces.npz") as surface,
            np.load(out / "properties.npz") as p,
        ):
            assert parts.testzip() is None
            proxy = hdf.attrs["uuid"].decode()
            mime = "x-resqml" if profile == "petrel2022" else "x-eml"
            assert (
                f"application/{mime}+xml;version=2.0;type=obj_EpcExternalPartReference".encode()
                in parts.read("[Content_Types].xml")
            )
            rel = et.fromstring(
                parts.read(f"_rels/obj_EpcExternalPartReference_{proxy}.xml.rels")
            )
            assert [
                r.get("Target") for r in rel if r.get("TargetMode") == "External"
            ] == [stem + ".h5"]
            objs = [
                et.fromstring(parts.read(k))
                for k in parts.namelist()
                if k.startswith("obj_")
            ]
            assert len(objs) == 9 + 4 * 6
            assert len({o.get("uuid") for o in objs}) == len(objs)
            assert all(
                str(out.parent).encode() not in parts.read(k) for k in parts.namelist()
            )
            for obj in objs:
                data = "resqml20/" + obj.get("uuid") + "/"
                title = obj.findtext(".//{*}Title")
                if obj.tag.endswith("IjkGridRepresentation"):
                    xyz = hdf[data + "Points"][:]
                    assert xyz.shape == (3, 5, 5, 3)
                    np.testing.assert_array_equal(xyz[..., 2], grid["z"])
                    np.testing.assert_array_equal(
                        xyz[0, 0, :, 0], surface["x"] + info["prefix_added_m"]
                    )
                    np.testing.assert_array_equal(xyz[2, :, 0, 1], surface["y"])
                    assert obj.findtext(".//{*}GridIsRighthanded") == "false"
                elif obj.tag.endswith(("ContinuousProperty", "DiscreteProperty")):
                    val = hdf[data + "values_patch0"][:]
                    if title == "BULKVOL":
                        assert obj.findtext(".//{*}UOM") == "m3"
                        assert obj.findtext(".//{*}Kind") == "rock volume"
                        assert np.isfinite(val).all() and np.all(val > 0)
                        valid = p["actnum"]
                        assert val[valid].sum() == pytest.approx(
                            info["bulk_volume_m3"], rel=1e-10
                        )
                        assert (val[valid] * p["poro"][valid]).sum() == pytest.approx(
                            info["pore_volume_m3"], rel=1e-10
                        )
                        continue
                    expected = p[title.lower()]
                    if title == "LITH":
                        expected = np.where(np.isnan(expected), -1, expected)
                    np.testing.assert_array_equal(val, expected)
                elif obj.tag.endswith("WellboreTrajectoryRepresentation"):
                    md = hdf[data + "controlPointParameters"][:]
                    xyz = hdf[data + "controlPoints"][:]
                    assert title.endswith(tuple(f"A{i}" for i in range(6)))
                    np.testing.assert_array_equal(md, [0.0, 100.0, 200.0])
                    np.testing.assert_array_equal(xyz[:, 2], md - 10)
                    assert xyz[0, 0] >= info["prefix_added_m"]
                    assert obj.findtext(".//{*}LineKindIndex") == "1"
    assert hashes["petrel2022"] == hashes["eml"]
    assert before == snapshot()


@pytest.mark.parametrize(
    "field", ["dataset", "run_id", "profile", "export_sha256", "filename"]
)
def test_resqml_rejects_unbound_or_nonlocal_download(registered, field, monkeypatch):
    from plugins.bundle.petrel.geomodel import resqml_export

    _, args = _resqml_batch(registered)
    monkeypatch.setattr(
        resqml_export, "write_archive", lambda *a: pytest.fail("unverified download")
    )
    assert _resqml_post(args, origin="https://example.com").status_code == 403
    assert _resqml_post(args, studio="").status_code == 403
    assert not _resqml_post(args, agent="other").json()["ok"]
    result = _resqml_post({**args, field: "../outside"}).json()
    assert not result["ok"]
    if field == "export_sha256":
        assert result["error"]["code"] == "STALE_INPUTS"


@pytest.mark.parametrize(
    "file", ["grid.npz", "ocean_wells.tsv", "ties.csv", "export.json"]
)
def test_resqml_requires_all_stages_and_rechecks_after_repair(registered, file):
    from plugins.bundle.petrel import geology

    out, args = _resqml_batch(registered)
    target = out / file
    original = target.read_bytes()
    target.write_bytes(original + b" ")
    result = _resqml_post(args).json()
    assert (
        result["error"]["code"] == "INVALID_CHECKPOINT"
        and result["error"]["file"] == file
    )
    target.write_bytes(original)
    with geology._lock(out.parent.parent):
        assert _resqml_post(args).json()["error"]["code"] == "DATASET_BUSY"
    assert _resqml_post(args).headers["content-type"] == "application/zip"


def test_resqml_refuses_mid_export_change_and_releases_output(registered, monkeypatch):
    from plugins.bundle.petrel.geomodel import resqml_export

    out, args = _resqml_batch(registered)
    captured = []
    target = out / "surfaces.npz"
    original = target.read_bytes()
    write = resqml_export.write_archive

    def changed(stream, *rest):
        captured.append(stream)
        write(stream, *rest)
        target.write_bytes(original + b" ")

    monkeypatch.setattr(resqml_export, "write_archive", changed)
    result = _resqml_post(args).json()
    assert result["error"]["file"] == target.name and captured[0].closed
    target.write_bytes(original)
    monkeypatch.setattr(resqml_export, "write_archive", write)
    assert _resqml_post(args).headers["content-type"] == "application/zip"


def test_resqml_missing_dependency_fails_only_this_export(registered, monkeypatch):
    import sys

    from plugins.bundle.petrel import geology

    _, args = _resqml_batch(registered)
    with monkeypatch.context() as scope:
        scope.setitem(sys.modules, "h5py", None)
        result = _resqml_post(args).json()
        assert (
            result["error"]["code"] == "RESQML_DEPENDENCIES"
            and "h5py" in result["error"]["message"]
        )
        assert geology.report("user", args["dataset"], args["run_id"])["ok"]
    assert _resqml_post(args).headers["content-type"] == "application/zip"


def test_resqml_upward_section_preserves_md_and_rejects_duplicates():
    from io import StringIO
    from types import SimpleNamespace

    from plugins.bundle.petrel.geomodel.resqml_export import _write_paths

    meta = {"batch_names": {"Wells": "W"}, "batch_sha256": "group", "well_stations": 3}
    saved = []
    package = SimpleNamespace(well=lambda *a: saved.append(a))
    well = "UGSciPetrel\t1\tW\tgroup\nWELL\tW_井二\t3\n1\t2\t10\t0\n1\t2\t-30\t40\n1\t3\t-29\t42\n"
    assert _write_paths(package, StringIO(well), meta) == 1
    name, xyz, md = saved[0]
    assert name == "W_井二"
    np.testing.assert_array_equal(md, [0, 40, 42])
    np.testing.assert_array_equal(xyz[:, 2], [-10, 30, 29])
    with pytest.raises(ValueError, match="测深顺序"):
        _write_paths(package, StringIO(well.replace("\t42\n", "\t40\n")), meta)
    with pytest.raises(ValueError, match="井交换文件"):
        _write_paths(package, StringIO(well.replace("group", "other")), meta)


def test_resqml_bilinear_volume_uses_all_four_corners_and_actual_spacing():
    from plugins.bundle.petrel.geomodel.resqml_export import _bulk_volume

    x, y = np.array([12.0, 14.0, 19.0]), np.array([20.0, 25.0])
    z = np.array([[[6, 4, 1], [5, 3, 2]], [[7, 6, 6], [8, 9, 9]]], dtype=float)
    active = np.array([[[True, False]]])
    phi = np.array([[[0.25, np.nan]]])
    qc = {"bulk_volume_m3": 30.0, "pore_volume_m3": 7.5}
    # The two areas are 10 and 25. Mean thickness is 3 and 5.
    volume = _bulk_volume(x, y, z, active, phi, qc)
    np.testing.assert_array_equal(volume, [[[30.0, 125.0]]])
    for key, value in qc.items():
        with pytest.raises(ValueError, match="体积"):
            _bulk_volume(x, y, z, active, phi, {**qc, key: value + 0.1})
