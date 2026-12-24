# -*- coding: utf-8 -*-
"""Public-facing plugin endpoints for the frontend.

These routes are intentionally served without authentication so that
unauthenticated page loads (e.g. a customised login page) can fetch the
plugin list and load plugin JS/CSS bundles.

Only read operations are exposed here.  All plugin management operations
(install, upload, uninstall, reload) remain under /api/plugins/ and
require a valid Bearer token.
"""

import asyncio
import json

from fastapi import APIRouter, HTTPException, Request

from ...plugins.errors import SDKCompatibilityError
from ...plugins.lifecycle import PluginState
from ...plugins.sdk_version import validate_sdk
from ...utils.io_utils import run_sync_io
from .plugins import (
    _frontend_revision,
    _list_plugins_from_disk,
    _plugin_config_row,
    _plugin_file_response,
    serve_plugin_ui_file,
)

router = APIRouter(prefix="/frontend_plugin", tags=["frontend-plugin"])


def _is_harness(manifest):
    return "harnesses" in (manifest.sdk or {}).get("capabilities", [])


def _sdk_declaration(manifest):
    """The SDK declaration, downgraded to "not declared" when it is invalid.

    The loader rejects an incompatible declaration before a plugin loads, so
    the loaded path only ever sees valid ones. The disk fallback has no loader
    and used to forward whatever the manifest said, which made the console the
    only judge: a pre-release spelling such as ``1.2.0rc1`` is below 1.2.0
    under PEP 440 and may not carry ``themeTokens``, yet the console compared
    the raw string numerically and accepted the extended roles. Asking the
    same question on both paths keeps one decision in one place; the console
    now reads only the capability this function returns.
    """
    sdk = manifest.sdk or {}
    try:
        # Pass the id: ``legacy_storage`` paths must stay inside the plugin's
        # own namespace, and that check compares the path against this id.
        # Omitting it made every valid legacy_storage declaration fail, which
        # silently downgraded a plugin that declares 1.2.0 + themeTokens to
        # "declares no SDK", so overrideTokens rejected its roles.
        validate_sdk(sdk, manifest.id)
    except SDKCompatibilityError:
        return None, []
    version = sdk.get("version")
    capabilities = sdk.get("capabilities") or []
    return (
        version if isinstance(version, str) else None,
        (
            [item for item in capabilities if isinstance(item, str)]
            if isinstance(capabilities, list)
            else []
        ),
    )


def _executable(loader, record):
    if not record.enabled or getattr(record, "status", "active") == "failed":
        return False
    if not _is_harness(record.manifest):
        return True
    instance = loader.lifecycle.get_instance(record.manifest.id)
    return bool(
        getattr(record, "status", None) == "active"
        and instance is not None
        and instance.state is PluginState.ACTIVE
        and instance.activated,
    )


def _disk_frontends():
    # A disk copy cannot prove an SDK Harness's live activation.
    public_fields = (
        "id",
        "name",
        "version",
        "description",
        "author",
        "enabled",
        "loaded",
        "plugin_type",
        "frontend_entry",
        "frontend_revision",
    )
    rows = [
        {key: row[key] for key in public_fields}
        for row in _list_plugins_from_disk()
        if row["enabled"]
        and row["frontend_entry"]
        and not row.get("sdk_harnesses")
        and row["plugin_type"] != "app"
        and (row["id"] or "") not in ("", ".", "..")
        and not any(char in row["id"] for char in "/\\:")
    ]
    # This listing is shared with the management endpoint, whose response
    # shape is already fixed; fill the SDK declaration in here instead.
    from ...config.utils import get_plugins_dir
    from ...plugins.architecture import PluginManifest

    plugins_dir = get_plugins_dir()
    for row in rows:
        try:
            manifest = PluginManifest.from_dict(
                json.loads(
                    (plugins_dir / row["id"] / "plugin.json").read_text(
                        encoding="utf-8",
                    ),
                ),
            )
        except (OSError, ValueError):
            continue
        # Same compatibility question as the loaded path.
        row["sdk_version"], row["sdk_capabilities"] = _sdk_declaration(
            manifest,
        )
    return rows


def _has_installed_pawapp(pawapp_id: str) -> bool:
    from ...config.utils import get_plugins_dir
    from ...plugins.architecture import PluginManifest
    from ...plugins.discovery import (
        discover_plugins,
        is_disabled_plugin_dir,
        read_manifest,
    )
    from ...plugins.settings import is_plugin_enabled, read_plugin_intent

    plugins_dir = get_plugins_dir()
    try:
        if read_plugin_intent(pawapp_id, plugins_dir=plugins_dir):
            return False
        source = plugins_dir / pawapp_id
        manifest_path = source / "plugin.json"
        if manifest_path.is_file():
            if is_disabled_plugin_dir(source):
                return False
            manifest: PluginManifest | None = read_manifest(manifest_path)
        else:
            manifest = next(
                (
                    item
                    for item, _ in discover_plugins([plugins_dir]).plugins
                    if item.id == pawapp_id
                ),
                None,
            )
        return bool(
            manifest
            and manifest.id == pawapp_id
            and manifest.plugin_type == "app"
            and manifest.entry.frontend
            and not _is_harness(manifest)
            and is_plugin_enabled(_plugin_config_row(pawapp_id)),
        )
    except (OSError, ValueError, SDKCompatibilityError):
        return False


def _awaits_pawapp_scan(state, pawapp_id: str) -> bool:
    loader = getattr(state, "plugin_loader", None)
    return getattr(state, "pawapp_scan_pending", False) and (
        loader is None
        or (
            loader.get_loaded_plugin(pawapp_id) is None
            and pawapp_id not in loader.startup_blocked_plugins
        )
    )


def _disk_frontend_source(plugin_id):
    from ...config.utils import get_plugins_dir
    from ...plugins.architecture import PluginManifest
    from ...plugins.settings import is_plugin_enabled

    source = get_plugins_dir() / plugin_id
    try:
        manifest = PluginManifest.from_dict(
            json.loads(
                (source / "plugin.json").read_text(encoding="utf-8"),
            ),
        )
    except (OSError, ValueError) as exc:
        raise HTTPException(404, "Plugin frontend is unavailable") from exc
    if _is_harness(manifest) or not is_plugin_enabled(
        _plugin_config_row(plugin_id),
    ):
        raise HTTPException(404, "Plugin frontend is unavailable")
    return source


# These two shipped UIs own primary navigation. During cold boot only their
# distribution entry scripts can run ahead of backend activation.
_NAVIGATION_IDS = ("ugsci", "flowforge")
_NAVIGATION_ENTRY = "ui/dist/index.js"


def _bundled_navigation_entries(ids):
    from ...config.utils import get_plugins_dir, load_config
    from ...plugins.bundled import (
        _get_bundled_plugins_dirs,
        _is_development_environment,
        _version_tuple,
        is_plugin_uninstalled,
    )
    from ...plugins.settings import is_plugin_enabled

    config = load_config().plugins or {}
    installed = get_plugins_dir()
    roots = _get_bundled_plugins_dirs()
    entries = {}
    for plugin_id in ids:
        if not is_plugin_enabled(
            config.get(plugin_id),
        ) or is_plugin_uninstalled(
            plugin_id,
            plugins_dir=installed,
        ):
            continue
        source = next(
            (
                root / plugin_id
                for root in roots
                if (root / plugin_id / "plugin.json").is_file()
            ),
            None,
        )
        if source is None:
            continue
        try:
            manifest = json.loads((source / "plugin.json").read_bytes())
            script = source / _NAVIGATION_ENTRY
            if (
                manifest["id"] != plugin_id
                or manifest["entry"].get("frontend") != _NAVIGATION_ENTRY
                or manifest.get("sdk")
                or not script.is_file()
            ):
                continue
            version = manifest["version"]
            live = installed / plugin_id
            revision = f"{version}-{('version:' + version)[:20]}"
            if live.exists():
                previous = json.loads((live / "plugin.json").read_bytes())
                if (
                    live / _NAVIGATION_ENTRY
                ).read_bytes() != script.read_bytes():
                    continue
                if previous == manifest:
                    revision = _frontend_revision(
                        live,
                        _NAVIGATION_ENTRY,
                        version,
                    )
                elif (
                    _is_development_environment()
                    or previous | {"version": version} != manifest
                    or _version_tuple(previous["version"])
                    >= _version_tuple(version)
                    or (live / ".bundle_revision").read_text().strip()
                    != "version:" + previous["version"]
                    or live.resolve() != live.absolute()
                ):
                    # Only a normal packaged upgrade with identical UI bytes
                    # and otherwise identical metadata can reuse the new key.
                    continue
            elif _is_development_environment():
                # Source installs use a full tree revision. Let the initial
                # copy publish that revision before advertising its UI.
                continue
            entries[plugin_id] = (
                source,
                {
                    "id": plugin_id,
                    "name": manifest["name"],
                    "version": version,
                    "description": manifest.get("description", ""),
                    "author": manifest.get("author", ""),
                    "enabled": True,
                    "loaded": False,
                    "status": "starting",
                    "plugin_type": manifest["type"],
                    "frontend_entry": _NAVIGATION_ENTRY + "?bundled=1",
                    "frontend_revision": revision,
                    "harnesses": [],
                },
            )
        except (AttributeError, KeyError, OSError, ValueError, TypeError):
            continue
    return entries


def _starting_navigation(request, records):
    ready = getattr(request.app.state, "navigation_plugins_ready", None)
    if ready is None or ready.is_set():
        return []
    return [
        plugin_id
        for plugin_id in _NAVIGATION_IDS
        if (record := records.get(plugin_id)) is None
        or (
            record.enabled
            and record.status == "registered"
            and not _is_harness(record.manifest)
        )
    ]


@router.get(
    "",
    summary="List plugins (public)",
    description=(
        "Return all loaded plugins with frontend metadata. "
        "This endpoint is public so the frontend can load plugin bundles "
        "before the user has authenticated."
    ),
)
async def list_frontend_plugins(
    request: Request,
    pawapp_id: str | None = None,
    startup: bool = False,
):
    """Return every plugin that has a frontend entry point.

    Only fields required by the frontend loader are included.  Sensitive
    management data (install paths, etc.) is not exposed here.
    A targeted PawApp lookup may return 503 while discovery is pending.
    Console startup requests include activation progress alongside the list.
    """
    state = request.app.state
    if (
        pawapp_id
        and _awaits_pawapp_scan(state, pawapp_id)
        and await run_sync_io(_has_installed_pawapp, pawapp_id)
        and _awaits_pawapp_scan(state, pawapp_id)
    ):
        raise HTTPException(
            503,
            detail={"code": "PAWAPP_DISCOVERING"},
            headers={"Cache-Control": "no-store"},
        )
    # Read progress before filesystem checks yield to activation or rollback.
    pending = getattr(state, "frontend_plugins_pending", False)
    plugins = await _loaded_frontends(request)
    if startup and not pawapp_id:
        return {"plugins": plugins, "pending": pending}
    return plugins


async def _loaded_frontends(request: Request):
    state = request.app.state
    loader = getattr(request.app.state, "plugin_loader", None)
    # Standalone hosts may have no loader. During incremental startup only
    # the verified bundled navigation entries can precede live discovery.
    if (
        loader is None
        and getattr(state, "navigation_plugins_ready", None) is None
        and not getattr(state, "pawapp_scan_pending", False)
    ):
        return await run_sync_io(_disk_frontends)
    records = loader.get_all_loaded_plugins() if loader is not None else {}
    starting = _starting_navigation(request, records)
    bundled = (
        await run_sync_io(_bundled_navigation_entries, starting)
        if starting
        else {}
    )
    # A live record can appear or fail while filesystem checks run.
    loader = getattr(request.app.state, "plugin_loader", None)
    records = loader.get_all_loaded_plugins() if loader is not None else {}
    eligible = set(_starting_navigation(request, records))
    result = [row for key, (_, row) in bundled.items() if key in eligible]
    projected = {row["id"] for row in result}
    if projected:
        request.app.state.startup_navigation_ui.update(projected)
    for _plugin_id, record in records.items():
        if _plugin_id in projected:
            continue
        if not _executable(loader, record):
            continue
        manifest = record.manifest
        frontend_revision = await asyncio.to_thread(
            _frontend_revision,
            record.source_path,
            manifest.entry.frontend,
            manifest.version,
        )
        sdk_version, sdk_capabilities = _sdk_declaration(manifest)
        result.append(
            {
                "id": manifest.id,
                "name": manifest.name,
                "version": manifest.version,
                "description": manifest.description,
                "author": manifest.author,
                "enabled": record.enabled,
                "loaded": True,
                "plugin_type": manifest.plugin_type,
                "frontend_entry": manifest.entry.frontend,
                "frontend_revision": frontend_revision,
                "status": getattr(record, "status", "active"),
                "sdk_version": sdk_version,
                "sdk_capabilities": sdk_capabilities,
                "harnesses": (
                    [
                        item["id"]
                        for item in (manifest.meta or {}).get("harnesses", [])
                    ]
                    if _is_harness(manifest)
                    else []
                ),
            },
        )

    return result


@router.get(
    "/{plugin_id}/files/{file_path:path}",
    summary="Serve plugin static file (public)",
    description=(
        "Serve a static asset (JS, CSS, images) from a plugin's directory. "
        "Public so plugin bundles can be loaded on the unauthenticated "
        "login page."
    ),
)
async def serve_frontend_plugin_file(
    plugin_id: str,
    file_path: str,
    request: Request,
):
    """Delegate to the authenticated static-file handler in plugins.py.

    Path-traversal protection is handled inside serve_plugin_ui_file.
    """
    loader = getattr(request.app.state, "plugin_loader", None)
    if request.query_params.get("bundled") == "1":
        if plugin_id not in _NAVIGATION_IDS or file_path != _NAVIGATION_ENTRY:
            raise HTTPException(404, "Plugin frontend is unavailable")
        entries = await run_sync_io(_bundled_navigation_entries, [plugin_id])
        loader = getattr(request.app.state, "plugin_loader", None)
        record = loader.get_loaded_plugin(plugin_id) if loader else None
        if plugin_id not in entries:
            raise HTTPException(404, "Plugin frontend is unavailable")
        if record is None:
            available = plugin_id in _starting_navigation(request, {})
        else:
            available = (
                record.status in {"registered", "active"}
                and _executable(loader, record)
                and not _is_harness(record.manifest)
            )
        if not available:
            raise HTTPException(404, "Plugin frontend is unavailable")
        source, row = entries[plugin_id]
        if request.query_params.get("v") != row["frontend_revision"]:
            raise HTTPException(404, "Plugin frontend changed")
        return await run_sync_io(
            _plugin_file_response,
            source,
            file_path,
            versioned_entry=True,
        )
    if loader is None:
        source = await run_sync_io(_disk_frontend_source, plugin_id)
        return await run_sync_io(
            _plugin_file_response,
            source,
            file_path,
            versioned_entry=bool(request.query_params.get("v")),
        )
    record = loader.get_loaded_plugin(plugin_id)
    if record is None or not _executable(loader, record):
        raise HTTPException(404, "Plugin frontend is unavailable")
    response = await serve_plugin_ui_file(plugin_id, file_path, request)
    if loader.get_loaded_plugin(plugin_id) is not record or not _executable(
        loader,
        record,
    ):
        raise HTTPException(404, "Plugin frontend is unavailable")
    return response
