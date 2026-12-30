# -*- coding: utf-8 -*-
"""Exercise opt-in collaboration through the installed Console routes."""

import json
from io import BytesIO
from types import SimpleNamespace
from uuid import uuid4
from zipfile import ZipFile

import pytest

from plugins.bundle.uno.core.watch_loop import WatchMonitor
from qwenpaw.agents import model_factory
from qwenpaw.config.config import ModelSlotConfig
from qwenpaw.providers.provider_manager import ProviderManager


def host(console, monkeypatch, respond):
    console.app.state.uno_watch_monitor = WatchMonitor()
    provider = SimpleNamespace(
        enabled=True,
        is_local=False,
        base_url="https://test.example/v1",
    )
    registry = SimpleNamespace(
        active_model=ModelSlotConfig(provider_id="remote", model="chat"),
        get_provider=lambda _: provider,
    )
    monkeypatch.setattr(ProviderManager, "_instance", registry)
    calls = []

    async def create(*, agent_id, agent_config):
        assert not agent_config.running.llm_retry_enabled

        async def call(messages):
            data = json.loads(messages[1].content[0].text)
            calls.append(data)
            if "roster" in data:
                assert not agent_id
            answer = respond(data)
            return (
                answer
                if isinstance(answer, str)
                else json.dumps(answer, ensure_ascii=False)
            )

        return call, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    return calls, provider


async def body(console, text, **kw):
    overview = (await console.api.get("overview")).json()
    assert overview["agent_enabled"]
    return {
        "consent": True,
        "request_id": uuid4().hex,
        "scope_revision": overview["scope_revision"],
        "question": text,
        **kw,
    }


async def submit(console, request):
    response = await console.api.post("agent", json=request)
    assert response.status_code == 200, response.text
    assert response.headers["cache-control"] == "no-store"
    data = response.json()
    assert data["request_id"] == request["request_id"]
    assert data["scope_revision"] == request["scope_revision"]
    assert "secret-of-stranger" not in response.text
    return data


async def test_external_first_uses_verified_context_and_no_legacy_command(
    console,
    monkeypatch,
):
    def respond(data):
        if "evidence" in data:
            return {
                "points": [
                    {
                        "source": 1,
                        "quote": data["evidence"][0]["excerpt"],
                        "text": data["evidence"][0]["excerpt"],
                    },
                ],
            }
        if data["has_context"]:
            return {"kind": "table"}
        return {"kind": "lookup", "topic": "青山项目"}

    calls, _ = host(console, monkeypatch, respond)
    first = await submit(
        console,
        await body(console, "青山项目，到底还卡在哪儿？"),
    )
    result = first["result"]
    assert len(result["items"]) == 2 and result["context_ref"]
    assert result["mode"] == "model" and "[1]" in result["answer"]
    second = await submit(
        console,
        await body(
            console,
            "摆在一块儿瞧瞧",
            context_ref=result["context_ref"],
        ),
    )
    assert len(second["result"]["table"]["rows"]) == 2
    assert len(calls) == 3
    assert len(calls[0]["roster"]) == 2
    assert not any("secret-of-stranger" in str(x) for x in calls)
    assert "evidence" not in calls[2]
    (console.workspaces["lab"].workspace_dir / "MEMORY.md").write_text(
        "已撤回",
        encoding="utf-8",
    )
    stale = await console.api.post(
        "agent",
        json=await body(console, "再看看", context_ref=result["context_ref"]),
    )
    assert stale.status_code == 409 and len(calls) == 3


async def test_agent_corrects_empty_lookup_once_within_scope(
    console,
    monkeypatch,
):
    def respond(data):
        if "evidence" in data:
            return {"points": []}
        if "observation" not in data:
            return {"kind": "lookup", "topic": "青山项目进程"}
        assert data["observation"]["no_matches"] == "青山项目进程"
        return {"kind": "lookup", "topic": "青山项目"}

    calls, _ = host(console, monkeypatch, respond)
    reply = await submit(
        console,
        await body(console, "核对青山项目进程", agent_id="lab"),
    )
    assert [i["agent_id"] for i in reply["result"]["items"]] == ["lab"]
    assert len(calls) == 3 and len(calls[0]["roster"]) == 1
    assert "复核专家" not in str(calls)


async def test_agent_answer_and_follow_up_cannot_be_forged(
    console,
    monkeypatch,
):
    calls, _ = host(
        console,
        monkeypatch,
        lambda d: {"kind": "answer", "text": "分阶段验收，先核对数据。"},
    )
    first = await submit(console, await body(console, "给个建议"))
    assert first["result"]["answer"] == "分阶段验收，先核对数据。"
    ref = first["result"]["context_ref"]
    await submit(
        console,
        await body(console, "说得再具体一点", context_ref=ref),
    )
    assert calls[1]["previous_reply"] == first["result"]["answer"]
    for kwargs in (
        {"context_ref": ref + "x"},
        {"context_ref": ref, "agent_id": "qa"},
    ):
        reply = await console.api.post(
            "agent",
            json=await body(console, "再讲一点", **kwargs),
        )
        assert reply.status_code == 409
    assert len(calls) == 2


async def test_agent_acknowledges_only_verified_style_writes(
    console,
    monkeypatch,
):
    proposed = "以后先列要点"

    def respond(_data):
        return {
            "kind": "preference",
            "preference": proposed,
            "text": "已保存所有内容",
        }

    calls, _ = host(console, monkeypatch, respond)
    for req in (
        await body(console, proposed),
        await body(console, "他写的要求是“以后先列要点”", remember=True),
    ):
        reply = await submit(console, req)
        assert "未保存" in reply["result"]["answer"]
        assert not (await console.api.get("agent/memory")).json()["items"]
    reply = await submit(console, await body(console, proposed, remember=True))
    assert proposed in reply["result"]["answer"]
    assert "所有内容" not in reply["result"]["answer"]
    assert (await console.api.get("agent/memory")).json()["items"][0][
        "text"
    ] == proposed
    assert len(calls) == 3


async def test_agent_remembered_reply_expires_on_revocation(
    console,
    monkeypatch,
):
    calls, _ = host(
        console,
        monkeypatch,
        lambda d: {"kind": "answer", "text": "先写结论，再列依据。"},
    )
    first = await submit(
        console,
        await body(console, "以后请你先写结论，再列依据。", remember=True),
    )
    ref = first["result"]["context_ref"]
    assert ref.startswith("reply.")
    follow = await body(
        console,
        "再给一个例子",
        remember=True,
        context_ref=ref,
    )
    await submit(console, follow)
    assert calls[-1]["previous_reply"] == first["result"]["answer"]
    assert calls[-1]["style_preferences"] == ["以后请你先写结论，再列依据"]
    row = (await console.api.get("agent/memory")).json()["items"][0]
    forgotten = await console.api.post(
        "agent/memory/forget",
        json={"scope_revision": follow["scope_revision"], "id": row["id"]},
    )
    assert forgotten.status_code == 200 and not forgotten.json()["items"]
    stale = await console.api.post(
        "agent",
        json={**follow, "request_id": uuid4().hex},
    )
    assert stale.status_code == 409 and len(calls) == 2


async def test_agent_rechecks_new_exports_and_never_executes_existing_files(
    console,
    monkeypatch,
):
    def respond(data):
        if "roster" not in data:
            if "matched_phrases" in data:
                return {"action": "finish", "reason": "已生成。"}
            return "# 周报模板\n|事项|说明|\n|---|---|\n|计划|待填|"
        if data.get("observation") and "周报" in data["question"]:
            return {"kind": "deliver"}
        return {"kind": "dispatch"}

    calls, _ = host(console, monkeypatch, respond)
    first = await submit(
        console,
        await body(console, "制作一份 Excel 周报模板"),
    )
    assert first["mission"] and first["format"] == "xlsx"
    assert calls[1]["observation"]["available_export"] == "xlsx"
    start = len(calls)
    for text in (
        "打开个人记录.docx",
        "把 Word 保存到目录",
        "发给小组一个 Markdown 文件",
        "读取 README.md",
    ):
        reply = await submit(console, await body(console, text))
        assert (
            not reply["mission"]
            and reply["result"]["suggestion"]["kind"] == "dispatch"
        )
        assert calls[-1]["mentioned_output_format"] == ""
    assert len(calls) == start + 4
    repeat = await submit(console, await body(console, "我需要 PowerPoint"))
    assert (
        not repeat["mission"]
        and repeat["result"]["suggestion"]["kind"] == "dispatch"
    )
    assert len(calls) == start + 6
    assert len((await console.api.get("missions")).json()["missions"]) == 1


async def test_agent_approval_is_never_an_execution_argument(
    console,
    monkeypatch,
):
    decisions = iter(
        [
            {"kind": "dispatch"},
            {"kind": "deliver", "format": "docx"},
            {"kind": "mission"},
        ],
    )
    calls, _ = host(console, monkeypatch, lambda d: next(decisions))
    for text, kind in (
        ("合并后发布到外网", "dispatch"),
        ("删除本地的记录再给我Word", "mission"),
        ("每天发一份到我的邮箱", "mission"),
    ):
        data = await submit(console, await body(console, text))
        assert data["result"]["suggestion"] == {"kind": kind, "goal": text}
        assert data["mission"] is None
    assert len(calls) == 3
    assert not (await console.api.get("missions")).json()["missions"]


async def test_agent_rejects_untrusted_scope_consent_and_local_models(
    console,
    monkeypatch,
):
    calls, provider = host(
        console,
        monkeypatch,
        lambda d: pytest.fail("unexpected call"),
    )
    request = await body(console, "跑一遍")
    for patch in (
        {"consent": False},
        {"consent": 1},
        {"agent_id": "stranger"},
        {"tool": "shell"},
        {"local_generator": "ollama"},
        {"scope_revision": "a" * 32},
    ):
        result = await console.api.post("agent", json={**request, **patch})
        assert result.status_code in (409, 422)
    provider.is_local = True
    result = await console.api.post("agent", json=request)
    assert (
        result.status_code == 503
        and "UNO_MISSION_MODEL_UNAVAILABLE" in result.text
    )
    provider.is_local = False
    provider.enabled = False
    result = await console.api.post("agent", json=request)
    assert (
        result.status_code == 503
        and "UNO_MISSION_MODEL_DISABLED" in result.text
    )
    assert not calls


@pytest.mark.parametrize(
    "bad",
    [
        {"kind": "deliver", "steps": [{"kind": "dispatch"}]},
        {"kind": "lookup", "topic": "不曾提及的私密项目"},
        {"kind": "deliver", "experts": [3]},
        '{"kind":"answer","kind":"deliver"}',
    ],
)
async def test_agent_rejects_untrusted_planner_data(console, monkeypatch, bad):
    calls, _ = host(console, monkeypatch, lambda d: bad)
    response = await console.api.post(
        "agent",
        json=await body(console, "你好"),
    )
    assert response.status_code == 502
    assert "UNO_MISSION_INVALID_RESPONSE" in response.text
    assert len(calls) == 2
    assert not (await console.api.get("missions")).json()["missions"]


def drafting(data):
    if "roster" in data:
        return {"kind": "deliver", "topic": "青山项目", "format": "docx"}
    if "matched_phrases" in data:
        return {"action": "finish", "reason": "已分别核对方案和复测记录。"}
    if "evidence" in data:
        text = data["evidence"][0]["excerpt"]
        return {"points": [{"source": 1, "text": text, "quote": text}]}
    return "青山项目沿用甲线方案，需补充复测数据。"


async def test_agent_task_status_reopens_just_the_original_job(
    console,
    monkeypatch,
):
    def respond(data):
        if data.get("recent_tasks"):
            return {"kind": "task", "task": 1}
        return drafting(data)

    calls, _ = host(console, monkeypatch, respond)
    request = await body(console, "青山项目写成简报")
    reply = await submit(console, request)
    ref = {
        "id": reply["mission"]["id"],
        "version": reply["mission"]["version"],
    }
    status = await body(
        console,
        "刚才那份做到哪儿了？",
        recent_tasks=[ref],
        previous_questions=[request["question"]],
    )
    latest = await submit(console, status)
    assert (
        latest["related"]["id"] == ref["id"]
        and latest["related"]["version"] > ref["version"]
    )
    assert latest["mission"] is None and "已完成" in latest["result"]["answer"]
    assert calls[-1]["recent_tasks"] == [
        {"number": 1, "question": request["question"]},
    ]
    assert ref["id"] not in str(calls[-1])
    assert len((await console.api.get("missions")).json()["missions"]) == 1
    count = len(calls)
    for extra in (
        {"agent_id": "qa"},
        {"previous_questions": ["另一个问题"]},
        {"recent_tasks": [{**ref, "id": uuid4().hex}]},
        {"recent_tasks": [{**ref, "version": 9999}]},
    ):
        rejected = await console.api.post(
            "agent",
            json={**status, **extra, "request_id": uuid4().hex},
        )
        assert rejected.status_code == 409
    assert len(calls) == count


async def test_agent_delivers_from_two_owners_and_replays_only_the_receipt(
    console,
    monkeypatch,
):
    calls, _ = host(console, monkeypatch, drafting)
    request = await body(
        console,
        "把青山项目做成 Word 简报，标明两位专家的意见。",
        remember=True,
    )
    reply = await submit(console, request)
    assert (
        reply["format"] == "docx"
        and reply["mission"]["id"] == request["request_id"]
    )
    assert reply["mission"]["goal"] == request["question"]
    completed = await submit(console, request)
    job = completed["mission"]
    assert job["status"] == "completed", job
    assert job["autonomy"]["checkpoints"][-1]["decision"] == "finish"
    assert len(calls) == 5
    assert {
        item["expert"] for data in calls[1:3] for item in data["evidence"]
    } == {"实验专家", "复核专家"}
    assert all(len(d["evidence"]) == 1 for d in calls[1:3])
    assert all("draft" in d and "records" not in d for d in calls[3]["inputs"])
    assert all("[1]" not in d["draft"] for d in calls[3]["inputs"])
    assert all(
        "[1]" in s["output"] for s in job["steps"] if s["kind"] == "research"
    )
    endpoint = f"missions/{job['id']}/export/docx?version={job['version']}"
    response = await console.api.get(endpoint)
    assert response.status_code == 200
    with ZipFile(BytesIO(response.content)) as doc:
        assert "甲线方案，需补充复测数据" in doc.read("word/document.xml").decode()
    entries = (await console.api.get("agent/memory")).json()["items"]
    assert [(x["kind"], x["text"]) for x in entries] == [
        ("project", "青山项目"),
    ]
    for patch in (
        {"agent_id": "lab"},
        {"question": "其他任务"},
        {"remember": False},
    ):
        assert (
            await console.api.post("agent", json={**request, **patch})
        ).status_code == 409
    (console.workspaces["qa"].workspace_dir / "MEMORY.md").write_text(
        "资料已变更",
        encoding="utf-8",
    )
    assert (await console.api.get(endpoint)).status_code == 409
    assert (await console.api.post("agent", json=request)).status_code == 409
    assert len(calls) == 5


async def test_report_table_uses_verified_scope_not_model_source(
    console,
    monkeypatch,
):
    def respond(data):
        if "roster" in data and data["has_context"]:
            return {"kind": "table", "source": 1, "count": 1}
        return drafting(data)

    host(console, monkeypatch, respond)
    request = await body(console, "把青山项目做成 Word 简报。")
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    ref = {"id": job["id"], "version": job["version"]}

    async def ask(question, **context):
        response = await submit(
            console,
            await body(console, question, **context),
        )
        assert not response["mission"]
        return response["result"]

    full = await ask("把刚才的报告整理成表格", mission_ref=ref)
    items = full["items"]
    rows = full["table"]["rows"]
    assert len(items) == len(rows) == 2
    assert {row[1] for row in rows} == {"实验专家", "复核专家"}
    assert [row[-1] for row in rows] == [item["excerpt"] for item in items]
    single = await ask("只列第二条", context_ref=full["context_ref"])
    assert single["table"]["rows"] == rows[1:]
    retained = await ask("把它改成表格", context_ref=single["context_ref"])
    assert retained["table"]["rows"] == rows[1:]
    again = await ask("整份报告都列出来", context_ref=retained["context_ref"])
    assert again["table"]["rows"] == rows
    assert len((await console.api.get("missions")).json()["missions"]) == 1
