# -*- coding: utf-8 -*-
"""Natural-language mission proposals, execution scope and review outcomes."""

import io
import json
import os
from datetime import datetime, timedelta
from uuid import uuid4
from zipfile import ZipFile

import pytest

from plugins.bundle.uno.core import mission_planner, mission_tools
from plugins.bundle.uno.core.mission_research import research_query


async def _preview(console, goal, **extra):
    reply = await console.api.post(
        "missions/plan",
        json={"goal": goal, **extra},
    )
    assert reply.status_code == 200, reply.text
    return {**reply.json(), "goal": goal, "request_id": uuid4().hex}


async def _run(console, plan):
    console.app.state.uno_watch_monitor = object()
    response = await console.api.post("missions", json=plan)
    assert response.status_code == 200, response.text
    return (await console.api.get("missions/" + plan["request_id"])).json()


async def test_mission_project_brief_uses_owned_sources_and_word_export(
    console,
    monkeypatch,
):
    goal = "帮我把青山项目的两份孔隙度记录整理成一页简报，标出分歧和下一步，给我 Word 文件。"
    notes = {"lab": "青山项目孔隙度为 18%。", "qa": "青山项目孔隙度为 21%。"}
    for key, note in notes.items():
        (console.workspaces[key].workspace_dir / "MEMORY.md").write_text(
            note,
            encoding="utf-8",
        )
    calls = []

    async def infer(system, body, verify, *, profile):
        await verify()
        calls.append((profile.agent_id, body))
        if "records" in body["inputs"][0]:
            return notes[profile.agent_id]
        assert "文件由 Uno" in system
        return "分歧：孔隙度为 18%。孔隙度为 21%。下一步：核对样品编号和实验条件。"

    monkeypatch.setattr(mission_tools, "infer", infer)
    plan = await _preview(console, goal)
    assert not calls
    assert "18%" not in str(plan) and "21%" not in str(plan)
    steps = plan["steps"]
    assert [s["kind"] for s in steps] == [
        "research",
        "write",
        "write",
        "synthesize",
    ]
    assert steps[0]["instruction"] == "青山项目"
    assert steps[-1]["instruction"] == goal
    assert steps[-1]["depends_on"] == [2, 3]
    scoped = await _preview(console, goal, agent_id="qa")
    assert [s["kind"] for s in scoped["steps"]] == ["research", "synthesize"]
    assert all(s["agent_id"] == "qa" for s in scoped["steps"])
    assert not calls
    job = await _run(console, plan)
    assert job["status"] == "completed" and len(calls) == 3
    for key, body in calls[:2]:
        records = body["inputs"][0]["records"]
        assert [item["excerpt"] for item in records] == [notes[key]]
    assert {item["draft"] for item in calls[-1][1]["inputs"]} == set(
        notes.values(),
    )
    response = await console.api.get(
        f"missions/{job['id']}/export/docx",
        params={"version": job["version"]},
    )
    assert response.status_code == 200
    with ZipFile(io.BytesIO(response.content)) as package:
        assert package.testzip() is None
        body = package.read("word/document.xml").decode("utf-8")
    assert all(fragment in body for fragment in ["18%", "21%", "样品编号"])


async def test_mission_research_weeks_change_sources_and_expert_inputs(
    console,
    monkeypatch,
):
    """Use the actual memory reader with one note inside each week."""
    now = datetime.now()
    monday = now.replace(
        hour=0,
        minute=0,
        second=0,
        microsecond=0,
    ) - timedelta(days=now.weekday())
    for key, when in [("lab", monday - timedelta(seconds=1)), ("qa", monday)]:
        note = console.workspaces[key].workspace_dir / "MEMORY.md"
        os.utime(note, (when.timestamp(), when.timestamp()))
    calls = []

    async def infer(_system, body, verify, **_):
        await verify()
        calls.append(body)
        return "草稿"

    monkeypatch.setattr(mission_tools, "infer", infer)
    for period, key, expected, excluded in (
        ("上周", "lab", "甲线", "复测数据"),
        ("本周", "qa", "复测数据", "甲线"),
    ):
        goal = f"调研「青山项目」，只看{period}的记录，最后让@{key} 写一份给领导的简报"
        plan = await _preview(console, goal)
        step = plan["steps"][0]
        assert period in step["instruction"]
        result = await _run(console, plan)
        assert result["status"] == "completed", result
        assert [item["agent_id"] for item in result["steps"][0]["items"]] == [
            key,
        ]
        assert expected in str(calls[-1]) and excluded not in str(calls[-1])
        assert calls[-1]["inputs"][0]["period"] == period
        assert excluded not in str(result)
        step["instruction"] = "青山项目"
        plan["request_id"] = uuid4().hex
        rejected = await console.api.post("missions", json=plan)
        assert rejected.status_code == 422
        assert (
            rejected.json()["detail"]["reason"] == "UNO_MISSION_RESEARCH_SCOPE"
        )
    assert len(calls) == 2


def test_research_period_reference_is_the_run_not_the_current_day():
    query = "「青山项目」 仅限上周"
    monday = datetime(2026, 12, 28)
    for reference in (monday, monday + timedelta(days=6)):
        topic, (start, end) = research_query(query, reference.timestamp())
        assert topic == "青山项目"
        assert datetime.fromtimestamp(start) == monday - timedelta(days=7)
        assert datetime.fromtimestamp(end) == monday


@pytest.mark.parametrize(
    "qualifier",
    [
        "只看最近三个月的记录",
        "只看上周以前",
        "排除上周",
        "只看2026-02-30的记录",
    ],
)
async def test_mission_unusable_limits_never_expand_research(
    console,
    qualifier,
):
    reply = await console.api.post(
        "missions/plan",
        json={"goal": f"调研「青山项目」，{qualifier}，最后汇总"},
    )
    assert reply.status_code == 422
    assert reply.json()["detail"]["reason"] == "UNO_MISSION_RESEARCH_SCOPE"


async def test_mission_plain_file_request_needs_explicit_tool_consent(
    console,
    monkeypatch,
):
    monkeypatch.setattr(mission_planner.dispatch, "supported", lambda: True)
    goal = "先读一下项目里的 README，然后跑测试，最后给出修复建议"
    plan = await _preview(console, goal, agent_id="lab")
    assert plan["steps"] == [
        {
            "kind": "dispatch",
            "agent_id": "lab",
            "instruction": goal,
            "depends_on": [],
        },
    ]
    console.app.state.uno_watch_monitor = object()
    response = await console.api.post("missions", json=plan)
    assert response.status_code == 422
    assert (
        response.json()["detail"]["reason"] == "UNO_MISSION_DISPATCH_CONFIRM"
    )
    assert not (await console.api.get("missions")).json()["missions"]
    response = await console.api.post(
        "missions/plan",
        json={
            "goal": "先让@lab 专家执行：读取项目，然后让@qa 专家执行：运行上一步生成的脚本",
        },
    )
    assert response.status_code == 422
    assert response.json()["detail"]["reason"] == "UNO_MISSION_TOOL_DEPENDENCY"
    plain = await _preview(
        console,
        "请写一份如何阅读 README 和跑测试的说明，不要执行",
    )
    assert all(step["kind"] != "dispatch" for step in plain["steps"])


async def test_mission_unquoted_projects_questions_and_selected_scope(console):
    plans = [
        await _preview(console, goal, agent_id="qa")
        for goal in (
            "能否先查一下青山项目和和田项目，然后写一份报告？",
            "同时调研「青山项目」和「和田项目」，然后写一份报告",
        )
    ]
    assert plans[0]["steps"] == plans[1]["steps"]
    steps = plans[0]["steps"]
    assert [s["kind"] for s in steps] == ["research", "research", "synthesize"]
    assert [s["instruction"] for s in steps[:2]] == ["青山项目", "和田项目"]
    assert steps[2]["depends_on"] == [1, 2]
    assert all(step["agent_id"] == "qa" for step in steps)
    for goal, expert in [
        ("调研「青山项目」", "foreign"),
        ("请让@lab 写说明", "qa"),
        ("请让实验专家写说明", "qa"),
    ]:
        reply = await console.api.post(
            "missions/plan",
            json={"goal": goal, "agent_id": expert},
        )
        assert reply.status_code == 422
        assert (
            reply.json()["detail"]["reason"]
            == "UNO_MISSION_EXPERT_UNAVAILABLE"
        )


async def test_smart_planner_pins_dispatch_and_word_research(
    console,
    monkeypatch,
):
    from qwenpaw.agents import model_factory

    command = "先读一下项目里的 README，然后跑测试，最后给出修复建议"
    brief = "帮我把青山项目的两份孔隙度记录整理成一页简报，标出分歧和下一步，给我 Word 文件。"
    for key, amount in [("lab", "18%"), ("qa", "21%")]:
        note = console.workspaces[key].workspace_dir / "MEMORY.md"
        note.write_text(f"青山项目孔隙度为 {amount}。", encoding="utf-8")

    def step(kind, instruction, expert, *deps):
        return {
            "kind": kind,
            "instruction": instruction,
            "expert": expert,
            "depends_on": list(deps),
        }

    dispatch = step("dispatch", command, 1)
    replies = iter(
        [
            [dispatch],
            [{**dispatch, "expert": 2}],
            [{**dispatch, "instruction": command + "，再修改代码"}],
            [
                step("research", "青山项目", 0),
                step("write", "提取第一位专家的原始数值", 1, 1),
                step("write", "提取第二位专家的原始数值", 2, 1),
                step("synthesize", brief, 1, 2, 3),
            ],
        ],
    )
    calls = []

    async def create(*, agent_id, agent_config):
        assert agent_id == "" and agent_config.active_model is None

        async def model(messages):
            system, user = messages
            calls.append(
                (system.content[0].text, json.loads(user.content[0].text)),
            )
            return json.dumps({"steps": next(replies)})

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    monkeypatch.setattr(mission_planner.dispatch, "supported", lambda: True)
    preview = await _preview(console, command, smart=True)
    assert preview["steps"] == [
        {
            "kind": "dispatch",
            "instruction": command,
            "agent_id": "lab",
            "depends_on": [],
        },
    ]
    for _ in range(2):
        forged = await console.api.post(
            "missions/plan",
            json={"goal": command, "smart": True},
        )
        assert forged.status_code == 422
        assert forged.json()["detail"]["reason"] == "UNO_MISSION_INVALID_PLAN"
    plan = await _preview(console, brief, smart=True)
    assert [s["kind"] for s in plan["steps"]] == [
        "research",
        "write",
        "write",
        "synthesize",
    ]
    assert plan["steps"][0]["instruction"] == "青山项目"
    assert plan["steps"][-1]["depends_on"] == [2, 3]
    assert [body["goal"] for _, body in calls] == [command] * 3 + [brief]
    for system, body in calls:
        assert set(body) == {"goal", "language", "experts"}
        assert body["experts"] == [
            {"expert": 1, "name": "实验专家"},
            {"expert": 2, "name": "复核专家"},
        ]
        assert "18%" not in str((system, body)) and "21%" not in str(
            (system, body),
        )
        if body["goal"] == command:
            assert '"kind":"dispatch","expert":1,"depends_on":[]' in system
            assert "verbatim" in system
        else:
            assert '"kind":"research","instruction":"青山项目"' in system
            assert "Uno exports Word" in system
    for key in ("missions", "dispatches"):
        assert not (await console.api.get(key)).json()[key]


async def test_mission_smart_scope_and_malformed_response(
    console,
    monkeypatch,
):
    replies = iter(
        [
            "好的，我来安排。",
            '{"steps":[],"steps":[]}',
            json.dumps(
                {
                    "steps": [
                        {
                            "kind": "dispatch",
                            "instruction": "调用工具",
                            "depends_on": [],
                            "expert": 1,
                        },
                    ],
                },
            ),
            json.dumps(
                {
                    "steps": [
                        {
                            "kind": "research",
                            "instruction": "青山项目",
                            "depends_on": [],
                            "expert": 0,
                        },
                    ],
                },
            ),
        ],
    )

    async def infer(_system, body, verify):
        await verify()
        assert body["experts"] == [{"expert": 1, "name": "复核专家"}]
        return next(replies)

    monkeypatch.setattr(mission_planner, "infer", infer)
    goal = "调研「青山项目」，只看上周的记录"
    for code in [
        "UNO_MISSION_SMART_FORMAT",
        "UNO_MISSION_SMART_FORMAT",
        "UNO_MISSION_INVALID_PLAN",
    ]:
        reply = await console.api.post(
            "missions/plan",
            json={"goal": goal, "smart": True, "agent_id": "qa"},
        )
        assert (
            reply.status_code == 422
            and reply.json()["detail"]["reason"] == code
        )
    plan = await _preview(console, goal, smart=True, agent_id="qa")
    assert plan["steps"][0]["agent_id"] == "qa"
    assert "上周" in plan["steps"][0]["instruction"]
    assert not (await console.api.get("missions")).json()["missions"]


@pytest.mark.parametrize(
    "text,assessment",
    [
        ("验收未通过，缺少实验条件。", "changes_requested"),
        ("需修订：资料不完整。", "changes_requested"),
        ("测试用例中的“验收未通过”只是示例。", "unverified"),
        ("验收通过。", "unverified"),
    ],
)
async def test_mission_completed_is_distinct_from_acceptance(
    console,
    monkeypatch,
    text,
    assessment,
):
    async def infer(_system, body, verify, **_):
        await verify()
        return text if body["inputs"] else "项目简报"

    monkeypatch.setattr(mission_tools, "infer", infer)
    plan = await _preview(console, "写一份项目简报，最后验收")
    detail = await _run(console, plan)
    assert detail["status"] == "completed" and detail["requires_review"]
    assert detail["steps"][-1]["assessment"] == assessment
    assert text in detail["steps"][-1]["output"]
    row = (await console.api.get("missions")).json()["missions"][0]
    assert row["requires_review"] and text not in str(row)


async def test_mission_review_revocation_hides_derived_assessment(
    console,
    monkeypatch,
):
    async def infer(_system, _body, verify, **_):
        await verify()
        return "需修订：缺少实验条件。"

    monkeypatch.setattr(mission_tools, "infer", infer)
    plan = await _preview(
        console,
        "调研「青山项目」，最后验收",
        agent_id="lab",
    )
    job = await _run(console, plan)
    assert job["steps"][-1]["assessment"] == "changes_requested"
    (console.workspaces["lab"].workspace_dir / "MEMORY.md").write_text(
        "撤回",
        encoding="utf-8",
    )
    changed = (await console.api.get("missions/" + job["id"])).json()
    check = changed["steps"][-1]
    assert check["code"] == "UNO_MISSION_SOURCE_CHANGED"
    assert not check.get("assessment") and not check["output"]


async def test_mission_repair_can_correct_topic_but_not_drop_the_week(console):
    config = console.workspaces["lab"].workspace_dir / "agent.json"
    profile = json.loads(config.read_text(encoding="utf-8"))
    profile["active_model"] = {"provider_id": "test", "model": "writer"}
    config.write_text(json.dumps(profile), encoding="utf-8")
    plan = await _preview(
        console,
        "调研「不存在项目」，只看上周的记录，最后写一份简报",
        agent_id="lab",
    )
    plan["auto_rounds"] = 1
    job = await _run(console, plan)
    assert job["steps"][0]["code"] == "UNO_MISSION_NO_EVIDENCE"
    path = "missions/" + job["id"] + "/actions"
    update = {"action": "amend", "step": 1, "version": job["version"]}
    for invalid in ("青山项目", "「青山项目」 仅限本周"):
        response = await console.api.post(
            path,
            json={**update, "instruction": invalid},
        )
        assert response.status_code == 422
        assert (
            response.json()["detail"]["reason"] == "UNO_MISSION_RESEARCH_SCOPE"
        )
    corrected = "「青山项目」 仅限上周"
    response = await console.api.post(
        path,
        json={**update, "instruction": corrected},
    )
    assert response.status_code == 200, response.text
    saved = (await console.api.get("missions/" + job["id"])).json()
    assert saved["steps"][0]["instruction"] == corrected
    assert saved["steps"][0]["attempt"] == 1 and saved["status"] == "failed"
