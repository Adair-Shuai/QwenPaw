"""Bounded inspection data for a verified local modeling batch."""

import base64
import itertools
import json
import re
from pathlib import Path
from zipfile import BadZipFile

import numpy as np

MAX_BYTES = 2 * 1024 * 1024


def _load(directory, stage, keys, optional=None):
    # Caller verifies the run and hashes. Never read metadata, saved commands,
    # filesystem names or unneeded arrays (in particular, fault sticks).
    with np.load(directory / (stage + ".npz"), allow_pickle=False) as archive:
        arrays = [archive[k] for k in keys]
        if optional:
            arrays.append(archive[optional] if optional in archive.files else None)
        return arrays


def _indices(size, count):
    return np.rint(np.linspace(0, size - 1, min(size, count))).astype(int)


def _sample_axes(mask, budget):
    ny, nx = mask.shape
    scale = min(1.0, (budget / (nx * ny)) ** 0.5)
    ii = _indices(nx, max(2, int(nx * scale)))
    jj = _indices(ny, max(2, int(ny * scale)))
    if not mask[np.ix_(jj, ii)].any():
        # A narrow active strip might otherwise fall between all sample lines.
        y, x = np.argwhere(mask)[0]
        ii = np.union1d(ii, [x])
        jj = np.union1d(jj, [y])
    return ii, jj


def _values(values, valid, precision=None):
    if precision is not None:
        values = values.round(precision)
    result = values.astype(object)
    result[~valid] = None
    return result.ravel().tolist()


def _corners(z, ii, jj):
    """Each displayed cell keeps its own true footprint, including after sampling.

    Node indices are zero-based into x/y. The binary block is C-order [K,J,I]
    in metres, positive down. Shared corners occur only once. Use little-endian
    single precision unless quantization would collapse a thin interval.
    """
    nodes_i = np.union1d(ii, ii + 1)
    nodes_j = np.union1d(jj, jj + 1)
    row, col = np.ix_(nodes_j, nodes_i)
    original = z[:, row, col]
    depths = np.ascontiguousarray(original, dtype="<f4")
    key = "z_f32le"
    if np.any(np.diff(depths, axis=0) <= 0):
        depths = np.ascontiguousarray(original, dtype="<f8")
        key = "z_f64le"
    if not np.isfinite(depths).all():
        raise ValueError()
    return {
        "i": nodes_i.tolist(),
        "j": nodes_j.tolist(),
        key: base64.b64encode(depths).decode("ascii"),
    }


def _overlays(directory, x, y, offsets):
    loc, names = _load(directory, "wells", ["loc", "names"])
    boundary, segments, runs = _load(
        directory, "constraints", ["boundary", "segments"], "segment_offsets"
    )
    if (
        loc.shape != (len(names), 3)
        or names.ndim != 1
        or boundary.ndim != 2
        or boundary.shape[1] < 2
        or len(boundary) < 3
        or segments.shape[1:] != (2, 3)
    ):
        raise ValueError()
    in_map = (
        (x[0] <= loc[:, 0])
        & (loc[:, 0] <= x[-1])
        & (y[0] <= loc[:, 1])
        & (loc[:, 1] <= y[-1])
    )
    heads = np.flatnonzero(in_map)
    wells = []
    for index in heads[_indices(len(heads), 800)]:
        name = str(names[index])
        wells.append(
            [
                *loc[index, :2].round(3).tolist(),
                name if re.fullmatch(r"[\w.-]{1,70}", name) else "",
            ]
        )
    if runs is None:
        runs = np.array([0, len(segments)])
    if (
        runs.shape != offsets.shape
        or runs.dtype.kind not in "iu"
        or runs[0] != 0
        or runs[-1] != len(segments)
        or np.any(runs[1:] < runs[:-1])
    ):
        raise ValueError()
    # Crossing traces are specific to each geological interval. Do not
    # project the traces from one interval into a different K layer.
    faults, pointers = [], [0]
    for start, end in itertools.pairwise(runs):
        ids = _indices(end - start, 1600 // (len(runs) - 1))
        faults.extend(segments[start:end][ids, :, :2].round(3).tolist())
        pointers.append(len(faults))
    return {
        "wells": wells,
        "boundary": boundary[_indices(len(boundary), 1200), :2].round(3).tolist(),
        "faults": faults,
        "fault_offsets": pointers,
        "k_offsets": offsets.tolist(),
        "counts": {
            "wells": len(heads),
            "boundary": len(boundary),
            "faults": len(segments),
        },
    }


def _preview(directory):
    x, y, top, base = _load(directory, "surfaces", ["x", "y", "top", "base"])
    z, columns, offsets = _load(directory, "grid", ["z", "active"], "k_offsets")
    poro, lith, active = _load(directory, "properties", ["poro", "lith", "actnum"])
    nz, ny, nx = active.shape
    if (
        not 1 <= nx <= 200
        or not 1 <= ny <= 200
        or not 1 <= nz <= 32
        or x.shape != (nx + 1,)
        or y.shape != (ny + 1,)
        or not np.all(np.diff(x) > 0)
        or not np.all(np.diff(y) > 0)
        or z.shape != (nz + 1, ny + 1, nx + 1)
        or columns.shape != (ny, nx)
        or top.shape != z[0].shape
        or base.shape != top.shape
        or not np.array_equal(top, z[0])
        or not np.all(np.diff(z, axis=0) > 0)
        or poro.shape != active.shape
        or lith.shape != active.shape
        or active.dtype.kind != "b"
        or columns.dtype.kind != "b"
        or not active.any()
        or (active & ~columns).any()
        or not ((poro[active] > 0) & (poro[active] <= 1)).all()
    ):
        raise ValueError()
    if offsets is None:
        offsets = np.array([0, nz])
    if (
        offsets.ndim != 1
        or len(offsets) < 2
        or offsets.dtype.kind not in "iu"
        or offsets[0] != 0
        or offsets[-1] != nz
        or np.any(offsets[1:] <= offsets[:-1])
    ):
        raise ValueError()
    out = {
        "nx": nx,
        "ny": ny,
        "nz": nz,
        "x": x.tolist(),
        "y": y.tolist(),
        "active_count": int(active.sum()),
        **_overlays(directory, x, y, offsets),
    }
    # Preserve all K layers. I/J are explicit, 1-based indices into the
    # original model. No block averages or invented lithology categories.
    budget = min(6400, 48000 // nz)
    while budget >= 4:
        ii, jj = _sample_axes(active.any(axis=0), budget)
        row, col = np.ix_(jj, ii)
        valid = columns[row, col]
        mask = active[:, row, col]
        levels = sum(z[:, row + b, col + a] for a in (0, 1) for b in (0, 1)) / 4
        # grid.z may pad inactive columns. Never display these as real surfaces.
        lower = sum(base[row + b, col + a] for a in (0, 1) for b in (0, 1)) / 4
        if not np.allclose(levels[-1][valid], lower[valid], rtol=0, atol=1e-6):
            raise ValueError()
        rock = lith[:, row, col]
        out.update(
            i=(ii + 1).tolist(),
            j=(jj + 1).tolist(),
            depth_m=_values(levels, np.broadcast_to(valid, levels.shape), 4),
            porosity_pct=_values(100 * poro[:, row, col], mask, 5),
            lithology=_values(rock, mask & np.isfinite(rock)),
            corner_grid=_corners(z, ii, jj),
        )
        if len(json.dumps(out, allow_nan=False).encode("utf-8")) <= MAX_BYTES:
            return out
        budget //= 2
    raise ValueError()


def read_preview(directory: Path) -> dict:
    """Read only the five pre-verified NPZs. Order is [K,J,I], I fastest."""
    try:
        return _preview(directory)
    except (
        OSError,
        BadZipFile,
        ValueError,
        KeyError,
        TypeError,
        IndexError,
        OverflowError,
        EOFError,
        AttributeError,
    ):
        raise ValueError(
            "预览数据缺失或网格、属性维度不一致，请重新检查当前建模批次。"
        ) from None
