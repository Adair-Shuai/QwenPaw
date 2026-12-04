# -*- coding: utf-8 -*-
"""Real external deckcheck checks; this profile fails if the backend is absent.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from ugsci_reservoir_io import DeckCheckBackend, DeckCheckOptions, ReservoirIO
from ugsci_reservoir_io.agent import AgentTools
from ugsci_reservoir_io.storage import sha256_file

pytestmark = pytest.mark.integration


@pytest.fixture(name="tool_directory")
def tool_directory_fixture() -> Path:
    value = os.environ.get("UGSCI_DECKCHECK_DIR")
    if not value:
        pytest.fail(
            "Set UGSCI_DECKCHECK_DIR to the actual external deckcheck"
            " directory.",
        )
    assert value is not None
    directory = Path(value).resolve()
    assert (directory / "deckcheck.py").is_file(), directory
    return directory


@pytest.fixture(name="io")
def io_fixture(tool_directory: Path) -> ReservoirIO:
    return ReservoirIO(
        checker=DeckCheckBackend(
            tool_directory,
            options=DeckCheckOptions(simulator="100"),
        ),
    )


def test_real_checker_preserves_bom_unicode_and_fingerprints(
    tmp_path: Path,
    io: ReservoirIO,
) -> None:
    source = tmp_path / "中文模型.DATA"
    source.write_bytes(
        (
            b"\xef\xbb\xbfRUNSPEC\r\nOIL\r\nWATER\r\nDIMENS\r\n 1 1 1"
            b" /\r\nGRID\r\nPORO\r\n 0.2 /\r\n"
        ),
    )
    before = source.read_bytes()
    report = io.check_deck(source, format="eclipse-deck", workspace=tmp_path)
    assert report.error_count == report.warning_count == 0, report.model_dump()
    assert report.execution_status == "completed"
    assert (
        report.purpose == "advisory"
        and report.native_simulator_check == "not_run"
    )
    assert report.source_files[0].sha256 == sha256_file(source)
    assert len(report.tool_files) == 6 and all(
        asset.sha256 for asset in report.tool_files
    )
    assert source.read_bytes() == before


def test_actual_keyword_error_and_field_warning_have_locations(
    tmp_path: Path,
    io: ReservoirIO,
) -> None:
    source = tmp_path / "case.DATA"
    source.write_text(
        (
            "RUNSPEC\nPORO\n 0.2 /\nSCHEDULE\nWELSPECS\n 'W1' 'G1' 1 1 1* OILL"
            " /\n/\n"
        ),
        encoding="utf-8",
    )
    report = io.check_deck(source, format="eclipse-deck")
    wrong_section = next(i for i in report.issues if i.code == "WRONG_SECTION")
    assert wrong_section.severity == "error" and wrong_section.line == 2
    assert wrong_section.file == str(source)
    typo = next(i for i in report.issues if i.code == "ENUM_TYPO")
    assert typo.severity == "warning" and typo.file == str(source)
    assert report.error_count > 0 and report.warning_count > 0


def test_same_line_records_in_two_includes_keep_the_second_warning(
    tmp_path: Path,
    io: ReservoirIO,
) -> None:
    source = tmp_path / "case.DATA"
    source.write_text(
        "SCHEDULE\nINCLUDE\n 'a.INC' 'b.INC' /\n",
        encoding="utf-8",
    )
    for name, phase in (("a", "OIL"), ("b", "OILL")):
        (tmp_path / f"{name}.INC").write_text(
            f"WELSPECS\n 'W{name}' 'G1' 1 1 1* {phase} /\n/\n",
            encoding="utf-8",
        )
    report = io.check_deck(source, format="eclipse-deck", workspace=tmp_path)
    typo = next(i for i in report.issues if i.code == "ENUM_TYPO")
    assert typo.file == str(tmp_path / "b.INC")
    assert len(report.source_files) == 3
    assert set(report.raw["includes"]) == {
        str(tmp_path / "a.INC"),
        str(tmp_path / "b.INC"),
    }


@pytest.mark.parametrize("mode", ["missing", "cycle"])
def test_include_failures_are_deck_diagnostics(
    tmp_path: Path,
    io: ReservoirIO,
    mode: str,
) -> None:
    source = tmp_path / "case.DATA"
    name = "absent.INC" if mode == "missing" else source.name
    source.write_text(f"RUNSPEC\nINCLUDE\n '{name}' /\n", encoding="utf-8")
    result = AgentTools(tmp_path, io).call(
        "reservoir_check_deck",
        {"path": source.name, "format": "eclipse-deck"},
    )
    assert result["ok"], result
    code = "MISSING_INCLUDE" if mode == "missing" else "INCLUDE_CYCLE"
    assert code in {issue["code"] for issue in result["result"]["issues"]}
    assert result["result"]["error_count"] > 0


@pytest.mark.parametrize("policy", ["file", "deck"])
def test_real_nested_include_base_is_honored(
    tmp_path: Path,
    tool_directory: Path,
    policy: str,
) -> None:
    (tmp_path / "sub").mkdir()
    source = tmp_path / "case.DATA"
    source.write_text("GRID\nINCLUDE\n 'sub/first.INC' /\n", encoding="utf-8")
    (tmp_path / "sub" / "first.INC").write_text(
        "INCLUDE\n 'leaf.INC' /\n",
        encoding="utf-8",
    )
    (tmp_path / "leaf.INC").write_text("PORO\n 0.2 /\n", encoding="utf-8")
    (tmp_path / "sub" / "leaf.INC").write_text(
        "PERMX\n 100 /\n",
        encoding="utf-8",
    )
    backend = DeckCheckBackend(
        tool_directory,
        options=DeckCheckOptions(simulator="100", include_base=policy),
    )
    report = backend.check(source, workspace=tmp_path)
    assert report.error_count == 0
    keywords = report.raw["keywords"]
    assert ("PORO" in keywords) is (policy == "deck")
    assert ("PERMX" in keywords) is (policy == "file")


def test_real_missing_rule_layers_are_reported(
    tmp_path: Path,
    tool_directory: Path,
) -> None:
    partial = tmp_path / "partial-tool"
    partial.mkdir()
    for name in ("deckcheck.py", "keyword-sections.csv"):
        shutil.copy2(tool_directory / name, partial / name)
    source = tmp_path / "case.DATA"
    source.write_text("RUNSPEC\nOIL\n", encoding="utf-8")
    report = DeckCheckBackend(partial).check(source, workspace=tmp_path)
    assert report.execution_status == "degraded"
    assert report.layers["L2"].startswith("unavailable")
    assert report.layers["L3"].startswith("unavailable")
    assert report.info_count >= 2
    assert {i.code for i in report.issues} == {"CHECKS_UNAVAILABLE"}


def test_agent_patch_then_actual_checker_finds_introduced_error(
    tmp_path: Path,
    io: ReservoirIO,
) -> None:
    source = tmp_path / "source.DATA"
    source.write_text("GRID\nPORO\n 0.2 /\n", encoding="utf-8")
    tools = AgentTools(tmp_path, io)
    original_hash = sha256_file(source)
    result = tools.call(
        "reservoir_patch",
        {
            "source": source.name,
            "destination": "candidate.DATA",
            "format": "eclipse-deck",
            "expected_sha256": original_hash,
            "edits": [{"old_text": "GRID", "new_text": "RUNSPEC"}],
            "dry_run": False,
        },
    )
    assert result["ok"], result
    checked = tools.call(
        "reservoir_check_deck",
        {"path": "candidate.DATA", "format": "eclipse-deck"},
    )
    assert checked["ok"] and checked["result"]["error_count"] > 0
    assert any(
        i["code"] == "WRONG_SECTION" for i in checked["result"]["issues"]
    )
    assert sha256_file(source) == original_hash


def test_cli_passes_host_configuration_and_preserves_json(
    tmp_path: Path,
    tool_directory: Path,
) -> None:
    source = tmp_path / "井组.DATA"
    source.write_text("RUNSPEC\nOIL\n", encoding="utf-8")
    process = subprocess.run(
        [
            sys.executable,
            "-m",
            "ugsci_reservoir_io",
            "--workspace",
            str(tmp_path),
            "--deckcheck-dir",
            str(tool_directory),
            "--deckcheck-family",
            "100",
        ],
        input=json.dumps(
            {
                "tool": "reservoir_check_deck",
                "arguments": {
                    "path": source.name,
                    "format": "eclipse-deck",
                },
            },
            ensure_ascii=False,
        ),
        encoding="utf-8",
        capture_output=True,
        check=False,
    )
    assert process.returncode == 0, process.stderr
    result = json.loads(process.stdout)
    assert result["ok"] and result["result"]["execution_status"] == "completed"
    assert result["result"]["options"]["simulator"] == "100"
    assert result["result"]["source_files"][0]["path"] == str(source)
