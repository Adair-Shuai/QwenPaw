# -*- coding: utf-8 -*-
"""Owner-bound links from Uno to independently executing Console sessions."""
from __future__ import annotations

import re
import time
from typing import Literal
from uuid import uuid4

from pydantic import Field

from ..bridge import dispatch
from . import sources_catalog
from .mission_store import MissionStore, changed
from .models import Question
from .retrieval import safe_text
from .review_evidence import authority
from .review_models import JobId, ReviewData, ReviewError, digest


class DispatchCommand(ReviewData):
    request_id: JobId
    scope_revision: str = Field(min_length=1, max_length=128)
    agent_id: str = Field(min_length=1, max_length=128)
    instruction: Question
    confirmed: bool = Field(strict=True)


class StopDispatch(ReviewData):
    task_id: str = Field(min_length=1, max_length=128)
    scope_revision: str = Field(min_length=1, max_length=128)
    confirmed: bool = Field(strict=True)


class _Binding(ReviewData):
    id: JobId
    agent_id: str
    session: str
    title: str
    signature: str
    authority: str
    created_at: float
    task_id: str = ""
    failure: str = ""


class Delivery(ReviewData):
    id: JobId
    title: str
    agent_id: str
    created_at: float
    scope_revision: str
    task_id: str = ""
    chat_id: str = ""
    status: Literal[
        "running",
        "completed",
        "failed",
        "cancelled",
        "unavailable",
    ] = "unavailable"
    output: str = ""
    tools: list[str] = Field(default_factory=list)
    code: str = ""


class DispatchList(ReviewData):
    scope_revision: str
    dispatches: list[Delivery]


def _read(db, owner, key=""):
    if (
        db is None
        or not db.execute(
            "SELECT 1 FROM sqlite_master "
            "WHERE type='table' AND name='uno_dispatch'",
        ).fetchone()
    ):
        return []
    query = "SELECT payload FROM uno_dispatch WHERE owner=?"
    if isinstance(key, tuple):
        if not key:
            return []
        slots = ",".join("?" for _ in key)
        rows = db.execute(query + f" AND id IN ({slots})", (owner, *key))
    elif key:
        rows = db.execute(query + " AND id=?", (owner, key))
    else:
        rows = db.execute(query + " ORDER BY created DESC LIMIT 100", (owner,))
    return [_Binding.model_validate_json(v) for (v,) in rows]


def _reserve(db, owner, row):
    db.execute(
        "CREATE TABLE IF NOT EXISTS uno_dispatch(owner TEXT NOT NULL,"
        "id TEXT NOT NULL,created REAL NOT NULL,payload TEXT NOT NULL,"
        "PRIMARY KEY(owner,id)) WITHOUT ROWID",
    )
    prior = _read(db, owner, row.id)
    if prior:
        if prior[0].signature != row.signature:
            raise ReviewError(409, "UNO_DISPATCH_CONFLICT")
        return prior[0], False
    db.execute(
        "INSERT INTO uno_dispatch VALUES(?,?,?,?)",
        (owner, row.id, row.created_at, row.model_dump_json()),
    )
    return row, True


def _bind(db, owner, key, task_id, failure):
    row = _read(db, owner, key)[0]
    if not row.task_id:
        row.task_id = task_id
        row.failure = failure
        db.execute(
            "UPDATE uno_dispatch SET payload=? WHERE owner=? AND id=?",
            (row.model_dump_json(), owner, key),
        )
    return row


def _access(materials, agent):
    return authority([agent], materials.profiles, materials.memory)


def _matches(row, task, user):
    return bool(
        task
        and task.get("task_id")
        and (not row.task_id or task["task_id"] == row.task_id)
        and task.get("client_request_id") == row.id
        and task.get("caller_channel") == "uno"
        and task.get("caller_user_id") == user
        and task.get("caller_agent_id") == row.agent_id
        and task.get("target_agent_id") == row.agent_id
        and task.get("target_session_id") == row.session
        and task.get("caller_session_id") == row.session
        and task.get("target_chat_id"),
    )


def _names(item):
    if item.get("type") not in {
        "function_call",
        "tool_call",
        "plugin_call",
        "mcp_call",
        "mcp_tool_call",
    }:
        return
    parts = item.get("content")
    names = []
    for part in parts if isinstance(parts, list) else []:
        if not isinstance(part, dict) or part.get("type") != "data":
            continue
        data = part.get("data")
        if isinstance(data, dict) and data.get("call_id"):
            names.append(data.get("name"))
    for name in names or [item.get("name")]:
        if (
            isinstance(name, str)
            and name != "assistant"
            and re.fullmatch(r"[\w.-]{1,100}", name)
        ):
            yield name


def _fill(view, task):
    view.task_id = task["task_id"]
    view.chat_id = task["target_chat_id"]
    state = task.get("state")
    if state in {"running", "cancelled"}:
        view.status = state
        return
    result = task.get("result")
    error = task.get("error") or (
        result.get("error") if isinstance(result, dict) else None
    )
    timeout = state == "timed_out" or (
        isinstance(error, dict) and error.get("code") == "MODEL_TIMEOUT"
    )
    # The host can finish consuming the stream even when the model failed.
    if (
        state in {"failed", "timed_out"}
        or error
        or (isinstance(result, dict) and result.get("status") == "failed")
    ):
        view.status = "failed"
        view.code = (
            "UNO_DISPATCH_TIMEOUT" if timeout else "UNO_DISPATCH_FAILED"
        )
        return
    if state != "completed" or not isinstance(result, dict):
        view.code = "UNO_DISPATCH_NO_OUTPUT"
        return
    items = result.get("output")
    for item in items if isinstance(items, list) else []:
        if not isinstance(item, dict):
            continue
        view.tools.extend(_names(item))
        if item.get("role") != "assistant" or item.get("type") not in (
            None,
            "message",
        ):
            continue
        content = item.get("content")
        if not isinstance(content, list):
            continue
        text = "\n".join(
            part["text"]
            for part in content
            if isinstance(part, dict)
            and part.get("type") == "text"
            and isinstance(part.get("text"), str)
        )
        if text.strip():
            view.output = safe_text(text, 2400)
    if view.output:
        view.status = "completed"
    else:
        view.code = "UNO_DISPATCH_NO_OUTPUT"


class Dispatches:
    def __init__(self, service):
        self.service = service
        self.store = MissionStore(service.state, service.owner.scope)
        self.user = service.owner.name

    async def _materials(self, revision=None):
        if not dispatch.supported():
            raise ReviewError(409, "UNO_DISPATCH_UNSUPPORTED")
        current = await self.service.review_materials(None)
        if revision and current.directory.revision != revision:
            raise changed()
        return current

    async def _visible(self, row, task, materials, catalogs):
        result = Delivery(
            id=row.id,
            agent_id=row.agent_id,
            created_at=row.created_at,
            scope_revision=materials.directory.revision,
            title=row.title,
        )
        if not _matches(row, task, self.user):
            result.code = row.failure or "UNO_DISPATCH_UNVERIFIED"
            return result
        key = row.agent_id
        if key not in catalogs:
            p = materials.profiles[key]
            catalog = await sources_catalog.fetch_catalog(
                self.service.manager,
                key,
                p.path,
                profiles_only=False,
                nested=p.nested,
            )
            catalogs[key] = catalog
        catalog = catalogs[key]
        if not catalog:
            raise changed()
        chat = sources_catalog.visible_chats({key: catalog}, self.user).get(
            (key, task["target_chat_id"]),
        )
        if (
            not chat
            or chat.session_id != row.session
            or chat.user_id != self.user
        ):
            result.code = "UNO_DISPATCH_UNVERIFIED"
            return result
        _fill(result, task)
        return result

    async def listing(self, key="", revision=None, *, expected=None):
        try:
            return await self._listing(key, revision, expected)
        except ReviewError as exc:
            if not expected or exc.code != "UNO_DISPATCH_CHANGED":
                raise
            # Another branch can create its chat during this read. Discard
            # that snapshot and revalidate everything once, never resubmit.
            return await self._listing(key, revision, expected)

    async def _listing(self, key, revision, expected):
        materials = await self._materials(revision)
        # A mission verifies exactly its own bindings in one pass, including
        # those older than the recent activity panel's 100-item window.
        keys = tuple(expected) if expected is not None else key
        rows = await self.store.transact(_read, keys)
        rows = [
            r for r in rows if r.authority == _access(materials, r.agent_id)
        ]
        if expected is not None:
            rows = [
                r
                for r in rows
                if r.agent_id == expected[r.id].agent_id
                and r.signature
                == digest(
                    [r.authority, r.agent_id, expected[r.id].instruction],
                )
            ]
        if key and not rows:
            raise ReviewError(404, "UNO_DISPATCH_NOT_FOUND")
        tasks = await dispatch.lookup([r.task_id for r in rows if r.task_id])
        results = []
        catalogs = {}
        for row in rows:
            task = tasks.get(row.task_id)
            if not row.task_id:
                # Lost reply after admission: recover by the server's random
                # session. Never resend a possibly effective instruction.
                task = await dispatch.recover(row)
                if _matches(row, task, self.user):
                    row = await self.store.transact(
                        _bind,
                        row.id,
                        task["task_id"],
                        "",
                        write=True,
                    )
            results.append(await self._visible(row, task, materials, catalogs))
        for catalog in catalogs.values():
            if not await sources_catalog.current(
                self.service.manager,
                catalog,
                profiles_only=False,
            ):
                raise ReviewError(409, "UNO_DISPATCH_CHANGED")
        await self._materials(materials.directory.revision)
        await self.service.verify_access()
        for result in results:
            task = tasks.get(result.task_id)
            if (
                task
                and result.chat_id
                and result.status != "running"
                and not task.get("notified_at")
            ):
                await dispatch.acknowledge(result.task_id)
        return DispatchList(
            scope_revision=materials.directory.revision,
            dispatches=results,
        )

    async def start(self, request, body, *, before_send=None):
        if not body.confirmed:
            raise ReviewError(422, "UNO_DISPATCH_CONFIRM")
        materials = await self._materials(body.scope_revision)
        access = _access(materials, body.agent_id)
        if not access:
            raise changed()
        row = _Binding(
            id=body.request_id,
            agent_id=body.agent_id,
            session="uno-" + uuid4().hex,
            title=safe_text(body.instruction, 100),
            created_at=time.time(),
            signature=digest([access, body.agent_id, body.instruction]),
            authority=access,
        )
        row, fresh = await self.store.transact(
            _reserve,
            row,
            write=True,
            materials=materials,
        )
        if fresh:
            await self._materials(body.scope_revision)
            await self.service.verify_access()
            if before_send:
                await before_send()
            try:
                receipt = await dispatch.submit(
                    request,
                    row,
                    self.user,
                    body.instruction,
                )
                task_id = receipt["task_id"]
                if not isinstance(task_id, str) or not task_id:
                    raise ValueError("Missing task identifier")
            except Exception as exc:
                status = getattr(exc, "status_code", None)
                code = {
                    403: "UNO_DISPATCH_DENIED",
                    404: "UNO_DISPATCH_MISSING",
                    409: "UNO_DISPATCH_BUSY",
                    503: "UNO_DISPATCH_OFFLINE",
                }.get(status, "UNO_DISPATCH_UNVERIFIED")
                await self.store.transact(_bind, row.id, "", code, write=True)
            else:
                await self.store.transact(
                    _bind,
                    row.id,
                    task_id,
                    "",
                    write=True,
                )
        result = await self.listing(
            row.id,
            body.scope_revision,
            expected={row.id: body} if before_send else None,
        )
        return result.dispatches[0]

    async def stop(self, key, body):
        if not body.confirmed:
            raise ReviewError(422, "UNO_DISPATCH_CONFIRM")
        current = (await self.listing(key, body.scope_revision)).dispatches[0]
        if not current.task_id or current.task_id != body.task_id:
            raise ReviewError(409, "UNO_DISPATCH_CHANGED")
        if current.status == "running":
            row = (await self.store.transact(_read, key))[0]
            await self.service.verify_access()
            await dispatch.cancel(row)
        return (await self.listing(key, body.scope_revision)).dispatches[0]
