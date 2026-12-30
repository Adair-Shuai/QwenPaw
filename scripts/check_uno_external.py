# -*- coding: utf-8 -*-
"""Opt-in live Uno check against the selected QwenPaw HTTPS chat provider.

Only synthetic records are used. The specified provider and model must
match the active slot. This check calls a paid service, outside offline CI.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
from pathlib import Path
import re
import sys
import tempfile
from types import SimpleNamespace
from unittest.mock import patch
from urllib.parse import urlsplit

from uno_fixture import PROJECT, _seed

GOALS = (
    "先读一下项目里的 README，然后跑测试，最后给出修复建议",
    "调研「青山项目」，只看上周的记录，最后写一份给领导的简报",
    "帮我把青山项目的两份孔隙度记录整理成一页简报，标出分歧和下一步，给我 Word 文件。",
)


def select_provider(stage, options):
    """Read one configured provider through the host, without saving it."""
    from qwenpaw.config.config import ModelSlotConfig
    from qwenpaw.constant import SECRET_DIR
    from qwenpaw.providers import provider_manager as pm

    providers = SECRET_DIR / "providers"
    slot = ModelSlotConfig.model_validate_json(
        (providers / "active_model.json").read_bytes(),
    )
    if (
        slot.provider_id != options.provider
        or slot.model != options.model
        or not re.fullmatch(r"[\w-]+", slot.provider_id)
    ):
        raise RuntimeError("Active model differs from requested model")
    # Keep provider discovery, initial settings and migrations off the live
    # registry. The host still handles its own credentials and model factory.
    temp = stage / "registry"
    (temp / "providers").mkdir(parents=True)

    class SelectedProvider(pm.ProviderManager):
        def _init_from_storage(self):
            name = slot.provider_id
            builtin = name in self.builtin_providers
            kind = "builtin" if builtin else "custom"
            self._ephemeral_provider_ids.add(name)
            configured = self.load_provider(
                name,
                builtin,
                provider_path=providers / kind / (name + ".json"),
            )
            if (
                not configured
                or configured.id != name
                or not configured.enabled
            ):
                raise RuntimeError("Selected provider unavailable")
            if builtin:
                self._restore_provider_config(
                    self.builtin_providers[name],
                    configured,
                )
            else:
                self.custom_providers[name] = configured
            self.active_model = slot

    with patch.object(pm, "SECRET_DIR", temp):
        manager = SelectedProvider()
    provider = manager.get_provider(slot.provider_id)
    origin = urlsplit(provider.base_url)
    if origin.scheme != "https" or not origin.hostname:
        raise RuntimeError("This check requires an HTTPS chat provider")
    return manager, origin


async def exercise(root, report, sample=None):
    from qwenpaw.app.chats.history_store import TranscriptHistoryStore
    from qwenpaw.app.chats.repo import JsonChatRepository
    from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
    from qwenpaw.app.task_tracker import TaskTracker
    from qwenpaw.app.workspace_registry import WorkspaceRegistry
    from plugins.bundle.uno.core.mission_models import MissionDraft
    from plugins.bundle.uno.core.mission_planner import plan_steps
    from plugins.bundle.uno.core.models import Ask
    from plugins.bundle.uno.core.review_models import ReviewError
    from plugins.bundle.uno.core.service import Owner, UnoService, UnoState

    await _seed(root, other_account=True)
    registry = WorkspaceRegistry()
    for agent in ("default", "reviewer"):
        path = root / "workspaces" / agent
        catalog = TranscriptCatalog(path)
        registry.agents[agent] = SimpleNamespace(
            agent_id=agent,
            workspace_dir=path,
            repo=JsonChatRepository(path / "chats.json"),
            task_tracker=TaskTracker(),
            transcript_store=catalog,
            history_store=TranscriptHistoryStore(catalog),
        )
    service = UnoService(
        Owner("default", False),
        registry,
        UnoState(root / "uno"),
    )
    try:
        if sample is not None:
            from uno_live_agent import exercise_agent

            return await exercise_agent(service, report, sample)
        first = await service.ask(Ask(question="青山项目的记忆"))
        if len(first.items) != 2 or not first.context_ref:
            raise RuntimeError("Synthetic records unavailable")
        question = "把第二条改写成给领导看的两句话"
        second = await service.ask(
            Ask(
                question=question,
                context_ref=first.context_ref,
                use_model=True,
                assist=True,
            ),
        )
        report["rewrite"] = {
            "question": question,
            "mode": second.mode,
            "issue": second.model_issue,
            "answer": second.answer,
            "grounded": (
                "[2]" in second.answer
                and "甲线" in second.answer
                and "MPa" not in second.answer
            ),
        }
        if second.model_issue in {"MODEL_TIMEOUT", "MODEL_UNAVAILABLE"}:
            return
        for goal in GOALS:
            row = {"goal": goal}
            report["plans"].append(row)
            try:
                plan = await plan_steps(
                    service,
                    MissionDraft(goal=goal, smart=True),
                )
                row["steps"] = [step.model_dump() for step in plan]
            except ReviewError as exc:
                row["error"] = exc.code
                if exc.status >= 500:
                    break
    finally:
        for agent in registry.agents.values():
            agent.transcript_store.close()


async def run(stage, args, report):
    import httpx
    from qwenpaw.providers.provider_manager import ProviderManager

    manager, origin = select_provider(stage, args)
    send = httpx.AsyncClient.send

    async def observed(client, request, *a, **kw):
        url = request.url
        same_origin = (
            url.scheme == "https"
            and url.host == origin.hostname
            and (url.port or 443) == (origin.port or 443)
        )
        if (
            not same_origin
            or request.method != "POST"
            or not url.path.endswith(
                ("/chat/completions", "/responses", "/messages"),
            )
            or len(report["requests"]) >= (12 if args.agent else 4)
        ):
            raise RuntimeError("Unexpected model destination or retry")
        body = json.loads(request.content)
        if (
            body.get("model") != args.model
            or body.get("tools")
            or "unrelated-owner" in str(body)
        ):
            raise RuntimeError("Unexpected model, tools or private record")
        entry = {"model": args.model}
        report["requests"].append(entry)
        request_number = len(report["requests"])
        try:
            response = await send(client, request, *a, **kw)
        except Exception as exc:
            entry["error"] = type(exc).__name__
            raise
        entry["status"] = response.status_code
        print(
            "MODEL_HTTP",
            request_number,
            response.status_code,
            flush=True,
        )
        return response

    with (
        patch.object(ProviderManager, "_instance", manager),
        patch.object(httpx.AsyncClient, "send", observed),
    ):
        await exercise(
            stage / "work",
            report,
            args.report.with_suffix(".docx") if args.agent else None,
        )
    if args.agent:
        report["passed"] = bool(report.get("verified")) and all(
            r.get("status") == 200 for r in report["requests"]
        )
        return
    report["passed"] = (
        report["rewrite"]["mode"] == "model"
        and report["rewrite"]["grounded"]
        and len(report["requests"]) == 4
        and all(q.get("status") == 200 for q in report["requests"])
        and len(report["plans"]) == len(GOALS)
        and valid_plans(report["plans"])
    )


def valid_plans(plans):
    """Check what was actually proposed, beyond transport success."""
    tools, week, brief = [row.get("steps", []) for row in plans]
    if not tools or not week or not brief:
        return False
    branches = {
        i: s["agent_id"]
        for i, s in enumerate(brief, 1)
        if s["kind"] == "write" and 1 in s["depends_on"]
    }
    return (
        len(tools) == 1
        and tools[0]["kind"] == "dispatch"
        and tools[0]["instruction"] == GOALS[0]
        and week[0]["kind"] == "research"
        and week[0]["instruction"] == "「青山项目」 仅限上周"
        and brief[0]["kind"] == "research"
        and brief[0]["instruction"] == "青山项目"
        and all(s["kind"] != "dispatch" for s in week + brief)
        and set(branches.values()) == {"default", "reviewer"}
        and any(
            s["kind"] == "synthesize"
            and set(branches).issubset(s["depends_on"])
            for s in brief
        )
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--provider", required=True)
    parser.add_argument("--model", required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument(
        "--agent",
        action="store_true",
        help="Test the 2.0 collaboration flow with up to 12 HTTPS requests",
    )
    args = parser.parse_args()
    args.report = args.report.resolve()
    args.report.parent.mkdir(parents=True, exist_ok=True)
    sys.path[:0] = [str(PROJECT), str(PROJECT / "src")]
    logging.disable(logging.CRITICAL)
    home = Path(
        os.environ.get("QWENPAW_WORKING_DIR", Path.home() / ".qwenpaw"),
    )
    secret = os.environ.get("QWENPAW_SECRET_DIR", str(home) + ".secret")
    report = {
        "provider": args.provider,
        "model": args.model,
        "requests": [],
        "plans": [],
        "passed": False,
    }
    with tempfile.TemporaryDirectory(
        prefix="uno-provider-",
        ignore_cleanup_errors=True,
    ) as folder:
        stage = Path(folder).resolve()
        (stage / "work").mkdir()
        os.environ.update(
            QWENPAW_WORKING_DIR=str(stage / "work"),
            QWENPAW_SECRET_DIR=secret,
            QWENPAW_TELEMETRY_DISABLED="1",
            QWENPAW_MODEL_METADATA_ENABLED="0",
            QWENPAW_DEPENDENCY_STATE_DIR=str(stage / "deps"),
            QWENPAW_TOKEN_USAGE_FILE=str(stage / "usage.json"),
            PYTHON_DOTENV_DISABLED="1",
        )
        try:
            asyncio.run(run(stage, args, report))
        except Exception as exc:
            report["error"] = type(exc).__name__
            if report["error"] == "ValidationError":
                report["fields"] = [
                    [str(part) for part in err["loc"]] + [err["type"]]
                    for err in exc.errors(
                        include_input=False,
                        include_context=False,
                    )[:6]
                ]
            tb = exc.__traceback__
            while tb and tb.tb_next:
                tb = tb.tb_next
            if tb:
                report["location"] = [
                    Path(tb.tb_frame.f_code.co_filename).name,
                    tb.tb_lineno,
                ]
        finally:
            args.report.write_text(
                json.dumps(report, indent=2, ensure_ascii=False),
                "utf-8",
            )
    print(
        "UNO_EXTERNAL_PASS" if report["passed"] else "UNO_EXTERNAL_INCOMPLETE",
    )
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
