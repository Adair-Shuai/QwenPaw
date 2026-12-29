# -*- coding: utf-8 -*-
"""Coordinate read-only review executions and owner-scoped durable receipts."""

from __future__ import annotations

import asyncio

from ..bridge import review as expert
from .models import ScopeChanged
from .review_evidence import assignment, authority, checked_indices, receipt
from .review_models import (
    ReviewArchiveReceipt,
    ReviewBatchReceipt,
    ReviewError,
    ReviewList,
)
from .review_store import ReviewStore, same_request


def _visible(record, materials):
    return record.authority == authority(
        [m.agent_id for m in record.members],
        materials.profiles,
        materials.memory,
    )


class Reviews:
    def __init__(self, service, *, active):
        self.service = service
        self.store = ReviewStore(service.state, service.owner.scope)
        self.active = active

    async def listing(self, *, all_reviews=False):
        rows = await self.store.entries()
        materials = await self.service.review_materials(None)
        entries = [
            record.progress()
            for record in rows
            if (all_reviews or not record.archived)
            and _visible(record, materials)
        ]
        return ReviewList(
            scope_revision=materials.directory.revision,
            reviews=entries if all_reviews else entries[:30],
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

    async def archive(self, job, command):
        # This changes list visibility only. A missing source can be filed
        # away, but reading its contents still requires packet validation.
        prior = await self.store.get(job)
        materials = await self.service.review_materials(None)
        if not _visible(prior, materials):
            raise ReviewError(409, "UNO_REVIEW_SCOPE_CHANGED")
        prior.check_archive(command)
        await self.store.archive(prior, command, materials)
        record = await self.store.get(job)
        current = await self.service.review_materials(None)
        if (
            current.directory.revision != materials.directory.revision
            or not _visible(record, current)
        ):
            raise ReviewError(409, "UNO_REVIEW_SCOPE_CHANGED")
        record.check_archive(command)
        if (
            record.created_at != prior.created_at
            or record.archived != command.archived
        ):
            raise ReviewError(409, "UNO_REVIEW_ARCHIVE_STALE")
        return ReviewArchiveReceipt(
            scope_revision=current.directory.revision,
            review=record.progress(),
        )

    async def dispatch(self, job, background, *, slot=None, attempt=None):
        prior = await self.store.get(job)
        materials = await self._materials(prior)
        materials.packets(prior)
        if not self.active():
            raise ReviewError(503, "UNO_NOT_READY")
        record, slots = await self.store.claim(job, slot, attempt)
        if slots:
            background.add_task(self._run, [(record, slots)])
        return receipt(record, materials)

    async def dispatch_batch(self, jobs, background):
        # Check both source packets before claiming any member. No expert
        # receives another project's evidence, even if the rosters overlap.
        plans = [await self.store.get(job) for job in jobs]
        materials = await self.service.review_sources(
            [
                (r.request.topic, [m.agent_id for m in r.members])
                for r in plans
            ],
        )
        for plan, source in zip(plans, materials):
            source.packets(plan)
        revision = materials[0].directory.revision
        records, assignments = await self.store.claim_batch(
            plans,
            revision,
            materials[0].profiles,
            self.active,
        )
        if assignments:
            # Starlette runs separate background tasks sequentially.
            background.add_task(self._run, assignments)
        return ReviewBatchReceipt(
            scope_revision=revision,
            reviews=[receipt(r, m) for r, m in zip(records, materials)],
        )

    async def _run(self, assignments):
        await asyncio.gather(
            *(
                self._member(record, slot)
                for record, slots in assignments
                for slot in slots
            ),
        )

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
