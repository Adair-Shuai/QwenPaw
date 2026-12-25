"""QwenPaw application entry. Immutable cases scoped by account and agent."""

from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Request
from pydantic import ValidationError

from qwenpaw.constant import WORKING_DIR
from qwenpaw.pawapp import PawApp
from .backend.models import Plan
from .backend.solve import solve
from .backend import field_api

plugin = PawApp(name="储气库智能协同调峰", app_id="storage-dispatch")
router = APIRouter()
ROOT = Path(WORKING_DIR) / "apps" / "storage-dispatch"


def identity(request):
    user = str(getattr(request.state, "user", None) or "default")
    agent = (
        request.headers.get("X-Agent-Id")
        or request.query_params.get("agent_id")
        or "default"
    )
    return user, agent


def scope(request):
    user, agent = identity(request)
    return ROOT / sha256(f"{user}\0{agent}".encode()).hexdigest()


def validate(body):
    try:
        return Plan.model_validate(body)
    except ValidationError as exc:
        problem = exc.errors()[0]
        loc = list(problem["loc"])
        field = ".".join(map(str, loc)) or "方案"
        message = problem["msg"].removeprefix("Value error, ")
        raise HTTPException(
            422,
            {"code": "INVALID_PLAN", "path": loc, "message": f"{field} · {message}"},
        ) from exc


@router.post("/validate")
def normalize(body: dict):
    return validate(body)


@router.post("/solve")
def calculate(body: dict):
    try:
        return solve(validate(body))
    except ArithmeticError as exc:
        raise HTTPException(422, {"code": "SOLVER_CHECK", "message": str(exc)}) from exc
    except ImportError as exc:
        raise HTTPException(
            503,
            {
                "code": "SOLVER_MISSING",
                "message": "请在应用中心修复调峰应用的 SciPy 依赖后重试",
            },
        ) from exc


@router.post("/cases")
def save(body: dict, request: Request):
    plan = validate(body)
    folder = scope(request)
    folder.mkdir(parents=True, exist_ok=True)
    identifier = uuid4().hex
    path = folder / (identifier + ".json")
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(plan.model_dump_json(), encoding="utf8")
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)
    return {"id": identifier}


@router.get("/cases")
def catalog(request: Request):
    items = []
    for path in scope(request).glob("*.json"):
        try:
            plan = Plan.model_validate_json(path.read_bytes())
            stamp = datetime.fromtimestamp(path.stat().st_mtime, timezone.utc)
            items.append(
                {"id": path.stem, "name": plan.name, "saved": stamp.isoformat()}
            )
        except (ValidationError, OSError):
            continue
    return sorted(items, key=lambda row: row["saved"], reverse=True)


@router.get("/cases/{identifier}")
def load(identifier: UUID, request: Request):
    path = scope(request) / (identifier.hex + ".json")
    if not path.is_file():
        raise HTTPException(404, "当前工作区找不到这份方案")
    try:
        return Plan.model_validate_json(path.read_bytes())
    except ValidationError as exc:
        raise HTTPException(422, "方案内容校验失败，请从备份恢复") from exc


field_api.install(
    router, scope, identity, lambda: Path(WORKING_DIR) / "surface-network"
)
plugin.include_router(router)
