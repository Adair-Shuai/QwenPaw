# -*- coding: utf-8 -*-
"""Pick a section of the checked delivery without forwarding its content."""

from __future__ import annotations

import re

from .agent_files import manuscript_blocks, report_tables


_HEADING = re.compile(r"(?m)^[ \t]*##[ \t]+(.+)$")
_NAMES = {
    "opening": {"结论", "摘要", "核心结论", "summary", "conclusion"},
    "questions": {
        "分歧与待核实项",
        "待核实项",
        "待确认问题",
        "未决问题",
        "differences and open questions",
        "open questions",
    },
    "actions": {"下一步", "后续行动", "行动建议", "next steps", "actions"},
}
_RESET = re.compile(
    r"整份|整篇|全文|完整报告|全部|所有章节|所有部分|"
    r"\b(?:(?:full|entire|whole) (?:report|document|brief)|all sections)\b",
    re.I,
)


def _select(draft, headings, name):
    matches = [
        i
        for i, h in enumerate(headings, 1)
        if h[1].strip().casefold() in _NAMES[name]
    ]
    if name == "opening" and not matches:
        lead = draft[: headings[0].start()] if headings else draft
        if any(kind == "text" for kind, _ in manuscript_blocks(lead)):
            return 0
    return matches[0] if len(matches) == 1 else -1


def lines(fragment):
    for kind, value in manuscript_blocks(fragment):
        if kind == "table":
            # A row is one assertion or one open question, not a source id.
            for row in value[1:] if len(value) > 1 else value:
                yield " · ".join(cell for cell in row if cell)
        elif kind != "title":
            yield value


def present(answer, context, edit, question, ordinal, en):
    """Persist a checked position only. Zero is the lead before heading 1."""
    draft = context.draft
    previous = context.locator.part
    if (not edit.section and _RESET.search(question)) or (
        previous is None and ordinal is None and not edit.section
    ):
        return None
    headings = list(_HEADING.finditer(draft))
    part = ordinal
    if part is None:
        part = (
            _select(draft, headings, edit.section)
            if edit.section
            else previous
        )
    answer.table = None
    if part is None or not 0 <= part <= len(headings):
        titles = " · ".join(h[1].strip() for h in headings[:10])
        answer.answer = (
            "Which section? Please name one heading."
            if en
            else "没有找到唯一匹配的部分。请指定一处标题。"
        )
        if titles:
            answer.answer += "\n" + titles
        # Asking about an invalid section must not widen an earlier focus.
        return previous
    start = headings[part - 1].start() if part else 0
    end = headings[part].start() if part < len(headings) else len(draft)
    fragment = draft[start:end]
    if edit.kind == "table":
        answer.report_tables = report_tables(fragment, en)
        answer.answer = (
            "Here is the selected section in the original wording."
            if en
            else "已按原稿列出选中的部分。"
        )
    else:
        text = list(lines(fragment))
        if edit.count:
            text = text[: edit.count + int(part > 0)]
        answer.answer = "\n".join(text)
    return part
