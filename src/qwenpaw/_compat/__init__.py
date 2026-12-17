# -*- coding: utf-8 -*-
"""Compatibility for AgentScope message APIs and HTTPX proxy discovery.

- HTTPX IPv6 proxy matching for SDK-created clients.
- ``Msg.to_dict`` / ``Msg.from_dict`` / ``Msg.timestamp`` monkey-patches
  (session files on disk still use the 1.x shape, and a couple of call
  sites — e.g. ``/load_history`` — read them via ``Msg.from_dict``).
- ``message.py``: legacy block coercion driven by ``msg_from_dict`` for
  1.x session restore.  No live code constructs the legacy block names
  directly anymore.
"""

from __future__ import annotations

import sys

from ._lazy import install_import_patches


def _install_msg_dict_shim(module=None) -> None:
    module = module or sys.modules.get("agentscope.message")
    Msg = getattr(module, "Msg", None)
    if Msg is None:
        return
    if not hasattr(Msg, "to_dict"):

        def _to_dict(self):
            return self.model_dump()

        Msg.to_dict = _to_dict
    if not hasattr(Msg, "from_dict"):

        def _from_dict(cls, data):  # pylint: disable=unused-argument
            from .message import msg_from_dict

            return msg_from_dict(data)

        Msg.from_dict = classmethod(_from_dict)
    # ``Msg.timestamp`` (1.x format ``"YYYY-mm-dd HH:MM:SS.fff"``) was
    # renamed to ``Msg.created_at`` (ISO-8601 ``"YYYY-mm-ddTHH:MM:SS.fff"``)
    # in 2.0.  Keep a read-only alias so legacy call sites (notably the
    # context store which does ``msg.timestamp.split()[0]``) keep working.
    if not hasattr(Msg, "timestamp"):

        def _timestamp(self):
            value = getattr(self, "created_at", None)
            if not value:
                return ""
            return str(value).replace("T", " ")

        Msg.timestamp = property(_timestamp)


def _install_agentscope_tool_utils_typing_fix(module=None) -> None:
    """Ensure common ``typing`` names are resolvable in agentscope.tool._utils.

    agentscope's ``_utils.py`` creates a Pydantic model named
    ``_StructuredOutputDynamicClass`` via ``create_model()`` from function
    parameter annotations.  When a parameter uses ``Optional[...]``,
    ``List[...]``, ``Dict[...]`` etc. and the annotation is a string
    forward reference (``from __future__ import annotations``), Pydantic
    looks up the name in the module's global namespace — but
    agentscope.tool._utils does not import those names, causing
    ``PydanticUserError: _StructuredOutputDynamicClass is not fully defined;
    you should define 'Optional' / 'List' / 'Dict' / …``.

    This shim injects all commonly-used ``typing`` names into that
    module's namespace so the forward references resolve correctly.
    """
    try:
        import typing

        # agentscope modules that call pydantic.create_model() with
        # stringified annotations from ``from __future__ import
        # annotations``.  Each needs the typing names available in
        # its own global namespace for Pydantic to resolve forward
        # references.
        _target_modules = [
            "agentscope.tool._utils",
            "agentscope.tool._toolkit",
            "agentscope.tool._builtin._meta",
        ]

        # Inject every public name from ``typing`` that a function
        # annotation might reference when ``from __future__ import
        # annotations`` turns it into a string.
        _typing_names = (
            "Optional",
            "List",
            "Dict",
            "Tuple",
            "Set",
            "FrozenSet",
            "Union",
            "Any",
            "Callable",
            "Sequence",
            "Mapping",
            "Iterator",
            "Iterable",
            "Generator",
            "Awaitable",
            "AsyncIterator",
            "AsyncGenerator",
            "Type",
            "ClassVar",
            "Literal",
            "TypeVar",
            "Generic",
            "Protocol",
        )

        for _mod_path in _target_modules:
            _mod = (
                module
                if module is not None and module.__name__ == _mod_path
                else sys.modules.get(_mod_path)
            )
            if _mod is None:
                continue
            for _name in _typing_names:
                if not hasattr(_mod, _name):
                    setattr(_mod, _name, getattr(typing, _name))
    except Exception:
        pass


def _apply_loaded_compat(module):
    _install_msg_dict_shim(module)
    _install_agentscope_tool_utils_typing_fix(module)


# Keep config-only imports small; patch the real SDK modules before their
# imports return, including SDK modules loaded before qwenpaw itself.
install_import_patches(
    (
        "agentscope.message",
        "agentscope.message._base",
        "agentscope.tool._utils",
        "agentscope.tool._toolkit",
        "agentscope.tool._builtin._meta",
    ),
    _apply_loaded_compat,
)


def _install_httpx_proxy_pattern() -> None:
    # Both HTTPX client types construct environment mounts with this class.
    # SDK-owned clients must see the same rules as clients QwenPaw creates.
    try:
        from httpx import _client
        from .httpx_proxy import IPv6ProxyPattern
    except ImportError:
        return
    _client.URLPattern = IPv6ProxyPattern


_install_httpx_proxy_pattern()
