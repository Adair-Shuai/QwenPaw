# -*- coding: utf-8 -*-
"""
Visible user input from Console's historical expert coordination requests.
"""

import re


_HEADER = re.compile(
    r"^(?:/[\w-]+ )?(?:以下请求包含明确的多智能体指派。你是当前任务的协调者。"
    r"|用户要求你与指定 Agent 共同协作。你是当前任务的协调者和最终答复者。)\n总体任务：",
    re.ASCII,
)
_ASSIGNMENTS = "\n指派顺序：\n"
_FIRST_ASSIGNMENT = re.compile(
    _ASSIGNMENTS + r"(?=1\. @[^\n]+（agent_id: [^\n]+）\n   分工：)",
)
_EXECUTION = "\n执行要求：\n- 必须使用 chat_with_agent "
_ORIGINAL = "\n- 所有指派完成后，由你汇总结果、核对衔接关系并向用户给出最终答复。\n用户原始请求："


def has_coordination_header(text: str) -> bool:
    return _HEADER.match(text) is not None


def visible_user_text(text: str) -> str:
    """
    Unwrap only the complete known format, matching readOrchestrationPrompt.ts.
    """
    header = _HEADER.match(text)
    if not header:
        return text
    first = _FIRST_ASSIGNMENT.search(text, header.end())
    if not first:
        return text
    end = text.find(_EXECUTION, first.end())
    if end < 0:
        return text
    first_boundary = text.find(_ORIGINAL, end)
    if first_boundary < 0:
        return text
    marker = first_boundary
    while marker >= 0:
        original_start = marker + len(_ORIGINAL)
        start = header.end() + len(text) - original_start
        if start < marker and _FIRST_ASSIGNMENT.match(text, start):
            original = text[original_start:]
            if text.startswith(original, header.end()) and (
                text.rfind(_EXECUTION, start, marker) >= 0
            ):
                return original
        marker = text.find(_ORIGINAL, original_start)
    return text[first_boundary + len(_ORIGINAL) :]
