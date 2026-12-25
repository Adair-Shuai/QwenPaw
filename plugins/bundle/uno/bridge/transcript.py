# -*- coding: utf-8 -*-
"""Read Uno's projection on hosts that only expose clipped chat search."""
# pylint: disable=protected-access

from __future__ import annotations

import sqlite3
import stat
from collections.abc import Iterator
from contextlib import closing, contextmanager
from pathlib import Path
from threading import Event

from qwenpaw.app.chats.models import ChatSpec, session_storage_identity
from qwenpaw.app.chats.transcript import TranscriptStore
from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
from qwenpaw.app.chats.transcript_schema import validate_database
from qwenpaw.app.chats.user_display_text import visible_user_text
from qwenpaw.constant import QWENPAW_MESSAGE_TAG_KEY
from qwenpaw.portability.skill_transfer import reject_source_aliases


def projection(store):
    """Use native capabilities when present. Never patch the live catalog."""
    if store is None or (
        callable(getattr(store, "read_projected_messages", None))
        and callable(getattr(store, "latest_turn_status", None))
    ):
        return store
    if not isinstance(store, TranscriptCatalog):
        return None
    return _Projection(store)


# The read transaction pins the event log and text to the same snapshot.
# Suppress replaced turns only after a successful replacement. Return only
# the origin fields needed to filter synthetic input, including imports.
_MESSAGES = f"""
SELECT m.message_id, m.role, m.created_at, m.turn_id, m.superseded_at,
       t.status AS turn_status,
       json_extract(m.envelope_json,
                    '$.metadata.{QWENPAW_MESSAGE_TAG_KEY}') AS tag,
       json_extract(m.envelope_json,
                    '$.metadata.metadata.{QWENPAW_MESSAGE_TAG_KEY}')
           AS original_tag,
       COALESCE(json_extract(m.envelope_json, '$.metadata.original_name'),
                json_extract(m.envelope_json, '$.name')) AS sender,
       (SELECT group_concat(part, char(10)) FROM (
           SELECT CASE WHEN m.role = 'user'
                       THEN visible_user_text(COALESCE(
                           json_extract(b.payload_json, '$.text'), ''))
                       ELSE json_extract(b.payload_json, '$.text') END AS part
           FROM transcript_blocks b
           WHERE b.session_id = m.session_id AND b.message_id = m.message_id
             AND b.kind = 'text' ORDER BY b.ordinal
       )) AS body
FROM transcript_turns t JOIN transcript_messages m
  ON t.session_id = m.session_id AND t.turn_id = m.turn_id
WHERE t.session_id = :session AND m.role IN ('user', 'assistant')
  AND (t.status != 'running' OR m.role = 'user')
  AND t.turn_id NOT IN (
      SELECT r.replaces_turn_id FROM transcript_turns r
      WHERE r.session_id = :session AND r.replaces_turn_id IS NOT NULL
        AND EXISTS (
            SELECT 1 FROM event_log e
            WHERE e.turn_id = r.turn_id AND e.event_type = 'turn.completed'
        )
  )
ORDER BY t.turn_seq DESC, m.ordinal DESC
"""

# A later retry, running turn or cancellation must supersede an old failure.
# Polling does not select the message body, tool input or error details.
_LATEST = """
SELECT t.status, t.finished_at, e.event_type, e.recorded_at,
       (SELECT m.message_id FROM transcript_messages m
        WHERE m.session_id = t.session_id AND m.turn_id = t.turn_id
          AND m.role = 'user' AND m.superseded_at IS NULL
        ORDER BY m.ordinal LIMIT 1) AS anchor
FROM transcript_turns t LEFT JOIN event_log e
  ON e.idempotency_key = 'turn:' || t.turn_id || ':terminal'
 AND e.turn_id = t.turn_id
WHERE t.session_id = ? ORDER BY t.turn_seq DESC LIMIT 1
"""


@contextmanager
def _lease(
    catalog: TranscriptCatalog,
    chat: ChatSpec,
) -> Iterator[Path | None]:
    """Share search_messages' reader count with close and staged deletion."""
    key = session_storage_identity(chat.session_id, chat.user_id, chat.channel)
    storage_id = chat.storage_id
    readers = catalog._search_readers
    with catalog._condition:
        if catalog._closed or key in getattr(catalog, "_migration_resets", ()):
            raise RuntimeError("Transcript catalog is unavailable")
        row = catalog._catalog_row(
            session_id=chat.session_id,
            user_id=chat.user_id,
            channel=chat.channel,
        )
        if row is not None:
            if row["storage_id"] != storage_id:
                raise ValueError("Transcript binding changed")
            if storage_id in catalog._staged_deletions:
                raise RuntimeError("Transcript deletion in progress")
            readers[storage_id] = readers.get(storage_id, 0) + 1
    if row is None:
        yield None
        return
    try:
        path = catalog._store_path(storage_id)
        reject_source_aliases(path, root=catalog._workspace_dir)
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            raise ValueError("Ambiguous transcript source")
        yield path
    finally:
        with catalog._condition:
            readers[storage_id] -= 1
            if not readers[storage_id]:
                del readers[storage_id]
            catalog._condition.notify_all()


class _Projection:
    def __init__(self, catalog: TranscriptCatalog):
        self._catalog = catalog

    @contextmanager
    def _snapshot(
        self,
        chat: ChatSpec,
        stop: Event | None = None,
    ) -> Iterator[sqlite3.Connection | None]:
        with _lease(self._catalog, chat) as path:
            if path is None:
                yield None
                return
            with TranscriptStore.read_connection(path) as db:
                if stop is not None:
                    if stop.is_set():
                        raise InterruptedError("Transcript read cancelled")
                    db.set_progress_handler(stop.is_set, 2000)
                db.execute("PRAGMA busy_timeout=150")
                db.execute("BEGIN")
                validate_database(db)
                row = db.execute(
                    "SELECT session_id, user_id, channel, storage_id "
                    "FROM transcript_sessions WHERE session_id = ?",
                    (chat.session_id,),
                ).fetchone()
                if row is None:
                    raise ValueError("Transcript owner missing")
                TranscriptStore._assert_identity(
                    row,
                    user_id=chat.user_id,
                    channel=chat.channel,
                    storage_id=chat.storage_id,
                )
                yield db

    @contextmanager
    def read_projected_messages(
        self,
        chat: ChatSpec,
        *,
        stop: Event | None = None,
    ) -> Iterator[sqlite3.Cursor | None]:
        """Stream visible text once for all terms of a scoped Uno request."""
        with self._snapshot(chat, stop) as db:
            if db is None:
                yield None
                return
            db.create_function("visible_user_text", 1, visible_user_text)
            # sqlite3_close_v2 can defer releasing the file while a caller
            # still holds a partially consumed cursor. Finalize it before
            # notifying a waiting host deletion, especially on Windows.
            with closing(
                db.execute(_MESSAGES, {"session": chat.session_id}),
            ) as rows:
                yield rows

    def latest_turn_status(
        self,
        chat: ChatSpec,
    ) -> tuple[str, str | None, str | None] | None:
        """Accept a terminal state only with its matching durable event."""
        with self._snapshot(chat) as db:
            if db is None:
                return None
            row = db.execute(_LATEST, (chat.session_id,)).fetchone()
            if row is None:
                return None
            status = row["status"]
            if status != "running" and (
                row["event_type"] != f"turn.{status}"
                or row["recorded_at"] != row["finished_at"]
            ):
                raise ValueError("Unconfirmed turn state")
            return status, row["finished_at"], row["anchor"]
