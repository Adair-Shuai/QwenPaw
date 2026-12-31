# -*- coding: utf-8 -*-
"""Live cases for check_uno_external.py --agent. No external tools or user files."""

from __future__ import annotations

import io
from time import monotonic
from uuid import uuid4
from xml.etree import ElementTree
from zipfile import ZipFile


def _word_tables(document):
    """Read native Word grids independently from the plugin renderer."""
    return [
        [
            ["".join(cell.itertext()) for cell in row.findall("{*}tc")]
            for row in grid.findall("{*}tr")
        ]
        for grid in document.findall(".//{*}tbl")
    ]


def _check_document(report, receipt, data):
    final = receipt.steps[receipt.autonomy.delivery - 1].output
    with ZipFile(io.BytesIO(data)) as doc:
        assert doc.testzip() is None
        document = ElementTree.fromstring(doc.read("word/document.xml"))
        visible = " ".join(document.itertext())
    grids = _word_tables(document)
    expected = ("18%", "21%", "测试温度", "MPa", "6 组", "甲线", "3 个百分点")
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
        "complete_comparison": len(grids) == 3
        and len(grids[0]) == 5
        and all(phrase in visible for phrase in expected),
        "no_handoff": not any(
            phrase in visible for phrase in ("另存为 Word", "上游初稿", "最终确认对外口径")
        ),
        "no_external_actions": all(
            s.kind != "dispatch" for s in receipt.steps
        ),
    }
    return visible, expected, grids


def _check_followup(report, table, visible, expected, grids):
    rows = table.result.table.rows if table.result.table else []
    report_tables = table.result.report_tables
    formatted = " ".join(
        text
        for part in report_tables
        for text in (
            part.title,
            *part.introduction,
            part.caption,
            *part.columns,
            *(cell for row in part.rows for cell in row),
            *part.notes,
        )
    )
    report["table"] = {
        "rows": len(rows),
        "sources": len(table.result.items),
        "report_tables": [p.model_dump() for p in report_tables],
        "preserves_report": len(report_tables) == 3
        and [[p.columns, *p.rows] for p in report_tables] == grids
        and sorted(report_tables[0].rows)
        == sorted([r[1], r[-1]] for r in rows)
        and bool(report_tables[0].introduction)
        and bool(report_tables[0].notes)
        and all(
            text in visible
            for part in report_tables
            for text in (
                part.title,
                *part.introduction,
                part.caption,
                *part.notes,
            )
        )
        and all(phrase in formatted for phrase in expected),
        "both_readings": all(
            any(v in r[-1] for r in rows) for v in ("18%", "21%")
        ),
    }
    return rows, report_tables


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
    data, _ = export_mission(receipt, "docx")
    visible, expected, grids = _check_document(report, receipt, data)
    table, _ = await ask(
        "把刚才的报告整理成表格",
        mission_ref={"id": receipt.id, "version": receipt.version},
    )
    rows, report_tables = _check_followup(
        report,
        table,
        visible,
        expected,
        grids,
    )
    if not report["table"]["preserves_report"]:
        return
    selected, _ = await ask(
        "只列出刚才报告里尚未解决的问题",
        context_ref=table.result.context_ref,
    )
    focused, _ = await ask(
        "把它改成表格",
        context_ref=selected.result.context_ref,
    )
    issues = report_tables[1]
    report["section"] = {
        "selected": all(
            row[1] in selected.result.answer for row in issues.rows
        )
        and "18%" not in selected.result.answer
        and "21%" not in selected.result.answer,
        "retained": not focused.result.table
        and focused.result.report_tables == [issues],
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
        and report["table"]["preserves_report"]
        and all(report["section"].values())
        and sensitive.result.suggestion is not None
        and sensitive.result.suggestion.kind == "dispatch"
        and len((await jobs.listing()).missions) == 1
        and set(report["memory_kinds"]) == {"preference", "project"}
    )
    if report["verified"]:
        sample.write_bytes(data)
        report["sample"] = sample.name
