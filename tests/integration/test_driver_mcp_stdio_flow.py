# -*- coding: utf-8 -*-
# Imported pytest fixtures are explicit re-exports for fixture discovery.
# pylint: disable=redefined-outer-name
from pathlib import Path

import pytest

from qwenpaw.drivers.capabilities import DriverInvocation
from qwenpaw.drivers.contracts import CredentialRef, DriverCard, PolicyRule
from qwenpaw.drivers.credentials.store import AsyncCredentialStore
from qwenpaw.drivers.credentials.types import CredentialRecord
from qwenpaw.drivers.storage import card_path, dump_card
from qwenpaw.utils import http
from tests.integration.driver_mcp_fakes import (
    mcp_runtime_host as _mcp_runtime_host,
    sdk_mcp_manager,
    FakeStdIOClient,
    patch_mcp_runtime_clients,
)

mcp_runtime_host = _mcp_runtime_host


@pytest.mark.asyncio
@pytest.mark.integration
@pytest.mark.p1
@pytest.mark.parametrize("with_proxy", [False, True])
async def test_driver_mcp_stdio_env_secret_flow(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    mcp_runtime_host,
    with_proxy: bool,
) -> None:
    patch_mcp_runtime_clients(monkeypatch)
    # Check the entire child environment independently of the developer's
    # system proxy and the network settings of the CI runner.
    proxy = "http://127.0.0.1:7897"
    system = {"HTTPS_PROXY": proxy} if with_proxy else {}
    monkeypatch.setattr(http, "_network_config", None)
    monkeypatch.setattr(http, "_original_proxy_env", {})
    monkeypatch.setattr(http, "system_proxy_env", lambda: system)
    monkeypatch.setenv("UNRELATED_HOST_SECRET", "must-stay-private")
    store = AsyncCredentialStore(tmp_path / "credentials.yaml")
    await store.put(
        CredentialRecord(
            ref="mcp/stdio_echo",
            kind="static",
            secrets={"ECHO_SECRET": "secret-value"},
        ),
    )
    dump_card(
        DriverCard(
            name="stdio_echo",
            protocol="mcp",
            endpoint={
                "transport": "stdio",
                "command": "python",
                "args": ["tests/fixtures/mcp/stdio_echo_server.py"],
                "env": {
                    "public": {"ECHO_PUBLIC_MODE": "test"},
                    "secret_refs": {"ECHO_SECRET": "ECHO_SECRET"},
                },
            },
            credentials={
                "default": CredentialRef("static", "mcp/stdio_echo"),
            },
            policy=[PolicyRule(subject="*", effect="allow")],
        ),
        card_path(tmp_path / "drivers", "stdio_echo", protocol="mcp"),
    )
    manager = await sdk_mcp_manager(mcp_runtime_host, tmp_path, store)

    await manager.build_drivers()
    capability = next(
        item
        for item in await manager.list_capabilities(kind="tool")
        if item.name == "get_secret_status"
    )
    result = await manager.invoke_capability(
        DriverInvocation(
            capability_id=capability.capability_id,
            payload={},
            request_context={"session_id": "s1", "user_id": "user:alice"},
        ),
    )

    assert result.ok is True
    assert result.value.structured_content == {"has_secret": True}
    expected = {
        "ECHO_PUBLIC_MODE": "test",
        "ECHO_SECRET": "secret-value",
    }
    if with_proxy:
        expected.update(
            HTTPS_PROXY=proxy,
            https_proxy=proxy,
            NO_PROXY="127.0.0.1,::1,localhost",
            no_proxy="127.0.0.1,::1,localhost",
        )
    assert FakeStdIOClient.instances[0].kwargs["env"] == expected
