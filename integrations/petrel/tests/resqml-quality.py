"""Read the same trusted local batch with FESAPI 2.x and resqpy.

The optional older-reader report records the *Petrel profile* of that batch.
This verifier checks the EML profile. It neither launches nor writes to Petrel.
Use isolated QA dependencies, never add them to the runtime plugin.
"""

import argparse
import hashlib
import json
import math
import re
from importlib.metadata import version
from pathlib import Path

import fesapi as fes
import numpy as np
import resqpy.model as rq
import resqpy.property as property_api
import resqpy.well as well_api
from resqpy.olio import volume


def expect(valid, text):
    if not valid:
        raise ValueError(text)


def read(path):
    return json.loads(path.read_bytes())


def sha(path):
    with path.open("rb") as data:
        return hashlib.file_digest(data, "sha256").hexdigest()


def array_sha(values, dtype="<f8"):
    return hashlib.sha256(np.asarray(values, dtype=dtype).tobytes()).hexdigest()


def values(buf, n, dtype="<f8"):
    return np.fromiter((buf.getitem(i) for i in range(n)), dtype=dtype, count=n)


def points(obj, n):
    expect(obj.getXyzPointCountOfAllPatches() == n, "Point count")
    data = fes.DoubleArray(3 * n)
    obj.getXyzPointsOfAllPatches(data)
    return values(data, 3 * n).reshape(n, 3)


def check_tracks(repo, model, previous, meta, crs_id):
    uuids = model.uuids(obj_type="WellboreTrajectoryRepresentation")
    by_id = {str(uid): uid for uid in uuids}
    n = repo.getWellboreTrajectoryRepresentationCount()
    expect(n == len(by_id) == len(uuids) == meta["wells"], "Well count")
    worst = 0.0
    total = 0
    names = set()
    for index in range(n):
        t = repo.getWellboreTrajectoryRepresentation(index)
        title = t.getTitle()
        other = well_api.Trajectory(model, uuid=by_id.pop(t.getUuid()))
        expect(
            title not in names and title == other.title, "Duplicate or mismatched well"
        )
        names.add(title)
        expect(t.getMdUomAsString() == other.md_uom == "m", "Well depth units")
        expect(
            t.getGeometryKind() == other.line_kind_index == 1,
            "Linear trajectories required",
        )
        expect(t.getLocalCrs(0).getUuid() == crs_id, "Well CRS")
        count = len(other.measured_depths)
        expect(count >= 2, "Insufficient well stations")
        xyz = points(t, count)
        md_buf = fes.DoubleArray(count)
        t.getMdValues(md_buf)
        md = values(md_buf, count)
        expect(np.all(np.diff(md) > 0.0) and md[0] == other.start_md == 0.0, "MD order")
        expect(md[-1] == other.finish_md, "Finish MD")
        datum = t.getMdDatum()
        first = [datum.getX(), datum.getY(), datum.getZ()]
        expect(
            np.array_equal(first, xyz[0])
            and np.array_equal(first, other.md_datum.location),
            "MD datum",
        )
        expect(np.array_equal(md, other.measured_depths), "MD mismatch")
        expect(np.array_equal(xyz, other.control_points), "Control point mismatch")
        if previous:
            ref = previous["wells"][title]
            expect(
                t.getUuid() == ref["uuid"] and ref["count"] == count, "Older well ID"
            )
            expect(
                array_sha(md) == ref["md_sha256"]
                and array_sha(xyz) == ref["xyz_sha256"],
                "Older trajectory",
            )
        mid = fes.DoubleArray(count - 1)
        for i, item in enumerate(0.5 * (md[:-1] + md[1:])):
            mid.setitem(i, float(item))
        out = fes.DoubleArray(3 * (count - 1))
        t.convertMdValuesToXyzValues(mid, count - 1, out)
        interp = values(out, 3 * (count - 1)).reshape(-1, 3)
        delta = np.linalg.norm(interp - 0.5 * (xyz[:-1] + xyz[1:]), axis=1)
        expect(np.all(delta < 1e-7), "MD interpolation " + title)
        worst = max(worst, float(delta.max()))
        total += count
    expect(total == meta["stations"] and not by_id, "Station count mismatch")
    if previous:
        expect(names == set(previous["wells"]), "Older well list")
    return {
        "wells": n,
        "stations": total,
        "midpoints": total - n,
        "max_midpoint_error_m": worst,
    }


def check_properties(grid, model, shape, previous):
    props = {}
    for cls in ("ContinuousProperty", "DiscreteProperty"):
        for uid in model.uuids(obj_type=cls):
            other = property_api.Property(model, uuid=uid)
            expect(other.title not in props, "Duplicate property")
            props[other.title] = other
    expect(set(props) == {"LITH", "ACTNUM", "PORO", "BULKVOL"}, "Missing properties")
    expect(grid.getValuesPropertyCount() == len(props), "Property count")
    units = {"PORO": "m3/m3", "BULKVOL": "m3"}
    result = {}
    n = math.prod(shape)
    for index in range(len(props)):
        attr = grid.getValuesProperty(index)
        name = attr.getTitle()
        other = props.pop(name)
        expect(
            attr.getUuid() == str(other.uuid) and attr.getValuesCountOfPatch(0) == n,
            "Property patch",
        )
        if name in units:
            expect(
                attr.getUomAsString() == units[name] == other.uom(),
                "Incorrect property units",
            )
            dtype = "<f8"
            data = fes.DoubleArray(n)
            attr.getDoubleValuesOfPatch(0, data)
        else:
            expect(attr.getNullValueOfPatch(0) == -1, "Discrete null")
            dtype = "<i4"
            data = fes.Int32Array(n)
            attr.getInt32ValuesOfPatch(0, data.cast())
        raw = values(data, n, dtype).reshape(shape)
        expect(
            np.array_equal(raw, other.array_ref(), equal_nan=True),
            name + " reader mismatch",
        )
        if previous:
            expect(
                array_sha(raw, dtype) == previous["properties"][name]["sha256"],
                "Older " + name,
            )
        result[name] = raw
    return result


def volumes(m, grid, xyz, props):
    active = props["ACTNUM"] == 1
    expect(np.isin(props["ACTNUM"], (0, 1)).all(), "ACTNUM type")
    expect(np.array_equal(~grid.extract_inactive_mask(), active), "Inactive mask")
    expect(active.sum() == m["active_cells"] > 0, "Active count")
    poro = props["PORO"]
    expect(np.array_equal(np.isfinite(poro), active), "PORO coverage")
    expect(np.all((poro[active] >= 0) & (poro[active] <= 1)), "PORO range")
    expect(
        (props["LITH"][active] == -1).sum() == m["active_lith_missing"],
        "Undefined LITH",
    )
    expect((props["LITH"][~active] == -1).all(), "Inactive LITH")
    stated = grid.volume(property_collection=grid.extract_property_collection())
    expect(
        np.array_equal(stated, props["BULKVOL"]), "Reference rock volume not recovered"
    )
    cp = grid.corner_points()
    nk, nj, ni = active.shape
    for k, j, i in np.ndindex(2, 2, 2):
        expected = xyz[k : k + nk, j : j + nj, i : i + ni]
        expect(np.array_equal(cp[..., k, j, i, :], expected), "KJI corner order")
    dx, dy = np.diff(xyz[0, 0, :, 0]), np.diff(xyz[0, :, 0, 1])
    area = np.outer(dy, dx)
    h = np.diff(xyz[..., 2], axis=0)
    expect(min(dx.min(), dy.min(), h.min()) > 0, "Pillar or thickness reversal")
    mean_h = np.lib.stride_tricks.sliding_window_view(h, (2, 2), axis=(1, 2)).mean(
        axis=(-2, -1)
    )
    integral = area * mean_h
    expect(
        np.allclose(integral, stated, rtol=2e-12, atol=1e-9), "Mean corner thickness"
    )
    # On vertical pillars a single diagonal can bias a non-planar cell.
    # Report that bias separately. Opposite diagonals must recover the integral.
    first = volume.tetra_volumes(cp)
    second = volume.tetra_volumes(cp[..., ::-1, :], off_hand=True)
    symmetric = (first + second) * 0.5
    predict = area * (h[:, 1:, 1:] + h[:, :-1, :-1] - h[:, :-1, 1:] - h[:, 1:, :-1]) / 6
    expect(
        np.allclose(first, integral + predict, rtol=2e-12, atol=1e-9),
        "Unexpected diagonal delta",
    )
    expect(
        np.allclose(symmetric, stated, rtol=2e-12, atol=1e-9), "Opposite diagonal test"
    )

    def sums(v):
        return {
            "bulk_volume_m3": float(v[active].sum()),
            "pore_volume_m3": float((v[active] * poro[active]).sum()),
        }

    ref = sums(stated)
    for key, value in ref.items():
        expect(
            math.isclose(value, m[key], rel_tol=2e-10, abs_tol=1e-7), "Exported " + key
        )
    return {
        "active_cells": int(active.sum()),
        "active_lith_missing": m["active_lith_missing"],
        "reference": ref,
        "one_diagonal": sums(first),
        "opposite_diagonal": sums(second),
        "one_diagonal_max_active_rel": float(
            np.max(np.abs(first[active] / stated[active] - 1))
        ),
        "symmetric_max_abs_m3": float(np.max(np.abs(symmetric - stated))),
    }


def validate(folder, mapping, older):
    m = read(folder / "manifest.json")
    stem = m["stem"]
    expect(
        m["profile"] == "eml" and re.fullmatch(r"model-[a-f0-9]{16}-eml", stem),
        "Profile",
    )
    expect(m["sha256"].keys() == {stem + ".epc", stem + ".h5"}, "Unexpected manifest")

    def files():
        return {k: sha(folder / k) for k in m["sha256"]}

    expect(files() == m["sha256"], "Input hash mismatch")
    epc = folder / (stem + ".epc")
    old = read(older) if older else None
    if old is not None:
        expect(
            old["ok"] and old["complete"] and not old["warnings"],
            "Older report incomplete",
        )
        expect(
            old["source_sha256"]["model-" + m["run_id"] + "-petrel2022.h5"]
            == m["sha256"][stem + ".h5"],
            "Unrelated HDF file",
        )
    repo = fes.DataObjectRepository(str(mapping))
    doc = fes.EpcDocument(str(epc))
    expect(not doc.deserializeInto(repo), "EPC deserialization")
    expect(repo.getIjkGridExplicitRepresentationCount() == 1, "Explicit grid required")
    g = repo.getIjkGridExplicitRepresentation(0)
    ni, nj, nk = g.getICellCount(), g.getJCellCount(), g.getKCellCount()
    expect(m["ijk"] == [ni, nj, nk], "IJK mismatch")
    crs = g.getLocalCrs(0)
    expect(
        not g.isRightHanded() and g.getKDirection() == fes.resqml20__KDirection_down,
        "K direction",
    )
    expect(
        crs.isDepthOriented()
        and crs.getVerticalCrsUnitAsString()
        == crs.getProjectedCrsUnitAsString()
        == "m",
        "CRS units",
    )
    nodes = (nk + 1) * (nj + 1) * (ni + 1)
    xyz = points(g, nodes).reshape(nk + 1, nj + 1, ni + 1, 3)
    if old:
        expect(
            old["grid"]["xyz_sha256"] == array_sha(xyz)
            and old["grid"]["uuid"] == g.getUuid(),
            "Older grid",
        )
    model = rq.Model(str(epc))
    try:
        grid = model.grid()
        expect(
            str(grid.uuid) == g.getUuid() and list(grid.extent_kji) == [nk, nj, ni],
            "Grid identity",
        )
        expect(
            not grid.grid_is_right_handed
            and grid.k_direction_is_down
            and grid.crs.z_inc_down,
            "Grid orientation",
        )
        expect(grid.crs.xy_units == grid.crs.z_units == "m", "Grid units")
        expect(np.array_equal(grid.points_ref(), xyz), "Grid geometry")
        props = check_properties(g, model, (nk, nj, ni), old)
        stats = volumes(m, grid, xyz, props)
        tracks = check_tracks(repo, model, old, m, crs.getUuid())
        expect(not list(repo.getWarnings()), "FESAPI reported warnings")
    finally:
        model.h5_release()
    expect(files() == m["sha256"], "Inputs changed")
    return {
        "files": m["sha256"],
        "run_id": m["run_id"],
        "profile": "eml",
        "versions": {k: version(k) for k in ("fesapi", "resqpy", "numpy")},
        "compared_to_older": sha(older) if older else None,
        "ijk": m["ijk"],
        "nodes": nodes,
        "properties": sorted(props),
        **stats,
        **tracks,
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "mapping", type=Path, help="FESAPI property kind mapping directory"
    )
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "cases", nargs="+", type=Path, help="Each folder contains an eml/ subfolder"
    )
    parser.add_argument(
        "--older", type=Path, help="Optional .readback.json report folder"
    )
    args = parser.parse_args()
    result = {}
    for case in args.cases:
        name = case.name
        expect(name not in result, "Duplicated case")
        older = args.older / (name + ".readback.json") if args.older else None
        report = validate(case.resolve() / "eml", args.mapping.resolve(), older)
        print(
            name,
            report["stations"],
            report["max_midpoint_error_m"],
            report["reference"],
            flush=True,
        )
        result[name] = report
    args.output.write_text(
        json.dumps(result, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )
