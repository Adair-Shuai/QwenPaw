# -*- coding: utf-8 -*-
"""Encrypted WebDAV history, consistency checks and resumable publishing."""

import json
from copy import deepcopy

import pytest

from plugins.bundle.webdav_sync.dav import DavError
from plugins.bundle.webdav_sync.engine import client
from plugins.bundle.webdav_sync.settings import Settings, Store
from plugins.bundle.webdav_sync.vault import MAX_HEAD, Vault, encode, seal
from tests.unit.plugins.test_webdav_sync import KEY, PASS, devices

ONE, TWO, THREE = "1" * 32, "2" * 32, "3" * 32
DOC = ("research", "MEMORY.md")
OTHER = ("research", "memory/another.md")


@pytest.fixture
async def remote(devices):
    cfg = Settings(username="alice", password=PASS)
    async with client(cfg, "/heads") as heads, client(cfg, "/objects") as objects:
        await heads.ensure_folder()
        await objects.ensure_folder()
        yield heads, objects


async def write(remote, device, body, *, key=DOC):
    store = Vault(*remote, device)
    await store.load(KEY, [])
    await store.stage(key, body, store.latest(key))
    await store.publish()
    return store


def historical_head(store, rows):
    """Construct a valid prior-format head, not malformed ciphertext."""
    return store.salt + seal(store.keys[store.device], store.name, encode(rows))


async def test_rejects_rollback_missing_row_and_same_revision_rewrite(remote):
    heads, _ = remote
    old = await write(remote, ONE, b"v1")
    current = await write(remote, ONE, b"v2")
    checkpoints = json.loads(json.dumps(current.checkpoints))
    saved = deepcopy(checkpoints)
    row = current.mine[DOC]
    conflicting = [*DOC, old.mine[DOC].sha, old.mine[DOC].blob, row.clock]
    for raw in (
        old.original,
        historical_head(current, []),
        historical_head(current, [conflicting]),
    ):
        await heads.put(current.name, raw)
        reader = Vault(*remote, TWO, checkpoints=checkpoints)
        with pytest.raises(DavError) as error:
            await reader.load(KEY, [])
        assert error.value.code == "older_head"
        assert checkpoints == saved and not reader.versions
    await heads.put(current.name, current.original)
    reader = Vault(*remote, TWO, checkpoints=checkpoints)
    await reader.load(KEY, [])
    assert await reader.download(reader.latest(DOC)[0]) == b"v2"


async def test_validation_is_atomic_across_devices(remote):
    heads, _ = remote
    await write(remote, ONE, b"first")
    before = await write(remote, TWO, b"second")
    marks = deepcopy(before.checkpoints)
    await write(remote, ONE, b"changed", key=OTHER)
    await heads.put(before.name, historical_head(before, []))
    reader = Vault(*remote, THREE, checkpoints=marks)
    with pytest.raises(DavError) as error:
        await reader.load(KEY, [])
    assert error.value.code == "older_head"
    assert marks == before.checkpoints
    await heads.put(before.name, before.original)
    await reader.load(KEY, [])
    assert len(marks[ONE]) == 2
    assert await reader.download(reader.latest(DOC)[0]) == b"second"


async def test_missing_causal_head_and_consistent_reread(remote, monkeypatch):
    heads, _ = remote
    first = await write(remote, ONE, b"v1")
    second = await write(remote, ONE, b"v2")
    await write(remote, TWO, b"v3")
    await heads.put(first.name, first.original)
    # No local history yet. The second device must have observed version 2.
    reader = Vault(*remote, THREE)
    with pytest.raises(DavError) as error:
        await reader.load(KEY, [])
    assert error.value.code == "older_head"
    assert reader.checkpoints == {}

    await heads.put(first.name, second.original)
    listed = heads.list_files
    calls = []

    async def incomplete():
        calls.append(1)
        return [TWO + ".qp1"] if len(calls) == 1 else await listed()

    monkeypatch.setattr(heads, "list_files", incomplete)
    await reader.load(KEY, [])
    assert len(calls) == 2
    assert await reader.download(reader.latest(DOC)[0]) == b"v3"


async def test_staged_blobs_survive_quota_without_duplicate_uploads(devices):
    a, b = devices
    (a.folder / "MEMORY.md").write_bytes(b"local file contents")
    (a.folder / "memory").mkdir()
    (a.folder / "memory" / "another.md").write_bytes(b"second file")
    store = Store(a.service.root, "local")
    cfg = store.load()[0]
    a.cloud.failure = lambda req: (
        507 if req.method == "PUT" and req.url.path.endswith(".qp1") else None
    )
    for _ in range(2):
        error = await a.run(status=400)
        assert error["detail"]["code"] == "dav_quota"
        assert len(a.cloud.objects) == 2
        state = store.state(cfg)
        assert state["checkpoints"] == {}
        log = state["staged_objects"]
        assert len(log["files"]) == 2
        assert all(
            secret not in json.dumps(log)
            for secret in ("MEMORY.md", "local file contents", KEY, PASS)
        )

    a.cloud.failure = None
    await a.run()
    assert (
        sum(
            method == "PUT" and path.endswith(".bin")
            for method, path in a.cloud.methods
        )
        == 2
    )
    state = store.state(cfg)
    assert state["staged_objects"] == {} and state["checkpoints"]
    await b.run()
    assert (b.folder / "MEMORY.md").read_bytes() == b"local file contents"


async def test_revalidates_staged_blob_after_password_change(remote):
    journal = {}
    failed = Vault(*remote, ONE, staged_objects=journal)
    await failed.load(KEY, [])
    await failed.stage(DOC, b"same", [])
    pending = json.loads(json.dumps(journal))
    retry = Vault(*remote, ONE, staged_objects=pending)
    await retry.load("replacement passphrase", [])
    await retry.stage(DOC, b"same", [])
    assert retry.mine[DOC].blob != failed.mine[DOC].blob
    await retry.publish()
    assert pending == {}
    reader = Vault(*remote, TWO)
    await reader.load("replacement passphrase", [])
    assert await reader.download(reader.latest(DOC)[0]) == b"same"


async def test_lost_acknowledgement_reconciles_from_verified_head(remote, monkeypatch):
    heads, _ = remote
    original_get = heads.get
    calls = []

    async def interrupted(name, limit):
        calls.append(name)
        if len(calls) == 2:
            raise DavError("dav_timeout", "timeout")
        return await original_get(name, limit)

    marks, journal = {}, {}
    store = Vault(*remote, ONE, checkpoints=marks, staged_objects=journal)
    await store.load(KEY, [])
    await store.stage(DOC, b"private", [])
    monkeypatch.setattr(heads, "get", interrupted)
    with pytest.raises(DavError) as error:
        await store.publish()
    assert error.value.code == "dav_timeout"
    assert not marks and journal
    assert await heads.get(store.name, MAX_HEAD)
    retry = Vault(*remote, ONE, checkpoints=marks, staged_objects=journal)
    await retry.load(KEY, [])
    assert not journal and marks
    assert await retry.download(retry.latest(DOC)[0]) == b"private"


async def test_batch_publications_advance_clocks_without_losing_dependencies(remote):
    heads, _ = remote
    await write(remote, ONE, b"one")
    writer = await write(remote, TWO, b"two")
    await writer.stage(DOC, b"three", writer.latest(DOC))
    await writer.publish()
    (latest,) = writer.latest(DOC)
    assert latest.clock == {ONE: 1, TWO: 2}

    # A greater own counter alone cannot justify forgetting another writer.
    row = [*DOC, latest.sha, latest.blob, {TWO: 3}]
    await heads.put(writer.name, historical_head(writer, [row]))
    reader = Vault(*remote, THREE, checkpoints=writer.checkpoints)
    with pytest.raises(DavError) as error:
        await reader.load(KEY, writer.seen)
    assert error.value.code == "older_head"


async def test_partial_publish_keeps_unpublished_journal_entries(remote):
    journal = {}
    first = Vault(*remote, ONE, staged_objects=journal)
    await first.load(KEY, [])
    await first.stage(DOC, b"one", [])
    await first.stage(OTHER, b"two", [])
    retry = Vault(*remote, ONE, staged_objects=journal)
    await retry.load(KEY, [])
    await retry.stage(DOC, b"one", [])
    await retry.publish()
    assert len(journal["files"]) == 1
    await retry.stage(OTHER, b"two", [])
    assert retry.mine[OTHER].blob == first.mine[OTHER].blob
    await retry.publish()
    assert journal == {}
