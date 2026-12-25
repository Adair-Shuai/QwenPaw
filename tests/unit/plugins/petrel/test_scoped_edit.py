"""Draft-only scoped edits with isolated project and provider boundaries."""

import asyncio
import copy
import json

import pytest

from plugins.bundle.petrel import client, geology, router, scoped_edit, studio


def node(op, **params):
    return {"op": op, "params": params}


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    def forbidden(*args, **kwargs):
        pytest.fail("Unexpected provider, project or file access")

    monkeypatch.setattr(client, "request", forbidden)
    monkeypatch.setattr(geology, "request", forbidden)
    monkeypatch.setattr(router, "active_model", forbidden)
    monkeypatch.setattr(studio, "check_permissions", lambda *_: None)


def flow():
    shared = {
        "dataset": "geo-0123456789abcdef",
        "checkpoint": "aaaaaaaaaaaaaaaa",
    }
    steps = [
        node("geology.wells", dataset=shared["dataset"], x_prefix=23000000),
        node("geology.trajectories", **shared),
        node("geology.logs", **shared, well_units="unit-decisions"),
        node(
            "geology.surfaces", **shared, top="d3-1", base="d4-1", nx=96, ny=72
        ),
        node("geology.constraints", **shared),
        node("geology.grid", **shared, nz=10),
        node("geology.properties", **shared, neighbors=9, estimator="idw"),
        node("geology.qc", **shared),
        node(
            "geology.export",
            **shared,
            well_tolerance_m=0.01,
            batch_name="private",
        ),
    ]
    for kind in ("surfaces", "wells", "grid", "tops", "logs", "faults"):
        group = dict(shared, kind=kind)
        steps.extend(
            [
                node("geology.check", **group, expect="ready"),
                node("geology.import", **group),
                node("geology.check", **group, expect="verified"),
            ]
        )
    return {"steps": steps, "breakpoints": [7, 10, 11, 12, 14, 17, 20, 23, 26]}


def call(prompt, start=7, end=7, steps=None, **extra):
    body = {
        "steps": flow()["steps"] if steps is None else steps,
        "start": start,
        "end": end,
        "prompt": prompt,
        **extra,
    }
    before = copy.deepcopy(body)
    result = asyncio.run(scoped_edit.propose("expert-2", body))
    assert body == before
    assert result["executed"] is False and "steps" not in result
    return result


def edits(result):
    assert result["ok"], result
    return {(v["index"], v["field"]): v["after"] for v in result["changes"]}


def fake_model(monkeypatch, response):
    calls = []

    def active(agent):
        assert agent == "expert-2"
        return "mock", "model-for-this-expert"

    async def reply(model, prompt, system):
        assert model == "mock"
        calls.append((prompt, system))
        if isinstance(response, Exception):
            raise response
        return response if isinstance(response, str) else json.dumps(response)

    monkeypatch.setattr(router, "active_model", active)
    monkeypatch.setattr(router, "_call_model", reply)
    return calls


def suggestion(field, value, index=7):
    return {"index": index, "field": field, "value": value}


def test_edit_single_field_in_27_step_manual_handoff():
    doc = flow()
    original = copy.deepcopy(doc)
    result = call("邻点数改为6，其余不变", steps=doc["steps"])
    assert result["mode"] == "local"
    assert result["restart_at"] == 7 and result["affected_until"] == 27
    assert result["reusable_through"] == 6
    assert result["changes"] == [
        {
            "index": 7,
            "op": "geology.properties",
            "field": "neighbors",
            "was_set": True,
            "before": 9,
            "after": 6,
        },
    ]
    # Only step parameters cross the proposal API. Editor metadata never does.
    for change in result["changes"]:
        doc["steps"][change["index"] - 1]["params"][change["field"]] = change[
            "after"
        ]
    original["steps"][6]["params"]["neighbors"] = 6
    assert doc == original and 12 in doc["breakpoints"]
    assert "geo-" not in json.dumps(result)
    assert edits(call("第七步邻点数改为六，保留第十二步的断点，批次不变")) == {
        (7, "neighbors"): 6
    }


def test_edit_contiguous_range_and_entire_draft():
    result = call("第6步层数改为12，第七步邻点数调到6", 6, 7)
    assert edits(result) == {(6, "nz"): 12, (7, "neighbors"): 6}
    assert (result["restart_at"], result["reusable_through"]) == (6, 5)
    result = call(
        "网格改为 80×96×12，断层缓冲带改为15米，邻点数改为6，保留断点", 1, 27
    )
    assert edits(result) == {
        (4, "nx"): 80,
        (4, "ny"): 96,
        (6, "nz"): 12,
        (5, "fault_buffer"): 15,
        (7, "neighbors"): 6,
    }
    assert result["restart_at"] == 4
    assert edits(
        call("邻点数改为 7，同层搜索半径设为 1.5 公里，最少井数为 3")
    ) == {
        (7, "neighbors"): 7,
        (7, "same_k_radius_m"): 1500,
        (7, "min_wells"): 3,
    }
    assert edits(
        call("顶面 D2-1，底面 D5-1，固定校正半径为 500 米，保留中间顶面", 4, 4)
    ) == {
        (4, "top"): "d2-1",
        (4, "base"): "d5-1",
        (4, "tie_radius"): 500,
        (4, "auto_tie"): False,
        (4, "honor_intermediate"): True,
    }


@pytest.mark.parametrize(
    "prompt,start,end,code",
    [
        ("第4步 nx=70", 6, 7, "OUT_OF_SCOPE"),
        ("网格改为80×96×12", 6, 7, "OUT_OF_SCOPE"),
        ("邻点数改为6，断层缓冲带改为20米", 7, 7, "OUT_OF_SCOPE"),
        ("邻点数改为6", 0, 6, "INVALID_RANGE"),
        ("邻点数改为6", True, 7, "INVALID_RANGE"),
        ("邻点数改为6", 7, 6, "INVALID_RANGE"),
        ("邻点数改为6", 1, 28, "INVALID_RANGE"),
        ("邻点数改为6", 11, 11, "PROTECTED_EDIT"),
        ("删除第12步并执行", 1, 27, "PROTECTED_EDIT"),
        ("邻点数改为65", 7, 7, "INVALID_PARAMETER"),
        ("邻点数改为6，最少井数为7，同层半径500米", 7, 7, "INVALID_PARAMETER"),
        ("同层搜索半径 0.5 米", 7, 7, "INVALID_PARAMETER"),
        ("同层搜索半径 1,500 米", 7, 7, "AMBIGUOUS_EDIT"),
        ("邻点数改为6或7", 7, 7, "AMBIGUOUS_EDIT"),
        ("邻点数改为6，邻点数改为7", 7, 7, "AMBIGUOUS_EDIT"),
        ("请不要把邻点数改为6", 7, 7, "AMBIGUOUS_EDIT"),
        ("邻点数改为6，同时增大同层搜索半径", 7, 7, "AMBIGUOUS_EDIT"),
        ("第6步邻点数改为6，第7步层数改成12", 6, 7, "OUT_OF_SCOPE"),
        ("第十一节点邻点数改为6", 7, 7, "OUT_OF_SCOPE"),
        ("网格改为80×96米", 4, 4, "AMBIGUOUS_EDIT"),
        ("邻点数改为9", 7, 7, "NO_CHANGE"),
        ("顶面 D4，底面 D3", 4, 4, "INVALID_PARAMETER"),
    ],
)
def test_reject_unavailable_scope_invalid_values_and_conflicts(
    prompt, start, end, code
):
    assert call(prompt, start, end)["error"]["code"] == code


def test_rule_plane_area_and_read_only_pagination():
    steps = [
        node(
            "surfaces.plane",
            name="private",
            x0=10,
            y0=20,
            z0=30,
            nx=20,
            ny=25,
            dx=5,
            dy=10,
        ),
        node("surfaces.area", surface_id={"$id": 1}),
        node("wells.logs", well_id="private"),
    ]
    assert edits(
        call("I 向间距改为 8 米，J 向间距改为 9 米", 1, 1, steps)
    ) == {
        (1, "dx"): 8,
        (1, "dy"): 9,
    }
    assert call("dx=0", 1, 1, steps)["error"]["index"] == 1
    area = call("改为投影面积", 2, 2, steps)
    assert edits(area) == {(2, "in_3d"): False}
    assert (
        area["changes"][0]["before"] is True
        and not area["changes"][0]["was_set"]
    )
    steps[1]["params"]["in_3d"] = False
    assert edits(call("改为三维表面积", 2, 2, steps)) == {(2, "in_3d"): True}
    assert edits(call("每页 20 条，偏移量 40", 3, 3, steps)) == {
        (3, "limit"): 20,
        (3, "offset"): 40,
    }
    assert call("每页201条", 3, 3, steps)["error"]["target"] == "limit"
    assert (
        call("每页20条", 1, 2, [steps[2]] * 2)["error"]["code"]
        == "AMBIGUOUS_EDIT"
    )
    assert edits(call("第2步每页20条", 1, 2, [steps[2]] * 2)) == {
        (2, "limit"): 20
    }
    assert edits(
        call("第1步每页20条，第2步每页40条", 1, 2, [steps[2]] * 2)
    ) == {
        (1, "limit"): 20,
        (2, "limit"): 40,
    }
    # A write-only operation with a field called offset is not pagination.
    assert (
        call("offset=1", 1, 1, [node("properties.derive")])["error"]["code"]
        == "PROTECTED_EDIT"
    )


def test_model_sees_only_valid_public_fields_and_can_repair_an_unfinished_form(
    monkeypatch,
):
    calls = fake_model(monkeypatch, {"changes": [suggestion("neighbors", 10)]})
    steps = flow()["steps"]
    steps[6]["params"].update(
        neighbors="", estimator="private-broken-input", name="private"
    )
    steps.extend(
        [
            node("surfaces.plane", name="private", x0=9012345),
            node("steps.run", parameters="{"),
        ]
    )
    result = call("请重新生成选区内更平滑的插值参数", 1, len(steps), steps)
    # A second malformed editable field must be corrected as well.
    assert result["error"]["target"] == "estimator"
    del steps[6]["params"]["estimator"]
    result = call("请重新生成选区内更平滑的插值参数", 1, len(steps), steps)
    assert edits(result) == {(7, "neighbors"): 10}
    assert (
        result["mode"] == "ai" and result["model"] == "model-for-this-expert"
    )
    assert result["changes"][0]["before"] is None
    assert len(calls) == 2
    for _, system in calls:
        for secret in (
            "geo-",
            "private",
            "dataset",
            "checkpoint",
            "unit-decisions",
            "9012345",
            "aaaaaaaaaaaaaaaa",
            "23000000",
            "well_tolerance_m",
            "geology.import",
            "steps.run",
        ):
            assert secret not in system
    result = call("只把第7步的邻点数改为10", 1, 27, mode="ai")
    assert edits(result) == {(7, "neighbors"): 10}
    assert "geology.grid" not in calls[-1][1]


@pytest.mark.parametrize(
    "prompt",
    [
        r"修改 D:\workspace\private 的间距",
        "修改 geo-0123456789abcdef",
        "批次改为 demo",
        "令牌=abc",
        "调整 well_units",
        "checkpoint=abc",
        "调整 /mnt/secret/data",
    ],
)
def test_no_private_prompts_cross_the_model_boundary(prompt):
    assert call(prompt, mode="ai")["error"]["code"] == "PRIVATE_EDIT"


@pytest.mark.parametrize(
    "answer",
    [
        {"steps": []},
        {"changes": [{"index": 7, "params": {"neighbors": 10}}]},
        {"changes": [suggestion("dataset", "secret")]},
        {"changes": [suggestion("checkpoint", "secret")]},
        {"changes": [suggestion("kind", "logs", 11)]},
        {"changes": [suggestion("nz", 10, 6)]},
        {"changes": [suggestion("neighbors", True)]},
        {"changes": [suggestion("neighbors", 999)]},
        {"changes": [suggestion("neighbors", 6), suggestion("neighbors", 7)]},
        {"changes": [suggestion("neighbors", 6)], "executed": True},
        '{"changes":[{"index":7,"field":"neighbors","value":5,"value":6}]}',
        RuntimeError("secret"),
        "not-json",
    ],
)
def test_invalid_model_output_is_atomic_and_never_retried(monkeypatch, answer):
    calls = fake_model(monkeypatch, answer)
    result = call("让插值更平滑")
    assert (
        not result["ok"]
        and "changes" not in result
        and "secret" not in json.dumps(result)
    )
    assert len(calls) == 1


def test_expert_must_respect_requested_value_and_not_add_edits(monkeypatch):
    for changes in (
        [suggestion("neighbors", 5)],
        [suggestion("neighbors", 6), suggestion("estimator", "well_mean")],
    ):
        fake_model(monkeypatch, {"changes": changes})
        assert (
            call("只改第 7 步邻点数为 6", mode="ai")["error"]["code"]
            == "CONFLICTING_EDIT"
        )
    fake_model(
        monkeypatch, {"changes": [suggestion("estimator", "well_mean")]}
    )
    assert call("请适当提高邻点数")["error"]["code"] == "CONFLICTING_EDIT"


def test_permissions_are_checked_for_targeted_steps_and_use_original_indices(
    monkeypatch,
):
    def deny(steps, agent):
        assert agent == "expert-2" and steps == [{"op": "geology.properties"}]
        return client.failure(
            "TOOL_DISABLED", "工具已禁用", "petrel_geology_properties", index=1
        )

    monkeypatch.setattr(studio, "check_permissions", deny)
    result = call("邻点数改为6", 1, 27)
    assert (
        result["error"]["index"] == 7
        and result["error"]["code"] == "TOOL_DISABLED"
    )
