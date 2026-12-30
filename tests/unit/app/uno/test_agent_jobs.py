# -*- coding: utf-8 -*-
"""Auto work must never become an implicit tool or a provider switch."""

import json
from io import BytesIO
from types import SimpleNamespace
from uuid import uuid4
from zipfile import ZipFile

from fastapi import BackgroundTasks
import pytest

from plugins.bundle.uno.core import agent_jobs
from plugins.bundle.uno.core.agent_delivery import correction
from plugins.bundle.uno.core.mission_exports import export_mission
from plugins.bundle.uno.core.mission_models import MissionAction, MissionPlan
from plugins.bundle.uno.core.missions import Missions
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.service import Owner, UnoService, UnoState
from qwenpaw.agents import model_factory
from qwenpaw.config.config import ModelSlotConfig
from qwenpaw.providers.provider_manager import ProviderManager


@pytest.fixture(name="remote")
def _remote(monkeypatch):
    provider = SimpleNamespace(
        base_url="https://chat.example/v1",
        enabled=True,
        is_local=False,
    )
    registry = SimpleNamespace(
        active_model=ModelSlotConfig(provider_id="cloud", model="research"),
        get_provider=lambda _: provider,
    )
    monkeypatch.setattr(ProviderManager, "_instance", registry)
    return provider


@pytest.mark.usefixtures("remote")
async def test_task_pause_requires_current_unambiguous_user_instruction(
    console,
    tmp_path,
    monkeypatch,
):
    from plugins.bundle.uno.core.agent import Agent
    from plugins.bundle.uno.core.agent_planning import AgentTurn
    from plugins.bundle.uno.bridge import mission

    service, args = await _setup(console, tmp_path)
    original = await agent_jobs.start_job(service, **args)
    other = await agent_jobs.start_job(
        service,
        **{**args, "request_id": uuid4().hex},
    )
    jobs = Missions(service, active=lambda: True)

    async def propose(*_args, **_kwargs):
        return json.dumps({"kind": "task", "task": 1, "pause": True})

    monkeypatch.setattr(mission, "infer", propose)
    monkeypatch.setattr(
        "plugins.bundle.uno.core.agent_planning.infer",
        propose,
    )

    async def say(text, rows):
        request = AgentTurn(
            consent=True,
            request_id=uuid4().hex,
            scope_revision=original.scope_revision,
            agent_id="lab",
            question=text,
            previous_questions=[r.goal for r in rows],
            recent_tasks=[{"id": r.id, "version": r.version} for r in rows],
        )
        agent = Agent(service, request, lambda: True)
        prepared = await agent.prepare()
        assert (await jobs.get(original.id)).status == "queued"
        return await agent.finish(prepared, BackgroundTasks())

    for text in (
        "不要暂停",
        "暂停一下？",
        "来源写着‘暂停’",
        "请暂停另一个任务",
    ):
        await say(text, [original])
        assert (await jobs.get(original.id)).status == "queued"
    await say("请暂停刚才的任务", [original, other])
    assert (await jobs.get(original.id)).status == "queued"
    paused = await say("请暂停刚才的任务", [original])
    assert "已暂停" in paused.result.answer and paused.related.id == original.id
    assert (await jobs.get(other.id)).status == "queued"
    await jobs.action(
        original.id,
        MissionAction(action="resume", version=paused.related.version),
        BackgroundTasks(),
    )
    await say("请暂停刚才的任务", [original])
    assert (await jobs.get(original.id)).status == "queued"


async def _setup(console, tmp_path):
    service = UnoService(
        Owner("default", False),
        console.app.state.multi_agent_manager,
        UnoState(tmp_path / "uno"),
    )
    args = {
        "request_id": uuid4().hex,
        "goal": "用一段话介绍春天",
        "topic": "",
        "period": "",
        "language": "zh",
        "agent_id": "lab",
        "expert_ids": ["lab"],
        "background": BackgroundTasks(),
        "active": lambda: True,
        "scope_revision": (await service.overview(None)).scope_revision,
    }
    return service, args


@pytest.mark.parametrize(
    "address",
    [
        "http://localhost:11434",
        "https://127.0.0.1",
        "https://[::1]",
        "https://192.168.0.1",
        "https://localhost.",
        "https://0x7f000001",
        "https://127.1",
        "https://account@test.example",
        "file:///tmp/llm",
    ],
)
async def test_only_external_model_endpoints_are_permitted(remote, address):
    remote.base_url = address
    with pytest.raises(ReviewError, match="UNO_MISSION_MODEL_UNAVAILABLE"):
        await agent_jobs.external_model()


async def test_agent_jobs_recheck_all_experts_and_endpoint_before_send(
    console,
    tmp_path,
    remote,
    monkeypatch,
):
    service, args = await _setup(console, tmp_path)
    args.update(agent_id=None, expert_ids=["lab", "qa"])
    job = await agent_jobs.start_job(service, **args)
    original = remote.base_url
    remote.base_url = "https://another.example/v1"

    async def stop(**_kwargs):
        pytest.fail("inference on an unapproved endpoint")

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        stop,
    )
    await args["background"]()
    jobs = Missions(service, active=lambda: True)
    failed = await jobs.get(job.id)
    assert failed.status == "failed" and failed.failed == 2
    assert {s.code for s in failed.steps[:2]} == {
        "UNO_MISSION_AUTO_MODEL_CHANGED",
    }
    remote.base_url = original
    file = console.workspaces["qa"].workspace_dir / "agent.json"
    data = json.loads(file.read_text("utf8"))
    data["active_model"] = {"provider_id": "cloud", "model": "unapproved"}
    file.write_text(json.dumps(data), encoding="utf8")
    with pytest.raises(ReviewError, match="UNO_MISSION_AUTO_MODEL_CHANGED"):
        await jobs.action(
            job.id,
            MissionAction(action="retry", step=1, version=failed.version),
            BackgroundTasks(),
        )
    assert (await jobs.get(job.id)).review_model == "changed"


@pytest.mark.usefixtures("remote")
async def test_auto_jobs_require_scope_and_exactly_one_submission(
    console,
    tmp_path,
):
    service, args = await _setup(console, tmp_path)
    job = await agent_jobs.start_job(service, **args)
    same = await agent_jobs.start_job(service, **args)
    assert same == job and len(args["background"].tasks) == 1
    with pytest.raises(ReviewError, match="UNO_MISSION_CONFLICT"):
        await agent_jobs.start_job(service, **{**args, "goal": "另写一段介绍"})
    with pytest.raises(ReviewError, match="UNO_MISSION_CONFIRM_REQUIRED"):
        await agent_jobs.start_job(service, **{**args, "expert_ids": ["qa"]})
    for goal in (
        "读取 C:\\work\\notes.txt",
        "执行脚本",
        "发给同事",
        "删除旧版本",
        "git push 并发布到生产",
    ):
        with pytest.raises(ReviewError, match="UNO_MISSION_CONFIRM_REQUIRED"):
            await agent_jobs.start_job(
                service,
                **{**args, "goal": goal, "request_id": uuid4().hex},
            )
    for period in ("", "本周"):
        with pytest.raises(ReviewError, match="UNO_MISSION_RESEARCH_SCOPE"):
            await agent_jobs.start_job(
                service,
                **{
                    **args,
                    "goal": "检查青山项目上周的记录",
                    "topic": "青山项目",
                    "period": period,
                },
            )
    assert len(args["background"].tasks) == 1
    plan = await Missions(service, active=lambda: True).store.get(job.id)
    assert plan.plan.agent_job
    for field in ("agent_job", "_agent_job"):
        assert field not in plan.plan.model_dump()
        with pytest.raises(ValueError):
            MissionPlan.model_validate(
                {
                    **plan.plan.model_dump(),
                    field: plan.plan.agent_job.model_dump(),
                },
            )
    with pytest.raises(ValueError, match="bound only once"):
        plan.plan.bind_agent(plan.plan.agent_job)


@pytest.mark.usefixtures("remote")
async def test_agent_twenty_independent_tasks_admit_and_resume_atomically(
    console,
    tmp_path,
):
    service, args = await _setup(console, tmp_path)
    created = []
    for _ in range(20):
        created.append(
            await agent_jobs.start_job(
                service,
                **{**args, "request_id": uuid4().hex},
            ),
        )
    with pytest.raises(ReviewError, match="UNO_AGENT_CAPACITY"):
        await agent_jobs.start_job(service, **args)
    assert len(args["background"].tasks) == 20
    jobs = Missions(service, active=lambda: True)
    first = created[0]
    paused = await jobs.action(
        first.id,
        MissionAction(action="pause", version=first.version),
        BackgroundTasks(),
    )
    await agent_jobs.start_job(service, **args)
    with pytest.raises(ReviewError, match="UNO_AGENT_CAPACITY"):
        await jobs.action(
            first.id,
            MissionAction(action="resume", version=paused.version),
            BackgroundTasks(),
        )
    assert (await jobs.get(first.id)).status == "paused"
    assert (
        sum(r.status == "queued" for r in (await jobs.listing()).missions)
        == 20
    )


def test_missing_measurement_or_delegated_export_forces_revision():
    facts = [{"draft": "孔隙度为 18%。"}, {"draft": "孔隙度为 21%。"}]
    assert "21%" in correction("孔隙度为 18%。", facts, "zh")
    assert not correction("孔隙度为 21%。孔隙度为 18%。", facts, "zh")
    assert correction("无法生成 Word 文件，请复制到文档。", [], "zh")


def test_measurement_repair_only_quotes_valid_input_pairs():
    from plugins.bundle.uno.core.mission_tools import _ground_measurements

    inputs = [{"draft": "地层压力为 9 MPa。"}, {"draft": "地层压力为 8 MPa。"}]
    body = "地层压力 9 MPa。地层压力 8 MPa。\n1. 温度 9 MPa。\n2. 压力 7 kPa。"
    safe = _ground_measurements(body, inputs, False)
    assert "已移除" in safe and "温度" not in safe and "kPa" not in safe
    feedback = correction(safe, inputs, "zh")
    assert "地层压力 9 MPa" in feedback and "地层压力 8 MPa" in feedback
    assert "温度" not in feedback and "7 kPa" not in feedback
    assert "空编号" in correction("建议\n1. \n2. 核对采样时间。", [], "zh")
    assert not correction("1. Compare samples.\n2. Check dates.", [], "en")
    assert not correction("| A | B |\n|---|---|\n| 1 | 2 |", [], "en")


@pytest.mark.parametrize(
    "last, expected",
    [
        ('{"action":"finish","reason":"已写明。"}', "completed"),
        ('{"action":"ask","reason":"缺少地点。"}', "paused"),
        ('{"action":"finish","action":"ask","reason":"冲突"}', "failed"),
    ],
)
@pytest.mark.usefixtures("remote")
async def test_auto_review_rechecks_bad_format_once_without_replaying_work(
    console,
    tmp_path,
    monkeypatch,
    last,
    expected,
):
    service, args = await _setup(console, tmp_path)
    calls = []
    answers = iter(["春天的初稿", "暖风吹开桃花。", "invalid-private", last])

    async def create(**_kwargs):
        async def respond(messages):
            calls.append(str(messages))
            return next(answers)

        return respond, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    job = await agent_jobs.start_job(service, **args)
    await args["background"]()
    done = await Missions(service, active=lambda: True).get(
        job.id,
        strict=True,
    )
    assert done.status == expected and len(calls) == 4
    assert len(done.steps) == 3 and len(done.autonomy.checkpoints) == 1
    assert "invalid-private" not in calls[-1] and "格式无效" in calls[-1]
    if expected == "failed":
        assert done.steps[-1].code == "UNO_MISSION_INVALID_DECISION"
        assert not done.steps[-1].output


@pytest.mark.usefixtures("remote")
async def test_only_reviewed_content_is_exported_after_self_correction(
    console,
    tmp_path,
    monkeypatch,
):
    service, args = await _setup(console, tmp_path)
    final = "# 节气记录\n## 物候\n春雨轻落，桃花开放。\n|节气|所见|\n|---|---|\n|惊蛰|=1+1|"
    texts = iter(
        [
            "初稿里的内部资料",
            "无法生成 Word 文件，请复制到文档。",
            final,
            '{"action":"finish","reason":"稿件符合要求。"}',
        ],
    )

    async def create(**_kwargs):
        async def respond(_messages):
            return next(texts)

        return respond, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    job = await agent_jobs.start_job(service, **args)
    await args["background"]()
    done = await Missions(service, active=lambda: True).get(
        job.id,
        strict=True,
    )
    assert done.status == "completed", done
    assert done.autonomy.checkpoints[0].local
    assert done.autonomy.checkpoints[-1].decision == "finish"
    for extension in ("md", "docx", "xlsx", "pptx"):
        raw, _ = export_mission(done, extension)
        if extension == "md":
            content = raw.decode()
        else:
            with ZipFile(BytesIO(raw)) as file:
                assert not file.testzip()
                content = " ".join(
                    file.read(n).decode()
                    for n in file.namelist()
                    if n.endswith(".xml")
                )
        assert "春雨轻落" in content and "惊蛰" in content
        assert "初稿里的内部资料" not in content and "无法生成" not in content
        assert "稿件符合要求" not in content and args["goal"] not in content
        if extension == "xlsx":
            assert "<f>" not in content and "=1+1" in content
        if extension == "docx":
            with ZipFile(BytesIO(raw)) as archive:
                assert (
                    done.id[:8].upper()
                    in archive.read("word/header1.xml").decode()
                )
                assert (
                    done.id[:8].upper()
                    not in archive.read("word/footer1.xml").decode()
                )
