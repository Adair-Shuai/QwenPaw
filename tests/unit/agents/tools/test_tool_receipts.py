# -*- coding: utf-8 -*-
"""Exercise real file receipts, process outcomes and media failures."""

import asyncio
import json
import os
import sys
from pathlib import Path
from unittest.mock import AsyncMock, patch

import pytest
from agentscope.agent import ReActConfig
from agentscope.formatter import OpenAIChatFormatter
from agentscope.message import (
    TextBlock,
    ToolCallBlock,
    ToolResultState,
    UserMsg,
)
from agentscope.model import ChatModelBase
from agentscope.model._model_response import ChatResponse
from agentscope.state import AgentState
from agentscope.tool import FunctionTool, Toolkit

from qwenpaw.agents.context.scroll.serialize import msg_to_entries
from qwenpaw.agents.react_agent import QwenPawAgent
from qwenpaw.agents.tools.file_io import append_file, edit_file, write_file
from qwenpaw.agents.tools.send_file import send_file_to_user
from qwenpaw.agents.tools.shell import execute_shell_command
from qwenpaw.agents.tools.view_media import (
    view_audio,
    view_image,
    view_video,
)
from qwenpaw.config.config import AgentProfileConfig
from qwenpaw.config.context import current_workspace_dir
from qwenpaw.sandbox import ExecutionResult, SandboxConfig, SandboxMode
from qwenpaw.tool_calls import ToolCoordinator, ToolCoordinatorMiddleware
from qwenpaw.utils.io_utils import run_sync_io
from qwenpaw.utils.outbound_media import stage_outbound_file

pytestmark = pytest.mark.asyncio


def _expected(target: Path, operation: str) -> dict:
    info = target.stat()
    return {
        "operation": operation,
        "path": str(target),
        "size": info.st_size,
        "mtime_ns": info.st_mtime_ns,
    }


class _SingleWrite(ChatModelBase):
    """Provide one deterministic tool call while using the actual SDK loop."""

    def __init__(self, path: Path):
        super().__init__(
            credential=None,
            model="receipt-test",
            parameters=ChatModelBase.Parameters(),
            stream=False,
        )
        self.formatter = OpenAIChatFormatter()
        self.path = path
        self.called = False

    async def count_tokens(self, *_args, **_kwargs):
        return 200

    async def __call__(self, *args, **kwargs):
        if self.called:
            return ChatResponse(content=[TextBlock(text="end")], is_last=True)
        self.called = True
        return ChatResponse(
            content=[
                ToolCallBlock(
                    id="write-1",
                    name="write_file",
                    input=json.dumps(
                        {"file_path": str(self.path), "content": "A井,12"},
                    ),
                ),
            ],
            is_last=True,
        )


@pytest.mark.parametrize("blocked", [False, True])
async def test_file_receipt_survives_coordinator_and_serialization(
    tmp_path,
    blocked,
):
    target = tmp_path / "report.csv"
    if blocked:
        target.mkdir()
    coordinator = ToolCoordinator()
    agent = QwenPawAgent(
        name="receipt-test",
        agent_config=AgentProfileConfig(
            name="receipt-test",
            id="receipt-test",
            workspace_dir=str(tmp_path),
        ),
        workspace_dir=tmp_path,
        react_config=ReActConfig(),
        request_context={"agent_id": "receipt-test", "session_id": "test"},
        system_prompt="Test a local CSV write.",
        model=_SingleWrite(target),
        toolkit=Toolkit(tools=[FunctionTool(write_file)]),
        middlewares=[ToolCoordinatorMiddleware(coordinator)],
    )
    try:
        await agent.reply(UserMsg(name="user", content="Save the CSV."))
        saved = AgentState.model_validate_json(agent.state.model_dump_json())
    finally:
        await agent.close()
    (entry,) = [
        row
        for message in saved.context
        for row in msg_to_entries(message)
        if row.kind == "tool_result"
    ]
    assert entry.tool_call_id == "write-1"
    assert entry.metadata == coordinator.get("write-1").final_response.metadata
    receipt = entry.metadata["qwenpaw_file_receipt"]
    assert receipt["path"] == str(target)
    assert receipt["operation"] == "write_file"
    if blocked:
        assert not target.is_file()
        assert entry.tool_state == "error"
        assert entry.metadata["error_code"]
        assert "size" not in receipt
    else:
        assert target.read_text(encoding="utf-8-sig") == "A井,12"
        assert entry.tool_state == "success"
        assert receipt == _expected(target, "write_file")
        assert "A井" not in json.dumps(entry.metadata, ensure_ascii=False)


async def test_each_writer_records_the_resulting_file_version(tmp_path):
    target = tmp_path / "data.csv"
    token = current_workspace_dir.set(tmp_path)
    try:
        wrote = await write_file(target.name, "well,value\nA,12")
        assert wrote.metadata["qwenpaw_file_receipt"] == _expected(
            target,
            "write_file",
        )
        assert f"{target.stat().st_size} bytes" in wrote.content[0].text
        added = await append_file(target.name, "\nB,18")
        assert added.metadata["qwenpaw_file_receipt"] == _expected(
            target,
            "append_file",
        )
        edited = await edit_file(target.name, "B,18", "B,180")
        assert edited.metadata["qwenpaw_file_receipt"] == _expected(
            target,
            "edit_file",
        )
        sent = await send_file_to_user(target.name)
        assert sent.metadata["qwenpaw_file_receipt"] == _expected(
            target,
            "send_file_to_user",
        )
        assert target.read_text(encoding="utf-8-sig").endswith("B,180")
        invalid = await edit_file(target.name, "missing", "unwanted")
        assert invalid.state == ToolResultState.ERROR
        assert invalid.metadata["error_code"] == "FILE_TEXT_NOT_FOUND"
        assert "size" not in invalid.metadata["qwenpaw_file_receipt"]
    finally:
        current_workspace_dir.reset(token)


async def test_stat_failure_does_not_turn_a_write_into_a_retry(tmp_path):
    target = tmp_path / "data.csv"

    async def stat_unavailable(function, *args, **kwargs):
        if function is os.stat:
            raise OSError("stat temporarily unavailable")
        return await run_sync_io(function, *args, **kwargs)

    with patch(
        "qwenpaw.agents.tools.file_io.run_sync_io",
        side_effect=stat_unavailable,
    ):
        result = await append_file(str(target), "single")
    assert target.read_text(encoding="utf-8-sig") == "single"
    assert result.state == ToolResultState.SUCCESS
    assert result.metadata["qwenpaw_file_receipt"] == {
        "path": str(target),
        "operation": "append_file",
    }


async def test_delivery_enforces_csv_assertions_before_staging(tmp_path):
    target = tmp_path / "data.csv"
    await write_file(str(target), "well,value\nA井,12")
    failure = await send_file_to_user(str(target), forbidden_text=["A井"])
    assert failure.state == ToolResultState.ERROR
    assert failure.metadata["error_code"] == "FILE_CONTENT_ASSERTION_FAILED"
    assert all(block.type != "data" for block in failure.content)
    sent = await send_file_to_user(str(target), required_text=["A井,12"])
    assert sent.state == ToolResultState.SUCCESS
    assert sent.metadata["qwenpaw_file_receipt"] == _expected(
        target,
        "send_file_to_user",
    )
    binary = tmp_path / "binary.bin"
    binary.write_bytes(b"not text")
    unchecked = await send_file_to_user(str(binary), forbidden_text=["bad"])
    assert unchecked.state == ToolResultState.ERROR
    assert unchecked.metadata["error_code"] == "FILE_ASSERTIONS_UNAVAILABLE"


async def test_delivery_rejects_a_source_changed_during_staging(tmp_path):
    target = tmp_path / "data.csv"
    target.write_bytes(b"original")

    async def replace_while_staging(path):
        snapshot = await stage_outbound_file(path)
        target.write_bytes(b"unverified replacement")
        return snapshot

    token = current_workspace_dir.set(tmp_path)
    try:
        with patch(
            "qwenpaw.agents.tools.send_file.stage_outbound_file",
            side_effect=replace_while_staging,
        ):
            result = await send_file_to_user(str(target))
        assert result.state == ToolResultState.ERROR
        assert result.metadata["error_code"] == "FILE_CHANGED_DURING_DELIVERY"
        assert all(block.type != "data" for block in result.content)
    finally:
        current_workspace_dir.reset(token)


@pytest.mark.parametrize(
    ("tool", "suffix"),
    [(view_image, ".png"), (view_audio, ".wav"), (view_video, ".mp4")],
)
async def test_missing_media_are_errors(tmp_path, tool, suffix):
    with patch(
        "qwenpaw.agents.tools.view_media._check_multimodal_support",
        return_value=True,
    ):
        result = await tool(str(tmp_path / ("missing" + suffix)))
    assert result.state == ToolResultState.ERROR
    assert result.metadata["error_code"] == "MEDIA_FILE_UNAVAILABLE"
    assert "does not exist" in result.content[0].text


async def test_host_timeout_has_a_distinct_receipt(tmp_path):
    executable = (
        os.getenv("COMSPEC", "cmd.exe") if os.name == "nt" else "/bin/sh"
    )
    with patch(
        "qwenpaw.agents.tools.shell.get_current_shell_command_executable",
        return_value=executable,
    ):
        result = await execute_shell_command(
            f'"{sys.executable}" -c "import time; time.sleep(5)"',
            timeout=0.3,
            cwd=tmp_path,
        )
    assert result.state == ToolResultState.ERROR
    assert result.metadata["exit_code"] == -1
    assert result.metadata["error_code"] == "SHELL_TIMEOUT"


@pytest.mark.parametrize("sandbox", [False, True])
async def test_failed_process_retains_exit_code_and_output(tmp_path, sandbox):
    config = (
        SandboxConfig(mode=SandboxMode.NONE, workspace_dir=str(tmp_path))
        if sandbox
        else None
    )
    executable = (
        os.getenv("COMSPEC", "cmd.exe") if os.name == "nt" else "/bin/sh"
    )
    with patch(
        "qwenpaw.agents.tools.shell.get_current_shell_command_executable",
        return_value=executable,
    ):
        result = await execute_shell_command(
            "echo marker && exit 7",
            sandbox_config=config,
            cwd=tmp_path,
        )
        assert result.state == ToolResultState.ERROR
        assert result.metadata["exit_code"] == 7
        assert result.metadata["error_code"] == "SHELL_NONZERO_EXIT"
        assert "marker" in result.content[0].text
        assert "exit code 7" in result.content[0].text
        similar = await execute_shell_command(
            "echo Command failed with exit code 7.",
            sandbox_config=config,
            cwd=tmp_path,
        )
        assert similar.state == ToolResultState.SUCCESS
        assert similar.metadata["exit_code"] == 0
        assert "error_code" not in similar.metadata


@pytest.mark.parametrize(
    ("outcome", "state", "code"),
    [
        (
            ExecutionResult(0, "partial", "", timed_out=True),
            ToolResultState.ERROR,
            "SHELL_TIMEOUT",
        ),
        (
            ExecutionResult(-1, "", "", sandbox_violation="blocked"),
            ToolResultState.DENIED,
            "SHELL_SANDBOX_DENIED",
        ),
    ],
)
async def test_sandbox_timeout_and_denial_take_precedence(
    tmp_path,
    outcome,
    state,
    code,
):
    config = SandboxConfig(mode=SandboxMode.NONE, workspace_dir=str(tmp_path))
    with patch(
        "qwenpaw.agents.tools.shell._execute_in_sandbox",
        AsyncMock(return_value=outcome),
    ):
        result = await execute_shell_command(
            "echo test",
            sandbox_config=config,
            cwd=tmp_path,
        )
    assert result.state == state
    assert result.metadata["error_code"] == code
    if outcome.sandbox_violation:
        assert result.metadata["sandbox_violation"] == "blocked"
    else:
        assert "partial" in result.content[0].text
        assert "timed out" in result.content[0].text
        assert "failed with exit code 0" not in result.content[0].text


async def test_sandbox_cancellation_is_interrupted(tmp_path):
    config = SandboxConfig(mode=SandboxMode.NONE, workspace_dir=str(tmp_path))
    with patch(
        "qwenpaw.agents.tools.shell._execute_in_sandbox",
        AsyncMock(side_effect=asyncio.CancelledError()),
    ):
        result = await execute_shell_command(
            "echo test",
            sandbox_config=config,
            cwd=tmp_path,
        )
    assert result.state == ToolResultState.INTERRUPTED
    assert result.metadata["error_code"] == "SHELL_CANCELLED"
    assert "cancelled" in result.content[0].text
