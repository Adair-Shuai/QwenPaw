# -*- coding: utf-8 -*-
import mimetypes
import os
import re
import zipfile

from agentscope.message import (
    DataBlock,
    TextBlock,
    ToolResultState,
    URLSource,
)
from agentscope.tool import ToolChunk

from ...runtime.tool_registry import tool_descriptor
from ...utils.io_utils import run_sync_io
from ...utils.media_paths import windows_io_path
from ...utils.outbound_media import stage_outbound_file
from .file_io import _path_to_file_url, _resolve_file_path


def _error_chunk(message: str) -> ToolChunk:
    """Build a terminal error ``ToolChunk`` visible to the model/caller."""
    return ToolChunk(
        is_last=True,
        state=ToolResultState.ERROR,
        content=[TextBlock(text=message)],
    )


def _check_artifact(
    resolved_path: str,
    check_path: str,
    required_text: list[str] | None,
    forbidden_text: list[str] | None,
) -> ToolChunk | None:
    """Read the exact file checked by the sender, off the event loop."""
    office_ext = os.path.splitext(resolved_path)[1].lower()
    extracted_text = ""
    if office_ext in {".docx", ".xlsx", ".pptx"}:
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
        except (OSError, zipfile.BadZipFile, ValueError) as exc:
            return _error_chunk(
                f"Error: invalid Office artifact {resolved_path}: {exc}",
            )

    missing = [
        text for text in (required_text or []) if text not in extracted_text
    ]
    unexpected = [
        text for text in (forbidden_text or []) if text in extracted_text
    ]
    if missing or unexpected:
        return _error_chunk(
            "Error: artifact content assertions failed: "
            f"missing={missing}, forbidden_present={unexpected}",
        )
    return None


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
            Text strings that must be present before sending. For DOCX,
            visible Word text is extracted from ``word/*.xml``.
        forbidden_text (`list[str] | None`):
            Text strings that must not be present before sending.

    Returns:
        `ToolChunk`:
            The tool response containing the staged attachment or an error.
    """
    try:
        resolved_path = _resolve_file_path(file_path)
        check_path = windows_io_path(resolved_path)
        exists = os.path.exists(check_path)
        is_file = os.path.isfile(check_path) if exists else False
    except ValueError as exc:
        return _error_chunk(f"Error: {exc}")

    if not exists:
        return _error_chunk(
            f"Error: The file {resolved_path} does not exist.",
        )

    if not is_file:
        return _error_chunk(
            f"Error: The path {resolved_path} is not a file.",
        )

    if (
        required_text
        or forbidden_text
        or resolved_path.lower().endswith(
            (".docx", ".xlsx", ".pptx"),
        )
    ):
        error = await run_sync_io(
            _check_artifact,
            resolved_path,
            check_path,
            required_text,
            forbidden_text,
        )
        if error is not None:
            return error

    mime_type = (
        mimetypes.guess_type(resolved_path)[0] or f"application/octet-stream"
    )
    try:
        snapshot = await stage_outbound_file(check_path)
        file_url = _path_to_file_url(str(snapshot))

        from ...turn_files.lifecycle import record_delivered_file

        await record_delivered_file(file_path)

        return ToolChunk(
            is_last=True,
            state=ToolResultState.SUCCESS,
            content=[
                DataBlock(
                    source=URLSource(
                        url=file_url,
                        media_type=mime_type,
                    ),
                    name=os.path.basename(resolved_path),
                ),
                TextBlock(text=f"File prepared for delivery."),
            ],
        )

    except Exception as exc:
        return _error_chunk(f"Error: Send file failed due to \n{exc}")
