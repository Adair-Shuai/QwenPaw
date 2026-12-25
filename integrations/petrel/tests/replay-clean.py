"""Reproduce a complete local workflow in an empty folder, without a host.

Usage requires the original source, a saved workflow document and a known
reference. Only the exact nine static-model operations are allowed. A full
replay ignores the optional starting run IDs and uses no prior checkpoint.
"""

import argparse
import json
import math
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT))
from plugins.bundle.petrel.geomodel import STAGES, digest, run_stage

EXPORTS = (
    "model.grdecl",
    "properties.csv",
    "ties.csv",
    "ocean.tsv",
    "ocean_wells.tsv",
    "ocean_grid.tsv",
)


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def check_archive(path):
    # No code is loaded from the archive. Use the identical UTF-8/LF
    # conversion as build_extension.build, then check every module byte.
    source = ROOT / "plugins" / "bundle" / "petrel"
    with ZipFile(path) as archive:
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Duplicate archive member")
        for file in (source / "geomodel").glob("*.py"):
            key = file.relative_to(source).as_posix()
            if archive.read(key) != file.read_text("utf-8-sig").encode("utf-8"):
                raise ValueError("Different engine file " + key)
        return json.loads(archive.read("plugin.json"))["version"]


def compare_stages(out, reference, prior):
    """Compare hashes first. Document any differing metadata separately."""
    keys = (
        {s + ".json" for s in STAGES} | {s + ".npz" for s in STAGES[:7]} | set(EXPORTS)
    )
    if set(prior["hashes"]) != keys or {p.name for p in out.iterdir()} != keys:
        raise ValueError("Unexpected stage inventory")
    hashes = {}
    changes = {}
    for key in sorted(keys):
        expected = prior["hashes"][key]
        if digest(reference / key) != expected:
            raise ValueError("Reference changed: " + key)
        hashes[key] = digest(out / key)
        if hashes[key] == expected:
            continue
        if key not in ("qc.json", "export.json"):
            raise ValueError("Intermediate data differ: " + key)
        before, after = read(reference / key), read(out / key)
        changed = {
            k: {"archive": before.get(k), "current": after.get(k)}
            for k in sorted(before.keys() | after.keys())
            if before.get(k) != after.get(k)
        }
        if key == "export.json":
            if (
                set(changed) != {"parent"}
                or before["parent"] != prior["hashes"]["qc.json"]
                or after["parent"] != digest(out / "qc.json")
            ):
                raise ValueError("Export contract changed")
        elif not set(changed) <= {"assumptions", "pore_volume_m3", "intervals"}:
            raise ValueError("Unexpected QC difference: " + str(sorted(changed)))
        if key == "qc.json":
            if "intervals" in changed:

                def without_volume(rows):
                    return [
                        {k: v for k, v in record.items() if k != "pore_volume_m3"}
                        for record in rows
                    ]

                if without_volume(before["intervals"]) != without_volume(
                    after["intervals"]
                ):
                    raise ValueError("QC interval grid or values changed")
            for a, b in [
                (before, after),
                *zip(before.get("intervals", []), after.get("intervals", [])),
            ]:
                if a.get("pore_volume_m3") != b.get("pore_volume_m3"):
                    x, y = a["pore_volume_m3"], b["pore_volume_m3"]
                    if (
                        not math.isfinite(x)
                        or not math.isfinite(y)
                        or abs(x - y) > 4 * max(math.ulp(x), math.ulp(y))
                    ):
                        raise ValueError(
                            "Pore volume differs by more than four double-precision increments"
                        )
        changes[key] = changed
    return {
        "hashes": hashes,
        "reference_differences": changes,
        "exact_reference_count": len(keys) - len(changes),
    }


def reproduce(
    source, document, reference, scratch, package, *, audit_all=False, compare=False
):
    doc = read(document)
    prior = read(reference / "run.json")
    steps = doc["steps"]
    if [step["op"] for step in steps] != ["geology." + s for s in STAGES]:
        raise ValueError("Provide exactly one complete nine-stage model")
    if any(step["params"].get("dataset") != prior["dataset"] for step in steps):
        raise ValueError("Workflow and reference data IDs differ")
    if prior["stage"] != "export":
        raise ValueError("An exported reference is required")
    if scratch.is_relative_to(source) or scratch.is_relative_to(reference):
        raise ValueError("Scratch and input must be separate")
    version = check_archive(package)
    mapping = read(reference / "wells.json").get("horizons", [])
    with tempfile.TemporaryDirectory(dir=scratch, prefix="model-replay-") as name:
        out = Path(name)
        for stage, step in zip(STAGES, steps):
            params = dict(step["params"])
            params.pop("dataset")
            params.pop("checkpoint", None)
            result = run_stage(stage, source, out, params, horizons=mapping)
            if result["params"] != prior["params"][stage]:
                raise ValueError("Parameters differ at " + stage)
            if stage == "qc" and (not result["passed"] or result["inverted_cells"]):
                raise ValueError("Replay failed quality control")
        receipts = {}
        for key in EXPORTS:
            value = digest(out / key)
            if value != prior["hashes"][key] or digest(reference / key) != value:
                raise ValueError("Different reference or output " + key)
            receipts[key] = value
        extra = {}
        if compare:
            extra["stage_audit"] = compare_stages(out, reference, prior)
        if audit_all:
            keys = (
                {s + ".json" for s in STAGES}
                | {s + ".npz" for s in STAGES[:7]}
                | set(EXPORTS)
            )
            if set(prior["hashes"]) != keys:
                raise ValueError("Unexpected reference inventory")
            matched = {}
            for key in sorted(keys):
                value = digest(out / key)
                if value != prior["hashes"][key] or digest(reference / key) != value:
                    raise ValueError("Intermediate mismatch " + key)
                matched[key] = value
            extra["matched_files"] = matched
        return {
            **extra,
            "name": doc["name"],
            "version": version,
            "zip_sha256": digest(package),
            "document_sha256": digest(document),
            "reference_sha256": digest(reference / "run.json"),
            "reference_id": prior["run_id"],
            "stages": list(STAGES),
            "checkpoints_reused": 0,
            "matched_exports": receipts,
            "active_cells": read(out / "qc.json")["active_cells"],
            "inverted_cells": 0,
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for field in ("source", "document", "reference", "scratch", "package", "output"):
        parser.add_argument("--" + field, type=Path, required=True)
    parser.add_argument(
        "--audit-all",
        action="store_true",
        help="Require identical SHA-256 of all 22 stage and exchange files",
    )
    parser.add_argument(
        "--pair-report",
        type=Path,
        help="Run twice, require byte-identical new results and report differences from historical metadata separately",
    )
    args = parser.parse_args()
    destination = args.output.resolve()
    if destination.exists() or any(
        destination.is_relative_to(p.resolve()) for p in (args.source, args.reference)
    ):
        raise ValueError("Choose a new report outside the original and reference")
    inputs = [args.source, args.document, args.reference, args.scratch, args.package]
    options = {"audit_all": args.audit_all, "compare": bool(args.pair_report)}
    paths = [p.resolve(strict=True) for p in inputs]
    checked = reproduce(*paths, **options)
    if args.pair_report:
        pair = args.pair_report.resolve()
        if (
            pair == destination
            or pair.exists()
            or any(pair.is_relative_to(p) for p in (paths[0], paths[2]))
        ):
            raise ValueError("Choose another new output for the repeatability report")
        second = reproduce(*paths, **options)
        if checked != second:
            raise ValueError(
                "The two independent clean replays produced different files"
            )
        detail = checked.pop("stage_audit")
        repeated = second.pop("stage_audit")
        evidence = dict(
            detail,
            repeat_hashes=repeated["hashes"],
            checkpoints_reused=0,
            reference_id=checked["reference_id"],
            version=checked["version"],
            zip_sha256=checked["zip_sha256"],
            document_sha256=checked["document_sha256"],
        )
        with pair.open("x", encoding="utf-8") as file:
            json.dump(evidence, file, ensure_ascii=False, allow_nan=False, indent=2)
        print(
            "Clean repeat 22/22, archived reference",
            detail["exact_reference_count"],
            "of 22",
            flush=True,
        )
    with destination.open("x", encoding="utf-8") as report:
        json.dump(checked, report, ensure_ascii=False, allow_nan=False, indent=2)
    print(checked["name"], checked["active_cells"], "9 stages, 6 exact exports")
