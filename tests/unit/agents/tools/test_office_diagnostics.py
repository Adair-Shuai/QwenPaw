# -*- coding: utf-8 -*-
"""Real OfficeCLI envelope shapes and conservative validation decisions."""

from copy import deepcopy

import pytest

from qwenpaw.agents.tools.office_diagnostics import (
    normalize_cell_errors,
    normalize_issues,
    normalize_validation,
)


def test_validation_preserves_schema_details_and_blocks():
    path = "/w:document[1]/w:body[1]/w:tbl[1]/w:tr[1]/w:trPr[1]/w:tblHeader[1]"
    errors = [
        {
            "type": "Schema",
            "description": "The attribute 'val' has invalid value 'true'.",
            "path": path,
            "part": "/word/document.xml",
        },
        {"type": "Schema", "description": "Unexpected child element tcW."},
    ]
    result = {
        "success": False,
        "ok": False,
        "exit_code": 1,
        "error": "officecli exited with code 1",
        "data": {"count": 2, "errors": errors},
    }
    before = deepcopy(result)
    output = normalize_validation(result)
    assert result == before
    assert output["ok"] is False
    assert output["error_code"] == "OFFICE_SCHEMA_INVALID"
    assert output["data"] == before["data"]
    assert path in output["error"] and "invalid value" in output["error"]
    report = output["diagnostics"]
    assert report["status"] == "failed"
    assert report["count"] == report["blocking"] == 2
    assert report["items"][0]["part"] == "/word/document.xml"
    assert report["items"][1]["message"].endswith("tcW.")
    clipped = {"ok": True, "data": {"issues": [], "truncated": True}}
    assert normalize_issues(clipped)["diagnostics"]["status"] == "unverified"

    # A zero exit does not override an actual structure error.
    inconsistent = normalize_validation({"ok": True, "errors": errors})
    assert inconsistent["ok"] is False
    assert inconsistent["diagnostics"]["status"] == "failed"


def test_issues_separate_formula_review_from_format_advice():
    spacing = {
        "id": "S1",
        "severity": 1,
        "path": "/body/p[2]",
        "message": "Empty paragraph",
    }
    formula = {
        "severity": 1,
        "subtype": "formula_cache_stale",
        "path": "Budget!C4",
        "message": "Cached result is stale.",
        "context": "=B2/2",
    }
    div_zero = {
        "severity": 0,
        "path": "Budget!C5",
        "message": "Formula error: #DIV/0!",
    }
    rows = [spacing] * 18 + [formula, div_zero]
    output = normalize_issues(
        {"ok": True, "data": {"count": len(rows), "issues": rows}},
    )
    assert output["ok"] is True
    assert next(iter(output)) == "diagnostics"
    assert output["data"]["issues"] == rows
    report = output["diagnostics"]
    assert report["status"] == "review"
    assert report["count"] == 20 and report["review"] == 2
    assert report["blocking"] == 0 and report["advisory"] == 18
    assert [item["path"] for item in report["items"][:2]] == [
        "Budget!C4",
        "Budget!C5",
    ]
    assert len(report["items"]) == 12 and report["omitted"] == 8
    notice = normalize_issues({"ok": True, "issues": [spacing]})
    assert notice["ok"] and notice["diagnostics"]["status"] == "advisory"


@pytest.mark.parametrize(
    "message",
    [
        "text overflow: exceeds shape height",
        "Text shape 2 extends 0.8cm past slide right edge",
    ],
)
def test_powerpoint_overflow_without_a_subtype_requires_review(message):
    warning = {
        "type": 0,
        "severity": 1,
        "path": "/slide[2]/shape[@id=2]",
        "message": message,
    }
    result = normalize_issues({"ok": True, "issues": [warning]})
    assert result["diagnostics"]["review"] == 1
    ordinary = {
        "message": "Consecutive spaces",
        "path": "/body/p[1]",
        "context": message,
    }
    result = normalize_issues({"ok": True, "issues": [ordinary]})
    assert result["diagnostics"]["review"] == 0


@pytest.mark.parametrize(
    "normalize, field",
    [(normalize_validation, "errors"), (normalize_issues, "issues")],
)
def test_failed_or_incomplete_scan_never_certifies_a_document(
    normalize,
    field,
):
    for envelope in (
        {"ok": False, "error": "officecli command timed out"},
        {"ok": False, "raw": "lost connection", "exit_code": 1},
        {"ok": True, "data": {}},
        {"ok": True, "data": {"count": 4, field: []}},
        {"ok": True, "data": {field: [None]}},
        {"ok": True, "success": False, "data": {field: []}},
        {"ok": True, "exit_code": 1, "data": {field: []}},
        {"ok": True, "data": "unknown success string"},
    ):
        output = normalize(envelope)
        assert not output["ok"]
        assert output["diagnostics"]["status"] == "unverified"
        assert output["diagnostics"]["blocking"] == 0
        assert output["error"]
    output = normalize({"ok": True, "data": {"count": 0, field: []}})
    assert output["ok"]
    assert output["diagnostics"]["count"] == 0
    assert output["diagnostics"]["status"] in {"passed", "clear"}


def test_validation_accepts_explicit_clean_confirmation_from_newer_engine():
    clean = {"success": True, "data": "Validation passed: no errors found."}
    assert normalize_validation(clean)["ok"] is True
    assert normalize_validation(clean)["diagnostics"]["status"] == "passed"
    failed = dict(clean, error="timeout")
    assert not normalize_validation(failed)["ok"]


def test_excel_error_cells_preserve_locations_and_require_review():
    cells = [
        {
            "path": "/Budget/C7",
            "text": "#DIV/0!",
            "format": {"type": "Error"},
        },
        {
            "path": "/有 空格(2)/B4",
            "format": {"type": "Error", "value": "#NAME?"},
        },
    ]
    result = {"ok": True, "data": {"matches": 2, "results": cells}}
    output = normalize_cell_errors(result)
    assert output["ok"]
    assert output["data"] == result["data"]
    report = output["diagnostics"]
    assert report["status"] == "review"
    assert report["count"] == report["review"] == 2
    assert report["blocking"] == report["advisory"] == 0
    assert [(i["path"], i["message"]) for i in report["items"]] == [
        ("/Budget/C7", "#DIV/0!"),
        ("/有 空格(2)/B4", "#NAME?"),
    ]

    empty = {
        "success": True,
        "data": {"matches": 0, "results": []},
        "warnings": [
            {"code": "filter_warning", "kind": "value_no_match"},
        ],
    }
    assert normalize_cell_errors(empty)["diagnostics"]["status"] == "clear"


def test_incomplete_excel_error_query_is_not_clear():
    text = {"path": "/S/A1", "text": "#REF!", "format": {"type": "String"}}
    missing = {"text": "#REF!", "format": {"type": "Error"}}
    for response in (
        {"data": {"matches": 1, "results": [text]}},
        {"data": {"matches": 1, "results": [missing]}},
        {"data": {"matches": 1, "results": []}},
        {"data": {"results": []}},
        {"data": {"matches": 0, "results": []}, "exit_code": 1},
        {
            "data": {"matches": 0, "results": []},
            "warnings": [{"code": "filter_warning", "kind": "unknown_key"}],
        },
    ):
        output = normalize_cell_errors({"ok": True, **response})
        assert output["ok"] is False
        assert output["diagnostics"]["status"] == "unverified"
        assert output["diagnostics"]["review"] == 0
