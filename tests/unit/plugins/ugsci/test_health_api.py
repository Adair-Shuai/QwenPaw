# -*- coding: utf-8 -*-
"""Tests for the unified UGSci capability health endpoint."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from plugins.bundle.ugsci import health_api


def test_health_endpoint_returns_complete_capability_snapshot(
    monkeypatch,
) -> None:
    plugin_dir = Path(health_api.__file__).parent
    monkeypatch.setattr(
        health_api,
        "list_engines_with_probes",
        lambda: [
            {
                "schema_version": 1,
                "engine": {
                    "id": "well-log-processing",
                    "name": "测井数据处理",
                },
                "dependency_status": {
                    "overall": "unavailable",
                    "dependencies": [
                        {
                            "name": "lasio",
                            "status": "unavailable",
                            "reason": "Package 'lasio' not found",
                            "install_hint": "python -m pip install lasio",
                            "enable_hint": "安装后重新检测",
                        },
                    ],
                },
                "checked_at": "2026-08-10T00:00:00Z",
            },
        ],
    )
    monkeypatch.setattr(
        health_api,
        "list_engines",
        lambda: [
            SimpleNamespace(
                id="eclipse",
                name="Eclipse",
                status="detected",
                version="2025.1",
                license_status="ok",
            ),
        ],
    )
    app = FastAPI()
    app.include_router(
        health_api.build_health_router(plugin_dir),
        prefix="/api/ugsci",
    )

    response = TestClient(app).get("/api/ugsci/health")

    assert response.status_code == 200
    data = response.json()
    manifest_tools = json.loads(
        (plugin_dir / "plugin.json").read_text(encoding="utf-8"),
    )["meta"]["tools"]
    assert data["plugin"]["id"] == "ugsci"
    assert data["plugin"]["version"]
    assert data["plugin"]["status"] == "degraded"
    assert data["summary"]["tool_count"] == len(manifest_tools)
    assert data["summary"]["route_count"] >= 8
    assert data["summary"]["detected_simulation_engine_count"] == 1
    assert data["dependencies"][0]["install_hint"]
    assert {tool["group"] for tool in data["tools"]} == {
        tool["group"] for tool in manifest_tools
    }
    assert not any(
        key in str(data)
        for key in ("executable_path", "install_dir", "module_paths")
    )


def test_workspace_health_uses_registered_target_and_preserves_catalog(
    tmp_path,
    monkeypatch,
):
    import sqlite3
    from contextlib import closing
    from qwenpaw.config import utils
    from qwenpaw.services import reveal_file

    root = tmp_path / "目录 #1"
    profile = SimpleNamespace(workspace_dir=str(root))
    registry = SimpleNamespace(
        agents=SimpleNamespace(profiles={"geo": profile}),
    )
    monkeypatch.setattr(utils, "load_config", lambda: registry)
    opened = []
    monkeypatch.setattr(reveal_file, "open_in_file_manager", opened.append)
    app = FastAPI()
    app.include_router(health_api.build_health_router(tmp_path))
    client = TestClient(
        app,
        base_url="http://localhost",
        client=("127.0.0.1", 51000),
    )
    base = "/health/workspace/geo/"
    target = {"workspace_dir": str(root)}

    def check():
        return client.post(base + "check", json=target).json()["code"]

    assert check() == "WORKSPACE_MISSING"
    assert not root.exists()
    root.mkdir()
    assert check() == "OK"
    assert not list(root.iterdir())
    catalog = root / "transcript_catalog.db"
    with closing(sqlite3.connect(catalog)) as db:
        db.execute("CREATE TABLE history (title TEXT)")
        db.execute(
            "INSERT INTO history VALUES (?)",
            ("attempt to write a readonly database",),
        )
        db.commit()
        before = catalog.read_bytes()
        db.execute("BEGIN IMMEDIATE")
        assert check() == "CATALOG_BUSY"
        db.rollback()
        assert check() == "OK"
        assert catalog.read_bytes() == before
    assert client.post(base + "reveal", json=target).is_success
    remote = TestClient(
        app,
        base_url="http://localhost",
        client=("192.0.2.10", 51000),
    )
    assert remote.post(base + "reveal", json=target).status_code == 403
    assert (
        client.post(
            base + "reveal",
            json=target,
            headers={"Origin": "https://example.org"},
        ).status_code
        == 403
    )
    profile.workspace_dir = str(tmp_path)
    for action in ("check", "reveal"):
        assert client.post(base + action, json=target).status_code == 409
    assert opened == [root]
    assert (
        client.post("/health/workspace/missing/check", json=target).status_code
        == 404
    )


def test_workspace_health_distinguishes_permission_and_invalid_index(
    tmp_path,
    monkeypatch,
):
    import errno

    catalog = tmp_path / "transcript_catalog.db"
    catalog.write_bytes(b"not a valid SQLite database")
    assert health_api.probe_workspace(tmp_path) == "CATALOG_INVALID"
    original = Path.open

    def readonly(path, mode="r", *args, **kwargs):
        if path == catalog and mode == "r+b":
            raise PermissionError(errno.EACCES, "denied")
        return original(path, mode, *args, **kwargs)

    monkeypatch.setattr(Path, "open", readonly)
    assert health_api.probe_workspace(tmp_path) == "CATALOG_ACCESS_DENIED"
    assert catalog.read_bytes() == b"not a valid SQLite database"
