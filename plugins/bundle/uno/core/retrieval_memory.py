# -*- coding: utf-8 -*-
"""Bounded local search of an authorized expert's own memory notes."""

from __future__ import annotations

import hashlib
import os
import re
import stat
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from functools import cached_property, lru_cache, partial
from pathlib import Path
from threading import Event

import yaml

import qwenpaw
from qwenpaw.portability.skill_transfer import reject_source_aliases
from .memory_file import HeaderLimit, read_permitted
from .models import Evidence, NoteRevision, topic_key
from .retrieval import Query, Window, in_window, safe_text

_MAX_ENTRIES = 1500
_MAX_DEPTH = 5
_MAX_FILES = 96
_MAX_HITS_PER_FILE = 3
_MAX_FILE_BYTES = 256 * 1024
_MAX_TOTAL_BYTES = 2 * 1024 * 1024
_PRIVATE = re.compile(r"-----BEGIN [^-]*PRIVATE KEY-----")
_SESSION = re.compile(r"qpsid_sha256_[0-9a-f]{64}")
_AUTO_INDEX = re.compile(r"<!--\s*(/?)notes:auto\s*-->", re.IGNORECASE)
_YAML_BOUNDARY = re.compile(r"-{3,}")
_FLAT_FIELD = re.compile(
    r"""[a-zA-Z_]\w*: (?:[\w .,/@+-]+|'[^'\\\t]*'|"[^"\\\t]*")""",
)
_NON_MEMORY = frozenset(
    {"plugins", "skills", "state", "sessions", "transcripts", "secrets"},
)


@dataclass(frozen=True)
class PendingNote:
    info: os.stat_result
    session_id: str
    owner: str
    session_dir: str
    start: int
    header_digest: bytes


PendingNotes = dict[Path, PendingNote]


@dataclass
class MemoryResults:
    items: list[Evidence] = field(default_factory=list)
    limited: bool = False
    failed: bool = False
    # Defer only verified file identities. Keep no unapproved text between
    # the first metadata pass and the on-demand chat authorization check.
    pending: PendingNotes = field(
        default_factory=dict,
        repr=False,
    )
    revisions: dict[str, NoteRevision] = field(
        default_factory=dict,
        repr=False,
    )


def _own_folder(directory: Path, folder: Path, nested: tuple[Path, ...]):
    """A custom root can point below a hidden or retired workspace."""
    reject_source_aliases(folder, root=directory)
    cursor = directory
    for part in folder.relative_to(directory).parts:
        cursor /= part
        if cursor in nested:
            return False
        try:
            (cursor / "agent.json").lstat()
        except FileNotFoundError:
            continue
        return False
    return True


def _same_header(expected: bytes, prefix: bytes) -> bool | None:
    return True if hashlib.sha256(prefix).digest() == expected else None


def verify_notes(
    directory: Path,
    nested: tuple[Path, ...],
    expected: dict[str, NoteRevision],
) -> bool:
    """Recheck the exact authorized Markdown, including its owner header."""
    for relative, digest in expected.items():
        path = directory / relative
        if not _own_folder(directory, path.parent, nested):
            return False
        info = path.lstat()
        if info.st_nlink != 1 or not stat.S_ISREG(info.st_mode):
            return False
        check = read_permitted(
            path,
            directory,
            info,
            _MAX_FILE_BYTES,
            partial(_same_header, digest.header),
        )
        if check is None or _revision(info, check[0]) != digest.content:
            return False
    return True


def _revision(info: os.stat_result, data: bytes) -> bytes:
    stamp = f"{info.st_dev}:{info.st_ino}:{info.st_mtime_ns}:".encode()
    tag = hashlib.sha256(stamp)
    tag.update(data)
    return tag.digest()


def _permitted(name: str) -> bool:
    # Imported memory needs separate project-level _scope.json verification.
    return bool(
        name
        and not name.startswith(".")
        and name.lower() != "imports"
        and name.rstrip(" .") == name
        and ":" not in name
        and "\\" not in name
        and safe_text(name, 255) == name,
    )


def _roots(directory: Path, roots: tuple[str, ...], result: MemoryResults):
    for root in roots:
        parts = root.replace("\\", "/").rstrip("/").split("/")
        if not all(map(_permitted, parts)) or parts[0].lower() in _NON_MEMORY:
            result.failed = True
            continue
        yield directory.joinpath(*parts), 0


def _primary_file(primary: Path) -> dict[Path, os.stat_result]:
    try:
        return {primary: primary.lstat()}
    except FileNotFoundError:
        return {}


def _notes(
    directory: Path,
    roots: tuple[str, ...],
    result: MemoryResults,
    stop: Event,
    window: Window,
    nested: tuple[Path, ...] = (),
) -> list[tuple[Path, os.stat_result]]:
    primary = directory / "MEMORY.md"
    files = _primary_file(primary)
    pending = list(_roots(directory, roots, result))
    scanned = 0
    visited = set()
    while pending and not stop.is_set() and scanned < _MAX_ENTRIES:
        folder, depth = pending.pop()
        if folder in visited:
            continue
        visited.add(folder)
        try:
            if not _own_folder(directory, folder, nested):
                continue
            with os.scandir(folder) as entries:
                for entry in entries:
                    scanned += 1
                    if scanned > _MAX_ENTRIES or stop.is_set():
                        result.limited = True
                        break
                    if not _permitted(entry.name):
                        continue
                    if entry.is_dir(follow_symlinks=False):
                        if depth < _MAX_DEPTH:
                            pending.append((Path(entry.path), depth + 1))
                        else:
                            result.limited = True
                    elif entry.name.lower().endswith(".md"):
                        # On Windows DirEntry.stat can omit the stable inode.
                        path = Path(entry.path)
                        files[path] = path.lstat()
        except FileNotFoundError:
            continue
        except (OSError, ValueError):
            result.failed = True
    # A recent notebook must not consume a historical request's file quota.
    candidates = [
        (path, info)
        for path, info in files.items()
        if in_window(info.st_mtime, window)
    ]
    result.limited |= bool(pending) or len(candidates) > _MAX_FILES
    return sorted(
        candidates,
        key=lambda item: (item[0] != primary, -item[1].st_mtime, item[0]),
    )[:_MAX_FILES]


@dataclass
class _Scope:
    owner: str
    session_dir: str
    session_id: str | None = None

    def accepts(self, name: str, value) -> bool:
        if name not in {
            "user_id",
            "channel",
            "session_id",
            "source_conversation",
        }:
            return name not in {"<<", "app_id", "pawapp"}
        if not isinstance(value, yaml.ScalarNode):
            return False
        text = value.value
        scopes = {"user_id": {self.owner, "default"}, "channel": {"console"}}
        if name in scopes:
            return text in scopes[name]
        if name == "source_conversation":
            # ReMe's own default is sessions, QwenPaw's is mem_session.
            # Do not open a link or accept a path from a different backend.
            root = self.session_dir.replace("\\", "/").rstrip("/")
            roots = {"sessions", "mem_session"}
            if all(_permitted(part) for part in root.split("/")):
                roots.add(root)
            parent, _, leaf = text.rpartition("/dialog/")
            if parent not in {f"[[{r}" for r in roots} or not leaf.endswith(
                ".jsonl]]",
            ):
                return False
            text = leaf.removesuffix(".jsonl]]")
        if not _SESSION.fullmatch(text) or self.session_id not in {None, text}:
            return False
        self.session_id = text
        return True


def _body(lines: list[str], scope: _Scope) -> int | None:
    """Exclude private front matter and notes labeled for other principals."""
    first = next((i for i, line in enumerate(lines) if line.strip()), None)
    initial = lines[first].strip() if first is not None else ""
    # The ReMe frontmatter reader recognizes extended YAML boundaries
    # and other metadata formats. Do not display an unvalidated header.
    if first is None or not _YAML_BOUNDARY.fullmatch(initial):
        unsupported = initial == "{" or re.fullmatch(r"\+{3,}", initial)
        return None if unsupported else 0
    end = next(
        (
            i
            for i in range(first + 1, min(first + 80, len(lines)))
            if _YAML_BOUNDARY.fullmatch(lines[i].strip())
        ),
        None,
    )
    if end is None:
        return None
    fields = lines[first + 1 : end]
    header = "\n".join(fields)
    if len(header) > 8192 or "\ufeff" in header or "\x00" in header:
        return None
    try:
        # Inspect nodes without constructing arbitrary values or resolving
        # merges. Quoted scope keys and duplicate entries remain visible.
        # Restrict the optional C scanner to plain, flat ReMe fields. The
        # two YAML parsers can disagree on tabs and more complex syntax.
        loader = yaml.BaseLoader
        if all(_FLAT_FIELD.fullmatch(field) for field in fields):
            loader = getattr(yaml, "CBaseLoader", loader)
        node = yaml.compose(header, Loader=loader)
    except (yaml.YAMLError, RecursionError):
        return None
    if node is not None and (
        not isinstance(node, yaml.MappingNode) or not _authorized(node, scope)
    ):
        return None
    return end + 1


def _authorized(node, scope: _Scope) -> bool:
    pending = [node]
    seen = set()
    while pending:
        current = pending.pop()
        if id(current) in seen or len(seen) >= 256:
            return False
        seen.add(id(current))
        if isinstance(current, yaml.SequenceNode):
            pending.extend(current.value)
        elif isinstance(current, yaml.MappingNode):
            keys = set()
            for key, value in current.value:
                if not isinstance(key, yaml.ScalarNode):
                    return False
                name = key.value.strip().lower()
                if (
                    "\ufeff" in name
                    or name in keys
                    or not scope.accepts(name, value)
                ):
                    return False
                keys.add(name)
                pending.append(value)
        elif not isinstance(current, yaml.ScalarNode):
            return False
    return True


@lru_cache(maxsize=1)
def _template_lines() -> frozenset[str]:
    """Match shipped seed text even after the user appends a real note."""
    templates = Path(qwenpaw.__file__).parent / "agents" / "md_files"
    return frozenset(
        line.strip()
        for path in templates.glob("*/MEMORY.md")
        for line in path.read_text(encoding="utf-8").splitlines()
    )


def _strip_comments(lines: list[str], start: int) -> bool:
    comment = False
    auto = 0
    for index in range(start, len(lines)):
        line = lines[index]
        # ReMe's day index contains descriptions from every session without
        # their ownership fields. Hide the full region, not just its markers.
        if "<!--" in line and (match := _AUTO_INDEX.search(line)):
            if not _AUTO_INDEX.fullmatch(line.strip()):
                return False
            auto += -1 if match[1] else 1
            if auto < 0:
                return False
            lines[index] = ""
        elif auto:
            lines[index] = ""
        elif comment or "<!--" in line:
            comment = "-->" not in lines[index]
            lines[index] = ""
    return True


def _note_excerpt(line: str, query: Query) -> tuple[float, str] | None:
    if line.startswith(("#", "---", "![", "~~~", "```")) or not any(
        c.isalnum() for c in line
    ):
        return None
    if query.phrase:
        if not query.score(line):
            return None
        excerpt = query.excerpt(line)
        score = query.score(excerpt)
        return (score, excerpt) if score else None
    excerpt = safe_text(line)
    if not excerpt or "[REDACTED" in excerpt:
        return None
    return 0.0, excerpt


def _best_lines(
    lines: list[str],
    start: int,
    query: Query,
    stop: Event,
    result: MemoryResults,
) -> list[tuple[float, int, str]]:
    best: dict[str, tuple[float, int, str]] = {}
    boilerplate = _template_lines()
    # Ties prefer the latest occurrence in the file. Retain at most three
    # excerpts and look for one additional distinct hit to report truncation.
    # Keep only the latest distinct table rows before combining them with
    # prose in reverse line order. A large table must not inflate evidence.
    recent_rows = {}
    for index, excerpt in query.table_hits(lines, start=start, stop=stop):
        key = topic_key(excerpt)
        recent_rows.pop(key, None)
        recent_rows[key] = (index, excerpt)
        if len(recent_rows) > _MAX_HITS_PER_FILE:
            result.limited = True
            del recent_rows[next(iter(recent_rows))]
    tables = dict(recent_rows.values())
    for index in range(len(lines) - 1, start - 1, -1):
        if stop.is_set():
            return []
        line = lines[index].strip()
        if not line or line in boilerplate:
            continue
        hit = (
            (1.0, tables[index])
            if index in tables
            else _note_excerpt(line, query)
        )
        if not hit:
            continue
        score, excerpt = hit
        key = topic_key(excerpt.lstrip("-*+• "))
        if key in best:
            continue
        best[key] = score, index + 1, excerpt
        if len(best) > _MAX_HITS_PER_FILE:
            result.limited = True
            del best[min(best, key=best.__getitem__)]
            if not query.phrase or min(best.values())[0] == 1.0:
                break
    return sorted(best.values(), reverse=True)


@dataclass(frozen=True)
class SessionBinding:
    """ReMe session hashes omit the owner, channel and chat incarnation."""

    chat_id: str
    created_at: datetime

    def permits(self, path: Path, info: os.stat_result) -> bool:
        if self.created_at.tzinfo is None:
            return False
        try:
            if info.st_mtime < self.created_at.timestamp():
                return False
            # The earliest possible local creation date is in UTC-12.
            day = path.parent.name
            if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", day):
                earliest = self.created_at.astimezone(
                    timezone(timedelta(hours=-12)),
                )
                return date.fromisoformat(day) >= earliest.date()
        except (OverflowError, OSError, ValueError):
            return False
        return True


@dataclass
class MemoryAccess:
    """Resolve session ownership only for notes that actually declare it."""

    session_dir: str = "mem_session"
    resolve: Callable[[], dict[str, SessionBinding]] | None = None
    pending: PendingNotes | None = None
    nested: tuple[Path, ...] = ()
    delegated: set[str] = field(default_factory=set)

    @cached_property
    def sessions(self) -> dict[str, SessionBinding]:
        return self.resolve() if self.resolve else {}

    def authorized_files(self):
        return [
            (path, record.info)
            for path, record in (self.pending or {}).items()
            if (binding := self.sessions.get(record.session_id))
            and binding.permits(path, record.info)
        ]

    def _authorize(self, owner, path, info, result, prefix: bytes):
        header = hashlib.sha256(prefix).digest()
        if self.pending is None:
            scope = _Scope(owner, self.session_dir)
            start = _body(prefix.decode("utf-8-sig").splitlines(), scope)
            if start is None:
                return None
            session_id = scope.session_id
        else:
            # Reuse only the parsed header decision from this request. The
            # fresh header must match byte for byte, including access fields.
            record = self.pending[path]
            if (
                record.owner != owner
                or record.session_dir != self.session_dir
                or record.header_digest != header
            ):
                return None
            session_id = record.session_id
            start = record.start
        chat_id = None
        if session_id:
            binding = self.sessions.get(session_id)
            if self.resolve is None or session_id in self.delegated:
                result.pending[path] = PendingNote(
                    info,
                    session_id,
                    owner,
                    self.session_dir,
                    start,
                    header,
                )
                return None
            if not binding or not binding.permits(path, info):
                return None
            chat_id = binding.chat_id
        return start, chat_id, header

    def read_note(self, directory, owner, path, info, result, stop=None):
        selected = read_permitted(
            path,
            directory,
            info,
            _MAX_FILE_BYTES,
            partial(self._authorize, owner, path, info, result),
            stop,
        )
        if selected is None:
            return None
        data, (start, chat_id, header) = selected
        text = data.decode("utf-8-sig")
        # Never index a key fragment on another line in the same file.
        if _PRIVATE.search(text) or "\x00" in text:
            return None
        lines = text.splitlines()
        if "<!--" in text and not _strip_comments(lines, start):
            return None
        return data, lines, start, chat_id, header


def search_memory(
    directory: Path,
    roots: tuple[str, ...],
    query: Query,
    *,
    owner: str,
    agent_id: str,
    agent_name: str,
    stop: Event,
    window: Window = None,
    access: MemoryAccess | None = None,
) -> MemoryResults:
    """Read only known memory roots without starting ReMe or embeddings."""
    result = MemoryResults()
    if not roots:
        return result
    access = access or MemoryAccess()
    remaining = _MAX_TOTAL_BYTES
    files = (
        access.authorized_files()
        if access.pending is not None
        else _notes(directory, roots, result, stop, window, access.nested)
    )
    for path, info in files:
        if stop.is_set():
            break
        if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
            result.failed = True
            continue
        if info.st_size > min(_MAX_FILE_BYTES, remaining):
            result.limited = True
            continue
        remaining -= info.st_size
        try:
            if access.pending is not None and not _own_folder(
                directory,
                path.parent,
                access.nested,
            ):
                continue
            note = access.read_note(directory, owner, path, info, result, stop)
        except HeaderLimit:
            result.limited = True
            continue
        except (OSError, ValueError):
            result.failed = True
            continue
        if note is None:
            continue
        data, lines, start, chat_id, header = note
        hits = _best_lines(lines, start, query, stop, result)
        relative = path.relative_to(directory).as_posix()
        if hits:
            result.revisions[relative] = NoteRevision(
                header,
                _revision(info, data),
            )
        for score, line, excerpt in hits:
            result.items.append(
                Evidence(
                    kind="memory",
                    chat_id=chat_id,
                    agent_id=agent_id,
                    agent_name=agent_name,
                    title=path.name,
                    path=relative,
                    line=line,
                    excerpt=excerpt,
                    score=score,
                    updated_at=info.st_mtime,
                ),
            )
    return result
