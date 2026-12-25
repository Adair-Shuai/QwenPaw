"""Agent-scoped local data registry and resumable, provenance-checked model runs.

There is no arbitrary file reader or arbitrary output path in the tool API. Only
the local workbench can attach a directory. A draft stores an opaque dataset key.
"""

import io
import itertools
import json
import os
import re
import shutil
import threading
import time
from contextlib import contextmanager
from datetime import UTC, datetime
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from . import client, geomodel
from .geology_specs import LOCAL, OPTIONAL_TRANSFERS, TRANSFER
from .operations import prepare

STAGES = geomodel.STAGES
_ENGINE = "2"
_LOCKS = [threading.Lock() for _ in range(67)]
_VERIFICATION = (
    "verified",
    "same_group",
    "same_digest",
    "owned",
    "stage_owned",
    "content_matches",
    "same_reference",
    "metric_confirmed",
)


def _readback_consistent(op, result):
    """Bridge 1.1.2 adds independent inventories for read-only checks."""
    if "resampled" not in result and "reference_sha256" not in result:
        return True  # Earlier receipts lack the second inventory.
    signature = result.get("reference_sha256")
    return (
        isinstance(signature, str)
        and bool(re.fullmatch("[a-fA-F0-9]{64}", signature))
        and isinstance(result.get("dirty"), bool)
        and (
            op == "geology.import"
            or (
                result.get("resampled") is True
                and isinstance(result.get("before"), dict)
                and result["before"] == result.get("after")
            )
        )
    )


def _working_wells_verified(result):
    for well in result["objects"]:
        if not isinstance(well, dict):
            return False
        if not (
            "reference_sha256" in result
            or "working_verified" in well
            or "md_samples" in well
        ):
            continue
        probes, count = well.get("md_samples"), well.get("samples")
        if (
            well.get("working_verified") is not True
            or type(probes) is not int
            or type(count) is not int
            or not 2 <= probes <= min(count, 8)
        ):
            return False
    return True


class Issue(ValueError):
    def __init__(self, code, message, target, **details):
        super().__init__(message)
        self.response = client.failure(code, message, target, **details)


def root():
    base = os.getenv("UGSCI_PETREL_WORKSPACE")
    if base:
        return Path(base).expanduser().resolve()
    return (
        Path(os.getenv("LOCALAPPDATA") or Path.home() / ".local" / "share")
        / "UGSci"
        / "PetrelStudio"
    )


def _key(s):
    return sha256(s.encode()).hexdigest()[:16]


def _home(agent):
    if not isinstance(agent, str) or not agent.strip():
        raise Issue("AGENT_UNAVAILABLE", "请先选择当前专家。", "agent")
    return root() / "datasets" / _key(agent)


def _folder(agent, dataset):
    if not isinstance(dataset, str) or not re.fullmatch("geo-[a-f0-9]{16}", dataset):
        raise Issue("DATASET_REQUIRED", "请选择已登记的本机数据集。", "dataset")
    return _home(agent) / dataset


def _read(path, requirement="请重新登记数据目录。"):
    if (
        not path.is_file()
        or path.is_symlink()
        or path.stat().st_size > 16 * 1024 * 1024
    ):
        raise Issue("MISSING_CHECKPOINT", requirement, path.name)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, RecursionError) as exc:
        raise Issue("INVALID_CHECKPOINT", requirement, path.name) from exc


def _save(path, value):
    tmp = path.with_suffix("." + uuid4().hex + ".tmp")
    try:
        with tmp.open("x", encoding="utf-8", newline="\n") as out:
            json.dump(value, out, ensure_ascii=False, allow_nan=False, indent=2)
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def _now():
    return datetime.now(UTC).astimezone().isoformat(timespec="seconds")


def _blocked(path):
    return bool(
        path.is_symlink() or (getattr(path.lstat(), "st_file_attributes", 0) & 0x400)
    )


def _directory(value):
    if not isinstance(value, str) or not value.strip() or len(value) > 512:
        raise Issue(
            "INVALID_DIRECTORY", "请填写包含井头、井轨迹等资料的本机绝对目录。", "path"
        )
    path = Path(value.strip().strip('"'))
    if (
        value.strip('" ').startswith(("\\", "//"))
        or not path.is_absolute()
        or not path.name
        or ".." in path.parts
    ):
        raise Issue(
            "INVALID_DIRECTORY",
            "只可选择本机数据目录。请勿使用盘符根目录、网络地址或相对目录。",
            "path",
        )
    if os.name == "nt":
        import ctypes

        if ctypes.windll.kernel32.GetDriveTypeW(path.anchor) != 3:
            raise Issue("INVALID_DIRECTORY", "资料需位于本机固定磁盘。", "path")
    if not path.is_dir() or any(_blocked(p) for p in [*reversed(path.parents), path]):
        raise Issue(
            "INVALID_DIRECTORY", "目录不存在或经过链接。请检查本机资料路径。", "path"
        )
    source = path.resolve(strict=True)
    workspace = root().resolve()
    if (
        source == workspace
        or source in workspace.parents
        or workspace in source.parents
    ):
        raise Issue("INVALID_DIRECTORY", "原始资料和输出工作区需要独立存放。", "path")
    return source


def _inventory(source, full):
    """Reject junctions at every depth. Never follow a linked child."""
    h = sha256()
    contents = sha256()
    stack = [source]
    count = total = dirs = 0
    while stack:
        base = stack.pop()
        for path in sorted(base.iterdir(), key=lambda p: p.name):
            if _blocked(path):
                raise Issue(
                    "LINKED_SOURCE",
                    "资料内含链接，请选用不含链接的独立资料目录。",
                    "path",
                )
            if path.is_dir():
                dirs += 1
                if dirs > 10000:
                    raise Issue(
                        "DATASET_TOO_LARGE", "子目录过多，请选择具体建模目录。", "path"
                    )
                stack.append(path)
                continue
            if not path.is_file():
                raise Issue("INVALID_DIRECTORY", "发现非常规文件。", "path")
            st = path.stat()
            key = path.relative_to(source).as_posix().encode()
            h.update(key + b"\0" + str((st.st_size, st.st_mtime_ns)).encode())
            count += 1
            total += st.st_size
            if count > 80000:
                raise Issue(
                    "DATASET_TOO_LARGE", "文件过多，请选择具体建模目录。", "path"
                )
            if full:
                contents.update(key + b"\0" + bytes.fromhex(geomodel.digest(path)))
    if not count:
        raise Issue("INVALID_DIRECTORY", "该目录为空，请重新选择。", "path")
    return {
        "count": count,
        "bytes": total,
        "signature": h.hexdigest(),
        "fingerprint": contents.hexdigest() if full else None,
    }


@contextmanager
def _lock(folder):
    lock = _LOCKS[int(_key(str(folder)), 16) % len(_LOCKS)]
    if not lock.acquire(blocking=False):
        raise Issue(
            "DATASET_BUSY", "该数据集仍有节点正在运行，请等待回执再继续。", "dataset"
        )
    try:
        yield
    finally:
        lock.release()


def _guard(func, *args):
    try:
        return func(*args)
    except Issue as ex:
        return ex.response
    except ImportError as ex:
        return client.failure(
            "MODEL_DEPENDENCIES",
            "本机计算需要 NumPy 和 SciPy。请按插件 requirements-geology.txt 核实后端依赖，再复查当前阶段。",
            ex.name or "environment",
        )
    except OSError as ex:
        return client.failure(
            "DATA_IO",
            f"读写本地数据失败（{ex.strerror or type(ex).__name__}）。请核实路径、占用及可用空间。",
            "dataset",
            file=Path(ex.filename).name if ex.filename else "",
        )
    except (ValueError, ArithmeticError, IndexError, KeyError, TypeError) as ex:
        return client.failure(
            "MODEL_VALIDATION", str(ex)[:500] or type(ex).__name__, "dataset"
        )


def register(agent, path, horizons=None):
    return _guard(_register, agent, path, horizons)


def _register(agent, path, horizons):
    source = _directory(path)
    children = [p.name for p in source.iterdir() if p.is_dir() and not _blocked(p)]
    if not any(
        any(
            s in n.casefold()
            for s in ("井头", "井口", "wellhead", "well_head", "well head")
        )
        for n in children
    ):
        raise Issue(
            "DATASET_LAYOUT", "所选层级没有井头目录，请选择建模资料总目录。", "path"
        )
    inventory = _inventory(source, True)
    mapping = (
        geomodel.normalize_horizons(source, horizons) if horizons is not None else []
    )
    identity = os.path.normcase(str(source))
    if mapping:
        identity += "\n" + json.dumps(mapping, sort_keys=True, ensure_ascii=False)
    dataset = "geo-" + _key(identity)
    folder = _folder(agent, dataset)
    with _lock(folder):
        info = dict(
            dataset=dataset,
            name=source.name,
            path=str(source),
            registered=_now(),
            profile=profile(source, mapping),
            horizons=mapping,
            **inventory,
        )
        folder.mkdir(parents=True, exist_ok=True)
        _save(folder / "source.json", info)
        return {"ok": True, "result": info}


def _batch(folder, identifier):
    if not isinstance(identifier, str) or not re.fullmatch("[0-9a-f]{16}", identifier):
        raise Issue(
            "MISSING_CHECKPOINT", "未找到该批次。请先执行本地建模节点。", "run_id"
        )
    path = folder / "runs" / identifier
    if not path.is_dir() or _blocked(path):
        raise Issue("MISSING_CHECKPOINT", "该批次目录不完整，请重新运行。", "run_id")
    return path


def _record(directory):
    record = _read(directory / "run.json")
    if (
        not isinstance(record, dict)
        or record.get("run_id") != directory.name
        or record.get("dataset") != directory.parent.parent.name
        or not isinstance(record.get("params"), dict)
        or not isinstance(record.get("hashes"), dict)
        or type(record.get("updated_ns")) is not int
    ):
        raise Issue(
            "INVALID_CHECKPOINT", "批次回执与目录不匹配，请重新选择原批次。", "run_id"
        )
    return record


def _history(folder, source):
    rows = []
    for f in (folder / "runs").glob("*/run.json"):
        try:
            record = _record(_batch(folder, f.parent.name))
            if (
                record.get("fingerprint") != source["fingerprint"]
                or record.get("engine") != _ENGINE
            ):
                continue
            rows.append(record)
        except (Issue, OSError, ValueError):
            continue
    rows.sort(key=lambda item: (item["updated_ns"], item["run_id"]), reverse=True)
    return rows


def _run_rows(records):
    return [
        {k: r[k] for k in ("run_id", "updated", "stage", "summary", "params")}
        for r in records
    ]


def history(agent, dataset, before):
    """Load older batches without relying on changing numeric offsets."""

    def older():
        folder = _folder(agent, dataset)
        source = _read(folder / "source.json")
        rows = _history(folder, source)
        for i, row in enumerate(rows):
            if row["run_id"] == before:
                return {
                    "ok": True,
                    "result": {
                        "dataset": dataset,
                        "before": before,
                        "runs": _run_rows(rows[i + 1 : i + 21]),
                        "more": i + 21 < len(rows),
                    },
                }
        raise Issue(
            "HISTORY_CHANGED",
            "原来的批次记录不可用，请刷新运行记录后再查看更早批次。",
            "before",
        )

    return _guard(older)


def datasets(agent):
    return _guard(_datasets, agent)


def _datasets(agent):
    result = []
    for file in _home(agent).glob("geo-*/source.json"):
        info = _read(file)
        history = _history(file.parent, info)
        result.append(
            dict(
                info,
                run_count=len(history),
                runs=_run_rows(history[:20]),
            )
        )
    result.sort(key=lambda item: item["registered"], reverse=True)
    return {"ok": True, "result": result, "stages": list(STAGES)}


def _summary(stage, r):
    if stage == "wells":
        return f"{r['wells']} 口井 · {r['shared_xy']} 组共用井口位置"
    if stage == "trajectories":
        return f"{r['trajectories']} 条井轨迹 · {r['stations']:,} 站 · 排除 {r['invalid_stations']:,} 站"
    if stage == "logs":
        return f"测井 {r['pros']['wells']} 井 · 岩性 {r['lith']['wells']} 井 · 分层冲突 {r['conflicting_markers']} 组"
    if stage == "surfaces":
        return f"{r['top']['zone']} 至 {r['base']['zone']} · 顶底控制点 {r['top']['ties']} / {r['base']['ties']}"
    if stage == "constraints":
        return f"{r['faults']} 组断层 · {r['sticks']} 根断层棒 · {r['fault_segments']} 条交线段"
    if stage == "grid":
        return f"{r['nz']} 层 · 几何有效 {r['active_cells']:,} 格"
    if stage == "properties":
        return f"孔隙度 {r['poro']['wells']} 井 · 岩性 {r['lith']['wells']} 井 · 活动 {r['active_cells']:,} 格"
    if stage == "qc":
        return f"有效 {r['active_cells']:,} / {r['total_cells']:,} 格 · 反转 {r['inverted_cells']} 格 · 平均孔隙度 {r['porosity_mean']:.2%}"
    return f"{r['nx']} × {r['ny']} × {r['nz']} · GRDECL 与 Ocean 交换文件"


def _verify(folder, source, record, stages):
    if (
        record.get("fingerprint") != source["fingerprint"]
        or record.get("engine") != _ENGINE
    ):
        raise Issue(
            "STALE_INPUTS",
            "原始数据或建模版本已更改，请从井头节点重新执行。",
            "dataset",
        )
    directory = _batch(folder, record["run_id"])
    if record.get("dataset") != source["dataset"] or not set(record["params"]).issubset(
        STAGES
    ):
        raise Issue(
            "INVALID_CHECKPOINT", "批次与当前数据集不匹配，请重新选择。", "dataset"
        )
    for stage in stages:
        if stage not in record["params"]:
            raise Issue(
                "MISSING_DEPENDENCY",
                "缺少前置结果，请先运行 " + stage + "。",
                "geology." + stage,
                stage=stage,
            )
        fields = [stage + ".json"]
        if stage not in ("qc", "export"):
            fields.append(stage + ".npz")
        elif stage == "export":
            fields.extend(TRANSFER.values())
            fields.extend(["model.grdecl", "ties.csv", "properties.csv"])
        for name in fields:
            p = directory / name
            if (
                not p.is_file()
                or _blocked(p)
                or record["hashes"].get(name) != geomodel.digest(p)
            ):
                raise Issue(
                    "INVALID_CHECKPOINT",
                    f"{name} 缺失或摘要与回执不符。请重新执行 {stage}。",
                    "geology." + stage,
                    file=name,
                )
    return directory


def _check_prefix(dataset, context, record, prior):
    expected = {}
    for step in context.get("_prefix", []):
        if not isinstance(step, dict) or not isinstance(step.get("params"), dict):
            continue
        op = step.get("op")
        if (
            not isinstance(op, str)
            or op not in LOCAL
            or step["params"].get("dataset") != dataset
        ):
            continue
        stage = op.split(".")[1]
        if stage in prior:
            args = {
                k: v
                for k, v in step["params"].items()
                if k not in ("dataset", "checkpoint")
            }
            expected[stage] = geomodel.parameters(stage, args)
    for stage, values in expected.items():
        if record["params"].get(stage) != values:
            raise Issue(
                "STALE_INPUTS",
                f"前置步骤 {stage} 的参数已改变。请从该步骤重新执行。",
                "geology." + stage,
                stage=stage,
            )


def _previous(folder, source, context, prior):
    identifier = context.get(source["dataset"])
    if identifier:
        directory = _batch(folder, identifier)
        record = _record(directory)
    else:
        # Branch experiments remain visible and explicitly selectable. They
        # must never silently replace the working batch of another workflow.
        history = [row for row in _history(folder, source) if "composition" not in row]
        if not history:
            raise Issue(
                "MISSING_DEPENDENCY",
                "未找到该数据集的前置结果，请从井头节点开始运行。",
                "geology.wells",
            )
        # Never silently skip over a newer partial run to reuse older output.
        record = history[0]
    _check_prefix(source["dataset"], context, record, prior)
    return record, _verify(folder, source, record, prior)


def _start(folder, source, context, prior):
    record = previous = None
    if prior:
        record, previous = _previous(folder, source, context, prior)
        if record["stage"] == prior[-1]:
            return record, previous
    run_id = uuid4().hex[:16]
    out = folder / "runs" / run_id
    out.mkdir(parents=True, exist_ok=False)
    new = {
        "engine": _ENGINE,
        "run_id": run_id,
        "dataset": source["dataset"],
        "created": _now(),
        "fingerprint": source["fingerprint"],
        "params": {},
        "hashes": {},
        "elapsed": {},
        "summaries": {},
        "derived_from": record["run_id"] if record else None,
    }
    if record:
        for s in prior:
            for key in ("params", "elapsed", "summaries"):
                new[key][s] = record[key][s]
            for ext in (".json",) if s == "qc" else (".json", ".npz"):
                name = s + ext
                shutil.copyfile(previous / name, out / name)
                new["hashes"][name] = record["hashes"][name]
    return new, out


def _audit(source, path, full):
    inv = _inventory(path, full)
    if source["signature"] != inv["signature"] or (
        full and source["fingerprint"] != inv["fingerprint"]
    ):
        raise Issue(
            "SOURCE_CHANGED",
            "原始资料列表、大小、更新时间或摘要变化。请重新登记目录并从井头开始执行。",
            "dataset",
        )


def _advance(stage, source, path, folder, values, context):
    start = time.monotonic()
    prior = STAGES[: STAGES.index(stage)]
    _audit(source, path, stage in ("wells", "export"))
    record, out = _start(folder, source, context, prior)
    extra = {"horizons": source["horizons"]} if source.get("horizons") else {}
    result = geomodel.run_stage(stage, path, out, values, **extra)
    _audit(source, path, False)
    if stage == "qc" and result.get("passed") is not True:
        raise Issue(
            "QC_FAILED",
            "模型质检未通过，请复核网格、属性和井点。",
            "geology.qc",
            details=result,
        )
    elapsed = round(time.monotonic() - start, 3)
    summary = _summary(stage, result)
    record["params"][stage] = result["params"]
    record["summaries"][stage] = summary
    record["elapsed"][stage] = elapsed
    for name in result["files"]:
        if name != Path(name).name or _blocked(out / name):
            raise Issue("INVALID_OUTPUT", "输出文件校验失败。", "geology." + stage)
        record["hashes"][name] = geomodel.digest(out / name)
    record.update(
        stage=stage, summary=summary, updated_ns=time.time_ns(), updated=_now()
    )
    _save(out / "run.json", record)
    context[source["dataset"]] = record["run_id"]
    return dict(
        result,
        run_id=record["run_id"],
        summary=summary,
        elapsed_s=elapsed,
        **({"directory": str(out)} if stage == "export" else {}),
    )


def _cache_status(path, expected):
    """Distinguish a missing file from an interrupted write and from a link."""
    try:
        info = path.lstat()
    except FileNotFoundError:
        return "missing"
    if _blocked(path) or not path.is_file() or info.st_nlink != 1:
        raise Issue(
            "INVALID_DIRECTORY",
            "交换区目标不是独立普通文件，请核实本机交换目录。",
            "kind",
        )
    return "ready" if geomodel.digest(path) == expected else "damaged"


def _stage_file(directory, record, kind, *, repair=False, payload=None):
    derived = kind in ("tops", "logs")
    if derived:
        limit = 64 if kind == "logs" else 16
        if (
            not isinstance(payload, bytes)
            or not 0 < len(payload) <= limit * 1024 * 1024
        ):
            raise Issue(
                "INVALID_CHECKPOINT", "井分层或测井曲线交换数据缺失或超限。", "kind"
            )
        expected = sha256(payload).hexdigest()
    else:
        src = directory / TRANSFER["surfaces" if kind == "faults" else kind]
        expected = record["hashes"][src.name]
    if not isinstance(expected, str) or not re.fullmatch("[0-9a-f]{64}", expected):
        raise Issue(
            "INVALID_CHECKPOINT", "交换文件记录无效，请复查原批次。", "checkpoint"
        )
    if "LOCALAPPDATA" not in os.environ:
        raise Issue(
            "WINDOWS_REQUIRED", "请在 Petrel 所在的 Windows 本机进行交接。", "kind"
        )
    parent = Path(os.environ["LOCALAPPDATA"])
    if not parent.is_absolute() or not parent.is_dir() or _blocked(parent):
        raise Issue("INVALID_DIRECTORY", "请核实本机应用数据目录。", "kind")
    for part in ("UGSci", "PetrelBridge", "Imports"):
        parent /= part
        parent.mkdir(exist_ok=True)
        if _blocked(parent):
            raise Issue(
                "INVALID_DIRECTORY", "交换区含链接，请检查本机应用数据目录。", "kind"
            )
    target = parent / ("model-" + expected + ".tsv")
    status = _cache_status(target, expected)
    damaged = status == "damaged"
    if damaged and not repair:
        raise Issue(
            "EXCHANGE_DAMAGED",
            "本机交换副本摘要不一致。请先仅运行同一批次、本组的「核对 Petrel 导入」以重建副本，再确认导入。",
            "kind",
            kind=kind,
            checkpoint=record.get("run_id"),
        )
    if status != "ready":
        tmp = parent / ("pending-" + uuid4().hex + ".tmp")
        own = False
        try:
            with tmp.open("xb") as dst:
                own = True
                with io.BytesIO(payload) if derived else src.open("rb") as fp:
                    shutil.copyfileobj(fp, dst)
                dst.flush()
                os.fsync(dst.fileno())
            if _cache_status(tmp, expected) != "ready" or _blocked(parent):
                raise Issue(
                    "INVALID_CHECKPOINT",
                    "本次复制结果摘要不一致，请核实原批次再核对。",
                    "checkpoint",
                )
            # Another expert may have staged the same immutable exchange file.
            current = _cache_status(target, expected)
            if current != "ready":
                if current != status:
                    raise Issue(
                        "DATASET_BUSY", "交换副本正在变化，请再次核对本组。", "kind"
                    )
                tmp.replace(target)
                own = False
        finally:
            if own:
                tmp.unlink(missing_ok=True)
    if _cache_status(target, expected) != "ready":
        raise Issue(
            "INVALID_CHECKPOINT", "交换文件摘要不一致，请复查原批次文件。", "kind"
        )
    transfer = {"file": target.name, "sha256": expected}
    if kind == "faults":
        # Map and Faults intentionally share the original bytes and SHA.
        transfer["stage"] = "Faults"
    return transfer, damaged


_OPTIONAL_BRIDGES = {
    "tops": ("井分层", (1, 2, 0)),
    "logs": ("测井曲线", (1, 3, 0)),
    "faults": ("原生断层解释", (1, 4, 0)),
}


def _handoff_request(op, action, args, project):
    """Only this dispatcher can attest a failed read preceded the import."""
    checking = op == "geology.import" and action in ("bridge.info", "geology.check")
    try:
        response = client.request(action, args, project)
    except Exception as exc:  # Keep lost write receipts on the uncertain path.
        if action == "geology.import":
            raise Issue(
                "OUTCOME_UNKNOWN",
                f"未收到导入回执（{type(exc).__name__}）。请先在原工程核对本组对象，勿重复写入。",
                action,
                retryable=False,
            ) from exc
        if not checking:
            raise
        raise Issue(
            "BRIDGE_IO",
            f"导入前只读核对失败（{type(exc).__name__}）。本次未提交写入，请重新核对本组。",
            action,
            submitted=False,
            preflight_op=action,
            retryable=True,
        ) from exc
    if isinstance(response, dict) and response.get("ok") is True:
        return response
    raw = response.get("error") if isinstance(response, dict) else None
    if not isinstance(raw, dict) or not all(
        isinstance(raw.get(k), str) for k in ("code", "message", "target")
    ):
        response = client.failure(
            "INVALID_RECEIPT", "未收到有效回执，请在原工程核对本组。", action
        )
        if isinstance(raw, dict) and raw.get("committed"):
            response["error"]["committed"] = True
    error = dict(response["error"])
    # A downstream error cannot turn an attempted write into a safe retry.
    if "preflight_op" in error:
        error.pop("preflight_op")
        error.pop("submitted", None)
    if checking and not error.get("committed"):
        error.update(submitted=False, preflight_op=action)
    return {**response, "error": error}


def _optional_bridge(project, kind, op):
    """The v1 envelope reports AssemblyVersion.ToString(3) on current hosts."""
    label, minimum = _OPTIONAL_BRIDGES[kind]
    reply = _handoff_request(op, "bridge.info", {}, project)
    if reply.get("ok") is not True:
        return reply
    if reply.get("project") != project:
        raise Issue("PROJECT_MISMATCH", f"检测{label}能力时工程已切换。", "project")
    info = reply.get("result")
    version = info.get("version") if isinstance(info, dict) else None
    if not (
        isinstance(version, str)
        and re.fullmatch(r"[0-9]{1,5}(?:\.[0-9]{1,5}){2,3}", version)
        and tuple(map(int, version.split("."))) >= minimum
        and type(info.get("protocol")) is int
        and info["protocol"] == 1
        and info.get("hostVersion") == "2022.2"
    ):
        raise Issue(
            "BRIDGE_UPGRADE",
            f"{label}交接需要 Petrel 2022.2 的 Bridge {'.'.join(map(str, minimum))} 或更新兼容版及协议 1。请重新检测目标实例。",
            "connection",
        )
    return None


def _tops_exchange(directory, record):
    from .geomodel.marker_export import build_markers, marker_summary

    try:
        payload = build_markers(directory, record)
    except ValueError as exc:
        reason = str(exc)
        code = re.match(r"\[(TOPS_[A-Z_]+)\] ", reason)
        raise Issue(
            code[1] if code else "TOPS_INPUT",
            reason[:500],
            "checkpoint",
            checkpoint=record["run_id"],
            kind="tops",
        ) from exc
    summary = marker_summary(payload)
    _, _, batch, group = payload[:256].partition(b"\n")[0].decode().split("\t")
    return payload, {
        "batch": batch,
        "group_sha256": group,
        "wells_sha256": record["hashes"]["ocean_wells.tsv"],
        "logs_sha256": record["hashes"]["logs.npz"],
        "records": summary["picks"],
        "marker_summary": summary,
    }


def _logs_exchange(directory, record):
    from .geomodel.log_export import build_logs, log_summary

    try:
        payload = build_logs(directory, record)
    except ValueError as exc:
        reason = str(exc)
        code = re.match(r"\[(LOGS_[A-Z_]+)\] ", reason)
        raise Issue(
            code[1] if code else "LOGS_INPUT",
            reason[:500],
            "checkpoint",
            checkpoint=record["run_id"],
            kind="logs",
        ) from exc
    summary = log_summary(payload)
    _, _, batch, group = payload[:256].partition(b"\n")[0].decode().split("\t")
    return payload, {
        "batch": batch,
        "group_sha256": group,
        "wells_sha256": record["hashes"]["ocean_wells.tsv"],
        "logs_sha256": record["hashes"]["logs.npz"],
        "records": summary["samples"],
        "summary": f"LOG={len(summary['versions'])}",
        "log_summary": summary,
    }


def _logs_consistent(op, result, expected, before):
    """Bind both log versions and all child curves to the inspected survey."""
    summary = expected["log_summary"]
    versions = summary["versions"]
    if (
        any(result.get(k) != v for k, v in expected.items() if k != "log_summary")
        or (
            "log_summary" in result
            and json.dumps(result["log_summary"], sort_keys=True)
            != json.dumps(summary, sort_keys=True)
        )
        or type(result.get("records")) is not int
        or type(result.get("verified")) is not bool
        or type(result.get("inventory_only")) is not bool
        or "reference_sha256" not in result
        or not _readback_consistent(op, result)
    ):
        return False
    for phase in ("before", "after"):
        counts = result.get(phase)
        if not isinstance(counts, dict) or any(
            type(counts.get(k)) is not int or counts[k] < 0 for k in ("LOG", "WELL_LOG")
        ):
            return False
    if result["verified"] or result.get("ready") is True:
        wells = result["before"].get("WELL")
        if (
            type(wells) is not int
            or wells < summary["wells"]
            or result["after"].get("WELL") != wells
        ):
            return False
    if op == "geology.import":
        if (
            not before
            or result["reference_sha256"] != before["reference_sha256"]
            or result["before"] != before["after"]
            or result["after"]["LOG"] - result["before"]["LOG"] != len(versions)
            or result["after"]["WELL_LOG"] - result["before"]["WELL_LOG"]
            != summary["curves"]
        ):
            return False
    elif not result["verified"]:
        return not result.get("ready") or (
            result.get("objects") == []
            and result["before"]["LOG"] == result["before"]["WELL_LOG"] == 0
        )
    elif result.get("already_imported") is not True or result.get("ready") is not False:
        return False
    objects = result.get("objects")
    if (
        result["inventory_only"]
        or not isinstance(objects, list)
        or len(objects) != len(versions)
        or result["after"]["LOG"] != len(versions)
        or result["after"]["WELL_LOG"] != summary["curves"]
    ):
        return False
    batch = expected["batch"].rsplit("_", 2)[0]
    names = {"PORO": batch + "_PROS", "LITH": batch + "_LITH_CODE"}
    found, ids, children = set(), set(), set()
    for obj in objects:
        if not isinstance(obj, dict):
            return False
        code, key, signature = (
            obj.get("curve"),
            obj.get("id"),
            obj.get("child_signature"),
        )
        if (
            not isinstance(code, str)
            or code not in versions
            or code in found
            or obj.get("kind") != "LOG"
            or obj.get("name") != names[code]
            or obj.get("native_domain") != "MD"
            or obj.get("native_index_verified") is not True
            or not isinstance(key, str)
            or not key.strip()
            or key in ids
            or not isinstance(signature, str)
            or not re.fullmatch("[a-f0-9]{64}", signature)
            or signature in children
            or any(
                type(obj.get(k)) is not int or obj[k] != v
                for k, v in {**versions[code], "missing": 0}.items()
            )
        ):
            return False
        for field, limit in (
            ("max_md_error_m", 0.001),
            ("max_value_error", 1e-6 if code == "PORO" else 0),
        ):
            value = obj.get(field)
            if type(value) not in (int, float) or not 0 <= value <= limit:
                return False
        found.add(code)
        ids.add(key)
        children.add(signature)
    return True


def _faults_exchange(directory, record):
    from .geomodel.fault_export import fault_exchange

    try:
        return None, fault_exchange(directory, record)
    except ValueError as exc:
        reason = str(exc)
        code = re.match(r"\[(FAULTS_[A-Z_]+)\] ", reason)
        raise Issue(
            code[1] if code else "FAULTS_INPUT",
            reason[:500],
            "checkpoint",
            checkpoint=record["run_id"],
            kind="faults",
        ) from exc


def _faults_consistent(op, result, expected, before):
    """Require the fault projection, not a second Map receipt for its SHA."""
    summary = expected["fault_summary"]
    by_fault = summary["by_fault"]
    if (
        any(result.get(k) != v for k, v in expected.items() if k != "fault_summary")
        or (
            "fault_summary" in result
            and json.dumps(result["fault_summary"], sort_keys=True)
            != json.dumps(summary, sort_keys=True)
        )
        or type(result.get("records")) is not int
        or type(result.get("verified")) is not bool
        or type(result.get("inventory_only")) is not bool
        or "reference_sha256" not in result
        or not _readback_consistent(op, result)
    ):
        return False
    for phase in ("before", "after"):
        counts = result.get(phase)
        if (
            not isinstance(counts, dict)
            or "FAULT" not in counts
            or any(type(v) is not int or v < 0 for v in counts.values())
        ):
            return False
    if result["verified"] or result.get("ready") is True:
        if any(result["before"].get(k, 0) < 1 for k in ("SURFACE", "WELL", "GRID")):
            return False
    if op == "geology.import":
        if (
            not before
            or result["reference_sha256"] != before["reference_sha256"]
            or result["before"] != before["after"]
            or result["after"] != {**result["before"], "FAULT": len(by_fault)}
        ):
            return False
    elif not result["verified"]:
        return not result.get("ready") or (
            result.get("objects") == [] and result["before"]["FAULT"] == 0
        )
    elif result.get("already_imported") is not True or result.get("ready") is not False:
        return False
    objects = result.get("objects")
    if (
        result["inventory_only"]
        or not isinstance(objects, list)
        or len(objects) != len(by_fault)
        or result["after"]["FAULT"] != len(by_fault)
    ):
        return False
    names, ids, folders, children = set(), set(), set(), set()
    for obj in objects:
        if not isinstance(obj, dict):
            return False
        name, key, folder = obj.get("name"), obj.get("id"), obj.get("folder_id")
        signature = obj.get("child_signature")
        error = obj.get("max_xyz_error_m")
        if (
            obj.get("kind") != "FAULT"
            or not isinstance(name, str)
            or name not in by_fault
            or name in names
            or not isinstance(key, str)
            or not key.strip()
            or key in ids
            or not isinstance(folder, str)
            or not folder.strip()
            or obj.get("folder_name") != expected["batch"]
            or obj.get("domain") != "ELEVATION_DEPTH"
            or obj.get("context_free") is not True
            or not isinstance(signature, str)
            or not re.fullmatch("[a-f0-9]{64}", signature)
            or signature in children
            or type(error) not in (int, float)
            or not 0 <= error <= 0.001
            or any(
                type(obj.get(k)) is not int or obj[k] != v
                for k, v in (
                    ("sticks", by_fault[name]["sticks"]),
                    ("samples", by_fault[name]["points"]),
                    ("missing", 0),
                )
            )
        ):
            return False
        names.add(name)
        ids.add(key)
        folders.add(folder)
        children.add(signature)
    return len(folders) == 1 and folders.isdisjoint(ids)


def _tops_details(obj, summary):
    """Also compare per-horizon evidence when the host returns it."""
    horizons = summary["horizons"]
    if "horizons" in obj:
        rows = obj["horizons"]
        if not isinstance(rows, list) or len(rows) != len(horizons):
            return False
        ids = set()
        for row, (name, samples) in zip(rows, horizons.items()):
            if (
                not isinstance(row, dict)
                or row.get("name") != name
                or type(row.get("samples")) is not int
                or row["samples"] != samples
                or not isinstance(row.get("id"), str)
                or not row["id"].strip()
                or row["id"] in ids
            ):
                return False
            ids.add(row["id"])
    for key in ("max_md_error_m", "max_marker_error_m", "max_trajectory_error_m"):
        if key in obj and (
            type(obj[key]) not in (int, float) or not 0 <= obj[key] <= 0.001
        ):
            return False
    return obj.get("missing_zones_excluded", True) is True and all(
        key not in obj or (type(obj[key]) is int and obj[key] == count)
        for key, count in (
            ("missing_pairs", summary["missing_pairs"]),
            ("zone_count", len(horizons) - 1),
        )
    )


def _tops_consistent(op, result, expected, before):
    """Bind the object readback and both supporting files to the same exchange."""
    if (
        any(
            result.get(k) != expected[k]
            for k in ("batch", "group_sha256", "wells_sha256", "logs_sha256", "records")
        )
        or type(result.get("records")) is not int
        or not isinstance(result.get("verified"), bool)
        or not isinstance(result.get("after"), dict)
        or "reference_sha256" not in result
        or not _readback_consistent(op, result)
        or not isinstance(result.get("inventory_only"), bool)
    ):
        return False
    summary = expected["marker_summary"]
    if result.get("marker_summary", summary) != summary:
        return False
    if op == "geology.import":
        if (
            not before
            or result["reference_sha256"] != before["reference_sha256"]
            or result.get("before") != before["after"]
        ):
            return False
    elif not result.get("verified"):
        # Unavailable or conflicting objects can be reported for review.
        return not result.get("ready") or (
            result.get("verified") is False and result.get("objects") == []
        )
    elif result.get("already_imported") is not True or result.get("ready") is not False:
        return False
    objects = result.get("objects")
    if (
        not isinstance(objects, list)
        or len(objects) != 1
        or not isinstance(objects[0], dict)
    ):
        return False
    obj = objects[0]
    return (
        not result["inventory_only"]
        and _tops_details(obj, summary)
        and obj.get("kind") == "TOPS"
        and obj.get("name") == expected["batch"].rsplit("_", 1)[0]
        and isinstance(obj.get("id"), str)
        and bool(obj["id"].strip())
        and all(
            type(obj.get(k)) is int and obj[k] == v
            for k, v in (
                ("samples", summary["picks"]),
                ("wells", summary["wells"]),
                ("horizon_count", len(summary["horizons"])),
            )
        )
    )


def _dispatch(op, args, project, agent, context):
    if not op.startswith("geology."):
        raise Issue("UNKNOWN_OPERATION", "请选择地质建模步骤。", "op")
    form = prepare(op, {**args, "project": project})
    if not form["valid"]:
        raise Issue(
            "INVALID_ARGUMENT",
            "请复核建模参数。",
            op,
            errors=form["errors"],
            missing=form["missing"],
        )
    values = form["values"]
    values.pop("project")
    dataset = values.pop("dataset")
    checkpoint = values.pop("checkpoint", "")
    # Only the pipeline can turn its own export and ready receipts into a
    # concrete checkpoint. A previous read may also have set context[dataset].
    ready_sha256 = context.pop("_ready_sha256", None)
    if op == "geology.import" and not checkpoint:
        raise Issue(
            "CHECKPOINT_REQUIRED",
            "请先执行本数据集的导出和导入前核对，或在单独导入时明确指定经质检的批次。",
            "checkpoint",
        )
    current = context.get(dataset)
    anchors = context.setdefault("_anchors", {})
    if checkpoint:
        # A saved plan may carry the same starting checkpoint on every
        # stage. Continue the new branch, but never ignore a different pin.
        # Running from wells intentionally starts a new batch, so the first
        # trajectories step establishes the saved plan's source checkpoint.
        # Full pipelines have an immutable plan. In the debugger, only the
        # trajectory node originally following these wells may inherit the
        # new run in place of its saved pin. An edited pin needs a fresh start.
        starting = (
            op == "geology.trajectories"
            and anchors.get(dataset) == "wells"
            and context.get("_planned_trajectory", True)
        )
        continuing = op in LOCAL and anchors.get(dataset) == checkpoint
        if current and current != checkpoint and not (starting or continuing):
            raise Issue(
                "STALE_INPUTS",
                "指定的起始批次与本次执行不一致。请核对批次号，切换时请重置调试并从目标步骤运行。",
                "checkpoint",
                current_run=current,
                requested_run=checkpoint,
            )
        context.setdefault(dataset, checkpoint)
    folder = _folder(agent, dataset)
    with _lock(folder):
        source = _read(
            folder / "source.json",
            "找不到当前专家的数据集，请在地质建模页登记本机目录。",
        )
        path = _directory(source["path"])
        if op in LOCAL:
            result = _advance(op.split(".")[1], source, path, folder, values, context)
            if op == "geology.wells":
                anchors[dataset] = "wells"
            elif checkpoint or anchors.get(dataset) == "wells":
                anchors[dataset] = checkpoint
            return {"ok": True, "project": project, "result": result}
        if not project:
            raise Issue("PROJECT_REQUIRED", "请先连接新建的未命名空白工程。", "project")
        _audit(source, path, True)
        record, directory = _previous(folder, source, context, STAGES)
        adapters = {
            "tops": (_tops_exchange, _tops_consistent, "marker_summary"),
            "logs": (_logs_exchange, _logs_consistent, "log_summary"),
            "faults": (_faults_exchange, _faults_consistent, "fault_summary"),
        }
        pending = context.pop("_preflight_optional", ())
        if pending:
            # Check the actual optional inputs before writing any earlier
            # group. _previous already revalidated all files against this
            # manifest. Retain only its fingerprint in this execution.
            signature = sha256(json.dumps(record, sort_keys=True).encode()).hexdigest()
            checked = context.setdefault("_optional_checked", {}).setdefault(
                dataset, {}
            )
            needed = [k for k in pending if checked.get(k) != signature]
            if needed:
                for k in needed:
                    adapters[k][0](directory, record)
                error = _optional_bridge(
                    project, max(needed, key=lambda k: _OPTIONAL_BRIDGES[k][1]), op
                )
                if error is not None:
                    return error
                checked.update(dict.fromkeys(needed, signature))
        payload = expected = before = None
        kind = values["kind"]
        if kind in OPTIONAL_TRANSFERS:
            error = _optional_bridge(project, kind, op)
            if error is not None:
                return error
            build, consistent, summary_key = adapters[kind]
            payload, expected = build(directory, record)
        transfer, repaired = _stage_file(
            directory,
            record,
            values["kind"],
            repair=op == "geology.check",
            payload=payload,
        )
        if (
            op == "geology.import"
            and ready_sha256 is not None
            and ready_sha256 != transfer["sha256"]
        ):
            raise Issue(
                "STALE_INPUTS",
                "交换文件与本组导入前核对的摘要不一致，请重新核对原批次。",
                "geology.check",
            )
        start = time.monotonic()
        # Optional data is sent once, only after a fresh, read-only gate
        # for the very same project token and content-addressed file.
        actions = (
            ("geology.check", op) if expected and op == "geology.import" else (op,)
        )
        for action in actions:
            response = _handoff_request(op, action, transfer, project)
            if response.get("error", {}).get("code") == "UNKNOWN_OPERATION":
                version = ".".join(
                    map(str, _OPTIONAL_BRIDGES.get(kind, ("", (1, 1, 2)))[1])
                )
                raise Issue(
                    "BRIDGE_UPGRADE",
                    f"当前 Petrel Bridge 不支持地质交接，建议安装 {version} 或更高兼容版，在新实例复查。",
                    "connection",
                )
            if not response.get("ok"):
                return response
            result = response.get("result")
            inventory = (
                isinstance(result, dict) and result.get("inventory_only") is True
            )
            if inventory and action == "geology.check":
                result.update(
                    verified=False,
                    ready=False,
                    inventory_note="当前工程已保存、只读或不属于本次隔离导入。仅核对目录，未读取对象内容，不能作为导入验证。",
                )
            if (
                not isinstance(result, dict)
                or str(result.get("sha256", "")).lower() != transfer["sha256"]
                or expected
                and (
                    response.get("project") != project
                    or not consistent(action, result, expected, before)
                )
                or (action == "geology.import" or result.get("verified") is True)
                and (
                    inventory
                    or not all(result.get(k) is True for k in _VERIFICATION)
                    or result.get("units") != "m/m/m/m"
                    or result.get("crs_issue")
                    or not _readback_consistent(action, result)
                    or not isinstance(result.get("objects"), list)
                    or not result["objects"]
                    or (
                        values["kind"] == "wells"
                        and not _working_wells_verified(result)
                    )
                )
            ):
                if action != op:
                    raise Issue(
                        "IMPORT_UNVERIFIED",
                        "导入前复核未能确认同组批次、摘要或对象状态。本次未提交写入，请在原工程重新核对本组。",
                        action,
                        submitted=False,
                        preflight_op=action,
                        retryable=True,
                    )
                raise Issue(
                    "IMPORT_UNVERIFIED",
                    "回执未能证明同一批次、文件摘要、对象身份和数据内容。请在原工程执行导入核对，勿重复写入。",
                    action,
                    retryable=False,
                )
            if expected:
                result[summary_key] = expected[summary_key]
            expect = "ready" if action != op else values.get("expect", "status")
            if repaired:
                result["exchange_repaired"] = True
            ready = (
                all(
                    result.get(field) is True
                    for field in (
                        "ready",
                        "same_group",
                        "unnamed",
                        "owned",
                        "writable",
                        "name_blank",
                        "project_info_available",
                        "same_reference",
                        "metric_confirmed",
                    )
                )
                and result.get("project_closed") is False
                and result.get("project_file_present") is False
                and result.get("already_imported") is False
                and result.get("units") == "m/m/m/m"
                and not result.get("blocked_code")
                and not result.get("crs_issue")
                and _readback_consistent(action, result)
            )
            result["transfer_status"] = (
                "verified"
                if result.get("verified") is True
                else "ready"
                if ready
                else "review"
            )
            if expect == "ready" and not ready:
                result["ready"] = False
            if expect != "status" and result.get(expect) is not True:
                reason = "请核实未命名空白工程、可写状态、单位及是否为同一模型批次。"
                if result.get("blocked_code") == "GEOLOGY_INITIAL_DIRTY":
                    reason = "工程在首次导入前已有未保存的修改。请保留原工程，另开未做修改的独立空白工程并重新核对。"
                elif result.get(
                    "blocked_code"
                ) == "GEOLOGY_CRS_UNAVAILABLE" or result.get("crs_issue"):
                    field = str(result.get("crs_issue") or "坐标系信息")[:80]
                    reason = f"Petrel 无法读取工程坐标系的 {field}。请在独立工程复核坐标系与原生单位后重试。"
                elif not _readback_consistent(action, result):
                    reason = "两次工程核对不一致或回读证据不全。请暂停编辑，确认连接的工程后只重试本组核对。"
                elif result.get("same_group") is False:
                    reason = "已导入其他批次，请选择同一批次，或另开空白工程。"
                elif result.get("same_reference") is False:
                    reason = "工程坐标系或单位已变化。请先复核首组导入时的坐标和单位。"
                elif result.get("metric_confirmed") is False:
                    reason = (
                        "工程未能确认米制单位，请核对 XYZ、MD 以及坐标系的原生单位。"
                    )
                elif expect == "verified" and result.get("content_matches"):
                    reason = "存在相同内容，但缺少本批次的有效提交凭证，请检查原会话与对象身份。"
                elif expect == "verified":
                    reason = (
                        "尚未核对到本批次的对应对象，请复查目标工程及该组导入回执。"
                    )
                elif result.get("already_imported"):
                    reason = "同组对象已存在。请只做导入后核对，避免重复新增。"
                elif result.get("units") and result["units"] != "m/m/m/m":
                    reason = "XYZ 和 MD 的原生单位须为米。当前为 " + str(
                        result["units"]
                    )
                elif result.get("blocked_code") == "GEOLOGY_PRIOR_SOURCE":
                    earlier = {
                        "Map": "层面",
                        "Wells": "井轨迹",
                        "Grid": "网格",
                        "Tops": "井分层",
                        "Logs": "测井曲线",
                        "Faults": "原生断层解释",
                    }.get(result.get("blocked_target"), "前一组")
                    reason = f"已导入的{earlier}交换副本缺失或损坏。请先核对原批次的{earlier}组，重建副本并回读后再继续。"
                elif result.get("blocked_reason"):
                    reason += " " + str(result["blocked_reason"])[:250]
                if inventory:
                    reason = result["inventory_note"] + reason
                code = result.get("blocked_code")
                if isinstance(code, str) and code.startswith(
                    ("GEOLOGY_TOPS_", "GEOLOGY_LOGS_", "GEOLOGY_FAULTS_")
                ):
                    raise Issue(
                        code,
                        str(result.get("blocked_reason") or reason)[:500],
                        result.get("blocked_target") or kind,
                        check=result,
                        retryable=False,
                    )
                raise Issue("GEOLOGY_NOT_READY", reason, action, check=result)
            if action != op:
                before = result
                continue
            result.update(
                run_id=record["run_id"],
                kind=values["kind"],
                elapsed_s=round(time.monotonic() - start, 3),
            )
            context[dataset] = record["run_id"]
        return response


def request(op, args, project, agent_id, context=None):
    return _guard(
        _dispatch, op, args, project, agent_id, context if context is not None else {}
    )


def report(agent, dataset, identifier):
    return _guard(_report, agent, dataset, identifier)


def _report(agent, dataset, identifier):
    folder = _folder(agent, dataset)
    source = _read(folder / "source.json")
    directory = _batch(folder, identifier)
    record = _record(directory)
    _verify(folder, source, record, record["params"])
    details = {
        k: _read(directory / (k + ".json")) for k in record["params"] if k in STAGES
    }
    return {
        "ok": True,
        "result": dict(record, directory=str(directory), details=details),
    }


def resqml_download(agent, body):
    """Build a temporary artifact only for the exact displayed model receipt."""
    from contextlib import ExitStack
    from tempfile import TemporaryFile

    def checked():
        if (
            not isinstance(body, dict)
            or set(body)
            != {
                "dataset",
                "run_id",
                "export_sha256",
                "profile",
            }
            or body["profile"] not in ("petrel2022", "eml")
        ):
            raise Issue("INVALID_CHECKPOINT", "请从已导出的模型批次下载。", "run_id")
        folder = _folder(agent, body["dataset"])
        with _lock(folder):
            source = _read(folder / "source.json")
            directory = _batch(folder, body["run_id"])
            record = _record(directory)
            _verify(folder, source, record, STAGES)
            if (
                record["stage"] != "export"
                or body["export_sha256"] != record["hashes"]["export.json"]
            ):
                raise Issue(
                    "STALE_INPUTS",
                    "导出回执已改变，请重新核对此批后下载。",
                    "geology.export",
                )
            qc = _read(directory / "qc.json")
            export = _read(directory / "export.json")
            from .geomodel.resqml_export import write_archive

            with ExitStack() as handles:
                stream = handles.enter_context(TemporaryFile())
                try:
                    write_archive(
                        stream, directory, record, qc, export, body["profile"]
                    )
                except ImportError as exc:
                    raise Issue(
                        "RESQML_DEPENDENCIES",
                        "请在插件后端按 requirements-geology.txt 核对 h5py 3.10 至 3.x，重载插件后重试此批。",
                        "environment",
                    ) from exc
                except (ValueError, RuntimeError, KeyError, ArithmeticError) as exc:
                    raise Issue(
                        "RESQML_VALIDATION",
                        f"交换包核对失败。{str(exc)[:300]}",
                        "geology.export",
                    ) from exc
                # Confirm all inputs still match after HDF/ZIP serialization.
                _verify(folder, source, record, STAGES)
                if _record(directory) != record:
                    raise Issue(
                        "STALE_INPUTS",
                        "批次在打包期间发生变化，请重新核对此批。",
                        "run_id",
                    )
                checksum = sha256()
                for block in iter(lambda: stream.read(1024 * 1024), b""):
                    checksum.update(block)
                size = stream.tell()
                stream.seek(0)
                handles.pop_all()  # The streaming HTTP response now owns this file.
                return {
                    "ok": True,
                    "file": stream,
                    "size": size,
                    "sha256": checksum.hexdigest(),
                    "run_id": record["run_id"],
                }

    return _guard(checked)


def profile(source, mapping=None):
    """Local table/units pre-check. Only categorical availability is used by planning."""
    from .geomodel import observations

    issues = []
    wells = 0
    prefix = 0
    try:
        _, heads = observations.wells(source, {}, {"x_prefix": 0})
        wells = heads["wells"]
        lo, hi = heads["x_m"]
        if lo >= 10000000 and int(lo // 1e6) == int(hi // 1e6):
            prefix = int(lo // 1e6) * 1000000
    except (ValueError, OSError) as e:
        issues.append(str(e)[:160])
    layers = {}
    picks = {}
    by_label = {s["zone"].casefold(): f"d{i}-1" for i, s in enumerate(mapping or [], 1)}
    for key in ("井轨迹", "测井解释", "测井（岩性）", "分层", "顶面构造"):
        try:
            folder = observations.folder(source, key)
            if key == "分层":
                for f in observations.tables(folder):
                    with observations.open_text(f) as handle:
                        if observations.fields(handle.readline())[:3] != [
                            "wellname",
                            "surface",
                            "md",
                        ]:
                            raise ValueError("请检查井分层表头与 MD 单位。")
                        for line in handle:
                            fields = line.replace(",", " ").split()
                            if len(fields) >= 3:
                                label = fields[1].casefold()
                                slot = by_label.get(label) if mapping else label
                                if slot and re.fullmatch("d[1-7]-1", slot):
                                    picks.setdefault(slot, set()).add(fields[0].upper())
            if key == "顶面构造":
                if mapping:
                    layers = dict.fromkeys(by_label.values(), 1)
                    continue
                for f in folder.iterdir():
                    if not f.is_file() or f.suffix.lower() not in (
                        ".dat",
                        ".tsv",
                        ".txt",
                        ".csv",
                    ):
                        continue
                    match = re.match(
                        r"^(?:d([1-7])[-_.]dep(?:th)?|dep(?:th)?[-_.]d([1-7]))(?:[-_.]|$)",
                        f.name.lower(),
                    )
                    if not match:
                        continue
                    zone = "d" + (match[1] or match[2]) + "-1"
                    with observations.open_text(f) as handle:
                        head = handle.readline().lower()
                    if (
                        "time" in head
                        or "twt" in head
                        or not re.search(
                            r"(?:\bdepth|tvdss|深度)(?:[_-]m|[（(\[](?:m|米)[）)\]])?\s*$",
                            head,
                        )
                    ):
                        issues.append(zone + " 的标识不是深度，未选用。")
                        continue
                    layers[zone] = layers.get(zone, 0) + 1
        except (ValueError, OSError) as e:
            issues.append(str(e)[:160])
    available = sorted(k for k, v in layers.items() if v == 1)
    if len(available) < 2:
        issues.append("需要至少两个唯一且单位明确的深度面。")
    if (
        len(
            [
                f
                for f in source.iterdir()
                if f.is_file() and f.stem.lower() in ("边界", "boundary")
            ]
        )
        != 1
    ):
        issues.append("需要一份建模边界文件。")
    intervals = [(a, b) for a, b in itertools.pairwise(available)]
    default = max(
        intervals,
        key=lambda ab: len(picks.get(ab[0], set()) & picks.get(ab[1], set())),
        default=None,
    )
    return {
        "wells": wells,
        "x_prefix": prefix,
        "depths": available,
        "interval": default,
        "picked": [k for k in available if picks.get(k)],
        "issues": issues,
    }


def preview(agent, dataset, identifier):
    def checked():
        from .geo_preview import read_preview

        folder = _folder(agent, dataset)
        source = _read(folder / "source.json")
        directory = _batch(folder, identifier)
        record = _record(directory)
        _verify(folder, source, record, STAGES[: STAGES.index("properties") + 1])
        return {"ok": True, "result": read_preview(directory)}

    return _guard(checked)


@lru_cache(maxsize=24)
def _well_scores(directory, signature):
    # The caller verifies the complete prefix before each cache lookup.
    from .geomodel.validation import validate_controls

    return validate_controls(directory)


@lru_cache(maxsize=8)
def _support_scores(directory, signature, radius):
    from .geomodel.support import evaluate_support

    return evaluate_support(directory, radius)


def _property_check(agent, dataset, identifier, evaluator, *extra):
    def checked():
        folder = _folder(agent, dataset)
        with _lock(folder):
            source = _read(folder / "source.json")
            directory, signature = _property_run(folder, source, identifier)
            scores = evaluator(directory, signature, *extra)
            return {
                "ok": True,
                "result": {**scores, "run_id": identifier, "dataset": dataset},
            }

    return _guard(checked)


def validate_wells(agent, dataset, identifier):
    return _property_check(agent, dataset, identifier, _well_scores)


def check_support(agent, dataset, identifier, radius=1500):
    if type(radius) not in (float, int) or not 1 <= radius <= 20000:
        return client.failure(
            "INVALID_RADIUS", "请输入 1 至 20,000 米的水平检查半径。", "radius_m"
        )
    return _property_check(agent, dataset, identifier, _support_scores, float(radius))


@lru_cache(maxsize=12)
def _sensitivity(directory, signature, path, fingerprint, selections=()):
    from .geomodel.sensitivity import evaluate_policies, evaluate_selection

    if selections:
        return evaluate_selection(path, directory, selections)
    return evaluate_policies(path, directory)


def _property_run(folder, source, identifier):
    directory = _batch(folder, identifier)
    record = _record(directory)
    stages = STAGES[: STAGES.index("properties") + 1]
    _verify(folder, source, record, stages)
    signature = tuple(
        record["hashes"][s + ext] for s in stages for ext in (".json", ".npz")
    )
    return directory, signature


def unit_sensitivity(agent, dataset, identifier, *, selections=None):
    """Read-only unit trials. Verify the actual input before using any cache."""
    if selections is not None and (
        not isinstance(selections, list)
        or not 1 <= len(selections) <= 100
        or any(x not in ("exclude", "percent", "fraction") for x in selections)
    ):
        return client.failure(
            "INVALID_SELECTION",
            "请为每口待核实井选择隔离、百分数或小数，最多 100 口。",
            "selections",
        )
    choices = tuple(selections or ())

    def checked():
        folder = _folder(agent, dataset)
        with _lock(folder):
            source = _read(folder / "source.json")
            directory, signature = _property_run(folder, source, identifier)
            path = _directory(source["path"])
            _audit(source, path, True)
            stats = _sensitivity(
                directory, signature, path, source["fingerprint"], choices
            )
            _audit(source, path, False)
            return {
                "ok": True,
                "result": {**stats, "run_id": identifier, "dataset": dataset},
            }

    return _guard(checked)


@lru_cache(maxsize=3)
def _survey_diagnostics(directory, signature, path, fingerprint):
    from .geomodel.survey_audit import audit_surveys

    return audit_surveys(path, directory)


def survey_diagnostics(agent, dataset, identifier):
    """Re-read original measurements only for a locally verified model."""

    def checked():
        folder = _folder(agent, dataset)
        with _lock(folder):
            source = _read(folder / "source.json")
            directory = _batch(folder, identifier)
            record = _record(directory)
            _verify(folder, source, record, STAGES[:2])
            path = _directory(source["path"])
            _audit(source, path, True)
            signature = tuple(
                record["hashes"][s + ext]
                for s in STAGES[:2]
                for ext in (".json", ".npz")
            )
            stats = _survey_diagnostics(
                directory, signature, path, source["fingerprint"]
            )
            _audit(source, path, False)
            return {
                "ok": True,
                "result": {**stats, "run_id": identifier, "dataset": dataset},
            }

    return _guard(checked)


def inspect_unit_binding(agent, dataset, identifier, binding):
    """Explain pinned decisions in a saved step without returning raw samples."""

    def checked():
        from .geomodel import observations, parameters

        params = parameters("logs", {"well_units": binding})
        if not params.get("well_units"):
            raise Issue("INVALID_SELECTION", "请选择已有逐井设置的流程。", "well_units")
        codes = binding.split(":")[1]
        folder = _folder(agent, dataset)
        with _lock(folder):
            source = _read(folder / "source.json")
            directory = _batch(folder, identifier)
            _verify(folder, source, _record(directory), STAGES[:3])
            path = _directory(source["path"])
            _audit(source, path, True)
            issue = _read(directory / "logs.json")["ambiguous_pros"]
            if (
                issue["wells"] != len(codes)
                or observations.unit_binding(path, issue["details"], codes) != binding
            ):
                raise Issue(
                    "STALE_INPUTS",
                    "待核井或曲线已改变。请返回原批次复查，或清除逐井设置后重新试算。",
                    "well_units",
                )
            _audit(source, path, False)
            return {
                "ok": True,
                "result": {
                    "run_id": identifier,
                    "dataset": dataset,
                    "rows": [
                        {"well": row["well"], "policy": observations.UNIT_CODES[c]}
                        for row, c in zip(issue["details"], codes)
                    ],
                },
            }

    return _guard(checked)


def compare_runs(agent, dataset, identifier, reference):
    """Require two verified runs under exactly one dataset and expert."""

    def checked():
        from .geomodel.comparison import compare_models

        if reference == identifier:
            raise Issue("SAME_RUN", "请选择另一个批次作基准。", "reference")
        folder = _folder(agent, dataset)
        with _lock(folder):
            source = _read(folder / "source.json")
            directory, _ = _property_run(folder, source, identifier)
            try:
                prior, _ = _property_run(folder, source, reference)
            except Issue as exc:
                error = exc.response["error"]
                raise Issue(
                    error["code"], "基准批次核对失败。" + error["message"], "reference"
                ) from exc
            stats = compare_models(prior, directory)
            return {
                "ok": True,
                "result": {
                    **stats,
                    "run_id": identifier,
                    "reference_id": reference,
                    "dataset": dataset,
                },
            }

    return _guard(checked)
