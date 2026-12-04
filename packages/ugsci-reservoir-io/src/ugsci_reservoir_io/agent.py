# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""JSON-schema tools for agent runtimes, independent of any particular LLM SDK.

All tool paths are resolved inside a caller-selected workspace. A caller can
register the returned schemas with MCP or native function calling and dispatch
validated arguments through AgentTools.call(). No code execution is exposed.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Annotated, Any, Literal

import numpy as np
import pandas as pd
from pydantic import Field, JsonValue, ValidationError

from .api import ReservoirIO, describe_data
from .errors import ReservoirIOError
from .models import (
    Contract,
    DataKind,
    DataMetadata,
    DeckDocument,
    Format,
    PropertyData,
    ReadOptions,
    ReservoirData,
    TableData,
    WriteOptions,
)
from .operations import ScaleProperty
from .text_edit import LineScope, TextEdit, patch_document


class EmptyRequest(Contract):
    pass


class InspectRequest(Contract):
    path: str


class ReadRequest(Contract):
    path: str
    format: Format
    kind: DataKind
    options: ReadOptions = Field(default_factory=ReadOptions)
    preview_rows: int = Field(default=10, ge=0, le=100)


class CheckDeckRequest(Contract):
    path: str
    format: Format
    max_issues: int = Field(default=100, ge=1, le=500)


class TablePayload(Contract):
    kind: Literal["table"]
    columns: list[str]
    rows: list[list[JsonValue]] = Field(max_length=10000)
    metadata: DataMetadata = Field(default_factory=DataMetadata)


class PropertyPayload(Contract):
    kind: Literal["property"]
    shape: tuple[int, int, int]
    values: list[float] = Field(max_length=100000)
    mask: list[bool] | None = None
    metadata: DataMetadata = Field(default_factory=DataMetadata)


class DocumentPayload(Contract):
    kind: Literal["document"]
    format: Literal[Format.ECLIPSE_DECK, Format.CMG_DECK]
    text: str = Field(max_length=2000000)
    encoding: str = "utf-8"


class WriteRequest(Contract):
    path: str
    format: Format
    data: Annotated[
        TablePayload | PropertyPayload | DocumentPayload,
        Field(discriminator="kind"),
    ]
    options: WriteOptions = Field(default_factory=WriteOptions)


class ConvertRequest(Contract):
    source: str
    destination: str
    source_format: Format
    target_format: Format
    kind: DataKind
    read_options: ReadOptions = Field(default_factory=ReadOptions)
    write_options: WriteOptions = Field(default_factory=WriteOptions)
    scale: ScaleProperty | None = None


class PatchRequest(Contract):
    source: str
    destination: str
    format: Literal[Format.ECLIPSE_DECK, Format.CMG_DECK]
    expected_sha256: str = Field(pattern=r"^[0-9a-f]{64}$")
    edits: list[TextEdit] = Field(min_length=1, max_length=1000)
    encoding: str = "utf-8-sig"
    allowed_lines: list[LineScope] | None = None
    dry_run: bool = True
    overwrite: bool = False


_TOOLS: dict[str, tuple[type[Contract], str]] = {
    "reservoir_capabilities": (
        EmptyRequest,
        (
            "List supported format/object operations and missing dependencies;"
            " availability is not runtime validation."
        ),
    ),
    "reservoir_inspect": (
        InspectRequest,
        (
            "Inspect a file and obtain its SHA-256 before editing; format"
            " candidates are not verified."
        ),
    ),
    "reservoir_read": (
        ReadRequest,
        (
            "Read explicitly selected data; return bounded previews and"
            " metadata, never a full grid."
        ),
    ),
    "reservoir_write": (
        WriteRequest,
        (
            "Write structured table/property/document data; property values"
            " use I-fastest order. Verify before publication."
        ),
    ),
    "reservoir_convert": (
        ConvertRequest,
        (
            "Convert one supported object, optionally scaling a zero-based"
            " half-open property selection. This does not translate entire"
            " simulation cases."
        ),
    ),
    "reservoir_patch": (
        PatchRequest,
        (
            "Preview/apply literal text edits with expected hash and optional "
            "1-based inclusive original line scopes. Does not run a simulator."
        ),
    ),
    "reservoir_validate": (
        ReadRequest,
        (
            "Perform scoped deterministic structural checks. "
            "Native simulator validation is not performed."
        ),
    ),
    "reservoir_check_deck": (
        CheckDeckRequest,
        (
            "Run the host-configured advisory static checker. Returns"
            " source/rule hashes, layer status and bounded diagnostics. ok"
            " means execution succeeded; inspect error_count and"
            " execution_status. Does not run a simulator or modify files."
        ),
    ),
}


class AgentTools:
    (
        "Workspace-scoped dispatcher returning a stable success/error "
        "envelope."
    )

    def __init__(
        self,
        workspace: str | Path,
        io: ReservoirIO | None = None,
    ) -> None:
        self.workspace = Path(workspace).resolve(strict=True)
        if not self.workspace.is_dir():
            raise ValueError("Workspace must be a directory.")
        self.io = io or ReservoirIO()

    @staticmethod
    def schemas() -> list[dict[str, Any]]:
        """Return ordinary function-call schemas reusable by MCP wrappers."""
        return [
            {
                "name": name,
                "description": description,
                "inputSchema": schema.model_json_schema(),
            }
            for name, (schema, description) in _TOOLS.items()
        ]

    def path(self, value: str) -> Path:
        (
            "Resolve relative/absolute paths and reject escapes, including "
            "symlinks."
        )
        path = (self.workspace / value).resolve()
        if not path.is_relative_to(self.workspace):
            raise ReservoirIOError(
                "path_outside_workspace",
                "Tool paths must stay inside the configured workspace.",
            )
        return path

    def call(self, name: str, arguments: dict[str, Any]) -> dict[str, Any]:
        (
            "Execute one validated tool call; errors never use a successful "
            "envelope."
        )
        try:
            if name not in _TOOLS:
                raise ReservoirIOError(
                    "unknown_tool",
                    "Unknown reservoir tool.",
                    name=name,
                )
            request = _TOOLS[name][0].model_validate(arguments)
            result = self._dispatch(name, request)
            return {"schema_version": 1, "ok": True, "result": result}
        except ReservoirIOError as exc:
            return {"schema_version": 1, "ok": False, "error": exc.as_dict()}
        except ValidationError as exc:
            return {
                "schema_version": 1,
                "ok": False,
                "error": {"code": "invalid_arguments", "message": str(exc)},
            }
        except (OSError, ValueError, TypeError, KeyError, RuntimeError) as exc:
            return {
                "schema_version": 1,
                "ok": False,
                "error": {
                    "code": "operation_failed",
                    "message": f"{type(exc).__name__}: {exc}",
                },
            }

    def _read_path(self, value: str, format: Format, kind: DataKind) -> Path:
        (
            "Check declared companion files and literal includes before "
            "backend loading."
        )
        path = self.path(value)
        adapter = self.io.registry.resolve(format, kind, "read")
        adapter.source_paths(path, format, kind, workspace=self.workspace)
        return path

    # Each supported command returns its own result type.
    # pylint: disable-next=too-many-return-statements
    def _dispatch(self, name: str, request: Contract) -> Any:
        if isinstance(request, EmptyRequest):
            return self.io.registry.capabilities()
        if isinstance(request, InspectRequest):
            return self.io.inspect(self.path(request.path))
        if isinstance(request, CheckDeckRequest):
            report = self.io.check_deck(
                self.path(request.path),
                format=request.format,
                workspace=self.workspace,
            )
            preview = report.model_dump(mode="json", exclude={"raw", "issues"})
            preview["issues"] = [
                issue.model_dump(mode="json")
                for issue in report.issues[: request.max_issues]
            ]
            preview["total_issues"] = len(report.issues)
            preview["truncated"] = len(report.issues) > request.max_issues
            return preview
        if isinstance(request, ReadRequest):
            source = self._read_path(
                request.path,
                request.format,
                request.kind,
            )
            if name == "reservoir_validate":
                return self.io.validate(
                    source,
                    format=request.format,
                    kind=request.kind,
                    options=request.options,
                ).model_dump(mode="json")
            data = self.io.read(
                source,
                format=request.format,
                kind=request.kind,
                options=request.options,
            )
            return describe_data(data, preview_rows=request.preview_rows)
        if isinstance(request, ConvertRequest):
            result = self.io.convert(
                self._read_path(
                    request.source,
                    request.source_format,
                    request.kind,
                ),
                self.path(request.destination),
                source_format=request.source_format,
                target_format=request.target_format,
                kind=request.kind,
                read_options=request.read_options,
                write_options=request.write_options,
                scale=request.scale,
            )
            return result.model_dump(mode="json")
        if isinstance(request, PatchRequest):
            kwargs = request.model_dump(
                exclude={"source", "destination", "edits", "allowed_lines"},
            )
            patch_result = patch_document(
                self.path(request.source),
                self.path(request.destination),
                edits=request.edits,
                allowed_lines=request.allowed_lines,
                **kwargs,
            )
            return patch_result.model_dump(mode="json")
        if isinstance(request, WriteRequest):
            return self.io.write(
                _payload_data(request.data),
                self.path(request.path),
                format=request.format,
                options=request.options,
            ).model_dump(mode="json")
        raise ReservoirIOError("unknown_tool", "No handler for request.")


def _payload_data(
    payload: TablePayload | PropertyPayload | DocumentPayload,
) -> ReservoirData:
    if isinstance(payload, TablePayload):
        if any(len(row) != len(payload.columns) for row in payload.rows):
            raise ReservoirIOError(
                "invalid_table",
                "Every row must match the column count.",
            )
        return TableData(
            pd.DataFrame(payload.rows, columns=payload.columns),
            payload.metadata,
        )
    if isinstance(payload, PropertyPayload):
        if any(n <= 0 for n in payload.shape) or math.prod(
            payload.shape,
        ) != len(payload.values):
            raise ReservoirIOError(
                "shape_mismatch",
                "Property shape does not match value count.",
            )
        if payload.mask is not None and len(payload.mask) != len(
            payload.values,
        ):
            raise ReservoirIOError(
                "shape_mismatch",
                "Mask length does not match value count.",
            )
        values = np.array(payload.values).reshape(payload.shape, order="F")
        mask = (
            np.array(payload.mask).reshape(payload.shape, order="F")
            if payload.mask is not None
            else False
        )
        return PropertyData(np.ma.array(values, mask=mask), payload.metadata)
    return DeckDocument(
        payload.text.encode(payload.encoding),
        Format(payload.format),
        payload.encoding,
    )
