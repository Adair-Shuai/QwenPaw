# -*- coding: utf-8 -*-
"""Backend-neutral contracts for advisory diagnostics on simulation documents.
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal, Protocol

from pydantic import Field, JsonValue

from ..models import Contract, Format


class CheckFile(Contract):
    """A source or checker asset; null SHA-256 records a missing file."""

    path: str
    sha256: str | None


class StaticDiagnostic(Contract):
    severity: Literal["error", "warning", "info"]
    code: str
    message: str
    file: str | None = None
    line: int | None = Field(default=None, ge=1)


class StaticCheckReport(Contract):
    """Execution success is distinct from reported errors and simulator
    validity.

    ``completed`` means the selected backend reported its layers operational.
    It does not mean exhaustive grammar coverage or acceptance by a simulator.
    The Python API preserves the backend JSON in ``raw``; agent previews omit
    it.
    """

    schema_version: Literal[1] = 1
    backend: str
    format: Format
    purpose: Literal["advisory"] = "advisory"
    execution_status: Literal["completed", "degraded"]
    error_count: int = Field(ge=0)
    warning_count: int = Field(ge=0)
    info_count: int = Field(ge=0)
    issues: list[StaticDiagnostic]
    layers: dict[str, str]
    options: dict[str, JsonValue]
    source_files: list[CheckFile]
    tool_files: list[CheckFile]
    limitations: list[str]
    raw: dict[str, JsonValue]
    native_simulator_check: Literal["not_run"] = "not_run"


class StaticChecker(Protocol):
    (
        "A host-configured backend; executable paths never come from agent "
        "input."
    )

    @property
    def id(self) -> str:
        ...

    @property
    def formats(self) -> tuple[Format, ...]:
        ...

    def check(
        self,
        path: Path,
        *,
        workspace: Path | None = None,
    ) -> StaticCheckReport:
        ...
