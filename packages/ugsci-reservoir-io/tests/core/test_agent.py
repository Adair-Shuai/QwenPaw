# -*- coding: utf-8 -*-
"""Exercise the real JSON dispatcher and subprocess CLI."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

from ugsci_reservoir_io.agent import AgentTools


def test_tools_can_create_read_and_convert_table(tmp_path: Path) -> None:
    tools = AgentTools(tmp_path)
    output = tools.call(
        "reservoir_write",
        {
            "path": "table.json",
            "format": "table-json",
            "data": {
                "kind": "table",
                "columns": ["WELL", "BHP"],
                "rows": [["P1", 120.0], ["P2", 125.0]],
                "metadata": {"units": {"BHP": "bar"}},
            },
        },
    )
    assert output["ok"], output
    preview = tools.call(
        "reservoir_read",
        {
            "path": "table.json",
            "format": "table-json",
            "kind": "table",
            "preview_rows": 1,
        },
    )
    assert preview["ok"] and preview["result"]["truncated"]
    assert len(preview["result"]["preview"]) == 1
    result = tools.call(
        "reservoir_convert",
        {
            "source": "table.json",
            "destination": "table.csv",
            "source_format": "table-json",
            "target_format": "csv",
            "kind": "table",
            "write_options": {"allow_lossy": True},
        },
    )
    assert result["ok"] and result["result"]["verified"], result
    assert result["result"]["metadata"]["units"] == {"BHP": "bar"}


@pytest.mark.parametrize(
    "arguments",
    [{"path": "../outside"}, {"path": "x", "invented": 1}],
)
def test_agent_rejects_path_escape_and_unknown_arguments(
    tmp_path: Path,
    arguments,
) -> None:
    result = AgentTools(tmp_path).call("reservoir_inspect", arguments)
    assert not result["ok"]
    assert result["error"]["code"] in {
        "path_outside_workspace",
        "invalid_arguments",
    }


def test_cli_outputs_one_json_object_and_propagates_failure(
    tmp_path: Path,
) -> None:
    command = [
        sys.executable,
        "-m",
        "ugsci_reservoir_io",
        "--workspace",
        str(tmp_path),
    ]
    success = subprocess.run(
        command,
        input=json.dumps({"tool": "reservoir_capabilities", "arguments": {}}),
        text=True,
        capture_output=True,
        check=False,
    )
    assert success.returncode == 0, success.stderr
    assert json.loads(success.stdout)["ok"]
    failure = subprocess.run(
        command,
        input=json.dumps({"tool": "missing", "arguments": {}}),
        text=True,
        capture_output=True,
        check=False,
    )
    assert failure.returncode == 1
    assert json.loads(failure.stdout)["error"]["code"] == "unknown_tool"


def test_schema_has_discriminated_write_payload_and_no_extra_fields() -> None:
    schemas = {
        item["name"]: item["inputSchema"] for item in AgentTools.schemas()
    }
    assert len(schemas) == 8
    assert (
        schemas["reservoir_write"]["properties"]["data"]["discriminator"][
            "propertyName"
        ]
        == "kind"
    )
    assert schemas["reservoir_patch"]["additionalProperties"] is False
    assert (
        schemas["reservoir_patch"]["properties"]["dry_run"]["default"] is True
    )
    assert set(schemas["reservoir_check_deck"]["properties"]) == {
        "path",
        "format",
        "max_issues",
    }
    assert schemas["reservoir_check_deck"]["additionalProperties"] is False


def test_agent_patch_uses_real_revision_and_reports_diff(
    tmp_path: Path,
) -> None:
    source = tmp_path / "case.DATA"
    source.write_text("RUNSPEC\nVALUE 10\n", encoding="utf-8")
    tools = AgentTools(tmp_path)
    inspected = tools.call("reservoir_inspect", {"path": "case.DATA"})
    result = tools.call(
        "reservoir_patch",
        {
            "source": "case.DATA",
            "destination": "edited.DATA",
            "format": "eclipse-deck",
            "expected_sha256": inspected["result"]["sha256"],
            "edits": [{"old_text": "VALUE 10", "new_text": "VALUE 20"}],
            "dry_run": False,
        },
    )
    assert result["ok"] and result["result"]["applied"], result
    assert "+VALUE 20" in result["result"]["diff"]
    assert "VALUE 10" in source.read_text()


def test_cli_accepts_explicit_stdin_and_unicode(tmp_path: Path) -> None:
    request = {
        "tool": "reservoir_write",
        "arguments": {
            "path": "中文井.json",
            "format": "table-json",
            "data": {"kind": "table", "columns": ["WELL"], "rows": [["井一"]]},
        },
    }
    process = subprocess.run(
        [
            sys.executable,
            "-m",
            "ugsci_reservoir_io",
            "--workspace",
            str(tmp_path),
            "--request",
            "-",
        ],
        input=json.dumps(request, ensure_ascii=False),
        encoding="utf-8",
        capture_output=True,
        check=False,
    )
    assert process.returncode == 0, process.stderr
    response = json.loads(process.stdout)
    assert response["ok"] and response["result"]["verified"]
    assert (tmp_path / "中文井.json").exists()
