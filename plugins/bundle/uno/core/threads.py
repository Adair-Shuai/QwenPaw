# -*- coding: utf-8 -*-
"""Opt-in transcripts. Restore citations from authorized sources."""

from __future__ import annotations

import asyncio
import secrets
import time
from typing import Annotated, Literal
from uuid import uuid4

from pydantic import Field

from qwenpaw.utils.io_utils import run_sync_io
from .check_in import is_check_in
from . import continuity
from .models import Answer, Ask, MissionReference, ScopeChanged, _Model
from .periods import InvalidPeriod
from .planning import Plan, plan_question
from .service import _follow_up
from .review_evidence import authority
from .review_models import ReviewError, fingerprint
from .review_store import _has_table
from .scope import _tag
from .state import _database, _owner

Key = Annotated[str, Field(pattern="^[0-9a-f]{32}$")]
Cursor = Annotated[int, Field(ge=0, le=2**53 - 1, strict=True)]
PAGE_SIZE = 8


class Turn(_Model):
    request: Ask
    result: Answer


class StoredTurn(Turn):
    plan: Plan | None
    sources: list[str]
    mission: MissionReference | None = None
    focus: continuity.Focus | None = None
    part: int | None = Field(
        default=None,
        ge=0,
        exclude_if=lambda v: v is None,
    )


class HistoryChange(_Model):
    operation: Literal["keep", "resume", "detach", "delete"]
    scope_revision: Key
    expected: Cursor
    thread_id: Key | None = None
    agent_id: str = Field(default="", max_length=128)
    turns: list[Turn] = Field(default_factory=list, max_length=20)


class Prompt(_Model):
    expected: Cursor
    scope_revision: Key
    request: Ask


class Reply(_Model):
    version: int
    result: Answer
    saved: bool


class Summary(_Model):
    id: str
    title: str
    count: int
    agent_id: str
    updated_at: float
    unavailable: bool


class Library(_Model):
    scope_revision: str
    version: int
    active: str | None
    threads: list[Summary]


class PastTurn(_Model):
    position: int
    request: Ask
    result: Answer | None
    generated_at: float


class Page(_Model):
    scope_revision: str
    version: int
    id: str
    turns: list[PastTurn]
    more: bool
    server_time: float


def seal(request: Ask, answer: Answer) -> Answer:
    """Attest only completed questions. No storage until the owner opts in."""
    if (
        not answer.action
        and not is_check_in(request.question)
        and not any(i.kind == "approval" for i in answer.items)
    ):
        answer.history_tag = _tag(
            [
                "uno-turn-v1",
                request.model_dump(),
                answer.model_dump(exclude={"history_tag"}),
            ],
        )
    return answer


def _stored(request, answer, directory):
    # Retain the resolved subject, date and scope. Earlier prompts may
    # predate the user's decision to save or belong to an excluded alert.
    try:
        plan = plan_question(request, directory.names, answer.generated_at)
    except InvalidPeriod:
        plan = None
    mission = None
    focus = None
    part = None
    if answer.context_ref:
        locator = continuity.parse(
            answer.context_ref,
            directory.revision,
            request.agent_ids,
        )
        mission = locator.mission
        focus = locator.focus
        part = locator.part
        plan = locator.plan()
    filters = _follow_up(plan, directory, retained=True) if plan else None
    return StoredTurn(
        plan=plan,
        mission=mission,
        focus=focus,
        part=part,
        request=Ask(
            question=request.question,
            agent_ids=request.agent_ids,
            language=request.language,
        ),
        result=answer.model_copy(
            update={
                "items": [],
                "history_tag": None,
                "follow_up": filters,
                "context_ref": None,
                "suggestion": None,
            },
        ),
        sources=[fingerprint(item) for item in answer.items],
    ).model_dump_json()


def _schema(db):
    db.execute(
        "CREATE TABLE IF NOT EXISTS thread_state ("
        "owner TEXT PRIMARY KEY, version INTEGER NOT NULL, active TEXT)",
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS threads ("
        "owner TEXT, id TEXT, agent TEXT, guard TEXT, title TEXT, "
        "updated REAL, count INTEGER, PRIMARY KEY(owner, id)) WITHOUT ROWID",
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS thread_turns ("
        "owner TEXT, id TEXT, pos INTEGER, payload TEXT NOT NULL, "
        "PRIMARY KEY(owner, id, pos)) WITHOUT ROWID",
    )


def _state(db, owner):
    if _has_table(db, "thread_state"):
        row = db.execute(
            "SELECT version,active FROM thread_state WHERE owner=?",
            (owner,),
        ).fetchone()
        if row:
            return row
    return 0, None


def _changed():
    raise ReviewError(409, "UNO_THREAD_CHANGED")


def _require(db, owner, key, guard):
    info = db.execute(
        "SELECT agent,guard,count FROM threads WHERE owner=? AND id=?",
        (owner, key),
    ).fetchone()
    if not info:
        _changed()
    if info[1] != guard:
        raise ReviewError(409, "UNO_THREAD_UNAVAILABLE")
    return info[0], info[2]


def _insert(db, owner, key, position, turns, directory):
    for n, turn in enumerate(turns, position + 1):
        db.execute(
            "INSERT INTO thread_turns VALUES(?,?,?,?)",
            (owner, key, n, _stored(turn.request, turn.result, directory)),
        )
    if turns:
        db.execute(
            "UPDATE threads SET count=?,updated=?,"
            "title=CASE WHEN count=0 THEN ? ELSE title END "
            "WHERE owner=? AND id=?",
            (
                position + len(turns),
                time.time(),
                turns[0].request.question[:72],
                owner,
                key,
            ),
        )


class Threads:
    """A single active conversation per owner, versioned across tabs."""

    def __init__(self, service):
        self.service = service
        self.owner = _owner(service.owner.scope)
        self.path = service.state.path

    async def _scope(self, revision=None):
        materials = await self.service.review_materials(None)
        current = materials.directory.revision
        if revision is not None and revision != current:
            raise ScopeChanged()
        guard = authority(
            sorted(materials.profiles),
            materials.profiles,
            materials.memory,
        )
        return current, guard, materials.directory

    def _list(self, revision, guard):
        with _database(self.path, write=False) as db:
            version, active = _state(db, self.owner)
            rows = []
            if version:
                for key, agent, title, at, count, auth in db.execute(
                    "SELECT id,agent,title,updated,count,guard FROM threads "
                    "WHERE owner=? ORDER BY updated DESC,id",
                    (self.owner,),
                ):
                    rows.append(
                        Summary(
                            id=key,
                            agent_id=agent if auth == guard else "",
                            title=title if auth == guard else "",
                            updated_at=at,
                            count=count,
                            unavailable=auth != guard,
                        ),
                    )
            return Library(
                scope_revision=revision,
                version=version,
                active=active,
                threads=rows,
            )

    async def listing(self):
        revision, guard, _ = await self._scope()
        result = await run_sync_io(self._list, revision, guard)
        await self.service.verify_access()
        return result

    def _change(self, cmd, guard, directory):
        owner = self.owner
        with _database(self.path, write=True) as db:
            _schema(db)
            version, active = _state(db, owner)
            if version != cmd.expected:
                _changed()
            key = cmd.thread_id
            if cmd.operation == "keep":
                if (
                    db.execute(
                        "SELECT count(*) FROM threads WHERE owner=?",
                        (owner,),
                    ).fetchone()[0]
                    >= 100
                ):
                    raise ReviewError(409, "UNO_THREAD_LIMIT")
                active = uuid4().hex
                db.execute(
                    "INSERT INTO threads VALUES(?,?,?,?,?,?,0)",
                    (owner, active, cmd.agent_id, guard, "", time.time()),
                )
                _insert(db, owner, active, 0, cmd.turns, directory)
            elif cmd.operation == "resume":
                _require(db, owner, key, guard)
                active = key
            elif cmd.operation == "detach":
                if active != key:
                    _changed()
                active = None
            else:
                if not db.execute(
                    "DELETE FROM threads WHERE owner=? AND id=?",
                    (owner, key),
                ).rowcount:
                    _changed()
                db.execute(
                    "DELETE FROM thread_turns WHERE owner=? AND id=?",
                    (owner, key),
                )
                if active == key:
                    active = None
            db.execute(
                "INSERT OR REPLACE INTO thread_state VALUES(?,?,?)",
                (owner, version + 1, active),
            )

    async def change(self, cmd):
        revision, guard, directory = await self._scope(cmd.scope_revision)
        if cmd.operation == "keep":
            if cmd.thread_id or (
                cmd.agent_id and cmd.agent_id not in directory.names
            ):
                _changed()
            seen = set()
            for turn in cmd.turns:
                signed = turn.result.history_tag
                answer = turn.result.model_copy(update={"history_tag": None})
                valid = seal(turn.request, answer).history_tag
                if (
                    not valid
                    or not signed
                    or not secrets.compare_digest(valid, signed)
                ):
                    raise ReviewError(409, "UNO_THREAD_RECEIPT")
                if (
                    answer.scope_revision != revision
                    or signed in seen
                    or (turn.request.agent_ids or [])
                    != ([cmd.agent_id] if cmd.agent_id else [])
                ):
                    raise ReviewError(409, "UNO_THREAD_RECEIPT")
                seen.add(signed)
        elif cmd.turns or not cmd.thread_id or cmd.agent_id:
            _changed()
        await run_sync_io(self._change, cmd, guard, directory)
        return await self.listing()

    def _active(self, db, key, version, guard):
        if _state(db, self.owner) != (version, key):
            _changed()
        return _require(db, self.owner, key, guard)

    def _read(self, key, version, guard, before):
        with _database(self.path, write=False) as db:
            _, count = self._active(db, key, version, guard)
            rows = db.execute(
                "SELECT pos,payload FROM thread_turns WHERE owner=? AND id=? "
                "AND pos<? ORDER BY pos DESC LIMIT ?",
                (self.owner, key, before or (count + 1), PAGE_SIZE),
            )
            return [
                (n, StoredTurn.model_validate_json(raw)) for n, raw in rows
            ][::-1]

    async def _restore(self, turn, prefs, directory):
        # Recreate the original filter at the original date. This never runs
        # a model, creates a proposal, starts an expert, or grants consent.
        result = turn.result
        if result.action:
            return None
        if turn.mission:
            try:
                context = await continuity.delivery(
                    self.service,
                    turn.mission,
                    directory.revision,
                )
            except ReviewError:
                return None
            if context.locator.sources != turn.sources:
                return None
            result.items = context.items
        elif turn.sources:
            if not turn.plan:
                return None
            _, items, _ = await self.service.find_sources(
                turn.plan,
                prefs,
                directory,
            )
            index = {fingerprint(item): item for item in items}
            if any(ref not in index for ref in turn.sources):
                return None
            result.items = [index[ref] for ref in turn.sources]
            directory.label_items(result.items)
        result.scope_revision = directory.revision
        if result.follow_up:
            result.follow_up.scope_revision = directory.revision
        continuity.issue(
            turn.request,
            result,
            result.follow_up,
            turn.mission,
            turn.focus,
            turn.part,
        )
        return result

    async def page(self, key, version, before):
        revision, guard, directory = await self._scope()
        rows = await run_sync_io(self._read, key, version, guard, before)
        prefs = await self.service.state.settings(self.service.owner.scope)
        limit = asyncio.Semaphore(2)

        async def recover(n, turn):
            async with limit:
                result = await self._restore(turn, prefs, directory)
            # Reuse only the visible question and verified filters. Never
            # return old prompts, upstream authorizations or previous tokens.
            request = Ask(
                question=turn.request.question,
                agent_ids=turn.request.agent_ids,
                language=turn.request.language,
            )
            return PastTurn(
                position=n,
                request=request,
                result=result,
                generated_at=turn.result.generated_at,
            )

        turns = await asyncio.gather(*(recover(n, t) for n, t in rows))
        await self._scope(revision)
        await run_sync_io(self._check, key, version, guard)
        return Page(
            scope_revision=revision,
            version=version,
            id=key,
            turns=turns,
            more=bool(rows and rows[0][0] > 1),
            server_time=time.time(),
        )

    def _check(self, key, version, guard):
        with _database(self.path, write=False) as db:
            return self._active(db, key, version, guard)

    async def prepare(self, key, cmd):
        _, guard, _ = await self._scope(cmd.scope_revision)
        agent, _ = await run_sync_io(self._check, key, cmd.expected, guard)
        if (cmd.request.agent_ids or []) != ([agent] if agent else []):
            _changed()

    def _append(self, key, cmd, turn, guard, directory):
        with _database(self.path, write=True) as db:
            _, count = self._active(db, key, cmd.expected, guard)
            _insert(db, self.owner, key, count, [turn], directory)
            db.execute(
                "UPDATE thread_state SET version=version+1 WHERE owner=?",
                (self.owner,),
            )

    async def append(self, key, cmd, result):
        revision, guard, directory = await self._scope(cmd.scope_revision)
        if result.scope_revision != revision:
            raise ScopeChanged()
        if not result.history_tag:
            return Reply(version=cmd.expected, result=result, saved=False)
        await run_sync_io(
            self._append,
            key,
            cmd,
            Turn(request=cmd.request, result=result),
            guard,
            directory,
        )
        await self.service.verify_access()
        return Reply(version=cmd.expected + 1, result=result, saved=True)
