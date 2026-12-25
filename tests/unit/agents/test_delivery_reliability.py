# -*- coding: utf-8 -*-
"""Exercise delivery claims through the native loop, tools and transcript."""

from __future__ import annotations

import json
from types import SimpleNamespace

import pytest
from agentscope.agent import ReActConfig
from agentscope.event import TextBlockDeltaEvent, ToolResultEndEvent
from agentscope.formatter import OpenAIChatFormatter
from agentscope.message import Msg, TextBlock, ToolCallBlock, UserMsg
from agentscope.model import ChatModelBase
from agentscope.model._model_response import ChatResponse
from agentscope.tool import FunctionTool, Toolkit

from qwenpaw.agents.react_agent import QwenPawAgent
from qwenpaw.agents.tools.file_io import write_file
from qwenpaw.agents.tools.send_file import send_file_to_user
from qwenpaw.app.chats.utils import session_state_to_messages
from qwenpaw.config.config import AgentProfileConfig
from qwenpaw.config.context import (
    current_project_dir,
    current_project_dirs,
    current_workspace_dir,
)
from qwenpaw.modes.default import DefaultMode
from qwenpaw.runtime.protected_prompt import (
    PROTECTED_EXECUTION_CONTRACT_PROMPT,
)

_DATA = "well,value\nA,12\nB,18"
_REQUEST = f"请把以下两行数据导出为 out.csv 文件：\n```csv\n{_DATA}\n```"
_CLAIM = "已将数据导出为 out.csv。"
_DOWNLOAD_REQUEST = "请把这两行数据导出为 out.csv 文件，供我下载。A 井 12，B 井 18。"
_DOWNLOAD_CLAIM = "已将数据导出为 out.csv，可下载。"


class _ScriptedModel(ChatModelBase):
    """Only model decisions are scripted. Writes run on the real filesystem."""

    def __init__(self, steps, stream, answer):
        super().__init__(
            credential=None,
            model="delivery-fixture",
            parameters=ChatModelBase.Parameters(),
            stream=stream,
            context_size=32768,
        )
        self.formatter = OpenAIChatFormatter()
        self.steps = iter(steps)
        self.answer = answer
        self.calls = 0

    async def count_tokens(self, *_args, **_kwargs):
        return 500

    async def __call__(self, *args, **kwargs):
        self.calls += 1
        assert self.calls <= 8, "unbounded delivery retries"
        step = next(self.steps, "claim")
        if step == "claim":
            block = TextBlock(text=self.answer)
        elif step in {"send", "reject"}:
            arguments = {"file_path": "out.csv"}
            if step == "reject":
                arguments["required_text"] = ["not-present"]
            block = ToolCallBlock(
                id=f"send-{self.calls}",
                name="send_file_to_user",
                input=json.dumps(arguments),
            )
        else:
            target = "conflict.csv" if step == "conflict" else "out.csv"
            data = _DATA.rsplit("\n", 1)[0] if step == "short" else _DATA
            block = ToolCallBlock(
                id=f"write-{self.calls}",
                name="write_file",
                input=json.dumps({"file_path": target, "content": data}),
            )
        result = ChatResponse(content=[block], is_last=True)
        if not self.stream:
            return result

        async def chunks():
            if isinstance(block, TextBlock):
                for delta in (self.answer[:3], self.answer[3:]):
                    yield ChatResponse(
                        content=[TextBlock(text=delta)],
                        is_last=False,
                    )
            else:
                yield ChatResponse(content=[block], is_last=False)
            yield result

        return chunks()


async def _exercise(
    registry,
    root,
    steps,
    stream,
    *,
    rubric=False,
    request=_REQUEST,
    answer=_CLAIM,
    expected_calls=None,
):
    # Real outbound snapshots must live in the fixture, outside the project.
    project = root / "project"
    project.mkdir(exist_ok=True)
    workspace_dir = root / "agent"
    workspace_dir.mkdir()
    profile = AgentProfileConfig(
        id="delivery-test",
        name="delivery-test",
        workspace_dir=str(workspace_dir),
        project_dir=str(project),
    )
    if rubric:
        profile.running.loop.rubric.enabled = True
    model = _ScriptedModel(steps, stream, answer)
    workspace = SimpleNamespace(plugins=SimpleNamespace(stop_handlers=[]))
    mode = DefaultMode()
    mode.setup(workspace)
    registry.register_stop_workspace(profile.id, workspace)
    agent = QwenPawAgent(
        name=profile.name,
        model=model,
        system_prompt=PROTECTED_EXECUTION_CONTRACT_PROMPT,
        toolkit=Toolkit(
            tools=[FunctionTool(write_file), FunctionTool(send_file_to_user)],
        ),
        react_config=ReActConfig(),
        middlewares=[],
        agent_config=profile,
        workspace_dir=workspace_dir,
        request_context={"agent_id": profile.id, "session_id": "delivery"},
    )
    tokens = [
        current_workspace_dir.set(workspace_dir),
        current_project_dir.set(project),
        current_project_dirs.set(None),
    ]
    try:
        await mode.on_turn_start(
            SimpleNamespace(agent=agent, agent_config=profile),
        )
        message = UserMsg(name="user", content=[TextBlock(text=request)])
        if stream:
            events = [
                event
                async for event in agent.reply_stream(
                    inputs=message,
                    yield_final_msg=True,
                )
            ]
            final = next(e for e in reversed(events) if isinstance(e, Msg))
            live = ""
            written = False
            for event in events:
                if isinstance(event, ToolResultEndEvent):
                    written = event.state == "success"
                if isinstance(event, TextBlockDeltaEvent):
                    live += event.delta
                    if not written:
                        assert "已将数据导出" not in live
        else:
            final = await agent.reply(message)
        if expected_calls is not None:
            assert model.calls == expected_calls
        history = session_state_to_messages({"agent": agent.state_dict()})
        assert sum(m.role == "user" for m in history) == 1
        saved = "".join(
            getattr(block, "text", "") or ""
            for msg in history
            if msg.role == "assistant"
            for block in msg.content
        )
        results = [
            block.state
            for msg in agent.state.context
            for block in msg.content
            if getattr(block, "type", "") == "tool_result"
        ]
        texts = [final.get_text_content(), saved]
        if stream:
            texts.append(live)
        return texts, results
    finally:
        for token in reversed(tokens):
            token.var.reset(token)
        registry.unregister_stop_workspace(profile.id, workspace)
        await agent.close()


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
@pytest.mark.parametrize(
    "case",
    ["no_tool", "write_failed", "write_failed_recheck", "missing_row"],
)
async def test_delivery_claim_requires_evidence(
    fresh_registry,
    tmp_path,
    case,
    stream,
):
    """A repeated success claim cannot override missing or wrong output."""
    target = tmp_path / "project" / "out.csv"
    if case.startswith("write_failed"):
        target.mkdir(parents=True)
        steps = ["write"]
    elif case == "missing_row":
        steps = ["short"]
    else:
        steps = []
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        steps,
        stream,
        rubric=case == "write_failed_recheck",
    )
    if case == "missing_row":
        assert target.read_text(encoding="utf-8-sig") == "well,value\nA,12"
        assert results == ["success"]
    else:
        assert not target.is_file()
        assert results == (["error"] if steps else [])
    if case.startswith("write_failed"):
        assert all("同名文件夹" in text for text in texts)
        assert target.is_dir()
    for text in texts:
        assert text and "out.csv" in text
        assert "已将数据导出" not in text


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
@pytest.mark.parametrize("recovered", [False, True])
async def test_delivery_claim_survives_verified_write(
    fresh_registry,
    tmp_path,
    recovered,
    stream,
):
    """An earlier failed attempt must not poison the actual final result."""
    if recovered:
        (tmp_path / "project" / "conflict.csv").mkdir(parents=True)
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        ["conflict", "write"] if recovered else ["write"],
        stream,
    )
    assert results == (["error", "success"] if recovered else ["success"])
    target = tmp_path / "project" / "out.csv"
    assert target.read_text(encoding="utf-8-sig") == _DATA
    assert all(text.count(_CLAIM) == 1 for text in texts)


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
async def test_delivery_claim_can_be_repaired(
    fresh_registry,
    tmp_path,
    stream,
):
    """Only publish the verified answer, even when the first draft lied."""
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        ["claim", "write"],
        stream,
    )
    assert results == ["success"]
    target = tmp_path / "project" / "out.csv"
    assert target.read_text(encoding="utf-8-sig") == _DATA
    assert all(text.count(_CLAIM) == 1 for text in texts)
    assert all("未能确认" not in text for text in texts)


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
async def test_delivery_claim_fails_on_rejected_send(
    fresh_registry,
    tmp_path,
    stream,
):
    """A valid local file cannot make a rejected send downloadable."""
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        ["write", "reject"],
        stream,
        request=_DOWNLOAD_REQUEST,
        answer=_DOWNLOAD_CLAIM,
    )
    target = tmp_path / "project" / "out.csv"
    assert target.read_text(encoding="utf-8-sig") == _DATA
    assert results == ["success", "error"]
    assert not list((tmp_path / "agent").rglob("out.csv"))
    for text in texts:
        assert text and "out.csv" in text
        assert "已将数据导出" not in text
        assert "可下载" not in text


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
@pytest.mark.parametrize("complete", [False, True])
async def test_delivery_claim_checks_download_rows(
    fresh_registry,
    tmp_path,
    stream,
    complete,
):
    """The attachment must contain two data rows, excluding the header."""
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        ["write" if complete else "short", "send"],
        stream,
        request=_DOWNLOAD_REQUEST,
        answer=_DOWNLOAD_CLAIM,
    )
    assert results == ["success", "success" if complete else "error"]
    outbound = tmp_path / "agent" / "media" / "outbound"
    if complete:
        (snapshot,) = outbound.glob("*/data/out.csv")
        assert snapshot.read_text(encoding="utf-8-sig") == _DATA
    else:
        assert not list(outbound.glob("*/data/out.csv"))
        assert (tmp_path / "project" / "out.csv").read_text(
            encoding="utf-8-sig",
        ) == "well,value\nA,12"
    for text in texts:
        if complete:
            assert text.count(_DOWNLOAD_CLAIM) == 1
        else:
            assert text and "out.csv" in text
            assert "已将数据导出" not in text
            assert "可下载" not in text


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
async def test_write_receipt_alone_does_not_prove_download(
    fresh_registry,
    tmp_path,
    stream,
):
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        ["write"],
        stream,
        request="请导出为out.csv文件",
        answer=_DOWNLOAD_CLAIM,
        expected_calls=2,
    )
    assert results == ["success"]
    for text in texts:
        assert "尚未确认" in text
        assert _DOWNLOAD_CLAIM not in text


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
async def test_download_can_recover_after_a_content_mismatch(
    fresh_registry,
    tmp_path,
    stream,
):
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        ["short", "send", "write", "send"],
        stream,
        request=_DOWNLOAD_REQUEST,
        answer=_DOWNLOAD_CLAIM,
    )
    assert results == ["success", "error", "success", "success"]
    outbound = tmp_path / "agent" / "media" / "outbound"
    (snapshot,) = outbound.glob("*/data/out.csv")
    assert snapshot.read_text(encoding="utf-8-sig") == _DATA
    assert all(text.count(_DOWNLOAD_CLAIM) == 1 for text in texts)


@pytest.mark.asyncio
@pytest.mark.parametrize("stream", [False, True])
async def test_export_question_stays_conversational(
    fresh_registry,
    tmp_path,
    stream,
):
    """Ordinary help about exporting should not trigger verification."""
    answer = "从菜单选择导出为 CSV，输入 out.csv，导出成功后再核对内容。"
    texts, results = await _exercise(
        fresh_registry,
        tmp_path,
        [],
        stream,
        request="如何把数据导出为 out.csv 文件？请只解释步骤，不要实际写入。",
        answer=answer,
        expected_calls=1,
    )
    assert not results
    assert not list(tmp_path.rglob("out.csv"))
    assert all(text == answer for text in texts)
