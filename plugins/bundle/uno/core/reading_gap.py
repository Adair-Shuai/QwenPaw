# -*- coding: utf-8 -*-
"""A conservative arithmetic check for a pair of expert readings."""

from __future__ import annotations

from decimal import Decimal
import re
from unicodedata import normalize

_COMPARE = re.compile(
    r"对比|对照|分歧|差异|差值|差距|相差|百分点|比较|"
    r"\b(?:compar\w*|discrepanc\w*|difference\w*|disagree\w*|gap)\b",
    re.I,
)
_NO_CALCULATION = re.compile(
    r"(?:不|禁止|无需|免于|别).{0,8}(?:计算|算|推导|差值|差异|差距|新增|补充|添加)"
    r"|照抄|原样|逐字|只(?:列|整理|抄|转|用|换)|"
    r"\b(?:without|no|never|verbatim|only|do not|don't)\b",
    re.I,
)
_UNCERTAIN = re.compile(
    r"[<>≈≤≥±~～‰]|约|大概|估计|估算|上下限|至少|最多|不超过|"
    r"(?:\d|%)\s*(?:[-–—至到]|\bto\b)\s*[+-]?\d|"
    r"\b(?:about|roughly|approx\w*|minimum|maximum|estimate\w*)\b",
    re.I,
)
_PERCENT = re.compile(
    r"(?<![\u3400-\u9fffA-Za-z])"
    r"(?P<label>[\u3400-\u9fff]{2,28}?|[A-Za-z][A-Za-z -]{2,36}?)"
    r"\s*(?:是|为|测得|等于|[:=]|\b(?:is|was|of|at))?\s*"
    r"(?P<number>[+-]?(?:[0-9]{1,10}(?:\.[0-9]{1,10})?|\.[0-9]{1,10}))"
    r"\s*%(?![0-9%])",
    re.I,
)


def comparison_requested(goal):
    return bool(_COMPARE.search(goal))


def _single(text):
    from .mission_tools import _readings

    text = normalize("NFKC", text).replace("−", "-").replace("*", "")
    if text.count("%") != 1 or _UNCERTAIN.search(text):
        return None
    match = _PERCENT.search(text)
    if not match:
        return None
    # Reuse the field-to-value association used for the manuscript check.
    # Reject compound qualifiers that a suffix match could erase.
    field = next(
        (label for _, label, raw in _readings(text) if "%" in raw),
        "",
    )
    if not field:
        return None
    label = match["label"].strip().casefold()
    if label != field and not (
        label.endswith(field)
        and label[: -len(field)].endswith(("项目", "记录", "实测", "复测"))
    ):
        return None
    return field, Decimal(match["number"])


def annotate(draft, inputs, goal, en):
    """Require two complete expert inputs and both readings in the draft."""
    if (
        len(inputs) != 2
        or any(packet.get("abridged") for packet in inputs)
        or not comparison_requested(goal)
        or _NO_CALCULATION.search(goal)
        or re.search(r"个百分点|percentage points?", draft, re.I)
    ):
        return draft
    readings = [_single(p["draft"]) for p in inputs]
    if not all(readings):
        return draft
    (metric, left), (other, right) = readings
    if metric != other or left == right:
        return draft
    from .mission_tools import _readings

    retained = {
        (field, Decimal(raw.strip().rstrip("%").strip()))
        for _, field, raw in _readings(draft)
        if re.fullmatch(r"[+-]?[0-9.]{1,21}\s*%", raw)
    }
    if set(readings) != retained:
        return draft
    gap = format(abs(left - right).normalize(), "f")
    note = (
        f"The {metric} readings differ by {gap} percentage points. "
        "This alone does not establish a trend."
        if en
        else f"两份记录的{metric}读数相差 {gap} 个百分点。仅凭这一差值无法判断变化趋势。"
    )
    # Do not split a native table or put the comparison under next steps.
    end = max(draft.rfind("%"), draft.rfind("％"))
    section = re.compile(r"(?m)^#{1,6}\s").search(draft, end)
    index = section.start() if section else len(draft)
    result = f"{draft[:index].rstrip()}\n\n{note}\n\n{draft[index:]}".strip()
    return result if len(result) <= 30000 else draft
