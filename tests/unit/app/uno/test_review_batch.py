# -*- coding: utf-8 -*-
"""Two independent review plans share a confirmation, never evidence."""

import asyncio
import os
import sqlite3
from collections import Counter
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from plugins.bundle.uno.bridge import review as expert
from plugins.bundle.uno.core import review_store
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.review_store import ReviewStore
from plugins.bundle.uno.core.service import Owner, UnoService
from plugins.bundle.uno.core.state import UnoState
from plugins.bundle.uno.core.synthesis import fragments

_CONFIRM = "review-batches/confirm"


async def _plans(console, topics=("岩心", "青山项目")):
    console.app.state.uno_watch_monitor = object()
    ids = []
    for topic in topics:
        response = await console.api.post(
            "reviews",
            json={
                "request_id": uuid4().hex,
                "topic": topic,
                "goal": f"仅核对{topic}",
            },
        )
        assert response.status_code == 200, response.text
        assert response.json()["status"] == "planned"
        ids.append(response.json()["id"])
    return ids


async def _rows(console):
    response = await console.api.get("reviews?all=true")
    assert response.status_code == 200, response.text
    return response.json()["reviews"]


def _store(tmp_path):
    state = UnoState(tmp_path / "uno")
    return ReviewStore(state, Owner("default", authenticated=False).scope)


async def test_batch_overlaps_four_assignments_and_replays_without_retry(
    console,
    monkeypatch,
):
    calls = Counter()
    entered, release = asyncio.Event(), asyncio.Event()

    async def run(profile, *, topic, assignment, evidence, before_send, **_):
        await before_send()
        assert f"仅核对{topic}" in assignment
        assert all(
            item.agent_id == profile.agent_id and topic in item.excerpt
            for item in evidence
        )
        assert "secret-of-stranger" not in repr(evidence)
        calls[topic, profile.agent_id] += 1
        if len(calls) == 4:
            entered.set()
        await release.wait()
        if (topic, profile.agent_id) == ("青山项目", "qa"):
            raise expert.ReviewError("REVIEW_MODEL_UNAVAILABLE")
        return [(1, fragments(evidence)[0]["excerpt"])]

    monkeypatch.setattr(expert, "run_expert_review", run)
    ids = await _plans(console)
    assert not calls
    task = asyncio.create_task(console.api.post(_CONFIRM, json={"ids": ids}))
    try:
        await asyncio.wait_for(entered.wait(), 15)
        assert all(r["status"] == "running" for r in await _rows(console))
        replay = await console.api.post(_CONFIRM, json={"ids": ids[::-1]})
        assert replay.status_code == 200
        assert [r["id"] for r in replay.json()["reviews"]] == ids[::-1]
    finally:
        release.set()
        response = await task
    assert response.status_code == 200
    body = response.json()
    assert [r["id"] for r in body["reviews"]] == ids
    for row in body["reviews"]:
        assert row["scope_revision"] == body["scope_revision"]
        assert row["status"] == "running"
    replay = await console.api.post(_CONFIRM, json={"ids": ids})
    done, partial = replay.json()["reviews"]
    assert done["status"] == "completed"
    assert partial["status"] == "partial"
    failed = next(m for m in partial["members"] if m["status"] == "failed")
    assert failed["attempt"] == 1
    assert failed["code"] == "REVIEW_MODEL_UNAVAILABLE"
    topics = ("岩心", "青山项目")
    assert calls == Counter((t, a) for t in topics for a in ("lab", "qa"))
    rows = {row["id"]: row for row in await _rows(console)}
    assert rows[ids[0]]["completed"] == 2
    assert rows[ids[1]]["completed"] == rows[ids[1]]["failed"] == 1


async def test_batch_rejects_invalid_ids_and_stale_plans(
    console,
    tmp_path,
    monkeypatch,
):
    run = AsyncMock()
    monkeypatch.setattr(expert, "run_expert_review", run)
    ids = await _plans(console, ("岩心", "青山项目", "岩心"))
    api = console.api
    for bad in ([], ids[:1], ids, [ids[0]] * 2, ["invalid", ids[0]]):
        assert (await api.post(_CONFIRM, json={"ids": bad})).status_code == 422
    denied = await api.post(
        _CONFIRM,
        json={"ids": ids[:2]},
        headers={"X-QwenPaw-PawApp-Scope": "other"},
    )
    assert denied.status_code == 403
    missing = await api.post(_CONFIRM, json={"ids": [ids[0], uuid4().hex]})
    assert missing.status_code == 404
    store = _store(tmp_path)
    await store.claim(ids[2])
    conflict = await api.post(_CONFIRM, json={"ids": ids[1:]})
    assert conflict.status_code == 409
    assert conflict.json()["detail"]["reason"] == "UNO_REVIEW_BATCH_STALE"
    stale = await store.get(ids[0])
    stale.created_at = 1
    with sqlite3.connect(store.path) as db:
        db.execute(
            "UPDATE reviews SET payload=?,created=1 WHERE id=?",
            (stale.model_dump_json(), stale.id),
        )
    expired = await api.post(_CONFIRM, json={"ids": ids[:2]})
    assert expired.status_code == 409
    assert expired.json()["detail"]["reason"] == "UNO_REVIEW_BATCH_STALE"
    assert (await store.get(ids[1])).entry().status == "planned"
    run.assert_not_awaited()


async def test_batch_rechecks_sources_and_scope_before_either_claim(
    console,
    monkeypatch,
):
    ids = await _plans(console)
    run = AsyncMock()
    monkeypatch.setattr(expert, "run_expert_review", run)
    path = console.workspaces["qa"].workspace_dir / "MEMORY.md"
    prior = path.stat()
    original = path.read_bytes()
    path.write_text("此处只有新项目。", encoding="utf-8")
    response = await console.api.post(_CONFIRM, json={"ids": ids})
    assert response.status_code == 409
    assert response.json()["detail"]["reason"] == "UNO_REVIEW_SCOPE_CHANGED"
    assert "甲线" not in response.text
    assert all(r["status"] == "planned" for r in await _rows(console))
    path.write_bytes(original)
    os.utime(path, ns=(prior.st_atime_ns, prior.st_mtime_ns))

    # The first packet's memory can be revoked while reading the second.
    # Inject a race between two internal snapshot reads.
    collect = UnoService._collect  # pylint: disable=protected-access
    queries = []

    async def change_first(service, *args, **kwargs):
        queries.append(kwargs["query"])
        if len(queries) == 2:
            path.write_text("新记录，不再允许引用旧结论。", encoding="utf-8")
        return await collect(service, *args, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(UnoService, "_collect", change_first)
        response = await console.api.post(_CONFIRM, json={"ids": ids[::-1]})
    assert queries == ["青山项目", "岩心"]
    assert response.status_code == 409
    assert response.json()["detail"]["reason"] == "UNO_SCOPE_CHANGED"
    assert all(r["status"] == "planned" for r in await _rows(console))
    path.write_bytes(original)
    os.utime(path, ns=(prior.st_atime_ns, prior.st_mtime_ns))

    # Change permissions in the window between source reads and the commit.
    claim = ReviewStore.claim_batch
    changed = False

    async def revoke(store, *args):
        nonlocal changed
        settings = (await console.api.get("settings")).json()["preferences"]
        result = await console.api.put(
            "settings",
            json={
                "expected": settings,
                "preferences": {**settings, "excluded_agent_ids": ["qa"]},
            },
        )
        assert result.status_code == 200
        changed = True
        return await claim(store, *args)

    monkeypatch.setattr(ReviewStore, "claim_batch", revoke)
    response = await console.api.post(_CONFIRM, json={"ids": ids})
    assert changed and response.status_code == 409
    assert response.json()["detail"]["reason"] == "UNO_REVIEW_SCOPE_CHANGED"
    assert not await _rows(console)
    run.assert_not_awaited()


async def test_batch_respects_capacity_and_rolls_back_both_claims(
    console,
    tmp_path,
    monkeypatch,
):
    run = AsyncMock()
    monkeypatch.setattr(expert, "run_expert_review", run)
    ids = await _plans(console, ("岩心", "青山项目", "岩心"))
    store = _store(tmp_path)
    foreign = ReviewStore(UnoState(tmp_path / "uno"), "other")
    with pytest.raises(ReviewError, match="UNO_REVIEW_NOT_FOUND"):
        await foreign.get(ids[0])
    await store.claim(ids[2])
    busy = await console.api.post(_CONFIRM, json={"ids": ids[:2]})
    assert busy.status_code == 409
    assert busy.json()["detail"]["reason"] == "UNO_REVIEW_BUSY"
    for job in ids[:2]:
        assert (await store.get(job)).entry().status == "planned"
    for i in (1, 2):
        await store.finish(
            ids[2],
            i,
            1,
            [],
            "REVIEW_INTERRUPTED",
            lambda: True,
        )
    # Interrupt the second write inside one database transaction.
    save = review_store._save  # pylint: disable=protected-access
    saved = []

    def fail_second(db, owner, record):
        saved.append(record.id)
        if len(saved) == 2:
            raise sqlite3.OperationalError("second write failed")
        save(db, owner, record)

    monkeypatch.setattr(review_store, "_save", fail_second)
    response = await console.api.post(_CONFIRM, json={"ids": ids[:2]})
    assert saved == ids[:2]
    assert response.status_code == 503
    assert response.json()["detail"]["reason"] == "UNO_STATE_UNAVAILABLE"
    for job in ids[:2]:
        assert (await store.get(job)).entry().status == "planned"
    run.assert_not_awaited()


async def test_review_board_lists_all_scoped_progress_without_source_bodies(
    console,
    tmp_path,
    monkeypatch,
):
    ids = await _plans(console)
    store = _store(tmp_path)
    sample = await store.get(ids[0])
    for _ in range(29):
        row = sample.model_copy(deep=True)
        row.id = row.request.request_id = uuid4().hex
        await store.insert(row)
    original = UnoService.review_materials

    async def metadata(service, topic, ids=None):
        assert topic is None
        return await original(service, topic, ids)

    monkeypatch.setattr(UnoService, "review_materials", metadata)
    recent = (await console.api.get("reviews")).json()["reviews"]
    all_rows = await _rows(console)
    assert len(all_rows) == 31 and recent == all_rows[:30]
    assert "甲线" not in repr(all_rows) and "孔隙度" not in repr(all_rows)
    for row in all_rows:
        assert row["goal"] == "仅核对" + row["topic"]
        assert row["completed"] == row["failed"] == 0
        assert row["total"] == 2
    console.profiles.pop("qa")
    assert not await _rows(console)
