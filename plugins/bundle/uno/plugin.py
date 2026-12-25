# -*- coding: utf-8 -*-
"""Load Uno as a standalone Console extension. No per-expert hooks."""

from __future__ import annotations


class UnoPlugin:
    """Keep registration and teardown owned by the host plugin registry."""

    def register(self, api) -> None:
        # Coexist with hosts which already mount Uno in the main Console.
        from qwenpaw.app import routers

        if getattr(routers, "uno_router", None) is not None:
            return

        from .api import router

        api.register_http_router(router, prefix="/uno", tags=["uno"])


plugin = UnoPlugin()
