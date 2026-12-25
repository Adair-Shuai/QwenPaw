"""One set of typed parameters for chat, partial forms and FlowForge nodes."""

import inspect
import json
from dataclasses import dataclass
from datetime import date
from typing import Annotated

from pydantic import Field

from . import geology_specs

EMPTY = inspect.Parameter.empty


@dataclass(frozen=True)
class Param:
    kind: type
    help: str
    default: object = EMPTY
    low: float | None = None
    high: float | None = None

    def annotation(self):
        if self.low is None and self.high is None:
            return self.kind
        return Annotated[self.kind, Field(ge=self.low, le=self.high)]

    def error(self, v):
        if self.kind is float:
            if (
                type(v) not in (int, float)
                or not -1.7976931348623157e308 <= v <= 1.7976931348623157e308
            ):
                return "必须是有限数字"
        elif type(v) is not self.kind:
            return f"类型需要 {self.kind.__name__}"
        if self.kind is str:
            if not v and self.default == "":
                return None
            if not v.strip() or v != v.strip() or any(ord(c) < 32 for c in v):
                return "请填写无首尾空格和控制字符的非空文本"
        if self.low is not None and v < self.low:
            return f"不能小于 {self.low}"
        if self.high is not None and v > self.high:
            return f"不能大于 {self.high}"
        return None


@dataclass(frozen=True)
class Operation:
    description: str
    params: dict[str, Param]
    mutation: bool = False

    def fields(self):
        project = Param(
            str,
            "petrel_project_info 返回的当前会话工程令牌，切换工程后必须重取。",
            EMPTY if self.mutation else "",
        )
        fields = {**self.params, "project": project}
        if "full_stats" in fields:
            # Keep the old positional project argument of petrel_cases_series.
            fields["full_stats"] = fields.pop("full_stats")
        if "case_id" in fields and "category" in fields and "metric" not in fields:
            # Likewise append the new optional filter after the former
            # petrel_cases_results(case_id, limit, offset, project).
            fields["category"] = fields.pop("category")
        return dict(
            sorted(
                fields.items(),
                key=lambda pair: pair[1].default is not EMPTY,
            )
        )


PAGE = {
    "limit": Param(int, "本页条数", 50, 1, 200),
    "offset": Param(int, "从第几条开始，首条为 0", 0, 0, 1000000),
}
CASE = {"case_id": Param(str, "petrel_cases_list 返回的方案 id")}
WORKFLOW = {"workflow_id": Param(str, "petrel_workflows_list 返回的工作流 id")}
PROP = {"property_id": Param(str, "petrel_grids_describe 返回的连续属性 id")}
NAME = Param(str, "新对象名，不覆盖已有对象，不含路径")
STEP = {"step": Param(str, "petrel_steps_list 中的精确步骤名")}
PACKAGE = {
    **STEP,
    "parameters": Param(
        dict, '按步骤描述填写所有输入。对象用 {"id":"…"}，枚举使用名称。'
    ),
}
COMMAND = {
    "command_id": Param(str, "petrel_commands_list 返回的完整命令 ID"),
    "object_id": Param(str, "可选的当前工程对象 ID，留空使用当前上下文", ""),
}

# Reproduced twice with an empty Petrel 2022.2 test project. Merely calling
# CanExecute marks it dirty, including during the pre-confirmation preview.
_UNSAFE_CHECK = "Slb.Petrel.ResEng.Commands.SplittingAndGroupingSubjectSettingsDialog"


def command_refusal(op, params):
    """Reject the affected exact ID before an older bridge can inspect it."""
    if op not in ("commands.check", "commands.invoke") or not isinstance(params, dict):
        return None
    name = params.get("command_id")
    if not isinstance(name, str) or name.strip().casefold() != _UNSAFE_CHECK.casefold():
        return None
    message = (
        "该命令在 Petrel 2022.2 的空白工程中仅检查可用性就触发了未保存标记。"
        "已在发送前拦截检查和执行。请从命令目录核实其他目标，"
        "或在独立测试工程中使用原生界面。"
    )
    return {
        "code": "COMMAND_UNSAFE_PROBE",
        "message": message,
        "target": name,
        "errors": {"command_id": message},
        "submitted": False,
        "retryable": False,
    }


OPERATIONS = {
    "bridge.info": Operation("检查本机 Petrel 插件连接、版本和进程号。", {}),
    "project.info": Operation("读取 Petrel 当前工程、坐标系、可写状态和工程令牌。", {}),
    **{
        key + ".list": Operation(f"分页列出 Petrel {label}及标识。", PAGE)
        for key, label in {
            "wells": "井筒",
            "grids": "角点网格",
            "surfaces": "构造面",
            "cases": "模拟方案",
            "workflows": "已保存的工作流",
            "commands": "已注册的界面命令",
            "seismic": "地震体",
            "polylines": "折线集",
            "steps": "原生步骤（可用性需逐个查询）",
        }.items()
    },
    "commands.check": Operation(
        "核对当前上下文和简单命令支持。可用性检查可能触发未保存标记，"
        "请先查目录并在独立工程中检查。不会调用命令。",
        COMMAND,
    ),
    "commands.invoke": Operation(
        "触发已核实的简单命令。可能修改工程或文件，或打开交互式窗口。", COMMAND, True
    ),
    "wells.logs": Operation(
        "读取指定井的连续测井曲线目录。",
        {"well_id": Param(str, "petrel_wells_list 返回的井筒 id"), **PAGE},
    ),
    "grids.describe": Operation(
        "读取网格维度、属性和层位标识。",
        {"grid_id": Param(str, "petrel_grids_list 返回的网格 id"), **PAGE},
    ),
    "properties.stats": Operation(
        "统计连续属性的有限样本，先核对采样范围和单位。",
        {**PROP, "max_cells": Param(int, "最大检查格点数", 10000, 1, 1000000)},
    ),
    "properties.derive": Operation(
        "以原属性 × scale + offset 派生新属性，保留缺失值并复查。",
        {
            **PROP,
            "name": NAME,
            "scale": Param(float, "线性缩放系数"),
            "offset": Param(float, "加性偏移量，原属性单位"),
        },
        True,
    ),
    "surfaces.area": Operation(
        "对指定面调用 Ocean 面积计算步骤。",
        {
            "surface_id": Param(str, "已查询或新建的面 id"),
            "in_3d": Param(bool, "true 计算三维表面积，false 计算投影面积", True),
        },
    ),
    "surfaces.plane": Operation(
        "新建规则构造面，Z 为标高。须先核实工程坐标系与 Ocean 原生单位。",
        {
            "name": NAME,
            "nx": Param(int, "I 方向节点数", EMPTY, 2, 500),
            "ny": Param(int, "J 方向节点数", EMPTY, 2, 500),
            "x0": Param(float, "起点 X"),
            "y0": Param(float, "起点 Y"),
            "z0": Param(float, "起点标高 Z"),
            "dx": Param(float, "I 方向正间距"),
            "dy": Param(float, "J 方向正间距"),
            "dz_di": Param(float, "I 每格标高增量", 0.0),
            "dz_dj": Param(float, "J 每格标高增量", 0.0),
        },
        True,
    ),
    "workflows.describe": Operation(
        "检查原生工作流和公开的引用变量，普通值变量需另核实。", WORKFLOW
    ),
    "workflows.run": Operation(
        "运行已保存的 Petrel 工作流，可能修改数据、执行程序或写文件。",
        {
            **WORKFLOW,
            "bindings": Param(
                dict,
                "变量名映射到数字、字符串、{id} 或 {date: yyyy-MM-dd}。无参数传 {}。",
            ),
        },
        True,
    ),
    "steps.describe": Operation(
        "读取单个原生步骤的输入、输出、枚举选项和可绑定性。", STEP
    ),
    "steps.validate": Operation(
        "在当前工程创建临时参数包，绑定并校验原生步骤，不执行。", PACKAGE
    ),
    "steps.run": Operation(
        "执行已核实参数的原生建模步骤，可能原地修改对象。运行后检查输出。",
        PACKAGE,
        True,
    ),
    "cases.status": Operation("核对模拟器及方案可导出、可运行、运行中状态。", CASE),
    "cases.export": Operation("按方案现有路径导出，可能覆盖已有模拟文件。", CASE, True),
    "cases.run": Operation(
        "提交模拟方案。另行检查运行状态和结果，不能将提交视作成功完成。", CASE, True
    ),
    "cases.results": Operation(
        "查询已载入的汇总结果目录。新版桥可按精确井名查询单井。",
        {
            **CASE,
            **PAGE,
            "category": Param(
                str, "留空读取默认目录。桥 1.5 及以上可用 WELL:精确井名。", ""
            ),
        },
    ),
    "cases.series": Operation(
        "分页读取唯一匹配的曲线，或用 full_stats=true 汇总全曲线。原始值单位须另行核实。",
        {
            **CASE,
            "metric": Param(str, "指标精确名称"),
            "category": Param(str, "分类精确名称，例如井名"),
            **PAGE,
            "full_stats": Param(
                bool,
                "默认 false 返回一页原始值。true 只返回全曲线统计，最多 60000 点。"
                "此时省略 limit 和 offset 或保留 50 和 0，按有效样本求算术平均，"
                "首末缺测时不以其他样本代替，差值为末值减首值。",
                False,
            ),
        },
    ),
}


OPERATIONS.update(geology_specs.specs(Operation, Param))


def prepare(op: str, params: dict) -> dict:
    """No IPC, no file access. A partial form is never an execution ticket."""
    if not isinstance(op, str) or op not in OPERATIONS or not isinstance(params, dict):
        return {
            "valid": False,
            "errors": {"operation": "请选择已注册操作并传入参数对象"},
            "missing": [],
        }
    spec = OPERATIONS[op]
    fields = spec.fields()
    missing = [k for k, f in fields.items() if f.default is EMPTY and k not in params]
    errors = {}
    values = {k: f.default for k, f in fields.items() if f.default is not EMPTY}
    for key, value in params.items():
        if key not in fields:
            errors[key] = "该操作没有此参数"
            continue
        err = fields[key].error(value)
        if err:
            errors[key] = err
        elif isinstance(value, str) and len(value) > 1024:
            errors[key] = "文本不能超过 1024 字符"
        elif key in ("dx", "dy") and value <= 0:
            errors[key] = "间距必须大于零"
        elif key == "name" and (
            len(value) > 128 or value in (".", "..") or "/" in value or "\\" in value
        ):
            errors[key] = "请提供不含路径的对象名，最长 128 字符"
        else:
            values[key] = value
    blocked = command_refusal(op, values)
    if blocked:
        errors.update(blocked["errors"])
    if op.startswith("geology."):
        errors.update(geology_specs.validate(op, values))
    if op == "cases.results" and values["category"]:
        prefix, _, well = values["category"].partition(":")
        if prefix != "WELL" or not well or well != well.strip():
            errors["category"] = "请留空，或使用 WELL: 后接准确的井名。"
    if op == "cases.series" and values["full_stats"]:
        for key, field in PAGE.items():
            if values[key] != field.default:
                errors[key] = (
                    f"全曲线统计时请将 {key} 恢复为 {field.default} 或省略。"
                    "如需指定分页，请关闭 full_stats。"
                )
    if "bindings" in values:
        b = values["bindings"]
        if len(b) > 64 or not all(isinstance(k, str) and k.strip() for k in b):
            errors["bindings"] = "最多 64 个非空变量名"
        elif len({k.casefold() for k in b}) != len(b):
            errors["bindings"] = "变量名重复"
        else:
            for k, v in b.items():
                if isinstance(v, dict):
                    if (
                        set(v) == {"id"}
                        and isinstance(v["id"], str)
                        and v["id"].strip()
                    ):
                        continue
                    if set(v) == {"date"} and isinstance(v["date"], str):
                        try:
                            if date.fromisoformat(v["date"]).isoformat() == v["date"]:
                                continue
                        except ValueError:
                            pass
                if type(v) not in (str, int, float):
                    errors["bindings"] = f"不支持的工作流变量类型 {k}"
    try:
        json.dumps(values, allow_nan=False)
    except (ValueError, TypeError, RecursionError):
        errors["parameters"] = "请使用有限的 JSON 数值和对象"
        values = {}
    return {
        "operation": op,
        "tool": "petrel_" + op.replace(".", "_"),
        "description": spec.description,
        "requires_confirmation": spec.mutation,
        "valid": not missing and not errors,
        **({"diagnostic": blocked} if blocked else {}),
        "executed": False,
        "missing": missing,
        "errors": errors,
        "values": values,
        "fields": {
            k: {
                "type": f.kind.__name__,
                "description": f.help,
                "required": f.default is EMPTY,
                "minimum": f.low,
                "maximum": f.high,
            }
            for k, f in fields.items()
        },
    }
