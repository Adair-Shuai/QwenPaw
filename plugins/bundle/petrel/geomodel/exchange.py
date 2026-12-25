"""ASCII corner-point geometry and the versioned Ocean bulk-import protocol."""

import csv
import hashlib
import math

import numpy as np

from .geometry import mesh
from .observations import paths_by_id


def _keyword(f, key, values, fmt):
    f.write(key + "\n")
    flat = np.ravel(values)
    row = 6 if key == "COORD" else 8
    n = (len(flat) // row) * row
    np.savetxt(f, flat[:n].reshape(-1, row), fmt=fmt)
    if n < len(flat):
        np.savetxt(f, flat[n:].reshape(1, -1), fmt=fmt)
    f.write("/\n")


def _corners(n):
    return np.repeat(np.arange(n + 1), 2)[1:-1]


def grdecl(file, x, y, z, prop, *, mapaxes=False):
    """Expand shared vertical pillars into ECLIPSE I-fast corner rows."""
    nz, ny, nx = prop["actnum"].shape
    origin = None
    if mapaxes:
        # Use a whole km near the model center. Readers may convert the raw
        # coordinates to float32 before applying the MAPAXES translation.
        ox, oy = (1000 * round(float(v[0] + v[-1]) / 2000) for v in (x, y))
        axes = [ox, oy + 1000, ox, oy, ox + 1000, oy]
        if not np.array_equal(np.asarray(axes, np.float32).astype(float), axes):
            raise ValueError(
                "MAPAXES 原点不能按单精度准确表示，请核对坐标范围或关闭局部原点。"
            )
        origin = [ox, oy]
        x, y = x - ox, y - oy
    xy = mesh(x, y)
    pillars = np.concatenate((xy, z[0, :, :, None], xy, z[-1, :, :, None]), axis=2)
    with file.open("w", encoding="ascii", newline="\n") as f:
        f.write("-- Cartesian metric grid. Positive depths below datum. I fastest.\n")
        f.write("-- ACTNUM=0 includes unsupported cells. LITH is in properties.csv.\n")
        f.write(f"SPECGRID\n{nx} {ny} {nz} 1 F /\n")
        if mapaxes:
            f.write("-- Local COORD: apply MAPAXES once to restore map coordinates.\n")
            f.write("MAPUNITS\n 'METRES' /\nMAPAXES\n ")
            f.write(" ".join(map(str, axes)) + " /\nGRIDUNIT\n 'METRES' /\n")
        _keyword(f, "COORD", pillars, "%.6f")
        f.write("ZCORN\n")
        ji = np.ix_(_corners(ny), _corners(nx))
        for k in _corners(nz):
            # Newlines never affect corner ordering. Bound line length for text readers.
            line = z[k][ji].ravel()
            np.savetxt(f, line.reshape(-1, 4), fmt="%.6f")
        f.write("/\n")
        _keyword(f, "ACTNUM", prop["actnum"], "%d")
        _keyword(f, "PORO", np.nan_to_num(prop["poro"]), "%.10g")
    return origin


def field(v, fmt=".10g"):
    return format(v, fmt) if math.isfinite(v) else "NA"


def _ocean_xyz(f, pts, shift):
    for x, y, d in pts:
        f.write(f"{x + shift:.6f}\t{y:.6f}\t{field(-d, '.6f')}\n")


def _audit_csv(out, ctx, shift):
    s = ctx["surfaces"]
    names = ctx["wells"]["names"]
    mapped = bool(ctx.get("horizons"))
    with (out / "ties.csv").open("w", encoding="utf-8-sig", newline="") as f:
        csvout = csv.writer(f)
        csvout.writerow(
            (
                "well",
                "zone",
                "md_m",
                "x_m",
                "y_m",
                "tvdss_m",
                "raw_residual_m",
                "residual_m",
                "eligible",
                "adjusted",
                *(("source_zone",) if mapped else ()),
            )
        )
        for key in ctx["meta"]["surfaces"].get("order", ("top", "base")):
            zone = ctx["meta"]["surfaces"][key]["zone"]
            for i, md, x, y, d, before, after, used in s[key + "_ties"]:
                adjusted = bool(
                    used and ctx["meta"]["surfaces"][key]["selected_radius_m"]
                )
                csvout.writerow(
                    (
                        names[int(i)],
                        zone,
                        md,
                        x + shift,
                        y,
                        d,
                        field(before),
                        field(after),
                        int(used),
                        int(adjusted),
                        *(
                            (ctx["meta"]["surfaces"][key]["source_zone"],)
                            if mapped
                            else ()
                        ),
                    )
                )
    prop = ctx["properties"]
    with (out / "properties.csv").open("w", encoding="ascii", newline="") as f:
        f.write("I,J,K,ACTNUM,PORO,LITH\n")
        nz, ny, nx = prop["actnum"].shape
        for k in range(nz):
            for j in range(ny):
                for i in range(nx):
                    active = int(prop["actnum"][k, j, i])
                    poro = field(prop["poro"][k, j, i])
                    lith = field(prop["lith"][k, j, i], ".0f")
                    f.write(f"{i + 1},{j + 1},{k + 1},{active},{poro},{lith}\n")


def _station_indices(path, markers, tolerance):
    """Refine the legacy MD bins at real stations. Keep both sides of every pick."""
    md = path[:, 0]
    if tolerance == -1:
        return np.arange(len(md))
    first = np.flatnonzero(np.r_[True, np.diff(np.floor(md / 5)) > 0])
    idx = np.union1d(first, [len(md) - 1])
    if tolerance == 0:
        return idx
    if len(markers):
        picks = markers[:, 1]
        lower = np.searchsorted(md, picks, side="right") - 1
        upper = np.searchsorted(md, picks, side="left")
        if np.any(lower < 0) or np.any(upper >= len(md)):
            raise ValueError("分层点在轨迹范围以外，请核对测深和井号。")
        idx = np.union1d(idx, np.r_[lower, upper])
    # Split all violating spans at once. For a tie keep the first MD.
    # Very jagged dense records get a bounded fallback to the full trajectory.
    for _ in range(32):
        if len(idx) == len(md):
            return idx
        error2 = sum(
            (xyz - np.interp(md, md[idx], xyz[idx])) ** 2 for xyz in path[:, 1:].T
        )
        peaks = np.maximum.reduceat(error2, idx)
        if peaks.max() <= tolerance**2:
            return idx
        spans = np.repeat(np.arange(len(idx)), np.diff(np.r_[idx, len(md)]))
        splits = np.flatnonzero((error2 > tolerance**2) & (error2 == peaks[spans]))
        idx = np.union1d(idx, splits[np.r_[True, np.diff(spans[splits]) > 0]])
    return np.arange(len(md))


def _well_text(path, idx, shift):
    return "".join(
        f"{a + shift:.7f}\t{b:.7f}\t{-d:.7f}\t{md:.10f}\n" for md, a, b, d in path[idx]
    )


def _read_well_errors(text, path, markers, shift):
    # Read the serialized numbers back, including XY prefix and elevation sign.
    rows = np.fromstring(text, sep=" ").reshape(-1, 4)
    md = rows[:, 3]
    if not np.isfinite(rows).all() or md[0] != 0 or (np.diff(md) <= 0).any():
        raise ValueError("交换井测深必须从零递增。请检查重复或间隔过小的测深。")
    rows[:, 0] -= shift
    rows[:, 2] *= -1

    def distance(reference):
        if not len(reference):
            return 0.0
        error2 = sum(
            (xyz - np.interp(reference[:, 0], md, series)) ** 2
            for xyz, series in zip(reference[:, 1:].T, rows[:, :3].T)
        )
        return float(np.sqrt(error2.max()))

    return distance(path), distance(markers[:, 1:])


def _write_wells(out, ctx, shift, batch, title, group, tolerance):
    count = 0
    original = total_picks = 0
    max_station = max_pick = 0.0
    names = ctx["wells"]["names"]
    marks = ctx["logs"]["markers"]
    with (out / "ocean_wells.tsv").open("w", encoding="utf-8", newline="\n") as f:
        f.write(f"UGSciPetrel\t1\t{title}\t{group}\n")
        for i, path in paths_by_id(ctx).items():
            picks = marks[marks[:, 0] == i]
            original += len(path)
            total_picks += len(picks)
            idx = _station_indices(path, picks, tolerance)
            if count + len(idx) > 3_000_000:
                raise ValueError(
                    "井轨迹超过 Ocean 的 300 万站上限，请调大偏差或分批导出。"
                )
            text = _well_text(path, idx, shift)
            if tolerance:
                error, pick = _read_well_errors(text, path, picks, shift)
                # Text rounding alone can move a near-threshold chord just over the limit.
                if tolerance > 0 and error > tolerance and len(idx) < len(path):
                    idx = np.arange(len(path))
                    text = _well_text(path, idx, shift)
                    error, pick = _read_well_errors(text, path, picks, shift)
                if error > (tolerance if tolerance > 0 else 1e-6) or pick > 1e-6:
                    raise ValueError(
                        f"井 {names[i]} 的交换轨迹超出偏差，请核对测深和分层点。"
                    )
                max_station = max(max_station, error)
                max_pick = max(max_pick, pick)
            count += len(idx)
            if count > 3_000_000:
                raise ValueError("交换井站数超过 300 万，请分批导出。")
            f.write(f"WELL\t{batch}_{names[i]}\t{len(idx)}\n")
            f.write(text)
    if not tolerance:
        return count, None
    return count, {
        "mode": "full" if tolerance == -1 else "adaptive",
        "source_stations": original,
        "markers": total_picks,
        "max_station_error_m": max_station,
        "max_marker_error_m": max_pick,
    }


def export(out, ctx, p):
    if not ctx["meta"]["qc"]["passed"]:
        raise ValueError("需要先通过质检。")
    s = ctx["surfaces"]
    prop = ctx["properties"]
    c = ctx["constraints"]
    g = ctx["grid"]
    shift = ctx["meta"]["wells"]["x_prefix"] if p["restore_prefix"] else 0
    batch = p["batch_name"]
    fingerprint = (
        f"Ocean-v1|{ctx['meta']['qc']['parent']}|{batch}|{p['restore_prefix']}"
    )
    tolerance = p.get("well_tolerance_m", 0)
    if tolerance:
        # All three exchange groups must refer to the same well representation.
        fingerprint += f"|well_tolerance_m={tolerance}"
    group = hashlib.sha256(fingerprint.encode("ascii")).hexdigest()
    tag = group[:8]
    x, y = s["x"] + shift, s["y"]
    z = g["z"]
    nz, ny, nx = prop["actnum"].shape
    batch_names = {k: f"{batch}_{k}_{tag}" for k in ("Map", "Wells", "Grid")}
    with (out / "ocean.tsv").open("w", encoding="utf-8", newline="\n") as f:
        f.write(f"UGSciPetrel\t1\t{batch_names['Map']}\t{group}\n")
        xy = mesh(s["x"], y).reshape(-1, 2)
        for key in ctx["meta"]["surfaces"].get("order", ("top", "base")):
            zone = ctx["meta"]["surfaces"][key]["zone"]
            f.write(f"SURFACE\t{batch}_{zone}\t{nx + 1}\t{ny + 1}\n")
            mask = s[key + "_support"]
            d = np.where(mask, s[key], np.nan)
            _ocean_xyz(f, np.column_stack((xy, d.ravel())), shift)
            ties = s[key + "_ties"]
            used = ties[ties[:, -1] > 0, 2:5]
            if len(used):
                f.write(f"POINTS\t{batch}_{zone}_ties\t{len(used)}\n")
                _ocean_xyz(f, used, shift)
        f.write(f"LINE\t{batch}_boundary\t{len(c['boundary'])}\n")
        _ocean_xyz(f, c["boundary"], shift)
        for n, (a, b) in enumerate(zip(c["offsets"], c["offsets"][1:])):
            name = f"{batch}_fault{c['fault_id'][n] + 1}_stick{n + 1}"
            f.write(f"LINE\t{name}\t{b - a}\n")
            _ocean_xyz(f, c["sticks"][a:b], shift)
        for n, segment in enumerate(c["segments"]):
            f.write(f"LINE\t{batch}_trace{n + 1}\t2\n")
            _ocean_xyz(f, segment, shift)
    stations, station_qc = _write_wells(
        out, ctx, shift, batch, batch_names["Wells"], group, tolerance
    )
    with (out / "ocean_grid.tsv").open("w", encoding="utf-8", newline="\n") as f:
        f.write(f"UGSciPetrel\t1\t{batch_names['Grid']}\t{group}\n")
        f.write(
            f"GRID\t{batch}_grid\t{nx}\t{ny}\t{nz}\t{x[0]:.8f}\t{y[0]:.8f}\t"
            f"{x[1] - x[0]:.10f}\t{y[1] - y[0]:.10f}\n"
        )
        np.savetxt(f, -z.ravel(), fmt="%.7f")
        for active, porosity, lith in zip(
            prop["actnum"].ravel(), prop["poro"].ravel(), prop["lith"].ravel()
        ):
            f.write(f"{int(active)}\t{field(porosity)}\t{field(lith, '.0f')}\n")
    origin = grdecl(
        out / "model.grdecl", x, y, z, prop, mapaxes=p.get("mapaxes", False)
    )
    _audit_csv(out, ctx, shift)
    files = [
        "ocean.tsv",
        "ocean_wells.tsv",
        "ocean_grid.tsv",
        "model.grdecl",
        "ties.csv",
        "properties.csv",
    ]
    if any((out / name).stat().st_size > 96 * 1024 * 1024 for name in files[:3]):
        raise ValueError("Ocean 文件超过 96 MiB，需缩小网格规模。")
    notes = "井轨迹每 5 m 测深分箱选首个实测点并保留终点。"
    if station_qc:
        notes = (
            "井轨迹保留全部建模站。"
            if tolerance == -1
            else f"井轨迹在分层点两侧保留原站，按 {tolerance} m 偏差加密。"
        )
        notes += "偏差在交换文本回读后按 MD 线性插值核对，仅相对于既有建模轨迹。"
    return {
        "files": files,
        "batch_names": batch_names,
        "batch_sha256": group,
        "well_stations": stations,
        **({"well_station_qc": station_qc} if station_qc else {}),
        "prefix_added": shift,
        **({"grdecl_origin_m": origin} if origin is not None else {}),
        "nx": nx,
        "ny": ny,
        "nz": nz,
        "notes": f"GRDECL 深度正向下、米制，Ocean Z 为海拔。{notes}属性 CSV 为 1 基 IJK。",
    }
