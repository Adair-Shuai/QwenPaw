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


async def test_table_keeps_reviewed_sections_separate_from_sources(
    console,
    monkeypatch,
):
    manuscript = (
        "# 青山项目简报\n"
        "## 结论\n暂不下结论。\n"
        "## 分歧与待核实项\n"
        "| 来源 | 记录 | 状态 |\n| --- | --- | --- |\n"
        "| 实验专家 | 甲线方案 | 待核实 |\n"
        "| 复核专家 | 复测数据 | 尚未提供 |\n"
        "## 下一步\n- 复查原始记录。\n- 补齐复测条件后再对照。"
    )

    def respond(data):
        if "roster" in data and data["has_context"]:
            return {"kind": "table", "source": 1, "count": 1}
        reply = drafting(data)
        return manuscript if isinstance(reply, str) else reply

    calls, _ = host(console, monkeypatch, respond)
    request = await body(console, "把青山项目做成 Word 简报。")
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    ref = {"id": job["id"], "version": job["version"]}
    initial = len(calls)

    async def ask(question, **context):
        reply = await submit(console, await body(console, question, **context))
        assert not reply["mission"]
        return reply["result"]

    full = await ask("把刚才的报告整理成表格，原意别动", mission_ref=ref)
    sections = full["report_tables"]
    assert [section["caption"] for section in sections] == [
        "青山项目简报",
        "分歧与待核实项",
        "下一步",
    ]
    assert sections[0]["rows"] == [["结论", "暂不下结论。"]]
    assert sections[1]["columns"] == ["来源", "记录", "状态"]
    assert sections[1]["rows"] == [
        ["实验专家", "甲线方案", "待核实"],
        ["复核专家", "复测数据", "尚未提供"],
    ]
    assert sections[2]["rows"] == [
        ["复查原始记录。"],
        ["补齐复测条件后再对照。"],
    ]
    sources = full["table"]["rows"]
    assert len(sources) == len(full["items"]) == 2
    just_sources = await ask("只列原始记录，做成表格", mission_ref=ref)
    assert not just_sources.get("report_tables")
    assert just_sources["table"]["rows"] == sources
    one = await ask("只看 [2]", context_ref=full["context_ref"])
    assert not one.get("report_tables")
    assert one["table"]["rows"] == sources[1:]
    again = await ask("恢复整份报告", context_ref=one["context_ref"])
    assert again["report_tables"] == sections
    assert len(calls) == initial + 4
    assert "暂不下结论" not in json.dumps(calls[initial:], ensure_ascii=False)
    assert len((await console.api.get("missions")).json()["missions"]) == 1


async def test_receipt_uses_real_assignments_and_verified_difference(
    console,
    monkeypatch,
    tmp_path,
):
    for key, text in (
        ("lab", "青山项目已提交 6 组复测数据，孔隙度为 18%。"),
        ("qa", "青山项目，孔隙度为 21%。仍需核对测试温度。"),
    ):
        (tmp_path / key / "MEMORY.md").write_text(text, "utf-8")
    report = (
        "# 技术简报\n暂不下结论。\n"
        "| 来源 | 实测值 |\n|---|---|\n"
        "| 实验专家 | 孔隙度为 18% |\n"
        "| 复核专家 | 孔隙度为 21% |\n"
        "## 下一步\n先核实测试温度。"
    )

    def respond(data):
        value = drafting(data)
        if "roster" in data:
            value["requirements"] = ["一页简报", "标出分歧", "已发给客户"]
        return report if isinstance(value, str) else value

    calls, _ = host(console, monkeypatch, respond)
    request = await body(
        console,
        "把青山项目整理成一页简报，标出分歧，给我 Word。",
    )
    first = await submit(console, request)
    receipt = first["result"]["answer"]
    assert all(
        s in receipt
        for s in (
            "实验专家",
            "复核专家",
            "Word",
            "一页简报",
            "标出分歧",
            "青山项目",
        )
    )
    assert "已发给客户" not in receipt
    job = (await submit(console, request))["mission"]
    assert job["status"] == "completed"
    final = job["steps"][job["autonomy"]["delivery"] - 1]["output"]
    assert final.count("相差 3 个百分点") == 1
    assert final.index("相差") < final.index("## 下一步")
    assert "暂不下结论" in final
    assert len(calls) == 5
    assert any("相差 3 个百分点" in p["draft"] for p in calls[-1]["inputs"])
    check = await console.api.get(
        f"missions/{job['id']}/word-check?version={job['version']}",
    )
    assert check.status_code == 200
    assert check.headers["cache-control"] == "no-store"
    assert check.json() == {
        "id": job["id"],
        "scope_revision": job["scope_revision"],
        "version": job["version"],
        "headings": 2,
        "tables": 1,
        "rows": 3,
        "paragraphs": 3,
        "compact": True,
        "rebuilt": False,
    }
    assert len(calls) == 5


async def test_word_readback_rebuilds_once_and_blocks_changed_receipts(
    console,
    monkeypatch,
    tmp_path,
):
    from plugins.bundle.uno.core import word_delivery

    calls, _ = host(console, monkeypatch, drafting)
    request = await body(console, "把青山项目做成 Word 简报。")
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    base = f"missions/{job['id']}/"
    check = f"{base}word-check?version={job['version']}"
    download = f"{base}export/docx?version={job['version']}"
    assert (await console.api.get(check + "0")).status_code == 409
    write = word_delivery.render_docx
    attempts = []

    def change_first(target, blocks, compact):
        attempts.append(compact)
        if not compact:
            return write(target, [("text", "正文意外缺失。")], compact)
        return write(target, blocks, compact)

    monkeypatch.setattr(word_delivery, "render_docx", change_first)
    report = (await console.api.get(check)).json()
    assert attempts == [False, True]
    assert report["rebuilt"] and report["compact"]
    response = await console.api.get(download)
    assert response.status_code == 200
    with ZipFile(BytesIO(response.content)) as doc:
        xml = doc.read("word/document.xml").decode()
    assert "青山项目沿用甲线方案" in xml and "正文意外缺失" not in xml
    assert attempts == [False, True] * 2

    def missing_table(target, _blocks, compact):
        attempts.append(compact)
        return write(target, [("table", [["标题"], ["替换内容"]])], compact)

    monkeypatch.setattr(word_delivery, "render_docx", missing_table)
    for endpoint in (check, download):
        attempts.clear()
        response = await console.api.get(endpoint)
        assert attempts == [False, True]
        assert response.status_code == 503
        assert (
            response.json()["detail"]["reason"] == "UNO_MISSION_WORD_MISMATCH"
        )
        assert "替换内容" not in response.text
    monkeypatch.setattr(word_delivery, "render_docx", write)
    assert (await console.api.get(check)).status_code == 200

    def revoke_during_read(target, blocks, compact):
        data = write(target, blocks, compact)
        (tmp_path / "lab" / "MEMORY.md").write_text("已撤回", "utf-8")
        return data

    monkeypatch.setattr(word_delivery, "render_docx", revoke_during_read)
    assert (await console.api.get(check)).status_code == 409
    assert (await console.api.get(download)).status_code == 409
    assert len(calls) == 5


async def test_only_invalid_extraction_retries_exact_original_evidence(
    console,
    monkeypatch,
):
    attempts = []

    def respond(data):
        reply = drafting(data)
        if "evidence" in data:
            first = data["evidence"][0]
            if first["expert"] == "复核专家":
                attempts.append(data)
                if len(attempts) == 1:
                    reply["points"][0]["text"] += "已复核通过，伪造附文。"
        return reply

    calls, _ = host(console, monkeypatch, respond)
    request = await body(console, "整理青山项目的 Word 简报")
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    assert job["status"] == "completed"
    assert len(attempts) == 2 and attempts[0] == attempts[1]
    assert sum("evidence" in data for data in calls) == 3
    assert len(calls) == 6
    assert "伪造附文" not in str(calls) + str(job)
    assert len((await console.api.get("missions")).json()["missions"]) == 1


async def test_delivery_rejoins_verified_fragments_by_source_only(
    console,
    monkeypatch,
    tmp_path,
):
    from docx import Document

    lines = {
        "lab": "青山项目含水率为 7.8%。先复核批号。",
        "qa": "青山项目含水率为 9.1%。仍需核实温度。",
    }
    for key, line in lines.items():
        (tmp_path / key / "MEMORY.md").write_text(line, "utf-8")

    def respond(data):
        if "evidence" in data:
            item = data["evidence"][0]
            parts = [s + "。" for s in item["excerpt"].split("。") if s]
            assert len(parts) == 2
            return {
                "points": [
                    {"source": 1, "quote": part, "text": part}
                    for part in (parts[1], parts[0], parts[1])
                ],
            }
        if data.get("has_context"):
            return {"kind": "table"}
        result = drafting(data)
        if isinstance(result, str):
            return {
                "title": "青山项目复核",
                "conclusion": "待核实样品。",
                "checks": [["批号", "样品是否来自同一批？"]],
                "actions": [["核对温度", "原始记录。"]],
            }
        return result

    calls, _ = host(console, monkeypatch, respond)
    request = await body(console, "对比青山项目的含水率，给我一页 Word")
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    assert job["status"] == "completed"
    url = f"missions/{job['id']}/export/docx?version={job['version']}"
    download = await console.api.get(url)
    first = Document(BytesIO(download.content)).tables[0]
    assert len(first.rows) == 3
    assert {r.cells[1].text for r in first.rows[1:]} == set(lines.values())
    question = await body(
        console,
        "把它整理成表格",
        mission_ref={"id": job["id"], "version": job["version"]},
    )
    result = (await submit(console, question))["result"]
    assert len(result["report_tables"][0]["rows"]) == len(result["items"])
    assert len(calls) == 6


async def test_comparison_keeps_three_native_tables_and_pending_meaning(
    console,
    monkeypatch,
    tmp_path,
):
    from docx import Document

    for key, text in (
        ("lab", "青山项目含水率为 7.8%。先复核批号。"),
        ("qa", "青山项目含水率为 9.1%。待核实温度。"),
    ):
        (tmp_path / key / "MEMORY.md").write_text(text, "utf-8")
    brief = {
        "title": "青山项目含水率对照",
        "conclusion": "两份记录的可比性待核，暂不选用任何一个读数。",
        "checks": [["样品批号", "两次检测是否属于同批样品？"]],
        "actions": [["核对测试温度", "取得原始记录中的温度与批号。"]],
    }

    def respond(data):
        if "roster" in data and data["has_context"]:
            return {"kind": "table"}
        value = drafting(data)
        return brief if isinstance(value, str) else value

    calls, _ = host(console, monkeypatch, respond)
    request = await body(
        console,
        "给我一页 Word，对比青山项目两份含水率记录。",
    )
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    assert job["status"] == "completed"
    url = f"missions/{job['id']}/export/docx?version={job['version']}"
    download = await console.api.get(url)
    assert download.status_code == 200
    document = Document(BytesIO(download.content))
    assert len(document.tables) == 3
    assert all(
        node.xpath("./w:tr[1]/w:trPr/w:tblHeader")
        for node in document.element.body.tbl_lst
    )
    ref = {"id": job["id"], "version": job["version"]}
    question = await body(console, "把刚才的报告整理成表格", mission_ref=ref)
    table = (await submit(console, question))["result"]
    assert len(table["report_tables"]) == 3
    first = table["report_tables"][0]
    assert first["title"] == brief["title"]
    assert first["introduction"] == [brief["conclusion"]]
    assert "相差 1.3 个百分点" in first["notes"][0]
    assert len(first["rows"]) == len(table["items"]) == 2
    assert any("待核实温度" in row[1] for row in first["rows"])
    for grid, native in zip(table["report_tables"], document.tables):
        assert [grid["columns"], *grid["rows"]] == [
            [cell.text for cell in row.cells] for row in native.rows
        ]
    assert table["report_tables"][1]["rows"] == brief["checks"]
    assert table["report_tables"][2]["rows"] == brief["actions"]
    assert len(calls) == 6
    assert brief["conclusion"] not in str(calls[-1])
    assert len((await console.api.get("missions")).json()["missions"]) == 1


async def test_report_section_persists_until_the_owner_changes_focus(
    console,
    monkeypatch,
    tmp_path,
):
    for key, reading in (("lab", 18), ("qa", 21)):
        (tmp_path / key / "MEMORY.md").write_text(
            f"青山项目孔隙度为 {reading}%。",
            "utf-8",
        )
    report = (
        "# 青山项目复核\n暂不确定采用值。\n"
        "## 来源记录\n| 来源 | 记录 |\n| --- | --- |\n"
        "| 实验专家 | 孔隙度为 18% |\n| 复核专家 | 孔隙度为 21% |\n"
        "## 分歧与待核实项\n| 核对项 | 问题 |\n| --- | --- |\n"
        "| 批号 | 批号是否一致？ |\n| 温度 | 测试条件能否对应？ |\n"
        "## 下一步\n| 动作 | 依据 |\n| --- | --- |\n"
        "| 申请调阅 | 原始台账 |"
    )

    def respond(data):
        if "roster" in data and data["has_context"]:
            question = data["question"]
            if "尚未解决" in question:
                return {
                    "kind": "detail",
                    "section": "questions",
                    "section_quote": "尚未解决的问题",
                }
            if "下一步" in question:
                return {
                    "kind": "table",
                    "section": "actions",
                    "section_quote": "下一步",
                }
            if "整份" in question:
                return {
                    "kind": "table",
                    "section": "actions",
                    "section_quote": "凭空指定一节",
                }
            return {"kind": "detail" if "展开" in question else "table"}
        result = drafting(data)
        return report if isinstance(result, str) else result

    calls, _ = host(console, monkeypatch, respond)
    request = await body(console, "整理青山项目的 Word 报告")
    await submit(console, request)
    job = (await submit(console, request))["mission"]
    assert job["status"] == "completed"
    context = {"mission_ref": {"id": job["id"], "version": job["version"]}}

    async def follow(text):
        start = len(calls)
        question = await body(console, text, **context)
        reply = await submit(console, question)
        assert len(calls) == start + 1
        assert "原始台账" not in str(calls[-1])
        assert "批号是否一致" not in str(calls[-1])
        assert not reply["mission"]
        result = reply["result"]
        context.clear()
        context["context_ref"] = result["context_ref"]
        return result

    questions = await follow("只列出刚才报告里尚未解决的问题")
    assert "批号是否一致？" in questions["answer"]
    assert "测试条件能否对应？" in questions["answer"]
    assert "原始台账" not in questions["answer"]
    assert "|" not in questions["answer"]
    grid = await follow("把它改成表格")
    assert not grid.get("table")
    assert len(grid["report_tables"]) == 1
    assert grid["report_tables"][0]["rows"][1][1] == "测试条件能否对应？"
    steps = await follow("现在只要下一步，列表格")
    assert steps["report_tables"][0]["rows"] == [["申请调阅", "原始台账"]]
    middle = await follow("把第二部分展开讲讲")
    assert "批号是否一致" in middle["answer"] and "申请调阅" not in middle["answer"]
    unknown = await follow("展开第九部分")
    assert "标题" in unknown["answer"] and "原始台账" not in unknown["answer"]
    whole = await follow("还是把整份报告转成表格")
    assert len(whole["report_tables"]) == 3
    source = await follow("仅列第二条来源")
    assert len(source["table"]["rows"]) == 1
    assert source["table"]["rows"][0][0] == "[2]"
    assert not source.get("report_tables")
    assert len((await console.api.get("missions")).json()["missions"]) == 1


async def test_unanchored_edit_after_side_question_reopens_only_named_task(
    console,
    monkeypatch,
    tmp_path,
):
    def respond(data):
        if data.get("recent_tasks"):
            reply = {"kind": "table", "task": 1}
            if "青山项目" in data["question"]:
                reply["topic"] = "青山项目"
            return reply
        return drafting(data)

    calls, _ = host(console, monkeypatch, respond)
    prompts = []
    refs = []

    async def create(question):
        prompts.append(question)
        task = await body(console, question)
        await submit(console, task)
        job = (await submit(console, task))["mission"]
        refs.append({"id": job["id"], "version": job["version"]})

    async def follow_up(question):
        request = await body(
            console,
            question,
            previous_questions=[*prompts, "现在几点了？"],
            recent_tasks=refs,
        )
        return await submit(console, request)

    await create("青山项目做一份简报")
    answer = await follow_up("把刚才那份报告转成表格")
    assert answer["related"] == refs[0]
    assert "甲线方案" in str(answer["result"]["report_tables"])
    assert not calls[-1]["has_context"]
    assert refs[0]["id"] not in str(calls[-1])
    assert "甲线方案" not in str(calls[-1])
    assert not answer["mission"]
    await create("青山项目的另一份 Word 说明")
    for question in ("把刚才的简报转表", "把青山项目的报告转成表格"):
        ambiguous = await follow_up(question)
        assert not ambiguous["related"] and not ambiguous["result"]["table"]
        assert "多份报告" in ambiguous["result"]["answer"]
    assert len((await console.api.get("missions")).json()["missions"]) == 2
    refs.pop()
    prompts.pop()
    refs[0]["version"] -= 1
    changed = await follow_up("把刚才那份报告转成表格")
    assert (
        not changed["result"]["table"] and "已完成" in changed["result"]["answer"]
    )
    refs[0]["version"] += 1
    (tmp_path / "lab" / "MEMORY.md").write_text("已撤回", "utf-8")
    stale = await body(
        console,
        "把原报告转表",
        previous_questions=prompts,
        recent_tasks=refs,
    )
    response = await console.api.post("agent", json=stale)
    assert response.status_code == 409 and "甲线方案" not in response.text
