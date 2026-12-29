# -*- coding: utf-8 -*-
"""Explicit repeat authorizations sharing Uno's four execution slots."""

from __future__ import annotations

import asyncio
import logging
import time
from typing import Literal
from uuid import uuid4

from pydantic import Field
from qwenpaw.utils.io_utils import run_sync_io
from ..bridge.mission import _target
from .mission_store import MissionStore, _get, _start, identity
from .missions import Missions
from .models import ScopeChanged
from .review_evidence import authority
from .review_models import JobId, ReviewData, ReviewError, digest
from .service import UnoService
from .watch_loop import _principal

logger = logging.getLogger(__name__)
Frequency = Literal["once", "daily", "weekly", "off"]


class ScheduleCommand(ReviewData):
    frequency: Frequency
    at: int | None = Field(default=None, ge=1, strict=True)
    version: int = Field(ge=0, strict=True)
    job_version: int = Field(ge=1, strict=True)
    scope_revision: str = Field(min_length=1, max_length=128)
    allow_model: bool = Field(default=False, strict=True)


class Schedule(ReviewData):
    id: JobId
    version: int = 0
    frequency: Frequency = "off"
    at: int | None = None
    last_id: JobId | None = None
    code: str | None = None
    scope_revision: str


class _Rule(Schedule):
    job_version: int = 0
    models: str = ""
    scope_guard: str = ""


def _guard(materials):
    # Console revisions include a per-process key. Authorizations instead
    # bind the owner's actual readable workspaces, experts and memory scope.
    return authority(
        sorted(materials.profiles),
        materials.profiles,
        materials.memory,
    )


def _rules(db, owner):
    if (
        db is None
        or not db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
            ("uno_schedules",),
        ).fetchone()
    ):
        return {}
    return {
        key: _Rule.model_validate_json(data)
        for key, data in db.execute(
            "SELECT id,payload FROM uno_schedules WHERE owner=?",
            (owner,),
        )
    }


def _save(db, owner, row):
    db.execute(
        "CREATE TABLE IF NOT EXISTS uno_schedules(owner TEXT NOT NULL,"
        "id TEXT NOT NULL,payload TEXT NOT NULL,"
        "PRIMARY KEY(owner,id)) WITHOUT ROWID",
    )
    row.version += 1
    db.execute(
        "INSERT OR REPLACE INTO uno_schedules VALUES(?,?,?)",
        (owner, row.id, row.model_dump_json()),
    )


def _stop(rule, code=None):
    rule.frequency = "off"
    rule.at = None
    rule.code = code


def disable_archived(db, owner, job):
    """Called inside the archive transaction. Restore never re-enables."""
    rule = _rules(db, owner).get(job)
    if rule and rule.frequency != "off":
        _stop(rule)
        _save(db, owner, rule)


def _set(db, owner, job, cmd, models, guard):
    rules = _rules(db, owner)
    rule = rules.get(job.id) or _Rule(
        id=job.id,
        scope_revision=job.scope_revision,
    )
    record = _get(db, owner, job.id)
    if (
        cmd.version != rule.version
        or cmd.job_version != record.version
        or cmd.scope_revision != job.scope_revision
    ):
        raise ReviewError(409, "UNO_MISSION_STALE")
    if cmd.frequency == "off":
        _stop(rule)
    else:
        if record.flow:
            raise ReviewError(409, "UNO_MISSION_AUTO_SCHEDULE")
        _require_repeatable(record.plan.steps)
        if record.archived or record.status != "completed":
            raise ReviewError(409, "UNO_MISSION_STALE")
        if not cmd.at or not time.time() < cmd.at <= time.time() + 366 * 86400:
            raise ReviewError(422, "UNO_SCHEDULE_TIME")
        rule.frequency, rule.at = cmd.frequency, cmd.at
        rule.job_version = record.version
        rule.scope_revision = job.scope_revision
        rule.code = None
        rule.models = models
        rule.scope_guard = guard
    _save(db, owner, rule)
    return rule


def _require_repeatable(steps):
    if any(s.kind == "dispatch" for s in steps):
        raise ReviewError(409, "UNO_MISSION_DISPATCH_SCHEDULE")


async def _models(steps, materials):
    _require_repeatable(steps)
    targets = []
    for key in sorted({s.agent_id for s in steps if s.kind != "research"}):
        if key not in materials.profiles:
            raise ScopeChanged()
        profile = await _target(materials.profiles[key])
        targets.append((key, profile.active_model.model_dump(mode="json")))
    return digest(targets)


async def verify_targets(record, materials):
    """A model can change while an approved child waits for a free slot."""
    try:
        if (
            record.scheduled_scope == _guard(materials)
            and await _models(record.plan.steps, materials)
            == record.scheduled_models
        ):
            return
    except (ReviewError, ScopeChanged):
        pass
    raise ReviewError(409, "UNO_MISSION_SCHEDULE_CHANGED")


def _claim(db, owner, due, materials, models, now, active):
    # Advancing the due date and inserting the new job are a single commit.
    # A restart can never consume the same tick twice.
    row = _rules(db, owner).get(due.id)
    if not active() or row != due or not row.at or row.at > now:
        return None
    try:
        parent = _get(db, owner, row.id)
        if parent.flow:
            raise ReviewError(409, "UNO_MISSION_AUTO_SCHEDULE")
        _require_repeatable(parent.plan.steps)
        if parent.archived or parent.status != "completed":
            raise ReviewError(409, "UNO_SCHEDULE_CHANGED")
        if (
            parent.version != row.job_version
            or row.scope_guard != _guard(materials)
            or row.models != models
            or identity(parent.plan, materials) != parent.authority
        ):
            raise ReviewError(409, "UNO_SCHEDULE_CHANGED")
        if row.last_id and _get(db, owner, row.last_id).status not in {
            "completed",
            "cancelled",
        }:
            raise ReviewError(409, "UNO_SCHEDULE_PREVIOUS")
        plan = parent.plan.model_copy(
            update={
                "request_id": uuid4().hex,
                "scope_revision": materials.directory.revision,
            },
        )
        child, _ = _start(
            db,
            owner,
            plan,
            parent.authority,
            materials,
            parent_id=parent.id,
            scheduled_models=row.models,
            scheduled_scope=row.scope_guard,
        )
    except ReviewError as exc:
        _stop(row, exc.code)
        _save(db, owner, row)
        return None
    row.last_id = child.id
    interval = {"daily": 86400, "weekly": 7 * 86400}.get(row.frequency)
    if interval:
        row.at += ((int(now) - row.at) // interval + 1) * interval
    else:
        _stop(row)
    _save(db, owner, row)
    return child


def _stop_changed_child(db, owner, due, child_id):
    # Never overwrite a new authorization or a user's later stop action.
    rule = _rules(db, owner).get(due.id)
    if (
        rule is not None
        and rule.version == due.version + 1
        and rule.last_id == child_id
    ):
        _stop(rule, "UNO_SCHEDULE_CHANGED")
        _save(db, owner, rule)


class Schedules:
    def __init__(self, service):
        self.service = service
        self.store = MissionStore(service.state, service.owner.scope)

    async def read(self, job):
        rule = (await self.store.transact(_rules)).get(job.id)
        await self.service.verify_access()
        if not rule:
            return Schedule(id=job.id, scope_revision=job.scope_revision)
        data = rule.model_dump(include=set(Schedule.model_fields))
        data["scope_revision"] = job.scope_revision
        return Schedule(**data)

    async def set(self, job, command):
        materials = await self.service.review_materials(None)
        if materials.directory.revision != job.scope_revision:
            raise ScopeChanged()
        models = ""
        if command.frequency != "off":
            if job.autonomy:
                raise ReviewError(409, "UNO_MISSION_AUTO_SCHEDULE")
            _require_repeatable(job.steps)
            if not command.allow_model and any(
                s.kind != "research" for s in job.steps
            ):
                raise ReviewError(422, "UNO_SCHEDULE_MODEL_CONFIRM")
            models = await _models(job.steps, materials)
        await self.service.verify_access()
        saved = await self.store.transact(
            _set,
            job,
            command,
            models,
            _guard(materials),
            write=True,
            materials=materials,
        )
        receipt = await self.read(job)
        if receipt.version != saved.version:
            raise ReviewError(409, "UNO_MISSION_STALE")
        return receipt

    async def tick(self, active, now=None):
        now = time.time() if now is None else now
        rules = await self.store.transact(_rules)
        for row in rules.values():
            if not active() or row.at is None or row.at > now:
                continue
            materials = await self.service.review_materials(None)
            models = None
            try:
                parent = await self.store.get(row.id)
                models = await _models(parent.plan.steps, materials)
            except (ScopeChanged, ReviewError):
                pass
            await self.service.verify_access()
            if not active():
                return
            child = await self.store.transact(
                _claim,
                row,
                materials,
                models,
                now,
                active,
                write=True,
                materials=materials,
            )
            if child:
                await Missions(self.service, active=active).run_generation(
                    child.id,
                    child.generation,
                )
                final = await self.store.get(child.id)
                if any(
                    s.code
                    in {
                        "UNO_MISSION_SCHEDULE_CHANGED",
                        "UNO_MISSION_SCOPE_CHANGED",
                    }
                    for s in final.states
                ):
                    await self.store.transact(
                        _stop_changed_child,
                        row,
                        child.id,
                        write=True,
                    )


async def run_schedules(manager, state, active):
    # Keep scheduled work independent of the lightweight watch and its timer.
    while active():
        await asyncio.sleep(30)
        try:
            owner = await run_sync_io(_principal)
            if not owner:
                continue

            async def verify():
                if not active() or await run_sync_io(_principal) != owner:
                    raise ScopeChanged()

            service = UnoService(owner, manager, state, verify_owner=verify)
            await Schedules(service).tick(active)
        except Exception as exc:
            logger.warning(
                "Uno schedule check deferred (%s)",
                type(exc).__name__,
            )
