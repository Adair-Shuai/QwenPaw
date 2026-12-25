# -*- coding: utf-8 -*-
"""Run Uno's read-only bridge against real host databases and leases."""
# pylint: disable=protected-access

import os
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing, contextmanager
from threading import Event
from types import SimpleNamespace

import pytest

from plugins.bundle.uno.bridge.transcript import projection
from qwenpaw.app.chats.models import ChatSpec, ChatsFile
from qwenpaw.app.chats.transcript import TranscriptStore
from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
from qwenpaw.constant import QWENPAW_MESSAGE_TAG_KEY, SCROLL_MEMORY_MESSAGE_TAG
from qwenpaw.schemas import Message, Role, TextContent

_QUESTION = "2026-10-01T08:00:00+08:00"
_REPLY = "2026-10-01T08:01:00+08:00"


def _identity(chat):
    return {
        "session_id": chat.session_id,
        "user_id": chat.user_id,
        "channel": chat.channel,
    }


def _turn(store, chat, turn, *, status="completed", replaces=None):
    key = {**_identity(chat), "turn_id": turn}
    store.start_turn(**key, replaces_turn_id=replaces, created_at=_QUESTION)
    for ordinal, role, stamp in (
        (0, Role.USER, _QUESTION),
        (1, Role.ASSISTANT, _REPLY),
    ):
        metadata = {"original_name": "author"}
        if turn == "import" and role == Role.USER:
            metadata["metadata"] = {
                QWENPAW_MESSAGE_TAG_KEY: SCROLL_MEMORY_MESSAGE_TAG,
            }
        store.upsert_message(
            **key,
            ordinal=ordinal,
            created_at=stamp,
            message=Message(
                id=f"{turn}-{ordinal}",
                role=role,
                metadata=metadata,
                content=[
                    TextContent(text=turn),
                    TextContent(text="青山工程"),
                ],
            ),
        )
    if status != "running":
        store.finish_turn(**key, status=status, finished_at=_REPLY)


@pytest.fixture(name="bound")
def _bound(tmp_path, monkeypatch):
    chat = ChatSpec(
        id="own",
        storage_id="file-a",
        session_id="same",
        user_id="default",
        channel="console",
    )
    foreign = chat.model_copy(
        update={"id": "other", "user_id": "other", "storage_id": "file-b"},
    )
    (tmp_path / "chats.json").write_text(
        ChatsFile(chats=[chat, foreign]).model_dump_json(),
        encoding="utf-8",
    )
    with closing(TranscriptCatalog(tmp_path)) as seed:
        _turn(seed, chat, "initial")
        _turn(seed, foreign, "foreign")
        _turn(seed, chat, "import", replaces="initial")
    with closing(TranscriptCatalog(tmp_path, recover_on_open=False)) as store:
        # Force the plugin fallback even if the developer's host already
        # ships Uno. Both production baselines lack these methods.
        for name in ("read_projected_messages", "latest_turn_status"):
            monkeypatch.setattr(store, name, None, raising=False)
        yield store, chat, projection(store)


def test_plugin_projection_preserves_visible_text_tags_and_original_dates(
    bound,
):
    store, chat, reader = bound
    assert not store._handles
    with reader.read_projected_messages(chat) as rows:
        assert rows.connection.execute("PRAGMA query_only").fetchone()[0] == 1
        reply, question = rows
        assert reply["body"] == "import\n青山工程"
        assert reply["created_at"] == _REPLY
        assert reply["turn_id"] == "import"
        assert reply["turn_status"] == "completed"
        assert question["role"] == "user"
        assert question["message_id"] == "import-0"
        assert question["created_at"] == _QUESTION
        assert question["original_tag"] == SCROLL_MEMORY_MESSAGE_TAG
        assert question["sender"] == "author"
        assert "envelope_json" not in question.keys()
    assert not store._handles and not store._search_readers
    _turn(store, chat, "live", status="running")
    with reader.read_projected_messages(chat) as rows:
        assert [r["message_id"] for r in rows] == [
            "live-0",
            "import-1",
            "import-0",
        ]


def test_plugin_projection_checks_session_binding_and_file_aliases(
    bound,
    tmp_path,
):
    store, chat, reader = bound
    wrong = chat.model_copy(update={"user_id": "other"})
    with pytest.raises(ValueError, match="binding"):
        with reader.read_projected_messages(wrong):
            pytest.fail("Must not project another owner's transcript")
    with pytest.raises(ValueError, match="binding"):
        reader.latest_turn_status(wrong)
    target = store._store_path(chat.storage_id)
    link = tmp_path / "alias.db"
    os.link(target, link)
    with pytest.raises(ValueError, match="Ambiguous"):
        reader.latest_turn_status(chat)
    link.unlink()
    with closing(sqlite3.connect(target)) as db:
        db.execute("UPDATE transcript_sessions SET user_id='other'")
        db.commit()
    with pytest.raises(ValueError, match="identity"):
        with reader.read_projected_messages(chat):
            pytest.fail("The file and catalog disagree")
    with pytest.raises(ValueError, match="identity"):
        reader.latest_turn_status(chat)
    assert not store._search_readers and not store._handles


def test_plugin_projection_requires_latest_confirmed_turn_for_alerts(
    bound,
    monkeypatch,
):
    store, chat, reader = bound
    statements = []
    original = TranscriptStore.read_connection

    @contextmanager
    def observed(path):
        with original(path) as db:
            db.set_trace_callback(statements.append)
            yield db

    monkeypatch.setattr(TranscriptStore, "read_connection", observed)
    _turn(store, chat, "check", status="failed")
    assert reader.latest_turn_status(chat) == ("failed", _REPLY, "check-0")
    queries = " ".join(s for s in statements if "LIMIT 0" not in s)
    for sensitive in ("error_json", "envelope_json", "payload_json"):
        assert sensitive not in queries
    _turn(store, chat, "cancel", status="cancelled")
    assert reader.latest_turn_status(chat) == ("cancelled", _REPLY, "cancel-0")
    with closing(sqlite3.connect(store._store_path(chat.storage_id))) as db:
        db.execute(
            "UPDATE transcript_turns SET status='completed' "
            "WHERE turn_id='cancel'",
        )
        db.commit()
    with pytest.raises(ValueError, match="Unconfirmed"):
        reader.latest_turn_status(chat)
    assert not store._search_readers


@pytest.mark.parametrize("operation", ["delete", "close"])
def test_plugin_projection_releases_reads_before_deletion_and_close(
    bound,
    monkeypatch,
    operation,
):
    store, chat, reader = bound
    stop = Event()
    stop.set()
    with pytest.raises(InterruptedError):
        with reader.read_projected_messages(chat, stop=stop):
            pytest.fail("Pre-cancelled reads should not emit text")
    assert not store._search_readers
    waiting = Event()
    wait = store._condition.wait

    def observed_wait(*args, **kwargs):
        waiting.set()
        return wait(*args, **kwargs)

    monkeypatch.setattr(store._condition, "wait", observed_wait)
    with ThreadPoolExecutor(max_workers=1) as pool:
        with reader.read_projected_messages(chat) as rows:
            assert store._search_readers == {chat.storage_id: 1}
            if operation == "delete":
                future = pool.submit(
                    store.stage_session_deletion,
                    **_identity(chat),
                )
            else:
                future = pool.submit(store.close)
            assert waiting.wait(5) and not future.done()
            assert next(rows)["message_id"] == "import-1"
        staged = future.result(timeout=5)
    assert not store._search_readers
    with pytest.raises(RuntimeError):
        reader.latest_turn_status(chat)
    if operation == "delete":
        store.restore_staged_session_deletion(staged)
        assert reader.latest_turn_status(chat)[0] == "completed"


def test_plugin_projection_uses_native_methods_and_never_creates_history(
    bound,
):
    store, chat, reader = bound
    native = SimpleNamespace(
        read_projected_messages=reader.read_projected_messages,
        latest_turn_status=reader.latest_turn_status,
    )
    assert projection(native) is native
    assert projection(None) is None
    assert projection(object()) is None
    missing = chat.model_copy(
        update={"session_id": "new", "storage_id": "new"},
    )
    with reader.read_projected_messages(missing) as rows:
        assert rows is None
    assert reader.latest_turn_status(missing) is None
    assert not store._store_path("new").exists()
    assert not store._handles and not store._search_readers
