# -*- coding: utf-8 -*-
"""One host-owned, metadata-only watch for the current Console owner."""

from __future__ import annotations

import asyncio
import logging
import time
from dataclasses import dataclass

from qwenpaw.app import auth
from qwenpaw.utils.io_utils import run_sync_io

from .models import ScopeChanged, WatchCheck
from .service import Owner, UnoService

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Sweep:
    owner: str
    revision: str
    starts: dict[str, float]
    checked_at: float
    matches: frozenset[str]
    limited: bool


def _principal():
    if not auth.is_auth_enabled():
        return Owner("default", authenticated=False)
    username = auth.registered_username()
    if username and auth.owns_default_console_chat(username):
        return Owner(username, authenticated=True)
    return None


class WatchMonitor:
    """Only retain the latest check, with opaque IDs and no source text."""

    def __init__(self):
        self.last: Sweep | None = None

    async def check(self, manager, state):
        owner = await run_sync_io(_principal)
        if owner is None:
            self.last = None
            return

        async def verify():
            if await run_sync_io(_principal) != owner:
                raise ScopeChanged()

        service = UnoService(owner, manager, state, verify_owner=verify)
        prefs = await state.settings(owner.scope)
        if not prefs.proactive or not prefs.watch_topics:
            self.last = None
            return
        starts = await state.watch_since(owner.scope)
        if not starts:
            self.last = None
            return
        directory, snapshot, notices = await service.work_snapshot(
            prefs,
            metadata_only=True,
            watched_only=True,
        )
        if await state.watch_since(owner.scope) != starts:
            raise ScopeChanged()
        await verify()
        self.last = Sweep(
            owner.scope,
            directory.revision,
            starts,
            time.time(),
            frozenset(n.id for n in notices if n.kind == "update"),
            bool(snapshot.issues or snapshot.limited),
        )

    async def report(self, service, directory, prefs, notices, *, partial):
        last = self.last
        if (
            last is None
            or last.owner != service.owner.scope
            or last.revision != directory.revision
            or last.starts != await service.state.watch_since(last.owner)
        ):
            return None
        # Removing a source or dismissing an alert removes it here as well.
        visible = {n.id for n in notices if n.kind == "update"}
        return WatchCheck(
            checked_at=last.checked_at,
            topics=prefs.watch_topics,
            matched=len(last.matches & visible),
            limited=last.limited or partial,
        )

    async def run(self, manager, state, *, initial_delay=5, interval=90):
        delay = initial_delay
        try:
            while True:
                await asyncio.sleep(delay)
                try:
                    await self.check(manager, state)
                    delay = interval
                except Exception as exc:
                    # Per-cycle source failures must not take down the host
                    # or expose private paths, topics or provider messages.
                    self.last = None
                    logger.warning(
                        "Uno watch check deferred (%s)",
                        type(exc).__name__,
                    )
                    delay = min(15 * 60, max(interval, delay * 2))
        finally:
            self.last = None
