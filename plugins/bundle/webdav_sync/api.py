"""Private Console routes and the plugin-owned periodic sync loop."""

from __future__ import annotations

import asyncio
import logging
import os
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import ValidationError

from qwenpaw.app import auth
from qwenpaw.app.routers.community_connection import is_local_request
from qwenpaw.plugins.browser_access import PAWAPP_SCOPE_HEADER
from qwenpaw.utils.io_utils import run_sync_io

from . import workspace
from .dav import DavError
from .engine import Sync, client, report
from .settings import Command, Resolve, Settings, Store
from .vault import Vault

log = logging.getLogger(__name__)
_FIELDS = {
    "dav_url": "url",
    "dav_network": "url",
    "dav_redirect": "url",
    "dav_credentials": "password",
    "dav_auth": "password",
    "dav_folder": "folder",
    "dav_not_found": "url",
    "unlock": "passphrase",
    **{k: k for k in ("username", "password", "passphrase", "agent_ids", "scopes")},
}


def _owner(request: Request | None) -> str:
    """Match QwenPaw's Console owner boundary, including the desktop proxy."""
    if request is None:
        if auth.is_auth_enabled():
            user = auth.registered_username()
            if user:
                return "user:" + user
            raise DavError("owner", "尚未配置控制台账号。")
        return "local"
    if PAWAPP_SCOPE_HEADER not in request.headers:
        if auth.is_auth_enabled():
            bearer = request.headers.get("authorization", "")
            user = (
                auth.verify_token(bearer[7:]) if bearer.startswith("Bearer ") else None
            )
            if (
                user
                and auth.owns_default_console_chat(user)
                and getattr(request.state, "user", user) == user
            ):
                return "user:" + user
        else:
            token = os.getenv("QWENPAW_RUNTIME_INTERNAL_TOKEN")
            if token:
                if auth.runtime_token_matches(
                    token,
                    request.headers.get("x-qwenpaw-runtime-token", ""),
                ):
                    return "local"
            elif is_local_request(request) and auth.is_loopback_ip(
                auth.resolve_client_ip(request),
            ):
                return "local"
    raise DavError("owner", "仅控制台所有者可管理 WebDAV 同步。")


async def _body(request: Request, model):
    if (
        request.headers.get("content-type", "").split(";")[0].strip().lower()
        != "application/json"
    ):
        raise DavError("json", "请使用 JSON 请求。")
    # Avoid validation responses echoing secrets or even the whole request.
    try:
        data = await request.body()
        if len(data) > 65536:
            raise ValueError
        return model.model_validate_json(data)
    except (ValidationError, ValueError):
        raise DavError("form", "同步请求无效，请核对设置后重试。") from None


def _failure(exc: DavError):
    status = {
        "owner": 403,
        "scope_changed": 409,
        "changed": 409,
        "older_head": 409,
        "busy": 409,
        "json": 415,
        "unexpected": 500,
    }.get(exc.code, 400)
    detail = {"code": exc.code, "message": exc.message}
    if exc.code in _FIELDS:
        detail["field"] = _FIELDS[exc.code]
    return HTTPException(status, detail=detail, headers={"Cache-Control": "no-store"})


def _unexpected(exc: Exception):
    log.warning("WebDAV sync failed (%s)", type(exc).__name__)
    return DavError(
        "unexpected", "无法完成同步，请检查本机目录权限、可用空间和插件状态。"
    )


def _merge_last(old, result, only):
    if not only or not old or old.get("error"):
        return result
    other = [
        item
        for item in old["items"]
        if (item["agent_id"], item["path"]) != (only.agent_id, only.path)
    ]
    return {
        **result,
        "items": other + result["items"],
        "unchanged": old["unchanged"] + result["unchanged"],
    }


class Service:
    def __init__(self, root: Path):
        self.root = root
        self.lock = asyncio.Lock()
        self.changed = asyncio.Event()

    async def execute(
        self,
        store,
        cfg,
        bindings,
        owner,
        manager,
        *,
        request=None,
        preview=False,
        only=None,
    ):
        if not cfg.password or not cfg.passphrase:
            raise DavError("password", "请先保存应用密码和同步加密口令。")
        state = await run_sync_io(store.state, cfg)
        # 1.0.0 did not bind baselines to roots. Migrate all of them at
        # once, even on a targeted retry, before advancing the revision.
        if "roots" not in state:
            original = bindings if state.get("revision") == cfg.revision else {}
            state["roots"] = {
                key: workspace.digest(path.encode()) for key, path in original.items()
            }
            state["base"] = {
                key: base for key, base in state["base"].items() if key in original
            }

        async def verify(agent=None):
            if await run_sync_io(_owner, request) != owner:
                raise DavError("scope_changed", "账号已变化，请重新读取设置。")
            if agent is not None:
                current = await run_sync_io(workspace.directory)
                if agent not in current or str(current[agent].root) != bindings.get(
                    agent
                ):
                    raise DavError(
                        "scope_changed", "智能体工作区已切换，请重新核对同步范围。"
                    )

        async def checkpoint():
            if not preview:
                await run_sync_io(store.commit, cfg, state)

        try:
            agents = await run_sync_io(workspace.directory)
            if only and only.agent_id not in cfg.agent_ids:
                raise DavError("changed", "智能体已移出同步范围，请重新预览。")
            if any(
                k not in agents or str(agents[k].root) != bindings.get(k)
                for k in ([only.agent_id] if only else cfg.agent_ids)
            ):
                raise DavError("agent_ids", "智能体或工作区已变化，请重新核对并保存。")
            sync = Sync(
                cfg, agents, manager, state, store.root / "previous", verify, checkpoint
            )
            result = await sync.run(preview=preview, resolution=only)
        except asyncio.CancelledError:
            await checkpoint()
            raise
        except Exception as exc:
            error = exc if isinstance(exc, DavError) else _unexpected(exc)
            if not preview and not only:
                state.update(
                    revision=cfg.revision,
                    last={**report(), "error": error.message, "code": error.code},
                )
            await checkpoint()
            raise error from None

        if not preview:
            old = state["last"] if state.get("revision") == cfg.revision else None
            state.update(revision=cfg.revision, last=_merge_last(old, result, only))
            await checkpoint()
        return result

    async def handle(self, request: Request, task: str):
        owner = await run_sync_io(_owner, request)
        store = Store(self.root, owner)

        async def view():
            cfg, _ = await run_sync_io(store.load)
            agents = await run_sync_io(workspace.directory)
            return {
                "config": cfg.public(),
                "agents": [{"id": k, "name": a.name} for k, a in agents.items()],
                "running": self.lock.locked() and task == "settings",
                "last": await run_sync_io(store.last, cfg),
            }

        if task == "settings":
            return await view()
        model = (
            Settings
            if task in {"save", "test"}
            else Resolve if task == "resolve" else Command
        )
        cmd = await _body(request, model)
        if self.lock.locked():
            raise DavError("busy", "同步操作正在执行，请完成后刷新状态。")
        async with self.lock:
            if await run_sync_io(_owner, request) != owner:
                raise DavError("scope_changed", "账号已变化，请重新读取设置。")
            cfg, bindings = await run_sync_io(store.load)
            cfg.check_revision(cmd)
            if task == "disconnect":
                await run_sync_io(store.file.unlink, missing_ok=True)
                self.changed.set()
                return await view()
            if task == "test":
                cmd.prepare(cfg)
                async with client(cmd, "/heads") as dav:
                    await dav.check()
                    await dav.list_files()
                return {"ok": True}
            if task == "save":
                agents = await run_sync_io(workspace.directory)
                cmd.prepare(cfg, agents)
                if cmd.target == cfg.target and cmd.passphrase != cfg.passphrase:
                    # Don't discard a previously working key on a typo. The
                    # existing encrypted heads are a read-only verification.
                    state = await run_sync_io(store.state, cfg)
                    if state["seen"]:
                        async with (
                            client(cmd, "/heads") as heads,
                            client(cmd, "/objects") as objects,
                        ):
                            await heads.check()
                            vault = Vault(
                                heads,
                                objects,
                                state["device"],
                                checkpoints=state.get("checkpoints"),
                            )
                            await vault.load(cmd.passphrase, state["seen"])
                        if await run_sync_io(_owner, request) != owner:
                            raise DavError(
                                "scope_changed", "账号已变化，请重新读取设置。"
                            )
                await run_sync_io(store.save, cmd, agents)
                try:
                    return await view()
                finally:
                    self.changed.set()
            return await self.execute(
                store,
                cfg,
                bindings,
                owner,
                getattr(request.app.state, "multi_agent_manager", None),
                request=request,
                preview=task == "preview",
                only=cmd if task == "resolve" else None,
            )

    def router(self):
        router = APIRouter()

        def endpoint(task):
            async def run(request: Request, response: Response):
                response.headers["Cache-Control"] = "no-store"
                try:
                    return await self.handle(request, task)
                except DavError as exc:
                    raise _failure(exc) from None
                except Exception as exc:
                    raise _failure(_unexpected(exc)) from None

            return run

        for task, method in (
            ("settings", "GET"),
            ("save", "PUT"),
            ("test", "POST"),
            ("disconnect", "POST"),
            ("preview", "POST"),
            ("sync", "POST"),
            ("resolve", "POST"),
        ):
            path = "settings" if task == "save" else task
            router.add_api_route(
                "/" + path,
                endpoint(task),
                methods=[method],
                name="webdav_sync_" + task,
            )
        return router

    async def _wait(self, seconds):
        # Keep the wait inside this task so cancellation on plugin unload
        # cannot race a separate completed Event.wait() task.
        try:
            async with asyncio.timeout(seconds):
                await self.changed.wait()
            return True
        except TimeoutError:
            return False

    async def schedule(self, app):
        """Sleep without polling disabled settings. Reload on every save."""
        while True:
            self.changed.clear()
            try:
                owner = await run_sync_io(_owner, None)
                store = Store(self.root, owner)
                cfg, _ = await run_sync_io(store.load)
                if not cfg.interval_minutes:
                    await self.changed.wait()
                    continue
                if await self._wait(cfg.interval_minutes * 60):
                    continue
                if self.changed.is_set():
                    continue
                async with self.lock:
                    if self.changed.is_set():
                        continue
                    if await run_sync_io(_owner, None) != owner:
                        continue
                    current, current_bindings = await run_sync_io(store.load)
                    current.check_revision(cfg)
                    await self.execute(
                        store,
                        current,
                        current_bindings,
                        owner,
                        getattr(app.state, "multi_agent_manager", None),
                    )
            except Exception as exc:
                # Never log request bodies or URLs. Avoid a hot retry loop on
                # unreadable owner settings, but wake promptly after a repair.
                log.warning("WebDAV timer paused (%s)", type(exc).__name__)
                await self._wait(60)
