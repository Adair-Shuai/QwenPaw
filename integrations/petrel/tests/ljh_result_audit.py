"""Read-only audit of one isolated ECL-compatible result family.

Use a copied case directory. The stem is mandatory. All predecessor names
are treated as metadata; the reader must never follow restart paths.
The CLI writes one JSON document to stdout and never changes case files.
"""

import argparse
import hashlib
import json
import math
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from pathlib import Path

import numpy as np
import resdata
import resfo
from resdata.resfile import ResdataFile
from resdata.summary import Summary


def check(ok, message):
    if not ok:
        raise ValueError(message)


def file_hash(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def array_hash(values):
    return hashlib.sha256(
        np.ascontiguousarray(values, dtype="<f8").tobytes()
    ).hexdigest()


def collect(stem):
    """An exact basename is critical when CASE and CASE_RESTART coexist."""
    stem = Path(stem)
    check(
        stem.is_absolute()
        and ".." not in stem.parts
        and not str(stem).startswith("\\\\"),
        "local absolute case stem required",
    )
    check(re.fullmatch(r"[A-Za-z0-9_-]+", stem.name), "unsafe case stem")
    for path in reversed(stem.parents):
        check(
            not path.is_symlink()
            and not getattr(path.lstat(), "st_file_attributes", 0) & 0x400,
            "linked case directory",
        )
    files = {}
    for path in stem.parent.iterdir():
        if path.stem != stem.name or not re.fullmatch(
            r"\.(?:SMSPEC|UNSMRY|UNRST|INIT|EGRID|[SX]\d{4,6})", path.suffix
        ):
            continue
        check(
            path.is_file()
            and not path.is_symlink()
            and not getattr(path.lstat(), "st_file_attributes", 0) & 0x441400,
            "unavailable or linked case file",
        )
        check(path.stat().st_size > 0, f"empty {path.suffix}")
        files[path.suffix] = path
    check(".SMSPEC" in files, "SMSPEC missing")
    for kind, unified in ((".S", ".UNSMRY"), (".X", ".UNRST")):
        split = parts(files, kind)
        check(not (split and unified in files), "ambiguous split and unified files")
        check(
            len({number for number, _ in split}) == len(split),
            "duplicate report suffix",
        )
    return files


def parts(files, kind):
    return sorted(
        (int(ext[2:]), path)
        for ext, path in files.items()
        if ext.startswith(kind) and ext[2:].isdigit()
    )


def records(path):
    """Decode raw records without the high-level loader or date conversions."""
    with path.open("rb") as stream:
        for entry in resfo.lazy_read(stream, fileformat=resfo.Format.UNFORMATTED):
            check(0 <= entry.read_length() <= 100_000_000, "invalid ECL array length")
            yield entry.read_keyword().strip(), entry


def strings(values):
    return [value.decode("ascii").strip(" \x00") for value in values]


def header(files):
    spec = {}
    for key, entry in records(files[".SMSPEC"]):
        check(key not in spec, f"duplicate {key} in SMSPEC")
        spec[key] = entry.read_array()
    keys = strings(spec["KEYWORDS"])
    units = strings(spec["UNITS"])
    names = strings(spec.get("NAMES", spec.get("WGNAMES", [])))
    count = len(keys)
    check(
        count == len(names) == len(units) == int(spec["DIMENS"][0]),
        "inconsistent vector count",
    )
    stamp = [int(v) for v in spec["STARTDAT"]]
    start = datetime(stamp[2], stamp[1], stamp[0])
    restart = "".join(strings(spec.get("RESTART", [])))
    labels = {}
    for index, (key, name) in enumerate(zip(keys, names)):
        if key == "TIME" or key.startswith("F"):
            label = key
        elif key.startswith(("W", "G")) and name not in ("", ":+:+:+:+"):
            label = key + ":" + name
        else:
            continue
        check(label not in labels, f"ambiguous summary column {key}")
        labels[label] = index
    check("TIME" in labels, "no TIME vector")
    clock = units[labels["TIME"]].upper()
    check(clock in ("DAYS", "HOURS"), "unrecognized elapsed time unit")
    meta = {
        "dimensions": [int(x) for x in spec["DIMENS"]],
        "startdat": stamp,
        "nonzero_start_clock": any(stamp[3:]),
        "restart_declared": bool(restart),
        "restart_basename": re.split(r"[/\\]", restart)[-1],
        "include_restart": False,
        "unit_header": [int(x) for x in spec.get("INTEHEAD", [])],
        "time_unit": clock,
        "columns": count,
        "well_names": len({k.split(":", 1)[1] for k in labels if k.startswith("W")}),
    }
    return meta, start, labels, {k: units[i] for k, i in labels.items()}


def overview(values):
    x = np.asarray(values, dtype=np.float64)
    finite = x[np.isfinite(x)]
    return {
        "count": x.size,
        "invalid": x.size - finite.size,
        "min": float(finite.min()) if finite.size else None,
        "mean": float(finite.mean()) if finite.size else None,
        "max": float(finite.max()) if finite.size else None,
    }


def compare(a, b, extra=0.0):
    a, b = np.asarray(a, np.float64), np.asarray(b, np.float64)
    check(a.shape == b.shape, "comparison shape mismatch")
    ok = np.isfinite(a) & np.isfinite(b)
    diff = np.abs(a - b)
    # Diagnostic tolerances for REAL storage, not simulator acceptance criteria.
    tol = 1e-6 + 5e-6 * np.maximum(abs(a), abs(b)) + extra
    return {
        "paired": int(ok.sum()),
        "unpaired": int((~ok).sum()),
        "outside": int(np.count_nonzero(ok & (diff > tol))),
        "max_abs": float(diff[ok].max()) if ok.any() else None,
    }


def matched_rate(rate_unit, total_unit):
    if not total_unit:
        return None
    for suffix, scale in (("/DAY", 1), ("/D", 1), ("/HR", 24), ("/HOUR", 24)):
        if rate_unit == total_unit + suffix:
            return scale
    return None


def balances(vectors, units, days, precision=np.float32):
    """Only like-for-like volumes. Never imply a complete inventory of wells."""
    aggregate = {}
    integration = defaultdict(list)
    elapsed_ulp = np.spacing(abs(days).astype(precision)).astype(np.float64)
    duration_error = (elapsed_ulp[1:] + elapsed_ulp[:-1]) * 0.5
    well_set = {k.split(":", 1)[1] for k in vectors if k.startswith("W")}
    for field, series in vectors.items():
        if re.fullmatch(r"F[OGLW][PI][TR]", field):
            children = [k for k in vectors if k.startswith("W" + field[1:] + ":")]
            row = {
                "well_vectors": len(children),
                "all_summary_wells": len(well_set),
                "unit": units[field],
            }
            if (
                children
                and units[field]
                and all(units[k] == units[field] for k in children)
            ):
                summed = np.sum(
                    [vectors[k] for k in children], axis=0, dtype=np.float64
                )
                row.update(compare(series, summed))
                row["end_gap"] = float(series[-1] - summed[-1])
                factors = ["WEFF:" + k.split(":", 1)[1] for k in children]
                if field.endswith("R") and all(k in vectors for k in factors):
                    weighted = np.sum(
                        [vectors[k] * vectors[f] for k, f in zip(children, factors)],
                        axis=0,
                        dtype=np.float64,
                    )
                    row["with_reported_weff"] = compare(series, weighted)
            else:
                row["skipped"] = "absent or incompatible reported well vectors"
            aggregate[field] = row
        if not re.fullmatch(r"[FW][OGLW][PI]R(:.+)?", field):
            continue
        total = field[:3] + "T" + field[4:]
        if total not in vectors:
            continue
        scale = matched_rate(units[field], units[total])
        if not scale:
            continue
        cumulative = vectors[total]
        change = np.diff(cumulative)
        # Both the successive cumulative values and the independently
        # stored elapsed times can each lose half their last bit.
        rounding = np.spacing(np.abs(cumulative).astype(precision)).astype(np.float64)
        margin = (rounding[1:] + rounding[:-1]) * 0.5
        rates = {field.split(":")[0]: series}
        if field.startswith("W"):
            key, name = field.split(":", 1)
            if "WEFF:" + name in vectors:
                rates[key + "*WEFF"] = series * vectors["WEFF:" + name]
        for name, rateseries in rates.items():
            speed = rateseries[1:] * scale
            right = speed * np.diff(days)
            test = compare(change, right, margin)
            test.update(
                change=float(cumulative[-1] - cumulative[0]),
                right_integral=math.fsum(right),
                negative_changes=int((change < 0).sum()),
                outside_with_time_quantization=compare(
                    change, right, margin + abs(speed) * duration_error
                )["outside"],
            )
            integration[name].append(test)
    tests = {}
    for key, rows in integration.items():
        if key.startswith("F"):
            tests[key] = rows[0]
        else:
            tests[key] = {
                "wells": len(rows),
                "wells_outside": sum(r["outside"] > 0 for r in rows),
                "intervals_outside": sum(r["outside"] for r in rows),
                "outside_with_time_quantization": sum(
                    r["outside_with_time_quantization"] for r in rows
                ),
                "paired_intervals": sum(r["paired"] for r in rows),
                "max_abs": max(
                    (r["max_abs"] for r in rows if r["max_abs"] is not None),
                    default=None,
                ),
            }
    return {"reported_well_sums": aggregate, "right_endpoint_after_first_sample": tests}


def cache_readback(stem, files, matrix, time, start):
    """Compare every cached vector to the matching zero-based SMSPEC column."""
    import h5py

    path = stem.with_suffix(".h5")
    check(
        path.is_file()
        and not path.is_symlink()
        and not getattr(path.lstat(), "st_file_attributes", 0) & 0x441400,
        "missing or linked HDF5 copy",
    )
    digest = file_hash(path)
    keys = next(
        strings(entry.read_array())
        for key, entry in records(files[".SMSPEC"])
        if key == "KEYWORDS"
    )

    def child(obj, key):
        check(
            isinstance(obj.get(key, getlink=True), h5py.HardLink),
            "unsupported nonlocal HDF5 link",
        )
        return obj[key]

    def read(obj, key):
        block = child(obj, key)
        check(
            not block.is_virtual
            and not block.external
            and block.compression in (None, "gzip", "lzf"),
            "unsupported HDF5 storage",
        )
        check(
            block.size <= max(len(time), 16) and block.nbytes < 16_777_216,
            "unexpected cache dimensions",
        )
        return block[()]

    with h5py.File(path, "r") as file:
        general = child(file, "general")
        label = read(general, "name").decode("ascii").rstrip("\x00 ")
        time_equal = np.array_equal(read(general, "time"), time)
        start_equal = np.array_equal(read(general, "start_date")[:3], start[:3])
        root = child(file, "summary_vectors")
        seen = set()
        wrong_keyword = wrong_value = points = 0
        for key in root:
            group = child(root, key)
            for index in group:
                i = int(index)
                check(
                    0 <= i < len(keys) and i not in seen, "invalid cache column number"
                )
                seen.add(i)
                x = read(child(group, index), "values")
                check(x.shape == matrix[i].shape, "cache sample count differs")
                wrong_keyword += int(key != keys[i])
                wrong_value += int(np.count_nonzero(x != matrix[i]))
                points += int(x.size)
    check(digest == file_hash(path), "cache changed while reading")
    return {
        "name": label,
        "name_matches": label == files[".SMSPEC"].name,
        "date_matches": bool(start_equal),
        "time_matches": bool(time_equal),
        "vectors_checked": len(seen),
        "missing_columns": len(keys) - len(seen),
        "points_checked": points,
        "keyword_errors": wrong_keyword,
        "value_errors": wrong_value,
        "cache_sha256": digest,
        "reader": h5py.__version__,
    }


def summary(stem, files, wells=(), cache=False):
    meta, origin, labels, units = header(files)
    entries = parts(files, ".S") or [(None, files[".UNSMRY"])]
    values = []
    reports = []
    ministeps = []
    empty = []
    for step, path in entries:
        previous = len(values)
        for key, entry in records(path):
            if key == "MINISTEP":
                ministeps.append(int(entry.read_array()[0]))
            if key == "PARAMS":
                row = entry.read_array()
                check(
                    row.size == meta["columns"],
                    f"PARAMS width differs at report {step}",
                )
                check(
                    (len(values) + 1) * meta["columns"] < 80_000_000,
                    "summary memory limit",
                )
                values.append(row)
                if step is not None:
                    reports.append(step)
        if len(values) == previous:
            empty.append(step)
    check(values, "empty summary")
    matrix = np.asarray(values, dtype=np.float64).T
    vectors = {k: matrix[i] for k, i in labels.items()}
    raw_time = vectors.pop("TIME")
    days = raw_time / (24 if meta["time_unit"] == "HOURS" else 1)
    check(np.isfinite(days).all(), "nonfinite TIME")
    dates = [origin + timedelta(days=float(day)) for day in days]
    meta.update(
        samples=len(days),
        first_day=float(days[0]),
        last_day=float(days[-1]),
        first_date=dates[0].isoformat(),
        first_dates=[d.isoformat() for d in dates[:3]],
        last_date=dates[-1].isoformat(),
        time_decreases=int((np.diff(days) < 0).sum()),
        time_duplicates=int((np.diff(days) == 0).sum()),
        ministeps=len(ministeps),
        ministep_reversals=int((np.diff(ministeps) < 0).sum()),
        reports_with_no_params=empty,
        split_report_range=[reports[0], reports[-1]] if reports else None,
        split_report_count=len(set(reports)),
        split_gaps=int((np.diff(reports) > 1).sum()),
    )
    # Never use the library default include_restart=True. The split-file
    # loader needs the exact case stem to preserve the report numbers.
    native = Summary(str(stem), include_restart=False, lazy_load=False)
    check(
        len(native) == len(days),
        f"native sample count {len(native)} differs from {len(days)} raw rows",
    )
    native_keys = set(native.keys())
    native_dates = native.dates
    readback = {
        "native_vectors": len(native_keys),
        "elapsed_max_days_error": float(np.abs(days - native.days).max()),
        "max_date_error_s": max(
            abs((a - b).total_seconds()) for a, b in zip(dates, native_dates)
        ),
        "report_numbers_equal": bool(np.array_equal(reports, native.report_step))
        if reports
        else None,
        "unmatched": dict(
            Counter(k.split(":")[0] for k in vectors if k not in native_keys)
        ),
        "unit_errors": 0,
        "value_errors": 0,
        "vectors_checked": 0,
        "points_checked": 0,
        "nonfinite": int((~np.isfinite(matrix)).sum()),
        "suspect_absolute_ge_1e19": int((np.abs(matrix) >= 1e19).sum()),
    }
    for key, a in vectors.items():
        if key not in native_keys:
            continue
        b = native.numpy_vector(key)
        readback["vectors_checked"] += 1
        readback["points_checked"] += len(b)
        readback["unit_errors"] += int(native.unit(key).strip() != units[key])
        readback["value_errors"] += int((a != b).sum())
    field = {}
    well = defaultdict(list)
    for key, x in vectors.items():
        check(np.isfinite(x).all(), f"missing values in {key.split(':')[0]}")
        if key.startswith("F"):
            field[key] = dict(
                overview(x),
                first=float(x[0]),
                last=float(x[-1]),
                unit=units[key],
                sha256=array_hash(x),
            )
        elif key.startswith("W"):
            well[key.split(":")[0]].append(key)
    statistics = {}
    for key, group in well.items():
        x = np.asarray([vectors[k] for k in group])
        statistics[key] = dict(
            overview(x),
            wells=len(group),
            units=sorted({units[k] for k in group}),
            last_nonzero=int(np.count_nonzero(x[:, -1])),
            ever_nonzero=int(np.count_nonzero(np.any(x != 0, axis=1))),
            sha256=array_hash(x),
        )
    # Per-report elapsed times, not a fabricated start with zero production.
    endpoints = (
        dict(zip(reports, days)) if reports else dict(zip(native.report_step, days))
    )
    info = {
        "metadata": meta,
        "dual_read": readback,
        "fields": field,
        "wells": statistics,
        "balances": balances(
            vectors,
            units,
            days,
            np.float32 if values[0].dtype.itemsize == 4 else np.float64,
        ),
    }
    if cache:
        info["h5"] = cache_readback(stem, files, matrix, raw_time, meta["startdat"])
    info["selected_wells"] = {}
    for well_name in wells:
        check("WBHP:" + well_name in vectors, "requested well not present")
        rows = {}
        for var in ("WBHP", "WTHP", "WGPR", "WGIR", "WGPT", "WGIT", "WSTAT", "WEFF"):
            k = var + ":" + well_name
            if k not in vectors:
                continue
            x = vectors[k]
            positive = np.flatnonzero(x > 0)
            rows[var] = dict(
                overview(x),
                unit=units[k],
                column=labels[k],
                sha256=array_hash(x),
                first=float(x[0]),
                last=float(x[-1]),
                zeros=int((x == 0).sum()),
                positive=len(positive),
                first_positive=float(x[positive[0]]) if len(positive) else None,
                first_positive_date=dates[positive[0]].isoformat()
                if len(positive)
                else None,
                last_positive_date=dates[positive[-1]].isoformat()
                if len(positive)
                else None,
                peak_date=dates[int(x.argmax())].isoformat() if len(positive) else None,
            )
        info["selected_wells"][well_name] = rows
    if (
        {"FGIP", "FGPT", "FGIT"}.issubset(field)
        and len({units[k] for k in ("FGIP", "FGIT", "FGPT")}) == 1
        and units["FGIP"]
    ):
        delta = {
            k: field[k]["last"] - field[k]["first"] for k in ("FGIP", "FGIT", "FGPT")
        }
        net = delta["FGIT"] - delta["FGPT"]
        info["gas_change_since_first"] = {
            "unit": units["FGIP"],
            "field_deltas": delta,
            "injected_less_produced": net,
            "inventory_minus_net": delta["FGIP"] - net,
            "scope": "Reported gas in place, not recoverable reserves or a component mass-balance acceptance test.",
        }
    return info, endpoints, origin


def geometry(files, dimensions, base_grid):
    path = files.get(".EGRID") or base_grid
    if path is None:
        return {"checked": False, "reason": "no matching EGRID; no inferred mask"}, None
    raw = {}
    for key, entry in records(path):
        if key in {"GRIDHEAD", "GRIDUNIT", "ACTNUM", "LGR", "ZCORN"}:
            check(
                key != "LGR" and key not in raw,
                "multiple grids require separate mapping",
            )
            raw[key] = entry.read_array()
    dims = tuple(map(int, raw["GRIDHEAD"][1:4]))
    check(dims == tuple(dimensions), "EGRID and SMSPEC grid dimensions disagree")
    n = math.prod(dims)
    check(n <= 10_000_000, "grid exceeds audit memory budget")
    # Reading the complete C++ Grid would allocate millions of corner objects.
    # Cross-check its index arrays directly using the native record reader.
    native = ResdataFile(str(path))
    try:
        active = native.iget_named_kw("ACTNUM", 0).numpy_copy()
        check(
            np.array_equal(raw["ACTNUM"], active) and n == len(active),
            "ACTNUM readback differs",
        )
    finally:
        native.close()
    check(
        np.isin(active, [0, 1]).all(),
        "dual-porosity ACTNUM needs explicit matrix/fracture mapping",
    )
    source_count = int(active.sum())
    meta = {
        "grid_file": path.name,
        "grid_active": source_count,
        "grid_mask_sha256": array_hash(active),
    }
    if ".INIT" in files:
        state = {
            k: e.read_array()
            for k, e in records(files[".INIT"])
            if k in ("PORV", "DEPTH", "INTEHEAD")
        }
        nactive = int(state["INTEHEAD"][11])
        if len(state["PORV"]) == n:
            positive = state["PORV"] > 0
            meta["positive_pore_volume"] = int(positive.sum())
            meta["grid_positive_pv_mismatch"] = int(
                np.count_nonzero(positive != active)
            )
            if ".EGRID" not in files:
                check(
                    not np.any(positive & (active == 0)),
                    "base grid does not cover simulated cells",
                )
                active = positive
        check(int(active.sum()) == nactive, "mask count disagrees with INIT")
        nx, ny, nz = dims
        z = raw["ZCORN"].reshape(nz, 2, ny, 2, nx, 2)
        depth = np.empty((nz, ny, nx))
        for layer in range(nz):
            depth[layer] = z[layer].mean(axis=(0, 2, 4), dtype=np.float64)
        error = np.abs(depth.ravel()[active.astype(bool)] - state["DEPTH"])
        meta["max_cell_depth_error"] = float(error.max())
        meta["depth_differences_over_0_01"] = int((error > 0.01).sum())
        if ".EGRID" not in files:
            check(
                np.all(error <= 0.01),
                "cannot establish active order from PORV and DEPTH",
            )
    elif ".EGRID" not in files:
        raise ValueError("a base grid alone is not a simulated grid")
    indices = np.flatnonzero(active)
    k = indices // (dims[0] * dims[1])
    return {
        **meta,
        "checked": True,
        "dimensions": dims,
        "active": len(indices),
        "explicit_actnum": ".EGRID" in files,
        "mapping": "same-case ACTNUM"
        if ".EGRID" in files
        else "reconstruction from INIT.PORV > 0, validated against INIT.DEPTH",
        "grid_unit": strings(raw.get("GRIDUNIT", [])),
        "active_per_k": np.bincount(k, minlength=dims[2]).tolist(),
        "index_order": "I-fastest; one-based displays",
        "actnum_sha256": array_hash(active),
    }, indices


def slices(a, indices, dims, layers):
    """Preserve holes and use explicit one-based I/J/K locations."""
    grid = np.full(math.prod(dims), np.nan)
    grid[indices] = a
    cube = grid.reshape(dims[::-1])
    nz, ny, nx = cube.shape
    planes = {
        f"I{nx // 2 + 1}": cube[:, :, nx // 2],
        f"J{ny // 2 + 1}": cube[:, ny // 2, :],
    }
    for layer in layers or sorted({1, nz // 2 + 1, nz}):
        check(1 <= layer <= nz, "K slice outside grid")
        planes[f"K{layer}"] = cube[layer - 1]
    return {
        name: {
            "shape": list(x.shape),
            "active": int(np.isfinite(x).sum()),
            "sha256": array_hash(x),
            "finite": overview(x[np.isfinite(x)]),
        }
        for name, x in planes.items()
    }


STATIC = {"PORO", "PERMX", "PERMY", "PERMZ", "PORV", "NTG", "DEPTH", "SATNUM", "FIPNUM"}
DYNAMIC = {"PRESSURE", "SGAS", "SWAT", "SOIL", "RS", "RV", "TEMP"}


def read_state(path, dims, indices, report, endpoints, origin, layers, detailed):
    keep = STATIC if report is None else DYNAMIC
    arrays = {}
    sizes = []
    for key, entry in records(path):
        if detailed:
            sizes.append((key, entry.read_length()))
        if key in keep or key in ("INTEHEAD", "DOUBHEAD", "SEQNUM"):
            check(key not in arrays, f"{key} repeated inside a split state file")
            arrays[key] = entry.read_array()
    ih = arrays["INTEHEAD"]
    nactive = int(ih[11])
    check(tuple(ih[8:11]) == tuple(dims), "state and SMSPEC dimensions disagree")
    check(
        indices is None or nactive == len(indices),
        "EGRID and state active count disagree",
    )
    row = {
        "report": report,
        "nactive": nactive,
        "unit_code": int(ih[2]),
        "simulator_code": int(ih[94]) if len(ih) > 94 else None,
    }
    if detailed:
        row["present_active_arrays"] = [
            k for k, count in sizes if count in (nactive, math.prod(dims))
        ]
    if report is not None:
        if "SEQNUM" in arrays:
            check(
                int(arrays["SEQNUM"][0]) == report,
                "restart SEQNUM contradicts filename",
            )
        day = datetime(int(ih[66]), int(ih[65]), int(ih[64]))
        elapsed = float(arrays["DOUBHEAD"][0])
        row["date"] = day.date().isoformat()
        row["elapsed_days"] = elapsed
        row["calendar_gap_days"] = (
            day.date() - (origin + timedelta(days=elapsed)).date()
        ).days
        row["summary_gap_days"] = (
            elapsed - float(endpoints[report]) if report in endpoints else None
        )
    props = {}
    native = ResdataFile(str(path))
    try:
        for key, raw in arrays.items():
            other = native.iget_named_kw(key, 0).numpy_copy()
            check(
                np.array_equal(raw, other, equal_nan=True),
                f"native reread differs for {key} in {path.suffix}",
            )
            if key not in keep:
                continue
            if len(raw) == nactive:
                values = raw
            elif len(raw) == math.prod(dims) and indices is not None:
                values = raw[indices]
            else:
                raise ValueError(f"{key} cannot be mapped to active cells")
            props[key] = np.asarray(values, np.float64)
    finally:
        native.close()
    row["properties"] = {}
    for key, a in props.items():
        stats = overview(a)
        stats["sha256"] = array_hash(a)
        stats["suspect_absolute_ge_1e19"] = int((np.abs(a) >= 1e19).sum())
        if key in ("SGAS", "SWAT", "SOIL", "PORO", "NTG"):
            stats["outside_unit_interval_1e5"] = int(
                ((a < -1e-5) | (a > 1 + 1e-5)).sum()
            )
        if (
            detailed
            and indices is not None
            and key in ("PRESSURE", "SGAS", "SWAT", "SOIL", "PORO", "PORV")
        ):
            stats["slices"] = slices(a, indices, dims, layers)
        row["properties"][key] = stats
    phases = [props[k] for k in ("SWAT", "SGAS", "SOIL") if k in props]
    if len(phases) >= 2:
        total = sum(phases)
        row["saturation_sum"] = {
            "phases": len(phases),
            "above_one_1e5": int((total > 1 + 1e-5).sum()),
            "below_one_1e5": int((total < 1 - 1e-5).sum())
            if len(phases) == 3
            else None,
            "max": float(total.max()),
        }
    return row


def audit(
    stem, grid=True, layers=(), sample=False, base_grid=None, wells=(), cache=False
):
    files = collect(stem)
    if base_grid:
        check(re.fullmatch(r"[\w-]+\.EGRID", base_grid), "invalid base grid filename")
        base_grid = stem.parent / base_grid
        check(
            base_grid.is_file()
            and not base_grid.is_symlink()
            and not getattr(base_grid.lstat(), "st_file_attributes", 0) & 0x441400,
            "missing or nonlocal base grid",
        )
    before = {k: (p.stat().st_size, p.stat().st_mtime_ns) for k, p in files.items()}
    names = {
        k: file_hash(p)
        for k, p in files.items()
        if k.startswith(".S") or k in (".UNSMRY", ".INIT", ".EGRID")
    }
    info, endpoints, origin = summary(stem, files, wells, cache)
    result = {
        "case": stem.name,
        "summary": info,
        "versions": {
            "numpy": np.__version__,
            "resdata": resdata.__version__,
            "resfo": resfo.__version__,
        },
        "file_counts": dict(Counter(k[:2] if k[2:].isdigit() else k for k in files)),
        "summary_and_static_sha256": hashlib.sha256(
            json.dumps(names, sort_keys=True).encode()
        ).hexdigest(),
    }
    if grid:
        dims = info["metadata"]["dimensions"][1:4]
        result["grid"], indices = geometry(files, dims, base_grid)
        if ".INIT" in files:
            result["init"] = read_state(
                files[".INIT"], dims, indices, None, endpoints, origin, layers, True
            )
        frames = parts(files, ".X")
        if ".UNRST" in files:
            result["unified_restart"] = "unsupported by this split-file audit"
        rows = []
        for i, (report, path) in enumerate(frames):
            detailed = i in {0, len(frames) // 2, len(frames) - 1}
            if sample and not detailed:
                continue
            rows.append(
                read_state(
                    path, dims, indices, report, endpoints, origin, layers, detailed
                )
            )
        result["restart"] = {
            "frames": rows,
            "available": len(frames),
            "read": len(rows),
            "missing_summary": sum(r["summary_gap_days"] is None for r in rows),
            "max_summary_gap_days": max(
                (
                    abs(r["summary_gap_days"])
                    for r in rows
                    if r["summary_gap_days"] is not None
                ),
                default=None,
            ),
            "calendar_mismatches": sum(r["calendar_gap_days"] != 0 for r in rows),
        }
    check(
        before
        == {
            k: (p.stat().st_size, p.stat().st_mtime_ns)
            for k, p in collect(stem).items()
        },
        "case files changed during readback",
    )
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("stem", type=Path)
    parser.add_argument("--summary-only", action="store_true")
    parser.add_argument(
        "--sample",
        action="store_true",
        help="only first, middle and last split X frame",
    )
    parser.add_argument("--layers", type=int, nargs="+", default=[])
    parser.add_argument("--wells", nargs="+", default=[])
    parser.add_argument(
        "--h5", action="store_true", help="verify a local static HDF5 cache copy"
    )
    parser.add_argument(
        "--base-grid",
        help="Sibling EGRID filename used only to verify a reconstructed active mask",
    )
    args = parser.parse_args()
    print(
        json.dumps(
            audit(
                args.stem,
                not args.summary_only,
                args.layers,
                args.sample,
                args.base_grid,
                args.wells,
                args.h5,
            ),
            ensure_ascii=False,
            allow_nan=False,
            indent=2,
        )
    )
