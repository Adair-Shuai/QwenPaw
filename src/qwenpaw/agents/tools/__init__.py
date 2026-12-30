# -*- coding: utf-8 -*-
"""Built-in tool functions for QwenPaw agents.

Every tool function decorated with ``@tool_descriptor`` is automatically
collected into a global registry at import time.  Adding a new built-in
tool requires only two things:

1. Decorate the function with ``@tool_descriptor(...)`` (include
   governance / UI / default_policy metadata as needed).
2. Import the module here so that the decorator executes.
   ``__all__`` is generated automatically from collected descriptors.

:func:`discover_builtin_tool_funcs` returns all auto-collected built-in
tools — no manual list maintenance or filesystem scanning required.

Note: ``execute_python_code`` / ``view_text_file`` / ``write_text_file``
are intentionally not re-exported — qwenpaw's react_agent does not
register them. The literal names still appear in
``security/tool_guard`` guardians for backward compatibility with
pre-existing allowlists.
"""

# pylint: disable=wrong-import-position

from __future__ import annotations

import logging
import sys
from pathlib import Path
from typing import Callable

from ...config import load_config
from ...config.config import _invalidate_builtin_tools_cache

logger = logging.getLogger(__name__)

# Each import triggers the @tool_descriptor decorator, which auto-
# collects the function into the global registry.
from .file_io import (  # noqa: E402
    read_file,
    write_file,
    edit_file,
    append_file,
)
from .file_search import grep_search, glob_search  # noqa: E402
from .shell import execute_shell_command  # noqa: E402
from .send_file import send_file_to_user  # noqa: E402
from .web_search import web_search, web_fetch  # noqa: E402
from .desktop_screenshot import desktop_screenshot  # noqa: E402
from .view_media import view_image, view_video, view_audio  # noqa: E402
from .get_current_time import get_current_time, set_user_timezone  # noqa: E402
from .get_token_usage import get_token_usage  # noqa: E402
from .agent_management import (  # noqa: E402
    list_agents,
    chat_with_agent,
    submit_to_agent,
    check_agent_task,
    list_agent_tasks,
    wait_agent_tasks,
    cancel_agent_task,
    spawn_subagent,
)  # noqa: E402
from .delegate_external_agent import delegate_external_agent  # noqa: E402
from .migration_compatibility import (  # noqa: E402
    migration_compat_finalize,
    migration_compat_inspect,
    migration_compat_read_file,
    migration_compat_update,
    migration_compat_write_file,
)
from .run_tool_batch import run_tool_batch  # noqa: E402
from .mail_f1_tool import activate_f1_exploration_mode  # noqa: E402

_BETA_NOTICE_LOGGED = False


def _announce_experimental_browser() -> None:
    """Make the unified-browser beta and its rollback path discoverable."""
    global _BETA_NOTICE_LOGGED
    if _BETA_NOTICE_LOGGED:
        return
    logger.info(
        "Unified browser experimental beta is enabled (subprocess isolation; "
        "OS sandboxing is planned). Set browser.experimental=false to use "
        "the deprecated stable browser implementation.",
    )
    _BETA_NOTICE_LOGGED = True


_BROWSER_EXPERIMENTAL = load_config().browser.experimental


def browser_track_effective() -> bool:
    """Return the browser track actually imported into this process."""
    return _BROWSER_EXPERIMENTAL


if _BROWSER_EXPERIMENTAL:
    from .browser import browser

    _announce_experimental_browser()
else:
    from .deprecated_browser.browser_control import browser


_STABLE_BROWSER_MODULE = (
    "qwenpaw.agents.tools.deprecated_browser.browser_control"
)
from .office_tools import (  # noqa: E402
    office_create_document,
    office_add_element,
    office_set_properties,
    office_get_element,
    office_query_elements,
    office_remove_element,
    office_move_element,
    office_swap_elements,
    office_view_document,
    office_check_pagination,
    office_view_screenshot,
    office_get_text,
    office_get_stats,
    office_import_data,
    office_refresh_fields,
    office_validate_document,
    office_merge_template,
    office_batch_operations,
    office_raw_get,
    office_raw_set,
    office_replace_text,
)


def _loaded_stable_browser():
    """Return the stable browser module only when its track was imported."""
    return sys.modules.get(_STABLE_BROWSER_MODULE)


async def shutdown_browser_runtime() -> None:
    """Stop the selected browser track without importing its alternative."""
    stable = _loaded_stable_browser()
    if stable is not None:
        await stable.stop_all_browsers()
    unified_links = sys.modules.get("qwenpaw.browser.runtime.links")
    if unified_links is not None:
        for link in unified_links.registered_links():
            close_all = getattr(link, "close_all_sessions", None)
            if close_all is not None:
                await close_all()


async def shutdown_browsers_for_workspace_dirs(dirs: list[str]) -> None:
    """Stop selected-track browsers scoped to backup workspace directories."""
    stable = _loaded_stable_browser()
    if stable is not None:
        await stable.stop_browsers_for_workspace_dirs(list(dirs))
        return
    from ...browser.execution.kernel import get_default_kernel_manager
    from ...browser.tool_entrypoint import derive_workspace_id

    manager = get_default_kernel_manager()
    for workspace_dir in dirs:
        await manager.close_workspace(derive_workspace_id(Path(workspace_dir)))


# ``load_config()`` above may build ``ToolsConfig`` while this package is
# still importing. Refresh the descriptor-derived cache after the selected
# browser implementation has registered itself.
_invalidate_builtin_tools_cache()


def discover_builtin_tool_funcs() -> list[Callable]:
    """Return native and runtime-injected plugin tool functions.

    Native functions are collected by ``@tool_descriptor``. ``PluginApi``
    adds plugin functions to this module and ``__all__`` at runtime; include
    those descriptor-bearing callables as well so an Agent hot reload does
    not lose plugin tools when its Workspace registry is rebuilt.
    """
    from ...runtime.tool_registry import get_builtin_tool_funcs

    functions = list(get_builtin_tool_funcs())
    seen = {id(func) for func in functions}
    for name in tuple(globals().get("__all__", ())):
        func = globals().get(name)
        if (
            callable(func)
            and getattr(func, "_tool_descriptor", None) is not None
            and id(func) not in seen
        ):
            functions.append(func)
            seen.add(id(func))
    return functions


def _build_all() -> list[str]:
    """Build ``__all__`` from auto-collected ``@tool_descriptor`` tools."""
    from ...runtime.tool_registry import get_builtin_tool_funcs

    return ["discover_builtin_tool_funcs"] + [
        fn.__name__ for fn in get_builtin_tool_funcs()
    ]


# Must stay below all side-effect imports above so every @tool_descriptor
# has already appended to the global registry before __all__ is built.
__all__ = _build_all()
