# -*- coding: utf-8 -*-
"""Owner-scoped, request-local evidence for Uno. No cross-agent body cache."""

from __future__ import annotations

import asyncio
from collections import Counter, defaultdict
from dataclasses import replace
from functools import partial
from pathlib import Path
from threading import Event
from typing import NamedTuple

from qwenpaw.app.agent_startup import AgentStartupStatus
from .comparison import research_sources
from .models import Issue, NoteRevision, Snapshot
from .retrieval import Query, Window, in_window, plan_query, ranked
from .retrieval_memory import MemoryAccess, PendingNotes, search_memory
from .sources_activity import (
    add_activity,
    read_outcomes,
    read_tasks,
    task_callers,
    updated,
)
from .sources_catalog import (
    Catalog,
    Profile,
    current,
    fetch_catalog,
    load_config,
    local_memory_sessions,
    memory_delegates,
    memory_sessions,
    parent_references,
    visible_chats,
)
from .sources_history import search_history

_CONCURRENCY = 6
_DIRECTORY_TIMEOUT = 2.5
_CONTENT_TIMEOUT = 4.0
_PREVIEW_TIMEOUT = 0.5
_CHAT_BUDGET = 320


class _Reference(NamedTuple):
    path: Path
    nested: tuple[Path, ...]


def _profiles() -> dict[str, _Reference]:
    config = load_config()
    paths = Counter(
        Path(profile.workspace_dir).expanduser()
        for profile in config.agents.profiles.values()
        if profile.workspace_dir
    )
    nested = defaultdict(list)
    # Every other configured workspace is a boundary, including disabled
    # or excluded agents and roots with a missing agent.json.
    for path in paths:
        for parent in path.parents:
            if parent in paths:
                nested[parent].append(path)
    references = {
        path: _Reference(path, tuple(sorted(nested[path])))
        for path in paths
        if paths[path] == 1
    }
    return {
        key: references[Path(profile.workspace_dir).expanduser()]
        for key, profile in config.agents.profiles.items()
        if profile.enabled
        and profile.workspace_dir
        and Path(profile.workspace_dir).expanduser() in references
        and key == getattr(profile, "id", key)
    }


async def _references(snapshot: Snapshot) -> dict[str, _Reference]:
    try:
        async with asyncio.timeout(_DIRECTORY_TIMEOUT):
            return await asyncio.to_thread(_profiles)
    except (OSError, ValueError, RuntimeError, TimeoutError):
        snapshot.issues.append(Issue(code="AGENT_UNAVAILABLE"))
        return {}


async def _fanout(
    mapping: dict,
    action,
    snapshot: Snapshot,
    *,
    timeout: float,
) -> dict:
    """Bound outstanding work. Hung reads cannot stall every other expert."""
    gate = asyncio.Semaphore(_CONCURRENCY)
    deadline = asyncio.get_running_loop().time() + timeout

    async def run(key, value):
        try:
            async with asyncio.timeout_at(deadline), gate:
                return await action(key, value)
        except TimeoutError:
            snapshot.issues.append(Issue(agent_id=key, code="SOURCE_TIMEOUT"))
        except Exception:
            # Treat plugin, migration, validation and I/O errors as scoped
            # failures. Never forward exception strings or local paths.
            snapshot.issues.append(
                Issue(agent_id=key, code="AGENT_UNAVAILABLE"),
            )
        return None

    results = await asyncio.gather(*(run(k, v) for k, v in mapping.items()))
    return {
        key: value for key, value in zip(mapping, results) if value is not None
    }


async def _catalogs(
    manager,
    selected,
    excluded,
    snapshot,
    *,
    profiles_only=False,
    access_only=False,
):
    profiles = await _references(snapshot)

    async def read(key, reference):
        return await fetch_catalog(
            manager,
            key,
            reference.path,
            nested=reference.nested,
            profiles_only=profiles_only,
            access_only=access_only,
        )

    return await _fanout(
        {
            key: path
            for key, path in profiles.items()
            if key not in excluded and (selected is None or key in selected)
        },
        read,
        snapshot,
        timeout=_DIRECTORY_TIMEOUT,
    )


async def _recheck(
    manager,
    catalogs,
    snapshot,
    *,
    profiles_only=False,
    chat_revisions=None,
    memory_revisions=None,
):
    if not catalogs:
        return {}
    profiles = await _references(snapshot)

    async def verify(key, catalog):
        if profiles.get(key) != _Reference(
            catalog.profile.path,
            catalog.profile.nested,
        ):
            return None
        if not await current(
            manager,
            catalog,
            profiles_only=profiles_only,
            expected_chat=chat_revisions.get(key) if chat_revisions else None,
            expected_notes=memory_revisions.get(key)
            if memory_revisions
            else None,
        ):
            raise RuntimeError("The source changed during collection")
        return catalog

    return await _fanout(
        catalogs,
        verify,
        snapshot,
        timeout=_DIRECTORY_TIMEOUT,
    )


async def profile_directory(
    manager,
    excluded: frozenset[str] = frozenset(),
    *,
    chat_revisions: dict[str, bytes] | None = None,
    memory_revisions: dict[str, dict[str, NoteRevision]] | None = None,
) -> dict[str, Profile]:
    """Eligible origins and memory roots. Never load transcript bodies."""
    snapshot = Snapshot()
    catalogs = await _catalogs(
        manager,
        None,
        excluded,
        snapshot,
        profiles_only=True,
    )
    catalogs = await _recheck(
        manager,
        catalogs,
        snapshot,
        profiles_only=True,
        chat_revisions=chat_revisions,
        memory_revisions=memory_revisions,
    )
    return {key: value.profile for key, value in catalogs.items()}


async def directory(manager) -> dict[str, str]:
    """Offer eligible names for settings without loading conversations."""
    profiles = await profile_directory(manager)
    return {key: value.name for key, value in profiles.items()}


async def _parents(manager, catalogs, owner, rows, blocked, *, required=None):
    """Only resolve the ancestry of selected experts' delegated sessions."""
    parents = {}
    visited = set()
    attempted = set(blocked)
    needed = parent_references(catalogs, owner, rows=rows, required=required)
    try:
        async with asyncio.timeout(_DIRECTORY_TIMEOUT):
            for _ in range(12):
                pending = needed - visited
                if not pending:
                    break
                visited.update(pending)
                missing = {agent for agent, _ in pending} - attempted
                if missing:
                    attempted.update(missing)
                    extra = await _catalogs(
                        manager,
                        missing,
                        blocked,
                        Snapshot(),
                        access_only=True,
                    )
                    parents.update(extra)
                needed = parent_references(
                    {**catalogs, **parents}
                    if required is not None
                    else parents,
                    owner,
                    required=pending,
                )
    except TimeoutError:
        # Unverified descendants will not enter the authorized chat graph.
        pass
    return parents


async def _task_rows(snapshot: Snapshot) -> list[dict]:
    try:
        async with asyncio.timeout(_DIRECTORY_TIMEOUT):
            return await asyncio.to_thread(read_tasks)
    except (OSError, ValueError, TimeoutError):
        snapshot.issues.append(Issue(code="TASKS_UNAVAILABLE"))
        return []


def _budgets(counts: dict[str, int]) -> dict[str, int]:
    """Give unused capacity to busy experts without starving small ones."""
    budgets = {}
    remaining = _CHAT_BUDGET
    for index, key in enumerate(sorted(counts, key=counts.__getitem__)):
        share = max(1, remaining // (len(counts) - index))
        take = min(counts[key], share, remaining)
        budgets[key] = take
        remaining -= take
    return budgets


async def _read_content(
    catalogs: dict[str, Catalog],
    parents: dict[str, Catalog],
    owner: str,
    query: Query,
    snapshot: Snapshot,
    *,
    include_memory: bool,
    memory_only: bool,
    metadata_only: bool,
    window: Window,
    deferred: dict[str, PendingNotes] | None = None,
):
    """Each worker reads only its permitted projection. Cancel at source."""
    grouped = defaultdict(list)
    pending: dict[str, PendingNotes] = {}
    permitted = visible_chats({**parents, **catalogs}, owner)
    for (agent_id, _), chat in permitted.items():
        if agent_id in catalogs:
            grouped[agent_id].append(chat)
    ready = {key: c for key, c in catalogs.items() if c.workspace is not None}
    budgets = _budgets({key: len(grouped[key]) for key in ready})

    async def read(agent_id, catalog):
        stop = Event()
        budget = budgets[agent_id]
        profile = catalog.profile
        matches = []
        try:
            failed = False
            # Keyword results cite message dates. Only overview and status
            # requests consume the latest turn of every authorized chat.
            if not memory_only and (metadata_only or not query.phrase):
                chats = sorted(grouped[agent_id], key=updated, reverse=True)
                outcomes, failed = await asyncio.to_thread(
                    read_outcomes,
                    catalog,
                    chats[:budget],
                    stop,
                )
                catalog.outcomes = outcomes
                snapshot.limited |= len(chats) > budget
            if not (metadata_only or memory_only):
                # A slow latest message must not delay a factual overview.
                # Keep the checked turn receipts even if the preview times out.
                preview = None if query.phrase or window else _PREVIEW_TIMEOUT
                async with asyncio.timeout(preview):
                    history = await asyncio.to_thread(
                        search_history,
                        catalog,
                        grouped[agent_id],
                        query,
                        budget=budget,
                        stop=stop,
                        window=window,
                    )
                failed |= history.failed
                snapshot.limited |= history.limited
                matches.extend(history.items)
            if failed:
                snapshot.issues.append(
                    Issue(agent_id=agent_id, code="HISTORY_UNAVAILABLE"),
                )
            if (
                include_memory
                and not metadata_only
                and (query.phrase or memory_only)
            ):
                # A worker may finish after timeout. Publish its private
                # ownership index only if the whole read completed in time.
                local = (
                    replace(catalog)
                    if memory_only and deferred is None
                    else None
                )
                access = MemoryAccess(
                    session_dir=profile.session_dir,
                    nested=profile.nested,
                    pending=deferred[agent_id]
                    if deferred is not None
                    else None,
                )
                access.resolve = (
                    partial(
                        local_memory_sessions,
                        local,
                        owner,
                        access.delegated,
                    )
                    if local is not None
                    else partial(memory_sessions, catalog, grouped[agent_id])
                )
                memory = await asyncio.to_thread(
                    search_memory,
                    profile.path,
                    profile.roots,
                    query,
                    owner=owner,
                    agent_id=agent_id,
                    agent_name=profile.name,
                    stop=stop,
                    window=window,
                    access=access,
                )
                if local is not None:
                    catalog.revision, catalog.chats = (
                        local.revision,
                        local.chats,
                    )
                if memory.pending:
                    pending[agent_id] = memory.pending
                if memory.revisions:
                    snapshot.memory_revisions.setdefault(agent_id, {}).update(
                        memory.revisions,
                    )
                if memory.failed:
                    snapshot.issues.append(
                        Issue(agent_id=agent_id, code="MEMORY_UNAVAILABLE"),
                    )
                snapshot.limited |= memory.limited
                matches.extend(memory.items)
            return matches
        finally:
            stop.set()

    results = await _fanout(ready, read, snapshot, timeout=_CONTENT_TIMEOUT)
    return results, pending


async def _session_notes(
    manager,
    catalogs,
    pending,
    snapshot,
    owner,
    query,
    window,
    excluded,
):
    """Load only required ownership records, never chat bodies or trackers."""
    scoped = await _catalogs(
        manager,
        set(pending),
        excluded,
        snapshot,
        access_only=True,
    )
    scoped = {
        key: current_catalog
        for key, current_catalog in scoped.items()
        if current_catalog.profile == catalogs[key].profile
        and current_catalog.workspace is catalogs[key].workspace
        and current_catalog.revision == catalogs[key].revision
    }
    required = set()
    for key, catalog in scoped.items():
        references = {note.session_id for note in pending[key].values()}
        required.update(memory_delegates(catalog, references))
    parents = await _parents(
        manager,
        scoped,
        owner,
        [],
        excluded.union(scoped),
        required=required,
    )
    results, _ = await _read_content(
        scoped,
        parents,
        owner,
        query,
        snapshot,
        include_memory=True,
        memory_only=True,
        metadata_only=False,
        window=window,
        deferred=pending,
    )
    return {**parents, **scoped}, results


def _merge_content(snapshot: Snapshot, catalogs, chats, results, *, overview):
    previews = {}
    replies = set()
    for agent_id, items in results.items():
        if agent_id not in catalogs:
            continue
        for item in items:
            key = (agent_id, item.chat_id)
            if item.chat_id and key not in chats:
                continue
            if item.kind == "memory" and item.chat_id:
                # Internal only. The user navigates to the note's own line.
                item.chat_id = None
            if overview:
                previews[key] = item
            else:
                if item.role == "assistant":
                    replies.add(key)
                snapshot.items.append(item)
    if replies:
        # The message already carries its chat's title and jumps to an
        # exact answer. Do not spend a second result slot on the same title.
        snapshot.items = [
            item
            for item in snapshot.items
            if item.kind != "chat"
            or (item.agent_id, item.chat_id) not in replies
        ]
    if previews:
        for item in snapshot.items:
            preview = previews.get((item.agent_id, item.chat_id))
            if item.kind == "chat" and preview:
                item.excerpt = preview.excerpt
                item.message_id = preview.message_id
                item.role = preview.role


def _historical_items(snapshot: Snapshot, window: Window) -> None:
    """Prefer dated messages to mutable chat titles and today's preview."""
    if window is None:
        return
    snapshot.limited |= bool(snapshot.issues)
    snapshot.activities = [
        item
        for item in snapshot.activities
        if in_window(item.updated_at, window)
    ]
    anchored = {
        (item.agent_id, item.chat_id)
        for item in snapshot.items
        if item.kind == "message"
    }
    snapshot.items = [
        item
        for item in snapshot.items
        if in_window(item.updated_at, window)
        and (
            item.kind != "chat"
            or (
                item.state in {"completed", "failed"}
                and (item.agent_id, item.chat_id) not in anchored
            )
        )
    ]


def _rank_snapshot(
    snapshot: Snapshot,
    plan: Query,
    limit: int,
    memory_only: bool,
    research: bool = False,
):
    if plan.target:
        # Titles, tasks and user requests cannot establish a measurement.
        snapshot.items = [
            item
            for item in snapshot.items
            if item.kind in {"message", "memory"} and plan.score(item.excerpt)
        ]
    cap = max(1, min(limit, 200))
    snapshot.limited |= len(snapshot.items) > cap
    if research:
        snapshot.items = research_sources(snapshot.items, cap)
        return
    snapshot.items = ranked(
        snapshot.items,
        cap,
        search=bool(plan.phrase) or memory_only,
    )


async def collect(
    manager,
    *,
    owner: str,
    query: str = "",
    agent_ids: list[str] | None = None,
    include_memory: bool = True,
    limit: int = 20,
    excluded_agent_ids: frozenset[str] = frozenset(),
    metadata_only: bool = False,
    memory_only: bool = False,
    include_approvals: bool = False,
    window: Window = None,
    literal: bool = False,
    numeric: bool = False,
    research: bool = False,
    initial_profiles: dict[str, Profile] | None = None,
) -> Snapshot:
    """Collect Console evidence for a server-verified local account."""
    if not owner or not owner.strip():
        raise ValueError("Missing Uno owner")
    selected = set(agent_ids) if agent_ids is not None else None
    snapshot = Snapshot()
    catalogs = await _catalogs(
        manager,
        selected,
        excluded_agent_ids,
        snapshot,
        profiles_only=memory_only,
    )
    if (
        initial_profiles is not None
        and selected is None
        and not snapshot.issues
    ):
        initial_profiles.update({k: c.profile for k, c in catalogs.items()})
    rows = []
    parents = {}
    requesters = {}
    if not memory_only and any(c.workspace for c in catalogs.values()):
        rows = await _task_rows(snapshot)
        if selected is not None:
            blocked = excluded_agent_ids.union(selected)
            parents = await _parents(manager, catalogs, owner, rows, blocked)
            if include_approvals:
                requesters = await _catalogs(
                    manager,
                    None,
                    blocked,
                    Snapshot(),
                    profiles_only=True,
                    access_only=True,
                )
    plan = plan_query(query, literal=literal, numeric=numeric)
    results = {}
    if include_memory or not memory_only:
        results, pending = await _read_content(
            catalogs,
            parents,
            owner,
            plan,
            snapshot,
            include_memory=include_memory,
            memory_only=memory_only,
            metadata_only=metadata_only,
            window=window,
        )
        if pending:
            parents, session_notes = await _session_notes(
                manager,
                catalogs,
                pending,
                snapshot,
                owner,
                plan,
                window,
                excluded_agent_ids,
            )
            for key, notes in session_notes.items():
                results[key].extend(notes)
    # Authorization is checked again after all asynchronous reads. Rebuild
    # child ownership too: a parent can disappear while its target is read.
    catalogs, parents, requesters = await asyncio.gather(
        _recheck(
            manager,
            catalogs,
            snapshot,
            profiles_only=memory_only,
            memory_revisions=snapshot.memory_revisions,
        ),
        _recheck(manager, parents, Snapshot()),
        _recheck(manager, requesters, Snapshot(), profiles_only=True),
    )
    if any(c.workspace for c in catalogs.values()):
        snapshot.approval_requester_ids.update(requesters)
    # A pure note lookup starts with profile-only catalogs. For a referenced
    # session, prefer the verified full catalog loaded on demand.
    authority = {**catalogs, **parents}
    snapshot.memory_revisions = {
        key: records
        for key, records in snapshot.memory_revisions.items()
        if key in catalogs
    }
    snapshot.chat_revisions = {
        key: catalog.revision
        for key, catalog in authority.items()
        if catalog.revision
    }
    verified = visible_chats(authority, owner)
    chats = {key: chat for key, chat in verified.items() if key[0] in catalogs}
    for key, catalog in catalogs.items():
        if catalog.status == AgentStartupStatus.FAILED:
            snapshot.issues.append(Issue(agent_id=key, code="AGENT_FAILED"))
        elif catalog.workspace is None:
            snapshot.issues.append(Issue(agent_id=key, code="AGENT_STARTING"))
    add_activity(
        snapshot,
        catalogs,
        chats,
        rows,
        plan,
        callers=task_callers(authority, verified),
        metadata_only=metadata_only,
        memory_only=memory_only,
    )
    _merge_content(
        snapshot,
        catalogs,
        chats,
        results,
        overview=not plan.phrase and not memory_only and window is None,
    )
    _historical_items(snapshot, window)
    _rank_snapshot(snapshot, plan, limit, memory_only, research)
    return snapshot
