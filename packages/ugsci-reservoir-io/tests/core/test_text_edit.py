# -*- coding: utf-8 -*-
"""Model text changes must preserve bytes outside their declared scope."""

from __future__ import annotations

import codecs
from pathlib import Path
from typing import NotRequired, TypedDict

import pytest

from ugsci_reservoir_io import (
    LineScope,
    Format,
    ReservoirIO,
    ReservoirIOError,
    TextEdit,
    patch_document,
)
from ugsci_reservoir_io.storage import sha256_file


class PatchOptions(TypedDict):
    format: Format | str
    expected_sha256: str
    edits: list[TextEdit]
    allowed_lines: NotRequired[list[LineScope]]
    dry_run: NotRequired[bool]


@pytest.mark.parametrize("bom", [b"", codecs.BOM_UTF8])
def test_patch_preserves_bom_crlf_and_untouched_content(
    tmp_path: Path,
    bom: bytes,
) -> None:
    source = tmp_path / "模型.DATA"
    raw = (
        bom
        + "RUNSPEC\r\n-- 原始备注\r\nVALUE\r\n10 /\r\nUNKNOWN\r\n99 /\r\n".encode()
    )
    source.write_bytes(raw)
    target = tmp_path / "方案.DATA"
    kwargs: PatchOptions = {
        "format": "eclipse-deck",
        "expected_sha256": sha256_file(source),
        "edits": [TextEdit(old_text="VALUE\n10 /", new_text="VALUE\n15 /")],
        "allowed_lines": [LineScope(start=3, end=4)],
    }
    preview = patch_document(source, target, **kwargs)
    assert preview.dry_run and not preview.applied and not target.exists()
    assert "15 /" in preview.diff
    kwargs["dry_run"] = False
    result = patch_document(source, target, **kwargs)
    assert result.applied and result.validation.valid
    assert target.read_bytes() == raw.replace(b"10 /", b"15 /")
    assert source.read_bytes() == raw


@pytest.mark.parametrize("failure", ["stale", "count", "scope", "overlap"])
def test_unsafe_edits_fail_without_creating_output(
    tmp_path: Path,
    failure: str,
) -> None:
    source = tmp_path / "base.dat"
    source.write_bytes(b"** CMG example\nVALUE 10\nOTHER 10\n")
    edits = [TextEdit(old_text="VALUE 10", new_text="VALUE 20")]
    kwargs: PatchOptions = {
        "format": "cmg-deck",
        "expected_sha256": sha256_file(source),
        "edits": edits,
        "dry_run": False,
    }
    if failure == "stale":
        kwargs["expected_sha256"] = "0" * 64
    elif failure == "count":
        kwargs["edits"] = [TextEdit(old_text="10", new_text="20")]
    elif failure == "scope":
        kwargs["allowed_lines"] = [LineScope(start=3, end=3)]
    else:
        kwargs["edits"] = edits + [TextEdit(old_text="VALUE", new_text="NEW")]
    with pytest.raises(ReservoirIOError):
        patch_document(source, tmp_path / "output.dat", **kwargs)
    assert not (tmp_path / "output.dat").exists()
    assert b"VALUE 10" in source.read_bytes()


def test_in_place_patch_requires_explicit_overwrite_and_matching_hash(
    tmp_path: Path,
) -> None:
    source = tmp_path / "case.DATA"
    source.write_bytes(b"RUNSPEC\nVALUE 10\n")
    kwargs: PatchOptions = {
        "format": "eclipse-deck",
        "expected_sha256": sha256_file(source),
        "edits": [TextEdit(old_text="VALUE 10", new_text="VALUE 20")],
        "dry_run": False,
    }
    with pytest.raises(ReservoirIOError, match="overwrite"):
        patch_document(source, source, **kwargs)
    patch_document(source, source, overwrite=True, **kwargs)
    assert b"VALUE 20" in source.read_bytes()
    with pytest.raises(ReservoirIOError, match="changed"):
        patch_document(source, source, overwrite=True, **kwargs)


def test_validator_ignores_comments_and_reports_missing_include(
    tmp_path: Path,
) -> None:
    source = tmp_path / "case.DATA"
    source.write_text(
        (
            "-- INCLUDE 'ignored.inc' /\nINCLUDE\n 'present.inc' /\nINCLUDE"
            " 'missing.inc' /\n"
        ),
        encoding="utf-8",
    )
    (tmp_path / "present.inc").write_text("PORO\n0.2 /\n", encoding="utf-8")
    report = ReservoirIO().validate(
        source,
        format="eclipse-deck",
        kind="document",
    )
    assert not report.valid
    errors = [issue for issue in report.issues if issue.severity == "error"]
    assert len(errors) == 1 and "missing.inc" in errors[0].message
    assert report.native_simulator_check == "not_run"


def test_modified_include_is_validated_before_commit(tmp_path: Path) -> None:
    source = tmp_path / "case.DATA"
    source.write_text("RUNSPEC\n", encoding="utf-8")
    with pytest.raises(ReservoirIOError, match="structural"):
        patch_document(
            source,
            tmp_path / "bad.DATA",
            format="eclipse-deck",
            expected_sha256=sha256_file(source),
            dry_run=False,
            edits=[
                TextEdit(
                    old_text="RUNSPEC",
                    new_text="RUNSPEC\nINCLUDE 'missing.inc' /\n",
                ),
            ],
        )
    assert not (tmp_path / "bad.DATA").exists()


def test_patch_preserves_legacy_chinese_encoding(tmp_path: Path) -> None:
    source = tmp_path / "legacy.dat"
    raw = "** 中文备注\r\nPERMI ALL\r\n100\r\n".encode("gbk")
    source.write_bytes(raw)
    target = tmp_path / "updated.dat"
    result = patch_document(
        source,
        target,
        format="cmg-deck",
        encoding="gbk",
        expected_sha256=sha256_file(source),
        edits=[TextEdit(old_text="100", new_text="120")],
        dry_run=False,
    )
    assert result.applied and target.read_bytes() == raw.replace(
        b"100",
        b"120",
    )
