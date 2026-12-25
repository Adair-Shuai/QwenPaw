"""Standalone HTTP studio and AI draft checks. No FlowForge imports or live writes."""

import asyncio
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from plugins.bundle.petrel import client, knowledge, pipeline, router, studio


def request(
    path, body=None, *, origin="http://127.0.0.1:5173", remote="127.0.0.1", extra=None
):
    app = FastAPI()
    app.include_router(router.build_router(), prefix="/api/petrel")

    async def call():
        transport = httpx.ASGITransport(app=app, client=(remote, 5000))
        async with httpx.AsyncClient(
            transport=transport, base_url="http://127.0.0.1:5173"
        ) as http:
            headers = {
                "origin": origin,
                "x-agent-id": "mapper",
                "x-petrel-studio": "1",
                **(extra or {}),
            }
            return await http.request(
                "GET" if body is None else "POST",
                "/api/petrel/" + path,
                json=body,
                headers=headers,
            )

    return asyncio.run(call())


def plane():
    return next(x for x in pipeline.templates() if x["id"] == "plane")["steps"]


def test_native_nodes_keep_execution_intent_and_require_workflow_binding(monkeypatch):
    monkeypatch.setattr(client, "request", lambda *_: pytest.fail("unexpected IPC"))
    native = {
        "op": "steps.run",
        "params": {
            "step": "ConvertHorizonToSurface",
            "parameters": {
                "Horizon": {"id": "horizon:sample"},
                "TemplateSurface": {"$id": 1},
                "FillInFault": False,
                "SampleByTriangles": True,
            },
        },
    }
    workflow = {"op": "workflows.run", "params": {"workflow_id": "", "bindings": {}}}
    steps = [*plane(), native, workflow]
    invalid = request("plan", {"steps": steps}).json()
    assert not invalid["ok"] and invalid["error"]["index"] == 4
    workflow["params"]["workflow_id"] = "sample-workflow"
    plan = request("plan", {"steps": steps}).json()
    assert plan["ok"] and plan["requires_confirmation"] and not plan["executed"]
    assert plan["steps"][2:] == [native, workflow]
    for step in [native, workflow]:
        result = request("execute", {"steps": [*plane(), step], "project": "A"}).json()
        assert result["error"]["code"] == "READ_ONLY"
    query = {"op": "steps.describe", "params": {"step": "ConvertHorizonToSurface"}}
    readonly = request("plan", {"steps": [query]}).json()
    assert readonly["ok"] and not readonly["requires_confirmation"]


def test_standalone_workbench_preview_and_repair_without_ipc(monkeypatch):
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("offline paths must never use IPC")
    )
    schema = request("schema").json()
    assert len(schema["native_steps"]) == 60 and len(schema["operations"]) == 40
    assert len(schema["templates"]) == 4
    steps = plane()
    steps[0]["params"].update({"dx": -1})
    bad = request("plan", {"steps": steps}).json()
    assert bad["error"]["index"] == 1 and "dx" in bad["error"]["errors"]
    steps[0]["params"].update({"dx": 5, "dz_di": -2.5})
    assert request("plan", {"steps": steps}).json()["ok"]
    result = request("preview", {"steps": steps}).json()
    assert result["ok"] and not result["executed"]
    assert result["steps"][0]["result"]["sample_count"] == 99
    assert result["steps"][1]["result"]["area"] == 4000
    steps[1]["params"]["in_3d"] = True
    assert request("preview", {"steps": steps}).json()["steps"][1]["result"][
        "area"
    ] == pytest.approx(4472.13595)
    assert (
        request("preview", {"steps": [{"op": "wells.list"}]}).json()["error"]["code"]
        == "LIVE_DATA_REQUIRED"
    )
    steps[0]["params"]["dx"] = 1e308
    assert not request("preview", {"steps": steps}).json()["ok"]


def test_preview_preserves_surface_identity_through_chained_area_nodes(monkeypatch):
    monkeypatch.setattr(client, "request", lambda *_: pytest.fail("unexpected IPC"))
    steps = plane()
    steps[0]["params"]["dz_di"] = -2.5
    other = plane()[0]
    other["params"].update(name="SecondSurface", dx=10)
    steps.append(other)

    def area(source, three_d):
        return {
            "op": "surfaces.area",
            "params": {"surface_id": {"$id": source}, "in_3d": three_d},
        }

    steps.extend([area(2, True), area(3, True), area(4, False), area(5, False)])
    assert request("plan", {"steps": steps}).json()["ok"]
    response = request("preview", {"steps": steps}).json()
    assert response["ok"] and response["executed"] is False
    results = [s["result"] for s in response["steps"] if s["op"] == "surfaces.area"]
    assert [r["source_step"] for r in results] == [1, 2, 3, 4, 5]
    assert [r["area"] for r in results] == pytest.approx(
        [4000, 4472.135955, 8000, 4000, 8000]
    )
    steps[1]["params"]["surface_id"] = "existing-surface"
    unavailable = request("preview", {"steps": steps}).json()
    assert unavailable["error"]["code"] == "LIVE_DATA_REQUIRED"
    assert unavailable["error"]["index"] == 2


def test_builder_guidance_is_grounded_in_curated_rules_only():
    cases = {
        "移动节点时上游引用无效": ("重新绑定", "校验本步"),
        "双标签草稿冲突": ("另存", "不恢复工程令牌"),
        "区间调试与单步调试": ("F9", "不会自动补跑"),
        "写入结果未知还可以重复提交吗": ("先只读核对", "禁止自动重发"),
        "连续引用做面积试算": ("同一个面", "三维表面积"),
    }
    for question, expected in cases.items():
        rules = knowledge.rules(question + " private_draft_name_xyz")
        assert all(word in rules[0] for word in expected), question
        assert not any("private_draft_name_xyz" in rule for rule in rules)


def test_read_only_and_unauthorized_requests_never_reach_project(monkeypatch):
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("blocked operation reached IPC")
    )
    payload = {"steps": plane(), "project": "fake"}
    assert request("execute", payload).json()["error"]["code"] == "READ_ONLY"
    assert (
        request("execute", {**payload, "read_only": "false"}).json()["error"]["code"]
        == "READ_ONLY"
    )
    assert request("execute", payload, origin="https://example.org").status_code == 403
    assert request("execute", payload, extra={"x-petrel-studio": ""}).status_code == 403
    assert request("schema", remote="192.0.2.1").status_code == 403
    assert (
        request("connection", extra={"x-forwarded-for": "192.0.2.2"}).status_code == 403
    )


def test_session_and_tool_permissions_rechecked(monkeypatch):
    cfg = {
        "petrel_" + op.replace(".", "_"): SimpleNamespace(enabled=True)
        for op in studio.OPERATIONS
    }
    monkeypatch.setattr(
        "qwenpaw.config.config.load_agent_config",
        lambda name: SimpleNamespace(tools=SimpleNamespace(builtin_tools=cfg)),
    )
    seen = []

    def send(op, args, project=""):
        seen.append((op, project))
        return {"ok": True, "project": "session-A", "result": {"open": True}}

    monkeypatch.setattr(client, "request", send)
    assert request("connection").json()["project"] == "session-A"
    assert seen == [("bridge.info", ""), ("project.info", "session-A")]
    cfg["petrel_surfaces_area"].enabled = False
    body = {"steps": plane(), "project": "session-A", "read_only": False}
    result = request("execute", body).json()
    assert result["error"]["code"] == "TOOL_DISABLED"
    assert result["error"]["index"] == 2 and len(seen) == 2
    cfg["petrel_surfaces_area"].enabled = True
    assert request(
        "execute", {"steps": [{"op": "project.info"}], "project": "session-A"}
    ).json()["ok"]
    assert seen[-1] == ("project.info", "session-A")


def test_ai_response_never_executes_or_injects_unknown_operations(monkeypatch):
    monkeypatch.setattr(client, "request", lambda *_: pytest.fail("AI called bridge"))
    for raw in (
        {"op": "powershell.run"},
        {"op": "project.info", "params": {"project": "invalid"}},
        {"op": "cases.run", "params": {}, "execute": True},
    ):
        with pytest.raises(ValueError):
            router.parse_draft(json.dumps({"steps": [raw]}))
    draft = router.parse_draft(
        json.dumps({"steps": [{"op": "surfaces.plane", "params": {"nx": 7}}]})
    )
    assert not draft["executed"] and "ny" in draft["validation"]["error"]["missing"]

    async def model(messages):
        assert messages[-1].role == "user"
        yield {"is_last": False, "content": "ignored delta"}
        yield {
            "is_last": True,
            "content": [{"type": "text", "text": json.dumps({"steps": plane()})}],
        }

    doc = router.parse_draft(asyncio.run(router._call_model(model, "试算")))
    assert doc["validation"]["ok"] and not doc["executed"]


def test_chat_tools_and_studio_share_plan_and_results(monkeypatch):
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("unexpected server contact")
    )
    steps = plane()
    for fn, route in (
        (studio.petrel_pipeline_plan, "plan"),
        (studio.petrel_pipeline_preview, "preview"),
    ):
        chunk = asyncio.run(fn(steps))
        assert (
            json.loads(chunk.content[0].text) == request(route, {"steps": steps}).json()
        )
