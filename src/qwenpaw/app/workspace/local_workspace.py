# -*- coding: utf-8 -*-
"""QwenPawLocalWorkspace — routes tool management to ToolRegistry.

Subclasses AgentScope's :class:`LocalWorkspace` so that
:meth:`list_tools` returns QwenPaw's own tools (managed by
:class:`ToolRegistry`) instead of AgentScope's built-in six.

All tool consumers call ``list_tools()`` — the only public interface:

- **No arguments**: returns default-enabled tools (``WorkspaceBase``
  protocol).
- **With filter kwargs**: returns tools filtered by per-request
  context (modes, skills, features, agent config gates).

``ToolRegistry`` is an internal implementation detail.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from agentscope.workspace import LocalWorkspace as AgentScopeLocalWorkspace

if TYPE_CHECKING:
    from ...runtime.tool_registry import ToolRegistry


def _is_builtin_self_authorizing_tool(name: str, descriptor: Any) -> bool:
    """Check the callable and descriptor identities of a migration tool."""
    from ...agents.tools import migration_compatibility

    expected = getattr(migration_compatibility, name, None)
    return bool(
        descriptor
        and descriptor.func is expected
        and getattr(expected, "_tool_descriptor", None) is descriptor
        and descriptor.metadata.get("self_authorizing_request_opt_in") is True,
    )


class QwenPawLocalWorkspace(AgentScopeLocalWorkspace):
    """LocalWorkspace whose ``list_tools`` delegates to ToolRegistry."""

    def __init__(self, tool_registry: ToolRegistry, **kwargs: Any) -> None:
        super().__init__(**kwargs)
        self._tool_registry = tool_registry
        self._governor: Any = None

    async def initialize(self) -> None:
        """Mark the tool adapter ready without managing workspace state.

        QwenPaw owns MCP and skill persistence. AgentScope 2.0.7 otherwise
        repartitions QwenPaw's ``skills`` directory during initialization.
        """
        self.is_alive = True

    def set_governor(self, governor: Any) -> None:
        """Inject the ResourceGovernor for policy-governed tool wrapping.

        Called by :class:`AgentBuilder` after the governor is created.
        Must be called before the first :meth:`list_tools` invocation
        for the governor to take effect on workspace tools.
        """
        self._governor = governor

    async def list_tools(  # type: ignore[override]
        self,
        *,
        agent_config: Any = None,
        agent_id: str | None = None,  # pylint: disable=unused-argument
        request_context: dict[str, Any] | None = None,
        active_modes: tuple[str, ...] | set[str] = (),
        active_skills: tuple[str, ...] | set[str] = (),
        enabled_features: tuple[str, ...] | set[str] = (),
    ) -> list[Any]:
        """Return QwenPaw tools, replacing AgentScope built-ins.

        Without arguments the call satisfies the ``WorkspaceBase``
        protocol and returns every default-enabled tool.  When
        *agent_config* (and optional filter sets) are supplied the
        result is narrowed by config gates and four-dimensional
        filtering. The mail monitor can also expose tools for its request.
        """
        from ...config.context import is_mail_wake
        from ...governance import PolicyGuardedTool

        if agent_config is not None:
            allowed, denied = self._resolve_config_gates(agent_config)
        else:
            allowed, denied = None, set()

        subagent_whitelist = (request_context or {}).get(
            "subagent_allowed_tools",
        )
        if isinstance(subagent_whitelist, list):
            # Empty means deny workspace tools, except the two explicitly
            # requested coordination tools added below.
            if not subagent_whitelist:
                if not (request_context or {}).get(
                    "agent_coordination_requested",
                ):
                    return []
                allowed = set()
            sa_set = set(subagent_whitelist)
            allowed = (allowed & sa_set) if allowed is not None else sa_set
            # Private migration tools also enforce an in-memory capability.
            self_authorizing = {
                name
                for name in sa_set
                if _is_builtin_self_authorizing_tool(
                    name,
                    self._tool_registry.get(name),
                )
            }
            denied -= self_authorizing

        allowed, denied = self._apply_coordination_tool_gates(
            allowed,
            denied,
            request_context,
        )
        features = set(enabled_features)
        features.discard("mail_triage")
        ctx = request_context or {}
        if ctx.get("source") == "mail_monitor" and is_mail_wake(
            ctx.get("session_id"),
        ):
            features.add("mail_triage")

        descs = self._tool_registry.filter(
            active_modes=set(active_modes),
            active_skills=set(active_skills),
            enabled_features=features,
            allowed=allowed,
            denied=denied,
            request_context=request_context,
        )

        tools = []
        for descriptor in descs:
            tool = PolicyGuardedTool(
                descriptor.func,
                name=descriptor.name,
                governor=self._governor,
                request_context=request_context,
            )
            if descriptor.description not in tool.description:
                tool.description = "\n\n".join(
                    filter(None, (descriptor.description, tool.description)),
                )
            tools.append(tool)
        return tools

    # -------------------------------------------------------------- internal

    @staticmethod
    def _apply_coordination_tool_gates(
        allowed: set[str] | None,
        denied: set[str],
        request_context: dict[str, Any] | None,
    ) -> tuple[set[str] | None, set[str]]:
        """Allow inter-Agent tools for this explicit coordination request."""
        if (request_context or {}).get(
            "agent_coordination_requested",
        ) is not True:
            return allowed, denied
        required = {"list_agents", "chat_with_agent"}
        next_allowed = (
            (set(allowed) | required) if allowed is not None else None
        )
        return next_allowed, set(denied) - required

    def _resolve_config_gates(
        self,
        agent_config: Any,
    ) -> tuple[set[str] | None, set[str]]:
        """Translate ``agent_config.tools.builtin_tools`` to (allowed, denied).

        Migrated verbatim from ``AgentBuilder._resolve_config_gates``.
        """
        cfg = (
            getattr(
                getattr(agent_config, "tools", None),
                "builtin_tools",
                None,
            )
            or {}
        )
        denied = {
            n for n, c in cfg.items() if getattr(c, "enabled", True) is False
        }
        explicit_enabled = {
            n for n, c in cfg.items() if getattr(c, "enabled", True)
        }

        defaults = self._tool_registry.default_enabled_names()
        plugin_opt_ins = explicit_enabled - defaults
        if plugin_opt_ins:
            return defaults | explicit_enabled, denied
        return None, denied


__all__ = ["QwenPawLocalWorkspace"]
