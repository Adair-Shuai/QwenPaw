# -*- coding: utf-8 -*-
"""Grounded local briefings. No network access, generated facts or tool use."""

from __future__ import annotations

import re
from datetime import datetime

from .comparison import by_expert, measurement_note, repeated_replies
from ..bridge.tasks import task_store
from .models import Attention, Evidence, Preferences, Snapshot
from .planning import Plan
from .periods import adjacent_days
from .retrieval import plan_query
from .table_values import display_reading

ANSWER_LIMIT = 12
_STATES = {
    "pending": ("待审批", "Awaiting approval"),
    "running": ("执行中", "Running"),
    "failed": ("执行失败", "Failed"),
    "timed_out": ("执行超时", "Timed out"),
    "completed": ("已完成", "Completed"),
    "cancelled": ("已取消", "Cancelled"),
}


def _day(item: Evidence) -> str:
    if item.updated_at is None:
        return ""
    return datetime.fromtimestamp(item.updated_at).date().isoformat()


def _by_day(items: list[Evidence]) -> list[Evidence]:
    """Keep both dates visible even if the latest day fills the answer."""
    first = {}
    rest = []
    for entry in items:
        day = _day(entry)
        if day and day not in first:
            first[day] = entry
        else:
            rest.append(entry)
    return [*(first[day] for day in sorted(first)), *rest]


def evidence_for(
    plan: Plan,
    snapshot: Snapshot,
    attention: list[Attention],
) -> tuple[list[Evidence], bool]:
    """Separate proven work states from matches inside conversational text."""
    candidates = snapshot.items
    if plan.intent == "attention":
        candidates = [
            notice.evidence
            for notice in attention
            if notice.kind in {"approval", "failed", "timed_out"}
        ]
    elif plan.intent == "updates":
        candidates = [
            notice.evidence for notice in attention if notice.kind == "update"
        ]
    elif plan.intent in {"running", "failed", "completed"}:
        states = (
            {"failed", "timed_out"}
            if plan.intent == "failed"
            else {plan.intent}
        )
        candidates = sorted(
            (
                item
                for item in snapshot.activities
                if item.state in states
                and (
                    item.kind == "task"
                    or (item.kind == "chat" and plan.intent != "completed")
                )
            ),
            key=lambda item: item.updated_at or 0,
            reverse=True,
        )
    if plan.states:
        candidates = [item for item in candidates if item.state in plan.states]
    if plan.query and plan.intent in {
        "attention",
        "updates",
        "running",
        "failed",
        "completed",
    }:
        query = plan_query(plan.query, literal=plan.literal)
        candidates = [
            item
            for item in candidates
            if query.score(f"{item.agent_name} {item.title} {item.excerpt}")
        ]
    if plan.memory_only:
        candidates = [item for item in candidates if item.kind == "memory"]
    matches = [item for item in candidates if plan.in_window(item.updated_at)]
    if plan.intent == "compare":
        matches = by_expert(matches)
    if adjacent_days(plan.window) and plan.intent in {
        "search",
        "value",
        "memory",
        "overview",
    }:
        matches = _by_day(matches)
    return (
        matches[:ANSWER_LIMIT],
        snapshot.limited or len(matches) > ANSWER_LIMIT,
    )


def _plain(text: str, length: int) -> str:
    # A copied "[2]" from a transcript must not become a new citation.
    value = re.sub(r"\[(\d+)\]", r"［\1］", " ".join(text.split()))
    return value if len(value) <= length else value[:length].rstrip() + "…"


def _describe(
    item: Evidence,
    index: int,
    en: bool,
    summary: str = "",
    dated: bool = False,
) -> str:
    title = _plain(item.title, 58)
    excerpt = _plain(display_reading(item.excerpt), 126)
    label = ""
    if item.kind == "memory":
        label = "Memory" if en else "记忆"
    elif item.kind == "chat" and item.state == "completed":
        label = "Turn ended" if en else "本轮已结束"
    elif item.state in _STATES:
        label = _STATES[item.state][int(en)]
    if item.role == "user":
        label = "Request" if en else "用户提问"
    elif item.role == "assistant" and not label:
        label = "Reply" if en else "专家回复"
    if item.kind == "approval":
        action = (
            f"Review {title} in the original chat"
            if en
            else f"请到原会话核对 {title} 的申请"
        )
    elif item.state in {"failed", "timed_out"}:
        action = (
            f"{title} · Open the original run to check the cause"
            if en
            else f"{title} · 打开原任务查看原因"
        )
    elif summary:
        action = summary
        label = "AI summary" if en else "模型摘要"
    elif excerpt and item.kind in {"memory", "message", "chat"}:
        action = excerpt
    else:
        action = title
    sections = [
        _day(item) if dated else "",
        _plain(item.agent_name, 44),
        label,
        action,
    ]
    return f"[{index}] " + " · ".join(part for part in sections if part)


def _detail_lines(items, summaries, plan: Plan, en: bool) -> list[str]:
    dated = adjacent_days(plan.window)
    groups = (
        repeated_replies(items, summaries)
        if plan.intent == "compare" and not dated
        else {}
    )
    folded = {index for ids in groups.values() for index in ids}
    lines = []
    for index, item in enumerate(items, 1):
        if index in folded or (len(lines) >= 5 and index not in summaries):
            continue
        summary = " ".join(summaries.get(index, []))
        line = _describe(item, index, en, summary, dated)
        if extra := groups.get(index):
            citations = " ".join(f"[{other}]" for other in extra)
            label = "Same excerpt" if en else "相同摘录"
            line += f"  · {label} {citations}"
        lines.append(line)
    if len(items) > len(lines) + len(folded):
        lines.append(
            "See the remaining sources below." if en else "其余记录见下方来源。",
        )
    return lines


def _research_brief(plan, items, snapshot, prefs, limited, en) -> str:
    if not plan.query:
        return (
            "Which project should I research? Try “Research brief on «Atlas»”."
            if en
            else "要调研哪个项目？请给我一个项目名，例如“调研「青山项目」”。"
        )
    topic = _plain(plan.query, 80)
    lines = [f"Research brief · {topic}" if en else f"项目研究简报 · {topic}"]
    work, notes = [], []
    for index, item in enumerate(items, 1):
        group = notes if item.kind == "memory" else work
        group.append(_describe(item, index, en, dated=True))
    lines.append("Work records" if en else "工作记录")
    lines.extend(
        work
        or [
            (
                "No matching work records in the sources checked."
                if en
                else "在已检查的来源中未找到匹配的工作记录。"
            ),
        ],
    )
    lines.append("Expert memory" if en else "专家记忆")
    if not prefs.include_memory:
        lines.append("Memory search is off." if en else "记忆检索已关闭。")
    else:
        lines.extend(
            notes
            or [
                (
                    "No matching memory in the sources checked."
                    if en
                    else "在已检查的来源中未找到匹配的记忆。"
                ),
            ],
        )
    if note := measurement_note(items, en):
        lines.append(note)
    if task_store is None:
        lines.append(
            "This host has no verifiable background task receipts."
            if en
            else "当前宿主未提供可核验归属的后台任务回执。",
        )
    if not snapshot.agents:
        lines.append(
            "No readable experts in this scope." if en else "当前范围内没有可读取的专家。",
        )
    if limited or snapshot.issues:
        lines.append(
            "Coverage is partial. Only the records checked are shown."
            if en
            else "本次覆盖有限，仅列出已核对的记录。",
        )
    if plan.window:
        lines.append(
            "Messages use their own timestamps. Memory uses file updates."
            if en
            else "消息按发送时间、记忆按文件更新时间筛选。",
        )
    return "\n".join(lines)


def _specific(plan: Plan, total: int, en: bool) -> str | None:
    if len(plan.states) != 1:
        return None
    state = next(iter(plan.states))
    if not total:
        return {
            "pending": ("没有查到待审批事项。", "No pending approvals found."),
            "failed": ("没有查到执行失败的记录。", "No failed work found."),
            "timed_out": ("没有查到执行超时的记录。", "No timeouts found."),
        }[state][int(en)]
    suffix = "" if total == 1 else "s"
    return {
        "pending": (
            f"有 {total} 项待审批。请到原会话核对并决定。",
            f"Review {total} pending approval{suffix} in the original chat.",
        ),
        "failed": (
            f"找到了 {total} 条失败记录。",
            f"Found {total} failure{suffix}.",
        ),
        "timed_out": (
            f"找到了 {total} 条超时记录。",
            f"Found {total} timeout{suffix}.",
        ),
    }[state][int(en)]


def _no_matches(
    plan: Plan,
    snapshot: Snapshot,
    limited: bool,
    en: bool,
) -> str:
    if not snapshot.agents:
        return (
            "No experts are available. Check the scope and expert status."
            if en
            else "当前范围内没有可读取的专家。请核对 Uno 的检索范围和专家状态。"
        )
    if snapshot.issues or limited:
        return (
            "No matches so far. Some sources could not be checked."
            if en
            else "已查到的来源里没有匹配记录。部分来源未查完，结果可能不全。"
        )
    if plan.query and plan.intent in {
        "attention",
        "updates",
        "running",
        "failed",
        "completed",
    }:
        return (
            "Nothing matched these filters. Try a shorter project name."
            if en
            else "这个条件下没查到记录。可以缩短项目名或扩大时间范围。"
        )
    empty = {
        "updates": (
            "关注的主题暂时没有新的完成记录。",
            "No new completions for your watched topics.",
        ),
        "attention": (
            "暂时没有待审批或需要跟进的失败、超时记录。",
            "No pending approvals or recent failures need attention.",
        ),
        "running": ("当前可见范围内没有正在执行的任务。", "No visible tasks are running."),
        "failed": (
            "没有查到能确认失败或超时的任务。",
            "No verified failures or timeouts were found.",
        ),
        "completed": (
            "没有查到已完成的后台任务。可以查看近期工作，核对专家的答复。",
            "No completed background tasks. See recent work for replies.",
        ),
        "memory": (
            "没有查到匹配的记忆。可以换一个项目名或关键词。",
            "No matching memory. Try a project name or keyword.",
        ),
        "search": (
            "没有找到相关依据。可以换一个关键词，或扩大专家范围。",
            "No matching evidence. Try a keyword or a wider scope.",
        ),
        "value": (
            "没有找到同时写明所问对象、指标和数值的依据。请核对项目名或指标名称。",
            "No source matched the subject, metric and value together.",
        ),
        "compare": (
            "暂时没有可对照的记录。可以换一个项目关键词或扩大专家范围。",
            "No records to compare. Try another project or a wider scope.",
        ),
        "overview": (
            "这些专家还没有可见的近期工作记录。",
            "There is no recent work in the selected scope.",
        ),
    }
    return _specific(plan, 0, en) or empty[plan.intent][int(en)]


def local_answer(
    plan: Plan,
    items: list[Evidence],
    snapshot: Snapshot,
    prefs: Preferences,
    language: str,
    limited: bool,
    findings: list[tuple[int, str]] | None = None,
) -> str:
    """An actionable, cited fallback is also the default private mode."""
    en = language == "en"
    if plan.intent == "research":
        return _research_brief(plan, items, snapshot, prefs, limited, en)
    if plan.intent == "completed" and not items and task_store is None:
        return (
            "This host does not expose verifiable background task receipts. "
            "Ask about recent work to check the experts' replies instead."
            if en
            else "当前版本没有可核验归属的后台任务完成回执。可以问“最近有什么进展”，查看专家原话。"
        )
    if plan.intent == "updates" and (
        not prefs.proactive or not prefs.watch_topics
    ):
        return (
            "Turn on reminders and add project keywords in UGSci settings."
            if en
            else "在 UGSci 设置中开启 Uno 主动提醒并添加项目关键词，就可以关注它的新进展。"
        )
    if plan.memory_only and not prefs.include_memory:
        return (
            "Memory search is off. You can enable it in UGSci settings."
            if en
            else "记忆检索已关闭。可在 UGSci 设置里开启。"
        )
    if not items:
        return _no_matches(plan, snapshot, limited, en)

    count = len({item.agent_id for item in items})
    total = len(items)
    experts = f"{count} expert" + ("s" if count > 1 else "")
    suffix = "s" if total > 1 else ""
    headers = {
        "updates": (
            f"你关注的主题有 {total} 条新进展。",
            f"Found {total} update{suffix} for your watched topics.",
        ),
        "overview": (
            f"以下是 {count} 位专家的近期工作。",
            f"Recent work from {experts}.",
        ),
        "attention": (
            f"有 {total} 项值得你跟进。",
            "One item needs attention."
            if total == 1
            else f"{total} items need attention.",
        ),
        "running": (f"目前有 {total} 条执行中的记录。", f"{total} active task{suffix}."),
        "failed": (
            f"找到了 {total} 条失败或超时记录。",
            f"Found {total} record{suffix} of failure or timeout.",
        ),
        "completed": (
            f"有 {total} 项后台任务已完成。",
            f"Found {total} completed background task{suffix}.",
        ),
        "memory": (
            f"从 {count} 位专家的记忆中找到了 {total} 条记录。",
            f"Found {total} memory excerpt{suffix} from {experts}.",
        ),
        "compare": (
            f"已按专家整理，以下是 {count} 位专家可供对照的记录。"
            if count > 1
            else "只找到一位专家的记录，暂时无法跨专家对照。",
            f"Records from {experts}, with one per expert first."
            if count > 1
            else "Only one expert has records here. No comparison yet.",
        ),
        "search": (
            f"找到了 {total} 条相关记录，来自 {count} 位专家。",
            "One match from one expert."
            if total == 1
            else f"Found {total} matches from {experts}.",
        ),
        "value": (
            f"找到了 {total} 条带数值的原始记录。请核对样品、单位和时间。",
            f"Found {total} reading{suffix}. Check the sample, unit and time.",
        ),
    }
    lines = [_specific(plan, total, en) or headers[plan.intent][int(en)]]
    if plan.intent == "compare" and count > 1 and plan.query:
        if note := measurement_note(items, en):
            lines.append(note)
    # The model can only annotate its own verified sources. Keep a
    # conflicting expert, a failed run or a pending request visible even
    # when none of the model's points mentions them.
    summaries: dict[int, list[str]] = {}
    for index, text in findings or []:
        summaries.setdefault(index, []).append(text)
    if adjacent_days(plan.window) and len({_day(item) for item in items}) == 1:
        lines.append(
            "Only one day has matching records. A change cannot be inferred."
            if en
            else "只查到一天的记录，暂时无法判断两天之间的变化。",
        )
    lines.extend(_detail_lines(items, summaries, plan, en))
    if plan.window and any(
        item.kind in {"message", "memory", "chat"} for item in items
    ):
        lines.append(
            "Messages use their own timestamps. Memory uses file updates."
            if en
            else "消息按发送时间、记忆按文件更新时间筛选。",
        )
    if snapshot.issues or limited:
        lines.append(
            "This covers only the records checked." if en else "以上只涵盖本次查到的记录。",
        )
    return "\n".join(lines)
