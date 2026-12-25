"""Read-only checks on source survey stations and a completed trajectory checkpoint."""

import json
from collections import Counter
from pathlib import Path

import numpy as np

from . import _linked, digest, observations, parameters
from .point_check import check_points

_MAX_WELLS = 500
_ANGLE_EPS = 1.0e-10
_THRESHOLDS = {
    "turn_deg": 10,
    "turn_interval_m": 1,
    "turn_any_deg": 30,
    "start_gap_m": 500,
    "gap_m": 500,
    "equal_run": 6,
    "first_gap_m": 1000,
}
_NULL_MARKS = (-999.25, -999, -9999.25, -9999)


def _checkpoint(directory, stage, keys, parent=None):
    record = directory / (stage + ".json")
    arrays = directory / (stage + ".npz")
    if not all(p.is_file() and not _linked(p) for p in (record, arrays)):
        raise ValueError(f"请先完成 {stage} 阶段。")
    info = json.loads(record.read_text(encoding="utf-8"))
    if (
        not isinstance(info, dict)
        or info.get("stage") != stage
        or info.get("parent") != parent
        or info.get("sha256") != digest(arrays)
    ):
        raise ValueError(f"{stage} 检查点与批次不一致，请重建后再核查。")
    with np.load(arrays, allow_pickle=False) as z:
        if not set(keys).issubset(z.files):
            raise ValueError(f"{stage} 缺少核查数组。")
        data = {key: z[key] for key in keys}
    return info, data, digest(record)


def _survey_files(source):
    heads = observations.folder(source, "井头")
    root = observations.folder(source, "井轨迹")
    if (
        _linked(heads)
        or _linked(root)
        or any(_linked(p) for p in observations.tables(heads))
    ):
        raise ValueError("井头或井轨迹不能通过链接读取。")
    group = next(
        (
            p
            for p in root.iterdir()
            if p.is_dir() and p.name.lower() in ("合计", "all", "merged")
        ),
        root,
    )
    if _linked(group):
        raise ValueError("井轨迹合并目录不能为链接。")
    files = observations.tables(group)
    paths = {p.stem.upper(): p for p in files}
    if any(_linked(p) for p in files) or len(paths) != len(files):
        raise ValueError("井轨迹含链接或同井多份文件。")
    return paths


def _tracks(data, n):
    ids, bounds, track = (data[key] for key in ("ids", "bounds", "track"))
    if (
        ids.ndim != 1
        or not len(ids)
        or bounds.shape != (len(ids) + 1,)
        or ids.dtype.kind not in "iu"
        or bounds.dtype.kind not in "iu"
        or track.ndim != 2
        or track.shape[1] != 4
        or track.dtype.kind not in "fiu"
        or ids[0] < 0
        or ids[-1] >= n
        or (ids[1:] <= ids[:-1]).any()
        or bounds[0] != 0
        or bounds[-1] != len(track)
        or (bounds[1:] <= bounds[:-1]).any()
        or not np.isfinite(track).all()
    ):
        raise ValueError("批次轨迹索引、MD 或井位序列无效。")
    return {int(i): track[a:b] for i, a, b in zip(ids, bounds, bounds[1:])}


def _finite(x):
    return float(x) if np.isfinite(x) else None


def _station(row):
    return dict(zip(("md", "incl", "azim"), map(_finite, row)))


def _invalid(raw):
    md, inc, az = raw.T
    masks = {
        "nonfinite": ~np.isfinite(raw).all(axis=1),
        "negative_md": np.isfinite(md) & (md < 0),
        "incl_out_of_range": np.isfinite(inc) & ((inc < 0) | (inc > 180)),
        "azim_out_of_range": np.isfinite(az) & ((az < 0) | (az > 360)),
    }
    bad = np.logical_or.reduce(list(masks.values()))
    masks.update(
        suspected_null=np.isin(raw, _NULL_MARKS).any(axis=1),
        both_minus_999_25=(inc == -999.25) & (az == -999.25),
        both_below_minus_5000=np.isfinite(inc)
        & np.isfinite(az)
        & (inc < -5000)
        & (az < -5000),
        other_negative_inclination=(inc < 0) & (inc > -5000) & (inc != -999.25),
        near_north_negative_only=np.isfinite(md)
        & (md >= 0)
        & (inc >= 0)
        & (inc <= 180)
        & (az < 0)
        & (az > -3),
    )
    counts = {key: int(mask.sum()) for key, mask in masks.items()}
    ix = np.flatnonzero(bad)
    finite = md[bad & np.isfinite(md)]
    # Preserve endpoints and one middle example. Non-finite values are JSON null.
    sample = np.unique(ix[[0, len(ix) // 2, -1]]) if len(ix) else []
    return bad, {
        "invalid_stations": len(ix),
        "invalid_counts": counts,
        "invalid_range": {"from_md": float(finite.min()), "to_md": float(finite.max())}
        if len(finite)
        else None,
        "invalid_runs": int(len(ix) > 0) + int((np.diff(ix) > 1).sum()),
        "trailing_invalid": int(len(raw) - 1 - np.flatnonzero(~bad)[-1])
        if (~bad).any()
        else len(raw),
        "invalid_examples": [_station(raw[i]) for i in sample],
    }


def _longest_run(stations, mask, entry=None):
    transitions = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    starts, stops = transitions[::2], transitions[1::2]
    if entry is not None:
        keep = entry[starts]
        starts, stops = starts[keep], stops[keep]
    if not len(starts):
        return None
    idx = int(np.argmax(stops - starts))
    a, b = starts[idx], stops[idx]
    return {
        "count": int(b - a),
        "from_md": float(stations[a, 0]),
        "to_md": float(stations[b - 1, 0]),
    }


def _directions(stations):
    if len(stations) < 2:
        return {
            "turn_count": 0,
            "max_turn": None,
            "max_gap": None,
            "abrupt_zero_run": None,
        }
    md, inc, az = stations.T
    dip, azi = np.radians(inc), np.radians(az)
    vec = np.column_stack(
        (np.sin(dip) * np.sin(azi), np.sin(dip) * np.cos(azi), np.cos(dip))
    )
    # Unit vectors avoid apparent jumps at azimuth wraparound or a vertical tangent.
    a, b = vec[:-1], vec[1:]
    turns = np.degrees(
        np.arctan2(np.linalg.norm(np.cross(a, b), axis=1), (a * b).sum(1))
    )
    turns[turns < 1.0e-12] = 0.0
    spacing = np.diff(md)
    i, j = int(turns.argmax()), int(spacing.argmax())
    t = _THRESHOLDS
    short = (turns >= t["turn_deg"] - _ANGLE_EPS) & (spacing <= t["turn_interval_m"])
    return {
        "turn_count": int(short.sum()),
        "max_turn": {
            "degrees": float(turns[i]),
            "from_md": float(md[i]),
            "to_md": float(md[i + 1]),
            "from_incl": float(inc[i]),
            "to_incl": float(inc[i + 1]),
            "from_azim": float(az[i]),
            "to_azim": float(az[i + 1]),
        },
        "max_gap": {
            "from_md": float(md[j]),
            "to_md": float(md[j + 1]),
            "distance_m": float(spacing[j]),
        },
        "abrupt_zero_run": _longest_run(
            stations,
            (inc == 0) & (az == 0),
            np.r_[False, turns >= t["turn_any_deg"] - _ANGLE_EPS],
        ),
    }


def _inspect(name, path, head, expected):
    raw = (
        observations.matrix(path, ["md", "incl", "azim"]) if path else np.empty((0, 3))
    )
    bad, invalid = _invalid(raw)
    valid = raw[~bad]
    # Match observations.trajectories exactly, including its two-row check
    # before duplicate removal, then the optional synthetic vertical start.
    repeats = np.all(np.diff(valid, axis=0) == 0, axis=1)
    stations = valid[np.r_[True, ~repeats]] if len(valid) else valid
    first = _station(stations[0]) if len(stations) else None
    gap = first["md"] if first else None
    padded = len(valid) >= 2 and gap > 0
    model = np.vstack(([0.0, 0.0, 0.0], stations)) if padded else stations
    usable = len(valid) >= 2 and len(model) >= 2
    if usable != (expected is not None):
        raise ValueError(f"{name} 原始测站可用性与批次不一致，请核对井轨迹。")
    if usable:
        try:
            replay = observations.minimum_curvature(model, head)
        except ValueError as exc:
            raise ValueError(f"{name} 轨迹无法核查，{exc}") from exc
        if (
            replay.shape != expected.shape
            or not np.array_equal(replay[:, 0], expected[:, 0])
            or not np.allclose(replay[:, 1:], expected[:, 1:], atol=1.0e-6, rtol=0)
        ):
            raise ValueError(
                f"{name} 测站或重算轨迹与批次不一致，请核对源资料后重建轨迹。"
            )
    # A rejected row breaks an equality run. Do not let duplicate rows
    # manufacture a run, even when their MD / INCL / AZIM match exactly.
    retain = np.ones(len(raw), bool)
    retain[np.flatnonzero(~bad)[1:][repeats]] = False
    distinct = raw[retain]
    equal = (~bad[retain]) & (distinct[:, 1] > 0) & (distinct[:, 1] == distinct[:, 2])
    return {
        "name": name,
        "status": "ok" if usable else "missing" if path is None else "insufficient",
        "raw_stations": len(raw),
        "valid_stations": len(stations),
        "duplicate_stations": int(repeats.sum()),
        "model_stations": len(model) if usable else 0,
        "first": first,
        "second": _station(stations[1]) if len(stations) > 1 else None,
        "last": _station(stations[-1]) if len(stations) else None,
        "start_gap_m": gap,
        "vertical_start_assumed": padded,
        "above_90_stations": int((stations[:, 1] > 90).sum()),
        "equal_count": int(equal.sum()),
        "equal_run": _longest_run(distinct, equal),
        **invalid,
        **_directions(stations),
    }


def _rank_and_count(row, totals):
    t = _THRESHOLDS
    angle = (row["max_turn"] or {}).get("degrees", 0.0)
    long_equal = (row["equal_run"] or {}).get("count", 0) >= t["equal_run"]
    sharp = angle >= t["turn_any_deg"] - _ANGLE_EPS
    short = bool(row["turn_count"])
    long_gap = (row["max_gap"] or {}).get("distance_m", 0) >= t["gap_m"]
    long_start = (row["start_gap_m"] or 0) >= t["start_gap_m"]
    first_gap = bool(
        row["second"]
        and row["start_gap_m"] == 0
        and row["second"]["md"] >= t["first_gap_m"]
    )
    assumed = row["vertical_start_assumed"]
    missing = row["status"] == "missing"
    insufficient = row["status"] == "insufficient"
    bad = bool(row["invalid_stations"])
    points = row.get("well_points", [])
    offset = any(p["above"] for p in points)
    outside = any(p["outside"] for p in points)
    flags = []
    if offset:
        flags.append("井点同测深位置差异")
    if outside:
        flags.append("井点超出轨迹范围")
    if missing:
        flags.append("缺少轨迹文件")
    elif insufficient:
        flags.append("有效站不足，批次未建轨迹")
    elif row["valid_stations"] < 2:
        flags.append("补起点后仅一条独立有效站")
    if long_equal:
        flags.append("井斜与方位连续同值")
    if sharp:
        flags.append("相邻站方向大幅变化")
    if short:
        flags.append("短测深间隔方向突变")
    if row["abrupt_zero_run"]:
        flags.append("突变后井斜与方位同时为零")
    if bad:
        flags.append("存在无效站")
    if row["invalid_counts"]["suspected_null"]:
        flags.append("疑似空值标记")
    if row["trailing_invalid"]:
        flags.append("末段含无效站")
    if row["duplicate_stations"]:
        flags.append("连续重复站")
    if assumed:
        flags.append("井口至首站缺有效记录，批次补了垂直起点")
    if long_start:
        flags.append("首站测深较大")
    if long_gap:
        flags.append("相邻有效站测深间隔较大")
    row["flags"] = flags
    totals.update(
        trajectories=int(row["status"] == "ok"),
        missing_surveys=int(missing),
        insufficient_surveys=int(insufficient),
        vertical_start_assumed=int(assumed),
        start_nonzero_incl_wells=int(assumed and row["first"]["incl"] != 0),
        invalid_wells=int(bad),
        above_90_wells=int(row["above_90_stations"] > 0),
        long_equal_wells=int(long_equal),
        large_turn_wells=int(short),
        large_angle_wells=int(sharp),
        long_start_wells=int(long_start),
        large_gap_wells=int(long_gap),
        first_gap_wells=int(first_gap),
        flagged_wells=int(bool(flags)),
        point_wells=int(bool(points)),
        offset_wells=int(offset),
        outside_wells=int(outside),
    )
    return (
        -long_equal,
        -sharp,
        -(offset or outside),
        -(missing or insufficient),
        -bad,
        -short,
        -long_start,
        -long_gap,
        -bool(flags),
        -angle,
        row["name"],
    )


def audit_surveys(source: Path, directory: Path) -> dict:
    """Check source measurements against their saved MD/XYZ paths, without writing.

    All well heads contribute to counts. Details are bounded and ordered by
    review priority. Only actual, distinct, valid rows enter turn statistics.
    """
    source, directory = Path(source), Path(directory)
    paths = _survey_files(source)
    heads_meta, heads, parent = _checkpoint(directory, "wells", ("names", "loc"))
    meta, data, _ = _checkpoint(
        directory, "trajectories", ("track", "ids", "bounds"), parent
    )
    config = parameters("wells", heads_meta["params"])
    current, _ = observations.wells(source, {}, config)
    if (
        not np.array_equal(current["names"], heads["names"])
        or current["loc"].shape != heads["loc"].shape
        or not np.allclose(current["loc"], heads["loc"], rtol=0, atol=1.0e-7)
    ):
        raise ValueError("井名顺序、井口坐标或 KB 与批次不一致，请核对井头后重建。")
    expected = _tracks(data, len(heads["names"]))
    points, point_rows = check_points(
        source, heads["names"], expected, config["x_prefix"]
    )
    totals = Counter(wells=len(heads["names"]))
    details = []
    invalid = Counter()
    dropped = Counter()
    for index, label in enumerate(heads["names"]):
        name = str(label)
        row = _inspect(name, paths.get(name), heads["loc"][index], expected.get(index))
        if name in point_rows:
            row["well_points"] = point_rows[name]
        if row["invalid_stations"]:
            dropped[name] = row["invalid_stations"]
        invalid.update(row["invalid_counts"])
        totals.update(
            {
                k: row[k]
                for k in (
                    "raw_stations",
                    "valid_stations",
                    "duplicate_stations",
                    "invalid_stations",
                    "model_stations",
                    "turn_count",
                    "above_90_stations",
                )
            }
        )
        details.append((_rank_and_count(row, totals), row))
    check = {
        "trajectories": totals["trajectories"],
        "stations": totals["model_stations"],
        "unmatched": totals["missing_surveys"] + totals["insufficient_surveys"],
        "vertical_start_assumed": totals["vertical_start_assumed"],
        "invalid_stations": totals["invalid_stations"],
        "duplicate_stations": totals["duplicate_stations"],
        "invalid_by_well": dict(dropped.most_common(10)),
    }
    if any(meta.get(k) != value for k, value in check.items()):
        raise ValueError("原始测站筛选结果与批次不一致，请核对轨迹文件后重建。")
    details.sort(key=lambda pair: pair[0])
    return {
        "summary": {
            **totals,
            "invalid_counts": dict(invalid),
            "extra_files": len(paths.keys() - set(heads["names"])),
        },
        "thresholds": dict(_THRESHOLDS),
        "point_check": points,
        "wells": [r for _, r in details[:_MAX_WELLS]],
        "truncated": len(details) > _MAX_WELLS,
        "notes": [
            "筛查阈值仅用于定位待复核测站，不代表行业标准。核对了批次 MD 序列和最小曲率重算坐标，未校正数据。",
            "MD 按米，角度按度。有效站按原顺序剔除非有限值、负 MD、井斜超出 0 至 180 或方位超出 0 至 360 的行，再去连续重复站。井斜大于 90° 本身仍有效。",
            "首末站、相邻测深间隔和三维切向夹角均不计补入的井口。短间隔突变统计不超过 1 米且夹角至少 10° 的相邻站对，任意间距另筛查至少 30° 的夹角。",
            "井斜和方位严格相等且非零的连续站达 6 个即提示，无效行会中断。首站测深或相邻间隔达 500 米时提示，另计井口至第二站达 1000 米的井数。",
            "无效原因可重叠，疑似空值仅指 -999、-999.25、-9999 或 -9999.25。无效样例最多 3 条，非有限数显示为空。",
            "统计覆盖全部井头，按复核优先级最多返回 500 口井的明细。未匹配井头的轨迹文件另计。",
        ],
    }
