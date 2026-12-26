# -*- coding: utf-8 -*-
"""Owner-bound receipts for explicitly requested watch changes."""

import secrets
import sqlite3
import time
from dataclasses import dataclass
from typing import Literal

from .models import WatchAction

ActionStep = Literal["confirm", "undo", "cancel"]
WatchKind = Literal["watch", "unwatch"]
PENDING_SECONDS = 30 * 60
RECEIPT_SECONDS = 7 * 24 * 3600


class ActionStale(RuntimeError):
    """An opportunity to apply or undo this change has passed."""


class ActionNotFound(RuntimeError):
    """The current owner has no such receipt."""


@dataclass(frozen=True)
class StoredAction:
    action: WatchAction
    previous: str
    revision: str
    position: int | None
    started: float | None


def _exists(db: sqlite3.Connection) -> bool:
    return bool(
        db.execute(
            "SELECT 1 FROM sqlite_master "
            "WHERE type='table' AND name='actions'",
        ).fetchone(),
    )


def create(
    db: sqlite3.Connection,
    owner: str,
    kind: WatchKind,
    topic: str,
    revision: str,
    proposed: str,
    position: int | None,
    started: float | None,
) -> StoredAction:
    # Optional additive table. Older hosts can still read all preferences.
    db.execute(
        "CREATE TABLE IF NOT EXISTS actions ("
        "owner TEXT NOT NULL, id TEXT NOT NULL, kind TEXT NOT NULL, "
        "topic TEXT NOT NULL, status TEXT NOT NULL, previous TEXT NOT NULL, "
        "revision TEXT NOT NULL, expires REAL NOT NULL, position INTEGER, "
        "started REAL, proposed TEXT NOT NULL, "
        "PRIMARY KEY (owner, id)) WITHOUT ROWID",
    )
    now = time.time()
    db.execute("DELETE FROM actions WHERE expires <= ?", (now,))
    # Keep owner data bounded. Recent confirmed receipts remain available
    # when a user explores multiple new proposals in a row.
    db.execute(
        "DELETE FROM actions WHERE owner=? AND id IN ("
        "SELECT id FROM actions WHERE owner=? AND status='pending' "
        "ORDER BY expires DESC LIMIT -1 OFFSET 31)",
        (owner, owner),
    )
    db.execute(
        "DELETE FROM actions WHERE owner=? AND id IN ("
        "SELECT id FROM actions WHERE owner=? "
        "ORDER BY expires DESC LIMIT -1 OFFSET 255)",
        (owner, owner),
    )
    action = WatchAction(
        id=secrets.token_hex(16),
        proposed_scope_revision=proposed,
        topic=topic,
        kind=kind,
        status="pending",
    )
    db.execute(
        "INSERT INTO actions VALUES (?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)",
        (
            owner,
            action.id,
            kind,
            topic,
            revision,
            revision,
            now + PENDING_SECONDS,
            position,
            started,
            proposed,
        ),
    )
    return StoredAction(action, revision, revision, position, started)


def read(
    db: sqlite3.Connection | None,
    owner: str,
    action_id: str,
) -> StoredAction:
    if db is None or not _exists(db):
        raise ActionNotFound()
    row = db.execute(
        "SELECT kind, topic, status, previous, revision, expires, "
        "position, started, proposed "
        "FROM actions WHERE owner=? AND id=?",
        (owner, action_id),
    ).fetchone()
    if not row:
        raise ActionNotFound()
    (
        kind,
        topic,
        status,
        previous,
        revision,
        expires,
        position,
        started,
        proposed,
    ) = row
    if status == "stale" or expires <= time.time():
        raise ActionStale()
    action = WatchAction(
        id=action_id,
        kind=kind,
        topic=topic,
        status=status,
        proposed_scope_revision=proposed,
    )
    return StoredAction(action, previous, revision, position, started)


def next_status(action: WatchAction, step: ActionStep) -> str:
    source, target = {
        "confirm": ("pending", "applied"),
        "undo": ("applied", "undone"),
        "cancel": ("pending", "cancelled"),
    }[step]
    if action.status not in (source, target):
        raise ActionStale()
    return target


def record(
    db: sqlite3.Connection,
    owner: str,
    previous: StoredAction,
    status: str,
    revision: str,
) -> StoredAction:
    db.execute(
        "UPDATE actions SET status=?, previous=?, revision=?, expires=? "
        "WHERE owner=? AND id=?",
        (
            status,
            previous.revision,
            revision,
            time.time() + RECEIPT_SECONDS,
            owner,
            previous.action.id,
        ),
    )
    return read(db, owner, previous.action.id)


def invalidate(
    db: sqlite3.Connection,
    owner: str,
    *,
    keep: str = "",
) -> None:
    # If a setting is manually changed and changed back, a receipt for the
    # previous instance must never undo the user's more recent decision.
    if _exists(db):
        db.execute(
            "UPDATE actions SET status='stale' "
            "WHERE owner=? AND id!=? AND status!='stale'",
            (owner, keep),
        )
