# -*- coding: utf-8 -*-
"""Read a Console-only ownership graph without activating any workspaces."""

from __future__ import annotations

import asyncio
import hashlib
import json
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import BaseModel, Field

from qwenpaw.config.config import AgentProfileRef, AgentsConfig
from qwenpaw.config.utils import get_config_path
from qwenpaw.portability.skill_transfer import read_regular_file
from qwenpaw.app.agent_startup import AgentStartupStatus
from qwenpaw.app.chats.models import (
    SUBAGENT_CHAT_GROUP_ID,
    ChatSpec,
    ChatsFile,
    SessionSource,
)
from qwenpaw.app.chats.resolver import is_app_owned_chat
from .models import NoteRevision
from .retrieval import safe_text
from .retrieval_memory import SessionBinding, verify_notes


class _Profiles(BaseModel):
    profiles: dict[str, AgentProfileRef] = Field(
        default_factory=lambda: AgentsConfig().profiles,
    )


class _Root(BaseModel):
    agents: _Profiles = Field(default_factory=_Profiles)


def load_config() -> _Root:
    """Read only profile references. Host loading may migrate or repair."""
    return _Root.model_validate_json(
        _read_bytes(get_config_path(), 16 << 20),
        strict=True,
    )


@dataclass(frozen=True)
class Profile:
    agent_id: str
    name: str
    path: Path
    roots: tuple[str, ...]
    session_dir: str = "mem_session"
    nested: tuple[Path, ...] = ()


@dataclass
class Catalog:
    profile: Profile
    status: AgentStartupStatus
    workspace: Any = None
    chats: list[ChatSpec] = field(default_factory=list)
    running: set[str] = field(default_factory=set)
    revision: bytes = b""
    outcomes: dict[str, tuple[str, float | None, str | None]] = field(
        default_factory=dict,
    )


def _profile(
    agent_id: str,
    path: Path,
    nested: tuple[Path, ...] = (),
) -> Profile | None:
    # load_agent_config can create missing profiles or write migrations.
    # Read only the fields we need and fail closed on ambiguous ownership.
    raw = json.loads(_read_bytes(path / "agent.json", 8 << 20))
    if (
        not isinstance(raw, dict)
        or raw.get("id") != agent_id
        or not isinstance(raw.get("name"), str)
    ):
        return None
    if (
        str(raw.get("template_id") or "").startswith("pawapp:")
        or raw.get("managed_by_app")
        or raw.get("available_in_chat", True) is not True
        or raw.get("enabled", True) is not True
    ):
        return None
    name = safe_text(raw.get("name"), 80) or agent_id
    running = raw.get("running") or {}
    memory = running.get("reme_light_memory_config") or {}
    roots = ()
    if (
        str(running.get("memory_manager_backend", "remelight")).strip().lower()
        == "remelight"
        and memory.get("memory_search_enabled", True) is True
    ):
        roots = (
            memory.get("daily_dir", "memory"),
            memory.get("digest_dir", "digest"),
        )
        if not all(isinstance(root, str) for root in roots):
            raise ValueError("Invalid memory directories")
    session_dir = (
        memory.get("session_dir", "mem_session") if roots else "mem_session"
    )
    if not isinstance(session_dir, str):
        raise ValueError("Invalid memory session directory")
    return Profile(agent_id, name, path, roots, session_dir, nested)


def _reme_id(session_id: str) -> str:
    return (
        "qpsid_sha256_"
        + hashlib.sha256(session_id.encode("utf-8")).hexdigest()
    )


def memory_delegates(catalog: Catalog, references: set[str]):
    """Only load another expert for a referenced delegated conversation."""
    return {
        (catalog.profile.agent_id, chat.session_id)
        for chat in catalog.chats
        if chat.source == SessionSource.subagent
        and _reme_id(chat.session_id) in references
    }


def memory_sessions(
    catalog: Catalog,
    visible: list[ChatSpec],
) -> dict[str, SessionBinding]:
    """Bind ReMe's exact UTF-8 session IDs to unique visible chat records.

    The host's _to_reme_session_id hashes only the raw session ID. Even a
    hidden or archived row with that ID makes the note ownership ambiguous.
    """
    sessions = Counter(row.session_id for row in catalog.chats)
    return {
        _reme_id(chat.session_id): SessionBinding(chat.id, chat.created_at)
        for chat in visible
        if sessions[chat.session_id] == 1
        and "created_at" in chat.model_fields_set
    }


def local_memory_sessions(
    catalog: Catalog,
    owner: str,
    deferred: set[str],
) -> dict[str, SessionBinding]:
    """Resolve notes against a local ownership index in the reading worker."""
    catalog.revision, catalog.chats = _snapshot(
        catalog.profile.path / "chats.json",
        parse=True,
    )
    visible = visible_chats({catalog.profile.agent_id: catalog}, owner)
    permitted = memory_sessions(catalog, list(visible.values()))
    deferred.update(
        _reme_id(chat.session_id)
        for chat in catalog.chats
        if chat.source == SessionSource.subagent
    )
    deferred.difference_update(permitted)
    return permitted


def _read_bytes(path: Path, limit: int) -> bytes:
    info = path.lstat()
    if info.st_nlink != 1:
        raise ValueError("Ambiguous ownership")
    return read_regular_file(
        path,
        root=path.parent,
        expected=info,
        max_bytes=limit,
    )


def _snapshot(path: Path, *, parse: bool) -> tuple[bytes, list[ChatSpec]]:
    """Hash exactly the bytes parsed, even after a same-mtime rewrite."""
    try:
        raw = _read_bytes(path, 32 << 20)
    except FileNotFoundError:
        return b"", []
    chats = ChatsFile.model_validate_json(raw).chats if parse else []
    return hashlib.sha256(raw).digest(), chats


def _workspace(manager, profile: Profile):
    agent_id = profile.agent_id
    manager.assert_agent_available(agent_id)
    status = manager.get_agent_startup_status(agent_id)
    if status != AgentStartupStatus.RUNNING:
        return status, None
    workspace = manager.get_loaded_agent(agent_id)
    if (
        workspace is None
        or workspace.agent_id != agent_id
        or Path(workspace.workspace_dir).expanduser() != profile.path
        or manager.is_workspace_draining(workspace)
    ):
        raise RuntimeError("No current workspace")
    return status, workspace


async def fetch_catalog(
    manager,
    agent_id: str,
    path: Path,
    *,
    profiles_only: bool,
    access_only: bool = False,
    nested: tuple[Path, ...] = (),
) -> Catalog | None:
    """The cold path never opens a transcript or initializes a workspace."""
    profile = await asyncio.to_thread(_profile, agent_id, path, nested)
    if profile is None:
        return None
    status, workspace = _workspace(manager, profile)
    if status == AgentStartupStatus.DISABLED:
        return None
    if access_only and workspace is None:
        return None
    result = Catalog(profile, status, workspace)
    if profiles_only or status == AgentStartupStatus.FAILED:
        return result
    result.revision, result.chats = await asyncio.to_thread(
        _snapshot,
        path / "chats.json",
        parse=True,
    )
    if workspace is not None and not access_only:
        result.running = set(await workspace.task_tracker.list_active_tasks())
    return result


async def current(
    manager,
    catalog: Catalog,
    *,
    profiles_only: bool,
    expected_chat: bytes | None = None,
    expected_notes: dict[str, NoteRevision] | None = None,
) -> bool:
    """Reject data from retired workspaces or replaced ownership records."""
    profile = catalog.profile
    if catalog.revision or (
        not profiles_only and catalog.status != AgentStartupStatus.FAILED
    ):
        expected_chat = catalog.revision

    def verify() -> bool:
        if _profile(profile.agent_id, profile.path, profile.nested) != profile:
            return False
        if expected_chat is not None and (
            _snapshot(profile.path / "chats.json", parse=False)[0]
            != expected_chat
        ):
            return False
        return not expected_notes or verify_notes(
            profile.path,
            profile.nested,
            expected_notes,
        )

    if not await asyncio.to_thread(verify):
        return False
    status, workspace = _workspace(manager, profile)
    return workspace is catalog.workspace and status == catalog.status


def _allowed(chats: list[ChatSpec]):
    # Include hidden rows in duplicate checks, never let an ID on two rows
    # confer authority over either one.
    ids = Counter(chat.id for chat in chats)
    storage_ids = Counter(chat.storage_id for chat in chats)
    identities = Counter(
        (chat.session_id, chat.user_id, chat.channel) for chat in chats
    )
    for chat in chats:
        if (
            chat.archived
            or chat.meta.get("deletion_pending")
            or not chat.session_id
            or not chat.id
            or chat.channel != "console"
        ):
            continue
        # Never guess a channel/ID for an unbound legacy row. Only the
        # host's ordinary catalog migration can recover its ownership.
        if (
            not {"id", "channel"}.issubset(chat.model_fields_set)
            or chat.session_id.startswith("pawapp:")
            or is_app_owned_chat(chat)
        ):
            continue
        if (
            ids[chat.id] != 1
            or storage_ids[chat.storage_id] != 1
            or identities[chat.session_id, chat.user_id, chat.channel] != 1
        ):
            continue
        # Old cross-agent chats can look like ordinary conversations. Their
        # generated session ID is not proof of a personal parent session.
        if chat.source != SessionSource.subagent and (
            chat.group_id == SUBAGENT_CHAT_GROUP_ID
            or chat.meta.get("_inter_agent_chat")
            or chat.meta.get("_spawn_subagent")
            or re.fullmatch(
                r"(?:.+:to:.+:\d{13}:[a-f0-9]{8}|sub-[a-f0-9]{8})",
                chat.session_id,
                re.IGNORECASE,
            )
        ):
            continue
        yield chat


ChatKey = tuple[str, str]


def _candidates(catalogs: dict[str, Catalog], users: set[str]):
    """Personal chats stand alone. Delegations need an authorized parent."""
    direct = {}
    children = {}
    for agent_id, catalog in catalogs.items():
        for chat in _allowed(catalog.chats):
            if chat.source == SessionSource.subagent:
                if (
                    catalog.workspace
                    and chat.parent_session_id
                    and chat.root_session_id
                ):
                    children[agent_id, chat.id] = chat
            elif chat.user_id in users:
                if not chat.parent_session_id:
                    # Native turn forks have their own storage and owner.
                    # A deleted/archived original does not hide the fork.
                    if chat.root_session_id in {None, chat.session_id}:
                        direct[agent_id, chat.id] = chat
                elif chat.source == SessionSource.chat and (
                    chat.parent_chat_id
                    or chat.fork_turn_id
                    or chat.session_id.startswith("fork-")
                ):
                    children[agent_id, chat.id] = chat

    return direct, children


def parent_references(
    catalogs: dict[str, Catalog],
    owner: str,
    *,
    rows: list[dict] | None = None,
    required: set[tuple[str, str]] | None = None,
) -> set[tuple[str, str]]:
    """Find only the caller sessions needed by a narrowed target query."""
    users = {"default", owner}
    direct, children = _candidates(catalogs, users)
    references = set()
    for (agent_id, _), child in children.items():
        if (
            required is not None
            and (agent_id, child.session_id) not in required
        ):
            continue
        if child.source != SessionSource.subagent:
            continue
        if child.user_id in users and child.session_id.startswith("sub-"):
            continue
        references.add((child.user_id, child.parent_session_id))
    # Background work may also target an existing owner chat, which has
    # no delegation markers. Never follow an unrelated task from that file.
    for row in rows or ():
        target = row.get("target_agent_id", "")
        chat_id = row.get("target_chat_id")
        caller = row.get("caller_agent_id")
        session = row.get("caller_session_id")
        keys = (target, chat_id, caller, session)
        if not all(isinstance(v, str) and v for v in keys):
            continue
        chat = direct.get((target, chat_id))
        if (
            chat
            and catalogs[target].workspace
            and chat.session_id == row.get("target_session_id")
            and chat.user_id == row.get("caller_user_id")
            and chat.channel == row.get("caller_channel")
        ):
            references.add((caller, session))
    return references


def visible_chats(
    catalogs: dict[str, Catalog],
    owner: str,
) -> dict[ChatKey, ChatSpec]:
    """Resolve direct chats and children with a verified chain of owners."""
    users = {"default", owner}
    direct, children = _candidates(catalogs, users)
    if not children:
        return direct
    sessions = Counter(
        (agent_id, chat.session_id)
        for agent_id, catalog in catalogs.items()
        for chat in catalog.chats
    )

    # A third-party caller can reuse user IDs. A child must point to one
    # authorized parent owned by its caller and inherit exactly its root.
    # The depth limit also prevents unbounded work on cyclic/malformed input.
    for _ in range(12):
        if not children:
            break
        parents = {
            (agent_id, chat.session_id): chat
            for (agent_id, _), chat in direct.items()
            if sessions[agent_id, chat.session_id] == 1
        }
        resolved = {}
        for key, child in children.items():
            fork = child.source == SessionSource.chat
            spawn = child.user_id in users and child.session_id.startswith(
                "sub-",
            )
            caller = child.user_id
            if fork or spawn:
                # spawn_subagent runs in its parent's own workspace.
                caller = key[0]
            parent = parents.get((caller, child.parent_session_id))
            if parent is None:
                continue
            root = parent.root_session_id or parent.session_id
            if (fork or spawn) and child.user_id != parent.user_id:
                continue
            if fork:
                if child.parent_chat_id in {
                    None,
                    parent.id,
                } and child.root_session_id in {None, root, child.session_id}:
                    resolved[key] = child
            elif catalogs[caller].workspace and root == child.root_session_id:
                resolved[key] = child
        if not resolved:
            break
        direct.update(resolved)
        for key in resolved:
            del children[key]
    return direct
