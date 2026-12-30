# -*- coding: utf-8 -*-
"""Coordinate evidence, attention and optional model calls for one owner."""

from __future__ import annotations

import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from functools import partial
from typing import Any

from ..bridge import dispatch
from ..bridge.tasks import task_store
from . import continuity, sources, synthesis
from .coordinator import Coordinator, clock_answer
from .briefing import ANSWER_LIMIT, evidence_for, local_answer
from .check_in import check_in_answer, is_check_in
from .models import (
    Answer,
    Ask,
    Attention,
    Badge,
    Evidence,
    Feedback,
    FollowUp,
    Overview,
    Preferences,
    ScopeChanged,
    SettingsUpdate,
    SettingsView,
    Snapshot,
)
from .periods import InvalidPeriod, adjacent_days
from .planning import Plan, is_help, plan_question, research_subject
from .proactive import ProactiveEngine, is_quiet
from .retrieval import plan_query, safe_text
from .scope import Directory, attention_revision, display_names
from .state import SNOOZE_SECONDS, UnoState
from .watch_requests import watch_request
from .watch_service import WatchService


def _topic(plan: Plan, items: list[Evidence]) -> str | None:
    # Never generate a new search from an answer or a raw source passage.
    text = plan.query
    if not (items and 2 <= len(text) <= 64):
        return None
    if not all(c.isalnum() or c in " _-+." for c in text):
        return None
    if not any(c.isalnum() for c in text) or safe_text(text) != text:
        return None
    # The expand-to-all button quotes this phrase literally. A fuzzy match
    # alone cannot justify a shortcut that would immediately return no hits.
    exact = plan_query(text, literal=True)
    if any(
        exact.score(item.excerpt)
        or (item.kind != "memory" and exact.score(item.title))
        for item in items
    ):
        return text
    return None


def _follow_up(
    plan: Plan,
    directory: Directory,
    *,
    retained=False,
) -> FollowUp | None:
    # A restored page may start in the middle of the user's topic.
    # Only carry search filters. No source text or model output.
    if (plan.history < 2 and not retained) or plan.intent == "help":
        return None
    if plan.agent_ids is not None and len(plan.agent_ids) > 64:
        return None
    if safe_text(plan.query, 256) != plan.query:
        return None
    if plan.window and plan.window[0] < -86400:
        return None
    return FollowUp(
        scope_revision=directory.revision,
        intent=plan.intent,
        query=plan.query,
        agent_ids=plan.agent_ids,
        window=plan.window,
        literal=plan.literal,
        notes_only=plan.notes_only,
        states=sorted(plan.states),
    )


class StaleNotice(RuntimeError):
    """A reminder expired or was already handled on another device."""


@dataclass(frozen=True)
class Owner:
    name: str
    authenticated: bool

    @property
    def scope(self) -> str:
        return (
            f"account:{self.name}" if self.authenticated else "local:default"
        )


class UnoService:
    """One request at a time. Never retain prior questions or source bodies."""

    def __init__(
        self,
        owner: Owner,
        manager: Any,
        state: UnoState,
        *,
        watch_monitor=None,
        verify_owner: Callable[[], Awaitable[None]] | None = None,
    ):
        self.owner = owner
        self.manager = manager
        self.state = state
        self.engine = ProactiveEngine(state)
        self.verify_owner = verify_owner
        self.watch_monitor = watch_monitor
        self.watches = WatchService(
            owner.scope,
            manager,
            state,
            self.verify_access,
        )

    async def verify_access(self) -> None:
        if self.verify_owner:
            await self.verify_owner()

    async def settings(self) -> SettingsView:
        prefs = await self.state.settings(self.owner.scope)
        names = await sources.directory(self.manager)
        await self.verify_access()
        return SettingsView(
            preferences=prefs,
            agents=display_names(names),
            task_receipts=task_store is not None,
        )

    async def update(self, update: SettingsUpdate) -> Preferences:
        # Removing an unavailable expert's exclusion silently is unsafe.
        # Only change experts presently offered by the host directory.
        before = set(update.expected.excluded_agent_ids)
        after = set(update.preferences.excluded_agent_ids)
        if before != after:
            if (before ^ after) - (
                await sources.directory(self.manager)
            ).keys():
                raise ScopeChanged()
        await self.verify_access()
        return await self.state.save_settings(
            self.owner.scope,
            update.preferences,
            expected=update.expected,
        )

    async def _check(self, expected: Preferences) -> None:
        if await self.state.settings(self.owner.scope) != expected:
            raise ScopeChanged()
        await self.verify_access()

    async def _collect(
        self,
        preferences: Preferences,
        *,
        ids: list[str] | None = None,
        query: str = "",
        metadata_only: bool = False,
        memory_only: bool = False,
        include_approvals: bool = False,
        window: tuple[float, float] | None = None,
        literal: bool = False,
        numeric: bool = False,
        research: bool = False,
        limit: int = 40,
        initial_profiles: dict[str, sources.Profile] | None = None,
    ) -> Snapshot:
        if ids == []:
            return Snapshot()
        return await sources.collect(
            self.manager,
            owner=self.owner.name,
            query=query,
            agent_ids=ids,
            include_memory=preferences.include_memory,
            limit=limit,
            excluded_agent_ids=frozenset(preferences.excluded_agent_ids),
            metadata_only=metadata_only,
            memory_only=memory_only,
            include_approvals=include_approvals,
            window=window,
            literal=literal,
            numeric=numeric,
            research=research,
            initial_profiles=initial_profiles,
        )

    async def _directory(self, prefs: Preferences) -> Directory:
        return await Directory.read(self.manager, self.owner.scope, prefs)

    async def verified_directory(self, prefs: Preferences) -> Directory:
        """Load the visible roster and confirm access before returning it."""
        directory = await self._directory(prefs)
        await self._check(prefs)
        return directory

    async def _check_snapshot(
        self,
        prefs: Preferences,
        directory: Directory,
        snapshot: Snapshot,
    ) -> None:
        # Approval lookups and feedback reads can outlive access to an
        # expert or a root chat. Never label older evidence with a newer
        # directory revision, even when a badge would have the same count.
        current = await Directory.read(
            self.manager,
            self.owner.scope,
            prefs,
            chat_revisions=snapshot.chat_revisions,
            memory_revisions=snapshot.memory_revisions,
        )
        if (
            directory.revision != current.revision
            or not snapshot.chat_revisions.keys() <= current.names.keys()
            or not snapshot.memory_revisions.keys() <= current.names.keys()
            or any(a.agent_id not in current.names for a in snapshot.agents)
        ):
            raise ScopeChanged()
        await self._check(prefs)

    async def review_materials(
        self,
        topic: str | None,
        ids=None,
        *,
        window=None,
    ):
        """Read exactly the current owner's sources for a project review."""
        (materials,) = await self.review_sources([(topic, ids)], window=window)
        return materials

    async def review_sources(self, requests, *, window=None):
        """Check all requested packets against the same owner and directory."""
        from .review_evidence import Materials

        prefs = await self.state.settings(self.owner.scope)
        profiles = await sources.profile_directory(
            self.manager,
            frozenset(prefs.excluded_agent_ids),
        )
        directory = Directory.from_profiles(self.owner.scope, prefs, profiles)
        if len(requests) == 1 and requests[0][0] is None:
            await self._check(prefs)
            return [Materials(directory, profiles, prefs.include_memory, [])]
        snapshots = []
        for topic, ids in requests:
            snapshots.append(
                await self._collect(
                    prefs,
                    query=topic,
                    ids=ids,
                    window=window,
                    literal=True,
                    research=True,
                    limit=72,
                ),
            )
        # A later search may outlive an earlier note or chat permission.
        # Recheck each snapshot after all reads before allowing either job.
        for snapshot in snapshots:
            await self._check_snapshot(prefs, directory, snapshot)
            directory.label_items(snapshot.items)
        return [
            Materials(directory, profiles, prefs.include_memory, s.items)
            for s in snapshots
        ]

    async def work_snapshot(
        self,
        prefs: Preferences,
        *,
        agent_ids: list[str] | None = None,
        metadata_only: bool = False,
        watched_only: bool = False,
    ) -> tuple[Directory, Snapshot, list[Attention]]:
        # The full catalog already loaded the initial profiles. Retain only
        # those labels and roots for the duration of this request, and still
        # compare against a fresh directory after all source/approval reads.
        initial: dict[str, sources.Profile] = {}
        directory = (
            await self._directory(prefs) if agent_ids is not None else None
        )
        snapshot = await self._collect(
            prefs,
            ids=agent_ids,
            include_approvals=prefs.proactive and not metadata_only,
            metadata_only=metadata_only,
            initial_profiles=initial,
        )
        if directory is None:
            directory = (
                Directory.from_profiles(self.owner.scope, prefs, initial)
                if initial
                else await self._directory(prefs)
            )
        attention = await self.engine.attention(
            self.owner.scope,
            snapshot,
            prefs,
            watched_only=watched_only,
        )
        await self._check_snapshot(prefs, directory, snapshot)
        return directory, snapshot, attention

    async def overview(self, agent_id: str | None) -> Overview:
        prefs = await self.state.settings(self.owner.scope)
        directory, snapshot, attention = await self.work_snapshot(
            prefs,
            agent_ids=[agent_id] if agent_id else None,
        )
        watch_check = None
        if agent_id is None and self.watch_monitor is not None:
            watch_check = await self.watch_monitor.report(
                self,
                directory,
                prefs,
                attention,
                partial=bool(snapshot.limited or snapshot.issues),
            )
            if watch_check is not None:
                await self._check(prefs)
        directory.label_overview(snapshot, attention)
        return Overview(
            watch_topics=prefs.watch_topics if agent_id is None else None,
            watch_check=watch_check,
            task_receipts=task_store is not None,
            dispatch_enabled=dispatch.supported(),
            scope_revision=directory.revision,
            attention_revision=(
                attention_revision(attention) if agent_id is None else None
            ),
            agents=snapshot.agents,
            items=snapshot.items,
            issues=snapshot.issues,
            limited=snapshot.limited,
            attention=attention,
            generated_at=time.time(),
            proactive=prefs.proactive,
            include_memory=prefs.include_memory,
        )

    async def badge(self) -> Badge:
        prefs = await self.state.settings(self.owner.scope)
        if not prefs.proactive or is_quiet(prefs):
            directory = await self._directory(prefs)
            await self._check(prefs)
            return Badge(
                count=0,
                quiet=True,
                scope_revision=directory.revision,
            )
        directory, _, notices = await self.work_snapshot(
            prefs,
            metadata_only=True,
        )
        return Badge(
            count=len(notices),
            quiet=False,
            scope_revision=directory.revision,
            attention_revision=attention_revision(notices),
        )

    async def feedback(self, notice_id: str, body: Feedback) -> None:
        prefs = await self.state.settings(self.owner.scope)
        if not prefs.proactive:
            raise ScopeChanged()
        _, _, notices = await self.work_snapshot(prefs, metadata_only=True)
        found = next((item for item in notices if item.id == notice_id), None)
        if found is None:
            raise StaleNotice()
        expiry = found.evidence.expires_at
        if body.action == "snooze" and expiry is not None:
            if expiry <= time.time() + SNOOZE_SECONDS:
                raise StaleNotice()
        await self.state.feedback(self.owner.scope, notice_id, body.action)

    async def find_sources(
        self,
        plan: Plan,
        prefs: Preferences,
        directory: Directory,
    ) -> tuple[Snapshot, list[Evidence], bool]:
        metadata = plan.intent in {
            "attention",
            "updates",
            "running",
            "failed",
            "completed",
        }
        if plan.intent == "research" and not plan.query:
            await self._check(prefs)
            return Snapshot(), [], False
        limit = 200 if plan.window or plan.intent == "compare" else 40
        snapshot = await self._collect(
            prefs,
            ids=plan.agent_ids,
            query=plan.query,
            metadata_only=metadata,
            memory_only=plan.memory_only,
            include_approvals=plan.intent == "attention",
            window=plan.window,
            literal=plan.literal,
            numeric=plan.intent == "value",
            research=plan.intent == "research",
            limit=ANSWER_LIMIT if plan.intent == "research" else limit,
        )
        attention: list[Attention] = []
        if plan.intent in {"attention", "updates"}:
            # Turning off interruptions does not prevent an explicit review.
            attention = await self.engine.attention(
                self.owner.scope,
                snapshot,
                prefs.model_copy(
                    update={"proactive": True, "completion_alerts": False},
                ),
                explicit_review=True,
            )
        items, limited = evidence_for(plan, snapshot, attention)
        await self._check_snapshot(prefs, directory, snapshot)
        return snapshot, items, limited

    async def _quick_answer(self, request, prefs, directory):
        if is_check_in(request.question):
            fresh, snapshot, notices = await self.work_snapshot(
                prefs,
                agent_ids=request.agent_ids,
                metadata_only=True,
            )
            if directory.revision != fresh.revision:
                raise ScopeChanged()
            fresh.label_items([n.evidence for n in notices])
            return check_in_answer(fresh, snapshot, notices, prefs, request)
        requested = (
            watch_request(request)
            if research_subject(request.question) is None
            else None
        )
        if requested:
            return await self.watches.answer(
                requested,
                request,
                prefs,
                directory,
            )
        if is_help(request.question):
            return Answer(
                scope_revision=directory.revision,
                answer=(
                    "I'm Uno. I can summarize your experts' work, look up "
                    "decisions in chats and memory, and flag approvals "
                    "or failed runs. Try “Compare «Atlas»” to check what "
                    "different experts recorded about the same project."
                    if request.language == "en"
                    else "我是 Uno。可以帮你梳理各位专家的进展、从会话和记忆里找回依据，"
                    "也会留意待审批、失败和超时的任务。可以试试“对照「青山项目」”，"
                    "一起核对不同专家的记录。你也可以把持续关注的项目交给我，回来时问“我该先看什么？”。"
                ),
                items=[],
                issues=[],
                limited=False,
                generated_at=time.time(),
            )
        clock = clock_answer(request, directory)
        if clock:
            await self._check(prefs)
            return clock
        return None

    async def ask(
        self,
        request: Ask,
        *,
        local_generator: synthesis.LocalGenerator | None = None,
    ) -> Answer:
        prefs = await self.state.settings(self.owner.scope)
        directory = await self._directory(prefs)
        if (
            request.follow_up
            and request.follow_up.scope_revision != directory.revision
        ):
            raise ScopeChanged()
        immediate = await self._quick_answer(request, prefs, directory)
        if immediate is not None:
            return immediate
        try:
            plan = plan_question(request, directory.names, time.time())
        except InvalidPeriod:
            return Answer(
                scope_revision=directory.revision,
                answer=(
                    "Check the date or use a single range, e.g. "
                    "2026-12-01 to 2026-12-05."
                    if request.language == "en"
                    else "请核对日期，或改用一段连续日期，例如「12月1日到12月5日」。"
                ),
                items=[],
                issues=[],
                limited=False,
                generated_at=time.time(),
            )
        coordinator = Coordinator(
            self,
            request,
            prefs,
            directory,
            local_generator,
        )
        contextual = await coordinator.direct(plan)
        if contextual is not None:
            return contextual
        snapshot, items, limited = await self.find_sources(
            plan,
            prefs,
            directory,
        )
        routed = False
        if not items and not limited and not snapshot.issues:
            alternative = await coordinator.recover(plan)
            if isinstance(alternative, Answer):
                return alternative
            if isinstance(alternative, Plan):
                # The turn's model permission was consumed by the planner.
                routed = True
                plan = alternative
                snapshot, items, limited = await self.find_sources(
                    plan,
                    prefs,
                    directory,
                )
        return await self.answer_from_sources(
            request,
            prefs,
            directory,
            plan,
            snapshot,
            items,
            limited,
            routed=routed,
            local_generator=local_generator,
        )

    async def answer_from_sources(
        self,
        request,
        prefs,
        directory,
        plan,
        snapshot,
        items,
        limited,
        *,
        routed=False,
        local_generator=None,
        verify=None,
    ) -> Answer:
        """Render a checked plan without reinterpreting the query."""
        directory.label_items(items)
        briefing = partial(
            local_answer,
            plan,
            items,
            snapshot,
            prefs,
            request.language,
            limited,
        )
        result = Answer(
            scope_revision=directory.revision,
            research_brief=plan.intent == "research",
            follow_up=_follow_up(plan, directory),
            answer=briefing(),
            items=items,
            topic=_topic(plan, items),
            scoped=plan.agent_ids is not None,
            issues=snapshot.issues,
            limited=limited,
            generated_at=time.time(),
        )
        if items:
            continuity.issue(
                request,
                result,
                _follow_up(plan, directory, retained=True),
            )
        if (
            request.use_model
            and not routed
            and items
            and not result.research_brief
        ):

            async def revalidate():
                # Provider setup and inference can each outlive an account,
                # profile, preference, deletion or edit. Reuse no old bodies.
                await self._check(prefs)
                _, current, _ = await self.find_sources(plan, prefs, directory)
                directory.label_items(current)
                if any(item not in current for item in items):
                    raise ScopeChanged()
                if verify:
                    await verify()

            try:
                history = (
                    request.previous_questions[-plan.history :]
                    if plan.history
                    else []
                )
                generated = await synthesis.synthesize(
                    request.model_copy(update={"previous_questions": history}),
                    items,
                    partial=limited or bool(snapshot.issues),
                    query=plan.query,
                    compare=plan.intent == "compare",
                    before_send=revalidate,
                    local_generator=local_generator,
                    render=(
                        briefing
                        if plan.intent in {"compare", "overview", "value"}
                        or adjacent_days(plan.window)
                        else None
                    ),
                )
                if generated is None:
                    return result
                result.answer = generated
                result.mode = "model"
            except synthesis.ModelIssue as exc:
                result.model_issue = exc.code
            await revalidate()
        result.generated_at = time.time()
        return result
