# -*- coding: utf-8 -*-
"""A mounted Console API with two experts and two isolated owners."""

import json
from dataclasses import dataclass
from pathlib import Path
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from plugins.bundle.uno import api as uno
from plugins.bundle.uno.core import sources
from plugins.bundle.uno.plugin import plugin
from qwenpaw.app import auth
from qwenpaw.app.chats.history_store import TranscriptHistoryStore
from qwenpaw.app.chats.models import ChatSpec, ChatsFile
from qwenpaw.app.chats.repo import JsonChatRepository
from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
from qwenpaw.app.task_tracker import TaskTracker
from qwenpaw.app.workspace_registry import WorkspaceRegistry
from qwenpaw.config.config import AgentProfileRef
from qwenpaw.plugins.api import PluginApi
from qwenpaw.plugins.registry import PluginRegistry
from qwenpaw.schemas import Message, Role, TextContent


@dataclass
class Console:
    app: FastAPI
    api: httpx.AsyncClient
    workspaces: dict
    profiles: dict
    tasks: Path


@pytest.fixture(name="console")
async def _console(tmp_path, monkeypatch):
    app = FastAPI()
    # Register through the same extension API as the running developer host.
    monkeypatch.setattr(PluginRegistry, "_instance", None)
    registry = PluginRegistry()
    registry.set_plugin_http_app(app)
    api = PluginApi("uno", {})
    api.set_registry(registry)
    plugin.register(api)
    app.add_middleware(auth.AuthMiddleware)
    manager = app.state.multi_agent_manager = WorkspaceRegistry()
    profiles = {}
    monkeypatch.setattr(uno, "WORKING_DIR", tmp_path)
    from plugins.bundle.uno.bridge.tasks import task_store

    if task_store is not None:
        monkeypatch.setattr(task_store, "_TASKS_PATH", tmp_path / "tasks.json")
    monkeypatch.setattr(
        sources,
        "load_config",
        lambda: SimpleNamespace(agents=SimpleNamespace(profiles=profiles)),
    )
    monkeypatch.delenv("QWENPAW_RUNTIME_INTERNAL_TOKEN", raising=False)
    monkeypatch.setenv("QWENPAW_AUTH_ENABLED", "false")
    catalogues = []
    for agent, name, title, reply, note in (
        ("lab", "实验专家", "岩心分析", "岩心孔隙度为 18%。", "青山项目沿用甲线方案。"),
        ("qa", "复核专家", "独立核对", "岩心已复核，待确认温度。", "青山项目需补充复测数据。"),
    ):
        root = tmp_path / agent
        root.mkdir()
        profiles[agent] = AgentProfileRef(id=agent, workspace_dir=str(root))
        (root / "agent.json").write_text(
            json.dumps({"id": agent, "name": name}),
            encoding="utf-8",
        )
        (root / "MEMORY.md").write_text(note, encoding="utf-8")
        repo = JsonChatRepository(root / "chats.json")
        chat = ChatSpec(
            id=f"chat-{agent}",
            name=title,
            session_id=f"private-{agent}",
            user_id="default",
            channel="console",
        )
        foreign = ChatSpec(
            id=f"other-{agent}",
            name="Not mine",
            user_id="stranger",
            channel="console",
            session_id=f"other-{agent}",
        )
        await repo.save(ChatsFile(chats=[chat, foreign]))
        catalog = TranscriptCatalog(root)
        catalogues.append(catalog)
        manager.agents[agent] = SimpleNamespace(
            agent_id=agent,
            workspace_dir=root,
            repo=repo,
            task_tracker=TaskTracker(),
            transcript_store=catalog,
            history_store=TranscriptHistoryStore(catalog),
        )
        for conversation, text in [
            (chat, reply),
            (foreign, "岩心 secret-of-stranger"),
        ]:
            turn = {
                "session_id": conversation.session_id,
                "user_id": conversation.user_id,
                "channel": "console",
                "turn_id": "turn-1",
            }
            catalog.start_turn(**turn)
            catalog.upsert_message(
                **turn,
                ordinal=0,
                message=Message(
                    id="reply-1",
                    role=Role.ASSISTANT,
                    content=[TextContent(text=text)],
                ),
            )
            catalog.finish_turn(**turn, status="completed")
    try:
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://127.0.0.1/api/uno/",
        ) as client:
            yield Console(
                app,
                client,
                manager.agents,
                profiles,
                tmp_path / "tasks.json",
            )
    finally:
        for catalog in catalogues:
            catalog.close()
