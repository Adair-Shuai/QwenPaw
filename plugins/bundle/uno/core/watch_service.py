# -*- coding: utf-8 -*-
"""Prepare, apply and verify one owner-scoped watch assignment."""

from __future__ import annotations

import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from . import sources
from .action_store import ActionStale, ActionStep, next_status
from .models import (
    ActionReceipt,
    Answer,
    Ask,
    Preferences,
    ScopeChanged,
    topic_key,
)
from .scope import Directory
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

    async def receipt(
        self,
        action_id: str,
        step: ActionStep | None = None,
    ) -> ActionReceipt:
        stored, prefs = await self.state.read_action(self.owner, action_id)
        profiles = await sources.profile_directory(
            self.manager,
            frozenset(prefs.excluded_agent_ids),
        )
        revision = Directory.from_profiles(
            self.owner,
            prefs,
            profiles,
        ).revision
        if revision != stored.revision:
            raise ActionStale()
        await self.authorize()
        if (
            step is not None
            and next_status(stored.action, step) != stored.action.status
        ):
            desired = prefs
            if step != "cancel":
                add = (stored.action.kind == "watch") == (step == "confirm")
                desired = revised_topics(
                    prefs,
                    stored.action.topic,
                    add=add,
                    position=stored.position,
                )
            after = Directory.from_profiles(self.owner, desired, profiles)
            stored = await self.state.change_action(
                self.owner,
                stored,
                step,
                prefs,
                desired,
                after.revision,
            )
        # Return only the actual committed state under the current permission
        # scope. This also verifies the SQLite write rather than echoing input.
        current, prefs = await self.state.read_action(self.owner, action_id)
        directory = await Directory.read(self.manager, self.owner, prefs)
        await self.authorize()
        if current != stored or directory.revision != current.revision:
            raise ActionStale()
        return ActionReceipt(
            action=current.action,
            previous_scope_revision=current.previous,
            scope_revision=current.revision,
            proactive=prefs.proactive,
        )
