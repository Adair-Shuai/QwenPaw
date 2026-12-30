# -*- coding: utf-8 -*-
"""Saved Office review and replacement through the public tools."""

import json
import subprocess
from pathlib import Path
from unittest.mock import AsyncMock

import pytest
from docx import Document

from qwenpaw.agents.tools import office_tools as office

pytestmark = pytest.mark.asyncio


def _unpack(chunk):
    return json.loads(chunk.content[0].text)


def _query(*rows):
    return {
        "ok": True,
        "data": {
            "matches": len(rows),
            "results": [{"path": path, "text": text} for path, text in rows],
        },
    }


async def test_word_view_reads_saved_tables_and_never_saves(
    tmp_path,
    monkeypatch,
):
    target = tmp_path / "report.docx"
    doc = Document()
    table = doc.add_table(rows=2, cols=1)
    table.cell(0, 0).text = "项目"
    table.cell(1, 0).text = "完成验收"
    doc.save(target)
    saved = target.read_bytes()
    snapshots = []

    def read(command, timeout, **env):
        assert timeout > 0
        assert command[1] == "view"
        assert env["OFFICECLI_NO_AUTO_RESIDENT"] == "1"
        copy = Path(command[2])
        assert copy != target and copy.read_bytes() == saved
        snapshots.append(copy)
        return subprocess.CompletedProcess(
            command,
            0,
            b'{"success":true,"data":{"tables":1}}',
            b"",
        )

    monkeypatch.setattr(office, "_officecli_available", lambda: True)
    monkeypatch.setattr(office, "_run_officecli_sync", read)
    for mode in ("outline", "text"):
        viewed = _unpack(
            await office.office_view_document(
                str(target),
                mode,
                table_max_rows=1,
            ),
        )
        assert viewed["data"]["tables"] == 1
        assert viewed["word_tables"]["next_row"] == 2
    text = _unpack(await office.office_get_text(str(target)))
    assert text["word_tables"]["total_rows"] == 2
    assert len(snapshots) == 3 and all(not p.exists() for p in snapshots)
    assert target.read_bytes() == saved

    monkeypatch.setattr(office, "_officecli_available", lambda: False)
    page = _unpack(
        await office.office_view_document(
            str(target),
            "tables",
            table_start_row=2,
        ),
    )
    assert page["tables"][0]["rows"][0]["cells"][0]["text"] == "完成验收"
    assert page["next_row"] is None


async def test_nonzero_validation_keeps_original_error_locations(
    tmp_path,
    monkeypatch,
):
    target = tmp_path / "broken.docx"
    target.write_bytes(b"broken")
    issue = {
        "description": "invalid tblHeader",
        "part": "/word/document.xml",
        "path": "/w:document[1]/w:body[1]/w:tbl[2]",
    }
    data = {"count": 1, "errors": [issue]}
    response = json.dumps({"success": False, "data": data}).encode()
    run = AsyncMock(
        return_value=subprocess.CompletedProcess([], 1, response, b""),
    )
    monkeypatch.setattr(office, "_officecli_available", lambda: True)
    monkeypatch.setattr(office, "_communicate_officecli", run)
    result = _unpack(await office.office_validate_document(str(target)))
    assert result["status"] == "failed" and not result["ok"]
    assert result["file_path"] == str(target)
    assert result["data"] == data and result["exit_code"] == 1
    assert issue["path"] in result["error"]
    assert result["diagnostics"]["items"][0]["part"] == issue["part"]
    assert run.await_count == 1


async def test_error_envelope_with_success_exit_retains_fix(monkeypatch):
    detail = {"error": "Invalid", "code": "corrupt_file", "suggestion": "Fix"}
    response = json.dumps({"success": False, "error": detail}).encode()
    monkeypatch.setattr(office, "_officecli_available", lambda: True)
    monkeypatch.setattr(
        office,
        "_communicate_officecli",
        AsyncMock(
            return_value=subprocess.CompletedProcess([], 0, response, b""),
        ),
    )
    result = _unpack(await office.office_validate_document("broken.docx"))
    assert result["status"] == "unverified" and not result["ok"]
    assert result["error_code"] == "corrupt_file"
    assert result["error_detail"] == detail
    assert result["suggestion"] == "Fix"


async def test_review_distinguishes_formula_risk_and_incomplete_scan(
    tmp_path,
    monkeypatch,
):
    target = tmp_path / "budget.xlsx"
    target.write_bytes(b"version 1")
    schema = {"ok": True, "data": {"count": 0, "errors": []}}
    issues = {
        "ok": True,
        "data": {
            "issues": [
                {
                    "subtype": "formula_cache_stale",
                    "message": "stale",
                    "path": "Budget!A2",
                },
            ],
        },
    }
    run = AsyncMock(
        side_effect=[
            schema,
            issues,
            _query(),
            _query(("/Budget/A1", "{{单位}}")),
            schema,
            {"ok": False, "error": "timeout"},
            _query(),
        ],
    )
    monkeypatch.setattr(office, "_run_officecli", run)
    review = _unpack(
        await office.office_validate_document(str(target), ["项目"]),
    )
    assert review["status"] == "review" and review["ok"]
    assert review["diagnostics"]["status"] == "passed"
    assert review["issues"]["items"][0]["path"] == "Budget!A2"
    assert review["content"]["missing"] == ["项目"]
    assert review["content"]["placeholders"][0]["path"] == "/Budget/A1"
    assert review["cell_errors"]["status"] == "clear"
    result = _unpack(await office.office_validate_document(str(target)))
    assert not result["ok"] and result["status"] == "unverified"
    assert result["error"] == "timeout"


async def test_review_rejects_mixed_versions(tmp_path, monkeypatch):
    target = tmp_path / "report.pptx"
    target.write_bytes(b"before")

    async def run(*args):
        if args[0] == "validate":
            target.write_bytes(b"changed")
            return {"ok": True, "data": {"errors": []}}
        return {"ok": True, "data": {"issues": []}}

    monkeypatch.setattr(office, "_run_officecli", run)
    result = _unpack(await office.office_validate_document(str(target)))
    assert not result["ok"] and result["status"] == "unverified"
    assert result["error_code"] == "OFFICE_DOCUMENT_CHANGED"


@pytest.mark.parametrize("problem", ["twice", "truncated", "duplicate"])
async def test_replace_never_writes_ambiguous_or_partial_matches(
    problem,
    monkeypatch,
):
    item = ("/body/p[1]/r[1]", "旧名")
    found = _query(item)
    if problem == "twice":
        found = _query((item[0], "旧名和旧名"))
    elif problem == "truncated":
        found["data"]["matches"] = 2
    else:
        found = _query(item, item)
    mutate = AsyncMock()
    monkeypatch.setattr(office, "_run_officecli_mutation", mutate)
    run = AsyncMock(return_value=found)
    monkeypatch.setattr(office, "_run_officecli", run)
    result = _unpack(
        await office.office_replace_text(
            "report.docx",
            "旧名",
            "新名",
            all_matches=problem != "twice",
        ),
    )
    assert not result["ok"] and not result["modified"]
    if problem == "twice":
        assert result["change"]["occurrences"] == 2
    else:
        assert result["error_code"] == "OFFICE_REPLACE_INCOMPLETE"
    mutate.assert_not_awaited()


@pytest.mark.parametrize("wrong", ["elsewhere", "partial", "no_readback"])
async def test_replace_verifies_complete_text_at_original_paths(
    wrong,
    monkeypatch,
):
    here = "/body/p[1]/r[1]"
    other = "/body/p[2]/r[1]"
    readback = {
        "elsewhere": _query((other, "已经验收")),
        "partial": _query((here, "验收")),
        "no_readback": {"ok": False, "error": "timed out"},
    }[wrong]
    run = AsyncMock(side_effect=[_query((here, "已经测试")), readback])
    seen = []

    async def mutate(*args):
        cmd = Path(args[-1])
        seen.append(cmd)
        assert json.loads(cmd.read_text(encoding="utf-8")) == [
            {"command": "set", "path": here, "props": {"text": "已经验收"}},
        ]
        return {"ok": True, "saved": True}

    monkeypatch.setattr(office, "_run_officecli", run)
    monkeypatch.setattr(office, "_run_officecli_mutation", mutate)
    result = _unpack(
        await office.office_replace_text("report.docx", "测试", "验收"),
    )
    assert not result["ok"] and result["saved"]
    assert result["error_code"] == "OFFICE_REPLACE_UNVERIFIED"
    assert result["verification"]["unverified_paths"] == [here]
    assert result["change"]["replaced_count"] == 0
    assert not seen[0].exists()
