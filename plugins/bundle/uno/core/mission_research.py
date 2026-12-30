# -*- coding: utf-8 -*-
"""Editable local research requests. Keep limits with the approved topic."""

from __future__ import annotations

import re
import time

from .periods import InvalidPeriod, _TIME, calendar_window
from .review_models import ReviewError

QUOTE = re.compile(r'「[^」]+」|«[^»]+»|“[^”]+”|"[^"]+"')
_LIMIT = re.compile(
    r"只看|仅看|只查|仅查|只用|仅用|只限|仅限|限定(?:在|为)?|只要|只取|只关注|仅关注|只保留|仅保留|\bonly\b",
    re.I,
)
_SCOPED = re.compile(r"^「([^」]+)」\s*仅限\s*(.+)$")
_JOINT = re.compile(r"(?<=项目)(?:和|与|及|、|以及)(?=.+项目)")
_TAIL = re.compile(
    r"(?:[，,、\s]|和|与|及|以及|的|记录|资料|信息|数据|进度|动态|进展|情况|"
    r"\b(?:and|in|for|from|records?|data|updates?)\b)*",
    re.I,
)


def invalid_scope():
    return ReviewError(422, "UNO_MISSION_RESEARCH_SCOPE")


def scope_expression(text):
    """Only accept expressions that the shared local calendar can enforce."""
    tokens = list(_TIME.finditer(text))
    if not tokens:
        if _LIMIT.search(text):
            raise invalid_scope()
        return text, ""
    try:
        remaining, _ = calendar_window(text, time.time())
    except InvalidPeriod as exc:
        raise invalid_scope() from exc
    if re.search(
        r"不要|排除|除了?|不含|不看|不查|之前|之后|以来|以前|以后|截至",
        remaining,
    ):
        raise invalid_scope()
    return (
        _LIMIT.sub("", remaining),
        text[tokens[0].start() : tokens[-1].end()],
    )


def query_text(topic, period):
    if not topic.strip() or ("」" in topic and period):
        raise invalid_scope()
    instruction = f"「{topic}」 仅限{period}" if period else topic
    if len(instruction) > 800:
        raise invalid_scope()
    return instruction


def research_instructions(text, tail):
    """Split complete project names, never arbitrary words such as 和田."""
    topics = [m[0][1:-1].strip() for m in QUOTE.finditer(text)]
    rest, period = scope_expression(tail.strip())
    if topics:
        # A qualifier not understood here must never silently disappear.
        if not _TAIL.fullmatch(rest):
            raise invalid_scope()
    else:
        if period:
            rest = re.sub(
                r"^[的\s]+|[，,\s]+(?:的)?(?:记录|数据|资料)?$",
                "",
                rest,
            )
        topic = re.sub(
            r"(?<=项目)(?:的)?(?:进展|进度|记录|数据|资料|动态|情况)$",
            "",
            rest.strip(),
        )
        topics = _JOINT.split(topic.strip())
    return [query_text(topic.strip(), period) for topic in topics]


def research_query(instruction, reference=None):
    """Evaluate relative dates at run creation, including on later rechecks."""
    match = _SCOPED.fullmatch(instruction)
    if not match:
        if instruction.startswith("「") and "仅限" in instruction:
            raise invalid_scope()
        return instruction, None
    now = time.time() if reference is None else reference
    try:
        remaining, window = calendar_window(match[2], now)
    except InvalidPeriod as exc:
        raise invalid_scope() from exc
    if not window or remaining.strip() or not match[1].strip():
        raise invalid_scope()
    return match[1].strip(), window


def period_label(instruction):
    match = _SCOPED.fullmatch(instruction)
    return match[2] if match else ""


def check_scopes(goal, steps):
    """Reject a removed or invalid period before collecting any evidence."""
    searches = [step for step in steps if step.kind == "research"]
    if not searches:
        return
    expected = set()
    for clause in re.split(r"[；;\n]", QUOTE.sub(" ", goal)):
        if _LIMIT.search(clause) and _TIME.search(clause):
            expected.add(scope_expression(clause)[1])
    present = set()
    for step in searches:
        research_query(step.instruction)
        present.add(period_label(step.instruction))
    if expected and present != expected:
        raise invalid_scope()
