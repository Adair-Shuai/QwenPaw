# -*- coding: utf-8 -*-
"""Profile write preconditions and the reserved Node runtime route."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from qwenpaw.app.exception_handlers import register_exception_handlers
from qwenpaw.app.routers.config import router
from qwenpaw.config.config import ACPAgentConfig, ACPConfig

_ACP = "/config/acp"


@pytest.fixture(name="editor")
def _editor(monkeypatch):
    config = ACPConfig()
    config.agents["node-runtime"] = ACPAgentConfig(command="my-tool")
    agent = SimpleNamespace(
        agent_id="first",
        config=SimpleNamespace(acp=config),
    )
    monkeypatch.setattr(
        "qwenpaw.app.agent_context.get_agent_for_request",
        AsyncMock(return_value=agent),
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda _agent_id: agent.config,
    )
    save = MagicMock()
    monkeypatch.setattr("qwenpaw.config.config.save_agent_config", save)
    service = MagicMock()
    monkeypatch.setattr(
        "qwenpaw.agents.acp.service.get_acp_service",
        lambda agent_id: service if agent_id == "first" else None,
    )
    monkeypatch.setattr(
        "qwenpaw.app.mcp.feature_gate.prepare_mcp_for_request",
        AsyncMock(),
    )
    monkeypatch.setattr(
        "qwenpaw.app.routers.config.schedule_agent_reload",
        MagicMock(),
    )
    app = FastAPI()
    app.include_router(router)
    register_exception_handlers(app)
    with TestClient(app) as client:
        yield SimpleNamespace(
            client=client,
            agent=agent,
            save=save,
            service=service,
        )


def _versioned(client):
    view = client.get(_ACP, params={"with_revision": True}).json()
    revision = view.pop("config_revision")
    return view, {"If-Match": f'"{revision}"'}


def test_node_runtime_runner_is_separate_from_global_path(editor, monkeypatch):
    client = editor.client
    global_config = SimpleNamespace(acp=ACPConfig(node_path="/saved/node"))
    mutate = MagicMock()
    monkeypatch.setattr("qwenpaw.app.routers.config.mutate_config", mutate)
    monkeypatch.setattr(
        "qwenpaw.app.routers.config.load_config",
        lambda: global_config,
    )
    monkeypatch.setattr(
        "qwenpaw.app.routers.config.get_node_runtime_status",
        lambda path: SimpleNamespace(
            node_path=path,
            effective_node_path=path,
            candidates=[],
        ),
    )
    runtime = _ACP + "/node-runtime"
    runner = _ACP + "/runners/node-runtime"
    view, headers = _versioned(client)
    payload = view["agents"]["node-runtime"]
    payload["command"] = "changed"
    assert client.put(runtime, json=payload).status_code == 422
    assert client.put(runner, json=payload, headers=headers).status_code == 200
    readback = client.get(runner, params={"with_revision": True}).json()
    assert readback.pop("revision")
    assert readback == payload
    assert client.get(runtime).json()["node_path"] == "/saved/node"
    mutate.assert_not_called()


def test_stale_edits_cannot_overwrite_saved_profile(editor):
    client = editor.client
    original, old = _versioned(client)
    assert client.get(_ACP).json() == original
    runner = _ACP + "/codex"
    previous = original["agents"]["codex"]
    updated = {**previous, "command": "other-tab"}
    result = client.put(runner, headers=old, json=updated)
    assert result.status_code == 200
    current, fresh = _versioned(client)
    assert fresh != old
    assert fresh["If-Match"] == f'"{result.json()["config_revision"]}"'
    assert current["agents"]["codex"] == updated
    del original["agents"]["node-runtime"]
    for path, payload in (
        (runner, {**previous, "proxy_mode": "disabled"}),
        (runner, {**previous, "enabled": False}),
        (_ACP, original),
    ):
        rejected = client.put(path, headers=old, json=payload)
        assert rejected.status_code == 412
        assert "other-tab" not in rejected.text
    assert _versioned(client) == (current, fresh)
    assert editor.save.call_count == 1
    assert editor.service.refresh_config.call_count == 1
    editor.agent.agent_id = "second"
    assert client.put(_ACP, headers=fresh, json=current).status_code == 412
    assert editor.save.call_count == 1


def test_runner_refresh_only_after_successful_save(editor):
    from qwenpaw.exceptions import AgentConfigConflictError

    client = editor.client
    original, headers = _versioned(client)
    changed = {**original["agents"]["codex"], "proxy_mode": "disabled"}
    runner = _ACP + "/codex"
    editor.save.side_effect = AgentConfigConflictError("first")
    assert client.put(runner, headers=headers, json=changed).status_code == 409
    editor.service.refresh_config.assert_not_called()
    assert _versioned(client) == (original, headers)
    editor.save.side_effect = None
    assert client.put(runner, headers=headers, json=changed).status_code == 200
    refresh = editor.service.refresh_config
    refresh.assert_called_once_with(editor.agent.config.acp)
    assert refresh.call_args.args[0].agents["codex"].proxy_mode == "disabled"
    current, headers = _versioned(client)
    del current["agents"]["node-runtime"]
    result = client.put(_ACP, headers=headers, json=current)
    assert result.status_code == 200
    final, fresh = _versioned(client)
    assert final == current
    assert headers != fresh
    assert fresh["If-Match"] == f'"{result.json()["config_revision"]}"'
    assert refresh.call_count == 2
    assert "node-runtime" not in refresh.call_args.args[0].agents
