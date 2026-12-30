# -*- coding: utf-8 -*-
"""The optional UI prompt must stay scoped to capable Console requests."""

import importlib.util
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

PLUGIN_DIR = (
    Path(__file__).resolve().parents[3] / "plugins/bundle/qwenpaw-openui"
)


@pytest.fixture(name="openui")
def openui_factory(tmp_path):
    spec = importlib.util.spec_from_file_location(
        "test_openui_plugin",
        PLUGIN_DIR / "plugin.py",
        submodule_search_locations=[str(PLUGIN_DIR)],
    )
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    # Keep backend tests independent of Node/build artifacts.
    (tmp_path / "dist").mkdir()
    (tmp_path / "dist/system-prompt.txt").write_text(
        "OpenUI test catalog",
        encoding="utf-8",
    )
    module.__file__ = str(tmp_path / "plugin.py")
    factories = []
    module.plugin.register(
        SimpleNamespace(
            register_middleware=factories.append,
            register_http_router=lambda *args, **kwargs: None,
            register_tool=lambda **kwargs: None,
        ),
    )
    return factories[0]


def context(channel="console", capabilities=None, **extra):
    return SimpleNamespace(
        request=SimpleNamespace(
            channel=channel,
            request_context={"ui_capabilities": capabilities, **extra},
        ),
        session_id="session-a",
        root_session_id="session-a",
    )


@pytest.mark.parametrize(
    "capabilities",
    [None, {}, [], "v1", {"openui": "v2"}],
)
def test_no_prompt_without_frontend_capability(openui, capabilities):
    assert openui(context(capabilities=capabilities), None) is None


@pytest.mark.parametrize("channel", ["telegram", "cli", "dingtalk", None])
def test_other_channels_unchanged(openui, channel):
    assert openui(context(channel, {"openui": "v1"}), None) is None


@pytest.mark.parametrize(
    "source",
    ["cron", "heartbeat", "subagent", "portability_adaptation"],
)
def test_automation_unchanged(openui, source):
    assert (
        openui(context(capabilities={"openui": "v1"}, source=source), None)
        is None
    )


def test_child_session_unchanged(openui):
    ctx = context(capabilities={"openui": "v1"})
    ctx.root_session_id = "parent"
    assert openui(ctx, None) is None


@pytest.mark.asyncio
async def test_interactive_catalog_keeps_saved_card_updates_request_local(
    openui,
):
    from qwenpaw.plugins_bundle.ugsci.genui.prompt import get_prompt_text

    # The installed plugins can be enabled independently. A later request
    # without the inline renderer must still be able to update a saved card.
    guide = get_prompt_text()
    ctx = context(capabilities={"openui": "v1"})
    combined = await openui(ctx, None).on_system_prompt(None, guide)
    assert combined.count("OpenUI test catalog") == 1
    assert "prefer it for new interactive views" in combined
    assert "emit_ui_patch" in combined
    assert "ui_id" in combined
    assert "Without that catalog" in guide
    assert openui(context(), None) is None
    ctx.request.request_context["_spawn_subagent"] = True
    assert openui(ctx, None) is None
    assert get_prompt_text() == guide


@pytest.mark.asyncio
async def test_prompt_is_per_request_idempotent_and_preserves_original(openui):
    ctx = context(capabilities={"openui": "v1"})
    for agent_id in ["first", "second"]:
        ctx.agent_id = agent_id
        middleware = openui(ctx, None)
        result = await middleware.on_system_prompt(
            None,
            "Original instructions",
        )
        assert result == "Original instructions\n\nOpenUI test catalog"
        assert await middleware.on_system_prompt(None, result) == result
    assert ctx.request.request_context == {"ui_capabilities": {"openui": "v1"}}
    assert openui(context(), None) is None
