# -*- coding: utf-8 -*-
"""Coordinate read-only review executions and owner-scoped durable receipts."""

from __future__ import annotations

import asyncio

from ..bridge import review as expert
from .models import ScopeChanged
from .review_evidence import assignment, authority, checked_indices, receipt
from .review_models import ReviewError, ReviewList
from .review_store import ReviewStore, same_request


class Reviews:
    def __init__(self, service, *, active):
        self.service = service
        self.store = ReviewStore(service.state, service.owner.scope)
        self.active = active

    async def listing(self):
        rows = await self.store.entries()
        materials = await self.service.review_materials(None)
        entries = [
            record.entry()
            for record in rows
            if authority(
                [m.agent_id for m in record.members],
                materials.profiles,
                materials.memory,
            )
            == record.authority
        ]
        return ReviewList(
            scope_revision=materials.directory.revision,
            reviews=entries[:30],
        )

    async def propose(self, request):
        try:
            prior = await self.store.get(request.request_id)
        except ReviewError as exc:
            if exc.status != 404:
                raise
        else:
            same_request(prior, request)
            return receipt(prior, await self._materials(prior))
        materials = await self.service.review_materials(request.topic)
        record = await self.store.insert(materials.plan(request))
        return receipt(record, await self._materials(record))

    async def _materials(self, record):
        return await self.service.review_materials(
            record.request.topic,
            ids=[m.agent_id for m in record.members],
        )

    async def get(self, job):
        record = await self.store.get(job)
        return receipt(record, await self._materials(record))

    async def dispatch(self, job, background, *, slot=None, attempt=None):
        prior = await self.store.get(job)
        materials = await self._materials(prior)
        materials.packets(prior)
        if not self.active():
            raise ReviewError(503, "UNO_NOT_READY")
        record, slots = await self.store.claim(job, slot, attempt)
        if slots:
            background.add_task(self._run, record, slots)
        return receipt(record, materials)

    async def _run(self, record, slots):
        await asyncio.gather(*(self._member(record, i) for i in slots))

    async def _member(self, record, slot):
        member = record.members[slot - 1]

        async def inspect():
            materials = await self._materials(record)
            packet = materials.packets(record)[slot - 1]
            if not self.active():
                raise ScopeChanged()
            return materials.profiles[member.agent_id], packet

        async def verify():
            await inspect()

        code, quotes = None, []
        try:
            async with asyncio.timeout(90):
                profile, packet = await inspect()
                results = await expert.run_expert_review(
                    profile,
                    topic=record.request.topic,
                    assignment=assignment(record.request, slot - 1),
                    evidence=packet,
                    language=record.request.language,
                    before_send=verify,
                )
                _, packet = await inspect()
                quotes = checked_indices(packet, results)
                if not quotes:
                    code = "REVIEW_NO_FINDINGS"
        except (ScopeChanged, ReviewError, expert.ReviewError) as exc:
            code = getattr(exc, "code", "REVIEW_SCOPE_CHANGED").removeprefix(
                "UNO_",
            )
        except TimeoutError:
            code = "REVIEW_MODEL_TIMEOUT"
        except asyncio.CancelledError:
            code = "REVIEW_INTERRUPTED"
            raise
        except Exception:
            code = "REVIEW_EXECUTION_FAILED"
        finally:
            if self.active():
                await self.store.finish(
                    record.id,
                    slot,
                    member.attempt,
                    quotes,
                    code,
                    self.active,
                )
