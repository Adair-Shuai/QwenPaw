"""Compare a GRDECL export with a new copy in the other coordinate system.

Only the new, selected output folder is written. The original model, the
source survey and every Petrel project remain untouched. Requires XTGeo 4.
"""

import hashlib
import json
import runpy
import sys
from argparse import ArgumentParser
from pathlib import Path

import numpy as np

HOME = Path(__file__).resolve().parent
reader = runpy.run_path(str(HOME / "geometry-qa.py"))
sys.path.insert(0, str(HOME.parents[2]))
from integrations.petrel.offline_review import _verify
from plugins.bundle.petrel.geomodel.exchange import grdecl


def rounding_test(path, deck, origin):
    """Predict XTGeo volumes independently from the written decimal precision."""
    import xtgeo

    actual = xtgeo.grid_from_file(deck, fformat="grdecl")
    data = reader["load"](path / "properties.npz")
    active = data["actnum"].T.astype(bool)
    volumes = actual.get_bulk_volume(precision=4).values[active]

    def rounded(v):
        return np.char.mod("%.6f", v).astype(np.float32).astype(float)

    s = reader["load"](path / "surfaces.npz")
    z = reader["load"](path / "grid.npz")["z"].T
    export = json.loads((path / "export.json").read_bytes())
    ox, oy = origin or (0, 0)
    widths = np.diff(rounded((s["x"] + export["prefix_added"]) - ox))
    heights = np.diff(rounded(s["y"] - oy))
    dz = np.diff(rounded(z), axis=2)
    t = (dz[1:, 1:] + dz[1:, :-1] + dz[:-1, 1:] + dz[:-1, :-1]) / 4
    predicted = (widths[:, None, None] * heights[None, :, None] * t)[active]
    gap = np.abs(predicted - volumes)
    result = {
        "max_per_cell_m3": float(gap.max()),
        "max_per_cell_fraction": float((gap / volumes).max()),
    }
    if xtgeo.__version__ == "4.27.0" and result["max_per_cell_fraction"] > 1e-9:
        raise RuntimeError(
            "The measured cell volumes are not explained by float32 rounding."
        )
    return result


def compare(folder, output):
    root = folder.resolve(strict=True)
    original = _verify(root)
    mapped = bool(original["params"]["export"].get("mapaxes"))
    if output.resolve().is_relative_to(root) or root.is_relative_to(output.resolve()):
        raise ValueError("Use a separate directory outside the model.")
    output.mkdir(parents=True, exist_ok=False)
    result = {
        "run_id": original["run_id"],
        "source_deck_sha256": original["hashes"]["model.grdecl"],
        "volume_relative_target": 1e-5,
    }
    s = reader["load"](root / "surfaces.npz")
    z = reader["load"](root / "grid.npz")["z"]
    prop = reader["load"](root / "properties.npz")
    shift = json.loads((root / "export.json").read_bytes())["prefix_added"]
    dest = output / ("model-absolute.grdecl" if mapped else "model-mapaxes.grdecl")
    origin = grdecl(dest, s["x"] + shift, s["y"], z, prop, mapaxes=not mapped)
    for kind in ("absolute", "mapaxes"):
        source = (kind == "mapaxes") == mapped
        deck = root / "model.grdecl" if source else dest
        args = (
            {}
            if source
            else {
                "alternative": dest,
                "origin": "absolute" if mapped else origin,
            }
        )
        raw = reader["readback"](root, **args)
        audit = reader["measure_xtgeo"](root, **args)
        expected = (
            result["source_deck_sha256"]
            if source
            else hashlib.sha256(dest.read_bytes()).hexdigest()
        )
        if audit["deck_sha256"] != expected:
            raise ValueError("Deck changed during verification.")
        passed = all(
            audit[key + "_relative_error"] <= 1e-5
            for key in ("bulk_volume_m3", "pore_volume_m3")
        )
        # Preserve the measured absolute-grid errors for inspection. The
        # MAPAXES grid must independently pass the strict check in both directions.
        if passed or kind == "mapaxes":
            checked = reader["check_with_xtgeo"](root, **args)
            if checked != audit:
                raise ValueError("Inconsistent XTGeo measurements.")
        result[kind] = {
            **raw,
            "xtgeo": audit,
            "volume_target_met": passed,
            "rounding_check": rounding_test(root, deck, audit["grdecl_origin_m"]),
        }
    if _verify(root) != original:
        raise ValueError("Model changed during verification.")
    (output / "precision.json").write_text(
        json.dumps(result, ensure_ascii=False, allow_nan=False, indent=2),
        encoding="utf8",
    )
    return result


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--output", type=Path, required=True)
    p.add_argument("--batch", nargs="+", type=Path, required=True)
    args = p.parse_args()
    for folder in args.batch:
        pair = compare(folder, args.output / folder.name)
        print(
            "checked",
            pair["run_id"],
            "absolute volume target",
            pair["absolute"]["volume_target_met"],
            "MAPAXES",
            pair["mapaxes"]["volume_target_met"],
            "relative errors",
            *(
                pair["mapaxes"]["xtgeo"][name + "_relative_error"]
                for name in ("bulk_volume_m3", "pore_volume_m3")
            ),
            flush=True,
        )
