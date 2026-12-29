# -*- coding: utf-8 -*-
"""Transactional claims and durable expert receipts in Uno's local database."""

from __future__ import annotations

import time

from qwenpaw.utils.io_utils import run_sync_io
from .review_models import Record, ReviewError, ReviewPlan
from .scope import Directory
from .state import UnoState, _database, _owner, _read_settings

_LEASE = 120
_RETAIN = 30 * 86400


def _has_table(db, name):
    return (
        db is not None
        and db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
            (name,),
        ).fetchone()
    )


def _rows(db, owner, job=None):
    if not _has_table(db, "reviews"):
        return []
    if _has_table(db, "review_archives"):
        # A downgrade can prune an old review and later reuse its id.
        query = (
            "SELECT r.payload, a.id IS NOT NULL FROM reviews r "
            "LEFT JOIN review_archives a ON r.owner=a.owner AND r.id=a.id "
            "AND r.created=a.created WHERE r.owner=?"
        )
    else:
        query = "SELECT r.payload, 0 FROM reviews r WHERE r.owner=?"
    if job is None:
        rows = db.execute(query + " ORDER BY r.created DESC,r.id", (owner,))
    else:
        rows = db.execute(query + " AND r.id=?", (owner, job))
    records = []
    for raw, archived in rows:
        record = Record.model_validate_json(raw).current()
        record.archived = bool(archived)
        records.append(record)
    return records


def _find(db, owner, job):
    rows = _rows(db, owner, job)
    if not rows:
        raise ReviewError(404, "UNO_REVIEW_NOT_FOUND")
    return rows[0]


def _save(db, owner, record):
    db.execute(
        "UPDATE reviews SET payload=? WHERE owner=? AND id=?",
        (record.model_dump_json(), owner, record.id),
    )


def _ensure_batches(db):
    # Keep 0.4's strict JSON payloads readable on downgrade. Only the pair
    # of ids is needed to distinguish replay from two separate confirmations.
    db.execute(
        "CREATE TABLE IF NOT EXISTS review_batches (owner TEXT NOT NULL,"
        " first_id TEXT NOT NULL, second_id TEXT NOT NULL,"
        " PRIMARY KEY(owner,first_id,second_id)) WITHOUT ROWID",
    )


class ReviewStore:
    def __init__(self, state: UnoState, scope: str):
        self.path = state.path
        self.scope = scope
        self.owner = _owner(scope)

    async def call(self, function, *args, write=False):
        def transaction():
            with _database(self.path, write=write) as db:
                return function(db, self.owner, *args)

        return await run_sync_io(transaction)

    async def entries(self):
        return await self.call(_rows)

    async def get(self, job):
        return await self.call(_find, job)

    async def insert(self, record: Record):
        return await self.call(_insert, record, write=True)

    async def claim(self, job, slot=None, attempt=None):
        return await self.call(_claim, job, slot, attempt, write=True)

    async def archive(self, prior, command, materials):
        await self.call(
            _archive,
            prior,
            command,
            self.scope,
            materials.directory.revision,
            materials.profiles,
            write=True,
        )

    async def claim_batch(self, expected, revision, profiles, active):
        return await self.call(
            _claim_batch,
            expected,
            self.scope,
            revision,
            profiles,
            active,
            write=True,
        )

    async def finish(self, job, slot, attempt, quotes, code, active):
        return await self.call(
            _finish,
            job,
            slot,
            attempt,
            quotes,
            code,
            active,
            write=True,
        )


def _insert(db, owner, record):
    db.execute(
        "CREATE TABLE IF NOT EXISTS reviews (owner TEXT NOT NULL,"
        " id TEXT NOT NULL, created REAL NOT NULL, payload TEXT NOT NULL,"
        " PRIMARY KEY(owner,id)) WITHOUT ROWID",
    )
    rows = _rows(db, owner)
    for other in rows:
        if other.id == record.id:
            same_request(other, record.request)
            return other
    # Prune only old terminal/draft receipts on a new explicit write.
    for prior in rows:
        if (
            prior.created_at < time.time() - _RETAIN
            and prior.entry().status != "running"
        ):
            _ensure_batches(db)
            if prior.archived:
                db.execute(
                    "DELETE FROM review_archives WHERE owner=? AND id=?",
                    (owner, prior.id),
                )
            db.execute(
                "DELETE FROM review_batches WHERE owner=? "
                "AND (first_id=? OR second_id=?)",
                (owner, prior.id, prior.id),
            )
            db.execute(
                "DELETE FROM reviews WHERE owner=? AND id=?",
                (owner, prior.id),
            )
    count = db.execute(
        "SELECT COUNT(*) FROM reviews WHERE owner=?",
        (owner,),
    ).fetchone()[0]
    if count >= 256:
        raise ReviewError(429, "UNO_REVIEW_LIMIT")
    db.execute(
        "INSERT INTO reviews VALUES (?,?,?,?)",
        (owner, record.id, record.created_at, record.model_dump_json()),
    )
    return record


def same_request(record: Record, request: ReviewPlan):
    if record.request != request:
        raise ReviewError(409, "UNO_REVIEW_REQUEST_CONFLICT")


def _claim(db, owner, job, slot, attempt):
    record = _find(db, owner, job)
    if record.archived:
        raise ReviewError(409, "UNO_REVIEW_ARCHIVED")
    if slot is None:
        slots = [
            i for i, m in enumerate(record.members, 1) if m.status == "planned"
        ]
    else:
        m = record.members[slot - 1]
        if m.attempt != attempt or m.status != "failed":
            raise ReviewError(409, "UNO_REVIEW_RETRY_STALE")
        slots = [slot]
    if slots:
        _reserve(db, owner, [(record, slots)])
    return record, slots


def _reserve(db, owner, jobs):
    from .mission_store import running_count

    running = running_count(db, owner) + sum(
        m.status == "running" for r in _rows(db, owner) for m in r.members
    )
    if running + sum(len(slots) for _, slots in jobs) > 4:
        raise ReviewError(409, "UNO_REVIEW_BUSY")
    deadline = time.time() + _LEASE
    for record, slots in jobs:
        for i in slots:
            m = record.members[i - 1]
            m.status = "running"
            m.attempt += 1
            m.code = None
            m.deadline = deadline
        _save(db, owner, record)


def _check_scope(db, owner, scope, revision, profiles):
    # A settings write may have landed while the source reads were in flight.
    prefs, _ = _read_settings(db, owner)
    if Directory.from_profiles(scope, prefs, profiles).revision != revision:
        raise ReviewError(409, "UNO_REVIEW_SCOPE_CHANGED")


def _archive(db, owner, prior, command, scope, revision, profiles):
    _check_scope(db, owner, scope, revision, profiles)
    record = _find(db, owner, prior.id)
    if (
        record.created_at != prior.created_at
        or record.authority != prior.authority
    ):
        raise ReviewError(409, "UNO_REVIEW_ARCHIVE_STALE")
    record.check_archive(command)
    if record.archived == command.archived:
        return
    if command.archived:
        db.execute(
            "CREATE TABLE IF NOT EXISTS review_archives (owner TEXT NOT NULL,"
            " id TEXT NOT NULL, created REAL NOT NULL,"
            " PRIMARY KEY(owner,id)) WITHOUT ROWID",
        )
        db.execute(
            "INSERT OR REPLACE INTO review_archives VALUES (?,?,?)",
            (owner, record.id, record.created_at),
        )
    else:
        db.execute(
            "DELETE FROM review_archives WHERE owner=? AND id=?",
            (owner, record.id),
        )


def _claim_batch(db, owner, expected, scope, revision, profiles, active):
    _check_scope(db, owner, scope, revision, profiles)
    if not active():
        raise ReviewError(503, "UNO_NOT_READY")
    records = [_find(db, owner, prior.id) for prior in expected]
    first, second = sorted(r.id for r in records)
    if first == second:
        raise ReviewError(409, "UNO_REVIEW_BATCH_STALE")
    _ensure_batches(db)
    pair = (owner, first, second)
    replay = db.execute(
        "SELECT 1 FROM review_batches "
        "WHERE owner=? AND first_id=? AND second_id=?",
        pair,
    ).fetchone()
    if replay:
        return records, []
    if any(r.archived for r in records):
        raise ReviewError(409, "UNO_REVIEW_ARCHIVED")
    for record, prior in zip(records, expected):
        if (
            record != prior
            or record.entry().status != "planned"
            or record.created_at < time.time() - _RETAIN
        ):
            raise ReviewError(409, "UNO_REVIEW_BATCH_STALE")
    assignments = [(r, range(1, len(r.members) + 1)) for r in records]
    _reserve(db, owner, assignments)
    db.execute("INSERT INTO review_batches VALUES (?,?,?)", pair)
    return records, assignments


def _finish(db, owner, job, slot, attempt, quotes, code, active):
    record = _find(db, owner, job)
    member = record.members[slot - 1]
    if not active() or member.status != "running" or member.attempt != attempt:
        return
    member.status = "failed" if code else "completed"
    member.code = code
    member.quotes = quotes
    member.deadline = 0.0
    _save(db, owner, record)
