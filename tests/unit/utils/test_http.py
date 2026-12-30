# -*- coding: utf-8 -*-
from __future__ import annotations

import ssl
import sys
from contextlib import nullcontext
from types import SimpleNamespace

import httpx
import pytest

from qwenpaw.utils import http, system_proxy
from qwenpaw.utils.http import (
    _PROXY_ENV_KEYS,
    apply_network_config,
    build_runner_proxy_env,
    is_loopback_host,
    is_loopback_url,
    is_valid_proxy_url,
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
    # Avoid exporting newly added lowercase aliases to subsequent tests.
    monkeypatch.setattr(http.os, "environ", {})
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


@pytest.fixture(name="proxy_environment")
def _proxy_environment(monkeypatch):
    env = {"NO_PROXY": "localhost,internal.test", "PATH": "original"}
    monkeypatch.setattr(http, "os", SimpleNamespace(environ=env))
    monkeypatch.setattr(http, "_network_config", None)
    monkeypatch.setattr(http, "_original_proxy_env", None)
    return env


def test_auto_discovers_native_proxy_despite_no_proxy_and_refreshes_runner(
    proxy_environment,
    monkeypatch,
):
    monkeypatch.setattr(
        system_proxy,
        "sys",
        SimpleNamespace(platform="darwin"),
    )
    proxy = "http://127.0.0.1:7897"
    native = {"http": proxy, "https": proxy}
    proxy_environment.update(HTTPS_PROXY="", HTTP_PROXY="  ")
    monkeypatch.setitem(
        sys.modules,
        "_scproxy",
        SimpleNamespace(
            _get_proxies=lambda: native,
            _get_proxy_settings=lambda: {
                "exceptions": ("*.local", "[::1]", "fe80::/10"),
            },
        ),
    )
    apply_network_config(
        SimpleNamespace(proxy_mode="auto", no_proxy_hosts=["app.test"]),
    )
    assert proxy_environment["HTTPS_PROXY"] == proxy
    assert proxy_environment["http_proxy"] == proxy
    assert "ALL_PROXY" not in proxy_environment
    assert "[::1]" not in proxy_environment["NO_PROXY"]
    assert "fe80::/10" not in proxy_environment["NO_PROXY"]
    native["https"] = "http://127.0.0.1:7899"
    child, source = build_runner_proxy_env(proxy_environment, {})
    assert source == "system"
    assert child["HTTPS_PROXY"] == child["https_proxy"] == native["https"]
    assert child["HTTP_PROXY"] == proxy
    assert {".local", "internal.test", "app.test", "127.0.0.1"} <= set(
        child["no_proxy"].split(","),
    )
    native.clear()
    child, source = build_runner_proxy_env(proxy_environment, {})
    assert source == "direct"
    assert not set(child).intersection(_PROXY_ENV_KEYS)
    assert ".local" not in child["NO_PROXY"]
    assert proxy_environment["HTTPS_PROXY"] == proxy


def test_auto_fills_missing_https_for_host_and_runner(
    proxy_environment,
    monkeypatch,
):
    proxy_environment["http_proxy"] = "http://plain.test:8000"
    native = {
        "HTTP_PROXY": "http://127.0.0.1:7897",
        "HTTPS_PROXY": "http://127.0.0.1:7897",
        "NO_PROXY": ".local",
    }
    monkeypatch.setattr(http, "system_proxy_env", lambda: native)
    apply_network_config(SimpleNamespace(proxy_mode="auto"))
    assert proxy_environment["HTTP_PROXY"] == "http://plain.test:8000"
    assert proxy_environment["https_proxy"] == "http://127.0.0.1:7897"

    native["HTTPS_PROXY"] = "http://127.0.0.1:7898"
    child, source = build_runner_proxy_env(
        proxy_environment,
        {"HTTP_PROXY": "http://runner.test:9000"},
    )
    assert child["http_proxy"] == "http://runner.test:9000"
    assert (
        child["HTTPS_PROXY"] == child["https_proxy"] == native["HTTPS_PROXY"]
    )
    assert ".local" in child["NO_PROXY"].split(",")
    assert source == "system"
    assert proxy_environment["https_proxy"] == "http://127.0.0.1:7897"


def test_auto_keeps_all_proxy_over_system_https(
    proxy_environment,
    monkeypatch,
):
    monkeypatch.setattr(
        http,
        "system_proxy_env",
        lambda: pytest.fail("ALL_PROXY must skip OS discovery"),
    )
    proxy_environment["all_proxy"] = "http://all.test:8080"
    apply_network_config(SimpleNamespace(proxy_mode="auto"))
    assert proxy_environment["ALL_PROXY"] == "http://all.test:8080"
    child, source = build_runner_proxy_env(
        proxy_environment,
        {"HTTP_PROXY": "http://runner.test:9000"},
    )
    assert child["ALL_PROXY"] == "http://all.test:8080"
    assert "HTTPS_PROXY" not in child
    assert source == "environment"
    child, source = build_runner_proxy_env(
        proxy_environment,
        {"ALL_PROXY": "http://runner.test:9000"},
    )
    assert child["all_proxy"] == "http://runner.test:9000"
    assert "HTTPS_PROXY" not in child
    assert source == "runner"


def test_explicit_proxy_environment_wins_over_native_discovery(
    proxy_environment,
    monkeypatch,
):
    proxy_environment["https_proxy"] = "http://explicit.test:1234"
    proxy_environment["WS_PROXY"] = "http://ws.test:9876"
    proxy_environment["WSS_PROXY"] = "http://wss.test:9876"
    monkeypatch.setattr(
        http,
        "system_proxy_env",
        lambda: pytest.fail("Explicit proxy must skip OS discovery"),
    )
    apply_network_config(SimpleNamespace(proxy_mode="auto"))
    child, source = build_runner_proxy_env(proxy_environment, {})
    assert source == "environment"
    assert child["HTTPS_PROXY"] == "http://explicit.test:1234"
    assert "HTTP_PROXY" not in child
    assert child["WSS_PROXY"] == "http://wss.test:9876"
    child, source = build_runner_proxy_env(
        proxy_environment,
        {"HTTPS_PROXY": "http://runner:7897", "ws_proxy": "http://ws:7897"},
    )
    assert source == "runner"
    assert child["WS_PROXY"] == "http://ws:7897"
    assert "WSS_PROXY" not in child
    assert "wss_proxy" not in child
    assert child["https_proxy"] == "http://runner:7897"


def test_runner_proxy_precedence_and_bypass_are_isolated(
    proxy_environment,
    monkeypatch,
    caplog,
):
    monkeypatch.setattr(
        http,
        "system_proxy_env",
        lambda: pytest.fail("Explicit proxy must skip OS discovery"),
    )
    custom = "http://user:secret@proxy.test"
    apply_network_config(
        SimpleNamespace(proxy_mode="custom", custom_proxy_url=custom),
    )
    runner = {
        "Https_Proxy": "http://legacy.test:80",
        "WSS_PROXY": "http://websocket.test:80",
        "no_proxy": "runner.test",
        "PATH": "runner",
    }
    child, source = build_runner_proxy_env(proxy_environment, runner)
    assert source == "runner"
    assert (
        child["HTTPS_PROXY"] == child["https_proxy"] == runner["Https_Proxy"]
    )
    assert child["http_proxy"] == custom
    assert child["PATH"] == "runner"
    assert "Https_Proxy" not in child
    assert child["NO_PROXY"] == child["no_proxy"]
    assert {"::1", "runner.test", "internal.test"} <= set(
        child["NO_PROXY"].split(","),
    )
    child, source = build_runner_proxy_env(
        proxy_environment,
        runner,
        mode="disabled",
    )
    assert source == "direct"
    assert not set(child).intersection(_PROXY_ENV_KEYS)
    assert "WSS_PROXY" not in child
    assert child["NO_PROXY"] == child["no_proxy"] == "*"
    assert proxy_environment["NO_PROXY"] != "*"
    child, source = build_runner_proxy_env(
        proxy_environment,
        runner,
        mode="custom",
        proxy_url="http://one.test:8080",
    )
    assert source == "runner"
    assert "WSS_PROXY" not in child
    assert all(child[key] == "http://one.test:8080" for key in _PROXY_ENV_KEYS)
    child, source = build_runner_proxy_env(proxy_environment, {})
    assert source == "custom"
    assert child["HTTPS_PROXY"] == custom
    assert "runner.test" not in child["NO_PROXY"]
    assert proxy_environment["PATH"] == "original"
    assert "secret" not in caplog.text
    apply_network_config(SimpleNamespace(proxy_mode="disabled"))
    child, source = build_runner_proxy_env(proxy_environment, {})
    assert source == "direct"
    assert "HTTPS_PROXY" not in child


def test_inherited_disabled_honors_explicit_runner(proxy_environment):
    proxy_environment["HTTPS_PROXY"] = "http://original.test:9000"
    apply_network_config(SimpleNamespace(proxy_mode="disabled"))
    child, source = build_runner_proxy_env(proxy_environment, {})
    assert source == "direct"
    assert child["NO_PROXY"] == child["no_proxy"] == "*"
    assert "HTTPS_PROXY" not in child
    for options, env in [
        ({"mode": "custom", "proxy_url": "http://runner.test:8080"}, {}),
        ({}, {"https_proxy": "http://runner.test:8080"}),
    ]:
        child, source = build_runner_proxy_env(
            proxy_environment,
            env,
            **options,
        )
        assert source == "runner"
        assert child["HTTPS_PROXY"] == "http://runner.test:8080"
        assert "internal.test" in child["NO_PROXY"].split(",")
        assert "*" not in child["NO_PROXY"]
    apply_network_config(SimpleNamespace(proxy_mode="auto"))
    assert proxy_environment["HTTPS_PROXY"] == "http://original.test:9000"
    assert "*" not in proxy_environment["NO_PROXY"]


@pytest.mark.parametrize(
    ("rule", "direct", "proxied"),
    [
        ("10.0.0.0/8", "https://10.1.2.3", "https://11.1.2.3"),
        ("service.test:443", "https://service.test", "http://service.test"),
        ("*.corp.test", "https://sub.corp.test", "https://corp.test"),
    ],
)
def test_auto_sdk_selects_transport_for_bypass_rules(
    monkeypatch,
    rule,
    direct,
    proxied,
):
    # Exercise the provider's conditional client injection. Inspect the
    # selected HTTPX transport without opening a network connection.
    monkeypatch.setattr(http, "_network_config", None)
    monkeypatch.setattr(http, "_original_proxy_env", None)
    monkeypatch.setattr(http.os, "environ", {})
    monkeypatch.setenv("HTTP_PROXY", "http://127.0.0.1:7897")
    monkeypatch.setenv("HTTPS_PROXY", "http://127.0.0.1:7897")
    apply_network_config(
        SimpleNamespace(proxy_mode="auto", no_proxy_hosts=[rule]),
    )
    for url in (direct, proxied):
        kwargs = (
            http.build_httpx_proxy_kwargs(url)
            if http.should_use_custom_http_client()
            else {}
        )
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        with httpx.Client(verify=tls, **kwargs) as client:
            # HTTPX has no public transport-selection API.
            # pylint: disable=protected-access
            transport = client._transport_for_url(httpx.URL(url))
            assert (transport is client._transport) == (url == direct)


@pytest.mark.parametrize("mode", ["auto", "custom"])
def test_http_clients_and_runners_respect_scoped_bypass(
    proxy_environment,
    monkeypatch,
    mode,
):
    proxy = "http://127.0.0.1:7897"
    monkeypatch.setattr(
        http,
        "system_proxy_env",
        lambda: {"HTTPS_PROXY": proxy},
    )
    apply_network_config(
        SimpleNamespace(
            proxy_mode=mode,
            custom_proxy_url=proxy,
            no_proxy_hosts=[
                "*.corp.test",
                "service.test:8443",
                "default.test:443",
                "10.20.0.0/16",
                "192.168.*",
            ],
        ),
    )
    assert http.should_use_custom_http_client()
    child, _ = build_runner_proxy_env(
        proxy_environment,
        {"NO_PROXY": "*.runner.test"},
    )
    assert {
        ".corp.test",
        ".runner.test",
        "service.test:8443",
        "10.20.0.0/16",
        "192.168.0.0/16",
    } <= set(child["NO_PROXY"].split(","))
    assert ".runner.test" not in proxy_environment["NO_PROXY"]
    for url in (
        "https://a.corp.test",
        "https://service.test:8443",
        "https://default.test",
        "https://10.20.30.40",
        "https://192.168.0.1",
    ):
        assert http.build_httpx_proxy_kwargs(url) == {"trust_env": False}
        assert not http.trust_env_for_url(url)
        assert http.resolve_proxy_for_url(url) is None
    for url in (
        "https://corp.test",
        "https://notcorp.test",
        "https://service.test:8444",
        "http://default.test",
        "https://10.21.30.40",
        "https://192.169.0.1",
        "https://a.runner.test",
    ):
        expected = (
            {"trust_env": True}
            if mode == "auto"
            else {"trust_env": False, "proxy": proxy}
        )
        assert http.build_httpx_proxy_kwargs(url) == expected


@pytest.mark.parametrize(
    "server, https",
    [
        ("127.0.0.1:7897", "http://127.0.0.1:7897"),
        ("http=proxy:80;https=proxy:81;", "http://proxy:81"),
    ],
)
def test_windows_proxy_respects_manual_switch_and_exclusions(
    monkeypatch,
    server,
    https,
):
    monkeypatch.setattr(system_proxy, "sys", SimpleNamespace(platform="win32"))
    settings = {
        "ProxyServer": server,
        "ProxyEnable": 1,
        "ProxyOverride": (
            "<local>;intranet;*.example.test;10.*;192.168.*.*;172.*.1.*"
        ),
    }
    monkeypatch.setitem(
        sys.modules,
        "winreg",
        SimpleNamespace(
            HKEY_CURRENT_USER=0,
            OpenKey=lambda *_: nullcontext(settings),
            QueryValueEx=lambda key, name: (key[name], 0),
        ),
    )
    env = system_proxy.system_proxy_env()
    assert env["HTTPS_PROXY"] == https
    assert (
        env["NO_PROXY"] == ".example.test,10.0.0.0/8,192.168.0.0/16,intranet"
    )
    settings["ProxyEnable"] = 0
    disabled = system_proxy.system_proxy_env()
    assert isinstance(disabled, dict) and not disabled


def test_gnome_proxy_uses_manual_http_fallback_only(monkeypatch):
    monkeypatch.setattr(system_proxy, "sys", SimpleNamespace(platform="linux"))
    monkeypatch.setenv("XDG_CURRENT_DESKTOP", "ubuntu:GNOME")
    desktop = SimpleNamespace(
        stdout=(
            "org.gnome.system.proxy mode 'manual'\n"
            "org.gnome.system.proxy ignore-hosts ['local.test']\n"
            "org.gnome.system.proxy.http host 'localhost'\n"
            "org.gnome.system.proxy.http port 7897\n"
            "org.gnome.system.proxy.https host ''\n"
            "org.gnome.system.proxy.https port 0\n"
        ),
    )
    monkeypatch.setattr(
        system_proxy.subprocess,
        "run",
        lambda *a, **kw: desktop,
    )
    env = system_proxy.system_proxy_env()
    assert env["HTTPS_PROXY"] == env["HTTP_PROXY"] == "http://localhost:7897"
    assert env["NO_PROXY"] == "local.test"
    desktop.stdout = desktop.stdout.replace("'manual'", "'auto'")
    automatic = system_proxy.system_proxy_env()
    assert isinstance(automatic, dict) and not automatic


@pytest.mark.parametrize(
    "url",
    [
        "127.0.0.1:7897",
        "file:///proxy",
        "http://",
        "http://localhost:",
        "http://bad host:8080",
        "http://user@proxy:8080/path",
        "http://host:123\n",
        "http://host:65536",
        "http://host:0",
        "http://host:bad",
        "http://[::1]evil",
        "http://127.999.0.1",
    ],
)
def test_invalid_proxy_url_is_rejected(url):
    assert not is_valid_proxy_url(url)
    with pytest.raises(ValueError, match="Invalid runner proxy URL"):
        build_runner_proxy_env({}, {}, mode="custom", proxy_url=url)


@pytest.mark.parametrize(
    "url",
    [
        "http://127.0.0.1:7897",
        "https://user:p%40ss@proxy.test:443/",
        "socks5://localhost",
        "socks5h://[::1]:1080",
    ],
)
def test_proxy_accepts_supported_endpoints(url):
    assert is_valid_proxy_url(url)
