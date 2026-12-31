"""Optional WebDAV extension; all resources are owned by the host registry."""


class WebDAVPlugin:
    def register(self, api):
        from qwenpaw.constant import WORKING_DIR
        from qwenpaw.plugins.registry import PluginRegistry
        from .api import Service

        service = Service(WORKING_DIR / "webdav_sync")
        api.register_http_router(
            service.router(),
            prefix="/webdav-sync",
            tags=["webdav-sync"],
        )
        task = None

        async def start():
            nonlocal task
            if task is None or task.done():
                app = PluginRegistry().get_plugin_http_app()
                task = api.spawn_task(service.schedule(app), desc="WebDAV sync")

        api.register_startup_hook(hook_name="webdav_sync_timer", callback=start)


plugin = WebDAVPlugin()
