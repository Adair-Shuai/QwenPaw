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

        from qwenpaw.plugins.registry import PluginRegistry
        from .core.watch_loop import WatchMonitor
        from .core.state import UnoState

        task = None

        async def start_watch():
            nonlocal task
            if task is not None and not task.done():
                return
            app = PluginRegistry().get_plugin_http_app()
            manager = getattr(
                getattr(app, "state", None),
                "multi_agent_manager",
                None,
            )
            if manager is None:
                return

            from .api import WORKING_DIR

            monitor = WatchMonitor()

            async def watch():
                import asyncio
                from .core.mission_schedule import run_schedules

                app.state.uno_watch_monitor = monitor
                state = UnoState(WORKING_DIR / "uno")
                scheduled = asyncio.create_task(
                    run_schedules(
                        manager,
                        state,
                        lambda: getattr(app.state, "uno_watch_monitor", None)
                        is monitor,
                    ),
                )
                try:
                    await monitor.run(manager, state)
                finally:
                    scheduled.cancel()
                    await asyncio.gather(scheduled, return_exceptions=True)
                    if (
                        getattr(app.state, "uno_watch_monitor", None)
                        is monitor
                    ):
                        del app.state.uno_watch_monitor

            task = api.spawn_task(watch(), desc="watch followed projects")

        api.register_startup_hook(
            hook_name="uno_project_watch",
            callback=start_watch,
        )


plugin = UnoPlugin()
