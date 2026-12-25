"""Read-only porosity-unit sensitivity for a saved static model.

Replay from raw data in an isolated temporary directory. Nothing is registered,
exported to Petrel or written to either the source or an existing checkpoint.
Only aggregate diagnostics and verified batch identities enter the report.
"""

import argparse
import json
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from plugins.bundle.petrel.geomodel import STAGES, digest, run_stage
from plugins.bundle.petrel.geomodel.validation import validate_controls


def compare_active(reference, current):
    prev, new = reference["actnum"], current["actnum"]
    common = prev & new
    values = current["poro"][common] - reference["poro"][common]
    return {
        "both_active": int(common.sum()),
        "activated": int((~prev & new).sum()),
        "deactivated": int((prev & ~new).sum()),
        "absolute_change_gt_1pp": int((np.abs(values) > 0.01).sum()),
        "mean_absolute_change_pp": float(np.mean(abs(values)) * 100)
        if values.size
        else None,
        "max_absolute_change_pp": float(np.max(abs(values)) * 100)
        if values.size
        else None,
    }


def load(path):
    with np.load(path, allow_pickle=False) as data:
        return dict(data)


def verify_same(archive, reference, name):
    a, b = load(archive), load(reference)
    if set(a) != set(b):
        raise ValueError("Checkpoint schema differs for " + name)
    for field in a:
        np.testing.assert_array_equal(a[field], b[field], err_msg=name + " / " + field)


def run(source, batch, scratch):
    runfile = batch / "run.json"
    record = json.loads(runfile.read_text("utf-8"))
    params = record["params"]
    if params["logs"]["ambiguous_pros"] != "exclude":
        raise ValueError("The reference must exclude unresolved units.")
    if record["stage"] != "export":
        raise ValueError("Use a complete exported reference.")
    if batch == source or batch.is_relative_to(source) or source.is_relative_to(batch):
        raise ValueError("The reference must be independent of the input.")
    for root in (batch, source):
        if scratch.is_relative_to(root) or root.is_relative_to(scratch):
            raise ValueError(
                "Keep temporary work separate from the input and reference."
            )
    for stage in STAGES[:7]:
        key = stage + ".npz"
        if digest(batch / key) != record["hashes"][key]:
            raise ValueError("Damaged reference: " + stage)
    if digest(batch / "qc.json") != record["hashes"]["qc.json"]:
        raise ValueError("Damaged reference verification")
    baseline = load(batch / "properties.npz")
    ref_volume = json.loads((batch / "qc.json").read_text("utf-8"))["pore_volume_m3"]
    if not ref_volume:
        raise ValueError("Cannot compare an empty pore volume.")
    ref_ids = np.unique(baseline["poro_controls"][:, 0])
    variants = {}
    for option in ("exclude", "percent", "fraction"):
        with tempfile.TemporaryDirectory(prefix="assumption-", dir=scratch) as raw:
            folder = Path(raw)
            reports = {}
            for stage in STAGES[:8]:
                arguments = dict(params[stage])
                if stage == "logs":
                    arguments["ambiguous_pros"] = option
                reports[stage] = run_stage(
                    stage, source, folder, arguments, horizons=record.get("horizons")
                )
                if stage == "qc":
                    continue
                if option == "exclude" or stage not in ("logs", "properties"):
                    verify_same(
                        folder / (stage + ".npz"), batch / (stage + ".npz"), stage
                    )
            q = reports["qc"]
            if not q["passed"] or q["inverted_cells"]:
                raise ValueError("Invalid geometry for " + option)
            if option == "exclude":
                np.testing.assert_allclose(
                    q["pore_volume_m3"], ref_volume, rtol=1e-12, atol=0
                )
            model = load(folder / "properties.npz")
            np.testing.assert_array_equal(
                model["lith_controls"], baseline["lith_controls"]
            )
            pro = model["poro_controls"]
            new = pro[~np.isin(pro[:, 0], ref_ids)]
            old = pro[np.isin(pro[:, 0], ref_ids)]
            # New wells alter the group-sort order used when summing XY.
            # Require exact IDs, K, values, sample counts and occupied cells.
            # Record the observed round-off on centroids in metres. The full
            # exclusion replay above is compared bit-for-bit, including XY.
            original = baseline["poro_controls"]
            fixed = [0, 3, 4, 5]
            np.testing.assert_array_equal(old[:, fixed], original[:, fixed])
            np.testing.assert_allclose(
                old[:, 1:3], original[:, 1:3], rtol=0.0, atol=1e-7
            )
            with np.load(folder / "surfaces.npz", allow_pickle=False) as grid:
                for i, axis in enumerate(("x", "y"), 1):
                    np.testing.assert_array_equal(
                        np.searchsorted(grid[axis], old[:, i], side="right"),
                        np.searchsorted(grid[axis], original[:, i], side="right"),
                    )
            ambiguity = reports["logs"]["ambiguous_pros"]
            prop = reports["properties"]
            check = validate_controls(folder)["overall"]
            variants[option] = {
                "unconfirmed_wells": ambiguity["wells"],
                "unconfirmed_positive_records": ambiguity["samples"],
                "input_wells": reports["logs"]["pros"]["wells"],
                "added_control_wells": len(np.unique(new[:, 0])),
                "added_control_cells": len(new),
                "added_samples": int(new[:, 5].sum()),
                "porosity_controls": len(pro),
                "porosity_control_wells": len(np.unique(pro[:, 0])),
                "porosity_samples": int(pro[:, 5].sum()),
                "qc_passed": q["passed"],
                "inverted_cells": q["inverted_cells"],
                "active_cells": q["active_cells"],
                "mean_active_porosity_pct": q["porosity_mean"] * 100,
                "pore_volume_m3": q["pore_volume_m3"],
                "change_pct": 100 * (q["pore_volume_m3"] / ref_volume - 1),
                "overlap": compare_active(baseline, model),
                "control_assessment": check["poro"],
                "source_geometry_equal": True,
                "max_old_centroid_drift_m": float(
                    np.max(np.abs(old[:, 1:3] - original[:, 1:3]), initial=0)
                ),
                "full_sample_screen": prop["poro"].get("samples"),
            }
    return {
        "run_id": record["run_id"],
        "reference_sha256": digest(runfile),
        "max_porosity_pct": params["properties"]["max_porosity_pct"],
        "method": "independent replays through QC, change ambiguous_pros only",
        "variants": variants,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ["source", "batch", "output", "scratch"]:
        parser.add_argument("--" + key, type=Path, required=True)
    args = parser.parse_args()
    batch, source = (path.resolve(strict=True) for path in (args.batch, args.source))
    scratch = args.scratch.resolve(strict=True)
    output = args.output.resolve()
    if output.exists() or any(output.is_relative_to(p) for p in [source, batch]):
        raise ValueError("Use a new report outside the reference and source.")
    result = run(source, batch, scratch)
    with output.open("x", encoding="utf-8") as handle:
        json.dump(result, handle, ensure_ascii=False, indent=2, allow_nan=False)
    for key, row in result["variants"].items():
        print(
            key, row["added_samples"], row["active_cells"], round(row["change_pct"], 3)
        )
