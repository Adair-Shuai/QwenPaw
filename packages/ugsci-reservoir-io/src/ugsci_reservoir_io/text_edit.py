# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Apply model-proposed literal edits with revision and scope checks.

All matches refer to the original document. Overlapping edits are rejected,
so later edits cannot accidentally match text introduced by an earlier edit.
Unchanged bytes, UTF-8 BOMs and CRLF line endings are retained.
"""

from __future__ import annotations

import codecs
import hashlib
from difflib import unified_diff
from pathlib import Path

from pydantic import Field

from .errors import ReservoirIOError
from .models import Contract, DeckDocument, Format, ValidationReport
from .storage import sha256_file, staged_file
from .validation import validate_data


class TextEdit(Contract):
    old_text: str = Field(min_length=1)
    new_text: str
    expected_count: int = Field(default=1, ge=1, le=10000)


class LineScope(Contract):
    """Allowed original lines, numbered from one, with both ends included."""

    start: int = Field(ge=1)
    end: int = Field(ge=1)


class PatchResult(Contract):
    source: str
    destination: str
    dry_run: bool
    applied: bool
    before_sha256: str
    after_sha256: str
    replacements: int
    diff: str
    validation: ValidationReport


# Validate all edits before committing the file atomically.
# pylint: disable-next=too-many-branches,too-many-statements
def patch_document(
    source: str | Path,
    destination: str | Path,
    *,
    format: Format | str,
    expected_sha256: str,
    edits: list[TextEdit],
    encoding: str = "utf-8-sig",
    allowed_lines: list[LineScope] | None = None,
    dry_run: bool = True,
    overwrite: bool = False,
) -> PatchResult:
    """Preview or apply literal edits to an ECL/CMG text document.

    The function never launches a model or simulator. Caller-supplied text is
    checked against the inspected revision and optional line scopes.
    """
    source_path = Path(source).resolve(strict=True)
    destination_path = Path(destination).absolute()
    format = Format(format)
    if format not in (Format.ECLIPSE_DECK, Format.CMG_DECK):
        raise ReservoirIOError(
            "unsupported_operation",
            "Text editing supports ECL and CMG documents only.",
        )
    if not edits:
        raise ReservoirIOError(
            "empty_edit",
            "Supply at least one explicit edit.",
        )
    raw = source_path.read_bytes()
    before_hash = hashlib.sha256(raw).hexdigest()
    if before_hash != expected_sha256:
        raise ReservoirIOError(
            "revision_conflict",
            "Source changed since inspection.",
        )
    if b"\x00" in raw:
        raise ReservoirIOError(
            "invalid_document",
            "Binary files cannot be text-patched.",
        )
    original = raw.decode(encoding)
    newline = (
        "\r\n"
        if "\r\n" in original and "\n" not in original.replace("\r\n", "")
        else "\n"
    )
    spans: list[tuple[int, int, str]] = []
    for edit in edits:
        if edit.old_text == edit.new_text:
            raise ReservoirIOError(
                "empty_edit",
                "Old and new text are identical.",
            )
        old = edit.old_text.replace("\r\n", "\n").replace("\n", newline)
        new = edit.new_text.replace("\r\n", "\n").replace("\n", newline)
        matches: list[int] = []
        start = 0
        while (position := original.find(old, start)) >= 0:
            matches.append(position)
            start = position + len(old)
        if len(matches) != edit.expected_count:
            raise ReservoirIOError(
                "match_count_mismatch",
                "Literal match count differs from the requested count.",
                expected=edit.expected_count,
                actual=len(matches),
            )
        for position in matches:
            end = position + len(old)
            first_line = original.count("\n", 0, position) + 1
            last_line = original.count("\n", 0, max(position, end - 1)) + 1
            if allowed_lines is not None and not any(
                scope.start <= first_line <= last_line <= scope.end
                for scope in allowed_lines
            ):
                raise ReservoirIOError(
                    "edit_outside_scope",
                    "Edit is outside the allowed original lines.",
                    first_line=first_line,
                    last_line=last_line,
                )
            spans.append((position, end, new))
    spans.sort()
    if any(
        left[1] > right[0]
        for left, right in zip(spans, spans[1:], strict=False)
    ):
        raise ReservoirIOError(
            "overlapping_edits",
            "Proposed edits overlap in the original document.",
        )
    result = original
    for start, end, replacement in reversed(spans):
        result = result[:start] + replacement + result[end:]
    codec_name = codecs.lookup(encoding).name
    if codec_name == "utf-8-sig":
        output = (
            codecs.BOM_UTF8 if raw.startswith(codecs.BOM_UTF8) else b""
        ) + result.encode(
            "utf-8",
        )
    else:
        output = result.encode(encoding)
        # Stateful or normalization-prone encodings are outside lossless
        # editing.
        if original.encode(encoding) != raw:
            raise ReservoirIOError(
                "unsupported_encoding",
                "Encoding cannot round-trip the original bytes.",
            )
    document = DeckDocument(output, format, encoding)
    validation = validate_data(document, directory=destination_path.parent)
    diff = "".join(
        unified_diff(
            original.splitlines(keepends=True),
            result.splitlines(keepends=True),
            fromfile=str(source_path),
            tofile=str(destination_path),
        ),
    )
    if not dry_run:
        if not validation.valid:
            raise ReservoirIOError(
                "validation_failed",
                "Edited document failed structural checks.",
                report=validation.model_dump(mode="json"),
            )
        same_path = source_path == destination_path.resolve()
        if same_path and not overwrite:
            raise ReservoirIOError(
                "source_overwrite",
                (
                    "In-place editing requires overwrite=True and the matching"
                    " revision."
                ),
            )
        with staged_file(
            destination_path,
            overwrite=overwrite,
            expected_sha256=before_hash if same_path else None,
        ) as temporary:
            temporary.write_bytes(output)
            if temporary.read_bytes() != output:
                raise ReservoirIOError(
                    "verification_failed",
                    "Text write-back differs from the intended bytes.",
                )
            if sha256_file(source_path) != before_hash:
                raise ReservoirIOError(
                    "revision_conflict",
                    "Source changed while preparing edits.",
                )
        validation.checks.append("output_byte_comparison")
    return PatchResult(
        source=str(source_path),
        destination=str(destination_path),
        dry_run=dry_run,
        applied=not dry_run,
        before_sha256=before_hash,
        after_sha256=hashlib.sha256(output).hexdigest(),
        replacements=len(spans),
        diff=diff,
        validation=validation,
    )
