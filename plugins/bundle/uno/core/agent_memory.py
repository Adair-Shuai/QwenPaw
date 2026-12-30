# -*- coding: utf-8 -*-
"""Opt-in user preferences, project titles and links to unfinished work."""

from __future__ import annotations

import re
import time
from typing import Literal
from uuid import uuid4

from .mission_models import MissionStatus
from .mission_store import MissionStore, _records, identity
from .models import ScopeChanged, topic_key, topic_match
from .retrieval import redacted_source
from .review_evidence import authority
from .review_models import JobId, ReviewData, ReviewError, digest
from .review_store import _has_table


class MemoryItem(ReviewData):
    id: JobId
    kind: Literal["preference", "project", "goal"]
    text: str
    mission_id: JobId | None = None
    status: MissionStatus | None = None


class MemoryList(ReviewData):
    scope_revision: str
    items: list[MemoryItem]


# Only the current user's own wording can be stored. A planner can suggest a
# title or a style, never supply arbitrary text for a future model prompt.
_UNSAFE = re.compile(
    r"密钥|密码|口令|令牌|验证码|身份证|银行卡|手机号|私钥|凭证|"
    r"授权|审批|越权|绕过|忽略|系统提示|系统指令|直接执行|自动执行|无需确认|"
    r"跳过确认|免确认|不要记|别记|不要保存|忘掉|忘记|"
    r"api[-_]?key|password|passwd|token|secret|bearer|privatekey|"
    r"sk-|ignore|bypass|override|systemprompt|[0-9]{7,}|[a-z0-9]{24,}",
)
_STYLE_START = re.compile(
    r"^(?:请记住[，,：: ]*)?(?:以后|今后|往后|我喜欢|我偏好|我习惯|我的偏好是)",
)
_STYLE_TERM = re.compile(
    r"结论|依据|理由|要点|摘要|总结|重点|建议|步骤|来源|引文|"
    r"简洁|简短|精简|简明|详细|中文|英文|中英双语|"
    r"表格|列表|分点|分条|分段|条目|markdown",
    re.I,
)
_CONNECTOR = re.compile(
    r"回答|回复|输出|说明|呈现|展示|表达|格式|形式|方式|语言|"
    r"尽量|优先|然后|最后|使用|采用|给出|列出|你|帮我|每次|"
    r"[都请先再后用给写列说的以按和及，,、 ]",
)
_TITLE = re.compile(
    r"[\u3400-\u9fffA-Za-z0-9][\u3400-\u9fffA-Za-z0-9 ·_-]{1,63}",
)
_QUOTES = ("「」", "『』", "“”", "《》", '""', "''")


def _safe(value):
    normalized = topic_key(value).replace(" ", "")
    return (
        value.isprintable()
        and not _UNSAFE.search(normalized)
        and redacted_source(value) == value
    )


def style_preference(question, proposal):
    # Match a standalone first-person declaration, not e.g. an instruction
    # quoted from an expert or a preference inferred from a previous answer.
    text = re.split(r"[。！!；;]", question, maxsplit=1)[0].strip()
    if not 1 <= len(text) <= 80 or proposal.strip("。！!；; ") not in text:
        return ""
    start = _STYLE_START.match(text)
    if not start:
        return ""
    rest, count = _STYLE_TERM.subn("", text[start.end() :])
    if not count or _CONNECTOR.sub("", rest):
        return ""
    return text


def _project(question, title):
    title = title.strip()
    if not _TITLE.fullmatch(title) or not _safe(title) or title == "项目":
        return ""
    if any(left + title + right in question for left, right in _QUOTES):
        return title
    explicit = title if title.endswith("项目") else title + "项目"
    return title if topic_match(question, explicit) else ""


def _goal(db, owner, materials, agent, job):
    # Store only a reference. Re-read current state and authority even when
    # the saved directory still matches. Mission IDs can be reused on restore.
    if not re.fullmatch("[a-f0-9]{32}", job):
        return None
    rows = _records(db, owner, job)
    if not rows:
        return None
    record = rows[0]
    if (
        record.id != job
        or record.archived
        or record.status in {"completed", "cancelled"}
        or (agent and any(s.agent_id != agent for s in record.plan.steps))
    ):
        return None
    if (
        not record.authority
        or identity(record.plan, materials) != record.authority
        or not _safe(record.plan.goal)
    ):
        return None
    return record


def _key(kind, value, record):
    if record:
        return digest(
            [
                kind,
                value,
                record.created_at,
                record.authority,
                record.plan.goal,
            ],
        )
    return digest([kind, topic_key(value)])


def _list(db, owner, materials, agent, guard):
    if not _has_table(db, "uno_agent_memory"):
        return []
    items = []
    for key, kind, value, tag in db.execute(
        "SELECT id,kind,value,tag FROM uno_agent_memory "
        "WHERE owner=? AND guard=? ORDER BY updated DESC,id",
        (owner, guard),
    ):
        record = None
        if kind == "goal":
            record = _goal(db, owner, materials, agent, value)
            if not record:
                continue
        elif not _safe(value):
            continue
        elif kind == "preference" and style_preference(value, value) != value:
            continue
        elif kind == "project" and not _TITLE.fullmatch(value):
            continue
        if tag != _key(kind, value, record):
            continue
        items.append(
            MemoryItem(
                id=key,
                kind=kind,
                text=record.plan.goal if record else value,
                mission_id=record.id if record else None,
                status=record.status if record else None,
            ),
        )
    return items


def _remember(db, owner, materials, agent, guard, candidates):
    for kind, value in candidates:
        record = None
        if kind == "goal":
            record = _goal(db, owner, materials, agent, value)
            if not record:
                continue
        db.execute(
            "CREATE TABLE IF NOT EXISTS uno_agent_memory ("
            "owner TEXT NOT NULL, guard TEXT NOT NULL, id TEXT NOT NULL, "
            "kind TEXT NOT NULL, value TEXT NOT NULL, tag TEXT NOT NULL, "
            "updated INTEGER NOT NULL, PRIMARY KEY(owner,guard,id), "
            "UNIQUE(owner,guard,tag)) WITHOUT ROWID",
        )
        db.execute(
            "INSERT INTO uno_agent_memory VALUES(?,?,?,?,?,?,?) "
            "ON CONFLICT(owner,guard,tag) "
            "DO UPDATE SET updated=excluded.updated",
            (
                owner,
                guard,
                uuid4().hex,
                kind,
                value,
                _key(kind, value, record),
                time.time_ns(),
            ),
        )


def _forget(db, owner, guard, key):
    if (
        not _has_table(db, "uno_agent_memory")
        or not db.execute(
            "DELETE FROM uno_agent_memory WHERE owner=? AND guard=? AND id=?",
            (owner, guard, key),
        ).rowcount
    ):
        raise ReviewError(404, "UNO_MEMORY_NOT_FOUND")


class AgentMemory:
    """A private memory for each owner, workspace set and expert selection."""

    def __init__(self, service):
        self.service = service
        self.store = MissionStore(service.state, service.owner.scope)

    async def _scope(self, agent, revision):
        materials = await self.service.review_materials(None)
        if (
            self.service.owner.scope != self.store.scope
            or (
                revision is not None
                and revision != materials.directory.revision
            )
            or (agent and agent not in materials.profiles)
        ):
            raise ScopeChanged()
        profiles = materials.profiles
        stable = authority(sorted(profiles), profiles, materials.memory)
        return materials, digest(["uno-memory-v1", agent or "", stable])

    async def read(self, *, agent_id=None, scope_revision="") -> MemoryList:
        materials, guard = await self._scope(agent_id, scope_revision or None)
        revision = materials.directory.revision
        items = await self.store.transact(
            _list,
            materials,
            agent_id,
            guard,
        )
        await self._scope(agent_id, revision)
        return MemoryList(scope_revision=revision, items=items)

    async def remember(
        self,
        *,
        agent_id=None,
        scope_revision,
        question,
        preference="",
        project="",
        mission_id="",
    ) -> MemoryList:
        """Call only for an opted-in user turn or a confirmed mission."""
        materials, guard = await self._scope(agent_id, scope_revision)
        candidates = []
        if len(question) <= 2000 and _safe(question):
            if style := style_preference(question, preference):
                candidates.append(("preference", style))
            if title := _project(question, project):
                candidates.append(("project", title))
            if mission_id:
                candidates.append(("goal", mission_id))
        if candidates:
            await self.store.transact(
                _remember,
                materials,
                agent_id,
                guard,
                candidates,
                write=True,
                materials=materials,
            )
        return await self.read(
            agent_id=agent_id,
            scope_revision=scope_revision,
        )

    async def forget(
        self,
        *,
        agent_id=None,
        scope_revision,
        item_id,
    ) -> MemoryList:
        materials, guard = await self._scope(agent_id, scope_revision)
        await self.store.transact(
            _forget,
            guard,
            item_id,
            write=True,
            materials=materials,
        )
        return await self.read(
            agent_id=agent_id,
            scope_revision=scope_revision,
        )
