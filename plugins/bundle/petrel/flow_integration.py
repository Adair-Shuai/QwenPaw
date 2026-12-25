"""FlowForge templates and typed edges for Petrel's JSON text responses."""

import asyncio
import json
import logging
import math
from pathlib import Path
from typing import Literal
from uuid import uuid4

from agentscope.message import TextBlock, ToolResultState
from agentscope.tool import ToolChunk

from .operations import OPERATIONS, prepare

_TEMPLATES = ("inventory", "plane", "derive", "workflow")
_TEMPLATE_DIR = Path(__file__).parent / "flows"
_LOGGER = logging.getLogger(__name__)

_REVIEW_OPS = {
    "surfaces.area",
    "surfaces.plane",
    "properties.derive",
    "properties.stats",
    "cases.status",
    "cases.run",
    "cases.export",
}


def _metrics(result):
    """Allow only specific numeric results and state flags across the model edge."""
    keys = (
        "area",
        "in_3d",
        "nx",
        "ny",
        "sample_count",
        "verified",
        "running",
        "can_run",
        "can_export",
        "simulator_available",
        "results_loaded",
    )
    stats = (
        "total_cells",
        "visited_cells",
        "missing",
        "valid",
        "partial",
        "min",
        "max",
        "mean",
    )

    def select(values, keep):
        if not isinstance(values, dict):
            return {}
        return {
            k: values[k]
            for k in keep
            if k in values
            and (
                type(values[k]) in (int, bool)
                or (type(values[k]) is float and math.isfinite(values[k]))
            )
        }

    selected = select(result, keys)
    sample = select(result.get("stats"), stats)
    if sample:
        selected["stats"] = sample
    return selected


def _add_review(doc, op):
    previous = doc["outputs"][-1]
    positions = doc["metadata"]["positions"]
    x = max(p["x"] for p in positions.values())
    doc["nodes"]["metrics"] = {
        "class_type": "Tool.petrel_flow_value",
        "label": "提取数值与状态",
        "inputs": {"field": "metrics", "response": [previous, 0]},
    }
    doc["nodes"]["review"] = {
        "class_type": "LLMNode",
        "label": "AI 复核结果",
        "inputs": {
            "prompt": ["metrics", 0],
            "system": (
                f"用中文复核 Petrel 的 {op} 结果。只解读给定的数值和状态。"
                "说明样本覆盖、异常和还需在工程中检查的事项。"
                "没有单位时不要推断单位。提交模拟不代表完成。不要发起任何操作。"
            ),
        },
    }
    for index, (src, dst, port) in enumerate(
        ((previous, "metrics", "response"), ("metrics", "review", "prompt")), 1
    ):
        positions[dst] = {"x": x + 310 * index, "y": 150}
        doc["edges"].append(
            {
                "id": f"e-{src}-{dst}",
                "kind": "data",
                "source": src,
                "target": dst,
                "source_slot": 0,
                "source_handle": "result",
                "target_handle": port,
            }
        )
    doc["outputs"].append("review")
    doc["description"] += " 最后一步的数值和状态交由当前专家配置的模型复核。"


def _reply(value, *, error=False):
    text = (
        value
        if isinstance(value, str)
        else json.dumps(
            value,
            ensure_ascii=False,
            allow_nan=False,
        )
    )
    return ToolChunk(
        is_last=True,
        state=ToolResultState.ERROR if error else ToolResultState.SUCCESS,
        content=[TextBlock(type="text", text=text)],
    )


def _failure(code, target, message, **details):
    return _reply(
        {
            "ok": False,
            "error": {
                "code": code,
                "target": target,
                "message": message,
                **details,
            },
        },
        error=True,
    )


def _flow_service(api):
    # Older PluginApi has no public cross-plugin service resolver. Use only
    # the already loaded instance. Never import/start a second FlowForge or
    # write directly to its database when this optional integration is absent.
    lookup = getattr(getattr(api, "_loader", None), "get_loaded_plugin", None)
    record = lookup("flowforge") if callable(lookup) else None
    if not getattr(record, "enabled", False):
        return None
    definition = getattr(record, "instance", None)
    runtime = getattr(definition, "runtime_definition", definition)
    service = getattr(runtime, "service", None)
    if getattr(service, "closed", True) or service.node_catalog is None:
        return None
    return service


def build_flow_tools(api):
    """Bind to this plugin activation without holding a stale FlowForge."""

    async def petrel_flow_value(
        response: str,
        field: Literal["project", "result.id", "metrics"],
    ) -> ToolChunk:
        """从成功回执中提取工程令牌、对象 ID 或供复核的数值与状态。

        Args:
            response: 直接连接上一步 Petrel 工具的 result 输出。
            field: project 为工程令牌，result.id 为唯一对象标识，metrics 只取指定数值与布尔状态。
        """
        try:
            data = json.loads(response)
        except (TypeError, ValueError, RecursionError):
            data = None
        value = None
        if isinstance(data, dict) and data.get("ok") is True:
            if field == "project":
                value = data.get("project")
            elif field == "result.id" and isinstance(data.get("result"), dict):
                value = data["result"].get("id")
            elif field == "metrics" and isinstance(data.get("result"), dict):
                metrics = _metrics(data["result"])
                if metrics:
                    return _reply(metrics)
                return _failure(
                    "PETREL_FLOW_VALUE_INVALID", field, "回执没有可供复核的数值或状态。"
                )
        if (
            not isinstance(value, str)
            or not value.strip()
            or "${" in value
            or len(value) > 4096
        ):
            return _failure(
                "PETREL_FLOW_VALUE_INVALID",
                field,
                "上游回执未提供有效标识。请核对原节点、当前工程和所选对象。",
            )
        # A STRING input connected to Tool.* needs raw text, not a second
        # layer of JSON quoting.
        return _reply(value)

    async def petrel_flow_draft(
        template: Literal["inventory", "plane", "derive", "workflow"],
        save: bool = False,
    ) -> ToolChunk:
        """生成可导入 FlowForge 的 Petrel 流程。保存仅新建草稿，不执行。

        Args:
            template: inventory 盘点，plane 构造面，derive 属性派生，workflow 原生工作流。
            save: 默认返回画布 JSON。仅在用户要求保存时设为 true。
        """
        if template not in _TEMPLATES or type(save) is not bool:
            return _failure(
                "PETREL_FLOW_INPUT_INVALID",
                "template",
                "请选择有效模板和布尔类型的 save 参数。",
                choices=list(_TEMPLATES),
            )
        try:
            path = _TEMPLATE_DIR / f"{template}.json"
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return _failure(
                "PETREL_FLOW_TEMPLATE_INVALID",
                template,
                "模板文件缺失或格式错误。请检查 Petrel 插件安装包。",
            )
        return await finish(doc, template, save)

    async def petrel_flow_compose(
        steps: list[dict],
        name: str,
        save: bool = False,
        review: bool = False,
    ) -> ToolChunk:
        """将有序 Petrel 操作组合成可编辑的 FlowForge 草稿，不执行。

        Args:
            steps: 依次提供 {"op":"surfaces.plane","params":{...}}。写操作须明确 project，
                可填 "$project" 表示运行时输入。对象参数可用 {"$id":1} 取第一步回执的唯一 ID。
                parameters 和 bindings 中也可写 {"Surface":{"$id":1}}，自动绑定对象。
            name: 草稿名称。
            save: 默认返回 JSON。用户要求保存时创建新草稿。
            review: 仅用户明确要求模型复核时开启。执行时将末步的面、属性或模拟状态数值发给配置的模型。
        """
        for field, value in (("save", save), ("review", review)):
            if type(value) is not bool:
                return _failure(
                    "PETREL_FLOW_INPUT_INVALID", field, f"{field} 必须是布尔值。"
                )
        try:
            doc = _compose(steps, name)
            if review:
                op = steps[-1]["op"]
                if op not in _REVIEW_OPS:
                    raise _FormError(
                        "review",
                        "最后一步没有适配数值复核。",
                        choices=sorted(_REVIEW_OPS),
                    )
                _add_review(doc, op)
        except _FormError as error:
            return _failure(
                "PETREL_FLOW_INPUT_INVALID",
                error.target,
                str(error),
                **error.details,
            )
        return await finish(doc, "custom", save)

    async def finish(doc, template, save):
        if not save:
            return _reply(doc)
        flow_id = f"petrel-{template}-{uuid4().hex}"
        try:
            service = _flow_service(api)
            if service is None:
                return _failure(
                    "PETREL_FLOWFORGE_UNAVAILABLE",
                    "flowforge",
                    "请启用 FlowForge 并等待工具目录就绪，或设 save=false 手动导入。",
                )
            agent, executor = await service.authoring_executor()
            check = service.validate_flow(doc, executor=executor)
            if not check["ok"]:
                return _failure(
                    "PETREL_FLOW_VALIDATION_FAILED",
                    template,
                    "请在当前专家的工具中启用缺失节点后重新创建草稿。",
                    agent_id=agent,
                    validation=check,
                )
            if _flow_service(api) is not service:
                return _failure(
                    "PETREL_FLOWFORGE_CHANGED",
                    "flowforge",
                    "工作流服务已变更。请刷新目录后重新创建草稿。",
                )
            await asyncio.to_thread(
                service.save_flow,
                flow_id,
                doc,
                expected_revision=0,
            )
            stored = await asyncio.to_thread(service.get_flow, flow_id)
            if not stored or stored.get("revision") != 1:
                raise RuntimeError("Draft could not be verified")
        except Exception:
            _LOGGER.exception("Unable to verify FlowForge draft %s", flow_id)
            return _failure(
                "PETREL_FLOW_SAVE_UNVERIFIED",
                flow_id,
                "未确认草稿已保存。请先用 flowforge_get_workflow 按此 ID 查询，避免重复创建。",
            )
        return _reply(
            {
                "ok": True,
                "flow_id": flow_id,
                "agent_id": agent,
                "revision": stored["revision"],
                "name": stored["name"],
                "inputs": stored["inputs"],
                "executed": False,
            },
        )

    return [petrel_flow_value, petrel_flow_draft, petrel_flow_compose]


# Only these results denote a single known object. Never infer an ID from
# the first item in a list, the result name or an arbitrary matching key.
_ID_FIELDS = {
    "surfaces.plane": "surface_id",
    "surfaces.area": "surface_id",
    "properties.derive": "property_id",
    "properties.stats": "property_id",
    "grids.describe": "grid_id",
    "cases.status": "case_id",
    "cases.run": "case_id",
    "cases.export": "case_id",
    "workflows.describe": "workflow_id",
    "workflows.run": "workflow_id",
}


class _FormError(ValueError):
    def __init__(self, target, message, **details):
        super().__init__(message)
        self.target, self.details = target, details


def _object_source(raw, steps, index, field, nested=False):
    ref = raw["$id"]
    if set(raw) == {"$id"} and type(ref) is int and 1 <= ref < index:
        kind = _ID_FIELDS.get(steps[ref - 1]["op"])
        if kind and (kind != "workflow_id" if nested else kind == field):
            return f"step_{ref}"
    raise _FormError(f"step_{index}", "请引用上游同类型对象的唯一 ID。", field=field)


def _compose(steps, name):
    if not isinstance(name, str) or not name.strip() or len(name) > 120:
        raise _FormError("name", "请填写不超过 120 字符的工作流名称。")
    if not isinstance(steps, list) or not 1 <= len(steps) <= 40:
        raise _FormError("steps", "请提供 1 至 40 个有序操作。")
    nodes, edges, positions, outputs = {}, [], {}, []
    project = None

    def insert(key, tool, label, args):
        positions[key] = {"x": 50 + 310 * len(nodes), "y": 150}
        nodes[key] = {"class_type": "Tool." + tool, "label": label, "inputs": args}

    def link(source, target, field=None):
        # An edge without a target port is a pure execution dependency.
        edge = {
            "id": f"e-{source}-{target}",
            "kind": "data",
            "source": source,
            "source_slot": 0,
            "source_handle": "result",
            "target": target,
        }
        if field:
            edge["target_handle"] = field
            nodes[target]["inputs"][field] = [source, 0]
        edges.append(edge)

    for index, step in enumerate(steps, 1):
        key = f"step_{index}"
        if not isinstance(step, dict) or set(step) - {"op", "params"}:
            raise _FormError(key, "步骤仅支持 op 和 params。")
        op, params = step.get("op"), step.get("params", {})
        if (
            not isinstance(op, str)
            or op not in OPERATIONS
            or not isinstance(params, dict)
        ):
            raise _FormError(key, "请选择已注册的 Petrel 操作并填写参数对象。")
        params = dict(params)
        refs = []
        for arg, raw in params.items():
            if not isinstance(raw, dict):
                continue
            if arg in ("parameters", "bindings"):
                params[arg] = dict(raw)
                for slot, value in raw.items():
                    if isinstance(value, dict) and "$id" in value:
                        if not isinstance(slot, str) or not slot.strip():
                            raise _FormError(key, "请填写对象参数名。", field=arg)
                        source = _object_source(
                            value, steps, index, f"{arg}.{slot}", nested=True
                        )
                        refs.append((source, arg, slot))
                        params[arg][slot] = {"id": "upstream-id"}
            elif "$id" in raw:
                source = _object_source(raw, steps, index, arg)
                refs.append((source, arg, None))
                params[arg] = "upstream-id"
        form = prepare(op, params)
        if not form["valid"]:
            raise _FormError(
                key,
                "操作缺少必填参数或参数无效。",
                missing=form["missing"],
                errors=form["errors"],
            )
        if any(_contains_expression(v) for v in params.values()):
            raise _FormError(
                key, "参数中不可嵌入表达式或隐式连线。请用明确的 $id 引用。"
            )
        if params.get("project"):
            if project and project != params["project"]:
                raise _FormError(key, "单个工作流只能使用同一目标工程。")
            project = params["project"]
        sources = dict.fromkeys(source for source, _, _ in refs)
        for source in sources:
            pick = "id_" + source
            if pick not in nodes:
                insert(pick, "petrel_flow_value", "提取对象 ID", {"field": "result.id"})
                link(source, pick, "response")
        insert(key, form["tool"], f"{index} · {op}", params)
        linked = set()
        for source, field, slot in refs:
            pick = "id_" + source
            if slot is None:
                link(pick, key, field)
            else:
                # A port-level edge would replace the entire input object.
                params[field][slot] = {"id": [pick, 0]}
                if pick not in linked:
                    link(pick, key)
            linked.add(pick)
        if outputs and outputs[-1] not in sources:
            link(outputs[-1], key)
        outputs.append(key)
    inputs = []
    if project:
        # Session tokens expire when Petrel opens another project. Never store
        # one in a reusable draft; require the caller to bind it per run.
        inputs.append(
            {
                "name": "project",
                "type": "string",
                "required": True,
                "minLength": 1,
                "label": "本次目标工程令牌",
            }
        )
        for key in outputs:
            nodes[key]["inputs"]["project"] = "${inputs.project}"
    elif len(outputs) > 1 and any(
        step["op"]
        not in {"bridge.info", "commands.list", "steps.list", "steps.describe"}
        for step in steps
    ):
        # Pin unbound multi-read queries to one session, including the first
        # read. A project change between nodes must not mix two inventories.
        info = "step_1" if steps[0]["op"] == "project.info" else "lock_info"
        for key, position in positions.items():
            if key != info:
                position["x"] += 310 if info == "step_1" else 620
        if info == "lock_info":
            insert(info, "petrel_project_info", "读取当前工程", {})
            positions[info]["x"] = 50
        insert("lock_token", "petrel_flow_value", "锁定工程", {"field": "project"})
        positions["lock_token"]["x"] = 360
        link(info, "lock_token", "response")
        for key in outputs:
            if key != info:
                link("lock_token", key, "project")
    return {
        "id": "petrel-custom",
        "start_id": None,
        "name": name.strip(),
        "version": "1.0",
        "description": "按顺序调用 Petrel 工具，写入和求解需在 Petrel 中确认。",
        "nodes": nodes,
        "edges": edges,
        "inputs": inputs,
        "outputs": outputs,
        "metadata": {"positions": positions, "source": "petrel"},
    }


def _contains_expression(value):
    if isinstance(value, str):
        return "${" in value
    if isinstance(value, dict):
        return "$id" in value or any(_contains_expression(v) for v in value.values())
    if isinstance(value, list):
        if len(value) == 2 and isinstance(value[0], str) and type(value[1]) is int:
            return True
        return any(_contains_expression(v) for v in value)
    return False
