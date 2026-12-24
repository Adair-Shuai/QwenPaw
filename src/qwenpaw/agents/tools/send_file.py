# -*- coding: utf-8 -*-
# flake8: noqa: E501
# pylint: disable=line-too-long,too-many-return-statements
import os
import mimetypes
import re
import stat
import unicodedata
import zipfile
from pathlib import Path
from urllib.parse import unquote

from agentscope.tool import ToolChunk
from agentscope.message import ToolResultState
from agentscope.message import TextBlock, DataBlock, URLSource

from ...runtime.tool_registry import tool_descriptor
from ...turn_files.verification import active_delivery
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
            The tool response containing the file or an error message.
    """

    # Decode percent-encoded chars (model may pass URL-encoded paths from context)
    # then normalize Unicode (macOS NFD vs NFC).
    file_path = unquote(file_path)
    file_path = os.path.expanduser(unicodedata.normalize("NFC", file_path))

    try:
        if not file_path or "\x00" in file_path:
            raise ValueError("Invalid file path")
        file_path = _resolve_file_path(file_path)
        lock = get_path_lock(file_path)
    except (ValueError, OSError, RuntimeError) as exc:
        return _delivery_error(file_path, "FILE_PATH_INVALID", str(exc))

    # Verify and stage the same version. The lock serializes in-process
    # writers, while the second stat also detects external replacements.
    try:
        async with lock:
            try:
                before = await run_sync_io(os.stat, file_path)
            except FileNotFoundError:
                return _delivery_error(
                    file_path,
                    "FILE_NOT_FOUND",
                    f"The file {file_path} does not exist.",
                )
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

            snapshot = await stage_outbound_file(file_path)
            after = await run_sync_io(os.stat, file_path)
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

            await record_delivered_file(file_path)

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
                TextBlock(text="File sent successfully."),
            ],
        )
    except Exception as exc:
        return _delivery_error(
            file_path,
            _file_error_code(exc, "FILE_DELIVERY_FAILED"),
            f"Send file failed due to \n{exc}",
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
    extracted_text = ""
    if ext in {".docx", ".xlsx", ".pptx"}:
        try:
            with zipfile.ZipFile(file_path) as archive:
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
        if ext not in _TEXT_EXTENSIONS:
            return _delivery_error(
                file_path,
                "FILE_ASSERTIONS_UNAVAILABLE",
                f"Cannot check text in {ext or 'this file type'}.",
            )
        raw, truncated = _read_file_bytes_sync(file_path, MAX_FILE_READ_BYTES)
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
        extracted_text = decoded.text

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
