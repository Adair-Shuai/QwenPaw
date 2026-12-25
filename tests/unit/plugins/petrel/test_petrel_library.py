"""Cross-browser local publication, optimistic update, recovery, and isolation."""

from copy import deepcopy

import pytest

from plugins.bundle.petrel import client, library, pipeline


@pytest.fixture
def workflow(tmp_path, monkeypatch):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "store"))
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("storage attempted IPC")
    )
    plane = next(s for s in pipeline.templates() if s["id"] == "plane")
    return {"name": "模型质检", "steps": plane["steps"], "breakpoints": [2]}


def test_workflow_library_persistence_revision_and_agent_isolation(workflow):
    first = library.request("field", {"action": "create", "doc": workflow})
    assert first["ok"] and not library.request("other")["result"]
    reopened = library.request("field")["result"][0]
    assert reopened["id"] == first["saved"] and reopened["doc"]["breakpoints"] == [2]
    assert pipeline.plan(reopened["doc"]["steps"])["ok"]
    key = {"id": first["saved"], "revision": 1}
    workflow["steps"][0]["params"]["nx"] += 1
    changed = library.request("field", {**key, "action": "replace", "doc": workflow})
    assert changed["ok"] and changed["result"][0]["revision"] == 2
    assert (
        library.request("field", {**key, "action": "replace", "doc": workflow})[
            "error"
        ]["code"]
        == "WORKFLOW_VERSION"
    )
    assert (
        library.request("field", {"action": "create", "doc": workflow})["error"]["code"]
        == "WORKFLOW_EXISTS"
    )
    assert not library.request("other", {**key, "action": "archive"})["ok"]
    archived = library.request("field", {**key, "revision": 2, "action": "archive"})
    assert archived["result"][0]["archived"]
    back = library.request("field", {**key, "revision": 3, "action": "restore"})
    assert not back["result"][0]["archived"] and back["result"][0]["revision"] == 4
    assert (
        back["result"][0]["doc"]["steps"][0]["params"]["nx"]
        == workflow["steps"][0]["params"]["nx"]
    )


def test_library_rejects_forged_receipts_tokens_and_invalid_nodes(workflow):
    for invalid in (
        {**workflow, "session": "token"},
        {**workflow, "result": {"id": "forged"}},
        {**workflow, "breakpoints": [False]},
        {**workflow, "breakpoints": [3]},
        {**workflow, "workflowSteps": {"1": "MakeHorizons"}},
        {**workflow, "steps": []},
        {**workflow, "steps": [{"op": "cases.run", "params": {}}]},
    ):
        assert not library.request("field", {"action": "create", "doc": invalid})["ok"]
    token = deepcopy(workflow)
    token["steps"][0]["params"]["project"] = "never saved"
    assert not library.request("field", {"action": "create", "doc": token})["ok"]
    assert library.request("field")["result"] == []


def test_library_byte_limit_applies_to_create_and_replace(workflow, monkeypatch):
    size = len(library._sanitize(workflow).encode("utf-8"))
    monkeypatch.setattr(library, "_LIBRARY_LIMIT", size)
    first = library.request("field", {"action": "create", "doc": workflow})
    assert first["ok"]
    update = {"action": "replace", "id": first["saved"], "revision": 1, "doc": workflow}
    assert library.request("field", update)["ok"]
    update["revision"] = 2
    workflow["name"] += "大"
    assert library.request("field", update)["error"]["code"] == "WORKFLOW_SIZE"
    assert (
        library.request("field", {"action": "create", "doc": workflow})["error"]["code"]
        == "WORKFLOW_SIZE"
    )
    assert library.request("field")["result"][0]["revision"] == 2
