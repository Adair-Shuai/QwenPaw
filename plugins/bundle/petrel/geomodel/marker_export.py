"""Build the optional Tops exchange from a verified export, without changing it."""

import json
import math
import re
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import BadZipFile

import numpy as np

from . import _linked, digest

_MAX_BYTES = 16 * 1024 * 1024
_MAX_ZONES = 64
_MAX_PICKS = 50_000
_ZONE = re.compile(r"d([1-9][0-9]*)-([1-9][0-9]*)")
_HASH = re.compile(r"[0-9a-f]{64}")


def _require(ok, code, message):
    if not ok:
        raise ValueError(f"[TOPS_{code}] {message}")


def _checked(path, hashes):
    _require(
        path.is_file() and not _linked(path) and digest(path) == hashes.get(path.name),
        "HASH",
        f"{path.name} 不存在、为链接或摘要与批次不符。请重新核对原导出。",
    )
    return path


def _settings(directory, record):
    hashes = record["hashes"]
    export = json.loads(_checked(directory / "export.json", hashes).read_bytes())
    surfaces = json.loads(_checked(directory / "surfaces.json", hashes).read_bytes())
    config = record["params"]["export"]
    batch = config["batch_name"]
    group = export["batch_sha256"]
    _require(
        record["stage"] == export["stage"] == "export"
        and export["params"] == config
        and re.fullmatch(r"[A-Za-z0-9_-]{1,20}", batch)
        and _HASH.fullmatch(group)
        and export["batch_names"]["Wells"] == f"{batch}_Wells_{group[:8]}",
        "GROUP",
        "井轨迹批次标识与导出记录不符。",
    )
    _require(
        not any(r.get("horizons") for r in (record, export, surfaces))
        and not any("source_zone" in surfaces[key] for key in ("top", "base")),
        "MAPPING",
        "自定义层位不能按 D 组编号推断分层顺序，请使用原始 D 系列批次。",
    )
    top, base = (record["params"]["surfaces"][k] for k in ("top", "base"))
    _require(
        all(re.fullmatch(r"d[1-7]-1", s) for s in (top, base))
        and top < base
        and surfaces["top"]["zone"] == top
        and surfaces["base"]["zone"] == base,
        "ORDER",
        "模型顶底层序不符，须为从浅到深的 D 系列砂组顶。",
    )
    shift = export["prefix_added"]
    _require(
        math.isfinite(shift)
        and shift
        == (record["params"]["wells"]["x_prefix"] if config["restore_prefix"] else 0),
        "PREFIX",
        "导出井坐标前缀与井头参数不符。",
    )
    qc = export.get("well_station_qc") or {}
    tolerance = config.get("well_tolerance_m", 0)
    _require(
        (tolerance == -1 or 0.0001 <= tolerance <= 5)
        and qc.get("mode") == ("full" if tolerance == -1 else "adaptive")
        and 0 <= qc.get("max_marker_error_m", -1) <= 1e-6
        and 0
        <= qc.get("max_station_error_m", -1)
        <= (1e-6 if tolerance == -1 else tolerance),
        "PRECISION",
        "井轨迹缺少合格的精度验证。请将导出轨迹偏差设为 0.01 米或 -1 全站后重新导出。",
    )
    return export, int(top[1]), int(base[1])


def _picks(directory, hashes, export, first, last):
    with np.load(_checked(directory / "wells.npz", hashes), allow_pickle=False) as f:
        names = f["names"]
    with np.load(_checked(directory / "logs.npz", hashes), allow_pickle=False) as f:
        points, zones = f["markers"], f["zones"]
    _require(
        names.ndim == 1
        and names.dtype.kind == "U"
        and zones.ndim == 1
        and zones.dtype.kind == "U"
        and points.shape == (len(zones), 5)
        and points.dtype.kind in "fiu"
        and len(zones) == export["well_station_qc"]["markers"],
        "SHAPE",
        "原分层点、层名、井序或精度记录数不一致。",
    )
    batch = export["params"]["batch_name"]
    labels = [f"{batch}_{name}" for name in names]
    _require(
        all(
            name and name == name.strip() and re.fullmatch(r"[\w. -]{1,100}", label)
            for name, label in zip(names, labels)
        )
        and len({label.casefold() for label in labels}) == len(labels),
        "NAME",
        "井名为空、重复或含不能写入 Ocean 的字符。",
    )
    # Only the accepted, conflict-free picks in logs.npz are authoritative.
    # Include all observed subhorizons of the base group, not just its top.
    by_zone = defaultdict(dict)
    total = 0
    for name, row in zip(zones, points):
        key = name.lower()
        if not re.match(r"d[0-9]", key):
            continue
        match = _ZONE.fullmatch(key)
        _require(
            match and len(key) <= 24,
            "ZONE",
            f"分层名称 {key[:25]} 无法按 d数字-数字 确定层序。",
        )
        group, sub = map(int, match.groups())
        if not first <= group <= last:
            continue
        idx, md, x, y, depth = map(float, row)
        _require(
            idx.is_integer() and 0 <= idx < len(labels),
            "INDEX",
            f"{key} 的井序号无效。",
        )
        label = labels[int(idx)]
        xyz = (x + export["prefix_added"], y, -depth)
        _require(
            md >= 0 and all(abs(v) <= 1e8 for v in (md, *xyz)),
            "POINT",
            f"{label} {key} 的 MD 或坐标非有限或越界。",
        )
        layer = by_zone[group, sub]
        _require(label not in layer, "DUPLICATE", f"{label} {key} 有重复分层点。")
        layer[label] = (md, *xyz)
        total += 1
        _require(
            total <= _MAX_PICKS and len(by_zone) <= _MAX_ZONES,
            "LIMIT",
            "分层文件最多允许 64 层及 50000 个点。",
        )
    missing = sorted(set(range(first, last + 1)) - {g for g, _ in by_zone})
    _require(
        not missing,
        "EMPTY",
        f"缺少砂组 {', '.join('D' + str(i) for i in missing)} 的真实分层点，不能创建空层。",
    )
    for g in range(first, last + 1):
        _require((g, 1) in by_zone, "EMPTY", f"缺少所选 d{g}-1 砂组顶分层点。")
    return set(labels), {f"d{g}-{s}": by_zone[g, s] for g, s in sorted(by_zone)}


def _serialize(layers, hashes, batch, group):
    count = sum(map(len, layers.values()))
    result = bytearray(
        (
            f"UGSciPetrel\t1\t{batch}_Tops_{group[:8]}\t{group}\n"
            f"TOPS\t{batch}_Tops\t{hashes['ocean_wells.tsv']}\t{hashes['logs.npz']}\t{len(layers)}\t{count}\n"
        ).encode()
    )
    targets = defaultdict(list)
    for zone, layer in layers.items():
        result.extend(f"HORIZON\t{zone}\t{len(layer)}\n".encode())
        for label, point in sorted(layer.items()):
            fields = [f"{v:.10f}" for v in point]
            md, x, y, z = map(float, fields)
            prior = targets[label]
            if prior:
                last_zone, last_md, last_xyz = prior[-1]
                _require(
                    md > last_md and z < last_xyz[2],
                    "INVERTED",
                    f"{label} 的 {last_zone} 至 {zone} 层序倒置或重合，请核对 MD 和垂深。",
                )
            prior.append((zone, md, (x, y, z)))
            result.extend(("\t".join([label, *fields]) + "\n").encode())
            _require(len(result) <= _MAX_BYTES, "SIZE", "分层文件超过 16 MiB。")
    return bytes(result), targets


def _check_survey(stream, label, size, picks):
    """Walk actual rounded TSV stations once, comparing each serialized MD."""
    previous = None
    prev_md = 0.0
    pos = 0
    for n in range(size):
        line = stream.readline(1025)
        try:
            if len(line) > 1024 or b"_" in line:
                raise ValueError
            x, y, z, md = map(float, line.rstrip(b"\r\n").split(b"\t"))
        except ValueError as exc:
            raise ValueError(
                f"[TOPS_STATION] {label} 第 {n + 1} 站缺失或格式有误。"
            ) from exc
        xyz = x, y, z
        _require(
            all(abs(v) <= 1e8 for v in (*xyz, md))
            and (md == 0 if previous is None else md > prev_md),
            "STATION",
            f"{label} 第 {n + 1} 站坐标无效或 MD 未从零严格递增。",
        )
        while pos < len(picks) and picks[pos][1] <= md:
            zone, target, expected = picks[pos]
            actual = xyz
            if previous is not None:
                t = (target - prev_md) / (md - prev_md)
                actual = tuple(a + (b - a) * t for a, b in zip(previous, xyz))
            distance = math.dist(actual, expected)
            _require(
                distance <= 1e-6,
                "POSITION",
                f"{label} {zone} 在 MD {target:g} 米处距交换轨迹 {distance:.9g} 米，超过 1e-6 米。",
            )
            pos += 1
        previous, prev_md = xyz, md
    if pos != len(picks):
        zone, target, _ = picks[pos]
        raise ValueError(
            f"[TOPS_RANGE] {label} {zone} 的 MD {target:g} 米超出交换井轨迹。"
        )


def _verify_wells(path, hashes, export, labels, targets):
    group = export["batch_sha256"]
    title = export["batch_names"]["Wells"]
    _require(path.stat().st_size <= 96 * 1024 * 1024, "SIZE", "原井轨迹超过 96 MiB。")
    seen = set()
    stations = 0
    with _checked(path, hashes).open("rb") as stream:
        _require(
            stream.readline(1025).rstrip(b"\r\n")
            == f"UGSciPetrel\t1\t{title}\t{group}".encode(),
            "GROUP",
            "井轨迹 TSV 组名或批次摘要不匹配。",
        )
        while line := stream.readline(1025):
            kind, label, count = line.decode().rstrip("\r\n").split("\t")
            _require(
                kind == "WELL" and label in labels and label not in seen,
                "WELL",
                f"井轨迹名称 {label[:100]} 重复或未关联到本批井头。",
            )
            seen.add(label)
            n = int(count)
            stations += n
            _require(
                n >= 2 and stations <= 3_000_000 and len(seen) <= 2048,
                "LIMIT",
                "交换井数、测站数或单井轨迹长度不合法。",
            )
            _check_survey(stream, label, n, targets.get(label, ()))
    missing = targets.keys() - seen
    _require(
        not missing, "WELL", f"分层点缺少井轨迹 {', '.join(sorted(missing)[:5])}。"
    )
    _require(
        stations == export["well_stations"], "STATION", "井轨迹总站数与原导出不符。"
    )


def build_markers(directory: Path, record: dict) -> bytes:
    """Return deterministic UTF-8 Tops bytes for an already audited checkpoint."""
    try:
        export, first, last = _settings(directory, record)
        hashes = record["hashes"]
        labels, layers = _picks(directory, hashes, export, first, last)
        payload, targets = _serialize(
            layers, hashes, export["params"]["batch_name"], export["batch_sha256"]
        )
        _verify_wells(directory / "ocean_wells.tsv", hashes, export, labels, targets)
        return payload
    except (
        ValueError,
        KeyError,
        TypeError,
        AttributeError,
        OverflowError,
        OSError,
        BadZipFile,
        EOFError,
    ) as exc:
        if isinstance(exc, ValueError) and str(exc).startswith("[TOPS_"):
            raise
        raise ValueError(
            "[TOPS_INPUT] 井头、分层、轨迹或导出元数据格式错误，请核对原始批次。"
        ) from exc


def marker_summary(payload: bytes) -> dict:
    """Coverage of wells with at least one selected pick, without exposing well IDs."""
    stream = iter(payload.decode().splitlines())
    next(stream)
    _, _, _, _, n_layers, count = next(stream).split("\t")
    horizons = {}
    coverage = Counter()
    for _ in range(int(n_layers)):
        _, zone, size = next(stream).split("\t")
        horizons[zone] = int(size)
        for _ in range(int(size)):
            coverage[next(stream).partition("\t")[0]] += 1
    complete = sum(n == len(horizons) for n in coverage.values())
    missing = {key: len(coverage) - n for key, n in horizons.items()}
    return {
        "horizons": horizons,
        "wells": len(coverage),
        "picks": int(count),
        "complete_wells": complete,
        "incomplete_wells": len(coverage) - complete,
        "missing_pairs": sum(missing.values()),
        "missing_by_horizon": missing,
    }
