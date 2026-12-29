# -*- coding: utf-8 -*-
"""Durable repeat approvals against mounted Uno API and SQLite storage."""

import asyncio
import json
import time
from uuid import uuid4

from plugins.bundle.uno.core import mission_tools, scope
from plugins.bundle.uno.core.mission_schedule import Schedules
from plugins.bundle.uno.core.review_models import ReviewError
from plugins.bundle.uno.core.service import Owner, UnoService
from plugins.bundle.uno.core.state import UnoState


def _runner(console, tmp_path, owner=None):
    return Schedules(
        UnoService(
            owner or Owner("default", authenticated=False),
            console.app.state.multi_agent_manager,
            UnoState(tmp_path / "uno"),
        ),
    )


async def _parent(console, kind="research"):
    console.app.state.uno_watch_monitor = object()
    api = console.api
    revision = (await api.get("missions")).json()["scope_revision"]
    body = {
        "request_id": uuid4().hex,
        "scope_revision": revision,
        "goal": "每期项目汇总",
        "steps": [{"kind": kind, "instruction": "岩心", "agent_id": "lab"}],
    }
    response = await api.post("missions", json=body)
    assert response.status_code == 200, response.text
    url = "missions/" + body["request_id"]
    receipt = (await api.get(url)).json()
    assert receipt["status"] == "completed"
    return url, {
        "frequency": "daily",
        "at": int(time.time()) + 300,
        "version": 0,
        "job_version": receipt["version"],
        "scope_revision": receipt["scope_revision"],
    }


def _model(console, name):
    path = console.workspaces["lab"].workspace_dir / "agent.json"
    data = json.loads(path.read_text(encoding="utf-8"))
    data["active_model"] = {"provider_id": "schedule-test", "model": name}
    path.write_text(json.dumps(data), encoding="utf-8")


async def test_schedule_restarts_and_claims_each_due_time_once(
    console,
    tmp_path,
    monkeypatch,
):
    api = console.api
    url, command = await _parent(console)
    endpoint = url + "/schedule"
    assert (await api.get(endpoint)).json()["frequency"] == "off"
    saved = await api.post(endpoint, json=command)
    assert saved.status_code == 200
    assert saved.json()["version"] == 1
    assert (await api.post(endpoint, json=command)).status_code == 409
    # Restart the service (including the ephemeral revision-signing key).
    monkeypatch.setattr(scope, "_PROCESS_KEY", b"new-process-key")
    current = (await api.get(endpoint)).json()
    assert current["scope_revision"] != command["scope_revision"]
    now = command["at"] + 2 * 86400 + 1
    other = _runner(console, tmp_path, Owner("another", authenticated=True))
    await other.tick(lambda: True, now)
    assert not await other.store.entries()
    await asyncio.gather(
        _runner(console, tmp_path).tick(lambda: True, now),
        _runner(console, tmp_path).tick(lambda: True, now),
    )
    await _runner(console, tmp_path).tick(lambda: True, now)
    rule = (await api.get(endpoint)).json()
    assert rule["frequency"] == "daily"
    assert rule["at"] == command["at"] + 3 * 86400
    listing = (await api.get("missions")).json()["missions"]
    assert [r["next_run"] for r in listing if r["next_run"]] == [rule["at"]]
    assert rule["version"] == 2
    child = (await api.get("missions/" + rule["last_id"])).json()
    assert child["status"] == "completed"
    assert "孔隙度" in child["steps"][0]["output"]
    assert len((await api.get("missions")).json()["missions"]) == 2
    once = {**command, "version": 2, "frequency": "once"}
    assert (await api.post(endpoint, json=once)).status_code == 409
    once["scope_revision"] = rule["scope_revision"]
    assert (await api.post(endpoint, json=once)).status_code == 200
    await _runner(console, tmp_path).tick(lambda: True, now)
    row = (await api.get(endpoint)).json()
    assert row["frequency"] == "off" and row["last_id"] != rule["last_id"]
    assert len((await api.get("missions")).json()["missions"]) == 3


async def test_schedule_archive_disables_rule_and_never_revives_on_restore(
    console,
    tmp_path,
):
    api = console.api
    url, command = await _parent(console)
    endpoint = url + "/schedule"
    assert (await api.post(endpoint, json=command)).status_code == 200
    for op in ("archive", "restore"):
        version = (await api.get(url)).json()["version"]
        response = await api.post(
            url + "/actions",
            json={"version": version, "action": op},
        )
        assert response.status_code == 200
        row = (await api.get(endpoint)).json()
        assert row["frequency"] == "off" and row["at"] is None
        assert row["version"] == 2
    await _runner(console, tmp_path).tick(lambda: True, command["at"])
    assert len((await api.get("missions")).json()["missions"]) == 1


async def test_schedule_stops_on_model_or_permission_change_before_send(
    console,
    tmp_path,
    monkeypatch,
):
    api = console.api
    sends = []
    alter = False

    async def infer(_system, data, verify, **_):
        if alter:
            _model(console, "unapproved-during-call")
        await verify()
        sends.append(data)
        return "完成"

    monkeypatch.setattr(mission_tools, "infer", infer)
    _model(console, "approved")
    url, command = await _parent(console, "write")
    command["allow_model"] = True
    endpoint = url + "/schedule"
    assert (await api.post(endpoint, json=command)).status_code == 200
    _model(console, "changed-before-run")
    runner = _runner(console, tmp_path)
    await runner.tick(lambda: True, command["at"])
    rule = (await api.get(endpoint)).json()
    assert rule["code"] == "UNO_SCHEDULE_CHANGED"
    assert rule["frequency"] == "off" and not rule["last_id"]
    _model(console, "approved")
    command["version"] = rule["version"]
    assert (await api.post(endpoint, json=command)).status_code == 200
    # A changed directory, even without a model change, revokes the scope.
    qa = console.profiles.pop("qa")
    await runner.tick(lambda: True, command["at"])
    console.profiles["qa"] = qa
    rule = (await api.get(endpoint)).json()
    assert rule["code"] == "UNO_SCHEDULE_CHANGED"
    assert rule["frequency"] == "off" and not rule["last_id"]
    command["version"] = rule["version"]
    assert (await api.post(endpoint, json=command)).status_code == 200
    alter = True
    await runner.tick(lambda: True, command["at"])
    stopped = (await api.get(endpoint)).json()
    assert stopped["code"] == "UNO_SCHEDULE_CHANGED"
    assert stopped["frequency"] == "off" and stopped["last_id"]
    child = (await api.get("missions/" + stopped["last_id"])).json()
    assert child["steps"][0]["code"] == "UNO_MISSION_SCHEDULE_CHANGED"
    assert len(sends) == 1


async def test_schedule_requires_model_consent_and_blocks_failed_predecessors(
    console,
    tmp_path,
    monkeypatch,
):
    api = console.api
    calls = []

    async def infer(_system, data, verify, **_):
        await verify()
        calls.append(data)
        if len(calls) > 1:
            raise ReviewError(503, "UNO_MISSION_MODEL_UNAVAILABLE")
        return "已完成"

    monkeypatch.setattr(mission_tools, "infer", infer)
    _model(console, "approved")
    url, command = await _parent(console, "write")
    endpoint = url + "/schedule"
    rejected = await api.post(endpoint, json=command)
    assert rejected.status_code == 422
    assert rejected.json()["detail"]["reason"] == "UNO_SCHEDULE_MODEL_CONFIRM"
    command.update(allow_model=True, frequency="weekly")
    for invalid in (1, int(time.time()) + 367 * 86400):
        response = await api.post(endpoint, json={**command, "at": invalid})
        assert response.json()["detail"]["reason"] == "UNO_SCHEDULE_TIME"
    saved = await api.post(endpoint, json=command)
    assert saved.status_code == 200
    runner = _runner(console, tmp_path)
    await runner.tick(lambda: False, command["at"])
    await runner.tick(lambda: True, command["at"] - 1)
    assert len(calls) == 1
    await runner.tick(lambda: True, command["at"])
    row = (await api.get(endpoint)).json()
    assert row["at"] == command["at"] + 7 * 86400
    assert len(calls) == 2
    await runner.tick(lambda: True, row["at"])
    stopped = (await api.get(endpoint)).json()
    assert stopped["frequency"] == "off"
    assert stopped["code"] == "UNO_SCHEDULE_PREVIOUS"
    assert stopped["last_id"] == row["last_id"]
    assert len(calls) == 2
