# -*- coding: utf-8 -*-
"""Read explicit scalar observations from simple Markdown data tables."""

from __future__ import annotations

import re
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from threading import Event
from unicodedata import normalize


_PROJECT = {"项目", "项目名", "项目名称", "project", "project name"}
_SUBJECT = _PROJECT | {
    "区块",
    "区块名称",
    "井号",
    "井名",
    "样品",
    "样品编号",
    "well",
    "well id",
    "sample",
    "sample id",
}
_UNIT = (
    r"%|‰|°C|K|Pa|kPa|MPa|GPa|bar|mD|D|mm|cm|m|km|m2|m3|"
    r"kg|t|g/cm3|mg/L|m3/d|天|日|小时|分钟|秒|元|万元|亿元"
)
_LABEL = re.compile(r"(.+?)\s*\(([^()]*)\)")
_UNIT_PATTERN = re.compile(_UNIT)
_READING = re.compile(
    rf"[+\-−]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+\-]?\d+)?\s*({_UNIT})?",
)
_FENCE = re.compile(r"^`{3,}|^~{3,}")
_RULE = re.compile(r":?-{3,}:?")


def _cells(line: str) -> list[str]:
    # Escaped pipes and inline code have different Markdown boundaries.
    # Leave those tables to the original document viewer.
    if (
        "|" not in line
        or len(line) > 2000
        or "\\" in line
        or "`" in line
        or line.startswith(("    ", "\t"))
    ):
        return []
    cells = line.strip().removeprefix("|").removesuffix("|").split("|")
    return [cell.strip() for cell in cells] if 2 <= len(cells) <= 32 else []


@dataclass(frozen=True)
class _Columns:
    headings: list[str]
    subject: int
    metric: int
    unit: str

    @classmethod
    def find(cls, headings: list[str], label: str) -> _Columns | None:
        subjects = []
        metrics = []
        for index, heading in enumerate(headings):
            value = normalize("NFKC", heading)
            if value.lower() in _SUBJECT:
                subjects.append(index)
            unit = ""
            if named := _LABEL.fullmatch(value):
                value, unit = named.groups()
            if value.strip().lower() == label:
                metrics.append((index, unit))
        if len(subjects) != 1 or len(metrics) != 1:
            return None
        metric, unit = metrics[0]
        unit = unit.strip()
        if metric == subjects[0] or (
            unit and not _UNIT_PATTERN.fullmatch(unit)
        ):
            return None
        return cls(headings, subjects[0], metric, unit)

    def excerpt(self, cells: list[str], subject: str) -> str:
        name, reading = cells[self.subject], cells[self.metric]
        actual = normalize("NFKC", name).lower()
        if normalize("NFKC", self.headings[self.subject]).lower() in _PROJECT:
            actual = actual.removesuffix("项目")
            subject = subject.removesuffix("项目")
        if not actual or actual != subject:
            return ""
        value = _READING.fullmatch(normalize("NFKC", reading))
        if not value or (self.unit and value[1] and value[1] != self.unit):
            return ""
        # Quote only the selected cells. In particular, don't expose another
        # measurement or a confidential column when presenting this reading.
        excerpt = (
            f"| {self.headings[self.subject]} | "
            f"{self.headings[self.metric]} |\n"
            f"| --- | --- |\n| {name} | {reading} |"
        )
        return excerpt if len(excerpt) <= 238 else ""


def table_readings(
    lines: Sequence[str],
    subject: str,
    label: str,
    *,
    start: int = 0,
    stop: Event | None = None,
) -> Iterator[tuple[int, str]]:
    """Yield zero-based source rows. Bind each value to its own table."""
    previous: list[str] = []
    columns = None
    fence = ""
    comment = False
    for index in range(start, len(lines)):
        if stop is not None and stop.is_set():
            return
        line = lines[index]
        stripped = line.lstrip(" ")
        if fence:
            closing = stripped.rstrip()
            if closing.startswith(fence) and not closing.strip(fence[0]):
                fence = ""
            continue
        if comment or "<!--" in line:
            if "<!--" in line or "-->" in line:
                comment = line.rfind("<!--") > line.rfind("-->")
            previous, columns = [], None
            continue
        if opening := _FENCE.match(stripped):
            fence = opening[0]
            previous, columns = [], None
            continue
        cells = _cells(line)
        if not cells:
            previous, columns = [], None
            continue
        if len(previous) == len(cells) and all(
            _RULE.fullmatch(c) for c in cells
        ):
            columns = _Columns.find(previous, label)
        elif columns is not None:
            if len(columns.headings) != len(cells):
                columns = None
            elif excerpt := columns.excerpt(cells, subject):
                yield index, excerpt
        previous = cells


def display_reading(excerpt: str) -> str:
    """Render the selected cells inline when writing the local answer."""
    if "\n| --- | --- |\n" not in excerpt:
        return excerpt
    readings = []
    for fragment in excerpt.split("\n\n"):
        heading, _, row = fragment.partition("\n| --- | --- |\n")
        headings, cells = _cells(heading), _cells(row)
        if len(headings) != 2 or len(cells) != 2:
            return excerpt
        readings.append(f"{cells[0]} · {headings[1]} = {cells[1]}")
    return " / ".join(readings)
