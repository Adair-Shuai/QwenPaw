"""Derive optional Ocean well logs from the accepted stage-three arrays only."""

import io
import json
import re
from pathlib import Path
from zipfile import BadZipFile

import numpy as np

from . import _linked, digest

MAX_BYTES = 64 * 1024 * 1024
MAX_CURVES = 2048
MAX_SAMPLES = 1_000_000
_VERSIONS = (("pros", "PORO", "PROS"), ("lith", "LITH", "LITH_CODE"))


def _require(ok, code, message):
    if not ok:
        raise ValueError(f"[LOGS_{code}] {message}")


def _checked(path, hashes):
    _require(
        path.is_file() and not _linked(path) and digest(path) == hashes.get(path.name),
        "HASH",
        f"{path.name} 与本批次的文件摘要不符。请核实原导出。",
    )
    return path


def _settings(directory, record):
    hashes = record["hashes"]
    export = json.loads(_checked(directory / "export.json", hashes).read_bytes())
    logs = json.loads(_checked(directory / "logs.json", hashes).read_bytes())
    params = record["params"]["export"]
    batch, group = params["batch_name"], export["batch_sha256"]
    _require(
        record["stage"] == export["stage"] == "export"
        and export["params"] == params
        and re.fullmatch(r"[A-Za-z0-9_-]{1,20}", batch)
        and re.fullmatch("[a-f0-9]{64}", group)
        and export["batch_names"]["Wells"] == f"{batch}_Wells_{group[:8]}",
        "GROUP",
        "井轨迹组名或导出批次标识不一致。",
    )
    _require(
        logs["stage"] == "logs"
        and logs["sha256"] == hashes["logs.npz"]
        and (
            "logs" not in record["params"] or logs["params"] == record["params"]["logs"]
        ),
        "HASH",
        "第 3 步的样本摘要或单位决策与归档不一致。请核对测井解释。",
    )
    qc = export.get("well_station_qc") or {}
    tolerance = params.get("well_tolerance_m", 0)
    _require(
        type(tolerance) in (int, float)
        and (tolerance == -1 or 0.0001 <= tolerance <= 5)
        and qc.get("mode") == ("full" if tolerance == -1 else "adaptive")
        and 0
        <= qc.get("max_station_error_m", -1)
        <= (1e-6 if tolerance == -1 else tolerance)
        and 0 <= qc.get("max_marker_error_m", -1) <= 1e-6,
        "PRECISION",
        "井轨迹缺少合格的精度验证。请在导出时选择偏差加密或全部建模站后重新导出。",
    )
    return batch, group, export, logs


def _well_ranges(directory, hashes, export, batch, group):
    with np.load(
        _checked(directory / "wells.npz", hashes), allow_pickle=False
    ) as archive:
        names = archive["names"]
    _require(names.ndim == 1 and names.dtype.kind == "U", "NAME", "归档井名格式无效。")
    labels = [f"{batch}_{name}" for name in names]
    known = set(labels)
    _require(
        len({name.casefold() for name in labels}) == len(names)
        and all(
            n and n == n.strip() and re.fullmatch(r"[\w. -]{1,100}", label)
            for n, label in zip(names, labels)
        ),
        "NAME",
        "归档井名重复、为空或含不支持的字符。",
    )
    path = _checked(directory / "ocean_wells.tsv", hashes)
    _require(path.stat().st_size <= 96 * 1024 * 1024, "SIZE", "井轨迹文件超过 96 MiB。")
    stations, ends = 0, {}
    title = export["batch_names"]["Wells"]
    with path.open("rb") as stream:
        _require(
            stream.readline(1025).rstrip(b"\r\n")
            == f"UGSciPetrel\t1\t{title}\t{group}".encode(),
            "GROUP",
            "井轨迹交换文件与本批次不符。",
        )
        while line := stream.readline(1025):
            kind, label, count = line.decode().rstrip("\r\n").split("\t")
            _require(
                kind == "WELL" and label in known and label not in ends,
                "WELL",
                "井轨迹名称重复或无法关联到归档井。",
            )
            n = int(count)
            stations += n
            _require(
                2 <= n and stations <= 3_000_000 and len(ends) < 2048,
                "STATION",
                "轨迹井数或测站数量不符合交换要求。",
            )
            previous = None
            for _ in range(n):
                row = stream.readline(1025)
                try:
                    if len(row) > 1024 or b"_" in row:
                        raise ValueError
                    x, y, z, md = map(float, row.rstrip(b"\r\n").split(b"\t"))
                except ValueError as exc:
                    raise ValueError(
                        "[LOGS_STATION] 井轨迹测站缺失或格式错误。"
                    ) from exc
                _require(
                    all(abs(v) <= 1e8 for v in (x, y, z, md))
                    and (md == 0 if previous is None else md > previous),
                    "STATION",
                    "井轨迹坐标无效或 MD 未从零严格递增。",
                )
                previous = md
            ends[label] = previous
    _require(
        stations == export["well_stations"], "STATION", "井轨迹测站总数与导出不符。"
    )
    return labels, ends


def _curve_rows(rows, stats, labels, ends, code):
    _require(
        rows.ndim == 2
        and rows.shape[1] == 6
        and rows.dtype.kind in "fiu"
        and np.isfinite(rows).all()
        and type(stats["samples"]) is int
        and stats["samples"] == len(rows),
        "SHAPE",
        f"{code} 数组形状、有效样本数或有限值校验失败。",
    )
    ids, md, values = rows[:, 0], rows[:, 1], rows[:, 5]
    _require(
        np.all((ids >= 0) & (ids < len(labels)) & (ids == np.floor(ids))),
        "WELL",
        f"{code} 样本含无效井序。",
    )
    if code == "PORO":
        # Stage three stores accepted measurements in percent, including
        # any explicit per-well unit decisions. Never infer units here.
        values = values.astype(float) / 100.0
        _require(
            np.all((values > 0) & (values <= 1))
            and np.all(values.astype(np.float32) > 0),
            "PORO",
            "孔隙度必须大于 0、不超过 100%，且写入 Ocean 单精度样本后仍大于 0。",
        )
    else:
        _require(
            np.all((values >= 0) & (values < 1000) & (values == np.floor(values))),
            "LITH",
            "原始岩性编码须为 0 到 999 的整数。",
        )
    order = np.argsort(ids, kind="stable")
    indices, starts = np.unique(ids[order], return_index=True)
    _require(
        type(stats["wells"]) is int and stats["wells"] == len(indices),
        "WELL",
        f"{code} 井数不符或同井出现多条同类曲线。",
    )
    for i, start, stop in zip(indices, starts, [*starts[1:], len(rows)]):
        label = labels[int(i)]
        _require(label in ends, "WELL", f"{code} 有样本未关联本批次井轨迹。")
        ix = order[start:stop]
        depths = md[ix].astype(float)
        _require(
            depths[0] >= 0 and depths[-1] <= ends[label],
            "RANGE",
            f"{code} 测深超出本批次井轨迹。",
        )
        _require(
            np.all(np.diff(depths) > 0),
            "DEPTH",
            f"{code} 同井 MD 重复或未按测深严格递增。",
        )
        yield label, depths, values[ix]


def build_logs(directory: Path, record: dict) -> bytes:
    """Create deterministic UTF-8 exchange bytes without modifying the batch."""
    try:
        batch, group, export, logs = _settings(directory, record)
        hashes = record["hashes"]
        labels, ends = _well_ranges(directory, hashes, export, batch, group)
        with np.load(
            _checked(directory / "logs.npz", hashes), allow_pickle=False
        ) as archive:
            arrays = [
                (key, code, suffix, archive[key]) for key, code, suffix in _VERSIONS
            ]
        samples = sum(len(rows) for _, _, _, rows in arrays)
        _require(samples > 0, "EMPTY", "第 3 步没有可交接的有效孔隙度或岩性样本。")
        _require(samples <= MAX_SAMPLES, "LIMIT", "测井曲线样本总数超过 100 万。")
        versions = []
        total = 0
        for key, code, suffix, rows in arrays:
            curves = list(_curve_rows(rows, logs[key], labels, ends, code))
            total += len(curves)
            _require(total <= MAX_CURVES, "LIMIT", "测井曲线总数超过 2048 条。")
            if curves:
                versions.append((code, suffix, curves, len(rows)))
        data = bytearray(
            (
                f"UGSciPetrel\t1\t{batch}_Logs_{group[:8]}\t{group}\n"
                f"LOGS\t{hashes['ocean_wells.tsv']}\t{hashes['logs.npz']}\t{len(versions)}\t{total}\t{samples}\n"
            ).encode()
        )
        for code, suffix, curves, count in versions:
            data.extend(
                f"CURVE\t{code}\t{batch}_{suffix}\t{len(curves)}\t{count}\n".encode()
            )
            for label, depths, values in curves:
                data.extend(f"WELL\t{label}\t{len(depths)}\n".encode())
                for depth, value in zip(depths, values):
                    text = f"{value:.17g}" if code == "PORO" else str(int(value))
                    data.extend(f"{depth:.17g}\t{text}\n".encode())
                _require(len(data) <= MAX_BYTES, "SIZE", "测井交换文件超过 64 MiB。")
        return bytes(data)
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
        if isinstance(exc, ValueError) and str(exc).startswith("[LOGS_"):
            raise
        raise ValueError(
            "[LOGS_INPUT] 测井、井轨迹或归档元数据格式错误，请复核原批次。"
        ) from exc


def log_summary(payload: bytes) -> dict:
    """Summarize the generated exchange without returning well names or samples."""
    stream = io.BytesIO(payload)
    stream.readline()
    _, _, _, nversions, ncurves, nsamples = stream.readline().split(b"\t")
    names, versions = set(), {}
    for _ in range(int(nversions)):
        _, code, _, wells, samples = stream.readline().split(b"\t")
        versions[code.decode()] = {"wells": int(wells), "samples": int(samples)}
        for _ in range(int(wells)):
            _, name, count = stream.readline().split(b"\t")
            names.add(name)
            for _ in range(int(count)):
                stream.readline()
    return {
        "wells": len(names),
        "curves": int(ncurves),
        "samples": int(nsamples),
        "versions": versions,
    }
