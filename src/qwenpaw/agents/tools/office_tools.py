# -*- coding: utf-8 -*-
"""Office document tools powered by OfficeCLI.

These tools wrap the ``officecli`` command-line utility to provide
structured Office document creation, modification, and inspection
capabilities for AI agents.

OfficeCLI supports Word (.docx), Excel (.xlsx), and PowerPoint (.pptx)
with high-fidelity rendering. Saved Word body tables can also be read
directly without the engine.

Tool list (21 tools):
    - office_create_document
    - office_add_element
    - office_set_properties
    - office_get_element
    - office_query_elements
    - office_remove_element
    - office_move_element
    - office_swap_elements
    - office_view_document
    - office_check_pagination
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
from ...officecli_runtime import officecli_environment, saved_office_copy
from ...runtime.tool_registry import tool_descriptor
from .file_io import _path_to_file_url, _resolve_file_path
from .office_content import check_content, validate_required_text
from .office_diagnostics import (
    normalize_cell_errors,
    normalize_issues,
    normalize_validation,
)
from .office_pagination import PaginationError, measure_pages
from .office_tables import read_word_tables

logger = logging.getLogger(__name__)

_OFFICECLI_TIMEOUT = 60  # seconds
_WORD = {".docx", ".docm"}
_EXCEL = {".xlsx", ".xlsm"}
_POWERPOINT = {".pptx", ".pptm"}
_OOXML = _WORD | _EXCEL | _POWERPOINT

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
    if len(cmd) >= 4 and Path(cmd[2]).suffix.lower() in _OOXML:
        # NO_AUTO_RESIDENT alone can still read a stale, open document.
        view = cmd[3] if cmd[1] == "view" else None
        if (
            cmd[1] in {"query", "validate"}
            or view in {"text", "outline", "issues", "forms"}
            or (
                view in {"html", "stats", "screenshot"}
                and Path(cmd[2]).suffix.lower() in _WORD
                and "native" not in cmd
            )
        ):
            return await asyncio.to_thread(_saved_office_read, cmd, timeout)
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


def _saved_office_read(
    cmd: list[str],
    timeout: float,
) -> subprocess.CompletedProcess[bytes]:
    with saved_office_copy(Path(cmd[2])) as snapshot:
        return _run_officecli_sync(
            [*cmd[:2], str(snapshot), *cmd[3:]],
            timeout,
            OFFICECLI_NO_AUTO_RESIDENT="1",
        )


def _run_officecli_sync(
    cmd: list[str],
    timeout: float,
    **overrides: str,
) -> subprocess.CompletedProcess[bytes]:
    return subprocess.run(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        timeout=timeout,
        creationflags=_SUBPROCESS_FLAGS,
        env=officecli_environment({**os.environ, **overrides}),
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


async def _run_officecli(
    *args: str,
    timeout: float = _OFFICECLI_TIMEOUT,
    read_only_batch: bool = False,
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
        if read_only_batch:
            proc = await asyncio.to_thread(_saved_office_read, cmd, timeout)
        else:
            proc = await _communicate_officecli(cmd, timeout)
    except OSError as exc:
        if isinstance(exc, FileNotFoundError) and exc.filename != cmd[2]:
            return {"ok": False, "error": "officecli binary not found"}
        return {"ok": False, "error": str(exc)}
    except subprocess.TimeoutExpired:
        return {"ok": False, "error": "officecli command timed out"}

    return _parse_officecli_response(proc)


def _parse_officecli_response(
    proc: subprocess.CompletedProcess[bytes],
) -> dict[str, Any]:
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

    if not isinstance(parsed, dict):
        return {
            "ok": False,
            "success": False,
            "exit_code": proc.returncode,
            "error": stderr_text.strip()
            or "officecli returned no JSON object",
            "raw": stdout_text[:500],
        }

    if proc.returncode or any(
        parsed.get(flag) is False for flag in ("success", "ok")
    ):
        # Schema failures carry paths and descriptions in data.errors even
        # on exit 1. Preserve that payload for the validation tool.
        detail = parsed.get("error")
        if isinstance(detail, dict):
            parsed["error_detail"] = detail
            if detail.get("code"):
                parsed["error_code"] = detail["code"]
            if detail.get("suggestion"):
                parsed["suggestion"] = detail["suggestion"]
            detail = detail.get("error") or detail.get("message")
        return {
            **parsed,
            "ok": False,
            "success": False,
            "exit_code": proc.returncode,
            "error": detail
            or parsed.get("message")
            or stderr_text.strip()
            or "OfficeCLI reported a failure.",
        }
    parsed.setdefault("ok", True)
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


def _query_text_by_path(result: dict) -> dict[str, str] | None:
    """Refuse ambiguous paths and partial queries before a batch edit."""
    data = result.get("data")
    if not _officecli_ok(result) or not isinstance(data, dict):
        return None
    rows = data.get("results")
    if not isinstance(rows, list) or any(
        result.get(key) or data.get(key)
        for key in ("truncated", "hasMore", "has_more", "omitted")
    ):
        return None
    count = data.get("matches", len(rows))
    if type(count) is not int or count != len(rows):
        return None
    texts = {}
    for row in rows:
        if not isinstance(row, dict) or row.get("truncated"):
            return None
        path = row.get("path")
        text = row.get("text")
        if (
            not isinstance(path, str)
            or not path.strip()
            or path in texts
            or not isinstance(text, str)
        ):
            return None
        texts[path] = text
    return texts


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
    table_start_row: int = 1,
    table_max_rows: int = 40,
    cell_range: str = "",
) -> ToolChunk:
    """Read saved Word, Excel or PowerPoint content without opening Office.

    Word text and outline include word_tables. Continue with mode="tables"
    at next_row. For a clipped cell use office_query_elements selector="tc".
    For page boundaries use office_check_pagination.

    Args:
        file_path: Document path.
        mode: "outline", "text", "tables" (Word), "html", "issues"
            (formula and layout risks), or "forms" (Word controls).
        table_start_row: First Word row across all tables, starting at 1.
        table_max_rows: Word preview size, 1 to 100 rows.
        cell_range: Excel text mode only, e.g. "Budget!B2:D5".
    """
    resolved = _resolve_workspace_path(file_path)
    suffix = Path(resolved).suffix.lower()
    valid_modes = {"text", "outline", "html", "issues", "forms", "tables"}
    if mode not in valid_modes:
        return _json_toolchunk(
            {
                "ok": False,
                "error": f"Invalid mode '{mode}'. Use one of: {valid_modes}",
            },
        )
    if cell_range and (mode != "text" or suffix not in _EXCEL):
        return _json_toolchunk(
            {
                "ok": False,
                "error": "Use cell_range with Excel text mode only.",
            },
        )
    if mode == "html":
        return await _office_view_html(resolved)
    if mode == "tables":
        tables = await asyncio.to_thread(
            read_word_tables,
            Path(resolved),
            start_row=table_start_row,
            max_rows=table_max_rows,
        )
        return _json_toolchunk({"file_path": resolved, **tables})

    args = ["view", resolved, mode]
    if cell_range:
        args.extend(["--range", cell_range])
    result = await _run_officecli(*args)
    if mode == "issues":
        result = {"file_path": resolved, **normalize_issues(result)}
    elif suffix in _WORD and mode in {"text", "outline"}:
        result = await _include_word_tables(
            result,
            resolved,
            table_start_row,
            table_max_rows,
        )
    return _json_toolchunk(result)


async def _include_word_tables(
    result: dict,
    resolved: str,
    start_row: int = 1,
    max_rows: int = 40,
) -> dict:
    if not _officecli_ok(result):
        return result
    tables = await asyncio.to_thread(
        read_word_tables,
        Path(resolved),
        start_row=start_row,
        max_rows=max_rows,
    )
    if not tables["ok"]:
        return {
            "file_path": resolved,
            "word_tables": tables,
            **result,
            "ok": False,
            "success": False,
            "error_code": tables["error_code"],
            "error": tables["error"],
            "hint": "Check table bounds or query individual cells with tc.",
        }
    if tables["table_count"]:
        return {"word_tables": tables, **result}
    return result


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
    except OSError as exc:
        if isinstance(exc, FileNotFoundError) and exc.filename != resolved:
            return _not_installed_error()
        return _json_toolchunk({"ok": False, "error": str(exc)})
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


async def _word_pagination(
    resolved: str,
    start_page: int = 1,
    max_pages: int = 6,
    markers: list[str] | None = None,
) -> dict[str, Any]:
    """Measure all pages before any HTML truncation for model output."""

    def failure(code: str, detail: str) -> dict[str, Any]:
        return {
            "ok": False,
            "error_code": code,
            "file_path": resolved,
            "error": detail,
            "pagination": "unverified",
            "hint": (
                "Do not start desktop apps. After correcting the cause, "
                "retry office_check_pagination on this file. For individual "
                "pages use office_view_screenshot with render='html'."
            ),
        }

    if Path(resolved).suffix.lower() not in {".docx", ".docm"}:
        return failure(
            "OFFICE_PAGINATION_FORMAT",
            "Page measurement supports DOCX and DOCM only.",
        )
    if (
        type(start_page) is not int
        or type(max_pages) is not int
        or start_page < 1
        or not 1 <= max_pages <= 12
    ):
        return failure(
            "OFFICE_PAGINATION_RANGE",
            "Use a positive start_page and max_pages between 1 and 12.",
        )
    if markers is not None and (
        not isinstance(markers, list)
        or len(markers) > 8
        or any(
            not isinstance(value, str) or not value.strip() or len(value) > 120
            for value in markers
        )
    ):
        return failure(
            "OFFICE_PAGINATION_MARKERS",
            "Use at most 8 non-empty text markers of up to 120 characters.",
        )
    try:
        proc = await _communicate_officecli(
            [_officecli_bin(), "view", resolved, "html"],
            _OFFICECLI_TIMEOUT,
        )
        if proc.returncode or not proc.stdout.strip():
            detail = (proc.stderr or b"").decode(errors="replace").strip()
            return failure(
                "OFFICE_HTML_FAILED",
                detail[:500]
                or f"OfficeCLI returned no HTML (exit {proc.returncode}).",
            )
        return await measure_pages(
            proc.stdout,
            start_page=start_page,
            max_pages=max_pages,
            markers=markers or [],
        )
    except (subprocess.TimeoutExpired, asyncio.TimeoutError):
        return failure(
            "OFFICE_PAGINATION_TIMEOUT",
            "Page measurement timed out.",
        )
    except OSError as exc:
        if exc.filename == resolved:
            return failure("OFFICE_DOCUMENT_UNREADABLE", str(exc))
        return failure("OFFICE_ENGINE_UNAVAILABLE", str(exc))
    except PaginationError as exc:
        return failure(exc.code, str(exc))


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="OfficeCheckPagination",
    ui_description="Check Word pagination, page breaks and split tables",
    ui_icon="📄",
)
async def office_check_pagination(
    file_path: str,
    start_page: int = 1,
    max_pages: int = 6,
    markers: list[str] | None = None,
) -> ToolChunk:
    """Check Word pagination in a headless HTML preview without desktop Office.

    Inspect page count, body starts/ends, table locations and possible blank
    pages or overflow. This does not certify native Word layout.

    Args:
        file_path (`str`): Saved DOCX or DOCM document.
        start_page (`int`): First page to describe, starting at 1.
        max_pages (`int`): Number of pages to describe, 1 to 12.
        markers (`list[str]`): Up to 8 short phrases or headings to locate
            across pages, ignoring whitespace, headers and footers.
    """
    result = await _word_pagination(
        _resolve_workspace_path(file_path),
        start_page,
        max_pages,
        markers,
    )
    return _json_toolchunk(result)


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

    For Word page boundaries first use office_check_pagination. Use native
    only for an explicit user request for native Office rendering.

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
    if render not in {"html", "native"} or page < 1:
        return _json_toolchunk(
            {"ok": False, "error": "Use html or native and a positive page."},
        )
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
    except OSError as exc:
        Path(tmp_path).unlink(missing_ok=True)
        if isinstance(exc, FileNotFoundError) and exc.filename != resolved:
            return _not_installed_error()
        return _json_toolchunk({"ok": False, "error": str(exc)})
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
async def office_validate_document(
    file_path: str,
    required_text: list[str] | None = None,
) -> ToolChunk:
    """Check saved Office structure, formula errors and layout risks.

    Inspect status and each check even when ok=true. Use
    office_check_pagination separately for Word page breaks.

    Args:
        file_path: Word, Excel or PowerPoint document.
        required_text: Up to 12 exact phrases (120 characters each).
            Also flag likely template markers in paragraphs, cells or shapes.
    """
    resolved = _resolve_workspace_path(file_path)
    path = Path(resolved)
    suffix = path.suffix.lower()
    problem = validate_required_text(required_text)
    if problem or (required_text and suffix not in _OOXML):
        return _json_toolchunk(
            {
                "ok": False,
                "file_path": resolved,
                "status": "unverified",
                "error_code": "OFFICE_CONTENT_INPUT",
                "error": problem or "Content checks require OOXML.",
            },
        )

    version = _saved_version(path)
    result = normalize_validation(await _run_officecli("validate", resolved))
    report = {
        "file_path": resolved,
        "status": result["diagnostics"]["status"],
        **result,
    }
    if result["ok"] and suffix in _OOXML:
        issues = normalize_issues(
            await _run_officecli("view", resolved, "issues"),
        )
        _add_review(report, "issues", issues["diagnostics"], issues)
        if suffix in _EXCEL:
            cells = normalize_cell_errors(
                await _run_officecli("query", resolved, "cell[type=Error]"),
            )
            _add_review(report, "cell_errors", cells["diagnostics"], cells)
        if required_text:
            selector = "paragraph" if suffix in _WORD else "shape,cell"
            if suffix in _EXCEL:
                selector = "cell"
            content = check_content(
                await _run_officecli("query", resolved, selector),
                required_text,
            )
            _add_review(report, "content", content, content)

    if version != _saved_version(path):
        report = {
            "file_path": resolved,
            "status": "unverified",
            "ok": False,
            "success": False,
            "error_code": "OFFICE_DOCUMENT_CHANGED",
            "error": "The file changed during validation.",
        }
    if not report["ok"] or report["status"] == "review":
        report["hint"] = (
            "Check the reported objects in this file. After corrections, "
            "rerun office_validate_document with the same arguments."
        )
    return _json_toolchunk(report)


def _saved_version(path: Path) -> tuple[int, int, int] | None:
    """Reject mixed observations if another writer replaces the document."""
    try:
        stat = path.stat()
    except OSError:
        return None
    return stat.st_ino, stat.st_size, stat.st_mtime_ns


def _add_review(report: dict, name: str, check: dict, source: dict) -> None:
    """Keep schema status independent of risks and incomplete inspections."""
    report[name] = check
    status = check["status"]
    if status == "unverified":
        report.update(ok=False, success=False, status=status)
        report.setdefault(
            "error_code",
            source.get("error_code") or "OFFICE_CHECK_INCOMPLETE",
        )
        report.setdefault("error", source.get("error") or f"Incomplete {name}")
    elif status == "review" and report["status"] != "unverified":
        report["status"] = status
    elif status == "advisory" and report["status"] == "passed":
        report["status"] = status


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
    result = await _run_officecli(*args)
    if len(args) == 3 and Path(resolved).suffix.lower() in _WORD:
        result = await _include_word_tables(result, resolved)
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
    distribution, font usage, and font-size distribution. Word page counts
    use headless HTML layout. For page details use office_check_pagination.

    Args:
        file_path (`str`):
            Document path (.docx/.xlsx/.pptx).
        page_count (`bool`):
            If True, measure DOCX/DOCM pages without starting Word.

    Returns:
        `ToolChunk`:
            JSON with document statistics.
    """
    resolved = _resolve_workspace_path(file_path)
    result = await _run_officecli("view", resolved, "stats")
    if (
        page_count
        and Path(resolved).suffix.lower() in {".docx", ".docm"}
        and _officecli_ok(result)
    ):
        # Even a nominally read-only --page-count can launch Word on Windows.
        report = await _word_pagination(resolved, max_pages=1)
        if not report["ok"]:
            return _json_toolchunk(report)
        data = result.get("data")
        stats = data if isinstance(data, dict) else result
        stats["pageCount"] = report["page_count"]
        stats["pageCountSource"] = report["renderer"]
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

    Do not use for pagination checks. For Word this may open the desktop
    app and modify the file. Use office_check_pagination to inspect it.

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
    preview_only: bool = False,
) -> ToolChunk:
    """Replace literal text within Office objects and verify saved paths.

    Args:
        file_path: Office document path.
        old_text: Exact nonempty text within one object.
        new_text: Replacement text.
        selector: OfficeCLI selector, normally "run" for Word.
        all_matches: False requires one occurrence in the whole query.
        preview_only: Report matching paths and counts without writing.
    """
    resolved = _resolve_workspace_path(file_path)

    def reject(code: str, error: str, **details: Any) -> ToolChunk:
        return _json_toolchunk(
            {
                "ok": False,
                "success": False,
                "file_path": resolved,
                "error_code": code,
                "error": error,
                "modified": False,
                **details,
            },
        )

    if not old_text or old_text == new_text:
        return reject(
            "OFFICE_REPLACE_INPUT",
            "old_text must be nonempty and different from new_text.",
        )
    version = _saved_version(Path(resolved))
    found = await _run_officecli(
        "query",
        resolved,
        selector,
        "--find",
        old_text,
    )
    if not _officecli_ok(found):
        return _json_toolchunk({"file_path": resolved, **found})
    texts = _query_text_by_path(found)
    if texts is None:
        return reject(
            "OFFICE_REPLACE_INCOMPLETE",
            "Incomplete or ambiguous query. Narrow the selector and retry.",
        )
    expected = {
        path: value.replace(old_text, new_text)
        for path, value in texts.items()
        if old_text in value
    }
    if not expected:
        return reject(
            "OFFICE_TEXT_NOT_FOUND",
            "No literal match. Check for text split across formatted runs.",
            matched_count=0,
            old_text=old_text,
        )
    occurrences = sum(texts[path].count(old_text) for path in expected)
    change = {
        "old_text": old_text,
        "new_text": new_text,
        "selector": selector,
        "matched_count": len(expected),
        "occurrences": occurrences,
        "replaced_count": 0,
        "paths": list(expected)[:50],
        "paths_omitted": max(0, len(expected) - 50),
    }
    if not all_matches and occurrences != 1:
        return reject(
            "OFFICE_REPLACE_AMBIGUOUS",
            f"Expected one occurrence, found {occurrences}. "
            "Narrow the selector or specify a longer phrase.",
            matched_count=len(expected),
            change=change,
        )
    if preview_only:
        return _json_toolchunk(
            {
                "ok": True,
                "file_path": resolved,
                "preview_only": True,
                "modified": False,
                "change": change,
            },
        )
    commands = [
        {"command": "set", "path": path, "props": {"text": value}}
        for path, value in expected.items()
    ]
    with tempfile.TemporaryDirectory(prefix="office-replace-") as directory:
        cmd_file = Path(directory) / "batch.json"
        cmd_file.write_text(json.dumps(commands, ensure_ascii=False), "utf-8")
        if _saved_version(Path(resolved)) != version:
            return reject(
                "OFFICE_DOCUMENT_CHANGED",
                "The document changed. Preview the updated matches first.",
            )
        result = await _run_officecli_mutation(
            resolved,
            "batch",
            resolved,
            "--input",
            str(cmd_file),
        )
    result.update(file_path=resolved, change=change)
    if not _officecli_ok(result):
        return _json_toolchunk(result)
    await _verify_replacement(result, resolved, selector, new_text, expected)
    return _json_toolchunk(result)


async def _verify_replacement(
    result: dict[str, Any],
    resolved: str,
    selector: str,
    new_text: str,
    expected: dict[str, str],
) -> None:
    """Record which requested replacements survived the save."""
    change = result["change"]
    # A pre-existing occurrence elsewhere cannot prove a target changed.
    saved_version = _saved_version(Path(resolved))
    find = ["--find", new_text] if new_text else []
    readback = await _run_officecli("query", resolved, selector, *find)
    saved = _query_text_by_path(readback)
    actual = saved or {}
    missing = [
        path for path, value in expected.items() if actual.get(path) != value
    ]
    method = "Compare full text at each original path after save"
    if (
        missing
        and Path(resolved).suffix.lower() in _WORD
        and any("/p[@paraId=" in path for path in actual)
    ):
        # First save can re-key p[1] as p[@paraId=...]. Ask the engine
        # to resolve each original address instead of guessing the ID.
        numeric = [p for p in missing if re.search(r"/p\[\d+\]", p)]
        if numeric:
            confirmed = await _check_word_addresses(
                resolved,
                numeric,
                expected,
            )
            missing = [p for p in missing if p not in confirmed]
            method += " and resolve numbered Word paragraphs with get"
    if saved_version != _saved_version(Path(resolved)):
        missing = list(expected)
    change["replaced_count"] = len(expected) - len(missing)
    result["verification"] = {
        "readable": saved is not None,
        "new_text_matches": len(actual) if new_text else None,
        "verified_count": change["replaced_count"],
        "unverified_paths": missing[:50],
        "method": method,
    }
    if missing:
        result.update(
            ok=False,
            success=False,
            error_code="OFFICE_REPLACE_UNVERIFIED",
            error=(
                "Saved text could not be confirmed at every original path. "
                "Inspect unverified_paths before making further edits."
            ),
        )
        if readback.get("error"):
            result["verification"]["error"] = readback["error"]


async def _check_word_addresses(
    resolved: str,
    paths: list[str],
    expected: dict[str, str],
) -> set[str]:
    """Resolve the original numbered addresses in one saved-file batch."""
    commands = [{"command": "get", "path": path} for path in paths]
    with tempfile.TemporaryDirectory(prefix="office-verify-") as directory:
        cmd_file = Path(directory) / "batch.json"
        cmd_file.write_text(json.dumps(commands, ensure_ascii=False), "utf-8")
        result = await _run_officecli(
            "batch",
            resolved,
            "--input",
            str(cmd_file),
            read_only_batch=True,
        )
    data = result.get("data")
    if not _officecli_ok(result) or not isinstance(data, dict):
        return set()
    rows = data.get("results")
    if not isinstance(rows, list) or len(rows) != len(paths):
        return set()
    confirmed = set()
    for index, row in enumerate(rows):
        if (
            not isinstance(row, dict)
            or row.get("index") != index
            or row.get("success") is not True
        ):
            continue
        texts = _query_text_by_path({"ok": True, "data": row.get("output")})
        path = paths[index]
        if texts and list(texts.values()) == [expected[path]]:
            confirmed.add(path)
    return confirmed
