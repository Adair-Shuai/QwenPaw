# -*- coding: utf-8 -*-
"""Isolation, freshness and cancellation at the native delivery boundary."""

from types import SimpleNamespace

import pytest
from agentscope.message import TextBlock, ToolCallBlock, ToolResultBlock
from agentscope.model import FinishedReason
from agentscope.model._model_response import ChatResponse

from qwenpaw.agents.delivery_guard import DeliveryGuard
from qwenpaw.agents.tools.file_io import write_file
from qwenpaw.turn_files.lifecycle import (
    begin_turn_files,
    record_delivered_file,
)
from qwenpaw.turn_files.verification import DeliveryEvidence, targets_for


@pytest.mark.parametrize(
    ("request_text", "expected"),
    [
        ("请导出为out.csv文件。", ["out.csv"]),
        ("请导出为成果.csv", ["成果.csv"]),
        ("请把 input.csv 转换为 out.xlsx", ["out.xlsx"]),
        ("convert input.csv to X.tsv", ["X.tsv"]),
        ("生成 a.csv和b.md", ["a.csv", "b.md"]),
        ("请解释如何生成 out.csv", []),
        ("不要写入 out.csv", []),
        ("生成 JSON 格式的回复，直接贴在这里。", []),
        ("写一个脚本生成 out.csv，先不要执行", []),
    ],
)
def test_output_selectors_ignore_inputs_and_advice(request_text, expected):
    assert [target.name for target in targets_for(request_text)] == expected


def observe(evidence, name, metadata, *, state="success", paired=True):
    call = ToolCallBlock(name=name, input="{}", id="call")
    result = ToolResultBlock(
        name=name,
        id="call" if paired else "unpaired",
        output="success",
        state=state,
        metadata=metadata,
    )
    evidence.observe([call, result])


@pytest.mark.asyncio
async def test_receipts_are_paired_and_match_the_current_version(tmp_path):
    evidence = DeliveryEvidence(
        targets_for("请生成 out.csv 和 b.csv"),
        [tmp_path],
    )
    file = tmp_path / "out.csv"
    result = await write_file(str(file), "a,b\n1,2")
    observe(evidence, "write_file", result.metadata, paired=False)
    assert len(evidence.issues()) == 2
    observe(evidence, "write_file", result.metadata)
    assert evidence.issues() == [("b.csv", "unconfirmed")]
    file.write_text("other content", encoding="utf-8")
    assert len(evidence.issues()) == 2
    file.unlink()
    assert len(evidence.issues()) == 2


@pytest.mark.asyncio
async def test_scope_and_exclusions_apply_before_read(tmp_path, monkeypatch):
    from qwenpaw.turn_files import scanner

    project = tmp_path / "project"
    project.mkdir()

    def forbidden(*_args):
        pytest.fail(
            "A path outside the project or excluded by policy was read",
        )

    monkeypatch.setattr(scanner, "read_file", forbidden)
    for file in (tmp_path / "out.csv", project / "credentials.json"):
        result = await write_file(str(file), "123")
        evidence = DeliveryEvidence(
            targets_for(f"请创建 {file.name}"),
            [project],
        )
        observe(evidence, "write_file", result.metadata)
        assert evidence.issues() == [(file.name, "unconfirmed")]


@pytest.mark.asyncio
async def test_shell_requires_a_fresh_change_and_send_uses_frozen_version(
    tmp_path,
):
    project = tmp_path / "project"
    project.mkdir()
    file = project / "out.csv"
    file.write_bytes(b"old")
    workspace = tmp_path / "agent"
    workspace.mkdir()
    tracker = await begin_turn_files(
        workspace_dir=workspace,
        request=SimpleNamespace(session_id="one", user_id="user", input=[]),
        agent_id="test",
        response_id="response",
        project_dirs=[project],
    )
    assert tracker is not None
    try:
        evidence = DeliveryEvidence(targets_for("导出 out.csv"), [project])
        observe(evidence, "execute_shell_command", {"exit_code": 0})
        assert evidence.issues() == [("out.csv", "unconfirmed")]
        result = await write_file(str(file), "a,b\n1,2")
        assert not evidence.issues()
        await record_delivered_file(file)
        sent = DeliveryEvidence(
            targets_for("导出 out.csv 供我下载"),
            [project],
        )
        receipt = dict(result.metadata["qwenpaw_file_receipt"])
        receipt["operation"] = "send_file_to_user"
        observe(sent, "send_file_to_user", {"qwenpaw_file_receipt": receipt})
        file.unlink()
        assert not sent.issues()
        assert evidence.issues() == [("out.csv", "unconfirmed")]
    finally:
        await tracker.finish("completed")
    assert sent.issues() == [("out.csv", "unconfirmed")]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "claim",
    [
        "已导出 out.csv。如果无法打开，请告诉我。",
        "out.csv 导出好了。",
        "Exported out.csv. If you cannot open it, please tell me.",
    ],
)
async def test_interruption_cannot_save_an_unverified_claim(tmp_path, claim):
    guard = DeliveryGuard(
        DeliveryEvidence(targets_for("生成 out.csv"), [tmp_path]),
        chinese=True,
    )
    response = ChatResponse(
        is_last=True,
        content=[TextBlock(text=claim)],
        finished_reason=FinishedReason.INTERRUPTED,
    )
    checked = await guard.review(response, can_continue=True)
    assert not checked.content
    assert checked.finished_reason == FinishedReason.INTERRUPTED
    assert not guard.continuation


@pytest.mark.asyncio
async def test_denial_is_not_a_retry_and_explanation_survives(tmp_path):
    guard = DeliveryGuard(
        DeliveryEvidence(targets_for("生成 out.csv"), [tmp_path]),
        chinese=True,
    )
    observe(guard.evidence, "write_file", {}, state="denied")
    response = ChatResponse(
        is_last=True,
        content=[TextBlock(text="无法写入 out.csv，未生成文件。")],
    )
    assert await guard.review(response, can_continue=True) is response
    response.content = [TextBlock(text="已生成 out.csv。")]
    checked = await guard.review(response, can_continue=True)
    assert "已生成" not in checked.content[0].text
    assert not guard.continuation
