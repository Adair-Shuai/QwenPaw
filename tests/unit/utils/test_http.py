# -*- coding: utf-8 -*-
from __future__ import annotations

import pytest

from qwenpaw.utils.http import (
    is_loopback_host,
    is_loopback_url,
    probe_host_for_bind_host,
    trust_env_for_url,
)


@pytest.mark.parametrize(
    "host",
    [
        "localhost",
        "localhost.",
        "127.0.0.1",
        "127.1.2.3",
        "::1",
        "[::1]",
    ],
)
def test_is_loopback_host_recognizes_loopback_targets(host: str) -> None:
    assert is_loopback_host(host) is True


@pytest.mark.parametrize(
    "host",
    [
        "",
        "0.0.0.0",
        "::",
        "192.168.1.10",
        "10.0.0.1",
        "example.com",
    ],
)
def test_is_loopback_host_keeps_non_loopback_targets(host: str) -> None:
    assert is_loopback_host(host) is False


# Local API calls should bypass env proxies for localhost/loopback targets.
@pytest.mark.parametrize(
    "url",
    [
        "http://localhost:8088/api",
        "http://localhost.:8088/api",
        "http://127.0.0.1:8088/api",
        "http://127.1.2.3:8088/api",
        "http://[::1]:8088/api",
    ],
)
def test_is_loopback_url_recognizes_loopback_targets(url: str) -> None:
    assert is_loopback_url(url) is True
    assert trust_env_for_url(url) is False


# Non-loopback URLs keep httpx's normal env proxy behavior.
@pytest.mark.parametrize(
    "url",
    [
        "http://192.168.1.10:8088/api",
        "https://example.com/api",
        "http://10.0.0.1:8088/api",
    ],
)
def test_is_loopback_url_keeps_non_loopback_targets(url: str) -> None:
    assert is_loopback_url(url) is False
    assert trust_env_for_url(url) is True


# A wildcard bind address must be probed through the loopback address of
# its own family: Winsock rejects a wildcard connect target with
# WSAEADDRNOTAVAIL, and a socket bound to :: is unreachable over IPv4.
@pytest.mark.parametrize(
    "bind_host, expected",
    [
        ("0.0.0.0", "127.0.0.1"),
        ("::", "::1"),
        ("[::]", "::1"),
        ("  ::  ", "::1"),
        ("", "127.0.0.1"),
        ("   ", "127.0.0.1"),
        ("127.0.0.1", "127.0.0.1"),
        ("[::1]", "::1"),
        ("192.168.1.10", "192.168.1.10"),
        ("localhost", "localhost"),
    ],
)
def test_probe_host_for_bind_host(bind_host: str, expected: str) -> None:
    assert probe_host_for_bind_host(bind_host) == expected


def test_proxy_mode_round_trip_preserves_original_bypass(monkeypatch):
    from types import SimpleNamespace
    from qwenpaw.utils import http

    from qwenpaw.utils.http import _PROXY_ENV_KEYS

    for key in (*_PROXY_ENV_KEYS, "NO_PROXY", "no_proxy"):
        monkeypatch.delenv(key, raising=False)
    monkeypatch.setenv("ALL_PROXY", "http://original:80")
    monkeypatch.setenv("NO_PROXY", "internal.test")
    monkeypatch.setattr(http, "_original_proxy_env", None)
    monkeypatch.setattr(http, "_network_config", None)
    cfg = SimpleNamespace(
        proxy_mode="custom",
        custom_proxy_url="http://proxy:80",
        no_proxy_hosts=["example.test"],
    )
    http.apply_network_config(cfg)
    assert (
        http.resolve_proxy_for_url("https://host.external")
        == cfg.custom_proxy_url
    )
    for url in (
        "https://internal.test",
        "https://a.example.test",
        "http://localhost",
    ):
        assert http.build_httpx_proxy_kwargs(url) == {"trust_env": False}
    cfg.proxy_mode = "disabled"
    http.apply_network_config(cfg)
    assert "ALL_PROXY" not in http.os.environ
    cfg.proxy_mode = "auto"
    http.apply_network_config(cfg)
    assert http.os.environ["ALL_PROXY"] == "http://original:80"
