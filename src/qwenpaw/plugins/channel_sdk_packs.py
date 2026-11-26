# -*- coding: utf-8 -*-
"""Locate a desktop channel SDK without installing packages into Python."""

import hashlib
import json
import os
from pathlib import Path
import re
import tempfile


def _matches(path, size, digest):
    if not path.is_file() or path.stat().st_size != size:
        return False
    checksum = hashlib.sha256()
    with path.open("rb") as stream:
        while block := stream.read(256 * 1024):
            checksum.update(block)
    return checksum.hexdigest() == digest


def _cache_root():
    return Path.home() / ".cache" / "ugsci" / "channel-sdks"


def _pack(
    module,
    *,
    download=False,
    stage_for_upgrade=False,
    previous_root=None,
):
    pin = json.loads((module / "desktop-sdk.json").read_bytes())
    digest = pin["sha256"]
    size = pin["size"]
    if not re.fullmatch("[0-9a-f]{64}", digest) or not 0 < size <= 128 << 20:
        raise ValueError("Invalid channel SDK pin")
    if pin["delivery"] not in {"offline-sdks", "optional-sdks"}:
        raise ValueError("Invalid channel SDK location")
    bundled = module.parent.parent / pin["delivery"] / (digest + ".whl")
    if bundled.exists():
        if _matches(bundled, size, digest):
            return bundled
        raise ValueError("Channel SDK checksum mismatch")
    if pin["delivery"] != "optional-sdks":
        raise FileNotFoundError(
            "Bundled channel SDK unavailable: " + module.name,
        )
    cached = _cache_root() / bundled.name
    if stage_for_upgrade and previous_root is not None:
        for group in ("optional-sdks", "offline-sdks"):
            previous = previous_root / group / bundled.name
            if _matches(previous, size, digest):
                cached = previous
                break
    cache_valid = _matches(cached, size, digest)
    if cache_valid and not stage_for_upgrade:
        return cached
    if not download:
        raise FileNotFoundError("Channel SDK unavailable: " + module.name)
    # Setup may be elevated. It only writes to its verified staging tree.
    path = bundled if stage_for_upgrade else cached
    url = pin["url"]
    if not re.fullmatch(
        r"https://files\.pythonhosted\.org/packages/[0-9a-f/]+/[\w.+-]+\.whl",
        url,
    ):
        raise ValueError("Invalid channel SDK URL")
    return _install_pinned(
        path,
        cached if cache_valid else None,
        url,
        size,
        digest,
    )


def _install_pinned(path, cached, url, size, digest):
    from urllib.request import urlopen

    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as staging:
        temp = Path(staging) / "sdk.whl"
        with (
            cached.open("rb") if cached else urlopen(url, timeout=25)
        ) as response, temp.open("xb") as output:
            total = 0
            checksum = hashlib.sha256()
            while chunk := response.read(256 * 1024):
                total += len(chunk)
                if total > size:
                    raise ValueError("Oversized channel SDK")
                checksum.update(chunk)
                output.write(chunk)
        if total != size or checksum.hexdigest() != digest:
            raise ValueError("Channel SDK checksum mismatch")
        try:
            os.replace(temp, path)
        except PermissionError:
            # Another Windows worker may already have this version open.
            if not _matches(path, size, digest):
                raise
    return path


def load_sdk(namespace):
    """Keep the audited package root and import children from the wheel."""
    from zipimport import zipimporter

    module = Path(namespace["__file__"]).parent
    archive = _pack(module)
    name = namespace["__name__"]
    namespace["__path__"][:] = [str(archive / name)]
    exec(zipimporter(str(archive)).get_code(name), namespace)


def prepare_channel_sdks(site, requirements):
    """Resolve only a selected driver's declared SDKs before worker startup."""
    from .dependency_maintenance import file_lock
    from packaging.requirements import Requirement
    from packaging.utils import canonicalize_name

    catalog = site.parent / "channel-sdks.json"
    if not catalog.is_file():
        return
    policy = json.loads(catalog.read_bytes())
    modules = policy["requirements"]
    needed = set()
    for value in requirements:
        dep = Requirement(value)
        if dep.marker is None or dep.marker.evaluate(policy["environment"]):
            needed.update(modules.get(canonicalize_name(dep.name), ()))
    for module in sorted(needed):
        if not module.isidentifier():
            raise ValueError("Invalid channel SDK module")
        try:
            _pack(site / module)
        except FileNotFoundError:
            cache = _cache_root()
            cache.mkdir(parents=True, exist_ok=True)
            with file_lock(cache / (module + ".lock"), timeout=90):
                _pack(site / module, download=True)


def persisted_channel_enabled(data, key):
    channels = data.get("channels", {})
    legacy_key = "weixin" if key == "wechat" else key
    return (
        channels.get(key, channels.get(legacy_key, {})).get("enabled") is True
    )


def enabled_upgrade_channels(path, owners, enabled, disabled):
    raw = (
        json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {}
    )
    saved = [raw]
    for profile in raw.get("agents", {}).get("profiles", {}).values():
        workspace = profile.get("workspace_dir")
        if workspace:
            agent_path = Path(workspace).expanduser() / "agent.json"
            if agent_path.is_file():
                saved.append(
                    json.loads(agent_path.read_text(encoding="utf-8")),
                )
    settings = raw.get("plugins", {})
    removed = raw.get("channel_plugin_state", {}).get("uninstalled", [])
    allowed = set(owners)
    if enabled:
        allowed.intersection_update(key.strip() for key in enabled.split(","))
    else:
        allowed.difference_update(key.strip() for key in disabled.split(","))
    selected = {
        plugin_id: key
        for key, plugin_id in owners.items()
        if key in allowed
        and plugin_id not in removed
        and (settings.get(plugin_id) or {}).get("enabled", True)
        and any(persisted_channel_enabled(data, key) for data in saved)
    }
    return settings, selected


def prepare_upgrade(site, config_path, previous_root=None):
    """Stdlib-only entry for Setup. Never import a driver or the host."""
    catalog = json.loads((site.parent / "channel-sdks.json").read_bytes())
    _, selected = enabled_upgrade_channels(
        config_path,
        catalog["owners"],
        os.environ.get("QWENPAW_ENABLED_CHANNELS", "").strip(),
        os.environ.get("QWENPAW_DISABLED_CHANNELS", ""),
    )
    modules = {
        module for plugin in selected for module in catalog["plugins"][plugin]
    }
    for module in sorted(modules):
        if not module.isidentifier():
            raise ValueError("Invalid channel SDK module")
        _pack(
            site / module,
            download=True,
            stage_for_upgrade=True,
            previous_root=previous_root,
        )


if __name__ == "__main__":
    import sys

    prepare_upgrade(
        Path(sys.argv[1]),
        Path(sys.argv[2]),
        Path(sys.argv[3]) if len(sys.argv) > 3 else None,
    )
