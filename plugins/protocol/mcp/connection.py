# -*- coding: utf-8 -*-
"""One SDK source owns one MCP transport and its discovery cache."""

import asyncio
import time
from weakref import WeakKeyDictionary
from collections.abc import Mapping
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import httpx

from qwenpaw.plugins.drivers import DriverCapabilitySpec

from .bindings import implicit_auth_headers, resolve_binding
from .credentials import CredentialResolver
from .diagnostics import MCPLogger, error_summary
from .mcp_stateful_client import (
    HttpStatefulClient,
    StdIOStatefulClient,
    _discard_task_result,
    _restore_cancel,
    _wait_task_uncancelled,
)
from .mcp_streamable_http import HttpAutoClient, _JsonRpcError
from .results import call_result, plain

_REFRESH_LIMITS = WeakKeyDictionary()
# Pre-warm busy connections while keeping idle prefetch at the fork's cadence.
_BACKGROUND_REFRESH_SECONDS = 30.0
_CAPABILITY_CACHE_TTL_SECONDS = 10.0
_REFRESH_AHEAD_SECONDS = 2.0
_MAX_STALE_AGE_SECONDS = 60.0
_DISCOVERY_RETRY_SECONDS = 3.0
_TRANSIENT_HTTP_STATUSES = (408, 500, 502, 503, 504)


def _transient_discovery_error(exc):
    if isinstance(exc, httpx.HTTPStatusError):
        return exc.response.status_code in _TRANSIENT_HTTP_STATUSES
    if isinstance(exc, _JsonRpcError):
        return exc.http_status in _TRANSIENT_HTTP_STATUSES
    return isinstance(
        exc,
        (
            TimeoutError,
            ConnectionError,
            httpx.TimeoutException,
            httpx.NetworkError,
            httpx.RemoteProtocolError,
        ),
    )


def _build_capabilities(tools, source_id):
    specs = []
    prefix = f"mcp__{source_id}__"
    for tool in tools:
        raw = plain(tool)
        name = str(raw["name"])
        if name.startswith(prefix):
            name = name[len(prefix) :]
        schema = raw.get("inputSchema", raw.get("input_schema")) or {}
        schema = dict(schema) if isinstance(schema, Mapping) else {}
        schema.setdefault("type", "object")
        schema.setdefault("properties", {})
        schema.setdefault("required", [])
        specs.append(
            DriverCapabilitySpec(
                name=name,
                description=str(raw.get("description") or ""),
                input_schema=schema,
                output_schema=raw.get("outputSchema"),
                metadata={"mcp": raw},
            ),
        )
    return tuple(specs)


class _CredentialAuth(httpx.Auth):
    """Refresh declared credentials on requests without replacing sessions."""

    def __init__(self, context, resolver, binding, headers, logger):
        self.context, self.resolver, self.binding = context, resolver, binding
        self._logger = logger
        self._header_names = set(headers)
        self._snapshot = dict(headers)
        self._confirmed = False
        self._termination = None

    def prepare_termination(self, url, session_id):
        """Lease this transport's own session for its final DELETE."""
        if session_id:
            self._termination = (
                httpx.URL(url),
                session_id,
                dict(self._snapshot),
            )

    def finish_termination(self):
        self._termination = None
        self._snapshot.clear()
        self._confirmed = False

    async def async_auth_flow(self, request):
        target = self._termination
        terminating = (
            target is not None
            and request.method == "DELETE"
            and request.url == target[0]
            and request.headers.get("mcp-session-id") == target[1]
        )
        if terminating:
            # Transport identity belongs to the SDK, never to auth bindings.
            reserved = {"mcp-session-id", "mcp-protocol-version"}
            headers = {
                key: value
                for key, value in target[2].items()
                if key.lower() not in reserved
            }
            names = {
                key
                for key in self._header_names
                if key.lower() not in reserved
            }
        else:
            credentials = await self.resolver.resolve(self.context)
            headers = resolve_binding(
                self.binding,
                credentials,
                logger=self._logger,
            )
            headers.update(implicit_auth_headers(credentials, headers))
            names = self._header_names
            if not self._confirmed:
                self._snapshot = dict(headers)
        for key in names:
            request.headers.pop(key, None)
        request.headers.update(headers)
        self._header_names.update(headers)
        response = yield request
        if not terminating and 200 <= response.status_code < 300:
            self._snapshot = dict(headers)
            self._confirmed = True


def validate(source):
    endpoint = source.endpoint
    transport = str(endpoint.get("transport") or "stdio")
    if transport == "stdio":
        command = endpoint.get("command")
        if not isinstance(command, str) or not command.strip():
            raise ValueError("MCP stdio endpoint.command must be non-empty")
        args = endpoint.get("args")
        if args is not None and (
            not isinstance(args, (list, tuple))
            or not all(isinstance(item, str) for item in args)
        ):
            raise ValueError("MCP endpoint.args must be a list of strings")
        cwd = endpoint.get("cwd")
        if cwd is not None and not isinstance(cwd, str):
            raise ValueError("MCP endpoint.cwd must be a string")
        return
    if transport not in {"sse", "streamable_http"}:
        raise ValueError(f"Unsupported MCP transport: {transport}")
    url = endpoint.get("url")
    if not isinstance(url, str) or not url.strip():
        raise ValueError("MCP HTTP endpoint.url must be non-empty")


class MCPConnection:
    def __init__(self, context, source, credentials=None):
        self.context, self.source = context, source
        self._logger = MCPLogger(context)
        self.credentials = credentials or CredentialResolver()
        self._client = None
        self._capability_cache = None
        self._catalog_refresh = None
        self._maintenance = None
        self._catalog_changed = asyncio.Event()
        self._refresh_after = 0.0
        self._discovery_token = object()

    async def open(self):
        self._discovery_token = object()
        self._capability_cache = None
        endpoint = self.source.endpoint
        transport = str(endpoint.get("transport") or "stdio")
        credentials = await self.credentials.resolve(self.context)
        connect_kwargs = {}
        if transport == "stdio":
            environment = await self.context.subprocess_environment()
            self._client = StdIOStatefulClient(
                name=self.source.source_id,
                command=str(endpoint.get("command") or ""),
                args=list(endpoint.get("args") or ()),
                env={
                    **environment,
                    **resolve_binding(
                        endpoint.get("env") or {},
                        credentials,
                        logger=self._logger,
                    ),
                },
                cwd=endpoint.get("cwd") or None,
                logger=self._logger,
            )
        else:
            headers = resolve_binding(
                endpoint.get("headers") or {},
                credentials,
                logger=self._logger,
            )
            headers.update(implicit_auth_headers(credentials, headers))
            if endpoint.get("http_timeout") is not None:
                connect_kwargs["timeout"] = float(endpoint["http_timeout"])
            client = (
                HttpAutoClient
                if transport == "streamable_http"
                else HttpStatefulClient
            )
            url = str(endpoint.get("url") or "")
            query = resolve_binding(
                endpoint.get("query") or {},
                credentials,
                logger=self._logger,
            )
            if query:
                parts = urlsplit(url)
                public = [
                    (k, v)
                    for k, v in parse_qsl(parts.query, keep_blank_values=True)
                    if k not in query
                ]
                url = urlunsplit(
                    parts._replace(query=urlencode([*public, *query.items()])),
                )
            self._client = client(
                name=self.source.source_id,
                transport=transport,
                url=url,
                headers=headers or None,
                logger=self._logger,
                auth=_CredentialAuth(
                    self.context,
                    self.credentials,
                    endpoint.get("headers") or {},
                    headers,
                    self._logger,
                ),
                **connect_kwargs,
            )
        # The host installs this connection's close owner before entering open.
        self._subscribe_to_changes(self._client)
        await self._client.connect(**connect_kwargs)
        self._maintenance = asyncio.create_task(self._maintain_catalog())

    def _subscribe_to_changes(self, client):
        subscribe = getattr(client, "set_tools_changed_callback", None)
        if callable(subscribe):
            subscribe(self._tools_changed)

    async def discover(self, request):
        request.check_cancelled()
        if self._discovery_token is None:
            return ()
        cached = self._cached_capabilities()
        if cached is not None:
            if time.monotonic() >= self._refresh_after and not getattr(
                self._client,
                "is_reconnecting",
                False,
            ):
                self._start_refresh()
            return cached
        # A cancelled chat must not abort a second chat's discovery.
        specs = await asyncio.shield(self._start_refresh())
        request.check_cancelled()
        return specs

    def _tools_changed(self):
        self._discovery_token = object()
        self._refresh_after = 0.0
        self._catalog_changed.set()

    def _start_refresh(self):
        if self._catalog_refresh is None or self._catalog_refresh.done():
            self._catalog_refresh = asyncio.create_task(self._refresh())
            self._catalog_refresh.add_done_callback(_discard_task_result)
        return self._catalog_refresh

    async def _maintain_catalog(self):
        while self._discovery_token is not None:
            self._catalog_changed.clear()
            try:
                await asyncio.shield(self._start_refresh())
            except Exception:
                self._logger.warning("MCP tool directory refresh failed")
            try:
                await asyncio.wait_for(
                    self._catalog_changed.wait(),
                    _BACKGROUND_REFRESH_SECONDS,
                )
            except asyncio.TimeoutError:
                pass

    async def _refresh(self):
        limit = _REFRESH_LIMITS.setdefault(
            asyncio.get_running_loop(),
            asyncio.Semaphore(8),
        )
        while self._discovery_token is not None:
            client, token = self._client, self._discovery_token
            async with limit:
                if token is not self._discovery_token:
                    continue
                specs = await self._load_capabilities(client, token)
            if token is self._discovery_token and client is self._client:
                return specs
        return ()

    async def _load_capabilities(self, client, token):
        started = time.monotonic()
        try:
            tools = await client.list_tools()
        except Exception as exc:
            if token is not self._discovery_token:
                raise
            if not _transient_discovery_error(exc):
                # A failed early refresh may retain a still-fresh directory
                # on a transport outage, never after an authorization error.
                if (
                    type(exc) is not RuntimeError
                    or self._cached_capabilities() is None
                ):
                    self._capability_cache = None
                raise
            cached = self._cached_capabilities(on_error=True)
            if cached is not None:
                self._logger.warning(
                    "Using cached MCP tools after discovery failed: %s",
                    error_summary(exc),
                )
                return cached
            # Only retry a fast failure. Never replay tools/call.
            remaining = _DISCOVERY_RETRY_SECONDS - (time.monotonic() - started)
            if remaining <= 0:
                raise
            async with asyncio.timeout(remaining):
                tools = await client.list_tools()
        worker = asyncio.create_task(
            asyncio.to_thread(
                _build_capabilities,
                tools,
                self.source.source_id,
            ),
        )
        cancelled = await _wait_task_uncancelled(worker)
        _restore_cancel(asyncio.current_task(), cancelled)
        if cancelled:
            _discard_task_result(worker)
            raise asyncio.CancelledError
        specs = worker.result()
        if token is self._discovery_token and client is self._client:
            now = time.monotonic()
            self._capability_cache = (now, specs)
            self._refresh_after = (
                now + _CAPABILITY_CACHE_TTL_SECONDS - _REFRESH_AHEAD_SECONDS
            )
        return specs

    def _cached_capabilities(self, *, on_error=False):
        if self._capability_cache is None:
            return None
        timestamp, specs = self._capability_cache
        age = time.monotonic() - timestamp
        if age <= _CAPABILITY_CACHE_TTL_SECONDS:
            return specs
        # Avoid queuing behind a reconnect without extending the cache age.
        if age <= _MAX_STALE_AGE_SECONDS and (
            on_error or getattr(self._client, "is_reconnecting", False)
        ):
            return specs
        return None

    async def invoke(self, name, arguments, request):
        request.check_cancelled()
        return call_result(
            await self._client.call_tool(name, plain(arguments)),
        )

    async def close(self):
        self._discovery_token = None
        tasks = [
            task
            for task in (self._maintenance, self._catalog_refresh)
            if task and task is not asyncio.current_task()
        ]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self._maintenance = self._catalog_refresh = None
        self._capability_cache = None
        if self._client is not None:
            client = self._client
            close_owned = getattr(client, "close_owned", None)
            if close_owned is not None:
                await close_owned()
            else:
                await client.close(ignore_errors=False)
            self._client = None
