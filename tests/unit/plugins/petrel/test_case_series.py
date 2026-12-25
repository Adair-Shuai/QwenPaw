"""Legacy curve RPCs, with synthetic frames and no desktop or model."""

import asyncio
import inspect
import json
import sys
from collections import OrderedDict
from datetime import datetime, timedelta
from types import SimpleNamespace

import httpx
import pytest
from agentscope.message import ToolResultState
from fastapi import FastAPI

from plugins.bundle.petrel import (
    client,
    debugger,
    flow_integration,
    petrel_agent,
    pipeline,
    router,
    series,
    studio,
    tools,
)
from plugins.bundle.petrel.operations import prepare

OP = "cases.series"
TARGET = {
    "case_id": "fixture-id",
    "metric": "Fixture metric",
    "category": "Area A",
}
ARGS = {**TARGET, "full_stats": True}
PROJECT = "fixture-session"


def sample(i):
    stamp = datetime(2020, 1, 1) + timedelta(seconds=i)
    return {"date": stamp.isoformat() + ".0000000", "raw": i}


@pytest.fixture
def bridge(monkeypatch):
    state = SimpleNamespace(
        pids=[19],
        calls=[],
        total=201,
        at=sample,
        alter=None,
        denied=False,
        project=PROJECT,
    )

    def rpc(pid, payload, timeout):
        frame = json.loads(payload)
        assert pid in state.pids and timeout == 120
        assert frame["op"] == OP and frame["v"] == 1
        args = frame["args"]
        # Exactly the old bridge's public argument names. No fallback to an
        # identity, commands, directory, workflow or mutation RPC.
        assert set(args) <= set(TARGET) | {"offset", "limit"}
        assert all(args[k] == v for k, v in TARGET.items())
        offset, limit = args.get("offset", 0), args.get("limit", 50)
        state.calls.append((pid, frame))
        items = [
            state.at(i)
            for i in range(offset, min(offset + limit, state.total))
        ]
        body = dict(
            v=1,
            id=frame["id"],
            ok=True,
            project=state.project,
            result=dict(
                **TARGET,
                name="Synthetic curve",
                template="Fixture",
                unit_verified=False,
                offset=offset,
                total=state.total,
                items=items,
                has_more=offset + len(items) < state.total,
            ),
        )
        if state.alter:
            state.alter(body)
        return json.dumps(body).encode("utf-8") + b"\n"

    monkeypatch.delenv("UGSCI_PETREL_PID", raising=False)
    monkeypatch.setattr(client, "sys", SimpleNamespace(platform="win32"))
    monkeypatch.setattr(client, "_connected_pids", lambda: list(state.pids))
    monkeypatch.setattr(client, "_transact", rpc)
    monkeypatch.setattr(debugger, "_SESSIONS", OrderedDict())
    monkeypatch.setattr(router, "_agent", lambda request: "synthetic-agent")
    monkeypatch.setattr(
        petrel_agent, "record_execution", lambda *a, **kw: None
    )

    def permissions(steps, agent):
        assert agent == "synthetic-agent"
        assert [step["op"] for step in steps] == [OP]
        if state.denied:
            return client.failure(
                "TOOL_DISABLED", "Synthetic denial", OP, index=1
            )
        return None

    monkeypatch.setattr(studio, "check_permissions", permissions)
    yield state
    assert client._REQUEST_PID.get() is None


def step(**overrides):
    return {"op": OP, "params": {**ARGS, **overrides}}


def tool_result(*args, **kwargs):
    chunk = asyncio.run(tools.petrel_cases_series(*args, **kwargs))
    result = json.loads(chunk.content[0].text)
    expected = (
        ToolResultState.SUCCESS if result["ok"] else ToolResultState.ERROR
    )
    assert chunk.state == expected
    return result


def http(route, **overrides):
    app = FastAPI()
    app.include_router(router.build_router(), prefix="/api/petrel")
    body = dict(steps=[step()], project=PROJECT, read_only=True)
    if route == "debug":
        body.update(index=1, end=1)
    body.update(overrides)

    async def run():
        # In-process ASGI transport only. No port or network server.
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 8000)),
            base_url="http://127.0.0.1/api/petrel/",
            headers={"X-Petrel-Studio": "1", "X-Petrel-Pid": "19"},
        ) as session:
            response = await session.post(route, json=body)
            assert response.status_code == 200
            return response.json()

    return asyncio.run(run())


def test_page_compatibility_tool_form_and_flow_draft(bridge):
    signature = inspect.signature(tools.petrel_cases_series)
    assert list(signature.parameters) == [
        "case_id",
        "metric",
        "category",
        "limit",
        "offset",
        "project",
        "full_stats",
    ]
    assert signature.parameters["full_stats"].default is False
    schema = studio.definition()["operations"][OP]
    assert schema["fields"]["full_stats"]["type"] == "bool"
    assert schema["values"]["full_stats"] is False
    assert not schema["requires_confirmation"]
    assert "60000" in schema["fields"]["full_stats"]["description"]
    for receipt in [
        tool_result(*TARGET.values(), 2, 1, PROJECT),
        client.request(
            OP,
            {**TARGET, "limit": 2, "offset": 1, "full_stats": False},
            PROJECT,
        ),
        client.request(OP, {**TARGET, "limit": 2, "offset": 1}, PROJECT),
    ]:
        assert receipt["result"]["items"] == [sample(1), sample(2)]
        assert "full_stats" not in receipt["result"]
    for _, frame in bridge.calls:
        assert frame["project"] == PROJECT
        assert frame["args"] == dict(**TARGET, limit=2, offset=1)
    compose = flow_integration.build_flow_tools(None)[-1]
    draft = asyncio.run(compose([step()], "Curve"))
    doc = json.loads(draft.content[0].text)
    assert doc["nodes"]["step_1"]["inputs"] == ARGS
    assert len(doc["nodes"]) == 1 and len(bridge.calls) == 3


@pytest.mark.parametrize(
    "params",
    [
        {"offset": 1},
        {"limit": 200},
        {"limit": 0},
        {"offset": False},
        {"full_stats": "true"},
        {"full_stats": 1},
        {"full_stats": None},
        {"unexpected": "not-a-wire-key"},
        {"case_id": ""},
        {"metric": " "},
    ],
)
def test_invalid_options_fail_before_any_rpc(bridge, params):
    req = step(**params)
    assert not prepare(OP, req["params"])["valid"]
    assert not pipeline.plan([req])["ok"]
    assert (
        client.request(OP, req["params"])["error"]["code"]
        == "INVALID_ARGUMENT"
    )
    assert tool_result(**req["params"])["error"]["code"] == "INVALID_ARGUMENT"
    assert not bridge.calls


def test_modern_vector_id_does_not_require_legacy_template(bridge):
    def change(reply):
        reply["result"].update(provider="project_results", template=None)

    bridge.alter = change
    stats = tool_result(**ARGS)["result"]
    assert stats["full_stats"] and stats["template"] is None
    assert stats["provider"] == "project_results"
    assert stats["unit_verified"] is False and stats["total"] == 201

    def mixed(reply):
        if not reply["result"]["offset"]:
            change(reply)

    bridge.alter = mixed
    assert tool_result(**ARGS)["error"]["code"] == "SERIES_CHANGED"


def test_well_state_counts_across_pages_without_numeric_averages(
    bridge, monkeypatch
):
    monkeypatch.setitem(TARGET, "metric", "WELL_STATE")
    bridge.at = lambda i: {
        **sample(i),
        "raw": 3 if i < 198 else {198: 1.0, 199: None, 200: 2}[i],
    }

    def modern(reply):
        reply["result"].update(provider="project_results", template=None)

    bridge.alter = modern
    result = tool_result(**TARGET, full_stats=True)["result"]
    assert result["pages"] == 2
    assert result["total"] == 201 and result["valid"] == 200
    assert result["missing"] == 1 and result["last"] == 2
    assert result["state_counts"] == {
        "1": 1, "2": 1, "3": 198, "4": 0, "5": 0, "6": 0, "other": 0
    }
    assert all(result[k] is None for k in ("min", "max", "mean", "delta"))

    # Preserve unexpected raw codes in the endpoint fields. They are not
    # missing values, nor should they be assigned a known state.
    bridge.total = 6
    bridge.at = lambda i: {**sample(i), "raw": [0, -1, 1.5, 6, 7, 9][i]}
    stats = tool_result(**TARGET, full_stats=True)["result"]
    assert stats["state_counts"]["6"] == 1
    assert stats["state_counts"]["other"] == 5
    assert stats["zeros"] == 1 and stats["missing"] == 0
    assert (stats["first"], stats["last"]) == (0, 9)


def test_well_filter_never_leaks_into_legacy_default_calls(monkeypatch):
    from plugins.bundle.petrel.operations import prepare

    calls = []

    def capture(op, args, project):
        calls.append((op, args, project))
        return {"ok": True, "result": {"items": []}}

    monkeypatch.setattr(client, "_request_once", capture)
    args = {"case_id": "a", "category": ""}
    client.request("cases.results", args, PROJECT)
    assert args["category"] == ""
    assert calls[-1] == ("cases.results", {"case_id": "a"}, PROJECT)
    args["category"] = "WELL:Q-2"
    client.request("cases.results", args, PROJECT)
    assert calls[-1][1]["category"] == "WELL:Q-2"
    assert prepare("cases.results", args)["valid"]
    assert list(inspect.signature(tools.petrel_cases_results).parameters) == [
        "case_id",
        "limit",
        "offset",
        "project",
        "category",
    ]
    for cat in ("WELL:", "WELL: Q-2", "field", "Q-2", "well:Q-2", None):
        assert not prepare("cases.results", {**args, "category": cat})["valid"]


def test_complete_scan_uses_one_session_and_preserves_identity(bridge):
    values = [None, 0, -0.0, -4.5, 6.5] + [1] * 195 + [None]
    bridge.at = lambda i: {**sample(i), "raw": values[i]}
    response = tool_result(**ARGS, limit=50, offset=0)
    assert response["project"] == PROJECT and response["v"] == 1
    assert [pid for pid, _ in bridge.calls] == [19, 19]
    first, last = [frame for _, frame in bridge.calls]
    assert first["id"] == response["id"] and first["id"] != last["id"]
    assert first["project"] == "" and last["project"] == PROJECT
    assert first["args"] == dict(**TARGET, offset=0, limit=200)
    assert last["args"] == dict(**TARGET, offset=200, limit=200)
    assert response["result"] == dict(
        **TARGET,
        full_stats=True,
        pages=2,
        page_size=200,
        total=201,
        valid=199,
        missing=2,
        zeros=2,
        duplicate_dates=0,
        first_date=sample(0)["date"],
        last_date=sample(200)["date"],
        first=None,
        last=None,
        min=-4.5,
        max=6.5,
        mean=197 / 199,
        delta=None,
        name="Synthetic curve",
        template="Fixture",
        unit_verified=False,
    )
    assert "items" not in response["result"]


@pytest.mark.parametrize(
    "values,delta",
    [
        ([], None),
        ([None, None], None),
        ([0], 0),
        ([None, 2], None),
        ([2, None], None),
        ([10, None, -3], -13),
    ],
)
def test_empty_missing_and_endpoint_rules(bridge, values, delta):
    bridge.total = len(values)
    bridge.at = lambda i: {**sample(i), "raw": values[i]}
    result = client.request(OP, ARGS, PROJECT)["result"]
    assert result["pages"] == 1
    assert result["total"] == len(values)
    assert result["first"] == (values[0] if values else None)
    assert result["last"] == (values[-1] if values else None)
    assert result["delta"] == delta
    assert result["first_date"] == (sample(0)["date"] if values else None)
    assert result["last_date"] == (
        sample(len(values) - 1)["date"] if values else None
    )
    if not result["valid"]:
        assert result["min"] is result["max"] is result["mean"] is None


def test_date_precision_and_equivalent_instants_across_pages(bridge):
    def at(i):
        if i == 199:
            return {"date": "2020-02-29T08:00:00.0000001+08:00", "raw": 199}
        if i == 200:
            return {"date": "2020-02-29T00:00:00.0000001Z", "raw": 200}
        return {"date": f"2020-01-01T00:00:00.{i:07d}Z", "raw": i}

    bridge.at = at
    result = client.request(OP, ARGS)["result"]
    assert result["duplicate_dates"] == 1 and result["valid"] == 201
    assert result["first_date"] == at(0)["date"]
    assert result["last_date"] == at(200)["date"]
    assert result["mean"] == 100 and result["delta"] == 200


@pytest.mark.parametrize(
    "dates",
    [
        ["2020-02-30"],
        ["2020-01-01T24:00:00"],
        ["not-a-date"],
        [None],
        ["2020-01-01T12:00:00+08:99"],
        ["2020-01-01T12:00:00.12345678"],
        ["2020-01-01", "2020-01-01T12:00:00Z"],
        ["2020-01-01T12:00:00.0000002Z", "2020-01-01T12:00:00.0000001Z"],
    ],
)
def test_bad_dates_never_produce_stats(bridge, dates):
    bridge.total = len(dates)
    bridge.at = lambda i: dict(date=dates[i], raw=i)
    assert client.request(OP, ARGS)["error"]["code"] == "SERIES_INVALID"


@pytest.mark.parametrize(
    "raw",
    [
        "1",
        False,
        {},
        [],
        10**400,
        float("inf"),
        float("nan"),
    ],
)
def test_only_finite_numeric_or_null_values(bridge, raw):
    bridge.total = 1
    bridge.at = lambda i: dict(raw=raw, date="2000-01-01")
    response = client.request(OP, ARGS)
    assert response["error"]["code"] in ("SERIES_INVALID", "BRIDGE_IO")
    assert "result" not in response


def test_mean_stable_when_intermediate_float_sum_would_overflow(bridge):
    bridge.total = 2
    large = sys.float_info.max
    bridge.at = lambda i: {**sample(i), "raw": large}
    assert client.request(OP, ARGS)["result"]["mean"] == large
    bridge.at = lambda i: {**sample(i), "raw": large if i else -large}
    assert client.request(OP, ARGS)["error"]["code"] == "SERIES_INVALID"


@pytest.mark.parametrize(
    "values,code",
    [
        ({"case_id": "other"}, "SERIES_CHANGED"),
        ({"metric": "other"}, "SERIES_CHANGED"),
        ({"category": "other"}, "SERIES_CHANGED"),
        ({"name": "other"}, "SERIES_CHANGED"),
        ({"template": "other"}, "SERIES_CHANGED"),
        ({"template": None}, "SERIES_INVALID"),
        ({"total": 202}, "SERIES_CHANGED"),
        ({"offset": 0}, "SERIES_INVALID"),
        ({"offset": 200.0}, "SERIES_INVALID"),
        ({"total": True}, "SERIES_INVALID"),
        ({"has_more": True}, "SERIES_INVALID"),
        ({"has_more": 0}, "SERIES_INVALID"),
        ({"items": []}, "SERIES_INVALID"),
        ({"items": [sample(0)]}, "SERIES_INVALID"),
        ({"items": [sample(200)] * 201}, "SERIES_INVALID"),
        ({"items": [{"date": "2020-02-29"}]}, "SERIES_INVALID"),
        ({"unit_verified": True}, "SERIES_INVALID"),
    ],
)
def test_bad_second_page_discards_all_data(bridge, values, code):
    def alter(frame):
        if frame["result"]["offset"]:
            frame["result"].update(values)

    bridge.alter = alter
    response = client.request(OP, ARGS)
    assert response["error"]["code"] == code and "result" not in response
    assert response["error"]["offset"] == 200
    assert len(bridge.calls) == 2


@pytest.mark.parametrize(
    "field,value",
    [
        ("id", "incorrect"),
        ("v", True),
        ("project", "changed"),
        ("project", ""),
        ("unexpected", "x" * client.MAX_FRAME),
    ],
    ids=["id", "protocol", "session", "missing", "oversize"],
)
def test_invalid_frames_stop_immediately(bridge, field, value):
    bridge.alter = lambda frame: frame.update({field: value})
    response = client.request(OP, ARGS, PROJECT)
    assert response["error"]["code"] == "BRIDGE_IO"
    assert len(bridge.calls) == 1 and "result" not in response


def test_first_page_requires_nonempty_session(bridge):
    bridge.project = ""
    assert client.request(OP, ARGS)["error"]["code"] == "PROJECT_REQUIRED"
    assert len(bridge.calls) == 1


def test_project_is_only_bound_at_the_request_boundary(bridge):
    result = client.request(OP, {**ARGS, "project": "elsewhere"}, PROJECT)
    assert result["error"]["code"] == "INVALID_ARGUMENT"
    assert not bridge.calls


def test_repeated_request_id_cannot_be_accepted_twice(bridge, monkeypatch):
    monkeypatch.setattr(client, "uuid4", lambda: SimpleNamespace(hex="a" * 32))
    result = client.request(OP, ARGS, PROJECT)
    assert result["error"]["code"] == "SERIES_INVALID"
    assert result["error"]["offset"] == 200
    assert len(bridge.calls) == 2


def test_lost_second_frame_is_not_automatically_retried(bridge):
    def timeout(frame):
        if frame["result"]["offset"] == 200:
            raise TimeoutError("lost second response")

    bridge.alter = timeout
    result = tool_result(**ARGS)
    assert result["error"]["code"] == "BRIDGE_IO"
    assert "result" not in result
    assert len(bridge.calls) == 2


def test_no_switch_to_replacement_process(bridge):
    bridge.alter = lambda _: setattr(bridge, "pids", [44])
    response = client.request(OP, ARGS)
    assert response["error"]["code"] == "BRIDGE_OFFLINE"
    assert response["error"]["target"] == "19"
    assert len(bridge.calls) == 1
    assert client._REQUEST_PID.get() is None
    bridge.pids = [19, 44]
    assert client.request(OP, ARGS)["error"]["code"] == "AMBIGUOUS_SESSION"
    assert len(bridge.calls) == 1
    with client.bind_instance("44"):
        assert client.request(OP, ARGS)["ok"]
        assert all(pid == 44 for pid, _ in bridge.calls[1:])
        assert client._REQUEST_PID.get() == "44"
    with client.bind_instance(""):
        assert client.request(OP, ARGS)["ok"]
        assert client._REQUEST_PID.get() == "44"


def test_pin_change_is_not_an_instruction_to_restart(bridge, monkeypatch):
    bridge.alter = lambda _: monkeypatch.setenv("UGSCI_PETREL_PID", "44")
    response = client.request(OP, ARGS)
    assert response["error"]["code"] == "PETREL_PID_PINNED"
    assert len(bridge.calls) == 1


def test_changed_project_and_stale_request_are_not_merged(bridge):
    bridge.alter = lambda _: setattr(bridge, "project", "replacement")
    assert client.request(OP, ARGS)["error"]["code"] == "BRIDGE_IO"
    assert bridge.calls[1][1]["project"] == PROJECT
    assert len(bridge.calls) == 2
    bridge.alter = lambda receipt: receipt.update(id=bridge.calls[0][1]["id"])
    assert client.request(OP, ARGS)["error"]["code"] == "BRIDGE_IO"


def test_bridge_error_survives_and_no_automatic_retry(bridge):
    expected = client.failure(
        "RESULTS_NOT_LOADED",
        "load selected results",
        OP,
        reason="fixture",
        retryable=False,
    )

    def alter(receipt):
        if receipt["result"]["offset"]:
            del receipt["result"]
            receipt.update(expected)

    bridge.alter = alter
    response = tool_result(**ARGS)
    assert response == dict(
        v=1, id=bridge.calls[1][1]["id"], project=PROJECT, **expected
    )
    assert len(bridge.calls) == 2


def test_exact_bound_and_no_extra_tail_page(bridge):
    bridge.total = 60000
    result = client.request(OP, ARGS)["result"]
    assert result["total"] == result["valid"] == 60000
    assert result["pages"] == len(bridge.calls) == 300
    assert result["mean"] == 29999.5 and result["delta"] == 59999
    assert len({frame["id"] for _, frame in bridge.calls}) == 300
    assert len(json.dumps(result)) < 1024
    bridge.total = 60001
    assert client.request(OP, ARGS)["error"]["code"] == "SERIES_LIMIT"
    assert len(bridge.calls) == 301


def test_deadline_prevents_more_calls(bridge, monkeypatch):
    time = iter([0, 1, 301])
    monkeypatch.setattr(series, "monotonic", lambda: next(time))
    assert client.request(OP, ARGS)["error"]["code"] == "SERIES_TIMEOUT"
    assert len(bridge.calls) == 1


@pytest.mark.parametrize("route", ["execute", "debug"])
def test_workbench_uses_the_same_target_and_closes_on_failure(bridge, route):
    bridge.pids = [45, 19]
    body = http(route)
    assert body["ok"] and body["executed"]
    assert body["steps"][0]["result"]["mean"] == 100
    assert len(bridge.calls) == 2
    assert all(
        pid == 19 and frame["project"] == PROJECT
        for pid, frame in bridge.calls
    )
    assert body["steps"][0]["request_id"] == bridge.calls[0][1]["id"]
    if route == "debug":
        assert body["completed"] == [1]
    bridge.alter = lambda frame: frame["result"].update(template="")
    bad = http(
        route, **({"session": body["session"]} if route == "debug" else {})
    )
    assert not bad["ok"] and bad["error"]["code"] == "SERIES_INVALID"
    assert bad["error"]["index"] == 1 and "result" not in bad["steps"][0]
    if route == "debug":
        assert bad["completed"] == []
    rejected = http(route, steps=[step(limit=1)])
    assert rejected["error"]["code"] == "INVALID_ARGUMENT"
    assert "limit" in rejected["error"]["errors"]
    bridge.denied = True
    assert http(route)["error"]["code"] == "TOOL_DISABLED"
    assert len(bridge.calls) == 3
