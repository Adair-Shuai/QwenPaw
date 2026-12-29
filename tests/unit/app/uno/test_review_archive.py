# -*- coding: utf-8 -*-
"""Owner-scoped archive changes through Uno's mounted review routes."""

import asyncio
import sqlite3
from collections import Counter
from uuid import uuid4

from plugins.bundle.uno.bridge import review as expert
from plugins.bundle.uno.core.review_store import ReviewStore
from plugins.bundle.uno.core.service import Owner
from plugins.bundle.uno.core.state import UnoState
from plugins.bundle.uno.core.synthesis import fragments


async def _plan(console, topic="岩心"):
    if not getattr(console.app.state, "uno_watch_monitor", None):
        console.app.state.uno_watch_monitor = object()
    response = await console.api.post(
        "reviews",
        json={"request_id": uuid4().hex, "topic": topic},
    )
    assert response.status_code == 200, response.text
    assert response.json()["archived"] is False
    return "reviews/" + response.json()["id"]


def _command(archived=True, status="planned", attempts=(0, 0)):
    return {
        "archived": archived,
        "expected_status": status,
        "expected_attempts": list(attempts),
    }


def _store(tmp_path):
    return ReviewStore(
        UnoState(tmp_path / "uno"),
        Owner("default", authenticated=False).scope,
    )


def _conflict(response, reason="UNO_REVIEW_ARCHIVE_STALE"):
    assert response.status_code == 409, response.text
    assert response.json()["detail"]["reason"] == reason


async def test_review_archive_hides_restores_and_preserves_readable_receipts(
    console,
    monkeypatch,
    tmp_path,
):
    async def run(_profile, *, evidence, **_):
        return [(1, fragments(evidence)[0]["excerpt"])]

    monkeypatch.setattr(expert, "run_expert_review", run)
    api = console.api
    url = await _plan(console)
    assert (await api.post(url + "/confirm", json={})).status_code == 200
    before = (await api.get(url)).json()
    assert before["status"] == "completed" and before["members"][0]["finding"]
    initial = (await api.get("reviews")).json()
    (row,) = initial["reviews"]
    assert row["attempts"] == [1, 1] and row["archived"] is False
    with sqlite3.connect(_store(tmp_path).path) as db:
        payload = db.execute("SELECT payload FROM reviews").fetchone()[0]
    endpoint = url + "/archive"
    cmd = _command(True, "completed", (1, 1))
    responses = await asyncio.gather(
        api.post(endpoint, json=cmd),
        api.post(endpoint, json=cmd),
    )
    archived = {**row, "archived": True}
    for response in responses:
        assert response.status_code == 200
        assert response.json() == {
            "scope_revision": initial["scope_revision"],
            "review": archived,
        }
    assert (await api.get("reviews")).json()["reviews"] == []
    assert (await api.get("reviews?all=true")).json()["reviews"] == [archived]
    assert (await api.get(url)).json() == {**before, "archived": True}
    assert (await _store(tmp_path).get(row["id"])).archived
    with sqlite3.connect(_store(tmp_path).path) as db:
        assert db.execute("SELECT payload FROM reviews").fetchone() == (
            payload,
        )
        assert "archived" not in payload
    for _ in range(2):
        restored = await api.post(endpoint, json={**cmd, "archived": False})
        assert restored.json()["review"] == row
    assert (await api.get("reviews")).json() == initial
    assert (await api.get(url)).json() == before


async def test_review_archive_blocks_dispatch_and_keeps_failed_retry_target(
    console,
    monkeypatch,
):
    calls = Counter()

    async def run(profile, *, evidence, **_):
        calls[profile.agent_id] += 1
        if profile.agent_id == "qa" and calls["qa"] == 1:
            raise expert.ReviewError("REVIEW_MODEL_TIMEOUT")
        return [(1, fragments(evidence)[0]["excerpt"])]

    monkeypatch.setattr(expert, "run_expert_review", run)
    api = console.api
    url = await _plan(console)
    await api.post(url + "/confirm", json={})
    review = (await api.get(url)).json()
    assert review["status"] == "partial"
    slot = next(m["slot"] for m in review["members"] if m["code"])
    retry = url + f"/members/{slot}/retry"
    endpoint = url + "/archive"
    cmd = _command(True, "partial", (1, 1))
    assert (await api.post(endpoint, json=cmd)).status_code == 200
    for target, body in ((retry, {"attempt": 1}), (url + "/confirm", {})):
        _conflict(await api.post(target, json=body), "UNO_REVIEW_ARCHIVED")
    assert calls == Counter(qa=1, lab=1)
    restored = await api.post(endpoint, json={**cmd, "archived": False})
    assert restored.json()["review"]["status"] == "partial"
    assert calls == Counter(qa=1, lab=1)
    assert (await api.post(retry, json={"attempt": 1})).status_code == 200
    assert (await api.get(url)).json()["status"] == "completed"
    assert calls == Counter(qa=2, lab=1)


async def test_review_archive_rejects_running_and_stale_attempts(
    console,
    tmp_path,
):
    api = console.api
    url = await _plan(console)
    endpoint = url + "/archive"
    for invalid in (
        {"archived": "true"},
        {"expected_status": "missing"},
        {"expected_attempts": [1]},
        {"expected_attempts": [0, False]},
        {"expected_attempts": [-1, 0]},
        {"owner": "somebody"},
    ):
        response = await api.post(endpoint, json={**_command(), **invalid})
        assert response.status_code == 422
    store = _store(tmp_path)
    job = url.split("/")[-1]
    await store.claim(job)
    running = _command(True, "running", (1, 1))
    _conflict(await api.post(endpoint, json=running))
    for slot in (1, 2):
        await store.finish(
            job,
            slot,
            1,
            [],
            "REVIEW_MODEL_TIMEOUT",
            lambda: True,
        )
    stale = _command(True, "failed", (1, 1))
    await store.claim(job, 1, 1)
    await store.finish(job, 1, 2, [], "REVIEW_MODEL_TIMEOUT", lambda: True)
    _conflict(await api.post(endpoint, json=stale))
    _conflict(await api.post(endpoint, json=_command(True, "partial", (2, 1))))
    assert not (await store.get(job)).archived
    archived = await api.post(endpoint, json=_command(True, "failed", (2, 1)))
    assert archived.json()["review"]["attempts"] == [2, 1]
    _conflict(await api.post(endpoint, json={**stale, "archived": False}))
    assert (await store.get(job)).archived


async def test_review_archive_is_scoped_and_rechecks_the_committed_state(
    console,
    tmp_path,
    monkeypatch,
):
    api = console.api
    url = await _plan(console, "青山项目")
    endpoint = url + "/archive"
    store = _store(tmp_path)
    job = url.split("/")[-1]
    other = ReviewStore(UnoState(tmp_path / "uno"), "other")
    await other.insert(await store.get(job))
    denied = await api.post(
        endpoint,
        json=_command(),
        headers={"X-QwenPaw-PawApp-Scope": "other"},
    )
    assert denied.status_code == 403
    assert not (await store.get(job)).archived
    archive = ReviewStore.archive

    async def change_after_commit(self, prior, command, materials):
        await archive(self, prior, command, materials)
        assert (await self.get(job)).archived
        undo = command.model_copy(update={"archived": False})
        await archive(self, prior, undo, materials)

    with monkeypatch.context() as patch:
        patch.setattr(ReviewStore, "archive", change_after_commit)
        _conflict(await api.post(endpoint, json=_command()))
    assert not (await store.get(job)).archived
    assert (await api.post(endpoint, json=_command())).status_code == 200
    assert not (await other.get(job)).archived
    note = console.workspaces["qa"].workspace_dir / "MEMORY.md"
    note.write_text("原文已变更", encoding="utf-8")
    _conflict(await api.get(url), "UNO_REVIEW_SCOPE_CHANGED")
    console.profiles.pop("qa")
    assert not (await api.get("reviews?all=true")).json()["reviews"]
    denied = await api.post(endpoint, json=_command(False))
    _conflict(denied, "UNO_REVIEW_SCOPE_CHANGED")
    assert (await store.get(job)).archived


async def test_review_archive_and_batch_claim_are_mutually_exclusive(
    console,
    monkeypatch,
):
    api = console.api
    urls = [await _plan(console), await _plan(console, "青山项目")]
    endpoint = urls[1] + "/archive"
    body = {"ids": [url.split("/")[-1] for url in urls]}
    batch = "review-batches/confirm"
    claim = ReviewStore.claim_batch
    calls = []

    async def run(profile, *, topic, **_):
        calls.append((profile.agent_id, topic))
        return []

    monkeypatch.setattr(expert, "run_expert_review", run)

    async def archive_first(self, *args):
        assert (await api.post(endpoint, json=_command())).status_code == 200
        return await claim(self, *args)

    with monkeypatch.context() as patch:
        patch.setattr(ReviewStore, "claim_batch", archive_first)
        _conflict(await api.post(batch, json=body), "UNO_REVIEW_ARCHIVED")
    assert not calls
    assert (await api.get(urls[0])).json()["status"] == "planned"
    assert (await api.post(endpoint, json=_command(False))).status_code == 200
    archive = ReviewStore.archive

    async def claim_first(self, *args):
        assert (await api.post(batch, json=body)).status_code == 200
        return await archive(self, *args)

    monkeypatch.setattr(ReviewStore, "archive", claim_first)
    _conflict(await api.post(endpoint, json=_command()))
    assert len(set(calls)) == 4
    rows = (await api.get("reviews")).json()["reviews"]
    assert len(rows) == 2 and all(r["status"] == "failed" for r in rows)
