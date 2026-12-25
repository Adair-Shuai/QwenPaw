"""Request-scoped Petrel instance selection through the in-process ASGI app."""

import asyncio
import json
import os
from types import SimpleNamespace

import httpx
import psutil
import pytest
from fastapi import FastAPI

from plugins.bundle.petrel import client, router, studio

HEADER = "X-Petrel-Pid"
PIN = "UGSCI_PETREL_PID"


@pytest.fixture
def host(monkeypatch):
    # Replace the OS edges, leaving real process filtering, HTTP dependencies,
    # planning, project-token binding, framing and receipt checks in use.
    state = SimpleNamespace(
        pids=[23, 17], checked=[], calls=[], error=None, on_frame=None, block=None
    )

    def process(pid):
        state.checked.append(pid)
        if state.error:
            raise state.error
        return SimpleNamespace(
            name=lambda: "Petrel.exe" if pid != 12 else "Other.exe",
            is_running=lambda: pid != 13,
        )

    def pipes(path):
        assert path == client.PIPE
        return [client.PREFIX + str(pid) for pid in state.pids]

    def transact(pid, data, timeout):
        frame = json.loads(data)
        state.calls.append((pid, frame))
        token = f"project-{pid}"
        result = {"pid": pid} if frame["op"] == "bridge.info" else {"open": True}
        receipt = {
            "v": 1,
            "id": frame["id"],
            "ok": True,
            "result": result,
            "project": token,
        }
        if frame["project"] and frame["project"] != token:
            receipt = {
                "v": 1,
                "id": frame["id"],
                **client.failure("PROJECT_MISMATCH", "stale token", frame["op"]),
            }
        if state.on_frame:
            state.on_frame(receipt)
        return json.dumps(receipt).encode() + b"\n"

    monkeypatch.delenv(PIN, raising=False)
    monkeypatch.setattr(client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.setattr(client, "os", SimpleNamespace(getenv=os.getenv, listdir=pipes))
    monkeypatch.setattr(psutil, "Process", process)
    monkeypatch.setattr(client, "_transact", transact)
    monkeypatch.setattr(router, "_agent", lambda request: "mapper")
    monkeypatch.setattr(studio, "check_permissions", lambda steps, agent: state.block)
    app = FastAPI()
    app.include_router(router.build_router(), prefix="/api/petrel")

    def http():
        return httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 5000)),
            base_url="http://127.0.0.1/api/petrel/",
            headers={"X-Petrel-Studio": "1"},
        )

    async def send(path, pid=None, *, headers=None, body=None):
        async with http() as h:
            response = await h.request(
                "GET" if body is None else "POST",
                path,
                headers=headers if pid is None else {HEADER: str(pid)},
                json=body,
            )
            assert client._REQUEST_PID.get() is None
            return response

    state.http = http
    state.send = lambda *a, **kw: asyncio.run(send(*a, **kw))
    return state


def test_candidate_refresh_has_no_project_ipc_or_process_details(host, monkeypatch):
    assert host.send("schema").json()["capabilities"]["instances"] is True
    host.pids.extend([12, 13, 23, "023", 0, "w", 2**32])
    refresh = host.send("instances", 99)
    assert refresh.json() == {"ok": True, "pids": [17, 23], "pinned": None}
    assert refresh.headers["cache-control"] == "no-store"
    assert host.checked == [12, 13, 17, 23]
    monkeypatch.setenv(PIN, "23")
    host.checked.clear()
    assert host.send("instances", 17).json() == {"ok": True, "pids": [23], "pinned": 23}
    assert host.checked == [23]
    host.pids = [17]
    assert host.send("instances").json() == {"ok": True, "pids": [], "pinned": 23}
    assert not host.calls


@pytest.mark.parametrize(
    "values",
    [
        [""],
        ["0"],
        ["01"],
        ["-1"],
        ["+1"],
        [" 17"],
        ["17 "],
        ["17,23"],
        ["17", "23"],
        ["17", "17"],
        ["1.0"],
        ["4294967296"],
        ["1" * 5000],
    ],
)
def test_reject_noncanonical_or_repeated_header_before_discovery(host, values):
    headers = [(HEADER if i == 0 else HEADER.lower(), v) for i, v in enumerate(values)]
    response = host.send("connection", headers=headers)
    assert response.status_code == 400
    detail = response.json()["detail"]
    assert detail["code"] == "INVALID_PETREL_PID" and detail["target"] == HEADER
    assert not host.calls and not host.checked


def test_startup_pin_cannot_be_overridden_or_leak_to_other_tools(host, monkeypatch):
    monkeypatch.setenv(PIN, "17")
    for endpoint in ["connection", "schema"]:
        response = host.send(endpoint, 23)
        assert response.status_code == 409
        assert response.json()["detail"]["code"] == "PETREL_PID_PINNED"
    assert not host.checked and not host.calls
    for pid in (17, None):
        assert host.send("connection", pid).json()["bridge"]["pid"] == 17
    assert client.request("bridge.info", {})["result"]["pid"] == 17
    assert set(host.checked) == {17}
    monkeypatch.setenv(PIN, "017")
    assert host.send("instances").json()["error"]["code"] == "INVALID_PETREL_PID"
    error = host.send("connection").json()["error"]
    assert error["code"] == "INVALID_PETREL_PID" and error["target"] == PIN
    assert len(host.calls) == 5


def test_no_implicit_selection_and_no_fallback_when_instance_closes(host):
    error = host.send("connection").json()["error"]
    assert error["code"] == "AMBIGUOUS_SESSION" and error["pids"] == [17, 23]
    host.pids = [23]
    error = host.send("connection", 17).json()["error"]
    assert error["target"] == "17" and error["code"] == "BRIDGE_OFFLINE"
    assert not error["submitted"] and error["reason"] == "instance_unavailable"
    assert not host.calls
    # A process switch between bridge.info and project.info is unsafe even
    # for a caller who did not specify a PID.
    host.on_frame = lambda reply: setattr(host, "pids", [17])
    error = host.send("connection").json()["error"]
    assert error["target"] == "23" and not error["submitted"]
    assert len(host.calls) == 1 and host.calls[0][0] == 23
    reply = host.send("connection").json()
    assert reply["project"] == "project-17" and reply["bridge"]["pid"] == 17


def test_project_opened_mid_check_requires_a_new_connection_check(host):
    def open_project(receipt):
        if "pid" in receipt["result"]:
            receipt["project"] = ""

    host.on_frame = open_project
    error = host.send("connection", 23).json()["error"]
    assert error["code"] == "PROJECT_MISMATCH" and len(host.calls) == 2
    host.on_frame = None
    assert host.send("connection", 23).json()["project"] == "project-23"


def test_offline_preview_and_status_rejections_do_not_contact_the_bridge(host):
    assert (
        host.send("instances", headers={"x-forwarded-for": "192.0.2.1"}).status_code
        == 403
    )
    host.block = client.failure("TOOL_DISABLED", "disabled", "petrel_project_info")
    assert host.send("connection", 23).json()["error"]["code"] == "TOOL_DISABLED"
    plane = next(t["steps"] for t in studio.pipeline.templates() if t["id"] == "plane")
    assert host.send("preview", 99, body={"steps": plane}).json()["ok"]
    assert not host.checked and not host.calls
    host.error = PermissionError("private-file-name")
    response = host.send("instances")
    assert response.json()["error"]["reason"] == "discovery_failed"
    assert "private-file-name" not in response.text and not host.calls


@pytest.mark.parametrize("other", [None, True, 17.0, "17", 23])
def test_wrong_bridge_identity_rejected_before_project_lookup(host, other):
    host.on_frame = lambda reply: reply["result"].update(pid=other)
    error = host.send("connection", 17).json()["error"]
    assert error["code"] == "BRIDGE_IO"
    assert len(host.calls) == 1 and host.calls[0][1]["op"] == "bridge.info"


def test_execute_requires_correct_project_and_preserves_confirmation_denial(host):
    body = {
        "steps": [{"op": "cases.run", "params": {"case_id": "case1"}}],
        "project": "project-17",
    }
    assert host.send("execute", 23, body=body).json()["error"]["code"] == "READ_ONLY"
    body.update(read_only=False, project="")
    assert (
        host.send("execute", 23, body=body).json()["error"]["code"]
        == "PROJECT_REQUIRED"
    )
    assert not host.calls
    body.update(project="project-17")
    assert (
        host.send("execute", 23, body=body).json()["error"]["code"]
        == "PROJECT_MISMATCH"
    )
    body.update(project="project-23")
    host.on_frame = lambda reply: reply.update(
        client.failure("USER_CANCELLED", "local approval declined", "cases.run")
    )
    assert (
        host.send("execute", 23, body=body).json()["error"]["code"] == "USER_CANCELLED"
    )
    assert [(pid, frame["project"]) for pid, frame in host.calls] == [
        (23, "project-17"),
        (23, "project-23"),
    ]
    assert all(frame["args"] == {"case_id": "case1"} for _, frame in host.calls)


def test_overlapping_routes_and_thread_workers_release_selection(host, monkeypatch):
    async def exercise():
        entered = asyncio.Event()
        release = asyncio.Event()

        async def draft(prompt, agent):
            entered.set()
            await release.wait()
            if prompt == "fail":
                raise RuntimeError("draft failure")
            return await asyncio.to_thread(client.request, "bridge.info", {})

        monkeypatch.setattr(router, "draft", draft)
        async with host.http() as h:
            pending = asyncio.create_task(
                h.post("draft", headers={HEADER: "17"}, json={"prompt": "hold"})
            )
            await asyncio.wait_for(entered.wait(), timeout=5)
            other = await h.get("connection", headers={HEADER: "23"})
            assert other.json()["bridge"]["pid"] == 23
            assert client._REQUEST_PID.get() is None
            assert (await h.get("connection")).json()["error"][
                "code"
            ] == "AMBIGUOUS_SESSION"
            release.set()
            assert (await pending).json()["result"]["pid"] == 17
            with pytest.raises(RuntimeError, match="draft failure"):
                await h.post("draft", headers={HEADER: "17"}, json={"prompt": "fail"})
            assert client._REQUEST_PID.get() is None
            assert (
                client.request("bridge.info", {})["error"]["code"]
                == "AMBIGUOUS_SESSION"
            )
        assert [pid for pid, _ in host.calls] == [23, 23, 17]

    asyncio.run(exercise())
