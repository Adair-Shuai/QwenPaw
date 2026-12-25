"""Workbench services shared by the Petrel page and QwenPaw chat."""

import asyncio
import json
import math
from pathlib import Path

from . import client, pipeline
from .operations import OPERATIONS, prepare
from .tools import reply

NATIVE_STEPS = json.loads(Path(__file__).with_name("native_steps.json").read_bytes())


def definition():
    return {
        "ok": True,
        "operations": {key: prepare(key, {}) for key in OPERATIONS},
        "native_steps": NATIVE_STEPS,
        "capabilities": {
            "petrel_agent": True,
            "scoped_edit": True,
            "composition": True,
            "library": True,
            "debug": True,
            "modeling": True,
            "instances": True,
            "tops": True,
            "logs": True,
            "faults": True,
            "custom_horizons": True,
            "advice": True,
            "validation": True,
            "support": True,
            "unit_sensitivity": True,
            "well_units": True,
            "survey_diagnostics": True,
            "comparison": True,
            "resqml": True,
            "revision": True,
        },
        "templates": pipeline.templates(),
    }


def preview(steps):
    """Pure geometry only. This path cannot access an Ocean object, even on failure."""
    plan = pipeline.plan(steps)
    if not plan["ok"]:
        return plan
    results, surfaces = [], {}
    for i, step in enumerate(plan["steps"], 1):
        op, v = step["op"], step["params"]
        try:
            if op == "surfaces.plane":
                ni, nj = v["nx"] - 1, v["ny"] - 1
                width, height = ni * v["dx"], nj * v["dy"]
                x, y, z = v["x0"], v["y0"], v["z0"]
                rise_i = ni * v.get("dz_di", 0)
                rise_j = nj * v.get("dz_dj", 0)
                corners = [
                    [x, y, z],
                    [x + width, y, z + rise_i],
                    [x + width, y + height, z + rise_i + rise_j],
                    [x, y + height, z + rise_j],
                ]
                area = width * height
                surface_area = math.hypot(area, height * rise_i, width * rise_j)
                if x + v["dx"] <= x or y + v["dy"] <= y or area <= 0:
                    raise ValueError()
                data = {
                    "sample_count": v["nx"] * v["ny"],
                    "corners": corners,
                    "projected_area": area,
                    "surface_area": surface_area,
                }
                surfaces[i] = data
            elif (
                op == "surfaces.area"
                and isinstance(v["surface_id"], dict)
                and v["surface_id"].get("$id") in surfaces
            ):
                ref = v["surface_id"]["$id"]
                in_3d = v.get("in_3d", True)
                # The host returns the surface ID with its area. Later area
                # nodes can therefore reference this measurement as well.
                surfaces[i] = surfaces[ref]
                data = {
                    "source_step": ref,
                    "in_3d": in_3d,
                    "area": surfaces[ref][
                        "surface_area" if in_3d else "projected_area"
                    ],
                }
            else:
                return client.failure(
                    "LIVE_DATA_REQUIRED",
                    "此步骤需要实际工程数据。可先校验流程，连接工程后再运行。",
                    op,
                    index=i,
                )
            json.dumps(data, allow_nan=False)
        except (ArithmeticError, ValueError):
            return client.failure(
                "COORDINATES_INVALID",
                "坐标或面积超出数值范围，请检查原点、间距和增量。",
                op,
                index=i,
            )
        results.append({"index": i, "op": op, "ok": True, "result": data})
    return {
        "ok": True,
        "mode": "preview",
        "executed": False,
        "unit": "平方坐标单位",
        "steps": results,
    }


def check_permissions(steps, agent_id):
    """Batch execution respects disabled tools in the selected expert."""
    from qwenpaw.config.config import load_agent_config

    try:
        config = load_agent_config(agent_id)
        if getattr(config, "enabled", True) is False:
            return client.failure("AGENT_DISABLED", "请先启用当前专家。", agent_id)
        settings = config.tools.builtin_tools
        for i, step in enumerate(steps, 1):
            name = "petrel_" + step["op"].replace(".", "_")
            if not getattr(settings.get(name), "enabled", False):
                return client.failure(
                    "TOOL_DISABLED",
                    "请在当前专家中启用此工具，再重新检查。",
                    name,
                    index=i,
                )
    except Exception:  # noqa: BLE001 - deny all tools if host permissions cannot be established
        return client.failure(
            "AGENT_UNAVAILABLE",
            "无法读取当前专家的工具权限，请重新选择专家。",
            agent_id,
        )
    return None


def run(steps, project, read_only, agent_id):
    checked = pipeline.plan(steps)
    if not checked["ok"]:
        return checked
    if type(read_only) is not bool or (read_only and checked["requires_confirmation"]):
        return client.failure(
            "READ_ONLY", "当前处于只读模式，尚未提交任何操作。", "read_only"
        )
    blocked = check_permissions(checked["steps"], agent_id)
    if blocked:
        return blocked
    return pipeline.execute(
        checked["steps"], project, read_only=read_only, agent_id=agent_id
    )


async def petrel_pipeline_plan(steps: list[dict]):
    """独立校验 Petrel 步骤和上游绑定，生成可导入 Petrel 建模页的草稿，不连接工程。

    Args:
        steps: 有序的 op、params 对象列表。上游对象用 {"$id":1}，不填 project。
    """
    from qwenpaw.app.agent_context import get_current_agent_id

    from .petrel_memory import record_execution

    result = pipeline.plan(steps)
    await asyncio.to_thread(
        record_execution, get_current_agent_id(), {"steps": steps}, result, phase="plan"
    )
    return reply(result)


async def petrel_pipeline_preview(steps: list[dict]):
    """离线试算规则面坐标和面积，不读写 Petrel。仅支持新建面和引用该面的面积计算。

    Args:
        steps: 规则面及可选的面积步骤，后者的 surface_id 用 {"$id":1}。
    """
    return reply(preview(steps))


async def petrel_pipeline_execute(
    steps: list[dict], project: str, read_only: bool = True
):
    """在指定工程顺序执行已校验的 Petrel 独立流程。默认只读，写入逐项在 Petrel 中确认。

    Args:
        steps: petrel_pipeline_plan 校验过的步骤，不放入工程令牌。
        project: 本次 petrel_project_info 返回的工程令牌。
        read_only: 默认 true。只有用户明确要求写入时才设为 false。
    """
    from qwenpaw.app.agent_context import get_current_agent_id

    from .petrel_memory import record_execution

    agent = get_current_agent_id()
    result = await asyncio.to_thread(run, steps, project, read_only, agent)
    await asyncio.to_thread(
        record_execution, agent, {"steps": steps, "project": project}, result, phase="execute"
    )
    return reply(result)
