# -*- coding: utf-8 -*-
"""Mounted owner-only API, not a replay of client-side chat data."""

import asyncio
import sqlite3

from plugins.bundle.uno.core import scope
from plugins.bundle.uno.core.service import Owner
from plugins.bundle.uno import api as uno


async def _keep(console, question="实验专家关于青山的记忆"):
    api = console.api
    book = (await api.get("threads")).json()
    result = (await api.post("ask", json={"question": question})).json()
    request = {
        "operation": "keep",
        "expected": book["version"],
        "scope_revision": book["scope_revision"],
        "turns": [{"request": {"question": question}, "result": result}],
    }
    response = await api.post("threads", json=request)
    assert response.status_code == 200, response.text
    return response.json(), request


async def _page(api, book, **query):
    response = await api.get(
        "threads/" + book["active"],
        params={"version": book["version"], **query},
    )
    assert response.status_code == 200, response.text
    return response.json()


async def test_explicit_history_and_source_withdrawal(console, tmp_path):
    api = console.api
    assert not (await api.get("threads")).json()["threads"]
    assert (await api.post("ask", json={"question": "请查一下岩心"})).is_success
    assert not (tmp_path / "uno").exists()
    book, cmd = await _keep(console)
    assert book["threads"][0]["count"] == 1
    before = (await _page(api, book))["turns"][0]
    assert before["result"]["items"] == cmd["turns"][0]["result"]["items"]
    assert "甲线方案" in before["result"]["answer"]
    assert not before["request"]["use_model"]
    (tmp_path / "lab/MEMORY.md").write_text("已撤回。", encoding="utf8")
    after = (await _page(api, book))["turns"][0]
    assert after["result"] is None and "甲线方案" not in str(after)


async def test_history_rejects_substituted_answers_and_offers(console):
    api = console.api
    book, cmd = await _keep(console)
    cmd["expected"] = book["version"]
    cmd["turns"][0]["result"]["answer"] = "替换文本"
    response = await api.post("threads", json=cmd)
    assert response.status_code == 409
    assert response.json()["detail"]["reason"] == "UNO_THREAD_RECEIPT"
    watch = {"question": "帮我持续关注「青山项目」"}
    answer = (await api.post("ask", json=watch)).json()
    assert answer["action"] and not answer["history_tag"]
    cmd["turns"] = [{"request": watch, "result": answer}]
    assert (await api.post("threads", json=cmd)).status_code == 409
    assert (await api.get("threads")).json() == book


async def test_history_pages_restart_and_filter_continuation(
    console,
    monkeypatch,
):
    api = console.api
    book, _ = await _keep(console)
    key = book["active"]
    history = []
    result = {}
    for idx in range(9):
        question = {
            "question": "请查一下岩心" if not idx else "再详细一点",
            "previous_questions": history[-3:],
        }
        if idx >= 4:
            question["follow_up"] = result["follow_up"]
        response = await api.post(
            "threads/" + key + "/ask",
            json={
                "scope_revision": book["scope_revision"],
                "expected": book["version"],
                "request": question,
            },
        )
        assert response.is_success, response.text
        reply = response.json()
        assert reply["saved"]
        result = reply["result"]
        assert "18%" in result["answer"]
        book["version"] = reply["version"]
        history.append(question["question"])
    monkeypatch.setattr(scope, "_PROCESS_KEY", b"new-process")
    fresh = (await api.get("threads")).json()
    assert fresh["scope_revision"] != book["scope_revision"]
    assert fresh["active"] == key
    latest = await _page(api, fresh)
    assert latest["more"] and len(latest["turns"]) == 8
    last = latest["turns"][-1]["result"]
    assert last["follow_up"]["scope_revision"] == fresh["scope_revision"]
    assert last["items"] == result["items"]
    first = await _page(api, fresh, before=latest["turns"][0]["position"])
    assert not first["more"] and len(first["turns"]) == 2


async def test_history_active_owner_change_and_delete(
    console,
    monkeypatch,
    tmp_path,
):
    api = console.api
    first, _ = await _keep(console)
    second, _ = await _keep(console, "请查一下岩心")
    key = first["active"]
    assert len(second["threads"]) == 2
    cmd = {
        "scope_revision": second["scope_revision"],
        "thread_id": key,
        "operation": "resume",
        "expected": second["version"],
    }
    r1, r2 = await asyncio.gather(
        *(api.post("threads", json=cmd) for _ in range(2)),
    )
    assert sorted([r1.status_code, r2.status_code]) == [200, 409]
    book = (await api.get("threads")).json()
    assert book["active"] == key
    assert (
        await api.post(
            f"threads/{key}/ask",
            json={
                "expected": first["version"],
                "scope_revision": book["scope_revision"],
                "request": {"question": "再详细一点"},
            },
        )
    ).status_code == 409
    with monkeypatch.context() as m:
        m.setattr(uno, "_owner", lambda request: Owner("stranger", True))
        hidden = (await api.get("threads")).json()
        assert not hidden["threads"]
        assert (
            await api.get(
                f"threads/{key}",
                params={"version": book["version"]},
            )
        ).status_code == 409
    prefs = (await api.get("settings")).json()["preferences"]
    assert (
        await api.put(
            "settings",
            json={
                "expected": prefs,
                "preferences": {**prefs, "include_memory": False},
            },
        )
    ).is_success
    redacted = (await api.get("threads")).json()
    assert all(
        x["unavailable"] and not x["title"] for x in redacted["threads"]
    )
    assert (
        await api.get(f"threads/{key}", params={"version": book["version"]})
    ).status_code == 409
    cmd.update(
        operation="delete",
        expected=book["version"],
        scope_revision=redacted["scope_revision"],
    )
    current = (await api.post("threads", json=cmd)).json()
    assert not current["active"] and len(current["threads"]) == 1
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        assert not db.execute(
            "SELECT 1 FROM thread_turns WHERE id=?",
            (key,),
        ).fetchone()
