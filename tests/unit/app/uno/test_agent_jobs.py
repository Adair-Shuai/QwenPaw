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
from plugins.bundle.uno.core.reading_gap import annotate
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


def test_gap_is_exact_and_requires_an_unambiguous_requested_comparison():
    left = "孔隙度为 18.3%。"
    right = "孔隙度为 21.5％。"
    draft = left + right
    sources = [{"draft": left}, {"draft": right}]
    checked = annotate(draft, sources, "比较两组数据", False)
    assert "相差 3.2 个百分点" in checked and "无法判断变化趋势" in checked
    assert annotate(checked, sources, "比较两组数据", False) == checked
    for goal in [
        "只列数据差异，不计算",
        "整理",
        "照抄对照表",
        "compare without math",
    ]:
        assert annotate(draft, sources, goal, False) == draft
    assert annotate(left, sources, "标出分歧", False) == left
    for ambiguous in (
        "孔隙度为约 18.3%。",
        "孔隙度为 18.1–18.3%。",
        "孔隙度为 18.3% 至 19%。",
        "孔隙度为 18.3‰。",
        "有效孔隙度为 18.3%。",
        "饱和度为 18.3%。",
        "18.3%。",
        "孔隙度为 18.3% ± 0.2。",
    ):
        items = [{"draft": ambiguous}, {"draft": right}]
        assert annotate(draft, items, "标出分歧", False) == draft
    for items in (sources[:1], sources * 2, [sources[0], sources[0]]):
        assert annotate(draft, items, "标出分歧", False) == draft
    sources[0]["abridged"] = True
    assert annotate(draft, sources, "标出分歧", False) == draft
    english = [{"draft": f"Porosity is {n}%."} for n in ("12", "9.5")]
    body = " ".join(p["draft"] for p in english)
    result = annotate(body, english, "Compare the measurements", True)
    assert "2.5 percentage points" in result
    unrelated = [
        {"draft": "Release rate is 12%."},
        {"draft": "Recovery rate is 9.5%."},
    ]
    text = " ".join(p["draft"] for p in unrelated)
    assert annotate(text, unrelated, "Compare these", True) == text


async def test_comparison_editor_retries_only_schema_and_omits_file_handoff():
    from plugins.bundle.uno.core import comparison_brief
    from plugins.bundle.uno.core.mission_models import StepResult

    packets = [
        {"step": 2, "draft": "甲 记录一"},
        {"step": 4, "draft": "乙 记录二"},
        {"step": 6, "draft": "旧稿 不能作为来源"},
    ]
    dependencies = [
        StepResult(output=p["draft"].replace(" ", "\n")) for p in packets
    ]
    rows = comparison_brief.fact_rows(packets, dependencies, (2, 4), "对比")
    assert rows == [["甲", "记录一"], ["乙", "记录二"]]
    assert not comparison_brief.fact_rows(
        packets,
        dependencies[:1],
        (2, 4),
        "对比",
    )
    assert not comparison_brief.fact_rows(
        packets,
        dependencies,
        (2, 5),
        "对比",
    )
    for request in (
        "对比，不要用表格",
        "对比，按模板",
        "compare in plain text",
    ):
        assert not comparison_brief.fact_rows(
            packets,
            dependencies,
            (2, 4),
            request,
        )
    packets[0]["abridged"] = True
    assert not comparison_brief.fact_rows(
        packets,
        dependencies,
        (2, 4),
        "对比",
    )
    prompts = []
    expected = {"inputs": packets}

    async def infer(prompt, payload, verify, profile):
        assert payload == expected
        assert verify is None and profile is None
        prompts.append(prompt)
        if len(prompts) == 1:
            return '{"broken":"invalid-private"}'
        return json.dumps(
            {
                "title": "复核简报",
                "conclusion": "暂不下结论。",
                "checks": [["样品批号", "两者是否来自同一批？"]],
                "actions": [
                    ["确认批号", "原始清单"],
                    ["将简报另存为 Word 文档", "提交文件"],
                    ["重复排版", "生成简报"],
                ],
            },
        )

    text = await comparison_brief.write(
        infer,
        "compare",
        expected,
        None,
        None,
        rows,
        False,
    )
    assert "暂不下结论。" in text and "原始清单" in text
    assert "另存为" not in text and "提交文件" not in text
    assert "重复排版" not in text
    assert len(prompts) == 2 and "invalid-private" not in prompts[1]


async def test_rejoining_one_source_never_restores_the_omitted_middle():
    from plugins.bundle.uno.core.agent_delivery import extract

    packet = {
        "records": [
            {"expert": "甲", "title": "温度", "excerpt": "温度待核。其他信息。复核批号。"},
            {"expert": "甲", "title": "记录", "excerpt": "复核批号。"},
        ],
    }

    async def infer(_prompt, payload, verify, profile):
        assert payload["evidence"] == packet["records"]
        assert verify is None and profile is None
        return json.dumps(
            {
                "points": [
                    {"source": i, "quote": text, "text": text}
                    for i, text in ((2, "复核批号。"), (1, "复核批号。"), (1, "温度待核。"))
                ],
            },
        )

    result = await extract(infer, None, "对比", packet, "zh", None)
    assert result.output == "甲\n温度待核。 … 复核批号。\n复核批号。"


def test_word_title_override_requires_a_fresh_verified_file(monkeypatch):
    from docx import Document
    from docx.shared import Pt

    from plugins.bundle.uno.core import word_delivery

    job = SimpleNamespace(
        goal="整理一页简报",
        id="d" * 32,
        language="zh",
        version=3,
        scope_revision="e" * 64,
    )
    writer = word_delivery.render_docx
    calls = []

    def broken_title(target, blocks, compact):
        calls.append(compact)
        data = writer(target, blocks, compact)
        if len(calls) == 1:
            altered = Document(BytesIO(data))
            altered.paragraphs[0].runs[0].font.size = Pt(7)
            output = BytesIO()
            altered.save(output)
            return output.getvalue()
        return data

    monkeypatch.setattr(word_delivery, "render_docx", broken_title)
    result = word_delivery.build_word(
        job,
        [("title", "项目简报"), ("text", "结果待确认。")],
    )
    assert result.check.rebuilt and calls == [True, True]
    first = Document(BytesIO(result.data)).paragraphs[0]
    assert first.text == "项目简报" and first.style.font.size == Pt(19)
    assert first.runs[0].font.size is None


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
