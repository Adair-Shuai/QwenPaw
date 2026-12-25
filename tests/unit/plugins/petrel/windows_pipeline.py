"""Explicit Windows test. Only the Petrel project and approval are test objects."""

import json

from test_flow_integration import _PLANE, _run, _unpack, host  # noqa: F401

from integrations.petrel.tests.windows_host import test_server as pipe_server


def test_flowforge_plane_crosses_windows_pipe(host, monkeypatch):  # noqa: F811 - registered pytest fixture
    monkeypatch.setattr(host.client, "request", host.real_request)
    with pipe_server(host.client):
        session = host.client.request("project.info", {})
        assert session["ok"], session
        inputs = {**_PLANE, "name": "演示面 A", "project": session["project"]}
        draft = _unpack(host.draft("plane"))
        assert draft["ok"] and not draft["executed"]
        stale = _run(host, draft["flow_id"], dict(inputs, project="earlier"))
        assert stale["status"] == "failed" and "PROJECT_MISMATCH" in json.dumps(stale)
        run = _run(host, draft["flow_id"], inputs)
        assert run["status"] == "completed", run
        created, measured = [
            json.loads(run["outputs"][key]) for key in ("create", "area")
        ]
        assert created["project"] == measured["project"] == session["project"]
        assert created["result"]["name"] == inputs["name"]
        assert created["result"]["samples"] == 99
        assert measured["result"]["id"] == created["result"]["id"]
        assert measured["result"]["area"] == 4000
