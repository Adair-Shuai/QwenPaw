"""Exchange portable Console text using the host's conversation importer.

Each revision is imported as a separate resumable chat. Raw database files,
provider state, project paths and tool calls never enter the exchange format.
"""

from __future__ import annotations

import asyncio
import hashlib
import re
from datetime import datetime, timezone
from typing import Literal
from uuid import NAMESPACE_URL, UUID, uuid5

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .dav import DavError
from .workspace import MAX_SIZE

_SOURCE = "webdav_sync"
_MAX_MESSAGES = 2000


class _Line(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    role: Literal["user", "assistant"]
    text: str = Field(min_length=1)


class _Conversation(BaseModel):
    model_config = ConfigDict(strict=True, extra="forbid")

    version: Literal[1]
    title: str = Field(max_length=500)
    messages: list[_Line] = Field(min_length=1, max_length=_MAX_MESSAGES)


def _stable_id(chat_id: str) -> str:
    try:
        return str(UUID(chat_id))
    except ValueError:  # Legacy registry IDs may contain non-UUID characters.
        return str(uuid5(NAMESPACE_URL, f"qwenpaw:webdav:{chat_id}"))


def _source(chat) -> dict:
    """Only trust a native import when both host-generated identities match."""
    value = chat.meta.get("portability")
    if not isinstance(value, dict) or value.get("source") != _SOURCE:
        return {}
    from qwenpaw.portability.import_support import _chat_id, _session_key

    source_id = str(value.get("source_id", ""))
    if (
        re.fullmatch(r"[a-f0-9-]{36}:[a-f0-9]{64}(?::[0-9]+)?", source_id)
        and source_id[:36] == _stable_id(source_id[:36])
        and chat.id == _chat_id(_SOURCE, source_id)
        and chat.user_id == chat.session_id == _session_key(_SOURCE, source_id)
        and chat.channel == "console"
    ):
        return value
    return {}


def _key(chat) -> str:
    origin = _source(chat).get("source_id")
    return origin[:36] if origin else _stable_id(chat.id)


async def _running(workspace, chat) -> bool:
    tracker = getattr(workspace, "task_tracker", None)
    return chat.status == "running" or (
        tracker is not None and await tracker.get_status(chat.id) == "running"
    )


def _in_use(key: str) -> DavError:
    return DavError("chat_busy", f"会话 {key} 正在运行，请等待回复结束后重试。")


def _too_large(name: str) -> DavError:
    return DavError(
        "chat_too_large",
        f"会话 {name} 超过 16 MiB 或 2000 条文本消息，请缩小范围后重试。",
    )


def _digest(record: _Conversation) -> str:
    return hashlib.sha256(record.model_dump_json().encode()).hexdigest()


def _select_bound(key, copies, bindings, selected):
    """An archived or superseded copy is not a fresh local modification."""
    name = f"{key}.json"
    binding = bindings.setdefault(
        name, {"active": next(iter(copies)), "seen": {}}
    )
    seen = binding["seen"]
    active = binding["active"]
    current = copies.get(active)
    changed = current is not None and seen.get(active) != _digest(current)
    for chat_id, record in copies.items():
        digest = _digest(record)
        previous = seen.get(chat_id)
        seen[chat_id] = digest
        if chat_id == active or previous is None or previous == digest:
            continue
        if (
            current is not None
            and not changed
            and (current.messages == record.messages[: len(current.messages)])
        ):
            # A new title or a strict continuation of the same text.
            binding["active"] = chat_id
            current = record
            changed = True
        else:
            # The user continued an older copy after synchronization. Keep
            # that edit on a separate key, never resurrect a discarded edit.
            branch = str(uuid5(UUID(key), chat_id))
            while f"{branch}.json" in bindings:
                branch = str(uuid5(UUID(branch), chat_id))
            del seen[chat_id]
            bindings[f"{branch}.json"] = {
                "active": chat_id,
                "seen": {chat_id: digest},
            }
            selected[branch] = record
    if current is not None:
        selected[key] = current


def _read(store, chat, name: str) -> _Conversation | None:
    """Page backwards over one stable transcript snapshot, off the UI loop."""
    from qwenpaw.app.chats.user_display_text import visible_user_text
    from qwenpaw.app.chats.utils import clean_display_text
    from qwenpaw.constant import (
        QWENPAW_MESSAGE_TAG_KEY,
        SCROLL_MEMORY_MESSAGE_TAG,
        SYNTHETIC_USER_MESSAGE_TAGS,
    )
    from qwenpaw.runtime.console_turn_state import TURN_STATE
    from qwenpaw.schemas import MessageType, Role, TextContent

    lines = []
    size = 0
    cursor = None
    while True:
        page = store.get_page(
            session_id=chat.session_id,
            user_id=chat.user_id,
            channel=chat.channel,
            before=cursor,
            limit=100,
            max_bytes=MAX_SIZE + 4096,
            max_content_blocks=4096,
        )
        if page is None:
            return None
        for message in reversed(page.messages):
            if message.type != MessageType.MESSAGE or message.role not in (
                Role.USER,
                Role.ASSISTANT,
            ):
                continue
            meta = message.metadata or {}
            nested = meta.get("metadata")
            nested = nested if isinstance(nested, dict) else {}
            tag = meta.get(QWENPAW_MESSAGE_TAG_KEY) or nested.get(
                QWENPAW_MESSAGE_TAG_KEY
            )
            if tag == SCROLL_MEMORY_MESSAGE_TAG or (
                message.role == Role.USER
                and str(tag) in SYNTHETIC_USER_MESSAGE_TAGS
            ):
                continue
            state = nested.get(TURN_STATE) or meta.get(TURN_STATE)
            if isinstance(state, dict) and state.get("status") == "running":
                continue
            if meta.get("qwenpaw_history_fragment"):
                # Never publish a truncated message as a complete revision.
                raise _too_large(name)
            text = "\n".join(
                block.text
                for block in message.content
                if isinstance(block, TextContent) and block.text
            )
            text = clean_display_text(text, message.role.value)
            if message.role == Role.USER:
                text = visible_user_text(text)
            if text:
                size += len(text.encode())
                if size > MAX_SIZE or len(lines) >= _MAX_MESSAGES:
                    raise _too_large(name)
                lines.append(_Line(role=message.role.value, text=text))
        if not page.has_more:
            break
        if page.next_before is None or page.next_before == cursor:
            raise DavError("chat_read", f"会话 {name} 分页读取失败，请重试。")
        cursor = page.next_before
    if not lines:
        return None
    lines.reverse()
    return _Conversation(version=1, title=chat.name, messages=lines)


async def export_conversations(
    workspace,
    *,
    bindings: dict | None = None,
    failures: dict[str, DavError] | None = None,
) -> dict[str, bytes]:
    """Collapse a chain of copies, giving divergent continuations stable IDs."""
    from qwenpaw.app import auth
    from qwenpaw.app.chats.resolver import is_app_owned_chat

    manager = workspace.chat_manager
    users = {"default"}
    if auth.is_auth_enabled():
        owner = await asyncio.to_thread(auth.registered_username)
        if owner:
            users.add(owner)
    chats = await manager.list_chats(channel="console", archived=False)
    # Newest imported revision gets the original key on a true fork.
    chats.sort(
        key=lambda c: (str(_source(c).get("imported_at", "")), c.id),
        reverse=True,
    )
    selected: dict[str, _Conversation] = {}
    groups: dict[str, dict[str, _Conversation]] = {}
    routes = {}
    busy = set()
    for name, binding in (bindings or {}).items():
        key = name.removesuffix(".json")
        routes.update((chat_id, key) for chat_id in binding["seen"])
        if binding.get("pending"):
            error = DavError(
                "chat_pending",
                f"会话 {key} 的导入尚未完成，请重试此项。",
            )
            if failures is None:
                raise error
            failures[name] = error
            busy.add(key)
    for chat in chats:
        if (
            chat.source != "chat"
            or is_app_owned_chat(chat)
            or chat.session_id.startswith("pawapp:")
            or chat.meta.get("_inter_agent_chat")
            or chat.meta.get("_spawn_subagent")
            or chat.group_id == "subagents"
            or (chat.user_id not in users and not _source(chat))
        ):
            continue
        key = routes.get(chat.id) or _key(chat)
        if await _running(workspace, chat):
            busy.add(key)
            if failures is not None:
                failures[f"{key}.json"] = _in_use(key)
        if key in busy:
            continue
        try:
            record = await asyncio.to_thread(
                _read,
                workspace.transcript_store,
                chat,
                key,
            )
        except Exception as exc:
            error = (
                exc
                if isinstance(exc, DavError)
                else DavError(
                    "chat_read",
                    f"会话 {key} 读取失败，请检查会话是否可打开后重试。",
                )
            )
            if failures is None:
                raise error from None
            failures[f"{key}.json"] = error
            busy.add(key)
            continue
        if record is None:
            continue
        if bindings is not None:
            groups.setdefault(key, {})[chat.id] = record
            continue
        while key in selected:
            previous = selected[key].messages
            current = record.messages
            if current == previous[: len(current)]:
                break
            if previous == current[: len(previous)]:
                selected[key] = record
                break
            key = str(uuid5(UUID(key), chat.id))
        else:
            selected[key] = record

    for key, copies in groups.items():
        if key not in busy:
            _select_bound(key, copies, bindings, selected)
    result = {}
    for key, record in selected.items():
        if key in busy:
            continue
        data = record.model_dump_json().encode()
        if len(data) > MAX_SIZE:
            if failures is None:
                raise _too_large(key)
            failures[f"{key}.json"] = _too_large(key)
            continue
        result[f"{key}.json"] = data
    return result


async def import_conversation(
    workspace,
    name: str,
    data: bytes,
    *,
    bindings: dict | None = None,
) -> bool:
    """Hydrate one fresh native chat; never mutate the source or a local copy."""
    from qwenpaw.plugins.harnesses import HarnessHistoryItem, HarnessHistoryKind
    from qwenpaw.portability.import_conversations import (
        ConversationState,
        import_conversations,
    )
    from qwenpaw.portability.import_support import _chat_id, _session_key
    from qwenpaw.portability.models import ProviderInventory, SourceSession

    key = name.removesuffix(".json")
    if len(name) != 41 or name != f"{_stable_id(key)}.json":
        raise DavError("chat_name", "云端会话文件名无效，请检查同步目录。")
    if len(data) > MAX_SIZE:
        raise _too_large(key)
    try:
        record = _Conversation.model_validate_json(data)
    except ValidationError:
        raise DavError(
            "chat_format",
            f"会话 {key} 格式无效，请在来源设备重新同步。",
        ) from None

    digest = hashlib.sha256(data).hexdigest()
    origin = f"{key}:{digest}"
    binding = (bindings or {}).get(name) or {"active": "", "seen": {}}
    pending = binding.get("pending")
    if pending and pending != digest:
        raise DavError("changed", f"会话 {key} 云端版本已变，请重新预览。")
    chats = await workspace.chat_manager.list_chats(archived=None)
    for chat in chats:
        if (_key(chat) == key or chat.id in binding["seen"]) and await _running(
            workspace, chat
        ):
            raise _in_use(key)

    previous = {}
    by_id = {chat.id: chat for chat in chats}
    sessions = {chat.session_id: chat for chat in chats}
    revision = 0
    while True:
        source_id = origin if revision == 0 else f"{origin}:{revision}"
        if pending:
            source_id = binding["pending_source"]
            if not re.fullmatch(re.escape(origin) + r"(?::[0-9]+)?", source_id):
                raise DavError("changed", f"会话 {key} 导入目标已变化。")
        target = _chat_id(_SOURCE, source_id)
        session_id = _session_key(_SOURCE, source_id)
        chat = by_id.get(target) or sessions.get(session_id)
        if chat is None:
            if pending:
                raise DavError("changed", f"会话 {key} 的待修复副本已移除。")
            break
        if _source(chat).get("source_id") != source_id:
            raise DavError(
                "chat_conflict",
                f"会话 {key} 本地标识被占用，已保留现有会话。",
            )
        # An imported copy might have been continued locally. A matching
        # source ID alone does not mean that it still holds the cloud text.
        if bindings is not None and (
            chat.archived
            or await asyncio.to_thread(
                _read,
                workspace.transcript_store,
                chat,
                key,
            )
            != record
        ):
            if pending:
                raise DavError("changed", f"会话 {key} 的待修复副本已变化。")
            revision += 1
            continue
        previous[(_SOURCE, source_id)] = chat
        break
    source = SourceSession(
        source_id=source_id,
        title=record.title,
        history=[
            HarnessHistoryItem(
                kind=(
                    HarnessHistoryKind.USER
                    if line.role == "user"
                    else HarnessHistoryKind.MESSAGE
                ),
                text=line.text,
            )
            for line in record.messages
        ],
    )
    state = ConversationState()
    failure = DavError(
        "chat_import",
        f"会话 {key} 导入失败，请检查本机可用空间后重试。",
    )
    try:
        await import_conversations(
            workspace,
            ProviderInventory(
                provider_id=_SOURCE,
                provider_name="WebDAV",
                detected=True,
            ),
            [source],
            previous,
            datetime.now(timezone.utc),
            None,
            state,
        )
        saved = await workspace.chat_manager.get_chat(target)
        if saved is None or _source(saved).get("source_id") != source_id:
            raise failure
        if bindings is not None or state.imported:
            restored = await asyncio.to_thread(
                _read,
                workspace.transcript_store,
                saved,
                key,
            )
            if restored != record:
                raise failure
        if bindings is not None:
            binding["active"] = target
            binding["seen"][target] = digest
            binding.pop("pending", None)
            binding.pop("pending_source", None)
            bindings[name] = binding
        return bool(state.imported)
    except Exception:
        if bindings is not None:
            saved = await workspace.chat_manager.get_chat(target)
            if saved is not None and _source(saved).get("source_id") == source_id:
                binding.update(pending=digest, pending_source=source_id)
                bindings[name] = binding
        raise failure from None


async def repair_pending(workspace, name: str, bindings: dict) -> bool:
    """Finish a local recall write without fetching or replacing the chat."""
    from qwenpaw.app.chats.resolver import is_app_owned_chat
    from qwenpaw.portability.import_conversations import _sync_imported_history
    from qwenpaw.portability.import_support import _chat_id

    binding = bindings.get(name, {})
    key = name.removesuffix(".json")
    pending = binding.get("pending")
    source = binding.get("pending_source")
    changed = DavError("changed", "待修复的会话已变化，请重新预览。")
    if (
        name != f"{_stable_id(key)}.json"
        or not isinstance(pending, str)
        or not re.fullmatch(r"[a-f0-9]{64}", pending)
        or not isinstance(source, str)
        or not re.fullmatch(
            re.escape(f"{key}:{pending}") + r"(?::[0-9]+)?", source
        )
    ):
        raise changed
    target = _chat_id(_SOURCE, source)

    async def snapshot():
        chat = await workspace.chat_manager.get_chat(target)
        if chat is None:
            return None, None
        if (
            _source(chat).get("source_id") != source
            or chat.source != "chat"
            or is_app_owned_chat(chat)
            or chat.meta.get("_inter_agent_chat")
            or chat.meta.get("_spawn_subagent")
            or chat.group_id == "subagents"
        ):
            raise changed
        if await _running(workspace, chat):
            raise _in_use(key)
        if chat.archived:
            return None, None
        record = await asyncio.to_thread(
            _read,
            workspace.transcript_store,
            chat,
            key,
        )
        if record is None:
            raise changed
        return chat, _digest(record)

    try:
        chat, digest = await snapshot()
        if chat is not None:
            await _sync_imported_history(workspace, chat)
            saved, current = await snapshot()
            if (
                saved is None
                or saved.storage_id != chat.storage_id
                or current != digest
            ):
                raise changed
    except DavError:
        raise
    except Exception:
        raise DavError(
            "chat_import",
            f"会话 {key} 索引修复失败，请检查本机空间后重试。",
        ) from None

    # Keep the target reserved even if it has gone away. An older, unchanged
    # copy must not become authoritative simply because this one disappeared.
    binding["active"] = target
    binding["seen"][target] = digest or pending
    binding.pop("pending")
    binding.pop("pending_source")
    return digest == pending
