# -*- coding: utf-8 -*-
"""Check per-agent ACP diagnostics through the route and a real stdio child."""

# Inspect process lifetimes on both sides of session registration.
# pylint: disable=protected-access

from __future__ import annotations

import asyncio
import importlib
import json
import os
import shlex
import socket
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import psutil
import pytest
from acp.task import RpcTask, RpcTaskKind
from agentscope.message import ToolResultState
from fastapi import FastAPI
from fastapi.testclient import TestClient
from httpx import ASGITransport, AsyncClient

from qwenpaw.agents.acp import diagnostics, service, ssh
from qwenpaw.app.exception_handlers import register_exception_handlers
from qwenpaw.app.routers.config import router
from qwenpaw.config import utils as config_utils
from qwenpaw.config.config import (
    ACPAgentConfig,
    ACPConfig,
    AgentProfileConfig,
    AgentProfileRef,
    AgentsConfig,
    Config,
    load_agent_config,
)
from qwenpaw.utils import http

_FIXTURE = (
    Path(__file__).resolve().parents[3]
    / "integration"
    / "fixtures"
    / "acp_mock_runner.py"
)
_ENDPOINT = "/config/acp/codex"


@pytest.fixture(name="workspace")
def _workspace(monkeypatch, tmp_path):
    config = ACPConfig()
    config.agents["codex"] = ACPAgentConfig(
        command=sys.executable,
        args=[str(_FIXTURE)],
        enabled=True,
        env={"ACP_MOCK_REPLY_TEXT": "ACP_OK"},
        proxy_mode="disabled",
    )
    agent = SimpleNamespace(
        agent_id="first",
        workspace_dir=tmp_path,
        config=SimpleNamespace(acp=config),
    )
    monkeypatch.setattr(
        "qwenpaw.app.agent_context.get_agent_for_request",
        AsyncMock(return_value=agent),
    )
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda agent_id: agent.config,
    )
    monkeypatch.setattr(
        "qwenpaw.config.load_config",
        lambda: SimpleNamespace(acp=ACPConfig()),
    )
    monkeypatch.setattr(
        "qwenpaw.app.mcp.feature_gate.is_mcp_ready",
        lambda *args, **kwargs: True,
    )
    return agent


@pytest.fixture(name="client")
def _client():
    app = FastAPI()
    register_exception_handlers(app)
    app.include_router(router)
    with TestClient(app) as test_client:
        yield test_client


@pytest.mark.parametrize(
    ("host", "cwd"),
    [
        ("-oProxyCommand=bad", "/srv"),
        ("machine -v", "/srv"),
        ("name@-host", "/srv"),
        ("dev", "relative"),
        ("dev", "/srv\nnext"),
        ("", "/srv"),
    ],
)
def test_ssh_target_rejects_options_and_relative_directories(host, cwd):
    with pytest.raises(ValueError):
        ACPAgentConfig(command="node", ssh={"host": host, "cwd": cwd})


@pytest.fixture(name="remote")
def _remote(workspace, monkeypatch):
    target = {"host": "alice@build", "cwd": "/srv/A's $(not-a-command)"}
    config = ACPAgentConfig(
        enabled=True,
        command="/opt/remote runner",
        args=["--name", "a'bc; $HOME", ""],
        ssh=target,
        env={"LOCAL_SECRET": "local only"},
    )
    workspace.config.acp.agents["codex"] = config
    assert not config.trusted
    workspace.peer_options = {}
    # Exercise the real subprocess, SDK, handshake and prompt. Replace only
    # the network boundary with a local stdio peer which verifies its cwd.
    spawn = service.spawn_agent_process
    launches = []
    monkeypatch.setattr(ssh.shutil, "which", lambda *a, **k: sys.executable)

    def transport(client, command, *args, **opts):
        assert command == sys.executable
        assert opts["cwd"] is None
        assert "LOCAL_SECRET" not in opts["env"]
        assert "HTTPS_PROXY" not in opts["env"]
        if os.name == "nt":
            assert opts["env"]["PROGRAMDATA"] == os.environ["PROGRAMDATA"]
        assert args[-3:-1] == ("--", target["host"])
        assert "-oStrictHostKeyChecking=yes" in args
        assert "-oBatchMode=yes" in args
        assert "-a" in args
        assert shlex.split(args[-1]) == [
            "cd",
            target["cwd"],
            "||",
            "exit",
            "72;",
            "exec",
            config.command,
            *config.args,
        ]
        launches.append(args)
        opts["env"].update(workspace.peer_options)
        opts["env"]["ACP_MOCK_EXPECT_CWD"] = target["cwd"]
        return spawn(client, command, str(_FIXTURE), **opts)

    monkeypatch.setattr(service, "spawn_agent_process", transport)
    return launches


def test_ssh_task_binds_agent_revision_and_remote_project(
    client,
    workspace,
    remote,
):
    listing = client.get("/config/acp/ssh/projects").json()
    assert listing["agent_id"] == "first"
    (project,) = listing["projects"]
    assert set(project) == {"runner", "host", "cwd", "revision"}
    assert project["host"] == "alice@build"
    request = {
        "agent_id": "first",
        "runner": "codex",
        "revision": project["revision"],
        "task": "inspect the project",
    }
    endpoint = "/config/acp/ssh/task"
    for overrides in [{"agent_id": "second"}, {"revision": "stale"}]:
        response = client.post(endpoint, json={**request, **overrides})
        assert response.json()["code"] == "configuration_changed"
    injected = client.post(endpoint, json={**request, "cwd": "/"})
    assert injected.status_code == 422
    assert not remote
    result = client.post(endpoint, json=request).json()
    assert result["ok"] and result["text"] == "mock reply"
    assert result["proxy_source"] == "remote"
    workspace.config.acp.agents["codex"].ssh = None
    assert client.post(endpoint, json=request).json()["ok"] is False
    assert len(remote) == 1


@pytest.mark.parametrize(
    ("options", "code"),
    [
        ({"ACP_MOCK_REQUEST_PERMISSION": "1"}, "permission_required"),
        ({"ACP_MOCK_STOP_REASON": "cancelled"}, "ssh_incomplete"),
        ({"ACP_MOCK_REPLY_TEXT": ""}, "empty_response"),
    ],
)
def test_ssh_task_never_approves_or_replays_an_unfinished_turn(
    client,
    workspace,
    remote,
    options,
    code,
):
    workspace.peer_options.update(options)
    request = {
        "agent_id": "first",
        "runner": "codex",
        **_revision(client),
        "task": "inspect project",
    }
    endpoint = "/config/acp/ssh/task"
    failed = client.post(endpoint, json=request).json()
    assert failed["code"] == code and not failed["ok"]
    assert not failed["text"] and len(remote) == 1
    workspace.peer_options.clear()
    assert client.post(endpoint, json=request).json()["ok"]
    assert len(remote) == 2


async def test_ssh_delegation_keeps_remote_directory_on_followup(
    workspace,
    delegate,
    remote,
):
    try:
        await delegate(message="first")
        await delegate("message", message="next")
        session = await service.get_acp_service("first").get_session(
            "chat",
            "codex",
        )
        assert session.cwd == workspace.config.acp.agents["codex"].ssh.cwd
        assert len(remote) == 1
    finally:
        await delegate("close")
        service.close_acp_service(workspace.agent_id)


def test_missing_ssh_client_does_not_launch_local_runner(
    client,
    remote,
    monkeypatch,
):
    monkeypatch.setattr(ssh.shutil, "which", lambda *a, **k: None)
    result = client.post(_ENDPOINT + "/test", json=_revision(client)).json()
    assert result["code"] == "ssh_missing"
    assert not remote


def _revision(client):
    result = client.get(_ENDPOINT, params={"with_revision": True})
    assert result.status_code == 200
    return {"revision": result.json()["revision"]}


def test_real_probe_is_scoped_and_rechecks_saved_runner(client, workspace):
    runner = workspace.config.acp.agents["codex"]
    runner.proxy_mode = "custom"
    runner.custom_proxy_url = "http://user:private@127.0.0.1:7897"
    runner.env["https_proxy"] = "http://other:7899"
    runner.args = [
        "-c",
        "import os, runpy, sys\n"
        "assert os.environ['HTTPS_PROXY'].endswith('@127.0.0.1:7897')\n"
        "assert os.environ['https_proxy'] == os.environ['HTTPS_PROXY']\n"
        "assert 'localhost' in os.environ['NO_PROXY']\n"
        "runpy.run_path(sys.argv[1], run_name='__main__')",
        str(_FIXTURE),
    ]
    previous = os.environ.get("HTTPS_PROXY")
    revision = _revision(client)
    assert "revision" not in client.get(_ENDPOINT).json()
    assert (
        client.post(
            _ENDPOINT + "/test",
            json={**revision, "command": "unexpected"},
        ).status_code
        == 422
    )
    response = client.post(_ENDPOINT + "/test", json=revision)
    assert response.json() == {
        "ok": True,
        "runner": "codex",
        "agent_id": "first",
        "stage": "completed",
        "code": "ok",
        "proxy_source": "runner",
    }
    assert os.environ.get("HTTPS_PROXY") == previous
    assert service.get_acp_service("first") is None
    workspace.agent_id = "second"
    stale = client.post(_ENDPOINT + "/test", json=revision)
    assert stale.json()["code"] == "configuration_changed"
    workspace.agent_id = "first"
    runner.enabled = False
    stale = client.post(_ENDPOINT + "/test", json=revision)
    assert stale.json()["code"] == "configuration_changed"
    disabled = client.post(_ENDPOINT + "/test", json=_revision(client))
    assert disabled.json()["code"] == "disabled"


def test_failed_save_does_not_change_live_config(
    client,
    workspace,
    monkeypatch,
):
    from qwenpaw.exceptions import AgentConfigConflictError

    previous = workspace.config.acp.model_copy(deep=True)
    invalid = {
        "proxy_mode": "custom",
        "custom_proxy_url": "http://secret:private@bad host",
    }
    for path, body in [
        (_ENDPOINT, invalid),
        ("/config/acp", {"agents": {"codex": invalid}}),
    ]:
        response = client.put(path, json=body)
        assert response.status_code == 422
        assert "private" not in response.text
    assert workspace.config.acp == previous

    def conflict(*args):
        raise AgentConfigConflictError("first")

    monkeypatch.setattr("qwenpaw.config.config.save_agent_config", conflict)
    assert (
        client.put(_ENDPOINT, json={"proxy_mode": "inherit"}).status_code
        == 409
    )
    assert workspace.config.acp == previous


@pytest.mark.parametrize(
    ("overrides", "stage", "code"),
    [
        ({"command": "qp-no-such-binary-39af"}, "launch", "command_not_found"),
        ({"env": {"ACP_MOCK_FAIL_INITIALIZE": "1"}}, "initialize", "failed"),
        ({"env": {"ACP_MOCK_AUTH_REQUIRED": "1"}}, "session", "auth_required"),
        ({"env": {"ACP_MOCK_FAIL_PROMPT": "1"}}, "prompt", "internal_error"),
        ({"env": {"ACP_MOCK_REPLY_TEXT": ""}}, "prompt", "empty_response"),
        (
            {
                "env": {
                    "ACP_MOCK_REPLY_TEXT": "ACP_OK",
                    "ACP_MOCK_STOP_REASON": "cancelled",
                },
            },
            "prompt",
            "unexpected_response",
        ),
        (
            {"env": {"ACP_MOCK_REPLY_TEXT": "Authentication required"}},
            "prompt",
            "unexpected_response",
        ),
        (
            {"env": {"ACP_MOCK_REQUEST_PERMISSION": "1"}},
            "prompt",
            "permission_required",
        ),
    ],
)
async def test_failed_probe_can_retry_only_the_original_runner(
    workspace,
    overrides,
    stage,
    code,
):
    runner = workspace.config.acp.agents["codex"]

    async def check(config):
        return await diagnostics.check_runner(
            "first",
            "codex",
            config,
            workspace.workspace_dir,
        )

    failed = await check(runner.model_copy(update=overrides))
    assert (failed.stage, failed.code, failed.ok) == (stage, code, False)
    assert runner.trusted
    assert (await check(runner)).ok


async def test_reload_during_launch_discards_the_old_process(
    workspace,
    monkeypatch,
):
    profile = workspace.config.acp
    active = service.ACPService(config=profile, agent_id="first")
    launch = active._open_conversation
    spawned = []

    async def edit_during_launch(
        *,
        chat_id,
        agent,
        cwd,
        agent_config,
        **kwargs,
    ):
        session = await launch(
            chat_id=chat_id,
            agent=agent,
            cwd=cwd,
            agent_config=agent_config,
            **kwargs,
        )
        spawned.append(session.process)
        changed = profile.model_copy(deep=True)
        changed.agents["codex"].enabled = False
        active.refresh_config(changed)
        return session

    monkeypatch.setattr(active, "_open_conversation", edit_during_launch)
    try:
        with pytest.raises(service.ACPSessionError, match="changed during"):
            await active.run_turn(
                chat_id="chat",
                agent="codex",
                cwd=str(workspace.workspace_dir),
                prompt_blocks=[{"type": "text", "text": "hello"}],
                on_message=AsyncMock(),
            )
        assert await active.get_session("chat", "codex") is None
        assert spawned[0].returncode is not None
    finally:
        await active.close_all_sessions()


async def test_reload_retires_only_the_changed_runner(workspace):
    profile = workspace.config.acp
    profile.agents["other"] = profile.agents["codex"].model_copy(deep=True)
    active = service.init_acp_service("first", profile)

    async def run(name, *, existing=False):
        return await active.run_turn(
            chat_id="chat",
            agent=name,
            cwd=str(workspace.workspace_dir),
            prompt_blocks=[{"type": "text", "text": "hello"}],
            on_message=AsyncMock(),
            require_existing=existing,
        )

    try:
        await run("codex")
        await run("other")
        codex = await active.get_session("chat", "codex")
        other = await active.get_session("chat", "other")
        changed = profile.model_copy(deep=True)
        changed.agents["codex"].proxy_mode = "inherit"
        async with codex.turn_lock:
            active = service.init_acp_service("first", changed)
            assert await active.get_session("chat", "other") is other
            assert await active.get_session("chat", "codex") is None
            reply = await run("other", existing=True)
            assert reply["event"]["text"] == "ACP_OK"
            assert codex.process.returncode is None
        await asyncio.wait_for(codex.process.wait(), 8)
        assert other.process.returncode is None
    finally:
        await active.close_all_sessions()
        service.close_acp_service("first")


def _stall_handshake(workspace):
    workspace.config.acp.agents["codex"].args = [
        "-c",
        "import os, sys, time, pathlib; sys.stdin.readline(); "
        "pathlib.Path('pid').write_text(str(os.getpid())); time.sleep(25)",
    ]
    return workspace.workspace_dir / "pid"


@pytest.mark.parametrize("close_all", [False, True])
async def test_close_during_handshake_reaps_process(workspace, close_all):
    pid_file = _stall_handshake(workspace)
    active = service.ACPService(config=workspace.config.acp, agent_id="first")
    pending = asyncio.create_task(
        active.run_turn(
            chat_id="chat",
            agent="codex",
            cwd=str(workspace.workspace_dir),
            prompt_blocks=[{"type": "text", "text": "hello"}],
            on_message=AsyncMock(),
        ),
    )
    try:
        async with asyncio.timeout(6):
            while not pid_file.exists() or not pid_file.read_text():
                await asyncio.sleep(0.02)
            pid = int(pid_file.read_text())
            assert psutil.pid_exists(pid)
            if close_all:
                await active.close_all_sessions()
            else:
                await active.close_chat_session(chat_id="chat", agent="codex")
            with pytest.raises(asyncio.CancelledError):
                await pending
        assert not psutil.pid_exists(pid)
        assert await active.get_session("chat", "codex") is None
    finally:
        pending.cancel()
        await asyncio.gather(pending, return_exceptions=True)
        await active.close_all_sessions()


async def test_busy_probe_timeout_reaps_child_and_releases_runner(
    workspace,
    monkeypatch,
):
    runner = workspace.config.acp.agents["codex"]
    pid_file = _stall_handshake(workspace)
    monkeypatch.setattr(diagnostics, "_CHECK_TIMEOUT", 1.5)
    args = ("first", "codex", runner, workspace.workspace_dir)
    first = asyncio.create_task(diagnostics.check_runner(*args))
    await asyncio.sleep(0)
    duplicate = await diagnostics.check_runner(*args)
    assert duplicate.code == "busy"
    result = await first
    assert (result.code, result.stage) == ("timeout", "initialize")
    pid = int(pid_file.read_text())
    assert not psutil.pid_exists(pid)
    assert ("first", "codex") not in diagnostics._running


async def test_closed_proxy_requires_a_real_refused_connection(
    workspace,
    monkeypatch,
):
    monkeypatch.setattr(http, "_network_config", None)
    monkeypatch.setattr(http, "_original_proxy_env", {})
    runner = workspace.config.acp.agents["codex"]
    runner.env["ACP_MOCK_FAIL_INITIALIZE"] = "1"
    runner.proxy_mode = "custom"
    with socket.socket() as port:
        port.bind(("127.0.0.1", 0))
        runner.custom_proxy_url = f"http://127.0.0.1:{port.getsockname()[1]}"
        args = ("first", "codex", runner, workspace.workspace_dir)
        port.listen()
        reachable = await diagnostics.check_runner(*args)
        assert reachable.proxy_source == "runner"
        assert reachable.code == "failed"
    # macOS can silently drop SYNs to a bound, non-listening socket.
    # Close the listener completely before checking the same address again.
    closed = await diagnostics.check_runner(*args)
    assert closed.proxy_source == "runner"
    assert closed.code == "proxy_unreachable"


async def test_late_notification_after_runner_shutdown():
    queue = service._RunnerQueue()
    event = RpcTask(RpcTaskKind.NOTIFICATION, {"method": "session/update"})
    await queue.publish(event)
    await queue.close()
    await queue.publish(event)
    assert [item async for item in queue] == [event]


@pytest.fixture(name="delegate")
def _delegate(workspace, monkeypatch):
    module = importlib.import_module(
        "qwenpaw.agents.tools.delegate_external_agent",
    )
    monkeypatch.setattr(module, "_runner_states", {})
    monkeypatch.setattr(
        "qwenpaw.app.agent_context.get_current_agent_id",
        lambda: workspace.agent_id,
    )
    monkeypatch.setattr(
        "qwenpaw.app.agent_context.get_current_session_id",
        lambda: "chat",
    )
    monkeypatch.setattr(
        "qwenpaw.app.mcp.feature_gate.prepare_mcp_for_use",
        AsyncMock(return_value=True),
    )

    async def call(action="start", **options):
        result = await module.delegate_external_agent(
            action=action,
            runner="codex",
            cwd=str(workspace.workspace_dir),
            **options,
        )
        if action in {"status", "close"}:
            return result
        return [chunk async for chunk in result]

    return call


async def test_saved_proxy_controls_probe_and_live_delegation(
    workspace,
    delegate,
    monkeypatch,
):
    """Exercise the real on-disk profile, HTTP routes and stdio process."""
    agent_id = workspace.agent_id
    root = Config(
        agents=AgentsConfig(
            active_agent=agent_id,
            profiles={
                agent_id: AgentProfileRef(
                    id=agent_id,
                    workspace_dir=str(workspace.workspace_dir),
                ),
            },
        ),
    )
    profile = AgentProfileConfig(
        id=agent_id,
        name="ACP",
        acp=workspace.config.acp,
    )
    path = workspace.workspace_dir / "agent.json"
    path.write_text(
        profile.model_dump_json(exclude_none=True),
        encoding="utf-8",
    )
    monkeypatch.setattr(config_utils, "load_config", lambda: root)
    monkeypatch.setattr(config_utils, "_agent_config_cache", {})
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        load_agent_config,
    )
    monkeypatch.setattr(
        "qwenpaw.app.mcp.feature_gate.prepare_mcp_for_request",
        AsyncMock(),
    )
    workspace.config = load_agent_config(agent_id)
    monkeypatch.setattr(http, "_original_proxy_env", {"NO_PROXY": "localhost"})
    monkeypatch.setattr(http, "_network_config", root.network)
    monkeypatch.setattr(
        http,
        "system_proxy_env",
        lambda: {"HTTPS_PROXY": "http://127.0.0.1:7897"},
    )
    app = FastAPI()
    app.include_router(router)
    register_exception_handlers(app)
    command = (
        "import os, runpy, sys\n"
        "proxy = os.getenv('HTTPS_PROXY')\n"
        "assert proxy in (None, 'http://127.0.0.1:7897')\n"
        "assert proxy or os.environ['NO_PROXY'] == '*'\n"
        "os.environ['ACP_MOCK_REPLY_TEXT'] = 'ACP_OK'\n"
        "with open('routes.txt', 'a') as f:\n"
        "    print(proxy or 'direct', file=f)\n"
        "runpy.run_path(sys.argv[1], run_name='__main__')"
    )
    runner = profile.acp.agents["codex"].model_dump()
    runner.update(args=["-c", command, str(_FIXTURE)], env={})
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app),
            base_url="http://localhost",
        ) as client:
            for mode, source in (
                ("inherit", "system"),
                ("disabled", "direct"),
            ):
                config = await client.get("/config/acp?with_revision=true")
                revision = config.json()["config_revision"]
                result = await client.put(
                    _ENDPOINT,
                    headers={"If-Match": f'"{revision}"'},
                    json={**runner, "proxy_mode": mode},
                )
                assert result.status_code == 200
                saved = json.loads(path.read_text(encoding="utf-8"))
                assert saved["acp"]["agents"]["codex"]["proxy_mode"] == mode
                assert (await delegate())[-1].state == ToolResultState.SUCCESS
                active = service.get_acp_service(agent_id)
                original = await active.get_session("chat", "codex")
                check = await client.get(_ENDPOINT + "?with_revision=true")
                probe = await client.post(
                    _ENDPOINT + "/test",
                    json={"revision": check.json()["revision"]},
                )
                assert probe.json()["ok"] is True
                assert probe.json()["proxy_source"] == source
                assert await active.get_session("chat", "codex") is original
        routes = workspace.workspace_dir / "routes.txt"
        assert routes.read_text().splitlines() == [
            "http://127.0.0.1:7897",
            "http://127.0.0.1:7897",
            "direct",
            "direct",
        ]
    finally:
        active = service.get_acp_service(agent_id)
        if active is not None:
            await active.close_all_sessions()
            service.close_acp_service(agent_id)


async def test_start_timeout_never_reports_completed_or_open(
    workspace,
    delegate,
):
    runner = workspace.config.acp.agents["codex"]
    runner.args = ["-c", "import time; time.sleep(25)"]
    try:
        result = (await delegate(max_runtime=1.5))[-1]
        status = (await delegate("status")).content[0].text
        assert "session: closed" in status
        assert "task: failed" in status
        assert result.state == ToolResultState.ERROR
        assert result.metadata["acp_code"] == "timeout"
        assert 'action="start"' in result.content[0].text
        assert "still open" not in result.content[0].text
    finally:
        await delegate("close")
        service.close_acp_service(workspace.agent_id)


@pytest.mark.parametrize("cancel_mode", ["ack", "ignore"])
async def test_timeout_offers_resume_only_for_a_responsive_session(
    workspace,
    delegate,
    cancel_mode,
):
    config = workspace.config.acp.agents["codex"]
    config.env["ACP_MOCK_CANCEL"] = cancel_mode
    try:
        await delegate()
        active = service.get_acp_service(workspace.agent_id)
        session = await active.get_session("chat", "codex")
        chunks = await delegate("message", message="hang", max_runtime=0.4)
        status = (await delegate("status")).content[0].text
        assert "task: failed" in status
        assert chunks[-1].state == ToolResultState.ERROR
        assert chunks[-1].metadata["acp_code"] == "timeout"
        text = chunks[-1].content[0].text
        if cancel_mode == "ack":
            assert 'action="message"' in text
            assert "session: open" in status
            reply = await delegate("message", message="resume", max_runtime=3)
            assert reply[-1].state == ToolResultState.SUCCESS
            assert await active.get_session("chat", "codex") is session
        else:
            assert 'action="start"' in text
            assert 'action="message"' not in text
            assert "session: closed" in status
            assert session.process.returncode is not None
    finally:
        await delegate("close")
        service.close_acp_service(workspace.agent_id)


async def test_queued_message_timeout_does_not_cancel_running_turn(
    workspace,
    delegate,
):
    workspace.config.acp.agents["codex"].env["ACP_MOCK_CANCEL"] = "ack"
    await delegate()
    active = service.get_acp_service(workspace.agent_id)
    session = await active.get_session("chat", "codex")
    running = asyncio.create_task(
        delegate("message", message="hang", max_runtime=10),
    )
    queued = None
    try:
        async with asyncio.timeout(4):
            while session.prompt_task is None:
                await asyncio.sleep(0.01)
            for action in ("start", "respond"):
                duplicate = await delegate(action, message="allow")
                assert duplicate[-1].metadata["acp_code"] == "busy"
            expired = await delegate(
                "message",
                message="queued",
                max_runtime=0.2,
            )
            assert expired[-1].state == ToolResultState.ERROR
            assert not running.done()
            assert (
                "task: running" in (await delegate("status")).content[0].text
            )
            assert expired[-1].metadata["acp_code"] == "queue_timeout"
            queued = asyncio.create_task(
                delegate("message", message="next", max_runtime=3),
            )
            await asyncio.sleep(0)
            assert await active.cancel_turn(chat_id="chat", agent="codex")
            assert (await running)[-1].state == ToolResultState.INTERRUPTED
            assert (await queued)[-1].state == ToolResultState.SUCCESS
            assert (
                "task: completed" in (await delegate("status")).content[0].text
            )
    finally:
        if queued is not None:
            queued.cancel()
            await asyncio.gather(queued, return_exceptions=True)
        running.cancel()
        await asyncio.gather(running, return_exceptions=True)
        await delegate("close")
        service.close_acp_service(workspace.agent_id)


async def test_permission_reply_is_bound_to_the_original_process(
    workspace,
    delegate,
):
    profile = workspace.config.acp
    runner = profile.agents["codex"]
    runner.trusted = False
    runner.env["ACP_MOCK_REQUEST_PERMISSION"] = "1"
    profile.agents["other"] = runner.model_copy(deep=True)
    active = service.init_acp_service(workspace.agent_id, profile)
    try:
        await active.run_turn(
            chat_id="another-chat",
            agent="other",
            cwd=str(workspace.workspace_dir),
            prompt_blocks=[{"type": "text", "text": "hello"}],
            on_message=AsyncMock(),
        )
        await delegate()
        other = await active.get_session("another-chat", "other")
        target = await active.get_session("chat", "codex")
        # Protocol IDs only need to be unique within one runner process.
        assert other.acp_session_id == target.acp_session_id
        assert other.client.pending_permission is not None
        assert target.client.pending_permission is not None
        await delegate("respond", message="deny", max_runtime=5)
        assert other.client.pending_permission is not None
        assert target.client.pending_permission is None
        assert "task: failed" in (await delegate("status")).content[0].text
    finally:
        await active.close_all_sessions()
        service.close_acp_service(workspace.agent_id)


async def test_duplicate_launch_cannot_replace_or_orphan_a_process(
    workspace,
    monkeypatch,
):
    active = service.ACPService(config=workspace.config.acp, agent_id="first")
    original = active._open_conversation
    spawned = []
    started = asyncio.Event()
    release = asyncio.Event()

    async def launch(*, chat_id, agent, cwd, agent_config, **kwargs):
        started.set()
        await release.wait()
        session = await original(
            chat_id=chat_id,
            agent=agent,
            cwd=cwd,
            agent_config=agent_config,
            **kwargs,
        )
        spawned.append(session)
        return session

    monkeypatch.setattr(active, "_open_conversation", launch)

    async def turn():
        return await active.run_turn(
            chat_id="chat",
            agent="codex",
            cwd=str(workspace.workspace_dir),
            prompt_blocks=[{"type": "text", "text": "hello"}],
            on_message=AsyncMock(),
            restart=True,
        )

    first = asyncio.create_task(turn())
    try:
        await asyncio.wait_for(started.wait(), 3)
        second = asyncio.create_task(turn())
        await asyncio.sleep(0)
        release.set()
        result, duplicate = await asyncio.gather(
            first,
            second,
            return_exceptions=True,
        )
        assert result["status"] == "completed"
        assert isinstance(duplicate, service.ACPSessionError)
        assert len(spawned) == 1
        assert await active.get_session("chat", "codex") is spawned[0]
    finally:
        release.set()
        await active.close_all_sessions()
        for session in spawned:
            if session.process.returncode is None:
                await active._close_conversation(session)


@pytest.mark.parametrize(
    ("env", "code", "task", "tool"),
    [
        ({"ACP_MOCK_FAIL_PROMPT": "1"}, "internal_error", "failed", "error"),
        ({"ACP_MOCK_AUTH_REQUIRED": "1"}, "auth_required", "failed", "error"),
        (
            {"ACP_MOCK_STOP_REASON": "cancelled"},
            "cancelled",
            "cancelled",
            "interrupted",
        ),
        ({"ACP_MOCK_STOP_REASON": "refusal"}, "refusal", "failed", "denied"),
        (
            {"ACP_MOCK_STOP_REASON": "max_tokens"},
            "max_tokens",
            "failed",
            "error",
        ),
        (
            {"ACP_MOCK_REPLY_TEXT": "Internal error"},
            None,
            "completed",
            "success",
        ),
    ],
)
async def test_delegation_uses_protocol_outcome_not_reply_text(
    *,
    workspace,
    delegate,
    env,
    code,
    task,
    tool,
):
    workspace.config.acp.agents["codex"].env = env
    try:
        chunks = await delegate()
        status = (await delegate("status")).content[0].text
        assert f"task: {task}" in status
        assert chunks[-1].state.value == tool
        assert chunks[-1].metadata.get("acp_code") == code
        if code:
            assert chunks[-1].metadata["runner"] == "codex"
            assert chunks[-1].metadata["agent_id"] == workspace.agent_id
        if "ACP_MOCK_STOP_REASON" in env:
            assert "mock reply" in status
    finally:
        await delegate("close")
        service.close_acp_service(workspace.agent_id)
