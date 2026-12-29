# -*- coding: utf-8 -*-
"""Join confirmed tool steps to the host's own, verifiable task receipts."""

from __future__ import annotations

import asyncio

from ..bridge import dispatch
from .dispatches import DispatchCommand, Dispatches, StopDispatch
from .mission_models import StepResult
from .mission_store import changed
from .models import ScopeChanged
from .review_models import ReviewError, digest


def require_host(request):
    if request is None or not dispatch.supported():
        raise ReviewError(409, "UNO_DISPATCH_UNSUPPORTED")


def receipt(view):
    if (
        not view
        or view.status != "completed"
        or not view.chat_id
        or not view.task_id
        or not view.output
    ):
        raise changed()
    return digest(
        [
            view.id,
            view.agent_id,
            view.task_id,
            view.chat_id,
            view.tools,
            view.output,
        ],
    )


async def deliveries(service, record, slots):
    """Read only this owner's authorized original sessions, never snapshots."""
    ids = {
        record.states[i - 1].dispatch_id: i
        for i in slots
        if record.states[i - 1].dispatch_id
    }
    if not ids:
        return {}
    expected = {key: record.plan.steps[i - 1] for key, i in ids.items()}
    try:
        rows = await Dispatches(service).listing(expected=expected)
    except (ScopeChanged, ReviewError):
        # A downgraded host, hidden chat or revoked catalog confers no
        # authority to display this result or any derived output.
        return {}
    return {ids[v.id]: v for v in rows.dispatches if v.chat_id and v.task_id}


async def stop_cancelled(service, record):
    """Stop only the precise host tasks still running under a cancelled job."""
    slots = [
        i
        for i, state in enumerate(record.states, 1)
        if state.status == "cancelled" and state.dispatch_id
    ]
    for view in (await deliveries(service, record, slots)).values():
        if view.status == "running":
            try:
                await Dispatches(service).stop(
                    view.id,
                    StopDispatch(
                        confirmed=True,
                        task_id=view.task_id,
                        scope_revision=view.scope_revision,
                    ),
                )
            except Exception:
                # The local cancellation is already committed. The receipt
                # will show a pending stop until the host confirms it.
                continue


async def execute(service, request, record, slot, before_send):
    require_host(request)
    spec = record.plan.steps[slot - 1]
    state = record.states[slot - 1]
    if (
        spec.depends_on
        or record.scheduled_models
        or record.scheduled_scope
        or state.attempt != 1
        or not state.dispatch_id
    ):
        raise ReviewError(409, "UNO_MISSION_DISPATCH_REPLAN")
    queue = Dispatches(service)
    view = await queue.start(
        request,
        DispatchCommand(
            request_id=state.dispatch_id,
            scope_revision=record.plan.scope_revision,
            agent_id=spec.agent_id,
            instruction=spec.instruction,
            confirmed=True,
        ),
        before_send=before_send,
    )
    while view.status == "running":
        await asyncio.sleep(0.75)
        await before_send()
        result = await queue.listing(
            state.dispatch_id,
            expected={state.dispatch_id: spec},
        )
        view = result.dispatches[0]
    if view.status != "completed":
        code = view.code or (
            "UNO_DISPATCH_CANCELLED"
            if view.status == "cancelled"
            else "UNO_DISPATCH_UNVERIFIED"
        )
        raise ReviewError(409, code)
    if view.agent_id != spec.agent_id or view.id != state.dispatch_id:
        raise changed()
    return StepResult(output=view.output), receipt(view)
