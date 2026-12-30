# -*- coding: utf-8 -*-
# [PROXY-BYPASS] Network proxy bypass / custom proxy configuration.
# See: src/qwenpaw/docs/proxy-bypass-design.md
#
# This module is the single source of truth for proxy behaviour.
# All providers call should_use_custom_http_client() and
# build_httpx_proxy_kwargs() to decide whether to inject a custom
# httpx client into their SDK clients.
from __future__ import annotations

import ipaddress
import logging
import os
from collections.abc import Mapping
from typing import Any, Optional
from urllib.parse import urlparse
from urllib.request import proxy_bypass_environment

from .system_proxy import (
    is_valid_proxy_url,
    normalize_bypass_entry,
    system_proxy_env,
)

logger = logging.getLogger(__name__)

_LOOPBACK_HOSTNAMES = {"localhost"}
# Wildcard bind addresses mapped to the loopback address of the same
# address family.  Winsock rejects ``INADDR_ANY`` and ``in6addr_any`` as
# ``connect`` targets with ``WSAEADDRNOTAVAIL``, and a socket bound to
# ``::`` is not reachable over IPv4, so the families must not be mixed.
_WILDCARD_PROBE_HOSTS = {
    "": "127.0.0.1",
    "0.0.0.0": "127.0.0.1",
    "::": "::1",
}


def probe_host_for_bind_host(host: str) -> str:
    """Return an address that can be connected to for a bind address.

    A wildcard bind address accepts connections but cannot be used as a
    ``connect`` target, so callers probing their own listener must use
    the loopback address of the matching family instead.  A blank host
    binds every interface of both families, so it maps to IPv4 loopback.
    Any other host is returned unchanged, minus whitespace and IPv6 URL
    brackets.
    """
    normalized = host.strip().strip("[]")
    return _WILDCARD_PROBE_HOSTS.get(normalized, normalized)


# Process-local configuration last supplied to ``apply_network_config()``.
_network_config: Any = None

# Keep startup settings separate from the values exported by the app. This
# lets a newly launched runner re-read the desktop after a proxy is toggled.
_PROXY_NAMES = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY")
_HTTPS_ROUTES = {"HTTPS_PROXY", "ALL_PROXY"}
_PROXY_ENV_KEYS = (*_PROXY_NAMES, *(name.lower() for name in _PROXY_NAMES))
_ROUTE_NAMES = (*_PROXY_NAMES, "WS_PROXY", "WSS_PROXY", "SOCKS_PROXY")
_MANAGED_NAMES = (*_ROUTE_NAMES, "NO_PROXY")
_original_proxy_env: dict[str, str] | None = None


def _proxy_values(env: Mapping[str, str]) -> dict[str, str]:
    """Prefer lowercase proxy variables, as urllib does."""
    return {
        key.upper(): env.get(key.lower(), value)
        for key, value in env.items()
        if key.upper() in _ROUTE_NAMES
    }


def _bypass_hosts(env: Mapping[str, str]) -> set[str]:
    return {
        host.strip()
        for name, value in env.items()
        if name.upper() == "NO_PROXY"
        for host in value.split(",")
        if host.strip()
    }


def _auto_proxy_env(
    original: Mapping[str, str],
    overrides: Mapping[str, str],
    bypass: set[str],
) -> tuple[dict[str, str], str]:
    """Fill missing routes and merge the corresponding desktop bypasses."""
    proxies = {
        key: value
        for key, value in _proxy_values(original).items()
        if value.strip()
    }
    # An HTTP-only override cannot route HTTPS model requests. Keep it and
    # look for a desktop HTTPS proxy unless a catch-all already covers it.
    explicit = proxies.keys() | overrides.keys()
    if _HTTPS_ROUTES.intersection(explicit) or "*" in bypass:
        return proxies, "environment"
    native = system_proxy_env()
    missing = {
        key: value
        for key, value in _proxy_values(native).items()
        if key not in explicit
    }
    if not missing:
        return proxies, "environment"
    bypass.update(_bypass_hosts(native))
    return {**proxies, **missing}, "system"


def _resolve_proxy_env(
    original: Mapping[str, str],
    cfg: Any,
    runner_env: Mapping[str, str],
    mode: str,
    proxy_url: str,
) -> tuple[dict[str, str], str]:
    bypass = {"localhost", "127.0.0.1", "::1"}
    bypass.update(getattr(cfg, "no_proxy_hosts", []) or [])
    bypass.update(_bypass_hosts(original))
    bypass.update(_bypass_hosts(runner_env))
    bypass = {normalize_bypass_entry(host) for host in bypass if host.strip()}
    overrides = _proxy_values(runner_env)
    if mode == "inherit":
        mode = getattr(cfg, "proxy_mode", "auto")
        proxy_url = (getattr(cfg, "custom_proxy_url", "") or "").strip()
        source = "custom"
    else:
        source = "runner"
        overrides = {}

    proxies = {}
    if mode == "auto":
        proxies, source = _auto_proxy_env(original, overrides, bypass)
    elif mode == "custom" and proxy_url:
        proxies = dict.fromkeys(_PROXY_NAMES, proxy_url)

    if overrides:
        if "ALL_PROXY" in overrides:
            # HTTP(S)_PROXY would otherwise take precedence in many clients.
            proxies.clear()
        elif "HTTPS_PROXY" in overrides:
            # Inherited WebSocket routes would outrank this runner's HTTPS
            # route. Restore any explicit runner WS(S) overrides below.
            for name in ("WS_PROXY", "WSS_PROXY", "SOCKS_PROXY"):
                proxies.pop(name, None)
        # Connection diagnostics describe the HTTPS route when a runner
        # supplies only an HTTP override and uses a different HTTPS proxy.
        runner_https = _HTTPS_ROUTES.intersection(overrides)
        if runner_https or _HTTPS_ROUTES.isdisjoint(proxies):
            source = "runner"
        proxies.update(overrides)
    if "*" in bypass:
        proxies.clear()
    if not any(proxies.values()):
        source = "direct"
        if mode == "disabled":
            # A client may retry desktop discovery when *_PROXY is absent.
            # Also cover inherited direct mode, unless the runner explicitly
            # selected its own proxy.
            bypass = {"*"}
    # A standalone * works even with clients that check for literal equality.
    proxies["NO_PROXY"] = "*" if "*" in bypass else ",".join(sorted(bypass))
    return {**proxies, **{k.lower(): v for k, v in proxies.items()}}, source


def build_runner_proxy_env(
    base_env: dict[str, str],
    runner_env: dict[str, str],
    *,
    mode: str = "inherit",
    proxy_url: str = "",
) -> tuple[dict[str, str], str]:
    """Build one child environment and a credential-free proxy source."""
    if mode == "custom" and not is_valid_proxy_url(proxy_url):
        raise ValueError("Invalid runner proxy URL")
    startup = _original_proxy_env
    proxy_vars, source = _resolve_proxy_env(
        base_env if startup is None else startup,
        _network_config,
        runner_env,
        mode,
        proxy_url,
    )
    result = {
        key: value
        for key, value in {**base_env, **runner_env}.items()
        if key.upper() not in _MANAGED_NAMES
    }
    result.update(proxy_vars)
    return result, source


def apply_network_config(cfg: Any) -> None:
    """Apply the saved network policy to the host and future child processes.

    Auto prefers explicit proxy variables supplied at startup. Otherwise,
    query the desktop directly even when loopback bypasses are already set.
    """
    global _original_proxy_env, _network_config
    if _original_proxy_env is None:
        _original_proxy_env = {
            key: value
            for key, value in os.environ.items()
            if key.upper() in _MANAGED_NAMES
        }

    resolved, source = _resolve_proxy_env(
        _original_proxy_env,
        cfg,
        {},
        "inherit",
        "",
    )
    for key in list(os.environ):
        if key.upper() in _MANAGED_NAMES and key not in resolved:
            os.environ.pop(key, None)
    os.environ.update(resolved)
    _network_config = cfg
    logger.info("Network config applied: proxy_source=%s", source)


def is_loopback_host(host: str) -> bool:
    """Return True when *host* is localhost or a loopback IP address."""
    normalized = host.strip().strip("[]").lower().rstrip(".")
    if normalized in _LOOPBACK_HOSTNAMES:
        return True
    try:
        return ipaddress.ip_address(normalized).is_loopback
    except ValueError:
        return False


def is_loopback_url(url: str) -> bool:
    """Return True when *url* targets a localhost or loopback address."""
    return is_loopback_host(urlparse(url).hostname or "")


def trust_env_for_url(url: str) -> bool:
    """Return whether httpx should trust proxy/cert env vars for *url*.

    When the network config is set to ``disabled``, returns ``False``
    for *all* URLs so that httpx never uses a proxy.
    """
    if _network_config is None:
        return not is_loopback_url(url)
    mode = getattr(_network_config, "proxy_mode", "auto")
    if mode == "disabled":
        return False
    if (
        mode == "custom"
        and not (
            getattr(_network_config, "custom_proxy_url", "") or ""
        ).strip()
    ):
        return False
    return not _bypasses_proxy(url)


def _bypass_rules() -> list[str]:
    rules = os.environ.get("no_proxy", os.environ.get("NO_PROXY", ""))
    return [rule.strip().lower() for rule in rules.split(",") if rule.strip()]


def _bypasses_proxy(url: str) -> bool:
    origin = urlparse(url)
    host = origin.hostname or ""
    if is_loopback_host(host):
        return True
    port = origin.port or {"http": 80, "https": 443}.get(origin.scheme)
    authority = f"[{host}]" if ":" in host else host
    if port is not None:
        authority = f"{authority}:{port}"
    for rule in _bypass_rules():
        if rule.startswith((".", "*.")):
            # A wildcard applies to subdomains only, never to the apex.
            suffix = rule.removeprefix("*")
            if host.endswith(suffix) or authority.endswith(suffix):
                return True
        elif "/" in rule:
            # Match literal addresses only. Resolving hostnames here could
            # leak a DNS query outside the proxy.
            try:
                if ipaddress.ip_address(host) in ipaddress.ip_network(rule):
                    return True
            except ValueError:
                continue
        elif rule == host or proxy_bypass_environment(authority, {"no": rule}):
            return True
    return False


def resolve_proxy_for_url(url: str) -> Optional[str]:
    """Return the proxy URL to use for *url*, or ``None`` for direct.

    Resolution order:
    1. If the URL targets loopback → ``None`` (always direct).
    2. If network config mode is ``disabled`` → ``None``.
    3. If network config mode is ``custom`` with non-empty URL → that URL.
    4. Otherwise (``auto``) → ``None`` (let httpx read env vars itself).
    """
    if _bypasses_proxy(url):
        return None
    if _network_config is not None:
        mode = getattr(_network_config, "proxy_mode", "auto")
        if mode == "disabled":
            return None
        if mode == "custom":
            proxy_url = (
                getattr(_network_config, "custom_proxy_url", "") or ""
            ).strip()
            return proxy_url or None
    # auto: let httpx handle it via trust_env
    return None


# [PROXY-BYPASS] All Provider _client() methods call this to decide
# whether to inject a custom httpx client.  See proxy-bypass-design.md
# section 2 (third layer) for why this is necessary.
def should_use_custom_http_client() -> bool:
    """Return True when a custom httpx client must be injected into
    SDK clients (OpenAI, Anthropic, etc.) to enforce proxy settings.

    This is needed because the OpenAI / Anthropic SDKs create their
    own internal httpx clients and do NOT consult ``trust_env``
    per-request — the proxy must be set on the client itself.
    """
    if _network_config is None:
        return False
    mode = getattr(_network_config, "proxy_mode", "auto")
    if mode == "disabled":
        return True
    if mode == "custom":
        proxy_url = (
            getattr(_network_config, "custom_proxy_url", "") or ""
        ).strip()
        return bool(proxy_url)
    # HTTPX treats a CIDR as an exact address and strips default ports
    # from target URLs. Evaluate these rules before creating the SDK client.
    if not any(os.environ.get(key) for key in _PROXY_ENV_KEYS):
        return False
    return any(
        ("/" in rule and "://" not in rule)
        or (rule.endswith((":80", ":443")) and rule.count(":") == 1)
        for rule in _bypass_rules()
    )


def build_httpx_proxy_kwargs(base_url: str) -> dict:
    """Build kwargs for httpx.AsyncClient / httpx.Client that enforce
    the configured proxy policy for the given *base_url*.

    Returns a dict with ``trust_env`` and optionally ``proxy`` keys
    suitable for spreading into ``httpx.AsyncClient(**kwargs)``.

    In auto mode HTTPX normally reads the environment. Bypassed
    destinations instead get a direct client.
    """
    if _network_config is None:
        # No config loaded yet — preserve historical behaviour.
        return {"trust_env": not is_loopback_url(base_url)}
    mode = getattr(_network_config, "proxy_mode", "auto")

    if mode == "disabled":
        return {"trust_env": False}
    if mode == "custom":
        proxy_url = (
            getattr(_network_config, "custom_proxy_url", "") or ""
        ).strip()
        if proxy_url and not _bypasses_proxy(base_url):
            return {"proxy": proxy_url, "trust_env": False}
        # Empty URL or loopback target → direct connection.
        return {"trust_env": False}
    return {"trust_env": not _bypasses_proxy(base_url)}
