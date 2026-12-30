# -*- coding: utf-8 -*-
"""System prompt section for GenUI capability."""

GENUI_PROMPT_TEXT = """\
## GenUI (Generative UI)

Use Markdown for ordinary answers, read-only tables and checklists.
Present each result once. If this request includes an OpenUI component catalog,
prefer it for new interactive views. Reserve GenUI for domain results, saved
dashboards, export and updates to existing cards. Without that catalog, GenUI
can also create new interactive charts, forms and dashboards.

**Router (keep this short; details are on demand):**
1. Domain / simulation / visualization tools already attach a GenUI card.
   Do not rebuild those dashboards unless the user asks for a different layout.
2. Call `list_ui_components` for exact `kind` / `props`.
3. Call `get_genui_guide` before a non-trivial custom tree (6+ nodes).
4. Use `emit_ui_tree` with `{kind, props, children}`. To replace a card,
   pass the same `ui_id`.
   For small edits use `emit_ui_patch`.
5. Actions: only `send_message` (and `submit_form` for forms). No JavaScript.

Invalid `kind` values are rejected. When unsure, list components first.
"""


def get_prompt_text() -> str:
    return GENUI_PROMPT_TEXT


__all__ = ["get_prompt_text", "GENUI_PROMPT_TEXT"]
