# -*- coding: utf-8 -*-
"""Unit tests for src/qwenpaw/plugins/download_catalog.py."""

from __future__ import annotations

import http.client
import json
import shutil
from pathlib import Path
from unittest.mock import patch

import pytest

from qwenpaw.plugins.download_catalog import (
    PLUGIN_DOWNLOAD_CDN,
    _build_remote_plugin_catalog as build_plugin_catalog,
    _is_entry_compatible,
)


@pytest.fixture(autouse=True)
def _stable_host_version(monkeypatch):
    """Keep range examples independent of the release under development."""
    monkeypatch.setattr("qwenpaw.__version__.__version__", "2.2.2")


@pytest.mark.parametrize(
    "failure",
    [
        ConnectionResetError("connection reset"),
        http.client.IncompleteRead(b"partial", 10),
    ],
)
def test_main_catalog_transport_failure_returns_fallback(
    failure: Exception,
) -> None:
    with patch(
        "qwenpaw.plugins.download_catalog._fetch_json",
        side_effect=failure,
    ):
        result = build_plugin_catalog()

    assert not result["plugins"]
    assert result["error"] == "Failed to fetch plugin catalog index"


@pytest.mark.parametrize(
    "failure",
    [
        ConnectionResetError("connection reset"),
        http.client.IncompleteRead(b"partial", 10),
    ],
)
def test_plugins_catalog_transport_failure_returns_fallback(
    failure: Exception,
) -> None:
    main_index = {"products": {"plugins": {"index_url": "/plugins.json"}}}
    with patch(
        "qwenpaw.plugins.download_catalog._fetch_json",
        side_effect=[main_index, failure],
    ):
        result = build_plugin_catalog()

    assert not result["plugins"]
    assert result["error"] == "Failed to fetch plugins metadata"


@pytest.mark.parametrize(
    ("kind", "url"),
    [
        ("python", "/plugins/demo-1.0.0.zip"),
        ("harness", "/plugins/harness/demo/demo-1.0.0.zip"),
    ],
)
def test_build_plugin_catalog_returns_normalized_plugins(
    kind: str,
    url: str,
) -> None:
    main_index = {"products": {"plugins": {"index_url": "/plugins.json"}}}
    plugins_index = {
        "updated_at": "2026-09-14T00:00:00Z",
        "files": {
            "demo-1.0.0": {
                "id": "demo-1.0.0",
                "plugin_id": "demo",
                "name": {"en-US": "Demo"},
                "description": {"en-US": "A demo plugin"},
                "version": "1.0.0",
                "platform": kind,
                "url": url,
            },
        },
    }
    with (
        patch(
            "qwenpaw.plugins.download_catalog._fetch_json",
            side_effect=[main_index, plugins_index],
        ),
        patch(
            "qwenpaw.plugins.download_catalog._installed_plugin_ids",
            return_value={},
        ),
    ):
        result = build_plugin_catalog()

    assert result["error"] is None
    assert result["updated_at"] == "2026-09-14T00:00:00Z"
    assert result["plugins"] == [
        {
            "id": "demo-1.0.0",
            "plugin_id": "demo",
            "name": "Demo",
            "description": "A demo plugin",
            "description_i18n": {"en-US": "A demo plugin"},
            "version": "1.0.0",
            "author": "",
            "channel": "ugsci",
            "kind": kind,
            "size": "",
            "sha256": "",
            "install_url": PLUGIN_DOWNLOAD_CDN + url,
            "installed": False,
            "installed_version": None,
            "upgrade_available": False,
        },
    ]


@pytest.mark.parametrize(
    ("host_version", "mcp_available"),
    [("2.3.0.post1", False), ("2.3.1b1", True)],
)
def test_bundled_hubs_remain_installable_when_cdn_is_unavailable(
    host_version: str,
    mcp_available: bool,
) -> None:
    from qwenpaw.plugins.download_catalog import (
        build_plugin_catalog as catalog,
    )

    with (
        patch("qwenpaw.__version__.__version__", host_version),
        patch(
            "qwenpaw.plugins.download_catalog._fetch_json",
            side_effect=ConnectionResetError("offline"),
        ),
        patch(
            "qwenpaw.plugins.download_catalog._installed_plugin_ids",
            return_value={"qwenpaw-hub": "0.9.0"},
        ),
    ):
        result = catalog()

    entries = {entry["plugin_id"]: entry for entry in result["plugins"]}
    if mcp_available:
        mcp = entries["qwenpaw-mcp"]
        assert mcp["kind"] == "protocol"
        assert mcp["install_url"] == "bundled:qwenpaw-mcp"
    hubs = {
        plugin_id: entry
        for plugin_id, entry in entries.items()
        if entry["kind"] == "hub"
    }
    assert set(hubs) == {
        "qwenpaw-hub",
        "clawhub-hub",
        "modelscope-hub",
        "aliyun-hub",
    }
    assert result["error"] == "Failed to fetch plugin catalog index"
    assert hubs["qwenpaw-hub"]["installed_version"] == "0.9.0"
    assert hubs["qwenpaw-hub"]["upgrade_available"] is True
    assert hubs["clawhub-hub"]["installed"] is False
    for entry in hubs.values():
        assert entry["kind"] == "hub"
        assert (Path(entry["install_url"]) / "plugin.json").is_file()


def test_bundled_hubs_replace_same_cdn_version_and_keep_remote_updates(
    tmp_path,
    monkeypatch,
):
    from qwenpaw.market.builtin import get_builtin_hub_plugins_dir
    from qwenpaw.plugins.download_catalog import (
        build_plugin_catalog as catalog,
    )
    from qwenpaw.plugins.local_whisper import SOURCE as whisper_source

    bundled = tmp_path / "bundled"
    shutil.copytree(get_builtin_hub_plugins_dir(), bundled / "hub")
    shutil.copytree(
        whisper_source,
        bundled / "transcription" / "local-whisper",
        ignore=shutil.ignore_patterns("__pycache__"),
    )
    tool = bundled / "tool" / "bundled-tool"
    tool.mkdir(parents=True)
    (tool / "plugin.json").write_text(
        json.dumps(
            {
                "id": "bundled-tool",
                "version": "1.0.0",
                "type": "tool",
                "qwenpaw_version": {"min": "2.2.2"},
            },
        ),
    )
    monkeypatch.setattr(
        "qwenpaw.plugins.download_catalog.__file__",
        str(tmp_path / "download_catalog.py"),
    )
    from packaging.version import Version

    bundled_manifest = json.loads(
        (bundled / "hub/qwenpaw-hub/plugin.json").read_text(encoding="utf-8"),
    )
    bundled_version = bundled_manifest["version"]
    current = Version(bundled_version)
    remote_version = f"{current.major}.{current.minor + 1}.0"
    versions = (bundled_version, remote_version)
    files = {
        version: {
            "id": f"qwenpaw-hub-{version}",
            "plugin_id": "qwenpaw-hub",
            "version": version,
            "name": "QwenPaw Hub",
            "platform": "hub",
            "url": f"/plugins/qwenpaw-hub-{version}.zip",
        }
        for version in versions
    }
    with (
        patch(
            "qwenpaw.plugins.download_catalog._fetch_json",
            side_effect=[
                {"products": {"plugins": {"index_url": "/plugins.json"}}},
                {"files": files},
            ],
        ),
        patch(
            "qwenpaw.plugins.download_catalog._installed_plugin_ids",
            return_value={"qwenpaw-hub": bundled_version},
        ),
    ):
        result = catalog()

    assert all(
        row["plugin_id"] != "local-whisper" for row in result["plugins"]
    )
    qwenpaw = {
        entry["version"]: entry
        for entry in result["plugins"]
        if entry["plugin_id"] == "qwenpaw-hub"
    }
    assert set(qwenpaw) == set(versions)
    assert (
        Path(qwenpaw[bundled_version]["install_url"]) / "plugin.json"
    ).is_file()
    assert qwenpaw[remote_version]["install_url"].endswith(
        f"/plugins/qwenpaw-hub-{remote_version}.zip",
    )
    assert qwenpaw[remote_version]["upgrade_available"] is True
    tool_entry = next(
        entry
        for entry in result["plugins"]
        if entry["plugin_id"] == "bundled-tool"
    )
    assert tool_entry["kind"] == "tool"
    assert Path(tool_entry["install_url"]) == tool


@pytest.mark.parametrize(
    "installed_version,upgrade_available",
    [("0.1.0.dev0", True), ("0.1.0", False), ("0.2.0", False)],
)
def test_channel_catalog_matches_local_version_and_host_compatibility(
    tmp_path,
    monkeypatch,
    installed_version,
    upgrade_available,
):
    monkeypatch.setattr("qwenpaw.__version__.__version__", "2.3.1b1")
    source = tmp_path / "local-source"
    source.mkdir()
    (source / "plugin.json").write_text(
        json.dumps({"id": "matrix", "version": installed_version}),
    )
    monkeypatch.setattr(
        "qwenpaw.config.utils.get_plugins_dir",
        lambda: tmp_path,
    )
    entry = {
        "plugin_id": "matrix",
        "version": "0.1.0",
        "platform": "channel",
        "url": "/files/plugins/channel/matrix/matrix-0.1.0.zip",
        "qwenpaw_version": {"min": "2.3.0.post1", "max": "3.0.0"},
    }
    with patch(
        "qwenpaw.plugins.download_catalog._fetch_json",
        side_effect=[
            {"products": {"plugins": {"index_url": "/plugins.json"}}},
            {
                "files": {
                    "matrix-0.1.0": entry,
                    "matrix-0.2.0": {
                        **entry,
                        "version": "0.2.0",
                        "qwenpaw_version": {"min": "999.0.0"},
                    },
                },
            },
        ],
    ):
        catalog = build_plugin_catalog()
    assert len(catalog["plugins"]) == 1
    channel = catalog["plugins"][0]
    assert channel["plugin_id"] == "matrix" and channel["installed"]
    assert channel["installed_version"] == installed_version
    assert channel["upgrade_available"] is upgrade_available
    assert channel["install_url"] == (
        PLUGIN_DOWNLOAD_CDN.rstrip("/")
        + "/files/plugins/channel/matrix/matrix-0.1.0.zip"
    )


def test_entry_with_qwenpaw_version_compatible() -> None:
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "qwenpaw_version": {"min": "2.2.0", "max": "2.3.0"},
    }
    assert _is_entry_compatible(entry) is True


def test_entry_with_qwenpaw_version_max_enforced() -> None:
    """Declared max excludes a newer running QwenPaw."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "qwenpaw_version": {"min": "0.1.0", "max": "1.1.0"},
    }
    assert _is_entry_compatible(entry) is False


def test_entry_with_only_min_compatible() -> None:
    entry = {
        "id": "demo",
        "version": "1.0.0",
        # Derived exclusive max is 2.3.0 for min 2.2.0.
        "qwenpaw_version": {"min": "2.2.0"},
    }
    assert _is_entry_compatible(entry) is True


def test_entry_with_only_min_incompatible() -> None:
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "qwenpaw_version": {"min": "3.0.0"},
    }
    assert _is_entry_compatible(entry) is False


def test_entry_without_version_constraints_is_compatible() -> None:
    entry = {
        "id": "demo",
        "version": "1.0.0",
    }
    assert _is_entry_compatible(entry) is True


def test_entry_with_malformed_qwenpaw_version_falls_to_legacy() -> None:
    """Non-dict qwenpaw_version falls back to min_version/max_version."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "qwenpaw_version": "not-a-dict",
        "min_version": "1.0.0",
        "max_version": "2.3.0",
    }
    assert _is_entry_compatible(entry) is True


def test_entry_with_malformed_qwenpaw_version_no_legacy() -> None:
    """Non-dict qwenpaw_version with no legacy fields is compatible."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "qwenpaw_version": "not-a-dict",
    }
    assert _is_entry_compatible(entry) is True


def test_legacy_min_version_compatible() -> None:
    """Legacy min_version within range is compatible."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "min_version": "2.2.0",
    }
    assert _is_entry_compatible(entry) is True


def test_legacy_min_version_incompatible() -> None:
    """Legacy min_version above current QwenPaw is incompatible."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "min_version": "3.0.0",
    }
    assert _is_entry_compatible(entry) is False


def test_legacy_min_max_version_compatible() -> None:
    """Legacy min+max still loads when min is satisfied (max ignored)."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "min_version": "2.2.0",
        "max_version": "2.3.0",
    }
    assert _is_entry_compatible(entry) is True


def test_legacy_max_version_enforced() -> None:
    """Legacy max_version excludes a newer running QwenPaw."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "min_version": "0.1.0",
        "max_version": "1.0.0",
    }
    assert _is_entry_compatible(entry) is False


def test_entry_with_empty_dict_qwenpaw_version() -> None:
    """Empty dict qwenpaw_version triggers compat check with defaults."""
    entry = {
        "id": "demo",
        "version": "1.0.0",
        "qwenpaw_version": {},
    }
    # Empty dict is isinstance(dict) but has no min/max, should
    # still pass through PluginManifest validation or fallback gracefully
    result = _is_entry_compatible(entry)
    assert isinstance(result, bool)


def test_catalog_readers_share_download_and_revalidate_expired_document(
    monkeypatch,
):
    # pylint: disable=protected-access
    import io
    import urllib.error
    from concurrent.futures import ThreadPoolExecutor
    from qwenpaw.plugins import download_catalog as catalog

    url = "https://example.invalid/catalog-cache-test"
    calls = []
    resource = catalog._resource(url)
    monkeypatch.setattr(resource, "value", None)
    monkeypatch.setattr(resource, "etag", None)

    def fetch(request, timeout):
        assert timeout > 0
        calls.append(request.get_header("If-none-match"))
        if len(calls) == 1:
            response = io.BytesIO(b'{"version": 1}')
            response.headers = {"ETag": '"v1"'}
            return response
        if len(calls) == 2:
            raise urllib.error.HTTPError(url, 304, "Not modified", {}, None)
        response = io.BytesIO(b'{"version": 2}')
        response.headers = {"ETag": '"v2"'}
        return response

    monkeypatch.setattr(catalog.urllib.request, "urlopen", fetch)
    with ThreadPoolExecutor(max_workers=6) as pool:
        assert (
            list(pool.map(catalog._fetch_json, [url] * 6))
            == [{"version": 1}] * 6
        )
    assert calls == [None]
    resource.expires = 0
    assert catalog._fetch_json(url) == {"version": 1}
    resource.expires = 0
    assert catalog._fetch_json(url) == {"version": 2}
    assert calls == [None, '"v1"', '"v1"']
