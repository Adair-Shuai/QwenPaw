# -*- coding: utf-8 -*-
"""Office document tools powered by OfficeCLI.

These tools wrap the ``officecli`` command-line utility to provide
structured Office document creation, modification, and inspection
capabilities for AI agents.

OfficeCLI supports Word (.docx), Excel (.xlsx), and PowerPoint (.pptx)
with high-fidelity rendering. When ``officecli`` is not installed, all
tools return a friendly error message guiding the user to install it.

Tool list (20 tools):
    - office_create_document
    - office_add_element
    - office_set_properties
    - office_get_element
    - office_query_elements
    - office_remove_element
    - office_move_element
    - office_swap_elements
    - office_view_document
    - office_view_screenshot
    - office_get_text
    - office_get_stats
    - office_import_data
    - office_refresh_fields
    - office_validate_document
    - office_merge_template
    - office_batch_operations
    - office_raw_get
    - office_raw_set
    - office_replace_text
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any, Literal

from agentscope.message import DataBlock, TextBlock, URLSource
from agentscope.message import ToolResultState
from agentscope.tool import ToolChunk

from ...config.context import get_current_workspace_dir
from ...constant import WORKING_DIR
from ...officecli_runtime import officecli_environment
from ...runtime.tool_registry import tool_descriptor
from .file_io import _path_to_file_url, _resolve_file_path

logger = logging.getLogger(__name__)

_OFFICECLI_TIMEOUT = 60  # seconds

_RAW_ACTIONS = {
    "append",
    "prepend",
    "insertbefore",
    "insertafter",
    "replace",
    "remove",
    "setattr",
}
_RAW_XML_ROOT_RE = re.compile(r"^\s*<([A-Za-z_][\w:.-]*)(?:\s|/?>)")

# Hide the console window on Windows when spawning officecli subprocesses.
# On POSIX this is 0 (a no-op for subprocess.Popen).  Without this flag,
# every officecli call on Windows would flash a black cmd window.
_SUBPROCESS_FLAGS = (
    getattr(subprocess, "CREATE_NO_WINDOW", 0)
    if sys.platform == "win32"
    else 0
)


async def _communicate_officecli(
    cmd: list[str],
    timeout: float,
) -> subprocess.CompletedProcess[bytes]:
    """Run OfficeCLI on both Proactor and Windows Selector event loops."""
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            creationflags=_SUBPROCESS_FLAGS,
            env=officecli_environment(),
        )
    except NotImplementedError:
        # Uvicorn's Windows Selector loop cannot create async subprocesses.
        return await asyncio.to_thread(_run_officecli_sync, cmd, timeout)

    try:
        stdout, stderr = await asyncio.wait_for(
            proc.communicate(),
            timeout=timeout,
        )
    except asyncio.TimeoutError as exc:
        proc.kill()
        await proc.wait()
        raise subprocess.TimeoutExpired(cmd, timeout) from exc
    returncode = proc.returncode
    assert returncode is not None
    return subprocess.CompletedProcess(cmd, returncode, stdout, stderr)


def _run_officecli_sync(
    cmd: list[str],
    timeout: float,
) -> subprocess.CompletedProcess[bytes]:
    return subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        creationflags=_SUBPROCESS_FLAGS,
        env=officecli_environment(),
        check=False,
    )


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------


def _bundled_officecli_path() -> str | None:
    """Return the path to a bundled officecli binary, if available.

    In the Tauri desktop build, the officecli binary is shipped as a
    resource under ``binaries/officecli/``. The Rust backend launcher
    sets ``QWENPAW_DESKTOP_OFFICECLI_DIR`` to that directory.

    Returns the full path to the executable, or ``None`` if not found.
    """
    exe_name = "officecli.exe" if sys.platform == "win32" else "officecli"
    oc_dir = os.environ.get("QWENPAW_DESKTOP_OFFICECLI_DIR")
    if oc_dir:
        candidate = Path(oc_dir) / exe_name
        if candidate.is_file():
            return str(candidate)
    # Source checkouts launch the Python backend without the Tauri resource
    # environment. Use the same staged binary that the desktop build bundles.
    source_bundle = (
        Path(__file__).resolve().parents[4]
        / "console"
        / "src-tauri"
        / "binaries"
        / "officecli"
        / exe_name
    )
    if source_bundle.is_file():
        return str(source_bundle)
    return None


def _officecli_available() -> bool:
    """Check if the officecli binary is available.

    Checks both the bundled location (Tauri desktop) and the system PATH.
    """
    if _bundled_officecli_path() is not None:
        return True
    return shutil.which("officecli") is not None


def _officecli_bin() -> str:
    """Return the resolved officecli executable path.

    Priority:
    1. Bundled binary in the Tauri resource directory (desktop app)
    2. ``shutil.which("officecli")`` (system PATH — npm install, etc.)
    3. Bare ``"officecli"`` as a last resort (will likely fail)
    """
    bundled = _bundled_officecli_path()
    if bundled:
        return bundled
    resolved = shutil.which("officecli")
    return resolved or "officecli"


def _not_installed_error() -> ToolChunk:
    """Return a standard error ToolChunk when officecli is missing."""
    return ToolChunk(
        is_last=True,
        state=ToolResultState.ERROR,
        content=[
            TextBlock(
                type="text",
                text=json.dumps(
                    {
                        "ok": False,
                        "error": (
                            "officecli is not installed. "
                            "Install from: "
                            "https://github.com/iOfficeAI/OfficeCLI/releases"
                        ),
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
            ),
        ],
    )


# ---------------------------------------------------------------------------
# Props flattening helper
# ---------------------------------------------------------------------------


def _flatten_props(props: dict[str, Any] | None) -> dict[str, str]:
    """Flatten nested dict props into dotted-key strings for ``--prop``.

    officecli uses dotted attribute syntax (e.g. ``font.eastAsia``,
    ``font.size``) rather than nested objects.  This helper lets callers
    pass either form:

    * ``{"font.eastAsia": "宋体"}``  — already flat (passthrough)
    * ``{"font": {"eastAsia": "宋体"}}``  — nested dict (flattened)
    * ``{"size": "12pt"}``  — simple scalar (passthrough)

    Both produce ``--prop font.eastAsia=宋体 --prop size=12pt`` on the
    CLI command line.
    """
    if not props:
        return {}
    flat: dict[str, str] = {}
    for key, value in props.items():
        if isinstance(value, dict):
            for sub_key, sub_val in value.items():
                flat_key = f"{key}.{sub_key}"
                # Recurse one more level for deeply nested dicts
                if isinstance(sub_val, dict):
                    for deep_key, deep_val in sub_val.items():
                        flat[f"{flat_key}.{deep_key}"] = str(deep_val)
                else:
                    flat[flat_key] = str(sub_val)
        elif isinstance(value, bool):
            flat[key] = "true" if value else "false"
        elif value is None:
            continue
        else:
            flat[key] = str(value)
    return flat


def _props_to_args(props: dict[str, Any] | None) -> list[str]:
    """Convert a props dict into a list of ``--prop key=value`` arguments.

    Handles nested dicts via dotted-key flattening (see ``_flatten_props``)
    and boolean → ``"true"``/``"false"`` conversion.
    """
    flat = _flatten_props(props)
    args: list[str] = []
    for key, value in flat.items():
        args.extend(["--prop", f"{key}={value}"])
    return args


def _json_toolchunk(data: Any) -> ToolChunk:
    """Wrap a dict/list as a ToolChunk with pretty-printed JSON text."""
    ok = not (isinstance(data, dict) and data.get("ok") is False)
    return ToolChunk(
        is_last=True,
        state=ToolResultState.SUCCESS if ok else ToolResultState.ERROR,
        content=[
            TextBlock(
                type="text",
                text=json.dumps(data, ensure_ascii=False, indent=2),
            ),
        ],
    )


async def _run_officecli(  # pylint: disable=too-many-return-statements
    *args: str,
    timeout: float = _OFFICECLI_TIMEOUT,
) -> dict[str, Any]:
    """Run an officecli command and return parsed JSON output.

    Returns ``{"ok": False, "error": "..."}`` on any failure.
    """
    if not _officecli_available():
        return {
            "ok": False,
            "error": (
                "officecli is not installed. "
                "Install from: "
                "https://github.com/iOfficeAI/OfficeCLI/releases"
            ),
        }

    cmd = [_officecli_bin(), *args, "--json"]
    logger.debug("Running officecli: %s", " ".join(cmd))

    try:
        proc = await _communicate_officecli(cmd, timeout)
    except FileNotFoundError:
        return {"ok": False, "error": "officecli binary not found"}
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "officecli command timed out"}

    stdout_text = proc.stdout.decode(errors="replace") if proc.stdout else ""
    stderr_text = proc.stderr.decode(errors="replace") if proc.stderr else ""

    # OfficeCLI outputs structured JSON on stdout even on non-zero exit.
    # Try to parse stdout JSON first, regardless of return code.
    parsed: Any = None
    if stdout_text.strip():
        try:
            parsed = json.loads(stdout_text)
        except json.JSONDecodeError:
            pass

    if proc.returncode != 0:
        if isinstance(parsed, dict):
            # OfficeCLI error format: {"success": false, "error": {...}}
            # Normalise into our own shape
            err_obj = parsed.get("error", parsed.get("message", ""))
            if isinstance(err_obj, dict):
                err_str = err_obj.get("error", str(err_obj))
            else:
                err_str = str(err_obj)
            return {
                "ok": False,
                "success": False,
                "error": err_str
                or stderr_text.strip()
                or f"officecli exited with code {proc.returncode}",
            }
        return {
            "ok": False,
            "success": False,
            "error": stderr_text.strip()
            or f"officecli exited with code {proc.returncode}",
        }

    if parsed is None:
        return {
            "ok": False,
            "success": False,
            "error": "officecli returned no output",
            "raw": stdout_text[:500],
        }

    # Normalise: ensure "ok" key exists for success cases
    if isinstance(parsed, dict) and "ok" not in parsed:
        parsed["ok"] = parsed.get("success", True)
    if isinstance(parsed, dict) and parsed.get("ok") is False:
        parsed.setdefault("success", False)
    return parsed


# pylint: disable=too-many-return-statements
def _raw_set_input_error(action: str, xml: str) -> str | None:
    """Validate the wrapper-side contract before invoking OfficeCLI.

    OfficeCLI's raw-set command expects an XML fragment for structural
    actions.  Passing plain text to ``replace`` is accepted by some CLI
    versions but removes the target element, which is unsafe for documents.
    """
    if action not in _RAW_ACTIONS:
        return (
            f"Invalid raw-set action {action!r}; expected one of "
            f"{', '.join(sorted(_RAW_ACTIONS))}."
        )
    if action == "remove":
        if xml:
            return "raw-set action 'remove' must not receive xml."
        return None
    if action == "setattr":
        if not xml or "=" not in xml or xml.lstrip().startswith("<"):
            return "raw-set action 'setattr' requires attr=value, not XML."
        return None
    if not xml:
        return f"raw-set action '{action}' requires an XML fragment."
    if _RAW_XML_ROOT_RE.match(xml) is None:
        return (
            f"raw-set action '{action}' requires a complete XML fragment "
            "such as <w:t>text</w:t>; use office_set_properties with "
            "props={text: ...} for plain Word text."
        )
    return None


def _officecli_ok(result: Any) -> bool:
    """Return whether an OfficeCLI envelope represents success."""
    return bool(
        isinstance(result, dict)
        and result.get("ok", result.get("success", False))
        and result.get("success", True),
    )


def _officecli_results(result: Any) -> list[dict[str, Any]]:
    """Extract the common ``data.results`` list from OfficeCLI output."""
    if not isinstance(result, dict):
        return []
    data = result.get("data")
    if not isinstance(data, dict):
        return []
    results = data.get("results")
    if not isinstance(results, list):
        return []
    return [item for item in results if isinstance(item, dict)]


async def _flush_and_probe(
    file_path: str,
    result: dict[str, Any],
) -> dict[str, Any]:
    """Flush resident edits and prove the document can be read back.

    OfficeCLI documents that a resident may defer disk writes until
    ``save``/``close`` or idle autosave.  Every QwenPaw mutation therefore
    crosses an explicit save boundary, then performs a semantic read probe.
    """
    # Unit callers and legacy OfficeCLI-compatible adapters may return only
    # ``success/ok`` without the command envelope. There is no reliable file
    # mutation claim to verify in that shape, so preserve the legacy result.
    if not _officecli_ok(result) or "data" not in result:
        return result
    save_result = await _run_officecli("save", file_path)
    if not _officecli_ok(save_result):
        return {
            "ok": False,
            "success": False,
            "error": "OfficeCLI mutation succeeded in memory but save failed.",
            "mutation": result,
            "save": save_result,
        }
    # ``view text`` is a semantic read that works for docx/xlsx/pptx and is
    # less brittle than a root ``get`` when a legacy Office file contains
    # non-standard metadata parts.
    probe = await _run_officecli("view", file_path, "text", "--max-lines", "1")
    if not _officecli_ok(probe):
        return {
            "ok": False,
            "success": False,
            "error": "OfficeCLI mutation was saved but read-back failed.",
            "mutation": result,
            "save": save_result,
            "verification": probe,
        }
    enriched = dict(result)
    enriched["ok"] = True
    enriched["success"] = True
    enriched["saved"] = True
    enriched["verification"] = {
        "readable": True,
        "method": "officecli view text --max-lines 1 after save",
    }
    return enriched


async def _run_officecli_mutation(
    file_path: str,
    *args: str,
) -> dict[str, Any]:
    """Run a mutating command, flush resident state, and read it back."""
    result = await _run_officecli(*args)
    return await _flush_and_probe(file_path, result)


def _resolve_workspace_path(file_path: str) -> str:
    """Resolve a file path relative to the workspace."""
    return _resolve_file_path(file_path)


# ---------------------------------------------------------------------------
# Tool 1: office_create_document
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeCreate",
    ui_description="Create Office documents (Word/Excel/PowerPoint)",
    ui_icon="📄",
)
async def office_create_document(file_path: str) -> ToolChunk:
    """Create a blank Office document (.docx, .xlsx, or .pptx).

    The document type is determined by the file extension.

    Args:
        file_path (`str`):
            Path for the new document. Must end with .docx, .xlsx,
            or .pptx.

    Returns:
        `ToolChunk`:
            JSON with creation result.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli_mutation(resolved, "create", resolved)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 2: office_add_element
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeAddElement",
    ui_description="Add elements to Office documents",
    ui_icon="➕",
)
async def office_add_element(
    file_path: str,
    parent_path: str,
    element_type: str,
    props: dict[str, Any] | None = None,
) -> ToolChunk:
    """Add an element to an Office document.

    Many formatting properties can be set directly at add-time,
    eliminating the need for a separate ``office_set_properties``
    call.  For example, a paragraph can carry text, font, size,
    alignment, indentation, and spacing all in one ``add`` call.

    Nested dict props are automatically flattened to dotted keys:
    ``{"font": {"eastAsia": "宋体"}}`` becomes
    ``--prop font.eastAsia=宋体``.

    With OfficeCLI 1.0.157, text uses newline for a paragraph boundary and
    vertical tab for a soft line break. Existing Word content controls accept
    checked, items, dropDown.lastValue and date.fullDate through this tool.
    Editing .docm/.xlsm/.pptm preserves existing macros; it never runs them.

    Args:
        file_path (`str`):
            Document path.
        parent_path (`str`):
            Parent element path (e.g. "/" for root, "/body" for
            docx body, "/slide[1]" for slide 1).
        element_type (`str`):
            Element type. Common types:

            - **docx**: paragraph, run, table, row, cell, image,
              header, footer, section, bookmark, comment, footnote,
              field, hyperlink, style, toc, watermark, break,
              equation
            - **pptx**: slide, shape, picture, table, chart, text,
              connector, group
            - **xlsx**: sheet, row, cell, chart, image, table
        props (`dict[str, Any] | None`):
            Element properties.  Supports both flat dotted keys
            (``{"font.eastAsia": "宋体"}``) and nested dicts
            (``{"font": {"eastAsia": "宋体"}}``).

            Common docx paragraph props:

            - ``text``: paragraph text
            - ``style``: ``Heading1``, ``Heading2``, ``Normal``,
              ``Title``, etc.
            - ``size``: font size, e.g. ``"12pt"``, ``"14pt"``
            - ``bold``: ``True`` / ``False``
            - ``italic``: ``True`` / ``False``
            - ``font.eastAsia``: East Asian font, e.g. ``"宋体"``,
              ``"黑体"``, ``"楷体"``
            - ``font.ascii`` / ``font.latin``: Latin font, e.g.
              ``"Times New Roman"``
            - ``align``: ``left``, ``center``, ``right``, ``justify``
            - ``firstLineIndent``: first-line indent in twips (e.g.
              ``480`` for 2 chars at 12pt; **not** CSS units like
              ``"2em"``)
            - ``lineSpacing``: e.g. ``"1.5x"``, ``"1.15x"``
            - ``spaceBefore`` / ``spaceAfter``: e.g. ``"12pt"``
            - ``pageBreakBefore``: ``True`` / ``False``

    Returns:
        `ToolChunk`:
            JSON with the added element info.
    """
    resolved = _resolve_workspace_path(file_path)
    args = ["add", resolved, parent_path, "--type", element_type]
    args.extend(_props_to_args(props))
    result = await _run_officecli_mutation(resolved, *args)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 3: office_set_properties
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeSetProperties",
    ui_description="Set properties on Office document elements",
    ui_icon="✏️",
)
async def office_set_properties(
    file_path: str,
    path: str,
    props: dict[str, Any],
) -> ToolChunk:
    """Set properties on an element in an Office document.

    Nested dict props are automatically flattened to dotted keys:
    ``{"font": {"eastAsia": "宋体"}}`` becomes
    ``--prop font.eastAsia=宋体``.

    Args:
        file_path (`str`):
            Document path.
        path (`str`):
            Element path (e.g. "/body/p[1]/r[1]", "/slide[1]/shape[2]").
        props (`dict[str, Any]`):
            Properties to set.  Supports both flat dotted keys
            (``{"font.eastAsia": "宋体"}``) and nested dicts
            (``{"font": {"eastAsia": "宋体"}}``).

            Common docx properties:

            - ``text``: replace text content
            - ``size``: font size, e.g. ``"12pt"``, ``"14pt"``
            - ``bold`` / ``italic``: ``True`` / ``False``
            - ``font.eastAsia``: East Asian font, e.g. ``"宋体"``,
              ``"黑体"``, ``"楷体"``
            - ``font.ascii`` / ``font.latin``: Latin font
            - ``color``: hex color, e.g. ``"FF0000"``, ``"1F4E79"``
            - ``align``: ``left``, ``center``, ``right``, ``justify``
            - ``firstLineIndent``: twips (``480`` ≈ 2 chars at 12pt)
            - ``lineSpacing``: e.g. ``"1.5x"``, ``"1.15x"``
            - ``spaceBefore`` / ``spaceAfter``: e.g. ``"12pt"``
            - ``fill``: cell/shape background color
            - ``width`` / ``height``: e.g. ``"10cm"``, ``"2in"``

    Returns:
        `ToolChunk`:
            JSON with the update result.
    """
    resolved = _resolve_workspace_path(file_path)
    args = ["set", resolved, path]
    args.extend(_props_to_args(props))
    result = await _run_officecli_mutation(resolved, *args)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 4: office_get_element
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeGetElement",
    ui_description="Get element details from Office documents",
    ui_icon="🔍",
)
async def office_get_element(
    file_path: str,
    path: str,
    depth: int = 1,
) -> ToolChunk:
    """Get detailed information about an element in an Office document.

    Args:
        file_path (`str`):
            Document path.
        path (`str`):
            Element path (e.g. "/" for root, "/slide[1]").
        depth (`int`):
            Depth of children to include (default 1).

    Returns:
        `ToolChunk`:
            JSON with element details and children.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli(
        "get",
        resolved,
        path,
        "--depth",
        str(depth),
    )
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 5: office_query_elements
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeQueryElements",
    ui_description="Query elements in Office documents by selector",
    ui_icon="🔎",
)
async def office_query_elements(
    file_path: str,
    selector: str,
) -> ToolChunk:
    """Query elements in an Office document using a CSS-like selector.

    Args:
        file_path (`str`):
            Document path.
        selector (`str`):
            CSS-like selector (e.g. "slide", "shape[type=text]",
            "paragraph").

    Returns:
        `ToolChunk`:
            JSON with matching elements.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli("query", resolved, selector)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 6: office_remove_element
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeRemoveElement",
    ui_description="Remove elements from Office documents",
    ui_icon="🗑️",
)
async def office_remove_element(
    file_path: str,
    path: str,
) -> ToolChunk:
    """Remove an element from an Office document.

    Args:
        file_path (`str`):
            Document path.
        path (`str`):
            Element path to remove (e.g. "/slide[1]/shape[3]").

    Returns:
        `ToolChunk`:
            JSON with removal result.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli_mutation(resolved, "remove", resolved, path)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 7: office_view_document
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeViewDocument",
    ui_description="Read Office document content (text/html/outline/issues)",
    ui_icon="👁️",
)
async def office_view_document(
    file_path: str,
    mode: str = "outline",
) -> ToolChunk:
    """Read back saved Word, Excel, or PowerPoint content and structure.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        mode (`str`):
            View mode: "text" (saved text or cell values), "outline"
            (document structure), "html" (rendered HTML), "issues"
            (formatting/accessibility issues), or "forms" (Word content
            controls and their current values).
            Default: "outline".

    Returns:
        `ToolChunk`:
            JSON or text with the document view.
    """
    resolved = _resolve_workspace_path(file_path)
    valid_modes = {"text", "outline", "html", "issues", "forms"}
    if mode not in valid_modes:
        return _json_toolchunk(
            {
                "ok": False,
                "error": f"Invalid mode '{mode}'. Use one of: {valid_modes}",
            },
        )

    if mode == "html":
        return await _office_view_html(resolved)

    result = await _run_officecli("view", resolved, mode)
    return _json_toolchunk(result)


async def _office_view_html(resolved: str) -> ToolChunk:
    """Handle the ``html`` view mode with custom truncation."""
    # officecli view html (without --json) outputs raw HTML to stdout.
    # We bypass _run_officecli here because:
    # 1. We don't want --json (we want raw HTML, not JSON-wrapped)
    # 2. We need custom truncation (50 KB limit for context safety)
    if not _officecli_available():
        return _not_installed_error()
    try:
        proc = await _communicate_officecli(
            [_officecli_bin(), "view", resolved, "html"],
            _OFFICECLI_TIMEOUT,
        )
    except FileNotFoundError:
        return _not_installed_error()
    except subprocess.TimeoutExpired:
        return _json_toolchunk(
            {
                "ok": False,
                "error": "officecli view html timed out",
            },
        )
    if proc.returncode != 0:
        err = (
            proc.stderr.decode(errors="replace").strip() if proc.stderr else ""
        )
        return _json_toolchunk(
            {
                "ok": False,
                "error": f"view html failed: {err}",
            },
        )
    html_content = proc.stdout.decode(errors="replace") if proc.stdout else ""
    return _json_toolchunk(
        {
            "ok": True,
            "success": True,
            "mode": "html",
            "html": html_content[:50000],  # truncate to avoid huge context
            "truncated": len(html_content) > 50000,
        },
    )


# ---------------------------------------------------------------------------
# Tool 8: office_view_screenshot
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeScreenshot",
    ui_description="Screenshot Office document pages as PNG",
    ui_icon="📸",
    display_to_user=False,
)
async def office_view_screenshot(
    file_path: str,
    page: int = 1,
    render: Literal["html", "native"] = "html",
) -> ToolChunk:
    """Screenshot a Word, Excel, or PowerPoint page for visual layout checks.

    Use office_view_document and office_validate_document for routine
    content and structure verification.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        page (`int`):
            Page/slide number (1-based). Default: 1.
        render (`str`):
            "html" (default) renders without opening desktop Office.
            "native" requests exact Word or PowerPoint layout and requires
            the corresponding desktop app. Excel uses HTML rendering.

    Returns:
        `ToolChunk`:
            An image block with the PNG screenshot, or an error message.
    """
    if not _officecli_available():
        return _not_installed_error()

    resolved = _resolve_workspace_path(file_path)
    if render == "native" and Path(resolved).suffix.lower() not in {
        ".docx",
        ".docm",
        ".pptx",
        ".pptm",
    }:
        return _json_toolchunk(
            {
                "ok": False,
                "error": (
                    "Native rendering requires a Word or PowerPoint file."
                ),
            },
        )

    # Use a unique workspace file: concurrent agents can screenshot the same
    # page without overwriting each other's image before the model reads it.
    workspace_dir = get_current_workspace_dir() or WORKING_DIR
    tmp_fd, tmp_path = tempfile.mkstemp(
        prefix=f"office_screenshot_{page}_",
        suffix=".png",
        dir=workspace_dir,
    )
    os.close(tmp_fd)

    try:
        proc = await _communicate_officecli(
            [
                _officecli_bin(),
                "view",
                resolved,
                "screenshot",
                "--render",
                render,
                "--page",
                str(page),
                "-o",
                tmp_path,
            ],
            _OFFICECLI_TIMEOUT,
        )
    except FileNotFoundError:
        Path(tmp_path).unlink(missing_ok=True)
        return _not_installed_error()
    except subprocess.TimeoutExpired:
        Path(tmp_path).unlink(missing_ok=True)
        return _json_toolchunk(
            {
                "ok": False,
                "error": "officecli screenshot timed out",
            },
        )

    if (
        proc.returncode != 0
        or not Path(tmp_path).exists()
        or Path(tmp_path).stat().st_size == 0
    ):
        Path(tmp_path).unlink(missing_ok=True)
        err = (
            proc.stderr.decode(errors="replace").strip() if proc.stderr else ""
        )
        return _json_toolchunk(
            {
                "ok": False,
                "error": f"Screenshot failed: {err}",
            },
        )

    # Return as DataBlock so the model can see the image
    file_url = _path_to_file_url(tmp_path)
    return ToolChunk(
        is_last=True,
        state=ToolResultState.SUCCESS,
        content=[
            DataBlock(
                source=URLSource(url=file_url, media_type="image/png"),
                name=Path(resolved).name,
            ),
            TextBlock(
                type="text",
                text=json.dumps(
                    {
                        "ok": True,
                        "path": os.path.abspath(tmp_path),
                        "page": page,
                        "message": (
                            f"Screenshot of {Path(resolved).name} "
                            f"page {page}"
                        ),
                    },
                    ensure_ascii=False,
                    indent=2,
                ),
            ),
        ],
    )


# ---------------------------------------------------------------------------
# Tool 9: office_validate_document
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeValidate",
    ui_description="Validate Office document format and structure",
    ui_icon="✅",
)
async def office_validate_document(file_path: str) -> ToolChunk:
    """Validate the format and structure of Word, Excel, or PowerPoint files.

    Use this to check a saved document for structural errors without
    rendering pages or opening Office.

    Args:
        file_path (`str`):
            Document path to validate.

    Returns:
        `ToolChunk`:
            JSON with validation results (issues, warnings, etc.).
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli("validate", resolved)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 10: office_merge_template
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    tool_type="file",
    target_param="template_path",
    policy_name="OfficeMergeTemplate",
    ui_description="Merge data into Office document templates",
    ui_icon="🔄",
)
async def office_merge_template(
    template_path: str,
    output_path: str,
    data: dict[str, Any],
) -> ToolChunk:
    """Merge data into an Office document template.

    Args:
        template_path (`str`):
            Path to the template document (.docx/.xlsx/.pptx).
        output_path (`str`):
            Path for the output merged document.
        data (`dict[str, Any]`):
            Data to merge into the template (key-value pairs).

    Returns:
        `ToolChunk`:
            JSON with merge result.
    """
    resolved_template = _resolve_workspace_path(template_path)
    resolved_output = _resolve_workspace_path(output_path)

    # Write data to a temp JSON file for officecli --data
    workspace_dir = get_current_workspace_dir() or WORKING_DIR
    temp_fd, data_file = tempfile.mkstemp(
        prefix="office-merge_data-",
        suffix=".json",
        dir=workspace_dir,
    )
    os.close(temp_fd)
    try:
        with open(data_file, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False)
        result = await _run_officecli_mutation(
            resolved_output,
            "merge",
            resolved_template,
            resolved_output,
            "--data",
            data_file,
        )
    finally:
        Path(data_file).unlink(missing_ok=True)

    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 11: office_batch_operations
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeBatch",
    ui_description="Batch multiple operations on Office documents",
    ui_icon="📦",
)
async def office_batch_operations(
    file_path: str,
    commands: list[dict[str, Any]],
) -> ToolChunk:
    """Execute multiple operations on an Office document in sequence.

    Each command dict uses ``"command"`` (or ``"op"``) as the
    operation-type field.  For backward compatibility, ``"action"`` is
    also accepted and automatically normalised to ``"command"``.

    Supported operations: ``add``, ``set``, ``get``, ``query``,
    ``remove``, ``move``, ``swap``, ``view``, ``raw``, ``raw-set``,
    ``validate``.

    Nested dict props inside each command are automatically flattened
    to dotted keys (e.g. ``{"font": {"eastAsia": "宋体"}}`` →
    ``{"font.eastAsia": "宋体"}``).

    Preserve a dump's meta/dumpVersion entry when replaying historical dumps.
    Newline means a paragraph; vertical tab means a soft line break in Word
    and PowerPoint. Excel retains newline within a cell.

    Args:
        file_path (`str`):
            Document path.
        commands (`list[dict[str, Any]]`):
            List of operations.  Each dict has:

            - ``command`` (or ``op``): operation type, e.g.
              ``"add"``, ``"set"``, ``"remove"``
            - ``path``: target element path
            - ``parent``: parent path (for ``add``)
            - ``type``: element type (for ``add``)
            - ``props``: properties dict (supports nested dicts)
            - other fields: ``after``, ``before``, ``index``,
              ``from``, ``to``, ``selector``, etc.

    Returns:
        `ToolChunk`:
            JSON with results for each operation.
    """
    resolved = _resolve_workspace_path(file_path)

    # Normalise commands: map legacy "action" → "command",
    # and flatten nested props dicts.
    normalised: list[dict[str, Any]] = []
    for cmd in commands:
        cmd = dict(cmd)  # shallow copy — don't mutate caller's dict
        # Backward compat: "action" was the old field name; CLI expects
        # "command" (or "op").  Map it so existing callers keep working.
        if "action" in cmd and "command" not in cmd and "op" not in cmd:
            cmd["command"] = cmd.pop("action")
        # Also accept "op" → normalise to "command" for consistency.
        elif "op" in cmd and "command" not in cmd:
            cmd["command"] = cmd.pop("op")
        # Flatten nested props so dotted keys like font.eastAsia work.
        if "props" in cmd and isinstance(cmd["props"], dict):
            cmd["props"] = _flatten_props(cmd["props"])
        normalised.append(cmd)

    # Write commands to a temp JSON file
    workspace_dir = get_current_workspace_dir() or WORKING_DIR
    temp_fd, cmd_file = tempfile.mkstemp(
        prefix="office-batch_cmds-",
        suffix=".json",
        dir=workspace_dir,
    )
    os.close(temp_fd)
    try:
        with open(cmd_file, "w", encoding="utf-8") as f:
            json.dump(normalised, f, ensure_ascii=False)
        result = await _run_officecli_mutation(
            resolved,
            "batch",
            resolved,
            "--input",
            cmd_file,
        )
    finally:
        Path(cmd_file).unlink(missing_ok=True)

    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 12: office_move_element
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    enabled_by_default=False,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeMoveElement",
    ui_description="Move/reorder elements in Office documents",
    ui_icon="↕️",
)
async def office_move_element(
    file_path: str,
    path: str,
    to: str | None = None,
    index: int | None = None,
    after: str | None = None,
    before: str | None = None,
) -> ToolChunk:
    """Move an element to a new position or parent in an Office document.

    Args:
        file_path (`str`):
            Document path.
        path (`str`):
            DOM path of the element to move (e.g. "/slide[3]").
        to (`str | None`):
            Target parent path. If omitted, reorders within the current
            parent.
        index (`int | None`):
            Insert position (0-based). If omitted, appends to end.
        after (`str | None`):
            Move after the element at this path.
        before (`str | None`):
            Move before the element at this path.

    Returns:
        `ToolChunk`:
            JSON with the move result.
    """
    resolved = _resolve_workspace_path(file_path)
    args: list[str] = ["move", resolved, path]
    if to is not None:
        args.extend(["--to", to])
    if index is not None:
        args.extend(["--index", str(index)])
    if after is not None:
        args.extend(["--after", after])
    if before is not None:
        args.extend(["--before", before])
    result = await _run_officecli_mutation(resolved, *args)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 13: office_swap_elements
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    enabled_by_default=False,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeSwapElements",
    ui_description="Swap two elements in Office documents",
    ui_icon="🔄",
)
async def office_swap_elements(
    file_path: str,
    path1: str,
    path2: str,
) -> ToolChunk:
    """Swap two elements in an Office document.

    Useful for reordering slides, table rows, paragraphs, etc.

    Args:
        file_path (`str`):
            Document path.
        path1 (`str`):
            DOM path of the first element (e.g. "/slide[1]").
        path2 (`str`):
            DOM path of the second element (e.g. "/slide[3]").

    Returns:
        `ToolChunk`:
            JSON with the swap result.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli_mutation(
        resolved,
        "swap",
        resolved,
        path1,
        path2,
    )
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 14: office_get_text
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    enabled_by_default=False,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeGetText",
    ui_description="Extract plain text from Office documents",
    ui_icon="📝",
)
async def office_get_text(
    file_path: str,
    max_lines: int = 0,
    start: int = 0,
    end: int = 0,
) -> ToolChunk:
    """Extract plain text from an Office document.

    Each paragraph/row/slide is on a separate line, prefixed with its
    DOM path (e.g. ``[/body/p[1]] Hello world``). This is much more
    token-efficient than HTML for AI consumption.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        max_lines (`int`):
            Maximum number of lines/rows/slides to output. 0 = no limit.
        start (`int`):
            Start line/paragraph number (0 = from beginning).
        end (`int`):
            End line/paragraph number (0 = to end).

    Returns:
        `ToolChunk`:
            JSON with the extracted text.
    """
    resolved = _resolve_workspace_path(file_path)
    args: list[str] = ["view", resolved, "text"]
    if max_lines > 0:
        args.extend(["--max-lines", str(max_lines)])
    if start > 0:
        args.extend(["--start", str(start)])
    if end > 0:
        args.extend(["--end", str(end)])
    result = await _run_officecli_mutation(resolved, *args)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 15: office_get_stats
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    enabled_by_default=False,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeGetStats",
    ui_description="Get document statistics (word count, styles, fonts)",
    ui_icon="📊",
)
async def office_get_stats(
    file_path: str,
    page_count: bool = False,
) -> ToolChunk:
    """Get statistics about an Office document.

    Returns paragraph count, word count, character count, style
    distribution, font usage, and font-size distribution. For DOCX on
    Windows with Word installed, can also report total page count.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        page_count (`bool`):
            If True, also report total page count via Word repagination
            (DOCX only, requires Windows + Word; slow on long docs).

    Returns:
        `ToolChunk`:
            JSON with document statistics.
    """
    resolved = _resolve_workspace_path(file_path)
    args: list[str] = ["view", resolved, "stats"]
    if page_count:
        args.append("--page-count")
    result = await _run_officecli_mutation(resolved, *args)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 16: office_import_data
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    enabled_by_default=False,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeImportData",
    ui_description="Import CSV/TSV data into Excel sheets",
    ui_icon="📥",
)
async def office_import_data(
    file_path: str,
    sheet_path: str,
    source_file: str,
    data_format: str = "csv",
    has_header: bool = False,
    start_cell: str = "A1",
    delimiter: str | None = None,
    decimal: str | None = None,
) -> ToolChunk:
    """Import CSV/TSV data into an Excel sheet.

    Args:
        file_path (`str`):
            Target Excel file path (.xlsx).
        sheet_path (`str`):
            Sheet path (e.g. "/Sheet1").
        source_file (`str`):
            Source CSV/TSV file path to import.
        data_format (`str`):
            Data format: "csv" or "tsv". Default: "csv".
        has_header (`bool`):
            If True, treat the first row as headers and set AutoFilter
            and freeze pane.
        start_cell (`str`):
            Starting cell for the data. Default: "A1".
        delimiter (`str | None`):
            Explicit CSV separator, such as ';', '|', or 'tab'.
        decimal (`str | None`):
            Source decimal mark, '.' or ','. Never guess the source locale.

    Returns:
        `ToolChunk`:
            JSON with the import result.
    """
    resolved = _resolve_workspace_path(file_path)
    resolved_source = _resolve_workspace_path(source_file)
    if delimiter is not None and not (
        delimiter in {"tab", "\\t", "\t"}
        or (len(delimiter) == 1 and delimiter not in {'"', "\r", "\n"})
    ):
        return _json_toolchunk({"ok": False, "error": "Invalid CSV delimiter"})
    if decimal is not None and decimal not in {".", ","}:
        return _json_toolchunk({"ok": False, "error": "Invalid decimal mark"})
    args: list[str] = [
        "import",
        resolved,
        sheet_path,
        resolved_source,
        "--format",
        data_format,
        "--start-cell",
        start_cell,
    ]
    if has_header:
        args.append("--header")
    if delimiter is not None:
        args.extend(["--delimiter", delimiter])
    if decimal is not None:
        args.extend(["--decimal", decimal])
    result = await _run_officecli_mutation(resolved, *args)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 17: office_refresh_fields
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    enabled_by_default=False,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeRefreshFields",
    ui_description="Refresh TOC, page numbers, and cross-references",
    ui_icon="🔁",
)
async def office_refresh_fields(file_path: str) -> ToolChunk:
    """Refresh derived field values in an Office document.

    Recalculates TOC page numbers, PAGE/NUMPAGES fields, and
    cross-references. For DOCX this requires Word on Windows; on other
    platforms it works for XLSX/PPTX field caches.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).

    Returns:
        `ToolChunk`:
            JSON with the refresh result.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli_mutation(resolved, "refresh", resolved)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 18: office_raw_get
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    enabled_by_default=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeRawGet",
    ui_description="View raw XML of Office document parts",
    ui_icon="🔧",
)
async def office_raw_get(
    file_path: str,
    part: str = "/document",
) -> ToolChunk:
    """View the raw XML of a document part.

    This is the universal fallback for inspecting any OpenXML part
    that is not covered by the structured get/query commands.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        part (`str`):
            Part path (e.g. "/document", "/styles", "/header[1]",
            "/Sheet1", "/slide[1]"). Default: "/document".

    Returns:
        `ToolChunk`:
            JSON with the raw XML content.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli("raw", resolved, part)
    # Truncate large XML output to avoid context bloat.
    # The raw XML of a document part can be 100 KB+ for real documents.
    if isinstance(result, dict):
        for key in ("data", "message"):
            val = result.get(key)
            if isinstance(val, str) and len(val) > 50000:
                result[key] = val[:50000]
                result[f"{key}_truncated"] = True
                result[f"{key}_full_length"] = len(val)
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 19: office_raw_set
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    enabled_by_default=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeRawSet",
    ui_description="Modify raw XML in Office document parts",
    ui_icon="✒️",
)
async def office_raw_set(
    file_path: str,
    part: str,
    xpath: str,
    action: str,
    xml: str = "",
) -> ToolChunk:
    """Modify raw XML in a document part (universal fallback).

    This is the most powerful editing command — it can perform any
    OpenXML operation by directly manipulating the XML. Use it when
    the structured add/set/remove commands don't cover a specific need.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        part (`str`):
            Part path (e.g. "/document", "/styles", "/Sheet1",
            "/slide[1]").
        xpath (`str`):
            XPath to target element(s) within the part.
        action (`str`):
            Action to perform: "append", "prepend", "insertbefore",
            "insertafter", "replace", "remove", or "setattr".
        xml (`str`):
            XML fragment (for append/prepend/insert/replace) or
            ``attr=value`` (for setattr). Empty for "remove".

    Returns:
        `ToolChunk`:
            JSON with the modification result.
    """
    validation_error = _raw_set_input_error(action, xml)
    if validation_error:
        return _json_toolchunk(
            {
                "ok": False,
                "success": False,
                "error": validation_error,
                "input_contract": {
                    "replace": (
                        "xml must be a complete XML fragment; use "
                        "office_replace_text or office_set_properties "
                        "for plain text"
                    ),
                    "remove": "xml must be empty",
                    "setattr": "xml must be attr=value",
                },
            },
        )
    resolved = _resolve_workspace_path(file_path)
    args: list[str] = [
        "raw-set",
        resolved,
        part,
        "--xpath",
        xpath,
        "--action",
        action,
    ]
    if xml:
        args.extend(["--xml", xml])
    result = await _run_officecli_mutation(resolved, *args)
    if _officecli_ok(result):
        result.setdefault(
            "change",
            {
                "action": action,
                "xpath": xpath,
                "message": (
                    "OfficeCLI reported the raw XML operation as applied; "
                    "verify semantic text with "
                    "office_get_text or office_query_elements."
                ),
            },
        )
    return _json_toolchunk(result)


# ---------------------------------------------------------------------------
# Tool 20: office_replace_text
# ---------------------------------------------------------------------------


@tool_descriptor(
    requires_sandbox=("file_write",),
    async_execution=True,
    enabled_by_default=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeReplaceText",
    ui_description="Safely replace text in Word/Office documents",
    ui_icon="🔤",
)
async def office_replace_text(
    file_path: str,
    old_text: str,
    new_text: str,
    selector: str = "run",
    all_matches: bool = True,
) -> ToolChunk:
    """Safely replace visible text while preserving the target formatting.

    This is the preferred Word text-editing tool. It uses OfficeCLI's
    structured ``query --find`` followed by ``set ... --prop text=...``;
    it never treats plain text as an OpenXML fragment. The output includes
    matched paths, replacement count, save status, and a read-back probe.

    Args:
        file_path: Office document path.
        old_text: Exact text (or substring) to find.
        new_text: Replacement text.
        selector: OfficeCLI selector, normally ``run`` for Word text.
        all_matches: Replace every match; false requires exactly one match.
    """
    if not old_text:
        return _json_toolchunk(
            {
                "ok": False,
                "success": False,
                "error": "old_text must not be empty.",
            },
        )
    resolved = _resolve_workspace_path(file_path)
    found = await _run_officecli(
        "query",
        resolved,
        selector,
        "--find",
        old_text,
    )
    if not _officecli_ok(found):
        return _json_toolchunk(found)
    matches = _officecli_results(found)
    if not matches:
        return _json_toolchunk(
            {
                "ok": False,
                "success": False,
                "error": "No matching text found; document was not modified.",
                "matched_count": 0,
                "old_text": old_text,
            },
        )
    if not all_matches and len(matches) != 1:
        return _json_toolchunk(
            {
                "ok": False,
                "success": False,
                "error": (
                    f"Expected exactly one match, found {len(matches)}; "
                    "document was not modified."
                ),
                "matched_count": len(matches),
            },
        )
    commands = []
    for item in matches if all_matches else matches[:1]:
        path = item.get("path")
        current_text = item.get("text")
        if (
            not path
            or not isinstance(current_text, str)
            or old_text not in current_text
        ):
            continue
        commands.append(
            {
                "command": "set",
                "path": path,
                "props": {"text": current_text.replace(old_text, new_text)},
            },
        )
    if not commands:
        return _json_toolchunk(
            {
                "ok": False,
                "success": False,
                "error": (
                    "Matches were reported but none contained replaceable "
                    "text; document was not modified."
                ),
                "matched_count": len(matches),
            },
        )
    cmd_handle = tempfile.NamedTemporaryFile(
        mode="w",
        encoding="utf-8",
        suffix="_office_replace.json",
        delete=False,
    )
    cmd_file = cmd_handle.name
    with cmd_handle as handle:
        json.dump(commands, handle, ensure_ascii=False)
    try:
        result = await _run_officecli_mutation(
            resolved,
            "batch",
            resolved,
            "--input",
            cmd_file,
        )
    finally:
        Path(cmd_file).unlink(missing_ok=True)
    if _officecli_ok(result):
        readback = await _run_officecli(
            "query",
            resolved,
            selector,
            "--find",
            new_text,
        )
        readback_count = len(_officecli_results(readback))
        if not _officecli_ok(readback) or readback_count < len(commands):
            result = {
                "ok": False,
                "success": False,
                "error": (
                    "Text replacement command completed but semantic "
                    "read-back did not confirm every replacement."
                ),
                "mutation": result,
                "verification": readback,
            }
        else:
            result["verification"] = {
                "readable": True,
                "new_text_matches": readback_count,
                "expected_minimum": len(commands),
                "method": "officecli query --find after explicit save",
            }
    result["change"] = {
        "old_text": old_text,
        "new_text": new_text,
        "selector": selector,
        "matched_count": len(matches),
        "replaced_count": len(commands),
        "paths": [cmd["path"] for cmd in commands],
    }
    return _json_toolchunk(result)
