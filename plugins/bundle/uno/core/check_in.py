# -*- coding: utf-8 -*-
"""A short, grounded handoff when the owner returns to Uno."""

from __future__ import annotations

import re
import time

from .models import Answer


_CHECK_IN = re.compile(
    r"(?:uno[，,、 ]+)?(?:我回来了(?:[，,、 ]*(?:先看什么|有什么需要我处理的))?"
    r"|我该先看什么|我现在应该先处理什么|现在最需要我处理什么"
    r"|i['’]m back(?:[, ]+what needs my attention)?"
    r"|what should i (?:look at|handle) first)[。？！.!? ]*",
    re.IGNORECASE,
)


def is_check_in(question: str) -> bool:
    return bool(_CHECK_IN.fullmatch(question.strip()))


_STEPS = {
    "approval": (
        "等你决定，打开原会话查看审批请求",
        "needs your decision. Review the approval in its chat",
    ),
    "failed": (
        "运行失败，打开原记录查看原因",
        "failed. Open the original record to see why",
    ),
    "timed_out": (
        "运行超时，打开原记录核对执行状态",
        "timed out. Check its state in the original record",
    ),
    "update": (
        "有了新进展，打开来源看专家的记录",
        "has an update. Open the source to see what changed",
    ),
    "completed": (
        "已返回完成回执，打开来源核对交付",
        "has a completion receipt. Open it to check the result",
    ),
}


def check_in_answer(directory, snapshot, notices, prefs, request) -> Answer:
    en = request.language == "en"
    lines = []
    items = []
    # Put the soonest pending decision first. Keep the existing ordering
    # of failures, watched topics and completions for the other positions.
    ranked = sorted(
        notices,
        key=lambda n: (0, n.evidence.expires_at or float("inf"))
        if n.kind == "approval"
        else (1, 0),
    )
    for number, notice in enumerate(ranked[:3], 1):
        item = notice.evidence
        items.append(item)
        title = item.title.replace("[", "［").replace("]", "］")
        name = directory.labels.get(item.agent_id, item.agent_id)
        name = name.replace("[", "［").replace("]", "］")
        lines.append(
            f"{name} · {title} — {_STEPS[notice.kind][int(en)]} [{number}]",
        )
    limited = snapshot.limited or bool(snapshot.issues)
    if lines:
        lines.insert(0, "I’d start here." if en else "建议你先看这里。")
    elif not prefs.proactive:
        lines.append(
            "Tracking is paused. I can still look up a project."
            if en
            else "主动跟进已暂停。告诉我项目名，我仍可以帮你找工作记录。",
        )
    elif limited:
        lines.append(
            "I found no alerts in the sources I could check."
            if en
            else "在这次成功检查的来源里，没有找到需要你跟进的事项。",
        )
    else:
        lines.append(
            "I found no current alerts in this scope."
            if en
            else "当前范围里没有新的待处理提醒。",
        )
        if not request.agent_ids:
            if prefs.watch_topics:
                labels = (", " if en else "、").join(prefs.watch_topics)
                lines.append(
                    f"I'm still watching {labels}."
                    if en
                    else f"我会继续关注{labels}。",
                )
            else:
                lines.append(
                    "You can ask me to track a project. Try “Watch «Atlas»”."
                    if en
                    else "有要持续跟的事，可以告诉我“帮我盯着「青山项目」”。",
                )
    if limited:
        lines.append(
            "Some sources need another check. See the briefing."
            if en
            else "这次检查覆盖有限，工作简报中可以查看并复查来源。",
        )
    return Answer(
        scope_revision=directory.revision,
        answer="\n".join(lines),
        items=items,
        issues=snapshot.issues,
        limited=limited,
        generated_at=time.time(),
        scoped=bool(request.agent_ids),
    )
