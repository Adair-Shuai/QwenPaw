# -*- coding: utf-8 -*-
"""High-level ACP service built on the official Python SDK."""

from __future__ import annotations

import asyncio
import atexit
import os
import shutil
from contextlib import AsyncExitStack
from dataclasses import dataclass
from typing import Any, Awaitable, Callable
from urllib.parse import urlsplit

import psutil

from acp import PROTOCOL_VERSION, spawn_agent_process, text_block
from acp.schema import ClientCapabilities, Implementation
from acp.task import InMemoryMessageQueue, RpcTask

from ...config.config import ACPAgentConfig, ACPConfig
from ...utils.http import build_runner_proxy_env, is_loopback_host
from ...utils.io_utils import run_sync_io
from .client import ACPHostedClient
from .core import (
    ACPConfigurationError,
    ACPProtocolError,
    ACPSessionError,
)
from .node_runtime import build_acp_process_env
from .ssh import SSHLaunchError, ssh_invocation

MessageHandler = Callable[[dict[str, Any], bool], Awaitable[None]]


class _RunnerQueue(InMemoryMessageQueue):
    """The SDK stops its dispatcher before cancelling the stdio reader."""

    _closing = False

    async def close(self) -> None:
        self._closing = True
        await super().close()

    async def publish(self, task: RpcTask) -> None:
        # A runner can still flush notifications after session/close. There
        # is no consumer for those packets once dispatcher shutdown starts.
        if not self._closing:
            await super().publish(task)


@dataclass
class ACPConnectionProgress:
    stage: str = "config"
    proxy_source: str = "unknown"
    local_proxy: tuple[str, int] | None = None

    def record_proxy(self, env: dict[str, str]) -> None:
        """Retain only the loopback endpoint, never credentials or paths."""
        if self.proxy_source == "direct":
            return
        try:
            url = urlsplit(env.get("HTTPS_PROXY") or env.get("ALL_PROXY", ""))
            if url.hostname and url.port and is_loopback_host(url.hostname):
                self.local_proxy = (url.hostname, url.port)
        except ValueError:
            # Existing runners may use non-URL proxy variables.
            return


def _runner_environment(config: ACPAgentConfig) -> tuple[dict[str, str], str]:
    env, source = build_runner_proxy_env(
        dict(os.environ),
        config.env,
        mode=config.proxy_mode,
        proxy_url=config.custom_proxy_url,
    )
    return build_acp_process_env(env), source


def _kill_process_tree(pid: int) -> None:
    """Recursively kill a process and all its descendants (cross-platform)."""
    try:
        parent = psutil.Process(pid)
        children = parent.children(recursive=True)
    except psutil.NoSuchProcess:
        return
    for child in children:
        try:
            child.kill()
        except psutil.NoSuchProcess:
            pass
    try:
        parent.kill()
    except psutil.NoSuchProcess:
        pass


def _resolve_process_command(command: str, env: dict[str, str]) -> str:
    path = next(
        (value for key, value in env.items() if key.lower() == "path"),
        None,
    )
    return shutil.which(command, path=path) or command


@dataclass
class _Conversation:
    chat_id: str
    agent: str
    acp_session_id: str
    cwd: str
    conn: Any
    process: Any
    client: ACPHostedClient
    exit_stack: AsyncExitStack
    turn_lock: asyncio.Lock
    prompt_task: asyncio.Task | None = None


class ACPService:
    def __init__(self, *, config: ACPConfig, agent_id: str | None = None):
        self.config = config
        self.agent_id = agent_id
        self._lock = asyncio.Lock()
        self._sessions: dict[tuple[str, str], _Conversation] = {}
        self._opening: dict[tuple[str, str], asyncio.Task[_Conversation]] = {}
        self._retiring: dict[asyncio.Task[None], _Conversation] = {}

    async def run_turn(
        self,
        *,
        chat_id: str,
        agent: str,
        prompt_blocks: list[dict[str, Any]],
        cwd: str,
        on_message: MessageHandler,
        restart: bool = False,
        require_existing: bool = False,
        progress: ACPConnectionProgress | None = None,
    ) -> dict[str, Any]:
        from ...app.mcp.feature_gate import require_mcp_ready

        require_mcp_ready(self.agent_id)
        if restart:
            if (chat_id, agent) in self._opening:
                raise ACPSessionError(f"ACP runner '{agent}' is starting")
            await self.close_chat_session(chat_id=chat_id, agent=agent)
        conversation = await self._get_or_create_session(
            chat_id=chat_id,
            agent=agent,
            cwd=cwd,
            require_existing=require_existing,
            progress=progress,
        )
        async with conversation.turn_lock:
            require_mcp_ready(self.agent_id)
            if self._sessions.get((chat_id, agent)) is not conversation:
                raise ACPSessionError("The original ACP session has closed")
            if conversation.client.pending_permission is not None:
                raise ACPSessionError(
                    "Session "
                    f"{conversation.acp_session_id} is waiting for "
                    "permission",
                )
            if (
                conversation.prompt_task is not None
                and not conversation.prompt_task.done()
            ):
                raise ACPSessionError(
                    "Session "
                    f"{conversation.acp_session_id} is already "
                    "processing a turn",
                )
            target = self._get_agent_config(agent).ssh
            conversation.cwd = (
                target.cwd if target else cwd or conversation.cwd
            )
            conversation.client.update_cwd(conversation.cwd)
            conversation.client.start_prompt(on_message)
            if progress is not None:
                progress.stage = "prompt"
            conversation.prompt_task = asyncio.create_task(
                conversation.conn.prompt(
                    session_id=conversation.acp_session_id,
                    prompt=self._prompt_blocks_to_models(prompt_blocks),
                ),
            )
            return await self._wait_for_prompt_outcome(
                conversation=conversation,
                on_message=on_message,
            )

    async def resume_permission(
        self,
        *,
        acp_session_id: str,
        option_id: str,
        on_message: MessageHandler,
        bound_session: _Conversation | None = None,
    ) -> dict[str, Any]:
        from ...app.mcp.feature_gate import require_mcp_ready

        require_mcp_ready(self.agent_id)
        conversation = bound_session or await self._find_session_by_acp_id(
            acp_session_id,
        )
        if (
            conversation is None
            or conversation.acp_session_id != acp_session_id
        ):
            raise ACPSessionError(f"Session not found: {acp_session_id}")
        permission = conversation.client.pending_permission
        if permission is None:
            raise ACPSessionError(
                f"Session {acp_session_id} has no pending permission request",
            )
        if conversation.prompt_task is None or conversation.prompt_task.done():
            raise ACPSessionError(
                f"Session {acp_session_id} is not awaiting permission resume",
            )
        async with conversation.turn_lock:
            require_mcp_ready(self.agent_id)
            key = (conversation.chat_id, conversation.agent)
            if (
                self._sessions.get(key) is not conversation
                or conversation.client.pending_permission is not permission
            ):
                raise ACPSessionError("The original ACP permission expired")
            conversation.client.resume_prompt(on_message)
            conversation.client.resolve_permission(option_id)
            await conversation.client.emit_permission_resolved()
            return await self._wait_for_prompt_outcome(
                conversation=conversation,
                on_message=on_message,
            )

    async def close_chat_session(self, *, chat_id: str, agent: str) -> None:
        async with self._lock:
            opening = self._opening.pop((chat_id, agent), None)
            conversation = self._sessions.pop((chat_id, agent), None)
        if opening is not None:
            opening.cancel()
            await asyncio.gather(opening, return_exceptions=True)
        if conversation is not None:
            await self._close_conversation(conversation)

    def refresh_config(self, config: ACPConfig) -> None:
        """Keep unrelated runners bound when a saved profile is reloaded."""
        previous = self.config
        self.config = config
        # Called synchronously on the service loop. Detach before scheduling
        # cleanup so a new start cannot accidentally reuse a stale process.
        for key, session in list(self._sessions.items()):
            runner = key[1]
            if previous.agents.get(runner) != config.agents.get(runner):
                self._sessions.pop(key)
                task = asyncio.create_task(self._retire_conversation(session))
                self._retiring[task] = session
                task.add_done_callback(self._retiring.pop)

    async def _retire_conversation(self, session: _Conversation) -> None:
        # Let a running turn finish before closing its transport.
        async with session.turn_lock:
            await self._close_conversation(session)

    async def close_all_sessions(
        self,
        *,
        only_if: Callable[[], bool] | None = None,
    ) -> None:
        async with self._lock:
            if only_if is not None and not only_if():
                return
            conversations = list(self._sessions.values())
            self._sessions.clear()
            opening = list(self._opening.values())
            self._opening.clear()
            retiring = self._retiring.copy()
        for task in opening:
            task.cancel()
        if opening:
            await asyncio.gather(*opening, return_exceptions=True)
        # Revoking MCP access or stopping the host must also interrupt a
        # turn that was allowed to finish after a configuration change.
        for session in retiring.values():
            if session.prompt_task is not None:
                session.prompt_task.cancel()
        for conversation in conversations:
            await self._close_conversation(conversation)
        if retiring:
            await asyncio.gather(*retiring, return_exceptions=True)

    async def get_session(
        self,
        chat_id: str,
        agent: str,
    ) -> _Conversation | None:
        async with self._lock:
            return self._sessions.get((chat_id, agent))

    async def get_pending_permission(
        self,
        *,
        chat_id: str,
        agent: str,
    ) -> Any | None:
        conversation = await self.get_session(chat_id, agent)
        if conversation is None:
            return None
        return conversation.client.pending_permission

    async def cancel_turn(self, *, chat_id: str, agent: str) -> bool:
        conversation = await self.get_session(chat_id, agent)
        if conversation is None:
            return False
        prompt_task = conversation.prompt_task
        if prompt_task is None or prompt_task.done():
            return False
        for _ in range(3):
            try:
                await asyncio.wait_for(
                    conversation.conn.cancel(
                        session_id=conversation.acp_session_id,
                    ),
                    timeout=0.5,
                )
            except Exception:
                break
            try:
                await asyncio.wait_for(
                    asyncio.shield(prompt_task),
                    timeout=0.5,
                )
            except asyncio.TimeoutError:
                if prompt_task.done():
                    break
                continue
            except asyncio.CancelledError:
                if not prompt_task.cancelled():
                    raise
                break
            except Exception:
                break
            else:
                break
        if prompt_task.done():
            return True
        # The runner ignored cancel. A second prompt on this transport would
        # remain blocked, so only close the session that owns this turn.
        key = (chat_id, agent)
        async with self._lock:
            if (
                self._sessions.get(key) is not conversation
                or conversation.prompt_task is not prompt_task
            ):
                return False
            del self._sessions[key]
        await self._close_conversation(conversation)
        return False

    async def _get_or_create_session(
        self,
        *,
        chat_id: str,
        agent: str,
        cwd: str,
        require_existing: bool,
        progress: ACPConnectionProgress | None = None,
    ) -> _Conversation:
        agent_config = self._get_agent_config(agent)
        async with self._lock:
            existing = self._sessions.get((chat_id, agent))
        if existing is not None:
            if existing.process.returncode is None:
                return existing
            await self.close_chat_session(chat_id=chat_id, agent=agent)
            if require_existing:
                raise ACPSessionError(
                    f"ACP session for runner '{agent}' is no longer "
                    "active; call start first",
                )
        elif require_existing:
            raise ACPSessionError(
                "no bound ACP session found for runner "
                f"'{agent}' in current chat",
            )
        # Reserve the slot before yielding to npx. Other chats and runners
        # must still be able to start or close independently.
        key = (chat_id, agent)
        if key in self._opening or key in self._sessions:
            raise ACPSessionError(f"ACP runner '{agent}' is already starting")
        opening = asyncio.create_task(
            self._open_conversation(
                chat_id=chat_id,
                agent=agent,
                cwd=cwd or ".",
                agent_config=agent_config,
                progress=progress,
            ),
        )
        self._opening[key] = opening
        try:
            try:
                conversation = await opening
            except asyncio.CancelledError:
                # Startup may finish in the same loop iteration in which
                # the caller timed out, before the session was registered.
                if not opening.cancelled() and opening.exception() is None:
                    await self._close_conversation(opening.result())
                raise
            if (
                self._opening.get(key) is opening
                and self.config.agents.get(agent) == agent_config
            ):
                self._sessions[key] = conversation
                return conversation
            await self._close_conversation(conversation)
            raise ACPSessionError(
                f"Settings for '{agent}' changed during startup. Retry start.",
            )
        finally:
            if self._opening.get(key) is opening:
                del self._opening[key]

    async def _find_session_by_acp_id(
        self,
        acp_session_id: str,
    ) -> _Conversation | None:
        async with self._lock:
            matches = [
                session
                for session in self._sessions.values()
                if session.acp_session_id == acp_session_id
            ]
        # Older callers may only provide the protocol ID. Never guess
        # which process should receive a user's approval.
        if len(matches) > 1:
            raise ACPSessionError("Multiple runners share this ACP session ID")
        return matches[0] if matches else None

    def _get_agent_config(self, agent: str) -> ACPAgentConfig:
        agent_config = self.config.agents.get(agent)
        if agent_config is None:
            raise ACPConfigurationError(
                f"Unknown ACP agent: {agent}",
                agent=agent,
            )
        if not agent_config.enabled:
            raise ACPConfigurationError(
                f"ACP agent '{agent}' is disabled",
                agent=agent,
            )
        return agent_config

    async def _open_conversation(
        self,
        *,
        chat_id: str,
        agent: str,
        cwd: str,
        agent_config: ACPAgentConfig,
        progress: ACPConnectionProgress | None = None,
    ) -> _Conversation:
        from ...app.mcp.feature_gate import require_mcp_ready

        require_mcp_ready(self.agent_id)
        target = agent_config.ssh
        if target:
            cwd = target.cwd
        client = ACPHostedClient(
            agent_name=agent,
            agent_config=agent_config,
            cwd=cwd,
        )
        exit_stack = AsyncExitStack()
        progress = progress or ACPConnectionProgress()
        try:
            progress.stage = "launch"
            if target:
                progress.proxy_source = "remote"
                command, args, process_env = await run_sync_io(
                    ssh_invocation,
                    agent_config,
                )
            else:
                process_env, progress.proxy_source = await run_sync_io(
                    _runner_environment,
                    agent_config,
                )
                progress.record_proxy(process_env)
                command = _resolve_process_command(
                    agent_config.command,
                    process_env,
                )
                args = agent_config.args
            conn, process = await exit_stack.enter_async_context(
                spawn_agent_process(
                    client,
                    command,
                    *args,
                    cwd=None if target else cwd,
                    env=process_env,
                    queue=_RunnerQueue(),
                    transport_kwargs={
                        "limit": agent_config.stdio_buffer_limit_bytes,
                        # No consumer reads runner stderr. An undrained pipe
                        # can block the runner, including during startup.
                        "stderr": asyncio.subprocess.DEVNULL,
                    },
                ),
            )

            # Include npx descendants even if initialization is cancelled or
            # times out before the session enters the registry.
            def terminate_runner() -> None:
                if process.returncode is None:
                    _kill_process_tree(process.pid)

            exit_stack.callback(terminate_runner)
            progress.stage = "initialize"
            try:
                initialized = await conn.initialize(
                    protocol_version=PROTOCOL_VERSION,
                    client_capabilities=ClientCapabilities(),
                    client_info=Implementation(
                        name="qwenpaw-acp-service",
                        version="0.1.0",
                    ),
                )
            except Exception as exc:
                if not target:
                    raise
                # EOF may be observed just before the child-exit callback.
                try:
                    status = await asyncio.wait_for(process.wait(), 0.5)
                except TimeoutError as timeout:
                    raise exc from timeout
                code = {
                    72: "ssh_directory",
                    126: "ssh_command",
                    127: "ssh_command",
                }.get(status, "ssh_handshake")
                raise SSHLaunchError(code) from exc
            if initialized.protocol_version != PROTOCOL_VERSION:
                raise ACPProtocolError(
                    f"Protocol mismatch: {initialized.protocol_version}",
                )
            progress.stage = "session"
            new_session = await conn.new_session(cwd=cwd)
            return _Conversation(
                chat_id=chat_id,
                agent=agent,
                acp_session_id=new_session.session_id,
                cwd=cwd,
                conn=conn,
                process=process,
                client=client,
                exit_stack=exit_stack,
                turn_lock=asyncio.Lock(),
            )
        except BaseException:
            await exit_stack.aclose()
            raise

    async def _wait_for_prompt_outcome(
        self,
        *,
        conversation: _Conversation,
        on_message: MessageHandler,
    ) -> dict[str, Any]:
        del on_message
        prompt_task = conversation.prompt_task
        if prompt_task is None:
            raise ACPSessionError("ACP prompt task is missing")
        permission_task = asyncio.create_task(
            conversation.client.wait_for_permission_request(),
        )
        try:
            done, _ = await asyncio.wait(
                {prompt_task, permission_task},
                return_when=asyncio.FIRST_COMPLETED,
            )
            if (
                permission_task in done
                and conversation.client.pending_permission is not None
            ):
                finished_event = await conversation.client.finish_prompt()
                return {
                    "status": "permission_required",
                    "suspended_permission": (
                        conversation.client.pending_permission
                    ),
                    "event": finished_event,
                }
            permission_task.cancel()
            try:
                await permission_task
            except asyncio.CancelledError:
                pass
            try:
                prompt_result = await prompt_task
            except Exception as exc:
                conversation.prompt_task = None
                await conversation.client.finish_prompt()
                raise ACPSessionError(str(exc)) from exc
            conversation.prompt_task = None
            finished_event = await conversation.client.finish_prompt()
            pending_permission = conversation.client.pending_permission
            if pending_permission is not None:
                return {
                    "status": "permission_required",
                    "suspended_permission": pending_permission,
                    "event": finished_event,
                }
            return {
                "status": "completed",
                "event": finished_event,
                "stop_reason": getattr(prompt_result, "stop_reason", None),
            }
        finally:
            if not permission_task.done():
                permission_task.cancel()
                try:
                    await permission_task
                except asyncio.CancelledError:
                    pass

    async def _close_conversation(self, conversation: _Conversation) -> None:
        try:
            if (
                conversation.prompt_task is not None
                and not conversation.prompt_task.done()
            ):
                conversation.prompt_task.cancel()
                await asyncio.gather(
                    conversation.prompt_task,
                    return_exceptions=True,
                )
            # Fix #4615: Handle orphan processes for ACP started via node
            # wrapper script.
            try:
                await asyncio.wait_for(
                    conversation.conn.close_session(
                        session_id=conversation.acp_session_id,
                    ),
                    timeout=5.0,
                )
            except Exception:
                pass
        finally:
            await conversation.exit_stack.aclose()

    @staticmethod
    def _prompt_blocks_to_models(blocks: list[dict[str, Any]]) -> list[Any]:
        prompt_models: list[Any] = []
        for block in blocks:
            if block.get("type") != "text":
                raise ACPConfigurationError(
                    "Only text prompt blocks are currently supported",
                )
            prompt_models.append(text_block(str(block.get("text", ""))))
        return prompt_models


_acp_services: dict[str, ACPService] = {}


def get_acp_service(agent_id: str | None = None) -> ACPService | None:
    if agent_id is None:
        return None
    return _acp_services.get(agent_id)


def init_acp_service(agent_id: str, config: ACPConfig) -> ACPService:
    previous_service = _acp_services.get(agent_id)
    if previous_service is not None and previous_service.config != config:
        previous_service.refresh_config(config)
        return previous_service
    _acp_services[agent_id] = ACPService(config=config, agent_id=agent_id)
    if previous_service is not None:
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            try:
                loop = asyncio.get_event_loop()
            except RuntimeError:
                loop = None
        if loop is not None and not loop.is_closed():
            if loop.is_running():
                loop.create_task(previous_service.close_all_sessions())
            else:
                loop.run_until_complete(previous_service.close_all_sessions())
    return _acp_services[agent_id]


def close_acp_service(agent_id: str) -> None:
    previous_service = _acp_services.pop(agent_id, None)
    if previous_service is None:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = None
    if loop is not None and not loop.is_closed():
        if loop.is_running():
            loop.create_task(previous_service.close_all_sessions())
        else:
            loop.run_until_complete(previous_service.close_all_sessions())


def _shutdown_acp_services() -> None:
    services = list(_acp_services.values())
    _acp_services.clear()
    if not services:
        return
    try:
        loop = asyncio.get_running_loop()
        if loop.is_running():
            for service in services:
                loop.create_task(service.close_all_sessions())
            return
    except RuntimeError:
        pass
    try:
        loop = asyncio.new_event_loop()
        try:
            for service in services:
                loop.run_until_complete(service.close_all_sessions())
        finally:
            loop.close()
    except Exception:
        pass


atexit.register(_shutdown_acp_services)
