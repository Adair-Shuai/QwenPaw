# -*- coding: utf-8 -*-
"""Content review on OfficeCLI query shapes for Word, Excel and PowerPoint."""

import json

import pytest

from qwenpaw.agents.tools.office_content import (
    check_content,
    validate_required_text,
)


def _query(*objects):
    return {
        "ok": True,
        "data": {"matches": len(objects), "results": list(objects)},
    }


@pytest.mark.parametrize(
    "path",
    [
        "/body/p[5]",
        "/body/tbl[1]/tr[2]/tc[1]/p[1]",
        "/预算/B5",
        "/slide[1]/shape[@id=2]",
        "/slide[1]/table[@id=4]/tr[1]/tc[2]",
    ],
)
def test_content_locates_phrases_without_echoing_body(path):
    result = _query(
        {"path": path, "text": "内部意见，申报项目：A[1]，仅供复核。"},
        {"path": "/slide[2]/shape[@id=8]", "preview": "图片预览"},
    )
    report = check_content(result, ["申报项目", "A[1]"])
    assert report["status"] == "passed"
    assert report["matches"] == [
        {"text": "申报项目", "paths": [path]},
        {"text": "A[1]", "paths": [path]},
    ]
    assert report["missing"] == report["placeholders"] == []
    serialized = json.dumps(report, ensure_ascii=False)
    assert "内部意见" not in serialized and "仅供复核" not in serialized
    assert "图片预览" not in serialized


def test_content_flags_missing_and_unfilled_markers():
    result = _query(
        {"path": "/body/p[1]", "text": "储气库"},
        {"path": "/body/p[2]", "text": "报告 {{项目单位}}"},
        {"path": "/body/p[3]", "text": "日期【待补充】 附件【参考】"},
    )
    report = check_content(result, ["储气库报告", "报告"])
    assert report["status"] == "review"
    assert report["missing"] == ["储气库报告"]
    assert report["matches"] == [{"text": "报告", "paths": ["/body/p[2]"]}]
    assert report["placeholders"] == [
        {"path": "/body/p[2]", "marker": "{{项目单位}}"},
        {"path": "/body/p[3]", "marker": "【待补充】"},
    ]
    assert check_content(result, ["报告"])["status"] == "review"
    assert check_content(_query(), ["正文"])["missing"] == ["正文"]
    formula = _query(
        {
            "path": "/Sheet1/B1",
            "text": "100",
            "format": {"formula": "A1+90", "computedValue": "120"},
        },
    )
    assert check_content(formula, ["120", "A1+90"])["missing"] == [
        "120",
        "A1+90",
    ]


@pytest.mark.parametrize(
    "result",
    [
        {"ok": False, "error": "internal details"},
        {**_query(), "exit_code": 1},
        {**_query(), "truncated": True},
        {"ok": True, "data": {"matches": 2, "results": []}},
        {"ok": True, "data": {"matches": 0, "results": [], "hasMore": True}},
        {"ok": True, "data": {}},
        _query({"path": "/body/p[1]", "text": "有效", "truncated": True}),
        _query({"path": "/body/p[1]", "preview": "缩略文字"}),
        _query({"text": "路径遗失"}),
    ],
)
def test_incomplete_query_does_not_claim_content_is_missing(result):
    report = check_content(result, ["有效"])
    assert report["status"] == "unverified"
    assert report["error_code"] == "OFFICE_CONTENT_UNVERIFIED"
    assert report["missing"] == report["matches"] == []
    assert "internal details" not in str(report)


def test_content_bounds_results_and_validates_phrases():
    assert validate_required_text(None) is None
    assert validate_required_text([]) is None
    assert validate_required_text(["测" * 120] * 12) is None
    for bad in ("word", [None], [" "], ["a"] * 13, ["a" * 121]):
        assert validate_required_text(bad)
        assert check_content(_query(), bad)["status"] == "unverified"
    result = _query(
        *[{"path": f"/总表/A{row}", "text": "项目【待补充】"} for row in range(1, 101)],
    )
    report = check_content(result, ["项目"])
    assert report["checked_objects"] == 100
    assert len(report["matches"][0]["paths"]) == 3
    assert len(report["placeholders"]) == 8
    assert report["placeholders_omitted"] == 92
