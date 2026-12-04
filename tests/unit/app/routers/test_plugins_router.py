# -*- coding: utf-8 -*-
# pylint: disable=protected-access
"""Plugin-list publication during incremental backend startup."""

from __future__ import annotations

import asyncio
import hashlib
import json
import shutil
import zipfile
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from qwenpaw.app import _app
from qwenpaw.app.routers import frontend_plugin as frontend_router
from qwenpaw.app.routers import plugins as plugin_router
from qwenpaw.plugins.loader import PluginLoader


def _loaded_record(plugin_id: str):
    manifest = SimpleNamespace(
        id=plugin_id,
        name=f"Loaded {plugin_id}",
        version="1.0.0",
        description="loaded",
        author="UGSci",
        plugin_type="general",
        sdk=None,
        meta={},
        entry=SimpleNamespace(frontend="dist/index.js"),
    )
    return SimpleNamespace(manifest=manifest, enabled=True)


def test_partial_loader_merges_not_yet_loaded_disk_plugins(
    monkeypatch,
    tmp_path,
):
    record = _loaded_record("loaded")
    record.source_path = tmp_path
    loader = SimpleNamespace(
        get_all_loaded_plugins=lambda: {"loaded": record},
    )
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=loader)),
    )
    monkeypatch.setattr(
        plugin_router,
        "_list_plugins_from_disk",
        lambda: [
            {"id": "loaded", "loaded": False, "name": "stale"},
            {"id": "pending", "loaded": False, "name": "Pending"},
        ],
    )

    result = asyncio.run(plugin_router.list_plugins(request))

    assert [item["id"] for item in result] == ["loaded", "pending"]
    assert result[0]["loaded"] is True
    assert result[0]["name"] == "Loaded loaded"
    assert result[1]["loaded"] is False


def test_frontend_manifest_exposes_each_loaded_plugin_immediately(
    monkeypatch,
    tmp_path,
):
    record = _loaded_record("ugsci")
    record.source_path = tmp_path
    loader = SimpleNamespace(
        get_all_loaded_plugins=lambda: {"ugsci": record},
    )
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=loader)),
    )
    monkeypatch.setattr(
        frontend_router,
        "_frontend_revision",
        lambda *_args: "1.0.0-revision",
    )

    result = asyncio.run(frontend_router.list_frontend_plugins(request))

    assert [item["id"] for item in result] == ["ugsci"]
    assert result[0]["frontend_revision"] == "1.0.0-revision"


def test_bundled_status_reports_incremental_loaded_count():
    loader = SimpleNamespace(
        get_all_loaded_plugins=lambda: {
            "ugsci": object(),
            "ugsci_research": object(),
        },
    )
    state = SimpleNamespace(
        plugin_loader=loader,
        bundled_plugins_status={
            "state": "files_ready",
            "installed": [],
            "error": None,
        },
    )
    request = SimpleNamespace(app=SimpleNamespace(state=state))

    result = _app.get_bundled_plugins_status(request)

    assert result["loaded_count"] == 2


@pytest.mark.asyncio
async def test_shipped_navigation_is_available_before_backend_discovery(
    tmp_path,
    monkeypatch,
):
    from qwenpaw.config import utils as config_utils
    from qwenpaw.plugins import bundled

    installed = tmp_path / "installed"
    installed.mkdir()
    monkeypatch.setattr(config_utils, "get_plugins_dir", lambda: installed)
    monkeypatch.setattr(
        config_utils,
        "load_config",
        lambda: SimpleNamespace(plugins={}),
    )
    monkeypatch.setenv("QWENPAW_BUNDLED_PLUGIN_HASH", "0")
    roots = bundled._get_bundled_plugins_dirs()
    source = next(
        root / "ugsci"
        for root in roots
        if (root / "ugsci/plugin.json").is_file()
    )
    state = SimpleNamespace(
        plugin_loader=None,
        navigation_plugins_ready=asyncio.Event(),
        startup_navigation_ui=set(),
    )
    request = SimpleNamespace(
        app=SimpleNamespace(state=state),
        query_params={},
    )
    rows = await frontend_router.list_frontend_plugins(request)
    assert {row["id"] for row in rows} == {"ugsci", "flowforge"}
    row = next(row for row in rows if row["id"] == "ugsci")
    assert row["status"] == "starting" and not row["loaded"]
    request.query_params = {"bundled": "1", "v": row["frontend_revision"]}
    entry = "ui/dist/index.js"
    response = await frontend_router.serve_frontend_plugin_file(
        "ugsci",
        entry,
        request,
    )
    assert Path(response.path).resolve() == (source / entry).resolve()

    live = installed / "ugsci"
    (live / "ui/dist").mkdir(parents=True)
    shutil.copy(source / "plugin.json", live)
    shutil.copy(source / entry, live / entry)
    (live / ".bundle_revision").write_text(
        "version:" + row["version"],
        encoding="utf-8",
    )
    assert row["frontend_revision"] == plugin_router._frontend_revision(
        live,
        entry,
        row["version"],
    )
    manifest = json.loads((source / "plugin.json").read_bytes())
    for previous, expected in [("0.0.1", True), ("999.0.0", False)]:
        (live / "plugin.json").write_text(
            json.dumps(manifest | {"version": previous}),
            encoding="utf-8",
        )
        (live / ".bundle_revision").write_text("version:" + previous)
        versions = {
            item["id"]: item["frontend_revision"]
            for item in await frontend_router.list_frontend_plugins(request)
        }
        assert (versions.get("ugsci") == row["frontend_revision"]) is expected
    shutil.copy(source / "plugin.json", live)
    with pytest.raises(HTTPException) as denied:
        await frontend_router.serve_frontend_plugin_file(
            "ugsci",
            "plugin.py",
            request,
        )
    assert denied.value.status_code == 404

    (live / entry).write_text("custom entry", encoding="utf-8")
    assert "ugsci" not in {
        item["id"]
        for item in await frontend_router.list_frontend_plugins(request)
    }
    monkeypatch.setattr(
        config_utils,
        "load_config",
        lambda: SimpleNamespace(plugins={"flowforge": {"enabled": False}}),
    )
    assert await frontend_router.list_frontend_plugins(request) == []
    shutil.copy(source / entry, live / entry)
    bundled.mark_plugin_uninstalled("ugsci", plugins_dir=installed)
    assert await frontend_router.list_frontend_plugins(request) == []
    state.navigation_plugins_ready.set()
    assert await frontend_router.list_frontend_plugins(request) == []


@pytest.mark.asyncio
async def test_early_navigation_reads_wait_for_the_real_route():
    import httpx
    from fastapi import FastAPI
    from qwenpaw.app.navigation_startup import NavigationStartupMiddleware

    app = FastAPI()
    app.state.navigation_plugins_ready = asyncio.Event()
    app.state.startup_navigation_ui = {"ugsci"}
    app.add_middleware(NavigationStartupMiddleware, wait_timeout=0.1)

    @app.get("/api/core")
    async def core():
        return "available"

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app),
        base_url="http://test",
    ) as client:
        assert not app.state.navigation_plugins_ready.is_set()
        assert (await client.get("/api/core")).json() == "available"
        assert (await client.post("/api/ugsci/resource")).status_code == 503

        stalled = await client.get("/api/ugsci/stalled")
        assert stalled.status_code == 503
        assert stalled.headers["Retry-After"] == "1"
        read = asyncio.create_task(client.get("/api/ugsci/resource"))
        await asyncio.sleep(0)

        @app.get("/api/ugsci/resource")
        async def resource():
            return "plugin data"

        app.state.navigation_plugins_ready.set()
        assert (
            await asyncio.wait_for(read, timeout=2)
        ).json() == "plugin data"


def test_status_changes_when_registered_frontend_activates():
    record = _loaded_record("ugsci")
    record.status = "registered"
    loader = SimpleNamespace(get_all_loaded_plugins=lambda: {"ugsci": record})
    state = SimpleNamespace(
        plugin_loader=loader,
        bundled_plugins_status={"state": "registry_ready"},
    )
    request = SimpleNamespace(app=SimpleNamespace(state=state))

    before = _app.get_bundled_plugins_status(request)
    record.status = "active"
    after = _app.get_bundled_plugins_status(request)
    assert before["loaded_count"] == after["loaded_count"] == 1
    assert before["active_frontend_count"] == 0
    assert after["active_frontend_count"] == 1


def _write_plugin_zip(path, *, plugin_id="external-plugin", version="2.0.0"):
    manifest = {
        "id": plugin_id,
        "name": "External Plugin",
        "version": version,
        "type": "general",
        "entry": {},
    }
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr(
            f"{plugin_id}/plugin.json",
            json.dumps(manifest),
        )
        archive.writestr(f"{plugin_id}/main.py", "VALUE = 2\n")


def test_external_upgrade_archive_must_match_catalog_entry(tmp_path):
    archive = tmp_path / "plugin.zip"
    _write_plugin_zip(archive, plugin_id="actual-plugin")

    with pytest.raises(ValueError, match="Plugin id does not match"):
        plugin_router._validate_upgrade_archive(
            archive,
            expected_plugin_id="selected-plugin",
            expected_version="2.0.0",
        )


@pytest.mark.parametrize(
    "interrupt_tasks,busy",
    [(False, False), (False, True), (True, True)],
)
def test_replace_installed_plugin_uses_backend_lifecycle(
    monkeypatch,
    tmp_path,
    interrupt_tasks,
    busy,
):
    plugins_dir = tmp_path / "plugins"
    installed = plugins_dir / "external-plugin"
    installed.mkdir(parents=True)
    (installed / "plugin.json").write_text(
        json.dumps({"id": "external-plugin", "version": "1.0.0"}),
        encoding="utf-8",
    )
    archive = tmp_path / "external-plugin.zip"
    _write_plugin_zip(archive)

    digest = hashlib.sha256(archive.read_bytes()).hexdigest()

    async def fake_download(_source, destination):
        shutil.copyfile(archive, destination)

    calls = []

    async def fake_load(
        loader,
        request,
        source_path,
        *,
        force,
        interrupt_tasks=False,
        installation_source="",
        after_force_unload=None,
    ):
        from qwenpaw.plugins.activity import PluginBusyError

        assert callable(after_force_unload)
        assert installation_source == (
            "https://download.qwenpaw.agentscope.io/external-plugin.zip"
        )
        calls.append((loader, request, source_path, force, interrupt_tasks))
        if busy and not interrupt_tasks:
            raise PluginBusyError("external-plugin", 1, can_interrupt=True)
        return SimpleNamespace(
            enabled=True,
            global_enabled=True,
            status="active",
            diagnostics=[],
            update_needs_restart=False,
            manifest=SimpleNamespace(
                id="external-plugin",
                name="External Plugin",
                version="2.0.0",
            ),
        )

    from qwenpaw.config import utils as config_utils

    monkeypatch.setattr(config_utils, "get_plugins_dir", lambda: plugins_dir)
    monkeypatch.setattr(plugin_router, "_async_download", fake_download)
    monkeypatch.setattr(
        plugin_router,
        "_load_plugin_with_optional_force_reinstall",
        fake_load,
    )
    loader = PluginLoader([plugins_dir])
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=loader)),
    )

    operation = plugin_router.replace_installed_plugin(
        plugin_router.ReplacePluginRequest(
            source=(
                "https://download.qwenpaw.agentscope.io/" "external-plugin.zip"
            ),
            plugin_id="external-plugin",
            version="2.0.0",
            sha256=digest,
            interrupt_tasks=interrupt_tasks,
        ),
        request,
    )
    if busy and not interrupt_tasks:
        with pytest.raises(HTTPException) as caught:
            asyncio.run(operation)
        assert caught.value.status_code == 409
        assert caught.value.detail["code"] == "plugin_busy"
        assert caught.value.detail["can_interrupt"] is True
        assert len(calls) == 1, "Busy rejection must not trigger rollback"
        assert (
            json.loads((installed / "plugin.json").read_text())["version"]
            == "1.0.0"
        )
        return
    result = asyncio.run(operation)

    assert result["id"] == "external-plugin"
    assert result["version"] == "2.0.0"
    assert result["restart_required"] is False
    assert len(calls) == 1
    assert calls[0][3] is True
    assert calls[0][4] is interrupt_tasks
    backup = result["backup_path"]
    assert backup is not None
    with open(f"{backup}/plugin.json", encoding="utf-8") as handle:
        assert json.load(handle)["version"] == "1.0.0"


def test_replace_installed_plugin_requires_sha256_for_ugsci_host():
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=object())),
    )

    with pytest.raises(HTTPException) as caught:
        asyncio.run(
            plugin_router.replace_installed_plugin(
                plugin_router.ReplacePluginRequest(
                    source=(
                        "https://ugsci-download.oss-cn-beijing.aliyuncs.com/"
                        "ugsci.zip"
                    ),
                    plugin_id="ugsci",
                    version="2.0.0",
                ),
                request,
            ),
        )
    assert caught.value.status_code == 400
    assert "SHA256" in caught.value.detail


def test_replace_installed_plugin_rejects_unapproved_host():
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=object())),
    )

    with pytest.raises(HTTPException) as caught:
        asyncio.run(
            plugin_router.replace_installed_plugin(
                plugin_router.ReplacePluginRequest(
                    source="https://example.com/plugin.zip",
                    plugin_id="external-plugin",
                ),
                request,
            ),
        )
    assert caught.value.status_code == 400
    assert "approved external catalog" in caught.value.detail


@pytest.mark.parametrize(
    "invalid_source",
    ["outside", "nested", "parent", "id", "version", "incompatible"],
)
def test_replace_bundled_plugin_rejects_untrusted_or_mismatched_source(
    monkeypatch,
    tmp_path,
    invalid_source,
):
    """Reject untrusted local updates before any runtime mutation."""
    from unittest.mock import AsyncMock

    from qwenpaw.plugins import download_catalog

    source = tmp_path / "bundled/tool/catalog-plugin"
    source.mkdir(parents=True)
    manifest = {
        "id": "catalog-plugin",
        "version": "1.1.0",
        "qwenpaw_version": {
            "min": "2.0.0",
            "max": "1.0.0" if invalid_source == "incompatible" else "3.0.0",
        },
    }
    (source / "plugin.json").write_text(json.dumps(manifest), encoding="utf-8")
    monkeypatch.setattr(
        download_catalog,
        "__file__",
        str(tmp_path / "download_catalog.py"),
    )
    requested = source
    if invalid_source == "outside":
        requested = tmp_path / "untrusted"
        shutil.copytree(source, requested)
    elif invalid_source == "nested":
        requested = source / "nested"
        requested.mkdir()
        (requested / "plugin.json").write_text(json.dumps(manifest))
    elif invalid_source == "parent":
        requested = source.parent
    download = AsyncMock()
    install = AsyncMock()
    monkeypatch.setattr(plugin_router, "_async_download", download)
    monkeypatch.setattr(
        plugin_router,
        "_load_plugin_with_optional_force_reinstall",
        install,
    )
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=object())),
    )
    with pytest.raises(HTTPException) as caught:
        asyncio.run(
            plugin_router.replace_installed_plugin(
                plugin_router.ReplacePluginRequest(
                    source=str(requested.resolve()),
                    plugin_id=(
                        "wrong-id"
                        if invalid_source == "id"
                        else "catalog-plugin"
                    ),
                    version="9.0.0"
                    if invalid_source == "version"
                    else "1.1.0",
                ),
                request,
            ),
        )
    assert caught.value.status_code == 400
    download.assert_not_called()
    install.assert_not_called()


def _catalog_upgrade_source(
    monkeypatch,
    tmp_path,
    source_kind,
    plugin_id,
    archive,
):
    """Select the real offline catalog row or verified remote fixture."""
    source = (
        "https://download.qwenpaw.agentscope.io/"
        "isolated-upgrade-lifecycle-1.1.0.zip"
    )
    if source_kind.startswith("bundled"):
        from qwenpaw.plugins import download_catalog

        catalog_root = tmp_path / "catalog"
        bundled_source = catalog_root / "bundled/tool" / plugin_id
        with zipfile.ZipFile(archive) as bundle:
            bundle.extractall(bundled_source.parent)
        monkeypatch.setattr(
            download_catalog,
            "__file__",
            str(catalog_root / "download_catalog.py"),
        )
        monkeypatch.setattr(
            download_catalog,
            "_build_remote_plugin_catalog",
            lambda: {"plugins": [], "error": "offline"},
        )
        catalog = asyncio.run(plugin_router.get_plugin_catalog())
        entry = next(
            item
            for item in catalog["plugins"]
            if item["plugin_id"] == plugin_id
        )
        assert entry["upgrade_available"] is True
        source = entry["install_url"]

        async def reject_download(*_args):
            pytest.fail("Bundled catalog updates must not download an archive")

        monkeypatch.setattr(plugin_router, "_async_download", reject_download)
    return source


async def _upgrade_while_active(body, request, installed):
    """Exercise busy rejection and explicit interruption on a real loader."""
    loader = request.app.state.plugin_loader
    plugin_id = body.plugin_id
    entered = asyncio.Event()

    async def invoke():
        with loader.lifecycle.activity(plugin_id).invocation():
            entered.set()
            await asyncio.Future()

    task = asyncio.create_task(invoke())
    try:
        await entered.wait()
        with pytest.raises(HTTPException) as caught:
            await plugin_router.replace_installed_plugin(body, request)
        assert caught.value.status_code == 409
        assert caught.value.detail["can_interrupt"] is True
        assert not task.done()
        assert loader.get_loaded_plugin(plugin_id).manifest.version == "1.0.0"
        assert (
            json.loads((installed / "plugin.json").read_text())["version"]
            == "1.0.0"
        )
        body.interrupt_tasks = True
        result = await plugin_router.replace_installed_plugin(
            body,
            request,
        )
        assert task.cancelled()
        return result
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


def _write_upgrade_archive(archive, plugin_id, source_kind):
    """Build a real candidate ZIP, including an invalid activation fixture."""
    candidate_manifest = {
        "id": plugin_id,
        "name": "Isolated Upgrade Lifecycle",
        "version": "1.1.0",
        "type": "general",
        "qwenpaw_version": {"min": "2.0.0", "max": "3.0.0"},
        "entry": {"frontend": "dist/index.js"},
    }
    if source_kind == "bundled-broken":
        candidate_manifest["entry"]["backend"] = "plugin.py"
    with zipfile.ZipFile(archive, "w") as bundle:
        bundle.writestr(
            f"{plugin_id}/plugin.json",
            json.dumps(candidate_manifest),
        )
        bundle.writestr(
            f"{plugin_id}/dist/index.js",
            "export const version = '1.1.0';\n",
        )
        if source_kind == "bundled-broken":
            bundle.writestr(
                f"{plugin_id}/plugin.py",
                "raise RuntimeError('broken bundled candidate')\n",
            )


@pytest.mark.parametrize(
    "source_kind,active_invocation",
    [
        ("external", False),
        ("external", True),
        ("bundled", False),
        ("bundled-preserve", False),
        ("bundled", True),
        ("bundled-failed", False),
        ("bundled-broken", False),
    ],
)
def test_replace_installed_plugin_full_isolated_lifecycle(
    monkeypatch,
    tmp_path,
    source_kind,
    active_invocation,
):
    """Catalog updates use real backup, disk swap, busy gates and reload."""
    plugin_id = "isolated-upgrade-lifecycle"
    plugins_dir, installed = _create_installed_plugin(
        tmp_path,
        plugin_id,
        source_kind,
    )
    archive = tmp_path / "upgrade.zip"
    _write_upgrade_archive(archive, plugin_id, source_kind)

    async def fake_download(_source, destination):
        shutil.copyfile(archive, destination)

    async def no_reload(_request):
        return None

    async def no_post_load(_request, _plugin_id):
        return None

    from qwenpaw.config import utils as config_utils

    monkeypatch.setattr(config_utils, "get_plugins_dir", lambda: plugins_dir)
    monkeypatch.setattr(plugin_router, "_async_download", fake_download)
    monkeypatch.setattr(
        plugin_router,
        "_schedule_all_agents_reload",
        no_reload,
    )
    monkeypatch.setattr(plugin_router, "_post_load_setup", no_post_load)
    loader = PluginLoader([plugins_dir])
    if source_kind == "bundled-failed":
        from qwenpaw.plugins.architecture import PluginManifest

        manifest = PluginManifest.from_dict(
            json.loads((installed / "plugin.json").read_text()),
        )
        initial = asyncio.run(loader.load_plugin(manifest, installed))
    else:
        initial = asyncio.run(
            loader.load_plugin_from_path(installed, install_dir=plugins_dir),
        )
    assert initial.manifest.version == "1.0.0"
    if source_kind == "bundled-failed":
        assert initial.status == "failed"
    request = SimpleNamespace(
        app=SimpleNamespace(state=SimpleNamespace(plugin_loader=loader)),
    )

    source = _catalog_upgrade_source(
        monkeypatch,
        tmp_path,
        source_kind,
        plugin_id,
        archive,
    )

    preserved = installed / "data" / "user-record.txt"
    if source_kind == "bundled-preserve":
        preserved.parent.mkdir()
        preserved.write_text("user data", encoding="utf-8")

    async def upgrade():
        body = plugin_router.ReplacePluginRequest(
            source=source,
            defer_if_needed=source_kind == "bundled-preserve",
            plugin_id=plugin_id,
            version="1.1.0",
            sha256=(
                hashlib.sha256(archive.read_bytes()).hexdigest()
                if source_kind == "external"
                else None
            ),
        )
        if not active_invocation:
            return await plugin_router.replace_installed_plugin(body, request)
        return await _upgrade_while_active(body, request, installed)

    if source_kind == "bundled-broken":
        with pytest.raises(HTTPException) as caught:
            asyncio.run(upgrade())
        assert caught.value.status_code == 500
        assert "broken bundled candidate" in caught.value.detail
        restored = loader.get_loaded_plugin(plugin_id)
        assert restored.manifest.version == "1.0.0"
        assert restored.status == "active"
        assert (
            json.loads((installed / "plugin.json").read_text())["version"]
            == "1.0.0"
        )
        assert "1.0.0" in (installed / "dist/index.js").read_text()
        return
    result = asyncio.run(upgrade())
    if source_kind == "bundled-preserve":
        assert preserved.read_text(encoding="utf-8") == "user data"
        assert not (Path(source) / "data").exists()

    assert result["version"] == "1.1.0"
    assert loader.get_loaded_plugin(plugin_id).manifest.version == "1.1.0"
    assert loader.get_loaded_plugin(plugin_id).status == "active"
    assert (
        json.loads((installed / "plugin.json").read_text(encoding="utf-8"))[
            "version"
        ]
        == "1.1.0"
    )
    assert "1.1.0" in (installed / "dist" / "index.js").read_text(
        encoding="utf-8",
    )
    backup = Path(result["backup_path"])
    assert (
        json.loads((backup / "plugin.json").read_text(encoding="utf-8"))[
            "version"
        ]
        == "1.0.0"
    )


def _create_installed_plugin(tmp_path, plugin_id, source_kind):
    plugins_dir = tmp_path / "plugins"
    installed = plugins_dir / plugin_id
    (installed / "dist").mkdir(parents=True)
    (installed / "plugin.json").write_text(
        json.dumps(
            {
                "id": plugin_id,
                "name": "Isolated Upgrade Lifecycle",
                "version": "1.0.0",
                "type": "general",
                "qwenpaw_version": {
                    "min": "2.0.0",
                    "max": "2.2.0"
                    if source_kind == "bundled-failed"
                    else "3.0.0",
                },
                "entry": {"frontend": "dist/index.js"},
            },
        ),
        encoding="utf-8",
    )
    (installed / "dist" / "index.js").write_text(
        "export const version = '1.0.0';\n",
        encoding="utf-8",
    )
    return plugins_dir, installed
