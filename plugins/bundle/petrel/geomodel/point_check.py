"""Compare optional Petrel Point Well Data with checked paths, never infer corrections."""

import re
from collections import defaultdict

import numpy as np

from . import _linked, observations

_SIGNATURE = "# petrel point well data format"
_LIMIT_FILES = 8
_LIMIT_ROWS = 100_000
_LIMIT_BYTES = 32 << 20
_THRESHOLD_M = 3.0
_COLUMNS = ("x", "y", "z", "md", "well")
_TOKEN = re.compile(r'(?<!\S)(?:"[^"]*"|[^"\s]+)(?=\s|$)')


def _fold(line):
    return " ".join(line.strip().casefold().split())


def _candidate(path):
    # Do not decode entire unrelated files or follow links. Require a format
    # identifier on line one; a filename such as 'frac' is insufficient.
    if _linked(path) or not path.is_file():
        return False
    with path.open("rb") as stream:
        prefix = stream.read(384)
    enc = "utf-16" if prefix.startswith((b"\xff\xfe", b"\xfe\xff")) else "utf-8-sig"
    first = prefix.decode(enc, errors="replace").partition("\n")[0]
    return _fold(first) == _SIGNATURE


def _header(stream):
    if _fold(stream.readline(384)) != _SIGNATURE:
        raise ValueError("首行格式标识变化，请重新核对井点文件。")
    fields = []
    units = {}
    version = in_header = False
    for number in range(2, 129):
        line = stream.readline(1024)
        if not line or len(line) == 1024:
            break
        key = _fold(line)
        if not key:
            continue
        if key == "end header" and in_header:
            if not version or units != {"x and y direction": "m", "depth": "m"}:
                raise ValueError("需 VERSION 1 且 XY 和深度单位均明确为 m。")
            if not set(_COLUMNS) <= set(fields) or len(fields) != len(set(fields)):
                raise ValueError("需唯一的 X、Y、Z、MD、Well 列，请检查表头。")
            return number, len(fields), [fields.index(k) for k in _COLUMNS]
        if in_header:
            fields.append(key)
        elif key == "begin header":
            in_header = True
        elif key == "version 1" and not version:
            version = True
        elif key.startswith("#"):
            unit = re.fullmatch(r"#\s*unit in (.+?)\s*:\s*(.+)", key)
            if unit:
                axis, value = unit.groups()
                if axis in units:
                    raise ValueError("单位声明重复，请核对原表。")
                units[axis] = value
        else:
            raise ValueError(f"第 {number} 行无法识别，检查版本和表头。")
    raise ValueError("检查 BEGIN HEADER 和 END HEADER 以及表头长度。")


def _rows(path):
    if path.stat().st_size > _LIMIT_BYTES:
        raise ValueError("单个井点文件超过 32 MiB，请在副本中分批核对。")
    grouped = defaultdict(list)
    n = 0
    with observations.open_text(path) as stream:
        number, width, (ix, iy, iz, im, iw) = _header(stream)
        while line := stream.readline(8192):
            number += 1
            if len(line) == 8192:
                raise ValueError(f"第 {number} 行过长。")
            if not line.strip() or line.lstrip().startswith("#"):
                continue
            if n >= _LIMIT_ROWS:
                raise ValueError("单个井点文件超过 10 万条，请在副本中分批核对。")
            fields = _TOKEN.findall(line)
            if len(fields) != width or " ".join(fields).split() != line.split():
                raise ValueError(f"第 {number} 行与表头列数不符。")
            raw = fields[iw]
            name = raw[1:-1] if raw.startswith('"') and raw.endswith('"') else raw
            if not re.fullmatch(r"[\w.-]{1,70}", name):
                raise ValueError(f"第 {number} 行井名格式不匹配。")
            try:
                point = tuple(float(fields[i]) for i in (ix, iy, iz, im))
            except ValueError:
                raise ValueError(f"第 {number} 行需要数值坐标及 MD。") from None
            if point[3] < 0 or not all(abs(v) <= 1e9 for v in point):
                raise ValueError(f"第 {number} 行坐标或 MD 超出范围。")
            grouped[name.upper()].append((*point, number))
            n += 1
    if not grouped:
        raise ValueError("未发现井点记录。")
    return grouped


def _range(values):
    return {"from_md": float(values.min()), "to_md": float(values.max())}


def _profile(sample, delta, distance):
    """One actual peak record per equal MD bin. Empty bins stay empty."""
    depths = sample[:, 3]
    start = float(depths.min())
    end = float(depths.max())
    if start == end:
        return None
    size = min(len(np.unique(depths)), 32)
    bins = np.minimum(((depths - start) / (end - start) * size).astype(int), size - 1)
    peaks = [None] * size
    for i in np.argsort(-distance, kind="stable"):
        index = bins[i]
        if peaks[index] is None:
            peaks[index] = [
                int(sample[i, 4]),
                float(depths[i]),
                float(distance[i]),
                *delta[i].tolist(),
            ]
    return {"from_md": start, "to_md": end, "peaks": peaks}


def _measure(points, track, shift, with_profile):
    md = points[:, 3]
    in_track = (md >= track[0, 0]) & (md <= track[-1, 0])
    report = {
        "rows": len(md),
        "distinct_md": len(np.unique(md)),
        "range": _range(md),
        "matched": int(in_track.sum()),
        "outside": int((~in_track).sum()),
        "outside_range": _range(md[~in_track]) if not in_track.all() else None,
        "constant_xy": len(np.unique(md)) > 1
        and bool((points[:, :2] == points[0, :2]).all()),
        "above": 0,
    }
    if not report["matched"]:
        return report
    # Never clamp the out-of-range rows to the first or last station.
    sample = points[in_track]
    observed = sample[:, :3].copy()
    observed[:, 0] -= shift
    observed[:, 2] *= -1
    measured = sample[:, 3]
    delta = observations.interpolate(track, measured) - observed
    distance = np.linalg.norm(delta, axis=1)
    largest = int(distance.argmax())
    report.update(
        matched_md=len(np.unique(measured)),
        median_m=float(np.median(distance)),
        max_m=float(distance[largest]),
        max_line=int(sample[largest, 4]),
        max_md=float(measured[largest]),
        max_delta_m=delta[largest].tolist(),
        above=int((distance > _THRESHOLD_M).sum()),
    )
    if with_profile:
        report["profile"] = _profile(sample, delta, distance)
    return report


def check_points(source, names, tracks, prefix):
    """Group statistics by file and well; count repetitions without treating them as independent depths."""
    report = {
        "files": [],
        "issues": [],
        "threshold_m": _THRESHOLD_M,
        "rows": 0,
        "wells": 0,
        "matched": 0,
        "unmatched": 0,
        "outside": 0,
        "above": 0,
    }
    details = defaultdict(list)
    paths = []
    for p in source.iterdir():
        if p.suffix.casefold() in {"", ".txt", ".dat", ".asc", ".ptw", ".tsv", ".xyz"}:
            paths.append(p)
    if len(paths) > 1000:
        report["issues"].append(
            "总目录有超过 1,000 个井点候选条目，请按项目分目录后复核。"
        )
        return report, {}
    known = {str(name): tracks[i] for i, name in enumerate(names) if i in tracks}
    seen = profiles = 0
    for path in sorted(paths, key=lambda p: p.name):
        try:
            if not _candidate(path):
                continue
            seen += 1
            if seen > _LIMIT_FILES:
                report["issues"].append(
                    "仅检查了前 8 个井点文件，请在资料副本中分批核对。"
                )
                break
            rows = _rows(path)
            east = np.array([point[0] for group in rows.values() for point in group])
            scaled = observations.normalize_x(east, prefix)
            shift = float(prefix) if not np.array_equal(scaled, east) else 0
        except UnicodeError:
            report["issues"].append(f"{path.name}　请核对文本编码。")
            continue
        except ValueError as ex:
            report["issues"].append(f"{path.name}　{ex}")
            continue
        except OSError:
            report["issues"].append(f"{path.name}　无法读取，请核对文件状态。")
            if len(report["issues"]) > _LIMIT_FILES:
                break
            continue
        stats = {
            "file": path.name,
            "wells": len(rows),
            "rows": len(east),
            "x_shift_m": shift,
            "matched": 0,
            "unmatched": 0,
            "outside": 0,
            "above": 0,
        }
        for name, values in rows.items():
            if name not in known:
                stats["unmatched"] += len(values)
                continue
            result = _measure(np.asarray(values), known[name], shift, profiles < 128)
            if result.get("profile"):
                profiles += 1
            elif "profile" not in result and result.get("matched_md", 0) > 1:
                report["profile_limit"] = True
            details[name].append({"file": path.name, **result})
            for key in ("matched", "outside", "above"):
                stats[key] += result[key]
        report["files"].append(stats)
        for key in ("rows", "matched", "unmatched", "outside", "above"):
            report[key] += stats[key]
    report["wells"] = len(details)
    return report, details
