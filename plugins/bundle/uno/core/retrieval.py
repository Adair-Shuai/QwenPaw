# -*- coding: utf-8 -*-
"""Local query planning, bounded evidence and deterministic result ordering."""

from __future__ import annotations

import re
from collections import Counter, defaultdict, deque
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from itertools import groupby
from threading import Event
from unicodedata import normalize

from qwenpaw.app.community_report import redact_report_text
from .models import Evidence, topic_key, topic_match, topic_offset
from .table_values import table_readings
from .values import ValueTarget

Window = tuple[float, float] | None


def in_window(timestamp: float | None, window: Window) -> bool:
    """Use half-open epoch ranges so midnight belongs to just one day."""
    return window is None or (
        timestamp is not None and window[0] <= timestamp < window[1]
    )


# Extract literal anchors to use with the existing, lease-aware transcript
# reader. Keep identifiers, versions and short Chinese names intact.
_WORDS = re.compile(
    r"[\u3400-\u9fff]+(?:[-_][a-z0-9]+(?:[._-][a-z0-9]+)*|\d+(?:\.\d+)*)?"
    r"|[^\W_\u3400-\u9fff]+"
    r"(?:[._+-][^\W_\u3400-\u9fff]+)*",
)
_CODE = re.compile(r"(?:[\u3400-\u9fff]+[-_]?|[a-z])[a-z0-9._+-]*\d")
_SECTION = re.compile(
    r"(?:[东西南北](?:片区|区|段|线)|第?[一二三四五六七八九十百零]{1,5}(?:标|期))",
)
_REQUESTS = re.compile(
    r"(?:我|用户)(?:当时|此前|之前|曾经|原来)?(?:问过|提问|问了|的原话)"
    r"|\b(?:my (?:requests?|questions?)|what did i ask)\b",
)
_QUESTION = re.compile(
    r"帮我|请问|请帮忙|找一下|查询|搜索|检索|查一下|回忆一下|回忆|记得|记忆|"
    r"告诉我|上一次|上次|之前|以前|当时|最近|昨天|今天|讨论过|讨论了|提到过|"
    r"提到了|关于|有没有|怎么样|怎么|什么|如何|哪些|哪个|哪里|到底|为什么|"
    r"是否|分别|具体|相关|请|谁|我的|我们|的|吗|呢|了",
)
_FILLER = frozenset(
    "a an the is are was were how what where who why when do did does to "
    "please can you me my our we about find search remember recall last "
    "tell show from on of and for in this that has have had".split(),
)
_SECRET = re.compile(
    r"(?i)\b(?:bearer|basic)\s+[^\s,;]+|"
    r"(?:密码|口令|密钥|令牌|验证码)\s*(?:[=:：]|是|为)\s*\S+",
)
_CONTROLS = re.compile(r"[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]")
_OPAQUE_RUN = re.compile(r"[\w.+-]{256,}")
_TASK_NOTICE = re.compile(
    r"^\s*<task-notification>\s+Background task update\. "
    r"This is a system notification from the task runner,",
)
_OPEN_SECRET = re.compile(
    r"""(?i)(?:api[_-]?key|token|password|passwd|secret|密码|口令|密钥|令牌)"""
    r"""["']?\s*[:=：]\s*(?:"[^"\r\n]*|'[^'\r\n]*)$""",
)


def _mask_opaque_run(match: re.Match) -> str:
    """Avoid repeatedly scanning each boundary in a long token for email."""
    value = match.group()
    if value.count("-") + value.count("+") + value.count(".") >= 16:
        return "[REDACTED]"
    return value


def redacted_source(text: str) -> str:
    """Redact whole values before an excerpt can cut off the labels."""
    if len(text) >= 256 and any(c in text for c in "-+."):
        text = _OPAQUE_RUN.sub(_mask_opaque_run, text)
    return _SECRET.sub("[REDACTED]", redact_report_text(text))


def is_task_notice(text: str) -> bool:
    """Match the scheduler preamble, not user discussion of the XML tag."""
    return _TASK_NOTICE.match(text) is not None


def safe_text(value: object, limit: int = 240) -> str:
    """Do not serialize structured tool output into a display excerpt."""
    if not isinstance(value, str) or is_task_notice(value):
        return ""
    # Redact before abbreviating. Bound regex work even on malformed input.
    end = max(1024, limit * 2)
    prefix = value[:end]
    if len(value) > end:
        prefix = _OPEN_SECRET.sub("[REDACTED]", prefix)
    cleaned = redacted_source(prefix)
    return " ".join(_CONTROLS.sub(" ", cleaned).split())[:limit]


def _normal(text: str) -> str:
    return " ".join(normalize("NFKC", text).lower().split())


@dataclass(frozen=True)
class Query:
    """A short local plan shared across all authorized sources."""

    phrase: str
    terms: tuple[str, ...]
    anchors: tuple[str, ...]
    identifiers: tuple[str, ...] = ()
    requests: bool = False
    target: ValueTarget | None = None

    def accepts(self, value: str) -> bool:
        """Do not substitute an adjacent project, work lot or release."""
        return not self.identifiers or any(
            topic_match(value, code) for code in self.identifiers
        )

    def score(self, text: str) -> float:
        if not self.phrase or not text:
            return 0.0
        if self.target:
            value = normalize("NFKC", text).lower()
            return float(
                self.target.span(value) is not None
                or (
                    "|" in text
                    and "\n" in text
                    and next(self.table_hits(text.splitlines()), None)
                    is not None
                ),
            )
        value = _normal(text)
        if topic_match(value, self.phrase):
            return 1.0
        # A specific equipment or release ID cannot be substituted by a
        # nearby one just because both rows mention e.g. "机组" or "API".
        if not self.accepts(value):
            return 0.0
        matched = sum(topic_match(value, term) for term in self.terms)
        if not matched:
            return 0.0
        return round(0.9 * matched / len(self.terms), 5)

    def table_hits(
        self,
        lines: Sequence[str],
        *,
        start: int = 0,
        stop: Event | None = None,
    ) -> Iterator[tuple[int, str]]:
        if not (
            self.target
            and self.target.subject
            and self.target.label
            and any("|" in line for line in lines)
        ):
            return
        for index, excerpt in table_readings(
            lines,
            self.target.subject,
            self.target.label,
            start=start,
            stop=stop,
        ):
            if redacted_source(excerpt) == excerpt:
                yield index, excerpt

    def value_excerpt(
        self,
        text: str,
        *,
        stop: Event | None = None,
    ) -> tuple[str, bool]:
        """Report omitted distinct table readings within the source message."""
        if not self.target:
            return "", False
        normalized = normalize("NFKC", redacted_source(text))
        if interval := self.target.span(normalized.lower()):
            start, end = interval
            return safe_text(normalized[start:end]), False
        if "|" not in text or "\n" not in text:
            return "", False
        readings = {}
        length = 0
        for _, excerpt in self.table_hits(text.splitlines(), stop=stop):
            key = topic_key(excerpt)
            if key in readings:
                continue
            length += len(excerpt) + (2 if readings else 0)
            if length > 238 or len(readings) == 3:
                return "\n\n".join(readings.values()), True
            readings[key] = excerpt
        return "\n\n".join(readings.values()), False

    def excerpt(self, text: str) -> str:
        """Keep context around the match even on long Markdown lines."""
        if self.target:
            return self.value_excerpt(text)[0]
        if len(text) <= 240:
            return safe_text(text)
        text = redacted_source(text)
        value = text.lower()
        terms = self.identifiers or self.terms
        offsets = [topic_offset(value, term) for term in terms]
        index = min((i for i in offsets if i >= 0), default=0)
        start = max(0, index - 70)
        return ("…" if start else "") + safe_text(text[start:], 239)


def plan_query(
    text: str,
    *,
    literal: bool = False,
    numeric: bool = False,
) -> Query:
    """Recognize common question wrappers without consulting a model."""
    phrase = _normal(text[:2000])
    if not phrase:
        return Query("", (), ())
    if numeric:
        target = ValueTarget.parse(phrase)
        return Query(phrase, (target.label,), (target.label,), target=target)
    if literal:
        return Query(phrase, (phrase,), (phrase,))
    terms = []
    for part in _WORDS.findall(_QUESTION.sub(" ", phrase)):
        if part in _FILLER or part in terms:
            continue
        if len(part) == 1 and len(phrase) > 1 and not part.isdigit():
            continue
        terms.append(part)
    if not terms:
        terms = [phrase]
    # A Chinese product or topic without spaces may be inside a longer
    # question. Use two subphrases for recall, but prefer a full match.
    if len(terms) == 1 and re.fullmatch(r"[\u3400-\u9fff]{5,}", terms[0]):
        terms.extend([terms[0][:2], terms[0][-2:]])
    terms = list(dict.fromkeys(terms))[:10]
    codes = [term for term in terms if _CODE.match(term)]
    for term in terms:
        section = _SECTION.search(term)
        if section and section.start() >= 2:
            codes.append(term[: section.end()])
    anchors = sorted(terms, key=len, reverse=True)[:3]
    return Query(
        phrase,
        tuple(terms),
        tuple(anchors),
        tuple(codes),
        bool(_REQUESTS.search(phrase)),
    )


def _diverse(ordered: list[Evidence], limit: int) -> list[Evidence]:
    """Within a relevance tie alternate sources and distinct experts.

    Keep one queue per source and expert. With hundreds of notes from one
    expert, selection still compares just the head of each active queue.
    """
    agents: Counter[str] = Counter()
    kinds: Counter[str] = Counter()
    queues = defaultdict(deque)

    def priority(key):
        agent, kind = key
        return (
            kinds[kind] > 0,
            agents[agent] > 0,
            kinds[kind],
            agents[agent],
            queues[key][0][0],
        )

    files: Counter[tuple] = Counter()

    def note_order(item: Evidence):
        # The first hit of each notebook comes before repeated hits at
        # equal relevance. Expert and source mixing still happens below.
        position = 0
        if item.kind == "memory" and item.path:
            key = (item.agent_id, item.path, item.score)
            position = files[key]
            files[key] += 1
        return -item.score, position

    if any(item.kind == "memory" for item in ordered):
        ordered.sort(key=note_order)
    answer = []
    for _, group in groupby(ordered, key=lambda item: item.score):
        for position, item in enumerate(group):
            queues[item.agent_id, item.kind].append((position, item))

        while queues and len(answer) < limit:
            key = min(queues, key=priority)
            _, item = queues[key].popleft()
            answer.append(item)
            agents[item.agent_id] += 1
            kinds[item.kind] += 1
            if not queues[key]:
                del queues[key]
        if len(answer) == limit:
            break
    return answer


def ranked(
    items: list[Evidence],
    limit: int,
    *,
    search: bool,
) -> list[Evidence]:
    """Prefer exact matches, then recency. Reserve slots in the overview."""
    ordered = sorted(
        items,
        key=lambda item: (
            -item.score if search else int(item.state != "running"),
            -(item.updated_at or 0),
            item.agent_id,
            item.chat_id or item.path or "",
            -(item.line or 0),
        ),
    )
    if search:
        return _diverse(ordered, limit)
    first: dict[str, Evidence] = {}
    other = []
    for item in ordered:
        if item.agent_id in first:
            other.append(item)
        else:
            first[item.agent_id] = item
    return [*first.values(), *other][:limit]
