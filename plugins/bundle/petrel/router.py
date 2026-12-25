"""Local Petrel workbench. Planning and preview never dispatch bridge calls."""

import asyncio
import inspect
import ipaddress
import json
import re
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Request, Response

from . import catalog, client, pipeline, studio
from .operations import OPERATIONS


def local_only(request: Request):
    # The console's development server may also front a public tunnel.
    def loopback(name):
        if name == "localhost":
            return True
        try:
            return ipaddress.ip_address(name).is_loopback
        except ValueError:
            return False

    if not (
        request.client
        and loopback(request.client.host)
        and loopback(request.url.hostname)
    ):
        raise HTTPException(403, "仅可从本机控制台使用 Petrel")
    if any(
        request.headers.get(k)
        for k in ("forwarded", "x-forwarded-for", "cf-connecting-ip")
    ):
        raise HTTPException(403, "不接受转发的 Petrel 操作")
    origin = request.headers.get("origin")
    if origin and (
        not loopback(urlsplit(origin).hostname)
        or urlsplit(origin).scheme not in ("http", "https")
    ):
        raise HTTPException(403, "请在本机打开建模页面")
    if request.method == "POST" and request.headers.get("x-petrel-studio") != "1":
        raise HTTPException(403, "缺少本机建模请求标识")


async def _bind_instance(request: Request, response: Response):
    """Async yield keeps set/reset in the same context across worker dispatch."""
    response.headers["Cache-Control"] = "no-store"
    header = "X-Petrel-Pid"
    values = request.headers.getlist(header)
    if len(values) > 1 or (values and not client.valid_pid(values[0])):
        raise HTTPException(
            400,
            {
                "code": "INVALID_PETREL_PID",
                "message": "请只指定一个有效的 Petrel 进程号（1 至 4294967295，无前导零）。",
                "target": header,
            },
        )
    # Refreshing candidates must work even when a previous selection has
    # disappeared or a new startup pin supersedes it. No IPC on this route.
    listing = request.scope.get("endpoint") is client.instances
    selected = values[0] if values and not listing else ""
    pinned = client.pinned_pid()
    if selected and pinned and selected != pinned:
        raise HTTPException(
            409,
            {
                "code": "PETREL_PID_PINNED",
                "message": "实例已由 UGSCI_PETREL_PID 锁定，请刷新实例列表并核对目标。",
                "target": header,
            },
        )
    with client.bind_instance(selected or pinned):
        yield


def _agent(request):
    from qwenpaw.app.agent_context import get_current_agent_id

    agent = (
        getattr(request.state, "agent_id", None)
        or request.headers.get("X-Agent-Id")
        or get_current_agent_id()
    )
    if not re.fullmatch(r"[\w.-]{1,128}", agent) or agent in {".", ".."}:
        raise HTTPException(400, "无效的专家标识")
    return agent


def _field(obj, key):
    return obj.get(key) if isinstance(obj, dict) else getattr(obj, key, None)


async def _call_model(model, prompt, system=None):
    from agentscope.message import Msg, TextBlock

    names = {
        op: {k: f.kind.__name__ for k, f in spec.params.items()}
        for op, spec in OPERATIONS.items()
    }
    system = system or (
        '你是 Petrel 建模助手。只生成草稿，不执行操作。只输出 JSON {"steps":[{"op":"...","params":{}}]}。'
        "从操作表选 1 到 40 步。用户未指定的工程对象 ID、坐标、单位和名称必须留空，禁止编造。"
        '不要输出工程令牌或 project。surface_id、property_id 等可用 {"$id":1} 引用前序单个对象。'
        "投影面积用 in_3d=false。已有工作流用 workflows.run。操作表如下。\n"
        + json.dumps(names, ensure_ascii=False)
    )
    messages = [
        Msg(name=role, role=role, content=[TextBlock(type="text", text=text)])
        for role, text in (("system", system), ("user", prompt))
    ]
    response = model(messages)
    if inspect.isawaitable(response):
        response = await response
    if hasattr(response, "__aiter__"):
        end = None
        async for chunk in response:
            if _field(chunk, "is_last") is True:
                end = chunk
        response = end
    if (
        response is None
        or _field(response, "error")
        or _field(response, "is_last") is False
    ):
        raise ValueError("Incomplete draft")
    content = response if isinstance(response, str) else _field(response, "content")
    if isinstance(content, list):
        content = "".join(
            _field(b, "text") or "" for b in content if _field(b, "type") == "text"
        )
    if not isinstance(content, str) or len(content) > 60000:
        raise ValueError("Empty or oversized draft")
    return content.strip()


def parse_draft(text):
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.IGNORECASE)
    data = json.loads(text)
    steps = data.get("steps") if isinstance(data, dict) else None
    if not isinstance(steps, list) or not 1 <= len(steps) <= 40:
        raise ValueError("steps")
    for step in steps:
        if (
            not isinstance(step, dict)
            or set(step) - {"op", "params"}
            or step.get("op") not in OPERATIONS
        ):
            raise ValueError("unknown operation")
        args = step.setdefault("params", {})
        if not isinstance(args, dict) or set(args) - set(OPERATIONS[step["op"]].params):
            raise ValueError("unknown field")
    json.dumps(steps, allow_nan=False)
    return {
        "ok": True,
        "executed": False,
        "steps": steps,
        "validation": pipeline.plan(steps),
    }


def active_model(agent_id):
    from qwenpaw.config.config import load_agent_config
    from qwenpaw.providers.provider_manager import ProviderManager

    cfg = load_agent_config(agent_id)
    manager = ProviderManager.get_instance()
    active = cfg.active_model or manager.get_active_model()
    provider = (
        manager.get_provider(active.provider_id)
        if active and active.provider_id
        else None
    )
    if (
        not provider
        or not provider.enabled
        or not active.model
        or getattr(cfg, "enabled", True) is False
    ):
        raise ValueError()
    return provider.get_chat_model_instance(active.model), active.model


async def draft(prompt, agent_id):
    if not isinstance(prompt, str) or not 1 <= len(prompt.strip()) <= 3000:
        return client.failure(
            "PROMPT_REQUIRED", "请输入 1 至 3000 字的建模需求。", "prompt"
        )
    try:
        model, _ = active_model(agent_id)
    except Exception:  # noqa: BLE001 - do not expose provider configuration errors
        return client.failure(
            "MODEL_UNAVAILABLE", "请在当前专家中配置并启用模型，再重新生成。", agent_id
        )
    try:
        answer = await asyncio.wait_for(_call_model(model, prompt), timeout=90)
    except Exception as exc:  # noqa: BLE001 - sanitize provider-specific errors
        return client.failure(
            "MODEL_REQUEST_FAILED",
            f"模型调用失败（{type(exc).__name__}），请检查当前专家的服务状态。",
            agent_id,
        )
    try:
        return parse_draft(answer)
    except (TypeError, ValueError, RecursionError):
        return client.failure(
            "INVALID_MODEL_DRAFT",
            "模型返回了不支持的步骤或字段，原草稿已保留。请细化要求后重试。",
            agent_id,
        )


def build_router():
    router = APIRouter(dependencies=[Depends(local_only), Depends(_bind_instance)])
    router.add_api_route("/instances", client.instances, methods=["GET"])

    @router.get("/schema")
    def schema(request: Request):
        from . import petrel_agent

        return {**studio.definition(), "case_hints": petrel_agent.schema_hints(_agent(request))}

    @router.get("/connection")
    def connection(request: Request):
        blocked = studio.check_permissions(
            [{"op": "bridge.info"}, {"op": "project.info"}], _agent(request)
        )
        if blocked:
            return blocked
        info = client.request("bridge.info", {})
        if not info["ok"]:
            return info
        current = client.request("project.info", {}, info["project"])
        # The wire protocol treats an empty expected token as unbound. A
        # project can open between the two reads, so also check that case.
        if current["ok"] and current["project"] != info["project"]:
            return client.failure(
                "PROJECT_MISMATCH",
                "检测期间工程已切换，请重新核对当前工程。",
                "project",
            )
        return {**current, "bridge": info["result"]}

    @router.get("/catalog")
    def search(query: str = "", assembly: str = "", offset: int = 0, limit: int = 30):
        result = catalog.search(query, assembly, offset, limit)
        if result.get("ok"):
            result["result"].pop("public", None)
        return result

    @router.post("/draft")
    async def suggest(request: Request, body: dict):
        return await draft(body.get("prompt"), _agent(request))

    @router.post("/assistant")
    async def assistant(request: Request, body: dict):
        from . import petrel_agent

        return await petrel_agent.handle(_agent(request), body)

    @router.post("/edit")
    async def edit(request: Request, body: dict):
        from . import petrel_agent, scoped_edit

        agent = _agent(request)
        proposal = await scoped_edit.propose(agent, body)
        await asyncio.to_thread(
            petrel_agent.record_execution, agent, body, proposal, phase="edit"
        )
        return proposal

    @router.post("/compose")
    def compose(request: Request, body: dict):
        from . import composition, petrel_agent

        agent = _agent(request)
        reply = composition.compose(agent, body)
        if body.get("mode") == "run":
            petrel_agent.record_execution(agent, body, reply, phase="compose")
        return reply

    @router.post("/plan")
    def plan(request: Request, body: dict):
        from . import petrel_agent

        reply = pipeline.plan(body.get("steps"))
        petrel_agent.record_execution(_agent(request), body, reply, phase="plan")
        return reply

    @router.post("/preview")
    def preview(body: dict):
        return studio.preview(body.get("steps"))

    @router.post("/execute")
    def execute(request: Request, body: dict):
        from . import petrel_agent

        agent = _agent(request)
        response = studio.run(
            body.get("steps"),
            body.get("project", ""),
            body.get("read_only", True),
            agent,
        )
        petrel_agent.record_execution(agent, body, response, phase="execute")
        return response

    @router.post("/debug")
    def debug(request: Request, body: dict):
        from . import petrel_agent
        from .debugger import debug as advance

        agent = _agent(request)
        response = advance(body, agent)
        petrel_agent.record_execution(agent, body, response, phase="debug")
        return response

    @router.get("/datasets")
    def datasets(request: Request):
        from . import geology

        return geology.datasets(_agent(request))

    @router.get("/library")
    def workflows(request: Request):
        from . import library

        return library.request(_agent(request))

    @router.get("/experiments")
    def experiments(request: Request):
        from . import library

        return library.request(_agent(request), recipes=True)

    @router.post("/experiments")
    def save_experiment(request: Request, body: dict):
        from . import library

        return library.request(_agent(request), body, recipes=True)

    @router.post("/library")
    def store_workflow(request: Request, body: dict):
        from . import library

        return library.request(_agent(request), body)

    @router.post("/datasets")
    def register(request: Request, body: dict):
        from . import geology

        return geology.register(_agent(request), body.get("path"), body.get("horizons"))

    @router.post("/model/plan")
    async def model_plan(request: Request, body: dict):
        from . import modeling_agent

        return await modeling_agent.plan(_agent(request), body)

    @router.get("/model/report")
    def model_report(request: Request, dataset: str, run_id: str):
        from . import geology

        return geology.report(_agent(request), dataset, run_id)

    @router.post("/model/resqml")
    def model_resqml(request: Request, body: dict):
        from fastapi.responses import StreamingResponse
        from starlette.background import BackgroundTask

        from . import geology

        result = geology.resqml_download(_agent(request), body)
        if not result["ok"]:
            return result
        profile = body["profile"]
        stream = result["file"]
        rid = result["run_id"]

        def chunks():
            with stream:
                yield from iter(lambda: stream.read(1024 * 1024), b"")

        return StreamingResponse(
            chunks(),
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="Petrel-{rid}-{profile}-RESQML.zip"',
                "Content-Length": str(result["size"]),
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
                "X-Petrel-Run": rid,
                "X-Petrel-Profile": profile,
                "X-Petrel-SHA256": result["sha256"],
            },
            background=BackgroundTask(stream.close),
        )

    @router.get("/model/history")
    def model_history(request: Request, dataset: str, before: str):
        from . import geology

        return geology.history(_agent(request), dataset, before)

    @router.get("/model/preview")
    def model_preview(request: Request, dataset: str, run_id: str):
        from . import geology

        return geology.preview(_agent(request), dataset, run_id)

    @router.post("/model/validation")
    def validation(request: Request, body: dict):
        from . import geology

        return geology.validate_wells(
            _agent(request), body.get("dataset"), body.get("run_id")
        )

    @router.post("/model/support")
    def model_support(request: Request, body: dict):
        from . import geology

        return geology.check_support(
            _agent(request),
            body.get("dataset"),
            body.get("run_id"),
            body.get("radius_m", 1500),
        )

    @router.post("/model/surveys")
    def audit_surveys(request: Request, body: dict):
        from . import geology

        return geology.survey_diagnostics(
            _agent(request), body.get("dataset"), body.get("run_id")
        )

    @router.post("/model/units")
    def model_units(request: Request, body: dict):
        from . import geology

        return geology.unit_sensitivity(
            _agent(request), body.get("dataset"), body.get("run_id")
        )

    @router.post("/model/units/trial")
    def unit_trial(request: Request, body: dict):
        from . import geology

        return geology.unit_sensitivity(
            _agent(request),
            body.get("dataset"),
            body.get("run_id"),
            selections=body.get("selections") or [],
        )

    @router.post("/model/units/inspect")
    def inspect_units(request: Request, body: dict):
        from . import geology

        return geology.inspect_unit_binding(
            _agent(request),
            body.get("dataset"),
            body.get("run_id"),
            body.get("well_units"),
        )

    @router.post("/model/compare")
    def model_compare(request: Request, body: dict):
        from . import geology

        return geology.compare_runs(
            _agent(request),
            body.get("dataset"),
            body.get("run_id"),
            body.get("reference_id"),
        )

    @router.get("/knowledge")
    def knowledge(query: str = "", limit: int = 12, kind: str = ""):
        from .knowledge import search

        return search(query, limit, local_excerpt=True, kind=kind)

    @router.post("/model/advice")
    async def advice(request: Request, body: dict):
        from .modeling_agent import advice

        return await advice(_agent(request), body)

    @router.post("/knowledge/index")
    def rebuild():
        from .knowledge import search

        return search("", refresh=True)

    return router
