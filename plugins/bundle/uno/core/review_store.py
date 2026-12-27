# -*- coding: utf-8 -*-
"""Transactional claims and durable expert receipts in Uno's local database."""

from __future__ import annotations

import time

from qwenpaw.utils.io_utils import run_sync_io
from .review_models import Record, ReviewError, ReviewPlan
from .state import UnoState, _database, _owner

_LEASE = 120
_RETAIN = 30 * 86400


def _has_reviews(db):
    return (
        db is not None
        and db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' "
            "AND name='reviews'",
        ).fetchone()
    )


def _rows(db, owner):
    if not _has_reviews(db):
        return []
    return [
        Record.model_validate_json(raw).current()
        for (raw,) in db.execute(
            "SELECT payload FROM reviews WHERE owner=? "
            "ORDER BY created DESC,id",
            (owner,),
        )
    ]


def _find(db, owner, job):
    if _has_reviews(db):
        row = db.execute(
            "SELECT payload FROM reviews WHERE owner=? AND id=?",
            (owner, job),
        ).fetchone()
        if row:
            return Record.model_validate_json(row[0]).current()
    raise ReviewError(404, "UNO_REVIEW_NOT_FOUND")


def _save(db, owner, record):
    db.execute(
        "UPDATE reviews SET payload=? WHERE owner=? AND id=?",
        (record.model_dump_json(), owner, record.id),
    )


class ReviewStore:
    def __init__(self, state: UnoState, scope: str):
        self.path = state.path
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
        running = sum(
            m.status == "running" for r in _rows(db, owner) for m in r.members
        )
        if running + len(slots) > 4:
            raise ReviewError(409, "UNO_REVIEW_BUSY")
        for i in slots:
            m = record.members[i - 1]
            m.status = "running"
            m.attempt += 1
            m.code = None
            m.deadline = time.time() + _LEASE
        _save(db, owner, record)
    return record, slots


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
