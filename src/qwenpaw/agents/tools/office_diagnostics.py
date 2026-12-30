# -*- coding: utf-8 -*-
"""Distinguish OfficeCLI schema violations, findings and failed checks."""

from __future__ import annotations

from typing import Any

_MAX_DETAILS = 12


def _needs_review(issue: dict[str, Any]) -> bool:
    """Escalate accuracy and layout risks even when reported as warnings."""
    # 1.0.157 emits 0 for errors, 1 for warnings (including empty paragraphs).
    if str(issue.get("severity")).lower() in {"0", "error", "critical"}:
        return True
    subtype = str(issue.get("subtype", "")).lower()
    if subtype.startswith(
        ("formula_", "field_", "slide_field_", "chart_", "definedname_"),
    ) or subtype in {
        "broken_part_ref",
        "notes_unresolved_rid",
        "numeric_overflow",
        "general_precision_loss",
        "picture_clipped_by_line_spacing",
        "picture_aspect_distorted",
        "low_contrast",
        "shape_off_slide",
        "text_overflow",
    }:
        return True
    # OfficeCLI's PowerPoint overflow findings have no subtype in 1.0.157.
    message = str(issue.get("message", "")).lower()
    return str(issue.get("path", "")).startswith("/slide[") and (
        "overflow" in message or "past slide" in message
    )


def _cell_issue(cell: Any) -> dict | None:
    """Only a typed error value is evidence, even for text like '#REF!'."""
    if not isinstance(cell, dict):
        return None
    fmt = cell.get("format")
    if not isinstance(fmt, dict) or fmt.get("type") != "Error":
        return None
    path = cell.get("path")
    text = cell.get("text") or fmt.get("value")
    if not all(isinstance(v, str) and v.strip() for v in (path, text)):
        return None
    return {"message": text, "path": path, "subtype": "cell_error"}


def _word_suggestion(issue: dict) -> str | None:
    """Offer scoped corrections for common table authoring errors."""
    path = str(issue.get("path", ""))
    message = str(issue.get("description", ""))
    if "/w:tblHeader[" in path and ":val" in message:
        return (
            "For a repeated header, keep <w:tblHeader/> without w:val. "
            "If repetition is unwanted, remove that header flag. "
            "Recheck the affected row."
        )
    if "/w:tblPr[" in path or "/w:tcPr[" in path:
        if "unexpected child" in message.lower():
            return (
                "Check the child element against the allowed siblings at "
                "this path. Insert table or cell properties in schema order."
            )
    return None


def _read_findings(result: dict, key: str) -> tuple[list, int, bool]:
    """Check completeness before reducing the engine's list to details."""
    schema = key == "errors"
    cells = key == "results"
    data = result.get("data", result)
    findings = data.get(key) if isinstance(data, dict) else None
    # Some OfficeCLI versions return a string for a clean validation.
    if schema and data == "Validation passed: no errors found.":
        findings = []
    if not isinstance(findings, list):
        findings = []
        complete = False
    else:
        complete = True
    if any(
        envelope.get(flag)
        for envelope in (result, data)
        if isinstance(envelope, dict)
        for flag in ("truncated", "has_more", "hasMore", "omitted")
    ):
        complete = False
    count_key = "matches" if cells else "count"
    reported = data.get(count_key) if isinstance(data, dict) else None
    if cells and reported is None:
        complete = False
    if reported is not None and (
        type(reported) is not int or reported != len(findings)
    ):
        complete = False
    count = len(findings)
    if type(reported) is int and reported > count:
        count = reported
    return findings, count, complete


def _describe_finding(finding: Any, key: str) -> dict[str, str] | None:
    """Convert one schema issue, review notice or Excel error into a detail."""
    schema = key == "errors"
    cells = key == "results"
    if cells:
        finding = _cell_issue(finding)
    if isinstance(finding, str):
        finding = {"message": finding}
    if not isinstance(finding, dict):
        return None
    message = finding.get("description") or finding.get("message")
    if not isinstance(message, str) or not message.strip():
        return None
    level = "blocking"
    if not schema:
        level = "review" if cells or _needs_review(finding) else "advisory"
    detail = {"level": level, "message": message[:500]}
    for field in ("path", "part", "subtype", "id", "suggestion"):
        if finding.get(field):
            detail[field] = str(finding[field])[:300]
    if schema and "suggestion" not in detail:
        suggestion = _word_suggestion(finding)
        if suggestion:
            detail["suggestion"] = suggestion
    return detail


def _normalize(result: dict, *, key: str) -> dict:
    schema = key == "errors"
    findings, count, complete = _read_findings(result, key)
    totals = {"blocking": 0, "review": 0, "advisory": 0}
    items = []
    for finding in findings:
        detail = _describe_finding(finding, key)
        if detail is None:
            complete = False
            continue
        totals[detail["level"]] += 1
        items.append(detail)

    # A long list of minor formatting notices must not bury a formula error.
    items.sort(key=lambda item: item["level"] == "advisory")
    ok = (
        complete
        and result.get("ok", result.get("success")) is True
        and result.get("success", True) is True
        and not result.get("exit_code")
        and not result.get("error")
    )
    # Lead with the bounded summary so the model still sees the highest
    # priority findings if a long, unmodified engine payload is truncated.
    output = {"diagnostics": {}, **result, "ok": ok}
    if schema and totals["blocking"]:
        # A failed validation normally exits with code 1, with all useful
        # details in data.errors and no message on stderr.
        status = "failed"
        output["ok"] = output["success"] = False
        output["error_code"] = "OFFICE_SCHEMA_INVALID"
        first = items[0]
        location = first.get("path") or first.get("part") or ""
        output["error"] = f"{location} {first['message']}".strip()
    elif not ok:
        status = "unverified"
        output["ok"] = output["success"] = False
        output.setdefault("error_code", "OFFICE_CHECK_INCOMPLETE")
        if not output.get("error"):
            output["error"] = "OfficeCLI did not return a complete check."
    elif schema:
        status = "passed"
    elif totals["review"]:
        status = "review"
    else:
        status = "advisory" if items else "clear"

    output["diagnostics"] = {
        "status": status,
        "count": count if complete or count else None,
        **totals,
        "items": items[:_MAX_DETAILS],
        "omitted": count - min(_MAX_DETAILS, len(items)),
    }
    return output


def normalize_validation(result: dict) -> dict:
    """Validation errors block delivery. An execution error is inconclusive."""
    return _normalize(result, key="errors")


def normalize_issues(result: dict) -> dict:
    """A successful issues scan can still identify findings worth reviewing."""
    return _normalize(result, key="issues")


def normalize_cell_errors(result: dict) -> dict:
    """Report Excel error-typed cells separately from formula diagnostics."""
    # Both an unknown filter key and a valid filter matching no cells can
    # yield exit 0 and an empty list. Only the latter is a clean check.
    for warning in result.get("warnings") or ():
        if (
            isinstance(warning, dict)
            and warning.get("code") == "filter_warning"
            and warning.get("kind") != "value_no_match"
        ):
            result = {
                **result,
                "ok": False,
                "error": warning.get("message") or "Unsupported cell filter.",
            }
            break
    return _normalize(result, key="results")
