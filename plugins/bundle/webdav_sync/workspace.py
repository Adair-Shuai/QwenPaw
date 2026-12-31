"""A closed set of portable, user-selected workspace documents."""

from __future__ import annotations

import hashlib
import os
import stat
import tempfile
import uuid
from dataclasses import dataclass
from pathlib import Path, PureWindowsPath

from qwenpaw.utils.io_utils import get_sync_path_lock

from .dav import DavError

MAX_SIZE = 16 * 1024 * 1024
PROFILE = ("AGENTS.md", "SOUL.md", "USER.md", "PROFILE.md")
DOCUMENTS = {
    ".md",
    ".txt",
    ".csv",
    ".tsv",
    ".pdf",
    ".docx",
    ".xlsx",
    ".pptx",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".json",
    ".tex",
    ".bib",
}


@dataclass(frozen=True)
class Agent:
    name: str
    root: Path


def directory() -> dict[str, Agent]:
    """Use the host's configured workspaces, never paths from a sync request."""
    from qwenpaw.config import load_config
    from qwenpaw.config.config import (
        get_cached_agent_directory_profile,
        load_agent_config,
    )

    agents = {}
    for key, ref in load_config().agents.profiles.items():
        root = Path(ref.workspace_dir).expanduser().resolve()
        if not (root / "agent.json").is_file():
            continue
        try:
            profile = get_cached_agent_directory_profile(
                key,
                ref.workspace_dir,
            ) or load_agent_config(key)
        except Exception:
            # Never assume a broken profile is safe to sync. A selected but
            # unavailable agent remains visible and removable in settings.
            continue
        if (profile.template_id or "").startswith("pawapp:"):
            continue
        agents[key] = Agent(profile.name or key, root)
    return agents


def safe_name(path: str) -> bool:
    parts = path.split("/")
    return (
        len(path) <= 512
        and len(parts) <= 16
        and all(
            part
            and not part.startswith((".", "~"))
            and not part.endswith((" ", "."))
            and not any(c in '<>:"\\|?*' or ord(c) < 32 for c in part)
            and not PureWindowsPath(part).is_reserved()
            for part in parts
        )
    )


def scope(path: str) -> str | None:
    if not safe_name(path):
        return None
    if path in PROFILE:
        return "profile"
    if path == "MEMORY.md" or (
        path.startswith("memory/") and path.lower().endswith(".md")
    ):
        return "memory"
    if path.startswith("WebDAV/") and Path(path).suffix.lower() in DOCUMENTS:
        if Path(path).name.lower() not in {
            "agent.json",
            "config.json",
            "credentials.json",
            "secrets.json",
            "auth.json",
            "providers.json",
            "tokens.json",
        }:
            return "files"
    return None


def _link(info: os.stat_result) -> bool:
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
    )


def _checked(root: Path, path: str, *, create: bool = False) -> Path:
    if not scope(path) or not root.is_dir() or root.resolve() != root:
        raise DavError("unsafe_path", "工作区或文件路径已变化，请检查同步范围。")
    current = root
    parts = path.split("/")
    for part in parts[:-1]:
        current /= part
        if create:
            current.mkdir(exist_ok=True)
        try:
            info = current.lstat()
        except FileNotFoundError:
            continue
        if _link(info) or not stat.S_ISDIR(info.st_mode):
            raise DavError("unsafe_path", "目录含链接或被文件占用，请检查原路径。")
    target = current / parts[-1]
    try:
        info = target.lstat()
    except FileNotFoundError:
        return target
    if _link(info) or not stat.S_ISREG(info.st_mode) or info.st_nlink > 1:
        raise DavError("unsafe_path", "不能同步链接、目录或特殊文件。")
    if info.st_size > MAX_SIZE:
        raise DavError("too_large", "文件超过 16 MiB，请缩小后重试。")
    return target


def paths(root: Path, scopes: list[str]) -> set[str]:
    names = set()
    for path in (*PROFILE, "MEMORY.md"):
        if scope(path) in scopes and (root / path).exists():
            names.add(path)

    def walk(folder: Path):
        try:
            info = folder.lstat()
        except FileNotFoundError:
            return
        if _link(info) or not stat.S_ISDIR(info.st_mode):
            return
        for entry in folder.iterdir():
            path = entry.relative_to(root).as_posix()
            if not safe_name(path):
                continue
            if entry.is_dir():
                walk(entry)
            elif scope(path) in scopes:
                names.add(path)

    for key, folder in (("memory", "memory"), ("files", "WebDAV")):
        if key in scopes:
            walk(root / folder)
    return names


def digest(data: bytes | None) -> str | None:
    return hashlib.sha256(data).hexdigest() if data is not None else None


def read(root: Path, path: str) -> bytes | None:
    target = _checked(root, path)
    try:
        with target.open("rb") as stream:
            data = stream.read(MAX_SIZE + 1)
    except FileNotFoundError:
        return None
    if len(data) > MAX_SIZE:
        raise DavError("too_large", "文件超过 16 MiB，请缩小后重试。")
    return data


def retain(folder: Path, path: str, data: bytes) -> None:
    """Keep an overwritten revision outside the scanned trees."""
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / (uuid.uuid4().hex + "-" + Path(path).name[-60:])
    with os.fdopen(
        os.open(target, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb"
    ) as f:
        f.write(data)


def write(root: Path, path: str, data: bytes, expected: str | None, backup: Path):
    target = _checked(root, path, create=True)
    with get_sync_path_lock(target):
        fd, tmp = tempfile.mkstemp(dir=target.parent, prefix=".dav-")
        try:
            with os.fdopen(fd, "wb") as stream:
                stream.write(data)
                stream.flush()
                os.fsync(stream.fileno())
            previous = read(root, path)
            if digest(previous) != expected:
                raise DavError("changed", "本机内容已变化，请重新预览。")
            if previous is not None:
                retain(backup, path, previous)
                if digest(read(root, path)) != expected:
                    raise DavError("changed", "备份期间本机内容已变化，请重新预览。")
                os.replace(tmp, target)
            else:
                # Create without replacing a file that arrived after the read.
                try:
                    if os.name == "nt":
                        os.rename(tmp, target)
                    else:
                        os.link(tmp, target)
                        os.unlink(tmp)
                except FileExistsError:
                    raise DavError(
                        "changed", "本机已新增同名文件，请重新预览。"
                    ) from None
            if read(root, path) != data:
                raise DavError("verify", "写入后校验失败，请检查文件后重试。")
        finally:
            Path(tmp).unlink(missing_ok=True)
