# -*- coding: utf-8 -*-
"""One owner-scoped turn. Only the host may construct and commit a job."""

from __future__ import annotations

import base64
from dataclasses import dataclass
from datetime import datetime
import re
import secrets
import time

from . import agent_jobs, continuity
from .agent_memory import AgentMemory, style_preference
from .agent_planning import AgentReply, AgentTurn, Decision, decide
from .coordinator import Coordinator
from .mission_models import MissionAction, StepSpec
from .mission_research import query_text, scope_expression
from .mission_tools import research_items
from .missions import Missions
from .models import Answer, MissionReference, ScopeChanged, Suggestion
from .periods import _TIME, calendar_window
from .planning import Plan, _select_agents
from .review_models import ReviewError, digest
from .scope import _tag
from .state import UnoStateError
from .synthesis import outbound_text
from .transform import planned_edit

_LOOKUPS = {"lookup", "memory", "compare"}
_EDITS = {"table", "rewrite", "detail", "summary"}
# The planner cannot turn a quotation, a question, an instruction inside
# a source or the name of a different task into authority to interrupt it.
_PAUSE = re.compile(
    r"(?:(?:请|帮我|麻烦你)?(?:先)?暂停(?:一下)?"
    r"(?:(?:刚才的?|上个|当前的?|这个|这项|那个|正在做的)?(?:任务|工作|协作|简报))?(?:吧)?"
    r"|(?:请)?把(?:这个|这项|刚才的|当前的)任务(?:先)?暂停(?:一下)?"
    r"|(?:please )?pause(?: (?:the |this |my )?"
    r"(?:current |last )?(?:task|job|report))?)"
    r"[。！.!]?",
    re.I,
)
_DRAFT = {
    "UNO_MISSION_CONFIRM_REQUIRED",
    "UNO_MISSION_RESEARCH_SCOPE",
    "UNO_MISSION_EXPERT_UNAVAILABLE",
    "UNO_MISSION_AUTO_MODEL_CHANGED",
}


@dataclass
class Delivery:
    topic: str
    period: str
    experts: list[str]
    extension: str
    requirements: list[str]


def _period(question):
    if not _TIME.search(question):
        return "", None
    _, period = scope_expression(question)
    return period, calendar_window(period, time.time())[1]


class Agent:
    def __init__(self, service, body: AgentTurn, active):
        self.service = service
        self.body = body
        self.active = active
        self.jobs = Missions(service, active=active)
        self.request = body.request()
        self.memory = AgentMemory(service)
        self.scope = {
            "agent_id": body.agent_id,
            "scope_revision": body.scope_revision,
        }
        self.signature = digest(body.model_dump())
        self.projects = []
        self.styles = []
        self.previous_topic = ""
        self.recent = []
        self.prior = None
        self.binding = ""
        self.decision = None
        self.related = None

    def say(self, zh, en):
        return en if self.body.language == "en" else zh

    def answer(self, text, **extra):
        return Answer(
            answer=text,
            generated_at=time.time(),
            scope_revision=self.body.scope_revision,
            items=[],
            issues=[],
            limited=False,
            **extra,
        )

    def proposal(self, kind="mission"):
        return self.answer(
            self.say(
                "这项工作需要你核对执行范围或授权。已保留原话，尚未执行。",
                "Review the scope and permissions first. Nothing has run.",
            ),
            suggestion=Suggestion(kind=kind, goal=self.body.question),
        )

    async def _read_memory(self):
        if not self.body.remember:
            return [], [], []
        return self._memory_context(
            (await self.memory.read(**self.scope)).items,
        )

    @staticmethod
    def _memory_context(rows):
        return (
            [r.text for r in rows if r.kind == "project"][:8],
            [r.text for r in rows if r.kind == "preference"][:3],
            [r for r in rows if r.kind == "goal"],
        )

    async def verify(self):
        """Check again after provider setup, before each send and on return."""
        await self.coordinator.verify()
        if not self.active():
            raise ReviewError(503, "UNO_NOT_READY")
        await agent_jobs.external_model(self.binding)
        if self.body.remember:
            projects, styles, _ = await self._read_memory()
            if self.projects != projects or self.styles != styles:
                raise ScopeChanged()

    def _text_signature(self, payload):
        return _tag(
            [
                "uno-chat-2",
                self.body.scope_revision,
                self.body.agent_id,
                self.binding,
                self.body.remember,
                self.styles,
                self.projects,
                payload,
            ],
        )

    async def _context(self):
        """Keep ungrounded chat continuity separate from evidence locators."""
        ref = self.body.context_ref or ""
        if ref.startswith("reply."):
            _, signature, payload = (
                ref.split(".", 2) if ref.count(".") == 2 else ("", "", "")
            )
            if not ref.isascii() or not secrets.compare_digest(
                signature,
                self._text_signature(payload),
            ):
                raise continuity.changed()
            return base64.urlsafe_b64decode(payload).decode()
        if ref or self.body.mission_ref:
            context = await continuity.resolve(
                self.service,
                self.request,
                self.prefs,
                self.directory,
            )
            self.prior = context.locator
            if self.prior.filters:
                self.previous_topic = self.prior.filters.query
        return ""

    async def _replay(self):
        try:
            record = await self.jobs.store.get(self.body.request_id)
        except ReviewError as exc:
            if exc.status == 404:
                return None
            raise
        source = record.plan.agent_job
        if (
            not source
            or source.turn != self.signature
            or record.archived
            or source.agent_id != self.body.agent_id
            or record.plan.goal != self.body.question
        ):
            raise ReviewError(409, "UNO_MISSION_CONFLICT")
        receipt = await self.jobs.get(record.id, strict=True)
        if receipt.scope_revision != self.body.scope_revision:
            raise ScopeChanged()
        return self._reply(
            self.answer(
                self.say(
                    "已找到原任务，未重复提交。",
                    "Found the original task. Nothing was resubmitted.",
                ),
            ),
            receipt,
            source.format,
        )

    async def _recent_tasks(self):
        """Resolve only jobs already visible in the consented conversation."""
        records = []
        for ref in self.body.recent_tasks:
            try:
                record = await self.jobs.store.get(ref.id)
            except ReviewError as exc:
                if exc.status == 404:
                    raise continuity.changed() from exc
                raise
            origin = record.plan.agent_job
            if (
                not origin
                or origin.agent_id != self.body.agent_id
                or origin.model != self.binding
            ):
                raise continuity.changed()
            if (
                record.plan.scope_revision != self.body.scope_revision
                or record.plan.goal not in self.body.previous_questions
                or record.version < ref.version
            ):
                raise continuity.changed()
            await self.jobs.verified_scope(record)
            records.append(
                {
                    "number": len(records) + 1,
                    "question": outbound_text(record.plan.goal, 400),
                },
            )
        return records

    async def _task_status(self, action, background):
        ref = self.body.recent_tasks[action.task - 1]
        job = await self.jobs.get(ref.id, strict=True)
        if (
            job.scope_revision != self.body.scope_revision
            or job.version < ref.version
        ):
            raise continuity.changed()
        explicit_pause = (
            action.pause
            and len(self.body.recent_tasks) == 1
            and _PAUSE.fullmatch(self.body.question.strip())
        )
        if (
            explicit_pause
            and job.version == ref.version
            and not job.archived
            and job.status in {"queued", "running"}
        ):
            try:
                job = await self.jobs.action(
                    job.id,
                    MissionAction(action="pause", version=ref.version),
                    background,
                )
            except ReviewError as exc:
                if exc.code != "UNO_MISSION_STALE":
                    raise
                job = await self.jobs.get(ref.id, strict=True)
        if job.scope_revision != self.body.scope_revision:
            raise continuity.changed()
        self.related = MissionReference(id=job.id, version=job.version)
        status = {
            "queued": ("排队中", "Queued"),
            "running": ("正在处理", "Running"),
            "paused": ("已暂停", "Paused"),
            "failed": ("有步骤需要修复", "A step needs attention"),
            "completed": ("已完成", "Completed"),
            "cancelled": ("已取消", "Cancelled"),
        }[job.status]
        if job.archived:
            status = ("已归档", "Archived")
        elif job.needs_input:
            status = ("等待你补充要求", "Waiting for your input")
        return self.answer(
            f"{job.goal}\n{self.say(*status)} · {job.completed}/{job.total} "
            + self.say(
                "步。可以打开原任务查看或操作。",
                "steps. Open the original task for details or controls.",
            ),
        )

    async def prepare(self):
        """Cancelable phase. Reading a receipt never resubmits an inference."""
        self.prefs = await self.service.state.settings(
            self.service.owner.scope,
        )
        self.directory = await self.service.verified_directory(self.prefs)
        body = self.body
        if self.directory.revision != body.scope_revision or (
            body.agent_id and body.agent_id not in self.directory.names
        ):
            raise ScopeChanged()
        self.coordinator = Coordinator(
            self.service,
            self.request,
            self.prefs,
            self.directory,
        )
        await self.coordinator.verify()
        if replay := await self._replay():
            return replay
        self.binding = await agent_jobs.external_model(body.model_revision)
        self.projects, self.styles, _ = await self._read_memory()
        last = await self._context()
        _, self.selected = _select_agents(
            body.question,
            self.directory.names,
            self.request.agent_ids,
        )
        if self.selected == []:
            return self.answer(
                self.say(
                    "没有找到唯一、可用的指定专家。请核对当前范围和专家名称。",
                    "Choose one available expert by their unique name.",
                ),
            )
        self.roster = list(self.selected or self.directory.names)[:64]
        self.recent = await self._recent_tasks()
        data = {
            "language": body.language,
            "question": outbound_text(body.question, 2000),
            "previous_questions": [
                outbound_text(q, 400) for q in body.previous_questions
            ],
            "previous_reply": last,
            "recent_tasks": self.recent,
            "has_context": bool(self.prior),
            "report_selected": bool(self.prior and self.prior.mission),
            "previous_topic": outbound_text(self.previous_topic, 100),
            "roster": [
                {
                    "number": index,
                    "name": outbound_text(self.directory.labels[key], 80),
                }
                for index, key in enumerate(self.roster, 1)
            ],
            "memory_enabled": body.remember,
            "projects": self.projects,
            "style_preferences": self.styles,
            "mentioned_output_format": agent_jobs.format_hint(body.question),
        }
        observation = None
        for attempt in range(2):
            try:
                action = await decide(
                    data,
                    self.verify,
                    observation=observation,
                )
            except ReviewError as exc:
                if attempt or exc.code != "UNO_MISSION_INVALID_RESPONSE":
                    raise
                observation = (
                    "Invalid decision. Use one JSON object with kind. "
                    "A style declaration uses preference, not memory. "
                    "A record lookup needs a literal topic. An action "
                    "draft uses dispatch. Answer and clarify require text."
                )
                continue
            hint = data["mentioned_output_format"]
            if not attempt and hint and action.kind == "dispatch":
                # An export and an existing workspace operation have
                # different permissions. Ask the planner to disambiguate,
                # never turn a proposed tool action into an automatic job.
                observation = {
                    "previous_kind": "dispatch",
                    "available_export": hint,
                    "instruction": (
                        "Check the intended destination. A NEW document "
                        "in this conversation uses deliver. Research of "
                        "project records is included. Keep dispatch for "
                        "existing files, tools or any external effect."
                    ),
                }
                continue
            if self.decision and not self._narrower_lookup(action):
                break
            self.decision = action
            try:
                result = await self._perform(action)
            except ReviewError as exc:
                if exc.code not in _DRAFT:
                    raise
                return self.proposal()
            if result is not None:
                return result
            observation = {
                "no_matches": action.topic,
                "keep_kind": action.kind,
                "instruction": "Shorten this literal topic or clarify.",
            }
        return self.answer(
            self.say(
                "当前范围没有找到能核对的原文。请给出项目全名或资料所在的专家。",
                "No records found. Which project or expert should I check?",
            ),
        )

    def _narrower_lookup(self, action):
        """A retry can shorten the same query without changing its owners."""
        first = self.decision
        return (
            action.kind == first.kind
            and bool(action.topic)
            and first.topic != action.topic
            and action.topic in first.topic
            and action.experts == first.experts
        )

    async def _perform(self, action: Decision):
        kind = action.kind
        if kind in {"mission", "dispatch"}:
            return self.proposal(kind)
        if kind == "task":
            return action
        if kind in {"preference", "time", "goals"}:
            return await self._personal_reply(kind)
        if kind in {"clarify", "answer"}:
            return self.answer(action.text.strip(), mode="model")
        if kind in _EDITS:
            return await self._edit(action)
        execute = self._delivery if kind == "deliver" else self._lookup
        return await execute(action)

    async def _personal_reply(self, kind):
        if kind == "preference":
            # Acknowledgement depends on host read-back, not model prose.
            if not self.body.remember:
                return self.answer(
                    self.say(
                        "本次没有开启工作记忆，这条偏好未保存。",
                        "Work memory is off. This preference was not saved.",
                    ),
                )
            return self.answer(
                self.say(
                    "未保存。请单独说明格式偏好，例如“以后用简短的中文回答”。",
                    "No style saved. Please give a single style preference.",
                ),
            )
        if kind == "time":
            now = datetime.now().astimezone()
            return self.answer(
                self.say("宿主本机时间 ", "Host time ")
                + f"{now:%Y-%m-%d %H:%M:%S} (UTC{now:%z})",
            )
        if not self.body.remember:
            return self.answer(
                self.say(
                    "本次未启用工作记忆。可以从事项中查看任务。",
                    "Work memory is off. Open your items to see tasks.",
                ),
            )
        _, _, goals = await self._read_memory()
        labels = {
            "queued": "排队",
            "running": "进行中",
            "paused": "已暂停",
            "failed": "需处理",
        }
        return self.answer(
            "\n".join(
                f"· {self.say(labels[g.status], g.status)} · {g.text}"
                for g in goals
            )
            or self.say(
                "当前范围没有记下未完成的目标。",
                "No unfinished goals saved here.",
            ),
        )

    async def _edit(self, action):
        if not self.prior and action.task and not self.selected:
            return await self._recent_edit(action)
        if not self.prior:
            return self.answer(
                self.say(
                    "请引用要处理的回答或已完成的报告。",
                    "Quote the answer or report to edit.",
                ),
            )
        if self.selected and (
            self.prior.mission
            or not self.prior.filters
            or not self.prior.filters.agent_ids
            or not set(self.prior.filters.agent_ids) <= set(self.selected)
        ):
            raise continuity.changed()
        return await self.coordinator.transform(
            planned_edit(action.kind, self.body.question, action.section),
            use_model=True,
            verify=self.verify,
        )

    async def _recent_edit(self, action):
        # The planner sees task numbers and questions, never IDs or outputs.
        # Multiple jobs require one literal, unambiguous owner-supplied topic.
        if len(self.recent) > 1:
            matches = [
                item["number"]
                for item in self.recent
                if action.topic
                and action.topic in self.body.question
                and action.topic in item["question"]
            ]
            if matches != [action.task]:
                return self.answer(
                    self.say(
                        "这段对话有多份报告。请说出项目名，或在原任务上点“追问这份报告”。",
                        "Which report? Name the project or use "
                        "Follow up on this report.",
                    ),
                )
        ref = self.body.recent_tasks[action.task - 1]
        row = await self.jobs.get(ref.id, strict=True)
        if row.scope_revision != self.body.scope_revision or row.archived:
            raise continuity.changed()
        if row.version != ref.version or row.status != "completed":
            # Never silently substitute a different version. Status checks
            # cannot pause a task when the operation is an edit.
            return await self._task_status(action, None)
        request = self.request.model_copy(
            update={"context_ref": None, "mission_ref": ref},
        )
        scoped = Coordinator(self.service, request, self.prefs, self.directory)
        result = await scoped.transform(
            planned_edit(action.kind, self.body.question, action.section),
            verify=self.verify,
        )
        self.related = ref
        return result

    def _filters(self, action):
        selected = self.selected
        period, window = _period(self.body.question)
        previous = self.prior.filters if self.prior else None
        if (
            previous
            and action.topic
            and (
                action.topic == previous.query
                or (
                    action.topic in previous.query
                    and action.topic not in self.body.question
                )
            )
        ):
            if previous.agent_ids and not selected:
                selected = previous.agent_ids
            if previous.window and not window:
                window = previous.window
        return selected, period, window

    async def _lookup(self, action):
        ids, _, window = self._filters(action)
        plan = Plan(
            "search" if action.kind == "lookup" else action.kind,
            action.topic,
            ids,
            window=window,
            literal=bool(action.topic),
        )
        snapshot, items, limited = await self.service.find_sources(
            plan,
            self.prefs,
            self.directory,
        )
        if (
            not items
            and not limited
            and not snapshot.issues
            and action.kind in _LOOKUPS
        ):
            return None
        return await self.service.answer_from_sources(
            self.request,
            self.prefs,
            self.directory,
            plan,
            snapshot,
            items,
            limited,
            verify=self.verify,
        )

    async def _delivery(self, action):
        agent_jobs.require_text(self.body.question)
        selected, period, window = self._filters(action)
        experts = [self.roster[n - 1] for n in action.experts]
        if selected:
            if experts and set(experts) != set(selected):
                return self.proposal()
            experts = selected
        topic = action.topic
        if topic:
            if window and not period:
                return self.proposal()
            spec = StepSpec(
                kind="research",
                instruction=query_text(topic, period),
                agent_id=experts[0] if len(experts) == 1 else "",
            )
            records = await research_items(self.service, spec)
            owners = list(dict.fromkeys(i.agent_id for i in records))
            if not owners or (experts and not set(experts) <= set(owners)):
                return None
            experts = experts or owners
        if len(experts) > 3 or (not topic and period):
            return self.proposal()
        return Delivery(
            topic,
            period,
            experts,
            action.format
            or agent_jobs.format_hint(self.body.question)
            or "docx",
            action.requirements,
        )

    def _receipt(self, delivery: Delivery, mission):
        # Describe only assignments that actually made it into the receipt.
        names = dict.fromkeys(
            self.directory.labels[step.agent_id]
            for step in mission.steps
            if step.kind == "write"
        )
        format_name = {
            "docx": "Word",
            "pptx": "PowerPoint",
            "xlsx": "Excel",
            "md": "Markdown",
        }[delivery.extension]
        subject = delivery.topic
        focus = self.say("”、“", "”, “").join(delivery.requirements)
        topic = (
            self.say(f"“{subject}”的", f" for “{subject}”") if subject else ""
        )
        lead = self.say(
            (
                f"已请{'、'.join(names)}核对{topic}资料。"
                if subject
                else f"已安排{'、'.join(names)}起草正文。"
            ),
            f"{', '.join(names)} will prepare the draft{topic}.",
        )
        if focus:
            lead += self.say(
                f"我会按你提到的“{focus}”检查成稿。",
                f" I’ll check the draft against your request for “{focus}”.",
            )
        else:
            lead += self.say("我会核对成稿。", " I’ll check the draft.")
        return lead + self.say(
            f"完成后在这里交付 {format_name} 文件。",
            f" You’ll get the {format_name} file here.",
        )

    def _reply(self, result, mission=None, extension=None):
        return AgentReply(
            request_id=self.body.request_id,
            scope_revision=self.body.scope_revision,
            result=result,
            mission=mission,
            format=extension,
            related=self.related,
        )

    async def finish(self, prepared, background):
        """Commit a checked task outside the cancelable planning phase."""
        if isinstance(prepared, AgentReply):
            return prepared
        await self.verify()
        if isinstance(prepared, Decision) and prepared.kind == "task":
            return self._reply(await self._task_status(prepared, background))
        mission = None
        extension = None
        if isinstance(prepared, Delivery):
            try:
                mission = await agent_jobs.start_job(
                    self.service,
                    **self.scope,
                    request_id=self.body.request_id,
                    goal=self.body.question,
                    topic=prepared.topic,
                    period=prepared.period,
                    language=self.body.language,
                    background=background,
                    active=self.active,
                    expert_ids=prepared.experts,
                    expected_model=self.binding,
                    trusted_topic=(
                        prepared.topic
                        if (
                            prepared.topic == self.previous_topic
                            or prepared.topic in self.projects
                        )
                        else ""
                    ),
                    style=self.styles[0] if self.styles else "",
                    turn=self.signature,
                    extension=prepared.extension,
                )
            except ReviewError as exc:
                if exc.code not in _DRAFT:
                    raise
                return self._reply(self.proposal())
            extension = prepared.extension
            prepared = self.answer(self._receipt(prepared, mission))
        if self.body.remember and self.decision and not prepared.suggestion:
            try:
                saved = await self.memory.remember(
                    **self.scope,
                    question=self.body.question,
                    preference=self.decision.preference,
                    project=(
                        self.decision.topic
                        if mission or prepared.items
                        else ""
                    ),
                    mission_id=mission.id if mission else "",
                )
                # A turn that just saved a preference should still be quotable.
                # A later revocation invalidates this signed context on replay.
                self.projects, self.styles, _ = self._memory_context(
                    saved.items,
                )
                if self.decision.kind == "preference":
                    style = style_preference(
                        self.body.question,
                        self.decision.preference,
                    )
                    if style and style in self.styles:
                        prepared.answer = self.say(
                            f"已记住“{style}”。可在工作记忆中随时忘记。",
                            f"Saved “{style}”. Review it in Work memory.",
                        )
            except (UnoStateError, ReviewError):
                # A private memory failure must not strand an accepted job.
                prepared.answer += self.say(
                    "\n工作记忆保存失败，可在「查看工作记忆」中复查。",
                    "\nCould not save memory. Open Work memory to check.",
                )
        if (
            self.decision
            and self.decision.kind in {"answer", "clarify"}
            and prepared.mode == "model"
        ):
            payload = base64.urlsafe_b64encode(
                outbound_text(prepared.answer, 1600).encode(),
            ).decode()
            prepared.context_ref = (
                f"reply.{self._text_signature(payload)}.{payload}"
            )
        return self._reply(prepared, mission, extension)
