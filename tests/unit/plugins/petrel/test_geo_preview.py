"""Numerical readback and size bounds for the local grid inspector."""

import base64
import json

import numpy as np
import pytest

from plugins.bundle.petrel.geo_preview import MAX_BYTES, read_preview
from plugins.bundle.petrel.geomodel.geometry import grid


def model(directory, nx=32, ny=21, nz=5):
    x = np.linspace(412000.0, 413600.0, nx + 1)
    y = np.linspace(4562000.0, 4563000.0, ny + 1)
    xx, yy = np.meshgrid(x, y)
    top = 980.0 + (xx - x[0]) * 0.09 + 22.0 * np.sin((yy - y[0]) / 151.0)
    base = top + 60.0 + 18.0 * np.cos((xx - x[0]) / 195.0)
    surfaces = {
        "x": x,
        "y": y,
        "top": top,
        "base": base,
        "top_support": np.ones(top.shape, bool),
        "base_support": np.ones(top.shape, bool),
    }
    mask = np.ones((ny, nx), bool)
    mask[:2, :5] = False
    boundary = np.array(
        [
            [412000, 4562100, 0],
            [412200, 4562000, 0],
            [413600, 4562000, 0],
            [413600, 4563000, 0],
            [412000, 4563000, 0],
            [412000, 4562100, 0],
        ],
        float,
    )
    segments = np.array([[[412600, 4562100, 1000], [412950, 4562850, 1050]]], float)
    constraints = {"mask": mask, "boundary": boundary, "segments": segments}
    layers, _ = grid(
        None,
        {"surfaces": surfaces, "constraints": constraints, "meta": {"surfaces": {}}},
        {"nz": nz, "min_thickness": 1.0},
    )
    k, j, i = np.indices((nz, ny, nx))
    active = np.repeat(layers["active"][None, :, :], nz, axis=0)
    active[-1, -1, -1] = False
    poro = np.where(
        active, 0.17 + k * 0.002 + 0.05 * np.sin(i / 6) * np.cos(j / 5), np.nan
    )
    lith = np.where(active, 1 + (i // 4 + j // 9 + k) % 5, np.nan)
    lith[0, -1, 0] = np.nan
    np.savez_compressed(directory / "surfaces.npz", **surfaces)
    np.savez_compressed(directory / "grid.npz", **layers)
    np.savez_compressed(directory / "constraints.npz", **constraints)
    np.savez_compressed(
        directory / "properties.npz", actnum=active, poro=poro, lith=lith
    )
    np.savez_compressed(
        directory / "wells.npz",
        names=np.array(["W-A", "W-B", "井-3", "outside", "../secret"]),
        loc=np.array(
            [
                [412200, 4562400, 0],
                [412900, 4562200, 0],
                [413300, 4562700, 0],
                [400000, 4500000, 0],
                [413000, 4562300, 0],
            ],
            float,
        ),
    )
    return layers, active, poro, lith


def test_preview_samples_actual_model_cell_centers_and_keeps_missing_values(tmp_path):
    grid_data, active, poro, lith = model(tmp_path)
    data = read_preview(tmp_path)
    encoded = json.dumps(data, allow_nan=False)
    assert str(tmp_path) not in encoded and "secret" not in encoded
    assert data["active_count"] == int(active.sum())
    assert len(data["wells"]) == 4 and data["wells"][0][2] == "W-A"
    assert data["faults"] == [[[412600, 4562100], [412950, 4562850]]]
    assert data["boundary"][0] == data["boundary"][-1]
    assert data["i"] == list(range(1, 33)) and data["j"] == list(range(1, 22))
    depth = np.array(data["depth_m"], float).reshape((6, 21, 32))
    z = grid_data["z"]
    expected = (z[:, :-1, :-1] + z[:, 1:, :-1] + z[:, :-1, 1:] + z[:, 1:, 1:]) / 4
    expected[:, ~grid_data["active"]] = np.nan
    np.testing.assert_allclose(depth, expected, atol=0.000051, rtol=0, equal_nan=True)
    np.testing.assert_allclose(
        np.array(data["porosity_pct"], float),
        100 * poro.ravel(),
        atol=0.0000051,
        rtol=0,
        equal_nan=True,
    )
    np.testing.assert_equal(np.array(data["lithology"], float), lith.ravel())
    assert data["porosity_pct"][-1] is None and data["depth_m"][-1] is not None
    assert (
        data["lithology"][20 * 32] is None and data["porosity_pct"][20 * 32] is not None
    )


def _verify_corners(data, source):
    vertices = data["corner_grid"]
    rows, cols = vertices["j"], vertices["i"]
    for axis, nodes in [("i", cols), ("j", rows)]:
        expected = {node for cell in data[axis] for node in (cell - 1, cell)}
        assert nodes == sorted(expected)
    raw = base64.b64decode(vertices["z_f32le"], validate=True)
    z = np.frombuffer(raw, dtype="<f4").reshape((data["nz"] + 1, len(rows), len(cols)))
    jj, ii = np.ix_(rows, cols)
    np.testing.assert_array_equal(z, source[:, jj, ii].astype("<f4"))


def test_volume_keeps_shared_nodes_from_actual_k_interfaces(tmp_path):
    geometry, _, _, _ = model(tmp_path)
    # Deliberately non-proportional K intervals rule out reconstruction from
    # just top and base, or extrusion of column-center values.
    z = geometry["z"]
    z[1] = z[0] + (z[1] - z[0]) * 0.23
    np.savez_compressed(tmp_path / "grid.npz", **geometry)
    data = read_preview(tmp_path)
    _verify_corners(data, z)


def test_volume_preserves_thin_intervals_at_large_depth(tmp_path):
    geometry, _, _, _ = model(tmp_path)
    z = geometry["z"]
    z[1] = z[0] + 1e-5
    np.savez_compressed(tmp_path / "grid.npz", **geometry)
    data = read_preview(tmp_path)
    raw = base64.b64decode(data["corner_grid"]["z_f64le"], validate=True)
    np.testing.assert_array_equal(np.frombuffer(raw, dtype="<f8").reshape(z.shape), z)


def test_preview_bounds_largest_grid_preserves_original_ijk(tmp_path):
    geometry, _, poro, lith = model(tmp_path, 200, 200, 32)
    data = read_preview(tmp_path)
    _verify_corners(data, geometry["z"])
    assert len(json.dumps(data, allow_nan=False).encode()) <= MAX_BYTES
    assert data["nz"] == 32 and len(data["i"]) < 200
    js, is_ = np.ix_(np.array(data["j"]) - 1, np.array(data["i"]) - 1)
    np.testing.assert_allclose(
        np.array(data["porosity_pct"], float),
        100 * poro[:, js, is_].ravel(),
        atol=0.0000051,
        rtol=0,
        equal_nan=True,
    )
    np.testing.assert_equal(
        np.array(data["lithology"], float), lith[:, js, is_].ravel()
    )


def test_preview_errors_do_not_expose_local_paths(tmp_path):
    model(tmp_path)
    np.savez(
        tmp_path / "grid.npz", active=np.ones((12, 9), bool), z=np.zeros((4, 9, 4))
    )
    with pytest.raises(ValueError) as caught:
        read_preview(tmp_path)
    assert str(tmp_path) not in str(caught.value)
    with pytest.raises(ValueError) as caught:
        read_preview(tmp_path / "not-here")
    assert str(tmp_path) not in str(caught.value)


def test_preview_keeps_fault_traces_in_their_own_intervals(tmp_path):
    layers, _, _, _ = model(tmp_path)
    np.savez_compressed(tmp_path / "grid.npz", **layers, k_offsets=np.array([0, 2, 5]))
    with np.load(tmp_path / "constraints.npz", allow_pickle=False) as a:
        constraints = dict(a)
    np.savez_compressed(
        tmp_path / "constraints.npz", **constraints, segment_offsets=np.array([0, 0, 1])
    )
    data = read_preview(tmp_path)
    assert data["k_offsets"] == [0, 2, 5]
    assert data["fault_offsets"] == [0, 0, 1]
    assert len(data["faults"]) == 1
    with np.load(tmp_path / "constraints.npz", allow_pickle=False) as a:
        constraints = dict(a)
    constraints.update(
        segments=np.empty((0, 2, 3)), segment_offsets=np.array([0, 0, 0])
    )
    np.savez_compressed(tmp_path / "constraints.npz", **constraints)
    assert read_preview(tmp_path)["faults"] == []
