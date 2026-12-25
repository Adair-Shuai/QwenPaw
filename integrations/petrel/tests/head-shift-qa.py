"""Local sensitivity to one conflicting wellhead. All test runs use fresh state.

Use only after reviewing the two locations. Require a verified, single merged
wellhead file and a default local aperture (no custom horizon mappings).
No writes to the source, reference batches, host, or workflow library.
"""

import argparse
import json
import sys
import tempfile
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))

from plugins.bundle.petrel.geomodel import STAGES, digest, run_stage
from plugins.bundle.petrel.geomodel.comparison import compare_models
from plugins.bundle.petrel.geomodel.observations import open_text


def read(path):
    return json.loads(path.read_text("utf-8-sig"))


def input_variant(master, well, delta, folder):
    with open_text(master) as handle:
        lines = handle.read().splitlines()
    out = [lines[0]]
    changed = 0
    for row in lines[1:]:
        if not row.strip():
            continue
        fields = row.replace(",", " ").split()
        if fields[0].upper() != well:
            out.append(row)
            continue
        changed += 1
        if delta is not None:
            for i, x in enumerate(delta, 1):
                fields[i] = format(float(fields[i]) + x, ".12f")
            out.append("\t".join(fields))
    if changed != 1:
        raise ValueError("Provide exactly one primary well")
    work = folder / "input"
    (work / "wellheads").mkdir(parents=True)
    (work / "wellheads/merged.txt").write_text("\n".join(out) + "\n", encoding="utf-8")
    return work


def matched(primary, alternative, well, delta):
    with (
        np.load(primary / "wells.npz", allow_pickle=False) as a,
        np.load(alternative / "wells.npz", allow_pickle=False) as b,
    ):
        names = a["names"].tolist()
        i = names.index(well)
        coords = a["loc"].copy()
        if delta is None:
            del names[i]
            coords = np.delete(coords, i, axis=0)
        else:
            coords[i, :2] += np.array(delta)
        if names != b["names"].tolist() or not np.allclose(
            coords, b["loc"], rtol=0, atol=1e-7
        ):
            raise ValueError("Unexpected additional wellhead changes")


def picked(folder, well):
    details = {"ties": {}, "logs": {}, "upscaled": {}}
    with np.load(folder / "wells.npz", allow_pickle=False) as wells:
        names = wells["names"].tolist()
        if well not in names:
            return None
        idx = names.index(well)
    with np.load(folder / "surfaces.npz", allow_pickle=False) as surfaces:
        for key in ("top_ties", "base_ties"):
            entries = surfaces[key]
            values = entries[entries[:, 0] == idx]
            if len(values):
                details["ties"][key] = {
                    "residual_m": float(values[0, 5]),
                    "corrected_m": float(values[0, 6]),
                    "accepted": bool(values[0, -1] > 0),
                }
    for stage, group, keys in [
        ("logs", "logs", ("pros", "lith", "markers")),
        ("properties", "upscaled", ("poro_controls", "lith_controls")),
    ]:
        with np.load(folder / (stage + ".npz"), allow_pickle=False) as obj:
            for key in keys:
                if key in obj.files:
                    details[group][key] = int(np.sum(obj[key][:, 0] == idx))
    return details


def trial(opts, delta):
    ref = opts.reference
    run = read(ref / "run.json")
    if run["stage"] != "export" or read(ref / "wells.json").get("horizons"):
        raise ValueError("Use an exported model with known default layer codes")
    if any(
        Path(key).name != key or digest(ref / key) != original
        for key, original in run["hashes"].items()
    ):
        raise ValueError("Original model corrupted")
    info = {
        "well": opts.well,
        "source_run": run["run_id"],
        "reference_sha256": digest(ref / "run.json"),
        "source_head_sha256": digest(opts.master),
        "delta_xy_m": delta,
        "exclude": delta is None,
        "control": picked(ref, opts.well),
        "steps": [],
    }
    with tempfile.TemporaryDirectory(dir=opts.scratch, prefix="heads-") as path:
        tmp = Path(path)
        heads = input_variant(opts.master, opts.well, delta, tmp)
        out = tmp / "test"
        for stage in STAGES:
            data = run_stage(
                stage,
                heads if stage == "wells" else opts.source,
                out,
                dict(run["params"][stage]),
            )
            info["steps"].append(stage)
            if stage == "wells":
                matched(ref, out, opts.well, delta)
            if stage == "qc":
                if not data["passed"] or data["inverted_cells"]:
                    raise ValueError("Trial failed QC")
                info["trial_qc"] = {
                    k: data.get(k)
                    for k in (
                        "passed",
                        "active_cells",
                        "inverted_cells",
                        "top_tie_mae_m",
                        "base_tie_mae_m",
                        "porosity_mean",
                        "pore_volume_m3",
                    )
                }
        result = compare_models(ref, out)
        info["trial_control"] = picked(out, opts.well)
        info["comparison"] = result
        info["identical_exports"] = [
            f
            for f, h in run["hashes"].items()
            if f.endswith((".csv", ".grdecl", ".tsv")) and digest(out / f) == h
        ]
        # Individual attribute arrays are still tested even when a grid cannot be compared.
        with (
            np.load(ref / "properties.npz", allow_pickle=False) as a,
            np.load(out / "properties.npz", allow_pickle=False) as b,
        ):
            info["identical_arrays"] = {
                k: np.array_equal(a[k], b[k], equal_nan=True)
                for k in ("actnum", "poro", "lith")
            }
    if any(
        digest(ref / key) != original for key, original in run["hashes"].items()
    ) or info["source_head_sha256"] != digest(opts.master):
        raise ValueError("Source changed during audit")
    return info


def main():
    parser = argparse.ArgumentParser()
    for key in ("source", "master", "reference", "scratch", "output"):
        parser.add_argument("--" + key, type=Path, required=True)
    parser.add_argument("--well", required=True)
    parser.add_argument("--delta", type=float, nargs=2, required=True)
    opts = parser.parse_args()
    opts.well = opts.well.upper()
    if not np.all(np.isfinite(opts.delta)) or abs(max(opts.delta, key=abs)) > 10000:
        raise ValueError("Invalid test adjustment")
    if opts.output.exists() or any(
        p.resolve().is_relative_to(base.resolve())
        for p in [opts.scratch, opts.output]
        for base in [opts.source, opts.reference]
    ):
        raise ValueError("Select fresh paths outside the study and source")
    report = {}
    for label, delta in [("shift", opts.delta), ("remove", None)]:
        result = trial(opts, delta)
        diff = result["comparison"]["comparison"]
        print(
            label,
            result["trial_qc"]["active_cells"],
            result["identical_arrays"],
            "changed",
            diff["lith_changed"] if diff else "different geometry",
        )
        report[label] = result
    with opts.output.open("x", encoding="utf-8") as f:
        json.dump(report, f, ensure_ascii=False, allow_nan=False, indent=2)


if __name__ == "__main__":
    main()
