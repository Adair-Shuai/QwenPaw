# -*- coding: utf-8 -*-
"""Adapt a separately installed deckcheck CLI without importing its modules.

The host selects a trusted directory. Only the JSON CLI is coupled to this
adapter; generic module names such as ``schema`` cannot pollute the host
process.
No simulator executable or license manager is called.
"""

from __future__ import annotations

import json
import math
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationError

from ..errors import ReservoirIOError
from ..models import Contract, Format
from ..storage import sha256_file
from ._dependencies import assert_unchanged, source_manifest
from .base import CheckFile, StaticCheckReport, StaticDiagnostic

_ASSETS = (
    "deckcheck.py",
    "keyword-sections.csv",
    "schema.py",
    "keyword-schema.json",
    "constraints.py",
    "constraints.json",
)


class DeckCheckOptions(Contract):
    (
        "Trusted host policy; 100/300 identify simulator families, not "
        "release years."
    )

    simulator: Literal["100", "300", "both"] = "both"
    include_base: Literal["file", "deck"] = "deck"
    strict_version: bool = False
    expand_includes: bool = True
    with_schema: bool = True
    with_rules: bool = True


class _NativeIssue(BaseModel):
    model_config = ConfigDict(strict=True, extra="allow")
    level: Literal["ERROR", "WARN", "INFO"]
    code: str
    message: str
    file: str
    line: int = Field(ge=0)


class _NativeReport(BaseModel):
    model_config = ConfigDict(strict=True, extra="allow")
    deck: str
    version: str
    errors: list[_NativeIssue]
    warnings: list[_NativeIssue]
    # The earlier CLI did not emit INFO entries. Preserve layer states anyway.
    notes: list[_NativeIssue] = Field(default_factory=list)
    sections: dict[str, int]
    keywords: dict[str, int]
    includes: list[str]
    layers: dict[str, str]


class DeckCheckBackend:
    """Run an external, trusted deckcheck installation with bounded execution.

    Configuration is supplied by the application, never through an agent tool.
    Missing optional rule files produce a degraded report, not a successful
    full
    check. Missing code/table, timeout and malformed output are operation
    errors.
    """

    id = "deckcheck"
    formats = (Format.ECLIPSE_DECK,)

    def __init__(
        self,
        tool_directory: str | Path,
        *,
        options: DeckCheckOptions | None = None,
        python_executable: str | Path | None = None,
        timeout_seconds: float = 30.0,
        max_output_bytes: int = 8 * 1024 * 1024,
    ) -> None:
        if not math.isfinite(timeout_seconds) or timeout_seconds <= 0:
            raise ValueError("timeout_seconds must be finite and positive.")
        if max_output_bytes < 1024:
            raise ValueError("max_output_bytes must be at least 1024.")
        self.tool_directory = Path(tool_directory).resolve()
        self.options = (options or DeckCheckOptions()).model_copy(deep=True)
        self.python_executable = Path(
            python_executable or sys.executable,
        ).resolve()
        self.timeout_seconds = timeout_seconds
        self.max_output_bytes = max_output_bytes

    # Validate the full checker result and distinguish process failures.
    # pylint: disable-next=too-many-branches
    def check(
        self,
        path: Path,
        *,
        workspace: Path | None = None,
    ) -> StaticCheckReport:
        (
            "Return advisory diagnostics for the same source/rule revisions "
            "that ran."
        )
        source = path.resolve()
        assets = {
            self.tool_directory
            / name: (
                sha256_file(self.tool_directory / name)
                if (self.tool_directory / name).is_file()
                else None
            )
            for name in _ASSETS
        }
        if any(
            assets[self.tool_directory / name] is None for name in _ASSETS[:2]
        ):
            raise ReservoirIOError(
                "backend_unavailable",
                "deckcheck.py and keyword-sections.csv are required.",
                backend=self.id,
                tool_directory=str(self.tool_directory),
            )
        if not self.python_executable.is_file():
            raise ReservoirIOError(
                "backend_unavailable",
                "The checker Python executable is missing.",
            )
        options = self.options.model_copy(deep=True)
        sources = source_manifest(
            source,
            workspace=workspace,
            include_base=options.include_base,
            expand_includes=options.expand_includes,
        )
        # Ignore PYTHONPATH, user-site hooks and site-packages: this backend
        # uses
        # stdlib plus its own modules. -B prevents modifying the user's tool
        # tree.
        command = [
            str(self.python_executable),
            "-B",
            "-E",
            "-s",
            "-S",
            "-X",
            "utf8",
            str(self.tool_directory / "deckcheck.py"),
            str(source),
            "--json",
            "--version",
            options.simulator,
            "--include-base",
            options.include_base,
        ]
        for enabled, flag in (
            (options.strict_version, "--strict"),
            (not options.expand_includes, "--no-include"),
            (not options.with_schema, "--no-schema"),
            (not options.with_rules, "--no-rules"),
        ):
            if enabled:
                command.append(flag)
        returncode, output, stderr = self._run(command)
        assert_unchanged(sources)
        assert_unchanged(assets)
        if returncode not in (0, 1):
            raise ReservoirIOError(
                "checker_failed",
                "Deckcheck exited without a diagnostic result.",
                backend=self.id,
                returncode=returncode,
                stderr=stderr[-4000:],
            )
        try:
            raw = json.loads(output)
            native = _NativeReport.model_validate(raw)
            if (
                Path(native.deck).resolve() != source
                or native.version != options.simulator
            ):
                raise ValueError(
                    "The checker response does not match the requested"
                    " deck/family.",
                )
            if returncode != int(bool(native.errors)):
                raise ValueError(
                    "The checker exit code disagrees with its error list.",
                )
            for group, expected in (
                (native.errors, "ERROR"),
                (native.warnings, "WARN"),
                (native.notes, "INFO"),
            ):
                if any(issue.level != expected for issue in group):
                    raise ValueError(
                        "A checker diagnostic has an inconsistent severity.",
                    )
            known = {p for p, digest in sources.items() if digest is not None}
            observed = {Path(p).resolve() for p in native.includes}
            observed.update(
                Path(i.file).resolve()
                for i in (*native.errors, *native.warnings, *native.notes)
                if i.file
            )
            if not observed.issubset(known):
                raise ValueError(
                    "The checker reported files outside the dependency"
                    " manifest.",
                )
        except (ValueError, TypeError, ValidationError) as exc:
            raise ReservoirIOError(
                "checker_protocol_error",
                "Invalid or inconsistent deckcheck JSON.",
                backend=self.id,
                reason=str(exc)[:2000],
                stderr=stderr[-4000:],
            ) from exc
        levels: dict[str, Literal["error", "warning", "info"]] = {
            "ERROR": "error",
            "WARN": "warning",
            "INFO": "info",
        }
        issues = [
            StaticDiagnostic(
                severity=levels[item.level],
                code=item.code,
                message=item.message,
                file=item.file or None,
                line=item.line or None,
            )
            for item in (*native.errors, *native.warnings, *native.notes)
        ]
        operational = all(
            native.layers.get(name) == "ok" for name in ("L1", "L2", "L3")
        )
        limitations = [
            (
                "Advisory static checks only; no complete ECLIPSE grammar or"
                " physics validation."
            ),
            (
                "Layer 'ok' reports backend operation, not complete"
                " keyword/item coverage."
            ),
            (
                "Record-width heuristics and keyword recognition can miss or"
                " misreport errors."
            ),
        ]
        if options.simulator == "both":
            limitations.append(
                (
                    "Family 'both' uses the backend's permissive merge; select"
                    " 100 or 300 for family-specific diagnostics."
                ),
            )
        if not options.expand_includes:
            limitations.append("INCLUDE contents were not checked.")
        if stderr:
            limitations.append(f"Checker stderr: {stderr[-2000:]}")
        return StaticCheckReport(
            backend=self.id,
            format=Format.ECLIPSE_DECK,
            execution_status=(
                "completed"
                if operational and options.expand_includes
                else "degraded"
            ),
            error_count=len(native.errors),
            warning_count=len(native.warnings),
            info_count=len(native.notes),
            issues=issues,
            layers=native.layers,
            options=options.model_dump(mode="json"),
            source_files=[
                CheckFile(path=str(p), sha256=h) for p, h in sources.items()
            ],
            tool_files=[
                CheckFile(path=str(p), sha256=h) for p, h in assets.items()
            ],
            limitations=limitations,
            raw=raw,
        )

    def _run(self, command: list[str]) -> tuple[int, str, str]:
        (
            "Spool output to temporary files, enforce a deadline and cap JSON "
            "reads."
        )
        deadline = time.monotonic() + self.timeout_seconds
        with (
            tempfile.TemporaryFile() as stdout,
            tempfile.TemporaryFile() as stderr,
        ):
            try:
                # The timeout handler below owns tree termination and wait.
                # pylint: disable-next=consider-using-with
                process = subprocess.Popen(
                    command,
                    cwd=self.tool_directory,
                    stdin=subprocess.DEVNULL,
                    stdout=stdout,
                    stderr=stderr,
                    creationflags=(
                        subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
                    ),
                )
            except OSError as exc:
                raise ReservoirIOError(
                    "backend_unavailable",
                    "Cannot start the checker Python process.",
                    reason=str(exc),
                ) from exc
            try:
                while True:
                    if (
                        os.fstat(stdout.fileno()).st_size
                        + os.fstat(stderr.fileno()).st_size
                        > self.max_output_bytes
                    ):
                        raise ReservoirIOError(
                            "checker_output_limit",
                            "Checker output exceeds the host limit.",
                        )
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise ReservoirIOError(
                            "checker_timeout",
                            "Deckcheck exceeded its time limit.",
                        )
                    try:
                        returncode = process.wait(timeout=min(0.05, remaining))
                        break
                    except subprocess.TimeoutExpired:
                        continue
                stdout.seek(0)
                stderr.seek(0)
                out = stdout.read(self.max_output_bytes + 1)
                err = stderr.read(self.max_output_bytes + 1)
                if len(out) + len(err) > self.max_output_bytes:
                    raise ReservoirIOError(
                        "checker_output_limit",
                        "Checker output exceeds the host limit.",
                    )
                try:
                    return (
                        returncode,
                        out.decode("utf-8"),
                        err.decode("utf-8", errors="replace"),
                    )
                except UnicodeDecodeError as exc:
                    raise ReservoirIOError(
                        "checker_protocol_error",
                        "Checker JSON is not UTF-8.",
                    ) from exc
            finally:
                if process.poll() is None:
                    process.kill()
                process.wait()
