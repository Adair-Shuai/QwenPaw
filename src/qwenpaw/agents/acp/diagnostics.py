# -*- coding: utf-8 -*-
"""Check a saved runner using a disposable ACP session."""

from __future__ import annotations

import asyncio
from pathlib import Path

from acp import RequestError
from pydantic import BaseModel

from ...app.mcp.feature_gate import MCPUnavailableError
from ...config.config import ACPAgentConfig, ACPConfig
from ...utils.http import is_valid_proxy_url
from .core import ACPProtocolError, ACPSessionError
from .service import ACPConnectionProgress, ACPService
from .ssh import SSHLaunchError

_CHECK_TIMEOUT = 45.0
_running: set[tuple[str, str]] = set()


class ACPCheckResult(BaseModel):
    agent_id: str
    runner: str
    ok: bool = False
    stage: str = "config"
    code: str
    proxy_source: str = "unknown"


async def _discard_update(_event: dict, _last: bool) -> None:
    """Only the final reply is inspected. No transcript is published."""


def _runner_cause(error: Exception) -> BaseException:
    if isinstance(error, ACPSessionError) and error.__cause__ is not None:
        return error.__cause__
    return error


def runner_error_details(
    error: Exception,
    agent_id: str,
    runner: str,
) -> tuple[str, str]:
    """Do not include arbitrary RPC messages or data in task history."""
    cause = _runner_cause(error)
    if isinstance(cause, SSHLaunchError):
        code = cause.code
        hint = f"[ACP {code}] Could not start the remote SSH runner."
    elif isinstance(cause, RequestError):
        if cause.code == -32000:
            code = "auth_required"
            reason = "Authentication required. Sign in on the backend host."
        elif cause.code == -32603:
            code = "internal_error"
            reason = "Runner internal error without a verified cause."
        else:
            code = "request_failed"
            reason = "The runner rejected the request."
        hint = f"[ACP {cause.code}] {reason}"
    elif isinstance(cause, TimeoutError):
        code = "timeout"
        hint = "[ACP timeout] The runner did not respond in time."
    elif isinstance(cause, FileNotFoundError):
        code = "launch_failed"
        hint = "[ACP launch] Check the executable and working directory."
    elif isinstance(cause, ACPProtocolError):
        code = "protocol_mismatch"
        hint = "[ACP protocol] Check the adapter's protocol version."
    elif isinstance(cause, MCPUnavailableError):
        return "mcp_unavailable", str(cause)
    else:
        return "failed", str(error)
    return code, (
        f"{hint} Select agent '{agent_id}', open ACP (/acp), "
        f"and run Test connection for '{runner}'."
    )


def _reply_code(response: dict) -> str:
    if response["status"] == "permission_required":
        return "permission_required"
    if response.get("stop_reason", "end_turn") != "end_turn":
        return "unexpected_response"
    text = (response.get("event") or {}).get("text", "").strip()
    if not text:
        return "empty_response"
    return "ok" if text == "ACP_OK" else "unexpected_response"


async def _local_proxy_refused(progress: ACPConnectionProgress) -> bool:
    """Only report a closed local proxy if the configured port was tested."""
    if progress.local_proxy is not None:
        try:
            # Windows can spend just over two seconds retrying a closed
            # loopback port before reporting connection refused.
            async with asyncio.timeout(4):
                _, writer = await asyncio.open_connection(
                    *progress.local_proxy,
                )
                writer.close()
                await writer.wait_closed()
        except ConnectionRefusedError:
            return True
        except OSError:
            pass
    return False


async def _failure_code(
    progress: ACPConnectionProgress,
    error: Exception,
) -> str:
    """Classify failures without exposing RPC data, prompts or credentials."""
    cause = _runner_cause(error)
    if isinstance(cause, SSHLaunchError):
        return cause.code
    if isinstance(cause, MCPUnavailableError):
        return "mcp_unavailable"
    if isinstance(cause, ACPProtocolError):
        return "protocol_mismatch"
    if isinstance(cause, FileNotFoundError):
        return "command_not_found" if progress.stage == "launch" else "failed"
    if isinstance(cause, RequestError) and cause.code == -32000:
        return "auth_required"
    code = "failed"
    if await _local_proxy_refused(progress):
        code = "proxy_unreachable"
    elif isinstance(cause, TimeoutError):
        code = "timeout"
    elif (
        isinstance(cause, RequestError)
        and cause.code == -32603
        and progress.stage == "prompt"
    ):
        code = "internal_error"
    return code


async def check_runner(
    agent_id: str,
    runner: str,
    config: ACPAgentConfig,
    workspace: Path,
) -> ACPCheckResult:
    """Test the real launch and prompt path without sharing a live chat."""
    result, _ = await isolated_turn(agent_id, runner, config, workspace)
    return result


def _preflight_error(
    config: ACPAgentConfig,
    is_task: bool,
    key: tuple[str, str],
) -> str | None:
    if is_task and config.ssh is None:
        return "configuration_changed"
    if not config.enabled:
        return "disabled"
    if config.proxy_mode == "custom" and not is_valid_proxy_url(
        config.custom_proxy_url,
    ):
        return "invalid_proxy"
    if key in _running:
        return "busy"
    return None


async def isolated_turn(
    agent_id: str,
    runner: str,
    config: ACPAgentConfig,
    workspace: Path,
    *,
    remote_task: str | None = None,
) -> tuple[ACPCheckResult, str]:
    """One disposable ACP turn. Neither checks nor tasks grant permissions."""
    progress = ACPConnectionProgress()

    def result(code: str, text: str = "") -> tuple[ACPCheckResult, str]:
        return (
            ACPCheckResult(
                agent_id=agent_id,
                runner=runner,
                stage="completed" if code == "ok" else progress.stage,
                code=code,
                ok=code == "ok",
                proxy_source=progress.proxy_source,
            ),
            text,
        )

    is_task = remote_task is not None
    key = (agent_id, runner)
    error = _preflight_error(config, is_task, key)
    if error:
        return result(error)

    # A test must never approve a tool, including on a trusted runner.
    isolated = config.model_copy(update={"trusted": False})
    service = ACPService(
        config=ACPConfig(agents={runner: isolated}),
        agent_id=agent_id,
    )
    _running.add(key)
    try:
        async with asyncio.timeout(300 if is_task else _CHECK_TIMEOUT):
            response = await service.run_turn(
                chat_id="remote-task" if is_task else "connection-check",
                agent=runner,
                cwd=str(workspace),
                prompt_blocks=[
                    {
                        "type": "text",
                        "text": remote_task
                        if is_task
                        else "Reply with exactly ACP_OK. Do not use tools.",
                    },
                ],
                on_message=_discard_update,
                progress=progress,
            )
        if not is_task:
            return result(_reply_code(response))
        if response["status"] == "permission_required":
            return result("permission_required")
        if (
            response["status"] != "completed"
            or response.get("stop_reason") != "end_turn"
        ):
            return result("ssh_incomplete")
        text = (response.get("event") or {}).get("text", "").strip()
        return result("ok", text) if text else result("empty_response")
    except Exception as exc:
        return result(await _failure_code(progress, exc))
    finally:
        try:
            await service.close_all_sessions()
        finally:
            _running.discard(key)
