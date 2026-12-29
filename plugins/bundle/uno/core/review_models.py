# -*- coding: utf-8 -*-
"""Public review receipts and the minimal private records that rebuild them."""

from __future__ import annotations

import hashlib
import json
import time
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
)

from .models import Evidence

Topic = Annotated[
    str,
    StringConstraints(strip_whitespace=True, min_length=1, max_length=128),
]
Goal = Annotated[str, StringConstraints(strip_whitespace=True, max_length=500)]
JobId = Annotated[str, Field(pattern=r"^[a-f0-9]{32}$")]
MemberStatus = Literal["planned", "running", "completed", "failed"]
ReviewStatus = Literal["planned", "running", "completed", "failed", "partial"]
Attempt = Annotated[int, Field(ge=0, strict=True)]


class ReviewData(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class ReviewPlan(ReviewData):
    topic: Topic
    goal: Goal = ""
    language: Literal["zh", "en"] = "zh"
    request_id: JobId

    @field_validator("topic")
    @classmethod
    def searchable_topic(cls, value: str) -> str:
        if not any(ch.isalnum() for ch in value) or not value.isprintable():
            raise ValueError("A review needs a searchable topic on one line")
        return value


class ReviewRetry(ReviewData):
    attempt: int = Field(ge=1, strict=True)


class ReviewArchive(ReviewData):
    archived: bool = Field(strict=True)
    expected_status: ReviewStatus
    expected_attempts: tuple[Attempt, Attempt]


class ReviewBatch(ReviewData):
    ids: tuple[JobId, JobId]

    @field_validator("ids")
    @classmethod
    def distinct_ids(cls, ids: tuple[str, str]) -> tuple[str, str]:
        if ids[0] == ids[1]:
            raise ValueError("Select two different reviews")
        return ids


class ReviewEntry(ReviewData):
    id: JobId
    topic: str
    status: ReviewStatus
    created_at: float
    archived: bool


class ReviewProgress(ReviewEntry):
    goal: str
    completed: int
    failed: int
    total: int
    attempts: tuple[Attempt, Attempt]


class ReviewArchiveReceipt(ReviewData):
    scope_revision: str
    review: ReviewProgress


class ReviewList(ReviewData):
    scope_revision: str
    reviews: list[ReviewProgress]


class MemberReceipt(ReviewData):
    slot: int
    agent_id: str
    agent_name: str
    assignment: str
    status: MemberStatus
    attempt: int
    code: str | None = None
    finding: str | None = None
    items: list[Evidence]


class Review(ReviewEntry):
    goal: str
    scope_revision: str
    members: list[MemberReceipt]
    summary: str


class ReviewBatchReceipt(ReviewData):
    scope_revision: str
    reviews: list[Review]


class StoredMember(ReviewData):
    agent_id: str
    fingerprints: list[str]
    status: MemberStatus = "planned"
    attempt: int = 0
    deadline: float = 0.0
    code: str | None = None
    # The expert selected these complete, revalidated source excerpts.
    quotes: list[int] = Field(default_factory=list)

    def expire(self, now: float) -> None:
        if self.status == "running" and self.deadline <= now:
            self.status = "failed"
            self.code = "REVIEW_INTERRUPTED"


class Record(ReviewData):
    id: JobId
    request: ReviewPlan
    created_at: float
    authority: str
    members: list[StoredMember]
    # Loaded from a separate table. Keep the strict 0.4/0.5 payload intact.
    archived: bool = Field(default=False, exclude=True)

    def entry(self) -> ReviewEntry:
        states = {member.status for member in self.members}
        status: ReviewStatus
        if "running" in states:
            status = "running"
        elif states == {"completed"}:
            status = "completed"
        elif states == {"planned"}:
            status = "planned"
        elif "completed" in states:
            status = "partial"
        else:
            status = "failed"
        return ReviewEntry(
            id=self.id,
            topic=self.request.topic,
            status=status,
            created_at=self.created_at,
            archived=self.archived,
        )

    def progress(self) -> ReviewProgress:
        return ReviewProgress(
            **self.entry().model_dump(),
            goal=self.request.goal,
            completed=sum(m.status == "completed" for m in self.members),
            failed=sum(m.status == "failed" for m in self.members),
            total=len(self.members),
            attempts=tuple(m.attempt for m in self.members),
        )

    def check_archive(self, command: ReviewArchive) -> None:
        progress = self.progress()
        if (
            progress.status == "running"
            or progress.status != command.expected_status
            or progress.attempts != command.expected_attempts
        ):
            raise ReviewError(409, "UNO_REVIEW_ARCHIVE_STALE")

    def current(self) -> Record:
        for member in self.members:
            member.expire(time.time())
        return self


class ReviewError(RuntimeError):
    def __init__(self, status: int, code: str):
        self.status = status
        self.code = code
        super().__init__(code)


def digest(value) -> str:
    return hashlib.sha256(
        json.dumps(value, sort_keys=True).encode(),
    ).hexdigest()


def fingerprint(item: Evidence) -> str:
    return digest(item.model_dump(exclude={"agent_name"}))
