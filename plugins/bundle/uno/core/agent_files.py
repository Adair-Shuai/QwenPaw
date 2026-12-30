# -*- coding: utf-8 -*-
"""Render only the reviewed manuscript. The audit trail stays in Uno."""

from __future__ import annotations

from io import BytesIO
import re
from xml.sax.saxutils import escape

from .mission_exports import _clean, _document
from .office_parts import book, deck
from .review_models import ReviewError


def _plain(value):
    return re.sub(
        r"\*\*([^*]+)\*\*|\x60([^\x60]+)\x60",
        r"\1\2",
        value,
    ).strip()


def _blocks(body):
    """Accept a small, inert subset of Markdown shared by the file writers."""
    table = []
    for raw in body.splitlines() + [""]:
        line = raw.strip()
        if line.startswith("|") and line.endswith("|") and line.count("|") > 1:
            row = [_plain(cell) for cell in line[1:-1].split("|")]
            if len(row) <= 16:
                if not all(re.fullmatch(r":?-{2,}:?", val) for val in row):
                    table.append(row)
                continue
        if table:
            yield "table", table
            table = []
        if not line or line in {"---", "***"}:
            continue
        if h := re.fullmatch(r"(#{1,6})\s+(.+)", line):
            yield "title" if len(h[1]) == 1 else "heading", _plain(h[2])
        elif line.startswith(("* ", "- ", "• ")):
            yield "bullet", _plain(line[2:])
        else:
            yield "text", _plain(line)


def _word(job, blocks):
    from docx.oxml.ns import qn
    from docx.shared import Cm, Pt

    doc = _document(job)
    page = doc.sections[0]
    page.page_width, page.page_height = Cm(21), Cm(29.7)
    page.top_margin = page.bottom_margin = Cm(2.1)
    normal = doc.styles["Normal"].paragraph_format
    normal.space_after = Pt(5)
    normal.line_spacing = 1.2
    page.header.paragraphs[0].text = "Uno   /   " + job.id[:8].upper()
    page.footer.paragraphs[0].clear()
    for label, size in (("Title", 19), ("Heading 1", 15), ("Normal", 12)):
        style = doc.styles[label]
        style.font.size = Pt(size)
        style.font.bold = label != "Normal"
        fonts = style.element.rPr.rFonts
        for key in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
            fonts.attrib.pop(qn(f"w:{key}"), None)
    for border in doc.styles["Title"].element.xpath("./w:pPr/w:pBdr"):
        border.getparent().remove(border)
    for kind, text in blocks:
        if kind == "table":
            table = doc.add_table(rows=len(text), cols=max(map(len, text)))
            table.style = "Light Shading Accent 1"
            for cells, row in zip(table.rows, text):
                for cell, value in zip(cells.cells, row):
                    cell.text = value
        elif kind in {"title", "heading"}:
            doc.add_heading(text, 0 if kind == "title" else 1)
        else:
            doc.add_paragraph(
                text,
                "List Bullet" if kind == "bullet" else "Normal",
            )
    output = BytesIO()
    doc.save(output)
    return output.getvalue()


def _excel(blocks, en):
    sheets = []
    prose = [("Section", "Text") if en else ("章节", "正文")]
    heading = ""
    for kind, text in blocks:
        if kind == "table":
            n = len(sheets) + 1
            columns = max(map(len, text))
            widths = [
                min(
                    72,
                    max(
                        18,
                        max(
                            len(row[i]) * 2 + 4 for row in text if i < len(row)
                        ),
                    ),
                )
                for i in range(columns)
            ]
            sheets.append((f"Table {n}" if en else f"表{n}", text, widths))
        elif kind in {"heading", "title"}:
            heading = text
            prose.append((heading, ""))
        else:
            if heading and prose[-1] == (heading, ""):
                prose[-1] = (heading, text)
            else:
                prose.append((heading, text))
    if len(prose) > 1 or not sheets:
        sheets.append(("Brief" if en else "简报", prose, [30, 96]))
    return book(sheets)


def _slides(blocks, en):
    sections = []
    title = "Brief" if en else "简报"
    rows = []
    for kind, text in blocks:
        if kind in {"heading", "title"}:
            if rows:
                sections.append(("UNO", title, "\n".join(rows)))
                rows = []
            elif (
                kind == "heading"
                and not sections
                and title not in {"Brief", "简报"}
            ):
                sections.append(("UNO", title, text))
            title = text
        elif kind == "table":
            rows.extend("  ·  ".join(row) for row in text)
        else:
            rows.append(text)
    if rows or not sections:
        sections.append(("UNO", title, "\n".join(rows) or title))
    return deck(sections)


def manuscript(job, extension):
    review = job.autonomy
    if (
        not review
        or not 1 <= review.delivery <= len(job.steps)
        or (not review.kept and review.checkpoints[-1].decision != "finish")
    ):
        raise ReviewError(409, "UNO_MISSION_STALE")
    body = _clean(job.steps[review.delivery - 1].output)
    if extension == "md":
        return (escape(body).replace("![", r"\![") + "\n").encode()
    blocks = list(_blocks(body))
    if not blocks:
        raise ReviewError(409, "UNO_MISSION_STALE")
    if extension == "docx":
        return _word(job, blocks)
    if extension == "xlsx":
        return _excel(blocks, job.language == "en")
    return _slides(blocks, job.language == "en")
