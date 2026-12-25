"""Verify the native fault interpretation subset of an existing Ocean Map.

Fault identifiers are one-based file ordinals from the modelling export.
Only the original, open 3D sticks are used, never traces or the boundary.
"""

import json
import re
from pathlib import Path
from zipfile import BadZipFile

import numpy as np

from . import _linked, digest

MAX_FAULTS = 512
MAX_OBJECTS = 2048
MAX_POINTS = 3_000_000
MAX_BYTES = 96 * 1024 * 1024


def _require(condition, code, message):
    if not condition:
        raise ValueError(f"[FAULTS_{code}] {message}")


def _checked(path, hashes):
    _require(
        path.is_file() and not _linked(path) and digest(path) == hashes.get(path.name),
        "HASH",
        f"{path.name} 与本次模型归档不符。请核对原导出批次。",
    )
    return path


def _archive(directory, record):
    hashes = record["hashes"]
    export = json.loads(_checked(directory / "export.json", hashes).read_bytes())
    constraints = json.loads(
        _checked(directory / "constraints.json", hashes).read_bytes()
    )
    config = record["params"]["export"]
    batch, group = config["batch_name"], export["batch_sha256"]
    _require(
        record["stage"] == export["stage"] == "export"
        and export["params"] == config
        and re.fullmatch(r"[A-Za-z0-9_-]{1,20}", batch)
        and re.fullmatch("[0-9a-f]{64}", group)
        and export["batch_names"]["Map"] == f"{batch}_Map_{group[:8]}",
        "GROUP",
        "层面交换组与本次导出标识不一致。",
    )
    shift = export["prefix_added"]
    expected_shift = 0
    if config["restore_prefix"]:
        wells = json.loads(_checked(directory / "wells.json", hashes).read_bytes())
        expected_shift = wells["x_prefix"]
    _require(
        type(shift) in (int, float) and abs(shift) <= 1e8 and shift == expected_shift,
        "PREFIX",
        "断层棒坐标带号与本批导出设置不一致。",
    )
    _require(
        constraints["stage"] == "constraints"
        and constraints["sha256"] == hashes["constraints.npz"]
        and (
            "constraints" not in record["params"]
            or constraints["params"] == record["params"]["constraints"]
        ),
        "HASH",
        "第 5 步约束资料与本批归档摘要不符。",
    )
    with np.load(
        _checked(directory / "constraints.npz", hashes), allow_pickle=False
    ) as data:
        points, offsets, ids = data["sticks"], data["offsets"], data["fault_id"]
    _require(
        ids.ndim == 1
        and ids.dtype.kind in "iu"
        and len(ids) <= MAX_OBJECTS
        and points.ndim == 2
        and points.shape[1] == 3
        and points.dtype.kind in "fiu"
        and len(points) <= MAX_POINTS
        and np.isfinite(points).all()
        and offsets.shape == (len(ids) + 1,)
        and offsets.dtype.kind in "iu"
        and offsets[0] == 0
        and offsets[-1] == len(points)
        and np.all((offsets >= 0) & (offsets <= len(points)))
        and np.all(np.diff(offsets.astype(np.int64)) >= 2)
        and type(constraints["sticks"]) is int
        and constraints["sticks"] == len(ids),
        "SHAPE",
        "第 5 步的断层棒坐标、数量或分段索引无效。每根断层棒至少需要两个点。",
    )
    _require(
        type(constraints["faults"]) is int
        and constraints["faults"] >= 0
        and np.all((ids >= 0) & (ids < min(constraints["faults"], 2**31 - 1)))
        and np.all(ids[1:] >= ids[:-1]),
        "ORDER",
        "归档断层序号越界或顺序异常。请复核第 5 步。",
    )
    return batch, group, shift, points, offsets, ids


def _row(stream):
    line = stream.readline(4097)
    _require(line and len(line) <= 4096, "FORMAT", "层面交换文件记录缺失或过长。")
    text = line.rstrip(b"\r\n").decode("utf-8")
    _require(len(text) <= 1024, "FORMAT", "层面交换文件记录过长。")
    return text.split("\t")


def _dimension(text, minimum):
    _require(
        re.fullmatch("[0-9]+", text) and minimum <= int(text) <= MAX_POINTS,
        "FORMAT",
        "层面交换对象维度或点数无效。",
    )
    return int(text)


def _read_map(path, batch, group, shift, points, offsets, ids):
    stick = re.compile(re.escape(batch) + r"_fault([1-9][0-9]*)_stick([1-9][0-9]*)")
    seen, by_fault = set(), {}
    records = used = 0
    _require(
        0 < path.stat().st_size <= MAX_BYTES, "LIMIT", "层面交换文件为空或超过 96 MiB。"
    )
    with path.open("rb") as stream:
        _require(
            _row(stream) == ["UGSciPetrel", "1", f"{batch}_Map_{group[:8]}", group],
            "GROUP",
            "层面交换文件与原导出批次不符。",
        )
        while stream.peek(1):
            header = _row(stream)
            kind = header[0]
            surface = kind == "SURFACE"
            _require(
                kind in ("LINE", "SURFACE", "POINTS")
                and len(header) == (4 if surface else 3),
                "FORMAT",
                "层面交换文件含未知对象或缺少字段。",
            )
            name = header[1]
            _require(
                re.fullmatch(r"[\w. -]{1,100}", name)
                and name.strip() == name
                and name not in (".", "..")
                and name.casefold() not in seen,
                "NAME",
                "层面交换对象名重复或格式不合法。",
            )
            seen.add(name.casefold())
            count = _dimension(header[2], 1 if kind == "POINTS" else 2)
            if surface:
                count *= _dimension(header[3], 2)
            records += count
            _require(
                len(seen) <= MAX_OBJECTS and records <= MAX_POINTS,
                "LIMIT",
                "层面交换文件超过 2048 个对象或 300 万个点。",
            )
            match = stick.fullmatch(name) if kind == "LINE" else None
            if match:
                identifier, number = map(int, match.groups())
                _require(
                    number == used + 1
                    and used < len(ids)
                    and identifier == int(ids[used]) + 1,
                    "ORDER",
                    "断层序号或全局棒号与第 5 步不一致，禁止跳号、重复或重新排序。",
                )
                start, stop = map(int, offsets[used : used + 2])
                _require(stop - start == count, "SHAPE", f"{name} 点数与归档不一致。")
                label = f"{batch}_fault{identifier}"
                stats = by_fault.setdefault(label, {"sticks": 0, "points": 0})
                _require(
                    len(by_fault) <= MAX_FAULTS,
                    "LIMIT",
                    "一次最多交接 512 个断层解释对象。",
                )
                stats["sticks"] += 1
                stats["points"] += count
                used += 1
                first = previous = None
                relief = False
            missing = 0
            for i in range(count):
                fields = _row(stream)
                _require(
                    len(fields) == 3
                    and all(s.isascii() and "_" not in s for s in fields),
                    "FORMAT",
                    "层面交换文件中的坐标列格式不符。",
                )
                if surface and fields[2] == "NA":
                    missing += 1
                    fields.pop()
                point = tuple(map(float, fields))
                _require(
                    all(abs(v) <= 1e8 for v in point),
                    "RANGE",
                    "层面交换坐标非有限或越界。",
                )
                if not match:
                    continue
                # Reproduce the exact six-decimal archive convention, without
                # applying any transform to the file that will reach Petrel.
                x, y, depth = map(float, points[start + i])
                expected = tuple(float(f"{v:.6f}") for v in (x + shift, y, -depth))
                _require(
                    point == expected,
                    "MISMATCH",
                    f"{name} 第 {i+1} 点与第 5 步的归档坐标不符。",
                )
                _require(point != previous, "GEOMETRY", f"{name} 含连续重复点。")
                if first is None:
                    first = point
                relief |= point[2] != first[2]
                previous = point
            if surface:
                _require(count - missing >= 3, "FORMAT", "层面有效格点不足。")
            if match:
                _require(
                    first != previous and relief,
                    "GEOMETRY",
                    f"{name} 首尾闭合或没有高程起伏。",
                )
    _require(
        used == len(ids), "MISMATCH", "层面交换文件缺少归档的断层棒，禁止仅导入一部分。"
    )
    _require(
        used > 0,
        "EMPTY",
        "第 5 步未归档可用断层棒。请复查断层资料后重新建模，或取消断层解释组。",
    )
    return {
        "faults": len(by_fault),
        "sticks": used,
        "points": len(points),
        "by_fault": by_fault,
    }


def fault_exchange(directory: Path, record: dict) -> dict:
    """Expected reply for a Faults projection of the immutable ocean.tsv."""
    try:
        directory = Path(directory)
        batch, group, *archive = _archive(directory, record)
        path = _checked(directory / "ocean.tsv", record["hashes"])
        summary = _read_map(path, batch, group, *archive)
        return {
            "batch": f"{batch}_Faults_{group[:8]}",
            "group_sha256": group,
            "summary": f"FAULT={summary['faults']}",
            "records": summary["points"],
            "fault_summary": summary,
        }
    except (
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        AttributeError,
        OverflowError,
        OSError,
        BadZipFile,
        EOFError,
    ) as exc:
        if isinstance(exc, ValueError) and str(exc).startswith("[FAULTS_"):
            raise
        raise ValueError(
            "[FAULTS_INPUT] 断层棒或层面交换文件格式异常，请核实原导出。"
        ) from exc


def fault_summary(directory: Path, record: dict) -> dict:
    """Summarize the matched archive sticks, excluding traces and boundaries."""
    return fault_exchange(directory, record)["fault_summary"]
