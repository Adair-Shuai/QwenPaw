# -*- coding: utf-8 -*-
"""Durability, isolation and integrity checks for Uno's real SQLite store."""

import asyncio
import hashlib
import os
import sqlite3
from contextlib import closing

import pytest

from plugins.bundle.uno.core.models import Preferences
from plugins.bundle.uno.core.state import (
    UnoSettingsConflict,
    UnoState,
    UnoStateError,
)

_NOW = 1_800_000_000.0
_OWNER = "account:alice/private"


async def test_defaults_are_independent_and_polling_creates_no_files(tmp_path):
    root = tmp_path / "not-created"
    store = UnoState(root)
    initial = await store.settings(_OWNER)
    initial.excluded_agent_ids.append("discarded")
    assert await store.settings(_OWNER) == Preferences()
    assert await store.suppressed(_OWNER, now=_NOW) == set()
    assert not root.exists()


async def test_settings_read_back_after_restart_and_owner_change(tmp_path):
    root = tmp_path / "状态 # 100%"
    store = UnoState(root)
    preferences = Preferences(
        include_memory=False,
        completion_alerts=True,
        excluded_agent_ids=["lab", "weather"],
        quiet_start=22,
        quiet_end=7,
    )
    assert await store.save_settings(_OWNER, preferences) == preferences
    reopened = UnoState(root)
    assert await reopened.settings(_OWNER) == preferences
    assert await reopened.settings("another") == Preferences()
    await reopened.save_settings("another", Preferences(proactive=False))
    assert await store.settings(_OWNER) == preferences
    assert not (await store.settings("another")).proactive
    assert _OWNER.encode() not in store.path.read_bytes()


async def test_concurrent_writers_preserve_feedback_and_preferences(tmp_path):
    settings = Preferences(excluded_agent_ids=["private"])
    ids = [f"action-{index}" for index in range(20)]
    await asyncio.gather(
        *(
            UnoState(tmp_path).feedback(_OWNER, key, "snooze", now=_NOW)
            for key in ids
        ),
        UnoState(tmp_path).save_settings(_OWNER, settings),
        UnoState(tmp_path).feedback("other", ids[0], "dismiss", now=_NOW),
    )
    store = UnoState(tmp_path)
    assert await store.settings(_OWNER) == settings
    assert await store.suppressed(_OWNER, now=_NOW) == set(ids)
    assert await store.suppressed("other", now=_NOW) == {ids[0]}
    assert await store.suppressed(_OWNER, now=_NOW + 3600) == set()
    assert await store.suppressed("other", now=_NOW + 3600) == {ids[0]}


async def test_stale_settings_cannot_restore_excluded_agents(tmp_path):
    initial = Preferences()
    edit = Preferences(excluded_agent_ids=["private"], include_memory=False)
    store = UnoState(tmp_path)
    await store.save_settings(_OWNER, edit, expected=initial)
    other_window = UnoState(tmp_path)
    # An identical retry after a lost response must still succeed.
    assert (
        await other_window.save_settings(_OWNER, edit, expected=initial)
        == edit
    )
    with pytest.raises(UnoSettingsConflict, match="UNO_SETTINGS_CONFLICT"):
        await other_window.save_settings(
            _OWNER,
            Preferences(completion_alerts=True),
            expected=initial,
        )
    assert await store.settings(_OWNER) == edit


async def test_conflicting_first_write_does_not_break_next_read(tmp_path):
    store = UnoState(tmp_path)
    with pytest.raises(UnoSettingsConflict):
        await store.save_settings(
            _OWNER,
            Preferences(completion_alerts=True),
            expected=Preferences(excluded_agent_ids=["gone"]),
        )
    assert await store.settings(_OWNER) == Preferences()
    desired = Preferences(include_memory=False)
    assert await store.save_settings(_OWNER, desired) == desired


async def test_concurrent_preference_revisions_have_one_winner(tmp_path):
    previous = Preferences()
    changes = [
        Preferences(excluded_agent_ids=["private"]),
        Preferences(proactive=False),
    ]
    results = await asyncio.gather(
        *(
            UnoState(tmp_path).save_settings(_OWNER, edit, expected=previous)
            for edit in changes
        ),
        return_exceptions=True,
    )
    assert sum(isinstance(r, UnoSettingsConflict) for r in results) == 1
    actual = await UnoState(tmp_path).settings(_OWNER)
    assert actual in changes and actual in results


async def test_snooze_deadline_dismiss_and_restore_are_idempotent(tmp_path):
    store = UnoState(tmp_path)
    await store.feedback(_OWNER, "a", "snooze", now=_NOW)
    await store.feedback(_OWNER, "a", "snooze", now=_NOW + 30)
    assert await store.suppressed(_OWNER, now=_NOW + 3599) == {"a"}
    assert await store.suppressed(_OWNER, now=_NOW + 3600) == set()
    await store.feedback(_OWNER, "a", "snooze", now=_NOW + 3600)
    await store.feedback(_OWNER, "b", "snooze", now=_NOW + 3601)
    await store.feedback(_OWNER, "a", "dismiss", now=_NOW + 3602)
    await store.feedback(_OWNER, "a", "snooze", now=_NOW + 3603)
    assert await store.suppressed(_OWNER, now=_NOW + 7205) == {"a"}
    await store.feedback("other", "a", "restore", now=_NOW + 7205)
    assert await store.suppressed(_OWNER, now=_NOW + 7205) == {"a"}
    for _ in range(2):
        await store.feedback(_OWNER, "a", "restore", now=_NOW + 7205)
    assert await store.suppressed(_OWNER, now=_NOW + 7205) == set()
    with closing(sqlite3.connect(store.path)) as db:
        assert db.execute("SELECT count(*) FROM feedback").fetchone() == (0,)


@pytest.mark.parametrize("content", [b"", b"invalid sqlite content"])
async def test_corrupt_store_is_not_overwritten_or_reset(tmp_path, content):
    store = UnoState(tmp_path)
    store.path.write_bytes(content)
    with pytest.raises(UnoStateError, match="UNO_STATE_UNAVAILABLE"):
        await store.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, Preferences())
    with pytest.raises(UnoStateError):
        await store.feedback(_OWNER, "id", "dismiss")
    assert store.path.read_bytes() == content


async def test_incompatible_database_does_not_gain_uno_tables(tmp_path):
    store = UnoState(tmp_path)
    with closing(sqlite3.connect(store.path)) as db:
        db.execute("CREATE TABLE unrelated (name TEXT)")
    original = store.path.read_bytes()
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, Preferences())
    assert store.path.read_bytes() == original


async def test_hard_link_cannot_redirect_feedback_to_another_store(tmp_path):
    original = UnoState(tmp_path / "old")
    await original.save_settings(_OWNER, Preferences(include_memory=False))
    contents = original.path.read_bytes()
    alias = UnoState(tmp_path)
    alias.path.hardlink_to(original.path)
    with pytest.raises(UnoStateError):
        await alias.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await alias.feedback(_OWNER, "notice", "dismiss")
    assert original.path.read_bytes() == contents


def _link_directory(link, target):
    if os.name == "nt":
        import _winapi

        _winapi.CreateJunction(str(target), str(link))
    else:
        link.symlink_to(target, target_is_directory=True)


async def test_state_rejects_private_root_alias_including_windows_junction(
    tmp_path,
):
    protected = UnoState(tmp_path / "protected")
    await protected.save_settings(_OWNER, Preferences(include_memory=False))
    before = protected.path.read_bytes()
    alias = tmp_path / "uno"
    _link_directory(alias, protected.path.parent)
    redirected = UnoState(alias)
    with pytest.raises(UnoStateError):
        await redirected.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await redirected.feedback(_OWNER, "notice", "dismiss")
    assert protected.path.read_bytes() == before


async def test_custom_working_directory_mount_above_uno_remains_valid(
    tmp_path,
):
    destination = tmp_path / "外置盘 # 50%"
    destination.mkdir()
    configured = tmp_path / "mounted-work"
    _link_directory(configured, destination)
    prefs = Preferences(watch_topics=["实验"], excluded_agent_ids=["other"])
    await UnoState(configured / "uno").save_settings(_OWNER, prefs, now=_NOW)
    reopened = UnoState(destination / "uno")
    assert await reopened.settings(_OWNER) == prefs
    assert await reopened.watch_since(_OWNER) == {"实验": _NOW}


@pytest.mark.parametrize("suffix", ["", "-journal", "-wal", "-shm"])
async def test_sqlite_files_and_journals_reject_redirects(tmp_path, suffix):
    protected = tmp_path / "protected"
    protected.write_bytes(b"untouched")
    store = UnoState(tmp_path)
    if suffix:
        await store.save_settings(_OWNER, Preferences(include_memory=False))
    alias = tmp_path / f"uno.sqlite3{suffix}"
    try:
        alias.symlink_to(protected)
    except OSError as exc:
        # Non-developer Windows accounts may lack symlink privileges.
        if getattr(exc, "winerror", None) != 1314:
            raise
        alias.hardlink_to(protected)
    with pytest.raises(UnoStateError):
        await store.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await store.feedback(_OWNER, "example", "dismiss")
    assert protected.read_bytes() == b"untouched"


async def test_orphaned_journal_is_preserved_instead_of_starting_over(
    tmp_path,
):
    store = UnoState(tmp_path)
    journal = tmp_path / "uno.sqlite3-journal"
    journal.write_bytes(b"interrupted recovery")
    with pytest.raises(UnoStateError):
        await store.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, Preferences(watch_topics=["lab"]))
    assert not store.path.exists()
    assert journal.read_bytes() == b"interrupted recovery"


@pytest.mark.parametrize(
    "broken",
    [
        '{"proactive":false}',
        '{"include_memory":"false"}',
        "broken",
        Preferences().model_dump_json(exclude={"watch_topics"}),
        '{"include_memory":false,' + Preferences().model_dump_json()[1:],
    ],
)
async def test_bad_privacy_preferences_fail_closed(tmp_path, broken):
    store = UnoState(tmp_path)
    await store.save_settings(_OWNER, Preferences(include_memory=False))
    with closing(sqlite3.connect(store.path)) as db:
        with db:
            db.execute("UPDATE preferences SET settings = ?", (broken,))
    with pytest.raises(UnoStateError):
        await store.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, Preferences())
    with closing(sqlite3.connect(store.path)) as db:
        assert db.execute("SELECT settings FROM preferences").fetchone() == (
            broken,
        )


async def test_invalid_settings_read_back_rolls_back_write(tmp_path):
    store = UnoState(tmp_path)
    original = Preferences(include_memory=False)
    await store.save_settings(_OWNER, original)
    invalid = original.model_copy(update={"quiet_start": 24})
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, invalid)
    assert await store.settings(_OWNER) == original


async def test_missing_owner_and_invalid_feedback_do_not_create_db(tmp_path):
    store = UnoState(tmp_path)
    with pytest.raises(ValueError):
        await store.settings("  ")
    with pytest.raises(ValueError):
        await store.feedback(_OWNER, "", "dismiss")
    with pytest.raises(ValueError):
        await store.feedback(_OWNER, "item", "snooze", now=float("nan"))
    assert not store.path.exists()


async def test_topic_activation_tracks_owner_and_restarts_only_on_enable(
    tmp_path,
):
    store = UnoState(tmp_path)
    assert not await store.watch_since(_OWNER)
    assert not store.path.exists()
    initial = Preferences(watch_topics=["ＬＡＢ 项目", "青山"])
    await store.save_settings(_OWNER, initial, now=_NOW)
    expected = {"lab 项目": _NOW, "青山": _NOW}
    assert await UnoState(tmp_path).watch_since(_OWNER) == expected
    assert not await store.watch_since("other")
    revised = Preferences(watch_topics=["青山", "Lab  项目", "研究"])
    await store.save_settings(_OWNER, revised, now=_NOW + 5)
    assert await store.watch_since(_OWNER) == {**expected, "研究": _NOW + 5}
    removed = Preferences(watch_topics=["研究", "青山"])
    await store.save_settings(_OWNER, removed, now=_NOW + 10)
    assert await store.watch_since(_OWNER) == {
        "研究": _NOW + 5,
        "青山": _NOW,
    }
    with pytest.raises(UnoSettingsConflict):
        await store.save_settings(
            _OWNER,
            initial,
            expected=revised,
            now=_NOW + 11,
        )
    assert "lab 项目" not in await store.watch_since(_OWNER)
    disabled = Preferences(watch_topics=["研究", "青山"], proactive=False)
    await store.save_settings(_OWNER, disabled, now=_NOW + 12)
    assert await store.watch_since(_OWNER) == {}
    await store.save_settings(_OWNER, removed, now=_NOW + 20)
    assert await store.watch_since(_OWNER) == {
        "研究": _NOW + 20,
        "青山": _NOW + 20,
    }


def _v1_store(store: UnoState, raw: str) -> None:
    """Create the exact initial schema with one suppressed notice."""
    owner = hashlib.sha256(_OWNER.encode("utf-8")).hexdigest()
    with closing(sqlite3.connect(store.path)) as db:
        with db:
            db.execute("PRAGMA application_id=0x554E4F31")
            db.execute("PRAGMA user_version=1")
            db.execute(
                "CREATE TABLE preferences (owner TEXT PRIMARY KEY, "
                "settings TEXT NOT NULL)",
            )
            db.execute(
                "CREATE TABLE feedback (owner TEXT NOT NULL, "
                "notice TEXT NOT NULL, expires REAL NOT NULL, "
                "PRIMARY KEY (owner, notice)) WITHOUT ROWID",
            )
            db.execute("INSERT INTO preferences VALUES (?, ?)", (owner, raw))
            db.execute(
                "INSERT INTO feedback VALUES (?, ?, ?)",
                (owner, "earlier", _NOW + 3600),
            )


async def test_first_watch_upgrades_complete_v1_state_and_keeps_feedback(
    tmp_path,
):
    store = UnoState(tmp_path)
    original = Preferences(include_memory=False, excluded_agent_ids=["lab"])
    _v1_store(store, original.model_dump_json(exclude={"watch_topics"}))
    before = store.path.read_bytes()
    assert await store.settings(_OWNER) == original
    assert not await store.watch_since(_OWNER)
    assert store.path.read_bytes() == before
    updated = original.model_copy(update={"watch_topics": ["Build"]})
    await store.save_settings(_OWNER, updated, expected=original, now=_NOW)
    reopened = UnoState(tmp_path)
    assert await reopened.watch_since(_OWNER) == {"build": _NOW}
    assert await reopened.suppressed(_OWNER, now=_NOW) == {"earlier"}
    assert await reopened.settings(_OWNER) == updated
    with closing(sqlite3.connect(store.path)) as db:
        assert db.execute("PRAGMA user_version").fetchone()[0] == 2


async def test_partial_v1_migration_aborts_without_replacing_privacy(
    tmp_path,
):
    store = UnoState(tmp_path)
    _v1_store(store, '{"include_memory":false}')
    before = store.path.read_bytes()
    with pytest.raises(UnoStateError):
        await store.settings(_OWNER)
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, Preferences(watch_topics=["nova"]))
    assert store.path.read_bytes() == before


@pytest.mark.parametrize(
    "invalid",
    [
        "{}",
        "[]",
        '{"nova":true}',
        '{"other":10}',
        '{"nova":-1}',
        '{"nova":10,"nova":1}',
        '{"nova":NaN}',
        "[" * 11000,
    ],
    ids=[
        "missing",
        "array",
        "boolean",
        "foreign",
        "negative",
        "duplicate",
        "nan",
        "recursive",
    ],
)
async def test_damaged_topic_activation_never_replays_old_work(
    tmp_path,
    invalid,
):
    store = UnoState(tmp_path)
    prefs = Preferences(watch_topics=["Nova"])
    await store.save_settings(_OWNER, prefs, now=_NOW)
    with closing(sqlite3.connect(store.path)) as db:
        with db:
            db.execute("UPDATE preferences SET watch_since=?", (invalid,))
    before = store.path.read_bytes()
    with pytest.raises(UnoStateError):
        await store.watch_since(_OWNER)
    with pytest.raises(UnoStateError):
        await store.save_settings(_OWNER, prefs, now=_NOW + 10)
    assert store.path.read_bytes() == before
