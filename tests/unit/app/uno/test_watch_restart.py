# -*- coding: utf-8 -*-
"""Revalidate applied watches across a backend restart."""

import asyncio
import json
import os
import sqlite3
import subprocess
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from plugins.bundle.uno.core import scope, sources
from plugins.bundle.uno.core.action_store import ActionStale
from plugins.bundle.uno.core.service import Owner, UnoService
from plugins.bundle.uno.core.state import UnoState
from qwenpaw.app.workspace_registry import WorkspaceRegistry
from qwenpaw.config.config import AgentProfileRef


async def _issue(api, topic):
    response = await api.post("ask", json={"question": "Track " + topic})
    assert response.is_success
    return response.json()["action"]["id"]


async def _restarted(root, applied, pending, first_revision):
    profiles = {
        key: AgentProfileRef(id=key, workspace_dir=str(root / key))
        for key in ("qa", "lab")
    }
    sources.load_config = lambda: SimpleNamespace(
        agents=SimpleNamespace(profiles=profiles),
    )
    owner = Owner("default", authenticated=False)
    state = UnoState(root / "uno")
    service = UnoService(owner, WorkspaceRegistry(), state)
    live = await service.watches.receipt(applied)
    assert live.action.status == "applied"
    assert live.scope_revision != first_revision
    assert live.action.proposed_scope_revision == live.scope_revision
    assert await service.watches.receipt(applied, "confirm") == live
    for step in (None, "confirm"):
        with pytest.raises(ActionStale):
            await service.watches.receipt(pending, step)
    undone = await service.watches.receipt(applied, "undo")
    assert undone.action.status == "undone"
    assert undone.previous_scope_revision == live.scope_revision
    assert undone.scope_revision == live.previous_scope_revision
    assert await service.watches.receipt(applied, "undo") == undone
    assert not (await state.settings(owner.scope)).watch_topics


async def test_new_process_recovers_only_the_verified_watch(
    console,
    tmp_path,
):
    api = console.api
    applied = await _issue(api, "Atlas")
    confirmed = await api.post(f"actions/{applied}/confirm", json={})
    assert confirmed.is_success
    pending = await _issue(api, "Bravo")
    env = {**os.environ, "PYTHONPATH": os.pathsep.join(sys.path)}
    # A real second interpreter gets its own scope secret. It independently
    # reloads the two profiles from disk and reopens the same SQLite file.
    result = await asyncio.to_thread(
        subprocess.run,
        [
            sys.executable,
            "-B",
            __file__,
            str(tmp_path),
            applied,
            pending,
            confirmed.json()["scope_revision"],
        ],
        env=env,
        capture_output=True,
        text=True,
        timeout=90,
        check=False,
    )
    assert result.returncode == 0, result.stderr
    assert not (await api.get("settings")).json()["preferences"][
        "watch_topics"
    ]


@pytest.mark.parametrize(
    "change",
    ["directory", "settings", "activation", "legacy", "paused"],
)
async def test_rotated_scope_rejects_watches_without_the_original_proof(
    console,
    tmp_path,
    monkeypatch,
    change,
):
    api = console.api
    if change == "paused":
        prefs = (await api.get("settings")).json()["preferences"]
        body = {
            "expected": prefs,
            "preferences": {**prefs, "proactive": False},
        }
        assert (await api.put("settings", json=body)).is_success
    action = await _issue(api, "Atlas")
    path = f"actions/{action}"
    assert (await api.post(path + "/confirm", json={})).is_success
    monkeypatch.setattr(scope, "_PROCESS_KEY", os.urandom(32))
    if change == "directory":
        console.profiles.pop("lab")
    if change in {"settings", "activation", "legacy"}:
        # An old writer doesn't know about the actions table. A matching
        # label never authorizes a stale receipt against its newer activation.
        with sqlite3.connect(tmp_path / "uno" / "uno.sqlite3") as db:
            if change == "legacy":
                db.execute("DROP TABLE applied_watch")
            elif change == "activation":
                starts = json.loads(
                    db.execute(
                        "SELECT watch_since FROM preferences",
                    ).fetchone()[0],
                )
                starts["atlas"] += 1
                db.execute(
                    "UPDATE preferences SET watch_since=?",
                    (json.dumps(starts),),
                )
            else:
                prefs = json.loads(
                    db.execute("SELECT settings FROM preferences").fetchone()[
                        0
                    ],
                )
                prefs["include_memory"] = False
                db.execute(
                    "UPDATE preferences SET settings=?",
                    (json.dumps(prefs),),
                )
    assert (await api.get(path)).status_code == 409
    assert (await api.post(path + "/undo", json={})).status_code == 409
    assert (await api.get("settings")).json()["preferences"][
        "watch_topics"
    ] == ["Atlas"]


if __name__ == "__main__":
    asyncio.run(_restarted(Path(sys.argv[1]), *sys.argv[2:]))
