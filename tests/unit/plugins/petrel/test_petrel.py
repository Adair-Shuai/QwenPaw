"""Regression coverage for Petrel forms, direct tools and transport invariants."""

import asyncio
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from agentscope.message import ToolResultState
from agentscope.tool import FunctionTool

from plugins.bundle.petrel import catalog, client, tools
from plugins.bundle.petrel.operations import OPERATIONS, prepare

ROOT = Path(__file__).resolve().parents[4]
NATIVE = ROOT / "integrations/petrel"
PLANE = {
    "name": "校验面",
    "nx": 5,
    "ny": 9,
    "x0": 0,
    "y0": 10,
    "z0": -500,
    "dx": 10,
    "dy": 20,
}


def invoke(function, *args, **kwargs):
    chunk = asyncio.run(function(*args, **kwargs))
    value = json.loads(chunk.content[0].text)
    assert (chunk.state == ToolResultState.SUCCESS) == value["ok"]
    return value


def test_partial_form_never_submits_and_preserves_fields(monkeypatch):
    def forbidden(*args):
        raise AssertionError("unreviewed request")

    monkeypatch.setattr(client, "request", forbidden)
    body = invoke(tools.petrel_prepare, "surfaces.plane", dict(PLANE, dx=-1))
    form = body["result"]
    assert form["missing"] == ["project"]
    assert form["values"]["z0"] == -500
    assert form["values"]["dz_di"] == 0
    assert not form["valid"] and not form["executed"] and "dx" in form["errors"]
    assert (
        "dx"
        in invoke(tools.petrel_surfaces_plane, **dict(PLANE, dx=0))["error"]["errors"]
    )
    assert not invoke(tools.petrel_prepare, "arbitrary.method", {})["ok"]
    assert not invoke(tools.petrel_properties_derive, "id", "new", 1, 0, "")["ok"]


def test_genui_forms_send_only_for_review(monkeypatch):
    from plugins.bundle.ugsci.genui.schema import validate_ui_tree

    for op in OPERATIONS:
        body = invoke(tools.petrel_prepare, op, {"project": "SESSION-TOKEN"})
        if len(OPERATIONS[op].fields()) == 1:
            assert "ui_tree" not in body
            continue
        tree = validate_ui_tree(body["ui_tree"])
        assert "SESSION-TOKEN" not in json.dumps(tree)
        props = tree["root"]["props"]
        assert props["action"]["type"] == "submit_form"
        assert "不要执行" in props["action"]["payload"]["content"]
        fields = {c["props"]["name"]: c for c in tree["root"]["children"]}
        assert set(fields) == set(OPERATIONS[op].params)
        if op == "surfaces.plane":
            assert fields["nx"]["props"]["min"] == 2
            assert "value" not in fields["x0"]["props"]
            assert fields["dz_di"]["props"]["value"] == 0

    def describe(op, values, project):
        assert op == "steps.describe"
        return {
            "ok": True,
            "result": {
                "step": "GetSurfaceArea",
                "can_bind": True,
                "fields": [
                    {"name": "Surface", "output": False, "format": "object_id"},
                    {"name": "In3D", "output": False, "format": "boolean"},
                    {"name": "Result", "output": True, "format": "number"},
                ],
            },
        }

    monkeypatch.setattr(client, "request", describe)
    body = invoke(tools.petrel_steps_describe, "GetSurfaceArea")
    root = validate_ui_tree(body["ui_tree"])["root"]
    assert [c["kind"] for c in root["children"]] == ["Input", "Select"]
    assert root["children"][1]["props"]["options"] == ["true", "false"]
    assert "petrel_steps_validate" in root["props"]["action"]["payload"]["content"]


def test_companion_archive_matches_registration(tmp_path):
    from unittest.mock import Mock
    from zipfile import ZipFile

    from integrations.petrel import offline_catalog
    from integrations.petrel.build_extension import FILES, build
    from plugins.bundle.petrel.plugin import plugin

    # Check the real registry, including auxiliary tools without an operation.
    # A catalog assembled from its own list alone cannot detect stale entries.
    api = Mock()
    plugin.register(api)
    registered = [c.kwargs["tool_name"] for c in api.register_tool.call_args_list]
    assert len(registered) == len(set(registered))
    actions = {"petrel_" + op.replace(".", "_") for op in OPERATIONS}
    assert set(registered) == actions | offline_catalog.OTHER.keys()
    assert set(offline_catalog.titles()) == set(OPERATIONS)
    assert all(offline_catalog.OTHER.values())

    archive = build(tmp_path)
    with ZipFile(archive) as z:
        assert set(z.namelist()) == set(FILES)
        manifest = json.loads(z.read("plugin.json"))
        assert manifest["id"] == "petrel" and manifest["type"] == "general"
        assert manifest["entry"]["backend"] in z.namelist()
        assert not manifest["dependencies"]
        assert manifest["entry"]["frontend"] == "ui/dist/index.js"
        assert "离线试算" in z.read(manifest["entry"]["frontend"]).decode("utf-8")
        assert {"studio.py", "router.py", "pipeline.py"} <= set(z.namelist())
        routes = (NATIVE / "CatalogRoutes.cs").read_text(encoding="utf-8-sig")
        assert sorted(json.loads(z.read("native_steps.json"))) == sorted(
            re.findall(r'\{ "(\w+)", r =>', routes)
        )
        assert sum(n.startswith("flows/") for n in z.namelist()) == 4
        assert not any(
            n.endswith((".dll", ".exe", ".pip", ".pyc", ".tsv")) for n in z.namelist()
        )


@pytest.mark.parametrize(
    "bad",
    [
        {"nx": True},
        {"ny": 501},
        {"name": "../bad"},
        {"name": " "},
        {"z0": float("nan")},
        {"x0": float("inf")},
        {"dx": "1"},
        {"unknown": 0},
    ],
)
def test_plane_validation(bad):
    assert not prepare("surfaces.plane", dict(PLANE, project="this", **bad))["valid"]


def test_workflow_bindings_and_command_target(monkeypatch):
    f = lambda b: prepare(
        "workflows.run", {"workflow_id": "w", "bindings": b, "project": "p"}
    )["valid"]
    assert f({"date": {"date": "2024-02-29"}, "in": {"id": "s"}, "n": 0.01, "s": "ok"})
    assert not f({"when": {"date": "2026-02-29"}})
    assert not f({"name": "A", "NAME": "B"})
    assert not f({"v": {"id": "q", "script": 1}})
    calls = []

    def send(op, args, project):
        calls.append((op, args, project))
        return {"ok": True, "project": project, "result": {"supported": True}}

    monkeypatch.setattr(client, "request", send)
    assert invoke(tools.petrel_commands_check, command_id="exact-id")["ok"]
    assert invoke(
        tools.petrel_commands_invoke, command_id="exact-id", project="p", object_id="s"
    )["ok"]
    assert calls == [
        ("commands.check", {"command_id": "exact-id"}, ""),
        ("commands.invoke", {"command_id": "exact-id", "object_id": "s"}, "p"),
    ]


def test_catalog_distinguishes_members_and_types():
    rows = [
        ("A", "", "Assembly", "1"),
        ("A", "P.CaseRunner", "Type", "class"),
        ("A", "P.CaseRunner", "Property", "Boolean CanRun { get; }"),
        ("A", "P.CaseRunner", "Method", "Void Run()"),
        ("B", "", "Assembly", "2"),
        ("B", "X", "Method", "Void Run()"),
    ]
    match = catalog._filter(rows, "CaseRunner Run", "A.dll", 0, 1)
    assert match["total"] == 3 and match["has_more"]
    assert match["items"][0]["kind"] == "Type"
    assert (
        catalog._filter(rows, "CaseRunner CanRun", "", 0, 5)["items"][0]["kind"]
        == "Property"
    )
    assert catalog._filter(rows, "Run()", "", 1, 5)["items"][0]["assembly"] == "B"
    assert not catalog.search("a", "", 0, -10)["ok"]


def test_csharp_python_contract_and_write_authorization():
    cs = (NATIVE / "Operations.cs").read_text(encoding="utf-8-sig")
    methods = set(re.findall(r'(?:case |op == )"([a-z]+\.[a-z]+)"', cs))
    from plugins.bundle.petrel.geology_specs import LOCAL

    assert len(LOCAL) == 9 and not methods.intersection(LOCAL)
    assert methods | {"bridge.info"} | LOCAL == set(OPERATIONS)
    check = cs.split("bool IsMutation(string op)", 1)[1].split("}", 1)[0]
    writes = set(re.findall(r'op == "([^"]+)"', check))
    assert writes == {op for op, spec in OPERATIONS.items() if spec.mutation}
    for op, fn in tools.BRIDGE_TOOLS.items():
        schema = FunctionTool(fn).input_schema
        assert set(schema["properties"]) == set(OPERATIONS[op].fields())
        assert ("project" in schema.get("required", [])) == (op in writes)
    routes = (NATIVE / "CatalogRoutes.cs").read_text(encoding="utf-8-sig")
    assert len(set(re.findall(r'\{ "(\w+)", r =>', routes))) >= 60


def _windows(monkeypatch, pids=(101,)):
    # Replace only the discovery/OS edge. Keep all frame and token checks live.
    from types import SimpleNamespace

    monkeypatch.setattr(client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.setattr(client, "_connected_pids", lambda: list(pids))
    monkeypatch.delenv("UGSCI_PETREL_PID", raising=False)


_UNSAFE_COMMAND = "Slb.Petrel.ResEng.Commands.SplittingAndGroupingSubjectSettingsDialog"
_COMMAND = {"command_id": "Registered.Command"}
_CLEAN = {"open": True, "dirty": False}
_CHECKED = {
    **_COMMAND,
    "supported": False,
    "enabled": True,
    "invoked": False,
    "verified": True,
}


def _command_pipe(monkeypatch, responses):
    """Script only the wire. Keep the actual token, frame and PID checks."""
    _windows(monkeypatch)
    requests = []
    rows = iter(responses)

    def send(pid, data, timeout):
        assert pid == 101
        request = json.loads(data)
        assert request["id"] not in {r["id"] for r in requests}
        requests.append(request)
        value = next(rows)
        if callable(value):
            value = value()
        if isinstance(value, Exception):
            raise value
        token, result = value if isinstance(value, tuple) else ("session", value)
        error = result.get("error")
        return json.dumps(
            {
                "v": 1,
                "id": request["id"],
                "ok": error is None,
                "project": token,
                "result": result,
                "error": error,
            }
        ).encode()

    monkeypatch.setattr(client, "_transact", send)
    return requests


@pytest.mark.parametrize("op", ["commands.check", "commands.invoke"])
def test_unsafe_command_never_reaches_old_bridge_or_earlier_node(monkeypatch, op):
    from plugins.bundle.petrel import pipeline

    requests = _command_pipe(monkeypatch, [])
    params = {"command_id": _UNSAFE_COMMAND}
    steps = [{"op": "project.info"}, {"op": op, "params": params}]
    form = prepare(op, {**params, "project": "session"})
    assert not form["valid"] and "command_id" in form["errors"]
    expected = form["diagnostic"]
    assert expected["code"] == "COMMAND_UNSAFE_PROBE"
    assert expected["target"] == _UNSAFE_COMMAND
    assert expected["retryable"] is False and expected["submitted"] is False
    assert client.request(op, params, "session")["error"] == expected
    assert client._request_once(op, params, "session")["error"] == expected
    fn = getattr(tools, "petrel_" + op.replace(".", "_"))
    assert invoke(fn, **params, project="session")["error"] == expected
    for report in (
        pipeline.plan(steps),
        pipeline.execute(steps, "session", read_only=False),
    ):
        assert not report["ok"] and not report["executed"]
        assert report["error"] == {**expected, "index": 2}
    for name in (_UNSAFE_COMMAND.lower(), " " + _UNSAFE_COMMAND):
        assert (
            client.request(op, {"command_id": name}, "session")["error"]["code"]
            == "COMMAND_UNSAFE_PROBE"
        )
    assert prepare(op, {"command_id": _UNSAFE_COMMAND + "2", "project": "s"})["valid"]
    assert not requests


@pytest.mark.parametrize("op", ["commands.check", "commands.invoke"])
@pytest.mark.parametrize(
    "state",
    [
        {"open": True},
        {"open": True, "dirty": 0},
        {"open": True, "dirty": True},
        {"open": True, "dirty": False, "project_closed": True},
        {"open": True, "dirty": False, "project_info_available": False},
        {"open": True, "dirty": False, "status": "PROJECT_NOT_READY"},
        {"open": True, "dirty": False, "writable": 1},
        {"open": False, "status": "opening"},
        {"open": False, "dirty": True},
    ],
)
def test_command_preflight_requires_verifiable_unmodified_state(monkeypatch, op, state):
    requests = _command_pipe(monkeypatch, [state])
    error = client.request(op, _COMMAND, "session")["error"]
    assert error["code"] == "COMMAND_STATE_UNVERIFIED"
    assert error["target"] == _COMMAND["command_id"]
    assert error["submitted"] is False and error["retryable"] is False
    assert [r["op"] for r in requests] == ["project.info"]


@pytest.mark.parametrize(
    "outcome",
    [
        _CHECKED,
        TimeoutError("lost"),
        client.failure("OCEAN_ERROR", "NullReferenceException", "unknown"),
    ],
)
def test_command_state_change_stops_workflow_even_after_error(monkeypatch, outcome):
    from plugins.bundle.petrel import pipeline

    requests = _command_pipe(monkeypatch, [_CLEAN, outcome, {**_CLEAN, "dirty": True}])
    report = pipeline.execute(
        [{"op": "commands.check", "params": _COMMAND}, {"op": "project.info"}],
        "session",
    )
    assert not report["ok"] and len(report["steps"]) == 1
    error = report["error"]
    assert error["code"] == "COMMAND_STATE_CHANGED" and error["index"] == 1
    assert error["target"] == _COMMAND["command_id"]
    assert error["submitted"] is True and error["retryable"] is False
    assert [r["op"] for r in requests] == [
        "project.info",
        "commands.check",
        "project.info",
    ]
    assert {r["project"] for r in requests} == {"session"}


def test_command_check_pins_pid_and_token_across_project_recheck(monkeypatch):
    requests = _command_pipe(monkeypatch, [_CLEAN, _CHECKED, _CLEAN])
    assert client.request("commands.check", _COMMAND)["result"] == _CHECKED
    assert [r["project"] for r in requests] == ["", "session", "session"]
    assert [r["op"] for r in requests] == [
        "project.info",
        "commands.check",
        "project.info",
    ]
    closed = ("", {"open": False})
    _command_pipe(monkeypatch, [closed, ("", _CHECKED), closed])
    assert client.request("commands.check", _COMMAND)["result"] == _CHECKED
    switched = client.failure("PROJECT_MISMATCH", "changed", "project")
    _command_pipe(monkeypatch, [_CLEAN, _CHECKED, switched])
    error = client.request("commands.check", _COMMAND)["error"]
    assert error["code"] == "COMMAND_STATE_CHANGED"
    requests = _command_pipe(monkeypatch, [_CLEAN, _CHECKED])
    pids = iter([[101], [101, 222], [222]])
    monkeypatch.setattr(client, "_connected_pids", lambda: next(pids))
    error = client.request("commands.check", _COMMAND)["error"]
    assert error["code"] == "COMMAND_STATE_UNVERIFIED"
    assert error["reason"] == "BRIDGE_OFFLINE" and error["retryable"] is False
    assert len(requests) == 2


@pytest.mark.parametrize(
    "result",
    [
        {**_CHECKED, "command_id": "other"},
        {**_CHECKED, "invoked": True},
        {**_CHECKED, "supported": 0},
        {**_CHECKED, "enabled": None},
        {**_CHECKED, "verified": False},
        TimeoutError("lost"),
    ],
)
def test_command_check_rejects_unconfirmed_receipt(monkeypatch, result):
    requests = _command_pipe(monkeypatch, [_CLEAN, result, _CLEAN])
    error = client.request("commands.check", _COMMAND)["error"]
    assert error["code"] == "COMMAND_STATE_UNVERIFIED"
    assert not error["retryable"] and error["submitted"]
    assert len(requests) == 3 and requests[-1]["op"] == "project.info"


def test_command_context_and_invocation_are_distinct(monkeypatch):
    locked = {**_CLEAN, "writable": False}
    requests = _command_pipe(monkeypatch, [locked])
    error = client.request("commands.invoke", _COMMAND, "session")["error"]
    assert error["code"] == "PROJECT_READ_ONLY" and not error["submitted"]
    assert len(requests) == 1
    _command_pipe(monkeypatch, [locked, _CHECKED, {**_CLEAN, "writable": True}])
    error = client.request("commands.check", _COMMAND, "session")["error"]
    assert error["code"] == "COMMAND_STATE_CHANGED"
    unavailable = client.failure("OCEAN_ERROR", "NullReferenceException", "legacy")
    requests = _command_pipe(monkeypatch, [_CLEAN, unavailable, _CLEAN])
    error = invoke(tools.petrel_commands_check, **_COMMAND)["error"]
    assert error["code"] == "COMMAND_CONTEXT_UNAVAILABLE"
    assert error["target"] == _COMMAND["command_id"]
    assert "NullReferenceException" in error["message"] and not error["retryable"]
    assert "commands.invoke" not in {r["op"] for r in requests}
    done = {**_CHECKED, "supported": True, "invoked": True, "verified": False}
    requests = _command_pipe(monkeypatch, [_CLEAN, done])
    assert client.request("commands.invoke", _COMMAND, "session")["result"] == done
    assert [r["op"] for r in requests] == ["project.info", "commands.invoke"]
    for result in (_CHECKED, {**done, "enabled": False}, TimeoutError("lost")):
        requests = _command_pipe(monkeypatch, [_CLEAN, result])
        error = client.request("commands.invoke", _COMMAND, "session")["error"]
        assert error["code"] == "OUTCOME_UNKNOWN" and not error["retryable"]
        assert len(requests) == 2


def test_command_cannot_queue_an_invocation_behind_context_check(monkeypatch):
    def verify():
        with ThreadPoolExecutor(max_workers=1) as pool:
            result = pool.submit(
                client.request, "commands.invoke", _COMMAND, "session"
            ).result(timeout=3)
        assert result["error"]["code"] == "BRIDGE_BUSY"
        assert result["error"]["submitted"] is False
        return _CHECKED

    requests = _command_pipe(monkeypatch, [_CLEAN, verify, _CLEAN])
    assert client.request("commands.check", _COMMAND)["ok"]
    assert "commands.invoke" not in {r["op"] for r in requests}


def test_petrel_agent_recalls_command_and_solver_limits():
    from plugins.bundle.petrel import knowledge

    for query in (
        _UNSAFE_COMMAND,
        "COMMAND_STATE_CHANGED",
        "COMMAND_STATE_UNVERIFIED",
        "COMMAND_CONTEXT_UNAVAILABLE",
        "COMMAND_UNSAFE_PROBE",
        "CanExecute",
    ):
        guide = knowledge.rules(query)[0]
        assert "commands.list" in guide and "未保存" in guide
        assert "不能自动" in guide
    lesson = knowledge.rules("ECLIPSE 300 CVCRIT")[0]
    assert "CPR" in lesson and "超差点" in lesson and "生产设置" in lesson


def test_no_implicit_selection_or_automatic_resubmission(monkeypatch):
    _windows(monkeypatch, (7, 9))
    submitted = []

    def drop(pid, data, timeout):
        submitted.append((pid, json.loads(data)))
        raise TimeoutError("lost reply")

    monkeypatch.setattr(client, "_transact", drop)
    assert client.request("project.info", {})["error"]["code"] == "AMBIGUOUS_SESSION"
    assert client.request("cases.run", {})["error"]["code"] == "PROJECT_REQUIRED"
    monkeypatch.setenv("UGSCI_PETREL_PID", "9")
    failure = client.request("cases.run", {"case_id": "mycase"}, "snapshot")["error"]
    assert failure["code"] == "OUTCOME_UNKNOWN" and not failure["retryable"]
    assert len(submitted) == 1 and submitted[0][0] == 9
    assert submitted[0][1]["project"] == "snapshot"
    assert submitted[0][1]["id"] == failure["request_id"]


def test_parallel_reads_serialized_and_stale_reply_rejected(monkeypatch):
    _windows(monkeypatch)
    state = []

    def serve(pid, data, timeout):
        req = json.loads(data)
        assert not state
        state.append(1)
        time.sleep(0.01)
        state.pop()
        return json.dumps(
            {"v": 1, "id": req["id"], "ok": True, "project": "A", "result": {}}
        ).encode()

    monkeypatch.setattr(client, "_transact", serve)
    with ThreadPoolExecutor(4) as pool:
        replies = list(
            pool.map(lambda _: client.request("wells.list", {}, "A"), range(5))
        )
    assert all(r["ok"] for r in replies)
    assert client.request("wells.list", {}, "B")["error"]["code"] == "BRIDGE_IO"
    with pytest.raises(ValueError):
        client._decode(
            b'{"ok":true,"v":1,"id":"wrong","result":{},"project":"p"}', "right", "p"
        )


def test_offline_catalog_verifies_route_links_and_never_evaluates_input(tmp_path):
    import base64
    import hashlib

    from integrations.petrel import offline_catalog as docs

    group = "Slb.Ocean.Petrel.Workflow.OperationGroups.Example"
    asm = "Slb.Ocean.Example"
    version = "1.2.3.4"
    lines = [f"{asm}\t\tAssembly\t{version}", f"{asm}\t{group}\tType\tclass"]
    native = {}
    names = json.loads((docs.PLUGIN / "native_steps.json").read_text(encoding="utf8"))
    for key in names:
        lines.append(
            f"{asm}\t{group}\tProperty\tSlb.Ocean.Petrel.Workflow.Workstep {key} {{ get; }}"
        )
        native[key] = {
            "group": group,
            "assembly": asm,
            "route": "Example." + key,
            "requires_session_check": True,
            "type": "Workstep",
        }
    special = "</script><p>local text & symbols</p>"
    lines.append(f"{asm}\t{group}\tField\t{special}")
    registry = {key: {"input_schema": {}, "description": key} for key in docs.OTHER}
    for op, spec in OPERATIONS.items():
        registry["petrel_" + op.replace(".", "_")] = {
            "operation": op,
            "requires_confirmation": spec.mutation,
            "input_schema": {},
            "description": op,
        }
    api = tmp_path / "Petrel-Ocean-2022.2.tsv"
    api.write_text("\n".join(lines), encoding="utf8")
    (tmp_path / "Petrel-tools.json").write_text(
        json.dumps(
            {
                "target": "Samples",
                "tools": registry,
                "native_steps": native,
                "assembly_versions": {asm: version},
            }
        ),
        encoding="utf8",
    )
    dest = tmp_path / "lookup.html"
    docs.build(tmp_path, dest)
    page = dest.read_text(encoding="utf8")
    assert special not in page and page.count("</script>") == 2
    data = json.loads(
        page.split('type="application/json">', 1)[1].split("</script>", 1)[0]
    )
    assert data["types"][group][2][-1] == ["Field", special]
    assert list(data["native"]) == names
    origin = json.loads(
        (docs.PLUGIN / "ui/src/native-inputs.json").read_text(encoding="utf8")
    )
    assert {
        k: v["inputs"] for k, v in data["native"].items() if "inputs" in v
    } == origin
    assert "inputs" not in data["native"]["FaciesModeling"]
    assert data["tools"]["petrel_geology_import"]["requires_confirmation"] is True
    assert data["tools"]["petrel_geology_properties"]["title"] == "井数据赋值"
    script = page.split("<script>", 1)[1].split("</script>", 1)[0]
    signature = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    assert "default-src 'none'" in page and f"script-src 'sha256-{signature}'" in page
    with pytest.raises(FileExistsError):
        docs.build(tmp_path, dest)
    api.write_text("\n".join(lines[:2] + lines[3:]), encoding="utf8")
    with pytest.raises(ValueError, match="Mismatched native origin"):
        docs.collect(tmp_path)


def test_offline_command_catalog_cross_checks_coverage_and_read_only_context(tmp_path):
    from integrations.petrel import offline_catalog as docs

    inventory = tmp_path / "Petrel-live-catalog.json"
    checks = tmp_path / "command-checks.json"
    names = ["ViewWorkflow", "Folder/Add", " Leading", "Trailing "]
    common = {
        "bridge": {"hostVersion": "2022.2", "pid": 12345, "version": "1.2.0"},
        "read_only": True,
        "dirty_before": False,
        "dirty_after": False,
    }
    source = {
        **common,
        "commands": names,
        "command_count": len(names),
        "stale_token_rejected": True,
        "native_steps": {"Area": {"can_bind": True}, "Case": {"can_bind": False}},
    }
    inventory.write_text(json.dumps(source), encoding="utf-8")
    observed = {
        "command_id": names[0],
        "enabled": True,
        "supported": False,
        "invoked": False,
        "verified": True,
    }
    report = {
        **common,
        "catalog_sha256": docs.sha(inventory),
        "inventory_matched": True,
        "invoked": False,
        "total": len(names),
        "planned": 2,
        "rejected": [
            {"id": name, "code": "INVALID_ARGUMENT", "reason": "spaces"}
            for name in names[2:]
        ],
        "checks": [observed],
    }

    def collect(**overrides):
        data = {
            "target": "Petrel 2022.2",
            "native": {"Area": {"inputs": {}}, "Case": {}},
            "inputs": {},
        }
        checks.write_text(json.dumps({**report, **overrides}), encoding="utf-8")
        docs.attach_commands(data, inventory, checks)
        return data

    result = collect()
    assert result["inputs"] == {
        inventory.name: docs.sha(inventory),
        checks.name: docs.sha(checks),
    }
    assert result["host"] == {
        "bridge": "1.2.0",
        "commands": names,
        "checked": [{"command_id": names[0], "enabled": True, "supported": False}],
        "rejected": [{"id": key, "reason": "spaces"} for key in names[2:]],
    }
    safety = {"id": names[1], "code": "COMMAND_UNSAFE_PROBE", "reason": "risk"}
    rejected = [safety, *report["rejected"]]
    limited = collect(planned=1, rejected=rejected)
    assert limited["host"]["rejected"][0] == {"id": names[1], "reason": "risk"}
    for bad in (
        {"planned": 1, "rejected": [{**safety, "code": "UNKNOWN"}, *rejected[1:]]},
        {"planned": 1, "rejected": [{**safety, "reason": " "}, *rejected[1:]]},
        {"catalog_sha256": "0" * 64},
        {"dirty_after": True},
        {"bridge": {**common["bridge"], "pid": 12346}},
        {"invoked": True},
        {"planned": 3},
        {"planned": 4, "rejected": []},
        {"checks": [observed, observed]},
        {"checks": [{**observed, "invoked": True}]},
        {"checks": [{**observed, "command_id": names[-1]}]},
        {"checks": [{**observed, "command_id": "NotRegistered"}]},
        {"checks": [{**observed, "verified": False}]},
        {"checks": [{**observed, "enabled": 1}]},
    ):
        with pytest.raises(ValueError):
            collect(**bad)
    source["native_steps"]["Area"]["can_bind"] = False
    inventory.write_text(json.dumps(source), encoding="utf-8")
    with pytest.raises(ValueError, match="Workstep inputs"):
        collect(catalog_sha256=docs.sha(inventory))
    source["native_steps"]["Area"]["can_bind"] = True
    for unsafe in (_UNSAFE_COMMAND, _UNSAFE_COMMAND.lower()):
        source["commands"] = [names[0], unsafe, *names[2:]]
        inventory.write_text(json.dumps(source), encoding="utf-8")
        digest = docs.sha(inventory)
        with pytest.raises(ValueError, match="Stale command safety plan"):
            collect(catalog_sha256=digest)
        updated = collect(
            catalog_sha256=digest,
            planned=1,
            rejected=[{**safety, "id": unsafe}, *report["rejected"]],
        )
        assert updated["host"]["rejected"][0] == {"id": unsafe, "reason": "risk"}


def test_simulation_reader_rechecks_every_page_and_never_resumes(tmp_path, monkeypatch):
    import runpy
    from datetime import datetime, timedelta
    from types import SimpleNamespace

    lab = runpy.run_path(str(NATIVE / "tests" / "simulation-receipts-5173.py"))
    monkeypatch.setattr(lab["time"], "sleep", lambda _: None)

    def run(mode):
        calls = []
        args = SimpleNamespace(
            pid=212,
            project="Independent.pet",
            out=tmp_path / mode,
            agent="petrel",
        )
        reader = lab["Reader"](args)

        def exchange(req):
            assert req.get_header("X-petrel-pid") == "212"
            if req.full_url == lab["BASE"] + "connection":
                calls.append("state")
                state = {"open": True, "name": args.project, "dirty": False}
                reply = {
                    "ok": True,
                    "project": "test",
                    "result": state,
                    "bridge": {"pid": 212, "version": "1.1.2"},
                }
                if len(calls) == 2 and mode == "before":
                    state["dirty"] = True
                if len(calls) == 4:
                    if mode in ("dirty", "negative"):
                        state["dirty"] = True
                    elif mode == "unknown":
                        del state["dirty"]
                    elif mode == "project":
                        reply["project"] = "new"
                    elif mode == "pid":
                        reply["bridge"]["pid"] = 1000
                    elif mode == "bridge":
                        reply["bridge"]["version"] = "1.5.1"
                return reply

            assert req.full_url == lab["BASE"] + "execute"
            payload = json.loads(req.data)
            assert payload["project"] == "test" and payload["read_only"] is True
            (step,) = payload["steps"]
            assert step["op"] == "cases.series"
            params = step["params"]
            offset = params["offset"]
            assert params.pop("limit") == 200
            calls.append(offset)
            if mode == "timeout":
                raise TimeoutError()
            if mode == "negative":
                return {"ok": False, "error": {"code": "RESULTS_NOT_LOADED"}}
            rows = [
                {
                    "raw": i,
                    "date": (datetime(2025, 1, 1) + timedelta(days=i)).isoformat(),
                }
                for i in range(offset, min(offset + 200, 401))
            ]
            return {
                "ok": True,
                "executed": True,
                "requires_confirmation": False,
                "steps": [
                    {
                        "ok": True,
                        "index": 1,
                        "request_id": "same" if mode == "duplicate" else str(offset),
                        "op": step["op"],
                        "result": dict(
                            params, items=rows, total=401, has_more=offset < 400
                        ),
                    }
                ],
            }

        reader._exchange = exchange
        reader.connect()
        if mode == "stable":
            with pytest.raises(ValueError):
                reader.call([{"op": "cases.run", "params": {}}])
            with pytest.raises(ValueError):
                reader.call([{"op": "cases.list", "params": {}}] * 2)
            result = reader.curve("one", "Pressure", "Field", 401)
            assert [r["raw"] for r in result["samples"]] == list(range(401))
            assert calls == ["state"] + [
                v for start in (0, 200, 400) for v in ("state", start, "state")
            ]
            return
        with pytest.raises(RuntimeError, match="Stopped at cases.series"):
            reader.curve("one", "Pressure", "Field", 401)
        expected = ["state", "state"]
        if mode != "before":
            expected += [0, "state"]
        if mode == "duplicate":
            expected += ["state", 200, "state"]
        assert reader.stopped and calls == expected
        with pytest.raises(RuntimeError, match="stopped session"):
            reader.connect()
        with pytest.raises(RuntimeError, match="new, verified"):
            reader.read("cases.list")
        assert calls == expected and not list(args.out.iterdir())

    for mode in (
        "stable", "before", "dirty", "unknown", "project", "pid", "bridge",
        "timeout", "negative", "duplicate",
    ):
        run(mode)


def test_discovery_queries_only_canonical_pipe_owners(monkeypatch):
    from types import SimpleNamespace

    import psutil

    names = [
        client.PREFIX + n
        for n in (
            "12",
            "21",
            "33",
            "34",
            "37",
            "81",
            "81",
            "00",
            "0",
            "07",
            "-1",
            "22.worker",
            " 1",
            "１２",
            str(2**32),
            "9" * 5000,
            "",
        )
    ] + ["Unrelated.99"]
    checked = []

    def proc(pid):
        checked.append(pid)
        if pid == 33:
            raise psutil.NoSuchProcess(pid)
        return SimpleNamespace(
            name=lambda: "Excel.exe" if pid == 21 else "PeTrEl.ExE",
            is_running=lambda: pid != 34,
        )

    monkeypatch.delenv("UGSCI_PETREL_PID", raising=False)
    monkeypatch.setattr(client.os, "listdir", lambda _: names)
    monkeypatch.setattr(psutil, "Process", proc)
    monkeypatch.setattr(psutil, "process_iter", lambda *_: iter(()))
    assert client._connected_pids() == [12, 37, 81]
    assert checked == [12, 21, 33, 34, 37, 81]
    checked.clear()
    monkeypatch.setenv("UGSCI_PETREL_PID", "37")
    assert client._connected_pids() == [37] and checked == [37]
    monkeypatch.setenv("UGSCI_PETREL_PID", "01")
    assert client._connected_pids() == [] and checked == [37]


def test_inaccessible_owner_never_silently_selects_another_session(monkeypatch):
    from types import SimpleNamespace

    import psutil

    monkeypatch.setattr(client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.delenv("UGSCI_PETREL_PID", raising=False)
    monkeypatch.setattr(
        client.os, "listdir", lambda _: [client.PREFIX + "3", client.PREFIX + "5"]
    )

    def process(pid):
        if pid == 5:
            raise psutil.AccessDenied(pid)
        return SimpleNamespace(name=lambda: "Petrel.exe", is_running=lambda: True)

    monkeypatch.setattr(psutil, "Process", process)
    monkeypatch.setattr(client, "_transact", lambda *_: pytest.fail("must not connect"))
    err = client.request("cases.run", {}, "token")["error"]
    assert not err["submitted"] and err["reason"] == "discovery_failed"
    assert "进程 5" in err["message"] and "AccessDenied" in err["message"]
    monkeypatch.setenv("UGSCI_PETREL_PID", "3")
    assert client._connected_pids() == [3]


@pytest.mark.parametrize("where", ["wait", "open", "owner", "send", "read"])
def test_precise_transport_failure_boundary(monkeypatch, where):
    import sys
    from types import SimpleNamespace

    _windows(monkeypatch)
    calls = []

    def event(step, response=None):
        calls.append(step)
        if where == step:
            raise PermissionError("拒绝访问。")
        return response

    api = SimpleNamespace(
        GENERIC_READ=1,
        GENERIC_WRITE=2,
        OPEN_EXISTING=3,
        FILE_FLAG_OVERLAPPED=4,
        WaitNamedPipe=lambda *a: event("wait"),
        CreateFile=lambda *a: event("open", 1234),
        WriteFile=lambda h, b, t: event("send", len(b)),
        ReadFile=lambda *a: event("read"),
        CloseHandle=lambda *a: event("close"),
    )

    def owner(handle, pid):
        calls.append("owner")
        pid._obj.value = 666 if where == "owner" else 101
        return True

    monkeypatch.setitem(sys.modules, "_winapi", api)
    monkeypatch.setattr(
        client.ctypes,
        "windll",
        SimpleNamespace(kernel32=SimpleNamespace(GetNamedPipeServerProcessId=owner)),
        raising=False,
    )
    monkeypatch.setattr(client, "_wait", lambda result, _: (None, result))
    error = client.request("surfaces.plane", PLANE, "test-session")["error"]
    assert ("close" in calls) == (where not in ("wait", "open"))
    if where in ("wait", "open", "owner"):
        assert error["code"] == "BRIDGE_OFFLINE" and error["reason"] == "connect_failed"
        assert error["submitted"] is False and not "send" in calls
        assert error["target"] == "101" and "。。" not in error["message"]
    else:
        assert error["code"] == "OUTCOME_UNKNOWN" and error["retryable"] is False
        assert calls.count("send") == 1
