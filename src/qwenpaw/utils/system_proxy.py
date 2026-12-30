# -*- coding: utf-8 -*-
"""Read static HTTP proxy settings without consulting process proxy vars."""

from __future__ import annotations

import ast
import ipaddress
import os
import re
import subprocess
import sys
from urllib.parse import urlsplit


def is_valid_proxy_url(value: str) -> bool:
    """Validate an endpoint without resolving it or logging credentials."""
    if (
        not value
        or value.count("@") > 1
        or re.search(r"[\s\x00-\x1f\x7f\\?#]", value)
    ):
        return False
    try:
        url = urlsplit(value)
        host = url.hostname
        if (
            url.scheme not in {"http", "https", "socks5", "socks5h"}
            or not host
            or url.path not in {"", "/"}
            or url.netloc.endswith(":")
            or url.port == 0
        ):
            return False
        if "[" in url.netloc or "]" in url.netloc:
            ipaddress.IPv6Address(host)
            address = url.netloc.rsplit("@", 1)[-1]
            return re.fullmatch(r"\[[^]]+\](?::\d+)?", address) is not None
        if re.fullmatch(r"[\d.]+", host):
            ipaddress.IPv4Address(host)
            return True
        domain = host.removesuffix(".").encode("idna").decode("ascii")
        return len(domain) <= 253 and all(
            re.fullmatch(
                r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?",
                label,
            )
            for label in domain.split(".")
        )
    except ValueError:
        return False


def _macos_proxy() -> tuple[dict[str, str], list[str]]:
    # urllib.request.getproxies() skips SystemConfiguration when even a
    # single proxy variable (including our localhost NO_PROXY) is present.
    from _scproxy import _get_proxies, _get_proxy_settings

    settings = _get_proxy_settings() or {}
    return _get_proxies(), settings.get("exceptions", [])


def _windows_proxy() -> tuple[dict[str, str], list[str]]:
    import winreg

    with winreg.OpenKey(
        winreg.HKEY_CURRENT_USER,
        r"Software\Microsoft\Windows\CurrentVersion\Internet Settings",
    ) as key:
        if winreg.QueryValueEx(key, "ProxyEnable")[0] != 1:
            return {}, []
        servers = winreg.QueryValueEx(key, "ProxyServer")[0]
        try:
            bypass = winreg.QueryValueEx(key, "ProxyOverride")[0]
        except OSError:
            bypass = ""
    if not isinstance(servers, str) or not isinstance(bypass, str):
        return {}, []
    proxies = {}
    for entry in servers.split(";"):
        scheme, sep, address = entry.strip().partition("=")
        if sep:
            proxies[scheme.strip().lower()] = address.strip()
        elif scheme:
            proxies.update(http=scheme, https=scheme)
    return proxies, bypass.split(";")


def _gnome_proxy() -> tuple[dict[str, str], list[str]]:
    # Avoid running a desktop utility on headless Linux installations.
    desktop = os.environ.get("XDG_CURRENT_DESKTOP", "")
    if "gnome" not in desktop.lower():
        return {}, []
    schema = "org.gnome.system.proxy"
    result = subprocess.run(
        ["/usr/bin/gsettings", "list-recursively", schema],
        capture_output=True,
        text=True,
        check=True,
        timeout=0.75,
    )
    settings = {}
    for line in result.stdout.splitlines():
        group, key, value = line.split(maxsplit=2)
        if key in {"mode", "host", "port", "ignore-hosts"}:
            settings[group, key] = ast.literal_eval(value.removeprefix("@as "))
    if settings.get((schema, "mode")) != "manual":
        return {}, []
    proxies = {}
    for scheme in ("http", "https"):
        group = f"{schema}.{scheme}"
        host = settings.get((group, "host"))
        port = settings.get((group, "port"))
        if host and port:
            if ":" in host and not host.startswith("["):
                host = f"[{host}]"
            proxies[scheme] = f"http://{host}:{port}"
    if "http" in proxies:
        proxies.setdefault("https", proxies["http"])
    return proxies, settings.get((schema, "ignore-hosts"), [])


def normalize_bypass_entry(entry: str) -> str:
    """Translate common desktop rules to the NO_PROXY syntax."""
    host = entry.strip()
    if host.startswith("*.") and len(host) > 2:
        return host[1:]
    # Windows proxy exclusions often contain 10.* or 192.168.*.*.
    # Only whole trailing octets can be translated without widening a rule.
    if re.fullmatch(r"\d{1,3}(?:\.\d{1,3}){0,2}(?:\.\*){1,3}", host):
        parts = host.split(".")
        if len(parts) <= 4:
            prefix = parts[: parts.index("*")]
            address = ".".join(prefix + ["0"] * (4 - len(prefix)))
            try:
                network = ipaddress.IPv4Network((address, len(prefix) * 8))
                return str(network)
            except ValueError:
                pass
    return host


def _bypass_entry(entry: str) -> str:
    """Keep only patterns that can safely be used in an HTTP client env."""
    host = normalize_bypass_entry(entry or "")
    if host == "*":
        return host
    if not host or re.search(r"[*?<>@\s,\x00]", host):
        return ""
    # httpx brackets IPv6 literals itself. Double brackets, CIDR and port
    # suffixes otherwise cause all client construction to fail.
    try:
        if host.count(":") > 1:
            return str(ipaddress.IPv6Address(host.strip("[]")))
        if is_valid_proxy_url("http://" + host.lstrip(".")):
            return host
        return str(ipaddress.IPv4Network(host, strict=False))
    except ValueError:
        return ""


def system_proxy_env() -> dict[str, str]:
    """Translate supported manual proxy and bypass settings to env vars."""
    try:
        if sys.platform == "darwin":
            proxies, bypass = _macos_proxy()
        elif sys.platform == "win32":
            proxies, bypass = _windows_proxy()
        elif sys.platform.startswith("linux"):
            proxies, bypass = _gnome_proxy()
        else:
            return {}
    except (
        ImportError,
        OSError,
        SyntaxError,
        ValueError,
        subprocess.SubprocessError,
    ):
        # Desktop settings are optional. Do not log command output, which
        # can contain the user's proxy credentials.
        return {}

    env = {}
    for scheme in ("http", "https"):
        url = proxies.get(scheme)
        if not url:
            continue
        if "://" not in url:
            url = f"http://{url}"
        if url.startswith(("http://", "https://")) and is_valid_proxy_url(url):
            env[f"{scheme.upper()}_PROXY"] = url
    if env and bypass:
        hosts = {host for entry in bypass if (host := _bypass_entry(entry))}
        if hosts:
            env["NO_PROXY"] = ",".join(sorted(hosts))
    return env
