# -*- coding: utf-8 -*-
"""Render only the reviewed manuscript. The audit trail stays in Uno."""

from __future__ import annotations

import re
from xml.sax.saxutils import escape

from .mission_exports import _clean
from .models import ReportTable
from .office_parts import book, deck
from .review_models import ReviewError


def _plain(value):
    return re.sub(
        r"\*\*([^*]+)\*\*|\x60([^\x60]+)\x60",
        r"\1\2",
        value,
    ).strip()


def manuscript_blocks(body):
    """Accept a small, inert subset of Markdown shared by the file writers."""
    table = []
    for raw in _clean(body).splitlines() + [""]:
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


def _grid(value, title, heading, introduction, content, fallback):
    width = max(map(len, value))
    cells = [row + [""] * (width - len(row)) for row in value]
    columns = [content] * width if len(cells) == 1 else cells.pop(0)
    return ReportTable(
        title=title if heading else "",
        introduction=introduction,
        caption=heading or title or fallback,
        columns=columns,
        rows=cells,
    )


def _prose_grid(prose, title, section, content, fallback):
    caption = title
    if not any(label for label, _ in prose):
        columns = [content]
        rows = [[text] for _, text in prose]
    elif not title and not any(label for label, _ in prose[1:]):
        caption = prose[0][0]
        columns = [content]
        rows = [[text] for _, text in prose]
    else:
        columns = [section, content]
        rows = list(prose)
    return ReportTable(
        caption=caption or fallback,
        columns=columns,
        rows=rows,
    )


def report_tables(draft, en):
    """Reformat the verified manuscript in order, without generating text.

    Adjacent prose sections share a table. A native table keeps its headers
    and cells, including empty trailing cells in ragged input. Never turn
    in-document numbers into links to the separate evidence catalogue.
    """
    section, content = ("Section", "Content") if en else ("章节", "内容")
    fallback = "Report" if en else "报告正文"
    tables = []
    title = heading = ""
    prose = []

    def flush():
        nonlocal title
        if not prose:
            return
        if tables and not title and not any(label for label, _ in prose):
            tables[-1].notes.extend(text for _, text in prose)
            prose.clear()
            return
        tables.append(_prose_grid(prose, title, section, content, fallback))
        title = ""
        prose.clear()

    for kind, value in manuscript_blocks(draft):
        if kind in {"title", "heading"}:
            if heading:
                prose.append([heading, ""])
                heading = ""
            if kind == "title":
                flush()
                if title:
                    tables.append(
                        ReportTable(
                            caption=fallback,
                            columns=[content],
                            rows=[[title]],
                        ),
                    )
                title = value
            else:
                heading = value
        elif kind == "table":
            introduction = []
            if title and not any(label for label, _ in prose):
                introduction = [text for _, text in prose]
                prose.clear()
            flush()
            tables.append(
                _grid(value, title, heading, introduction, content, fallback),
            )
            title = heading = ""
        else:
            prose.append([heading, value])
            heading = ""
    if heading or (title and not prose):
        prose.append(["", heading or title])
        if not heading:
            title = ""
    flush()
    return tables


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


def _reviewed(job):
    review = job.autonomy
    if (
        not review
        or not 1 <= review.delivery <= len(job.steps)
        or (not review.kept and review.checkpoints[-1].decision != "finish")
    ):
        raise ReviewError(409, "UNO_MISSION_STALE")
    return _clean(job.steps[review.delivery - 1].output)


def _reviewed_blocks(job):
    blocks = list(manuscript_blocks(_reviewed(job)))
    if not blocks:
        raise ReviewError(409, "UNO_MISSION_STALE")
    return blocks


def word_document(job):
    from .word_delivery import build_word

    return build_word(job, _reviewed_blocks(job))


def manuscript(job, extension):
    if extension == "md":
        return (escape(_reviewed(job)).replace("![", r"\![") + "\n").encode()
    if extension == "docx":
        return word_document(job).data
    blocks = _reviewed_blocks(job)
    if extension == "xlsx":
        return _excel(blocks, job.language == "en")
    return _slides(blocks, job.language == "en")
