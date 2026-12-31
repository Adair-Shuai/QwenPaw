# -*- coding: utf-8 -*-
"""Edit a verified answer without inferring trends from isolated values."""

from __future__ import annotations

from dataclasses import dataclass
import re

from .briefing import _day, _plain
from .comparison import measurement_note
from .continuity import Context, Focus
from .models import ResultTable


@dataclass(frozen=True)
class Edit:
    kind: str
    source: Focus | None = None
    count: int | None = None
    section: str | None = None

    @property
    def indices(self) -> tuple[int, ...]:
        if self.source is None:
            return ()
        return (self.source,) if isinstance(self.source, int) else self.source


_COUNT = r"(?:[0-9]{1,3}|[一二两三四五六七八九十]{1,3})"
_PART = re.compile(
    rf"第\s*({_COUNT})\s*(?:部分|节|章)"
    r"|\b(?:section|part|chapter)\s*#?(\d{1,3})\b",
    re.I,
)
_ORDINALS = (
    "first second third fourth fifth sixth seventh eighth ninth tenth".split()
)
_NUMBER = re.compile(
    rf"第\s*({_COUNT})\s*(?:条|点|项|行|个(?:结论|要点|来源|结果))"
    r"|\b(?:source|item|row|point)\s*#?(\d{1,3})\b|[\[【](\d{1,3})[\]】]"
    r"|(?:来源|引用)\s*#?(\d{1,3})(?![\d.%％])"
    rf"|\b({'|'.join(_ORDINALS)})"
    r"\s+(?:source|item|row|point|record|entry)\b",
    re.I,
)
_POINTS = re.compile(
    rf"({_COUNT})\s*(?:条(?!记录)|点(?=结论|意见|建议|要点)|项(?!目))"
    r"|(\d{1,2})\s+(?:bullet|point|conclusion)s?",
    re.I,
)
_TABLE = re.compile(
    r"(?:表格|列表对比|表形式|做成表|制表|成一?张?表|转成表|制成表|tabulat|\btable\b)",
    re.I,
)
_SHORT = re.compile(
    r"改写|重写|缩短|改成|改为|改短|压缩|润色|精简|简短|简洁|一句话|两句话|汇报口吻|给领导|"
    r"rewrite|rephrase|shorter|shorten|polish",
    re.I,
)
_DETAIL = re.compile(
    r"详细|展开|说细|讲细|具体点|解释|补充说明|更多细节|elaborate|more detail|expand|explain",
    re.I,
)
_SUMMARY = re.compile(
    r"结论|要点|提炼|总结|概括|归纳|摘出|整理|汇总|简报|"
    r"summari[sz]e|bullet points|key points|conclusions?",
    re.I,
)
_REFERENCE = re.compile(
    r"上[一轮面文述条个次]|前[一面文条]|刚[刚才]|这[个两些一段份条项]|它们?|该报告|"
    r"刚发|以上|原文|刚做|(?:把|将|对)这|两位专家分别|再(?:详细|具体|展开|简短|精简)|"
    r"\b(?:this|it|these|those|above|last|previous|both|that)\b",
    re.I,
)
_BARE = re.compile(
    r"(?:(?:请|给我|帮我|再|能否|可以|按|直接|一下|一份|我想|麻烦|please\s*)*)"
    r"(?:详细|展开|解释一下|具体点|整理成|做成|制成|列成|换成|转成|改写|改成|改为|写成|"
    r"缩短|简短|简洁|精简|润色|提炼|用表格|一句话|总结一下|归纳一下|分成|"
    r"more detail|elaborate|summari[sz]e|shorten|rewrite|"
    r"make a table|tabulate)",
    re.I,
)


def _number(raw: str) -> int:
    if raw.lower() in _ORDINALS:
        return _ORDINALS.index(raw.lower()) + 1
    if raw.isdecimal():
        return int(raw)
    raw = raw.replace("两", "二")
    digits = "零一二三四五六七八九"
    if raw in digits and len(raw) == 1:
        return digits.index(raw)
    left, _, right = raw.partition("十")
    if _ and len(left) <= 1 and len(right) <= 1 and "十" not in right:
        return (digits.index(left) if left else 1) * 10 + digits.index(right)
    return 0


def _selection(text: str) -> tuple[Focus | None, int | None]:
    # Keep the requested ordering and original citation numbers.
    unique = dict.fromkeys(
        _number(next(x for x in match.groups() if x))
        for match in _NUMBER.finditer(text)
    )
    source: Focus | None = None
    if unique:
        source = next(iter(unique)) if len(unique) == 1 else tuple(unique)
    points = _POINTS.search(_NUMBER.sub(" ", text))
    count = _number(points[1] or points[2]) if points else None
    return source, count


def planned_edit(
    kind: str,
    question: str,
    section: str | None = None,
) -> Edit:
    """Use the model's operation but only the owner's explicit constraints.

    The model may mistake a report or a recent task number for a source
    number. It cannot silently remove other rows or cap the summary.
    """
    source, count = _selection(question)
    return Edit(kind, source, count, section)


def edit_request(question: str, *, mission=False) -> Edit | None:
    text = question.strip(" ?？。.！!")
    if re.match(
        r"^(?:调研|搜索|检索|对照|比较|研究|search |research )",
        text,
        re.I,
    ):
        return None
    source, count = _selection(text)
    if source is None and not (mission or _REFERENCE.search(text)):
        if re.search(r"项目|课题|工程|\bproject\b", text, re.I):
            return None
        if not _BARE.match(text):
            return None
    return _edit_kind(text, source, count)


def _edit_kind(text, source, count):
    if _TABLE.search(text):
        return Edit("table", source)
    if count or _SUMMARY.search(text) or "分别说了什么" in text:
        return Edit("summary", source, count)
    if _SHORT.search(text):
        return Edit("rewrite", source)
    if _DETAIL.search(text) or source is not None:
        return Edit("detail", source)
    return None


def _entry(item, en: bool) -> str:
    if item.role == "user":
        return "User request" if en else "用户提问"
    if item.kind == "memory":
        return "Memory" if en else "记忆"
    if item.role == "assistant":
        return "Reply" if en else "专家回复"
    return item.state or item.kind


def _sentence(text, en):
    return (
        text if re.search(r"[。！？.!?…]$", text) else text + ("." if en else "。")
    )


def _paragraphs(draft):
    # Preserve attribution and units when condensing generated reports.
    if re.search(r"(?m)^[ \t]*\|.+\|[ \t]*$", draft):
        from .report_sections import lines as report_lines

        return list(report_lines(draft))
    lines = []
    for line in re.split(r"\n+|(?<=[。！？])\s*", draft):
        line = line.strip(" \t#•")
        if line and line not in lines:
            lines.append(line)
    return lines


def _rows(context, edit, en, findings):
    texts = dict(findings or ())
    rows = []
    for n, item in enumerate(context.items, 1):
        body = _plain(texts.get(n) or item.excerpt or item.title, 1000)
        rows.append(
            [f"[{n}]", _plain(item.agent_name, 80), _entry(item, en), body],
        )
    if context.draft and (
        not rows or (edit.source is None and edit.kind != "table")
    ):
        rows = [
            ["", "Report" if en else "报告", "", line]
            for line in _paragraphs(context.draft)
        ]
    return rows


def format_report(answer, context, edit, question, en):
    """Present the deliverable first. Keep the old source grid addressable."""
    if edit.indices or not context.draft:
        return None
    if edit.kind == "table" and re.search(
        r"(?:只|仅)(?:要|看|列|展示|显示|保留|整理|给我|出|用|按|有|提供|把|将)*"
        r"(?:原始|原文|原有|原)?(?:资料|记录|依据|证据|来源|数据)"
        r"|\b(?:only (?:the )?(?:raw |original )?(?:sources|records|evidence)"
        r"|(?:sources|records|evidence) only)\b",
        question,
        re.I,
    ):
        if not context.items:
            answer.table = None
            answer.answer = (
                "This report has no separate source records."
                if en
                else "这份报告没有可单独列出的来源记录。"
            )
        return None
    from .report_sections import present

    matches = list(_PART.finditer(question))
    ordinal = None
    if matches:
        ordinal = _number(matches[0][1] or matches[0][2]) or -1
        if len(matches) != 1:
            ordinal = -1
    part = present(answer, context, edit, question, ordinal, en)
    if part is not None or answer.table is None or edit.kind != "table":
        return part
    from .agent_files import report_tables

    answer.report_tables = report_tables(context.draft, en)
    if not answer.report_tables:
        return None
    message = (
        "The tables preserve the wording of the report."
        if en
        else "已按原稿转成表格，保留了原文表述。"
    )
    if context.items:
        message += (
            " Use the original source numbers for follow-up questions."
            if en
            else "可按原编号追问来源。"
        )
        if context.limited:
            message += " (partial list)" if en else "（仅列出可核对的部分）"
    else:
        answer.table = None
    answer.answer = message
    return None


def _rewrite(row, question, en):
    ref, expert, kind, body = row
    if not ref:
        return _sentence(body, en), None
    if re.search(r"(?:两|2)句|two sentences", question, re.I):
        sentences = re.split(r"(?<=[。！？])\s*|(?<=[.!?])\s+", body)
        if len([s for s in sentences if s]) >= 2:
            return f"{ref} " + _sentence(" ".join(sentences[:2]), en), None
        source = (
            f"The source is {expert} ({kind}) {ref}."
            if en
            else f"这项信息来自{expert}的{kind} {ref}。"
        )
        return _sentence(body, en) + " " + source, None
    return f"{ref} {_sentence(body, en)}", None


def _detail(context, rows, findings, note, en):
    lines = []
    if len(rows) == 1 and not findings:
        lines.append(
            (
                "There is only one verified record in this scope."
                if en
                else "当前范围内只有这一条可核对的记录，暂时没有更多细节。"
            ),
        )
    for ref, expert, kind, text in rows[:12]:
        if ref:
            item = context.items[int(ref[1:-1]) - 1]
            origin = (
                f"{item.path} · {item.line}"
                if item.path and item.line
                else item.title
            )
            day = _day(item)
            if day:
                label = "Updated" if en else "记录更新于"
                origin = f"{label} {day} · {origin}"
            lines.append(
                f"{ref} {expert} · {kind} · {_plain(origin, 110)}\n{text}",
            )
        else:
            lines.append(text)
    if note:
        lines.append(note)
    return "\n".join(lines), None


def render(
    context: Context,
    edit: Edit,
    en: bool,
    question: str,
    findings: list[tuple[int, str]] | None = None,
) -> tuple[str, ResultTable | None]:
    rows = _rows(context, edit, en, findings)
    if edit.indices:
        if not all(1 <= n <= len(rows) for n in edit.indices):
            return (
                (
                    f"Which of the {len(rows)} available entries do you mean?"
                    if en
                    else f"上一轮只有 {len(rows)} 条可核对的记录。请指定其中一条。"
                ),
                None,
            )
        rows = [rows[n - 1] for n in edit.indices]
    if not rows:
        return ("There is no text to edit." if en else "这轮没有可整理的正文。"), None
    if edit.kind == "table":
        columns = (
            ["Source", "Expert", "Type", "Record"]
            if en
            else ["来源", "专家", "类型", "记录"]
        )
        refs = " ".join(row[0] for row in rows[:24])
        label = "Records by source" if en else "按来源整理如下"
        if len(rows) > 24 or context.limited:
            label += " (partial)" if en else "（仅列出本次可核对的部分）"
        return f"{label} {refs}".strip(), ResultTable(
            columns=columns,
            rows=rows[:24],
        )
    if edit.kind == "rewrite" and len(rows) == 1:
        return _rewrite(rows[0], question, en)

    note = measurement_note(context.items, en) if not edit.source else None
    if edit.kind == "detail":
        return _detail(context, rows, findings, note, en)
    return _summary(rows, edit, note, question, en)


def _summary(rows, edit, note, question, en):
    if re.search(r"一句话|一句概括|one sentence", question, re.I):
        if note:
            # The first sentence in the note may just be a heading.
            return (
                note.replace("。两处", "，两处").replace(
                    ". Confirm",
                    ", confirm",
                ),
                None,
            )
        if len(rows) <= 3:
            parts = [
                f"{ref} {body}".strip().rstrip("。.")
                for ref, _, _, body in rows
            ]
            return _sentence((", " if en else "，").join(parts), en), None

    points = []
    for ref, expert, kind, body in rows:
        if ref:
            points.append(f"{ref} {expert} · {kind} — {body}")
        else:
            points.append(body)
    # Put the explicit discrepancy before unrelated notes and never infer
    # a time series from two different experts' observations.
    if note:
        points.insert(min(2, len(points)), note)
    count = min(edit.count, 12) if edit.count else max(5, len(edit.indices))
    if edit.count == 1 and note:
        return note, None
    output = [f"{i}. {line}" for i, line in enumerate(points[:count], 1)]
    if edit.count and edit.count > len(output):
        output.append(
            (
                f"I can support only {len(output)} points here."
                if en
                else f"在当前资料和本次展示范围内只能列出 {len(output)} 条，不补写没有依据的结论。"
            ),
        )
    return "\n".join(output), None
