# -*- coding: utf-8 -*-
import mimetypes
import os
import re
import stat
import zipfile
from pathlib import Path

from agentscope.message import (
    DataBlock,
    TextBlock,
    ToolResultState,
    URLSource,
)
from agentscope.tool import ToolChunk

from ...runtime.tool_registry import tool_descriptor
from ...turn_files.verification import active_delivery
from ...utils.media_paths import windows_io_path
from ...utils.outbound_media import stage_outbound_file
from ...utils.io_utils import get_path_lock, run_sync_io
from ..utils.file_handling import decode_text_bytes
from .utils import MAX_FILE_READ_BYTES, _read_file_bytes_sync
from .file_io import (
    _file_error_code,
    _file_receipt,
    _resolve_file_path,
    _path_to_file_url,
)

_SEND = "send_file_to_user"
_TEXT_EXTENSIONS = {
    ".txt",
    ".md",
    ".csv",
    ".tsv",
    ".tab",
    ".json",
    ".jsonl",
    ".xml",
    ".html",
    ".yaml",
    ".yml",
    ".log",
}


def _delivery_error(file_path: str, code: str, text: str) -> ToolChunk:
    return ToolChunk(
        is_last=True,
        state=ToolResultState.ERROR,
        metadata=_file_receipt(_SEND, file_path, code),
        content=[TextBlock(text=f"Error: {text}")],
    )


@tool_descriptor(
    requires_sandbox=("file_read",),
    async_execution=True,
    tool_type="file",
    target_param="file_path",
    policy_name="SendFileToUser",
    default_policy="allow",
    policy_reason="File send to user (global)",
    ui_description="Send files to user",
    ui_icon="📤",
)
async def send_file_to_user(
    file_path: str,
    required_text: list[str] | None = None,
    forbidden_text: list[str] | None = None,
) -> ToolChunk:
    """Send a file to the user after optional artifact assertions.

    Args:
        file_path (`str`):
            Path to the file to send.
        required_text (`list[str] | None`):
            Strings required in text files (including CSV/TSV) or in
            XML text from DOCX, XLSX and PPTX before sending.
        forbidden_text (`list[str] | None`):
            Text strings that must not be present before sending.

    Returns:
        `ToolChunk`:
            The tool response containing the staged attachment or an error.
    """

    original_path = file_path
    try:
        if not file_path or "\x00" in file_path:
            raise ValueError("Invalid file path")
        file_path = _resolve_file_path(file_path)
        check_path = windows_io_path(file_path)
        lock = get_path_lock(file_path)
    except (ValueError, OSError, RuntimeError) as exc:
        return _delivery_error(file_path, "FILE_PATH_INVALID", str(exc))

    # Verify and stage the same version. The lock serializes in-process
    # writers, while the second stat also detects external replacements.
    try:
        async with lock:
            before = await run_sync_io(os.stat, check_path)
            if not stat.S_ISREG(before.st_mode):
                return _delivery_error(
                    file_path,
                    "FILE_NOT_REGULAR",
                    f"The path {file_path} is not a file.",
                )

            failure = await run_sync_io(
                _check_assertions,
                file_path,
                required_text,
                forbidden_text,
            )
            if failure is not None:
                return failure

            snapshot = await stage_outbound_file(check_path)
            after = await run_sync_io(os.stat, check_path)
            if (
                not os.path.samestat(before, after)
                or before.st_mtime_ns != after.st_mtime_ns
                or before.st_size != after.st_size
            ):
                return _delivery_error(
                    file_path,
                    "FILE_CHANGED_DURING_DELIVERY",
                    "The source changed while preparing the attachment. "
                    "Review the current file before sending.",
                )
            file_url = _path_to_file_url(str(snapshot))
            mime_type, _ = mimetypes.guess_type(file_path)

            from ...turn_files.lifecycle import record_delivered_file

            await record_delivered_file(original_path)

        return ToolChunk(
            is_last=True,
            state=ToolResultState.SUCCESS,
            metadata=_file_receipt(_SEND, file_path, info=after),
            content=[
                DataBlock(
                    source=URLSource(
                        url=file_url,
                        media_type=mime_type or "application/octet-stream",
                    ),
                    name=os.path.basename(file_path),
                ),
                TextBlock(text="File prepared for delivery."),
            ],
        )
    except Exception as exc:
        message = f"Send file failed due to \n{exc}"
        if isinstance(exc, FileNotFoundError) and exc.filename == check_path:
            message = f"The file {file_path} does not exist."
        return _delivery_error(
            file_path,
            _file_error_code(exc, "FILE_DELIVERY_FAILED"),
            message,
        )


def _check_assertions(
    file_path: str,
    required_text: list[str] | None,
    forbidden_text: list[str] | None,
) -> ToolChunk | None:
    """Read and validate artifacts off the event loop before staging."""
    ext = os.path.splitext(file_path)[1].lower()
    evidence = active_delivery.get()
    if evidence is not None and not evidence.check_before_send(
        Path(file_path),
    ):
        return _delivery_error(
            file_path,
            "FILE_DATA_MISMATCH",
            "Could not verify the requested table data or record count. "
            "Check the file contents before sending.",
        )
    check_path = windows_io_path(file_path)
    extracted_text = ""
    if ext in {".docx", ".xlsx", ".pptx"}:
        try:
            with zipfile.ZipFile(check_path) as archive:
                bad_member = archive.testzip()
                if bad_member is not None:
                    raise ValueError(f"corrupt ZIP member: {bad_member}")
                if "[Content_Types].xml" not in archive.namelist():
                    raise ValueError("missing [Content_Types].xml")
                xml_parts = [
                    name
                    for name in archive.namelist()
                    if name.endswith(".xml")
                    and (
                        name.startswith("word/")
                        or name.startswith("xl/")
                        or name.startswith("ppt/")
                    )
                ]
                extracted_text = "\n".join(
                    re.sub(
                        r"<[^>]+>",
                        "",
                        archive.read(name).decode("utf-8", "ignore"),
                    )
                    for name in xml_parts
                )
        except (OSError, zipfile.BadZipFile, ValueError, RuntimeError) as exc:
            return _delivery_error(
                file_path,
                "OFFICE_ARTIFACT_INVALID",
                f"invalid Office artifact {file_path}: {exc}",
            )

    elif required_text or forbidden_text:
        text_or_error = _read_assertion_text(file_path, check_path, ext)
        if isinstance(text_or_error, ToolChunk):
            return text_or_error
        extracted_text = text_or_error

    missing = [
        text for text in (required_text or []) if text not in extracted_text
    ]
    unexpected = [
        text for text in (forbidden_text or []) if text in extracted_text
    ]
    if missing or unexpected:
        return _delivery_error(
            file_path,
            "FILE_CONTENT_ASSERTION_FAILED",
            "artifact content assertions failed: "
            f"missing={missing}, forbidden_present={unexpected}",
        )
    return None


def _read_assertion_text(
    file_path: str,
    check_path: str,
    ext: str,
) -> str | ToolChunk:
    """Return complete text or an actionable assertion error."""
    if ext not in _TEXT_EXTENSIONS:
        return _delivery_error(
            file_path,
            "FILE_ASSERTIONS_UNAVAILABLE",
            f"Cannot check text in {ext or 'this file type'}.",
        )
    raw, truncated = _read_file_bytes_sync(check_path, MAX_FILE_READ_BYTES)
    if truncated:
        return _delivery_error(
            file_path,
            "FILE_ASSERTIONS_UNAVAILABLE",
            "Cannot verify text beyond the file read limit.",
        )
    decoded = decode_text_bytes(raw, file_name=file_path)
    if decoded.lossy or "\x00" in decoded.text:
        return _delivery_error(
            file_path,
            "FILE_ASSERTIONS_UNAVAILABLE",
            "Cannot reliably decode this file as text.",
        )
    return decoded.text
