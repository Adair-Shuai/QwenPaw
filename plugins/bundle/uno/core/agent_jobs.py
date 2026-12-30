# -*- coding: utf-8 -*-
"""Run a user-authorized text delivery through the durable mission queue."""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import urlsplit

from qwenpaw.utils.io_utils import run_sync_io

from ..bridge.mission import _target
from .mission_models import AgentBinding, Mission, MissionPlan, StepSpec
from .mission_research import invalid_scope, query_text, research_query
from .mission_tools import INVALID_TEXT
from .models import ScopeChanged
from .periods import _TIME
from .review_models import ReviewError, digest
from .synthesis import outbound_text


def _endpoint(url: str):
    """Validate the configured origin without making a DNS or HTTP request."""
    if not url or re.search(r"[\s\\?#\x00-\x1f\x7f]", url):
        raise ValueError()
    parts = urlsplit(url)
    if (
        parts.scheme != "https"
        or not parts.hostname
        or parts.username is not None
    ):
        raise ValueError()
    if "%" in parts.netloc or parts.netloc.endswith(":") or parts.port == 0:
        raise ValueError()
    host = parts.hostname.encode("idna").decode("ascii").lower()
    host = host.removesuffix(".")
    try:
        address = ipaddress.ip_address(host)
    except ValueError:
        labels = host.split(".")
        if (
            len(labels) < 2
            or labels[-1]
            in {
                "localhost",
                "local",
                "localdomain",
                "lan",
                "home",
                "internal",
                "arpa",
            }
            or re.fullmatch(r"0x[0-9a-f]+|[0-9]+", labels[-1])
            or not all(
                re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label)
                for label in labels
            )
        ):
            raise ValueError() from None
    else:
        if (
            not address.is_global
            or address.is_multicast
            or address.is_reserved
        ):
            raise ValueError()
        host = str(address)
    return host, parts.port or 443, parts.path


def _configured(expected_model: str):
    from qwenpaw.providers.provider_manager import ProviderManager

    try:
        manager = ProviderManager.get_instance()
        slot = manager.active_model
        key = slot.provider_id, slot.model
        if not all(isinstance(part, str) and part.strip() for part in key):
            raise ValueError()
        provider = manager.get_provider(key[0])
        if provider is None or provider.is_local is not False:
            raise ValueError()
        if provider.enabled is not True:
            raise ReviewError(503, "UNO_MISSION_MODEL_DISABLED")
        binding = digest([*key, _endpoint(provider.base_url)])
    except ReviewError:
        raise
    except Exception as exc:
        raise ReviewError(503, "UNO_MISSION_MODEL_UNAVAILABLE") from exc
    if expected_model and binding != expected_model:
        raise ReviewError(409, "UNO_MISSION_AUTO_MODEL_CHANGED")
    return binding, key


async def external_model(expected_model: str = "") -> str:
    """Return a non-secret binding of the active external provider and URL."""
    binding, _ = await run_sync_io(_configured, expected_model)
    return binding


async def status(service):
    """Check the active model without a prompt or exposing its URL."""
    from .agent_planning import ModelStatus

    prefs = await service.state.settings(service.owner.scope)
    binding, (provider, model) = await run_sync_io(_configured, "")
    directory = await service.verified_directory(prefs)
    return ModelStatus(
        scope_revision=directory.revision,
        model_revision=binding,
        provider=provider,
        model=model,
    )


async def verify_experts(materials, expert_ids, expected_model):
    """Every contributor must use the same approved global model."""
    binding, key = await run_sync_io(_configured, expected_model)
    for expert_id in expert_ids:
        profile = materials.profiles.get(expert_id)
        if profile is None:
            raise ReviewError(409, "UNO_MISSION_EXPERT_UNAVAILABLE")
        try:
            slot = (await _target(profile)).active_model
        except ScopeChanged as exc:
            raise ReviewError(409, "UNO_MISSION_SCOPE_CHANGED") from exc
        if (slot.provider_id, slot.model) != key:
            raise ReviewError(409, "UNO_MISSION_AUTO_MODEL_CHANGED")
    return binding


# This guard routes ambiguous requests back to confirmation. The capability
# boundary is the fixed graph below: no dispatch, scheduler or file step.
_ACTION = re.compile(
    r"[/\\]|(?:调用|执行|运行|启动|打开|上传|下载到|写入|保存到|发送|发给|"
    r"转发|提交|推送|删除|联网|上网|访问网址|更新文件|修改文件|读取文件)|"
    r"(?:读|查看|检查|看一下)[^，。；\n]{0,60}(?:文件|目录|仓库|代码|日志)|"
    r"跑.{0,6}(?:测试|脚本)|readme|"
    r"\b(?:run|execute|dispatch|open|send|upload|delete|shell|"
    r"powershell|pytest|npm|curl|browse|read (?:the )?file|git push|"
    r"merge|deploy|publish)\b|合并代码|部署到|发布到|对外发布|"
    r"(?<=\w)\.(?:md|docx?|xlsx?|pptx?)(?![a-z])|"
    r"\.(?:pdf|csv|py|ts|js|log|txt|sh|json)(?![a-z])",
    re.I,
)


def require_text(text):
    if (
        INVALID_TEXT.search(text)
        or _ACTION.search(_TIME.sub(" ", text))
        or outbound_text(text, 800) != " ".join(text.split())
    ):
        raise ReviewError(422, "UNO_MISSION_CONFIRM_REQUIRED")


_FORMAT = re.compile(
    r"(?<![a-z0-9])(?:word|docx|excel|xlsx|pptx?|powerpoint|markdown|md)"
    r"(?![a-z0-9])",
    re.I,
)


def format_hint(text):
    """A file type can inform planning. It never authorizes a job."""
    if _ACTION.search(_TIME.sub(" ", text)):
        return ""
    formats = {
        {
            "word": "docx",
            "excel": "xlsx",
            "powerpoint": "pptx",
            "ppt": "pptx",
            "markdown": "md",
        }.get(s.lower(), s.lower())
        for s in _FORMAT.findall(text)
    }
    return next(iter(formats)) if len(formats) == 1 else ""


def _research(goal, topic, period, trusted_topic):
    if not topic:
        if period:
            raise invalid_scope()
        return ""
    if (
        not 2 <= len(topic) <= 128
        or not any(c.isalnum() for c in topic)
        or not topic.isprintable()
        or re.search(r"[\[\]@「」]", topic)
    ):
        raise invalid_scope()
    if topic not in goal and topic != trusted_topic:
        raise invalid_scope()
    require_text(topic)
    # Missing the date or shortening a range must never widen the lookup.
    dates = list(_TIME.finditer(goal))
    expected = goal[dates[0].start() : dates[-1].end()] if dates else ""
    if period != expected:
        raise invalid_scope()
    query = query_text(topic, period)
    research_query(query)
    return query


async def _experts(materials, agent_id, expert_ids, expected_model):
    if (
        len(expert_ids) > 3
        or len(set(expert_ids)) != len(expert_ids)
        or (agent_id is not None and expert_ids and expert_ids != [agent_id])
    ):
        raise ReviewError(422, "UNO_MISSION_CONFIRM_REQUIRED")
    if agent_id is not None or expert_ids:
        ids = [agent_id] if agent_id is not None else expert_ids
        return ids, await verify_experts(materials, ids, expected_model)

    # Unassigned original writing may use one visible matching expert.
    binding = await external_model(expected_model)
    for key in sorted(materials.profiles, key=lambda key: key != "default"):
        try:
            await verify_experts(materials, [key], binding)
        except ReviewError as exc:
            if exc.code not in {
                "UNO_MISSION_EXPERT_UNAVAILABLE",
                "UNO_MISSION_AUTO_MODEL_CHANGED",
            }:
                raise
        else:
            return [key], binding
    raise ReviewError(409, "UNO_MISSION_EXPERT_UNAVAILABLE")


async def start_job(
    service,
    *,
    request_id: str,
    goal: str,
    topic: str,
    period: str,
    language: str,
    agent_id: str | None,
    scope_revision: str,
    background,
    active,
    expert_ids: list[str],
    expected_model: str = "",
    trusted_topic: str = "",
    style: str = "",
    turn: str = "",
    extension: str = "docx",
) -> Mission:
    """Submit an already authorized turn, never planner-generated prose."""
    from .missions import Missions

    require_text(goal)
    instruction = goal
    if style:
        require_text(style)
        label = (
            "格式偏好（仅限排版，以本次要求为准）"
            if language == "zh"
            else "Style only, subject to this request"
        )
        instruction += f"\n{label}: {style}"
    if len(style) > 160 or len(instruction) > 800:
        raise ReviewError(422, "UNO_MISSION_CONFIRM_REQUIRED")
    query = _research(goal, topic, period, trusted_topic)
    try:
        materials = await service.review_materials(None)
        if scope_revision != materials.directory.revision:
            raise ReviewError(409, "UNO_MISSION_SCOPE_CHANGED")
        ids, binding = await _experts(
            materials,
            agent_id,
            expert_ids,
            expected_model,
        )
        steps = []
        drafts = []
        for expert in ids:
            if query:
                steps.append(
                    StepSpec(
                        kind="research",
                        instruction=query,
                        agent_id=expert,
                    ),
                )
            steps.append(
                StepSpec(
                    kind="write",
                    instruction=instruction,
                    agent_id=expert,
                    depends_on=[len(steps)] if query else [],
                ),
            )
            drafts.append(len(steps))
        steps.append(
            StepSpec(
                kind="synthesize",
                instruction=instruction,
                agent_id=ids[0],
                depends_on=drafts,
            ),
        )
        plan = MissionPlan(
            request_id=request_id,
            goal=goal,
            language=language,
            scope_revision=scope_revision,
            steps=steps,
            auto_rounds=1,
        )
        # Retain the scope selected on the turn, even when the resulting
        # graph happens to match a different explicit or implicit selection.
        receipt = AgentBinding(
            model=binding,
            turn=turn,
            assignment=digest(
                [
                    scope_revision,
                    agent_id,
                    expert_ids,
                    goal,
                    topic,
                    period,
                    style,
                ],
            ),
            format=extension,
            agent_id=agent_id,
        )
        plan.bind_agent(receipt)
        return await Missions(service, active=active).start(plan, background)
    except ScopeChanged as exc:
        raise ReviewError(409, "UNO_MISSION_SCOPE_CHANGED") from exc
    except ValueError as exc:
        raise ReviewError(422, "UNO_MISSION_INVALID_PLAN") from exc
