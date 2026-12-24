# -*- coding: utf-8 -*-
"""Check export claims before AgentScope emits text or saves it to history."""

from __future__ import annotations

import asyncio
import re
from dataclasses import replace
from pathlib import Path
from typing import Any

from agentscope.message import TextBlock
from agentscope.model import FinishedReason

from ..config.context import get_all_project_dir_paths, get_tool_base_dir
from ..turn_files.verification import DeliveryEvidence, targets_for

# These patterns select a candidate to check. They never establish success,
# the cause of failure, or a path to open.
_CLAIM = re.compile(
    r"已(?:经)?[^。！？\n]{0,60}(?:导出|保存|写入|生成|完成|创建|制作|交付|发送|上传|准备好)"
    r"|(?:导出|生成|保存|创建|制作|写入|处理|任务)(?:成功|完毕|完成|好了|好啦)"
    r"|(?:点击|可以|请|立即|可供|可直接|可)下载|下载(?:文件|链接)|已就绪"
    r"|(?:这是|这里是)(?:你|您)?(?:要的|的)?(?:文件|附件)|已备好|搞定|请查收|见附件"
    r"|\b(?:done|exported|created|saved|generated|written|attached|"
    r"successfully|completed|ready for download|download here)\b",
    re.I,
)
_BLOCKER = re.compile(
    r"失败|未能|尚未|无法|不能|未成功|未生成|未完成|未导出|需要确认|没有权限|没有生成|不可下载|"
    r"\b(?:cannot|can't|couldn't|unable|failed|not yet|not been|haven't|"
    r"not (?:created|exported|saved|generated|ready)|unsuccessful)\b",
    re.I,
)
_CLAUSES = re.compile(r"[，。！？；\n,;!?]|\.\s+")
_ATTACHMENT = re.compile(
    r"可(?:以|直接)?下载|请下载|下载链接|见附件|已(?:经)?(?:附上|发送)|"
    r"\b(?:attached|download here|ready for download)\b",
    re.I,
)


def _claims_success(text: str) -> bool:
    """A later 'if you cannot open it' does not negate an earlier claim."""
    for clause in _CLAUSES.split(text):
        match = _CLAIM.search(clause)
        if match and not _BLOCKER.search(clause):
            return True
    return False


_PROMISE = re.compile(
    r"^(?:好的[，,。！ ]*)?(?:我(?:将|会|来|先|马上|现在)|接下来(?:我将|我会))"
    r"|^(?:I will|I'll|Let me|I'm going to)\b",
    re.I,
)
_CONTINUE = (
    "The requested output has not been verified. Finish only the outstanding "
    "file work within the user's authorization, using the available tools. "
    "Check the actual result. Do not overwrite existing work or repeat a "
    "side effect. If blocked, explain why or ask for the missing input."
)


class DeliveryGuard:
    """One native request, never reused across users, replies or steers."""

    def __init__(self, evidence: DeliveryEvidence, chinese: bool):
        self.evidence = evidence
        self.chinese = chinese
        self.rechecked = False
        self.continuation = ""

    @classmethod
    def for_input(cls, inputs: Any, workspace: Path | None):
        last = inputs[-1] if isinstance(inputs, list) and inputs else inputs
        if getattr(last, "role", None) != "user":
            return None
        request = last.get_text_content() or ""
        if request.lstrip().startswith("/"):
            return None
        targets = targets_for(request)
        if not targets:
            return None
        roots = get_all_project_dir_paths() or [get_tool_base_dir()]
        if workspace:
            roots = [*roots, Path(workspace)]
        evidence = DeliveryEvidence(targets, roots)
        return cls(evidence, bool(re.search(r"[\u4e00-\u9fff]", request)))

    def _notice(self, issues: list[tuple[str, str]]) -> str:
        explanations = {
            "content": (
                "文件格式或数据未通过核对，请检查内容后再交付。",
                "Check the file format and data before delivery.",
            ),
            "assertion": (
                "文件未通过内容检查，未发送。",
                "The file failed a content check and was not sent.",
            ),
            "changed": (
                "准备附件时源文件发生变化，请核对最新版本。",
                "The source changed. Check the latest version.",
            ),
            "not_file": (
                "目标不是普通文件，请指定文件名和位置。",
                "Choose a regular file as the target.",
            ),
            "directory": (
                "这里已有同名文件夹。请换一个文件名或保存位置。",
                "A folder already has this name. Choose another name or path.",
            ),
            "permission": (
                "系统拒绝访问，请检查该位置的权限。",
                "Access was denied. Check permissions for this location.",
            ),
            "missing": (
                "未找到目标文件，请核对路径。",
                "File not found. Check the path.",
            ),
            "unconfirmed": (
                "本轮未能确认文件交付。",
                "Delivery could not be verified in this turn.",
            ),
            "send": (
                "附件发送失败，请展开对应步骤查看原因。",
                "Sending failed. Expand the send step for details.",
            ),
            "write": (
                "写入失败，请展开对应步骤查看原因。",
                "Writing failed. Expand the write step for details.",
            ),
            "attachment": (
                "已收到写入回执，尚未确认可下载的附件。",
                "A write was reported, but no attachment was confirmed.",
            ),
        }
        # A bare filename becomes a file-preview link in the chat client.
        # Quote unverified targets as labels. Only verified results may link.
        lines = []
        for name, reason in issues:
            label = f"「{name}」" if self.chinese else f'"{name}"'
            explanation = explanations[reason][0 if self.chinese else 1]
            lines.append(f"\x60{label}\x60 {explanation}")
        # Keep successful work visible when only part of a request failed.
        failed = {name for name, _ in issues}
        for target in self.evidence.targets:
            if target.label not in failed:
                prefix = "已核对" if self.chinese else "Verified"
                lines.insert(0, f"{prefix} \x60{target.label}\x60")
        if self.evidence.used_tools and not self.evidence.blocked:
            lines.append(
                "修正后可指定文件名，只重试该文件。"
                if self.chinese
                else "After fixing it, specify the file to retry.",
            )
        return "\n\n".join(lines)

    async def review(self, response: Any, *, can_continue: bool):
        interrupted = response.finished_reason == FinishedReason.INTERRUPTED
        blocks = response.content
        text = "".join(b.text for b in blocks if isinstance(b, TextBlock))
        claim = _claims_success(text)
        promise = bool(_PROMISE.search(text.strip()))
        has_calls = any(b.type == "tool_call" for b in blocks)
        if has_calls and claim:
            # Do not publish a premature claim alongside the very call
            # that still needs to execute. Keep tool arguments untouched.
            return replace(
                response,
                content=[b for b in blocks if b.type != "text"],
            )
        if has_calls or not (claim or promise):
            return response
        if not claim and (
            re.search(r"[?？]", text)
            or self.evidence.used_tools
            or _BLOCKER.search(text)
            or interrupted
        ):
            return response
        issues = await asyncio.to_thread(
            self.evidence.issues,
            attachment=bool(_ATTACHMENT.search(text)),
        )
        if not issues:
            return response
        notice = self._notice(issues)
        if interrupted:
            # AgentScope stores even the terminal frame of an aborted stream.
            # Do not turn a suppressed claim into a completed response.
            return replace(
                response,
                content=[b for b in blocks if b.type != "text"],
            )
        if (
            can_continue
            and not self.rechecked
            and not self.evidence.used_tools
            and not self.evidence.blocked
            and not _BLOCKER.search(text)
        ):
            self.rechecked = True
            self.continuation = _CONTINUE
            notice = (
                "正在核对文件并继续处理。\n\n"
                if self.chinese
                else "Checking the requested file before finishing.\n\n"
            )
        return replace(
            response,
            content=[b for b in blocks if b.type != "text"]
            + [TextBlock(text=notice)],
        )

    async def stream(self, source, *, can_continue: bool):
        """Keep reasoning and calls live. The final frame holds complete text.

        AgentScope emits only non-final chunks as deltas and persists only
        the final frame. Both must carry the same checked text.
        """
        try:
            async for chunk in source:
                if not chunk.is_last:
                    other = [b for b in chunk.content if b.type != "text"]
                    if other:
                        yield replace(chunk, content=other)
                    continue
                checked = await self.review(chunk, can_continue=can_continue)
                if checked.finished_reason != FinishedReason.INTERRUPTED:
                    text = [b for b in checked.content if b.type == "text"]
                    if text:
                        yield replace(
                            checked,
                            is_last=False,
                            content=text,
                            usage=None,
                        )
                yield checked
        finally:
            await source.aclose()
