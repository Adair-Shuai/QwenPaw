"""Generate real AgentScope/FlowForge signatures from the parameter definitions."""

import asyncio
import inspect
import json

from agentscope.message import TextBlock, ToolResultState
from agentscope.tool import ToolChunk

from . import client
from .forms import operation_form, step_form
from .operations import OPERATIONS, prepare


def reply(body):
    return ToolChunk(
        is_last=True,
        state=(
            ToolResultState.SUCCESS if body.get("ok") is True else ToolResultState.ERROR
        ),
        content=[
            TextBlock(
                type="text", text=json.dumps(body, ensure_ascii=False, allow_nan=False)
            )
        ],
    )


def make_tool(op):
    spec = OPERATIONS[op]
    fields = spec.fields()
    signature = inspect.Signature(
        [
            inspect.Parameter(
                k,
                inspect.Parameter.POSITIONAL_OR_KEYWORD,
                annotation=f.annotation(),
                default=f.default,
            )
            for k, f in fields.items()
        ]
    )

    async def tool(*args, **kwargs):
        try:
            params = dict(signature.bind_partial(*args, **kwargs).arguments)
        except TypeError as exc:
            return reply(client.failure("INVALID_ARGUMENT", str(exc), op))
        form = prepare(op, params)
        if not form["valid"]:
            if form.get("diagnostic"):
                return reply({"ok": False, "error": form["diagnostic"]})
            return reply(
                client.failure(
                    "INVALID_ARGUMENT",
                    "请补齐并复核目标操作参数",
                    op,
                    missing=form["missing"],
                    errors=form["errors"],
                )
            )
        values = form["values"]
        project = values.pop("project")
        if values.get("object_id") == "":
            values.pop("object_id")
        if op.startswith("geology."):
            from qwenpaw.app.agent_context import get_current_agent_id

            from . import geology

            body = await asyncio.to_thread(
                geology.request, op, values, project, get_current_agent_id()
            )
        else:
            body = await asyncio.to_thread(client.request, op, values, project)
        if op == "steps.describe" and body.get("ok"):
            tree = step_form(body["result"])
            if tree:
                body["ui_tree"] = tree
        return reply(body)

    tool.__name__ = "petrel_" + op.replace(".", "_")
    tool.__qualname__ = tool.__name__
    tool.__signature__ = signature
    tool.__annotations__ = {k: f.annotation() for k, f in fields.items()}
    tool.__doc__ = (
        spec.description
        + (" 须在 Petrel 确认。" if spec.mutation else "")
        + "\n\nArgs:\n"
        + "\n".join(f"    {k}: {f.help}" for k, f in fields.items())
    )
    return tool


async def petrel_prepare(operation: str = "", parameters: dict | None = None):
    """列出 Petrel 可调用操作，或检查部分填好的参数表，返回缺项、错误和默认值。离线可用，不执行。

    Args:
        operation: 操作键，如 surfaces.plane。空字符串列出操作目录。
        parameters: 已知输入，可留空等待用户补充。写操作需要目标工程令牌。
    """
    if not operation:
        return reply(
            {
                "ok": True,
                "result": [
                    {
                        "op": op,
                        "tool": "petrel_" + op.replace(".", "_"),
                        "description": spec.description,
                        "requires_confirmation": spec.mutation,
                    }
                    for op, spec in OPERATIONS.items()
                ],
            }
        )
    if operation not in OPERATIONS:
        return reply(
            client.failure(
                "UNKNOWN_OPERATION", "先用 petrel_prepare 查看操作目录", operation
            )
        )
    form = prepare(operation, {} if parameters is None else parameters)
    body = {"ok": True, "result": form}
    tree = operation_form(form)
    if tree:
        body["ui_tree"] = tree
    return reply(body)


async def petrel_api_search(
    query: str = "", assembly: str = "", offset: int = 0, limit: int = 25
):
    """搜索本机 Ocean 公开类型、方法、属性、字段和事件。返回声明信息，不执行任何成员。

    Args:
        query: 英文关键词，空格组合类名、成员名或参数类型，留空列出程序集统计。
        assembly: 程序集精确名称（可含 .dll），留空查全部。
        offset: 首条为 0。
        limit: 每页 1 至 100 条。
    """
    from .catalog import search

    return reply(await asyncio.to_thread(search, query, assembly, offset, limit))


async def petrel_knowledge_search(query: str, limit: int = 8, kind: str = ""):
    """检索本机 Petrel 与 ECLIPSE 帮助标题、Ocean API 声明、建模与数模核对提示，不运行接口。

    Args:
        query: 中英文关键词，可组合如“断层 fault modeling”或“PillarGridRoot”。
        limit: 返回结果数，1 至 30。
        kind: 限定本机资料来源，可选上次返回的 counts 中的名称，如 Ocean API、ECLIPSE、SCAL。留空时检索全部。
    """
    from .knowledge import search

    return reply(await asyncio.to_thread(search, query, limit, kind=kind))


async def petrel_experience(operation: str = ""):
    """读取当前专家的 Petrel 复查建议，仅返回受控的案例类别。不能用作执行凭据。

    Args:
        operation: 操作键，如 geology.properties，空字符串取最近的待复核建议。
    """
    from qwenpaw.app.agent_context import get_current_agent_id

    from .petrel_memory import planning_signals

    if operation and operation not in OPERATIONS:
        return reply(client.failure("UNKNOWN_OPERATION", "请指定目录中的操作。", "operation"))
    signals = await asyncio.to_thread(
        planning_signals, get_current_agent_id(), operation or None, 8
    )
    return reply({"ok": True, "executed": False, "signals": signals})


async def petrel_edit_preview(steps: list[dict], start: int, end: int, prompt: str):
    """只预览指定区间的参数修改，保留原流程的其他字段及断点，不执行。

    Args:
        steps: 有序 op、params 对象，不含工程令牌。
        start: 起点，第一步为 1。
        end: 终点，含本步。
        prompt: 脱敏的修改要求，不传井名、路径、坐标或工程对象。
    """
    from qwenpaw.app.agent_context import get_current_agent_id

    from . import petrel_memory, scoped_edit

    agent = get_current_agent_id()
    body = {"steps": steps, "start": start, "end": end, "prompt": prompt}
    result = await scoped_edit.propose(agent, body)
    await asyncio.to_thread(petrel_memory.record_execution, agent, body, result, phase="edit")
    return reply(result)


async def petrel_experiment(config: dict, run: bool = False, only: str = ""):
    """预览本地组合试验。仅经用户明确同意后运行独立批次，不连接工程。

    Args:
        config: 包含 dataset、checkpoint、start、end、items、params、conditions 和 workers 的试验定义。
        run: 默认只核对参数与来源，用户明确要求本机试算才填 true。
        only: 指定一个方案 ID 单独运行，空字符串选择全部。
    """
    from qwenpaw.app.agent_context import get_current_agent_id

    from . import composition, petrel_memory

    if type(run) is not bool or not isinstance(only, str):
        return reply(client.failure("INVALID_ARGUMENT", "请核对运行范围。", "run"))
    agent = get_current_agent_id()
    body = {"config": config, "mode": "run" if run else "preview"}
    if only:
        body["only"] = only
    result = await asyncio.to_thread(composition.compose, agent, body)
    if run:
        await asyncio.to_thread(
            petrel_memory.record_execution, agent, body, result, phase="compose"
        )
    return reply(result)


async def petrel_model_draft(dataset: str, prompt: str):
    """使用独立 Petrel 建模助手和当前专家模型生成并校验九阶段地质建模草稿，绝不执行。

    Args:
        dataset: 用户在本机地质建模页登记的 geo- 数据集编号，不可填写任意路径。
        prompt: 脱敏的编排需求，勿填路径、工程标识、井名、坐标或原始资料。
    """
    from qwenpaw.app.agent_context import get_current_agent_id

    from .modeling_agent import plan

    return reply(
        await plan(
            get_current_agent_id(), {"mode": "ai", "dataset": dataset, "prompt": prompt}
        )
    )


BRIDGE_TOOLS = {op: make_tool(op) for op in OPERATIONS}
globals().update({func.__name__: func for func in BRIDGE_TOOLS.values()})
