# -*- coding: utf-8 -*-
"""Tests for IM channel error passthrough and internal error masking."""

# pylint: disable=protected-access
from __future__ import annotations

from unittest.mock import AsyncMock

import pytest

from qwenpaw.app.channels.base import BaseChannel
from qwenpaw.exceptions import (
    ConfigurationException,
    ModelNotFoundException,
    ProviderError,
)
from qwenpaw.schemas import (
    AgentRequest,
    AgentResponse,
    Message,
    MessageType,
    Role,
    RunStatus,
    TextContent,
)


class _StubChannel(BaseChannel):
    """Minimal concrete channel for exercising BaseChannel error paths."""

    channel = f"feishu"

    def __init__(self, process):
        super().__init__(process=process)

    def build_agent_request_from_native(self, native_payload):
        return native_payload

    async def send(self, to_handle, text, meta=None):
        del to_handle, text, meta

    async def start(self):
        return None

    async def stop(self):
        return None


def _make_request() -> AgentRequest:
    return AgentRequest(
        session_id=f"feishu:chat-1",
        user_id=f"u1",
        channel=f"feishu",
        input=[
            Message(
                id=f"user-1",
                type=MessageType.MESSAGE,
                role=Role.USER,
                content=[TextContent(text=f"hello")],
            ),
        ],
    )


@pytest.mark.asyncio
@pytest.mark.parametrize(
    (f"exc", f"expected"),
    [
        (
            ProviderError(
                message="Bearer sk-test [dump: /tmp/secret]",
                details={"session_model_unavailable": True},
            ),
            "Error: The saved conversation model is unavailable. "
            "Run /model reset to use the agent default, "
            "or /model <provider>:<model> to switch.",
        ),
        (
            ProviderError(message="API key sk-test: upstream 401"),
            "Internal error",
        ),
        (
            ModelNotFoundException(model_name="openai/removed-model"),
            "Error: The selected model was not found. "
            "Use /model list to see available models.",
        ),
        (
            ConfigurationException(
                f"No active model configured",
                error_code=f"MODEL_NOT_CONFIGURED",
            ),
            f"Error: No active model configured",
        ),
        (
            ConfigurationException(
                f"Invalid JSON. Path: /home/user/private/agent.json",
                config_key=f"agent",
            ),
            f"Internal error",
        ),
        (
            RuntimeError(f"secret /home/user/.env path leaked"),
            f"Internal error",
        ),
    ],
)
async def test_stream_with_tracker_surfaces_actionable_errors_only(
    exc,
    expected,
):
    """IM channels surface provider/config errors without leaking internals."""
    sent_errors: list[str] = []

    async def failing_process(_request):
        err_resp = AgentResponse(
            status=RunStatus.Failed,
            error={
                f"code": f"PROVIDER_ERROR",
                f"message": f"ignored [dump: /tmp/secret.json]",
            },
        )
        err_resp.object = f"response"
        yield err_resp
        raise exc

    channel = _StubChannel(failing_process)

    async def capture_error(_request, _to_handle, err_text):
        sent_errors.append(err_text)

    channel._on_consume_error = capture_error

    with pytest.raises(type(exc)):
        _ = [
            item
            async for item in channel._stream_with_tracker(_make_request())
        ]

    assert sent_errors == [expected]
    assert all(f"[dump:" not in text for text in sent_errors)


@pytest.mark.asyncio
async def test_run_process_loop_surfaces_provider_error_and_masks_internal():
    """Direct channel loop surfaces ProviderError but masks generic errors."""
    sent_errors: list[str] = []

    provider_reply = AsyncMock(
        side_effect=ProviderError(
            message="upstream failed at https://user:secret@example.org",
            details={"session_model_unavailable": True},
        ),
    )
    internal_reply = AsyncMock(
        side_effect=ValueError("sensitive internal trace"),
    )

    async def provider_fail(request):
        yield await provider_reply(request)

    async def internal_fail(request):
        yield await internal_reply(request)

    async def capture_error(_request, _to_handle, err_text):
        sent_errors.append(err_text)

    ch1 = _StubChannel(provider_fail)
    ch1._on_consume_error = capture_error
    await ch1._run_process_loop(_make_request(), f"u1", {})

    ch2 = _StubChannel(internal_fail)
    ch2._on_consume_error = capture_error
    await ch2._run_process_loop(_make_request(), f"u1", {})

    provider_reply.assert_awaited_once()
    internal_reply.assert_awaited_once()
    assert sent_errors == [
        "Error: The saved conversation model is unavailable. "
        "Run /model reset to use the agent default, "
        "or /model <provider>:<model> to switch.",
        f"An error occurred while processing your request.",
    ]
