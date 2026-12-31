# -*- coding: utf-8 -*-
"""Uno's internal evidence and the narrower, owner-only HTTP contract."""

from typing import Annotated, Literal, NamedTuple
from unicodedata import normalize

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    model_validator,
)

AgentId = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=128),
]
Question = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=2000),
]
Topic = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=2, max_length=40),
]


def topic_key(value: str) -> str:
    """Compare local watch topics across full-width input and case changes."""
    return " ".join(normalize("NFKC", value).casefold().split())


def _ascii_part(char: str) -> bool:
    return char.isascii() and char.isalnum()


def topic_offset(value: str, phrase: str) -> int:
    """Match normalized project names without merging A2, A20 or A2.1."""
    if not phrase:
        return -1
    index = value.find(phrase)
    while index >= 0:
        end = index + len(phrase)
        inside = (
            index > 0
            and _ascii_part(phrase[0])
            and _ascii_part(value[index - 1])
        ) or (
            end < len(value)
            and _ascii_part(phrase[-1])
            and _ascii_part(value[end])
        )
        decimal = (
            phrase[-1].isdigit()
            and value[end : end + 1] == "."
            and value[end + 1 : end + 2].isdigit()
        )
        if not inside and not decimal:
            return index
        index = value.find(phrase, index + 1)
    return -1


def topic_match(value: str, phrase: str) -> bool:
    """Test already normalized text for a project or query term."""
    return topic_offset(value, phrase) >= 0


class _Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class ScopeChanged(RuntimeError):
    """Pending evidence is no longer authorized or current."""


class NoteRevision(NamedTuple):
    header: bytes
    content: bytes


class AgentSummary(_Model):
    agent_id: str
    name: str
    status: str
    chat_count: int = 0
    running_count: int = 0
    updated_at: float | None = None


class Evidence(_Model):
    kind: Literal["chat", "task", "message", "memory", "approval"]
    agent_id: str
    agent_name: str
    title: str
    excerpt: str = ""
    updated_at: float | None = None
    chat_id: str | None = None
    message_id: str | None = None
    task_id: str | None = None
    path: str | None = None
    line: int | None = None
    state: str | None = None
    role: Literal["user", "assistant"] | None = None
    approval_id: str | None = None
    expires_at: float | None = None
    score: float = Field(default=0.0, exclude=True)


class Issue(_Model):
    agent_id: str | None = None
    code: str


class Snapshot(_Model):
    """A request-local snapshot. Never serialize the ownership map."""

    agents: list[AgentSummary] = Field(default_factory=list)
    items: list[Evidence] = Field(default_factory=list)
    issues: list[Issue] = Field(default_factory=list)
    limited: bool = False
    chat_scope: dict[tuple[str, str, str, str], str] = Field(
        default_factory=dict,
        exclude=True,
        repr=False,
    )
    ready_agent_ids: set[str] = Field(default_factory=set, exclude=True)
    approval_requester_ids: set[str] = Field(
        default_factory=set,
        exclude=True,
        repr=False,
    )
    activities: list[Evidence] = Field(
        default_factory=list,
        exclude=True,
        repr=False,
    )
    # Recheck exactly the ownership records used, even if a downstream
    # approval lookup blocks after the first read. Never expose these tags.
    chat_revisions: dict[str, bytes] = Field(
        default_factory=dict,
        exclude=True,
        repr=False,
    )
    memory_revisions: dict[str, dict[str, NoteRevision]] = Field(
        default_factory=dict,
        exclude=True,
        repr=False,
    )


class Preferences(_Model):
    model_config = ConfigDict(strict=True)
    proactive: bool = True
    include_memory: bool = True
    completion_alerts: bool = False
    watch_topics: list[Topic] = Field(default_factory=list, max_length=8)
    excluded_agent_ids: list[AgentId] = Field(
        default_factory=list,
        max_length=512,
    )
    quiet_start: int | None = Field(default=None, ge=0, le=23)
    quiet_end: int | None = Field(default=None, ge=0, le=23)

    @model_validator(mode="after")
    def validate_hours(self) -> "Preferences":
        if (self.quiet_start is None) != (self.quiet_end is None) or (
            self.quiet_start is not None and self.quiet_start == self.quiet_end
        ):
            raise ValueError(
                "Quiet hours need two different hours or neither.",
            )
        if len(set(self.excluded_agent_ids)) != len(self.excluded_agent_ids):
            raise ValueError("Duplicate excluded agents.")
        topics = {topic_key(value) for value in self.watch_topics}
        if len(topics) != len(self.watch_topics) or any(
            not value.isprintable() or not any(c.isalnum() for c in value)
            for value in self.watch_topics
        ):
            raise ValueError(
                "Use distinct, printable topics with letters or numbers.",
            )
        return self


class Attention(_Model):
    id: str
    kind: Literal["approval", "failed", "timed_out", "completed", "update"]
    topic: str | None = None
    evidence: Evidence
    created_at: float


class _ScopedResult(_Model):
    scope_revision: str


class Badge(_ScopedResult):
    count: int
    quiet: bool
    attention_revision: str | None = None


class Feedback(_Model):
    action: Literal["dismiss", "snooze"]


class SettingsView(_Model):
    task_receipts: bool = False
    preferences: Preferences
    agents: dict[str, str]


class SettingsUpdate(_Model):
    expected: Preferences
    preferences: Preferences


class WatchCheck(_Model):
    checked_at: float
    topics: list[Topic]
    matched: int
    limited: bool


class Overview(_ScopedResult):
    agent_enabled: bool = True
    coordinator: bool = True
    threads_enabled: bool = True
    missions_enabled: bool = True
    projects_enabled: bool = True
    dispatch_enabled: bool = False
    # The owner's project list is never included in single-agent refreshes.
    watch_topics: list[Topic] | None = None
    watch_check: WatchCheck | None = None
    task_receipts: bool = False
    agents: list[AgentSummary]
    items: list[Evidence]
    issues: list[Issue]
    limited: bool
    attention: list[Attention]
    attention_revision: str | None = None
    generated_at: float
    proactive: bool
    include_memory: bool


RetrievalIntent = Literal[
    "overview",
    "attention",
    "updates",
    "running",
    "failed",
    "completed",
    "memory",
    "research",
    "compare",
    "value",
    "search",
]


class FollowUp(_ScopedResult):
    """Short-lived query filters, never authority, content, or consent."""

    scope_revision: str = Field(pattern=r"^[0-9a-f]{32}$")
    intent: RetrievalIntent
    query: str = Field(max_length=256)
    # None is all permitted experts. An unresolved @mention must stay empty
    # even when its original question leaves the browser's history window.
    agent_ids: list[AgentId] | None = Field(
        default=None,
        max_length=64,
    )
    window: tuple[float, float] | None = None
    literal: bool = Field(default=False, strict=True)
    notes_only: bool = Field(default=False, strict=True)
    states: list[Literal["pending", "failed", "timed_out"]] = Field(
        default_factory=list,
        max_length=3,
    )

    @model_validator(mode="after")
    def validate_window(self) -> "FollowUp":
        if self.intent == "value" and not self.query.strip():
            raise ValueError("A value lookup requires a metric.")
        # Bound dates before converting them to a local civil day.
        if self.window is not None:
            start, end = self.window
            if not -86400 <= start < end <= 253402214400:
                raise ValueError("Invalid follow-up period.")
        return self


class MissionReference(_Model):
    id: str = Field(pattern=r"^[0-9a-f]{32}$")
    version: int = Field(ge=1, le=2**53 - 1, strict=True)


class ResultTable(_Model):
    columns: list[str]
    rows: list[list[str]]


class ReportTable(ResultTable):
    caption: str
    title: str = Field(default="", exclude_if=lambda v: not v)
    introduction: list[str] = Field(
        default_factory=list,
        exclude_if=lambda v: not v,
    )
    notes: list[str] = Field(default_factory=list, exclude_if=lambda v: not v)


class Suggestion(_Model):
    """A route to a draft. No execution arguments or standing authority."""

    kind: Literal["mission", "dispatch"]
    goal: Question


class Ask(_Model):
    question: Question
    agent_ids: list[AgentId] | None = Field(
        default=None,
        min_length=1,
        max_length=64,
    )
    previous_questions: list[Question] = Field(
        default_factory=list,
        max_length=3,
    )
    follow_up: FollowUp | None = None
    context_ref: str | None = Field(default=None, max_length=16384)
    mission_ref: MissionReference | None = None
    assist: bool = Field(default=False, strict=True)
    use_model: bool = Field(default=False, strict=True)
    language: Literal["zh", "en"] = "zh"

    @model_validator(mode="after")
    def one_context(self) -> "Ask":
        if self.mission_ref and (
            self.agent_ids is not None or self.context_ref
        ):
            raise ValueError("A mission must be referenced on its own")
        return self


class WatchAction(_Model):
    id: str = Field(pattern=r"^[a-f0-9]{32}$")
    proposed_scope_revision: str = Field(pattern=r"^[a-f0-9]{32}$")
    kind: Literal["watch", "unwatch"]
    topic: Topic
    status: Literal["pending", "applied", "undone", "cancelled"]


class ActionReceipt(_ScopedResult):
    action: WatchAction
    previous_scope_revision: str
    proactive: bool


class ActionCommand(_Model):
    """All action parameters belong to the server-side proposal."""


class Answer(_ScopedResult):
    context_ref: str | None = None
    table: ResultTable | None = None
    # Keep the signed representation of pre-2.1 replies unchanged.
    report_tables: list[ReportTable] = Field(
        default_factory=list,
        exclude_if=lambda tables: not tables,
    )
    suggestion: Suggestion | None = None
    history_tag: str | None = Field(default=None, pattern=r"^[a-f0-9]{32}$")
    answer: str
    research_brief: bool = False
    action: WatchAction | None = None
    follow_up: FollowUp | None = None
    items: list[Evidence]
    issues: list[Issue]
    limited: bool
    generated_at: float
    mode: Literal["local", "model"] = "local"
    topic: str | None = None
    scoped: bool = False
    model_issue: (
        Literal[
            "MODEL_UNAVAILABLE",
            "MODEL_TIMEOUT",
            "MODEL_INVALID_RESPONSE",
        ]
        | None
    ) = None
