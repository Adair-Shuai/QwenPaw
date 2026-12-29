# -*- coding: utf-8 -*-
"""Persistent topic overlays tested on real Uno missions and schedules."""

import asyncio
import json
import sqlite3
import time
from uuid import uuid4

from plugins.bundle.uno.core import mission_tools
from plugins.bundle.uno.core.mission_schedule import Schedules
from plugins.bundle.uno.core.mission_store import MissionStore
from plugins.bundle.uno.core.projects import Projects
from plugins.bundle.uno.core.service import Owner, UnoService
from plugins.bundle.uno.core.state import UnoState


def _service(console, tmp_path, name="default"):
    return UnoService(
        Owner(name, authenticated=name != "default"),
        console.app.state.multi_agent_manager,
        UnoState(tmp_path / "uno"),
    )


async def _create(console, goal, topic="岩心", agent="lab", **fields):
    console.app.state.uno_watch_monitor = object()
    api = console.api
    scope = (await api.get("missions")).json()["scope_revision"]
    body = {
        "request_id": uuid4().hex,
        "goal": goal,
        "scope_revision": scope,
        "steps": [
            {
                "agent_id": agent,
                "instruction": topic or "拟文",
                "kind": "research" if topic else "write",
            },
        ],
        **fields,
    }
    response = await api.post("missions", json=body)
    assert response.status_code == 200, response.text
    return body


async def _board(api):
    response = await api.get("projects")
    assert response.status_code == 200, response.text
    data = response.json()
    by_topic = {p["topic"]: p for p in data["projects"]}
    assert len(by_topic) == len(data["projects"])
    return data["scope_revision"], by_topic


def _edit(revision, project, **changes):
    return {
        "scope_revision": revision,
        "version": project["version"],
        **changes,
    }


def _move(revision, source, dest, job):
    return _edit(
        revision,
        source,
        mission_id=job,
        to_id=dest["id"],
        target_version=dest["version"],
    )


def _url(row):
    return "projects/" + row["id"]


def _assert_code(response, code="UNO_PROJECT_STALE", status=409):
    assert response.status_code == status, response.text
    assert response.json()["detail"]["reason"] == code


async def test_project_groups_legacy_and_scheduled_jobs_without_copying_output(
    console,
    tmp_path,
    monkeypatch,
):
    api = console.api
    _, empty = await _board(api)
    assert not empty and not (tmp_path / "uno/uno.sqlite3").exists()

    async def infer(_system, _data, verify, **_):
        await verify()
        return "不可复制的交付正文"

    monkeypatch.setattr(mission_tools, "infer", infer)
    first = await _create(console, "查验「青山项目」地质记录")
    second = await _create(console, "第二份材料", "青山项目", agent="qa")
    independent = await _create(console, "全目标保留", topic=None)
    revision, rows = await _board(api)
    assert set(rows) == {"青山项目", "全目标保留"}
    target = rows["青山项目"]
    assert target["mission_ids"] == [second["request_id"], first["request_id"]]
    assert "不可复制的交付正文" not in str(rows)
    bound = await _create(console, "不同主题", project_id=target["id"])
    replay = await api.post("missions", json=bound)
    assert replay.status_code == 200
    wrong = {**bound, "project_id": rows["全目标保留"]["id"]}
    _assert_code(
        await api.post("missions", json=wrong),
        "UNO_MISSION_CONFLICT",
    )
    missing = {**bound, "request_id": uuid4().hex, "project_id": uuid4().hex}
    _assert_code(
        await api.post("missions", json=missing),
        "UNO_PROJECT_NOT_FOUND",
        404,
    )
    url = "missions/" + bound["request_id"]
    job = (await api.get(url)).json()
    at = int(time.time()) + 300
    saved = await api.post(
        url + "/schedule",
        json={
            "frequency": "once",
            "scope_revision": revision,
            "version": 0,
            "job_version": job["version"],
            "at": at,
        },
    )
    assert saved.status_code == 200
    await Schedules(_service(console, tmp_path)).tick(lambda: True, at)
    child = (await api.get(url + "/schedule")).json()["last_id"]
    _, current = await _board(api)
    assert set(current) == set(rows)
    ids = current["青山项目"]["mission_ids"]
    assert ids[:2] == [child, bound["request_id"]]
    assert len(ids) == 4 and independent["request_id"] not in ids
    with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
        raw = db.execute("SELECT payload FROM missions").fetchall()
        assert len(raw) == 5
        assert all("project_id" not in json.loads(r[0])["plan"] for r in raw)
        links = db.execute("SELECT * FROM uno_project_links").fetchall()
        assert "不可复制的交付正文" not in str(links)


async def test_project_updates_archive_and_notes_are_versioned_and_replay_safe(
    console,
    tmp_path,
):
    api = console.api
    body = await _create(console, "查验记录")
    revision, rows = await _board(api)
    row = rows["岩心"]
    endpoint = _url(row)
    patch = _edit(revision, row, title="   标题   ", goal="长期目标", notes="初始")
    response = await api.post(endpoint, json=patch)
    assert response.status_code == 200, response.text
    updated = response.json()["projects"][0]
    assert updated["title"] == "标题" and updated["topic"] == "岩心"
    assert updated["version"] == row["version"] + 1
    _assert_code(await api.post(endpoint, json={**patch, "goal": "旧窗口"}))
    append = _edit(revision, updated, append_note="  补充材料 ")
    pair = await asyncio.gather(
        api.post(endpoint, json=append),
        api.post(endpoint, json=append),
    )
    assert all(item.status_code == 200 for item in pair)
    fresh = pair[0].json()["projects"][0]
    assert fresh["notes"] == "初始\n补充材料" and fresh["goal"] == "长期目标"
    assert pair[1].json()["projects"][0] == fresh
    reloaded = await Projects(_service(console, tmp_path)).listing()
    assert reloaded.projects[0].model_dump() == fresh
    for invalid in (
        {},
        {"title": "  "},
        {"notes": "", "append_note": "甲"},
        {"archived": "false"},
    ):
        rejected = await api.post(
            endpoint,
            json=_edit(revision, fresh, **invalid),
        )
        assert rejected.status_code == 422
    archive = _edit(revision, fresh, archived=True, notes="修改后")
    archived = (await api.post(endpoint, json=archive)).json()["projects"][0]
    assert archived["archived"] and archived["notes"] == "修改后"
    assert archived["mission_ids"] == [body["request_id"]]
    command = _edit(revision, archived, title="不应覆盖")
    _assert_code(
        await api.post(endpoint, json=command),
        "UNO_PROJECT_ARCHIVED",
    )
    restored = await api.post(
        endpoint,
        json=_edit(revision, archived, archived=False),
    )
    current = restored.json()["projects"][0]
    assert not current["archived"] and current["title"] == "标题"
    assert current["notes"] == "修改后"
    filled = await api.post(
        endpoint,
        json=_edit(revision, current, notes="甲" * 12000),
    )
    full = filled.json()["projects"][0]
    overflow = _edit(revision, full, append_note="不应截断")
    _assert_code(
        await api.post(endpoint, json=overflow),
        "UNO_PROJECT_NOTES_LIMIT",
        422,
    )
    assert (await _board(api))[1]["岩心"] == full
    mission = (await api.get("missions/" + body["request_id"])).json()
    assert not mission["archived"] and "孔隙度" in mission["steps"][0]["output"]


async def test_project_move_preserves_empty_source_and_rejects_stale_targets(
    console,
):
    api = console.api
    body = await _create(console, "「甲」")
    await _create(console, "「乙」", agent="qa")
    revision, rows = await _board(api)
    a, b = rows["甲"], rows["乙"]
    job = body["request_id"]
    endpoint = _url(a) + "/move"
    old = _move(revision, a, b, job)
    assert (
        await api.post(_url(b), json=_edit(revision, b, title="新乙"))
    ).status_code == 200
    _assert_code(await api.post(endpoint, json=old))
    _, rows = await _board(api)
    move = _move(revision, a, rows["乙"], job)
    moved = await api.post(endpoint, json=move)
    assert moved.status_code == 200
    assert (await api.post(endpoint, json=move)).json() == moved.json()
    _, rows = await _board(api)
    assert rows["甲"]["mission_ids"] == [] and rows["乙"]["title"] == "新乙"
    assert rows["乙"]["mission_ids"].count(job) == 1
    assert (await api.post("missions", json=body)).status_code == 200
    note = _edit(revision, rows["甲"], notes="原专家的受限资料")
    assert (await api.post(_url(a), json=note)).status_code == 200
    original = console.profiles.pop("lab")
    await _create(console, "「甲」重名任务", agent="qa")
    _, reduced = await _board(api)
    assert reduced["甲"]["notes"] == ""
    console.profiles["lab"] = original
    _, rows = await _board(api)
    assert rows["甲"]["notes"] == "原专家的受限资料"
    undo = _move(revision, rows["乙"], rows["甲"], job)
    assert (await api.post(_url(b) + "/move", json=undo)).status_code == 200
    _assert_code(await api.post(endpoint, json=move))
    _, rows = await _board(api)
    assert rows["甲"]["mission_ids"].count(job) == 1
    assert job not in rows["乙"]["mission_ids"]


async def test_project_revocation_hides_metadata_links_and_foreign_owners(
    console,
    tmp_path,
):
    api = console.api
    visible = await _create(console, "「共享」实验")
    hidden = await _create(console, "「共享」复核", agent="qa")
    await _create(console, "「仅复核可见」", agent="qa")
    revision, rows = await _board(api)
    project = rows["共享"]
    update = _edit(revision, project, title="自定义秘密", notes="原始摘录")
    assert (await api.post(_url(project), json=update)).status_code == 200
    bound = await _create(console, "独立归属", project_id=rows["仅复核可见"]["id"])
    other = Projects(_service(console, tmp_path, "another"))
    assert not (await other.listing()).projects
    original = console.profiles.pop("qa")
    new_revision, reduced = await _board(api)
    assert set(reduced) == {"共享", "岩心"}
    assert reduced["共享"]["mission_ids"] == [visible["request_id"]]
    assert reduced["岩心"]["mission_ids"] == [bound["request_id"]]
    for secret in ("自定义秘密", "原始摘录", "仅复核可见", hidden["request_id"]):
        assert secret not in str(reduced)
    for rev in (revision, new_revision):
        edit = _edit(rev, reduced["共享"], title="不应覆盖")
        _assert_code(
            await api.post(_url(project), json=edit),
            "UNO_PROJECT_SCOPE_CHANGED",
        )
    console.profiles["qa"] = original
    _, restored = await _board(api)
    assert restored["共享"]["notes"] == "原始摘录"
    assert bound["request_id"] in restored["仅复核可见"]["mission_ids"]


async def test_project_rechecks_owner_and_writes_before_returning(
    console,
    tmp_path,
    monkeypatch,
):
    api = console.api
    await _create(console, "「安全」")
    revision, rows = await _board(api)
    row = rows["安全"]
    command = _edit(revision, row, append_note="本次记录")
    denied = await api.post(
        _url(row),
        json=command,
        headers={"X-QwenPaw-PawApp-Scope": "foreign"},
    )
    assert denied.status_code == 403
    original = MissionStore.transact

    async def superseded(store, fn, *args, **kwargs):
        result = await original(store, fn, *args, **kwargs)
        if fn.__name__ == "_apply":
            with sqlite3.connect(tmp_path / "uno/uno.sqlite3") as db:
                raw = db.execute(
                    "SELECT payload FROM uno_projects",
                ).fetchone()[0]
                record = json.loads(raw)
                record["version"] += 1
                record["notes"] = "其他窗口"
                db.execute(
                    "UPDATE uno_projects SET payload=?",
                    (json.dumps(record),),
                )
        return result

    with monkeypatch.context() as patch:
        patch.setattr(MissionStore, "transact", superseded)
        _assert_code(await api.post(_url(row), json=command))
    _, current = await _board(api)
    assert current["安全"]["notes"] == "其他窗口"
