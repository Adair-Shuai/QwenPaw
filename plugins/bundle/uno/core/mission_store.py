# -*- coding: utf-8 -*-
"""Transactional, owner-scoped mission control. Never store research bodies."""

from __future__ import annotations

import time
from uuid import uuid4

from pydantic import Field

from qwenpaw.utils.io_utils import run_sync_io
from . import mission_flow
from .mission_models import (
    AgentBinding,
    MissionPlan,
    MissionRow,
    MissionStatus,
    StepStatus,
)
from .mission_research import check_scopes
from .review_evidence import authority
from .review_models import ReviewData, ReviewError, digest, fingerprint
from .scope import Directory
from .state import _database, _owner, _read_settings

LEASE = 180
TERMINAL = {"completed", "cancelled", "failed"}


def changed():
    return ReviewError(409, "UNO_MISSION_SCOPE_CHANGED")


def identity(plan, materials):
    ids = {s.agent_id for s in plan.steps}
    if "" in ids:
        ids.remove("")
        ids.update(materials.profiles)
    return authority(sorted(ids), materials.profiles, materials.memory)


class StepState(ReviewData):
    status: StepStatus = "pending"
    attempt: int = 0
    deadline: float = 0
    code: str | None = None
    result_hash: str = ""
    sources: list[str] = Field(default_factory=list, max_length=24)
    dispatch_id: str = Field(default="", exclude_if=lambda value: not value)


class Record(ReviewData):
    plan: MissionPlan
    flow: mission_flow.Flow | None = Field(default=None, exclude=True)
    authority: str
    states: list[StepState]
    created_at: float
    updated_at: float
    version: int = 1
    status: MissionStatus = "queued"
    archived: bool = False
    last_action: str = ""
    generation: int = 1
    lease: float
    # Only recurring jobs carry the explicit approval for a fixed model set.
    scheduled_models: str = ""
    scheduled_scope: str = ""

    @property
    def id(self):
        return self.plan.request_id

    def row(self):
        return MissionRow(
            id=self.id,
            goal=self.plan.goal,
            status=self.status,
            total=len(self.states),
            completed=sum(s.status == "completed" for s in self.states),
            failed=sum(s.status == "failed" for s in self.states),
            created_at=self.created_at,
            updated_at=self.updated_at,
            version=self.version,
            archived=self.archived,
            needs_input=bool(
                self.status == "paused" and self.flow and self.flow.waiting,
            ),
            requires_review=(
                self.status == "completed"
                and self.flow is None
                and any(s.kind == "check" for s in self.plan.steps)
            ),
        )

    def touch(self):
        self.updated_at = time.time()
        self.version += 1

    def assignment(self, slot):
        # Keep the submitted plan intact for owner identity, the project
        # topic and idempotent replay. An edit never changes dependencies.
        initial = self.plan.steps[slot - 1]
        return self.flow.assignment(slot, initial) if self.flow else initial

    def ready(self):
        return [
            i
            for i, spec in enumerate(self.plan.steps, 1)
            if self.states[i - 1].status == "pending"
            and all(
                self.states[d - 1].status == "completed"
                for d in spec.depends_on
            )
        ]

    def settle(self):
        if self.status == "cancelled":
            return
        if self.flow and self.flow.waiting:
            self.status = "paused"
            return
        running = any(s.status == "running" for s in self.states)
        if not running and not self.ready():
            failed = any(s.status == "failed" for s in self.states)
            self.status = "failed" if failed else "completed"
        elif self.status != "paused":
            self.status = "running" if running else "queued"

    def current(self):
        # Reads recover expired attempts without replaying model requests.
        now = time.time()
        expired = False
        for state in self.states:
            if state.status == "running" and state.deadline <= now:
                state.status = "failed"
                state.code = "UNO_MISSION_INTERRUPTED"
                expired = True
        if expired:
            self.settle()
        if self.status == "queued" and self.lease <= now:
            # A host can stop before claiming the next step. Re-entry needs
            # an explicit user decision, including for an untouched queue.
            self.status = "paused"
            expired = True
        if expired:
            self.version += 1
        return self


def _exists(db):
    return (
        db is not None
        and db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
            ("missions",),
        ).fetchone()
    )


def _records(db, owner, job=None):
    if not _exists(db):
        return []
    has_flows = db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' "
        "AND name='mission_flows'",
    ).fetchone()
    has_agents = db.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' "
        "AND name='mission_agent_bindings'",
    ).fetchone()
    query = "SELECT m.payload," + ("f.payload," if has_flows else "NULL,")
    query += ("a.payload" if has_agents else "NULL") + " FROM missions AS m "
    if has_flows:
        query += (
            "LEFT JOIN mission_flows AS f ON m.owner=f.owner AND m.id=f.id "
        )
    if has_agents:
        query += (
            "LEFT JOIN mission_agent_bindings AS a "
            "ON m.owner=a.owner AND m.id=a.id "
        )
    query += "WHERE m.owner=? "
    if job is not None:
        query += "AND m.id=?"
    else:
        query += "ORDER BY m.created DESC,m.id"
    records = []
    for raw, flow, binding in db.execute(
        query,
        (owner, job) if job is not None else (owner,),
    ):
        record = Record.model_validate_json(raw)
        if flow:
            record.flow = mission_flow.Flow.model_validate_json(flow)
        if binding:
            record.plan.bind_agent(AgentBinding.model_validate_json(binding))
        if bool(binding) != bool(
            record.flow and record.flow.model.startswith("agent:"),
        ):
            raise changed()
        records.append(record.current())
    return records


def _entries(db, owner):
    return _records(db, owner)


def running_count(db, owner):
    """Called inside the same writer transaction as a review reservation."""
    return sum(
        s.status == "running" for r in _entries(db, owner) for s in r.states
    )


def _get(db, owner, job):
    rows = _records(db, owner, job)
    if rows:
        return rows[0]
    raise ReviewError(404, "UNO_MISSION_NOT_FOUND")


def _save(db, owner, record):
    db.execute(
        "UPDATE missions SET payload=? WHERE owner=? AND id=?",
        (record.model_dump_json(), owner, record.id),
    )
    if record.flow:
        db.execute(
            "UPDATE mission_flows SET payload=? WHERE owner=? AND id=?",
            (record.flow.model_dump_json(), owner, record.id),
        )


def _check_dispatch(plan, scheduled):
    if any(s.kind == "dispatch" for s in plan.steps):
        if scheduled:
            raise ReviewError(409, "UNO_MISSION_DISPATCH_SCHEDULE")
        expected = [
            (i, s.agent_id, s.instruction)
            for i, s in enumerate(plan.steps, 1)
            if s.kind == "dispatch"
        ]
        if expected != [
            (c.slot, c.agent_id, c.instruction)
            for c in plan.dispatch_confirmations
        ]:
            raise ReviewError(422, "UNO_MISSION_DISPATCH_CONFIRM")
        if len({item[1:] for item in expected}) != len(expected):
            raise ReviewError(422, "UNO_MISSION_INVALID_PLAN")
    elif plan.dispatch_confirmations:
        raise ReviewError(422, "UNO_MISSION_DISPATCH_CONFIRM")


def _start(
    db,
    owner,
    plan,
    access,
    materials=None,
    flow_model="",
    *,
    scheduled_models="",
    scheduled_scope="",
    parent_id=None,
):
    from .projects import bind_mission, check_replay

    check_scopes(plan.goal, plan.steps)

    if plan.auto_rounds and (
        scheduled_models or scheduled_scope or parent_id or not flow_model
    ):
        raise ReviewError(409, "UNO_MISSION_AUTO_PLAN")

    _check_dispatch(
        plan,
        bool(scheduled_models or scheduled_scope or parent_id),
    )

    db.execute(
        "CREATE TABLE IF NOT EXISTS missions (owner TEXT NOT NULL,"
        " id TEXT NOT NULL, created REAL NOT NULL, payload TEXT NOT NULL,"
        " PRIMARY KEY(owner,id)) WITHOUT ROWID",
    )
    db.execute(
        "CREATE TABLE IF NOT EXISTS mission_outputs (owner TEXT NOT NULL,"
        " id TEXT NOT NULL, slot INTEGER NOT NULL, output TEXT NOT NULL,"
        " PRIMARY KEY(owner,id,slot)) WITHOUT ROWID",
    )
    try:
        prior = _get(db, owner, plan.request_id)
    except ReviewError as exc:
        if exc.status != 404:
            raise
    else:
        if prior.authority != access:
            raise changed()
        check_replay(db, owner, prior, plan.project_id)
        original = prior.plan.model_dump(exclude={"scope_revision"})
        if prior.flow:
            original["steps"] = original["steps"][
                : prior.flow.review.original_steps
            ]
        if (
            prior.plan.agent_job != plan.agent_job
            or (prior.flow.initial_limit if prior.flow else 0)
            != plan.auto_rounds
            or (prior.flow.review.required_phrases if prior.flow else [])
            != plan.required_phrases
            or original != plan.model_dump(exclude={"scope_revision"})
        ):
            raise ReviewError(409, "UNO_MISSION_CONFLICT")
        return prior, False
    count = db.execute(
        "SELECT COUNT(*) FROM missions WHERE owner=?",
        (owner,),
    ).fetchone()[0]
    if count >= 256:
        raise ReviewError(429, "UNO_MISSION_LIMIT")
    if plan.agent_job:
        _check_agent_capacity(db, owner)
        db.execute(
            "CREATE TABLE IF NOT EXISTS mission_agent_bindings ("
            "owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL,"
            "PRIMARY KEY(owner,id)) WITHOUT ROWID",
        )
        db.execute(
            "INSERT INTO mission_agent_bindings VALUES (?,?,?)",
            (owner, plan.request_id, plan.agent_job.model_dump_json()),
        )
    now = time.time()
    record = Record(
        plan=plan.model_copy(deep=True),
        authority=access,
        states=[StepState() for _ in plan.steps],
        created_at=now,
        updated_at=now,
        lease=now + LEASE,
        scheduled_models=scheduled_models,
        scheduled_scope=scheduled_scope,
    )
    if plan.project_id or parent_id:
        bind_mission(db, owner, record, materials, parent_id)
    if plan.auto_rounds:
        mission_flow.begin(record, flow_model)
        db.execute(
            "CREATE TABLE IF NOT EXISTS mission_flows (owner TEXT NOT NULL,"
            " id TEXT NOT NULL, payload TEXT NOT NULL,"
            " PRIMARY KEY(owner,id)) WITHOUT ROWID",
        )
        db.execute(
            "INSERT INTO mission_flows VALUES (?,?,?)",
            (owner, record.id, record.flow.model_dump_json()),
        )
    db.execute(
        "INSERT INTO missions VALUES (?,?,?,?)",
        (owner, record.id, now, record.model_dump_json()),
    )
    return record, True


def _retry_step(record, slot):
    if slot > len(record.states) or record.states[slot - 1].status != "failed":
        raise ReviewError(409, "UNO_MISSION_STALE")
    if record.plan.steps[slot - 1].kind == "dispatch":
        raise ReviewError(409, "UNO_MISSION_DISPATCH_REPLAN")
    step = record.states[slot - 1]
    step.status = "pending"
    step.code = None


def _check_agent_capacity(db, owner):
    # Rate-limit admission independently of the host-wide inference slots.
    if (
        sum(
            1
            for r in _entries(db, owner)
            if r.plan.agent_job and r.status in {"queued", "running"}
        )
        >= 20
    ):
        raise ReviewError(429, "UNO_AGENT_CAPACITY")


def _apply_action(db, owner, record, command):
    op, status = command.action, record.status
    if op == "pause" and status in {"queued", "running"}:
        record.status = "paused"
    elif op == "cancel" and status not in TERMINAL:
        record.status = "cancelled"
        for state in record.states:
            if state.status in {"pending", "running"}:
                state.status = "cancelled"
                state.deadline = 0
    elif op == "archive" and status in TERMINAL:
        from .mission_schedule import disable_archived

        disable_archived(db, owner, record.id)
        record.archived = True
    elif op == "restore" and record.archived:
        record.archived = False
    elif op in {"guide", "keep"}:
        mission_flow.intervene(record, command)
    elif op == "amend":
        mission_flow.amend(record, command)
    elif op == "retry" and status == "failed":
        _retry_step(record, command.step)
    elif (
        op != "resume"
        or status != "paused"
        or (record.flow and record.flow.waiting)
    ):
        raise ReviewError(409, "UNO_MISSION_STALE")


def _action(db, owner, job, command, access):
    record = _get(db, owner, job)
    if record.authority != access:
        raise changed()
    omitted = {
        k for k in ("guidance", "instruction") if not getattr(command, k)
    }
    token = digest(command.model_dump(exclude=omitted))
    if record.last_action == token:
        return record, False
    op = command.action
    stale = ReviewError(409, "UNO_MISSION_STALE")
    if record.version != command.version:
        raise stale
    if record.archived and op != "restore":
        raise ReviewError(409, "UNO_MISSION_ARCHIVED")
    _apply_action(db, owner, record, command)
    schedule = op in {"resume", "retry", "guide"}
    if schedule:
        if record.plan.agent_job:
            _check_agent_capacity(db, owner)
        record.status = "queued"
        record.settle()
        record.generation += 1
        record.lease = time.time() + LEASE
    record.last_action = token
    record.touch()
    _save(db, owner, record)
    return record, schedule


def _tick(db, owner, job, generation):
    from .review_store import _rows

    record = _get(db, owner, job)
    if record.generation != generation or record.status not in {
        "queued",
        "running",
    }:
        return record, []
    ready = record.ready()
    selected = []
    if ready:
        reviews = sum(
            m.status == "running" for r in _rows(db, owner) for m in r.members
        )
        selected = ready[: max(0, 4 - reviews - running_count(db, owner))]
    now = time.time()
    if selected:
        for i in selected:
            state = record.states[i - 1]
            if record.plan.steps[i - 1].kind == "dispatch":
                # Persist before touching the host. A lost acknowledgement,
                # worker restart or repeated confirmation cannot issue two.
                if state.attempt or state.dispatch_id:
                    raise ReviewError(409, "UNO_MISSION_DISPATCH_REPLAN")
                state.dispatch_id = uuid4().hex
            state.status = "running"
            state.attempt += 1
            state.deadline = now + LEASE
        record.status = "running"
        record.touch()
    if selected or record.lease - now < LEASE / 2:
        record.lease = now + LEASE
        _save(db, owner, record)
    return record, selected


def _renew_dispatch(db, owner, job, slot, key):
    """Only the active, unexpired host attempt can extend its lease."""
    record = _get(db, owner, job)
    state = record.states[slot - 1]
    if not key or state.dispatch_id != key or state.status != "running":
        raise ReviewError(409, "UNO_MISSION_INTERRUPTED")
    state.deadline = time.time() + LEASE
    _save(db, owner, record)


def _finish(
    db,
    owner,
    job,
    slot,
    attempt,
    result,
    code,
    active,
    receipt="",
    decision=None,
):
    record = _get(db, owner, job)
    state = record.states[slot - 1]
    if not active() or state.status != "running" or state.attempt != attempt:
        return
    checkpoint = bool(
        record.flow and slot == record.flow.review.checkpoints[-1].slot,
    )
    if (
        checkpoint
        and not code
        and decision
        not in {"finish", "revise", "inspect", "ask", "local_revision"}
    ):
        code = "UNO_MISSION_INVALID_DECISION"
    if result is not None and not code:
        state.status = "completed"
        state.result_hash = digest(result.model_dump())
        kind = record.plan.steps[slot - 1].kind
        if kind == "dispatch":
            # The original host record remains the only copy of the reply.
            # Bind its IDs and tool names as well as the final text.
            if not receipt:
                raise changed()
            state.result_hash = receipt
        elif kind == "research":
            state.sources = [fingerprint(item) for item in result.items]
        else:
            db.execute(
                "INSERT INTO mission_outputs VALUES (?,?,?,?)",
                (owner, job, slot, result.output),
            )
            if checkpoint:
                mission_flow.advance(record, decision)
    else:
        state.status = "failed"
        state.code = code or "UNO_MISSION_EXECUTION_FAILED"
    state.deadline = 0
    record.settle()
    record.touch()
    _save(db, owner, record)


def _outputs(db, owner, job):
    return dict(
        db.execute(
            "SELECT slot,output FROM mission_outputs WHERE owner=? AND id=?",
            (owner, job),
        ),
    )


class MissionStore:
    def __init__(self, state, scope):
        self.path = state.path
        self.scope = scope
        self.owner = _owner(scope)

    async def transact(self, fn, *args, write=False, materials=None):
        def transaction():
            with _database(self.path, write=write) as db:
                if materials is not None:
                    prefs, _ = _read_settings(db, self.owner)
                    current = Directory.from_profiles(
                        self.scope,
                        prefs,
                        materials.profiles,
                    )
                    if current.revision != materials.directory.revision:
                        raise changed()
                return fn(db, self.owner, *args)

        return await run_sync_io(transaction)

    async def entries(self):
        return await self.transact(_entries)

    async def get(self, job):
        return await self.transact(_get, job)

    async def outputs(self, job):
        return await self.transact(_outputs, job)

    async def start(self, plan, materials):
        target = (
            await mission_flow.binding(plan, materials)
            if plan.auto_rounds
            else ""
        )
        return await self.transact(
            _start,
            plan,
            identity(plan, materials),
            materials,
            target,
            materials=materials,
            write=True,
        )

    async def action(self, prior, command, materials):
        return await self.transact(
            _action,
            prior.id,
            command,
            prior.authority,
            materials=materials,
            write=True,
        )

    async def tick(self, job, generation):
        return await self.transact(_tick, job, generation, write=True)

    async def renew_dispatch(self, job, slot, state):
        if state.deadline < time.time() + LEASE / 2:
            await self.transact(
                _renew_dispatch,
                job,
                slot,
                state.dispatch_id,
                write=True,
            )

    async def finish(
        self,
        job,
        slot,
        attempt,
        result,
        code,
        active,
        receipt="",
        decision=None,
    ):
        await self.transact(
            _finish,
            job,
            slot,
            attempt,
            result,
            code,
            active,
            receipt,
            decision,
            write=True,
        )
