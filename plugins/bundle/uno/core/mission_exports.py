# -*- coding: utf-8 -*-
"""Build offline deliverables in memory from one revalidated mission."""

from __future__ import annotations

import io
import re
from typing import Literal
from xml.sax.saxutils import escape

from .mission_models import Mission
from .review_models import ReviewError

Format = Literal["docx", "xlsx", "pptx", "md"]
_OOXML = "application/vnd.openxmlformats-officedocument."
MIMES = {
    "md": "text/markdown",
    "docx": _OOXML + "wordprocessingml.document",
    "xlsx": _OOXML + "spreadsheetml.sheet",
    "pptx": _OOXML + "presentationml.presentation",
}
_KINDS = {
    "dispatch": ("专家执行", "Expert execution"),
    "research": ("本地调研", "Research"),
    "write": ("专家分析", "Expert analysis"),
    "synthesize": ("综合报告", "Synthesis"),
    "check": ("验收意见", "Assessment"),
}


def _clean(value):
    return re.sub(
        r"[^\t\n\r\x20-\ud7ff\ue000-\ufffd\U00010000-\U0010ffff]",
        "",
        str(value),
    )


def _sections(job):
    en = job.language == "en"
    review = job.autonomy
    ordered = job.steps
    if review:
        # Put the current draft first, keep every earlier result numbered.
        ordered = sorted(job.steps, key=lambda s: s.slot != review.delivery)
    for step in ordered:
        label = _KINDS[step.kind][en]
        if review and step.slot == review.delivery:
            label = (
                (
                    "保留当前稿 · 未决问题见复查记录",
                    "Draft kept with open questions",
                )
                if review.kept
                else ("当前交付稿", "Current delivery")
            )[en]
        elif review:
            checkpoint = next(
                (c for c in review.checkpoints if c.slot == step.slot),
                None,
            )
            if checkpoint:
                label = ("目标复查", "Progress review")[en]
                if checkpoint.added:
                    label += " → " + ", ".join(map(str, checkpoint.added))
                if checkpoint.guided:
                    label += (" · 用户补充", " · User guidance")[en]
        author = step.agent_id or ("All experts" if en else "全部专家")
        yield (
            f"{step.slot:02}   {label}   /   {author}",
            _clean(step.instruction),
            _clean(step.output),
        )


def _sources(job):
    for step in job.steps:
        if step.kind == "dispatch" and step.task_id:
            yield (
                f"{step.slot} [Uno {step.dispatch_id}]",
                step.agent_id,
                _clean(f"{step.chat_id} / {step.task_id}"),
                ", ".join(step.tools),
            )
        for index, item in enumerate(step.items, 1):
            position = (
                f"{item.path} · {item.line}"
                if item.kind == "memory"
                else f"{item.chat_id} / {item.message_id}"
            )
            yield (
                f"{step.slot} [{index}]",
                item.agent_name or item.agent_id,
                position,
                _clean(item.excerpt),
            )


def _note(job):
    return (
        "Only source excerpts are traceable to the original. "
        "Check generated analysis before use."
        if job.language == "en"
        else "原文摘录可按出处核对。专家撰写的分析和验收意见仍需人工判断。"
    )


def _markdown(job):
    rows = ["# " + _clean(job.goal), "Uno · " + job.id, _note(job)]
    for title, task, body in _sections(job):
        rows.extend(["## " + title, task, body])
    sources = list(_sources(job))
    if sources:
        rows.append("## Sources" if job.language == "en" else "## 原文索引")
        for key, agent, position, excerpt in sources:
            rows.extend([f"### {key}   {agent} · {position}", excerpt])
    # Keep untrusted markup and embedded resources inert in Markdown viewers.
    return (
        "\n\n".join(escape(row).replace("![", r"\![") for row in rows) + "\n"
    ).encode()


def _document(job):
    from docx import Document
    from docx.shared import Cm, Pt, RGBColor
    from docx.oxml.ns import qn

    doc = Document()
    section = doc.sections[0]
    section.left_margin = section.right_margin = Cm(2.5)
    section.header.paragraphs[0].text = "U N O     /     " + job.id[:8].upper()
    section.footer.paragraphs[0].text = "Uno   ·   " + job.id
    for key, size, color in [
        ("Normal", 11, "25374A"),
        ("Title", 22, "102E47"),
        ("Heading 1", 16, "087C72"),
        ("Heading 2", 12, "345169"),
    ]:
        style = doc.styles[key]
        style.font.name = "Calibri"
        style.font.size = Pt(size)
        style.font.color.rgb = RGBColor.from_string(color)
        style.element.rPr.rFonts.set(qn("w:eastAsia"), "Microsoft YaHei")
    return doc


def _docx(job):
    doc = _document(job)
    doc.add_heading(_clean(job.goal), 0)
    doc.add_paragraph(_note(job), "Subtitle")
    for title, task, body in _sections(job):
        doc.add_heading(title, 1)
        doc.add_heading(task, 2)
        for paragraph in body.split("\n\n"):
            doc.add_paragraph(paragraph)
    sources = list(_sources(job))
    if sources:
        doc.add_page_break()
        doc.add_heading("Sources" if job.language == "en" else "原文索引", 1)
        for key, agent, position, excerpt in sources:
            doc.add_heading(_clean(f"{key}   {agent} · {position}"), 2)
            doc.add_paragraph(excerpt)
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue()


def _xlsx(job):
    # Inline strings ensure that an excerpt beginning with '=' stays text.
    en = job.language == "en"
    runs = [("Step", "Task", "Result") if en else ("分工", "指令", "结果")]
    for title, task, body in _sections(job):
        for i in range(0, len(body), 1500):
            runs.append((title, task if not i else "…", body[i : i + 1500]))
    sources = [
        (
            ("Ref", "Expert", "Location", "Excerpt")
            if en
            else ("步骤和序号", "专家", "原文位置", "摘录")
        ),
        *_sources(job),
    ]
    intro = [
        ("Uno", job.id),
        ("Goal" if en else "任务目标", job.goal),
        ("Note" if en else "说明", _note(job)),
    ]
    tables = [
        ("Overview" if en else "概览", intro, [22, 94]),
        ("Steps" if en else "执行记录", runs, [30, 42, 100]),
        ("Sources" if en else "来源", sources, [14, 24, 44, 90]),
    ]
    from .office_parts import book

    return book(tables)


def _pptx(job):
    from .office_parts import deck

    sections = [
        (
            "UNO   /   " + job.id[:8].upper(),
            "Mission brief" if job.language == "en" else "任务简报",
            _clean(job.goal) + "\n\n" + _note(job),
        ),
    ]
    for title, task, body in _sections(job):
        sections.append((title, task, body))
    for key, agent, position, excerpt in _sources(job):
        sections.append(
            ("SOURCE  /  " + key, agent, excerpt + "\n\n" + position),
        )
    return deck(sections)


def _require_ready(job: Mission):
    if (
        job.status != "completed"
        or len(job.steps) != job.total
        or any(
            s.status != "completed" or not s.output.strip() for s in job.steps
        )
    ):
        raise ReviewError(409, "UNO_MISSION_STALE")


def check_word(job: Mission):
    _require_ready(job)
    if job.delivery_format != "docx":
        raise ReviewError(409, "UNO_MISSION_STALE")
    try:
        from .agent_files import word_document

        return word_document(job).check
    except (ImportError, ValueError, TypeError, OSError) as exc:
        raise ReviewError(503, "UNO_MISSION_EXPORT_FAILED") from exc


def export_mission(job: Mission, extension: Format):
    _require_ready(job)
    try:
        if job.delivery_format:
            from .agent_files import manuscript

            return manuscript(job, extension), MIMES[extension]
        data = {"docx": _docx, "md": _markdown, "xlsx": _xlsx, "pptx": _pptx}[
            extension
        ](job)
    except (ImportError, ValueError, TypeError, OSError) as exc:
        raise ReviewError(503, "UNO_MISSION_EXPORT_FAILED") from exc
    return data, MIMES[extension]
