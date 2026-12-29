# -*- coding: utf-8 -*-
"""Plan and execute from mounted Uno and real, owner-scoped source records."""

import json
from types import SimpleNamespace
from uuid import uuid4

import pytest

from plugins.bundle.uno.core.mission_models import StepResult, StepSpec
from plugins.bundle.uno.core.mission_tools import execute_step, research_result
from plugins.bundle.uno.core.models import ScopeChanged
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.service import Owner, UnoService
from plugins.bundle.uno.core.state import UnoState
from qwenpaw.agents import model_factory
from qwenpaw.config.config import ModelSlotConfig
from qwenpaw.providers.provider_manager import ProviderManager


def test_explicit_timestamp_preservation_uses_direct_inputs_only():
    from plugins.bundle.uno.core.mission_tools import (
        _required_times,
        _verify_times,
    )

    a = "2026-12-30 00:48:34"
    b = "2026-12-29T15:24:17"
    inputs = [
        {"draft": a, "other": "2026-01-01 01:02:03"},
        {"records": [{"excerpt": b}]},
    ]
    required = _required_times("Please preserve both timestamps.", inputs)
    assert required == {a, b}
    _verify_times(f"{a} Asia/Shanghai\n{b}", required)
    for output in (
        a,
        f"{a} and {b} PM",
        f"{a} 和 {b}，下午 12:48",
        f"{a} {b} 2026-12-29 00:48:34",
        f"{a} 2026-12-29T15:24:18",
    ):
        with pytest.raises(ReviewError, match="UNO_MISSION_TIME_MISMATCH"):
            _verify_times(output, required)
    assert not _required_times("转换成当地时区", inputs)
    assert not _required_times("请不要保留原时间戳", inputs)
    assert not _required_times("Do not keep the timestamps.", inputs)
    assert not _required_times("保留时间", [{"draft": "上午取样"}])
    _verify_times("2026年12月30日，下午另有安排。", set())
    precise = b + ".009+08:00"
    times = _required_times("保留时间戳", [{"draft": precise}])
    assert times == {precise}
    _verify_times(precise, times)
    with pytest.raises(ReviewError, match="UNO_MISSION_TIME_MISMATCH"):
        _verify_times(b + ".009Z", times)


async def test_incomplete_stream_cannot_become_a_delivery(monkeypatch):
    from plugins.bundle.uno.bridge.mission import infer

    closed = []

    async def stream():
        try:
            yield SimpleNamespace(content="Partial reply")
            yield SimpleNamespace(
                content="",
                metadata={
                    "qwenpaw_model_completion": {"finish_reason": "length"},
                },
            )
        finally:
            closed.append(True)

    async def model(_):
        return stream()

    async def create(**_):
        return model, None

    async def verify():
        return None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    with pytest.raises(ReviewError) as error:
        await infer("Summarize", {}, verify)
    assert error.value.code == "UNO_MISSION_TRUNCATED"
    assert closed == [True]


def test_repeated_review_paragraphs_are_not_a_completed_check():
    from plugins.bundle.uno.core.mission_tools import _check_repetition

    body = "Time format\nThere is no evidence of a mismatch in the record."
    with pytest.raises(ReviewError) as error:
        _check_repetition("\n".join(f"{i}. {body}" for i in range(1, 6)))
    assert error.value.code == "UNO_MISSION_REPEATED_REVIEW"
    _check_repetition("\n".join(f"{i}. {body} Sample {i}" for i in range(6)))


@pytest.fixture(name="service")
def _service(console, tmp_path):
    return UnoService(
        Owner("default", authenticated=False),
        console.app.state.multi_agent_manager,
        UnoState(tmp_path / "uno"),
    )


@pytest.fixture(name="models")
def _models(console, monkeypatch):
    calls = []
    monkeypatch.setattr(
        ProviderManager,
        "get_instance",
        lambda: SimpleNamespace(
            active_model=ModelSlotConfig(
                provider_id="fixture",
                model="global",
            ),
        ),
    )
    for key, profile in console.profiles.items():
        path = console.workspaces[key].workspace_dir / "agent.json"
        agent = json.loads(path.read_text(encoding="utf-8"))
        agent["active_model"] = {"provider_id": "fixture", "model": key}
        assert profile.id == key
        path.write_text(json.dumps(agent), encoding="utf-8")

    async def create(*, agent_id, agent_config):
        assert not agent_config.running.llm_retry_enabled
        if agent_id:
            assert agent_config.active_model.model == agent_id

        async def model(messages):
            system, user = messages
            assert system.role == "system" and user.role == "user"
            body = json.loads(user.content[0].text)
            calls.append((agent_id, body))
            if not agent_id:
                return json.dumps(
                    {
                        "steps": [
                            {
                                "kind": "research",
                                "instruction": "岩心",
                                "expert": 0,
                                "depends_on": [],
                            },
                            {
                                "kind": "write",
                                "instruction": "核对条件",
                                "expert": 2,
                                "depends_on": [1],
                            },
                        ],
                    },
                )
            return "分析结果：" + body["instruction"]

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    return calls


async def test_mission_local_plan_and_direct_inputs(console, models):
    goal = "调研「岩心」，让实验专家分析孔隙度，让复核专家核对实验条件，最后综合成报告并验收"
    preview = await console.api.post("missions/plan", json={"goal": goal})
    assert preview.status_code == 200, preview.text
    plan = preview.json()
    assert [s["kind"] for s in plan["steps"]] == [
        "research",
        "write",
        "write",
        "synthesize",
        "check",
    ]
    assert [s["depends_on"] for s in plan["steps"]] == [
        [],
        [1],
        [1],
        [2, 3],
        [4],
    ]
    assert plan["steps"][0]["instruction"] == "岩心"
    assert not models
    console.app.state.uno_watch_monitor = object()
    job = uuid4().hex
    run = await console.api.post(
        "missions",
        json={**plan, "goal": goal, "request_id": job},
    )
    assert run.status_code == 200, run.text
    detail = (await console.api.get("missions/" + job)).json()
    assert detail["status"] == "completed", detail
    assert len(models) == 4
    assert {key for key, _ in models[:2]} == {"qa", "lab"}
    for key, body in models[:2]:
        records = body["inputs"][0]["records"]
        assert len(records) == 1
        assert ("18%" in records[0]["excerpt"]) == (key == "lab")
        assert ("温度" in records[0]["excerpt"]) == (key == "qa")
        assert "chat-" not in str(body) and "reply-1" not in str(body)
    assert [d["step"] for d in models[2][1]["inputs"]] == [2, 3]
    assert all("draft" in d for d in models[2][1]["inputs"])
    assert [d["step"] for d in models[3][1]["inputs"]] == [4]
    assert "secret-of-stranger" not in str(models) + str(detail)
    assert detail["steps"][0]["items"]
    assert all(not step["items"] for step in detail["steps"][1:])
    assert all(step["output"] for step in detail["steps"])


@pytest.mark.parametrize(
    "goal,kinds,edges",
    [
        (
            "Research «A, B» and «Atlas», ask @lab to draft a memo, "
            "then ask @qa to review the report",
            ["research", "research", "write", "check"],
            [[], [], [1, 2], [3]],
        ),
        (
            "先让两位专家分别分析，然后综合并验收",
            ["write", "write", "synthesize", "check"],
            [[], [], [1, 2], [3]],
        ),
        (
            "让 @lab 写说明，让 @qa 起草演示稿，然后写一份报告",
            ["write", "write", "synthesize"],
            [[], [], [1, 2]],
        ),
        (
            "让 @lab 写说明，综合成一份报告并验收",
            ["write", "synthesize", "check"],
            [[], [1], [2]],
        ),
    ],
)
async def test_mission_bilingual_sequence(console, goal, kinds, edges):
    reply = await console.api.post("missions/plan", json={"goal": goal})
    assert reply.status_code == 200, reply.text
    steps = reply.json()["steps"]
    assert [s["kind"] for s in steps] == kinds
    assert [s["depends_on"] for s in steps] == edges
    if "A, B" in goal:
        assert steps[0]["instruction"] == "A, B"
        assert steps[2]["agent_id"] == "lab"
        assert steps[3]["agent_id"] == "qa"
    if goal == "让 @lab 写说明，综合成一份报告并验收":
        # An idle QA expert is not an implied recipient of private drafts.
        assert all(s["agent_id"] == "lab" for s in steps)


async def test_mission_does_not_widen_unknown_or_oversized_goals(console):
    for goal, reason in (
        ("请 @missing 调研「岩心」", "UNO_MISSION_EXPERT_UNAVAILABLE"),
        ("；".join(["写一份简报"] * 21), "UNO_MISSION_TOO_MANY_STEPS"),
    ):
        reply = await console.api.post("missions/plan", json={"goal": goal})
        assert reply.status_code == 422
        assert reply.json()["detail"]["reason"] == reason


async def test_mission_smart_plan_uses_goal_and_roster_once(console, models):
    preview = await console.api.post(
        "missions/plan",
        json={
            "goal": "检索岩心记录，核对条件 https://private.test/q",
            "smart": True,
        },
    )
    assert preview.status_code == 200, preview.text
    assert len(models) == 1
    key, body = models[0]
    assert key == "" and set(body) == {"goal", "language", "experts"}
    assert all(set(row) == {"expert", "name"} for row in body["experts"])
    assert "18%" not in str(body) and "private.test" not in str(body)
    steps = preview.json()["steps"]
    assert steps[0]["agent_id"] == "" and steps[1]["depends_on"] == [1]
    assert steps[1]["agent_id"] in console.profiles


@pytest.mark.parametrize(
    "patch",
    [
        {"expert": 3},
        {"expert": True},
        {"depends_on": [1]},
        {"kind": "shell"},
        {"kind": "research", "instruction": "unrelated private project"},
        {"tool": "send"},
    ],
)
async def test_mission_rejects_untrusted_plan(console, monkeypatch, patch):
    async def create(**_):
        async def model(_):
            return json.dumps(
                {
                    "steps": [
                        {
                            "kind": "write",
                            "expert": 1,
                            "depends_on": [],
                            "instruction": "撰写建议",
                            **patch,
                        },
                    ],
                },
            )

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    response = await console.api.post(
        "missions/plan",
        json={"goal": "撰写建议", "smart": True},
    )
    assert response.status_code == 422, response.text
    assert response.json()["detail"]["reason"] == "UNO_MISSION_INVALID_PLAN"


async def test_mission_missing_sources_never_send_other_notes(service, models):
    search = StepSpec(kind="research", instruction="青山项目", agent_id="qa")
    result = await research_result(service, search, "zh")
    assert result.items and all(i.agent_id == "qa" for i in result.items)
    step = StepSpec(
        kind="write",
        instruction="分析",
        agent_id="lab",
        depends_on=[1],
    )
    with pytest.raises(ReviewError, match="UNO_MISSION_OWN_SOURCE_REQUIRED"):
        await execute_step(service, step, [result], "zh", lambda: True)
    search.instruction = "无此工程"
    with pytest.raises(ReviewError, match="UNO_MISSION_NO_EVIDENCE"):
        await execute_step(service, search, [], "zh", lambda: True)
    assert not models


async def test_mission_rechecks_at_send_and_before_return(service, models):
    prior = StepResult(output="Unverified prior text")
    step = StepSpec(
        kind="check",
        instruction="Review it",
        agent_id="qa",
        depends_on=[1],
    )
    for cutoff in (0, 1):

        async def verify(limit=cutoff):
            if len(models) == limit:
                raise ScopeChanged()

        with pytest.raises(ReviewError, match="UNO_MISSION_SCOPE_CHANGED"):
            await execute_step(
                service,
                step,
                [prior],
                "en",
                lambda: True,
                before_send=verify,
            )
        assert len(models) == cutoff


@pytest.mark.parametrize(
    "language,source,correct,unsupported",
    [
        (
            "zh",
            "孔隙度为 32%。温度待确认。",
            "孔隙度为32%。",
            "测试温度为32%。",
        ),
        ("zh", "地层压力为 8 MPa。", "地层压力为8 MPa。", "地层压力为8 kPa。"),
        ("zh", "预算为 120 万元。", "预算为120万元。", "预算为240万元。"),
        ("en", "Yield is 15%.", "Yield was 15%.", "Loss was 15%."),
        (
            "zh",
            "压力统一使用 MPa。",
            "请核对压力值。",
            "复核时发现压力单位不一致。",
        ),
        ("en", "Pressure in MPa.", "Check pressure.", "Units differ."),
    ],
)
@pytest.mark.usefixtures("models")
async def test_mission_withholds_misattributed_measurements(
    service,
    monkeypatch,
    language,
    source,
    correct,
    unsupported,
):
    step = StepSpec(
        kind="synthesize",
        instruction="Summarize",
        agent_id="lab",
        depends_on=[1],
    )
    written = []

    async def create(**_):
        async def model(messages):
            written.append(messages)
            return correct + "\n" + unsupported

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    result = await execute_step(
        service,
        step,
        [StepResult(output=source)],
        language,
        lambda: True,
    )
    assert len(written) == 1
    assert correct in result.output and unsupported not in result.output
    warning = "withheld" if language == "en" else "已移除"
    assert warning in result.output


@pytest.mark.usefixtures("models")
async def test_check_compares_direct_inputs_even_when_model_omits_values(
    service,
    monkeypatch,
):
    step = StepSpec(
        kind="check",
        instruction="检查",
        agent_id="lab",
        depends_on=[1],
    )

    async def create(**_):
        async def model(_):
            return "请补充原始实验记录。压力单位不一致。"

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    prior = StepResult(
        output=(
            "岩心孔隙度为18%。项目的孔隙度为21%。压力单位不一致。"
            "温度为12°C。温度为12.0°C。压力为3 MPa，压力为9 kPa。"
        ),
    )
    result = await execute_step(service, step, [prior], "zh", lambda: True)
    assert "孔隙度  18% / 21%" in result.output
    assert "压力单位不一致" in result.output
    assert "温度" not in result.output and "kPa" not in result.output
