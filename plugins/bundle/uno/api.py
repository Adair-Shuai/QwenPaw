# -*- coding: utf-8 -*-
"""Private Console surface for Uno. Never bind it to a selected expert."""

from __future__ import annotations

import asyncio
import logging
import os
from collections.abc import AsyncIterator, Coroutine
from typing import Annotated, Any, TypeVar

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    Path,
    Query,
    Request,
    Response,
)

from qwenpaw.constant import WORKING_DIR
from qwenpaw.plugins.browser_access import PAWAPP_SCOPE_HEADER
from qwenpaw.utils.io_utils import run_sync_io
from qwenpaw.app import auth
from qwenpaw.app.routers.community_connection import is_local_request
from .core.action_store import ActionNotFound, ActionStale, ActionStep
from .core.agent import Agent
from .core.agent_memory import AgentMemory, MemoryList
from .core.agent_jobs import status as model_status
from .core.agent_planning import AgentReply, AgentTurn, Forget, ModelStatus
from .core.models import (
    ActionCommand,
    ActionReceipt,
    Answer,
    Ask,
    Badge,
    Feedback,
    Overview,
    Preferences,
    ScopeChanged,
    SettingsUpdate,
    SettingsView,
)
from .core.review_models import (
    Review,
    ReviewArchive,
    ReviewArchiveReceipt,
    ReviewBatch,
    ReviewBatchReceipt,
    ReviewError,
    ReviewList,
    ReviewPlan,
    ReviewRetry,
)
from .core.reviews import Reviews
from .core.mission_models import (
    Mission,
    MissionAction,
    MissionDraft,
    MissionList,
    MissionPlan,
    StepSpec,
)
from .core.missions import Missions
from .core.projects import Projects, ProjectList, ProjectMove, ProjectUpdate
from .core.dispatches import (
    Dispatches,
    DispatchCommand,
    Delivery,
    DispatchList,
    StopDispatch,
)
from .core.mission_exports import Format, check_word, export_mission
from .core.word_delivery import WordCheck
from .core.mission_planner import plan_steps
from .core.mission_schedule import Schedule, ScheduleCommand, Schedules
from .core.service import Owner, StaleNotice, UnoService
from .core.state import UnoSettingsConflict, UnoState, UnoStateError
from .core.check_in import is_check_in
from .core.planning import is_help, research_subject
from .core.watch_requests import watch_request
from .core.threads import (
    HistoryChange,
    Library,
    Page,
    Prompt,
    Reply,
    Threads,
    seal,
)

router = APIRouter()
logger = logging.getLogger(__name__)


def _error(status: int, reason: str) -> HTTPException:
    return HTTPException(
        status,
        detail={"reason": reason, "message": reason},
        headers={"Cache-Control": "no-store"},
    )


def _owner(request: Request) -> Owner:
    # Apps, selected experts and client-supplied user ids cannot grant this
    # cross-workspace permission. Respect the host's single Console account.
    if PAWAPP_SCOPE_HEADER in request.headers:
        raise _error(403, "UNO_OWNER_REQUIRED")
    if auth.is_auth_enabled():
        # The middleware's cached principal does not prove the token is
        # still valid after retrieval or model setup.
        initial = getattr(request.state, "user", None)
        bearer = request.headers.get("authorization", "")
        token = (
            bearer[7:]
            if bearer.startswith("Bearer ")
            else request.query_params.get("token")
            if initial
            else None
        )
        user = auth.verify_token(token) if token else None
        if (
            isinstance(user, str)
            and user
            and (not initial or user == initial)
            and auth.owns_default_console_chat(user)
        ):
            return Owner(user, authenticated=True)
        raise _error(403, "UNO_OWNER_REQUIRED")
    runtime = os.environ.get("QWENPAW_RUNTIME_INTERNAL_TOKEN", "")
    if runtime:
        allowed = auth.runtime_token_matches(
            runtime,
            request.headers.get("x-qwenpaw-runtime-token", ""),
        )
    else:
        allowed = is_local_request(request) and auth.is_loopback_ip(
            auth.resolve_client_ip(request),
        )
    if not allowed:
        raise _error(403, "UNO_OWNER_REQUIRED")
    return Owner("default", authenticated=False)


async def _service(
    request: Request,
    response: Response,
) -> AsyncIterator[UnoService]:
    response.headers["Cache-Control"] = "no-store"
    if request.method in {"PUT", "POST"}:
        media_type = request.headers.get("content-type", "").split(";", 1)[0]
        if media_type.strip().lower() != "application/json":
            raise _error(415, "UNO_JSON_REQUIRED")
    owner = await run_sync_io(_owner, request)

    async def verify_owner():
        try:
            current = await run_sync_io(_owner, request)
        except HTTPException as exc:
            raise ScopeChanged() from exc
        if current != owner:
            raise ScopeChanged()

    manager = getattr(request.app.state, "multi_agent_manager", None)
    if manager is None:
        raise _error(503, "UNO_NOT_READY")
    try:
        yield UnoService(
            owner,
            manager,
            UnoState(WORKING_DIR / "uno"),
            verify_owner=verify_owner,
            watch_monitor=getattr(
                request.app.state,
                "uno_watch_monitor",
                None,
            ),
        )
    except ReviewError as exc:
        raise _error(exc.status, exc.code) from exc
    except UnoSettingsConflict as exc:
        raise _error(409, exc.code) from exc
    except UnoStateError as exc:
        raise _error(503, exc.code) from exc
    except ScopeChanged as exc:
        raise _error(409, "UNO_SCOPE_CHANGED") from exc
    except StaleNotice as exc:
        raise _error(409, "UNO_NOTICE_STALE") from exc
    except ActionNotFound as exc:
        raise _error(404, "UNO_ACTION_NOT_FOUND") from exc
    except ActionStale as exc:
        raise _error(409, "UNO_ACTION_STALE") from exc
    except HTTPException:
        raise
    except (OSError, ValueError, RuntimeError) as exc:
        # Never serialize a failed profile, a provider error or a local path.
        logger.warning("Uno source unavailable (%s)", type(exc).__name__)
        raise _error(503, "UNO_SOURCE_UNAVAILABLE") from exc


Service = Annotated[UnoService, Depends(_service)]
ActionId = Annotated[str, Path(pattern=r"^[a-f0-9]{32}$")]


def _active(request: Request, service: UnoService):
    monitor = service.watch_monitor

    def active():
        return (
            monitor is not None
            and getattr(
                request.app.state,
                "uno_watch_monitor",
                None,
            )
            is monitor
        )

    return active


def _reviews(request: Request, service: Service) -> Reviews:
    return Reviews(service, active=_active(request, service))


def _missions(request: Request, service: Service) -> Missions:
    return Missions(service, active=_active(request, service), request=request)


MissionService = Annotated[Missions, Depends(_missions)]


@router.get("/projects")
async def list_projects(service: Service) -> ProjectList:
    return await Projects(service).listing()


@router.post("/projects/{key}")
async def update_project(
    key: ActionId,
    body: ProjectUpdate,
    service: Service,
) -> ProjectList:
    return await Projects(service).update(key, body)


@router.post("/projects/{key}/move")
async def move_mission(
    key: ActionId,
    body: ProjectMove,
    service: Service,
) -> ProjectList:
    return await Projects(service).move(key, body)


@router.get("/dispatches")
async def list_dispatches(service: Service) -> DispatchList:
    return await Dispatches(service).listing()


@router.post("/dispatches")
async def start_dispatch(
    request: Request,
    body: DispatchCommand,
    service: Service,
) -> Delivery:
    if not _active(request, service)():
        raise _error(503, "UNO_NOT_READY")
    return await Dispatches(service).start(request, body)


@router.post("/dispatches/{key}/cancel")
async def stop_dispatch(
    key: ActionId,
    body: StopDispatch,
    service: Service,
) -> Delivery:
    return await Dispatches(service).stop(key, body)


@router.get("/missions")
async def list_missions(missions: MissionService) -> MissionList:
    return await missions.listing()


@router.post("/missions")
async def start_mission(
    body: MissionPlan,
    background: BackgroundTasks,
    missions: MissionService,
) -> Mission:
    return await missions.start(body, background)


@router.get("/missions/{job}")
async def get_mission(job: ActionId, missions: MissionService) -> Mission:
    return await missions.get(job)


@router.post("/missions/{job}/actions")
async def change_mission(
    job: ActionId,
    body: MissionAction,
    background: BackgroundTasks,
    missions: MissionService,
) -> Mission:
    return await missions.action(job, body, background)


async def _checked_file(missions, job, version, operation, *args):
    receipt = await missions.get(job, strict=True)
    if receipt.version != version or receipt.status != "completed":
        raise _error(409, "UNO_MISSION_STALE")
    result = await run_sync_io(operation, receipt, *args)
    # Recheck permission, version and evidence after the complete read-back.
    if await missions.get(job, strict=True) != receipt:
        raise _error(409, "UNO_MISSION_STALE")
    return receipt, result


@router.get("/missions/{job}/word-check")
async def check_word_delivery(
    job: ActionId,
    version: Annotated[int, Query(ge=1)],
    missions: MissionService,
    response: Response,
) -> WordCheck:
    _, check = await _checked_file(missions, job, version, check_word)
    response.headers["Cache-Control"] = "no-store"
    return check


@router.get("/missions/{job}/export/{extension}")
async def download_mission(
    job: ActionId,
    extension: Format,
    version: Annotated[int, Query(ge=0)],
    missions: MissionService,
) -> Response:
    receipt, (data, mime) = await _checked_file(
        missions,
        job,
        version,
        export_mission,
        extension,
    )
    return Response(
        data,
        media_type=mime,
        headers={
            "Cache-Control": "no-store",
            "X-Uno-Scope": receipt.scope_revision,
            "X-Uno-Job": job,
            "X-Uno-Version": str(version),
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": (
                f'attachment; filename="Uno-{job[:8]}.{extension}"'
            ),
        },
    )


@router.get("/missions/{job}/schedule")
async def get_schedule(
    job: ActionId,
    service: Service,
    missions: MissionService,
) -> Schedule:
    return await Schedules(service).read(await missions.get(job))


@router.post("/missions/{job}/schedule")
async def set_schedule(
    job: ActionId,
    body: ScheduleCommand,
    service: Service,
    missions: MissionService,
) -> Schedule:
    source = await missions.get(job, strict=body.frequency != "off")
    return await Schedules(service).set(source, body)


ReviewService = Annotated[Reviews, Depends(_reviews)]
ReviewSlot = Annotated[int, Path(ge=1, le=2)]


@router.get("/reviews")
async def list_reviews(
    reviews: ReviewService,
    all_reviews: Annotated[bool, Query(alias="all")] = False,
) -> ReviewList:
    return await reviews.listing(all_reviews=all_reviews)


@router.post("/reviews")
async def plan_review(body: ReviewPlan, reviews: ReviewService) -> Review:
    return await reviews.propose(body)


@router.post("/review-batches/confirm")
async def start_review_batch(
    body: ReviewBatch,
    background: BackgroundTasks,
    reviews: ReviewService,
) -> ReviewBatchReceipt:
    return await reviews.dispatch_batch(body.ids, background)


@router.get("/reviews/{review_id}")
async def review_detail(review_id: ActionId, reviews: ReviewService) -> Review:
    return await reviews.get(review_id)


@router.post("/reviews/{review_id}/archive")
async def archive_review(
    review_id: ActionId,
    body: ReviewArchive,
    reviews: ReviewService,
) -> ReviewArchiveReceipt:
    return await reviews.archive(review_id, body)


@router.post("/reviews/{review_id}/confirm")
async def start_review(
    review_id: ActionId,
    body: ActionCommand,
    background: BackgroundTasks,
    reviews: ReviewService,
) -> Review:
    del body
    return await reviews.dispatch(review_id, background)


@router.post("/reviews/{review_id}/members/{slot}/retry")
async def retry_review_member(
    review_id: ActionId,
    slot: ReviewSlot,
    body: ReviewRetry,
    background: BackgroundTasks,
    reviews: ReviewService,
) -> Review:
    return await reviews.dispatch(
        review_id,
        background,
        slot=slot,
        attempt=body.attempt,
    )


@router.get("/actions/{action_id}")
async def get_action(action_id: ActionId, service: Service) -> ActionReceipt:
    return await service.watches.receipt(action_id)


@router.post("/actions/{action_id}/{step}")
async def change_action(
    action_id: ActionId,
    step: ActionStep,
    command: ActionCommand,
    service: Service,
) -> ActionReceipt:
    del command  # The command body is intentionally empty and validated.
    return await service.watches.receipt(action_id, step)


@router.get("/settings")
async def get_settings(service: Service) -> SettingsView:
    return await service.settings()


@router.put("/settings")
async def put_settings(
    update: SettingsUpdate,
    service: Service,
) -> Preferences:
    return await service.update(update)


@router.get("/overview")
async def overview(
    service: Service,
    agent_id: str | None = Query(None, min_length=1, max_length=128),
) -> Overview:
    return await service.overview(agent_id)


@router.get("/attention")
async def attention(service: Service) -> Badge:
    return await service.badge()


@router.post("/attention/{notice_id}/feedback", status_code=204)
async def feedback(
    notice_id: Annotated[str, Path(pattern=r"^[a-f0-9]{64}$")],
    body: Feedback,
    service: Service,
) -> Response:
    await service.feedback(notice_id, body)
    return Response(status_code=204, headers={"Cache-Control": "no-store"})


_Reply = TypeVar("_Reply")


async def _client_left(request: Request) -> None:
    # FastAPI has already consumed the JSON body. Listen for disconnect,
    # including through the Console's ASGI middleware, without polling.
    while (await request.receive())["type"] != "http.disconnect":
        pass


async def while_connected(
    request: Request,
    operation: Coroutine[Any, Any, _Reply],
) -> _Reply:
    """Cancel the active question when its client stops waiting."""
    cancelled = asyncio.create_task(_client_left(request))
    running = asyncio.create_task(operation)
    try:
        await asyncio.wait(
            (running, cancelled),
            return_when=asyncio.FIRST_COMPLETED,
        )
        if cancelled.done():
            raise _error(499, "UNO_CLIENT_CLOSED")
        return running.result()
    finally:
        # Close the stream or CPU worker before releasing the model lock.
        for task in (running, cancelled):
            if not task.done():
                task.cancel()
        await asyncio.gather(running, cancelled, return_exceptions=True)


def _model_lock(request: Request) -> asyncio.Lock:
    # A double click, retried HTTP request or another tab must not trigger
    # concurrent submissions of a user's material to the model.
    state = request.app.state
    if not hasattr(state, "uno_model_lock"):
        state.uno_model_lock = asyncio.Lock()
    lock = state.uno_model_lock
    if lock.locked():
        raise _error(409, "UNO_MODEL_BUSY")
    return lock


@router.post("/missions/plan")
async def preview_mission(
    body: MissionDraft,
    request: Request,
    service: Service,
) -> dict:
    async def preview():
        before = await service.review_materials(None)
        steps: list[StepSpec] = await plan_steps(service, body)
        after = await service.review_materials(None)
        if before.directory.revision != after.directory.revision:
            raise ScopeChanged()
        return {"scope_revision": after.directory.revision, "steps": steps}

    if not body.smart:
        return await while_connected(request, preview())
    async with _model_lock(request):
        return await while_connected(request, preview())


async def _answer(body: Ask, request: Request, service: Service) -> Answer:
    if (
        not body.use_model
        or is_check_in(body.question)
        or is_help(body.question)
        or research_subject(body.question) is not None
        or watch_request(body)
    ):
        return await while_connected(request, service.ask(body))
    async with _model_lock(request):
        return await while_connected(request, service.ask(body))


@router.post("/ask")
async def ask(body: Ask, request: Request, service: Service) -> Answer:
    return seal(body, await _answer(body, request, service))


@router.post("/agent")
async def collaborate(
    body: AgentTurn,
    request: Request,
    service: Service,
    background: BackgroundTasks,
) -> AgentReply:
    agent = Agent(service, body, _active(request, service))
    async with _model_lock(request):
        prepared = await while_connected(request, agent.prepare())
        return await agent.finish(prepared, background)


@router.get("/agent/model")
async def check_external_model(service: Service) -> ModelStatus:
    return await model_status(service)


@router.get("/agent/memory")
async def read_memory(
    service: Service,
    agent_id: str | None = Query(default=None, max_length=128),
) -> MemoryList:
    return await AgentMemory(service).read(agent_id=agent_id or None)


@router.post("/agent/memory/forget")
async def forget_memory(body: Forget, service: Service) -> MemoryList:
    return await AgentMemory(service).forget(
        agent_id=body.agent_id,
        scope_revision=body.scope_revision,
        item_id=body.id,
    )


@router.get("/threads")
async def list_threads(service: Service) -> Library:
    return await Threads(service).listing()


@router.post("/threads")
async def change_threads(body: HistoryChange, service: Service) -> Library:
    return await Threads(service).change(body)


@router.get("/threads/{key}")
async def read_thread(
    key: ActionId,
    service: Service,
    version: int = Query(ge=0, le=2**53 - 1),
    before: int | None = Query(None, ge=1, le=2**53 - 1),
) -> Page:
    return await Threads(service).page(key, version, before)


@router.post("/threads/{key}/ask")
async def continue_thread(
    key: ActionId,
    body: Prompt,
    request: Request,
    service: Service,
) -> Reply:
    history = Threads(service)
    await history.prepare(key, body)
    answer = await ask(body.request, request, service)
    return await history.append(key, body, answer)
