# -*- coding: utf-8 -*-
"""WebDAV wire contract, including credential and directory boundaries."""

from functools import partial

import httpx
import pytest

from plugins.bundle.webdav_sync.dav import (
    DavClient,
    DavError,
    normalize_folder,
    normalize_url,
)

URL = "https://dav.jianguoyun.com/dav/"


def client(monkeypatch, handler, folder="sync/heads"):
    monkeypatch.setattr(
        httpx,
        "AsyncClient",
        partial(httpx.AsyncClient, transport=httpx.MockTransport(handler)),
    )
    return DavClient(URL, "alice", "secret", folder)


def listing(path, files=()):
    def entry(href, kind=""):
        return (
            f"<D:response><D:href>{href}</D:href><D:propstat><D:prop>"
            f"<D:resourcetype>{kind}</D:resourcetype></D:prop>"
            "<D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>"
        )

    body = (
        '<D:multistatus xmlns:D="DAV:">'
        + entry(path, "<D:collection/>")
        + entry(path + "folder", "<D:collection/>")
        + "".join(entry(href) for href in files)
        + "</D:multistatus>"
    )
    return httpx.Response(207, content=body.encode())


def test_normalization():
    assert normalize_url(" https://DAV.JIANGUOYUN.COM/dav ") == URL
    assert normalize_url(URL + "资料") == URL + "%E8%B5%84%E6%96%99/"
    assert normalize_url("http://127.0.0.1:8080") == "http://127.0.0.1:8080/"
    assert normalize_url("http://[::1]/") == "http://[::1]/"
    assert normalize_folder(" /同步 资料/heads/ ") == "同步 资料/heads"


@pytest.mark.parametrize(
    "url",
    [
        "http://dav.jianguoyun.com/dav/",
        "http://localhost.evil.example/",
        "http://localhost@evil.example/",
        "ftp://localhost/",
        "https://user:secret@example.org/",
        "https://",
        "https://localhost:99999/",
        "https://localhost\\@example.org/",
        URL + "?token=secret",
        URL + "#secret",
        URL + "%2e%2E/config",
        URL + "injected%2Fpath",
    ],
)
def test_invalid_url(url):
    with pytest.raises(DavError) as error:
        normalize_url(url)
    assert error.value.code == "dav_url"
    assert "secret" not in str(error.value)


@pytest.mark.parametrize(
    "name",
    ["", "..", "a/../b", "a//b", "../x", r"a\b", "%2F", "a?b", "x\x00y"],
)
def test_invalid_folder(name):
    with pytest.raises(DavError) as error:
        normalize_folder(name)
    assert error.value.code == "dav_folder"


async def test_directory_creation_and_mutable_head(monkeypatch):
    folders = ["/dav/"]
    files = {}

    def handle(request):
        path = request.url.path
        assert request.headers["authorization"] == "Basic YWxpY2U6c2VjcmV0"
        if request.method == "PROPFIND":
            assert b"resourcetype" in request.content
            assert request.headers["depth"] in ("0", "1")
            if path not in folders:
                return httpx.Response(404)
            return listing(path, files)
        if request.method == "MKCOL":
            assert path.rstrip("/").rsplit("/", 1)[0] + "/" in folders
            folders.append(path)
            return httpx.Response(201)
        if request.method == "PUT":
            status = 204 if path in files else 201
            files[path] = request.content
            return httpx.Response(status)
        assert request.method == "GET"
        if path in files:
            return httpx.Response(200, content=files[path])
        return httpx.Response(404)

    async with client(monkeypatch, handle, "同步 资料/heads") as dav:
        await dav.check()
        assert await dav.list_files() == []
        assert await dav.get("laptop.json", 10) is None
        await dav.ensure_folder()
        await dav.ensure_folder()
        assert folders == ["/dav/", "/dav/同步 资料/", "/dav/同步 资料/heads/"]
        await dav.put("laptop.json", b"first")
        await dav.put("laptop.json", b"next")
        assert await dav.get("laptop.json", 4) == b"next"
        assert await dav.list_files() == ["laptop.json"]
        for name in ("../secret", "a/b", "%2f", "x?y", ".."):
            with pytest.raises(DavError):
                await dav.put(name, b"")
            with pytest.raises(DavError):
                await dav.get(name, 2)


async def test_list_only_direct_safe_files(monkeypatch):
    path = "/dav/sync/heads/"

    def handle(request):
        assert request.headers["depth"] == "1"
        return listing(
            path,
            [
                path + "a.json",
                URL + "sync/heads/b%20c.json",
                "https://DAV.JIANGUOYUN.COM:443" + path + "same.json",
                "https://DAV.JIANGUOYUN.COM:444" + path + "other-port.json",
                "https://user@dav.jianguoyun.com" + path + "user.json",
                "d.json",
                "a.json",
                path + "dir/",
                path + "dir/file",
                path + "%2E%2E",
                path + "a%2Fb",
                path + "a%5Cb",
                path + "file?x=y",
                "https://other.invalid" + path + "foreign.json",
                "/dav/other/device.json",
            ],
        )

    async with client(monkeypatch, handle) as dav:
        assert await dav.list_files() == ["a.json", "b c.json", "d.json", "same.json"]


@pytest.mark.parametrize("method", ["check", "get", "put"])
async def test_redirect_never_transfers_credentials(monkeypatch, method):
    requests = []

    def redirect(request):
        requests.append(request)
        return httpx.Response(
            307, headers={"Location": "https://other.invalid"}
        )

    async with client(monkeypatch, redirect) as dav:
        with pytest.raises(DavError) as error:
            if method == "get":
                await dav.get("device", 100)
            elif method == "put":
                await dav.put("device", b"")
            else:
                await dav.check()
    assert len(requests) == 1
    assert error.value.code == "dav_redirect"


async def test_get_stops_stream_at_limit(monkeypatch):
    async def oversized():
        yield b"ab"
        yield b"cd"
        pytest.fail("Read beyond limit")

    def handle(_request):
        return httpx.Response(200, content=oversized())

    async with client(monkeypatch, handle) as dav:
        with pytest.raises(DavError) as error:
            await dav.get("device", 3)
    assert error.value.code == "dav_too_large"


async def test_creation_race_requires_actual_directory(monkeypatch):
    calls = []

    def handle(request):
        calls.append(request.method)
        if request.method == "MKCOL":
            return httpx.Response(405)
        if len(calls) == 1:
            return httpx.Response(404)
        return listing(request.url.path)

    async with client(monkeypatch, handle, "heads") as dav:
        await dav.ensure_folder()
    assert calls == ["PROPFIND", "MKCOL", "PROPFIND"]


async def test_failed_property_is_not_an_empty_listing(monkeypatch):
    def handle(request):
        data = listing(request.url.path).content
        return httpx.Response(
            207, content=data.replace(b"200 OK", b"403 Forbidden")
        )

    async with client(monkeypatch, handle) as dav:
        with pytest.raises(DavError) as error:
            await dav.list_files()
    assert error.value.code == "dav_forbidden"


@pytest.mark.parametrize(
    ("status", "code"),
    [
        (401, "dav_auth"),
        (403, "dav_forbidden"),
        (404, "dav_not_found"),
        (429, "dav_rate_limit"),
        (507, "dav_quota"),
        (500, "dav_http"),
        (None, "dav_timeout"),
    ],
)
async def test_actionable_private_errors(monkeypatch, status, code):
    def handle(_request):
        if status is None:
            raise httpx.ReadTimeout("alice:secret")
        return httpx.Response(status, text="alice:secret")

    async with client(monkeypatch, handle) as dav:
        with pytest.raises(DavError) as error:
            await dav.check()
    assert error.value.code == code
    assert "alice" not in str(error.value)
    assert "secret" not in error.value.message


@pytest.mark.parametrize(
    "data",
    [
        b"<html>Login</html>",
        b"<broken",
        (
            '<!DOCTYPE doc [<!ENTITY x "unsafe">]>'
            '<multistatus xmlns="DAV:">&x;</multistatus>'
        ).encode("utf-16"),
    ],
)
async def test_reject_invalid_and_unsafe_xml(monkeypatch, data):
    def handle(_request):
        return httpx.Response(207, content=data)

    async with client(monkeypatch, handle) as dav:
        with pytest.raises(DavError) as error:
            await dav.list_files()
    assert error.value.code == "dav_protocol"
