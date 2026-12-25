# -*- coding: utf-8 -*-
"""Local calendar filters for Uno. Every interval is half-open."""

from __future__ import annotations

import re
from datetime import datetime, timedelta

Window = tuple[float, float]

_TIME = re.compile(
    r"(?<!\d)(?:(?P<year>\d{4})年)?(?P<month>\d{1,2})月(?P<day>\d{1,2})[日号]"
    # Chinese verbs and topics often touch both ends of a date. Restrict
    # the identifier guards to ASCII so e.g. 查询2026-02-28岩心 is a date,
    # while V2026-02-28, X-2026-02-28 and 2026-02-28.md stay intact.
    r"|(?a:(?<![\w.+/-])(?P<iso>\d{4}(?P<sep>[-/])\d{1,2}(?P=sep)\d{1,2})"
    r"(?![\w+/-]|\.\w))"
    r"|今天|今日|昨天|昨日|大前天|前天|本周|这周|上周|本月|这个月|上个月|上月"
    r"|(?:最近|过去|近)\s*(?P<days>\d+|[零〇一二两三四五六七八九十百千]+)\s*天"
    r"|\b(?:today|(?:the )?day before yesterday|yesterday|"
    r"this week|last week|this month|last month|"
    r"(?:past|last) (?P<past>\d+) days?)\b",
    re.I,
)
_BACK = re.compile(
    r"^(?:再)?(?:往前|向前|前移|前)(?:一|1)天(?:的)?(?:呢)?$"
    r"|^(?:(?:and )?(?:the )?(?:previous day|day before)|one day earlier)$",
    re.I,
)
_DAY = timedelta(days=1)
_DIGITS = {char: i for i, char in enumerate("一二三四五六七八九", start=1)}
_DIGITS["两"] = 2


class InvalidPeriod(ValueError):
    """An invalid date should never become an unfiltered numeric search."""


def _duration(value: str) -> int:
    """Keep the existing one-to-99-day limit for both numeral systems."""
    if value.isdecimal():
        if len(value) <= 2 and (days := int(value)):
            return days
        raise InvalidPeriod()
    tens, sep, units = value.partition("十")
    try:
        if not sep:
            return _DIGITS[value]
        return (10 * _DIGITS[tens] if tens else 10) + (
            _DIGITS[units] if units else 0
        )
    except KeyError as exc:
        raise InvalidPeriod() from exc


def _calendar_block(value: str, today: datetime) -> tuple[datetime, datetime]:
    if "周" in value or "week" in value:
        start = today - timedelta(days=today.weekday())
        if value in {"上周", "last week"}:
            return start - _DAY * 7, start
    else:
        start = today.replace(day=1)
        if value in {"上月", "上个月", "last month"}:
            return (start - _DAY).replace(day=1), start
    return start, today + _DAY


def _period(match: re.Match, today: datetime) -> tuple[datetime, datetime]:
    value = match[0].lower()
    if match["month"] or match["iso"]:
        try:
            if match["iso"]:
                year, month, day = match["iso"].split(match["sep"])
            else:
                year = match["year"] or today.year
                month, day = match["month"], match["day"]
            start = datetime(int(year), int(month), int(day))
            if not 1970 <= start.year <= 9998:
                raise InvalidPeriod()
        except ValueError as exc:
            raise InvalidPeriod() from exc
        return start, start + _DAY
    if value in {"昨天", "昨日", "yesterday"}:
        return today - _DAY, today
    if "前天" in value or "before yesterday" in value:
        start = today - _DAY * (3 if value == "大前天" else 2)
        return start, start + _DAY
    if any(unit in value for unit in ("周", "week", "月", "month")):
        return _calendar_block(value, today)
    days = _duration(match["days"] or match["past"] or "1")
    return today - _DAY * (days - 1), today + _DAY


def calendar_window(text: str, now: float) -> tuple[str, Window | None]:
    """Strip a supported period after protecting explicitly quoted topics."""
    found = list(_TIME.finditer(text))
    if not found:
        return text, None
    today = datetime.fromtimestamp(now).replace(
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    )
    start, end = _period(found[0], today)
    if len(found) > 1:
        a, b = found[:2]
        connector = text[a.end() : b.start()].strip().lower()
        other, until = _period(b, today)
        # Adjacent days and explicit ranges can share a single interval.
        # Never silently include the intervening days of a disjoint pair.
        continuous = connector in {"到", "至", "—", "~", "～", "to", "through"}
        adjacent = (
            connector in {"和", "及", "与", "、", ",", "，", "and"}
            and other <= end
            and start <= until
        )
        if len(found) > 2 or not (continuous or adjacent):
            raise InvalidPeriod()
        start, end = min(start, other), max(end, until)
        text = text[: a.start()].removesuffix("从") + " " + text[b.end() :]
    else:
        text = _TIME.sub(" ", text)
    try:
        return text, (start.timestamp(), end.timestamp())
    except (OSError, OverflowError, ValueError) as exc:
        raise InvalidPeriod() from exc


def previous_day(
    text: str,
    window: Window | None,
    now: float,
) -> Window | None:
    """Use the previous question's local date, including across DST."""
    if not _BACK.fullmatch(text):
        return None
    try:
        end = datetime.fromtimestamp(window[0] if window else now).replace(
            hour=0,
            minute=0,
            second=0,
            microsecond=0,
        )
        return (end - _DAY).timestamp(), end.timestamp()
    except (OSError, OverflowError, ValueError) as exc:
        raise InvalidPeriod() from exc


_COMPARE_PREVIOUS = re.compile(
    r"(?:(?:跟|和|与)(?P<day>昨天|昨日|前一天|上一天)(?:对?比|相比|比较)(?:一下)?"
    r"|(?:对比|比较)(?:一下)?(?P<target>昨天|昨日|前一天|上一天))"
    r"[，, ]*(?:(?:有(?:哪些|何|什么|啥)?|有没有)?(?:变化|不同|差异)(?:吗|呢)?|怎么样|呢)?$",
)


def compare_previous(
    text: str,
    window: Window | None,
    now: float,
) -> Window | None:
    """Carry the selected day back once. Never silently fill a wider gap."""
    match = _COMPARE_PREVIOUS.fullmatch(text)
    if not match:
        return None
    today = calendar_window("今天", now)[1]
    current = window or today
    if not current:
        raise InvalidPeriod()
    if (match["day"] or match["target"]) in {"昨天", "昨日"} and current != today:
        raise InvalidPeriod()
    earlier = previous_day("前一天", current, now)
    if earlier:
        combined = earlier[0], current[1]
        if adjacent_days(combined):
            return combined
    raise InvalidPeriod()


def adjacent_days(window: Window | None) -> bool:
    """Compare local calendar boundaries, since a day need not last 24h."""
    if not window:
        return False
    try:
        start, end = map(datetime.fromtimestamp, window)
        return (
            start
            == start.replace(
                hour=0,
                minute=0,
                second=0,
                microsecond=0,
            )
            and end == start + 2 * _DAY
        )
    except (OverflowError, OSError, ValueError):
        return False
