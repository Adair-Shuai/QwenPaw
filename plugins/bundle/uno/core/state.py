# -*- coding: utf-8 -*-
"""Small owner-scoped store for Uno preferences and reminder feedback.

The evidence itself stays at its source. An empty installation can serve
overview and badge requests without creating a directory or a database.
"""

from __future__ import annotations

import hashlib
import json
import math
import sqlite3
import stat
import time
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path
from typing import Literal

from qwenpaw.portability.skill_transfer import reject_source_aliases
from qwenpaw.utils.io_utils import get_sync_path_lock, run_sync_io
from qwenpaw.utils.sqlite_uri import sqlite_uri
from . import action_store
from .models import Preferences, topic_key

_APPLICATION_ID = 0x554E4F31
_SCHEMA_VERSION = 2
SNOOZE_SECONDS = 3600
# Longer than the lifetime of any eligible reminder. Prune on the next
# feedback action so a background badge read never modifies the database.
_DISMISS_SECONDS = 7 * 24 * 3600
_Action = Literal["dismiss", "snooze", "restore"]


class UnoStateError(RuntimeError):
    """Storage cannot be trusted. Preserve it for recovery."""

    code = "UNO_STATE_UNAVAILABLE"

    def __init__(self) -> None:
        super().__init__(self.code)


class UnoSettingsConflict(RuntimeError):
    """An edit was based on a superseded set of owner preferences."""

    code = "UNO_SETTINGS_CONFLICT"

    def __init__(self) -> None:
        super().__init__(self.code)


def _owner(scope: str) -> str:
    if not scope or not scope.strip():
        raise ValueError("Missing Uno owner")
    return hashlib.sha256(scope.encode("utf-8")).hexdigest()


def _initialize(db: sqlite3.Connection) -> None:
    db.execute(
        "CREATE TABLE preferences (owner TEXT PRIMARY KEY, "
        "settings TEXT NOT NULL, watch_since TEXT NOT NULL)",
    )
    db.execute(
        "CREATE TABLE feedback (owner TEXT NOT NULL, "
        "notice TEXT NOT NULL, expires REAL NOT NULL, "
        "PRIMARY KEY (owner, notice)) WITHOUT ROWID",
    )
    db.execute(f"PRAGMA application_id={_APPLICATION_ID}")
    db.execute(f"PRAGMA user_version={_SCHEMA_VERSION}")


def _unique_object(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result = dict(pairs)
    if len(result) != len(pairs):
        raise UnoStateError()
    return result


def _record(raw: str) -> dict:
    # Last-key-wins decoding could discard exclusions or backdate a watch.
    if not isinstance(raw, str):
        raise UnoStateError()
    record = json.loads(raw, object_pairs_hook=_unique_object)
    if not isinstance(record, dict):
        raise UnoStateError()
    return record


def _preferences(raw: str, *, legacy: bool) -> Preferences:
    settings = Preferences.model_validate(_record(raw), strict=True)
    required = set(Preferences.model_fields)
    if legacy:
        required.remove("watch_topics")
    if settings.model_fields_set != required:
        raise UnoStateError()
    return settings


def _upgrade_v1(db: sqlite3.Connection) -> None:
    """Migrate only complete old records, preserving all feedback."""
    rows = db.execute("SELECT owner, settings FROM preferences").fetchall()
    db.execute(
        "ALTER TABLE preferences ADD COLUMN "
        "watch_since TEXT NOT NULL DEFAULT '{}'",
    )
    for owner, raw in rows:
        settings = _preferences(raw, legacy=True)
        db.execute(
            "UPDATE preferences SET settings = ? WHERE owner = ?",
            (settings.model_dump_json(), owner),
        )
    db.execute(f"PRAGMA user_version={_SCHEMA_VERSION}")


def _check_schema(
    db: sqlite3.Connection,
    *,
    creating: bool,
    write: bool,
) -> None:
    app_id = db.execute("PRAGMA application_id").fetchone()[0]
    version = db.execute("PRAGMA user_version").fetchone()[0]
    if creating and app_id == 0 and version == 0:
        if db.execute("SELECT 1 FROM sqlite_master LIMIT 1").fetchone():
            raise UnoStateError()
        _initialize(db)
        version = _SCHEMA_VERSION
    elif app_id != _APPLICATION_ID or version not in (1, _SCHEMA_VERSION):
        raise UnoStateError()
    # Never silently replace a damaged store with default privacy settings.
    columns = db.execute("SELECT * FROM preferences LIMIT 0").description
    expected = ["owner", "settings"]
    if version == _SCHEMA_VERSION:
        expected.append("watch_since")
    if [column[0] for column in columns] != expected:
        raise UnoStateError()
    db.execute("SELECT owner, notice, expires FROM feedback LIMIT 0")
    if version == 1 and write:
        _upgrade_v1(db)


def _regular_leaf(path: Path) -> bool:
    try:
        info = path.lstat()
    except FileNotFoundError:
        return False
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise UnoStateError()
    # Windows also exposes file reparse points which are not symlinks.
    reject_source_aliases(path)
    return True


def _store_exists(path: Path, *, write: bool) -> bool:
    # The configured working directory may be mounted or redirected to
    # another volume. Only the private Uno directory and its files are ours.
    try:
        reject_source_aliases(path.parent)
    except FileNotFoundError:
        if not write:
            return False
        path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        reject_source_aliases(path.parent)
    present = _regular_leaf(path)
    for suffix in ("-journal", "-wal", "-shm"):
        sidecar = path.with_name(path.name + suffix)
        if _regular_leaf(sidecar) and not present:
            # Never bootstrap an empty store over an interrupted recovery.
            raise UnoStateError()
    return present


@contextmanager
def _database(
    path: Path,
    *,
    write: bool,
) -> Iterator[sqlite3.Connection | None]:
    try:
        # The lock resolves its key. Resolve only the trusted working
        # directory before validating the private root, including junctions.
        with get_sync_path_lock(path.parent.parent):
            creating = not _store_exists(path, write=write)
            if creating and not write:
                yield None
                return
            uri = sqlite_uri(path.absolute(), "rwc" if write else "ro")
            with closing(sqlite3.connect(uri, uri=True, timeout=3)) as db:
                with db:
                    db.execute("PRAGMA trusted_schema = OFF")
                    db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
                    _check_schema(db, creating=creating, write=write)
                    if creating:
                        # A stale first edit may raise and roll back. Keep
                        # a valid empty store, never a zero-byte database.
                        db.commit()
                        db.execute("BEGIN IMMEDIATE")
                    yield db
    except (OSError, sqlite3.Error, ValueError, RecursionError) as exc:
        raise UnoStateError() from exc


def _active_topics(settings: Preferences) -> set[str]:
    if not settings.proactive:
        return set()
    return {topic_key(topic) for topic in settings.watch_topics}


def _read_settings(
    db: sqlite3.Connection,
    owner: str,
) -> tuple[Preferences, dict[str, float]]:
    row = db.execute(
        "SELECT * FROM preferences WHERE owner = ?",
        (owner,),
    ).fetchone()
    if row is None:
        return Preferences(), {}
    if len(row) == 2:
        return _preferences(row[1], legacy=True), {}
    settings = _preferences(row[1], legacy=False)
    starts = _record(row[2])
    if set(starts) != _active_topics(settings):
        raise UnoStateError()
    for stamp in starts.values():
        if type(stamp) not in (int, float) or not 0 < stamp < 253402300800:
            raise UnoStateError()
    return settings, starts


def _write_settings(db, owner, settings, starts, timestamp):
    active = {
        key: starts.get(key, timestamp) for key in _active_topics(settings)
    }
    db.execute(
        "INSERT INTO preferences (owner, settings, watch_since) "
        "VALUES (?, ?, ?) ON CONFLICT(owner) DO UPDATE SET "
        "settings=excluded.settings, watch_since=excluded.watch_since",
        (
            owner,
            settings.model_dump_json(),
            json.dumps(active, sort_keys=True),
        ),
    )
    return active


class UnoState:
    """Short, off-loop transactions shared across concurrent Uno requests."""

    def __init__(self, root: Path):
        self.path = root / "uno.sqlite3"

    async def settings(self, scope: str) -> Preferences:
        settings, _ = await run_sync_io(self._settings, _owner(scope))
        return settings

    async def watch_since(self, scope: str) -> dict[str, float]:
        """Return the activation instant for each currently tracked topic."""
        _, starts = await run_sync_io(self._settings, _owner(scope))
        return starts

    async def save_settings(
        self,
        scope: str,
        preferences: Preferences,
        *,
        expected: Preferences | None = None,
        now: float | None = None,
    ) -> Preferences:
        saved, _ = await run_sync_io(
            self._settings,
            _owner(scope),
            preferences.model_dump_json(),
            expected.model_dump_json() if expected is not None else None,
            now,
        )
        return saved

    async def propose_action(
        self,
        scope,
        kind,
        topic,
        revision,
        expected,
        proposed,
    ):
        return await run_sync_io(
            self._propose_action,
            _owner(scope),
            kind,
            topic,
            revision,
            expected,
            proposed,
        )

    def _propose_action(
        self,
        owner,
        kind,
        topic,
        revision,
        expected,
        proposed,
    ):
        with _database(self.path, write=True) as db:
            current, starts = _read_settings(db, owner)
            if current != expected:
                raise action_store.ActionStale()
            position = (
                current.watch_topics.index(topic)
                if kind == "unwatch"
                else None
            )
            return action_store.create(
                db,
                owner,
                kind,
                topic,
                revision,
                proposed,
                position,
                starts.get(topic_key(topic)),
            )

    async def read_action(self, scope, action_id):
        return await run_sync_io(self._read_action, _owner(scope), action_id)

    def _read_action(self, owner, action_id):
        with _database(self.path, write=False) as db:
            record = action_store.read(db, owner, action_id)
            prefs, starts = _read_settings(db, owner)
            guard = action_store.read_guard(
                db,
                owner,
                record.action,
                starts.get(topic_key(record.action.topic)),
            )
            return record, prefs, guard

    async def change_action(
        self,
        scope,
        stored,
        change: action_store.ActionChange,
    ):
        return await run_sync_io(
            self._change_action,
            _owner(scope),
            stored,
            change,
        )

    def _change_action(self, owner, stored, change):
        with _database(self.path, write=True) as db:
            actual = action_store.read(db, owner, stored.action.id)
            status = action_store.next_status(actual.action, change.step)
            current, starts = _read_settings(db, owner)
            key = topic_key(stored.action.topic)
            guard = action_store.read_guard(
                db,
                owner,
                actual.action,
                starts.get(key),
            )
            if actual.action.status == status:
                # Two submissions raced. Only reuse the exact committed result.
                if current != change.after or actual.revision != change.target:
                    raise action_store.ActionStale()
                return actual
            if actual != stored or current != change.before:
                raise action_store.ActionStale()
            if actual.revision != change.source and (
                guard is None or guard != change.authority
            ):
                raise action_store.ActionStale()
            if change.after != current:
                if change.step == "undo" and stored.started is not None:
                    starts[key] = stored.started
                starts = _write_settings(
                    db,
                    owner,
                    change.after,
                    starts,
                    time.time(),
                )
                action_store.invalidate(db, owner, keep=stored.action.id)
                if (
                    change.step == "confirm"
                    and change.authority
                    and key in starts
                ):
                    action_store.save_guard(
                        db,
                        owner,
                        stored.action.id,
                        change.authority,
                        starts[key],
                    )
            return action_store.record(
                db,
                owner,
                actual,
                status,
                change.target,
                change.source,
            )

    def _settings(
        self,
        owner: str,
        update: str | None = None,
        expected: str | None = None,
        now: float | None = None,
    ) -> tuple[Preferences, dict[str, float]]:
        with _database(self.path, write=update is not None) as db:
            if db is None:
                return Preferences(), {}
            previous, starts = _read_settings(db, owner)
            if update is None:
                return previous, starts
            current = previous.model_dump_json()
            if current == update:
                return previous, starts
            if expected is not None and current != expected:
                raise UnoSettingsConflict()
            revision = _preferences(update, legacy=False)
            timestamp = time.time() if now is None else now
            _write_settings(db, owner, revision, starts, timestamp)
            action_store.invalidate(db, owner)
            return _read_settings(db, owner)

    async def feedback(
        self,
        scope: str,
        notice_id: str,
        action: _Action,
        *,
        now: float | None = None,
    ) -> None:
        """Apply one validated notice action, idempotently across windows."""
        timestamp = time.time() if now is None else now
        if (
            not notice_id
            or action not in {"dismiss", "snooze", "restore"}
            or not math.isfinite(timestamp)
        ):
            raise ValueError("Invalid Uno feedback")
        await run_sync_io(
            self._feedback,
            _owner(scope),
            notice_id,
            action,
            timestamp,
        )

    def _feedback(
        self,
        owner: str,
        notice: str,
        action: _Action,
        now: float,
    ) -> None:
        with _database(self.path, write=True) as db:
            assert db is not None
            _read_settings(db, owner)
            db.execute(
                "DELETE FROM feedback WHERE owner = ? AND expires <= ?",
                (owner, now),
            )
            if action == "restore":
                db.execute(
                    "DELETE FROM feedback WHERE owner = ? AND notice = ?",
                    (owner, notice),
                )
                return
            # An in-flight second snooze must neither postpone the first
            # deadline nor revive a reminder dismissed in another window.
            ttl = SNOOZE_SECONDS if action == "snooze" else _DISMISS_SECONDS
            db.execute(
                "INSERT INTO feedback (owner, notice, expires) "
                "VALUES (?, ?, ?) ON CONFLICT(owner, notice) "
                "DO UPDATE SET expires = excluded.expires "
                "WHERE ? = 'dismiss' AND excluded.expires > feedback.expires",
                (owner, notice, now + ttl, action),
            )

    async def suppressed(self, scope: str, *, now: float) -> set[str]:
        """Get active suppression keys without persisting source data."""
        return await run_sync_io(self._suppressed, _owner(scope), now)

    def _suppressed(self, owner: str, now: float) -> set[str]:
        with _database(self.path, write=False) as db:
            if db is None:
                return set()
            rows = db.execute(
                "SELECT notice FROM feedback WHERE owner = ? AND expires > ?",
                (owner, now),
            )
            return {row[0] for row in rows}
