# -*- coding: utf-8 -*-
"""Long-lived, owner-only topics over visible Uno mission receipts."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from typing import Annotated

from pydantic import Field, StringConstraints, model_validator

from .mission_store import _entries, identity
from .missions import Missions
from .models import topic_key
from .review_models import JobId, ReviewData, ReviewError, digest

Version = Annotated[int, Field(strict=True, ge=0)]
Title = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=128),
]
Goal = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=2000),
]
Notes = Annotated[
    str,
    StringConstraints(strip_whitespace=True, max_length=12000),
]


class Project(ReviewData):
    id: JobId
    topic: str
    title: Title
    goal: Goal = ""
    notes: Notes = ""
    archived: bool = False
    version: Version = 0
    updated_at: float
    mission_ids: list[JobId] = Field(default_factory=list)


class ProjectList(ReviewData):
    scope_revision: str
    projects: list[Project]


class _Command(ReviewData):
    scope_revision: str = Field(min_length=1, max_length=128)
    version: Version


class ProjectUpdate(_Command):
    title: Title | None = None
    goal: Goal | None = None
    notes: Notes | None = None
    append_note: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=2000,
        ),
    ] | None = None
    archived: bool | None = Field(default=None, strict=True)

    @model_validator(mode="after")
    def check_fields(self) -> ProjectUpdate:
        if self.notes is not None and self.append_note is not None:
            raise ValueError("Choose either replacement or append")
        if not self.changes():
            raise ValueError("An update requires an edited field")
        return self

    def changes(self):
        return self.model_dump(
            exclude_none=True,
            exclude={"scope_revision", "version"},
        )


class ProjectMove(_Command):
    mission_id: JobId
    to_id: JobId
    target_version: Version


class _Metadata(ReviewData):
    title: Title | None = None
    goal: Goal = ""
    notes: Notes = ""
    archived: bool = False
    version: Version = 0
    updated_at: float = 0
    last_action: str = ""
    # User notes can discuss any member. Do not project them into a narrower
    # workspace after an expert's removal or a mission id's replacement.
    origins: dict[JobId, str] = Field(default_factory=dict)


def _scope_changed():
    return ReviewError(409, "UNO_PROJECT_SCOPE_CHANGED")


def _stale():
    return ReviewError(409, "UNO_PROJECT_STALE")


def _topic(plan):
    for title in re.findall(r"「([^「」\r\n]+)」", plan.goal):
        if title.strip():
            return title.strip()
    for spec in plan.steps:
        if spec.kind == "research":
            return spec.instruction
    return plan.goal


def _table(db, name):
    return (
        db is not None
        and db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
            (name,),
        ).fetchone()
    )


def _metadata(db, owner):
    if not _table(db, "uno_projects"):
        return {}
    rows = db.execute(
        "SELECT id,payload FROM uno_projects WHERE owner=?",
        (owner,),
    )
    return {key: _Metadata.model_validate_json(raw) for key, raw in rows}


def _save(db, owner, key, meta, token):
    db.execute(
        "CREATE TABLE IF NOT EXISTS uno_projects (owner TEXT NOT NULL,"
        " id TEXT NOT NULL, payload TEXT NOT NULL,"
        " PRIMARY KEY(owner,id)) WITHOUT ROWID",
    )
    meta.version += 1
    meta.last_action = token
    meta.updated_at = time.time()
    db.execute(
        "INSERT OR REPLACE INTO uno_projects VALUES (?,?,?)",
        (owner, key, meta.model_dump_json()),
    )


def _links(db, owner):
    if not _table(db, "uno_project_links"):
        return {}
    return {
        (job, created): (initial, current)
        for job, created, initial, current in db.execute(
            "SELECT id,created,initial,current FROM uno_project_links "
            "WHERE owner=?",
            (owner,),
        )
    }


def _link(db, owner, record, initial, target):
    # The initial target is immutable: a repeated submission after a move
    # must never move the mission back or dispatch a model again.
    db.execute(
        "CREATE TABLE IF NOT EXISTS uno_project_links (owner TEXT NOT NULL,"
        " id TEXT NOT NULL, created REAL NOT NULL, initial TEXT,"
        " current TEXT NOT NULL, PRIMARY KEY(owner,id)) WITHOUT ROWID",
    )
    db.execute(
        "INSERT OR REPLACE INTO uno_project_links VALUES (?,?,?,?,?)",
        (owner, record.id, record.created_at, initial, target),
    )


@dataclass
class _Board:
    projects: dict
    metadata: dict
    records: dict
    origins: dict
    anchor_ids: dict
    links: dict
    restricted: set

    def target(self, key):
        if key not in self.projects:
            raise ReviewError(404, "UNO_PROJECT_NOT_FOUND")
        if key in self.restricted:
            raise _scope_changed()
        return self.projects[key]

    def save(self, db, owner, key, token, *, edit=False):
        meta = self.metadata[key]
        if edit:
            # A moved-out mission can still be the sole origin of an empty
            # named topic. Bind new notes to that visible origin too.
            for job in [self.anchor_ids[key], *self.projects[key].mission_ids]:
                meta.origins[job] = self.origins[job]
        _save(db, owner, key, meta, token)


def _board(db, owner, materials, allowed=None):
    records = {
        r.id: r
        for r in _entries(db, owner)
        if (allowed is None or r.id in allowed)
        and identity(r.plan, materials) == r.authority
    }
    origins = {
        r.id: digest([r.created_at, r.authority]) for r in records.values()
    }
    metadata = _metadata(db, owner)
    stored = _links(db, owner)
    links = {
        r.id: stored.get((r.id, r.created_at), (None, None))
        for r in records.values()
    }
    natural = {}
    anchors = {}
    # Keep a natural source available after its last visible mission moves.
    # An explicitly bound mission never creates an extra empty topic.
    for r in reversed(list(records.values())):
        topic = _topic(r.plan)
        key = digest(["uno-project", owner, topic_key(topic)])[:32]
        natural[r.id] = (key, topic)
        if not links[r.id][0]:
            anchors.setdefault(key, (topic, r.created_at, r.id))
    native = set(anchors)
    groups = {}
    for job, r in records.items():
        key, topic = natural[job]
        target = links[job][1]
        if target in native:
            key = target
        elif key not in native:
            # The original target is no longer visible. Show only the
            # mission's own topic, without rebinding it to this fallback.
            anchors.setdefault(key, (topic, r.created_at, job))
        groups.setdefault(key, []).append(job)

    projects, restricted, anchor_ids = {}, set(), {}
    for key, (topic, born, anchor) in anchors.items():
        anchor_ids[key] = anchor
        meta = metadata.setdefault(key, _Metadata())
        if key not in native or any(
            origins.get(j) != tag for j, tag in meta.origins.items()
        ):
            restricted.add(key)
            meta = _Metadata()
        ids = groups.get(key, [])
        projects[key] = Project(
            id=key,
            topic=topic,
            title=meta.title or topic[:128],
            goal=meta.goal,
            notes=meta.notes,
            archived=meta.archived,
            version=meta.version,
            mission_ids=ids,
            updated_at=max(
                [born, meta.updated_at] + [records[j].updated_at for j in ids],
            ),
        )
    return _Board(
        projects,
        metadata,
        records,
        origins,
        anchor_ids,
        links,
        restricted,
    )


def check_replay(db, owner, record, project_id):
    initial, _ = _links(db, owner).get(
        (record.id, record.created_at),
        (None, None),
    )
    if initial != project_id:
        raise ReviewError(409, "UNO_MISSION_CONFLICT")


def bind_mission(db, owner, record, materials, parent_id):
    """Used inside the mission start transaction, before inserting the job."""
    board = _board(db, owner, materials)
    key = record.plan.project_id
    if parent_id:
        key = next(
            (
                p.id
                for p in board.projects.values()
                if parent_id in p.mission_ids
            ),
            None,
        )
    if not key:
        raise _scope_changed()
    target = board.target(key)
    if target.archived and not parent_id:
        raise ReviewError(409, "UNO_PROJECT_ARCHIVED")
    _link(db, owner, record, key, key)


def _apply(db, owner, key, command, materials, allowed):
    board = _board(db, owner, materials, allowed)
    project = board.target(key)
    meta = board.metadata[key]
    token = digest([key, command.model_dump()])
    keys = [key]
    if isinstance(command, ProjectMove):
        if command.to_id == key:
            raise _stale()
        keys.append(board.target(command.to_id).id)
    if all(board.metadata[k].last_action == token for k in keys):
        return {k: board.metadata[k].version for k in keys}
    if command.version != project.version:
        raise _stale()
    if project.archived and not (
        isinstance(command, ProjectUpdate)
        and command.changes() == {"archived": False}
    ):
        raise ReviewError(409, "UNO_PROJECT_ARCHIVED")
    if isinstance(command, ProjectMove):
        target = board.projects[command.to_id]
        if (
            target.version != command.target_version
            or command.mission_id not in project.mission_ids
        ):
            raise _stale()
        if target.archived:
            raise ReviewError(409, "UNO_PROJECT_ARCHIVED")
        job = command.mission_id
        _link(db, owner, board.records[job], board.links[job][0], target.id)
        board.save(db, owner, key, token)
        board.save(db, owner, target.id, token)
    else:
        changes = command.changes()
        if "append_note" in changes:
            notes = "\n".join(
                filter(None, (meta.notes, changes.pop("append_note"))),
            )
            if len(notes) > 12000:
                raise ReviewError(422, "UNO_PROJECT_NOTES_LIMIT")
            changes["notes"] = notes
        board.metadata[key] = meta.model_copy(update=changes)
        board.save(db, owner, key, token, edit=True)
    return {k: board.metadata[k].version for k in keys}


class Projects:
    def __init__(self, service):
        self.service = service
        self.missions = Missions(service, active=lambda: False)
        self.store = self.missions.store

    async def _access(self, expected=None):
        visible = await self.missions.listing()
        materials = await self.service.review_materials(None)
        if visible.scope_revision != materials.directory.revision or (
            expected is not None and expected != visible.scope_revision
        ):
            raise _scope_changed()
        return materials, {m.id for m in visible.missions}

    async def listing(self):
        materials, allowed = await self._access()
        board = await self.store.transact(_board, materials, allowed)
        current = await self.service.review_materials(None)
        if current.directory.revision != materials.directory.revision:
            raise _scope_changed()
        return ProjectList(
            scope_revision=current.directory.revision,
            projects=sorted(
                board.projects.values(),
                key=lambda p: (-p.updated_at, p.id),
            ),
        )

    async def _change(self, key, command):
        materials, allowed = await self._access(command.scope_revision)
        try:
            versions = await self.store.transact(
                _apply,
                key,
                command,
                materials,
                allowed,
                write=True,
                materials=materials,
            )
        except ReviewError as exc:
            if exc.code == "UNO_MISSION_SCOPE_CHANGED":
                raise _scope_changed() from exc
            raise
        result = await self.listing()
        if result.scope_revision != command.scope_revision:
            raise _scope_changed()
        current = {p.id: p for p in result.projects}
        if any(
            k not in current or current[k].version != v
            for k, v in versions.items()
        ):
            raise _stale()
        if isinstance(command, ProjectMove) and (
            command.mission_id in current[key].mission_ids
            or command.mission_id not in current[command.to_id].mission_ids
        ):
            raise _stale()
        return result

    async def update(self, key, body: ProjectUpdate):
        return await self._change(key, body)

    async def move(self, key, body: ProjectMove):
        return await self._change(key, body)
