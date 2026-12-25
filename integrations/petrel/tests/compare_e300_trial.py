"""Read two CLOSED ECLIPSE 300 output families on the local machine.

Use absolute case stems on independent copies. The only output is JSON stdout.
No restart links, model input files or Petrel processes are followed. Requires
numpy, resfo and resdata from the test environment. See ljh_result_audit.py.
"""

import argparse
from collections import Counter
from datetime import timedelta
import hashlib
import json
from pathlib import Path

import numpy as np

import ljh_result_audit as audit
from ljh_result_audit import check


def series_matrix(files):
    metadata, start, _, _ = audit.header(files)
    check(
        metadata["unit_header"][:2] == [1, 300]
        and metadata["time_unit"] == "DAYS"
        and not metadata["nonzero_start_clock"],
        "This fixture checks only METRIC ECLIPSE 300, DAYS and midnight STARTDAT",
    )
    columns = {k: r.read_array() for k, r in audit.records(files[".SMSPEC"])}
    names = audit.strings(columns.get("NAMES", columns.get("WGNAMES")))
    keys = audit.strings(columns["KEYWORDS"])
    units = audit.strings(columns["UNITS"])
    numbers = columns["NUMS"]
    check(len(keys) == len(numbers), "NUMS length does not match keys")
    parts = audit.parts(files, ".S")
    if parts:
        check(
            all(j[0] == i[0] + 1 for i, j in zip(parts, parts[1:])),
            "gap in split summaries",
        )
    else:
        parts = [(None, files[".UNSMRY"])]
    entries = []
    for _, p in parts:
        before = len(entries)
        for k, r in audit.records(p):
            if k == "PARAMS":
                values = r.read_array()
                check(len(values) == len(keys), "PARAMS width changed")
                entries.append(values)
        check(len(entries) > before, "empty summary group")
    matrix = np.array(entries, dtype="<f8")
    check(np.isfinite(matrix).all(), "one or more raw values are non-finite")
    unavailable = []
    ids = {}
    for i, (key, group, number, unit) in enumerate(
        zip(keys, names, numbers, units)
    ):
        if key.startswith(("W", "G")):
            if group in ("", ":+:+:+:+"):
                unavailable.append(i)
                continue
            # Internal ordinals can move when a future well is omitted.
            meaning = group
        elif key.startswith("R"):
            meaning = str(int(number))
        else:
            meaning = ""
        identity = (key, meaning, unit)
        check(identity not in ids, "ambiguous summary vector " + key)
        ids[identity] = i
    check(keys.count("TIME") == 1, "ambiguous TIME")
    elapsed = matrix[:, keys.index("TIME")]
    check(np.all(np.diff(elapsed) > 0), "duplicate or decreasing TIME")
    return dict(
        metadata=metadata,
        start=start,
        matrix=matrix,
        ids=ids,
        elapsed=elapsed,
        reports=len(parts),
        unused=unavailable,
        times=keys.index("TIME"),
    )


def manifest(source):
    matrix = source["matrix"]
    columns = sorted(source["ids"].values())
    return dict(
        rows=int(matrix.shape[0]),
        cols=int(matrix.shape[1]),
        reports=source["reports"],
        sha256=hashlib.sha256(
            np.ascontiguousarray(matrix.T).tobytes()
        ).hexdigest(),
        unallocated=source["unused"],
        valid_digest=hashlib.sha256(
            np.ascontiguousarray(matrix.T[columns]).tobytes()
        ).hexdigest(),
    )


def summarize(a, b):
    result = audit.compare(a, b)
    check(not result["unpaired"], "invalid sample")
    delta = np.subtract(b, a, dtype=np.float64)
    result.update(
        different=int(np.count_nonzero(delta)),
        rms=float(np.sqrt(np.mean(delta * delta))),
        abs_mean=float(np.abs(delta).mean()),
        mean=float(np.mean(delta)),
    )
    return result


def identity_name(key):
    return key[0] + (":" + key[1] if key[1] else "")


def group(key):
    return {"W": "well", "G": "group", "F": "field", "R": "region"}.get(
        key[0], "calendar" if key in ("TIME", "YEARS") else "solver"
    )


def columns_at_common_times(ref, trial):
    check(ref["start"] == trial["start"], "different summary start dates")
    t = trial["elapsed"]
    t0 = ref["elapsed"]
    check(t[-1] in t0, "trial end is not a source sample")
    times, l, r = np.intersect1d(
        t0, t, assume_unique=True, return_indices=True
    )
    source_keys, trial_keys = set(ref["ids"]), set(trial["ids"])
    common = source_keys & trial_keys
    blocks = {}
    bad = []
    vectors = {}
    for key in sorted(common):
        a = ref["matrix"][l, ref["ids"][key]]
        b = trial["matrix"][r, trial["ids"][key]]
        data = summarize(a, b)
        name = identity_name(key)
        pos = int(np.argmax(np.abs(a - b)))
        data.update(
            unit=key[2],
            last_original=float(a[-1]),
            last_new=float(b[-1]),
            last_delta=float(b[-1] - a[-1]),
            peak_day=float(times[pos]),
            peak_original=float(a[pos]),
            peak_new=float(b[pos]),
        )
        check(name not in vectors, "multiple units for one vector")
        vectors[name] = data
        stats = blocks.setdefault(group(key[0]), Counter())
        stats["vectors"] += 1
        for n in ("paired", "outside", "different"):
            stats[n] += data[n]
        if data["outside"]:
            bad.append(name)
    series = {n for n in vectors if n.startswith("W")}
    only = sorted(source_keys - trial_keys)
    return dict(
        source_samples_in_window=int(np.count_nonzero(t0 <= t[-1])),
        trial_samples=len(t),
        pairs=len(times),
        elapsed_days=times.tolist(),
        trial_end=(ref["start"] + timedelta(days=float(t[-1]))).isoformat(),
        trial_wells=sorted({k.split(":", 1)[1] for k in series}),
        absent_wells=sorted({k[1] for k in only if k[0].startswith("W")}),
        source_only=len(only),
        trial_only=sorted(identity_name(k) for k in trial_keys - source_keys),
        omitted_trial_columns=len(trial["unused"]),
        groups=blocks,
        outside_vectors=bad,
        results=vectors,
    )


def subset(path, fields):
    result = {}
    for name, r in audit.records(path):
        if name in fields:
            check(
                name not in result,
                "multiple " + name + " fields in " + path.suffix,
            )
            result[name] = r.read_array()
    check(
        set(result) == set(fields), "missing required array in " + path.suffix
    )
    return result


def static(files):
    rec = subset(
        files[".INIT"],
        (
            "INTEHEAD",
            "PORV",
            "FIPNUM",
            "SATNUM",
            "DEPTH",
            "PERMX",
            "PERMY",
            "PERMZ",
            "PORO",
        ),
    )
    header = rec.pop("INTEHEAD")
    check(header[2] == 1 and header[94] == 300, "incompatible INIT")
    dims = tuple(int(i) for i in header[8:11])
    cells = rec["PORV"] > 0
    check(
        cells.size == int(np.prod(dims)) and cells.sum() == header[11],
        "PORV/active mask mismatch",
    )
    if ".EGRID" in files:
        grid = subset(files[".EGRID"], ("ACTNUM", "GRIDHEAD"))
        check(
            tuple(grid["GRIDHEAD"][1:4]) == dims
            and np.array_equal(grid["ACTNUM"], cells),
            "EGRID order mismatch",
        )
    pos = np.flatnonzero(cells)
    rec["PORV"] = rec["PORV"][pos]
    for v in rec.values():
        check(
            len(v) == len(pos) and np.isfinite(v).all(),
            "invalid static values",
        )
    return dims, pos, rec


def frame_index(files, end):
    frames = {}
    check(
        ".UNRST" not in files,
        "This audit requires split X files for field matching",
    )
    for n, path in audit.parts(files, ".X"):
        elapsed = None
        for k, r in audit.records(path):
            if k == "DOUBHEAD":
                elapsed = float(r.read_array()[0])
                break
        check(
            elapsed is not None and np.isfinite(elapsed), "missing frame day"
        )
        if elapsed > end:
            continue
        check(elapsed not in frames, "duplicate report time")
        frames[elapsed] = (n, path)
    return frames


def grid_results(ref, trial, end):
    dims, active, properties = static(ref)
    other, trial_active, trial_properties = static(trial)
    check(
        dims == other and np.array_equal(active, trial_active),
        "different active-cell order",
    )
    same = {
        k: bool(np.array_equal(value, trial_properties[k]))
        for k, value in properties.items()
    }
    check(
        all(same.values()), "model properties differ; verify inputs separately"
    )
    x = frame_index(ref, end)
    y = frame_index(trial, end)
    ni, nj, _ = dims
    volume = properties["PORV"].astype(np.float64)
    total = volume.sum()
    frames = []
    for day in sorted(x.keys() & y.keys()):
        tests = {}
        names = ("PRESSURE", "SGAS", "SOIL", "SWAT")
        source = subset(x[day][1], names + ("INTEHEAD",))
        new = subset(y[day][1], names + ("INTEHEAD",))
        residuals = []
        for values in (source, new):
            header = values.pop("INTEHEAD")
            check(
                tuple(header[8:11]) == dims
                and header[11] == len(active)
                and header[2] == 1,
                "inconsistent restart geometry",
            )
            check(
                all(
                    v.size == len(active) and np.isfinite(v).all()
                    for v in values.values()
                ),
                "bad restart vector",
            )
            residuals.append(
                float(
                    np.abs(
                        sum(values[p].astype("d") for p in names[1:]) - 1
                    ).max()
                )
            )
        for prop in names:
            a = source[prop]
            b = new[prop]
            result = summarize(a, b)
            diff = np.abs(np.subtract(b, a, dtype=np.float64))
            thresholds = {}
            for limit in (1e-3, 1e-2, 0.05, 0.1):
                mask = diff > limit
                thresholds[str(limit)] = dict(
                    cells=int(mask.sum()),
                    fraction_of_pv=float(volume[mask].sum() / total),
                )
            m = int(diff.argmax())
            idx = int(active[m])
            peak = None
            if diff[m] > 0:
                peak = dict(
                    ijk=[
                        idx % ni + 1,
                        idx // ni % nj + 1,
                        idx // (ni * nj) + 1,
                    ],
                    original=float(a[m]),
                    actual=float(b[m]),
                    properties={k: float(v[m]) for k, v in properties.items()},
                )
            result.update(
                pv_weighted_mae=float(np.average(diff, weights=volume)),
                peak=peak,
                thresholds=thresholds,
                unit="bar (abs)" if prop == "PRESSURE" else "fraction",
            )
            tests[prop] = result
        frames.append(
            dict(
                day=day,
                source=x[day][0],
                trial=y[day][0],
                stats=tests,
                max_saturation_closure_residual=residuals,
            )
        )
    return dict(
        dimensions=dims,
        active=len(active),
        pv_sum=float(total),
        static_equal=same,
        reference_without_pair=sorted(x.keys() - y.keys()),
        trial_without_pair=sorted(y.keys() - x.keys()),
        frames=frames,
    )


def analyze(reference, trial):
    source = audit.collect(reference)
    actual = audit.collect(trial)

    def stamps():
        result = {}
        for stem in (reference, trial):
            for file in audit.collect(stem).values():
                st = file.stat()
                result[file] = (st.st_size, st.st_mtime_ns)
        return result

    initial = stamps()
    a = series_matrix(source)
    b = series_matrix(actual)
    result = dict(
        reference=reference.name,
        trial=trial.name,
        tolerance="abs(delta) <= 1e-6 + 5e-6 * max(abs(reference), abs(trial)). Diagnostic only.",
        reference_manifest=manifest(a),
        trial_manifest=manifest(b),
        curves=columns_at_common_times(a, b),
        grid=grid_results(source, actual, float(b["elapsed"][-1])),
    )
    check(stamps() == initial, "files changed during comparison")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "reference", type=Path, nargs="+", help="Absolute copied case stem(s)"
    )
    parser.add_argument(
        "--trial", type=Path, help="Absolute closed rerun stem"
    )
    options = parser.parse_args()
    if options.trial:
        if len(options.reference) != 1:
            parser.error("Choose one reference with --trial")
        payload = analyze(options.reference[0], options.trial)
    else:
        payload = {
            stem.name: manifest(series_matrix(audit.collect(stem)))
            for stem in options.reference
        }
    print(json.dumps(payload, indent=2, allow_nan=False))
