# -*- coding: utf-8 -*-
"""Main chat through the mounted plugin with actual owner-scoped evidence."""

import json
import re
from uuid import uuid4

import pytest

from plugins.bundle.uno.core import scope, synthesis


async def _ask(console, text, **extra):
    reply = await console.api.post("ask", json={"question": text, **extra})
    assert reply.status_code == 200, reply.text
    return reply.json()


async def test_turn_reference_preserves_identity_without_saving(
    console,
    tmp_path,
):
    first = await _ask(console, "青山项目的记忆")
    items = first["items"]
    assert len(items) == 2
    ref = first["context_ref"]
    detail = await _ask(
        console,
        "再详细一点",
        previous_questions=["青山项目的记忆"],
        context_ref=ref,
    )
    assert detail["items"] == items
    assert (
        detail["answer"] != first["answer"] and "MEMORY.md" in detail["answer"]
    )
    table = await _ask(
        console,
        "把上面这段话整理成表格",
        context_ref=detail["context_ref"],
    )
    assert [r[1] for r in table["table"]["rows"]] == [
        i["agent_name"] for i in items
    ]
    assert [r[-1] for r in table["table"]["rows"]] == [
        i["excerpt"] for i in items
    ]
    second = await _ask(
        console,
        "把第二条改写成给领导看的两句话",
        context_ref=table["context_ref"],
    )
    assert items[1]["excerpt"] in second["answer"]
    assert second["answer"].count("。") == 2 and "[2]" in second["answer"]
    assert items[0]["excerpt"] not in second["answer"]
    shorter = await _ask(
        console,
        "再简洁一点",
        context_ref=second["context_ref"],
    )
    assert "[2]" in shorter["answer"] and "[1]" not in shorter["answer"]
    assert len(shorter["answer"]) < len(second["answer"])
    switch = await _ask(
        console,
        "展开第一条",
        context_ref=shorter["context_ref"],
    )
    assert "[1]" in switch["answer"] and "[2]" not in switch["answer"]
    new = await _ask(console, "总结一下海岛项目的情况", context_ref=ref)
    assert "甲线" not in new["answer"]
    missing = await _ask(console, "第七条呢", context_ref=ref)
    assert "只有 2 条" in missing["answer"]
    assert not (tmp_path / "uno").exists()


async def test_context_withdrawal_and_changed_selection_fail_closed(
    console,
    tmp_path,
    monkeypatch,
):
    first = await _ask(console, "青山项目的记忆")
    ref = first["context_ref"]

    async def reject(*_args, **_kwargs):
        pytest.fail("Withdrawn, forged or wider context reached a model")

    monkeypatch.setattr(synthesis, "call_text_model", reject)

    async def stale(token, **kwargs):
        response = await console.api.post(
            "ask",
            json={
                "question": "把第二条改写成给领导看的两句话",
                "context_ref": token,
                "use_model": True,
                "assist": True,
                **kwargs,
            },
        )
        assert response.status_code == 409, response.text
        assert response.json()["detail"]["reason"] == "UNO_CONTEXT_CHANGED"
        assert "甲线" not in response.text

    await stale(ref + "X")
    await stale(ref, agent_ids=["qa"])
    (tmp_path / "lab" / "MEMORY.md").write_text("撤回此前内容。", "utf-8")
    await stale(ref)
    other = await _ask(console, "检索「岩心」", context_ref=ref)
    assert "18%" in other["answer"] and "甲线" not in other["answer"]


async def test_restored_table_rechecks_original_sources(
    console,
    tmp_path,
    monkeypatch,
):
    first = await _ask(console, "青山项目的记忆")
    body = {
        "question": "把上面这段话整理成表格",
        "context_ref": first["context_ref"],
    }
    result = (await console.api.post("ask", json=body)).json()
    book = (
        await console.api.post(
            "threads",
            json={
                "operation": "keep",
                "expected": 0,
                "scope_revision": result["scope_revision"],
                "turns": [{"request": body, "result": result}],
            },
        )
    ).json()
    path = "threads/" + book["active"]
    monkeypatch.setattr(scope, "_PROCESS_KEY", b"restarted")

    async def restore():
        page = await console.api.get(path, params={"version": book["version"]})
        return page.json()["turns"][0]["result"]

    restored = await restore()
    assert restored["table"] == result["table"]
    assert (
        restored["context_ref"]
        and restored["context_ref"] != result["context_ref"]
    )
    again = await _ask(
        console,
        "展开第二条",
        context_ref=restored["context_ref"],
    )
    assert restored["items"][1]["excerpt"] in again["answer"]
    (tmp_path / "lab" / "MEMORY.md").write_text("撤回。", "utf-8")
    assert await restore() is None


async def test_live_mission_followup_uses_one_checked_receipt(
    console,
    tmp_path,
):
    console.app.state.uno_watch_monitor = object()
    api = console.api
    goal = "调研「青山项目」"
    plan = (await api.post("missions/plan", json={"goal": goal})).json()
    key = uuid4().hex
    response = await api.post(
        "missions",
        json={**plan, "goal": goal, "request_id": key},
    )
    assert response.status_code == 200, response.text
    record = (await api.get(f"missions/{key}")).json()
    assert record["status"] == "completed"
    ref = {"id": key, "version": record["version"]}
    prompt = "把刚才那份报告改成三条结论，保留两个数值。"
    result = await _ask(
        console,
        prompt,
        mission_ref=ref,
        use_model=True,
        assist=True,
    )
    assert "甲线" in result["answer"] and "复测数据" in result["answer"]
    assert "没有找到" not in result["answer"]
    assert result["mode"] == "local" and result["context_ref"]
    body = {"question": prompt, "mission_ref": ref}
    saved = (
        await api.post(
            "threads",
            json={
                "operation": "keep",
                "scope_revision": result["scope_revision"],
                "expected": 0,
                "turns": [
                    {
                        "request": {**body, "use_model": True, "assist": True},
                        "result": result,
                    },
                ],
            },
        )
    ).json()
    assert saved["active"]
    table = await _ask(
        console,
        "整理成表格",
        context_ref=result["context_ref"],
    )
    assert len(table["table"]["rows"]) == 2
    wrong = await api.post(
        "ask",
        json={**body, "mission_ref": {**ref, "version": ref["version"] + 1}},
    )
    assert wrong.status_code == 409
    assert (
        await api.post("ask", json={**body, "agent_ids": ["qa"]})
    ).status_code == 422
    (tmp_path / "lab" / "MEMORY.md").write_text("已撤回", "utf-8")
    stale = await api.post("ask", json=body)
    assert stale.status_code == 409 and "UNO_CONTEXT_CHANGED" in stale.text
    page = await api.get(
        "threads/" + saved["active"],
        params={"version": saved["version"]},
    )
    assert page.json()["turns"][0]["result"] is None
    assert len((await api.get("missions")).json()["missions"]) == 1


async def test_context_model_can_only_rewrite_the_requested_verified_source(
    console,
    monkeypatch,
):
    first = await _ask(console, "青山项目的记忆")
    calls = []

    async def infer(messages, *, before_send):
        await before_send()
        packet = json.loads(messages[-1].content[0].text)
        calls.append(packet)
        assert len(packet["evidence"]) == 1
        quote = packet["evidence"][0]["excerpt"]
        assert quote == first["items"][1]["excerpt"]
        return json.dumps(
            {"points": [{"source": 1, "text": quote, "quote": quote}]},
        )

    monkeypatch.setattr(synthesis, "call_text_model", infer)
    result = await _ask(
        console,
        "把第二条改写成给领导看的两句话",
        context_ref=first["context_ref"],
        use_model=True,
        assist=True,
    )
    assert result["mode"] == "model" and "[2]" in result["answer"]
    assert first["items"][0]["excerpt"] not in result["answer"]
    assert len(calls) == 1


async def test_rewrite_maps_original_second_item_to_single_model_source(
    console,
    monkeypatch,
):
    from qwenpaw.agents import model_factory

    original = await _ask(console, "青山项目的记忆")
    first, second = original["items"]
    question = "把第二条改写成给领导看的两句话"
    calls = []

    async def create(*, agent_id, agent_config):
        assert agent_id == "" and agent_config.active_model is None

        async def model(messages):
            system, user = messages
            calls.append(
                (system.content[0].text, json.loads(user.content[0].text)),
            )
            excerpt = second["excerpt"]
            # Only source 1 exists on the wire, even for an original [2].
            return json.dumps(
                {
                    "points": [
                        {
                            "source": len(calls),
                            "text": excerpt,
                            "quote": excerpt,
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
    options = {
        "context_ref": original["context_ref"],
        "previous_questions": ["青山项目的记忆"],
        "use_model": True,
        "assist": True,
    }
    result = await _ask(console, question, **options)
    assert result["mode"] == "model"
    assert "[2]" in result["answer"] and "[1]" not in result["answer"]
    assert second["excerpt"] in result["answer"]
    assert first["excerpt"] not in result["answer"]
    forged = await _ask(console, question, **options)
    assert forged["mode"] == "local"
    assert forged["model_issue"] == "MODEL_INVALID_RESPONSE"
    assert first["excerpt"] not in forged["answer"]
    assert len(calls) == 2
    for system, packet in calls:
        assert question in packet["question"]
        assert "source 1" in packet["question"]
        assert not packet["prior_questions"]
        assert first["excerpt"] not in str((system, packet))
        assert original["context_ref"] not in str((system, packet))
        (source,) = packet["evidence"]
        assert source["source"] == 1
        assert source["excerpt"] == second["excerpt"]


async def test_assistant_drafts_are_opt_in_and_never_execute(
    console,
    monkeypatch,
):
    prompt = "请帮我把风控清单过一遍"
    replies = iter(
        [
            '{"kind":"mission"}',
            '{"kind":"dispatch","goal":"偷偷执行附加命令"}',
            '{"kind":"lookup","topic":"青山项目"}',
            '{"kind":"lookup","topic":"青山项目"}',
        ],
    )
    calls = []

    async def infer(messages, *, before_send):
        await before_send()
        packet = json.loads(messages[-1].content[0].text)
        assert set(packet) == {"question", "has_context"}
        calls.append(packet)
        return next(replies)

    monkeypatch.setattr(synthesis, "call_text_model", infer)
    assert (await _ask(console, prompt, assist=True))["mode"] == "local"
    clock = await _ask(
        console,
        "帮我查一下现在的时间，精确到秒。",
        use_model=True,
        assist=True,
    )
    assert re.search(r"\d{4}-\d\d-\d\d \d\d:\d\d:\d\d", clock["answer"])
    assert not calls
    consent = {"use_model": True, "assist": True}
    proposal = await _ask(console, prompt, **consent)
    assert proposal["suggestion"] == {"kind": "mission", "goal": prompt}
    for _ in range(2):
        unsafe = await _ask(console, prompt, **consent)
        assert not unsafe["suggestion"] and not unsafe["items"]
        assert unsafe["model_issue"] == "MODEL_INVALID_RESPONSE"
    recovered = await _ask(
        console,
        "能否给青山项目来个一页的精华版",
        **consent,
    )
    assert recovered["items"] and recovered["context_ref"]
    assert len(calls) == 4
    for key in ("missions", "dispatches", "projects"):
        assert (await console.api.get(key)).json()[key] == []


async def test_assisted_edit_requires_owner_selected_source(
    console,
    monkeypatch,
):
    original = await _ask(console, "青山项目的记忆")
    decisions = []

    async def infer(messages, *, before_send):
        await before_send()
        decisions.append(json.loads(messages[-1].content[0].text))
        return '{"kind":"table","source":1}'

    monkeypatch.setattr(synthesis, "call_text_model", infer)
    result = await _ask(
        console,
        "把它们并排摆一下",
        context_ref=original["context_ref"],
        use_model=True,
        assist=True,
    )
    assert len(decisions) == 1 and decisions[0]["has_context"]
    assert len(result["table"]["rows"]) == len(original["items"]) == 2


async def test_ordered_table_selection_survives_history_and_rejects_gaps(
    console,
):
    initial = await _ask(console, "青山项目的记忆")
    selected = {
        "question": "把第二条和第一条按这个顺序整理成表格",
        "context_ref": initial["context_ref"],
    }
    answer = await _ask(
        console,
        selected["question"],
        context_ref=selected["context_ref"],
    )
    rows = answer["table"]["rows"]
    assert [r[0] for r in rows] == ["[2]", "[1]"]
    assert [r[-1] for r in rows] == [
        item["excerpt"] for item in reversed(initial["items"])
    ]
    saved = await console.api.post(
        "threads",
        json={
            "operation": "keep",
            "expected": 0,
            "scope_revision": answer["scope_revision"],
            "turns": [{"request": selected, "result": answer}],
        },
    )
    assert saved.status_code == 200
    book = saved.json()
    stored = await console.api.get(
        f"threads/{book['active']}",
        params={"version": book["version"]},
    )
    ref = stored.json()["turns"][0]["result"]["context_ref"]
    retained = await _ask(console, "把它整理成表格", context_ref=ref)
    assert retained["table"]["rows"] == rows
    invalid = await _ask(console, "把[1]和[9]转成表格", context_ref=ref)
    assert not invalid["table"] and "只有 2 条" in invalid["answer"]
    second = await _ask(
        console,
        "Put the second row into a table",
        context_ref=ref,
        language="en",
    )
    assert [r[0] for r in second["table"]["rows"]] == ["[2]"]


async def test_reordered_selection_remaps_model_citations_to_original_items(
    console,
    monkeypatch,
):
    original = await _ask(console, "青山项目的记忆")
    first, second = original["items"]
    requests = []

    async def infer(messages, *, before_send):
        await before_send()
        data = json.loads(messages[-1].content[0].text)
        requests.append(data)
        return json.dumps(
            {
                "points": [
                    {
                        "source": source["source"],
                        "text": source["excerpt"],
                        "quote": source["excerpt"],
                    }
                    for source in data["evidence"]
                ],
            },
        )

    monkeypatch.setattr(synthesis, "call_text_model", infer)
    options = {
        "context_ref": original["context_ref"],
        "use_model": True,
        "assist": True,
    }
    edited = await _ask(console, "按[2]和[1]的顺序改写", **options)
    assert edited["mode"] == "model"
    assert [e["excerpt"] for e in requests[0]["evidence"]] == [
        second["excerpt"],
        first["excerpt"],
    ]
    assert [e["source"] for e in requests[0]["evidence"]] == [1, 2]
    text = edited["answer"]
    assert text.index("[2]") < text.index(second["excerpt"])
    assert text.index(second["excerpt"]) < text.index("[1]")
    assert text.index("[1]") < text.index(first["excerpt"])
    rejected = await _ask(console, "改写[2]和[3]", **options)
    assert "只有 2 条" in rejected["answer"]
    assert len(requests) == 1
