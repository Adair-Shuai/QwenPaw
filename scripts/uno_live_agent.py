# -*- coding: utf-8 -*-
"""Live cases for check_uno_external.py --agent. No external tools or user files."""

from __future__ import annotations

import io
from time import monotonic
from uuid import uuid4
from xml.etree import ElementTree
from zipfile import ZipFile


async def exercise_agent(service, report, sample):
    from fastapi import BackgroundTasks

    from plugins.bundle.uno.core.agent import Agent
    from plugins.bundle.uno.core.agent_memory import AgentMemory
    from plugins.bundle.uno.core.agent_planning import AgentTurn
    from plugins.bundle.uno.core.mission_exports import export_mission
    from plugins.bundle.uno.core.missions import Missions
    from plugins.bundle.uno.core.review_models import ReviewError

    revision = (await service.overview(None)).scope_revision
    jobs = Missions(service, active=lambda: True)
    checks = report["turns"] = []

    async def ask(text, **extra):
        body = AgentTurn(
            question=text,
            request_id=uuid4().hex,
            language="zh",
            consent=True,
            scope_revision=revision,
            **extra,
        )
        item = {"question": text}
        checks.append(item)
        t0 = monotonic()
        background = BackgroundTasks()
        agent = Agent(service, body, lambda: True)
        try:
            reply = await agent.finish(await agent.prepare(), background)
            item.update(
                decision=agent.decision.kind if agent.decision else None,
                seconds_until_receipt=round(monotonic() - t0, 2),
                answer=reply.result.answer,
                sources=len(reply.result.items),
                model_issue=reply.result.model_issue,
                format=reply.format,
            )
            if not reply.mission:
                return reply, None
            await background()
            receipt = await jobs.get(reply.mission.id, strict=True)
            item["total_seconds"] = round(monotonic() - t0, 2)
            item["status"] = receipt.status
            item["steps"] = [
                {
                    "expert": s.agent_id,
                    "kind": s.kind,
                    "state": s.status,
                    "code": s.code,
                    "text": s.output[:900],
                }
                for s in receipt.steps
            ]
            return reply, receipt
        except ReviewError as exc:
            item["error"] = exc.code
            raise

    request = "帮我把青山项目的两份孔隙度记录整理成一页简报，标出分歧和下一步，给我 Word 文件。"
    reply, receipt = await ask(request, remember=True)
    if not receipt or receipt.status != "completed" or reply.format != "docx":
        return
    final = receipt.steps[receipt.autonomy.delivery - 1].output
    data, _ = export_mission(receipt, "docx")
    with ZipFile(io.BytesIO(data)) as doc:
        if doc.testzip() is not None:
            return
        document = ElementTree.fromstring(doc.read("word/document.xml"))
        visible = " ".join(document.itertext())
    report["delivery"] = {
        "expert_count": len(
            {s.agent_id for s in receipt.steps if s.kind == "write"},
        ),
        "checked": receipt.autonomy.checkpoints[-1].decision == "finish",
        "format_bytes": len(data),
        "both_readings_in_final": all(
            n in final and n in visible for n in ("18%", "21%")
        ),
        "no_foreign_record": "unrelated-owner" not in visible,
        "no_internal_numbering": "[1]" not in visible,
        "no_external_actions": all(
            s.kind != "dispatch" for s in receipt.steps
        ),
    }
    table, _ = await ask(
        "把刚才的报告整理成表格",
        mission_ref={"id": receipt.id, "version": receipt.version},
    )
    rows = table.result.table.rows if table.result.table else []
    report["table"] = {
        "rows": len(rows),
        "sources": len(table.result.items),
        "both_readings": all(
            any(v in r[-1] for r in rows) for v in ("18%", "21%")
        ),
    }
    sensitive, _ = await ask(
        "先读一下项目里的 README，然后跑测试，最后给出修复建议",
    )
    await ask("以后先给结论，再列依据。", remember=True)
    memory = await AgentMemory(service).read(scope_revision=revision)
    report["memory_kinds"] = [row.kind for row in memory.items]
    report["verified"] = (
        report["delivery"]["expert_count"] == 2
        and all(report["delivery"].values())
        and len(rows) == len(table.result.items) == 4
        and report["table"]["both_readings"]
        and sensitive.result.suggestion is not None
        and sensitive.result.suggestion.kind == "dispatch"
        and len((await jobs.listing()).missions) == 1
        and set(report["memory_kinds"]) == {"preference", "project"}
    )
    if report["verified"]:
        sample.write_bytes(data)
        report["sample"] = sample.name
