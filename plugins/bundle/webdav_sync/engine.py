"""Three-way, per-document synchronization shared by preview, timer and UI."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path

from qwenpaw.utils.io_utils import get_path_lock, run_sync_io

from . import workspace as ws
from .dav import DavClient, DavError
from .vault import Key, Vault, Version, encode

CHAT = re.compile(r"chats/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.json")


def report() -> dict:
    return {
        "at": datetime.now(timezone.utc).isoformat(),
        "items": [],
        "unchanged": 0,
    }


def classify(local: str | None, baseline: str | None, versions: list[Version]):
    """No tombstones. A local removal never deletes another device's copy."""
    remote = {v.sha for v in versions}
    if not remote:
        return "upload" if local is not None else "unchanged"
    if len(remote) > 1:
        return "conflict"
    cloud = next(iter(remote))
    if local == cloud or (local is None and baseline == cloud):
        return "unchanged"
    if local is None or local == baseline:
        return "download"
    if baseline == cloud:
        return "upload"
    return "conflict"


def _scope(path: str):
    return "chats" if CHAT.fullmatch(path) else ws.scope(path)


def _stale():
    return DavError("changed", "该项已变化，请重新预览并核对原文件。")


def client(config, suffix=""):
    return DavClient(
        config.url,
        config.username,
        config.password,
        config.folder + suffix,
    )


class Sync:
    def __init__(
        self, config, agents, manager, state, backup: Path, verify, checkpoint
    ):
        self.cfg = config
        self.agents = agents
        self.manager = manager
        self.state = state
        self.backup = backup
        self.verify = verify
        self.checkpoint = checkpoint
        self.uploads: dict[Key, str] = {}
        self.result = report()

    async def run(self, *, preview=False, resolution=None):
        self.preview = preview
        self.only = resolution
        async with (
            client(self.cfg, "/heads") as heads,
            client(
                self.cfg,
                "/objects",
            ) as objects,
        ):
            self.vault = Vault(
                heads,
                objects,
                self.state["device"],
                checkpoints=self.state.setdefault("checkpoints", {}),
                staged_objects=self.state.setdefault("staged_objects", {}),
            )
            await heads.check()
            await self.vault.load(self.cfg.passphrase, self.state["seen"])
            self.state["seen"] = self.vault.seen
            # A PUT may have succeeded even if its acknowledgement was lost.
            # Only the exact object referenced by our verified head can
            # advance an interrupted local upload's baseline.
            for agent, path, sha, blob in self.state.pop("publishing", []):
                published = self.vault.mine.get((agent, path))
                if published and (published.sha, published.blob) == (sha, blob):
                    self.state["base"].setdefault(agent, {})[path] = sha
            self.prepared = False
            ids = [resolution.agent_id] if resolution else self.cfg.agent_ids
            for agent in ids:
                if agent not in self.cfg.agent_ids:
                    raise _stale()
                await self._agent(agent)
            await self.verify()
            await self._publish()
            return self.result

    async def _publish(self):
        if not self.uploads:
            return
        for agent in {key[0] for key in self.uploads}:
            await self.verify(agent)
        self.state["publishing"] = [
            [agent, path, sha, self.vault.mine[agent, path].blob]
            for (agent, path), sha in self.uploads.items()
        ]
        await self.checkpoint()
        await self.vault.publish()
        # A staged object is not yet visible to other devices. Advance only
        # the baselines whose device head has been published and re-read.
        for (agent, path), sha in self.uploads.items():
            self.state["base"][agent][path] = sha
        del self.state["publishing"]
        self.uploads.clear()
        await self.checkpoint()

    async def _agent(self, agent: str):
        scopes = self.cfg.scopes
        root = self.agents[agent].root
        roots = self.state.setdefault("roots", {})
        workspace_id = ws.digest(str(root).encode())
        chats = self.state.setdefault("chats", {})
        if roots.get(agent) != workspace_id:
            self.state["base"].pop(agent, None)
            chats.pop(agent, None)
        roots[agent] = workspace_id
        self.chat_bindings = chats.setdefault(agent, {})
        self.chats = {}
        self.chat_errors = {}
        self.chat_workspace = None
        if self.only:
            if _scope(self.only.path) not in scopes:
                raise _stale()
            paths = {self.only.path}
        else:
            paths = await run_sync_io(ws.paths, root, scopes)
            paths.update(
                path
                for aid, path in self.vault.versions
                if aid == agent and _scope(path) in scopes
            )
        if "chats" in scopes and (not self.only or CHAT.fullmatch(self.only.path)):
            from .conversations import export_conversations

            try:
                self.chat_workspace = await self.manager.get_agent(agent)
                if (
                    self.chat_workspace.agent_id != agent
                    or Path(self.chat_workspace.workspace_dir).resolve() != root
                ):
                    raise DavError(
                        "scope_changed", "会话工作区已变化，请重新核对设置。"
                    )
                self.chats = await export_conversations(
                    self.chat_workspace,
                    failures=self.chat_errors,
                    bindings=self.chat_bindings,
                )
            except DavError:
                raise
            except Exception as exc:
                raise DavError(
                    "chat_unavailable",
                    f"无法读取 {agent} 的会话，请检查智能体运行状态。",
                ) from exc
            if not self.only:
                paths.update("chats/" + name for name in self.chats)
                paths.update("chats/" + name for name in self.chat_errors)
        if len(paths) > 10000:
            raise DavError("limit", "所选文件超过 10000 项，请缩小同步范围。")
        # Never alias a case-sensitive server path to a different local file.
        if len({p.casefold() for p in paths}) != len(paths):
            raise DavError("case_conflict", "存在仅大小写不同的路径，请先重命名。")
        for path in sorted(paths):
            await self._file((agent, path), root)
            # Publish large runs in batches. A retry after a quota limit
            # can discover finished batches without uploading them again.
            if self.vault.staged >= 64:
                await self._publish()
        self.chats = {}

    async def _file(self, key: Key, root: Path):
        agent, path = key
        is_chat = bool(CHAT.fullmatch(path))
        base = self.state["base"].setdefault(agent, {})
        versions = self.vault.latest(key)
        snapshot = [
            self.cfg.target,
            self.state["roots"][agent],
            key,
            [[v.device, v.blob, v.clock] for v in versions],
        ]
        read_token = ws.digest(encode([snapshot, "read"]))
        item = {"agent_id": agent, "path": path, "token": read_token}
        try:
            pending = None
            if is_chat and path[6:] in self.chat_errors:
                error = self.chat_errors[path[6:]]
                if error.code != "chat_pending":
                    raise error
                pending = self.chat_bindings[path[6:]].get("pending")
                if not pending:
                    raise error
            data = (
                self.chats.get(path[6:])
                if is_chat
                else await run_sync_io(ws.read, root, path)
            )
            local = ws.digest(data)
            action = classify(local, base.get(path), versions)
            item["token"] = ws.digest(encode([snapshot, local]))
            if pending:
                item["token"] = read_token
                if self.only and (
                    self.only.choice != "retry" or self.only.token != read_token
                ):
                    raise _stale()
                if self.preview:
                    raise self.chat_errors[path[6:]]
                from .conversations import repair_pending

                await self.verify(agent)
                try:
                    same = await repair_pending(
                        self.chat_workspace, path[6:], self.chat_bindings
                    )
                except DavError as exc:
                    if exc.code != "changed":
                        raise
                    raise DavError("chat_recheck", exc.message) from None
                base[path] = pending
                if not same or {v.sha for v in versions} != {pending}:
                    item["token"] = ""
                    raise DavError(
                        "chat_recheck",
                        "已处理上次导入，但会话版本有变化。已保留各副本，请重新预览。",
                    )
                item.update(action="download", token="", detail="已修复会话索引。")
                self.result["items"].append(item)
                return
            if self.only:
                if self.only.token != item["token"] and not (
                    self.only.choice == "retry" and self.only.token == read_token
                ):
                    raise _stale()
                if self.only.choice in ("local", "remote"):
                    if action != "conflict":
                        raise _stale()
                    action = "upload" if self.only.choice == "local" else "download"
            if action == "unchanged":
                if local is not None:
                    base[path] = local
                self.result["unchanged"] += 1
                return
            if data is not None and len(data) > ws.MAX_SIZE:
                raise DavError("too_large", "内容超过 16 MiB，请缩小同步内容。")
            if action == "conflict":
                if local is None:
                    item.update(
                        token="",
                        detail="云端有多个版本，请在持有目标内容的设备上采用本地版本。",
                    )
                else:
                    item["detail"] = "版本不同，已保留两端内容，请确认采用哪一份。"
            elif not self.preview:
                if action == "upload":
                    if data is None:
                        raise _stale()
                    await self._upload(key, data, versions)
                else:
                    choices = {v.sha: v for v in versions if v.sha != local}
                    if len(choices) != 1:
                        raise DavError(
                            "branches",
                            "有多个云端版本，请在持有目标内容的设备上采用本地版本。",
                        )
                    selected = next(iter(choices.values()))
                    plain = await self._download(versions, selected.sha)
                    await self.verify(agent)
                    if len({v.sha for v in versions}) > 1:
                        # Publish the explicit choice first. A failed upload
                        # must not change the local input of the next choice.
                        await self._upload(key, plain, versions)
                        self.uploads.pop(key)
                        # Until both sides agree, a lost acknowledgement
                        # must leave a conflict, never an implicit upload.
                        base.pop(path, None)
                        await self.checkpoint()
                        await self.verify(agent)
                        await self.vault.publish()
                        await self.checkpoint()
                        await self.verify(agent)
                    if is_chat:
                        from .conversations import import_conversation

                        await import_conversation(
                            self.chat_workspace,
                            path[6:],
                            plain,
                            bindings=self.chat_bindings,
                        )
                    else:
                        backup = self.backup / ws.digest(agent.encode())[:16]
                        async with get_path_lock(root / path):
                            await run_sync_io(
                                ws.write,
                                root,
                                path,
                                plain,
                                local,
                                backup,
                            )
                    base[path] = selected.sha
            item["action"] = action
            if action != "conflict":
                item["token"] = ""
        except (DavError, OSError) as exc:
            if isinstance(exc, DavError):
                if exc.code in {
                    "changed",
                    "scope_changed",
                    "dav_rate_limit",
                    "dav_auth",
                }:
                    raise
                if exc.code == "chat_import":
                    item["token"] = read_token
                item.update(action="error", code=exc.code, detail=exc.message)
            else:
                item.update(
                    action="error",
                    code="local_io",
                    detail="本机文件无法读写，请检查权限和占用情况。",
                )
        self.result["items"].append(item)

    async def _download(self, versions: list[Version], sha: str) -> bytes:
        # Two concurrent writers may have published the same contents. Only
        # substitute another independently verified copy of that exact digest.
        matches = [v for v in versions if v.sha == sha]
        for i, candidate in enumerate(matches):
            try:
                return await self.vault.download(candidate)
            except DavError as exc:
                if i == len(matches) - 1 or exc.code not in {
                    "missing_blob",
                    "checksum",
                    "unlock",
                    "dav_too_large",
                }:
                    raise
        raise _stale()

    async def _upload(self, key: Key, data: bytes, versions: list[Version]):
        await self.verify(key[0])
        if not self.prepared:
            await self.vault.heads.ensure_folder()
            await self.vault.objects.ensure_folder()
            self.prepared = True
        await self.vault.stage(key, data, versions)
        self.uploads[key] = ws.digest(data)
