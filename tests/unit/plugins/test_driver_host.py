# -*- coding: utf-8 -*-
"""Host resource behavior is shared by every SDK Driver protocol."""

# pylint: disable=protected-access
from dataclasses import replace
from functools import partial
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from agentscope.message import TextBlock, ToolResultState
from agentscope.tool import Toolkit

from qwenpaw.agents.builtin_mcp import neqsim, neqsim_runtime
from qwenpaw.app.multi_agent_manager import MultiAgentManager
from qwenpaw.app.workspace.service_factories import create_driver_service
from qwenpaw.drivers.adapters.agentscope_tool import build_driver_agent_tools
from qwenpaw.drivers.contracts import DriverCard
from qwenpaw.plugins.errors import StaleContextError
from qwenpaw.plugins.testing import PluginTestHost

from .test_sdk_driver_lifecycle import card, driver_plugin, events


async def start_driver_service(workspace):
    def publish(service):
        workspace._service_manager.services["driver_manager"] = service

    return await create_driver_service(workspace, None, publish)


async def test_empty_workspace_keeps_driver_runtime_lazy(
    tmp_path,
    monkeypatch,
):
    discover_uninstalled = partial(
        neqsim_runtime.discover_runtime,
        tmp_path / "uninstalled-neqsim",
    )
    monkeypatch.setattr(neqsim, "discover_runtime", discover_uninstalled)
    async with PluginTestHost(tmp_path / "host") as host:
        await host.load(
            driver_plugin(tmp_path),
            config={"directory": str(tmp_path)},
        )
        workspace = await host._workspace("test")
        runtime = await start_driver_service(workspace)
        try:
            assert await runtime.list_capabilities() == []
            (builtin_driver,) = await runtime.list_drivers()
            assert builtin_driver.name == neqsim.NEQSIM_CLIENT_KEY
            assert builtin_driver.enabled is False
            assert builtin_driver.status == "disabled"
            assert runtime.manager is None and runtime.watcher is None
        finally:
            await runtime.shutdown_all()


@pytest.mark.parametrize("prepared", [False, True])
async def test_builtin_driver_waits_for_workspace_publication(
    tmp_path,
    monkeypatch,
    prepared,
):
    probes = []

    def discover():
        probes.append(True)
        return neqsim_runtime.discover_runtime(tmp_path / "uninstalled")

    monkeypatch.setattr(neqsim, "discover_runtime", discover)
    async with PluginTestHost(tmp_path / "host") as host:
        workspace = await host._workspace("test")
        live = host._workspaces
        del live["test"]
        runtime = await start_driver_service(workspace)
        try:
            assert not probes
            with pytest.raises(StaleContextError):
                await runtime.activate_builtins()
            assert not probes
            assert await runtime.card_store.stored_path("ugsci-neqsim") is None
            live["test"] = workspace
            if prepared:
                manager = SimpleNamespace(
                    agents=live,
                    _stop_old_config_watcher=AsyncMock(),
                    _graceful_stop_old_instance=AsyncMock(),
                )
                await MultiAgentManager._complete_reload_handoff(
                    manager,
                    object(),
                    workspace,
                    "test",
                    drivers_prepared=True,
                )
            else:
                await MultiAgentManager._activate_workspace_drivers(workspace)
            assert probes == [True]
            (builtin,) = await runtime.list_drivers()
            assert builtin.name == neqsim.NEQSIM_CLIENT_KEY
            assert not builtin.enabled
            assert runtime.manager is None and runtime.watcher is None
            await runtime.activate_builtins()
            assert probes == [True]
        finally:
            live["test"] = workspace
            await runtime.shutdown_all()


async def test_public_driver_is_callable_as_an_agentscope_tool(tmp_path):
    async with PluginTestHost(tmp_path / "host") as host:
        await host.load(
            driver_plugin(tmp_path),
            config={"directory": str(tmp_path)},
        )
        await host.open_driver(card())
        tools, _ = await build_driver_agent_tools(
            await host._driver_manager("test"),
            {
                "agent_id": "test",
                "session_id": "agent-query",
                "user_id": "alice",
            },
        )
        tool = next(item for item in tools if item.name == "same__echo")
        schemas = await Toolkit(tools=tools).get_tool_schemas()
        parameters = next(
            schema["function"]["parameters"]
            for schema in schemas
            if schema["function"]["name"] == tool.name
        )
        assert parameters == {"type": "object", "properties": {}}
        result = await tool(value="hello")
        assert result.state == ToolResultState.SUCCESS and result.is_last
        assert result.metadata["protocol"] == "public-sdk"
        assert any(
            isinstance(block, TextBlock) and block.text == "echo:echo"
            for block in result.content
        )


async def test_driver_configuration_and_plugin_shutdown_release_resources(
    tmp_path,
):
    async with PluginTestHost(tmp_path / "host") as host:
        context = await host.load(
            driver_plugin(tmp_path),
            config={"directory": str(tmp_path)},
        )
        workspace = await host._workspace("test")
        runtime = await start_driver_service(workspace)
        source = DriverCard(**card())
        try:
            await runtime.register_driver(source)
            assert any(
                row.name == "echo" for row in await runtime.list_capabilities()
            )
            assert len(events(context, "opened")) == 1
            await runtime.register_driver(replace(source, enabled=False))
            assert await runtime.list_capabilities() == []
            assert runtime.manager is None
            assert runtime.watcher is not None
            assert len(events(context, "closed")) == 1
            await runtime.register_driver(source)
            assert len(events(context, "opened")) == 2
            await host.unload("driver-lifecycle")
            assert runtime.manager is None and runtime.watcher is None
            assert len(events(context, "closed")) == 2
        finally:
            await runtime.shutdown_all()
