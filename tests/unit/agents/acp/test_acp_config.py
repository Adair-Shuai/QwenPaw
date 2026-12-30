# -*- coding: utf-8 -*-
"""ACP upgrades must preserve saved runners and optional MCP installation."""

from __future__ import annotations

import pytest

from qwenpaw.app.mcp_plugin_migration import (
    MCPUsageSnapshot,
    MCPWorkspaceSnapshot,
    classify_mcp_usage,
)
from qwenpaw.config.config import ACPConfig


def _mcp_status(acp: dict) -> str:
    workspace = MCPWorkspaceSnapshot("default", config={"acp": acp})
    return classify_mcp_usage(MCPUsageSnapshot((workspace,))).status


def test_codex_default_preserves_saved_runner():
    defaults = ACPConfig().agents["codex"]
    assert defaults.command == "npx"
    assert defaults.args == ["-y", "@agentclientprotocol/codex-acp"]
    assert defaults.proxy_mode == "inherit"
    assert defaults.custom_proxy_url == ""

    saved = {
        "enabled": False,
        "command": "npx",
        "args": ["-y", "@zed-industries/codex-acp"],
        "env": {"HTTPS_PROXY": "http://127.0.0.1:7897"},
        "trusted": False,
    }
    config = ACPConfig.model_validate({"agents": {"codex": saved}})
    runner = config.agents["codex"]
    assert runner.model_dump(include=set(saved)) == saved
    assert runner.proxy_mode == "inherit"
    runner.proxy_mode = "custom"
    runner.custom_proxy_url = "http://proxy.example:1234"
    restored = ACPConfig.model_validate_json(config.model_dump_json())
    assert restored.agents["codex"] == runner
    assert restored.agents["opencode"].proxy_mode == "inherit"


def test_default_acp_profiles_do_not_install_mcp():
    profile = ACPConfig().model_dump()
    assert _mcp_status(profile) == "unused"
    codex = profile["agents"]["codex"]
    codex["args"] = ["-y", "@zed-industries/codex-acp"]
    assert _mcp_status(profile) == "unused"
    for runner in profile["agents"].values():
        runner.pop("proxy_mode")
        runner.pop("custom_proxy_url")
    assert _mcp_status(profile) == "unused"


@pytest.mark.parametrize(
    "override",
    [
        {"proxy_mode": "disabled"},
        {"proxy_mode": "custom", "custom_proxy_url": "http://proxy:7897"},
        {"env": {"HTTPS_PROXY": "http://proxy:7897"}},
        {"args": ["-y", "@zed-industries/codex-acp@0.16.0"]},
        {"command": "/opt/tools/npx"},
    ],
)
def test_custom_acp_profile_requests_mcp(override):
    profile = ACPConfig().model_dump()
    codex = profile["agents"]["codex"]
    codex["args"] = ["-y", "@zed-industries/codex-acp"]
    codex.update(override)
    assert _mcp_status(profile) == "configured"
