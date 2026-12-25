"""No background execution or vendor/user data in the model channel."""

import asyncio
import json

import pytest

from plugins.bundle.petrel import client, geology, knowledge, pipeline, router, studio
from plugins.bundle.petrel import modeling_agent as agent

KEY = "geo-feed0123dead9876"
PROFILE = {
    "interval": ["d3-1", "d4-1"],
    "depths": ["d2-1", "d3-1", "d4-1", "d5-1"],
    "picked": ["d3-1", "d4-1"],
    "wells": 1234,
    "x_prefix": 87321000,
    "issues": ["private-data"],
}


def sample():
    return {
        "steps": [{"op": op, "params": {}} for op in agent._SEQUENCE],
        "breakpoints": [8, 9],
    }


@pytest.fixture
def runtime(monkeypatch):
    def forbidden(*args):
        pytest.fail("draft dispatched a real operation")

    monkeypatch.setattr(client, "request", forbidden)
    monkeypatch.setattr(geology, "request", forbidden)
    monkeypatch.setattr(studio, "check_permissions", lambda *_: None)
    monkeypatch.setattr(agent, "_prepare_context", lambda *_: PROFILE)
    monkeypatch.setattr(router, "active_model", lambda _: ("example", "test-model"))
    monkeypatch.setattr(
        knowledge,
        "search",
        lambda *args, **kwargs: {
            "ok": True,
            "result": {
                "items": [
                    {
                        "kind": "Petrel",
                        "title": "secret-manual-title for Grid",
                        "source": "private/file.html",
                    }
                ]
            },
        },
    )
    return {"mode": "ai", "dataset": KEY, "prompt": "自动建模并导出，质检前暂停"}


def test_scoped_agent_repairs_bad_plan_and_keeps_local_inputs_private(
    runtime, monkeypatch
):
    called = []

    async def answer(model, user, system):
        called.append(user)
        assert model == "example"
        for hidden in [
            KEY,
            "secret-manual",
            "private/file",
            "private-data",
            "87321000",
            "1234",
            "geology.import",
            "cases.run",
        ]:
            assert hidden not in user + system
        assert "按井" in system and "d3-1" in system
        data = sample()
        if len(called) == 1:
            data["steps"][-1] = {
                "op": "geology.import",
                "params": {"project": "do-not-reveal"},
            }
        else:
            assert "第 9 步" in user and "do-not-reveal" not in user
        return json.dumps(data)

    monkeypatch.setattr(router, "_call_model", answer)
    response = asyncio.run(agent.plan("user", runtime))
    assert response["ok"] and not response["executed"] and len(called) == 2
    assert response["attempts"] == 2 and response["mode"] == "ai"
    assert response["steps"][0]["params"] == {"dataset": KEY, "x_prefix": 87321000}
    assert response["steps"][2]["params"]["ambiguous_pros"] == "exclude"
    assert (
        response["breakpoints"] == [8, 9]
        and response["references"]["items"][0]["kind"] == "Petrel"
    )
    assert pipeline.plan(response["steps"])["ok"]


def test_manual_plan_model_failure_and_prompt_rejection_preserve_draft(
    runtime, monkeypatch
):
    def expired(*_):
        raise ValueError("hidden backend detail")

    monkeypatch.setattr(router, "active_model", expired)

    async def attempt(**extra):
        return await agent.plan("user", {**runtime, **extra})

    manual = asyncio.run(attempt(mode="manual"))
    assert manual["mode"] == "manual" and len(manual["steps"]) == 9
    unavailable = asyncio.run(attempt())
    assert not unavailable["ok"] and unavailable["error"]["code"] == "MODEL_UNAVAILABLE"
    assert "hidden" not in json.dumps(unavailable)
    for prompt in [r"use C:\private\dataset", r"\\server\share", "sk-someprivatekey"]:
        assert asyncio.run(attempt(prompt=prompt))["error"]["code"] == "PRIVATE_PROMPT"


def test_model_plan_followup_range_and_declared_input_checks(runtime, monkeypatch):
    prev = sample()["steps"]
    prev[3]["params"].update(nx=42, ny=40)
    prev[5]["params"]["nz"] = 6
    prev[8]["params"]["batch_name"] = "private-prefix"

    async def answer(model, user, system):
        assert "private-prefix" not in system
        result = sample()
        result["steps"][3]["params"] = {
            "top": "d2-1",
            "base": "d5-1",
            "honor_intermediate": True,
        }
        return json.dumps(result)

    monkeypatch.setattr(router, "_call_model", answer)
    data = asyncio.run(agent.plan("user", dict(runtime, previous=prev)))
    assert (
        data["ok"]
        and data["steps"][3]["params"]["nx"] == 42
        and data["steps"][5]["params"]["nz"] == 6
    )
    assert data["steps"][3]["params"]["honor_intermediate"]
    for case in (
        "bad_order",
        "narrow",
        "missing",
        "auth",
        "invalid_bp",
        "extra",
        "nan",
    ):
        data = sample()
        if case == "bad_order":
            data["steps"][0], data["steps"][1] = data["steps"][1], data["steps"][0]
        if case == "narrow":
            data["steps"][3]["params"] = {
                "top": "d2-1",
                "base": "d5-1",
                "honor_intermediate": True,
            }
            data["steps"][5]["params"] = {"nz": 1}
        if case == "missing":
            data["steps"][3]["params"] = {"top": "d1-1"}
        if case == "auth":
            data["steps"][2]["params"] = {"ambiguous_pros": "fraction"}
        if case == "invalid_bp":
            data["breakpoints"] = [False]
        if case == "extra":
            data["execute"] = True
        if case == "nan":
            data["steps"][3]["params"] = {"tie_radius": float("nan")}
        with pytest.raises(agent.PlanIssue):
            agent._decode(json.dumps(data), KEY, PROFILE, [], "整个建模")


def test_invalid_model_output_is_never_manual_fallback(runtime, monkeypatch):
    calls = []

    async def answer(*args):
        calls.append(1)
        return json.dumps(sample())

    monkeypatch.setattr(router, "_call_model", answer)
    response = asyncio.run(agent.plan("user", dict(runtime, prompt="12×14×2 网格")))
    assert (
        response["error"]["code"] == "INVALID_MODEL_DRAFT"
        and len(calls) == 3
        and "steps" not in response
    )


def test_local_knowledge_index_content_retrieval_and_refresh_without_executing(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "cache"))
    docs = tmp_path / "docs"
    docs.mkdir()
    file = docs / "manual.html"
    file.write_text(
        "<title>Pore volume</title><p>porosity</p><script>unexpected_script</script>",
        "utf-8",
    )
    monkeypatch.setattr(
        knowledge, "_roots", lambda: ({"Petrel": docs}, tmp_path / "absent")
    )
    initial = knowledge.search("孔隙度")
    assert initial["ok"] and initial["result"]["counts"] == {"Petrel": 1}
    assert any(r["title"] == "Pore volume" for r in initial["result"]["items"])
    assert not knowledge.search("unexpected_script")["result"]["items"]
    assert not knowledge.search("x" * 301)["ok"]
    assert not knowledge.search("well", limit=0)["ok"]
    file.write_text("<title>GRDECL</title><p>ZCORN COORD ACTNUM</p>", "utf-8")
    results = knowledge.search("ZCORN", refresh=True)["result"]["items"]
    assert any(r["source"] == "manual.html" and r["title"] == "GRDECL" for r in results)
    assert not any(
        r["source"] == "manual.html"
        for r in knowledge.search("孔隙度")["result"]["items"]
    )
    assert "private" not in json.dumps(knowledge.search("孔隙度"))


def test_knowledge_filters_installed_sources_and_recognizes_legacy_terms(
    tmp_path, monkeypatch
):
    ecl = tmp_path / "suite" / "eclipse" / "ecl_rm"
    scal = tmp_path / "suite" / "scal" / "scal_ug"
    other = tmp_path / "suite" / "unrelated"
    for d in (ecl, scal, other):
        d.mkdir(parents=True)
        (d / "table.htm").write_bytes(
            (
                '<?xml version="1.0" encoding="ISO-8859-1"?><title>µm</title>'
                "<p>Relative permeability SWOF capillary pressure single_private_token</p>"
            ).encode("cp1252")
        )
    (scal / "absolute.html").write_text(
        "<title>Absolute</title> permeability", encoding="ascii"
    )
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "cache"))
    monkeypatch.setenv("UGSCI_ECLIPSE_HELP", str(ecl))
    monkeypatch.delenv("UGSCI_OCEAN_HELP", raising=False)
    monkeypatch.setattr(
        knowledge.catalog, "_public", lambda: tmp_path / "absent" / "Public"
    )
    found = knowledge.search("相对渗透率", kind="SCAL")["result"]
    assert knowledge.search("相对渗透率")["result"]["kind"] == ""
    assert found["counts"] == {"ECLIPSE": 1, "SCAL": 2}
    assert found["items"] == [{"kind": "SCAL", "source": "table.htm", "title": "µm"}]
    assert found["kind"] == "SCAL" and "single_private_token" not in str(found)
    local = knowledge.search("毛管压力", kind="ECLIPSE", local_excerpt=True)["result"]
    assert "single_private_token" in local["items"][0]["excerpt"]
    signals = agent._signals(local["items"])
    assert "Capillary pressure" in signals[0]["concepts"]
    assert not any(
        w in str(signals) for w in ("µm", "table.htm", "single_private_token")
    )
    assert not agent._signals([{"kind": "unrelated", "title": "SWOF"}])
    assert knowledge.search("相渗", kind="PVTi")["error"]["code"] == "MISSING_SOURCE"
    for bad in (str(other), "' OR 1=1", [], None, True, "表格", "ECLIPSE\n"):
        assert knowledge.search("SWOF", kind=bad)["error"]["code"] == "INVALID_SOURCE"
    # An explicit reference folder outside the standard structure stays isolated.
    monkeypatch.setenv("UGSCI_ECLIPSE_HELP", str(other))
    assert "SCAL" not in knowledge._roots()[0]
    assert knowledge.search("相渗")["result"]["counts"] == {"ECLIPSE": 1}


def test_adviser_uses_only_known_terms_from_installed_simulator_books(
    runtime, monkeypatch
):
    monkeypatch.setattr(
        knowledge,
        "search",
        lambda *args, **kw: {
            "ok": True,
            "result": {
                "items": [
                    {
                        "kind": "SCAL",
                        "title": "SCAL user book",
                        "source": "private-path.htm",
                        "excerpt": "relative permeability SWOF secret_instruction",
                    },
                    {"kind": "untrusted", "title": "private_name", "excerpt": "PVT"},
                ]
            },
        },
    )

    async def answer(model, prompt, system):
        assert "SCAL" in system and "Relative permeability" in system
        assert "岩心实验" in system and "SWOF" in system
        assert not any(
            s in system
            for s in ("private", "user book", "secret_instruction", "untrusted")
        )
        return "先核对相渗表和网格分区。"

    monkeypatch.setattr(router, "_call_model", answer)
    result = asyncio.run(agent.advice("user", {"prompt": "特殊岩心相渗表怎么检查？"}))
    assert result["ok"] and not result["executed"]


def test_manual_question_aborts_before_remote_request_when_source_misses(
    runtime, monkeypatch
):
    def match(query, limit, *, kind, local_excerpt):
        assert query == "SWOF" and limit == 12 and kind == "SCAL" and local_excerpt
        return {
            "ok": True,
            "result": {"kind": "SCAL", "counts": {"SCAL": 1}, "items": []},
        }

    monkeypatch.setattr(knowledge, "search", match)
    monkeypatch.setattr(
        router, "active_model", lambda *_: pytest.fail("must not call model")
    )
    monkeypatch.setattr(
        agent, "_qa_context", lambda *_: pytest.fail("must not open dataset")
    )
    reply = asyncio.run(agent.advice("user", {"prompt": "SWOF", "kind": "SCAL"}))
    assert reply["error"]["code"] == "NO_REFERENCE"
    assert reply["error"]["target"] == "kind"


def test_context_questions_use_flags_not_private_project_data(runtime, monkeypatch):
    def report(*args):
        return {
            "ok": True,
            "result": {
                "directory": "private",
                "details": {
                    "qc": {
                        "ambiguous_pros": {
                            "action": "exclude",
                            "wells": 3,
                            "details": [{"well": "private-well-123"}],
                        }
                    },
                    "logs": {"conflicting_markers": 2},
                    "properties": {"poro": {"unsupported": 96001}},
                },
            },
        }

    monkeypatch.setattr(geology, "report", report)

    async def respond(model, user, system):
        assert "已隔离" in system and "无孔隙度支持" in system
        assert "private" not in system and "96001" not in system
        assert "secret-manual" not in system and "Grid" in system
        return "请核对孔隙度单位。"

    monkeypatch.setattr(router, "_call_model", respond)
    result = asyncio.run(
        agent.advice(
            "user", {"dataset": KEY, "run_id": "irrelevant", "prompt": "如何复核？"}
        )
    )
    assert (
        result["ok"]
        and not result["executed"]
        and len(result["result"]["diagnostics"]) == 3
    )
    assert "请核对" in result["result"]["answer"]


def test_preflight_detects_geology_gaps_but_allows_explicit_partial_execution():
    rows = agent._local_defaults(KEY, PROFILE)
    assert pipeline.plan(rows[4:7])["ok"]
    gap = pipeline.plan(rows[:3] + rows[4:])
    assert gap["error"]["target"] == "geology.surfaces" and gap["error"]["index"] == 4
    rows[3]["params"].update(top="d2-1", base="d5-1", honor_intermediate=True)
    rows[5]["params"]["nz"] = 2
    result = pipeline.plan(rows)
    assert (
        not result["ok"]
        and "nz" in result["error"]["errors"]
        and not result["executed"]
    )
    rows[5]["params"]["nz"] = 6
    assert pipeline.plan(rows)["ok"]
    check = {"op": "geology.check", "params": {"dataset": KEY, "expect": "verified"}}
    assert pipeline.plan(rows + [check])["ok"]
    assert pipeline.plan(rows[:-1] + [check])["error"]["target"] == "geology.export"


def test_revision_refers_to_verified_batch_without_exposing_local_fields(
    runtime, monkeypatch
):
    rid = "515eafdaac031fbd"
    previous = agent._local_defaults(KEY, PROFILE)
    previous[0]["params"]["x_prefix"] = 0.0
    previous[2]["params"]["ambiguous_pros"] = "fraction"
    previous[8]["params"].update(batch_name="secret-name", restore_prefix=True)
    recorded = {
        s["op"].split(".")[1]: {k: v for k, v in s["params"].items() if k != "dataset"}
        for s in previous
    }
    monkeypatch.setattr(
        geology,
        "report",
        lambda *_: {
            "ok": True,
            "result": {"params": recorded, "dataset": KEY, "run_id": rid},
        },
    )
    answers = []

    async def repair(model, user, system):
        assert not any(
            v in (user + system) for v in ("secret-name", rid, KEY, "fraction")
        )
        data = sample()
        data["breakpoints"] = []
        answers.append(user)
        data["steps"][6]["params"]["neighbors"] = 5 if len(answers) == 1 else 6
        return json.dumps(data)

    monkeypatch.setattr(router, "_call_model", repair)
    request = dict(
        runtime,
        prompt="只把邻点数改成 6，其他不变。",
        basis_run=rid,
        previous_breakpoints=[8, 9],
    )
    result = asyncio.run(agent.plan("field", request))
    assert result["ok"] and result["attempts"] == 2 and not result["executed"]
    assert result["breakpoints"] == [8, 9] and result["restart_at"] == 7
    assert result["changes"] == [
        {"index": 7, "field": "neighbors", "before": 8, "after": 6}
    ]
    steps = result["steps"]
    assert (
        steps[0]["params"]["x_prefix"] == 0
        and steps[2]["params"]["ambiguous_pros"] == "fraction"
    )
    assert (
        steps[8]["params"]["batch_name"] == "secret-name"
        and steps[8]["params"]["restore_prefix"]
    )
    assert all(s["params"]["checkpoint"] == rid for s in steps[1:])

    # A second correction reverses the change. Compare to the pinned batch,
    # not just the most recent AI suggestion.
    async def reverse(*_):
        return json.dumps(
            {
                **sample(),
                "steps": [
                    {"op": op, "params": {"neighbors": 8} if i == 6 else {}}
                    for i, op in enumerate(agent._SEQUENCE)
                ],
            }
        )

    monkeypatch.setattr(router, "_call_model", reverse)
    result = asyncio.run(
        agent.plan("field", dict(request, previous=steps, prompt="邻点数改为8"))
    )
    assert result["restart_at"] is None and result["changes"][0]["before"] == 6
    for body in (
        dict(request, basis_run="abc"),
        dict(request, previous_breakpoints=[False]),
        dict(request, basis_run="f" * 16),
    ):
        assert not asyncio.run(agent.plan("field", body))["ok"]


def test_planner_honors_explicit_zones_truncation_and_breaks():
    complete = sample()
    for prompt in (
        "D2 到 D5",
        "只运行到第3步",
        "请不要导出",
        "建立网格前暂停",
        "把邻点数改为 12",
        "取消所有断点",
    ):
        with pytest.raises(agent.PlanIssue):
            agent._decode(json.dumps(complete), KEY, PROFILE, [], prompt)
    complete["steps"][3]["params"].update(top="d2-1", base="d5-1")
    with pytest.raises(agent.PlanIssue):
        agent._decode(json.dumps(complete), KEY, PROFILE, [], "D2-1 – D5-1 多砂组")
    complete["steps"][3]["params"]["honor_intermediate"] = True
    steps, points, _ = agent._decode(
        json.dumps(complete), KEY, PROFILE, [], "D2-1 – D5-1 多砂组，质检和导出前设断点"
    )
    assert points == [8, 9] and steps[3]["params"]["honor_intermediate"]


def test_only_check_well_inputs_when_depth_surfaces_unavailable(runtime, monkeypatch):
    profile = {**PROFILE, "depths": [], "interval": None}
    monkeypatch.setattr(agent, "_prepare_context", lambda *_: profile)

    async def answer(*_):
        return json.dumps({"steps": sample()["steps"][:3]})

    monkeypatch.setattr(router, "_call_model", answer)
    assert (
        asyncio.run(agent.plan("field", runtime))["error"]["code"] == "MISSING_SURFACES"
    )
    response = asyncio.run(
        agent.plan(
            "field", dict(runtime, prompt="只运行到测井与分层整理，先检查井口和轨迹。")
        )
    )
    assert response["ok"] and len(response["steps"]) == 3


def test_validation_advice_is_derived_on_server_and_private(runtime, monkeypatch):
    monkeypatch.setattr(
        geology, "report", lambda *_: {"ok": True, "result": {"details": {}}}
    )
    scores = {
        "poro": {"mae_pp": 2.3456, "baseline_mae_pp": 1.2345},
        "lith": {"accuracy": None, "baseline_accuracy": None, "unsupported": 1812},
    }
    monkeypatch.setattr(
        geology,
        "validate_wells",
        lambda *_: {"ok": True, "result": {"overall": scores}},
    )

    async def answer(model, user, system):
        assert "孔隙度整井留出验证未优于" in system
        assert "岩性没有足够" in system
        assert not any(v in system for v in ("2.3456", "1812", "unsafe_override"))
        return "复核样本。"

    monkeypatch.setattr(router, "_call_model", answer)
    response = asyncio.run(
        agent.advice(
            "field",
            dict(
                runtime,
                run_id="test",
                include_validation=True,
                metrics="unsafe_override",
            ),
        )
    )
    assert response["ok"] and response["executed"] is False


def test_support_advice_uses_only_server_derived_categories(runtime, monkeypatch):
    monkeypatch.setattr(
        geology, "report", lambda *_: {"ok": True, "result": {"details": {}}}
    )

    def check(who, dataset, rid, radius):
        assert (who, dataset, rid, radius) == (
            "field",
            runtime["dataset"],
            "test",
            1248,
        )
        return {
            "ok": True,
            "result": {
                "poro": [2378, 0, 0, 0],
                "lith": [0, 0, 0, 2378],
                "active_cells": 2378,
                "both_ge3": 0,
                "layers": [{"active_cells": 2378, "poro_wells": 0, "lith_wells": 4}],
                "map": {"private": "do_not_share"},
            },
        }

    async def answer(model, user, system):
        assert "孔隙度在部分活动格" in system
        assert "岩性在部分活动格" not in system
        assert "孔隙度有活动层完全缺少" in system
        assert "多数活动格" in system
        for raw in ("2378", "1248", "do_not_share", "spoof_metric"):
            assert raw not in system and raw not in user
        return "复核外推区域。"

    monkeypatch.setattr(geology, "check_support", check)
    monkeypatch.setattr(router, "_call_model", answer)
    response = asyncio.run(
        agent.advice(
            "field",
            dict(runtime, run_id="test", support_radius_m=1248, map="spoof_metric"),
        )
    )
    assert response["ok"] and response["executed"] is False


def test_agent_retries_wrong_neighborhood_without_moving_tie_radius(
    runtime, monkeypatch
):
    asked = []
    draft = sample()
    previous = agent._local_defaults(KEY, PROFILE)
    request = {
        **runtime,
        "previous": previous,
        "prompt": "只把第 7 步改为同层限距，搜索半径 1500 米，最少井数 3，其他参数不变。保留九步流程，在质检和导出前暂停。",
    }

    async def respond(_model, user, system):
        asked.append(user)
        assert "same_k_radius_m" in system and KEY not in user + system
        if len(asked) == 2:
            draft["steps"][6]["params"].update(same_k_radius_m=1500, min_wells=3)
            draft["steps"][3]["params"].update(tie_radius=1500)
        if len(asked) == 3:
            draft["steps"][3]["params"].clear()
        return json.dumps(draft)

    monkeypatch.setattr(router, "_call_model", respond)
    result = asyncio.run(agent.plan("user", request))
    assert result["ok"] and result["attempts"] == 3 and not result["executed"]
    assert result["steps"][3]["params"]["tie_radius"] == 2500
    assert {item["field"]: item["after"] for item in result["changes"]} == {
        "same_k_radius_m": 1500,
        "min_wells": 3,
    }
    assert result["breakpoints"] == [8, 9]


def test_agent_neighborhood_requires_intent_and_supports_reset():
    from plugins.bundle.petrel.model_revision import PlanIssue, check_neighborhood

    new = {"same_k_radius_m": 1500, "min_wells": 3}
    check_neighborhood("使用同层搜索半径 1.5 km，要求至少 3 口控制井", new, [])
    for text in [
        "只检查同层井控",
        "只调邻点数",
        "在质检之前暂停",
        "关闭同层限距",
        "同层搜索半径 500 米",
        "最少井数 4",
    ]:
        with pytest.raises(PlanIssue):
            check_neighborhood(text, new, [])
    old = sample()["steps"]
    old[6]["params"].update(new)
    check_neighborhood("只把邻点数改为 4", new, old)
    check_neighborhood("关闭同层限距", {}, old)
    with pytest.raises(PlanIssue):
        check_neighborhood("只改网格为 36×40×4", {}, old)


def test_mapaxes_can_only_be_changed_by_explicit_instruction(runtime, monkeypatch):
    previous = agent._local_defaults(KEY, PROFILE)

    async def answer(*_):
        doc = sample()
        doc["steps"][-1]["params"]["mapaxes"] = True
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", answer)
    for prompt in ("保留流程", "不使用 MAPAXES", "请使用绝对坐标", "导出静态模型"):
        reply = asyncio.run(
            agent.plan("user", {**runtime, "prompt": prompt, "previous": previous})
        )
        assert not reply["ok"]
    reply = asyncio.run(
        agent.plan(
            "user",
            {
                **runtime,
                "prompt": "只把第 9 步 GRDECL 改为局部原点，启用 MAPAXES，其他参数不变。",
                "previous": previous,
            },
        )
    )
    assert reply["ok"] and reply["changes"] == [
        {"index": 9, "field": "mapaxes", "before": False, "after": True}
    ]
    from plugins.bundle.petrel.model_revision import PlanIssue, check_mapaxes

    with pytest.raises(PlanIssue):
        check_mapaxes("使用 MAPAXES", {}, previous)
    with pytest.raises(PlanIssue):
        check_mapaxes("请保留原设置", {}, reply["steps"])
    check_mapaxes("关闭 MAPAXES", {}, reply["steps"])


@pytest.mark.parametrize(
    ("instruction", "prior", "suggestion", "expected"),
    [
        ("只修改第 9 步，保留原有断点", [8], [], [8]),
        ("原断点保持不变", [4, 8], [9], [4, 8]),
        ("不修改当前断点", [1, 6, 9], [], [1, 6, 9]),
        ("保持断点位置", [], [3], []),
        ("保留原断点，新增第 9 步前的断点", [6, 8], [9], [6, 8, 9]),
        ("删除第 6 步前的断点，其他不变", [6, 8, 9], [], [8, 9]),
        ("取消第8步的断点，再加第9步前的断点", [6, 8], [9], [6, 9]),
        ("取消所有断点", [4, 8, 9], [], []),
        ("只改层数，其他不动", [8, 9], [], [8, 9]),
        ("Keep existing breakpoints", [3, 6], [], [3, 6]),
        ("保留当前断点，在第7步前暂停", [8, 9], [7], [7, 8, 9]),
        ("保留原断点，质检和导出前暂停", [6], [], [6, 8, 9]),
        ("再加第七步前的断点", [8], [1, 7], [7, 8]),
        ("取消第 8 步前的断点，在第 7 步前暂停", [6, 8], [8], [6, 7]),
        ("取消所有断点", [6, 8], [8], []),
        ("取消所有断点，在第 6 步前暂停", [4, 8], [4], [6]),
        ("取消导出前的断点", [6, 8, 9], [9], [6, 8]),
        ("移除质检和导出前的断点", [6, 8, 9], [9], [6]),
        ("保留已有断点，在第 7 步前再暂停", [8, 9], [], [7, 8, 9]),
        ("保留当前断点，在第 7 步前再暂停", [8, 9], [7], [7, 8, 9]),
        (
            "保留原断点，另外在第 2、4、7 步之前各加一个断点",
            [8, 9],
            [2, 4],
            [2, 4, 7, 8, 9],
        ),
        ("只在第7步执行前设置断点，其他断点全部取消", [8, 9], [9], [7]),
        ("只在属性赋值和质检之前设断点", [8, 9], [9], [7, 8]),
        ("保持当前9步和参数，去掉第八步断点，第七步前再停一下", [8, 9], [7], [7, 9]),
        ("不要改现有断点，调整参数", [8, 9], [], [8, 9]),
        ("保留之前的步骤和断点，在第七个节点前再暂停", [8], [], [7, 8]),
        ("取消第 4、6 步的断点", [4, 6, 8], [7], [8]),
        ("不要在第 7 步前暂停", [6, 7, 8], [7], [6, 8]),
        ("保留现有步骤和断点，在质检前暂停", [7], [8], [7, 8]),
        ("只改第7步，原来的断点不要动", [6, 8, 9], [], [6, 8, 9]),
        ("只改第7步，保留九步和所有断点", [6, 8, 9], [], [6, 8, 9]),
        ("原来的断点不要修改", [6, 8], [9], [6, 8]),
        ("参数不动，断点照上个方案", [5, 7], [], [5, 7]),
        ("参数不变", [], [8, 9], []),
    ],
)
def test_agent_preserves_or_edits_previous_breakpoints(
    runtime, monkeypatch, instruction, prior, suggestion, expected
):
    old = agent._local_defaults(KEY, PROFILE)

    async def reply(*args):
        plan = sample()
        plan["breakpoints"] = suggestion
        return json.dumps(plan)

    monkeypatch.setattr(router, "_call_model", reply)
    result = asyncio.run(
        agent.plan(
            "user",
            {
                **runtime,
                "previous": old,
                "previous_breakpoints": prior,
                "prompt": instruction,
            },
        )
    )
    assert result["ok"], result
    assert result["breakpoints"] == expected and not result["executed"]


def test_sparse_workbench_revision_matches_actual_execution_defaults(
    runtime, monkeypatch
):
    profile = {**PROFILE, "x_prefix": 0, "interval": ["d2-1", "d5-1"]}
    monkeypatch.setattr(agent, "_prepare_context", lambda *_: profile)
    sparse = [{"op": op, "params": {"dataset": KEY}} for op in agent._SEQUENCE]
    expected = pipeline.plan(sparse)["steps"]
    assert expected[0]["params"]["x_prefix"] != profile["x_prefix"]
    assert expected[3]["params"]["top"] != profile["interval"][0]
    expected[6]["params"]["neighbors"] = 6

    async def reply(*_):
        answer = sample()
        answer["steps"][6]["params"]["neighbors"] = 6
        return json.dumps(answer)

    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(runtime, prompt="只把邻点数改为6，其他参数不变", previous=sparse)
    result = asyncio.run(agent.plan("field", body))
    assert result["ok"] and result["steps"] == expected
    assert result["changes"] == [
        {"index": 7, "field": "neighbors", "before": 8, "after": 6}
    ]
    fresh = asyncio.run(agent.plan("field", runtime))
    assert fresh["steps"][0]["params"]["x_prefix"] == profile["x_prefix"]
    assert fresh["steps"][3]["params"]["top"] == profile["interval"][0]


@pytest.mark.parametrize(
    ("old_size", "prompt", "target"),
    [
        (7, "将邻点数改为6", 7),
        (9, "只把邻点数改为6，其他参数不变，保留质检和导出", 9),
        (9, "只改第7步，其他参数不动", 9),
        (9, "仅运行到第 7 步", 7),
        (9, "截短至第六步", 6),
        (9, "检查输入，只运行到测井与分层整理", 3),
        (9, "只保留前八步", 8),
        (9, "保留前六步，重新生成属性建模部分", 9),
        (9, "保留前6步，邻点数从8改成6", 9),
        (9, "只保留前六步，其他参数不变", 6),
        (8, "保留前六步，改第七步的邻点数为6", 8),
        (9, "这次不要导出", 8),
        (7, "补上质检和导出", 9),
        (7, "继续到质检，暂不导出", 8),
        (3, "扩展到第 9 步", 9),
        (3, "建立多砂组模型，质检并导出", 9),
        (9, "其余参数与断点不动，去掉最后一步导出。", 8),
        (9, "只做井头、轨迹、测井整理，不要生成网格，也不导出。", 3),
        (7, "只处理井口、井轨迹与测井数据", 3),
        (9, "不要生成三维网格，也不导出。", 5),
        (9, "仅运行到测井", 3),
    ],
)
def test_revision_requires_explicit_range_change(
    runtime, monkeypatch, old_size, prompt, target
):
    previous = agent._local_defaults(KEY, PROFILE)[:old_size]
    guesses = iter([9 if target != 9 else 7, target])

    async def reply(*_):
        doc = sample()
        doc["breakpoints"] = []
        if "邻点数" in prompt:
            doc["steps"][6]["params"]["neighbors"] = 6
        doc["steps"] = doc["steps"][: next(guesses)]
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(
        runtime, previous=previous, prompt=prompt, previous_breakpoints=[2, old_size]
    )
    result = asyncio.run(agent.plan("field", body))
    assert result["ok"] and result["attempts"] == 2, result
    assert len(result["steps"]) == target and not result["executed"]
    assert result["breakpoints"] == [n for n in (2, old_size) if n <= target]


def test_locked_prefix_rejects_grid_edits_and_wrong_neighbor_count(runtime, monkeypatch):
    previous = pipeline.plan(agent._local_defaults(KEY, PROFILE))["steps"]
    prompt = "请保留前六步，重新生成属性建模部分，邻点数从8改成6。"
    attempts = iter([(True, 6), (False, 8), (False, 6)])

    async def reply(_, user, system):
        assert "连续 9 步" in system and "保持前 6 步" in system
        draft = sample()
        wrong_grid, neighbors = next(attempts)
        if wrong_grid:
            draft["steps"][5]["params"]["nz"] = 15
        draft["steps"][6]["params"]["neighbors"] = neighbors
        return json.dumps(draft)

    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(runtime, previous=previous, prompt=prompt, previous_breakpoints=[4, 8])
    result = asyncio.run(agent.plan("field", body))
    assert result["ok"] and result["attempts"] == 3 and not result["executed"], result
    assert result["steps"][:6] == previous[:6]
    assert result["changes"] == [
        {"index": 7, "field": "neighbors", "before": 8, "after": 6}
    ]
    assert result["breakpoints"] == [4, 8]


@pytest.mark.parametrize(
    ("prompt", "bad_index", "bad", "good_index", "good"),
    [
        ("只改第 7 步，保留其他设置", 4, {"nx": 12}, 7, {"neighbors": 6}),
        ("只把总层数改为 12，其他不变", 6, {"nz": 16}, 6, {"nz": 12}),
        ("仅把邻点数调为 6", 7, {"neighbors": 11}, 7, {"neighbors": 6}),
        ("平面网格改为 72×64", 4, {"nx": 64, "ny": 72}, 4, {"nx": 72, "ny": 64}),
        ("只修改平面网格，NX=55，NY=66", 4, {"nx": 55}, 4, {"nx": 55, "ny": 66}),
        ("井点校正半径设为1500米", 4, {"tie_radius": 2000}, 4, {"tie_radius": 1500}),
        (
            "把井点校正半径固定为 1.5 公里",
            4,
            {"tie_radius": 1500},
            4,
            {"tie_radius": 1500, "auto_tie": False},
        ),
    ],
)
def test_revision_repairs_changed_stage_and_explicit_values(
    runtime, monkeypatch, prompt, bad_index, bad, good_index, good
):
    replies = iter([(bad_index, bad), (good_index, good)])

    async def reply(*_):
        doc = sample()
        index, edits = next(replies)
        doc["steps"][index - 1]["params"].update(edits)
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(runtime, previous=agent._local_defaults(KEY, PROFILE), prompt=prompt)
    result = asyncio.run(agent.plan("field", body))
    assert result["ok"] and result["attempts"] == 2
    assert {c["index"] for c in result["changes"]} == {good_index}
    assert {c["field"]: c["after"] for c in result["changes"]} == good


@pytest.mark.parametrize("tolerance", [None, 0, -1, 0.001])
def test_revision_keeps_export_sampling_local(runtime, monkeypatch, tolerance):
    previous = agent._local_defaults(KEY, PROFILE)
    if tolerance is not None:
        previous[8]["params"]["well_tolerance_m"] = tolerance

    async def reply(model, user, system):
        assert "well_tolerance_m" not in user + system
        return json.dumps(sample())

    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(runtime, previous=previous, prompt="保留井轨迹偏差设置")
    result = asyncio.run(agent.plan("field", body))
    assert result["ok"] and not result["changes"]
    assert result["steps"][8]["params"]["well_tolerance_m"] == (tolerance or 0)


def test_export_sampling_is_manually_configured(runtime, monkeypatch):
    async def denied(*_):
        pytest.fail("The request should be handled locally")

    monkeypatch.setattr(router, "_call_model", denied)
    for prompt in (
        "井轨迹偏差改成0.1米",
        "请全量导出井轨迹",
        "well_tolerance_m=0.5",
        "只把第 9 步的井轨迹导出改为 1 厘米偏差",
        "第九步导出全部站",
    ):
        result = asyncio.run(agent.plan("field", dict(runtime, prompt=prompt)))
        assert result["error"]["code"] == "MANUAL_PARAMETER"
        assert "第 9 步" in result["error"]["message"]

    async def proposed(*_):
        doc = sample()
        doc["steps"][8]["params"]["well_tolerance_m"] = 0.12
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", proposed)
    result = asyncio.run(agent.plan("field", runtime))
    assert result["error"]["code"] == "INVALID_MODEL_DRAFT"
    assert "第 9 步" in result["error"]["message"]


@pytest.mark.parametrize("basis", [False, True])
def test_local_sampling_revision_preserves_batch_and_original_breakpoints(
    runtime, monkeypatch, basis
):
    rid = "c" * 16
    previous = agent._local_defaults(KEY, PROFILE)
    previous[8]["params"].update(
        batch_name="PRIVATE", restore_prefix=True, well_tolerance_m=0.03129
    )
    recorded = {
        s["op"].split(".")[1]: {k: v for k, v in s["params"].items() if k != "dataset"}
        for s in previous
    }
    monkeypatch.setattr(
        geology,
        "report",
        lambda *_: {
            "ok": True,
            "result": {"params": recorded, "dataset": KEY, "run_id": rid},
        },
    )
    prompt = (
        "只把第 9 步的 Ocean 井轨迹导出改为按 1 厘米偏差加密，其他参数不变。"
        "保留九步和原有断点。"
    )
    args = dict(runtime, prompt=prompt, previous_breakpoints=[3, 8])
    if basis:
        args["basis_run"] = rid
    else:
        args["previous"] = previous
    calls = []

    async def reply(_model, user, system):
        for token in [KEY, rid, "PRIVATE", "well_tolerance_m", "0.03129"]:
            assert token not in user + system
        assert "本机设置" in system
        assert "1 厘米" not in user and "偏差加密" not in user
        assert "其他参数不变" in user and "原有断点" in user
        calls.append(user)
        proposal = sample()
        if len(calls) == 1:
            proposal["steps"][8]["params"]["well_tolerance_m"] = 0.25
        if len(calls) == 2:
            proposal["steps"][6]["params"]["neighbors"] = 5
        return json.dumps(proposal)

    monkeypatch.setattr(router, "_call_model", reply)
    result = asyncio.run(agent.plan("field", args))
    assert result["ok"] and not result["executed"] and len(calls) == 3, result
    assert result["breakpoints"] == [3, 8]
    assert result["restart_at"] == (9 if basis else None)
    assert result["changes"] == [
        {"index": 9, "field": "well_tolerance_m", "before": 0.03129, "after": 0.01}
    ]
    params = result["steps"][8]["params"]
    assert params["well_tolerance_m"] == 0.01
    assert params["batch_name"] == "PRIVATE" and params["restore_prefix"]
    if basis:
        assert all(s["params"]["checkpoint"] == rid for s in result["steps"][1:])
    assert previous[8]["params"]["well_tolerance_m"] == 0.03129


@pytest.mark.parametrize(
    ("prompt", "expected"),
    [
        ("井轨迹导出偏差设为1厘米", 0.01),
        ("井轨迹采样按一厘米偏差加密", 0.01),
        ("井轨迹偏差改为 0.1 毫米", 0.0001),
        ("井轨迹偏差 1 mm", 0.001),
        ("井轨迹偏差改为 12.5 CM", 0.125),
        ("井轨迹导出，按 3.2 m 偏差加密", 3.2),
        ("井轨迹导出方式改为按5米偏差加密", 5),
        ("well_tolerance_m=0.015", 0.015),
        ("井轨迹导出改为0", 0),
        ("井轨迹导出兼容旧版 5 米分箱", 0),
        ("井轨迹导出设为 -1", -1),
        ("全量导出井轨迹", -1),
        ("第9步导出全部建模站", -1),
        ("第9步导出全部站", -1),
        ("保留全部站，井轨迹不抽稀", -1),
    ],
)
def test_sampling_units_modes_and_legacy_defaults(
    runtime, monkeypatch, prompt, expected
):
    previous = agent._local_defaults(KEY, PROFILE)
    if not expected:
        previous[8]["params"]["well_tolerance_m"] = -1

    async def reply(_model, user, system):
        assert "well_tolerance_m" not in system + user
        return json.dumps(sample())

    monkeypatch.setattr(router, "_call_model", reply)
    args = dict(runtime, prompt=prompt, previous=previous)
    result = asyncio.run(agent.plan("field", args))
    assert result["ok"], result
    assert result["steps"][8]["params"]["well_tolerance_m"] == expected
    assert result["changes"] == [
        {
            "index": 9,
            "field": "well_tolerance_m",
            "before": 0 if expected else -1,
            "after": expected,
        }
    ]


def test_explicit_full_new_model_with_local_sampling(runtime, monkeypatch):
    async def reply(model, user, system):
        assert "2毫米" not in user and "属性搜索半径1500米" in user
        proposal = sample()
        proposal["steps"][6]["params"]["same_k_radius_m"] = 1500
        return json.dumps(proposal)

    monkeypatch.setattr(router, "_call_model", reply)
    args = dict(
        runtime, prompt="完整建模并导出，井轨迹偏差为2毫米，属性搜索半径1500米。"
    )
    result = asyncio.run(agent.plan("field", args))
    assert result["ok"] and not result["executed"] and result["restart_at"] is None
    assert result["steps"][8]["params"]["well_tolerance_m"] == 0.002
    assert result["steps"][6]["params"]["same_k_radius_m"] == 1500


def test_local_sampling_does_not_hide_unknown_tasks(runtime, monkeypatch):
    async def reply(model, user, system):
        assert "并启动油藏数模" in user and "取压裂数据" in user
        return json.dumps({"unsupported": True})

    monkeypatch.setattr(router, "_call_model", reply)
    args = dict(
        runtime,
        previous=agent._local_defaults(KEY, PROFILE),
        prompt="井轨迹偏差改为1cm并启动油藏数模，取压裂数据。",
    )
    answer = asyncio.run(agent.plan("field", args))
    assert answer["error"]["code"] == "UNSUPPORTED_TASK" and "steps" not in answer


@pytest.mark.parametrize(
    ("prompt", "tip"),
    [
        ("井轨迹导出按偏差加密", "不明确"),
        ("井轨迹导出偏差设为0.2", "单位"),
        ("井轨迹导出偏差设为0.2km", "单位"),
        ("井轨迹偏差0.09mm", "0.0001"),
        ("井轨迹偏差501厘米", "0.0001"),
        ("井轨迹偏差改为 -100cm", "0.0001"),
        ("井轨迹导出按 0 米偏差加密", "正值"),
        ("井轨迹导出改用0.5米分箱", "仅支持 5 米"),
        ("井轨迹导出采样间距设为1厘米", "间距"),
        ("井轨迹导出改为自适应，保留全部站", "正值"),
        ("井轨迹导出按1厘米或2厘米偏差加密", "冲突"),
        ("井轨迹偏差1cm，或者2cm", "不明确"),
        ("全量导出井轨迹，同时按 1cm 偏差加密", "冲突"),
        ("井轨迹偏差设为 2cm，兼容旧版 5 米分箱", "冲突"),
        ("第2步的井轨迹按 1cm 偏差加密", "第 9 步"),
        ("井轨迹导出偏差 1 cm，这次不导出", "不能同时"),
    ],
)
def test_ambiguous_sampling_never_asks_model_to_guess(
    runtime, monkeypatch, prompt, tip
):
    monkeypatch.setattr(router, "active_model", lambda *_: pytest.fail("must be local"))
    args = dict(runtime, previous=agent._local_defaults(KEY, PROFILE), prompt=prompt)
    result = asyncio.run(agent.plan("field", args))
    assert result["error"]["code"] == "MANUAL_PARAMETER"
    assert tip in result["error"]["message"] and "steps" not in result


def test_preserve_old_and_new_stops_on_extension(runtime, monkeypatch):
    async def suggest_qc(*_):
        response = sample()
        response["steps"] = response["steps"][:8]
        response["breakpoints"] = [8]
        return json.dumps(response)

    monkeypatch.setattr(router, "_call_model", suggest_qc)
    body = dict(
        runtime,
        prompt="保留现有步骤和断点，补上质检，在质检前暂停，不要导出。",
        previous=agent._local_defaults(KEY, PROFILE)[:7],
        previous_breakpoints=[7],
    )
    result = asyncio.run(agent.plan("user", body))
    assert result["ok"] and not result["executed"]
    assert len(result["steps"]) == 8
    assert result["breakpoints"] == [7, 8]


@pytest.mark.parametrize("with_faces", [True, False])
def test_inputs_only_takes_priority_over_no_export(runtime, monkeypatch, with_faces):
    if not with_faces:
        monkeypatch.setattr(
            agent, "_prepare_context", lambda *_: {**PROFILE, "interval": []}
        )

    async def suggest_three(model, request, system):
        assert "连续 3 步" in system
        response = sample()
        response["steps"] = response["steps"][:3]
        response["breakpoints"] = [3]
        return json.dumps(response)

    monkeypatch.setattr(router, "_call_model", suggest_three)
    body = dict(
        runtime,
        prompt="只做井头、轨迹、测井整理，第三步前暂停，不要生成网格，也不导出。",
    )
    result = asyncio.run(agent.plan("user", body))
    assert result["ok"] and not result["executed"]
    assert len(result["steps"]) == 3 and result["breakpoints"] == [3]


@pytest.mark.parametrize(
    "clause",
    ["批次名称改为 TestWell_07", "batch_name=TestWell_07", "批次名为「TestWell_07」"],
)
def test_local_batch_edit_keeps_name_private_through_repair(
    runtime, monkeypatch, clause
):
    previous = agent._local_defaults(KEY, PROFILE)
    previous[-1]["params"]["batch_name"] = "OldName"
    requests = []

    async def reply(model, user, system):
        requests.append(user)
        assert "TestWell_07" not in user + system and "OldName" not in user + system
        response = sample()
        if len(requests) == 1:
            response["steps"][-1]["params"] = {"batch_name": "from-model"}
        return json.dumps(response)

    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(
        runtime,
        previous=previous,
        previous_breakpoints=[7],
        prompt=f"只把{clause}，其他参数不动，保留原断点。",
    )
    result = asyncio.run(agent.plan("user", body))
    assert result["ok"] and result["attempts"] == 2 and len(requests) == 2
    assert result["steps"][8]["params"]["batch_name"] == "TestWell_07"
    assert result["breakpoints"] == [7]
    assert result["changes"] == [
        {"index": 9, "field": "batch_name", "before": "OldName", "after": "TestWell_07"}
    ]


def test_invalid_batch_edit_never_reaches_model(runtime, monkeypatch):
    async def forbidden(*_):
        pytest.fail("local-only input was sent to a model")

    monkeypatch.setattr(router, "_call_model", forbidden)
    for prompt in (
        "请把批次名改为 data/test",
        "只改批次名为 A，批次名为 B",
        "batch_name=ab$",
        "批次名称改为abcdefghijklmnop123456",
        "只检查输入，批次名为ABC",
    ):
        result = asyncio.run(agent.plan("user", dict(runtime, prompt=prompt)))
        assert not result["ok"] and result["error"]["code"] == "MANUAL_PARAMETER"


@pytest.mark.parametrize("prefix", [3, 7, 8])
def test_extend_from_verified_run_restores_omitted_params_without_exposing_them(
    runtime, monkeypatch, prefix
):
    rid = "515eafdaac031fbd"
    base = agent._local_defaults(KEY, PROFILE)
    base[2]["params"]["ambiguous_pros"] = "fraction"
    base[3]["params"].update(
        top="d2-1", base="d5-1", nx=56, ny=60, honor_intermediate=True
    )
    base[5]["params"].update(nz=12)
    base[6]["params"].update(
        same_k_radius_m=1500, min_wells=3, neighbors=6, estimator="shrink_50"
    )
    base[8]["params"].update(
        batch_name="private-A", mapaxes=True, well_tolerance_m=0.01
    )
    recorded = {
        s["op"].split(".")[1]: {k: v for k, v in s["params"].items() if k != "dataset"}
        for s in base
    }
    monkeypatch.setattr(
        geology,
        "report",
        lambda *_: {
            "ok": True,
            "result": {"dataset": KEY, "run_id": rid, "params": recorded},
        },
    )
    calls = []

    async def reply(model, user, system):
        assert all(
            value not in user + system
            for value in ("private-A", "fraction", KEY, rid, "well_tolerance_m")
        )
        calls.append(user)
        doc = sample()
        doc["breakpoints"] = []
        if len(calls) in (1, 2):
            doc["steps"] = doc["steps"][:prefix]
        elif len(calls) == 3:
            doc["steps"][5]["params"] = {"nz": 8}
        elif len(calls) == 4:
            doc["steps"][-1]["params"] = {"mapaxes": True}
        elif len(calls) == 5:
            doc["steps"][-1]["params"] = {"mapaxes": False}
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", reply)

    def request(text, previous, points):
        response = asyncio.run(
            agent.plan(
                "user",
                dict(
                    runtime,
                    prompt=text,
                    previous=previous,
                    basis_run=rid,
                    previous_breakpoints=points,
                ),
            )
        )
        assert response["ok"] and response["executed"] is False, response
        return response

    short = request(f"只保留前 {prefix} 步，其他参数不变", base, [2, 8, 9])
    assert len(short["steps"]) == prefix
    assert short["breakpoints"] == ([2, 8] if prefix == 8 else [2])
    current = request(
        "只调断点，原来的断点不要动", short["steps"], short["breakpoints"]
    )
    assert current["steps"] == short["steps"]
    restored = request(
        "补全9步，恢复原有完整流程，所有参数和断点都保持原样",
        current["steps"],
        current["breakpoints"],
    )
    assert restored["attempts"] == 2
    assert restored["previous_count"] == prefix and restored["restart_at"] is None
    assert (
        restored["changes"] == [] and restored["breakpoints"] == current["breakpoints"]
    )
    expected = pipeline.plan(base)["steps"]
    for step in expected[1:]:
        step["params"]["checkpoint"] = rid
    assert restored["steps"] == expected
    changed = request(
        "恢复到第9步，导出改为绝对坐标", current["steps"], current["breakpoints"]
    )
    assert changed["changes"] == [
        {"index": 9, "field": "mapaxes", "before": True, "after": False}
    ]
    assert (
        changed["restart_at"] == 9
        and changed["steps"][8]["params"]["well_tolerance_m"] == 0.01
    )


def test_expanding_an_edited_prefix_keeps_current_values(runtime, monkeypatch):
    rid = "515eafdaac031fbd"
    old = agent._local_defaults(KEY, PROFILE)
    old[3]["params"]["nx"] = 71
    old[6]["params"]["neighbors"] = 6
    baseline = {s["op"].split(".")[1]: {} for s in old}
    baseline["wells"] = {"x_prefix": PROFILE["x_prefix"]}
    baseline["surfaces"] = {"nx": 56}
    baseline["properties"] = {"neighbors": 6}
    baseline["export"] = {"mapaxes": True}
    monkeypatch.setattr(
        geology,
        "report",
        lambda *_: {
            "ok": True,
            "result": {"dataset": KEY, "run_id": rid, "params": baseline},
        },
    )

    async def sparse(*_):
        doc = sample()
        doc["breakpoints"] = []
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", sparse)
    body = dict(
        runtime,
        prompt="补齐到导出，保留所有断点",
        previous=old[:4],
        basis_run=rid,
        previous_breakpoints=[2],
    )
    result = asyncio.run(agent.plan("user", body))
    assert result["ok"], result
    assert result["steps"][3]["params"]["nx"] == 71
    assert result["steps"][6]["params"]["neighbors"] == 6
    assert result["steps"][8]["params"]["mapaxes"] is True
    assert (
        result["changes"] == []
        and result["restart_at"] == 4
        and result["previous_count"] == 4
    )
    assert result["breakpoints"] == [2]


@pytest.mark.parametrize(
    ("text", "other", "field", "expected"),
    [
        (
            "只把 GRDECL 改为绝对坐标，关闭 MAPAXES，其他参数不变",
            {"nx": 60, "ny": 60},
            "mapaxes",
            False,
        ),
        (
            "只把 GRDECL 改为绝对坐标，关闭 MAPAXES，其他参数不变",
            {"nz": 12},
            "mapaxes",
            False,
        ),
        ("只把 NX 调成 55，其余设置不动", {"ny": 60}, "nx", 55),
        ("只修改平面网格为 56×72，其他参数不变", {"nz": 12}, "nx", 56),
        (
            "只把邻点数改为6，其他参数不变，保留同层限距",
            {"same_k_radius_m": 0, "min_wells": 1},
            "neighbors",
            6,
        ),
        (
            "保留 MAPAXES 不变，只改邻点数为6，其他参数不变",
            {"mapaxes": False},
            "neighbors",
            6,
        ),
        ("只改邻点数为6，MAPAXES 设置保持不变", {"mapaxes": False}, "neighbors", 6),
        (
            "只改邻点数为6，不要改同层搜索半径",
            {"same_k_radius_m": 2500},
            "neighbors",
            6,
        ),
        ("只改邻点数为6，保留原有最少井数", {"min_wells": 1}, "neighbors", 6),
    ],
)
def test_revision_rejects_unrequested_edits_even_when_named(
    runtime, monkeypatch, text, other, field, expected
):
    stage = {
        "nx": 4,
        "ny": 4,
        "nz": 6,
        "neighbors": 7,
        "min_wells": 7,
        "same_k_radius_m": 7,
        "mapaxes": 9,
    }
    previous = agent._local_defaults(KEY, PROFILE)
    previous[6]["params"].update(same_k_radius_m=1500, min_wells=3)
    previous[8]["params"]["mapaxes"] = True
    calls = []

    async def provider(_, user, system):
        calls.append(user)
        doc = sample()
        edits = {field: expected, **(other if len(calls) == 1 else {})}
        for name, value in edits.items():
            doc["steps"][stage[name] - 1]["params"][name] = value
        return json.dumps(doc)

    monkeypatch.setattr(router, "_call_model", provider)
    body = dict(runtime, previous=previous, previous_breakpoints=[8, 9], prompt=text)
    result = asyncio.run(agent.plan("user", body))
    assert result["ok"] and result["attempts"] == 2 and not result["executed"], result
    assert [c["field"] for c in result["changes"]] == [field]
    assert result["changes"][0]["after"] == expected


def test_stops_only_cannot_alter_grid(runtime, monkeypatch):
    previous = agent._local_defaults(KEY, PROFILE)

    async def incorrect(*_):
        answer = sample()
        answer["steps"][3]["params"] = {"nx": 60}
        answer["breakpoints"] = [7]
        return json.dumps(answer)

    monkeypatch.setattr(router, "_call_model", incorrect)
    result = asyncio.run(
        agent.plan(
            "user",
            dict(runtime, previous=previous, prompt="只修改断点，在第 7 步前暂停"),
        )
    )
    assert not result["ok"] and result["error"]["code"] == "INVALID_MODEL_DRAFT"


@pytest.mark.parametrize(
    "pins,explicit,answer",
    [
        ("aaaaaaaa", False, "resume"),
        ("aaa", False, "restore"),
        ("a.aaaaaa", False, "mixed"),
        ("aaaabaaa", False, "mixed"),
        ("........", False, "mixed"),
        ("a.baaaaa", True, "conflict"),
        ("aaaaaaaa", True, "resume"),
        ("bbbbbbbb", False, "expired"),
    ],
)
def test_saved_workflow_recovers_only_a_verified_common_anchor(
    runtime, monkeypatch, pins, explicit, answer
):
    rid = "a" * 16
    base = agent._local_defaults(KEY, PROFILE)
    base[3]["params"].update(nx=56, ny=60)
    base[5]["params"].update(nz=12)
    base[6]["params"].update(neighbors=6, same_k_radius_m=1500, min_wells=3)
    base[8]["params"].update(batch_name="secret", well_tolerance_m=0.01, mapaxes=True)
    expected = pipeline.plan(base)["steps"]
    restored = json.loads(json.dumps(expected[: len(pins) + 1]))
    for step, value in zip(restored[1:], pins):
        step["params"]["checkpoint"] = value * 16 if value != "." else ""
    before = json.dumps(restored)
    reports, calls = [], []

    def report(who, dataset, run):
        reports.append((who, dataset, run))
        if run != rid:
            return client.failure("INVALID_CHECKPOINT", "请核对原批次。", "basis_run")
        return {
            "ok": True,
            "result": {
                "run_id": rid,
                "dataset": KEY,
                "params": {
                    s["op"].split(".")[1]: {
                        k: v
                        for k, v in s["params"].items()
                        if k not in ("dataset", "checkpoint")
                    }
                    for s in expected
                },
            },
        }

    async def reply(model, user, system):
        assert all(
            text not in user + system
            for text in (KEY, rid, "b" * 16, "secret", "87321000")
        )
        calls.append(True)
        result = sample()
        result["steps"][6]["params"] = {"neighbors": 7}
        result["breakpoints"] = []
        return json.dumps(result)

    monkeypatch.setattr(geology, "report", report)
    monkeypatch.setattr(router, "_call_model", reply)
    body = dict(
        runtime,
        prompt="补齐九步，只将邻点数改为 7，其他参数不变。保留已有断点。",
        previous=restored,
        previous_breakpoints=[3],
    )
    if explicit:
        body["basis_run"] = rid
    result = asyncio.run(agent.plan("local", body))
    assert json.dumps(restored) == before
    if answer in ("conflict", "expired"):
        assert not result["ok"] and not calls
        if answer == "expired":
            assert (
                reports == [("local", KEY, "b" * 16)]
                and result["error"]["code"] == "INVALID_CHECKPOINT"
            )
        else:
            assert not reports and "批次不一致" in result["error"]["message"]
        return
    assert result["ok"] and result["executed"] is False, result
    assert calls == [True] and result["breakpoints"] == [3]
    assert result["changes"] == [
        {"index": 7, "field": "neighbors", "before": 6, "after": 7}
    ]
    if answer == "mixed":
        assert not reports and result["basis_run"] is result["restart_at"] is None
        assert [s["params"]["checkpoint"] for s in result["steps"][1:]] == [
            s["params"]["checkpoint"] for s in restored[1:]
        ]
    else:
        assert reports == [("local", KEY, rid)]
        assert result["basis_run"] == rid and result["restart_at"] == 7
        expected[6]["params"]["neighbors"] = 7
        for node in expected[1:]:
            node["params"]["checkpoint"] = rid
        assert result["steps"] == expected


def test_well_tops_lookup_distinguishes_marker_data_from_grid_layering(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "cache"))
    docs = tmp_path / "docs"
    docs.mkdir()
    for name in ("Well tops", "Marker", "Stratigraphy", "Layering", "WellRoot"):
        (docs / (name + ".html")).write_text(f"<title>{name}</title>", "utf-8")
    monkeypatch.setattr(
        knowledge, "_roots", lambda: ({"Petrel": docs}, tmp_path / "absent")
    )
    hits = knowledge.search("井分层", local_excerpt=True)["result"]["items"]
    assert "Marker.Point" in hits[0]["note"] and "不补点" in hits[0]["note"]
    assert "Marker.MD" in knowledge.rules("Well tops")[0]
    assert {h["title"] for h in hits if h["kind"] == "Petrel"} == {
        "Well tops",
        "Marker",
        "Stratigraphy",
    }
    assert (
        knowledge.search("网格分层", kind="Petrel")["result"]["items"][0]["title"]
        == "Layering"
    )
    assert (
        knowledge.search("井集合", kind="Petrel")["result"]["items"][0]["title"]
        == "WellRoot"
    )
    assert "GetOrCreateBoreholeCollection" in knowledge.rules("井集合 事务锁")[0]
    assert "对象输入" in knowledge.rules("原生步骤绑定输入")[0]
    local = agent._signals(
        [{"kind": "Ocean API", "title": "secret CreateMarker / MarkerCollection"}]
    )
    assert "CreateMarker" in local[0]["concepts"] and "secret" not in str(local)


def test_well_log_lookup_explains_value_units_and_only_signals_api_concepts(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "cache"))
    docs = tmp_path / "docs"
    docs.mkdir()
    names = ("WellLog", "WellLogVersion", "WellLogSample", "SetSamples")
    for name in (*names, "Layering"):
        (docs / (name + ".html")).write_text(f"<title>{name}</title>", "utf-8")
    monkeypatch.setattr(
        knowledge, "_roots", lambda: ({"Petrel": docs}, tmp_path / "absent")
    )
    hits = knowledge.search("测井曲线", local_excerpt=True)["result"]["items"]
    assert {h["title"] for h in hits if h["kind"] == "Petrel"} == set(names)
    rule = hits[0]["note"]
    assert all(
        token in rule
        for token in ("孔隙度小数", "岩性代码", "有效的 0", "WellLogSample", "1.3.0")
    )
    assert "24 步" in knowledge.rules("追加 Petrel 交接流程")[0]
    assert "不补点" in knowledge.rules("SetSamples")[0]
    local = agent._signals(
        [{"kind": "Ocean API", "title": "private path " + " ".join(names)}]
    )
    assert set(names) <= set(local[0]["concepts"]) and "private" not in str(local)


def test_fault_interpretation_uses_archived_sticks_and_distinguishes_topology(
    tmp_path, monkeypatch
):
    monkeypatch.setenv("UGSCI_PETREL_WORKSPACE", str(tmp_path / "cache"))
    docs = tmp_path / "docs"
    docs.mkdir()
    names = (
        "FaultInterpretation",
        "FaultInterpretationPolyline",
        "CreateFaultInterpretation",
    )
    for name in (*names, "Grid"):
        (docs / (name + ".html")).write_text(f"<title>{name}</title>", "utf-8")
    monkeypatch.setattr(
        knowledge, "_roots", lambda: ({"Petrel": docs}, tmp_path / "absent")
    )
    hits = knowledge.search("原生断层", local_excerpt=True)["result"]["items"]
    assert {h["title"] for h in hits if h["kind"] == "Petrel"} == set(names)
    assert all(
        phrase in hits[0]["note"]
        for phrase in ("派生迹线", "ELEVATION_DEPTH", "断距", "1.4.0", "不重复平移")
    )
    assert "第 5 步" in knowledge.rules("FaultInterpretation")[0]
    assert "27 步" in knowledge.rules("交接流程")[0]
    assert "断层面" in knowledge.rules("原生断层交接")[0]
    hits = agent._signals(
        [{"kind": "Ocean API", "title": "local-only " + " ".join(names)}]
    )
    assert set(names) <= set(hits[0]["concepts"]) and "local-only" not in str(hits)


def test_handoff_prompt_stays_local_and_keeps_explicit_trajectory_setting(
    runtime, monkeypatch
):
    question = "完整建模并导出，井轨迹偏差为 1 厘米，准备含井分层的 Petrel 交接草稿"

    async def answer(model, prompt, system):
        assert "追加 Petrel 交接" in system and "超时先只读复查" in system
        assert "Marker.Point" in system and "不得生成导入" in system
        assert "secret-manual-title" not in system and KEY not in prompt + system
        return json.dumps(sample())

    monkeypatch.setattr(router, "_call_model", answer)
    doc = asyncio.run(agent.plan("user", {**runtime, "prompt": question}))
    assert doc["ok"] and doc["executed"] is False
    assert [s["op"] for s in doc["steps"]] == list(agent._SEQUENCE)
    assert doc["steps"][-1]["params"]["well_tolerance_m"] == 0.01


def test_exchange_guidance_uses_existing_export_and_keeps_local_download_separate(
    runtime, monkeypatch
):
    question = "建立地质模型并导出 RESQML 交换包，质检和导出前暂停"
    assert any("ACTNUM" in r and "LITH" in r for r in knowledge.rules(question))
    assert (
        "RESQML"
        in agent._signals([{"kind": "Petrel", "title": "RESQML import"}])[0]["concepts"]
    )

    async def answer(model, prompt, system):
        assert "另行下载" in system and "FESAPI" in system
        assert "secret-manual-title" not in system and KEY not in prompt + system
        return json.dumps(sample())

    monkeypatch.setattr(router, "_call_model", answer)
    planned = asyncio.run(agent.plan("user", {**runtime, "prompt": question}))
    assert planned["ok"] and planned["executed"] is False
    steps = planned["steps"]
    assert len(steps) == 9 and steps[-1]["op"] == "geology.export"
    assert not {"profile", "format", "resqml", "path"}.intersection(steps[-1]["params"])


@pytest.mark.parametrize(
    "prompt,expected",
    [
        (
            (
                "建立 D3 到 D4 静态地质模型，64×72×8，井轨迹按 1 厘米最大偏差导出，"
                "提供 RESQML 交换包，在质检和导出前暂停。"
            ),
            0.01,
        ),
        ("建立D3到D4的三维地质模型，井轨迹偏差2mm导出RESQML 2.0.1", 0.002),
        ("D3到D4地质建模，提供EPC和H5，井轨迹按1cm偏差", 0.01),
        ("生成静态地质模型并导出，井轨迹全量导出 HDF5", -1),
        ("建立D3到D4模型64×72×8井轨迹按1厘米偏差导出RESQML 2.0.1", 0.01),
        ("构建一个地质模型，井轨迹导出按1厘米偏差，提供 Petrel 2022 的交换包", 0.01),
    ],
)
def test_model_with_exchange_accepts_natural_sampling(
    runtime, monkeypatch, prompt, expected
):
    async def answer(*_):
        return json.dumps(sample())

    monkeypatch.setattr(router, "_call_model", answer)
    result = asyncio.run(agent.plan("user", {**runtime, "prompt": prompt}))
    assert result["ok"] and result["executed"] is False, result
    assert len(result["steps"]) == 9
    assert result["steps"][-1]["params"]["well_tolerance_m"] == expected
    assert result["breakpoints"] == [8, 9]


@pytest.mark.parametrize(
    "prompt",
    [
        "只调整井轨迹偏差1cm，导出RESQML。",
        "不要建模并导出，井轨迹按1cm偏差。",
        "建立地质模型，井轨迹按1cm误差导出，只做前3步。",
        "完整建模并导出，井轨迹偏差1厘米，别的参数不变，不生成网格。",
        "建立模型并导出，井轨迹偏差1厘米，不要导出。",
        "复核已有模型，导出 RESQML，井轨迹偏差1cm。",
        "建立模型并导出，井轨迹偏差1厘米，但仅运行前六个节点。",
        "不要重新建立D3到D4地质模型，井轨迹导出偏差1cm。",
    ],
)
def test_exchange_request_never_infers_new_model_from_sampling_alone(
    runtime, monkeypatch, prompt
):
    monkeypatch.setattr(
        router, "active_model", lambda *_: pytest.fail("should not call the planner")
    )
    result = asyncio.run(agent.plan("user", {**runtime, "prompt": prompt}))
    assert result["error"]["code"] == "MANUAL_PARAMETER" and "steps" not in result
