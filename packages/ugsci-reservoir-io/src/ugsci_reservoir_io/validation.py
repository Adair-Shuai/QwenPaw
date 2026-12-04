# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Deterministic data checks and explicitly scoped output verification."""

from __future__ import annotations

import re
from pathlib import Path

import numpy as np
import pandas as pd

from .errors import ReservoirIOError
from .models import (
    DeckDocument,
    Format,
    GridData,
    Issue,
    PropertyData,
    ReservoirData,
    TableData,
    ValidationReport,
    WriteOptions,
)


# Report contract errors for all supported payload shapes.
# pylint: disable-next=too-many-branches
def validate_data(
    data: ReservoirData,
    *,
    directory: Path | None = None,
) -> ValidationReport:
    (
        "Check structural invariants, without claiming complete physics "
        "validation."
    )
    issues: list[Issue] = []
    checks: list[str] = []
    if isinstance(data, DeckDocument):
        checks = [
            "text_decoding",
            "nonempty_document",
            "direct_include_references",
        ]
        if not data.text.strip():
            issues.append(
                Issue(
                    severity="error",
                    code="empty_document",
                    message="Input document is empty.",
                ),
            )
        if directory is not None:
            for reference in include_references(data.text, data.format):
                if "$" in reference:
                    issues.append(
                        Issue(
                            severity="warning",
                            code="unresolved_include",
                            message=(
                                "Variable-dependent include needs native"
                                f" resolution: {reference}"
                            ),
                        ),
                    )
                elif not (directory / reference).is_file():
                    issues.append(
                        Issue(
                            severity="error",
                            code="missing_include",
                            message=f"Include file is missing: {reference}",
                        ),
                    )
        issues.append(
            Issue(
                severity="warning",
                code="limited_validation",
                message=(
                    "Keyword grammar, nested includes, defaults and simulator"
                    " semantics are not checked by this text validator."
                ),
            ),
        )
    elif isinstance(data, TableData):
        checks = ["unique_columns", "finite_numeric_values"]
        numeric = data.frame.select_dtypes(include="number")
        if np.isinf(numeric.to_numpy(dtype=float, na_value=np.nan)).any():
            issues.append(
                Issue(
                    severity="error",
                    code="nonfinite_values",
                    message="Table contains infinite values.",
                ),
            )
        if data.frame.empty:
            issues.append(
                Issue(
                    severity="warning",
                    code="empty_table",
                    message="Table has no rows.",
                ),
            )
        if data.metadata.table_type == "satfunc":
            checks.append("saturation_range")
            for name in ("SW", "SG", "SL"):
                if name in data.frame:
                    series = pd.to_numeric(
                        data.frame[name],
                        errors="raise",
                    ).dropna()
                    if ((series < 0) | (series > 1)).any():
                        issues.append(
                            Issue(
                                severity="error",
                                code="invalid_saturation",
                                message=f"{name} lies outside [0, 1].",
                            ),
                        )
    elif isinstance(data, PropertyData):
        checks = ["property_shape", "property_mask", "finite_active_values"]
        active = data.values.compressed()
        if not np.isfinite(active).all():
            issues.append(
                Issue(
                    severity="error",
                    code="nonfinite_values",
                    message="Active property cells contain NaN or infinity.",
                ),
            )
    elif isinstance(data, GridData):
        checks = ["positive_grid_dimensions", "activity_array"]
        if any(n <= 0 for n in data.geometry.dimensions):
            issues.append(
                Issue(
                    severity="error",
                    code="invalid_grid",
                    message="Grid dimensions must be positive.",
                ),
            )
        data.geometry.get_actnum()
        issues.append(
            Issue(
                severity="warning",
                code="limited_validation",
                message=(
                    "Cell topology, pinch-outs, transmissibility and simulator"
                    " acceptance require additional checks."
                ),
            ),
        )
    return ValidationReport(
        valid=not any(i.severity == "error" for i in issues),
        checks=checks,
        issues=issues,
    )


def include_references(text: str, format: Format) -> list[str]:
    (
        "Extract direct literal INCLUDE paths while excluding simulator "
        "comments."
    )
    marker = "**" if format == Format.CMG_DECK else "--"
    clean: list[str] = []
    for line in text.splitlines():
        quote = ""
        position = 0
        while position < len(line):
            character = line[position]
            if quote:
                if character == quote:
                    if (
                        position + 1 < len(line)
                        and line[position + 1] == quote
                    ):
                        position += 2
                        continue
                    quote = ""
            elif line.startswith(marker, position):
                line = line[:position]
                break
            elif character in "\"'":
                quote = character
            position += 1
        clean.append(line)
    pattern = r"(?im)^\s*\*?INCLUDE\b\s*(?:'([^']+)'|\"([^\"]+)\"|([^\s]+))"
    return [
        next(group for group in match if group)
        for match in re.findall(pattern, "\n".join(clean))
    ]


def verify_roundtrip(
    before: ReservoirData,
    after: ReservoirData,
    options: WriteOptions,
) -> None:
    (
        "Reject measurable data changes introduced by a writer before "
        "publication."
    )
    try:
        if isinstance(before, DeckDocument) and isinstance(
            after,
            DeckDocument,
        ):
            if before.raw != after.raw:
                raise AssertionError("Document bytes changed.")
        elif isinstance(before, PropertyData) and isinstance(
            after,
            PropertyData,
        ):
            np.testing.assert_array_equal(
                np.ma.getmaskarray(before.values),
                np.ma.getmaskarray(after.values),
            )
            np.testing.assert_allclose(
                before.values.compressed(),
                after.values.compressed(),
                rtol=options.rtol,
                atol=options.atol,
            )
        elif isinstance(before, TableData) and isinstance(after, TableData):
            # A writer may reorder columns, but cannot silently remove rows or
            # fields.
            if set(before.frame.columns) != set(after.frame.columns):
                raise AssertionError("Table columns changed.")
            actual = after.frame.loc[:, before.frame.columns].copy()
            for name in before.frame:
                if pd.api.types.is_datetime64_any_dtype(before.frame[name]):
                    actual[name] = pd.to_datetime(actual[name])
            pd.testing.assert_frame_equal(
                before.frame,
                actual,
                check_dtype=False,
                check_exact=False,
                rtol=options.rtol,
                atol=options.atol,
                check_index_type=False,
            )
        elif isinstance(before, GridData) and isinstance(after, GridData):
            if before.geometry.dimensions != after.geometry.dimensions:
                raise AssertionError("Grid dimensions changed.")
            np.testing.assert_array_equal(
                before.geometry.get_actnum().values,
                after.geometry.get_actnum().values,
            )
            for left, right in zip(
                before.geometry.get_xyz_corners(),
                after.geometry.get_xyz_corners(),
                strict=True,
            ):
                np.testing.assert_allclose(
                    left.values.filled(np.nan),
                    right.values.filled(np.nan),
                    rtol=options.rtol,
                    atol=options.atol,
                    equal_nan=True,
                )
        else:
            raise AssertionError("Object kind changed.")
    except (AssertionError, ValueError, TypeError) as exc:
        raise ReservoirIOError(
            "verification_failed",
            "Written artifact failed read-back comparison.",
            reason=str(exc),
        ) from exc
