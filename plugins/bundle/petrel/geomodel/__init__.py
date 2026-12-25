"""Local, restartable depth-domain geomodelling. No runtime bridge or project access."""

import hashlib
import json
import os
import re
from pathlib import Path

STAGES = (
    "wells",
    "trajectories",
    "logs",
    "surfaces",
    "constraints",
    "grid",
    "properties",
    "qc",
    "export",
)
_LIMITS = {
    "wells": {"x_prefix": (21000000.0, 0, 1e8)},
    "logs": {
        "ambiguous_pros": ("exclude", r"exclude|percent|fraction"),
        "well_units": ("", r"(?:[a-f0-9]{64}:[xpf]{1,100})?"),
    },
    "surfaces": {
        "nx": (64, 4, 200),
        "ny": (72, 4, 200),
        "top": ("d3-1", r"d[1-7]-1"),
        "base": ("d4-1", r"d[1-7]-1"),
        "tie_radius": (2500.0, 0, 20000),
        "max_tie": (80.0, 1, 500),
        "auto_tie": (True,),
        "honor_intermediate": (False,),
    },
    "constraints": {"fault_buffer": (0.0, 0, 1000)},
    "grid": {"nz": (8, 1, 32), "min_thickness": (1.0, 0.1, 100)},
    "properties": {
        "neighbors": (8, 1, 64),
        "same_k_radius_m": (0.0, 0, 20000),
        "min_wells": (1, 1, 64),
        "max_porosity_pct": (40.0, 1, 100),
        "estimator": ("idw", r"idw|well_mean|shrink_50"),
    },
    "export": {
        "restore_prefix": (False,),
        "mapaxes": (False,),
        "well_tolerance_m": (0.0, -1, 5),
        "batch_name": ("CL", r"[A-Za-z0-9_-]{1,20}"),
    },
}


def sampling_errors(values):
    tol = values.get("well_tolerance_m", 0)
    if tol not in (0, -1) and not 0.0001 <= tol <= 5:
        return {
            "well_tolerance_m": "请填写 0.0001 至 5 米，填 0 沿用 5 米分箱，填 -1 导出全部建模站。"
        }
    return {}


def neighborhood_errors(values):
    radius = values.get("same_k_radius_m", 0)
    minimum = values.get("min_wells", 1)
    if 0 < radius < 1:
        return {"same_k_radius_m": "请输入 1 至 20,000 米，填 0 则关闭同层限距。"}
    if minimum > 1 and not radius:
        return {"same_k_radius_m": "要求多口控制井时，请先填写同层搜索半径。"}
    if minimum > values.get("neighbors", 8):
        return {"min_wells": "最少井数不能大于插值邻点数。"}
    return {}


def parameters(stage, params):
    if stage not in STAGES or not isinstance(params, dict):
        raise ValueError("无效阶段或参数对象。")
    rules = _LIMITS.get(stage, {})
    unknown = set(params) - set(rules)
    if unknown:
        raise ValueError(f"{stage} 不支持参数 {next(iter(unknown))}。")
    result = {}
    for k, rule in rules.items():
        v = params.get(k, rule[0])
        kind = type(rule[0])
        if kind is str:
            valid = isinstance(v, str) and re.fullmatch(rule[1], v)
        elif kind is bool:
            valid = type(v) is bool
        else:
            valid = (type(v) is kind or (kind is float and type(v) is int)) and rule[
                1
            ] <= v <= rule[2]
        if not valid:
            raise ValueError(f"{stage}.{k} 参数类型、格式或范围错误。")
        # Browsers encode 1.0 as 1. The library/API can preserve 1.0.
        # Stage metadata participates in the Ocean exchange group digest.
        # Canonicalize integral float parameters before calculating or
        # serializing a stage, without rounding any fractional measurement.
        result[k] = int(v) if type(v) is float and v.is_integer() else v
    # Preserve the byte identity of existing single-interval checkpoints.
    if stage == "logs":
        if not result.get("well_units"):
            result.pop("well_units", None)
        elif result["ambiguous_pros"] != "exclude":
            raise ValueError("逐井解释不能与全局转换同时使用。请先清除逐井设置。")
    if result.get("honor_intermediate") is False:
        del result["honor_intermediate"]
    if result.get("estimator") == "idw":
        del result["estimator"]
    if result.get("mapaxes") is False:
        del result["mapaxes"]
    if stage == "export":
        errors = sampling_errors(result)
        if errors:
            raise ValueError(next(iter(errors.values())))
        if not result["well_tolerance_m"]:
            del result["well_tolerance_m"]
    if stage == "properties":
        errors = neighborhood_errors(result)
        if errors:
            raise ValueError(next(iter(errors.values())))
        # Keep earlier receipts and exchange groups valid with the feature off.
        if not result["same_k_radius_m"]:
            del result["same_k_radius_m"], result["min_wells"]
    return result


def digest(path):
    h = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1024 * 1024), b""):
            h.update(block)
    return h.hexdigest()


def _linked(path: Path) -> bool:
    return path.is_symlink() or bool(
        getattr(path.lstat(), "st_file_attributes", 0) & 0x400
    )


def normalize_horizons(source: Path, horizons: list | None) -> list[dict]:
    """Resolve an ordered list to real, direct-child depth tables, reading only headers."""
    if horizons is None or (isinstance(horizons, list) and not horizons):
        return []
    if not isinstance(horizons, list) or not 2 <= len(horizons) <= 7:
        raise ValueError("层面映射需按从浅到深顺序登记 2 至 7 个层面。")
    from .observations import depth_header, folder, open_text

    src = Path(source)
    if not src.is_dir() or _linked(src):
        raise ValueError("数据目录不存在或使用了链接。")
    root = folder(src, "顶面构造")
    if _linked(root) or root.resolve().parent != src.resolve():
        raise ValueError("顶面构造目录不能是链接。")
    entries = list(root.iterdir())
    labels = set()
    identities = []
    normal = []
    for i, item in enumerate(horizons, 1):
        if not isinstance(item, dict) or set(item) != {"zone", "file"}:
            raise ValueError(f"第 {i} 个层面只接受 zone 和 file。")
        zone, name = item["zone"], item["file"]
        if not isinstance(zone, str) or not re.fullmatch(
            r"[A-Za-z0-9_\-\u3400-\u4dbf\u4e00-\u9fff]{1,24}", zone
        ):
            raise ValueError(
                f"第 {i} 个层位键仅允许 1 至 24 个英文字母、数字、汉字、下划线或连字符。"
            )
        if zone.casefold() in labels:
            raise ValueError(f"层位键重复：{zone}。")
        labels.add(zone.casefold())
        if (
            not isinstance(name, str)
            or not name
            or name.strip() != name
            or name.endswith(".")
            or ".." in name
            or re.search(r'[\\/:*?"<>|\x00-\x1f]', name)
        ):
            raise ValueError(f"{zone} 必须只指定顶面构造目录下的单个文件名。")
        paths = [f for f in entries if f.name.casefold() == name.casefold()]
        if len(paths) != 1:
            raise ValueError(f"{zone} 找不到唯一的层面文件 {name}。")
        path = paths[0]
        if (
            _linked(path)
            or not path.is_file()
            or path.resolve().parent != root.resolve()
        ):
            raise ValueError(f"{zone} 仅可选择目录内普通文件，禁止链接。")
        stat = path.stat()
        if any(os.path.samestat(stat, prior) for prior in identities):
            raise ValueError(f"重复使用同一层面文件 {name}。")
        identities.append(stat)
        if re.search(
            r"(?:^|[-_. ])(?:time|twt|t0|ms)(?:$|[-_. ])|时间域|时域", path.stem.lower()
        ):
            raise ValueError(f"{zone} 文件名含时间域标记，请在核实深度域后重新登记。")
        with open_text(path) as stream:
            depth_header(path, stream.readline(4096))
        normal.append({"zone": zone, "file": path.name})
    return normal


def run_stage(
    stage: str,
    source: Path,
    output: Path,
    params: dict,
    *,
    horizons: list | None = None,
) -> dict:
    """Run one stage. JSON is the completion record and hashes all prerequisite state."""
    config = parameters(stage, params)
    mapping = normalize_horizons(source, horizons)
    if (
        mapping
        and stage == "surfaces"
        and max(int(config[key][1]) for key in ("top", "base")) > len(mapping)
    ):
        raise ValueError(f"顶底面超出已登记的层位槽 d1-1 至 d{len(mapping)}-1。")
    src = Path(source).resolve(strict=True)
    out = Path(output).resolve()
    if not src.is_dir() or src == out or src in out.parents:
        raise ValueError("请使用原始数据目录以外的独立输出目录。")
    out.mkdir(parents=True, exist_ok=True)
    import numpy as np

    from . import geometry, observations

    ctx = {"meta": {}, "horizons": mapping}
    parent = None
    for name in STAGES[: STAGES.index(stage)]:
        record = out / f"{name}.json"
        if not record.is_file():
            raise ValueError(f"缺少前置结果，请先运行 {name}。")
        info = json.loads(record.read_text(encoding="utf-8"))
        if info.get("horizons", []) != mapping:
            raise ValueError("层面映射已改变，请从井头开始重新执行。")
        if info.get("parent") != parent or info.get("stage") != name:
            raise ValueError(f"前置结果已改变，请重新运行 {name}。")
        parent = digest(record)
        ctx["meta"][name] = info
        if name != "qc":
            arrays = out / f"{name}.npz"
            if not arrays.is_file() or digest(arrays) != info.get("sha256"):
                raise ValueError(f"前置数据不完整，请重新运行 {name}。")
            with np.load(arrays, allow_pickle=False) as archive:
                ctx[name] = dict(archive)
    files = [stage + ".json"]
    if stage == "export":
        from .exchange import export

        results = export(out, ctx, config)
        files.extend(results.pop("files"))
    else:
        if stage in ("properties", "qc"):
            from . import attributes as kernel
        else:
            kernel = observations if stage in STAGES[:3] else geometry
        arrays, results = getattr(kernel, stage)(src, ctx, config)
        if arrays:
            target = out / (stage + ".npz")
            np.savez_compressed(target, **arrays)
            files.append(target.name)
            results["sha256"] = digest(target)
    info = dict(results, stage=stage, params=config, parent=parent, files=files)
    if mapping:
        info["horizons"] = mapping
    data = json.dumps(info, ensure_ascii=False, allow_nan=False, indent=2)
    (out / files[0]).write_text(data + "\n", encoding="utf-8")
    return info
