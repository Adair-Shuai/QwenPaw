# -*- coding: utf-8 -*-
"""Small, bounded WebDAV transport for sync manifests and objects."""

import ipaddress
import re
import xml.etree.ElementTree as ET
from urllib.parse import quote, unquote, urlsplit

import httpx

_DAV = "{DAV:}"
_PROP = (
    b'<?xml version="1.0" encoding="utf-8"?>'
    b'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/>'
    b"</d:prop></d:propfind>"
)
_BAD_CHAR = re.compile(r'[\x00-\x1f\x7f\\?#%:*"<>|]')
_EXPECTED = {
    "GET": (200,),
    "PROPFIND": (207,),
    "MKCOL": (201, 204),
    "PUT": (200, 201, 204),
}
_ERRORS = {
    401: ("dav_auth", "WebDAV 验证失败，请核对账号和应用专用密码。"),
    403: ("dav_forbidden", "WebDAV 拒绝访问，请检查应用授权和目录权限。"),
    404: ("dav_not_found", "未找到 WebDAV 目录，请核对服务地址和同步目录。"),
    405: ("dav_conflict", "操作不受支持，请检查 WebDAV 地址和目录类型。"),
    409: ("dav_conflict", "目录冲突，请检查父目录或同名文件。"),
    412: ("dav_conflict", "远端文件已变化，请重新同步。"),
    413: ("dav_too_large", "文件超出 WebDAV 服务的上传限制。"),
    423: ("dav_conflict", "远端文件已锁定，请稍后重试。"),
    429: ("dav_rate_limit", "WebDAV 请求过于频繁，请稍后重试。"),
    507: ("dav_quota", "云端空间不足，请清理空间后重试。"),
}


class DavError(Exception):
    """Only fixed, user-facing diagnostics may leave the transport."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def _valid_name(name: str) -> bool:
    return (
        bool(name)
        and name == name.strip()
        and not name.endswith(".")
        and "/" not in name
        and not _BAD_CHAR.search(name)
    )


def normalize_url(url: str) -> str:
    """Return an absolute, credential-free collection URL ending in /."""
    url = url.strip()
    try:
        parts = urlsplit(url)
        host = parts.hostname
        if (
            not host
            or parts.username is not None
            or parts.port == 0
            or "%" in parts.netloc
            or re.search(r"[\x00-\x20\x7f\\?#]", url)
        ):
            raise ValueError
        if parts.scheme != "https":
            if parts.scheme != "http" or (
                host != "localhost"
                and not ipaddress.ip_address(host).is_loopback
            ):
                raise ValueError
        path = [
            unquote(item, errors="strict")
            for item in parts.path.strip("/").split("/")
            if item
        ]
        if not all(_valid_name(item) for item in path):
            raise ValueError
        base = httpx.URL(f"{parts.scheme}://{parts.netloc}/")
        return str(base) + "".join(quote(item) + "/" for item in path)
    except (ValueError, httpx.InvalidURL):
        raise DavError(
            "dav_url",
            "请输入 HTTPS WebDAV 地址，不要包含账号、密码、查询参数或片段。",
        ) from None


def normalize_folder(folder: str) -> str:
    """The sync folder is a relative path, in plain text, not URL syntax."""
    folder = folder.strip().strip("/")
    parts = folder.split("/")
    if (
        len(folder) > 512
        or len(parts) > 32
        or not all(map(_valid_name, parts))
    ):
        raise DavError(
            "dav_folder", "请输入有效的同步子目录，使用 / 分隔层级。"
        )
    return folder


def _status_error(status: int) -> DavError:
    if 300 <= status < 400:
        return DavError(
            "dav_redirect", "服务要求跳转，请直接填写最终 WebDAV 地址。"
        )
    if status in _ERRORS:
        return DavError(*_ERRORS[status])
    return DavError(
        "dav_http", f"WebDAV 返回 HTTP {status}，请检查服务状态和地址。"
    )


class _DavTree(ET.TreeBuilder):
    def doctype(self, *_args):
        raise DavError("dav_protocol", "WebDAV 返回了不安全的 XML 文档。")


def _parse(data: bytes) -> ET.Element:
    try:
        root = ET.fromstring(data, parser=ET.XMLParser(target=_DavTree()))
        if (
            root.tag != _DAV + "multistatus"
            or root.find(_DAV + "response") is None
        ):
            raise ValueError
        # A 207 can also report a failed directory or an unreadable head.
        # Never interpret a partial listing as an empty vault.
        for status in root.iter(_DAV + "status"):
            fields = (status.text or "").split()
            if len(fields) < 2 or not re.fullmatch("[0-9]{3}", fields[1]):
                raise ValueError
            code = int(fields[1])
            if not 200 <= code < 300:
                raise _status_error(code)
        return root
    except (ET.ParseError, ValueError, LookupError):
        pass
    raise DavError("dav_protocol", "无法解析 WebDAV 目录，请检查服务地址。")


def _child_name(folder: str, href: str) -> str | None:
    """Never use a server-provided href as the target of a request."""
    try:
        entry = urlsplit(href)
        base = urlsplit(folder)
        if entry.scheme or entry.netloc:
            default_port = 443 if base.scheme == "https" else 80
            if (
                entry.username is not None
                or entry.scheme != base.scheme
                or entry.hostname != base.hostname
                or entry.port == 0
                or (entry.port or default_port) != (base.port or default_port)
            ):
                return None
        if entry.query or entry.fragment or entry.path.endswith("/"):
            return None
        prefix, _, leaf = entry.path.rpartition("/")
        if "/" in entry.path and unquote(prefix + "/") != unquote(base.path):
            return None
        name = unquote(leaf, errors="strict")
        return name if _valid_name(name) else None
    except ValueError:
        return None


class DavClient:
    """One endpoint and one fixed folder, with no cross-origin requests."""

    def __init__(self, url: str, username: str, password: str, folder: str):
        self._base = normalize_url(url)
        self._folder = self._base
        for part in normalize_folder(folder).split("/"):
            self._folder += quote(part) + "/"
        if not username.strip() or ":" in username or not password:
            raise DavError(
                "dav_credentials", "请填写 WebDAV 账号和应用专用密码。"
            )
        self._http = httpx.AsyncClient(
            auth=httpx.BasicAuth(username.strip(), password),
            headers={"Accept-Encoding": "identity"},
            follow_redirects=False,
            trust_env=False,
            timeout=httpx.Timeout(30, connect=10),
        )

    async def __aenter__(self):
        await self._http.__aenter__()
        return self

    async def __aexit__(self, *exc):
        await self._http.__aexit__(*exc)

    async def _request(
        self,
        method: str,
        url: str,
        *,
        limit: int = 0,
        missing_ok: bool = False,
        **kwargs,
    ) -> bytes | None:
        try:
            async with self._http.stream(method, url, **kwargs) as response:
                status = response.status_code
                if missing_ok and status == 404:
                    return None
                if status not in _EXPECTED[method]:
                    raise _status_error(status)
                if method in ("MKCOL", "PUT"):
                    return b""
                if (
                    response.headers.get("content-encoding", "identity")
                    != "identity"
                ):
                    raise DavError(
                        "dav_protocol", "WebDAV 返回了不支持的压缩格式。"
                    )
                data = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(data) + len(chunk) > limit:
                        raise DavError(
                            "dav_too_large", "云端文件或目录超出同步大小限制。"
                        )
                    data.extend(chunk)
                return bytes(data)
        except httpx.TimeoutException:
            raise DavError(
                "dav_timeout", "WebDAV 请求超时，请检查网络后重试。"
            ) from None
        except httpx.HTTPError:
            raise DavError(
                "dav_network", "无法连接 WebDAV，请检查地址、网络和证书。"
            ) from None

    async def _find(self, url: str, depth: int) -> ET.Element | None:
        data = await self._request(
            "PROPFIND",
            url,
            limit=2 * 1024 * 1024,
            missing_ok=True,
            headers={
                "Depth": str(depth),
                "Content-Type": "application/xml; charset=utf-8",
            },
            content=_PROP,
        )
        return None if data is None else _parse(data)

    async def _exists(self, url: str) -> bool:
        root = await self._find(url, 0)
        if root is None:
            return False
        path = f"{_DAV}response/{_DAV}propstat/{_DAV}prop/{_DAV}resourcetype/{_DAV}collection"
        if root.find(path) is None:
            raise DavError(
                "dav_protocol", "目标不是 WebDAV 目录，请核对服务地址和路径。"
            )
        return True

    async def check(self) -> None:
        if not await self._exists(self._base):
            raise _status_error(404)

    async def ensure_folder(self) -> None:
        missing = []
        url = self._folder
        while url != self._base and not await self._exists(url):
            missing.append(url)
            url = url.rstrip("/").rsplit("/", 1)[0] + "/"
        for url in reversed(missing):
            try:
                await self._request("MKCOL", url)
            except DavError as exc:
                # Another device may have created the same folder.
                if exc.code != "dav_conflict" or not await self._exists(url):
                    raise

    def _file(self, name: str) -> str:
        if not _valid_name(name):
            raise DavError("dav_folder", "无效的云端文件名。")
        return self._folder + quote(name, safe="")

    async def get(self, name: str, limit: int) -> bytes | None:
        return await self._request(
            "GET", self._file(name), limit=limit, missing_ok=True
        )

    async def put(self, name: str, data: bytes) -> None:
        await self._request(
            "PUT",
            self._file(name),
            content=data,
            headers={"Content-Type": "application/octet-stream"},
        )

    async def list_files(self) -> list[str]:
        root = await self._find(self._folder, 1)
        if root is None:
            return []
        names = set()
        for entry in root.findall(_DAV + "response"):
            if entry.find(f".//{_DAV}collection") is not None:
                continue
            name = _child_name(
                self._folder, entry.findtext(_DAV + "href") or ""
            )
            if name:
                names.add(name)
        return sorted(names)
