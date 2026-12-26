# -*- coding: utf-8 -*-
"""Natural owner questions, source ordering and local factual boundaries."""

from datetime import datetime, timedelta

import pytest
from pydantic import ValidationError

from plugins.bundle.uno.core.briefing import evidence_for, local_answer
from plugins.bundle.uno.core.models import (
    AgentSummary,
    Ask,
    Evidence,
    Preferences,
    Snapshot,
)
from plugins.bundle.uno.core.planning import plan_question

NOW = datetime(2026, 12, 24, 15).timestamp()
PEOPLE = {"planner": "计划专家", "qa": "复核专家", "lab": "实验专家"}


def plan(text, **kw):
    return plan_question(Ask(question=text, **kw), PEOPLE, NOW)


@pytest.mark.parametrize(
    ("question", "intent"),
    [
        ("各位专家最近做了什么？", "overview"),
        ("所有智能体在干什么？", "overview"),
        ("现在每个智能体都在干嘛？", "overview"),
        ("哪些任务已经完成？", "completed"),
        ("哪些后台任务已完成？", "completed"),
        ("Which background tasks have completed?", "completed"),
        ("谁在执行任务？", "running"),
        ("有什么等待我审批的任务？", "attention"),
        ("审批待办和失败任务", "attention"),
        ("Approvals and failed tasks", "attention"),
        ("What did we do today?", "overview"),
        ("有哪些任务需要我跟进？", "attention"),
        ("最近记录了哪些重要记忆？", "memory"),
        ("这位专家最近做了什么？", "overview"),
        ("今天各个专家都在做什么？", "overview"),
        ("我有哪些需要跟进的工作？", "attention"),
        ("哪些工作已经完成了？", "completed"),
        ("哪几个失败了？", "failed"),
        ("谁需要我审批？", "attention"),
        ("我有哪些待办事项？", "attention"),
        ("有哪些正在运行的任务？", "running"),
        ("关注的项目有新进展吗？", "updates"),
        ("我关注的项目有新进展吗？", "updates"),
        ("我关注的项目最近有什么进展？", "updates"),
        ("最近有哪些事需要我处理？", "attention"),
        ("有没有失败或卡住的任务？", "attention"),
        ("有人需要我批准吗？", "attention"),
        ("Are there any failed or stuck tasks?", "attention"),
        ("What have the experts been working on?", "overview"),
        ("Which tasks need my attention?", "attention"),
        ("What important memories were recorded recently?", "memory"),
        ("What has this expert been working on?", "overview"),
        ("Which agents are waiting for approval?", "attention"),
        ("What failed today?", "failed"),
        ("Who is running right now?", "running"),
        ("What are the updates on watched topics?", "updates"),
        ("Uno，你是谁？", "help"),
        ("What can you do?", "help"),
    ],
)
def test_natural_requests_are_not_literal_filters(question, intent):
    result = plan(question)
    assert (result.intent, result.query) == (intent, "")


@pytest.mark.parametrize(
    ("text", "intent"),
    [
        ("给我个工作日报", "overview"),
        ("汇总下我的智能体今天都干了些什么", "overview"),
        ("早上好，今天有啥新进展？", "overview"),
        ("生成一份本周工作周报", "overview"),
        ("What's new across my agents?", "overview"),
        ("Give me my daily digest", "overview"),
        ("Summarize my team's progress this week", "overview"),
        ("有哪些事需要我拍板", "attention"),
        ("谁还在等我确认？", "attention"),
        ("有什么要我审批的？", "attention"),
        ("Anything blocked?", "attention"),
        ("What's waiting on me?", "attention"),
        ("有任务在跑吗", "running"),
        ("Who’s working right now?", "running"),
        ("哪些任务执行失败了", "failed"),
        ("有没有任务报错", "failed"),
        ("今天谁干完活了", "completed"),
        ("What's done today?", "completed"),
        ("帮我检索记忆", "memory"),
        ("检索所有智能体记忆", "memory"),
        ("调取长期记忆", "memory"),
        ("你记得些什么？", "memory"),
        ("Search my memories", "memory"),
    ],
)
def test_spoken_briefings_do_not_filter_on_request_words(text, intent):
    result = plan(text)
    assert (result.intent, result.query, result.agent_ids) == (
        intent,
        "",
        None,
    )
    assert plan(text, agent_ids=["lab"]).agent_ids == ["lab"]


def test_briefing_words_inside_names_remain_searchable():
    for topic in ("有机质周报", "日报表", "成果汇报模板", "新消息接口", "地下执行器"):
        result = plan(topic)
        assert result.query == topic and result.window is None
    for topic in ("记忆合金", "memory leak", "memory pressure", "任务报错分析"):
        result = plan(f"检索{topic}")
        assert (result.intent, result.query) == ("search", topic)
    assert plan("检索「记忆」").intent == "search"
    assert plan("还记得之前的约定吗").query == "约定"
    result = plan("青山项目不同专家的意见有什么分歧？")
    assert (result.intent, result.query) == ("compare", "青山项目")
    assert plan("实验专家帮我检索记忆").agent_ids == ["lab"]
    assert plan("谁还在等我审批？").states == {"pending"}
    assert plan("哪些任务报错了？").states == {"failed"}


def test_digests_apply_the_requested_local_calendar_window():
    assert plan("给我个工作日报").window == plan("今天").window
    assert plan("daily digest").window == plan("今天").window
    assert plan("来一份周报").window == plan("本周").window
    assert plan("give me a monthly report").window == plan("本月").window
    assert plan("请给我昨天的日报").window == plan("昨天").window
    assert plan("给我上周的工作周报").window == plan("上周").window
    assert plan("检索「日报」").window is None


def test_spoken_comparisons_preserve_the_project_and_both_experts():
    for question in (
        "对比实验专家和复核专家对桂花坪的意见",
        "实验专家和复核专家对桂花坪的意见有什么不同？",
        "实验专家对比复核专家对桂花坪的意见",
        "请比较实验专家与复核专家对桂花坪的看法有何不同",
    ):
        parsed = plan(question)
        assert parsed.intent == "compare" and parsed.query == "桂花坪", question
        assert set(parsed.agent_ids) == {"qa", "lab"}


def test_bare_expert_name_does_not_select_someone_elses_id():
    people = {"audit": "数据复核", "second": "audit"}
    bare = plan_question(Ask(question="audit 做了什么"), people, NOW)
    marked = plan_question(Ask(question="@audit 做了什么"), people, NOW)
    assert bare.agent_ids == ["second"]
    assert marked.agent_ids == ["audit"]


def test_explicit_dates_and_step_back_preserve_the_original_literal_project():
    old = ["昨天对照「今天 @qa 试验-2」"]
    for question in (
        "前天的呢",
        "再往前一天呢？",
        "The previous day",
        "前一天",
        "And the day before?",
    ):
        result = plan(question, previous_questions=old)
        assert result.intent == "compare" and result.agent_ids is None
        assert result.query == "今天 @qa 试验-2" and result.literal
        assert result.in_window(datetime(2026, 12, 22, 23, 59).timestamp())
        assert not result.in_window(datetime(2026, 12, 23).timestamp())
    explicit = plan("12月23日红杉港做了什么？")
    assert explicit.query == "红杉港"
    assert explicit.window == plan("昨天检索红杉港").window
    for question in (
        "检索「昨日」今天的记录",
        "Search «昨日» today",
        "检索「昨日」2026-12-24 的进展",
    ):
        result = plan(question)
        assert result.query == "昨日" and result.literal
        assert result.window == plan("今天做了什么").window
    assert plan("2026年12月23号做了什么").window == explicit.window
    assert plan("2026-12-23 status").window == explicit.window
    assert plan("上个月的工作").window == (
        datetime(2026, 11, 1).timestamp(),
        datetime(2026, 12, 1).timestamp(),
    )
    period = plan("从12月1日到12月5日做了什么？")
    assert period.window == (
        datetime(2026, 12, 1).timestamp(),
        datetime(2026, 12, 6).timestamp(),
    )
    assert plan("昨天和今天红杉港有什么变化？").query == "红杉港"
    quoted = plan("检索「12月32日的失败 @xyz」")
    assert quoted.literal and not quoted.window and quoted.agent_ids is None
    assert quoted.query == "12月32日的失败 @xyz"


def test_named_watch_requests_and_memory_comparisons_use_the_right_sources():
    for question in ("我关注的夹山大桥有新进展吗？", "关注「夹山大桥」有新进展吗？"):
        result = plan(question)
        assert result.intent == "updates" and result.query == "夹山大桥"
    note = plan("比较云栖码头的记忆")
    assert note.intent == "compare" and note.memory_only
    assert note.query == "云栖码头"
    assert plan("检索 K73 的记忆").memory_only
    assert plan("最近记下了什么？").memory_only
    assert plan("回忆一下验收时要留存什么").memory_only
    assert plan("昨天呢", previous_questions=["比较云栖码头的记忆"]).memory_only
    assert not plan("对照「上次失败的记忆」").memory_only


def test_a_finished_turn_is_not_evidence_of_a_completed_background_task():
    assert plan("青山的哪些后台任务已完成？").query == "青山"
    assert plan("后台任务调度平台已完成？").query == "后台任务调度平台"
    chat = Evidence(
        agent_id="qa",
        agent_name="复核专家",
        kind="chat",
        title="榆桥报告发布",
        state="completed",
        excerpt="还在等待批准。",
    )
    snap = Snapshot(items=[chat], activities=[chat])
    overview = local_answer(
        plan("有哪些工作"),
        [chat],
        snap,
        Preferences(),
        "zh",
        False,
    )
    assert "本轮已结束" in overview and "已完成" not in overview
    done = plan("哪些任务已经完成？")
    assert evidence_for(done, snap, []) == ([], False)
    task = chat.model_copy(
        update={"kind": "task", "excerpt": "", "title": "已校对"},
    )
    snap.activities.append(task)
    assert evidence_for(done, snap, []) == ([task], False)
    result = local_answer(done, [task], snap, Preferences(), "zh", False)
    assert "1 项后台任务已完成" in result and chat.title not in result


def test_an_expert_name_can_narrow_but_never_expand_the_user_selection():
    assert plan("实验专家与复核专家最近在做什么").agent_ids == ["qa", "lab"]
    assert plan("实验专家最近有新进展吗", agent_ids=["qa"]).agent_ids == []
    assert plan("@nonexistent 最近做了什么").agent_ids == []
    assert plan("@qa 最近有新进展吗").agent_ids == ["qa"]
    assert plan("@lab-2025 最近做了什么").agent_ids == []
    assert plan("@lab.old 最近做了什么").agent_ids == []
    assert plan("aquarium 沙盘").agent_ids is None
    assert plan("实验专家最近有新进展吗").intent == "overview"
    assert plan("请问@不存在的专家昨天做了什么").agent_ids == []
    assert plan("Uno实验专家和复核专家做了什么").intent == "overview"


@pytest.mark.parametrize(
    ("text", "query"),
    [
        ("总结一下青山项目进展", "青山项目"),
        ("查一下和田的记忆", "和田"),
        ("关于有机质的记忆", "有机质"),
        ("记忆里青山项目有什么决定？", "青山项目"),
        ("今天关于变更单的记录", "变更单的记录"),
        ("查一下井筒压力", "井筒压力"),
        ("Please find the Atlas-1 memories", "Atlas-1"),
    ],
)
def test_extract_topic_without_deleting_characters_inside_words(text, query):
    assert plan(text).query == query


def test_exact_id_beats_an_alias_and_duplicate_names_need_selection():
    query = Ask(question="@lab 最近做了什么？")
    same = {"lab": "实验", "qa": "Lab"}
    assert plan_question(query, same, NOW).agent_ids == ["lab"]
    ambiguous = {"ai": "AI", "qa": "测试"}
    text = Ask(question="看看 AI 发展趋势")
    assert plan_question(text, ambiguous, NOW).agent_ids is None
    target = Ask(question="@ai 发展趋势")
    assert plan_question(target, ambiguous, NOW).agent_ids == ["ai"]
    duplicate = {"x": "lab", "y": "lab"}
    assert plan_question(query, duplicate, NOW).agent_ids == []
    assert plan_question(
        query.model_copy(update={"agent_ids": ["x"]}),
        duplicate,
        NOW,
    ).agent_ids == ["x"]


def test_explicit_text_search_can_contain_state_and_memory_words():
    for text in ["检索 memory leak", "搜索上次升级失败的原因", "search running"]:
        assert plan(text).intent == "search"
    assert plan("检索 memory leak").query == "memory leak"
    prior = ["实验专家有没有失败的任务"]
    new = plan("那复核专家的岩心分析呢？", previous_questions=prior)
    assert (new.intent, new.agent_ids, new.query) == (
        "search",
        ["qa"],
        "岩心分析",
    )


def test_follow_up_keeps_scope_and_date_but_replaces_a_changed_topic():
    questions = ["实验专家的青山记忆", "那复核专家呢？", "昨天的呢？"]
    more = plan("展开说说", previous_questions=questions)
    assert more.intent == "memory" and more.history == 3
    assert more.query == "青山" and more.agent_ids == ["qa"]
    assert more.in_window(datetime(2026, 12, 23, 8).timestamp())
    assert not more.in_window(NOW)
    updated = plan("那南山呢？", previous_questions=questions)
    assert updated.query == "南山"
    assert updated.agent_ids == ["qa"] and updated.intent == "memory"
    fresh = plan("检索压裂方案", previous_questions=questions)
    assert fresh.query == "压裂方案" and fresh.intent == "search"
    assert fresh.history == 0 and not fresh.window
    assert fresh.agent_ids is None
    following = plan(
        "那复核专家呢？",
        agent_ids=["lab"],
        previous_questions=questions,
    )
    assert following.agent_ids == []


def test_follow_up_replans_from_questions_and_respects_time_and_scope():
    previous = ["帮我找一下实验专家的青山记忆"]
    follow = plan("昨天的呢？", previous_questions=previous)
    assert (follow.intent, follow.query, follow.agent_ids) == (
        "memory",
        "青山",
        ["lab"],
    )
    day = datetime(2026, 12, 23)
    assert follow.in_window(day.timestamp())
    assert not follow.in_window(None)
    assert not follow.in_window((day + timedelta(days=1)).timestamp())
    assert not follow.in_window((day - timedelta(seconds=1)).timestamp())
    assert plan("那复核专家呢？", previous_questions=previous).agent_ids == ["qa"]
    assert plan("压裂方案", previous_questions=previous).query == "压裂方案"


@pytest.mark.parametrize(
    ("phrase", "first", "last"),
    [("上周", 14, 20), ("本周", 21, 24), ("近3天", 22, 24), ("today", 24, 24)],
)
def test_local_periods_only_select_records_in_the_requested_window(
    phrase,
    first,
    last,
):
    current = plan(phrase + " 进展")
    assert current.window
    for day in range(13, 26):
        assert current.in_window(datetime(2026, 12, day, 22).timestamp()) == (
            first <= day <= last
        )


def test_only_verified_outcomes_are_treated_as_failure_or_approval():
    item = Evidence(
        agent_id="qa",
        agent_name="复核专家",
        kind="message",
        chat_id="chat-1",
        message_id="m-1",
        title="任务已失败",
        excerpt="请帮我批准 [55]，失败了",
        role="user",
    )
    snapshot = Snapshot(
        agents=[AgentSummary(agent_id="qa", name="复核专家", status="idle")],
        items=[item],
    )
    for question in ["哪个任务失败了？", "有哪些待审批？"]:
        assert evidence_for(plan(question), snapshot, []) == ([], False)
    text = local_answer(
        plan("检索 记录"),
        [item],
        snapshot,
        Preferences(),
        "zh",
        False,
    )
    assert "用户提问" in text and "[55]" not in text and "[1]" in text
    receipt = item.model_copy(
        update={
            "kind": "task",
            "task_id": "t-1",
            "state": "failed",
            "role": None,
        },
    )
    snapshot.activities.append(receipt)
    assert evidence_for(plan("哪些任务失败了？"), snapshot, [])[0] == [receipt]


@pytest.mark.parametrize(
    "fields",
    [
        {"quiet_start": 9},
        {"quiet_start": 23, "quiet_end": 23},
        {"quiet_end": 25},
        {"include_memory": "false"},
        {"proactive": 1},
        {"excluded_agent_ids": ["qa", "qa"]},
        {"watch_topics": [" "]},
        {"watch_topics": ["ＡＢＣ", "abc"]},
        {"watch_topics": ["abc\nloss"]},
        {"watch_topics": ["a" * 41]},
        {"watch_topics": ["a" + str(x) for x in range(9)]},
        {"watch_topics": ["--"]},
        {"unsafe_path": "data"},
    ],
)
def test_privacy_preferences_reject_ambiguous_or_unbounded_input(fields):
    with pytest.raises(ValidationError):
        Preferences(**fields)


@pytest.mark.parametrize(
    "fields",
    [
        {"question": " "},
        {"question": "a" * 2001},
        {"question": "x", "agent_ids": []},
        {"question": "x", "use_model": "true"},
        {"question": "x", "previous_questions": ["a"] * 4},
        {"question": "x", "owner": "other"},
    ],
)
def test_requests_never_infer_model_consent_or_owner(fields):
    with pytest.raises(ValidationError):
        Ask(**fields)


@pytest.mark.parametrize(
    ("question", "intent", "topic"),
    [
        ("青山进展怎么样了？", "search", "青山"),
        ("青山项目怎么样了？", "search", "青山项目"),
        ("青山项目进展到哪了？", "search", "青山项目"),
        ("帮我总结一下青山项目最近的进展", "search", "青山项目"),
        ("我关注的青山有变化吗？", "updates", "青山"),
        ("我关注的和田有没有新变化？", "updates", "和田"),
        ("青山项目两位专家的结论有什么差异？", "compare", "青山项目"),
        ("两位专家对青山项目的结论有何不同？", "compare", "青山项目"),
        ("两位专家对青山项目的看法一致吗？", "compare", "青山项目"),
        ("两位智能体对青山的结果有分歧吗？", "compare", "青山"),
        ("今天有哪些人完成了任务？", "completed", ""),
        ("青山孔隙度是多少？", "value", "青山孔隙度"),
        ("请问青山孔隙度现在是多少？", "value", "青山孔隙度"),
        ("我想知道青山的孔隙度具体是多少", "value", "青山的孔隙度"),
        ("检索「青山进展怎么样了」", "search", "青山进展怎么样了"),
    ],
)
def test_colloquial_project_progress_and_comparison(question, intent, topic):
    parsed = plan(question)
    assert (parsed.intent, parsed.query, parsed.agent_ids) == (
        intent,
        topic,
        None,
    )


@pytest.mark.parametrize(
    "text",
    ["昨天", "再看昨天的", "昨日", "yesterday", "2026-12-23"],
)
def test_date_only_refines_previous_topic_scope_and_intent(text):
    prior = ["今天实验专家青山项目有什么进展？"]
    result = plan(text, previous_questions=prior)
    assert result.history == 1 and result.agent_ids == ["lab"]
    assert result.query == "青山项目" and result.window == plan("昨天").window
    assert result.intent == "search"
    notes = plan(text, previous_questions=["实验专家青山项目的记忆"])
    assert notes.memory_only and notes.agent_ids == ["lab"]
    assert notes.query == "青山项目" and notes.window == result.window
    fresh = plan("昨天所有专家的进展", previous_questions=prior)
    assert fresh.intent == "overview" and fresh.agent_ids is None
    assert fresh.query == "" and fresh.history == 0


def test_switch_other_experts_keeps_explicit_user_scope():
    prior = ["今天实验专家青山项目有什么进展？"]
    for question, allowed, expected in [
        ("换成复核专家", None, ["qa"]),
        ("改看复核专家", ["lab"], []),
        ("那其他专家呢？", None, ["planner", "qa"]),
        ("那其他专家呢？", ["qa", "lab"], ["qa"]),
        ("那其余智能体呢？", ["lab"], []),
    ]:
        follow = plan(question, agent_ids=allowed, previous_questions=prior)
        assert follow.agent_ids == expected
        assert follow.query == "青山项目" and follow.window == plan("今天").window
    unknown = plan("那其他专家呢？", previous_questions=["@unknown 进展"])
    assert unknown.agent_ids == []


def test_research_names_keep_internal_dates_experts_and_quoted_words():
    subject = "今天 @qa 实验专家「复核」 A.2"
    result = plan(f"调研「{subject}」 昨天", agent_ids=["lab"])
    assert result.intent == "research" and result.literal
    assert result.query == subject and result.agent_ids == ["lab"]
    assert result.window == plan("昨天").window
    assert plan("Research brief on Atlas").query == "Atlas"
    spoken = plan("帮我调研青山项目")
    assert spoken.intent == "research" and spoken.query == "青山项目"
    assert plan("搜索「研究简报」").intent == "search"
    for agent, name in (("lab", "调研专家"), ("qa", "调研部")):
        ordinary = plan_question(
            Ask(question=f"{name}昨天做了什么？"),
            {agent: name},
            NOW,
        )
        assert ordinary.intent == "overview" and ordinary.agent_ids == [agent]
    title = plan("研究简报撰写有哪些进展？")
    assert title.intent == "search" and title.query.startswith("研究简报撰写")
