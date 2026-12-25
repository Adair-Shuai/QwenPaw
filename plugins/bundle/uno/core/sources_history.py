# -*- coding: utf-8 -*-
"""Use the live catalog's cancellable, lease-aware message projections."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass, field
from itertools import groupby
from operator import itemgetter
from threading import Event
from unicodedata import normalize

from qwenpaw.constant import (
    SCROLL_MEMORY_MESSAGE_TAG,
    SYNTHETIC_USER_MESSAGE_TAGS,
)
from qwenpaw.app.chats.models import ChatSpec
from ..bridge.transcript import projection
from .models import Evidence, topic_match, topic_offset
from .retrieval import (
    Query,
    Window,
    in_window,
    is_task_notice,
    redacted_source,
    safe_text,
)
from .sources_activity import activity_time, display_title, event_time, updated
from .sources_catalog import Catalog

_HITS_PER_TERM = 6
_CONTEXT_LENGTH = 96
# A newer host can export tagged receipts to a b5 workspace.
_INTERNAL_TAGS = SYNTHETIC_USER_MESSAGE_TAGS | {
    SCROLL_MEMORY_MESSAGE_TAG,
    "task_notification",
}


@dataclass
class HistoryResults:
    items: list[Evidence] = field(default_factory=list)
    limited: bool = False
    failed: bool = False
    # One request and one expert only. Repeated indirect answers like "no
    # change" should not occupy a new citation for every matching request.
    contexts: set[str] = field(default_factory=set, repr=False)


def _value_excerpt(text, query, counts, result, stop):
    label = query.target.label
    if (
        label not in text.lower()
        and label not in normalize("NFKC", text).lower()
    ):
        return ""
    excerpt, limited = query.value_excerpt(text, stop=stop)
    result.limited |= limited
    if not excerpt:
        return ""
    counts[label] += 1
    if counts[label] > _HITS_PER_TERM:
        result.limited = True
        return ""
    return excerpt


def _excerpt(
    text: str,
    query: Query,
    counts: dict,
    result: HistoryResults,
    stop: Event,
):
    if query.target:
        return _value_excerpt(text, query, counts, result, stop)
    value = text.lower()
    if not any(term in value for term in counts) or not query.accepts(value):
        if text.isascii():
            return ""
        text = normalize("NFKC", text)
        value = text.lower()
        if not any(term in value for term in counts):
            return ""
    # A long value can lose its assignment prefix when cropped. Filter
    # first, and never report a hit on redacted text.
    text = redacted_source(text)
    value = text.lower()
    if not query.accepts(value):
        return ""
    match = -1
    for term in counts:
        offset = topic_offset(value, term)
        if offset < 0:
            continue
        if match < 0 and counts[term] < _HITS_PER_TERM:
            match = offset
        counts[term] += 1
        result.limited |= counts[term] > _HITS_PER_TERM
    if match < 0:
        return ""
    if query.identifiers:
        # A long comparison can mention another piece of equipment first.
        # Keep the requested ID inside the snippet in that case.
        offsets = (topic_offset(value, term) for term in query.identifiers)
        match = min(i for i in offsets if i >= 0)
    start = max(0, match - 70)
    return ("…" if start else "") + safe_text(text[start:], 239)


def _internal_message(row: sqlite3.Row, text: str) -> bool:
    # TranscriptRecorder persists request.input before the runtime applies
    # _trusted_tag. Recognize the scheduler's envelope even without metadata,
    # before taking a snippet or charging any search term for a match.
    if is_task_notice(text):
        return True
    if row["tag"] in _INTERNAL_TAGS or row["original_tag"] in _INTERNAL_TAGS:
        return True
    if row["role"] != "user":
        return False
    sender = row["sender"]
    return sender in {"visual_history", "system"} or (
        sender == "memory"
        and text.lstrip().startswith("<system-info>")
        and "[context compressed]" in text
    )


def _preview(rows, result: HistoryResults, stop: Event, window: Window):
    """Take the most recent visible message for a dated or live overview."""
    for index, row in enumerate(rows):
        if stop.is_set():
            return
        if window is None and index >= 32:
            result.limited = True
            return
        text = row["body"]
        if (
            not text
            or not row["message_id"]
            or row["superseded_at"] is not None
            or _internal_message(row, text)
        ):
            continue
        stamp = event_time(row["created_at"])
        if not in_window(stamp, window):
            result.limited |= stamp is None
            continue
        excerpt = safe_text(text)
        if excerpt:
            yield row["message_id"], row["role"], excerpt, 0.0, stamp
            return


@dataclass
class _Turn:
    """At most one answer from this turn, visited in reverse ordinal order."""

    reply: sqlite3.Row | None = None
    seen_user: bool = False
    blocked: bool = False
    score: float = 0.0

    def observe(self, row: sqlite3.Row, score: float, title: str):
        if row["role"] == "assistant":
            if self.reply is None and not self.seen_user and row["body"]:
                self.reply = row
                # A direct text hit will already have its own citation.
                self.blocked |= score > 0
            return
        if not self.seen_user and self.reply is not None and score:
            # Do not expand weak partial-word hits into unrelated answers.
            if score >= 0.6 or (
                title and topic_match(row["body"].lower(), title)
            ):
                self.score = score
        self.seen_user = True

    def context(self, *, allow_title: bool):
        reply = self.reply
        if (
            self.blocked
            or reply is None
            or reply["turn_status"] != "completed"
        ):
            return None
        score = self.score
        if not self.seen_user and allow_title:
            score = 1.0
        if not score:
            return None
        excerpt = safe_text(reply["body"], _CONTEXT_LENGTH + 1)
        if not excerpt or "[REDACTED" in excerpt:
            return None
        if len(excerpt) > _CONTEXT_LENGTH:
            excerpt = excerpt[:_CONTEXT_LENGTH] + "…"
        return (
            reply["message_id"],
            "assistant",
            excerpt,
            score * 0.94,
            event_time(reply["created_at"]),
        )


def _visible_hits(
    rows,
    query: Query,
    result: HistoryResults,
    stop: Event,
    window: Window,
    title: str,
):
    """Reserve a budget for each role. Requests cannot exhaust answers."""
    if not query.anchors:
        yield from _preview(rows, result, stop, window)
        return
    primary = "user" if query.requests else "assistant"
    counts = {
        role: dict.fromkeys(query.anchors, 0) for role in ("assistant", "user")
    }
    title = normalize("NFKC", title).lower()
    if len(title) < 2 or not topic_match(query.phrase, title):
        title = ""
    # A mutable chat title cannot establish the topic of an earlier turn.
    latest_title = title == query.phrase and window is None
    for _, group in groupby(rows, itemgetter("turn_id")):
        turn = _Turn()
        for row in group:
            if stop.is_set():
                return
            text = row["body"] or ""
            if (
                not row["message_id"]
                or row["superseded_at"] is not None
                or (query.target is not None and row["role"] != "assistant")
                or _internal_message(row, text)
            ):
                turn.blocked = True
                continue
            # Filter both sides before charging a hit to this role or
            # linking a reply. Requests and answers can straddle midnight.
            stamp = event_time(row["created_at"]) if window else None
            if not in_window(stamp, window):
                result.limited |= stamp is None
                turn.blocked = True
                continue
            role = row["role"]
            excerpt = _excerpt(text, query, counts[role], result, stop)
            score = query.score(excerpt)
            turn.observe(row, score, title)
            if min(counts[primary].values()) > _HITS_PER_TERM:
                return
            if score:
                if role != primary:
                    score *= 0.85
                yield (
                    row["message_id"],
                    role,
                    excerpt,
                    score,
                    stamp if window else event_time(row["created_at"]),
                )
        if not query.requests and not query.target:
            context = turn.context(allow_title=latest_title)
            if context and context[2] not in result.contexts:
                result.contexts.add(context[2])
                yield context
        latest_title = False


def _matches(
    reader,
    chat: ChatSpec,
    query: Query,
    result: HistoryResults,
    stop: Event,
    window: Window,
):
    try:
        with reader.read_projected_messages(chat, stop=stop) as rows:
            if rows is None:
                # Never migrate an external/legacy source on a read.
                if chat.last_finished_at:
                    result.failed = True
                return
            yield from _visible_hits(
                rows,
                query,
                result,
                stop,
                window,
                display_title(chat.name, ""),
            )
    except (sqlite3.Error, RuntimeError, OSError, ValueError):
        result.failed = True


def search_history(
    catalog: Catalog,
    chats: list[ChatSpec],
    query: Query,
    *,
    budget: int,
    stop: Event,
    window: Window = None,
) -> HistoryResults:
    """Search authorized chats or return one latest preview for an overview."""
    result = HistoryResults()
    if not chats:
        return result
    reader = projection(catalog.workspace.transcript_store)
    if reader is None:
        result.failed = True
        return result
    if query.phrase or window is not None:
        chats.sort(key=lambda row: (-query.score(row.name), -updated(row)))
        result.limited = len(chats) > budget
    else:
        # An empty term is a bounded read-only snapshot of the latest
        # visible messages. Unlike get_page it never opens a write store.
        chats = [
            max(
                chats,
                key=lambda row: (
                    row.id in catalog.running,
                    activity_time(catalog, row),
                ),
            ),
        ]
    for chat in chats[:budget]:
        if stop.is_set():
            break
        for identity, role, excerpt, score, stamp in _matches(
            reader,
            chat,
            query,
            result,
            stop,
            window,
        ):
            result.items.append(
                Evidence(
                    kind="message",
                    agent_id=catalog.profile.agent_id,
                    agent_name=catalog.profile.name,
                    title=display_title(chat.name, catalog.profile.name),
                    chat_id=chat.id,
                    message_id=identity,
                    updated_at=stamp,
                    role=role,
                    excerpt=excerpt,
                    score=score,
                ),
            )
    return result
