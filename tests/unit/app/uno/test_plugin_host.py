# -*- coding: utf-8 -*-
"""Test the real plugin registry and the developer branch's transcript API."""

import asyncio
import json
from pathlib import Path

import pytest

from plugins.bundle.uno.bridge.tasks import task_store
from plugins.bundle.uno.plugin import plugin
from qwenpaw.app import routers
from qwenpaw.bundled_plugin_policy import eligible_bundled_source
from qwenpaw.plugins.api import PluginApi
from qwenpaw.plugins.registry import PluginRegistry
from qwenpaw.schemas import Message, Role, TextContent


def test_uno_remains_an_independent_general_extension():
    root = Path(__file__).resolve().parents[4] / "plugins" / "bundle"
    directory = root / "uno"
    manifest = json.loads((directory / "plugin.json").read_text("utf-8"))
    assert manifest["id"] == "uno" and manifest["type"] == "general"
    assert not eligible_bundled_source(root, manifest)
    for entry in ("frontend", "backend"):
        target = (directory / manifest["entry"][entry]).resolve()
        assert directory.resolve() in target.parents and target.is_file()


async def test_disabled_and_native_hosts_do_not_leave_a_shadow_router(
    console,
    monkeypatch,
):
    registry = PluginRegistry()
    api = PluginApi("uno", {})
    api.set_registry(registry)
    assert (await console.api.get("settings")).status_code == 200
    registry.drop_http_router("uno", "/uno")
    assert (await console.api.get("settings")).status_code == 404
    with monkeypatch.context() as context:
        context.setattr(routers, "uno_router", object(), raising=False)
        plugin.register(api)
        assert (await console.api.get("settings")).status_code == 404
    plugin.register(api)
    assert (await console.api.get("settings")).status_code == 200
    (registered,) = registry.get_http_router_registrations()
    assert registered.plugin_id == "uno" and registered.prefix == "/uno"
    assert registered.routes
    response = await console.api.post("ask", json={"question": "查找岩心"})
    assert response.status_code == 200 and response.json()["items"]


async def test_reports_real_receipt_capability_without_claiming_success(
    console,
):
    for endpoint in ("overview", "settings"):
        response = await console.api.get(endpoint)
        assert response.status_code == 200
        assert response.json()["task_receipts"] is (task_store is not None)
    response = await console.api.post(
        "ask",
        json={"question": "哪些后台任务已完成？"},
    )
    assert response.status_code == 200
    answer = response.json()
    assert not answer["items"]
    expected = "没有查到已完成的后台任务" if task_store is not None else "没有可核验归属的后台任务完成回执"
    assert expected in answer["answer"]


def _turn(console, agent, status, *, foreign=False):
    store = console.workspaces[agent].transcript_store
    turn = {
        "session_id": f"other-{agent}" if foreign else f"private-{agent}",
        "user_id": "stranger" if foreign else "default",
        "channel": "console",
        "turn_id": f"new-{status}",
    }
    store.start_turn(**turn)
    store.upsert_message(
        **turn,
        ordinal=0,
        message=Message(
            id=f"response-{status}",
            role=Role.ASSISTANT,
            content=[TextContent(text="这是来自复查的结论。")],
        ),
    )
    store.finish_turn(**turn, status=status)


async def test_failed_turn_alert_is_actionable_and_snoozable_without_tasks(
    console,
):
    api = console.api
    assert (await api.get("attention")).json()["count"] == 0
    _turn(console, "lab", "failed", foreign=True)
    assert (await api.get("attention")).json()["count"] == 0
    _turn(console, "lab", "failed")
    assert (await api.get("attention")).json()["count"] == 1
    (failure,) = (await api.get("overview")).json()["attention"]
    assert failure["kind"] == "failed"
    assert failure["evidence"]["chat_id"] == "chat-lab"
    url = f"attention/{failure['id']}/feedback"
    assert (await api.post(url, json={"action": "snooze"})).status_code == 204
    assert (await api.get("attention")).json()["count"] == 0
    assert (await api.post(url, json={"action": "dismiss"})).status_code == 409
    query = await api.post("ask", json={"question": "有哪些失败的工作？"})
    assert query.status_code == 200
    assert any(
        item["chat_id"] == "chat-lab" and item["state"] == "failed"
        for item in query.json()["items"]
    )


async def test_watches_real_new_completed_turns_only_and_keeps_links(console):
    api = console.api
    prefs = (await api.get("settings")).json()["preferences"]
    response = await api.put(
        "settings",
        json={
            "expected": prefs,
            "preferences": {**prefs, "watch_topics": ["岩心", "独立"]},
        },
    )
    assert response.status_code == 200
    assert not (await api.get("overview")).json()["attention"]
    _turn(console, "lab", "completed")
    _turn(console, "qa", "completed")
    assert (await api.get("attention")).json()["count"] == 2
    notices = (await api.get("overview")).json()["attention"]
    assert {item["kind"] for item in notices} == {"update"}
    assert {
        (item["topic"], item["evidence"]["chat_id"]) for item in notices
    } == {("岩心", "chat-lab"), ("独立", "chat-qa")}
    query = await api.post("ask", json={"question": "关注的项目有新进展吗？"})
    assert query.status_code == 200
    assert {item["chat_id"] for item in query.json()["items"]} == {
        "chat-lab",
        "chat-qa",
    }
    focused = await api.post("ask", json={"question": "我关注的岩心有变化吗？"})
    assert focused.status_code == 200
    assert [item["chat_id"] for item in focused.json()["items"]] == [
        "chat-lab",
    ]


async def test_watch_checks_without_a_page_and_rechecks_current_sources(
    console,
    tmp_path,
    monkeypatch,
):
    from plugins.bundle.uno.core import sources
    from plugins.bundle.uno.core.state import UnoState
    from plugins.bundle.uno.core.watch_loop import WatchMonitor

    monitor = WatchMonitor()
    console.app.state.uno_watch_monitor = monitor
    manager = console.app.state.multi_agent_manager
    state = UnoState(tmp_path / "uno")
    with monkeypatch.context() as patch:
        patch.setattr(
            sources,
            "collect",
            lambda *a, **k: pytest.fail("idle scan"),
        )
        await monitor.check(manager, state)
    assert monitor.last is None and not state.path.exists()
    api = console.api
    prefs = (await api.get("settings")).json()["preferences"]
    watching = {**prefs, "watch_topics": ["岩心", "独立"]}
    saved = await api.put(
        "settings",
        json={"expected": prefs, "preferences": watching},
    )
    assert saved.status_code == 200
    _turn(console, "lab", "completed")
    _turn(console, "qa", "completed", foreign=True)
    real_collect = sources.collect

    async def only_metadata(*args, owner, **kwargs):
        assert kwargs["metadata_only"] and not kwargs["include_approvals"]
        return await real_collect(*args, owner=owner, **kwargs)

    with monkeypatch.context() as patch:
        patch.setattr(sources, "collect", only_metadata)
        await monitor.check(manager, state)
    result = (await api.get("overview")).json()
    receipt = result["watch_check"]
    assert receipt["checked_at"] > 0 and receipt["matched"] == 1
    assert receipt["topics"] == watching["watch_topics"]
    assert receipt["limited"] is False

    async def partial_collect(*args, owner, **kwargs):
        snapshot = await real_collect(*args, owner=owner, **kwargs)
        snapshot.limited = True
        snapshot.activities.clear()
        return snapshot

    with monkeypatch.context() as patch:
        patch.setattr(sources, "collect", partial_collect)
        partial = (await api.get("overview")).json()["watch_check"]
        assert partial["matched"] == 0 and partial["limited"] is True
    assert (await api.get("overview?agent_id=qa")).json()[
        "watch_check"
    ] is None
    assert "岩心" not in repr(monitor.last.matches)
    notice = next(n for n in result["attention"] if n["kind"] == "update")
    assert (
        await api.post(
            f"attention/{notice['id']}/feedback",
            json={"action": "dismiss"},
        )
    ).status_code == 204
    assert (await api.get("overview")).json()["watch_check"]["matched"] == 0
    assert (
        await api.put(
            "settings",
            json={"expected": watching, "preferences": prefs},
        )
    ).status_code == 200
    assert (await api.get("overview")).json()["watch_check"] is None
    assert (
        await api.put(
            "settings",
            json={"expected": prefs, "preferences": watching},
        )
    ).status_code == 200
    assert (await api.get("overview")).json()["watch_check"] is None


async def test_watch_retries_an_interrupted_cycle_and_stops_on_unload(
    console,
    monkeypatch,
    tmp_path,
):
    from plugins.bundle.uno.core.watch_loop import WatchMonitor
    from plugins.bundle.uno.core.state import UnoState

    monitor = WatchMonitor()
    calls = []
    recovered = asyncio.Event()
    original = monitor.check

    async def interrupted(manager, state):
        calls.append(1)
        if len(calls) == 1:
            raise OSError("temporary failure")
        await original(manager, state)
        recovered.set()

    monkeypatch.setattr(monitor, "check", interrupted)
    task = asyncio.create_task(
        monitor.run(
            console.app.state.multi_agent_manager,
            UnoState(tmp_path / "uno"),
            initial_delay=0,
            interval=0.01,
        ),
    )
    try:
        await asyncio.wait_for(recovered.wait(), timeout=5)
    finally:
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
    assert len(calls) >= 2 and monitor.last is None


async def test_returning_owner_gets_a_scoped_next_step_with_actual_source(
    console,
):
    api = console.api
    _turn(console, "lab", "failed")
    _turn(console, "qa", "failed", foreign=True)
    result = (await api.post("ask", json={"question": "我回来了，先看什么？"})).json()
    assert "打开原记录查看原因 [1]" in result["answer"]
    assert [item["chat_id"] for item in result["items"]] == ["chat-lab"]
    other = (
        await api.post(
            "ask",
            json={
                "question": "What should I handle first?",
                "language": "en",
                "agent_ids": ["qa"],
            },
        )
    ).json()
    assert "no current alerts" in other["answer"] and other["items"] == []


async def test_watch_discards_the_check_if_its_owner_changes_during_read(
    console,
    tmp_path,
    monkeypatch,
):
    from plugins.bundle.uno.core import watch_loop
    from plugins.bundle.uno.core.models import Preferences, ScopeChanged
    from plugins.bundle.uno.core.service import Owner, UnoService
    from plugins.bundle.uno.core.state import UnoState

    state = UnoState(tmp_path / "uno")
    local = Owner("default", authenticated=False)
    other = Owner("someone_else", authenticated=True)
    await state.save_settings(local.scope, Preferences(watch_topics=["岩心"]))
    original = UnoService.work_snapshot

    async def revoked(service, prefs, **kwargs):
        checked = await original(service, prefs, **kwargs)
        monkeypatch.setattr(watch_loop, "_principal", lambda: other)
        return checked

    monkeypatch.setattr(UnoService, "work_snapshot", revoked)
    monitor = watch_loop.WatchMonitor()
    with pytest.raises(ScopeChanged):
        await monitor.check(console.app.state.multi_agent_manager, state)
    assert monitor.last is None


async def test_local_check_in_is_available_while_a_model_request_is_busy(
    console,
):
    lock = console.app.state.uno_model_lock = asyncio.Lock()
    async with lock:
        for question in ("我回来了，先看什么？", "你好"):
            response = await console.api.post(
                "ask",
                json={"question": question, "use_model": True},
            )
            assert response.status_code == 200
            assert response.json()["mode"] == "local"
        assert lock.locked()
