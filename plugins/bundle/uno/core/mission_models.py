# -*- coding: utf-8 -*-
"""Public contracts for explicitly approved, acyclic Uno work plans."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, PrivateAttr, StringConstraints, model_validator

from .models import Evidence, Question
from .review_models import JobId, ReviewData

Language = Literal["zh", "en"]
StepKind = Literal["research", "write", "synthesize", "check", "dispatch"]
StepStatus = Literal["pending", "running", "completed", "failed", "cancelled"]
MissionStatus = Literal[
    "queued",
    "running",
    "paused",
    "completed",
    "failed",
    "cancelled",
]
Slot = Annotated[int, Field(strict=True, ge=1, le=20)]
Phrase = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=80),
]
Instruction = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=800),
]


class MissionDraft(ReviewData):
    goal: Question
    language: Language = "zh"
    smart: bool = Field(default=False, strict=True)
    agent_id: str | None = Field(default=None, min_length=1, max_length=128)


class StepSpec(ReviewData):
    instruction: Instruction
    kind: StepKind
    agent_id: Annotated[
        str,
        StringConstraints(strip_whitespace=True, max_length=128),
    ]
    depends_on: list[Slot] = Field(default_factory=list, max_length=19)

    @model_validator(mode="after")
    def check_assignment(self) -> StepSpec:
        if self.kind in {"research", "dispatch"} and self.depends_on:
            raise ValueError("A search or tool instruction must stand alone")
        if self.kind != "research" and not self.agent_id:
            raise ValueError("Model work needs an assigned expert")
        if len(set(self.depends_on)) != len(self.depends_on):
            raise ValueError("Duplicate dependency")
        return self


class DispatchConfirmation(ReviewData):
    slot: Slot
    agent_id: str = Field(min_length=1, max_length=128)
    instruction: str = Field(min_length=1, max_length=800)


class AgentBinding(ReviewData):
    """Private receipt of the external model and the initiating turn."""

    model: str
    turn: str
    assignment: str
    format: Literal["docx", "md", "xlsx", "pptx"]
    agent_id: str | None


class MissionPlan(ReviewData):
    _agent_job: AgentBinding | None = PrivateAttr(default=None)
    request_id: JobId
    # One fresh opt-in per submission. Never carry this into a template.
    auto_rounds: int = Field(default=0, strict=True, ge=0, le=3, exclude=True)
    required_phrases: list[Phrase] = Field(
        default_factory=list,
        max_length=5,
        exclude=True,
    )
    # Bound atomically in a separate table. Keep 0.7 payloads readable.
    project_id: JobId | None = Field(default=None, exclude=True)
    # Only the foreground confirmation can supply this, never a planner,
    # a saved proposal or a recurring job.
    dispatch_confirmations: list[DispatchConfirmation] = Field(
        default_factory=list,
        max_length=20,
        exclude=True,
    )
    scope_revision: str = Field(min_length=1, max_length=128)
    goal: Question
    language: Language = "zh"
    steps: list[StepSpec] = Field(min_length=1, max_length=20)

    @property
    def agent_job(self) -> AgentBinding | None:
        """Internal receipt, never a client-submittable planning field."""
        return self._agent_job

    def bind_agent(self, receipt: AgentBinding) -> None:
        if self._agent_job is not None:
            raise ValueError("A task can be bound only once")
        self._agent_job = receipt

    @model_validator(mode="after")
    def check_graph(self) -> MissionPlan:
        if self.required_phrases and (
            not self.auto_rounds
            or len(set(self.required_phrases)) != len(self.required_phrases)
            or any(not term.isprintable() for term in self.required_phrases)
        ):
            raise ValueError(
                "Provide distinct literal checks for an adaptive run",
            )
        for slot, step in enumerate(self.steps, 1):
            if any(dep >= slot for dep in step.depends_on):
                raise ValueError("Dependencies must precede the step")
        return self


class MissionAction(ReviewData):
    action: Literal[
        "pause",
        "resume",
        "cancel",
        "retry",
        "archive",
        "restore",
        "guide",
        "keep",
        "amend",
    ]
    version: int = Field(strict=True, ge=1)
    step: Slot | None = None
    instruction: Instruction | None = None
    guidance: (
        Annotated[
            str,
            StringConstraints(
                strip_whitespace=True,
                min_length=1,
                max_length=600,
            ),
        ]
        | None
    ) = None

    @model_validator(mode="after")
    def check_target(self) -> MissionAction:
        if (self.action in {"retry", "amend"}) != (self.step is not None):
            raise ValueError("Only retry and amend target one step")
        if (self.action == "amend") != (self.instruction is not None):
            raise ValueError("Only amend changes an instruction")
        if (self.action == "guide") != (self.guidance is not None):
            raise ValueError("Only a guided revision takes new instructions")
        return self


Decision = Literal["finish", "revise", "inspect", "ask"]
WaitReason = Literal["input", "budget", "stalled", "capacity"]


class Checkpoint(ReviewData):
    # The explanation is a normal, revalidated step output. The history and
    # list view must never carry a second copy of potentially sensitive text.
    slot: Slot
    decision: Decision | None = None
    added: list[Slot] = Field(default_factory=list, max_length=3)
    blocked: WaitReason | None = None
    guided: bool = False
    local: bool = False


class Amendment(ReviewData):
    slot: Slot
    instruction: Instruction
    original: Instruction


class Autonomy(ReviewData):
    original_steps: Slot
    round_limit: int = Field(ge=1, le=9)
    delivery: Slot
    checkpoints: list[Checkpoint] = Field(min_length=1, max_length=10)
    kept: bool = False
    amendments: list[Amendment] = Field(default_factory=list, max_length=20)
    required_phrases: list[Phrase] = Field(default_factory=list, max_length=5)


class StepResult(ReviewData):
    output: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=30000,
        ),
    ]
    items: list[Evidence] = Field(default_factory=list, max_length=24)


class MissionRow(ReviewData):
    id: JobId
    goal: Question
    status: MissionStatus
    total: int
    completed: int
    failed: int
    created_at: float
    updated_at: float
    version: int
    archived: bool
    needs_input: bool = False
    requires_review: bool = Field(
        default=False,
        exclude_if=lambda value: not value,
    )


class MissionStep(StepSpec):
    slot: Slot
    attempt: int
    status: StepStatus
    output: str = ""
    assessment: Literal["changes_requested", "unverified"] | None = Field(
        default=None,
        exclude_if=lambda value: value is None,
    )
    items: list[Evidence] = Field(default_factory=list)
    code: str | None = None
    dispatch_id: str = ""
    task_id: str = ""
    chat_id: str = ""
    tools: list[str] = Field(default_factory=list)


class Mission(MissionRow):
    scope_revision: str
    delivery_format: Literal["docx", "xlsx", "pptx", "md"] | None = Field(
        default=None,
        exclude_if=lambda v: v is None,
    )
    language: Language
    steps: list[MissionStep]
    autonomy: Autonomy | None = None
    review_model: Literal["matched", "changed", "unavailable"] | None = None


class MissionEntry(MissionRow):
    next_run: int | None = None
    schedule_code: str | None = None


class MissionList(ReviewData):
    scope_revision: str
    missions: list[MissionEntry]
