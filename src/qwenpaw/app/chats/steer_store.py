# -*- coding: utf-8 -*-
"""Durable steer receipts in the conversation's existing event log."""

from __future__ import annotations

import json
from datetime import datetime, timezone
from uuid import uuid4

from .context_revisions import read_revision_state, revision_retired


class SteerStoreMixin:
    """Keep receipt changes and transcript writes in one transaction."""

    def list_steers(
        self,
        *,
        session_id,
        turn_id=None,
        latest=False,
        include_messages=False,
        **_,
    ):
        with self._lock:
            if latest and turn_id is None:
                turn = self._conn.execute(
                    "SELECT turn_id FROM transcript_turns "
                    "WHERE session_id = ? ORDER BY turn_seq DESC LIMIT 1",
                    (session_id,),
                ).fetchone()
                if turn is None:
                    return []
                turn_id = turn[0]
            query = (
                "SELECT payload_json FROM event_log "
                "WHERE event_type = 'steer.receipt'"
            )
            params = ()
            if turn_id is not None:
                query += " AND turn_id = ?"
                params = (turn_id,)
            rows = self._conn.execute(query + " ORDER BY seq", params)
            receipts = {}
            for row in rows:
                receipt = json.loads(row[0])
                if receipt["session_id"] == session_id:
                    receipts[receipt["client_message_id"]] = receipt
            result = list(receipts.values())
            if include_messages:
                for receipt in result:
                    if receipt["status"] != "applied":
                        continue
                    message = self._conn.execute(
                        "SELECT payload_json FROM transcript_message_payloads "
                        "WHERE session_id = ? AND message_id = ? "
                        "AND superseded_at IS NULL",
                        (session_id, receipt["user_message_id"]),
                    ).fetchone()
                    if message:
                        receipt["message"] = json.loads(message[0])
            return result

    def history_steers(self, *, session_id, messages, **_):
        """Project receipts only into the message range owning their row."""
        turns = {}
        for message in messages:
            position = (message.metadata or {}).get(
                "qwenpaw_transcript_position",
                {},
            )
            if position.get("turn_id"):
                turns.setdefault(position["turn_id"], []).append(message)
        result = {}
        with self._lock:
            for turn_id, fragment in turns.items():
                last = self._conn.execute(
                    "SELECT MAX(ordinal) FROM transcript_messages "
                    "WHERE session_id = ? AND turn_id = ? "
                    "AND superseded_at IS NULL",
                    (session_id, turn_id),
                ).fetchone()[0]
                tail = False
                for message in fragment:
                    metadata = message.metadata or {}
                    position = metadata["qwenpaw_transcript_position"]
                    bounds = metadata.get("qwenpaw_history_fragment", {})
                    if position["ordinal"] == last and all(
                        bounds.get(f"{kind}_end", 0)
                        == bounds.get(f"{kind}_total", 0)
                        for kind in ("content", "text", "serialized")
                    ):
                        tail = True
                present = {message.id for message in fragment}
                result[turn_id] = [
                    receipt
                    for receipt in self.list_steers(
                        session_id=session_id,
                        turn_id=turn_id,
                    )
                    if (
                        receipt["status"] == "applied"
                        and receipt["user_message_id"] in present
                    )
                    or (receipt["status"] != "applied" and tail)
                ]
        return result

    def _save_steer(self, receipt):
        self._append_fact(
            event_type="steer.receipt",
            payload=receipt,
            idempotency_key=(
                f"steer:{receipt['client_message_id']}:"
                f"{receipt['revision']}"
            ),
            turn_id=receipt["turn_id"],
            recorded_at=datetime.now(timezone.utc).isoformat(),
        )

    def accept_steer(
        self,
        *,
        session_id,
        turn_id,
        client_message_id,
        content,
        **_,
    ):
        with self._transaction():
            receipts = self.list_steers(session_id=session_id)
            for receipt in receipts:
                if receipt["client_message_id"] == client_message_id:
                    if (
                        receipt["content"] != content
                        or receipt["turn_id"] != turn_id
                    ):
                        raise ValueError("idempotency_conflict")
                    return receipt
            turn = self._conn.execute(
                "SELECT status FROM transcript_turns "
                "WHERE session_id = ? AND turn_id = ?",
                (session_id, turn_id),
            ).fetchone()
            if turn is None or turn[0] != "running":
                raise ValueError("no_active_turn")
            if not content or len(json.dumps(content).encode()) > 16 * 1024:
                raise ValueError("unsupported_content")
            current = [r for r in receipts if r["turn_id"] == turn_id]
            if (
                len(current) >= 32
                or sum(r["status"] == "accepted" for r in current) >= 10
                or sum(len(json.dumps(r["content"]).encode()) for r in current)
                + len(json.dumps(content).encode())
                > 128 * 1024
            ):
                raise ValueError("capacity_exceeded")
            receipt = {
                "session_id": session_id,
                "turn_id": turn_id,
                "client_message_id": client_message_id,
                "user_message_id": "msg_" + uuid4().hex,
                "content": content,
                "append_seq": len(current) + 1,
                "revision": 1,
                "status": "accepted",
                "created_at": datetime.now(timezone.utc).timestamp(),
            }
            self._save_steer(receipt)
            return receipt

    def apply_steers(
        self,
        *,
        session_id,
        turn_id,
        messages,
        step_index,
        **_,
    ):
        with self._transaction():
            receipts = {
                r["user_message_id"]: r
                for r in self.list_steers(
                    session_id=session_id,
                    turn_id=turn_id,
                )
            }
            for message, ordinal in messages:
                receipt = receipts.get(message.id)
                if receipt is None or receipt["status"] != "accepted":
                    raise ValueError("steer_not_pending")
                accepted_at = datetime.fromtimestamp(
                    receipt["created_at"],
                    timezone.utc,
                ).isoformat()
                message.metadata = {
                    **(message.metadata or {}),
                    "timestamp": accepted_at,
                }
                self.upsert_message(
                    session_id=session_id,
                    turn_id=turn_id,
                    message=message,
                    ordinal=ordinal,
                    created_at=accepted_at,
                )
                self._save_steer(
                    {
                        **receipt,
                        "status": "applied",
                        "revision": 2,
                        "applied_step_index": step_index,
                        "ordinal": ordinal,
                    },
                )

    def fail_steers(self, *, session_id, turn_id=None, reason, **_):
        with self._transaction():
            for receipt in self.list_steers(
                session_id=session_id,
                turn_id=turn_id,
            ):
                if receipt["status"] == "accepted":
                    self._save_steer(
                        {
                            **receipt,
                            "status": "failed",
                            "revision": 2,
                            "reason": reason,
                        },
                    )

    def can_fork_turn(self, *, session_id, turn_id, **_):
        """Report readiness; actual forks also validate the stored state."""
        with self._read_connection() as connection:
            return steer_fork_boundary(
                connection,
                session_id,
                turn_id,
                validate_state=False,
            )

    def can_fork_turns(self, *, session_id, turn_ids, **_):
        """Read a page under one snapshot, retaining exact steer checks."""
        result = dict.fromkeys(turn_ids, False)
        if not result:
            return result
        with self._read_connection() as connection:
            connection.execute("BEGIN")
            first_running = connection.execute(
                "SELECT MIN(turn_seq) FROM transcript_turns "
                "WHERE session_id = ? AND status = 'running'",
                (session_id,),
            ).fetchone()[0]
            ordered = list(result)
            # Bound the variable count even on older SQLite builds.
            for offset in range(0, len(ordered), 400):
                chunk = ordered[offset : offset + 400]
                _read_fork_page(
                    connection,
                    session_id,
                    chunk,
                    first_running,
                    result,
                )
        return result


def _read_fork_page(connection, session_id, turn_ids, first_running, result):
    """Batch ordinary turns. Cancellations and corrections need full state."""
    placeholders = ",".join("?" for _ in turn_ids)
    rows = connection.execute(
        "SELECT t.turn_id, t.turn_seq, t.status, r.revision_id, "
        "EXISTS(SELECT 1 FROM revision_components c "
        "WHERE c.session_id = t.session_id "
        "AND c.revision_id = r.revision_id), "
        "EXISTS(SELECT 1 FROM event_log e "
        "WHERE e.idempotency_key = 'migration:retired:' || r.revision_id "
        "AND e.event_type = 'migration.state_retired'), "
        "EXISTS(SELECT 1 FROM event_log e "
        "WHERE e.turn_id = t.turn_id AND e.event_type = 'steer.receipt'), "
        "EXISTS(SELECT 1 FROM transcript_messages m "
        "WHERE m.session_id = t.session_id AND m.turn_id = t.turn_id "
        "AND json_extract(m.envelope_json, '$.metadata.input_kind') "
        "= 'steer') "
        "FROM transcript_turns t JOIN turn_context_revision a "
        "ON a.session_id = t.session_id AND a.turn_id = t.turn_id "
        "JOIN context_revisions r ON r.session_id = a.session_id "
        "AND r.revision_id = a.revision_id "
        "WHERE t.session_id = ? AND t.status IN ('completed', 'cancelled') "
        f"AND t.turn_id IN ({placeholders})",
        (session_id, *turn_ids),
    )
    ordinary = {}
    for row in rows:
        turn, seq, status, revision, has_parts, retired, receipt, steer = row
        if first_running is not None and seq >= first_running:
            continue
        if status == "cancelled" or receipt or steer:
            result[turn] = steer_fork_boundary(
                connection,
                session_id,
                turn,
                validate_state=False,
            )
        elif has_parts and not retired:
            ordinary[turn] = revision

    if ordinary:
        revisions = list(set(ordinary.values()))
        placeholders = ",".join("?" for _ in revisions)
        # runtime.committed is keyed by the revision inside its payload.
        # Scan these events once per chunk instead of once per visible turn.
        committed = {
            row[0]
            for row in connection.execute(
                "SELECT json_extract(payload_json, '$.revision_id') "
                "FROM event_log WHERE event_type = 'runtime.committed' "
                "AND json_extract(payload_json, '$.revision_id') "
                f"IN ({placeholders})",
                revisions,
            )
        }
        for turn, revision in ordinary.items():
            result[turn] = revision in committed


def _settled_steers(connection, session_id, turn_id):
    """Return the receipts and applied message IDs only after settlement."""
    latest = {}
    for row in connection.execute(
        "SELECT payload_json FROM event_log "
        "WHERE event_type = 'steer.receipt' AND turn_id = ? ORDER BY seq",
        (turn_id,),
    ):
        receipt = json.loads(row[0])
        latest[receipt["client_message_id"]] = receipt
    if any(r["status"] == "accepted" for r in latest.values()):
        return None
    applied_ids = {
        row[0]
        for row in connection.execute(
            "SELECT message_id FROM transcript_messages "
            "WHERE session_id = ? AND turn_id = ? "
            "AND json_extract(envelope_json, '$.metadata.input_kind') "
            "= 'steer'",
            (session_id, turn_id),
        )
    }
    expected = {
        r["user_message_id"]
        for r in latest.values()
        if r["status"] == "applied"
    }
    if not expected.issubset(applied_ids):
        return None
    return latest, applied_ids


def _committed_boundary(connection, session_id, revision, *, quick_check):
    committed = connection.execute(
        "SELECT 1 FROM event_log WHERE event_type = 'runtime.committed' "
        "AND json_extract(payload_json, '$.revision_id') = ? LIMIT 1",
        (revision,),
    ).fetchone()
    if committed is None:
        return False
    if not quick_check:
        return True
    if revision_retired(connection, revision):
        return False
    return (
        connection.execute(
            "SELECT 1 FROM revision_components "
            "WHERE session_id = ? AND revision_id = ? LIMIT 1",
            (session_id, revision),
        ).fetchone()
        is not None
    )


def steer_fork_boundary(
    connection,
    session_id,
    turn_id,
    *,
    validate_state=True,
):
    """Validate a settled prefix against its committed context."""
    turn = connection.execute(
        "SELECT status FROM transcript_turns "
        "WHERE session_id = ? AND turn_id = ?",
        (session_id, turn_id),
    ).fetchone()
    revision = connection.execute(
        "SELECT t.revision_id FROM turn_context_revision t "
        "JOIN context_revisions r ON r.session_id = t.session_id "
        "AND r.revision_id = t.revision_id "
        "WHERE t.session_id = ? AND t.turn_id = ?",
        (session_id, turn_id),
    ).fetchone()
    if (
        turn is None
        or turn[0] not in ("completed", "cancelled")
        or revision is None
    ):
        return False
    running_prefix = connection.execute(
        "SELECT 1 FROM transcript_turns WHERE session_id = ? "
        "AND status = 'running' AND turn_seq <= "
        "(SELECT turn_seq FROM transcript_turns "
        "WHERE session_id = ? AND turn_id = ?) LIMIT 1",
        (session_id, session_id, turn_id),
    ).fetchone()
    if running_prefix is not None:
        return False
    settled = _settled_steers(connection, session_id, turn_id)
    if settled is None:
        return False
    latest, applied_ids = settled
    quick_check = (
        not validate_state
        and turn[0] == "completed"
        and not latest
        and not applied_ids
    )
    committed = _committed_boundary(
        connection,
        session_id,
        revision[0],
        quick_check=quick_check,
    )
    if not committed or quick_check:
        return committed
    state = read_revision_state(
        connection,
        session_id=session_id,
        revision_id=revision[0],
    )

    return _matches_steer_context(state, turn_id, turn[0], applied_ids)


def _matches_steer_context(state, turn_id, status, applied_ids):
    agent_state = state.get("agent", {}).get("state", {})
    if status == "cancelled":
        context = agent_state.get("context", [])
        client_id = turn_id.removeprefix("client:")
        if not any(
            message.get("role") == "user"
            and message.get("metadata", {}).get("qwenpaw_client_message_id")
            == client_id
            and message.get("metadata", {})
            .get("qwenpaw_turn_state", {})
            .get("status")
            == "canceled"
            for message in context
        ):
            return False
        pending_tools = set()
        for message in context:
            for block in message.get("content", []):
                if not isinstance(block, dict):
                    continue
                if block.get("type") == "tool_call":
                    pending_tools.add(block.get("id"))
                elif block.get("type") == "tool_result":
                    pending_tools.discard(block.get("id"))
        if pending_tools:
            return False
    if not applied_ids:
        return True
    marker = agent_state.get("middle_context", {}).get(
        "qwenpaw_steer_boundary",
        {},
    )
    # A compressed-away steer requires recall proof beyond this release.
    # Hide that boundary rather than claiming a complete fork capability.
    context_ids = {
        msg.get("id")
        for msg in agent_state.get("context", [])
        if isinstance(msg, dict) and msg.get("role") == "user"
    }
    return (
        marker.get("turn_id") == turn_id
        and set(marker.get("message_ids", [])) == applied_ids
        and applied_ids.issubset(context_ids)
    )
