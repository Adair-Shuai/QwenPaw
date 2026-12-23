# -*- coding: utf-8 -*-
"""Resolve Console Chat references without starting agent workspaces."""

import re
from functools import lru_cache
from pathlib import Path

from pydantic import BaseModel

from .models import ChatSpec, SessionSource
from .repo.json_repo import JsonChatRepository
from .session import SafeJSONSession, session_relative_paths
from ...config.config import Config
from ...config.utils import load_config
from ...utils.io_utils import read_json_async, run_sync_io


class ChatResolution(BaseModel):
    """An agent and the persisted Chat identity that it owns."""

    agent_id: str
    chat: ChatSpec


def is_app_owned_chat(chat: ChatSpec) -> bool:
    """Return whether a Chat belongs to a PawApp dialogue surface."""
    owner = chat.meta.get(f"pawapp") if isinstance(chat.meta, dict) else None
    return isinstance(owner, dict) and bool(owner.get(f"app_id"))


async def _available_in_console(workspace_dir: Path) -> bool:
    """Read the ownership marker without migrating or creating a profile."""
    try:
        profile = await read_json_async(workspace_dir / f"agent.json")
    except FileNotFoundError:
        return True
    template_id = profile.get(f"template_id") or f""
    return not template_id.startswith(f"pawapp:")


def _has_session_file(workspace_dir: Path, chat: ChatSpec) -> bool:
    paths = session_relative_paths(chat.session_id, chat.user_id, chat.channel)
    return any((workspace_dir / "sessions" / path).is_file() for path in paths)


async def find_legacy_console_dispatch(
    agent_id: str,
    source: ChatSpec,
    *,
    history_only: bool = False,
) -> tuple[str, Path] | None:
    """Find the uniquely matching executor of an old first-turn assignment."""
    if not isinstance(source, ChatSpec):
        return None
    placeholder = source.meta.get("console_placeholder_name")
    if (
        source.source != SessionSource.chat
        or source.channel != "console"
        or is_app_owned_chat(source)
        or (history_only and source.last_finished_at is not None)
    ):
        return None
    if (
        not isinstance(placeholder, str)
        or not placeholder.lstrip().startswith("@")
        or not re.fullmatch(r"[0-9]{13}-[a-z0-9]+", source.session_id)
    ):
        return None

    config = await run_sync_io(load_config)
    sender_profile = config.agents.profiles.get(agent_id)
    if (
        history_only
        and sender_profile
        and await run_sync_io(
            _has_session_file,
            Path(sender_profile.workspace_dir),
            source,
        )
    ):
        return None
    created_at = source.created_at.timestamp()
    routed = None
    for target_id, profile in config.agents.profiles.items():
        if target_id == agent_id or not profile.enabled:
            continue
        workspace_dir = Path(profile.workspace_dir)
        repository = JsonChatRepository(workspace_dir / "chats.json")
        catalog = await repository.load()
        for chat in catalog.chats:
            same_chat = (
                chat.source == SessionSource.chat
                and chat.session_id == source.session_id
                and chat.user_id == source.user_id
                and chat.channel == source.channel
                and chat.created_at.timestamp() >= created_at
            )
            if (
                same_chat
                and chat.last_finished_at is not None
                and not is_app_owned_chat(chat)
                and await _available_in_console(workspace_dir)
                and await run_sync_io(_has_session_file, workspace_dir, chat)
            ):
                if routed is not None:
                    return None
                routed = (target_id, workspace_dir)
    return routed


async def read_routed_console_state(agent_id: str, source: ChatSpec) -> dict:
    """Read a legacy transcript if the original chat has no local history."""
    routed = await find_legacy_console_dispatch(
        agent_id,
        source,
        history_only=True,
    )
    if routed is None:
        return {}
    _, workspace_dir = routed
    session = SafeJSONSession(str(workspace_dir / "sessions"))
    return await session.get_session_state_dict(
        source.session_id,
        source.user_id,
        source.channel,
    )


@lru_cache(maxsize=48)
def _catalog_ids(
    path: Path,
    revision: tuple[int, ...],
) -> frozenset[str]:
    """Bounded negative lookup index. Never cache messages or permissions."""
    del revision  # Part of the cache key only.
    chats = JsonChatRepository(path).load_sync().chats
    return frozenset(chat.id for chat in chats)


def _candidate_catalogs(
    paths: list[tuple[str, Path]],
    reference: str,
    current: str | None,
) -> list[tuple[str, Path]]:
    """Check every owner in one worker; never skip the local alias lookup."""
    candidates = []
    for owner, path in paths:
        try:
            info = path.stat()
        except FileNotFoundError:
            continue
        revision = (
            info.st_dev,
            info.st_ino,
            info.st_size,
            info.st_mtime_ns,
            info.st_ctime_ns,
        )
        if owner == current or reference in _catalog_ids(path, revision):
            candidates.append((owner, path))
    return candidates


async def find_chat_matches(
    config: Config,
    reference_id: str,
    current_agent_id: str | None,
) -> list[ChatResolution]:
    """Prefer global Chat IDs to aliases scoped to the current agent."""
    exact_matches = []
    alias_matches = []
    paths = [
        (agent_id, (Path(profile.workspace_dir) / "chats.json").expanduser())
        for agent_id, profile in config.agents.profiles.items()
        if profile.enabled
    ]
    for agent_id, path in await run_sync_io(
        _candidate_catalogs,
        paths,
        reference_id,
        current_agent_id,
    ):
        repository = JsonChatRepository(path)
        catalog = await repository.load()
        candidates = [
            chat
            for chat in catalog.chats
            if not is_app_owned_chat(chat)
            and (
                chat.id == reference_id
                or (
                    agent_id == current_agent_id
                    and chat.session_id == reference_id
                )
            )
        ]
        if not candidates or not await _available_in_console(
            repository.path.parent,
        ):
            continue
        for chat in candidates:
            match = ChatResolution(agent_id=agent_id, chat=chat)
            if chat.id == reference_id:
                exact_matches.append(match)
            else:
                alias_matches.append(match)
    return exact_matches or alias_matches
