# -*- coding: utf-8 -*-
"""Join factual task and chat states to previously verified Console owners."""

from __future__ import annotations

import json
import math
import sqlite3
from collections import Counter, defaultdict
from datetime import datetime, timezone
from threading import Event

from qwenpaw.portability.skill_transfer import read_regular_file
from qwenpaw.app.chats.models import ChatSpec, SessionSource
from qwenpaw.app.chats.user_display_text import (
    has_coordination_header,
    visible_user_text,
)
from ..bridge.tasks import task_store
from ..bridge.transcript import projection
from .models import AgentSummary, Evidence, Snapshot
from .retrieval import Query, safe_text
from .sources_catalog import Catalog, ChatKey


def read_tasks() -> list[dict]:
    """Read the atomic snapshot once. Never trigger task-store quarantine."""
    if task_store is None:
        return []
    # list_tasks paginates by reloading the entire JSON file on each page,
    # and the usual store reader can rename corrupt data during recovery.
    path = task_store._TASKS_PATH  # pylint: disable=protected-access
    try:
        info = path.lstat()
        if info.st_nlink != 1:
            raise ValueError("Ambiguous task source")
        rows = json.loads(
            read_regular_file(path, max_bytes=32 << 20, expected=info),
        )
    except FileNotFoundError:
        return []
    if not isinstance(rows, list):
        raise ValueError("Invalid task source")
    candidates = [
        row
        for row in rows
        if isinstance(row, dict) and isinstance(row.get("task_id"), str)
    ]
    counts = Counter(row["task_id"] for row in candidates)
    return [row for row in candidates if counts[row["task_id"]] == 1]


def _timestamp(value: datetime) -> float:
    # Persisted catalog fields use UTC. Do not infer local time for old
    # naive datetimes on machines with different system time zones.
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.timestamp()


def updated(chat: ChatSpec) -> float:
    return max(
        _timestamp(chat.updated_at),
        _timestamp(chat.last_finished_at) if chat.last_finished_at else 0,
    )


def display_title(text: object, fallback: str) -> str:
    if isinstance(text, str):
        original = visible_user_text(text)
        if not has_coordination_header(original):
            return safe_text(original, 120) or fallback
    return fallback


def event_time(value: str | None) -> float | None:
    if not value:
        return None
    try:
        return _timestamp(datetime.fromisoformat(value))
    except (ValueError, TypeError, OverflowError):
        return None


def read_outcomes(catalog: Catalog, chats: list[ChatSpec], stop: Event):
    """Read only status metadata. Never trust failure-like natural text."""
    reader = projection(catalog.workspace.transcript_store)
    outcomes = {}
    failed = False
    for chat in chats:
        if stop.is_set():
            break
        if chat.id in catalog.running:
            continue
        try:
            if reader is None:
                continue
            latest = reader.latest_turn_status(chat)
            if latest is None:
                # Older catalogs may have only the host's success marker.
                # Do not infer completion from a rename or unsampled row.
                if chat.last_finished_at and _timestamp(
                    chat.last_finished_at,
                ) >= _timestamp(chat.updated_at):
                    outcomes[chat.id] = (
                        "completed",
                        _timestamp(chat.last_finished_at),
                        None,
                    )
                continue
            state, finished_at, anchor = latest
            timestamp = event_time(finished_at)
            if state in {"completed", "failed"} and timestamp is None:
                raise ValueError("No reliable completion time")
            # A stale running projection alone cannot establish liveness.
            if state == "running":
                state = "idle"
            outcomes[chat.id] = (state, timestamp, anchor)
        except (OSError, RuntimeError, ValueError, sqlite3.Error):
            outcomes[chat.id] = ("idle", None, None)
            failed = True
    return outcomes, failed


def _timestamp_field(value: object) -> float | None:
    if isinstance(value, (float, int)) and not isinstance(value, bool):
        if 0 < value < 253402300800 and math.isfinite(value):
            return float(value)
    return None


def task_callers(
    catalogs: dict[str, Catalog],
    chats: dict[ChatKey, ChatSpec],
):
    # Task submissions may carry a root session ID from a different agent.
    # Join that root to the actual caller chat before trusting the result.
    callers = defaultdict(set)
    for (agent_id, _), chat in chats.items():
        if catalogs[agent_id].workspace is not None:
            root = chat.root_session_id or chat.session_id
            callers[agent_id, root, chat.user_id, chat.channel].add(
                chat.session_id,
            )
    return callers


def _task_evidence(
    rows: list[dict],
    catalogs: dict[str, Catalog],
    chats: dict[ChatKey, ChatSpec],
    *,
    callers: dict,
    summaries: bool,
):
    for row in rows:
        fields = (
            "task_id",
            "state",
            "caller_agent_id",
            "caller_session_id",
            "caller_user_id",
            "caller_channel",
            "target_agent_id",
            "target_chat_id",
            "target_session_id",
        )
        if any(not isinstance(row.get(k), str) or not row[k] for k in fields):
            continue
        key = (row["target_agent_id"], row["target_chat_id"])
        chat = chats.get(key)
        parent = callers.get(
            (
                row["caller_agent_id"],
                row["caller_session_id"],
                row["caller_user_id"],
                row["caller_channel"],
            ),
        )
        if (
            not parent
            or not chat
            or chat.session_id != row["target_session_id"]
        ):
            continue
        catalog = catalogs[key[0]]
        if (
            catalog.workspace is None
            or task_store is None
            or row["state"] not in task_store.ALL_STATES
        ):
            continue
        if chat.source == SessionSource.subagent:
            if (
                chat.parent_session_id not in parent
                or chat.root_session_id != row["caller_session_id"]
                or (
                    chat.user_id != row["caller_agent_id"]
                    and row["caller_agent_id"] != key[0]
                )
            ):
                continue
        elif chat.user_id != row["caller_user_id"]:
            continue
        when = _timestamp_field(
            (
                row.get("started_at") or row.get("created_at")
                if row["state"] == "running"
                else row.get("finished_at")
            ),
        )
        if when is None:
            continue
        yield Evidence(
            kind="task",
            agent_id=key[0],
            agent_name=catalog.profile.name,
            title=display_title(
                row.get("title"),
                display_title(chat.name, ""),
            ),
            excerpt=safe_text(row.get("result_summary")) if summaries else "",
            updated_at=when,
            chat_id=chat.id,
            task_id=row["task_id"],
            state=row["state"],
        )


def activity_time(catalog: Catalog, chat: ChatSpec) -> float:
    """Use the same durable activity date for ranking and preview selection."""
    outcome = catalog.outcomes.get(chat.id)
    if outcome and chat.id not in catalog.running and outcome[1] is not None:
        return outcome[1]
    return updated(chat)


def _chat_item(catalog: Catalog, chat: ChatSpec) -> Evidence:
    state = "idle"
    anchor = None
    if chat.id in catalog.running:
        state = "running"
    elif chat.id in catalog.outcomes:
        state, _, anchor = catalog.outcomes[chat.id]
    return Evidence(
        kind="chat",
        agent_id=catalog.profile.agent_id,
        agent_name=catalog.profile.name,
        title=display_title(chat.name, ""),
        updated_at=activity_time(catalog, chat),
        chat_id=chat.id,
        message_id=anchor,
        state=state if catalog.workspace else None,
    )


def _begin_summaries(snapshot: Snapshot, catalogs: dict[str, Catalog]):
    summaries = {}
    for agent_id, catalog in catalogs.items():
        status = (
            "idle"
            if catalog.workspace
            else ("failed" if catalog.status.value == "failed" else "starting")
        )
        summaries[agent_id] = AgentSummary(
            agent_id=agent_id,
            name=catalog.profile.name,
            status=status,
        )
        if catalog.workspace is not None:
            snapshot.ready_agent_ids.add(agent_id)
    snapshot.agents = list(summaries.values())
    return summaries


def _add_tasks(
    snapshot: Snapshot,
    catalogs: dict[str, Catalog],
    chats: dict[ChatKey, ChatSpec],
    rows: list[dict],
    query: Query,
    *,
    callers: dict,
    metadata_only: bool,
):
    # Same chat can host repeated independent background tasks. Suppress
    # duplicate chat-level receipts, never collapse two different task IDs.
    task_chats: dict[ChatKey, float] = {}
    active_tasks = set()
    for task in _task_evidence(
        rows,
        catalogs,
        chats,
        callers=callers,
        summaries=not metadata_only and bool(query.phrase),
    ):
        key = (task.agent_id, task.chat_id)
        task_chats[key] = max(task_chats.get(key, 0), task.updated_at or 0)
        if task.state == "running":
            active_tasks.add(key)
        snapshot.activities.append(task)
        if not metadata_only:
            task.score = query.score(f"{task.title} {task.excerpt}")
            if task.score or not query.phrase:
                snapshot.items.append(
                    task
                    if task.title
                    else task.model_copy(
                        update={"title": task.agent_name},
                    ),
                )
    return task_chats, active_tasks


def add_activity(
    snapshot: Snapshot,
    catalogs: dict[str, Catalog],
    chats: dict[ChatKey, ChatSpec],
    rows: list[dict],
    query: Query,
    *,
    callers: dict,
    metadata_only: bool,
    memory_only: bool,
) -> None:
    """Keep source events independent of the presentation limit."""
    summaries = _begin_summaries(snapshot, catalogs)
    if memory_only:
        return
    task_chats, active_tasks = _add_tasks(
        snapshot,
        catalogs,
        chats,
        rows,
        query,
        callers=callers,
        metadata_only=metadata_only,
    )
    for key, chat in chats.items():
        agent_id = key[0]
        catalog = catalogs[agent_id]
        summary = summaries[agent_id]
        summary.chat_count += 1
        summary.updated_at = max(summary.updated_at or 0, updated(chat))
        if chat.id in catalog.running or key in active_tasks:
            summary.running_count += 1
            summary.status = "running"
        if catalog.workspace and chat.source != SessionSource.subagent:
            snapshot.chat_scope[
                (agent_id, chat.session_id, chat.user_id, chat.channel)
            ] = chat.id
        if (
            metadata_only
            and not chat.last_finished_at
            and chat.id not in catalog.running
            and chat.id not in catalog.outcomes
        ):
            continue
        item = _chat_item(catalog, chat)
        if key in active_tasks or (
            key in task_chats and task_chats[key] >= (item.updated_at or 0) - 1
        ):
            continue
        if item.state in {"running", "completed", "failed"}:
            snapshot.activities.append(item.model_copy())
        if not metadata_only:
            item.score = query.score(item.title)
            if item.score or not query.phrase:
                item.title = item.title or item.agent_name
                snapshot.items.append(item)
