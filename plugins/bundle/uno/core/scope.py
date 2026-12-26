# -*- coding: utf-8 -*-
"""Request-local expert labels and invalidation tags for the Console."""

from __future__ import annotations

import hashlib
import json
import secrets
from collections import Counter
from dataclasses import dataclass

from . import sources
from .models import Attention, Evidence, NoteRevision, Preferences, Snapshot

_PROCESS_KEY = secrets.token_bytes(32)


def _tag(value) -> str:
    # Opaque, valid only for this host process. No paths, names, notice IDs
    # or preferences are returned to a badge subscriber.
    return hashlib.blake2b(
        json.dumps(value, separators=(",", ":")).encode(),
        digest_size=16,
        key=_PROCESS_KEY,
    ).hexdigest()


def attention_revision(notices: list[Attention]) -> str:
    """A replacement can leave the count unchanged. Ignore mere reordering."""
    return _tag(["attention", sorted(item.id for item in notices)])


def display_names(names: dict[str, str]) -> dict[str, str]:
    """Keep identically named people distinguishable even when scoped."""
    counts = Counter(name.casefold() for name in names.values())
    return {
        key: f"{name} (@{key})" if counts[name.casefold()] > 1 else name
        for key, name in names.items()
    }


def _scope_facts(owner, preferences, profiles):
    access = [
        (
            key,
            profile.name,
            str(profile.path),
            profile.roots,
            profile.session_dir,
            list(map(str, profile.nested)),
        )
        for key, profile in sorted(profiles.items())
    ]
    return ["scope", owner, preferences.model_dump_json(), access]


def watch_guard(owner, preferences, profiles, action) -> str:
    """Private record of the exact authorized directory at confirmation."""
    facts = _scope_facts(owner, preferences, profiles)
    value = ["uno-applied-watch-1", action.id, action.topic, facts]
    return hashlib.sha256(
        json.dumps(value, separators=(",", ":")).encode(),
    ).hexdigest()


@dataclass(frozen=True)
class Directory:
    names: dict[str, str]
    labels: dict[str, str]
    revision: str

    @classmethod
    async def read(
        cls,
        manager,
        owner: str,
        preferences: Preferences,
        *,
        chat_revisions: dict[str, bytes] | None = None,
        memory_revisions: dict[str, dict[str, NoteRevision]] | None = None,
    ) -> Directory:
        profiles = await sources.profile_directory(
            manager,
            frozenset(preferences.excluded_agent_ids),
            chat_revisions=chat_revisions,
            memory_revisions=memory_revisions,
        )
        return cls.from_profiles(owner, preferences, profiles)

    @classmethod
    def from_profiles(
        cls,
        owner: str,
        preferences: Preferences,
        profiles: dict[str, sources.Profile],
    ) -> Directory:
        names = {key: profile.name for key, profile in profiles.items()}
        # Expert and workspace revocations must invalidate a mounted page
        # even when proactive reminders are paused or in quiet hours.
        tag = _tag(_scope_facts(owner, preferences, profiles))
        return cls(names, display_names(names), tag)

    def label_items(self, items: list[Evidence]) -> None:
        for item in items:
            if item.agent_id in self.labels:
                item.agent_name = self.labels[item.agent_id]

    def label_overview(
        self,
        snapshot: Snapshot,
        attention: list[Attention],
    ) -> None:
        for agent in snapshot.agents:
            if agent.agent_id in self.labels:
                agent.name = self.labels[agent.agent_id]
        self.label_items(snapshot.items)
        self.label_items([notice.evidence for notice in attention])
