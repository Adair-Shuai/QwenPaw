"""Match every supplied sensitivity scenario with pinned, per-curve production decisions."""

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from plugins.bundle.petrel.geomodel import STAGES, digest, run_stage
from plugins.bundle.petrel.geomodel.sensitivity import evaluate_selection


def validate(row, ref, order):
    expected = ref["metrics"]
    c = expected["overlap"]
    for key, target in [
        ("pore_volume_m3", "pore_volume_m3"),
        ("active_cells", "active_cells"),
        ("samples", "porosity_samples"),
        ("well_cells", "porosity_controls"),
        ("control_wells", "porosity_control_wells"),
    ]:
        if row[key] != expected[target]:
            raise ValueError(f"{key} differs")
    if not math.isclose(row["delta_pct"], expected["change_pct"], abs_tol=1e-8):
        raise ValueError("Relative change differs")
    for key, target in [
        ("common_cells", "both_active"),
        ("added_cells", "activated"),
        ("removed_cells", "deactivated"),
        ("gt_1pp", "absolute_change_gt_1pp"),
    ]:
        if row[key] != c[target]:
            raise ValueError(f"Overlap differs: {key}")
    if not math.isclose(
        row["pore_delta_m3"],
        row["pore_common_delta_m3"] + row["pore_added_m3"] - row["pore_removed_m3"],
        abs_tol=1e-6,
    ):
        raise ValueError("Pore volume balance")
    for label, detail in zip(order, row["rows"], strict=True):
        n = ref["added_by_well"][label]
        if (
            any(detail["after"][k] != n[k] for k in ("samples", "well_cells"))
            or detail["before"]["samples"] != 0
        ):
            raise ValueError("Different well contribution")


def study(folder, source, cases, order, scratch, selected):
    record = json.loads((folder / "run.json").read_text("utf-8"))
    heads = json.loads((folder / "logs.json").read_text("utf-8"))["ambiguous_pros"]
    if [r["well"] for r in heads["details"]] != order or heads["action"] != "exclude":
        raise ValueError("Different candidate wells")

    def intact():
        for k, h in record["hashes"].items():
            if Path(k).name != k or digest(folder / k) != h:
                raise ValueError("Reference integrity")

    intact()

    def result():
        return {
            "run": record["run_id"],
            "original": digest(folder / "run.json"),
            "comparisons": [],
            "rebuilt": [],
        }

    report = result()
    for key, ref in cases.items():
        args = [ref["policies"][well] for well in order]
        part = evaluate_selection(source, folder, args)
        validate(part, ref, order)
        report["comparisons"].append(key)
        if key in selected:
            with tempfile.TemporaryDirectory(dir=scratch, prefix="unit-trial-") as out:
                for name in STAGES:
                    params = (
                        part["params"] if name == "logs" else record["params"][name]
                    )
                    stage = run_stage(name, source, Path(out), params)
                    if name == "qc":
                        for k in ("pore_volume_m3", "active_cells", "porosity_mean"):
                            if stage[k] != part[k]:
                                raise ValueError(f"Full stage {k} mismatch")
                        if not stage["passed"] or stage["inverted_cells"]:
                            raise ValueError("Incorrect QC")
                report["rebuilt"].append(
                    {
                        "scenario": key,
                        "stages": list(STAGES),
                        "pore_volume_m3": part["pore_volume_m3"],
                        "active_cells": part["active_cells"],
                    }
                )
        if len(report["comparisons"]) % 9 == 0:
            print(
                folder.name,
                len(report["comparisons"]),
                len(report["rebuilt"]),
                flush=True,
            )
    intact()
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ("source", "models", "scenarios", "scratch", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--rebuild", nargs="+", required=True)
    args = parser.parse_args()
    if args.output.exists() or any(
        p.resolve().is_relative_to(base.resolve())
        for base in [args.source, args.models]
        for p in [args.scratch, args.output]
    ):
        raise ValueError("Choose unused output and external scratch")
    spec = json.loads(args.scenarios.read_text("utf-8"))
    results = {"verified": {}, "scenarios_sha256": digest(args.scenarios)}
    for model, entry in spec["models"].items():
        if (
            not set(args.rebuild).issubset(entry["variants"])
            or Path(model).name != model
        ):
            raise ValueError("Choose a valid combination")
        results["verified"][model] = study(
            args.models / model,
            args.source,
            entry["variants"],
            spec["well_order"],
            args.scratch,
            args.rebuild,
        )
    with args.output.open("x", encoding="utf-8") as out:
        json.dump(results, out, indent=2, allow_nan=False, ensure_ascii=False)
