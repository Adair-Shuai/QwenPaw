"""Read-only comparisons of two verified property batches from one dataset."""

import json
import math
import re
from dataclasses import dataclass
from pathlib import Path
from zipfile import BadZipFile, ZipFile
from zlib import error as ZlibError

import numpy as np


@dataclass
class _Model:
    totals: dict
    x: np.ndarray
    y: np.ndarray
    z: np.ndarray
    horizons: tuple
    offsets: tuple
    active: np.ndarray
    poro: np.ndarray
    lith: np.ndarray
    pore: np.ndarray


def _arrays(directory, stage, required, optional=()):
    """Only decode the numeric layers needed, never object arrays or well data."""
    result = {}
    with ZipFile(directory / (stage + ".npz")) as archive:
        names = set(archive.namelist())
        if len(names) != len(archive.infolist()):
            raise ValueError()
        for key in (*required, *optional):
            name = key + ".npy"
            if key in optional and name not in names:
                continue
            info = archive.getinfo(name)
            # Maximum model has 200 x 200 x 32 cells. Check the declared
            # shape before allocating, including for a truncated NPY member.
            with archive.open(info) as stream:
                fmt = np.lib.format
                reader = {
                    (1, 0): fmt.read_array_header_1_0,
                    (2, 0): fmt.read_array_header_2_0,
                }[fmt.read_magic(stream)]
                shape, fortran, dtype = reader(stream)
                if (
                    not 1 <= len(shape) <= 3
                    or not all(1 <= size <= 201 for size in shape)
                    or math.prod(shape) > 33 * 201 * 201
                    or dtype.kind not in "biuf"
                    or dtype.itemsize > 8
                    or stream.tell() + math.prod(shape) * dtype.itemsize
                    != info.file_size
                ):
                    raise ValueError()
                values = np.frombuffer(stream.read(), dtype=dtype)
                result[key] = values.reshape(shape, order="F" if fortran else "C")
    return result


def _record(directory, stage):
    record = json.loads((directory / (stage + ".json")).read_bytes())
    if record.get("stage", stage) != stage:
        raise ValueError()
    return record


def _basis(directory):
    # Do not substitute the engine's default prefix for an unknown datum.
    if not (directory / "wells.json").is_file():
        return None
    wells = _record(directory, "wells")
    prefix = wells.get("params", {}).get("x_prefix")
    recorded = wells.get("x_prefix", prefix)
    if (
        type(prefix) not in (float, int)
        or type(recorded) not in (float, int)
        or not 0 <= prefix <= 1e8
        or recorded != prefix
    ):
        return None
    return prefix


def _axis(values, size):
    if values.dtype.kind not in "fiu" or values.shape != (size + 1,):
        raise ValueError()
    axis = values.astype(np.float64, copy=False)
    widths = np.diff(axis)
    if (
        not np.isfinite(axis).all()
        or not (widths > 0).all()
        or not np.allclose(widths, widths[0], rtol=1e-8, atol=1e-8)
    ):
        raise ValueError()
    return axis


def _layout(meta, grid_info, grid, active):
    nz, ny, nx = active.shape
    for record, name, size in (
        (meta, "nx", nx),
        (meta, "ny", ny),
        (grid_info, "nz", nz),
    ):
        for section in (record, record.get("params", {})):
            if name in section and (
                type(section[name]) is not int or section[name] != size
            ):
                raise ValueError()
    columns = grid["active"]
    if columns.dtype.kind != "b" or columns.shape != (ny, nx):
        raise ValueError()
    order = meta.get("order", ["top", "base"])
    if (
        not isinstance(order, list)
        or not 2 <= len(order) <= 7
        or order[0] != "top"
        or order[-1] != "base"
        or len(set(order)) != len(order)
    ):
        raise ValueError()
    params = meta["params"]
    top, base = params["top"], params["base"]
    if not all(re.fullmatch(r"d[1-7]-1", v) for v in (top, base)) or top >= base:
        raise ValueError()
    middle = [f"d{i}-1" for i in range(int(top[1]) + 1, int(base[1]))]
    honor = params.get("honor_intermediate", False)
    if type(honor) is not bool or order[1:-1] != (middle if honor else []):
        raise ValueError()
    horizons = []
    for name in order:
        zone = params[name] if name in ("top", "base") else name
        item = meta.get(name, {})
        if item.get("zone", zone) != zone:
            raise ValueError()
        # Two source horizons may occupy the same D slot in different mappings.
        mapped = item.get("source_zone")
        if mapped is not None and (not isinstance(mapped, str) or not mapped.strip()):
            raise ValueError()
        horizons.append((zone, mapped))

    split = len(order) > 2
    if split != ("k_offsets" in grid) or split != ("zone_active" in grid):
        raise ValueError()
    offsets = grid.get("k_offsets", np.array([0, nz]))
    masks = grid.get("zone_active", columns[None])
    if (
        offsets.dtype.kind not in "iu"
        or offsets.shape != (len(order),)
        or offsets[0] != 0
        or offsets[-1] != nz
        or np.any(offsets[1:] <= offsets[:-1])
        or masks.dtype.kind != "b"
        or masks.shape != (len(order) - 1, ny, nx)
        or not np.array_equal(masks.any(axis=0), columns)
    ):
        raise ValueError()
    intervals = grid_info.get("intervals")
    if intervals is not None and len(intervals) != len(masks):
        raise ValueError()
    for i, mask in enumerate(masks):
        lo, hi = map(int, offsets[i : i + 2])
        if (active[lo:hi] & ~mask).any():
            raise ValueError()
        if intervals is not None:
            segment = intervals[i]
            if (
                segment["top"] != horizons[i][0]
                or segment["base"] != horizons[i + 1][0]
                or segment["first_k"] != lo + 1
                or segment["last_k"] != hi
            ):
                raise ValueError()
    return tuple(horizons), tuple(map(int, offsets))


def _model(directory):
    meta = _record(directory, "surfaces")
    surfaces = _arrays(directory, "surfaces", ("x", "y"))
    grid = _arrays(directory, "grid", ("z", "active"), ("k_offsets", "zone_active"))
    props = _arrays(directory, "properties", ("actnum", "poro", "lith"))
    active, phi, lith = (props[k] for k in ("actnum", "poro", "lith"))
    nz, ny, nx = active.shape
    if (
        not 1 <= nx <= 200
        or not 1 <= ny <= 200
        or not 1 <= nz <= 32
        or active.dtype.kind != "b"
        or phi.dtype.kind != "f"
        or lith.dtype.kind not in "fiu"
        or phi.shape != active.shape
        or lith.shape != active.shape
        or np.isinf(phi).any()
        or not np.array_equal(active, np.isfinite(phi))
        or np.isinf(lith).any()
        or np.any(np.isfinite(lith) & ~active)
    ):
        raise ValueError()
    rock = lith[np.isfinite(lith)]
    if (
        (rock < 0).any()
        or (rock >= 1000).any()
        or not np.equal(rock, np.floor(rock)).all()
    ):
        raise ValueError()
    valid = phi[active]
    if np.any((valid <= 0) | (valid > 1)):
        raise ValueError()
    x, y = _axis(surfaces["x"], nx), _axis(surfaces["y"], ny)
    z = grid["z"]
    if (
        z.shape != (nz + 1, ny + 1, nx + 1)
        or z.dtype.kind not in "fiu"
        or not np.isfinite(z).all()
    ):
        raise ValueError()
    horizons, offsets = _layout(meta, _record(directory, "grid"), grid, active)
    dz = np.diff(z.astype(np.float64, copy=False), axis=0)
    if not (dz > 0).all():
        raise ValueError()
    # Vertical pillars: integrate the four corner thicknesses, as in model QC.
    bulk = (dz[:, 1:, 1:] + dz[:, :-1, 1:] + dz[:, 1:, :-1] + dz[:, :-1, :-1]) / 4
    bulk *= (x[1] - x[0]) * (y[1] - y[0])
    if not (bulk > 0).all() or not np.isfinite(bulk).all():
        raise ValueError()
    pore = np.multiply(bulk, phi, out=np.zeros_like(bulk), where=active)
    totals = {
        "nx": nx,
        "ny": ny,
        "nz": nz,
        "top": horizons[0][0],
        "base": horizons[-1][0],
        "x_prefix": _basis(directory),
        "active_cells": int(valid.size),
        "bulk_volume_m3": float(bulk[active].sum()),
        "pore_volume_m3": float(pore.sum()),
        "porosity_mean": float(valid.mean(dtype=np.float64)) if valid.size else None,
        "missing_lith": int(np.isnan(lith[active]).sum()),
    }
    return _Model(totals, x, y, z, horizons, offsets, active, phi, lith, pore)


def _differences(a, b):
    reasons = []
    if None in (a.totals["x_prefix"], b.totals["x_prefix"]):
        reasons.append("横坐标带号基准缺失或不一致，无法确认两批坐标对应。")
    elif a.totals["x_prefix"] != b.totals["x_prefix"]:
        reasons.append("两批横坐标带号基准不同。")
    if a.horizons != b.horizons:
        reasons.append("顶底层位、中间层位或层位映射不同。")
    if a.active.shape != b.active.shape:
        reasons.append("I、J、K 方向的网格数量不同。")
    if not np.array_equal(a.x, b.x) or not np.array_equal(a.y, b.y):
        reasons.append("平面网格坐标或覆盖范围不同。")
    if a.offsets != b.offsets:
        reasons.append("各层段对应的 K 层范围不同。")
    if a.z.shape == b.z.shape and not np.array_equal(a.z, b.z):
        reasons.append("K 层界面的角点深度不同。")
    return reasons


def _summary(a, b, index):
    old, new = a.active[index], b.active[index]
    common = old & new
    added, removed = new & ~old, old & ~new
    left, right = a.poro[index][common], b.poro[index][common]
    change = (right.astype(np.float64) - left.astype(np.float64)) * 100
    absolute = np.abs(change)
    # Avoid treating 20% - 19% as a change greater than one percentage point.
    margin = max(np.finfo(left.dtype).eps, np.finfo(right.dtype).eps) * 100
    rock_a, rock_b = a.lith[index][common], b.lith[index][common]
    known_a, known_b = np.isfinite(rock_a), np.isfinite(rock_b)
    both = known_a & known_b
    before = float(a.pore[index][common].sum())
    after = float(b.pore[index][common].sum())
    gained = float(b.pore[index][added].sum())
    lost = float(a.pore[index][removed].sum())
    return {
        "common_cells": int(change.size),
        "added_cells": int(added.sum()),
        "removed_cells": int(removed.sum()),
        "porosity_reference": float(left.mean(dtype=np.float64)) if left.size else None,
        "porosity_current": float(right.mean(dtype=np.float64)) if right.size else None,
        "porosity_delta_pp": float(change.mean()) if change.size else None,
        "porosity_abs_mean_pp": float(absolute.mean()) if change.size else None,
        "porosity_abs_max_pp": float(absolute.max()) if change.size else None,
        "porosity_gt_1pp": int((absolute > 1 + margin).sum()),
        "lith_compared": int(both.sum()),
        "lith_changed": int((both & (rock_a != rock_b)).sum()),
        "lith_missing_reference": int((~known_a & known_b).sum()),
        "lith_missing_current": int((known_a & ~known_b).sum()),
        "lith_missing_both": int((~known_a & ~known_b).sum()),
        "pore_common_reference_m3": before,
        "pore_common_current_m3": after,
        "pore_common_delta_m3": after - before,
        "pore_added_m3": gained,
        "pore_removed_m3": lost,
        "pore_delta_m3": math.fsum([after, -before, gained, -lost]),
    }


def compare_models(reference: Path, current: Path) -> dict:
    """Compare full arrays after the caller verifies source identity and hashes."""
    try:
        with np.errstate(over="raise", invalid="raise", divide="raise"):
            a, b = _model(reference), _model(current)
            reasons = _differences(a, b)
            result = {
                "reference": a.totals,
                "current": b.totals,
                "comparable": not reasons,
                "reasons": reasons,
                "comparison": None,
                "layers": [],
            }
            if not reasons:
                result["comparison"] = _summary(a, b, slice(None))
                result["layers"] = [
                    {"k": k + 1, **_summary(a, b, k)} for k in range(a.active.shape[0])
                ]
            json.dumps(result, allow_nan=False)
            return result
    except (
        OSError,
        BadZipFile,
        ZlibError,
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        ArithmeticError,
        AttributeError,
        EOFError,
        RuntimeError,
    ):
        raise ValueError(
            "批次缓存中的坐标、分层、掩码或属性无效，请复核原批次。"
        ) from None
