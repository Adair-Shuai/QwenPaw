# -*- coding: utf-8 -*-
"""Disposable QwenPaw host for scripts/check_uno_plugin.py.

Run in a fresh process. No personal profiles, credentials, model or network
service are needed. The actual HTTP routes, chat stores and plugins are used.
"""

from __future__ import annotations

import asyncio
import ipaddress
import json
import os
from pathlib import Path
import secrets
import socket
import sys
from contextlib import asynccontextmanager
from zipfile import ZipFile

PROJECT = Path(__file__).resolve().parents[1]


def _offline(event, args):
    if event != "socket.connect":
        return
    address = args[1]
    if not isinstance(address, tuple) or address[0] == "localhost":
        return
    try:
        if ipaddress.ip_address(address[0]).is_loopback:
            return
    except ValueError:
        pass
    raise PermissionError("Uno browser check only permits loopback")


def isolate(stage: Path, dist: Path) -> dict[str, str]:
    """Select the temporary profile before any QwenPaw module loads."""
    if any(name.startswith("qwenpaw.") for name in sys.modules):
        raise RuntimeError("Run this check in a fresh Python process.")
    sys.path.insert(0, str(PROJECT / "src"))
    sys.dont_write_bytecode = True
    if sys.platform == "win32" and "LOCALAPPDATA" in os.environ:
        browsers = Path(os.environ["LOCALAPPDATA"]) / "ms-playwright"
        if browsers.is_dir():
            os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(browsers))
    for name in list(os.environ):
        if name.startswith(
            (
                "QWENPAW_",
                "COPAW_",
                "DASHSCOPE_",
                "OPENAI_",
                "ANTHROPIC_",
                "AWS_",
                "AZURE_",
                "LANGFUSE_",
                "QODER_",
                "HF_",
                "GOOGLE_",
                "CODEX_",
                "LLAMA_",
                "ALIYUN_",
            ),
        ) or name.upper().endswith(
            ("_TOKEN", "_API_KEY", "_SECRET", "_PASSWORD"),
        ):
            os.environ.pop(name)
    for name, directory in {
        "QWENPAW_WORKING_DIR": "work",
        "QWENPAW_SECRET_DIR": "secret",
        "QWENPAW_BACKUP_DIR": "backup",
        "QWENPAW_DEPENDENCY_STATE_DIR": "deps",
        "HOME": "user",
        "USERPROFILE": "user",
        "APPDATA": "user/AppData/Roaming",
        "LOCALAPPDATA": "user/AppData/Local",
        "MPLCONFIGDIR": "cache/matplotlib",
        "HF_HOME": "cache/huggingface",
        "TEMP": "tmp",
        "TMP": "tmp",
    }.items():
        root = stage / directory
        root.mkdir(exist_ok=True, parents=True)
        os.environ[name] = str(root)
    token = secrets.token_urlsafe(32)
    # The first-run provider picker chooses a cloud model on a blank install.
    # Keep the fixture local even if a person clicks the synthesis option.
    (stage / "secret" / "providers").mkdir(exist_ok=True)
    (stage / "secret" / "envs.json").write_text("{}", encoding="utf-8")
    os.environ.update(
        PYTHON_DOTENV_DISABLED="1",
        QWENPAW_COMPONENT_UPDATES="off",
        QWENPAW_TELEMETRY_DISABLED="1",
        QWENPAW_DISABLE_KEYRING="1",
        QWENPAW_MODEL_METADATA_ENABLED="0",
        QWENPAW_COMMUNITY_MESSAGES_ENABLED="false",
        QWENPAW_CONSOLE_STATIC_DIR=str(dist),
        QWENPAW_KEYRING_ACCOUNT=f"uno-check-{stage.name}",
        QWENPAW_TOKEN_USAGE_FILE=str(stage / "usage.json"),
        QWENPAW_AUTH_ENABLED="false",
        QWENPAW_RUNTIME_INTERNAL_TOKEN=token,
        NO_PROXY="127.0.0.1,localhost",
        no_proxy="127.0.0.1,localhost",
        HF_HUB_OFFLINE="1",
        TRANSFORMERS_OFFLINE="1",
        PIP_NO_INDEX="1",
        UV_OFFLINE="true",
        PYTHON_KEYRING_BACKEND="keyring.backends.null.Keyring",
    )
    os.chdir(stage)
    sys.addaudithook(_offline)
    return {"X-QwenPaw-Runtime-Token": token}


async def updates():
    """Publish fresh, independently attributable turns after subscribing."""
    from qwenpaw.app._app import app
    from qwenpaw.schemas import Message, Role, TextContent

    manager = app.state.multi_agent_manager
    for agent, text in (
        ("default", "青山项目已提交 6 组复测数据，孔隙度为 18%。"),
        ("reviewer", "青山项目，孔隙度为 21%。仍需核对测试温度。"),
    ):
        store = manager.get_loaded_agent(agent).transcript_store
        turn = {
            "session_id": f"console-{agent}",
            "user_id": "default",
            "channel": "console",
            "turn_id": f"update-{agent}",
        }
        store.start_turn(**turn)
        store.upsert_message(
            **turn,
            ordinal=0,
            message=Message(
                id=f"update-{agent}-reply",
                role=Role.ASSISTANT,
                content=[TextContent(text=text)],
            ),
        )
        store.finish_turn(**turn, status="completed")
    await asyncio.sleep(0)


async def _seed(root: Path, *, other_account: bool):
    from qwenpaw.app.chats.models import ChatSpec, ChatsFile
    from qwenpaw.app.chats.repo import JsonChatRepository
    from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
    from qwenpaw.config.config import AgentProfileConfig, AgentProfileRef
    from qwenpaw.config.utils import get_config_path
    from qwenpaw.constant import WORKING_DIR
    from qwenpaw.schemas import Message, Role, TextContent

    if (
        WORKING_DIR.resolve() != root.resolve()
        or get_config_path().resolve() != (root / "config.json").resolve()
    ):
        raise RuntimeError("Expected an isolated test workspace.")
    profiles = {}
    for key, name, title, question, reply, note in (
        (
            "default",
            "地质建模",
            "岩心复测",
            "岩心复测完成了吗？",
            "青山项目已提交 6 组复测数据，孔隙度为 18%。",
            "青山项目最终选用了甲线方案。",
        ),
        (
            "reviewer",
            "数据复核",
            "校核温度",
            "请确认温度。",
            "青山项目，孔隙度为 21%。仍需核对测试温度。",
            "青山项目复核时，压力统一使用 MPa。",
        ),
    ):
        path = root / "workspaces" / key
        path.mkdir(parents=True)
        profile = AgentProfileRef(id=key, workspace_dir=str(path))
        profiles[key] = profile.model_dump(mode="json")
        agent = AgentProfileConfig(
            id=key,
            name=name,
            workspace_dir=str(path),
            channels={},
        )
        agent.running.reme_light_memory_config.dream_cron_enabled = False
        (path / "agent.json").write_text(
            agent.model_dump_json(exclude_none=True),
            encoding="utf-8",
        )
        (path / "MEMORY.md").write_text(
            "# 项目约定\n" + note + "\n",
            encoding="utf-8",
        )
        chat = ChatSpec(
            id=f"demo-{key}",
            name="青山项目 · " + title,
            user_id="default",
            channel="console",
            session_id=f"console-{key}",
        )
        chats = [chat]
        if key == "reviewer" and other_account:
            chats.append(
                ChatSpec(
                    id="foreign",
                    name="unrelated-owner",
                    user_id="other",
                    channel="console",
                    session_id="private-reviewer",
                ),
            )
        await JsonChatRepository(path / "chats.json").save(
            ChatsFile(chats=chats),
        )
        store = TranscriptCatalog(path)
        try:
            for row in chats:
                turn = {
                    "session_id": row.session_id,
                    "user_id": row.user_id,
                    "channel": row.channel,
                    "turn_id": f"demo-{key}",
                }
                store.start_turn(**turn)
                for index, (role, text) in enumerate(
                    ((Role.USER, question), (Role.ASSISTANT, reply)),
                ):
                    if row is not chat:
                        text = "青山项目 unrelated-owner"
                    store.upsert_message(
                        **turn,
                        ordinal=index,
                        message=Message(
                            id=f"message-{key}-{index}",
                            role=role,
                            content=[TextContent(text=text)],
                        ),
                    )
                terminal = (
                    "failed"
                    if key == "reviewer" and row is chat
                    else "completed"
                )
                store.finish_turn(**turn, status=terminal)
        finally:
            store.close()
    config = {
        "agents": {
            "profiles": profiles,
            "agent_order": list(profiles),
            "active_agent": "default",
            "language": "zh",
        },
    }
    get_config_path().write_text(json.dumps(config), encoding="utf-8")


async def _prepare_preview(api):
    url = "/api/uno/settings"
    prefs = (await api.get(url)).json()["preferences"]
    saved = await api.put(
        url,
        json={
            "expected": prefs,
            "preferences": {**prefs, "watch_topics": ["青山"]},
        },
    )
    saved.raise_for_status()
    await updates()


@asynccontextmanager
async def host(
    stage: Path,
    dist: Path,
    *,
    preview: bool,
    archive: Path,
    installer=None,
    preinstalled: bool = False,
):
    archive = archive.resolve(strict=True)
    headers = isolate(stage, dist)
    import httpx
    import uvicorn

    await _seed(stage / "work", other_account=not preview)
    if preinstalled:
        from qwenpaw.plugins.archive import safe_extract_zip

        with ZipFile(archive) as package:
            manifest = json.loads(package.read("uno/plugin.json"))
            if (
                manifest.get("id") != "uno"
                or manifest.get("type") != "general"
                or not all(p.startswith("uno/") for p in package.namelist())
            ):
                raise ValueError("Expected an independent Uno plugin ZIP")
            safe_extract_zip(package, stage / "work" / "plugins")
    from qwenpaw.app._app import app

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        sock.listen()
        port = sock.getsockname()[1]
        address = f"http://127.0.0.1:{port}"
        server = uvicorn.Server(
            uvicorn.Config(
                app,
                host="127.0.0.1",
                port=port,
                log_level="warning",
                access_log=False,
                loop="asyncio",
                proxy_headers=False,
                timeout_graceful_shutdown=5,
            ),
        )
        task = asyncio.create_task(server.serve(sockets=[sock]))
        try:
            async with httpx.AsyncClient(
                base_url=address,
                headers=headers,
                timeout=30,
                trust_env=False,
            ) as api:
                installed = preinstalled
                async with asyncio.timeout(240):
                    while not task.done():
                        if server.started and not installed:
                            await app.state.market_ready.wait()
                            await app.state.navigation_plugins_ready.wait()
                            initial = await api.get("/api/uno/overview")
                            assert (
                                initial.status_code != 200
                            ), "Uno is already installed"
                            if installer:
                                await installer(address, headers, archive)
                            else:
                                await _upload(api, archive)
                            installed = True
                        if server.started:
                            result = await api.get("/api/uno/overview")
                            if result.status_code == 200:
                                view = result.json()
                                if {"default", "reviewer"} <= {
                                    item["agent_id"]
                                    for item in view["agents"]
                                    if item["status"] in ("idle", "running")
                                } and not view["issues"]:
                                    break
                        await asyncio.sleep(0.5)
                    else:
                        await task
                        raise RuntimeError("QwenPaw stopped before startup.")
                if preview:
                    await _prepare_preview(api)
                yield api, address, headers
        finally:
            server.should_exit = True
            await asyncio.wait_for(task, timeout=60)


async def _upload(api, archive):
    upload = await api.post(
        "/api/plugins/upload",
        files={
            "file": (archive.name, archive.read_bytes(), "application/zip"),
        },
        timeout=120,
    )
    if not upload.is_success:
        raise RuntimeError(
            f"Cannot install Uno ({upload.status_code}): {upload.text[:500]}",
        )
    print("UNO_UPLOAD", upload.status_code, flush=True)
