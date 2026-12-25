"""Build an offline comparison of completed, local Petrel model exports.

Requires a local JS build environment (console dependencies) and the same
NumPy/SciPy setup as the workbench. The result needs only a modern browser.
Configuration files, the plugin backend and the Petrel process are not accessed.
"""

from __future__ import annotations

import argparse
import base64
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

HOME = Path(__file__).resolve().parent
ROOT = HOME.parents[1]
sys.path.insert(0, str(ROOT))

from plugins.bundle.petrel.geo_preview import read_preview
from plugins.bundle.petrel.geomodel import STAGES, digest
from plugins.bundle.petrel.geomodel.support import evaluate_support
from plugins.bundle.petrel.geomodel.validation import validate_controls

OCEAN_FILES = {
    "ocean.tsv": "Map",
    "ocean_wells.tsv": "Wells",
    "ocean_grid.tsv": "Grid",
}
EXPORTS = (
    "model.grdecl",
    "properties.csv",
    "ties.csv",
    *OCEAN_FILES,
)


def _json(file: Path):
    return json.loads(file.read_bytes())


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _link(file: Path, root: Path):
    resolved = file.resolve(strict=True)
    if not resolved.is_relative_to(root):
        return None
    return "./" + quote(resolved.relative_to(root).as_posix(), safe="/")


def _verify(folder: Path):
    record = folder / "run.json"
    _require(
        record.is_file()
        and not record.is_symlink()
        and not getattr(record.lstat(), "st_file_attributes", 0) & 0x400,
        "缺少批次回执或文件为链接。",
    )
    document = _json(record)
    _require(
        document.get("stage") == "export"
        and re.fullmatch(r"[a-f0-9]{16}", document["run_id"])
        and re.fullmatch(r"geo-[a-f0-9]{16}", document["dataset"])
        and re.fullmatch(r"[a-f0-9]{64}", document["fingerprint"]),
        "请选择已完成导出的批次。",
    )
    hashes = document["hashes"]
    parent = None
    members = set()
    for name in STAGES:
        ext = [".json"]
        if name not in ("qc", "export"):
            ext.append(".npz")
        for member in [name + k for k in ext] + (
            list(EXPORTS) if name == "export" else []
        ):
            f = folder / member
            members.add(member)
            _require(
                f.is_file()
                and f.resolve(strict=True).parent == folder
                and not f.is_symlink()
                and not getattr(f.lstat(), "st_file_attributes", 0) & 0x400
                and hashes.get(member) == digest(f),
                f"文件校验失败，请复查 {member}。",
            )
        receipt = _json(folder / (name + ".json"))
        _require(
            receipt.get("stage") == name
            and receipt["params"] == document["params"][name]
            and receipt["parent"] == parent,
            f"批次回执不一致，请复查 {name}。",
        )
        if ".npz" in ext:
            _require(receipt["sha256"] == hashes[name + ".npz"], "数组摘要不匹配。")
        parent = hashes[name + ".json"]
    _require(set(hashes) == members, "批次清单和文件类型不匹配。")
    qc = _json(folder / "qc.json")
    _require(qc["passed"] is True, "仅支持通过模型质检的批次。")
    exported = _json(folder / "export.json")
    opts = exported["params"]
    prefix = opts["batch_name"]
    fingerprint = f"Ocean-v1|{qc['parent']}|{prefix}|{opts['restore_prefix']}"
    # This is an independent reconstruction of the exchange identity. Legacy
    # exports omit the key. A different representation of the wells changes
    # all three headers, including the map and grid whose payloads are unchanged.
    tolerance = opts.get("well_tolerance_m", 0)
    _require(
        type(tolerance) in (int, float)
        and (tolerance in (-1, 0) or 0.0001 <= tolerance <= 5),
        "井轨迹导出容差无效。",
    )
    if tolerance:
        fingerprint += f"|well_tolerance_m={tolerance}"
    group = hashlib.sha256(fingerprint.encode("ascii")).hexdigest()
    _require(exported["batch_sha256"] == group, "交接批次与质检回执不匹配。")
    for member, kind in OCEAN_FILES.items():
        batch = f"{prefix}_{kind}_{group[:8]}"
        with (folder / member).open(encoding="utf8") as f:
            header = f.readline(1024).rstrip("\r\n")
        _require(
            header == f"UGSciPetrel\t1\t{batch}\t{group}"
            and exported["batch_names"][kind] == batch,
            f"{member} 交接标识不匹配。",
        )
    return document


def snapshot(title, batch, flow, root, precision_root=None):
    """Read validated outputs only. Never include a session or well names."""
    _require(bool(title.strip()) and len(title) <= 65, "请使用简短的方案名。")
    folder = Path(batch).resolve(strict=True)
    run = _verify(folder)
    qc = _json(folder / "qc.json")
    exported = _json(folder / "export.json")
    preview = read_preview(folder)
    for n, row in enumerate(preview["wells"]):
        row[2] = f"#{n + 1:03}"
    validation = validate_controls(folder)
    coverage = [evaluate_support(folder, r) for r in (1500, 750)]
    for entry in coverage:
        _require(
            entry["active_cells"] == preview["active_count"] == qc["active_cells"]
            and entry["map"]["i"] == preview["i"]
            and entry["map"]["j"] == preview["j"],
            "井控信息与预览不匹配。",
        )
    surface = run["params"]["surfaces"]
    _require(
        _verify(folder) == run,
        "读取期间模型发生变化，请重新导出。",
    )
    links = {
        name: _link(folder / name, root)
        for name in ("model.grdecl", "properties.csv", "ties.csv", "qc.json")
    }
    precision = None
    is_mapped = bool(run["params"]["export"].get("mapaxes"))
    if precision_root is not None:
        directory = Path(precision_root).resolve(strict=True) / folder.name
        variant = directory / (
            "model-absolute.grdecl" if is_mapped else "model-mapaxes.grdecl"
        )
        metrics = directory / "precision.json"
        evidence = _json(metrics)
        imported = evidence["mapaxes"]["xtgeo"]
        absolute = evidence["absolute"]["xtgeo"]
        source, other = (imported, absolute) if is_mapped else (absolute, imported)
        _require(
            evidence["run_id"] == run["run_id"]
            and evidence["source_deck_sha256"] == run["hashes"]["model.grdecl"]
            and source["deck_sha256"] == evidence["source_deck_sha256"]
            and other["deck_sha256"] == digest(variant)
            and absolute["grdecl_origin_m"] is None
            and len(imported["grdecl_origin_m"] or []) == 2
            and all(
                evidence[key]["group"] == exported["batch_sha256"]
                and evidence[key]["checked"] is True
                and evidence[key]["xtgeo"]["nactive"] == qc["active_cells"]
                for key in ("absolute", "mapaxes")
            )
            and all(
                0 <= imported[key + "_relative_error"] <= 1e-5
                for key in ("bulk_volume_m3", "pore_volume_m3")
            ),
            "备用网格与原始批次或精度检查结果不匹配。",
        )
        links["absolute" if is_mapped else "mapaxes"] = _link(variant, root)
        links["precision"] = _link(metrics, root)
        precision = {
            "version": imported["version"],
            "origin": imported["grdecl_origin_m"],
            "values": [
                [
                    r["max_x_error_m"],
                    r["max_y_error_m"],
                    r["bulk_volume_m3_relative_error"],
                    r["pore_volume_m3_relative_error"],
                ]
                for r in (absolute, imported)
            ],
        }
    if flow != "-":
        file = Path(flow)
        _require(
            file.suffix.lower() == ".json" and not file.is_symlink(),
            "请选择已保存的流程 JSON 文件。",
        )
        wf = _json(file)
        _require(
            [item["op"] for item in wf["steps"]]
            == ["geology." + stage for stage in STAGES]
            and all(
                item["params"].get("dataset") == run["dataset"] for item in wf["steps"]
            ),
            "流程未绑定该数据集或包含其他操作。",
        )
        from plugins.bundle.petrel.geomodel import parameters

        for s, step in zip(STAGES, wf["steps"], strict=True):
            opts = {
                k: v
                for k, v in step["params"].items()
                if k not in ("dataset", "checkpoint")
            }
            _require(
                parameters(s, opts) == run["params"][s], f"流程中 {s} 参数不匹配。"
            )
        links["workflow"] = _link(file, root)
    return {
        "title": title,
        "run": run["run_id"],
        "dataset": run["dataset"],
        "series": run["fingerprint"],
        "group": exported["batch_sha256"],
        "links": {k: v for k, v in links.items() if v},
        "precision": precision,
        "mapaxes": is_mapped,
        "track": {
            "stations": exported["well_stations"],
            "tolerance": run["params"]["export"].get("well_tolerance_m", 0),
            "max_error": exported.get("well_station_qc", {}).get("max_station_error_m"),
        },
        "zone": f"{surface['top'].upper()} → {surface['base'].upper()}",
        "method": validation["estimator"],
        "summary": {
            key: qc[key]
            for key in (
                "active_cells",
                "total_cells",
                "inverted_cells",
                "min_cell_thickness_m",
                "porosity_mean",
                "bulk_volume_m3",
                "pore_volume_m3",
                "fault_segments",
            )
        },
        "validation": validation,
        "coverage": coverage,
        "grid": preview,
    }


def build(cases, output: Path, link_root: Path | None = None, precision_root=None):
    _require(1 <= len(cases) <= 8, "请选择 1 至 8 个模型方案。")
    _require(
        output.suffix.lower() == ".html" and not output.exists(),
        "请指定新的 HTML 文件。",
    )
    parent = output.parent.resolve(strict=True)
    root = (link_root or parent).resolve(strict=True)
    _require(root.is_dir(), "请选择最终放置报告的目录。")
    for _, folder, _ in cases:
        _require(
            not any(
                p.is_relative_to(Path(folder).resolve(strict=True))
                for p in (parent, root)
            ),
            "请将报告保存在批次目录之外。",
        )
    node = shutil.which("node")
    _require(node, "需要本机 Node.js 和 console 前端依赖。")
    program = (
        subprocess.run(
            [node, str(HOME / "review" / "build.cjs")],
            capture_output=True,
            timeout=120,
            check=True,
            cwd=ROOT,
            env={**os.environ, "NODE_ENV": "production"},
        )
        .stdout.decode("utf8")
        .replace("\r\n", "\n")
    )
    _require("</script" not in program.lower(), "请核对前端打包内容。")
    models = []
    for title, folder, flow in cases:
        models.append(snapshot(title, folder, flow, root, precision_root))
        print(title, models[-1]["run"], "checked", flush=True)
    _require(len({m["run"] for m in models}) == len(models), "请勿重复选取同一批次。")
    data = json.dumps(
        models, allow_nan=False, separators=(",", ":"), ensure_ascii=False
    ).encode()
    payload = base64.b64encode(gzip.compress(data, compresslevel=6, mtime=0)).decode(
        "ascii"
    )
    signature = base64.b64encode(hashlib.sha256(program.encode()).digest()).decode(
        "ascii"
    )
    text = f"""<!doctype html>
<html lang="zh-CN"><head><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-{signature}'; style-src 'unsafe-inline'; connect-src 'none'; img-src data:; base-uri 'none'; form-action 'none'">
<title>Petrel · 静态地质模型复核</title>
</head><body><main id="model-review"><p role="status">正在读取本机模型…</p></main>
<script type="application/octet-stream" id="batch-data">{payload}</script>
<script>{program}</script>
</body></html>"""
    with output.open("xb") as dest:
        dest.write(text.encode("utf8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--case",
        nargs=3,
        action="append",
        required=True,
        metavar=("TITLE", "BATCH", "FLOW_JSON_OR_DASH"),
    )
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument(
        "--link-root",
        type=Path,
        help="Resolve links relative to this final folder when staging the file elsewhere.",
    )
    parser.add_argument(
        "--precision-root",
        type=Path,
        help="Optional directory containing verified MAPAXES copies by batch folder name.",
    )
    opts = parser.parse_args()
    build(opts.case, opts.output, opts.link_root, opts.precision_root)
