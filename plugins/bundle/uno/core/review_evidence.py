# -*- coding: utf-8 -*-
"""Plan expert assignments and rebuild receipts from current evidence."""

from __future__ import annotations

import re
import time
from collections import defaultdict
from dataclasses import dataclass

from .comparison import measurement_note
from .models import Evidence
from .review_models import (
    MemberReceipt,
    Record,
    Review,
    ReviewError,
    ReviewPlan,
    StoredMember,
    digest,
    fingerprint,
)
from .scope import Directory
from .sources_catalog import Profile
from .synthesis import fragments

_LITERAL_BRACKETS = str.maketrans("[]", "［］")

_ROLES = (
    (
        "核对原始对象、样品编号、地点和记录值。",
        "Check the original object, sample ID, location and recorded value.",
    ),
    (
        "独立核对测量条件、单位、时间和方法。",
        "Independently check the conditions, units, time and method.",
    ),
)
_ROLE_HINTS = (
    re.compile("地质|建模|样品|地层|现场|geolog|field|sample", re.I),
    re.compile("复核|实验|检测|质量|校核|test|lab|quality|review", re.I),
)


def assignment(request: ReviewPlan, index: int) -> str:
    return " ".join(
        filter(None, (_ROLES[index][request.language == "en"], request.goal)),
    )


def authority(ids, profiles, memory):
    # Stable across restarts, including workspace moves or changes in eligible
    # memory roots. A watch/quiet-hour change alone has no bearing on a review.
    if any(key not in profiles for key in ids):
        return ""
    return digest(
        [
            memory,
            [
                (
                    p.agent_id,
                    p.name,
                    str(p.path),
                    p.roots,
                    p.session_dir,
                    list(map(str, p.nested)),
                )
                for p in (profiles[key] for key in ids)
            ],
        ],
    )


@dataclass
class Materials:
    directory: Directory
    profiles: dict[str, Profile]
    memory: bool
    evidence: list[Evidence]

    def plan(self, request):
        grouped = defaultdict(list)
        for item in self.evidence:
            note = item.kind == "memory" and item.path and item.line
            reply = (
                item.kind == "message"
                and item.role == "assistant"
                and item.chat_id
                and item.message_id
            )
            if item.excerpt and (note or reply):
                grouped[item.agent_id].append(item)
        if len(grouped) < 2:
            raise ReviewError(422, "UNO_REVIEW_NEEDS_TWO_EXPERTS")
        members = []
        for hint in _ROLE_HINTS:
            agent = max(
                grouped,
                key=lambda key, hint=hint: (
                    bool(hint.search(self.profiles[key].name)),
                    max(item.score for item in grouped[key]),
                    len(grouped[key]),
                ),
            )
            selected = grouped.pop(agent)
            sources = list(dict.fromkeys(map(fingerprint, selected)))[:3]
            members.append(StoredMember(agent_id=agent, fingerprints=sources))
        return Record(
            id=request.request_id,
            request=request,
            created_at=time.time(),
            authority=authority(
                [m.agent_id for m in members],
                self.profiles,
                self.memory,
            ),
            members=members,
        )

    def packets(self, record):
        ids = [m.agent_id for m in record.members]
        if authority(ids, self.profiles, self.memory) != record.authority:
            raise ReviewError(409, "UNO_REVIEW_SCOPE_CHANGED")
        lookup = {fingerprint(item): item for item in self.evidence}
        try:
            return [
                [lookup[key] for key in m.fingerprints] for m in record.members
            ]
        except KeyError as exc:
            raise ReviewError(409, "UNO_REVIEW_SCOPE_CHANGED") from exc


def checked_indices(packet, results):
    canonical = fragments(packet)
    keep = []
    for index, quote in results:
        if (
            type(index) is not int
            or not 1 <= index <= len(canonical)
            or quote != canonical[index - 1]["excerpt"]
            or not quote
        ):
            raise ReviewError(422, "REVIEW_INVALID_RESPONSE")
        if index not in keep:
            keep.append(index)
    return keep


_SAMPLE = re.compile(
    r"(?:^|[，。；,;\s])(?:样品编号|岩心编号|sample id)\s*[:：=]?\s*"
    r"(?:为|是)?\s*([a-z0-9][a-z0-9_.-]{0,39})(?=$|[，。；,;\s])",
    re.I,
)
_TEMPERATURE = re.compile(
    r"(?:^|[，。；,;\s])(?:测试温度|实验温度|test temperature)\s*[:：=]?\s*"
    r"(?:为|是)?\s*([+-]?\d+(?:\.\d+)?\s*(?:℃|°C|摄氏度))"
    r"(?=$|[，。；,;\s])",
    re.I,
)


def _conditions(members, en):
    # Show only explicitly labelled source fields. A differing condition can
    # guide a follow-up but cannot establish why two measurements differ.
    rows = []
    for pattern, zh, english in (
        (_SAMPLE, "样品编号", "Sample ID"),
        (_TEMPERATURE, "测试温度", "Test temperature"),
    ):
        fields = []
        for member in members:
            values = [
                f"{match[1]} [{number}]"
                for number, item in enumerate(member.items, 1)
                for match in pattern.finditer(item.excerpt)
            ]
            unavailable = "not identified" if en else "未识别到明确记录"
            fields.append(
                f"{member.agent_name} " + (", ".join(values) or unavailable),
            )
        rows.append((english if en else zh) + " · " + " / ".join(fields))
    return "\n".join(rows)


def _summary(members, en):
    finished = [m for m in members if m.status == "completed"]
    total = len(finished)
    if total == 0:
        if all(m.status == "planned" for m in members):
            return (
                "Review the assignments and source excerpts before confirming."
                if en
                else "请核对分工和将发送给各专家的资料，确认后开始复核。"
            )
        return (
            "Neither expert has returned a checked finding yet."
            if en
            else "两位专家均尚未交回有原文依据的结果。"
        )
    result = (
        f"{total}/2 experts returned findings with checked sources."
        if en
        else f"{total}/2 位专家已交回可核对原文的结果。"
    )
    refs = [
        f"{m.agent_name} [{i}]"
        for m in finished
        for i in range(1, len(m.items) + 1)
    ]
    note = measurement_note([i for m in finished for i in m.items], en)
    if note:
        note = re.sub(r"\[(\d+)\]", lambda n: refs[int(n[1]) - 1], note)
        result += " " + note
        result += (
            " These excerpts do not establish why the values differ. "
            "Check whether both records use the same sample, units, "
            "measurement conditions and method."
            if en
            else "仅凭这些原文还无法确定差异的成因。" "请核对两处记录的样品、单位、测量条件和方法是否一致。"
        )
        if any(
            re.search("孔隙度|岩心|样品|porosity|sample", item.excerpt, re.I)
            for member in finished
            for item in member.items
        ):
            result += "\n" + _conditions(finished, en)
        return result
    if total == 1:
        return result + (
            " The other assignment is outstanding." if en else "另一个分工仍缺少可用结果。"
        )
    return result + (
        " Compare the records' scope and conditions in the source entries."
        if en
        else "请结合两位专家的原文核对记录对象和条件。"
    )


def receipt(record, materials):
    members = []
    for index, (state, packet) in enumerate(
        zip(record.members, materials.packets(record)),
    ):
        finding = None
        if state.status == "completed":
            packet = [packet[i - 1] for i in state.quotes]
            finding = "\n".join(
                f"[{i}] {item.excerpt.translate(_LITERAL_BRACKETS)}"
                for i, item in enumerate(packet, 1)
            )
        members.append(
            MemberReceipt(
                slot=index + 1,
                agent_id=state.agent_id,
                agent_name=materials.directory.labels[state.agent_id],
                assignment=assignment(record.request, index),
                status=state.status,
                attempt=state.attempt,
                code=state.code,
                finding=finding,
                items=packet,
            ),
        )
    return Review(
        **record.entry().model_dump(),
        goal=record.request.goal,
        scope_revision=materials.directory.revision,
        members=members,
        summary=_summary(members, record.request.language == "en"),
    )
