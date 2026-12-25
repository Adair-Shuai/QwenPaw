"""Integration cases for the independent workbench and expert."""

import asyncio
import json

import httpx
import pytest
from fastapi import FastAPI

from plugins.bundle.petrel import client, library, pipeline, router, studio, tools


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "storage"))
    monkeypatch.setattr(client, "request", lambda *_: pytest.fail("Unexpected IPC"))


def _config():
    return {
        "dataset": "geo-" + "c" * 16,
        "checkpoint": "d" * 16,
        "start": "properties",
        "end": "qc",
        "params": {"properties": {"neighbors": {"ref": "item.value"}}},
        "items": [{"id": "trial", "value": 6}],
        "conditions": [{"ref": "qc.active_cells", "op": ">=", "value": 1}],
    }


def test_experiment_library_is_separate_and_cannot_store_execution_authority():
    doc = {"name": "取值试验", "config": _config()}
    create = {"action": "create", "doc": doc}
    make = library.request("a", create, recipes=True)
    assert make["ok"] and make["result"][0]["doc"] == doc
    assert not library.request("b", recipes=True)["result"]
    assert not library.request("a")["result"]
    assert not library.request("a", create)["ok"]
    for key in ("project", "steps", "run", "session", "receipt"):
        forged = dict(doc, name="bad", config={**_config(), key: "x"})
        assert not library.request("a", dict(create, doc=forged), recipes=True)["ok"]
        assert not library.request(
            "a", dict(create, doc={**doc, "name": "bad", key: "x"}), recipes=True
        )["ok"]
    stale = dict(create, action="replace", id=make["saved"], revision=2)
    assert not library.request("a", stale, recipes=True)["ok"]
    assert len(library.request("a", recipes=True)["result"]) == 1


def test_assembly_http_isolation_and_reads_only():
    app = FastAPI()
    app.include_router(router.build_router(), prefix="/api/petrel")

    async def check():
        transport = httpx.ASGITransport(app=app, client=("127.0.0.1", 4711))
        headers = {"X-Agent-Id": "geo", "X-Petrel-Studio": "1"}
        async with httpx.AsyncClient(
            transport=transport,
            base_url="http://127.0.0.1:5173/api/petrel/",
            headers=headers,
        ) as call:
            schema = (await call.get("schema")).json()
            assert all(
                schema["capabilities"][k]
                for k in ("scoped_edit", "petrel_agent", "composition")
            )
            for endpoint in ("compose", "experiments", "assistant", "edit"):
                assert (
                    await call.post(endpoint, json={}, headers={"Origin": "https://remote.invalid"})
                ).status_code == 403
            record = {"name": "试验定义", "config": _config()}
            result = (await call.post("experiments", json={"action": "create", "doc": record})).json()
            assert result["ok"]
            assert (await call.get("experiments")).json()["result"][0]["doc"] == record
            assert not (await call.get("experiments", headers={"X-Agent-Id": "b"})).json()["result"]
            assert not (await call.get("library")).json()["result"]
            answer = (await call.post("compose", json={"config": _config()})).json()
            assert not answer["ok"] and answer["error"]["target"] == "mode"
            c = dict(_config(), start="import", end="import")
            assert not (await call.post("compose", json={"mode": "run", "config": c})).json()["ok"]

    asyncio.run(check())


def test_specialist_tools_share_case_signals_and_previews(monkeypatch):
    monkeypatch.setattr("qwenpaw.app.agent_context.get_current_agent_id", lambda: "petrel")
    monkeypatch.setattr(studio, "check_permissions", lambda *_: None)

    def call(coro):
        return json.loads(asyncio.run(coro).content[0].text)

    steps = next(x["steps"] for x in pipeline.templates() if x["id"] == "plane")
    old = steps[0]["params"]["dx"]
    # A valid proposal alone proves no execution. Record a real failure and
    # then recheck the exact field against the same workflow target.
    assert not call(tools.petrel_edit_preview(steps, 1, 1, "nx=-1"))["ok"]
    assert call(tools.petrel_edit_preview(steps, 1, 1, "nx=15"))["ok"]
    proposal = call(tools.petrel_edit_preview(steps, 1, 1, "I 向间距改为 8 米"))
    assert proposal["ok"] and not proposal["executed"]
    assert steps[0]["params"]["dx"] == old
    assert proposal["changes"][0]["after"] == 8
    result = call(tools.petrel_experience("surfaces.plane"))
    assert result["ok"] and not result["executed"]
    assert result["signals"] and "surfaces.plane" in result["signals"][0]
    assert not call(tools.petrel_experiment(_config(), run="yes"))["ok"]
    assert not call(tools.petrel_experiment(dict(_config(), start="import")))["ok"]
    assert not call(tools.petrel_experience("unregistered"))["ok"]
