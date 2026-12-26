# -*- coding: utf-8 -*-
"""Prepare, apply and verify one owner-scoped watch assignment."""

from __future__ import annotations

import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from . import sources
from .action_store import ActionChange, ActionStale, ActionStep, next_status
from .models import (
    ActionReceipt,
    Answer,
    Ask,
    Preferences,
    ScopeChanged,
    topic_key,
)
from .scope import Directory, watch_guard
from .state import UnoState
from .watch_requests import WatchRequest, revised_topics, watch_reply


@dataclass
class WatchService:
    owner: str
    manager: Any
    state: UnoState
    authorize: Callable[[], Awaitable[None]]

    async def answer(
        self,
        requested: WatchRequest,
        question: Ask,
        prefs: Preferences,
        directory: Directory,
    ) -> Answer:
        text, propose = watch_reply(
            requested,
            prefs,
            english=question.language == "en",
            scoped=bool(question.agent_ids),
        )
        await self.authorize()
        action = None
        if propose:
            # Preserve the user's original topic spelling when undoing an
            # unwatch initiated with a case-insensitive name.
            topic = next(
                (
                    t
                    for t in prefs.watch_topics
                    if topic_key(t) == topic_key(requested.topic)
                ),
                requested.topic,
            )
            profiles = await sources.profile_directory(
                self.manager,
                frozenset(prefs.excluded_agent_ids),
            )
            if (
                Directory.from_profiles(self.owner, prefs, profiles).revision
                != directory.revision
            ):
                raise ScopeChanged()
            desired = revised_topics(
                prefs,
                topic,
                add=requested.kind == "watch",
                position=None,
            )
            proposed = Directory.from_profiles(self.owner, desired, profiles)
            await self.authorize()
            stored = await self.state.propose_action(
                self.owner,
                requested.kind,
                topic,
                directory.revision,
                prefs,
                proposed.revision,
            )
            action = stored.action
        if await self.state.settings(self.owner) != prefs:
            raise ScopeChanged()
        await self.authorize()
        return Answer(
            scope_revision=directory.revision,
            answer=text,
            action=action,
            items=[],
            issues=[],
            limited=False,
            generated_at=time.time(),
        )

    def _view(self, stored, prefs, profiles, guard):
        revision = Directory.from_profiles(
            self.owner,
            prefs,
            profiles,
        ).revision
        previous = stored.previous
        action = stored.action
        if revision != stored.revision:
            # Old UI tags rotate with the process. An unexpired applied
            # watch may cross that boundary only with the same activation,
            # owner, exact directory and full settings. Guard material stays
            # on the server. No pending command gains authority on restart.
            if (
                not guard
                or watch_guard(self.owner, prefs, profiles, action) != guard
            ):
                raise ActionStale()
            prior = revised_topics(
                prefs,
                action.topic,
                add=False,
                position=None,
            )
            previous = Directory.from_profiles(
                self.owner,
                prior,
                profiles,
            ).revision
            action = action.model_copy(
                update={"proposed_scope_revision": revision},
            )
        return ActionReceipt(
            action=action,
            previous_scope_revision=previous,
            scope_revision=revision,
            proactive=prefs.proactive,
        )

    async def receipt(
        self,
        action_id: str,
        step: ActionStep | None = None,
    ) -> ActionReceipt:
        stored, prefs, guard = await self.state.read_action(
            self.owner,
            action_id,
        )
        profiles = await sources.profile_directory(
            self.manager,
            frozenset(prefs.excluded_agent_ids),
        )
        view = self._view(stored, prefs, profiles, guard)
        await self.authorize()
        expected = prefs
        target = view.scope_revision
        if (
            step is not None
            and next_status(stored.action, step) != stored.action.status
        ):
            if step != "cancel":
                add = (stored.action.kind == "watch") == (step == "confirm")
                expected = revised_topics(
                    prefs,
                    stored.action.topic,
                    add=add,
                    position=stored.position,
                )
            target = Directory.from_profiles(
                self.owner,
                expected,
                profiles,
            ).revision
            if (
                step == "confirm"
                and stored.action.kind == "watch"
                and expected.proactive
            ):
                guard = watch_guard(
                    self.owner,
                    expected,
                    profiles,
                    stored.action,
                )
            change = ActionChange(
                step,
                prefs,
                expected,
                view.scope_revision,
                target,
                guard,
            )
            stored = await self.state.change_action(self.owner, stored, change)
        # Read back the actual committed state and revalidate access, including
        # a cross-process recovery's activation and scoped directory proof.
        current, actual, guard = await self.state.read_action(
            self.owner,
            action_id,
        )
        fresh = await sources.profile_directory(
            self.manager,
            frozenset(actual.excluded_agent_ids),
        )
        await self.authorize()
        result = self._view(current, actual, fresh, guard)
        if (
            current != stored
            or actual != expected
            or result.scope_revision != target
        ):
            raise ActionStale()
        return result
