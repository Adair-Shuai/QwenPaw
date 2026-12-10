# -*- coding: utf-8 -*-
"""Installer-owned resource identity for platform feedback links.

Never infer provenance from package metadata, display names, or local ids.
Only a successful install from a canonical platform URL creates a record.
"""

from __future__ import annotations

import hashlib
import json
import re
import string
from pathlib import Path
from typing import Any, Literal
from urllib.parse import quote, unquote, urlparse

from pydantic import BaseModel, ConfigDict, ValidationError

from .utils.io_utils import write_json_atomic

_PLATFORM = "https://platform.agentscope.io"
MARKET_MARKER_FILE = ".qwenpaw-market.json"
_PART_CHARS = frozenset(string.ascii_letters + string.digits + "_.-")
_UUID = re.compile(
    r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}\Z",
)


class InstallationOrigin(BaseModel):
    """A platform identity retained separately from a package manifest."""

    model_config = ConfigDict(extra="forbid")
    provider: Literal["agentscope-platform"] = "agentscope-platform"
    resource_id: str
    resource_type: Literal["plugin", "app", "skill"]
    installed_version: str | None = None
    source_url: str


def _valid_part(value: str) -> bool:
    """Check one URL segment in linear time without regex backtracking."""
    return (
        bool(value)
        and value not in {".", ".."}
        and all(char in _PART_CHARS for char in value)
    )


def origin_from_platform_url(
    source_url: str,
    resource_type: Literal["plugin", "app", "skill"],
    installed_version: str | None = None,
) -> dict[str, Any] | None:
    """Parse only HTTPS platform resource/archive URLs used by installers."""
    try:
        parsed = urlparse(source_url)
    except ValueError:
        return None
    parts = [unquote(part) for part in parsed.path.strip("/").split("/")]
    collection = "skills" if resource_type == "skill" else "plugins"
    if (
        parsed.scheme != "https"
        or parsed.netloc.lower() != "platform.agentscope.io"
        or parsed.query
        or parsed.fragment
        or parts[0] != collection
    ):
        return None
    if len(parts) == 2 and _UUID.fullmatch(parts[1]):
        resource_id = parts[1]
        canonical_path = f"/{collection}/{resource_id}"
    elif len(parts) in (3, 6):
        owner = parts[1].removeprefix("@")
        name = parts[2]
        if not all(_valid_part(p) for p in (owner, name)):
            return None
        if len(parts) == 6 and (
            parts[3:5] != ["archive", "zip"] or not _valid_part(parts[5])
        ):
            return None
        resource_id = f"@{owner}/{name}"
        canonical_path = f"/{collection}/@{quote(owner)}/{quote(name)}"
    else:
        return None
    return InstallationOrigin(
        resource_id=resource_id,
        resource_type=resource_type,
        installed_version=installed_version or None,
        source_url=f"{_PLATFORM}{canonical_path}",
    ).model_dump(exclude_none=True)


def validated_origin(value: Any) -> dict[str, Any] | None:
    """Read a stored record, never recover missing identity from a name."""
    try:
        origin = InstallationOrigin.model_validate(value)
    except (ValidationError, TypeError, ValueError):
        return None
    canonical = origin_from_platform_url(
        origin.source_url,
        origin.resource_type,
        origin.installed_version,
    )
    if canonical is None or canonical["resource_id"] != origin.resource_id:
        return None
    return canonical


def _record_path(plugins_dir: Path, plugin_id: str) -> Path:
    key = hashlib.sha256(plugin_id.encode("utf-8")).hexdigest()
    return plugins_dir / ".installation-origins" / f"{key}.json"


def _plugin_directory(plugins_dir: Path, plugin_id: str) -> Path | None:
    if (
        not plugin_id
        or plugin_id in {".", ".."}
        or any(c in plugin_id for c in "/\\:")
    ):
        return None
    return plugins_dir / plugin_id


def _installed_identity(plugins_dir: Path, plugin_id: str):
    from .plugins.install_receipts import INSTALL_COMMIT

    directory = _plugin_directory(plugins_dir, plugin_id)
    if directory is None:
        return None
    try:
        receipt = json.loads(
            (directory / INSTALL_COMMIT).read_text(encoding="utf-8"),
        )
    except (OSError, ValueError):
        receipt = None
    if (
        isinstance(receipt, dict)
        and receipt.get("plugin_id") == plugin_id
        and receipt.get("tracks_market_origin") is True
        and isinstance(receipt.get("transaction"), str)
    ):
        return receipt["transaction"]
    # Non-interactive seeds can be installed without a transaction receipt.
    try:
        stat = (directory / "plugin.json").stat()
    except OSError:
        return None
    return [stat.st_dev, stat.st_ino, stat.st_mtime_ns, stat.st_size]


def write_plugin_origin(
    plugins_dir: Path,
    plugin_id: str,
    origin: dict[str, Any] | None,
) -> None:
    """Record the current install and retain its first known market origin."""
    path = _record_path(plugins_dir, plugin_id)
    normalized = validated_origin(origin)
    known = read_plugin_origins(plugins_dir, plugin_id)
    directory = _plugin_directory(plugins_dir, plugin_id)
    if directory and directory.is_dir() and not directory.is_symlink():
        # Older desktops only consult the marker in the installed tree.
        marker = directory / MARKET_MARKER_FILE
        if normalized is None:
            marker.unlink(missing_ok=True)
        else:
            write_json_atomic(
                marker,
                {
                    "schema_version": 1,
                    "market_id": normalized["resource_id"],
                },
            )
    path.parent.mkdir(parents=True, exist_ok=True)
    write_json_atomic(
        path,
        {
            "local_id": plugin_id,
            "origin": normalized,
            "original_market_origin": known["original_market_origin"]
            or normalized,
            "installation_identity": _installed_identity(
                plugins_dir,
                plugin_id,
            ),
        },
    )


def remove_plugin_origin(plugins_dir: Path, plugin_id: str) -> None:
    """A new installation after uninstall starts with no source history."""
    _record_path(plugins_dir, plugin_id).unlink(missing_ok=True)


def read_plugin_origins(plugins_dir: Path, plugin_id: str) -> dict:
    """Keep historical attribution separate from current market identity."""
    unknown = {
        "installation_origin": None,
        "original_market_origin": None,
        "market_source": "unknown",
    }
    binding = _installed_identity(plugins_dir, plugin_id)
    try:
        record = json.loads(_record_path(plugins_dir, plugin_id).read_text())
    except FileNotFoundError:
        if isinstance(binding, str):
            return {**unknown, "market_source": "unverified"}
        return unknown
    except (OSError, ValueError):
        return {**unknown, "market_source": "unverified"}
    if not isinstance(record, dict) or record.get("local_id") != plugin_id:
        return {**unknown, "market_source": "unverified"}
    current = validated_origin(record.get("origin"))
    original = validated_origin(record.get("original_market_origin"))
    expected = record.get("installation_identity")
    legacy = "installation_identity" not in record
    if (legacy and isinstance(binding, str)) or (
        not legacy and binding != expected
    ):
        return {
            **unknown,
            "original_market_origin": original or current,
            "market_source": "unverified",
        }
    return {
        "installation_origin": current,
        "original_market_origin": original or current,
        "market_source": "platform" if current else "other",
    }


def read_plugin_origin(
    plugins_dir: Path,
    plugin_id: str,
) -> dict[str, Any] | None:
    """Read installer metadata outside the untrusted package directory."""
    return read_plugin_origins(plugins_dir, plugin_id)["installation_origin"]
