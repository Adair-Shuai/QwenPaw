# -*- coding: utf-8 -*-
"""Cross-expert topic comparison, from the mounted API to cited differences."""

from datetime import datetime

import pytest

from plugins.bundle.uno.core.briefing import evidence_for, local_answer
from plugins.bundle.uno.core.models import Ask, Evidence, Preferences, Snapshot
from plugins.bundle.uno.core.planning import plan_question


@pytest.mark.parametrize(
    ("question", "topic"),
    [
        ("请帮我横向对照一下各专家对青山项目的结论", "青山项目"),
        ("对比实验专家与复核专家的岩心进展", "岩心"),
        ("实验专家对比复核专家对澄河大坝的意见", "澄河大坝"),
        ("比较青山项目的差异", "青山项目"),
        ("对比对称剖面的结果", "对称剖面"),
        ("对比对称剖面的结论", "对称剖面"),
        ("对照对流层的说法", "对流层"),
        ("比较对照组的意见", "对照组"),
        ("Compare the findings across experts on Atlas", "Atlas"),
        ("对照「昨天「实验专家」@qa 的失败」", "昨天「实验专家」@qa 的失败"),
        ("Compare «Today's «QA» v1.3 @lab»", "Today's «QA» v1.3 @lab"),
    ],
)
def test_comparison_keeps_quoted_topics_intact_and_respects_scope(
    question,
    topic,
):
    plan = plan_question(
        Ask(question=question, agent_ids=["qa"]),
        {"qa": "复核专家", "lab": "实验专家"},
        datetime.now().timestamp(),
    )
    assert (plan.intent, plan.query, plan.agent_ids) == (
        "compare",
        topic,
        ["qa"],
    )
    assert plan.window is None
    assert plan.literal == (question.endswith(("」", "»")))


def _reply(key, text, **kwargs):
    data = {
        "kind": "message",
        "title": "青山项目",
        "agent_id": key,
        "agent_name": key,
        "excerpt": text,
        "chat_id": f"chat-{key}",
        "role": "assistant",
        "score": 1.0,
    }
    return Evidence(**{**data, **kwargs})


def _answer(*items, lang="zh"):
    plan = plan_question(Ask(question="对照「青山」"), {}, 1.0)
    snapshot = Snapshot(items=list(items))
    selected, partial = evidence_for(plan, snapshot, [])
    return local_answer(plan, selected, snapshot, Preferences(), lang, partial)


def test_comparison_gives_each_expert_a_turn_and_cites_measured_differences():
    left = _reply("甲", "青山项目，孔隙度为 18%。")
    right = _reply("乙", "青山项目，孔隙度为 21%。", kind="memory", role=None)
    answer = _answer(
        _reply("甲", "孔隙度为 22%。", role="user"),
        _reply("甲", "", kind="chat", role=None),
        left,
        *[_reply("甲", f"青山 {i}") for i in range(20)],
        right,
    )
    assert "2 位专家" in answer
    assert "18% [1]" in answer and "21% [2]" in answer
    assert "[1] 甲 · 专家回复" in answer and "[2] 乙 · 记忆" in answer
    assert "22%" not in answer
    answer = _answer(
        _reply("A", "Pressure is 10 MPa."),
        _reply("B", "Pressure: 14 MPa."),
        lang="en",
    )
    assert "10 MPa [1]" in answer and "14 MPa [2]" in answer


def test_repeated_comparison_quotes_keep_each_citation_and_context():
    text = "岩心复测后孔隙度为 18%。"
    a = _reply("甲", text, message_id="latest", updated_at=22.0)
    b = _reply("乙", text, message_id="peer", updated_at=20.0)
    older = _reply("甲", text, message_id="old", updated_at=10.0)
    other = _reply("甲", text, chat_id="other", message_id="other-reply")
    answer = _answer(a, b, older, other)
    assert answer.count(text) == 3
    assert "相同摘录 [3]" in answer
    assert "[2] 乙" in answer and "[4] 甲" in answer
    assert "Same excerpt [3]" in _answer(a, b, older, lang="en")
    plan = plan_question(Ask(question="对照「青山」"), {}, 1.0)
    snapshot = Snapshot(items=[older, b, other, a])
    matches, _ = evidence_for(plan, snapshot, [])
    assert [item.message_id for item in matches] == [
        "latest",
        "peer",
        "old",
        "other-reply",
    ]
    annotated = local_answer(
        plan,
        matches,
        snapshot,
        Preferences(),
        "zh",
        False,
        findings=[(3, "历史复测值")],
    )
    assert "历史复测值" in annotated and "相同摘录" not in annotated


@pytest.mark.parametrize(
    "other",
    [
        _reply("乙", "压力为 11 kPa。"),
        _reply("乙", "温度为 30℃。"),
        _reply("乙", "压力为 10.0 MPa。"),
        _reply("乙", "压力为 11 MPa 或更高。"),
        _reply("乙", "压力为 11 MPa。", role="user"),
        _reply("甲", "压力为 11 MPa。"),
        _reply("乙", "压力为 11 MPa，压力为 12 MPa。"),
        _reply("乙", "压力为 11 MPa。", kind="task", role=None),
    ],
)
def test_comparison_avoids_inferences_across_units_requests_and_ranges(other):
    answer = _answer(_reply("甲", "压力为 10 MPa。"), other)
    assert "取值" not in answer


async def test_comparison_of_watched_title_is_exact_local_and_permission_bound(
    console,
):
    for agent, value in [("qa", 18), ("lab", 21)]:
        (console.workspaces[agent].workspace_dir / "MEMORY.md").write_text(
            f"今天 @qa 实验专家 A.2，孔隙度为 {value}%。\n" "今天 @qa 实验专家 A.3，孔隙度为 99%。",
            encoding="utf-8",
        )
    question = "对照「今天 @qa 实验专家 A.2」"

    async def ask(text, **kwargs):
        response = await console.api.post(
            "ask",
            json={"question": text, **kwargs},
        )
        assert response.status_code == 200
        return response.json()

    found = await ask(question)
    assert {x["agent_id"] for x in found["items"]} == {"lab", "qa"}
    assert found["mode"] == "local" and found["model_issue"] is None
    assert "18%" in found["answer"] and "21%" in found["answer"]
    assert "99%" not in str(found["items"])
    scoped = await ask(question, agent_ids=["qa"])
    assert "只找到一位" in scoped["answer"]
    assert {x["agent_id"] for x in scoped["items"]} == {"qa"}
    assert "21%" not in scoped["answer"]
    empty = await ask("对照「今天 @qa 实验专家 A.8」")
    assert not empty["items"] and "没有可对照" in empty["answer"]
    messages = await ask("比较岩心的结果")
    assert "secret-of-stranger" not in str(messages)
    assert {x["agent_id"] for x in messages["items"]} == {"qa", "lab"}
    assert all(x["kind"] == "message" for x in messages["items"])
