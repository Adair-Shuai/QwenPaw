# -*- coding: utf-8 -*-
"""Coordinate the shipped navigation UIs with backend route activation."""

import asyncio

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


class NavigationStartupMiddleware:
    """Allow early page reads to reach the real route once it is available."""

    def __init__(self, app: ASGIApp, wait_timeout: float = 10.0) -> None:
        self.app = app
        self.wait_timeout = wait_timeout

    async def __call__(
        self,
        scope: Scope,
        receive: Receive,
        send: Send,
    ) -> None:
        if scope["type"] == "http" and scope["path"].startswith(
            ("/api/ugsci/", "/api/flowforge/"),
        ):
            state = scope["app"].state
            plugin_id = scope["path"].split("/", 3)[2]
            ready = getattr(state, "navigation_plugins_ready", None)
            if (
                plugin_id in getattr(state, "startup_navigation_ui", ())
                and ready is not None
                and not ready.is_set()
            ):
                if scope["method"] in {"GET", "HEAD"}:
                    try:
                        await asyncio.wait_for(ready.wait(), self.wait_timeout)
                    except asyncio.TimeoutError:
                        pass
                if not ready.is_set():
                    response = JSONResponse(
                        {"detail": "Plugin services are starting"},
                        status_code=503,
                        headers={"Retry-After": "1"},
                    )
                    await response(scope, receive, send)
                    return
        await self.app(scope, receive, send)
