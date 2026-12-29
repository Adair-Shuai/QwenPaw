# -*- coding: utf-8 -*-
"""Exercise the real mission API, durable DAG and model authorization."""

import asyncio
import json
import sqlite3
import time
from uuid import uuid4

import pytest

from plugins.bundle.uno.core import mission_tools
from plugins.bundle.uno.core.mission_store import MissionStore
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.state import UnoState


def _step(text, deps=(), kind="write", agent="lab"):
    return {
        "instruction": text,
        "kind": kind,
        "agent_id": agent,
        "depends_on": deps,
    }


def _model(console, name, agent="lab"):
    config = console.workspaces[agent].workspace_dir / "agent.json"
    data = json.loads(config.read_text("utf-8"))
    data["active_model"] = {"provider_id": "test", "model": name}
    config.write_text(json.dumps(data), "utf-8")


async def _plan(console, *steps, rounds=2):
    console.app.state.uno_watch_monitor = object()
    _model(console, "writer")
    _model(console, "critic", "qa")
    return {
        "request_id": uuid4().hex,
        "language": "zh",
        "scope_revision": (await console.api.get("missions")).json()[
            "scope_revision"
        ],
        "goal": "交付完整的研究简报，并区分不同意见",
        "steps": list(steps) or [_step("拟写简报")],
        "auto_rounds": rounds,
    }


async def _read(api, plan):
    result = await api.get("missions/" + plan["request_id"])
    assert result.status_code == 200, result.text
    return result.json()


async def _start(api, plan):
    result = await api.post("missions", json=plan)
    assert result.status_code == 200, result.text
    return await _read(api, plan)


async def _act(api, job, op, **extra):
    return await api.post(
        f"missions/{job['id']}/actions",
        json={"action": op, "version": job["version"], **extra},
    )


def _decision(action, reason):
    return json.dumps({"action": action, "reason": reason}, ensure_ascii=False)


def _script(monkeypatch, *answers):
    calls = []

    async def infer(_system, data, verify, *, profile):
        await verify()
        index = len(calls)
        calls.append((profile.agent_id, data))
        if index >= len(answers):
            pytest.fail("unexpected model call")
        response = answers[index]
        if isinstance(response, Exception):
            raise response
        return response

    monkeypatch.setattr(mission_tools, "infer", infer)
    return calls


async def test_adaptive_plan_branches_atomically_and_never_replays_ancestors(
    console,
    monkeypatch,
    tmp_path,
):
    api = console.api
    plan = await _plan(
        console,
        _step("青山项目", kind="research"),
        _step("整理背景", [1]),
        _step("审阅报告", [2], "check", "qa"),
    )
    calls = _script(
        monkeypatch,
        "初稿",
        "需要核对口径",
        _decision("inspect", "两种解释需对照"),
        "两项差异",
        "对照稿",
        _decision("revise", "需要补写结论"),
        "最终稿",
        _decision("finish", "要求已覆盖"),
    )
    job = await _start(api, plan)
    assert job["status"] == "completed", job
    assert job["completed"] == job["total"] == 9
    steps = job["steps"]
    assert [s["attempt"] for s in steps] == [1] * 9
    assert [s["kind"] for s in steps[3:]] == [
        "check",
        "check",
        "synthesize",
        "check",
        "synthesize",
        "check",
    ]
    review = job["autonomy"]
    assert review["original_steps"] == 3 and review["delivery"] == 8
    assert [e["added"] for e in review["checkpoints"]] == [
        [5, 6, 7],
        [8, 9],
        [],
    ]
    assert [e["decision"] for e in review["checkpoints"]] == [
        "inspect",
        "revise",
        "finish",
    ]
    assert [agent for agent, _ in calls] == ["lab"] + ["qa"] * 7
    assert "甲线" in str(calls[0]) and "甲线" not in str(calls[1:])
    assert calls[4][1]["review_feedback"] == "两种解释需对照"
    assert "两种解释需对照" not in str(calls[4][1]["inputs"])
    assert [p["step"] for p in calls[5][1]["inputs"]] == [6]
    assert [p["step"] for p in calls[7][1]["inputs"]] == [8]
    assert calls[4][1]["delivery_step"] == 2
    assert [packet["review_step"] for _, packet in calls[2:]] == [
        4,
        4,
        4,
        7,
        7,
        9,
    ]
    assert calls[6][1]["delivery_step"] == 6
    assert "最终稿" in str(calls[7]) and calls[7][1]["delivery_step"] == 8
    assert (await api.post("missions", json=plan)).json() == job
    for count in (0, 1):
        response = await api.post(
            "missions",
            json={**plan, "auto_rounds": count},
        )
        assert response.status_code == 409
    assert len(calls) == 8
    # No second copy of explanations or local research in the side table.
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        row = db.execute("SELECT payload FROM mission_flows").fetchone()[0]
        original = db.execute("SELECT payload FROM missions").fetchone()[0]
        assert "两种解释" not in row + original and "甲线" not in row + original
        assert "flow" not in json.loads(original)
    other = MissionStore(UnoState(tmp_path / "uno"), "account:other")
    assert not await other.entries()
    with pytest.raises(ReviewError, match="UNO_MISSION_NOT_FOUND"):
        await other.get(job["id"])
    schedule = await api.post(
        f"missions/{job['id']}/schedule",
        json={
            "frequency": "once",
            "at": int(time.time()) + 90,
            "version": 0,
            "job_version": job["version"],
            "allow_model": True,
            "scope_revision": job["scope_revision"],
        },
    )
    assert schedule.json()["detail"]["reason"] == "UNO_MISSION_AUTO_SCHEDULE"


async def test_adaptive_question_survives_refresh_and_only_one_guide_wins(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(console)
    calls = _script(
        monkeypatch,
        "初稿",
        _decision("ask", "采用哪条路线？"),
        "已按选择修订",
        _decision("finish", "包含选择依据"),
    )
    job = await _start(api, plan)
    assert job["status"] == "paused" and job["needs_input"]
    assert job["autonomy"]["checkpoints"][-1]["blocked"] == "input"
    listing = (await api.get("missions")).json()["missions"][0]
    assert listing["needs_input"] and "哪条" not in str(listing)
    assert (await _act(api, job, "resume")).status_code == 409
    for text in ("", "  ", "测" * 601, None):
        assert (
            await _act(api, job, "guide", guidance=text)
        ).status_code == 422
    assert (await _read(api, plan)) == job
    assert len(calls) == 2
    results = await asyncio.gather(
        *(_act(api, job, "guide", guidance=msg) for msg in ("选甲线", "选乙线")),
    )
    assert sorted(r.status_code for r in results) == [200, 409]
    final = await _read(api, plan)
    assert final["status"] == "completed" and not final["needs_input"]
    check = final["autonomy"]["checkpoints"][0]
    assert check["guided"] and check["added"] == [3, 4]
    winner = "选甲线" if results[0].status_code == 200 else "选乙线"
    assert winner in calls[-1][1]["guidance"]
    assert winner in calls[-2][1]["instruction"]
    assert (await _act(api, job, "guide", guidance=winner)).json() == final
    assert len(calls) == 4 and final["steps"][:2] == job["steps"]


@pytest.mark.parametrize(
    ("rounds", "body", "issue", "blocked"),
    [
        (1, "新版", "还缺一项", "budget"),
        (3, "原稿", "还缺一项", "stalled"),
        (2, "新版", "未说明范围", "stalled"),
    ],
)
async def test_adaptive_budget_and_no_progress_require_owner_decision(
    console,
    monkeypatch,
    rounds,
    body,
    issue,
    blocked,
):
    plan = await _plan(console, rounds=rounds)
    calls = _script(
        monkeypatch,
        "原稿",
        _decision("revise", "未说明范围"),
        body,
        _decision("revise", issue),
    )
    api = console.api
    job = await _start(api, plan)
    assert job["status"] == "paused" and job["needs_input"]
    assert job["autonomy"]["checkpoints"][-1]["blocked"] == blocked
    assert len(calls) == 4
    url = f"missions/{job['id']}/export/md?version="
    assert (await api.get(url + str(job["version"]))).status_code == 409
    final = (await _act(api, job, "keep")).json()
    assert final["status"] == "completed" and final["autonomy"]["kept"]
    assert not final["needs_input"]
    assert final["steps"] == job["steps"] and len(calls) == 4
    export = await api.get(url + str(final["version"]))
    assert export.status_code == 200
    assert "保留当前稿" in export.text and issue in export.text


@pytest.mark.parametrize(
    "malformed",
    [
        "finish",
        "{}",
        '{"action":"dispatch","reason":"send"}',
        '{"action":"finish","reason":"ok","agent_id":"qa"}',
        '{"action":"revise","action":"finish","reason":"ambiguous"}',
        '{"action":"finish","reason":"    "}',
        '{"action":"revise","reason":"<tool_call>"}',
        r'{"action":"revise","reason":"\u003ctool_call\u003e"}',
        _decision("ask", "x" * 601),
    ],
)
async def test_malformed_decisions_stop_and_retry_only_the_checkpoint(
    console,
    monkeypatch,
    malformed,
):
    plan = await _plan(console)
    calls = _script(
        monkeypatch,
        "保留的正文",
        malformed,
        _decision("finish", "核对完成"),
    )
    api = console.api
    job = await _start(api, plan)
    assert job["status"] == "failed"
    assert job["steps"][1]["code"] == "UNO_MISSION_INVALID_DECISION"
    assert not job["steps"][1]["output"] and job["total"] == 2
    assert (await _act(api, job, "retry", step=1)).status_code == 409
    assert (await _act(api, job, "retry", step=2)).status_code == 200
    final = await _read(api, plan)
    assert final["status"] == "completed" and len(calls) == 3
    assert [s["attempt"] for s in final["steps"]] == [1, 2]


async def test_adaptive_rejects_ineligible_dags_and_unapproved_budgets(
    console,
    monkeypatch,
):
    plan = await _plan(console)
    calls = _script(monkeypatch)
    for rounds in (-1, True, 4, 1.5, "1"):
        response = await console.api.post(
            "missions",
            json={**plan, "auto_rounds": rounds},
        )
        assert response.status_code == 422
    for invalid in (
        [_step("青山项目", kind="research")],
        [_step("一"), _step("二")],
        [_step("序号" + str(i), [i] if i else []) for i in range(16)],
    ):
        response = await console.api.post(
            "missions",
            json={**plan, "steps": invalid},
        )
        assert response.json()["detail"]["reason"] == "UNO_MISSION_AUTO_PLAN"
    assert (
        not calls
        and not (await console.api.get("missions")).json()["missions"]
    )


async def test_adaptive_pause_cancel_fence_late_decisions(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(console)
    arrived = [asyncio.Event(), asyncio.Event()]
    proceed = [asyncio.Event(), asyncio.Event()]
    calls = []

    async def infer(_system, data, verify, **_):
        await verify()
        calls.append(data)
        if "instruction" in data:
            return "稿件第" + str(len(calls)) + "份"
        round_index = 0 if len(calls) == 2 else 1
        arrived[round_index].set()
        await proceed[round_index].wait()
        return _decision("revise", "在途意见" + str(round_index))

    monkeypatch.setattr(mission_tools, "infer", infer)
    task = asyncio.create_task(api.post("missions", json=plan))
    try:
        await asyncio.wait_for(arrived[0].wait(), 10)
        running = await _read(api, plan)
        assert (await _act(api, running, "pause")).status_code == 200
    finally:
        proceed[0].set()
        await task
    paused = await _read(api, plan)
    assert paused["status"] == "paused" and not paused["needs_input"]
    assert paused["total"] == 4 and len(calls) == 2
    assert all(s["attempt"] == 0 for s in paused["steps"][2:])
    task = asyncio.create_task(_act(api, paused, "resume"))
    try:
        await asyncio.wait_for(arrived[1].wait(), 10)
        running = await _read(api, plan)
        assert (await _act(api, running, "cancel")).status_code == 200
    finally:
        proceed[1].set()
        await task
    final = await _read(api, plan)
    assert final["status"] == "cancelled" and final["total"] == 4
    assert "在途意见1" not in str(final)
    assert len(calls) == 4
    assert (await _act(api, final, "resume")).status_code == 409


async def test_adaptive_revoked_input_hides_decisions_and_stops_followups(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(
        console,
        _step("青山项目", kind="research"),
        _step("汇总", [1]),
    )
    calls = _script(
        monkeypatch,
        "内部结论",
        _decision("revise", "需添加备注"),
        "内部备注",
        _decision("ask", "有关甲线的缺口"),
    )
    job = await _start(api, plan)
    assert job["needs_input"]
    root = console.workspaces["lab"].workspace_dir
    (root / "MEMORY.md").write_text("其他项目", "utf-8")
    revoked = await _read(api, plan)
    assert not any(text in str(revoked) for text in ("内部", "备注", "甲线"))
    assert all(
        s["code"] == "UNO_MISSION_SOURCE_CHANGED" for s in revoked["steps"]
    )
    assert (
        await _act(api, revoked, "guide", guidance="补充")
    ).status_code == 409
    assert (await _act(api, revoked, "keep")).status_code == 409
    assert len(calls) == 4


async def test_adaptive_model_change_halts_before_send_and_requires_repair(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(console)
    sent = []

    async def infer(_system, data, verify, **_):
        if len(sent) == 1 and "instruction" not in data:
            _model(console, "substitute")
        await verify()
        sent.append(data)
        return "正文"

    monkeypatch.setattr(mission_tools, "infer", infer)
    job = await _start(api, plan)
    assert job["status"] == "failed" and len(sent) == 1
    assert job["steps"][1]["code"] == "UNO_MISSION_AUTO_MODEL_CHANGED"
    assert job["review_model"] == "changed"
    calls = _script(monkeypatch, _decision("finish", "可交付"))
    denied = await _act(api, job, "retry", step=2)
    assert (
        denied.json()["detail"]["reason"] == "UNO_MISSION_AUTO_MODEL_CHANGED"
    )
    assert not calls
    _model(console, "writer")
    checked = await _read(api, plan)
    assert checked["review_model"] == "matched"
    assert checked["status"] == "failed" and not calls
    assert checked["version"] == job["version"]
    assert (await _act(api, job, "retry", step=2)).status_code == 200
    current = await _read(api, plan)
    assert current["steps"][0] == job["steps"][0]
    assert current["status"] == "completed" and len(calls) == 1
    assert current["review_model"] is None


async def test_adaptive_closed_loop_stops_at_twenty_and_has_no_more_sends(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(
        console,
        *[_step("步骤" + str(i + 1), [i] if i else []) for i in range(17)],
        rounds=1,
    )
    calls = _script(
        monkeypatch,
        *["第" + str(i) + "版" for i in range(17)],
        _decision("revise", "请加入结论"),
        "已完成正文",
        _decision("ask", "请补充外部材料"),
    )
    job = await _start(api, plan)
    assert job["status"] == "paused" and job["needs_input"]
    assert len(calls) == job["total"] == 20
    response = await _act(api, job, "guide", guidance="再次改写")
    assert response.json()["detail"]["reason"] == "UNO_MISSION_AUTO_CAPACITY"
    assert len(calls) == 20
    assert (await _act(api, job, "keep")).json()["autonomy"]["kept"]


async def test_adaptive_corrected_text_failure_retries_in_place(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(console)
    calls = _script(
        monkeypatch,
        "初稿",
        _decision("revise", "需要结论"),
        ReviewError(504, "UNO_MISSION_MODEL_TIMEOUT"),
        "重新提交的结论",
        _decision("finish", "完整"),
    )
    job = await _start(api, plan)
    assert (
        job["status"] == "failed"
        and job["steps"][2]["code"] == "UNO_MISSION_MODEL_TIMEOUT"
    )
    assert len(calls) == 3
    attempts = await asyncio.gather(
        *(_act(api, job, "retry", step=3) for _ in range(4)),
    )
    assert all(r.status_code == 200 for r in attempts)
    done = await _read(api, plan)
    assert len(calls) == 5 and done["status"] == "completed"
    assert done["steps"][:2] == job["steps"][:2]
    assert [s["attempt"] for s in done["steps"]] == [1, 1, 2, 1]


async def test_required_phrases_check_full_draft_locally_before_model(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(console)
    plan["required_phrases"] = ["进度", "下一步"]
    calls = _script(
        monkeypatch,
        "进度 已登记。" + "可视资料。" * 800,
        "进度 已登记。下一步 复核。",
        _decision("finish", "两个部分都有正文"),
    )
    job = await _start(api, plan)
    review = job["autonomy"]
    first, second = review["checkpoints"]
    assert first["local"] and first["decision"] == "revise"
    assert not second["local"] and second["decision"] == "finish"
    assert "下一步" in job["steps"][1]["output"]
    assert "进度" not in job["steps"][1]["output"]
    assert job["total"] == 4 and len(calls) == 3
    assert calls[1][1]["required_phrases"] == ["进度", "下一步"]
    assert "下一步" in calls[1][1]["instruction"]
    assert "当前稿缺少" not in str(calls[1])
    assert [p["step"] for p in calls[2][1]["inputs"]] == [3]
    assert (await api.post("missions", json=plan)).json() == job
    altered = {**plan, "required_phrases": ["结论"]}
    assert (await api.post("missions", json=altered)).status_code == 409
    # The check must see the end of a draft even beyond the model excerpt.
    plan["request_id"] = uuid4().hex
    calls = _script(
        monkeypatch,
        "进度 已登记。" + "可视资料。" * 800 + "下一步 复核。",
        _decision("finish", "两项均可读"),
    )
    job = await _start(api, plan)
    assert job["status"] == "completed" and len(calls) == 2
    assert not job["autonomy"]["checkpoints"][0]["local"]
    assert calls[-1][1]["inputs"][0]["abridged"]


async def test_adaptive_checks_are_per_submission_and_never_added_to_tools(
    console,
    monkeypatch,
):
    plan = await _plan(console)
    calls = _script(monkeypatch)
    for invalid in [
        [""],
        ["\t "],
        ["X", "X "],
        ["x" * 81],
        list("123456"),
        ["a\nb"],
        ["<tool_call>"],
    ]:
        response = await console.api.post(
            "missions",
            json={**plan, "required_phrases": invalid},
        )
        assert response.status_code == 422, invalid
    response = await console.api.post(
        "missions",
        json={**plan, "auto_rounds": 0, "required_phrases": ["范围"]},
    )
    assert response.status_code == 422 and not calls


async def test_adaptive_missing_phrases_cannot_be_passed_by_an_echo(
    console,
    monkeypatch,
):
    plan = await _plan(console, rounds=1)
    plan["required_phrases"] = ["未列的分节"]
    calls = _script(monkeypatch, "无此标题", "无此标题")
    job = await _start(console.api, plan)
    assert len(calls) == 2 and job["status"] == "paused" and job["needs_input"]
    assert all(c["local"] for c in job["autonomy"]["checkpoints"])
    assert job["autonomy"]["checkpoints"][1]["blocked"] == "budget"


@pytest.mark.parametrize("keep_address", [True, False])
async def test_adaptive_echoed_goal_cannot_claim_completion(
    console,
    monkeypatch,
    keep_address,
):
    plan = await _plan(console, rounds=1)
    plan["goal"] = "请让@实验专家 撰写登记简报，必须包含进度和下一步两个小标题"
    repeated = plan["goal"] if keep_address else plan["goal"].split(" ", 1)[1]
    plan["required_phrases"] = ["进度", "下一步"]
    calls = _script(
        monkeypatch,
        "样品已登记，待复测。",
        "进度：样品已登记。\n下一步：" + repeated,
    )
    job = await _start(console.api, plan)
    assert job["status"] == "paused" and job["needs_input"]
    assert len(calls) == 2
    assert "@实验专家" not in calls[1][1]["goal"]
    assert "复述" in job["steps"][-1]["output"]
    assert all(c["local"] for c in job["autonomy"]["checkpoints"])
    assert job["autonomy"]["checkpoints"][-1]["blocked"] == "budget"


async def test_adaptive_amendment_preserves_original_and_only_retries_target(
    console,
    monkeypatch,
    tmp_path,
):
    api = console.api
    plan = await _plan(
        console,
        _step("ZZ_UNMATCHED_001", kind="research"),
        _step("写研究结论", [1]),
    )
    calls = _script(monkeypatch, "青山项目结论", _decision("finish", "已写完"))
    failed = await _start(api, plan)
    assert failed["status"] == "failed"
    assert failed["steps"][0]["code"] == "UNO_MISSION_NO_EVIDENCE"
    assert not calls
    edit = {"step": 1, "instruction": " 青山项目 "}
    result = await _act(api, failed, "amend", **edit)
    assert result.status_code == 200, result.text
    saved = result.json()
    assert saved["status"] == "failed" and not calls
    assert saved["version"] == failed["version"] + 1
    assert saved["autonomy"]["amendments"] == [
        {"slot": 1, "original": "ZZ_UNMATCHED_001", "instruction": "青山项目"},
    ]
    assert saved["steps"][0] == {
        **failed["steps"][0],
        "instruction": "青山项目",
    }
    assert saved["steps"][1:] == failed["steps"][1:]
    assert (await _act(api, failed, "amend", **edit)).json() == saved
    assert (
        await _act(api, failed, "amend", step=2, instruction="另写")
    ).status_code == 409
    assert (await api.post("missions", json=plan)).json() == saved
    assert not calls
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        base = db.execute("SELECT payload FROM missions").fetchone()[0]
        assert (
            json.loads(base)["plan"]["steps"][0]["instruction"]
            == "ZZ_UNMATCHED_001"
        )
    assert (await _act(api, saved, "retry", step=1)).status_code == 200
    done = await _read(api, plan)
    assert done["status"] == "completed" and len(calls) == 2
    assert [s["attempt"] for s in done["steps"]] == [2, 1, 1]
    assert "甲线" in str(calls[0])
    assert (
        done["steps"][0]["items"] and done["steps"][0]["instruction"] == "青山项目"
    )
    assert (await api.post("missions", json=plan)).json() == done


async def test_adaptive_amendment_refuses_completed_and_generated_steps(
    console,
    monkeypatch,
):
    api = console.api
    plan = await _plan(console, _step("先写"), _step("再整理", [1]))
    calls = _script(
        monkeypatch,
        "原文",
        ReviewError(504, "UNO_MISSION_MODEL_TIMEOUT"),
        "已整理",
        _decision("finish", "已覆盖"),
    )
    job = await _start(api, plan)
    for slot in (1, 3, 20):
        r = await _act(api, job, "amend", step=slot, instruction="修改")
        assert r.status_code == 409
    for invalid in ("", "  ", "太" * 801, None):
        r = await _act(api, job, "amend", step=2, instruction=invalid)
        assert r.status_code == 422
    assert (await _read(api, plan)) == job
    saved = (await _act(api, job, "amend", step=2, instruction="仅整理甲线")).json()
    assert saved["steps"][0] == job["steps"][0]
    assert saved["steps"][1]["depends_on"] == [1] and len(calls) == 2
    await _act(api, saved, "retry", step=2)
    done = await _read(api, plan)
    assert done["status"] == "completed" and len(calls) == 4
    assert done["steps"][0] == job["steps"][0]
    assert calls[2][1]["instruction"] == "仅整理甲线"
    assert calls[2][1]["inputs"][0]["draft"] == "原文"


@pytest.mark.parametrize(
    ("draft", "blank"),
    [
        ("## 进度\n甲组已登记\n\n## 下一步\n", "下一步"),
        ("**进度**：\n**下一步**：乙组复测。", "进度"),
        ("下一步：乙组复测。\n进度：   \n---", "进度"),
    ],
)
async def test_empty_headings_need_content_before_adaptive_review(
    console,
    monkeypatch,
    draft,
    blank,
):
    plan = await _plan(console, rounds=1)
    plan["goal"] = "整理登记记录，按进度和下一步两个小标题列出内容"
    plan["required_phrases"] = ["进度", "下一步"]
    calls = _script(
        monkeypatch,
        draft,
        "## 进度\n甲组已登记。\n\n## 下一步\n乙组复测。",
        _decision("finish", "两段均有内容"),
    )
    job = await _start(console.api, plan)
    assert job["status"] == "completed" and len(calls) == 3
    first, second = job["autonomy"]["checkpoints"]
    assert first["local"] and first["decision"] == "revise"
    assert second["decision"] == "finish" and not second["local"]
    assert job["steps"][1]["output"].splitlines()[-1] == blank
    assert calls[1][1]["delivery_step"] == 1
