# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Public Python facade: explicit formats, staged writes and honest validation.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

import numpy as np

from .checkers.base import StaticChecker, StaticCheckReport
from .errors import ReservoirIOError
from .models import (
    DataKind,
    Format,
    GridData,
    PropertyData,
    ReadOptions,
    ReservoirData,
    SourceReference,
    TableData,
    ValidationReport,
    WriteOptions,
    WriteReceipt,
)
from .operations import ScaleProperty, scale_property
from .registry import AdapterRegistry
from .storage import sha256_file, staged_file
from .validation import validate_data, verify_roundtrip


class ReservoirIO:
    (
        "One facade for scripts, services and agent tools; no dependency on "
        "QwenPaw."
    )

    def __init__(
        self,
        registry: AdapterRegistry | None = None,
        *,
        checker: StaticChecker | None = None,
    ) -> None:
        self.registry = registry or AdapterRegistry()
        self.checker = checker

    def read(
        self,
        path: str | Path,
        *,
        format: Format | str,
        kind: DataKind | str,
        options: ReadOptions | None = None,
    ) -> ReservoirData:
        (
            "Read an explicitly selected object and attach a source "
            "fingerprint."
        )
        source = Path(path).resolve(strict=True)
        format, kind = Format(format), DataKind(kind)
        adapter = self.registry.resolve(format, kind, "read")
        fingerprints = {
            path: sha256_file(path)
            for path in adapter.source_paths(source, format, kind)
        }
        data = adapter.read(source, format, kind, options or ReadOptions())
        for input_path, fingerprint in fingerprints.items():
            if sha256_file(input_path) != fingerprint:
                raise ReservoirIOError(
                    "revision_conflict",
                    "Source changed during reading.",
                    path=str(input_path),
                )
            data.metadata.sources.append(
                SourceReference(
                    path=str(input_path),
                    sha256=fingerprint,
                    format=format,
                    adapter=adapter.id,
                ),
            )
        return data

    def write(
        self,
        data: ReservoirData,
        path: str | Path,
        *,
        format: Format | str,
        options: WriteOptions | None = None,
    ) -> WriteReceipt:
        """Validate, write, re-read and publish one artifact.

        Source files are never overwritten by this API. Text editing with an
        expected revision is provided separately by patch_document.
        """
        destination = Path(path).absolute()
        format = Format(format)
        options = options or WriteOptions()
        output_metadata = data.metadata.model_copy(deep=True)
        if isinstance(data, PropertyData) and options.keyword:
            previous_keyword = output_metadata.keyword
            output_metadata.keyword = options.keyword
            if previous_keyword and previous_keyword != options.keyword:
                output_metadata.attributes["keyword_mapping"] = {
                    "from": previous_keyword,
                    "to": options.keyword,
                }
                if previous_keyword in output_metadata.units:
                    unit = output_metadata.units.pop(previous_keyword)
                    existing = output_metadata.units.get(options.keyword)
                    if existing is not None and existing != unit:
                        raise ReservoirIOError(
                            "unit_conflict",
                            "Target keyword units conflict.",
                        )
                    output_metadata.units[options.keyword] = unit
                if output_metadata.name == previous_keyword:
                    output_metadata.name = options.keyword
        if options.table_type:
            output_metadata.table_type = options.table_type
        for source in data.metadata.sources:
            if Path(source.path).resolve() == destination.resolve():
                raise ReservoirIOError(
                    "source_overwrite",
                    "Write to a new path to preserve the source artifact.",
                )
        adapter = self.registry.resolve(format, data.kind, "write")
        validation = validate_data(data, directory=destination.parent)
        if not validation.valid:
            raise ReservoirIOError(
                "validation_failed",
                "Input data failed structural validation.",
                report=validation.model_dump(mode="json"),
            )
        with staged_file(
            destination,
            overwrite=options.overwrite,
        ) as temporary:
            warnings = adapter.write(data, temporary, format, options)
            if options.verify:
                reread = adapter.read(
                    temporary,
                    format,
                    data.kind,
                    adapter.readback_options(data, options),
                )
                verify_roundtrip(data, reread, options)
                validation.checks.append("output_readback_comparison")
            fingerprint = sha256_file(temporary)
            length = temporary.stat().st_size
        return WriteReceipt(
            path=str(destination),
            format=format,
            kind=data.kind,
            sha256=fingerprint,
            size_bytes=length,
            adapter=adapter.id,
            verified=options.verify,
            warnings=list(dict.fromkeys([*data.metadata.warnings, *warnings])),
            validation=validation,
            metadata=output_metadata,
        )

    def convert(
        self,
        source: str | Path,
        destination: str | Path,
        *,
        source_format: Format | str,
        target_format: Format | str,
        kind: DataKind | str,
        read_options: ReadOptions | None = None,
        write_options: WriteOptions | None = None,
        scale: ScaleProperty | None = None,
    ) -> WriteReceipt:
        (
            "Convert a selected object, optionally scaling a grid-property "
            "subset."
        )
        self.registry.resolve(Format(target_format), DataKind(kind), "write")
        data = self.read(
            source,
            format=source_format,
            kind=kind,
            options=read_options,
        )
        if scale is not None:
            if not isinstance(data, PropertyData):
                raise ReservoirIOError(
                    "unsupported_operation",
                    "Scaling applies only to grid properties.",
                )
            data = scale_property(data, scale)
        return self.write(
            data,
            destination,
            format=target_format,
            options=write_options,
        )

    def validate(
        self,
        path: str | Path,
        *,
        format: Format | str,
        kind: DataKind | str,
        options: ReadOptions | None = None,
    ) -> ValidationReport:
        """Read and validate data; no commercial simulator is launched."""
        data = self.read(path, format=format, kind=kind, options=options)
        return validate_data(data, directory=Path(path).resolve().parent)

    def inspect(self, path: str | Path) -> dict[str, object]:
        (
            "Return a fingerprint and candidates without pretending "
            "extensions prove validity."
        )
        source = Path(path).resolve(strict=True)
        if not source.is_file():
            raise ReservoirIOError(
                "invalid_source",
                "Inspection requires a regular file.",
            )
        candidates: dict[str, list[Format]] = {
            ".data": [Format.ECLIPSE_DECK],
            ".dat": [Format.CMG_DECK],
            ".inc": [Format.ECLIPSE_TABLE, Format.CMG_ALL, Format.GRDECL],
            ".grdecl": [Format.GRDECL],
            ".egrid": [Format.EGRID],
            ".roff": [Format.ROFF],
            ".sr3": [Format.CMG_SR3],
            ".smspec": [Format.ECLIPSE_SUMMARY],
            ".unsmry": [Format.ECLIPSE_SUMMARY],
            ".csv": [Format.CSV],
            ".parquet": [Format.PARQUET],
            ".json": [Format.TABLE_JSON],
        }
        formats = candidates.get(source.suffix.lower(), [])
        return {
            "path": str(source),
            "size_bytes": source.stat().st_size,
            "sha256": sha256_file(source),
            "format_candidates": [f.value for f in formats],
            "format_verified": False,
            "requires_explicit_format": True,
            "capabilities": [
                c
                for c in self.registry.capabilities()
                if c["format"] in formats
            ],
        }

    def check_deck(
        self,
        path: str | Path,
        *,
        format: Format | str,
        workspace: str | Path | None = None,
    ) -> StaticCheckReport:
        """Run the configured advisory checker, independently of read/write
        checks.

        Reported deck errors are a completed diagnostic operation. Backend
        absence, process failure and invalid output raise ReservoirIOError.
        No file is modified and no simulator is launched.
        """
        format = Format(format)
        if self.checker is None:
            raise ReservoirIOError(
                "backend_unavailable",
                "Configure a static checker in ReservoirIO first.",
            )
        if format not in self.checker.formats:
            raise ReservoirIOError(
                "unsupported_format",
                "The configured checker does not support this format.",
                backend=self.checker.id,
                format=format.value,
            )
        return self.checker.check(
            Path(path),
            workspace=Path(workspace) if workspace is not None else None,
        )


def describe_data(
    data: ReservoirData,
    *,
    preview_rows: int = 10,
) -> dict[str, object]:
    (
        "Produce bounded JSON output; never serialize an entire reservoir "
        "grid to an agent."
    )
    result: dict[str, object] = {
        "kind": data.kind.value,
        "metadata": data.metadata.model_dump(mode="json"),
    }
    if isinstance(data, TableData):
        result.update(
            rows=len(data.frame),
            columns=list(data.frame.columns),
            preview=json.loads(
                data.frame.head(preview_rows).to_json(
                    orient="records",
                    date_format="iso",
                ),
            ),
            truncated=len(data.frame) > preview_rows,
        )
    elif isinstance(data, PropertyData):
        active = data.values.compressed()
        finite = active[np.isfinite(active)]
        result.update(
            shape=list(data.values.shape),
            active_cells=int(active.size),
            nonfinite_active_cells=int(active.size - finite.size),
            minimum=float(finite.min()) if finite.size else None,
            maximum=float(finite.max()) if finite.size else None,
        )
    elif isinstance(data, GridData):
        result.update(
            shape=list(data.geometry.dimensions),
            active_cells=int(data.geometry.nactive),
        )
    else:
        result.update(
            size_bytes=len(data.raw),
            sha256=hashlib.sha256(data.raw).hexdigest(),
            preview=data.text[:4000],
            truncated=len(data.text) > 4000,
        )
    return result
