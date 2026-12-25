"""Read tabular source observations. Internal XYZ = east, north, TVDSS positive down, m."""

import codecs
import hashlib
import json
import re
from collections import Counter, defaultdict

import numpy as np

ALIASES = {
    "井头": ("wellheads", "wellhead", "井口"),
    "井轨迹": ("trajectories", "surveys", "deviation", "井斜"),
    "测井解释": ("logs", "petrophysics", "porosity", "测井"),
    "测井（岩性）": ("lithology", "lith", "岩性", "测井(岩性)"),
    "分层": ("tops", "welltops", "井分层"),
    "顶面构造": ("surfaces", "depthsurfaces", "构造面"),
}
FIELDS = {
    "wellname": ("well", "name", "井名", "井号"),
    "x": ("xcorrd", "xcoord", "easting", "东坐标"),
    "y": ("ycorrd", "ycoord", "northing", "北坐标"),
    "kb": ("rkb", "kbelevation", "补心海拔"),
    "md": ("depth", "测深", "井深"),
    "incl": ("inc", "inclination", "井斜", "井斜角"),
    "azim": ("az", "azi", "azimuth", "方位", "方位角"),
    "surface": ("horizon", "formation", "top", "层位"),
    "pros": ("poro", "porosity", "孔隙度"),
    "lith": ("lithology", "facies", "岩性"),
}


def open_text(path):
    with path.open("rb") as f:
        sample = f.read(2048)
    if sample.startswith((b"\xff\xfe", b"\xfe\xff")):
        encoding = "utf-16"
    else:
        try:
            # The sample can end in the middle of a multibyte character.
            codecs.getincrementaldecoder("utf-8-sig")().decode(sample, final=False)
            encoding = "utf-8-sig"
        except UnicodeDecodeError:
            encoding = "gb18030"
    return path.open("r", encoding=encoding)


def fields(line):
    result = []
    for word in line.strip().lstrip("#").replace(",", " ").lower().split():
        if re.search(r"(?:feet|foot|ft|rad|radian|fraction|v/v|毫秒|英尺|弧度)", word):
            raise ValueError(f"不支持的单位 {word}，请先核实米、角度和百分数。")
        word = re.sub(r"(?:[_-]m|[（(\[](?:m|米|deg|°|%)[）)\]]|[%°])$", "", word)
        token = re.sub(r"[-_]", "", word)
        result.append(
            next((key for key, aliases in FIELDS.items() if token in aliases), token)
        )
    return result


def depth_header(path, line):
    """Require the physical quantity in the final header column; names alone do not identify depth."""
    raw = line.lower()
    head = fields(raw)
    if (
        len(line) >= 4096
        or any(token in raw for token in ("time", "twt", "时间", "时域", "毫秒"))
        or not re.search(
            r"(?:\bdepth|tvdss|深度)(?:[_-]m|[（(\[](?:m|米)[）)\]])?\s*$", raw
        )
        or head[-3:-1] != ["x", "y"]
    ):
        raise ValueError(f"{path.name} 缺少米制 X Y depth 列，禁止读取时间域。")
    return head


def folder(source, suffix):
    def label(path):
        return re.sub(r"[\s_-]", "", path.name.split("、")[-1].lower())

    choices = [
        p
        for p in source.iterdir()
        if p.is_dir() and label(p) in (suffix, *ALIASES[suffix])
    ]
    if len(choices) != 1:
        raise ValueError(f"需要唯一的 {suffix} 文件夹。")
    return choices[0]


def tables(path):
    files = sorted(
        f
        for f in path.iterdir()
        if f.is_file() and f.suffix.lower() in (".txt", ".tsv", ".csv")
    )
    if not files:
        raise ValueError(f"{path.name} 没有 TXT/TSV/CSV 数据。")
    return files


def _porosity_heading(line):
    """Only a unit attached to column two may set a per-well conversion."""
    line = re.sub(r"^\s*#\s*", "", line)
    line = re.sub(
        r"^(\s*[^\s,]+[,\s]+(?:pros|poro|porosity|孔隙度))\s+(?=[(（\[])",
        r"\1",
        line,
        flags=re.IGNORECASE,
    )
    matches = list(re.finditer(r"[^\s,]+", line))
    if len(matches) < 2:
        return line, None
    token = matches[1]
    label = token.group()
    unit = re.fullmatch(
        r"(pros|poro|porosity|孔隙度)(\(([^()]*)\)|\[([^\[\]]*)\]|（([^（）]*)）)",
        label,
        flags=re.IGNORECASE,
    )
    if not unit:
        return line, "percent" if "%" in label else None
    marker = next(v for v in unit.groups()[2:] if v is not None).casefold()
    if marker in ("v/v", "fraction", "小数"):
        policy = "fraction"
    elif marker in ("%", "％", "percent", "百分数"):
        policy = "percent"
    else:
        raise ValueError("孔隙度单位无法识别，请在第二列表头明确标注 % 或 v/v。")
    return line[: token.start()] + unit[1] + line[token.end() :], policy


def matrix(path, columns, *, read_unit=False):
    with open_text(path) as f:
        line = f.readline()
        if read_unit:
            line, unit = _porosity_heading(line)
        header = fields(line)
        if header[: len(columns)] != columns:
            raise ValueError(f"{path.name} 缺少约定的列 {columns}。")
        result = np.loadtxt(
            f,
            ndmin=2,
            usecols=range(len(columns)),
            delimiter="," if "," in line else None,
        )
        return (result, unit) if read_unit else result


def normalize_x(values, prefix):
    x = np.asarray(values, dtype=float)
    if prefix and x.size:
        has_prefix = x > prefix / 2
        if np.any(has_prefix) and not np.all(has_prefix):
            raise ValueError("同一数据表中混用了带前缀和不带前缀的 X 坐标。")
        if np.all(has_prefix):
            return x - prefix
    return x


def wells(src, ctx, p):
    files = tables(folder(src, "井头"))
    merged = [f for f in files if "合" in f.stem or f.stem.lower() in ("all", "merged")]
    if len(merged) > 1:
        raise ValueError("存在多个井头合并表，无法确定主表。")
    seen = {}
    duplicates = 0
    for path in merged or files:
        with open_text(path) as f:
            if fields(f.readline())[:4] != ["wellname", "x", "y", "kb"]:
                raise ValueError(
                    f"{path.name} 井头列应为 WellName X-Corrd Y-Corrd KB。"
                )
            for line in f:
                if not line.strip():
                    continue
                name, x, y, kb, *_ = line.replace(",", " ").split()
                name = name.upper()
                if not re.fullmatch(r"[\w.-]{1,70}", name):
                    raise ValueError("井名含不支持的字符或超过 70 字。")
                xyz = (float(x), float(y), float(kb))
                if name in seen:
                    if seen[name] != xyz:
                        raise ValueError(f"{name} 井口或 KB 重复且冲突。")
                    duplicates += 1
                seen[name] = xyz
    if not seen or not np.isfinite(list(seen.values())).all():
        raise ValueError("缺少有效的井口 XY 或 KB。")
    loc = np.array(list(seen.values()))
    norm = normalize_x(loc[:, 0], p["x_prefix"])
    removed = float(p["x_prefix"]) if not np.array_equal(loc[:, 0], norm) else 0.0
    loc[:, 0] = norm
    collisions = defaultdict(list)
    for name, row in zip(seen, loc):
        collisions[tuple(row[:2])].append(name)
    groups = [v for v in collisions.values() if len(v) > 1]
    return {"names": np.array(list(seen)), "loc": loc}, {
        "wells": len(seen),
        "x_prefix": removed,
        "ignored_split_tables": len(files) - len(merged or files),
        "duplicates": duplicates,
        "shared_xy": len(groups),
        "shared_xy_examples": groups[:10],
        "x_m": [float(norm.min()), float(norm.max())],
        "y_m": [float(loc[:, 1].min()), float(loc[:, 1].max())],
    }


def minimum_curvature(stations, head):
    """Tangential directions use grid azimuth clockwise from north; integrate each arc."""
    md, inc, az = stations.T
    dip, azi = np.radians((inc, az))
    direction = np.column_stack(
        (np.sin(dip) * np.sin(azi), np.sin(dip) * np.cos(azi), np.cos(dip))
    )
    cosine = np.sum(direction[:-1] * direction[1:], axis=1)
    bend = np.arccos(np.clip(cosine, -1, 1))
    if np.any(bend > np.pi - 1e-6) or np.any(np.diff(md) <= 0):
        raise ValueError("轨迹有折返 180° 或非递增 MD。")
    ratio = np.ones_like(bend)
    mask = bend > 1e-8
    ratio[mask] = 2 * np.tan(bend[mask] / 2) / bend[mask]
    delta = (direction[:-1] + direction[1:]) * (np.diff(md) * ratio / 2)[:, None]
    xyz = np.vstack((np.zeros(3), np.cumsum(delta, axis=0)))
    xyz += np.array([head[0], head[1], -head[2]])
    return np.column_stack((md, xyz))


def trajectories(src, ctx, p):
    names = ctx["wells"]["names"]
    loc = ctx["wells"]["loc"]
    root = folder(src, "井轨迹")
    group = next(
        (
            d
            for d in root.iterdir()
            if d.is_dir() and d.name.lower() in ("合计", "all", "merged")
        ),
        root,
    )
    files = tables(group)
    paths = {f.stem.upper(): f for f in files}
    if len(paths) != len(files):
        raise ValueError("同井存在多份轨迹。")
    dropped = Counter()
    tracks = []
    pad = duplicates = 0
    for index, name in enumerate(names):
        if name not in paths:
            continue
        data = matrix(paths[name], ["md", "incl", "azim"])
        md, inc, az = data.T
        keep = (
            np.isfinite(data).all(axis=1)
            & (md >= 0)
            & (inc >= 0)
            & (inc <= 180)
            & (az >= 0)
            & (az <= 360)
        )
        if not np.all(keep):
            dropped[str(name)] = int((~keep).sum())
        data = data[keep]
        if len(data) < 2:
            continue
        # Exact repeated records are harmless. Never sort away a reversed survey.
        repeated = np.all(np.diff(data, axis=0) == 0, axis=1)
        duplicates += int(repeated.sum())
        data = data[np.r_[True, ~repeated]]
        if data[0, 0] > 0:
            pad += 1
            data = np.vstack(([0.0, 0.0, 0.0], data))
        if len(data) < 2:
            continue
        try:
            tracks.append((index, minimum_curvature(data, loc[index])))
        except ValueError as exc:
            raise ValueError(f"{name} {exc}") from exc
    if not tracks:
        raise ValueError("没有与井头匹配的有效轨迹。")
    track = np.vstack([a for _, a in tracks])
    return {
        "track": track,
        "ids": np.array([i for i, _ in tracks]),
        "bounds": np.cumsum([0] + [len(a) for _, a in tracks]),
    }, {
        "trajectories": len(tracks),
        "stations": len(track),
        "unmatched": len(names) - len(tracks),
        "invalid_stations": sum(dropped.values()),
        "invalid_by_well": dict(dropped.most_common(10)),
        "vertical_start_assumed": pad,
        "duplicate_stations": duplicates,
    }


def paths_by_id(ctx):
    a = ctx["trajectories"]
    return {
        int(i): a["track"][lo:hi]
        for i, lo, hi in zip(a["ids"], a["bounds"], a["bounds"][1:])
    }


def interpolate(track, md):
    return np.column_stack([np.interp(md, track[:, 0], z) for z in track[:, 1:].T])


UNIT_CODES = {"x": "exclude", "p": "percent", "f": "fraction"}


def unit_binding(src, details, codes):
    """Bind the ordered decisions to the exact ambiguous curves, without exposing identifiers."""
    from . import digest

    if (
        not re.fullmatch(r"[xpf]{1,100}", codes)
        or set(codes) == {"x"}
        or len(details) != len(codes)
    ):
        raise ValueError("待核实井数或逐井口径不符，请重新进行逐井试算。")
    names = [row["well"] for row in details]
    wanted = set(names)
    entries = [f for f in tables(folder(src, "测井解释")) if f.stem.upper() in wanted]
    if len(names) != len(wanted) or [p.stem.upper() for p in entries] != names:
        raise ValueError("待核实测井表重复或已改变，请核对表头及井名后重新试算。")
    fields = [
        (key, item["well"], item["samples"], item["max_positive"], digest(path))
        for key, item, path in zip(codes, details, entries)
    ]
    encoded = json.dumps(fields, separators=(",", ":"), allow_nan=False)
    return hashlib.sha256(encoded.encode("utf-8")).hexdigest() + ":" + codes


def logs(src, ctx, p):
    ids = {str(s): i for i, s in enumerate(ctx["wells"]["names"])}
    tracks = paths_by_id(ctx)
    picks = defaultdict(list)
    # Never fall back to a D-style name when a custom horizon lacks well picks.
    aliases = {
        item["zone"].lower(): f"d{i}-1"
        for i, item in enumerate(ctx.get("horizons", []), 1)
    }
    ignored = 0
    for path in tables(folder(src, "分层")):
        with open_text(path) as f:
            header = fields(f.readline())
            if header[:3] != ["wellname", "surface", "md"]:
                raise ValueError(f"{path.name} 分层需包含 Surface 与 MD。")
            for line in f:
                if line.strip():
                    name, horizon, md, *_ = line.replace(",", " ").split()
                    horizon = horizon.lower()
                    if aliases:
                        if horizon not in aliases:
                            ignored += 1
                            continue
                        horizon = aliases[horizon]
                    picks[(name.upper(), horizon)].append(float(md))
    markers = []
    zones = []
    conflicts = []
    outside = duplicates = 0
    for (name, horizon), values in picks.items():
        if len(set(values)) != 1:
            conflicts.append(f"{name}/{horizon}: {values[:4]}")
            continue
        duplicates += len(values) - 1
        i = ids.get(name)
        md = values[0]
        if i not in tracks or not 0 <= md <= tracks[i][-1, 0]:
            outside += 1
            continue
        markers.append([i, md, *interpolate(tracks[i], [md])[0]])
        zones.append(horizon)
    result = {
        "markers": np.array(markers, dtype=float).reshape(-1, 5),
        "zones": np.array(zones, dtype=str),
    }
    stats = {
        "markers": len(markers),
        "conflicting_markers": len(conflicts),
        "conflicts": conflicts[:12],
        "duplicate_markers": duplicates,
        "unlocated_markers": outside,
    }
    if aliases:
        stats["unmapped_markers"] = ignored
    ambiguous = []
    binding = p.get("well_units", "")
    codes = binding.partition(":")[2]
    for label, key, header in (
        ("测井解释", "pros", "pros"),
        ("测井（岩性）", "lith", "lith"),
    ):
        samples = []
        counts = Counter()
        for path in tables(folder(src, label)):
            i = ids.get(path.stem.upper())
            if i not in tracks:
                counts["unmatched_files"] += 1
                continue
            if key == "pros":
                rows, unit = matrix(path, ["md", header], read_unit=True)
            else:
                rows = matrix(path, ["md", header])
            md, val = rows.T
            ok = (
                np.isfinite(rows).all(1)
                & (md >= 0)
                & (md <= tracks[i][-1, 0])
                & (val >= 0)
            )
            if key == "pros":
                counts["zero_pros"] += int((val == 0).sum())
                if unit == "fraction":
                    if np.any(ok & (val > 1)):
                        raise ValueError(
                            f"{path.name} 标注小数但含大于 1 的孔隙度。请核实单位和空值码。"
                        )
                    rows[ok, 1] *= 100
                    counts["fraction_headers"] += 1
                ok &= (val > 0) & (val <= 100)
                if not unit and ok.any() and val[ok].max() <= 1:
                    ambiguous.append(
                        {
                            "well": path.stem.upper(),
                            "samples": int(ok.sum()),
                            "max_positive": float(val[ok].max()),
                        }
                    )
                    action = p["ambiguous_pros"]
                    if binding:
                        if len(ambiguous) > len(codes):
                            raise ValueError(
                                "待核实井已增加，请先清除逐井设置并复查第 3 步。"
                            )
                        action = UNIT_CODES[codes[len(ambiguous) - 1]]
                        ambiguous[-1]["policy"] = action
                    if action == "exclude":
                        ok[:] = False
                    elif action == "fraction":
                        # All downstream state uses percent until cell upscaling.
                        rows[ok, 1] *= 100
            else:
                ok &= (val == np.floor(val)) & (val < 1000)
            counts["input_rows"] += len(md)
            counts["rejected"] += int((~ok).sum())
            if not ok.any():
                continue
            valid = rows[ok]
            counts["unordered_files"] += int(np.any(np.diff(valid[:, 0]) < 0))
            unique = np.unique(valid, axis=0)
            counts["duplicates"] += len(valid) - len(unique)
            _, rev, occ = np.unique(
                unique[:, 0], return_inverse=True, return_counts=True
            )
            good = occ[rev.reshape(-1)] == 1
            counts["conflicting_rows"] += int((~good).sum())
            md, val = unique[good].T
            if len(md):
                samples.append(
                    np.column_stack(
                        (np.full(len(md), i), md, interpolate(tracks[i], md), val)
                    )
                )
        result[key] = np.vstack(samples) if samples else np.empty((0, 6))
        stats[key] = dict(counts, wells=len(samples), samples=len(result[key]))
    if binding and binding != unit_binding(src, ambiguous, codes):
        raise ValueError(
            "逐井解释与这批曲线不匹配，请在第 3 步清除逐井设置并重新试算。"
        )
    stats["ambiguous_pros"] = {
        "action": "mixed" if binding else p["ambiguous_pros"],
        "wells": len(ambiguous),
        "samples": sum(w["samples"] for w in ambiguous),
        "details": ambiguous[:100],
    }
    return result, stats
