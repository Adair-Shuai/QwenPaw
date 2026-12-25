"""Account and agent scoped, immutable data revisions and study inputs."""

from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from uuid import UUID, uuid4

from fastapi import File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import ValidationError
from .field_data import FieldData, Direction, read_daily, read_network, summary
from .field_solver import Study, solve_field


def write_json(path, item):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(item, encoding="utf-8")
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def problem(code, exc):
    loc = []
    message = str(exc)
    if isinstance(exc, ValidationError):
        info = exc.errors()[0]
        loc = list(info["loc"])
        message = (
            ".".join(map(str, loc)) + " · " + info["msg"].removeprefix("Value error, ")
        )
    return HTTPException(422, dict(code=code, path=loc, message=message))


def load_project(folder):
    path = folder / "project.json"
    if not path.is_file():
        raise HTTPException(404, "当前工作区找不到该单库工程")
    try:
        return FieldData.model_validate_json(path.read_bytes())
    except ValidationError as exc:
        raise problem("DAMAGED_PROJECT", exc) from exc


def restore_study(data, body):
    """Check provenance across workspaces before replaying inputs. Ignore saved outputs."""
    sources = body.get("sources")
    digests = sorted(v.digest for v in data.modes.values())
    if (
        not isinstance(sources, list)
        or not all(isinstance(s, str) for s in sources)
        or sorted(sources) != digests
    ):
        raise ValueError("方案与当前工程的注采日报不一致，请先打开配套单库工程")
    layout = data.network
    if body.get("revision") != (layout.revision if layout else None):
        raise ValueError("方案与当前工程的管网版本不一致，请先打开配套单库工程")
    if body.get("ledgerDigest", "") != (layout.ledgerDigest if layout else ""):
        raise ValueError("方案未匹配当前管道台账，请用配套工程重新导出方案")
    if "waterAvailable" in body and body["waterAvailable"] != any(
        v.water is not None for v in data.modes.values()
    ):
        raise ValueError("方案与工程的产水数据版本不同，请用配套工程重新计算")
    return Study.model_validate(body.get("plan"))


def install(router, scope, identity, network_root):
    def directory(request, identifier):
        return scope(request) / "fields" / identifier.hex

    @router.get("/fields")
    def fields(request: Request):
        items = []
        for path in (scope(request) / "fields").glob("*/info.json"):
            try:
                item = json.loads(path.read_bytes())
                items.append({k: item[k] for k in ("id", "name", "saved")})
            except (ValueError, OSError, KeyError):
                continue
        return sorted(items, key=lambda s: s["saved"], reverse=True)

    @router.post("/fields/import")
    def ingest(
        request: Request,
        files: list[UploadFile] = File(...),
        network: bool = Form(False),
    ):
        if not 1 <= len(files) <= 2:
            raise HTTPException(422, "请选一至两份 .xls 日报，或一份单库工程 JSON")
        name = ""
        modes = {}
        try:
            for upload in files:
                raw = upload.file.read(64 * 1024 * 1024 + 1)
                if len(raw) > 64 * 1024 * 1024:
                    raise ValueError("单文件不能超过 64 MiB")
                filename = Path((upload.filename or "").replace(chr(92), "/")).name
                if filename.lower().endswith(".json") and len(files) == 1:
                    data = FieldData.model_validate_json(raw)
                    break
                if not filename.lower().endswith(".xls"):
                    raise ValueError("请选择 .xls 日报或单独导入单库工程 JSON")
                site, mode, source = read_daily(raw, filename)
                if name and name != site:
                    raise ValueError("两份日报库名不一致，请核对源文件")
                if mode in modes:
                    raise ValueError("两份日报工况相同，每个方向只支持一个文件")
                name = site
                modes[mode] = source
            else:
                data = FieldData(name=name, modes=modes)
            if network:
                try:
                    data.network = read_network(
                        network_root(), *identity(request), data.name
                    )
                except (sqlite3.Error, KeyError, TypeError, IndexError, OSError) as exc:
                    raise ValueError(
                        "管网目录或格式无效，请在地面管网重载工程后重试"
                    ) from exc
                if not any(
                    m.rows.keys() & data.network.points.keys()
                    for m in data.modes.values()
                ):
                    raise ValueError("管网和日报没有匹配的井号，请核对工程或取消关联")
            identifier = uuid4()
            folder = directory(request, identifier)
            info = dict(
                id=identifier.hex,
                name=data.name,
                saved=datetime.now(timezone.utc).isoformat(),
                modes={k: summary(v) for k, v in data.modes.items()},
                network=data.network.model_dump() if data.network else None,
            )
            write_json(folder / "project.json", data.model_dump_json())
            write_json(
                folder / "info.json",
                json.dumps(info, ensure_ascii=False, default=str, allow_nan=False),
            )
            return info
        except ImportError as exc:
            raise HTTPException(
                503, "缺少 xlrd 或数值计算依赖，请在应用中心修复后重试"
            ) from exc
        except ValueError as exc:
            raise problem("FIELD_IMPORT", exc) from exc

    @router.get("/fields/{identifier}")
    def read(request: Request, identifier: UUID):
        path = directory(request, identifier) / "info.json"
        if not path.is_file():
            raise HTTPException(404, "当前工作区找不到该单库工程")
        return json.loads(path.read_bytes())

    @router.get("/fields/{identifier}/export")
    def export(request: Request, identifier: UUID):
        path = directory(request, identifier) / "project.json"
        if not path.is_file():
            raise HTTPException(404, "当前工作区找不到该单库工程")
        return FileResponse(
            path, media_type="application/json", filename="storage-field.json"
        )

    @router.get("/fields/{identifier}/history")
    def history(request: Request, identifier: UUID, mode: Direction, well: str):
        data = load_project(directory(request, identifier))
        if mode not in data.modes or well not in data.modes[mode].rows:
            raise HTTPException(404, "此工况未找到该井")
        source = data.modes[mode]
        if mode == "out" and source.water is not None:
            return [(*row, source.water.get(row[5])) for row in source.rows[well]]
        return source.rows[well]

    @router.get("/fields/{identifier}/studies/{key}")
    def study_snapshot(request: Request, identifier: UUID, key: UUID):
        path = directory(request, identifier) / "studies" / (key.hex + ".json")
        if not path.is_file():
            raise HTTPException(404, "当前工作区找不到关联的单库快照，请重新关联该库")
        try:
            return Study.model_validate_json(path.read_bytes())
        except ValidationError as exc:
            raise problem("DAMAGED_STUDY", exc) from exc

    @router.post("/fields/{identifier}/study")
    def study(
        request: Request,
        identifier: UUID,
        body: dict,
        save: bool = False,
        restore: bool = False,
    ):
        folder = directory(request, identifier)
        data = load_project(folder)
        try:
            plan = restore_study(data, body) if restore else Study.model_validate(body)
            report = solve_field(data, plan)
            if restore:
                report["plan"] = plan.model_dump(mode="json")
            if save:
                key = uuid4().hex
                path = folder / "studies" / (key + ".json")
                write_json(path, plan.model_dump_json())
                if Study.model_validate_json(path.read_bytes()) != plan:
                    raise ArithmeticError("快照复读失败，请重试")
                report["snapshot"] = key
            return report
        except (ValueError, ArithmeticError) as exc:
            raise problem("FIELD_STUDY", exc) from exc
        except ImportError as exc:
            raise HTTPException(503, "缺少 SciPy，请在应用中心修复后重试") from exc

    @router.get("/fields/{identifier}/studies")
    def studies(request: Request, identifier: UUID):
        items = []
        for path in (directory(request, identifier) / "studies").glob("*.json"):
            try:
                plan = Study.model_validate_json(path.read_bytes())
                items.append(
                    dict(
                        id=path.stem,
                        saved=datetime.fromtimestamp(
                            path.stat().st_mtime, timezone.utc
                        ).isoformat(),
                        plan=plan,
                    )
                )
            except (ValueError, OSError):
                continue
        return sorted(items, key=lambda s: s["saved"], reverse=True)
