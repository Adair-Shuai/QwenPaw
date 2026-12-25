"""Isolated cases, real local FTS, real debugger. No external provider or IPC."""

import asyncio
import json
import sqlite3
from copy import deepcopy

import pytest
import httpx
from fastapi import FastAPI

from plugins.bundle.petrel import (
    catalog,
    client,
    debugger,
    geology,
    knowledge,
    petrel_agent as assistant,
    petrel_memory as memory,
    pipeline,
    router,
    scoped_edit,
    studio,
)


@pytest.fixture(autouse=True)
def isolated(tmp_path, monkeypatch):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "local"))
    monkeypatch.setenv("UGSCI_PETREL_ROOT", str(tmp_path / "install"))
    monkeypatch.setenv("UGSCI_ECLIPSE_HELP", str(tmp_path / "ecl"))
    monkeypatch.delenv("UGSCI_OCEAN_HELP", raising=False)
    monkeypatch.setattr(
        client, "request", lambda *_: pytest.fail("assistant attempted IPC")
    )
    monkeypatch.setattr(
        router, "active_model", lambda *_: pytest.fail("external model")
    )
    monkeypatch.setattr(catalog, "_read", lambda *_: ([], []))
    monkeypatch.setattr(studio, "check_permissions", lambda *_: None)
    monkeypatch.setattr(debugger, "_SESSIONS", type(debugger._SESSIONS)())
    monkeypatch.setattr(assistant, "_THREADS", type(assistant._THREADS)())


def call(action, agent="field", **body):
    return asyncio.run(assistant.handle(agent, {"action": action, **body}))


def status(agent="field"):
    return call("status", agent)["result"]


def plane():
    steps = next(t for t in pipeline.templates() if t["id"] == "plane")["steps"]
    steps[0]["params"]["name"] = "PrivateModel-322"
    return steps


def record(body, reply, phase="debug", agent="field"):
    original = deepcopy(reply)
    result = assistant.record_execution(agent, body, reply, phase=phase)
    assert original == reply
    assert result["ok"]
    return result["recorded"]


def test_repair_records_local_proof_without_persisting_values(tmp_path, monkeypatch):
    steps = plane()
    steps[0]["params"]["dx"] = -2
    body = {"steps": steps}
    assert record(body, pipeline.plan(steps), "plan") == 1
    bad = status()["cases"][0]
    assert bad["status"] == "failed" and bad["fields"] == ["dx"]
    steps[0]["params"]["dx"] = 98765.678
    assert record(body, pipeline.plan(steps), "plan") == 1
    validated = status()["cases"][0]
    assert validated["status"] == "validated" and validated["changed"] == ["dx"]
    assert validated["id"] == bad["id"] and validated["prior_proof"] == bad["proof"]
    request = {**body, "index": 1, "read_only": False, "project": "InternalProject-985"}
    calls = []

    def peer(op, args, project):
        calls.append(op)
        if len(calls) <= 2:
            return client.failure("INVALID_ARGUMENT", "secret-error-in-catch", "dx")
        return {
            "ok": True,
            "project": project,
            "result": {"id": "private-id-489", "verified": True},
        }

    monkeypatch.setattr(client, "request", peer)
    answer = debugger.debug(request, "field")
    assert record(request, answer) == 1
    request["session"] = answer["session"]
    assert record(request, debugger.debug(request, "field")) == 1
    previous = status()["cases"][0]
    assert previous["count"] == 2 and previous["status"] == "failed"
    steps[0]["params"]["dx"] = 65432.123
    ret = debugger.debug(request, "field")
    assert ret["ok"] and record(request, ret) == 1
    repaired = status()["cases"][0]
    assert repaired["status"] == "recovered" and repaired["changed"] == ["dx"]
    assert repaired["id"] == previous["id"] and repaired["evidence"] == "readback"
    assert repaired["prior_proof"] == previous["proof"] != repaired["proof"]
    assert len(calls) == 3 and status("another")["total"] == 0
    assert assistant.hints("field", "cases.status") == []
    assert any(
        "INVALID_ARGUMENT" in s for s in assistant.planning_signals("field", steps)
    )
    files = list((tmp_path / "local").rglob("*.sqlite*"))
    raw = b"".join(p.read_bytes() for p in files)
    for value in (
        "PrivateModel-322",
        "InternalProject-985",
        "secret-error-in-catch",
        "private-id-489",
        "98765.678",
        "65432.123",
        answer["session"],
    ):
        assert value.encode() not in raw and value not in json.dumps(status())


def test_cases_never_promote_submissions_inventory_or_user_fabrications():
    for action in ("record", "execute", "import", "debug"):
        assert not call(action, error={"code": "OCEAN_ERROR"})["ok"]
    assert not call("ask", question="核对", receipt={"verified": True})["ok"]
    assert not call("ask", question="核对", project="private")["ok"]
    assert not call("ask", question="核对", ops=["invented.operation"])["ok"]
    assert status()["total"] == 0
    op = "geology.check"
    body = {"index": 1, "steps": [{"op": op, "params": {"kind": "faults"}}]}
    row = {
        "index": 1,
        "op": op,
        "ok": True,
        "result": {"kind": "faults", "verified": True, "inventory_only": True},
    }
    reply = {"ok": True, "executed": True, "steps": [row]}
    assert record(body, reply) == 0
    assert record(body, {"ok": False, "message": "OCEAN_ERROR"}) == 0
    assert record(body, {"ok": False, "error": {"code": "PRIVATE-WELL-321"}}) == 0
    op = "cases.run"
    row.update(op=op, result={"status": "run_requested", "verified": True})
    body = {"index": 1, "steps": [{"op": op, "params": {"case_id": "test"}}]}
    assert record(body, reply) == 1 and status()["cases"][0]["status"] == "review"
    reply["executed"] = False
    assert record(body, reply) == 0
    reply.update(ok=False, error={"code": "OUTCOME_UNKNOWN", "index": 1})
    assert record(body, reply) == 1
    assert status()["cases"][0]["status"] == "unknown"


def test_cases_require_matching_target_and_readback_to_link_recovery():
    body = {"index": 1, "steps": plane(), "project": "P"}
    fail = {
        "session": "session-a",
        "ok": False,
        "error": {"code": "INVALID_ARGUMENT", "index": 1},
    }
    assert record(body, fail) == 1
    good = {
        "ok": True,
        "session": "session-a",
        "executed": True,
        "steps": [
            {
                "ok": True,
                "index": 1,
                "op": "surfaces.plane",
                "result": {"verified": True, "id": "surface"},
            }
        ],
    }
    assert record(body, {**good, "session": "different"}) == 1
    assert record({**body, "project": "Q"}, good) == 1
    body["steps"][0]["params"]["name"] = "Different"
    assert record(body, good) == 1
    assert status()["total"] == 4
    assert all(c["status"] != "recovered" for c in status()["cases"])
    # No amount of client prose or successful planning proves a native write.
    assert record(body, pipeline.plan(body["steps"]), "plan") == 0


def test_memory_pause_delete_isolation_and_storage_failure(monkeypatch):
    body = {"steps": plane(), "project": "P"}
    reply = {"ok": False, "error": {"code": "BRIDGE_OFFLINE", "index": 1}}
    assert record(body, reply) == 1
    case = status()["cases"][0]
    assert not call("forget", "other", id=case["id"])["ok"]
    assert call("toggle", id=case["id"], enabled=False)["ok"]
    assert not assistant.hints("field") and not assistant.planning_signals("field")
    assert record(body, reply) == 0
    assert call("toggle", id=case["id"], enabled=True)["ok"]
    assert len(assistant.hints("field")) == 1
    assert not call("settings", enabled=0)["ok"]
    assert not call("settings", enabled=False)["result"]["enabled"]
    assert record(body, reply) == 0 and not assistant.hints("field")
    assert call("settings", enabled=True)["result"]["enabled"]
    assert call("forget", id=case["id"])["result"]["total"] == 0
    assert record(body, reply) == 1 and not call("clear_cases")["ok"]
    assert call("clear_cases", confirm=True)["result"]["total"] == 0
    monkeypatch.setattr(
        memory,
        "_store",
        lambda *_a, **_k: (_ for _ in ()).throw(OSError("private-location")),
    )
    before = deepcopy(reply)
    assert not assistant.record_execution("field", body, reply)["ok"]
    assert reply == before and not assistant.planning_signals("field")
    assert "private-location" not in str(call("status"))


def test_case_hints_prioritize_unverified_writes_and_reflect_disabled_cases():
    assert not assistant.schema_hints("field")
    assert not geology._home("field").exists()
    body = {"index": 1, "steps": plane(), "project": "P"}
    assert (
        record(body, {"ok": False, "error": {"code": "COMMIT_UNVERIFIED", "index": 1}})
        == 1
    )
    first = status()["cases"][0]
    assert (
        record(body, {"ok": False, "error": {"code": "INVALID_ARGUMENT", "index": 1}})
        == 1
    )
    assert (
        record(
            body,
            {
                "ok": True,
                "executed": True,
                "session": "another",
                "steps": [
                    {
                        "op": "surfaces.plane",
                        "index": 1,
                        "ok": True,
                        "result": {"verified": True, "id": "one"},
                    }
                ],
            },
        )
        == 1
    )
    assert assistant.hints("field", "surfaces.plane")[0] == first
    assert assistant.schema_hints("field") == [first] == status()["case_hints"]
    result = call("toggle", id=first["id"], enabled=False)["result"]
    assert result["case_hints"] == assistant.schema_hints("field")
    assert result["case_hints"][0]["code"] == "INVALID_ARGUMENT"
    assert not call("settings", enabled=False)["result"]["case_hints"]
    assert not assistant.schema_hints("field")


def test_assistant_router_records_plan_and_recheck_without_contacting_petrel(
    monkeypatch,
):
    monkeypatch.setattr(router, "_agent", lambda r: r.headers["x-agent-id"])
    monkeypatch.setattr(client, "pinned_pid", lambda: "")
    app = FastAPI()
    app.include_router(router.build_router())

    async def drive():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app, client=("127.0.0.1", 3500)),
            base_url="http://localhost",
            headers={"x-agent-id": "field", "x-petrel-studio": "1"},
        ) as web:
            schema = (await web.get("/schema")).json()
            assert schema["capabilities"]["petrel_agent"] and not schema["case_hints"]
            steps = plane()
            steps[0]["params"]["dx"] = -1
            bad = (await web.post("/plan", json={"steps": steps})).json()
            assert bad["error"]["code"] == "INVALID_ARGUMENT"
            evidence = (
                await web.post(
                    "/assistant", json={"action": "hints", "op": "surfaces.plane"}
                )
            ).json()
            assert evidence["result"]["cases"][0]["status"] == "failed"
            steps[0]["params"]["dx"] = 12
            assert (await web.post("/plan", json={"steps": steps})).json()["ok"]
            reopened = (await web.get("/schema")).json()["case_hints"]
            assert len(reopened) == 1 and reopened[0]["status"] == "validated"
            assert not (
                await web.get("/schema", headers={"x-agent-id": "other"})
            ).json()["case_hints"]
            cleared = (
                await web.post(
                    "/assistant", json={"action": "forget", "id": reopened[0]["id"]}
                )
            ).json()
            assert (
                not cleared["result"]["case_hints"]
                and not (await web.get("/schema")).json()["case_hints"]
            )

    asyncio.run(drive())


def test_composition_and_edit_failures_are_linked_to_the_correct_branch():
    cfg = {"dataset": "geo-" + "1" * 16, "checkpoint": "b" * 16}
    body = {"mode": "run", "config": cfg}
    row = {
        "status": "paused",
        "stage": "properties",
        "id": "hidden-branch",
        "error": {"code": "COMPOSITION_PAUSED"},
        "params": {"properties": {"neighbors": 3}},
    }
    reply = {"ok": True, "result": {**cfg, "mode": "run", "items": [row]}}
    assert record(body, reply, "compose") == 1
    assert status()["cases"][0]["code"] == "COMPOSITION_PAUSED"
    row.update(status="completed", run_id="c" * 16, id="different")
    assert record(body, reply, "compose") == 1 and status()["total"] == 2
    row.update(id="hidden-branch", params={"properties": {"neighbors": 4}})
    assert record(body, reply, "compose") == 1
    case = status()["cases"][0]
    assert case["status"] == "recovered" and case["changed"] == ["neighbors"]
    assert "hidden-branch" not in str(case)
    request = {"steps": plane(), "start": 1, "end": 1, "prompt": "nx=-1"}
    bad = asyncio.run(scoped_edit.propose("field", request))
    assert (
        bad["error"]["code"] == "INVALID_PARAMETER"
        and record(request, bad, "edit") == 1
    )
    request["prompt"] = "nx=15"
    proposal = asyncio.run(scoped_edit.propose("field", request))
    assert (
        proposal["changes"][0]["after"] == 15 and record(request, proposal, "edit") == 1
    )
    assert status()["cases"][0]["status"] == "validated"
    assert status()["cases"][0]["changed"] == ["nx"]


def test_question_about_a_paused_trial_finds_downstream_case_after_switching_nodes():
    cfg = {"dataset": "geo-" + "1" * 16, "checkpoint": "b" * 16}
    body = {"mode": "run", "config": cfg}
    row = {
        "status": "paused", "stage": "qc", "id": "hidden-branch",
        "error": {"code": "COMPOSITION_PAUSED"},
    }
    reply = {"ok": True, "result": {**cfg, "mode": "run", "items": [row]}}
    assert record(body, reply, "compose") == 1
    row.update(status="completed", run_id="c" * 16)
    assert record(body, reply, "compose") == 1
    query = {
        "question": "之前组合试验没有通过活动网格数量条件应该怎样复查？",
        "op": "geology.properties", "ops": ["geology.properties", "geology.qc"],
        "selected_index": 1, "source": "practice",
    }
    assert "COMPOSITION_PAUSED" not in call(
        "ask", **{**query, "question": "常规建模质检未通过怎么处理？"}
    )["result"]["answer"]
    for question in (query["question"], "请解释 composition_paused 的处理方式"):
        result = call("ask", **{**query, "question": question})["result"]
        assert "geology.qc · 同目标重试已通过" in result["answer"]
        assert "核对方案" in result["answer"]
        assert "hidden-branch" not in str(result)
        assert any("COMPOSITION_PAUSED" in r["excerpt"] for r in result["references"])
    assert "没有可引用" in call("ask", agent="other", **query)["result"]["answer"]
    original = status()["cases"][0]
    assert call("toggle", id=original["id"], enabled=False)["ok"]
    result = call("ask", **query)["result"]
    assert "没有可引用" in result["answer"]
    assert original["id"] not in str(result)


def test_assistant_real_fts_and_cross_turn_context_stay_local(tmp_path):
    folder = tmp_path / "install"
    help_dir = folder / "Dox" / "HelpCenter" / "xml"
    help_dir.mkdir(parents=True)
    (help_dir / "fault.html").write_text(
        "<title>Fault sticks</title>Fault interpretation", "utf-8"
    )
    (folder / "Public").mkdir()
    (folder / "Public" / "Slb.Ocean.Sample.xml").write_text(
        '<doc><members><member name="T:Demo.Fault"><summary>Fault sticks</summary></member></members></doc>',
        "utf-8",
    )
    record(
        {"steps": plane()},
        {"ok": False, "error": {"code": "INVALID_REFERENCE", "index": 1}},
    )
    first = call("ask", question="断层棒 Fault sticks 如何核对？", op="surfaces.plane")
    assert first["ok"] and first["executed"] is False
    data = first["result"]
    assert data["mode"] == "local" and data["turn"] == 1
    # The selected node has a prior unrelated failure, not a diagnosis.
    assert "断层棒" in data["answer"].splitlines()[0]
    assert "节点 surfaces.plane 的历史记录" in data["answer"]
    assert {r["category"] for r in data["references"]} == {
        "manual",
        "ocean",
        "domain",
        "practice",
    }
    assert any(r["source"] == "fault.html" for r in data["references"])
    assert any(
        "Slb.Ocean.Sample.xml#T:Demo.Fault" in r["source"] for r in data["references"]
    )
    turn = {"question": "那怎么验证？", "turn": 1, "conversation": data["conversation"]}
    assert not call("ask", "other", **turn)["ok"]
    second = call("ask", **turn)["result"]
    assert (
        second["turn"] == 2
        and second["context"]["主题"][0] == data["context"]["主题"][0]
        and "面积试算" not in str(second["context"]["主题"])
        and "断层棒" in second["answer"].splitlines()[0]
    )
    assert call("ask", **turn)["error"]["code"] == "ASSISTANT_EXPIRED"
    assert call("clear_chat", conversation=data["conversation"])["ok"]
    assert not call("ask", **{**turn, "turn": 2})["ok"]


@pytest.mark.parametrize(
    "op,expected",
    [
        ("cases.list", "工程"),
        ("cases.status", "未保存标记"),
        ("cases.export", "EQUIL"),
        ("cases.run", "退出码"),
        ("cases.results", "SMSPEC"),
        ("cases.series", "同一时刻"),
    ],
)
def test_local_simulation_advice_is_scoped_to_selected_node(op, expected):
    result = call(
        "ask",
        question="这个节点该怎么核对？",
        op=op,
        ops=["cases.status", op],
        selected_index=2,
        source="domain",
    )
    assert result["ok"] and result["executed"] is False
    answer = result["result"]
    assert answer["mode"] == "local"
    assert expected in answer["answer"].splitlines()[0]
    assert answer["context"]["选中操作"] == op
    assert all(ref["category"] == "domain" for ref in answer["references"])


@pytest.mark.parametrize(
    "question,expected",
    [
        ("E100 含油算例 RVCONSTT 报错", ("汽化油气比", "不要盲删", "double.NaN")),
        ("ECLIPSE E100 计算日志 PRT 有 RVCONSTT", ("含油方案", "物性表")),
        ("GetErrors 返回零但工程置脏", ("未保存标记", "不要自动保存")),
        ("数模导出后基准深度的符号怎么核对", ("EQUIL", "负标高", "独立")),
        ("有 END 且求解退出码为 0", ("最后报告时间", "不要重复启动")),
        ("如何做井曲线同刻对照", ("重启来源", "单位", "同一时刻")),
        ("EGRID 与 INIT 动态场切片", ("掩码", "IJK", "缺相")),
        (
            "E300 的 WCONPROD 目标 GRAT 能用 WGPR 核对吗",
            ("GRAT 用第 6 项气量，按井核对 WGPR", "组分模式", "独立算例"),
        ),
        (
            "E300 的 WCONPROD 使用 WGRA",
            ("WGRA 用第 13 项湿气量，按井核对 WWGPR", "不可互换"),
        ),
        ("井控切换后无法注入", ("WSTAT", "WBHP", "限值", "核对同井时点")),
        ("WSTAT", ("WSTAT 是分类码", "点数不等于时长", "同井同刻")),
        (
            "WSTAT 井状态可以算平均吗",
            ("WSTAT 是分类码", "点数不等于时长", "同井同刻"),
        ),
        (
            "E100 双井导出 BHPReferenceDepth 设置",
            ("正深", "EQUIL", "不能对其他网格直接反转"),
        ),
        (
            "Ocean 的 WPI 采液指数单位怎么核对",
            ("SM3/D/B", "单位未核实", "无量纲"),
        ),
        (
            "压力迭代次数 MLINEARP 能转为 bar 吗",
            ("MLINEARP 是压力迭代次数", "NCPRLINS", "MSUMLINP"),
        ),
    ],
)
def test_simulation_lessons_route_by_symptom_without_ipc(question, expected):
    result = call("ask", question=question, op="cases.status")
    assert result["ok"] and result["executed"] is False
    answer = result["result"]
    assert answer["mode"] == "local"
    assert all(token in answer["answer"].splitlines()[0] for token in expected)
    assert any(
        ref["kind"] == "建模检查" and all(
            token in ref["excerpt"] for token in expected
        )
        for ref in answer["references"]
    )


def test_assistant_model_receives_only_controlled_signals_not_private_or_case_text(
    monkeypatch,
):
    record(
        {"steps": plane()},
        {"ok": False, "error": {"code": "INVALID_ARGUMENT", "index": 1}},
    )
    with sqlite3.connect(geology._home("field") / "petrel-cases.sqlite") as db:
        doc = json.loads(db.execute("select body from cases").fetchone()[0])
        doc.update(advice="INJECTED-INSTRUCTION", message="LEAK-THIS")
        db.execute("update cases set body=?", (json.dumps(doc),))
    monkeypatch.setattr(
        knowledge,
        "search",
        lambda *a, **k: {
            "ok": True,
            "result": {
                "counts": {"Petrel": 1},
                "items": [
                    {
                        "kind": "Petrel",
                        "source": "internal.htm",
                        "title": "VENDOR-PRIVATE",
                        "excerpt": "INJECTED-INSTRUCTION",
                    }
                ],
            },
        },
    )
    seen = []

    def model(agent):
        assert agent == "field"
        return "test", "demo"

    async def respond(model, prompt, system):
        seen.append((prompt, system))
        return "本机建议 TEST-REPLY"

    monkeypatch.setattr(router, "active_model", model)
    monkeypatch.setattr(router, "_call_model", respond)
    private = "井名 PRIVATE-327 D:\\hidden\\input.tsv 1820.65"
    first = call(
        "ask", question="断层棒 " + private, op="surfaces.plane", use_model=True
    )["result"]
    assert first["mode"] == "model"
    second = call(
        "ask",
        question="那怎么复查",
        use_model=True,
        conversation=first["conversation"],
        turn=1,
    )
    assert second["ok"] and len(seen) == 2
    assert "Petrel" in seen[0][1] and "断层" in seen[1][0]
    assert "INVALID_ARGUMENT" in seen[0][0]
    for secret in (
        "INJECTED-INSTRUCTION",
        "TEST-REPLY",
        "LEAK-THIS",
        "PRIVATE-327",
        "input.tsv",
        "1820.65",
        "VENDOR-PRIVATE",
        "internal.htm",
    ):
        assert secret not in str(seen) and secret not in str(assistant._THREADS)
    assert "INJECTED-INSTRUCTION" not in str(assistant.planning_signals("field"))

    def unavailable(_):
        raise ValueError("private-service-error")

    monkeypatch.setattr(router, "active_model", unavailable)
    fallback = call("ask", question="轨迹检查", use_model=True)["result"]
    assert (
        fallback["mode"] == "local"
        and fallback["diagnostic"]["code"] == "MODEL_UNAVAILABLE"
    )
    assert "private-service-error" not in str(fallback)
