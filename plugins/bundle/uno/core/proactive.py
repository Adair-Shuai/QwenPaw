# -*- coding: utf-8 -*-
"""Derive Uno's attention list from current, authorized host state.

Badges and explicit visits use the same policy. No notification is added to
the shared inbox and no source task or approval is consumed by a read.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import math
import re
import time
from functools import partial
from typing import TYPE_CHECKING, Literal

from .models import (
    Attention,
    Evidence,
    Preferences,
    Snapshot,
    topic_key,
    topic_match,
)
from .state import UnoState

if TYPE_CHECKING:
    from qwenpaw.app.approvals import PendingApproval

_Kind = Literal["approval", "failed", "timed_out", "completed", "update"]
_Topics = list[tuple[str, str, float]]
_PRIORITY = {
    "approval": 0,
    "failed": 1,
    "timed_out": 1,
    "update": 2,
    "completed": 3,
}
_FAILURE_WINDOW = 72 * 3600
_UPDATE_WINDOW = 72 * 3600
_COMPLETION_WINDOW = 24 * 3600
_OFFLOAD_THRESHOLD = 512


def is_quiet(
    preferences: Preferences,
    now: float | None = None,
) -> bool:
    """Server-local quiet interval, start inclusive and end exclusive."""
    start, end = preferences.quiet_start, preferences.quiet_end
    if start is None or end is None:
        return False
    hour = time.localtime(now).tm_hour
    if start < end:
        return start <= hour < end
    return hour >= start or hour < end


def _notice(
    scope: str,
    kind: _Kind,
    evidence: Evidence,
    issued: float,
    *,
    topic: str | None = None,
) -> Attention:
    # Stable across refreshes, renames and restarts. A different owner,
    # object, or outcome can never inherit an unrelated dismissal.
    identity = json.dumps(
        (
            scope,
            # A watched completion and a generic completion represent one
            # outcome, even if several topics match or are later reordered.
            "completed" if kind == "update" else kind,
            evidence.kind,
            evidence.agent_id,
            evidence.chat_id,
            evidence.task_id,
            evidence.approval_id,
            # A chat can fail again. Metadata-only polls and full visits
            # share the terminal timestamp, but may expose different previews.
            (
                issued
                if evidence.kind == "chat" or evidence.state == "completed"
                else None
            ),
        ),
        separators=(",", ":"),
    ).encode("ascii")
    return Attention(
        id=hashlib.sha256(identity).hexdigest(),
        kind=kind,
        topic=topic,
        evidence=evidence,
        created_at=issued,
    )


def _latest_activities(
    snapshot: Snapshot,
    names: dict[str, str],
    now: float,
    *,
    watch: bool,
) -> list[Evidence]:
    # Only structured states from the task store and the current transcript
    # turn are eligible. Do not infer a failure from titles or previews.
    wanted = {
        (item.agent_id, item.chat_id)
        for item in snapshot.activities
        if item.state == "failed" and item.kind == "chat"
    }
    watched: set[tuple[str, str]] = set()
    if watch:
        # Child task transcripts are represented by their task receipt.
        # Only directly owned Console conversations qualify independently.
        watched.update(
            (agent, chat_id)
            for (
                agent,
                session,
                user,
                channel,
            ), chat_id in snapshot.chat_scope.items()
            if session and user and channel == "console"
        )
        wanted.update(watched)
    latest: dict[tuple[str, str, str | None], Evidence] = {}
    task_times: dict[tuple[str, str], float] = {}
    for item in snapshot.activities:
        if item.kind != "task" and (
            not wanted
            or item.kind != "chat"
            or (item.agent_id, item.chat_id) not in wanted
        ):
            continue
        if item.agent_id not in names:
            continue
        stamp = item.updated_at or 0
        if not item.chat_id or not 0 < stamp <= now:
            continue
        chat = item.agent_id, item.chat_id
        if item.kind == "task":
            if not item.task_id:
                continue
            task_times[chat] = max(task_times.get(chat, 0), stamp)
        elif item.task_id:
            continue
        key = (item.agent_id, item.chat_id, item.task_id)
        prior = latest.get(key)
        if prior is None or stamp > (prior.updated_at or 0):
            latest[key] = item
    # Prefer the precise task receipt when its transcript also reports
    # failure. Independent task IDs in the same chat remain independent.
    return [
        item
        for (agent, chat_id, task), item in latest.items()
        if task
        or (
            (
                item.state == "failed"
                or item.state == "completed"
                and (agent, chat_id) in watched
            )
            and task_times.get((agent, chat_id), -math.inf)
            < (item.updated_at or 0) - 1
        )
    ]


def _completion(
    scope: str,
    item: Evidence,
    topics: _Topics,
    *,
    now: float,
    generic: bool,
) -> Attention | None:
    issued = item.updated_at or 0
    if topics and now - issued < _UPDATE_WINDOW:
        title = topic_key(item.title)
        for key, label, since in topics:
            if issued > since and topic_match(title, key):
                metadata = item.model_copy(
                    update={"excerpt": "", "role": None},
                )
                return _notice(scope, "update", metadata, issued, topic=label)
    if generic and item.kind == "task" and now - issued < _COMPLETION_WINDOW:
        return _notice(scope, "completed", item, issued)
    return None


def _work_notices(
    scope: str,
    snapshot: Snapshot,
    names: dict[str, str],
    preferences: Preferences,
    *,
    now: float,
    topics: _Topics,
) -> dict[str, Attention]:
    notices: dict[str, Attention] = {}
    for item in _latest_activities(snapshot, names, now, watch=bool(topics)):
        issued = item.updated_at or 0
        if item.state == "completed":
            notice = _completion(
                scope,
                item,
                topics,
                now=now,
                generic=preferences.completion_alerts,
            )
            if notice is None:
                continue
        elif item.state in ("failed", "timed_out"):
            if now - issued >= _FAILURE_WINDOW:
                continue
            kind: _Kind = "failed" if item.state == "failed" else "timed_out"
            notice = _notice(scope, kind, item, issued)
        else:
            continue
        notices[notice.id] = notice
    return notices


def _approval_notice(
    scope: str,
    pending: PendingApproval,
    names: dict[str, str],
    snapshot: Snapshot,
    now: float,
    *,
    requesters: set[str],
) -> Attention | None:
    owner = pending.owner_agent_id
    if (
        owner not in names
        or pending.agent_id not in requesters
        or pending.channel != "console"
        or not pending.root_session_id
        or not pending.user_id
    ):
        return None
    if not pending.request_id or pending.status != "pending":
        return None
    if (
        pending.future.done()
        or not math.isfinite(pending.timeout_seconds)
        or not 0 < pending.created_at <= now
        or now >= pending.created_at + pending.timeout_seconds
    ):
        return None
    # Child approvals route to the verified root conversation. Guessing
    # from the child session alone can pick another account's chat.
    chat_id = snapshot.chat_scope.get(
        (owner, pending.root_session_id, pending.user_id, pending.channel),
    )
    if not chat_id:
        return None
    # Never surface tool parameters, approval reasoning or finding details.
    name = pending.tool_name
    item = Evidence(
        kind="approval",
        agent_id=owner,
        agent_name=names[owner],
        chat_id=chat_id,
        approval_id=pending.request_id,
        title=name if re.fullmatch(r"[\w.:-]{1,96}", name) else "Approval",
        state="pending",
        updated_at=pending.created_at,
        expires_at=pending.created_at + pending.timeout_seconds,
    )
    return _notice(scope, "approval", item, pending.created_at)


def _prioritize(items: list[Attention]) -> list[Attention]:
    """Keep urgency first, then one recent update from every watched topic."""
    topics: set[str] = set()
    first = []
    other = []
    for item in sorted(
        items,
        key=lambda n: (_PRIORITY[n.kind], -n.created_at, n.id),
    ):
        if item.kind == "update" and item.topic:
            if item.topic not in topics:
                topics.add(item.topic)
                first.append(item)
            else:
                other.append(item)
        elif item.kind == "completed":
            other.append(item)
        else:
            first.append(item)
    return first + other


class ProactiveEngine:
    """Rebuild reminders on each poll so deleted sources disappear at once."""

    def __init__(self, state: UnoState):
        self.state = state

    async def _topics(self, scope: str, preferences: Preferences) -> _Topics:
        if not preferences.watch_topics:
            return []
        starts = await self.state.watch_since(scope)
        labels = {topic_key(t): t for t in preferences.watch_topics}
        return [
            (key, labels[key], starts[key])
            for key in sorted(labels, key=lambda value: (-len(value), value))
            if key in starts
        ]

    async def attention(
        self,
        scope: str,
        snapshot: Snapshot,
        preferences: Preferences,
        *,
        now: float | None = None,
        explicit_review: bool = False,
        watched_only: bool = False,
    ) -> list[Attention]:
        if not preferences.proactive:
            return []
        timestamp = time.time() if now is None else now
        excluded = set(preferences.excluded_agent_ids)
        names = {
            agent.agent_id: agent.name
            for agent in snapshot.agents
            if agent.agent_id in snapshot.ready_agent_ids
            and agent.agent_id not in excluded
        }
        if not names:
            return []
        collect = partial(
            _work_notices,
            scope,
            snapshot,
            names,
            preferences,
            now=timestamp,
            topics=await self._topics(scope, preferences),
        )
        # Large task backlogs must not stall active chat streams. Approval
        # futures remain on their owning event loop.
        if len(snapshot.activities) > _OFFLOAD_THRESHOLD:
            unique = await asyncio.to_thread(collect)
        else:
            unique = collect()
        if watched_only:
            unique = {k: n for k, n in unique.items() if n.kind == "update"}
        requests: list[PendingApproval] = []
        # A selected owner may have asked a second expert to do the work.
        # Extra requester permissions never grant access to that expert's
        # own conversations, activity, display name or other approvals.
        requesters = (set(names) | snapshot.approval_requester_ids) - excluded
        if snapshot.chat_scope and not watched_only:
            from qwenpaw.app.approvals import get_approval_service

            service = get_approval_service()
            for agent_id in requesters:
                requests.extend(
                    await service.get_all_pending_by_agent(agent_id),
                )
        if not unique and not requests:
            return []
        # Acknowledging a reminder must never hide a pending decision or
        # unresolved work from the owner when they explicitly ask for it.
        suppressed = (
            set()
            if explicit_review
            else await self.state.suppressed(scope, now=timestamp)
        )
        # Approval futures can complete while reading feedback from disk.
        # Recheck the live objects after the last await, just before exposure.
        checked_at = time.time() if now is None else timestamp
        for request in requests:
            notice = _approval_notice(
                scope,
                request,
                names,
                snapshot,
                checked_at,
                requesters=requesters,
            )
            if notice is not None:
                unique[notice.id] = notice
        return _prioritize(
            [item for key, item in unique.items() if key not in suppressed],
        )
