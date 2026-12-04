# -*- coding: utf-8 -*-
"""Exercise process/protocol failure handling without a commercial rule corpus.

The tiny worker below is a protocol fixture, not a simulated ECL parser. Actual
diagnostic behavior is tested separately against the user's external deckcheck.
"""

from __future__ import annotations

from pathlib import Path
from typing import Literal

import pytest

from ugsci_reservoir_io import (
    DeckCheckBackend,
    DeckCheckOptions,
    ReservoirIO,
    ReservoirIOError,
)
from ugsci_reservoir_io.agent import AgentTools
from ugsci_reservoir_io.checkers._dependencies import source_manifest


def worker(tmp_path: Path, body: str) -> tuple[DeckCheckBackend, Path]:
    directory = tmp_path / "checker"
    directory.mkdir()
    (directory / "keyword-sections.csv").write_text(
        "keyword\n",
        encoding="utf-8",
    )
    header = """import json, sys, time
from pathlib import Path
source = Path(sys.argv[1])
payload = {
    "deck": str(source), "version": "both", "errors": [], "warnings": [],
    "notes": [], "sections": {}, "keywords": {}, "includes": [],
    "layers": {"L1": "ok", "L2": "ok", "L3": "ok"},
}
"""
    (directory / "deckcheck.py").write_text(header + body, encoding="utf-8")
    source = tmp_path / "模型.DATA"
    source.write_bytes(b"RUNSPEC\r\nOIL\r\n")
    return DeckCheckBackend(directory), source


@pytest.mark.parametrize(
    ("body", "code"),
    [
        ("print('not JSON')", "checker_protocol_error"),
        ("print(json.dumps({}))", "checker_protocol_error"),
        (
            "payload['version'] = '300'; print(json.dumps(payload))",
            "checker_protocol_error",
        ),
        (
            "payload['deck'] = 'another.DATA'; print(json.dumps(payload))",
            "checker_protocol_error",
        ),
        ("print(json.dumps(payload)); sys.exit(1)", "checker_protocol_error"),
        ("print('failure', file=sys.stderr); sys.exit(2)", "checker_failed"),
        (
            (
                "payload['includes'] = ['unexpected.INC'];"
                " print(json.dumps(payload))"
            ),
            "checker_protocol_error",
        ),
        ("sys.stdout.buffer.write(bytes([255]))", "checker_protocol_error"),
    ],
)
def test_faults_never_become_clean_reports(
    tmp_path: Path,
    body: str,
    code: str,
) -> None:
    backend, source = worker(tmp_path, body)
    response = AgentTools(tmp_path, ReservoirIO(checker=backend)).call(
        "reservoir_check_deck",
        {"path": source.name, "format": "eclipse-deck"},
    )
    assert not response["ok"]
    assert response["error"]["code"] == code


def test_timeout_and_output_limits_kill_the_worker(tmp_path: Path) -> None:
    backend, source = worker(tmp_path, "time.sleep(10)")
    backend.timeout_seconds = 0.2
    with pytest.raises(ReservoirIOError, match="time limit") as failure:
        backend.check(source)
    assert failure.value.code == "checker_timeout"
    (backend.tool_directory / "deckcheck.py").write_text(
        "print('x' * 10000)",
        encoding="utf-8",
    )
    backend.timeout_seconds = 10
    backend.max_output_bytes = 1024
    with pytest.raises(ReservoirIOError) as failure:
        backend.check(source)
    assert failure.value.code == "checker_output_limit"


@pytest.mark.parametrize(
    "target",
    ["source", "Path(__file__).with_name('keyword-sections.csv')"],
)
def test_source_or_rule_mutations_invalidate_results(
    tmp_path: Path,
    target: str,
) -> None:
    backend, source = worker(
        tmp_path,
        f"{target}.write_text('changed'); print(json.dumps(payload))",
    )
    with pytest.raises(ReservoirIOError) as failure:
        backend.check(source)
    assert failure.value.code == "revision_conflict"


def test_partial_layers_and_raw_diagnostics_survive_normalization(
    tmp_path: Path,
) -> None:
    body = """payload["layers"]["L2"] = "unavailable (missing rule file)"
payload["notes"] = [
    {
        "level": "INFO",
        "code": "CHECKS_UNAVAILABLE",
        "line": 0,
        "file": str(source),
        "message": "missing rule file",
        "future_field": "retained",
    }
]
print(json.dumps(payload))
"""
    backend, source = worker(tmp_path, body)
    report = backend.check(source)
    assert report.execution_status == "degraded"
    assert report.info_count == 1 and report.error_count == 0
    assert report.issues[0].line is None
    assert report.raw["notes"][0]["future_field"] == "retained"
    assert report.native_simulator_check == "not_run"
    assert any(asset.sha256 is None for asset in report.tool_files)


def test_error_exit_is_a_successful_diagnostic_and_agent_preview_is_bounded(
    tmp_path: Path,
) -> None:
    body = """payload["errors"] = [
    {
        "level": "ERROR",
        "code": "TEST",
        "line": 2,
        "file": str(source),
        "message": "protocol fixture",
    }
] * 3
print(json.dumps(payload))
sys.exit(1)
"""
    backend, source = worker(tmp_path, body)
    result = AgentTools(tmp_path, ReservoirIO(checker=backend)).call(
        "reservoir_check_deck",
        {"path": source.name, "format": "eclipse-deck", "max_issues": 1},
    )
    assert result["ok"]
    report = result["result"]
    assert report["error_count"] == report["total_issues"] == 3
    assert report["truncated"] and len(report["issues"]) == 1
    assert "raw" not in report and "valid" not in report


def test_missing_configuration_and_unsupported_formats_are_explicit(
    tmp_path: Path,
) -> None:
    request = {"path": "case.DATA", "format": "eclipse-deck"}
    assert (
        AgentTools(tmp_path).call("reservoir_check_deck", request)["error"][
            "code"
        ]
        == "backend_unavailable"
    )
    backend = DeckCheckBackend(tmp_path / "missing")
    tools = AgentTools(tmp_path, ReservoirIO(checker=backend))
    assert (
        tools.call("reservoir_check_deck", request)["error"]["code"]
        == "backend_unavailable"
    )
    request["format"] = "cmg-deck"
    assert (
        tools.call("reservoir_check_deck", request)["error"]["code"]
        == "unsupported_format"
    )
    request["tool_directory"] = str(tmp_path)
    assert (
        tools.call("reservoir_check_deck", request)["error"]["code"]
        == "invalid_arguments"
    )


@pytest.mark.parametrize(
    "record",
    [
        "'../outside.INC' /",
        "'local.INC' '../outside.INC' /",
        "../outside.INC /",
    ],
)
def test_include_escape_is_rejected_before_the_process_runs(
    tmp_path: Path,
    record: str,
) -> None:
    backend, source = worker(
        tmp_path,
        "raise RuntimeError('must not execute')",
    )
    project = tmp_path / "project"
    project.mkdir()
    source = project / source.name
    source.write_text("RUNSPEC\nINCLUDE\n" + record, encoding="utf-8")
    with pytest.raises(ReservoirIOError) as failure:
        backend.check(source, workspace=project)
    # The scanner conservatively rejects even bare '..' directory references.
    assert failure.value.code == "path_outside_workspace"


def test_nested_include_policies_and_quoted_names_have_distinct_manifests(
    tmp_path: Path,
) -> None:
    (tmp_path / "sub").mkdir()
    source = tmp_path / "case.DATA"
    source.write_text(
        "INCLUDE 'sub/first.INC' / -- comment\n",
        encoding="utf-8",
    )
    (tmp_path / "sub" / "first.INC").write_text(
        "INCLUDE\n 'O''Brien--井.INC' /\n",
        encoding="utf-8",
    )
    for directory in (tmp_path, tmp_path / "sub"):
        (directory / "O'Brien--井.INC").write_text("OIL\n", encoding="utf-8")
    policies: tuple[tuple[Literal["deck", "file"], Path], ...] = (
        ("deck", tmp_path),
        ("file", tmp_path / "sub"),
    )
    for policy, directory in policies:
        manifest = source_manifest(
            source,
            workspace=tmp_path,
            include_base=policy,
            expand_includes=True,
        )
        assert set(manifest) == {
            source,
            tmp_path / "sub" / "first.INC",
            directory / "O'Brien--井.INC",
        }


def test_no_include_policy_is_explicit_and_does_not_read_dependencies(
    tmp_path: Path,
) -> None:
    backend, source = worker(tmp_path, "print(json.dumps(payload))")
    source.write_text("INCLUDE '../outside.INC' /\n", encoding="utf-8")
    backend.options = DeckCheckOptions(expand_includes=False)
    report = backend.check(source, workspace=tmp_path)
    assert report.execution_status == "degraded"
    assert len(report.source_files) == 1
    assert report.options["expand_includes"] is False


@pytest.mark.parametrize(
    ("content", "code"),
    [
        (b"INCLUDE 'no-close.INC'", "unsupported_include"),
        (b"INCLUDE '$MODEL/x.INC' /", "unresolved_include"),
        ("井".encode("gbk"), "unsupported_encoding"),
    ],
)
def test_unbounded_or_unreadable_sources_fail_explicitly(
    tmp_path: Path,
    content: bytes,
    code: str,
) -> None:
    backend, source = worker(
        tmp_path,
        "raise RuntimeError('must not execute')",
    )
    source.write_bytes(content)
    with pytest.raises(ReservoirIOError) as failure:
        backend.check(source, workspace=tmp_path)
    assert failure.value.code == code
