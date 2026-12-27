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
    ReviewError,
    ReviewList,
    ReviewPlan,
    ReviewRetry,
)
from .core.reviews import Reviews
from .core.service import Owner, StaleNotice, UnoService
from .core.state import UnoSettingsConflict, UnoState, UnoStateError
from .core.check_in import is_check_in
from .core.planning import is_help, research_subject
from .core.watch_requests import watch_request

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


def _reviews(request: Request, service: Service) -> Reviews:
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

    return Reviews(service, active=active)


ReviewService = Annotated[Reviews, Depends(_reviews)]
ReviewSlot = Annotated[int, Path(ge=1, le=2)]


@router.get("/reviews")
async def list_reviews(reviews: ReviewService) -> ReviewList:
    return await reviews.listing()


@router.post("/reviews")
async def plan_review(body: ReviewPlan, reviews: ReviewService) -> Review:
    return await reviews.propose(body)


@router.get("/reviews/{review_id}")
async def review_detail(review_id: ActionId, reviews: ReviewService) -> Review:
    return await reviews.get(review_id)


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


@router.post("/ask")
async def ask(body: Ask, request: Request, service: Service) -> Answer:
    if (
        not body.use_model
        or is_check_in(body.question)
        or is_help(body.question)
        or research_subject(body.question) is not None
        or watch_request(body)
    ):
        return await while_connected(request, service.ask(body))
    # A double click, retried HTTP request or another tab must not trigger
    # concurrent submissions of a user's material to the model.
    state = request.app.state
    if not hasattr(state, "uno_model_lock"):
        state.uno_model_lock = asyncio.Lock()
    lock = state.uno_model_lock
    if lock.locked():
        raise _error(409, "UNO_MODEL_BUSY")
    async with lock:
        return await while_connected(request, service.ask(body))
