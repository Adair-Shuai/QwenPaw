# -*- coding: utf-8 -*-
"""Companion manifests are checked before loading an optional native reader."""

from pathlib import Path

import pytest

from ugsci_reservoir_io import ReservoirIOError
from ugsci_reservoir_io.agent import AgentTools
from ugsci_reservoir_io.dependencies import deck_dependencies


def test_nested_include_manifest_and_cycle_detection(tmp_path: Path) -> None:
    main = tmp_path / "case.DATA"
    first = tmp_path / "first.inc"
    second = tmp_path / "second.inc"
    main.write_text("INCLUDE\n'first.inc' /\n")
    first.write_text("-- INCLUDE 'ignored.inc' /\nINCLUDE 'second.inc' /\n")
    second.write_text("PORO\n4*0.2 /\n")
    assert deck_dependencies(main) == [main, first, second]
    second.write_text("INCLUDE 'case.DATA' /\n")
    with pytest.raises(ReservoirIOError, match="cycle"):
        deck_dependencies(main)


def test_agent_rejects_external_include_before_backend_import(
    tmp_path: Path,
) -> None:
    workspace = tmp_path / "workspace"
    workspace.mkdir()
    (tmp_path / "outside.inc").write_text("SWOF\n0.2 0 1 0 /\n")
    (workspace / "case.DATA").write_text("INCLUDE '../outside.inc' /\n")
    result = AgentTools(workspace).call(
        "reservoir_read",
        {
            "path": "case.DATA",
            "format": "eclipse-table",
            "kind": "table",
            "options": {"table_type": "satfunc"},
        },
    )
    assert not result["ok"]
    assert result["error"]["code"] == "path_outside_workspace"


def test_unresolved_variable_include_is_explicitly_rejected(
    tmp_path: Path,
) -> None:
    main = tmp_path / "case.DATA"
    main.write_text("INCLUDE '$MODEL/props.inc' /\n")
    with pytest.raises(ReservoirIOError, match="variable-based"):
        deck_dependencies(main)


def test_nested_paths_are_relative_to_top_level_deck(tmp_path: Path) -> None:
    (tmp_path / "sub").mkdir()
    main = tmp_path / "case.DATA"
    first = tmp_path / "sub" / "first.inc"
    second = tmp_path / "second.inc"
    main.write_text("INCLUDE 'sub/first.inc' /\n")
    first.write_text("INCLUDE 'second.inc' /\n")
    second.write_text("PORO\n0.2 /\n")
    assert deck_dependencies(main) == [main, first, second]


def test_deck_embedded_code_is_never_passed_to_parser(tmp_path: Path) -> None:
    main = tmp_path / "case.DATA"
    main.write_text(
        "PYINPUT\nraise RuntimeError('must never execute')\nENDPY\n",
    )
    with pytest.raises(ReservoirIOError, match="PYINPUT"):
        deck_dependencies(main)
