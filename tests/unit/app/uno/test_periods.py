# -*- coding: utf-8 -*-
"""Exercise local-date planning and real dated chat retrieval."""

from datetime import datetime, timedelta

import pytest

from plugins.bundle.uno.core.models import Ask
from plugins.bundle.uno.core.periods import InvalidPeriod, calendar_window
from plugins.bundle.uno.core.planning import plan_question
from qwenpaw.schemas import Message, Role, TextContent

_TODAY = datetime(2026, 1, 2)
_NOW = _TODAY.replace(hour=19).timestamp()
_DAY = timedelta(days=1)


@pytest.mark.parametrize(
    ("question", "first", "last"),
    [
        ("查询2025-12-31晨雾港的进展", "2025-12-31", "2025-12-31"),
        ("检索2024-02-29晨雾港", "2024-02-29", "2024-02-29"),
        ("查询2026/1/2晨雾港", "2026-01-02", "2026-01-02"),
        ("晨雾港2026-1-1进展", "2026-01-01", "2026-01-01"),
        ("从2025-12-31到2026-01-02晨雾港", "2025-12-31", "2026-01-02"),
        ("查询2025-12-31和2026-01-01晨雾港", "2025-12-31", "2026-01-01"),
    ],
)
def test_dates_beside_chinese_keep_project_and_local_range(
    question,
    first,
    last,
):
    plan = plan_question(Ask(question=question), {}, _NOW)
    assert plan.query == "晨雾港"
    assert plan.window == (
        datetime.fromisoformat(first).timestamp(),
        (datetime.fromisoformat(last) + _DAY).timestamp(),
    )


@pytest.mark.parametrize(
    ("text", "days"),
    [
        ("近一天", 1),
        ("最近两天", 2),
        ("近三天", 3),
        ("过去 七 天", 7),
        ("过去十天", 10),
        ("近十一天", 11),
        ("最近二十天", 20),
        ("近三十一天", 31),
        ("过去九十九天", 99),
    ],
)
def test_chinese_duration_matches_numeric_window(text, days):
    plan = plan_question(Ask(question=text + "晨雾港进展"), {}, _NOW)
    assert plan.query == "晨雾港"
    expected = (_TODAY - (days - 1) * _DAY, _TODAY + _DAY)
    assert plan.window == tuple(date.timestamp() for date in expected)
    assert plan.window == calendar_window(f"过去{days}天", _NOW)[1]


@pytest.mark.parametrize(
    "identifier",
    [
        "B2026-01-02",
        "AB-2026-01-02",
        "build_2026-01-02",
        "2026-01-02b",
        "2026-01-02-3",
        "2026-01-02.1",
        "2026-01-02.md",
        "2026-01-02_QA",
        "raw/2026/1/2",
        "A.2026-02-31",
        "12026-01-02",
    ],
)
def test_date_like_identifiers_are_not_calendar_filters(identifier):
    question = "查询" + identifier + "的进展"
    assert calendar_window(question, _NOW) == (question, None)
    assert plan_question(Ask(question=question), {}, _NOW).query == identifier
    label = "近三天" + identifier
    literal = plan_question(Ask(question=f"检索「{label}」"), {}, _NOW)
    assert literal.query == label and literal.window is None


@pytest.mark.parametrize(
    "text",
    [
        "查询2026-02-31晨雾港",
        "核对2026/2/29晨雾港",
        "查询2026-00-12晨雾港",
        "从2026-01-01到2026-02-30晨雾港",
        "查询2026-01-01和2026-01-03晨雾港",
        "近零天",
        "过去一百天",
        "最近100天",
        "last 0 days",
        "past 100 days",
    ],
)
def test_invalid_period_never_falls_back_to_a_text_search(text):
    with pytest.raises(InvalidPeriod):
        plan_question(Ask(question=text), {}, _NOW)


async def test_mounted_inline_date_uses_only_the_original_message_day(console):
    store = console.workspaces["lab"].transcript_store
    for day in (27, 28, 29):
        turn = {
            "session_id": "private-lab",
            "user_id": "default",
            "channel": "console",
            "turn_id": f"dated-{day}",
        }
        stamp = datetime(2024, 2, day, 9).astimezone().isoformat()
        store.start_turn(**turn, created_at=stamp)
        store.upsert_message(
            **turn,
            ordinal=0,
            created_at=stamp,
            message=Message(
                id=f"reply-{day}",
                role=Role.ASSISTANT,
                content=[TextContent(text=f"晨雾港第 {day} 日的记录。")],
            ),
        )
        store.finish_turn(**turn, status="completed", finished_at=stamp)
    for date in ("2024-02-28", "2024/2/28", "2024年2月28日"):
        response = await console.api.post(
            "ask",
            json={"question": f"查询{date}晨雾港的进展"},
        )
        assert response.status_code == 200
        data = response.json()
        assert data["topic"] == "晨雾港"
        assert [item["message_id"] for item in data["items"]] == ["reply-28"]
    invalid = await console.api.post(
        "ask",
        json={"question": "查询2024-02-30晨雾港的进展"},
    )
    assert invalid.status_code == 200
    assert "核对日期" in invalid.json()["answer"]
    assert invalid.json()["items"] == []


async def test_same_expert_previous_day_comparison_uses_both_message_dates(
    console,
):
    store = console.workspaces["lab"].transcript_store
    for day, value in ((27, 16), (28, 17), (29, 18)):
        stamp = datetime(2024, 2, day, 12).astimezone().isoformat()
        turn = {
            "session_id": "private-lab",
            "user_id": "default",
            "channel": "console",
            "turn_id": f"sample-{day}",
        }
        store.start_turn(**turn, created_at=stamp)
        store.upsert_message(
            **turn,
            ordinal=0,
            created_at=stamp,
            message=Message(
                id=f"reading-{day}",
                role=Role.ASSISTANT,
                content=[TextContent(text=f"青山项目孔隙度为 {value}%。")],
            ),
        )
        store.finish_turn(**turn, status="completed", finished_at=stamp)
    for first in (
        "实验专家2024年2月29日青山项目的进展",
        "实验专家2024年2月29日青山孔隙度是多少？",
    ):
        response = await console.api.post(
            "ask",
            json={"question": "和前一天比有什么变化？", "previous_questions": [first]},
        )
        assert response.status_code == 200
        answer = response.json()
        assert [item["message_id"] for item in answer["items"]] == [
            "reading-28",
            "reading-29",
        ]
        assert all(item["agent_id"] == "lab" for item in answer["items"])
        assert (
            "[1] 2024-02-28" in answer["answer"] and "17%" in answer["answer"]
        )
        assert (
            "[2] 2024-02-29" in answer["answer"] and "18%" in answer["answer"]
        )
        assert "16%" not in answer["answer"]
    only_one = await console.api.post(
        "ask",
        json={
            "question": "与前一天相比呢？",
            "previous_questions": ["实验专家2024年2月27日青山孔隙度是多少？"],
        },
    )
    assert "只查到一天" in only_one.json()["answer"]


def test_yesterday_comparison_preserves_scope_and_rejects_gaps():
    people = {"lab": "实验专家", "qa": "复核专家"}
    answer = plan_question(
        Ask(
            question="和昨天比有什么变化？",
            previous_questions=["今天实验专家青山项目有什么进展？"],
        ),
        people,
        _NOW,
    )
    assert answer.agent_ids == ["lab"] and answer.query == "青山项目"
    assert (
        answer.window
        == plan_question(
            Ask(question="昨天和今天青山项目的进展"),
            people,
            _NOW,
        ).window
    )
    with pytest.raises(InvalidPeriod):
        plan_question(
            Ask(
                question="和昨天比有什么变化？",
                previous_questions=["2024年2月29日青山项目的进展"],
            ),
            people,
            _NOW,
        )
