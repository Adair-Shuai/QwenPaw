# -*- coding: utf-8 -*-
"""Write a reviewed report and read the actual OOXML back before delivery."""

from __future__ import annotations

from dataclasses import dataclass
from io import BytesIO
import re
from unicodedata import east_asian_width
from zipfile import BadZipFile, ZipFile

from .mission_exports import _document
from .review_models import JobId, ReviewData, ReviewError


class WordCheck(ReviewData):
    id: JobId
    version: int
    scope_revision: str
    headings: int
    paragraphs: int
    tables: int
    rows: int
    compact: bool
    rebuilt: bool


@dataclass(frozen=True)
class WordFile:
    data: bytes
    check: WordCheck


_ONE_PAGE = re.compile(
    r"(?<!不止)(?<!\d)(?:一|单|1)\s*页|\b(?:one|single|1)[ -]page\b",
    re.I,
)


def _widths(rows, available):
    """Give long prose more room than short labels."""
    count = max(map(len, rows))
    weights = [5] * count
    for row in rows:
        for i, text in enumerate(row):
            size = sum(2 if east_asian_width(c) in "FW" else 1 for c in text)
            weights[i] = max(weights[i], min(size, 54))
    base = available * 0.50 / count
    return [int(base + available * 0.50 * w / sum(weights)) for w in weights]


def _table(doc, rows, available, compact):
    from docx.oxml import OxmlElement
    from docx.shared import Emu, Pt

    widths = _widths(rows, available)
    table = doc.add_table(rows=0, cols=len(widths))
    table.autofit = False
    table.style = "Light Shading Accent 1"
    for column, width in zip(table.columns, widths):
        column.width = Emu(width)
    for index, values in enumerate(rows):
        row = table.add_row()
        if index == 0:
            first = doc.element.body.tbl_lst[-1].tr_lst[0]
            first.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
        for i, cell in enumerate(row.cells):
            cell.text = values[i] if i < len(values) else ""
            p = cell.paragraphs[0]
            fmt = p.paragraph_format
            fmt.keep_with_next = index == 0 and len(rows) > 1
            fmt.space_before = fmt.space_after = Pt(2 if compact else 4)
            fmt.line_spacing = 1.05 if compact else 1.1
            for run in p.runs:
                run.font.size = Pt(11)
                run.bold = index == 0


def render_docx(job, blocks, compact):
    from docx.oxml.ns import qn
    from docx.shared import Cm, Pt

    doc = _document(job)
    page = doc.sections[0]
    page.page_width, page.page_height = Cm(21), Cm(29.7)
    page.top_margin = page.bottom_margin = Cm(1.9 if compact else 2.1)
    if compact:
        page.left_margin = page.right_margin = Cm(2)
    available = page.page_width - page.left_margin - page.right_margin
    normal = doc.styles["Normal"].paragraph_format
    normal.space_after = Pt(4 if compact else 6)
    normal.line_spacing = 1.1 if compact else 1.2
    page.header.paragraphs[0].text = "Uno   /   " + job.id[:8].upper()
    page.footer.paragraphs[0].clear()
    for label, size in (("Title", 19), ("Heading 1", 15), ("Normal", 12)):
        style = doc.styles[label]
        style.font.size = Pt(size)
        style.font.bold = label != "Normal"
        if label != "Normal":
            fmt = style.paragraph_format
            fmt.keep_with_next = True
            fmt.space_before = Pt(
                0 if label == "Title" else 8 if compact else 12,
            )
            fmt.space_after = Pt(4 if compact else 6)
        fonts = style.element.rPr.rFonts
        for key in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
            fonts.attrib.pop(qn(f"w:{key}"), None)
    for border in doc.styles["Title"].element.xpath("./w:pPr/w:pBdr"):
        border.getparent().remove(border)
    for kind, text in blocks:
        if kind == "table":
            _table(doc, text, available, compact)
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


def _read_back(data, job, blocks):
    """Compare block order, paragraph roles, table geometry and every cell.

    No pagination claims are inferred from metadata or a text-length budget.
    Only bytes just created here are passed to the document reader.
    """
    from docx import Document
    from docx.oxml.ns import qn

    with ZipFile(BytesIO(data)) as archive:
        if archive.testzip() is not None:
            return False
    doc = Document(BytesIO(data))
    page = doc.sections[0]
    if page.header.paragraphs[0].text != "Uno   /   " + job.id[:8].upper():
        return False
    available = page.page_width - page.left_margin - page.right_margin
    nodes = [node for node in doc.element.body if node.tag != qn("w:sectPr")]
    if len(nodes) != len(blocks):
        return False
    return all(
        _matches(doc, node, block, available)
        for node, block in zip(nodes, blocks)
    )


def _matches(doc, node, block, available):
    from docx.oxml.ns import qn
    from docx.shared import Pt
    from docx.text.paragraph import Paragraph

    kind, value = block
    if kind == "table":
        return node.tag == qn("w:tbl") and _matches_grid(
            doc,
            node,
            value,
            available,
        )
    if node.tag != qn("w:p"):
        return False
    styles = {
        "title": "Title",
        "heading": "Heading 1",
        "text": "Normal",
        "bullet": "List Bullet",
    }
    p = Paragraph(node, doc)
    if p.style.name != styles[kind] or p.text != value:
        return False
    if kind not in {"title", "heading"}:
        return True
    # A style name alone survives accidental formatting overrides.
    size = Pt(19 if kind == "title" else 15)
    return (
        p.style.font.size == size
        and p.style.font.bold
        and all(
            run.font.bold is not False and run.font.size in (None, size)
            for run in p.runs
        )
    )


def _matches_grid(doc, node, value, available):
    from docx.table import Table

    table = Table(node, doc)
    count = max(map(len, value))
    widths = [column.width for column in table.columns]
    # Column widths round independently when encoded as twips.
    if (
        len(widths) != count
        or len(table.rows) != len(value)
        or not node.xpath("./w:tr[1]/w:trPr/w:tblHeader")
        or not all(widths)
        or sum(widths) > available + 635 * count
    ):
        return False
    return all(
        [cell.text for cell in row.cells]
        == expected + [""] * (count - len(expected))
        for row, expected in zip(table.rows, value)
    )


def build_word(job, blocks):
    """Rebuild at most once with compact spacing. Never edit approved text."""
    from lxml.etree import XMLSyntaxError

    compact = bool(_ONE_PAGE.search(job.goal))
    for attempt in range(2):
        try:
            data = render_docx(job, blocks, compact)
            if _read_back(data, job, blocks):
                return WordFile(
                    data,
                    WordCheck(
                        id=job.id,
                        version=job.version,
                        scope_revision=job.scope_revision,
                        headings=sum(
                            k in {"title", "heading"} for k, _ in blocks
                        ),
                        paragraphs=sum(
                            k in {"text", "bullet"} for k, _ in blocks
                        ),
                        tables=sum(k == "table" for k, _ in blocks),
                        rows=sum(len(v) for k, v in blocks if k == "table"),
                        compact=compact,
                        rebuilt=bool(attempt),
                    ),
                )
        except (BadZipFile, XMLSyntaxError, KeyError, IndexError, ValueError):
            pass
        compact = True
    raise ReviewError(503, "UNO_MISSION_WORD_MISMATCH")
