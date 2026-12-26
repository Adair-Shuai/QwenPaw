# -*- coding: utf-8 -*-
"""Compare records without inferring agreement from titles."""

from __future__ import annotations

import re
from decimal import Decimal
from itertools import combinations, islice, zip_longest

from .models import Evidence


def _substantive(item: Evidence) -> bool:
    return bool(item.excerpt) and (
        item.kind == "memory"
        or (item.kind == "message" and item.role == "assistant")
    )


def _priority(item: Evidence):
    # A proposed value in a request must never represent the expert's view
    # if there is also an answer or a note from the same expert.
    return (
        item.role == "user",
        -item.score,
        not _substantive(item),
        -(item.updated_at or 0),
    )


def by_expert(items: list[Evidence]) -> list[Evidence]:
    """Keep a representative per expert at the front, then supporting data."""
    first = {}
    other = []
    messages = {
        (item.agent_id, item.chat_id)
        for item in items
        if item.chat_id and _substantive(item)
    }
    for item in sorted(items, key=_priority):
        if item.kind == "chat" and (item.agent_id, item.chat_id) in messages:
            continue
        if item.agent_id in first:
            other.append(item)
        else:
            first[item.agent_id] = item
    return [*first.values(), *other]


def research_sources(items: list[Evidence], limit: int) -> list[Evidence]:
    """Reserve evidence from each available source family before truncating."""
    work, tasks, notes = [], [], []
    for item in items:
        if item.kind == "memory":
            notes.append(item)
        elif item.kind == "task":
            tasks.append(item)
        else:
            work.append(item)
    rows = zip_longest(by_expert(work), by_expert(tasks), by_expert(notes))
    selected = islice((item for row in rows for item in row if item), limit)
    # Allocate across all sources first, then number them in reading order.
    return sorted(selected, key=lambda item: item.kind == "memory")


def repeated_replies(
    items: list[Evidence],
    annotations: dict[int, list[str]],
) -> dict[int, list[int]]:
    """Group identical excerpts in one conversation without losing links."""
    first: dict[tuple[str, str, str], int] = {}
    groups: dict[int, list[int]] = {}
    for index, item in enumerate(items, 1):
        if item.kind != "message" or item.role != "assistant":
            continue
        if (
            not item.chat_id
            or not item.excerpt
            or item.state
            or index in annotations
        ):
            continue
        key = item.agent_id, item.chat_id, item.excerpt
        representative = first.setdefault(key, index)
        if representative != index:
            groups.setdefault(representative, []).append(index)
    return groups


# A narrow, unambiguous pattern. Do not compare bare numbers, ranges, prices,
# dates, estimates without units, or values sharing only part of a label.
_MEASURE = re.compile(
    r"(?:^|[，,。；;：:\n])\s*"
    r"(?P<label>[\u3400-\u9fff]{2,16}?|[A-Za-z][A-Za-z \-]{1,32}?)"
    r"\s*(?:为|是|等于|[:：=]|\bis\b)\s*"
    r"(?P<number>[+\-−]?\d{1,10}(?:\.\d{1,10})?)\s*"
    r"(?P<unit>[%‰％]|℃|°C|摄氏度|kPa|MPa|GPa|Pa|mD|mg/L|ms|秒|分钟|小时)"
    r"(?=\s*(?:$|[，,。；;.!！]))",
)


def measurement_note(items: list[Evidence], en: bool) -> str | None:
    """Surface at most one pair to check, without converting units."""
    observations = {}
    for index, item in enumerate(items, 1):
        if not _substantive(item):
            continue
        for match in _MEASURE.finditer(item.excerpt):
            label, raw, unit = match.group("label", "number", "unit")
            value = Decimal(raw.replace("−", "-"))
            experts = observations.setdefault((label, unit), {})
            readings = experts.setdefault(item.agent_id, {})
            readings.setdefault(value, (raw, index))
    for (label, unit), experts in observations.items():
        # Multiple values from the same expert may describe different samples.
        # Don't choose one of them on the user's behalf.
        single = [
            next(iter(values.items()))
            for values in experts.values()
            if len(values) == 1
        ]
        for (a, (left, first)), (b, (right, second)) in combinations(
            single,
            2,
        ):
            if a == b:
                continue
            if en:
                return (
                    f"Check “{label}” — {left} {unit} [{first}] and "
                    f"{right} {unit} [{second}]. Confirm the sample and time "
                    "before drawing a conclusion."
                )
            return (
                f"请核对“{label}”的取值。两处分别记录了 {left}{unit} [{first}] "
                f"和 {right}{unit} [{second}]，可先确认对象和时间是否相同。"
            )
    return None
