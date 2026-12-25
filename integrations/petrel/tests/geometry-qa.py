"""Offline integration smoke and independent ASCII readback; no Petrel process needed."""

import argparse
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from plugins.bundle.petrel.geomodel import STAGES, run_stage


def require(ok, message):
    if not ok:
        raise ValueError(message)


def compare(left, right, what, atol=1e-6):
    np.testing.assert_allclose(
        left, right, atol=atol, rtol=0, equal_nan=True, err_msg=what
    )


def load(path):
    with np.load(path, allow_pickle=False) as arrays:
        return dict(arrays)


def _origin(output, override):
    meta = json.loads((output / "export.json").read_bytes())
    origin = meta.get("grdecl_origin_m")
    require(bool(meta["params"].get("mapaxes")) == (origin is not None), "map frame")
    if override == "absolute":
        require(origin is not None, "absolute counterpart needs a MAPAXES source")
        return None
    return origin if override is None else override


def measure_xtgeo(output, *, alternative=None, origin=None):
    """Read an exchange deck, returning measurements even for a volume failure."""
    import xtgeo

    deck = alternative or output / "model.grdecl"
    require((alternative is None) == (origin is None), "alternative deck and origin")
    origin = _origin(output, origin)
    grid = xtgeo.grid_from_file(deck, fformat="grdecl")
    prop = xtgeo.gridproperty_from_file(deck, name="PORO", grid=grid, fformat="grdecl")
    activity = grid.get_actnum().values
    expected = load(output / "properties.npz")
    active = expected["actnum"].T.astype(bool)
    require(tuple(grid.dimensions) == active.shape, "XTGeo dimensions")
    compare(activity, active.astype(int), "XTGeo active cells", 0)
    require(grid.nactive == int(active.sum()), "XTGeo active count")
    phi = prop.values
    compare(np.ma.getmaskarray(phi), ~active, "XTGeo PORO mask", 0)
    compare(phi[active], expected["poro"].T[active], "XTGeo porosity", 1e-8)
    x, y, z = (p.values for p in grid.get_xyz(asmasked=False))
    bounds = load(output / "surfaces.npz")
    shift = json.loads((output / "export.json").read_bytes())["prefix_added"]
    cx = 0.5 * (bounds["x"][:-1] + bounds["x"][1:]) + shift
    cy = 0.5 * (bounds["y"][:-1] + bounds["y"][1:])
    nodes = load(output / "grid.npz")["z"].T
    cz = (
        sum(
            nodes[i : i + grid.ncol, j : j + grid.nrow, k : k + grid.nlay]
            for i in (0, 1)
            for j in (0, 1)
            for k in (0, 1)
        )
        / 8.0
    )

    # Some GRDECL readers, including XTGeo 4.27, use float32 pillar endpoints
    # before calculating centers in double precision. Check the *precise*
    # rounding pattern, not merely that coordinates are within a broad margin.
    def axis_check(actual, vector, center, axis):
        shape = (-1, 1, 1) if axis == "X" else (1, -1, 1)
        raw = center.reshape(shape)
        difference = float(np.max(np.abs(actual - raw)))
        if difference > 1e-6:
            offset = origin[0 if axis == "X" else 1] if origin is not None else 0
            parsed = (
                np.array(
                    [f"{v - offset:.6f}" for v in vector], dtype=np.float32
                ).astype(float)
                + offset
            )
            raw = (0.5 * (parsed[:-1] + parsed[1:])).reshape(shape)
        compare(actual, np.broadcast_to(raw, actual.shape), "XTGeo " + axis)
        return difference

    x_error = axis_check(x, bounds["x"] + shift, cx, "X")
    y_error = axis_check(y, bounds["y"], cy, "Y")
    # XTGeo stores corner depths as float32. Require sub-millimetric agreement.
    compare(z, cz, "XTGeo Z", 0.00075)
    bulk = grid.get_bulk_volume(precision=4).values[active]
    require(np.isfinite(bulk).all() and np.min(bulk) > 0, "XTGeo cell volume")
    qc = json.loads((output / "qc.json").read_bytes())
    result = {
        "version": xtgeo.__version__,
        "dimensions": list(active.shape),
        "nactive": int(grid.nactive),
        "max_x_error_m": x_error,
        "max_y_error_m": y_error,
        "max_z_error_m": float(np.max(np.abs(z - cz))),
        "max_poro_error": float(
            np.max(np.abs(phi[active] - expected["poro"].T[active]))
        ),
        "min_active_cell_m3": float(bulk.min()),
        "bulk_volume_m3": float(bulk.sum()),
        "pore_volume_m3": float((bulk * phi[active]).sum()),
        "grdecl_origin_m": origin,
        "deck_sha256": hashlib.sha256(deck.read_bytes()).hexdigest(),
    }
    for name in ("bulk_volume_m3", "pore_volume_m3"):
        difference = abs(result[name] - qc[name]) / qc[name]
        result[name + "_relative_error"] = difference
    return result


def check_with_xtgeo(output, *, alternative=None, origin=None):
    """Verify the written deck with an independent reservoir grid reader."""
    result = measure_xtgeo(output, alternative=alternative, origin=origin)
    for name in ("bulk_volume_m3", "pore_volume_m3"):
        difference = result[name + "_relative_error"]
        require(
            difference <= 1e-5, f"XTGeo {name} relative error {difference:g} > 1e-5"
        )
    return result


def readback(output, *, alternative=None, origin=None):
    meta = {
        name: json.loads((output / f"{name}.json").read_text("utf-8"))
        for name in STAGES
    }
    parent = None
    for stage in STAGES:
        info = meta[stage]
        require(info["parent"] == parent, "stale " + stage)
        parent = hashlib.sha256((output / (stage + ".json")).read_bytes()).hexdigest()
        if stage not in ("qc", "export"):
            require(
                hashlib.sha256((output / (stage + ".npz")).read_bytes()).hexdigest()
                == info["sha256"],
                stage,
            )
    s = load(output / "surfaces.npz")
    g = load(output / "grid.npz")
    prop = load(output / "properties.npz")
    trajectories = load(output / "trajectories.npz")
    wells = load(output / "wells.npz")
    active = prop["actnum"]
    export = meta["export"]
    shift = export["prefix_added"]
    x = s["x"] + shift
    y = s["y"]
    z = g["z"]
    nz, ny, nx = active.shape
    require(active.any() and np.min(np.diff(z, axis=0)) > 0, "empty or inverted grid")
    require(np.count_nonzero(active) == meta["qc"]["active_cells"], "QC active")
    # Interpret the corner-point ordering independently through its 6-D axes.
    require((alternative is None) == (origin is None), "alternative deck and origin")
    origin = _origin(output, origin)
    deck = (alternative or output / "model.grdecl").read_text("ascii")
    chunks = re.sub(r"--[^\n]*", "", deck).strip().split("/")
    keywords = {}
    for block in chunks:
        if block.strip():
            key, values = block.strip().split(None, 1)
            require(key not in keywords, "duplicate " + key)
            keywords[key] = (
                values.split()
                if key in ("SPECGRID", "MAPUNITS", "GRIDUNIT")
                else np.fromstring(values, sep=" ")
            )
    require(keywords["SPECGRID"] == [str(nx), str(ny), str(nz), "1", "F"], "SPECGRID")
    coord = keywords["COORD"].reshape(ny + 1, nx + 1, 2, 3)
    if origin is not None:
        ox, oy = origin
        require(
            keywords["MAPUNITS"] == keywords["GRIDUNIT"] == ["'METRES'"],
            "MAPAXES units",
        )
        compare(
            keywords["MAPAXES"],
            [ox, oy + 1000, ox, oy, ox + 1000, oy],
            "MAPAXES frame",
            0,
        )
        coord[..., 0] += ox
        coord[..., 1] += oy
    else:
        require(
            not {"MAPAXES", "GRIDUNIT", "MAPUNITS"}.intersection(keywords),
            "unexpected grid origin",
        )
    for end, k in enumerate((0, -1)):
        compare(coord[:, :, end, 0], np.broadcast_to(x, (ny + 1, nx + 1)), "X")
        compare(coord[:, :, end, 1], np.broadcast_to(y[:, None], (ny + 1, nx + 1)), "Y")
        compare(coord[:, :, end, 2], z[k], "COORD depth")
    corner = keywords["ZCORN"].reshape(nz, 2, ny, 2, nx, 2)
    for a in range(2):
        for b in range(2):
            for c in range(2):
                compare(
                    corner[:, a, :, b, :, c],
                    z[a : a + nz, b : b + ny, c : c + nx],
                    "ZCORN",
                )
    compare(keywords["ACTNUM"], active.ravel(), "ACTNUM", 0)
    compare(keywords["PORO"], np.nan_to_num(prop["poro"]).ravel(), "PORO", 1e-9)
    bulk = (
        (corner[:, 1] - corner[:, 0]).mean(axis=(2, 4))[active]
        * (x[1] - x[0])
        * (y[1] - y[0])
    )
    compare(
        bulk.sum(),
        meta["qc"]["bulk_volume_m3"],
        "gross volume",
        max(1e-5, bulk.sum() * 1e-6),
    )
    compare(
        bulk @ prop["poro"][active],
        meta["qc"]["pore_volume_m3"],
        "pore volume",
        max(1e-5, bulk.sum() * 1e-6),
    )

    def batch(f, kind):
        require(
            f.readline().strip().split("\t")
            == [
                "UGSciPetrel",
                "1",
                export["batch_names"][kind],
                export["batch_sha256"],
            ],
            "batch identity",
        )

    def table(f, n):
        return np.array(
            [
                [float(v) if v != "NA" else np.nan for v in f.readline().split()]
                for _ in range(n)
            ]
        )

    with (output / "ocean_grid.tsv").open(encoding="utf-8") as f:
        batch(f, "Grid")
        head = f.readline().split()
        require(
            head[0] == "GRID" and list(map(int, head[2:5])) == [nx, ny, nz],
            "GRID dimensions",
        )
        compare(
            np.array(head[5:], float), [x[0], y[0], x[1] - x[0], y[1] - y[0]], "GRID XY"
        )
        compare(
            np.fromiter((float(f.readline()) for _ in range(z.size)), float),
            -z.ravel(),
            "GRID Z",
        )
        for start in range(0, active.size, 8192):
            stop = min(active.size, start + 8192)
            rows = table(f, stop - start)
            for i, key in enumerate(("actnum", "poro", "lith")):
                compare(rows[:, i], prop[key].ravel()[start:stop], "GRID " + key, 1e-9)
        require(not f.read(), "trailing GRID data")
    order = meta["surfaces"].get("order", ("top", "base"))
    if len(order) > 2:
        for i, key in enumerate(order):
            # Match the actual K boundary to its source interface at every active pillar.
            needed = np.zeros_like(z[0], dtype=bool)
            for dy in (0, 1):
                for dx in (0, 1):
                    needed[dy : dy + ny, dx : dx + nx] |= active.any(axis=0)
            compare(z[g["k_offsets"][i]][needed], s[key][needed], "K interface " + key)
        for key in ("bulk_volume_m3", "pore_volume_m3", "active_cells"):
            compare(
                sum(item[key] for item in meta["qc"]["intervals"]),
                meta["qc"][key],
                key,
                max(1e-6, meta["qc"][key] * 1e-9),
            )
        for k in range(nz):
            if not np.any(prop["poro_controls"][:, 3] == k):
                require(not active[k].any(), "activation without same-K controls")
    with (output / "ocean.tsv").open(encoding="utf-8") as f:
        batch(f, "Map")
        surfaces = lines = points = 0
        for row in f:
            h = row.split()
            pts = table(f, int(h[2]) * int(h[3]) if h[0] == "SURFACE" else int(h[2]))
            if h[0] == "SURFACE":
                k = order[surfaces]
                xx, yy = np.meshgrid(x, y)
                compare(pts[:, 0], xx.ravel(), "surface X")
                compare(pts[:, 1], yy.ravel(), "surface Y")
                compare(
                    pts[:, 2],
                    np.where(s[k + "_support"], -s[k], np.nan).ravel(),
                    "surface Z",
                )
                surfaces += 1
            elif h[0] == "POINTS":
                points += len(pts)
            else:
                require(
                    h[0] == "LINE" and len(pts) >= 2 and np.isfinite(pts).all(), "line"
                )
                lines += 1
        require(
            surfaces == len(order)
            and points == sum(meta["surfaces"][k]["ties"] for k in order),
            "ties",
        )
        require(
            lines
            == 1
            + meta["constraints"]["sticks"]
            + meta["constraints"]["fault_segments"],
            "lines",
        )
    count = 0
    with (output / "ocean_wells.tsv").open(encoding="utf-8") as f:
        batch(f, "Wells")
        for i, a, b in zip(
            trajectories["ids"], trajectories["bounds"], trajectories["bounds"][1:]
        ):
            typ, name, n = f.readline().split()
            require(
                typ == "WELL"
                and name == export["params"]["batch_name"] + "_" + wells["names"][i],
                "well name",
            )
            pts = table(f, int(n))
            track = trajectories["track"][a:b]
            require(pts[0, 3] == 0 and (np.diff(pts[:, 3]) > 0).all(), "MD")
            compare(pts[0, :3], wells["loc"][i] + [shift, 0, 0], "KB")
            compare(pts[-1, 3], track[-1, 0], "last MD")
            for j in range(3):
                calc = np.interp(pts[:, 3], track[:, 0], track[:, j + 1])
                compare(
                    pts[:, j],
                    calc * (1 if j < 2 else -1) + (shift if j == 0 else 0),
                    "trajectory",
                )
            count += len(pts)
        require(not f.read() and count == export["well_stations"], "well count")
    with (output / "properties.csv").open(encoding="ascii") as f:
        rows = csv.reader(f)
        require(
            next(rows) == ["I", "J", "K", "ACTNUM", "PORO", "LITH"], "property header"
        )
        seen = 0
        for row in rows:
            i, j, k, act = map(int, row[:4])
            require(
                (k - 1) * ny * nx + (j - 1) * nx + i - 1 == seen
                and act == active.flat[seen],
                "property ordering",
            )
            seen += 1
        require(seen == active.size, "property count")
    return {
        "checked": True,
        "dimensions": [nx, ny, nz],
        "active": int(active.sum()),
        "wells": len(trajectories["ids"]),
        "well_stations": count,
        "ties": points,
        "lines": lines,
        "group": export["batch_sha256"],
    }


def audit_barriers(output):
    """Optional Shapely 2 / GEOS audit of every single-interval porosity ray."""
    import shapely as sh
    from scipy.spatial import cKDTree

    from plugins.bundle.petrel.geomodel.attributes import blocked

    s = load(output / "surfaces.npz")
    c = load(output / "constraints.npz")
    g = load(output / "grid.npz")
    prop = load(output / "properties.npz")
    require(
        "k_offsets" not in g, "Use a single interval for the all-neighbor diagnostic"
    )
    neighbors = json.loads((output / "properties.json").read_text("utf-8"))["params"][
        "neighbors"
    ]
    x, y = s["x"], s["y"]
    xy = np.stack(np.meshgrid((x[1:] + x[:-1]) / 2, (y[1:] + y[:-1]) / 2), axis=2)[
        g["active"]
    ]
    seg = c["segments"]
    tree = sh.STRtree(sh.linestrings(seg[:, :, :2]))
    holes = ~prop["actnum"][:, g["active"]]
    controls = prop["poro_controls"][:, 1:4].copy()
    require(
        len(np.unique(prop["poro_controls"][:, 0])) >= 2,
        "One-well models use no regional interpolation",
    )
    scale = np.hypot(x[1] - x[0], y[1] - y[0])
    controls[:, 2] *= scale
    index = cKDTree(controls)
    n = len(controls)
    ranks = list(range(1, min(4 * neighbors, n) + 1))
    chunk = max(1, 60000 // n)
    mismatches = unexpected = no_view = 0
    remote = []
    for start in range(0, len(xy), chunk):
        centers = xy[start : start + chunk]
        a = np.repeat(centers, n, axis=0)
        b = np.tile(controls[:, :2], (len(centers), 1))
        hits, _ = tree.query(
            sh.linestrings(np.stack((a, b), axis=1)), predicate="crosses"
        )
        geos = np.zeros(len(a), bool)
        geos[hits] = True
        mismatches += int(np.sum(geos != blocked(a, b, seg)))
        crossing = geos.reshape(-1, n)
        for k, row in enumerate(holes):
            selected = row[start : start + chunk]
            if not selected.any():
                continue
            query = np.column_stack(
                (centers[selected], np.full(selected.sum(), k * scale))
            )
            veto = crossing[selected]
            _, first = index.query(query, k=ranks)
            unexpected += int((~np.take_along_axis(veto, first, axis=1).all(1)).sum())
            no_view += int(veto.all(axis=1).sum())
            visible = ~veto.all(axis=1)
            if visible.any():
                distance = np.linalg.norm(
                    query[visible, None, :] - controls[None, :, :], axis=-1
                )
                distance[veto[visible]] = np.inf
                remote.extend(distance.min(axis=1).tolist())
    require(
        not mismatches and not unexpected,
        "Barrier veto disagrees with GEOS or neighbor availability",
    )
    require(no_view + len(remote) == int(holes.sum()), "unclassified unsupported cell")
    return {
        "engine": f"Shapely {sh.__version__}",
        "rays": n * len(xy),
        "segments": len(seg),
        "crossing_disagreements": mismatches,
        "search_limit": len(ranks),
        "inactive_with_in_range_control": unexpected,
        "without_any_visible_control": no_view,
        "only_more_distant_controls": len(remote),
        "remote_median_scaled_m": float(np.median(remote)) if remote else None,
        "scope": "Finite XY ray crossings only. No geological seal inference.",
    }


def audit_intervals(source, output):
    """Compare six adjacent pairs using one survey/log checkpoint and identical grid settings."""
    from plugins.bundle.petrel.geomodel import attributes, geometry, parameters

    ctx = {"meta": {}}
    for stage in ("wells", "trajectories", "logs"):
        ctx["meta"][stage] = json.loads((output / f"{stage}.json").read_text("utf8"))
        ctx[stage] = load(output / f"{stage}.npz")
    summary = []
    for i in range(1, 7):
        pair = {"top": f"d{i}-1", "base": f"d{i + 1}-1"}
        row = pair.copy()
        try:
            for stage in ("surfaces", "constraints", "grid", "properties", "qc"):
                module = attributes if stage in ("properties", "qc") else geometry
                config = parameters(stage, pair if stage == "surfaces" else {})
                ctx[stage], meta = getattr(module, stage)(source, ctx, config)
                ctx["meta"][stage] = meta
                if stage == "surfaces":
                    row.update(
                        top_ties=meta["top"]["ties"], base_ties=meta["base"]["ties"]
                    )
                elif stage == "grid":
                    row.update(
                        geometric=meta["active_cells"],
                        inverted=meta["inverted_input_pillars"],
                    )
                elif stage == "properties":
                    row.update(
                        poro_wells=meta["poro"]["wells"],
                        samples=meta["poro"]["samples"],
                        active=meta["active_cells"],
                        lith_wells=meta["lith"]["wells"],
                        single_well_only=meta["poro"].get("only_well_cells", False),
                    )
        except ValueError as exc:
            row.update(error=str(exc))
        summary.append(row)
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--check-only", action="store_true")
    parser.add_argument(
        "--xtgeo",
        action="store_true",
        help="Read the GRDECL with XTGeo 4 and check all centers, active cells, PORO and model volumes",
    )
    parser.add_argument(
        "--audit-intervals",
        action="store_true",
        help="Test adjacent D1-D7 pairs on this exact survey and source",
    )
    parser.add_argument(
        "--audit-barriers",
        action="store_true",
        help="Check every single-interval ray using Shapely 2 (optional)",
    )
    parser.add_argument(
        "--params", default="{}", help="JSON object with per-stage model parameters"
    )
    opts = parser.parse_args()
    if not opts.check_only:
        if not opts.source:
            parser.error("--source is required unless --check-only")
        params = json.loads(opts.params)
        if not isinstance(params, dict) or set(params) - set(STAGES):
            parser.error("Unknown stage")
        for stage in STAGES:
            info = run_stage(stage, opts.source, opts.output, params.get(stage, {}))
            print(stage, info["files"], flush=True)
    result = readback(opts.output)
    if opts.xtgeo:
        result["xtgeo"] = check_with_xtgeo(opts.output)
    if opts.audit_barriers:
        result["barrier_audit"] = audit_barriers(opts.output)
    if opts.audit_intervals:
        if not opts.source:
            parser.error("--audit-intervals requires --source")
        result["interval_audit"] = audit_intervals(opts.source, opts.output)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
