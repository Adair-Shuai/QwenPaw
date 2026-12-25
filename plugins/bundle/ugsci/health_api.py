# -*- coding: utf-8 -*-
"""Unified health snapshot for UGSci routes, tools, dependencies, and \
engines."""

from __future__ import annotations

import errno
import json
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from .domain_engine.service import list_engines_with_probes
from .domain.deterministic.providers import default_registry
from .engine.manager import list_engines
from .tool_manifest import load_tool_manifest

_ROUTES = (
    "/api/ugsci/storage-dynamics",
    "/api/ugsci/team",
    "/api/ugsci/engines",
    "/api/ugsci/avatar",
    "/api/ugsci/sim",
    "/api/ugsci/domain-engines",
    "/api/ugsci/genui",
    "/api/ugsci/docs",
    "/api/ugsci/health",
)
_ROUTE_REGISTRATION: dict[str, dict[str, Any]] = {}


def record_route_registration(
    prefix: str,
    *,
    success: bool,
    error: str | None = None,
) -> None:
    path = f"/api{prefix}"
    _ROUTE_REGISTRATION[path] = {
        "path": path,
        "status": "registered" if success else "failed",
        "error": error,
    }


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _dependency_snapshot(
    domain_engines: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    dependencies: dict[str, dict[str, Any]] = {}
    for item in domain_engines:
        for dependency in item.get("dependency_status", {}).get(
            "dependencies",
            [],
        ):
            name = dependency.get("name")
            if not isinstance(name, str) or not name:
                continue
            current = dependencies.get(name)
            if current is None or current.get("status") == "available":
                dependencies[name] = dependency
    return [dependencies[name] for name in sorted(dependencies)]


def build_health_snapshot(plugin_dir: Path) -> dict[str, Any]:
    """Build one read-only health response without exposing local paths."""
    manifest = json.loads(
        (plugin_dir / "plugin.json").read_text(encoding="utf-8"),
    )
    tool_specs = load_tool_manifest(plugin_dir)
    domain_engines = list_engines_with_probes()
    dependencies = _dependency_snapshot(domain_engines)
    provider_registry = default_registry.describe()
    support_libraries = default_registry.support_library_status()
    simulation_engines = [
        {
            "id": engine.id,
            "name": engine.name,
            "status": engine.status,
            "version": engine.version,
            "license_status": engine.license_status,
        }
        for engine in list_engines()
    ]
    unavailable_dependencies = sum(
        dependency.get("status") == "unavailable"
        for dependency in dependencies
    )
    unknown_dependencies = sum(
        dependency.get("status") == "unknown" for dependency in dependencies
    )
    detected_engines = sum(
        engine["status"] == "detected" for engine in simulation_engines
    )
    route_rows = [
        dict(
            _ROUTE_REGISTRATION.get(
                path,
                {"path": path, "status": "unknown", "error": None},
            ),
        )
        for path in _ROUTES
    ]
    failed_routes = sum(route["status"] == "failed" for route in route_rows)
    unknown_routes = sum(route["status"] == "unknown" for route in route_rows)

    return {
        "schema_version": 1,
        "plugin": {
            "id": manifest.get("id", "ugsci"),
            "name": manifest.get("name", "UGSci"),
            "version": manifest.get("version", "unknown"),
            "status": (
                "degraded"
                if (
                    unavailable_dependencies
                    or unknown_dependencies
                    or failed_routes
                    or unknown_routes
                )
                else "healthy"
            ),
        },
        "checked_at": _utc_now_iso(),
        "summary": {
            "route_count": len(_ROUTES),
            "tool_count": len(tool_specs),
            "dependency_count": len(dependencies),
            "unavailable_dependency_count": unavailable_dependencies,
            "unknown_dependency_count": unknown_dependencies,
            "domain_engine_count": len(domain_engines),
            "provider_capability_count": len(provider_registry),
            "simulation_engine_count": len(simulation_engines),
            "detected_simulation_engine_count": detected_engines,
            "failed_route_count": failed_routes,
            "unknown_route_count": unknown_routes,
        },
        "routes": route_rows,
        "tools": [
            {
                "name": spec.name,
                "group": spec.group,
                "enabled_by_default": spec.enabled_by_default,
                "tool_type": spec.tool_type,
                "status": "declared",
            }
            for spec in tool_specs
        ],
        "dependencies": dependencies,
        "domain_engines": domain_engines,
        "provider_registry": provider_registry,
        "support_libraries": support_libraries,
        "simulation_engines": simulation_engines,
    }


class WorkspaceTarget(BaseModel):
    workspace_dir: str


def _workspace(agent_id: str, target: WorkspaceTarget) -> Path:
    # Resolve from the host registry even when agent startup failed. A stale
    # browser must not inspect or open the new location after a profile change.
    from qwenpaw.config.utils import load_config

    profile = load_config().agents.profiles.get(agent_id)
    if profile is None:
        raise HTTPException(404, "AGENT_NOT_FOUND")
    if (
        not profile.workspace_dir
        or profile.workspace_dir != target.workspace_dir
    ):
        raise HTTPException(409, "WORKSPACE_CHANGED")
    return Path(profile.workspace_dir).expanduser().absolute()


def probe_workspace(root: Path) -> str:
    """Check the execution identity, without creating/rebuilding a catalog."""
    try:
        root.stat()
        if not root.is_dir():
            return "WORKSPACE_NOT_DIRECTORY"
        with tempfile.NamedTemporaryFile(
            dir=root,
            prefix=".qwenpaw-check-",
        ) as f:
            f.write(b"1")
            f.flush()
    except FileNotFoundError:
        return "WORKSPACE_MISSING"
    except OSError as exc:
        if exc.errno == errno.ENOSPC:
            return "WORKSPACE_FULL"
        if exc.errno in (errno.EACCES, errno.EROFS, errno.EPERM):
            return "WORKSPACE_ACCESS_DENIED"
        return "WORKSPACE_IO_ERROR"

    return _probe_catalog(root / "transcript_catalog.db")


def _probe_catalog(catalog: Path) -> str:
    try:
        # A new agent may not have a database yet. Never manufacture one here.
        with catalog.open("r+b"):
            pass
    except FileNotFoundError:
        return "OK"
    except PermissionError:
        return "CATALOG_ACCESS_DENIED"
    except OSError as exc:
        return (
            "CATALOG_READONLY"
            if exc.errno == errno.EROFS
            else "CATALOG_IO_ERROR"
        )
    try:
        with closing(
            sqlite3.connect(
                catalog.as_uri() + "?mode=rw",
                uri=True,
                timeout=0.5,
            ),
        ) as db:
            db.execute("PRAGMA schema_version").fetchone()
            db.execute("BEGIN IMMEDIATE")
            db.rollback()
    except sqlite3.Error as exc:
        code = getattr(exc, "sqlite_errorcode", 0) & 0xFF
        return {
            sqlite3.SQLITE_BUSY: "CATALOG_BUSY",
            sqlite3.SQLITE_LOCKED: "CATALOG_BUSY",
            sqlite3.SQLITE_NOTADB: "CATALOG_INVALID",
            sqlite3.SQLITE_CORRUPT: "CATALOG_INVALID",
            sqlite3.SQLITE_READONLY: "CATALOG_READONLY",
            sqlite3.SQLITE_FULL: "WORKSPACE_FULL",
        }.get(code, "CATALOG_IO_ERROR")
    return "OK"


def build_health_router(plugin_dir: Path) -> APIRouter:
    router = APIRouter()

    @router.get("/health")
    def health_endpoint() -> dict[str, Any]:
        return build_health_snapshot(plugin_dir)

    @router.post("/health/workspace/{agent_id}/check")
    def check_workspace(agent_id: str, target: WorkspaceTarget) -> dict:
        code = probe_workspace(_workspace(agent_id, target))
        return {"agent_id": agent_id, "code": code}

    @router.post("/health/workspace/{agent_id}/reveal")
    def reveal_workspace(
        agent_id: str,
        target: WorkspaceTarget,
        request: Request,
    ) -> dict[str, str]:
        from qwenpaw.app.auth import is_loopback_ip, resolve_client_ip
        from qwenpaw.app.routers.community_connection import is_local_request
        from qwenpaw.services.reveal_file import open_in_file_manager

        if not is_local_request(request) or not is_loopback_ip(
            resolve_client_ip(request),
        ):
            raise HTTPException(403, "WORKSPACE_REVEAL_LOCAL_ONLY")
        root = _workspace(agent_id, target)
        try:
            open_in_file_manager(root if root.is_dir() else root.parent)
        except OSError as exc:
            raise HTTPException(409, "WORKSPACE_REVEAL_FAILED") from exc
        return {"agent_id": agent_id, "code": "OPENED"}

    return router


__all__ = [
    "build_health_router",
    "build_health_snapshot",
    "record_route_registration",
]
