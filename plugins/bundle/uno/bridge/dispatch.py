# -*- coding: utf-8 -*-
"""Submit to the host's Console queue. Never emulate execution on old hosts."""

from __future__ import annotations

from fastapi import Request

from .tasks import task_store


def supported():
    if not task_store:
        return False
    from qwenpaw.app.routers import console

    return all(
        callable(fn)
        for fn in (
            getattr(console, "post_console_chat_task", None),
            getattr(console, "cancel_console_chat_task", None),
            getattr(task_store, "get_tasks", None),
            getattr(task_store, "find_by_client_request", None),
        )
    )


async def submit(request, row, user, instruction):
    from qwenpaw.app.routers.console import post_console_chat_task

    # Do not inherit a selected agent, project, tools, parent task, or model
    # override from the browser. Never change the original request state.
    scope = {
        **request.scope,
        "state": {**request.scope.get("state", {}), "agent_id": row.agent_id},
        "headers": [
            (key, val)
            for key, val in request.scope.get("headers", [])
            if key.lower()
            not in {b"x-agent-id", b"x-chat-id", b"x-session-project-dir"}
        ],
    }
    payload = {
        "input": [
            {
                "role": "user",
                "content": [{"type": "text", "text": instruction}],
            },
        ],
        "user_id": user,
        "session_id": row.session,
        "channel": "console",
        "client_request_id": row.id,
        "caller_session_id": row.session,
        "caller_agent_id": row.agent_id,
        "caller_user_id": user,
        # Uno is the caller. Routing the completion back to the target's
        # Console would prompt the expert to run a second, unrequested turn.
        "caller_channel": "uno",
        "request_context": {"approval_level": "STRICT"},
    }
    return await post_console_chat_task(payload, Request(scope))


async def cancel(row):
    from qwenpaw.app.routers.console import cancel_console_chat_task

    await cancel_console_chat_task(
        row.task_id,
        caller_session_id=row.session,
        cascade="request_cancel",
    )


async def recover(row):
    return await task_store.find_by_client_request(
        caller_session_id=row.session,
        client_request_id=row.id,
    )


async def lookup(ids):
    return await task_store.get_tasks(ids)


async def acknowledge(task_id):
    if task_store is not None:
        await task_store.mark_notified(task_id)
