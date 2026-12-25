"""Run Petrel tools through real host registration, governance and FlowForge."""

import asyncio
import json
import time
from types import SimpleNamespace

import pytest
from agentscope.message import ToolResultState
from qwenpaw.app.workspace.local_workspace import QwenPawLocalWorkspace
from qwenpaw.app.workspace.workspace_plugins import WorkspacePlugins
from qwenpaw.plugins.api import PluginApi
from qwenpaw.plugins.lifecycle import PluginInstance, UnloadMode
from qwenpaw.security.tool_guard.execution_level import ToolExecutionLevel

from plugins.bundle.flowforge.engine.errors import ValidationError
from plugins.bundle.flowforge.node_catalog import AgentNodeCatalog
from plugins.bundle.flowforge.service import WorkflowService
from plugins.bundle.petrel.flow_integration import build_flow_tools


def _unpack(chunk):
    return json.loads(chunk.content[0].text)


@pytest.fixture()
def host(tmp_path, fresh_registry, monkeypatch):
    from plugins.bundle.petrel import client
    from plugins.bundle.petrel.plugin import plugin

    plugins = WorkspacePlugins()
    service = WorkflowService(flows_dir=tmp_path / "flows")
    settings = {}
    workspace = SimpleNamespace(
        agent_id="mapper",
        workspace_dir=tmp_path,
        config=SimpleNamespace(
            tools=SimpleNamespace(builtin_tools=settings),
            name="Mapper",
            description="",
        ),
        plugins=plugins,
        local_workspace=QwenPawLocalWorkspace(
            plugins.tool_registry,
            workdir=str(tmp_path),
        ),
    )

    class Manager:
        def __init__(self):
            self.agents = {"mapper": workspace}

        async def get_agent(self, agent_id):
            return self.agents.get(agent_id)

    manager = Manager()
    fresh_registry.set_workspace_manager(manager)
    service.node_catalog = AgentNodeCatalog(manager)
    profiles = {"mapper": SimpleNamespace(enabled=True)}
    monkeypatch.setattr(
        "qwenpaw.config.utils.load_config",
        lambda: SimpleNamespace(agents=SimpleNamespace(profiles=profiles)),
    )
    monkeypatch.setattr(
        "qwenpaw.app.agent_context.get_current_agent_id",
        lambda: "mapper",
    )
    monkeypatch.setattr(
        "qwenpaw.agents.skill_system.resolve_effective_skills",
        lambda *_: [],
    )
    monkeypatch.setattr(
        "qwenpaw.app.agent_context.get_agent_project_dir",
        lambda ws: ws.workspace_dir,
    )
    monkeypatch.setattr(
        "qwenpaw.runtime.builder.AgentBuilder._init_governor",
        lambda *_: None,
    )
    monkeypatch.setattr(
        "qwenpaw.governance.tool_adapter._resolve_effective_approval_level",
        lambda ctx: ToolExecutionLevel.OFF,
    )
    # Startup still registers ownership, policies and real workspace tools.
    # The only persisted config in this fixture lives in settings above.
    monkeypatch.setattr("qwenpaw.plugins.api._write_tool_config", lambda *a, **k: None)
    active = SimpleNamespace(enabled=True, instance=SimpleNamespace(service=service))
    api = PluginApi("petrel", {})
    from fastapi import FastAPI

    fresh_registry.set_plugin_http_app(FastAPI())
    instance = PluginInstance("petrel")
    api.set_registry(fresh_registry)
    api.bind_instance(
        instance,
        loader=SimpleNamespace(
            get_loaded_plugin=lambda key: active if key == "flowforge" else None,
        ),
    )
    calls = []

    def request(op, args, project=""):
        calls.append((op, args, project))
        # The public Ocean boundary is the only simulated business service.
        if op == "project.info":
            result = {"open": True}
        elif op == "surfaces.plane":
            result = {"id": "surface#7"}
        elif op == "properties.derive":
            result = {"id": "prop#8"}
        elif op.startswith("workflows.") and "workflow_id" in args:
            result = {"id": args["workflow_id"]}
        else:
            result = {"items": []}
        return {"ok": True, "project": "project#42", "result": result}

    real_request = client.request
    monkeypatch.setattr(client, "request", request)
    try:
        plugin.register(api)

        async def startup():
            for hook in fresh_registry.get_startup_hooks():
                if hook.hook_name.startswith("register_tool_petrel_"):
                    await hook.callback()

        asyncio.run(startup())
        for name in plugins.tool_registry.names():
            settings[name] = SimpleNamespace(enabled=True)

        def draft(template, save=True):
            fn = plugins.tool_registry.get("petrel_flow_draft").func
            return asyncio.run(fn(template, save))

        yield SimpleNamespace(
            service=service,
            active=active,
            draft=draft,
            compose=plugins.tool_registry.get("petrel_flow_compose").func,
            settings=settings,
            client=client,
            real_request=real_request,
            calls=calls,
        )
    finally:
        service.close(timeout=5)
        report = asyncio.run(instance.dispose(UnloadMode.UNLOAD))
        assert report.clean


def _run(host, flow_id, inputs):
    handle = host.service.start_run(flow_id, inputs, agent_id="mapper")
    deadline = time.monotonic() + 12
    while not handle.is_done and time.monotonic() < deadline:
        time.sleep(0.02)
    assert handle.is_done
    return handle.to_dict()


_PROJECT = "project#42"
_PLANE = {
    "project": _PROJECT,
    "name": "Test Surface",
    "nx": 11,
    "ny": 9,
    "x0": 110,
    "y0": 210,
    "z0": -1250,
    "dx": 5,
    "dy": 10,
    "dz_di": -2.5,
    "in_3d": False,
}

_CREATE = {k: v for k, v in _PLANE.items() if k != "in_3d"}


@pytest.mark.parametrize(
    ("template", "inputs", "operations"),
    [
        (
            "inventory",
            {},
            [
                "project.info",
                "grids.list",
                "wells.list",
                "cases.list",
                "workflows.list",
            ],
        ),
        ("plane", _PLANE, ["surfaces.plane", "surfaces.area"]),
        (
            "derive",
            {"project": _PROJECT, "property_id": "prop#1", "name": "K2", "scale": 0.75},
            ["properties.derive", "properties.stats"],
        ),
        (
            "workflow",
            {"project": _PROJECT, "workflow_id": "flow#1", "bindings": {"MULT": 1.2}},
            ["workflows.describe", "workflows.run", "workflows.describe"],
        ),
    ],
)
def test_flow_templates_execute_through_agent_catalog(
    host, template, inputs, operations
):
    preview = _unpack(host.draft(template, save=False))
    assert preview["nodes"] and preview["edges"] and preview["metadata"]["positions"]
    assert not host.service.list_flows()
    saved = _unpack(host.draft(template))
    assert saved.get("ok"), saved
    assert saved["agent_id"] == "mapper" and not saved["executed"]
    assert saved["inputs"] == preview["inputs"]
    assert not host.calls
    run = _run(host, saved["flow_id"], inputs)
    assert run["status"] == "completed", run
    actual = [op for op, _, _ in host.calls]
    if template == "inventory":
        assert actual[0] == "project.info"
        assert sorted(actual) == sorted(operations)
        assert run["outputs"]["token"] == _PROJECT
    else:
        assert actual == operations
    assert all(
        project == _PROJECT for op, _, project in host.calls if op != "project.info"
    )
    if template == "plane":
        assert host.calls[0][1]["dz_dj"] == 0
        assert host.calls[-1][1] == {"surface_id": "surface#7", "in_3d": False}
    if template == "derive":
        assert host.calls[0][1]["offset"] == 0
        assert host.calls[-1][1]["property_id"] == "prop#8"
    if template == "workflow":
        assert host.calls[1][1] == {"workflow_id": "flow#1", "bindings": {"MULT": 1.2}}


def test_disabled_tools_and_missing_flowforge_cannot_save_or_execute(host):
    host.active.enabled = False
    assert (
        _unpack(host.draft("plane"))["error"]["code"] == "PETREL_FLOWFORGE_UNAVAILABLE"
    )
    assert _unpack(host.draft("plane", save=False))["id"] == "petrel-plane"
    host.active.enabled = True
    host.settings["petrel_surfaces_plane"].enabled = False
    rejected = _unpack(host.draft("plane"))
    assert rejected["error"]["code"] == "PETREL_FLOW_VALIDATION_FAILED"
    assert not host.service.list_flows()
    host.settings["petrel_surfaces_plane"].enabled = True
    saved = _unpack(host.draft("plane"))
    assert saved.get("ok"), saved
    assert saved["flow_id"] != _unpack(host.draft("plane"))["flow_id"]
    with pytest.raises(ValidationError, match="Workflow inputs are invalid"):
        _run(host, saved["flow_id"], {**_PLANE, "nx": 1})
    host.settings["petrel_surfaces_plane"].enabled = False
    assert _run(host, saved["flow_id"], _PLANE)["status"] == "failed"
    assert not host.calls


def test_bridge_error_stops_before_followup(host, monkeypatch):
    def offline(op, args, project=""):
        host.calls.append((op, args, project))
        return host.real_request(op, args, project)

    monkeypatch.setattr(host.client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.setattr(host.client, "_connected_pids", list)
    monkeypatch.setattr(host.client, "request", offline)
    saved = _unpack(host.draft("plane"))
    assert saved.get("ok"), saved
    record = _run(host, saved["flow_id"], _PLANE)
    assert record["status"] == "failed", record
    assert "BRIDGE_OFFLINE" in json.dumps(record)
    assert [op for op, _, _ in host.calls] == ["surfaces.plane"]


def test_bad_receipts_cannot_supply_an_object_id():
    extract, draft, compose = build_flow_tools(None)
    for response in (
        "invalid",
        '{"ok":false,"result":{"id":"abc"}}',
        '{"ok":true,"result":{}}',
    ):
        result = asyncio.run(extract(response, "result.id"))
        assert result.state == ToolResultState.ERROR
        assert _unpack(result)["error"]["code"] == "PETREL_FLOW_VALUE_INVALID"
    assert asyncio.run(draft("../plane")).state == ToolResultState.ERROR
    assert asyncio.run(compose([], "Empty")).state == ToolResultState.ERROR


def test_compose_passes_id_and_keeps_unlinked_steps_in_order(host):
    steps = [
        {"op": "surfaces.plane", "params": _CREATE},
        {"op": "grids.list", "params": {"limit": 15}},
        {"op": "surfaces.area", "params": {"surface_id": {"$id": 1}}},
        {"op": "surfaces.area", "params": {"surface_id": {"$id": 1}, "in_3d": False}},
    ]
    preview = _unpack(asyncio.run(host.compose(steps, "Custom")))
    assert "nodes" in preview, preview
    assert _PROJECT not in json.dumps(preview)
    assert preview["nodes"]["step_3"]["inputs"]["surface_id"] == ["id_step_1", 0]
    saved = _unpack(asyncio.run(host.compose(steps, "Custom", save=True)))
    assert saved.get("ok"), saved
    assert not host.calls
    run = _run(host, saved["flow_id"], {"project": _PROJECT})
    assert run["status"] == "completed", run
    assert [op for op, _, _ in host.calls] == [s["op"] for s in steps]
    assert host.calls[-1][1] == {"surface_id": "surface#7", "in_3d": False}
    assert all(p == _PROJECT for _, _, p in host.calls)


def test_opt_in_review_receives_only_selected_metrics(host, monkeypatch):
    prompts = []

    async def chat(messages):
        prompts.append(messages)
        return "投影面积为 4000，需核对工程单位。"

    def measurement(op, args, project=""):
        assert op == "surfaces.area" and args["surface_id"] == "private-id"
        return {
            "ok": True,
            "project": "project-private",
            "result": {
                "id": "private-id",
                "area": 4000.0,
                "in_3d": False,
                "name": "never-send",
                "other": 100,
                "stats": {"mean": "invalid", "name": "private", "valid": 4},
            },
        }

    host.service.executor.llm_service = SimpleNamespace(chat=chat)
    monkeypatch.setattr(host.client, "request", measurement)
    steps = [
        {"op": "surfaces.area", "params": {"surface_id": "private-id", "in_3d": False}}
    ]
    ordinary = _unpack(asyncio.run(host.compose(steps, "计算", save=True)))
    assert _run(host, ordinary["flow_id"], {})["status"] == "completed"
    assert not prompts
    reviewed = _unpack(asyncio.run(host.compose(steps, "复核", save=True, review=True)))
    assert reviewed.get("ok") and not prompts, reviewed
    run = _run(host, reviewed["flow_id"], {})
    assert run["status"] == "completed", run
    assert run["outputs"]["review"].startswith("投影面积")
    assert len(prompts) == 1
    assert json.loads(prompts[0][-1]["content"]) == {
        "area": 4000,
        "in_3d": False,
        "stats": {"valid": 4},
    }
    assert "private" not in json.dumps(prompts)
    rejected = asyncio.run(host.compose([{"op": "wells.list"}], "不支持", review=True))
    assert rejected.state == ToolResultState.ERROR
    assert _unpack(rejected)["error"]["target"] == "review"


def test_compose_passes_objects_to_worksteps_and_workflow(host):
    package = {
        "step": "GetSurfaceArea",
        "parameters": {"Surface": {"$id": 1}, "In3D": True},
    }
    steps = [
        {"op": "surfaces.plane", "params": _CREATE},
        {"op": "steps.validate", "params": package},
        {"op": "steps.run", "params": {**package, "project": _PROJECT}},
        {
            "op": "properties.derive",
            "params": {
                "project": _PROJECT,
                "property_id": "prop#1",
                "name": "K2",
                "scale": 0.75,
                "offset": 0,
            },
        },
        {"op": "workflows.describe", "params": {"workflow_id": "flow#1"}},
        {
            "op": "workflows.run",
            "params": {
                "workflow_id": {"$id": 5},
                "project": _PROJECT,
                "bindings": {
                    "Top": {"$id": 1},
                    "Reference": {"$id": 1},
                    "Property": {"$id": 4},
                    "Scale": 1.5,
                },
            },
        },
    ]
    saved = _unpack(asyncio.run(host.compose(steps, "Model", save=True)))
    assert saved.get("ok"), saved
    assert package["parameters"]["Surface"] == {"$id": 1}
    run = _run(host, saved["flow_id"], {"project": _PROJECT})
    assert run["status"] == "completed", run
    assert [op for op, _, _ in host.calls] == [s["op"] for s in steps]
    for _, args, _ in host.calls[1:3]:
        assert args["parameters"]["Surface"] == {"id": "surface#7"}
        assert args["parameters"]["In3D"] is True
    assert host.calls[-1][1] == {
        "workflow_id": "flow#1",
        "bindings": {
            "Top": {"id": "surface#7"},
            "Reference": {"id": "surface#7"},
            "Property": {"id": "prop#8"},
            "Scale": 1.5,
        },
    }


@pytest.mark.parametrize("explicit", [True, False])
def test_compose_pins_read_only_operations(host, explicit):
    steps = [{"op": "grids.list"}, {"op": "wells.list"}]
    if explicit:
        steps.insert(0, {"op": "project.info"})
    saved = _unpack(asyncio.run(host.compose(steps, "Inspect", save=True)))
    assert saved.get("ok"), saved
    run = _run(host, saved["flow_id"], {})
    assert run["status"] == "completed", run
    assert [op for op, _, _ in host.calls] == [
        "project.info",
        "grids.list",
        "wells.list",
    ]
    assert [p for _, _, p in host.calls[1:]] == [_PROJECT, _PROJECT]


def test_read_only_project_change_aborts_remaining_queries(host, monkeypatch):
    request = host.client.request

    def switch_project(op, args, project=""):
        result = request(op, args, project)
        if op == "wells.list" and project == _PROJECT:
            return {
                "ok": False,
                "error": {
                    "code": "PROJECT_MISMATCH",
                    "target": op,
                    "message": "The requested project is no longer active.",
                },
            }
        return result

    monkeypatch.setattr(host.client, "request", switch_project)
    steps = [{"op": op} for op in ("grids.list", "wells.list", "cases.list")]
    saved = _unpack(asyncio.run(host.compose(steps, "Inspect", save=True)))
    run = _run(host, saved["flow_id"], {})
    assert run["status"] == "failed" and "PROJECT_MISMATCH" in json.dumps(run)
    assert [op for op, _, _ in host.calls] == [
        "project.info",
        "grids.list",
        "wells.list",
    ]


def test_composition_rejects_bad_bindings_and_wrong_project():
    compose = build_flow_tools(None)[2]
    for steps in [
        [{"op": "shell"}],
        [{"op": "surfaces.plane", "params": {"nx": -1}}],
        [{"op": "cases.run", "params": {"case_id": "x"}}],
        [{"op": "cases.status", "params": {"case_id": {"$id": 1}}}],
        [
            {"op": "surfaces.list"},
            {
                "op": "steps.validate",
                "params": {
                    "step": "GetSurfaceArea",
                    "parameters": {"Surface": {"$id": 1}},
                },
            },
        ],
        [
            {"op": "surfaces.plane", "params": _CREATE},
            {
                "op": "workflows.run",
                "params": {
                    "workflow_id": "w",
                    "project": _PROJECT,
                    "bindings": {"Top": {"$id": 2}},
                },
            },
        ],
        [
            {"op": "cases.list"},
            {"op": "cases.status", "params": {"case_id": {"$id": 1}}},
        ],
        [
            {"op": "surfaces.plane", "params": _CREATE},
            {"op": "cases.status", "params": {"case_id": {"$id": 1}}},
        ],
        [
            {"op": "surfaces.plane", "params": _CREATE},
            {"op": "cases.list", "params": {"project": "wrong"}},
        ],
        [{"op": "cases.status", "params": {"case_id": "${outputs.ghost}"}}],
    ]:
        reply = asyncio.run(compose(steps, "Invalid", save=True))
        assert reply.state == ToolResultState.ERROR
        assert _unpack(reply)["error"]["code"] == "PETREL_FLOW_INPUT_INVALID"


def test_palette_uses_typed_petrel_tools_and_honors_agent_permissions(host):
    def fields(executor, op):
        cls = executor.node_registry.require("Tool.petrel_" + op)
        return {item.id: item for item in cls.get_schema().inputs}

    _, scoped = asyncio.run(host.service.authoring_executor("mapper"))
    plane = fields(scoped, "surfaces_plane")
    assert plane["nx"].get_io_type() == "INT"
    assert (plane["nx"].min, plane["nx"].max) == (2, 500)
    assert plane["x0"].get_io_type() == "FLOAT"
    assert not plane["project"].optional
    assert fields(scoped, "workflows_run")["bindings"].get_io_type() == "OBJECT"
    assert fields(scoped, "flow_compose")["steps"].get_io_type() == "ARRAY"
    assert fields(scoped, "flow_draft")["template"].choices == [
        "inventory",
        "plane",
        "derive",
        "workflow",
    ]
    host.settings["petrel_surfaces_plane"].enabled = False
    result = asyncio.run(scoped.tool_executor.execute("petrel_surfaces_plane", _CREATE))
    assert not result.result.success
    assert not host.calls
