# -*- coding: utf-8 -*-
"""Reopen the exact cited material behind a turn, including a finished job.

Temporary conversations keep no server-side transcript. A signed locator
contains a retrieval plan and ordered source fingerprints, or a receipt key.
Neither an old locator nor the browser's rendering is evidence.
"""

from __future__ import annotations

import base64
import binascii
from dataclasses import dataclass
import secrets
from typing import Annotated

from pydantic import Field

from .models import (
    Answer,
    Ask,
    Evidence,
    FollowUp,
    MissionReference,
    Preferences,
    _Model,
)
from .planning import Plan
from .review_models import ReviewError, fingerprint
from .scope import Directory, _tag


_Index = Annotated[int, Field(ge=1, le=24)]
# Keep the existing scalar format for a single choice, including saved turns.
Focus = (
    _Index | Annotated[tuple[_Index, ...], Field(min_length=2, max_length=24)]
)


class Locator(_Model):
    filters: FollowUp | None = None
    mission: MissionReference | None = None
    sources: list[str] = Field(default_factory=list, max_length=24)
    focus: Focus | None = None
    part: int | None = Field(
        default=None,
        ge=0,
        exclude_if=lambda v: v is None,
    )

    def plan(self) -> Plan | None:
        if self.filters is None:
            return None
        p = self.filters
        return Plan(
            p.intent,
            p.query,
            p.agent_ids,
            p.window,
            literal=p.literal,
            notes_only=p.notes_only,
            states=frozenset(p.states),
        )


@dataclass
class Context:
    locator: Locator
    items: list[Evidence]
    # For non-retrieval missions use the actual checked delivery. This
    # remains local, even when the owner has enabled answer synthesis.
    draft: str = ""
    limited: bool = False


def changed() -> ReviewError:
    return ReviewError(409, "UNO_CONTEXT_CHANGED")


def _signature(payload: str, revision: str, agents: list[str] | None) -> str:
    return _tag(["uno-context-1", revision, agents, payload])


def issue(
    request: Ask,
    answer: Answer,
    filters: FollowUp | None = None,
    mission: MissionReference | None = None,
    focus: Focus | None = None,
    part: int | None = None,
) -> None:
    if not mission and (
        not filters
        or not answer.items
        or any(i.kind == "approval" for i in answer.items)
    ):
        return
    locator = Locator(
        filters=filters,
        mission=mission,
        focus=focus,
        part=part if mission and not focus else None,
        sources=[fingerprint(i) for i in answer.items],
    )
    raw = locator.model_dump_json().encode()
    payload = base64.urlsafe_b64encode(raw).decode()
    if len(payload) + 33 <= 16384:
        sign = _signature(payload, answer.scope_revision, request.agent_ids)
        answer.context_ref = sign + "." + payload


def parse(token: str, revision: str, agents: list[str] | None) -> Locator:
    signature, _, payload = token.partition(".")
    if not token.isascii() or not secrets.compare_digest(
        signature,
        _signature(payload, revision, agents),
    ):
        raise changed()
    try:
        return Locator.model_validate_json(base64.urlsafe_b64decode(payload))
    except (ValueError, binascii.Error) as exc:
        raise changed() from exc


async def delivery(
    service,
    mission: MissionReference,
    revision: str,
) -> Context:
    from .missions import Missions

    # Use precisely the same scope and dependency verification as export.
    try:
        job = await Missions(service, active=lambda: False).get(
            mission.id,
            strict=True,
        )
    except ReviewError as exc:
        if exc.status in (404, 409, 422):
            raise changed() from exc
        raise
    if (
        job.scope_revision != revision
        or job.version != mission.version
        or job.archived
        or job.status != "completed"
        or not job.steps
    ):
        raise changed()
    if job.autonomy:
        step = job.steps[job.autonomy.delivery - 1]
    else:
        step = next(
            (s for s in reversed(job.steps) if s.kind != "check"),
            job.steps[-1],
        )
    if not step.output:
        raise changed()
    # Do not treat unrelated research branches as the final document.
    inputs = {step.slot}
    for prior in reversed(job.steps):
        if prior.slot in inputs:
            inputs.update(prior.depends_on)
    evidence = {}
    for source in job.steps:
        if source.slot in inputs:
            for item in source.items:
                evidence.setdefault(fingerprint(item), item)
    items = list(evidence.values())[:24]
    return Context(
        Locator(mission=mission, sources=list(evidence)[:24]),
        items,
        draft=step.output if step.kind != "research" else "",
        limited=len(evidence) > len(items),
    )


async def resolve(
    service,
    request: Ask,
    prefs: Preferences,
    directory: Directory,
) -> Context:
    if request.mission_ref:
        return await delivery(service, request.mission_ref, directory.revision)
    if not request.context_ref:
        raise changed()
    locator = parse(request.context_ref, directory.revision, request.agent_ids)
    if locator.mission:
        context = await delivery(service, locator.mission, directory.revision)
        if locator.sources != context.locator.sources:
            raise changed()
        context.locator.focus = locator.focus
        context.locator.part = locator.part
        return context
    plan = locator.plan()
    if plan is None:
        raise changed()
    snapshot, items, limited = await service.find_sources(
        plan,
        prefs,
        directory,
    )
    directory.label_items(items)
    current = {fingerprint(i): i for i in items}
    if not locator.sources or any(k not in current for k in locator.sources):
        raise changed()
    return Context(
        locator,
        [current[k] for k in locator.sources],
        limited=limited or bool(snapshot.issues),
    )
