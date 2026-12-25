"""Audit Ocean ProjectResults vectors against an independent ECLIPSE summary.

Only explicitly supplied local snapshots. Never opens Petrel, follows a
restart ancestor, invokes a solver or sends data to the network.
"""
import argparse
from collections import Counter
from datetime import datetime
import json
from pathlib import Path

import numpy as np

import ljh_result_audit as ecl

# The map uses the stable Ocean identifier, not the localized display name.
PREFIXED = {
    "BOTTOM_HOLE_PRESSURE": "BHP",
    "BOTTOM_HOLE_PRESSURE_TARGET_LIMIT": "BHPT",
    "TUBING_HEAD_PRESSURE": "THP",
    "WELL_STATE": "STAT",
    "UPTIME_FRACTION": "EFF",
    "PRODUCTIVITY_INDEX": "PI",
    "WATER_GAS_RATIO": "WGR",
    "OIL_GAS_RATIO": "OGR",
    "GAS_OIL_RATIO": "GOR",
    "WATER_CUT": "WCT",
    "IN_PLACE_GAS": "GIP",
    "IN_PLACE_OIL": "OIP",
    "IN_PLACE_WATER": "WIP",
    "IN_PLACE_FREE_GAS": "GIPG",
    "IN_PLACE_SOLUTION_GAS": "GIPL",
    "IN_PLACE_LIQUID_OIL": "OIPL",
    "IN_PLACE_VAPOUR_OIL": "OIPG",
    "PRESSURE_GAS_DATUM": "PPG",
    "PRESSURE_OIL_DATUM": "PPO",
    "PRESSURE_WATER_DATUM": "PPW",
    "PRESSURE_4_POINT": "BP4",
    "PRESSURE_5_POINT": "BP5",
    "PRESSURE_9_POINT": "BP9",
    "PRODUCTION_RATE_ENERGY": "EPR",
    "INJECTION_RATE_WET_GAS": "WGIR",
    "PRODUCTION_RATE_WET_GAS": "WGPR",
    "RES_VOLUME_PRODUCTION_CUML": "VPT",
    "RES_VOLUME_PRODUCTION_RATE": "VPR",
    "RES_VOLUME_INJECTION_CUML": "VIT",
    "RES_VOLUME_INJECTION_RATE": "VIR",
}
for phase in ("GAS", "OIL", "WATER"):
    for flow in ("PRODUCTION", "INJECTION"):
        for shape, letter in (("RATE", "R"), ("CUML", "T")):
            PREFIXED[f"{flow}_{shape}_{phase}"] = phase[0] + flow[0] + letter

GLOBAL = {
    "TIMESTEP_LENGTH": "TIMESTEP",
    "CPU_TIME": "TCPUTS",
    "CPU_TIME_CUML": "TCPU",
    "CPU_TIME_PER_SIMULATION_TIME": "TCPUDAY",
    "ELAPSED_TIME": "ELAPSED",
    "FRACTION_IMPLICIT_CELLS_AIM": "NAIMFRAC",
    "CUML_AVERAGE_NEWTON_FLASH": "NEWTFL",
    "NUMBER_NEWTON_ITERATIONS": "NEWTON",
    # 2022.2 ecl_rm/summary_Simulator_performance_keywords.html:
    # M=per timestep, N=average per Newton iteration for these two pairs.
    "NUMBER_LINEAR_ITERATIONS": "MLINEARS",
    "NUMBER_LINEAR_ITERATIONS_PER_NEWTON": "NLINEARS",
    "NUMBER_LINEAR_ITERATIONS_CUML": "MSUMLINS",
    "TOTAL_NUMBER_NEWTON_ITERATIONS": "MSUMNEWT",
    "NUMBER_CALLS_FALLBACK_ROUTINES_FLASH": "NBAKFL",
    "TOTAL_NUMBER_TWO_PHASE_FLASH_CALCULATIONS_PERFORMED": "NNUMFL",
    "TOTAL_NUMBER_STABILITY_TEST_CALCULATIONS_PERFORMED": "NNUMST",
    "MINIMUM_NUMBER_LINEAR_ITERATIONS_PER_NEWTON": "NLINSMIN",
    "MAX_NUMBER_LINEAR_ITERATIONS_PER_NEWTON": "NLINSMAX",
    "NUMBER_PRESSURE_ITERATIONS_PER_LINEAR": "NCPRLINS",
    "NUMBER_PRESSURE_ITERATIONS": "MLINEARP",
    "NUMBER_PRESSURE_ITERATIONS_PER_NEWTON": "NLINEARP",
    "NUMBER_PRESSURE_ITERATIONS_SINCE_START": "MSUMLINP",
    "MAX_CHANGE_PRESSURE": "MAXDPR",
    "MAX_CHANGE_SATURATION_GAS": "MAXDSG",
    "MAX_CHANGE_SATURATION_OIL": "MAXDSO",
    "MAX_CHANGE_SATURATION_WATER": "MAXDSW",
    "NUMBER_COMMENTS_CUML": "MSUMCOMM",
    "NUMBER_MESSAGES_CUML": "MSUMMESS",
    "NUMBER_WARNINGS_CUML": "MSUMWARN",
    "NUMBER_PROBLEMS_CUML": "MSUMPROB",
    "NUMBER_ERRORS_CUML": "MSUMERR",
    "NUMBER_BUGS_CUML": "MSUMBUG",
}


def keyword(metric, category):
    if metric in GLOBAL:
        if category != "FIELD":
            raise ValueError("invalid field category")
        return GLOBAL[metric]
    field = category == "FIELD"
    suffix = "H" if metric.startswith("HISTORIC_") else ""
    base = metric.removeprefix("HISTORIC_")
    name = PREFIXED[base] if base != "PRESSURE" else ("PR" if field else "BP")
    return ("F" if field else "W") + name + suffix


def check_summary(stem: Path, export: Path):
    files = ecl.collect(stem)
    meta, epoch, _, _ = ecl.header(files)
    if meta["unit_header"][:2] != [1, 300] or meta["time_unit"] != "DAYS":
        raise ValueError("This verification profile expects METRIC E300 DAYS")
    spec = {
        key: ecl.strings(r.read_array())
        for key, r in ecl.records(files[".SMSPEC"])
        if key in ("KEYWORDS", "WGNAMES", "UNITS")
    }
    rows = [
        entry.read_array()
        for _, path in ecl.parts(files, ".S")
        for key, entry in ecl.records(path)
        if key == "PARAMS"
    ]
    matrix = np.array(rows, dtype=np.float64)
    if matrix.ndim != 2 or matrix.shape[1] != len(spec["KEYWORDS"]):
        raise ValueError("missing or mismatched .S reports")
    times = matrix[:, spec["KEYWORDS"].index("TIME")] * 86400
    if np.any(np.diff(times) < 0):
        raise ValueError("out-of-order times")
    body = json.loads(export.read_text("utf-8-sig"))
    if body["case"] != stem.name:
        raise ValueError("wrong case")
    entries, existing, dates = [], set(), {}
    for item in body["curves"]:
        if item["case"] != stem.name:
            raise ValueError("changed case")
        category = item["category"].removeprefix("WELL:")
        name = keyword(item["metric"], category)
        choices = [
            i
            for i, k in enumerate(spec["KEYWORDS"])
            if name == k and (category == "FIELD" or spec["WGNAMES"][i] == category)
        ]
        if len(choices) != 1 or choices[0] in existing:
            raise ValueError(f"nonunique {name} {category}")
        index = choices[0]
        existing.add(index)
        source = matrix[:, index]
        if category not in dates:
            dates[category] = item["dates"]
        if item["dates"] != dates[category]:
            raise ValueError("inconsistent date axis")
        raw = np.array(item["raw"], dtype=np.float64)
        if len(raw) != len(source) or not np.all(np.isfinite(raw)):
            raise ValueError("invalid Ocean samples")
        units = item["units"]
        offset = units["to_simulation_at_raw_0"]
        factor = units["to_simulation_at_raw_1"] - offset
        if not np.isfinite(offset + factor) or factor == 0:
            raise ValueError("invalid unit conversion")
        converted = raw * factor + offset
        # E300 writes NAIMFRAC in *percentage points* with a blank file
        # unit. The Ocean metadata describes the abstract conversion from
        # fraction to percent. Compare both paths and surface disagreement.
        direct_percent = name == "NAIMFRAC"
        values = raw if direct_percent else converted
        difference = np.abs(values - source)
        # Compare with the precision of PARAMS (REAL). A match does not
        # certify physical units or validate an engineering model.
        match = np.isclose(values, source, rtol=2e-7, atol=1e-8)
        entries.append(
            dict(
                category=category,
                ocean=item["metric"],
                name=name,
                index=index,
                unit=spec["UNITS"][index],
                invariant=units["invariant"],
                simulation=units["simulation"],
                factor=factor,
                offset=offset,
                count=len(raw),
                failed=int((~match).sum()),
                max_abs=float(np.max(difference)),
                last_source=float(source[-1]),
                last_raw=float(raw[-1]),
                last_converted=float(converted[-1]),
                direct_percent=direct_percent,
                converter_differences=int(
                    (~np.isclose(converted, source, rtol=2e-7, atol=1e-8)).sum()
                ),
            )
        )
    axes = {}
    for category, stamps in dates.items():
        actual = np.array(
            [(datetime.fromisoformat(t) - epoch).total_seconds() for t in stamps]
        )
        if len(actual) != len(times):
            raise ValueError("inconsistent timestamps")
        delta = np.abs(actual - times)
        axes[category] = dict(
            count=len(times),
            max_seconds=float(np.max(delta)),
            outside_one_ms=int(np.sum(delta > 0.001)),
            first=stamps[0],
            last=stamps[-1],
        )
    return dict(
        case=stem.name,
        counts=Counter(e["category"] for e in entries),
        compared=sum(e["count"] for e in entries),
        failed=sum(e["failed"] for e in entries),
        skipped=body.get("skipped"),
        axes=axes,
        tolerance="rtol 2e-7, atol 1e-8; comparison of readback, no solver acceptance claim",
        rows=entries,
        evidence_sha256=ecl.file_hash(export),
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case_stem", type=Path)
    parser.add_argument("curves", type=Path)
    args = parser.parse_args()
    print(json.dumps(check_summary(args.case_stem, args.curves), indent=2, allow_nan=False))
