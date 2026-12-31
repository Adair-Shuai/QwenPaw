# -*- coding: utf-8 -*-
"""Execute one explicitly approved DAG, with durable per-attempt receipts."""

from __future__ import annotations

import asyncio
import re

from qwenpaw import constant

from . import mission_dispatch, mission_flow, mission_tools
from .mission_models import Mission, MissionList, MissionStep, StepResult
from .mission_research import period_label
from .mission_store import MissionStore, changed, identity
from .models import ScopeChanged
from .review_models import ReviewError, digest, fingerprint


class Missions:
    def __init__(self, service, *, active, request=None):
        self.service = service
        self.store = MissionStore(service.state, service.owner.scope)
        self.active = active
        self.request = request

    async def verified_scope(self, record):
        materials = await self.service.review_materials(None)
        if identity(record.plan, materials) != record.authority:
            raise changed()
        return materials

    async def listing(self):
        from .mission_models import MissionEntry
        from .mission_schedule import _rules
        from .mission_store import _entries

        records, rules = await self.store.transact(
            lambda db, owner: (_entries(db, owner), _rules(db, owner)),
        )
        materials = await self.service.review_materials(None)
        return MissionList(
            scope_revision=materials.directory.revision,
            missions=[
                MissionEntry(
                    **r.row().model_dump(),
                    next_run=rules[r.id].at if r.id in rules else None,
                    schedule_code=rules[r.id].code if r.id in rules else None,
                )
                for r in records
                if identity(r.plan, materials) == r.authority
            ],
        )

    async def start(self, plan, background):
        if any(s.kind == "dispatch" for s in plan.steps):
            mission_dispatch.require_host(self.request)
        materials = await self.service.review_materials(None)
        if (
            plan.scope_revision != materials.directory.revision
            or not identity(plan, materials)
        ):
            raise changed()
        if not self.active():
            raise ReviewError(503, "UNO_NOT_READY")
        record, schedule = await self.store.start(plan, materials)
        if schedule:
            background.add_task(
                self.run_generation,
                record.id,
                record.generation,
            )
        return await self._receipt(record)

    async def action(self, job, command, background):
        prior = await self.store.get(job)
        materials = await self.verified_scope(prior)
        if command.action in {"resume", "retry", "guide", "keep", "amend"}:
            if not self.active():
                raise ReviewError(503, "UNO_NOT_READY")
            if any(
                spec.kind == "dispatch" and state.status == "pending"
                for spec, state in zip(prior.plan.steps, prior.states)
            ):
                mission_dispatch.require_host(self.request)
                if prior.plan.scope_revision != materials.directory.revision:
                    raise changed()
            await self._results(prior)
            materials = await self.verified_scope(prior)
            if prior.flow and command.action not in {"keep", "amend"}:
                await mission_flow.verify_model(prior, materials)
        record, schedule = await self.store.action(prior, command, materials)
        if command.action == "cancel":
            await mission_dispatch.stop_cancelled(self.service, record)
        if schedule:
            background.add_task(self.run_generation, job, record.generation)
        return await self._receipt(record)

    async def get(self, job, *, strict=False):
        return await self._receipt(await self.store.get(job), strict=strict)

    async def _receipt(self, record, *, strict=False):
        current = await self.verified_scope(record)
        hidden = set()
        views = await mission_dispatch.deliveries(
            self.service,
            record,
            range(1, len(record.states) + 1),
        )
        results = await self._results(
            record,
            hidden=None if strict else hidden,
            views=views,
        )
        if results or hidden or views:
            current = await self.verified_scope(record)
        steps = []
        for slot in range(1, len(record.states) + 1):
            spec = record.assignment(slot)
            state = record.states[slot - 1]
            result = results.get(slot)
            view = views.get(slot) if slot not in hidden else None
            code = state.code
            if slot in hidden:
                code = "UNO_MISSION_SOURCE_CHANGED"
            elif state.status == "cancelled" and state.dispatch_id:
                if not view:
                    code = "UNO_DISPATCH_UNVERIFIED"
                elif view.status == "running":
                    code = "UNO_MISSION_DISPATCH_STOP_PENDING"
            steps.append(
                MissionStep(
                    **spec.model_dump(),
                    slot=slot,
                    attempt=state.attempt,
                    status=state.status,
                    code=code,
                    output=result.output if result else "",
                    assessment=(
                        mission_tools.assessment(result.output)
                        if result and spec.kind == "check" and not record.flow
                        else None
                    ),
                    items=result.items if result else [],
                    dispatch_id=view.id if view else "",
                    task_id=view.task_id if view else "",
                    chat_id=view.chat_id if view else "",
                    tools=view.tools if view else [],
                ),
            )
        model_state = None
        if (
            record.flow
            and record.status in {"paused", "failed"}
            and not hidden
        ):
            try:
                await mission_flow.verify_model(record, current)
                model_state = "matched"
            except ReviewError as exc:
                model_state = (
                    "changed"
                    if exc.code == "UNO_MISSION_AUTO_MODEL_CHANGED"
                    else "unavailable"
                )
            current = await self.verified_scope(record)
        return Mission(
            **record.row().model_dump(),
            delivery_format=(
                record.plan.agent_job.format if record.plan.agent_job else None
            ),
            scope_revision=current.directory.revision,
            language=record.plan.language,
            steps=steps,
            autonomy=record.flow.review if record.flow else None,
            review_model=model_state,
        )

    @staticmethod
    def _required_slots(record, needed):
        if needed is None:
            needed = {
                i
                for i, s in enumerate(record.states, 1)
                if s.status == "completed"
            }
        else:
            needed = set(needed)
            for i in range(len(record.states), 0, -1):
                if i in needed:
                    needed.update(record.plan.steps[i - 1].depends_on)
        return needed

    async def _research(self, record, spec, state):
        value = await mission_tools.research_result(
            self.service,
            spec,
            record.plan.language,
            reference=record.created_at,
        )
        # New records may sort ahead of the original citations.
        # Keep the approved set and original numbering intact.
        if state.sources:
            live = {fingerprint(i): i for i in value.items}
            if not all(k in live for k in state.sources):
                raise changed()
            value = mission_tools.render_research(
                [live[k] for k in state.sources],
                record.plan.language,
            )
        if digest(value.model_dump()) != state.result_hash:
            raise changed()
        return value

    async def _source_result(self, record, spec, state, view):
        if spec.kind == "dispatch":
            if mission_dispatch.receipt(view) != state.result_hash:
                raise changed()
            return StepResult(output=view.output)
        try:
            return await self._research(record, spec, state)
        except (ScopeChanged, ReviewError) as exc:
            raise changed() from exc

    async def _results(self, record, needed=None, *, hidden=None, views=None):
        # Recheck even indirect research ancestors before exposing a derived
        # output. Downstream tools only receive their direct dependencies.
        needed = self._required_slots(record, needed)
        results = {}
        outputs = None
        if views is None:
            views = await mission_dispatch.deliveries(
                self.service,
                record,
                needed,
            )
        for slot in sorted(needed):
            spec = record.assignment(slot)
            state = record.states[slot - 1]
            if state.status != "completed":
                raise changed()
            if hidden is not None and hidden.intersection(spec.depends_on):
                hidden.add(slot)
                continue
            if spec.kind in {"dispatch", "research"}:
                try:
                    value = await self._source_result(
                        record,
                        spec,
                        state,
                        views.get(slot),
                    )
                except ReviewError:
                    if hidden is None:
                        raise
                    hidden.add(slot)
                    continue
            else:
                if outputs is None:
                    outputs = await self.store.outputs(record.id)
                if slot not in outputs:
                    raise changed()
                value = StepResult(output=outputs[slot])
                if digest(value.model_dump()) != state.result_hash:
                    raise changed()
            results[slot] = value
        return results

    async def run_generation(self, job, generation):
        tasks = set()
        cancelled = False
        try:
            while self.active():
                record, slots = await self.store.tick(job, generation)
                if record.status == "cancelled":
                    cancelled = True
                    return
                for slot in slots:
                    tasks.add(
                        asyncio.create_task(
                            self._execute(record, slot),
                            name=record.plan.steps[slot - 1].kind,
                        ),
                    )
                if tasks:
                    done, tasks = await asyncio.wait(
                        tasks,
                        timeout=0.35,
                        return_when=asyncio.FIRST_COMPLETED,
                    )
                    for task in done:
                        task.result()
                elif record.generation != generation or record.status not in {
                    "queued",
                    "running",
                }:
                    return
                else:
                    # Other missions or reviews currently hold all four slots.
                    await asyncio.sleep(0.35)
        finally:
            for task in tasks:
                # An admission may still be in flight. Let it bind the
                # original task ID, then stop that exact session.
                if not cancelled or task.get_name() != "dispatch":
                    task.cancel()
            if tasks:
                await asyncio.gather(*tasks, return_exceptions=True)

    async def _verify_step(self, record, slot, spec, attempt):
        materials = await self.verified_scope(record)
        results = await self._results(record, spec.depends_on)
        if (
            record.flow
            and (
                record.plan.agent_job
                or spec.agent_id == record.plan.steps[-1].agent_id
            )
            and spec.kind not in {"research", "dispatch"}
        ):
            await mission_flow.verify_model(record, materials)
        if record.scheduled_models:
            from .mission_schedule import verify_targets

            await verify_targets(record, materials)
        current = await self.store.get(record.id)
        state = current.states[slot - 1]
        if (
            not self.active()
            or state.status != "running"
            or state.attempt != attempt
            or state.dispatch_id != record.states[slot - 1].dispatch_id
        ):
            raise ReviewError(409, "UNO_MISSION_INTERRUPTED")
        if state.dispatch_id:
            await self.store.renew_dispatch(record.id, slot, state)
        return [results[i] for i in spec.depends_on]

    async def _perform(self, record, slot, spec, dependencies, before_send):
        receipt, decision = "", None
        if spec.kind == "dispatch":
            result, receipt = await mission_dispatch.execute(
                self.service,
                self.request,
                record,
                slot,
                before_send,
            )
        elif record.flow and slot == record.flow.review.checkpoints[-1].slot:
            result, decision = await mission_flow.assess(
                record,
                dependencies,
                await self.verified_scope(record),
                before_send,
            )
        else:
            adaptive = record.flow and slot > record.flow.review.original_steps
            periods = {}
            fact_steps = []
            for dep in spec.depends_on:
                source = record.assignment(dep)
                # A revision may also depend on its previous manuscript and
                # review. Only a research-backed expert contribution counts.
                if (
                    source.kind == "write"
                    and source.depends_on
                    and record.plan.agent_job
                    and record.flow
                    and dep < record.flow.review.original_steps
                ):
                    fact_steps.append(dep)
                if source.kind == "research":
                    period = period_label(source.instruction)
                    if period:
                        periods[dep] = period
            result = await mission_tools.execute_step(
                self.service,
                spec,
                dependencies,
                record.plan.language,
                self.active,
                before_send=before_send,
                reference=record.created_at,
                periods=periods,
                **(
                    {
                        "delivery_format": record.plan.agent_job.format,
                        "fact_steps": tuple(fact_steps),
                    }
                    if record.plan.agent_job
                    else {}
                ),
                **(
                    {"brief": mission_flow.context(record, slot)}
                    if adaptive
                    else {}
                ),
            )
        return result, receipt, decision

    async def _execute(self, record, slot):
        spec = record.assignment(slot)
        attempt = record.states[slot - 1].attempt

        async def verify():
            return await self._verify_step(record, slot, spec, attempt)

        async def before_send():
            await verify()

        result, code, receipt, decision = None, None, "", None
        try:
            # A host tool may wait for a human approval in its own session.
            # Keep the short model deadline only for plain-text assignments.
            timeout = 150
            if spec.kind == "dispatch":
                timeout = 30 + getattr(
                    constant,
                    "DEFAULT_STREAM_TASK_TIMEOUT_SECONDS",
                    3600,
                )
            async with asyncio.timeout(timeout):
                dependencies = await verify()
                result, receipt, decision = await self._perform(
                    record,
                    slot,
                    spec,
                    dependencies,
                    before_send,
                )
                await verify()
                if spec.kind != "research" and result.items:
                    raise changed()
        except ScopeChanged:
            code = "UNO_MISSION_SCOPE_CHANGED"
        except ReviewError as exc:
            code = (
                exc.code
                if re.fullmatch(r"UNO_(MISSION|DISPATCH)_[A-Z_]+", exc.code)
                else "UNO_MISSION_EXECUTION_FAILED"
            )
        except TimeoutError:
            code = "UNO_MISSION_TIMEOUT"
        except asyncio.CancelledError:
            code = "UNO_MISSION_INTERRUPTED"
            raise
        except Exception:
            code = "UNO_MISSION_EXECUTION_FAILED"
        finally:
            if self.active():
                await self.store.finish(
                    record.id,
                    slot,
                    attempt,
                    result,
                    code,
                    self.active,
                    receipt,
                    decision,
                )
                if spec.kind == "dispatch" and code:
                    current = await self.store.get(record.id)
                    if current.status == "cancelled":
                        await mission_dispatch.stop_cancelled(
                            self.service,
                            current,
                        )
