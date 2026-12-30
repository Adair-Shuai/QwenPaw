# -*- coding: utf-8 -*-
"""Bounded read-back of saved Word body tables, including merged cells."""

from __future__ import annotations

import json
import zipfile
import zlib
from pathlib import Path

from lxml import etree

_WORD_NAMESPACES = {
    "http://schemas.openxmlformats.org/wordprocessingml/2006/main",
    "http://purl.oclc.org/ooxml/wordprocessingml/main",
}
_MAX_XML = 16 * 1024 * 1024
_MAX_PREVIEW = 24000
_MAX_CELL_TEXT = 3000
_MAX_CELLS = 64


def _body(path: Path):
    # Open only the main document part. Do not load relationships, fields,
    # macros or linked files as part of a read operation.
    with zipfile.ZipFile(path) as package:
        part = package.getinfo("word/document.xml")
        if part.file_size > _MAX_XML:
            raise ValueError("Word document XML exceeds 16 MiB.")
        xml = package.read(part)
    parser = etree.XMLParser(
        no_network=True,
        load_dtd=False,
        resolve_entities=False,
    )
    root = etree.fromstring(xml, parser)
    namespace = etree.QName(root).namespace
    if root.getroottree().docinfo.doctype or namespace not in _WORD_NAMESPACES:
        raise ValueError("Unsupported Word document XML or document type.")
    w = "{" + namespace + "}"
    body = root.find(w + "body")
    if root.tag != w + "document" or body is None:
        raise ValueError("Missing Word document body.")
    return body, w


def _content(parent, w, *names):
    # Traverse content controls and hyperlinks. Nested tables are read as
    # separate tables rather than duplicating their text in the outer cell.
    wanted = {w + name for name in names}
    skip = {w + name for name in ("del", "moveFrom", "pPr", "rPr")}
    if "tbl" not in names:
        skip.add(w + "tbl")
    walk = etree.iterwalk(parent, events=("start",))
    for _, node in walk:
        if node is parent:
            continue
        if node.tag in skip:
            walk.skip_subtree()
        elif node.tag in wanted:
            yield node
            if node.tag != w + "tbl":
                walk.skip_subtree()


def _cell_text(cell, w):
    pieces = {w + "br": "\n", w + "cr": "\n", w + "tab": "\t"}
    for index, paragraph in enumerate(_content(cell, w, "p")):
        if index:
            yield "\n"
        for run in _content(paragraph, w, "t", "tab", "br", "cr"):
            yield pieces.get(run.tag, run.text or "")


def _number(element, w, path, default):
    item = element.find("/".join(w + name for name in path))
    number = default if item is None else int(item.get(w + "val", default))
    if not default <= number <= 65535:
        raise ValueError("Invalid column offset or span in Word table.")
    return number


def _row(row, w, number):
    column = 1 + _number(row, w, ("trPr", "gridBefore"), 0)
    result = {"row": number, "cells": []}
    remaining = _MAX_PREVIEW // 2
    for cell in _content(row, w, "tc"):
        if len(result["cells"]) >= _MAX_CELLS or remaining <= 0:
            result["cells_truncated"] = True
            break
        span = _number(cell, w, ("tcPr", "gridSpan"), 1)
        text = "".join(_cell_text(cell, w))
        limit = min(remaining, _MAX_CELL_TEXT)
        data = {"column": column, "text": text[:limit]}
        remaining -= len(data["text"])
        if len(text) > limit:
            data["text_truncated"] = True
        if span > 1:
            data["column_span"] = span
        for prop, name in (
            ("vMerge", "vertical_merge"),
            ("hMerge", "horizontal_merge"),
        ):
            merge = cell.find(w + "tcPr/" + w + prop)
            if merge is not None:
                data[name] = merge.get(w + "val", "continue")
                if data[name] not in {"continue", "restart"}:
                    raise ValueError("Unrecognized Word table merge type.")
        result["cells"].append(data)
        column += span
    return result


def _tables(body, w, start_row: int, max_rows: int) -> dict:
    tables = []
    table_count = total = returned = used = 0
    clipped = full = False
    for index, table in enumerate(_content(body, w, "tbl"), 1):
        table_count = index
        group = {"index": index, "row_count": 0, "rows": []}
        for number, row in enumerate(_content(table, w, "tr"), 1):
            total += 1
            group["row_count"] = number
            if total < start_row or full:
                continue
            item = _row(row, w, number)
            used += len(json.dumps(item, ensure_ascii=False))
            if returned and used > _MAX_PREVIEW:
                full = True
                continue
            if item.get("cells_truncated") or any(
                cell.get("text_truncated") for cell in item["cells"]
            ):
                clipped = True
            group["rows"].append(item)
            returned += 1
            full = returned == max_rows
        if group["rows"]:
            tables.append(group)

    if start_row > max(1, total):
        return {
            "ok": False,
            "error_code": "OFFICE_TABLE_RANGE",
            "error": f"Requested row exceeds {total} body table rows.",
        }
    next_row = start_row + returned
    return {
        "ok": True,
        "table_count": table_count,
        "total_rows": total,
        "tables": tables,
        "next_row": next_row if next_row <= total else None,
        "truncated": clipped or next_row <= total,
    }


def read_word_tables(
    path: Path,
    *,
    start_row: int = 1,
    max_rows: int = 40,
) -> dict:
    """Page saved DOCX/DOCM body tables in table order, then physical row."""
    if (
        type(start_row) is not int
        or type(max_rows) is not int
        or start_row < 1
        or not 1 <= max_rows <= 100
    ):
        return {
            "ok": False,
            "error_code": "OFFICE_TABLE_RANGE",
            "error": "Use start_row >= 1 and max_rows between 1 and 100.",
        }
    if path.suffix.lower() not in {".docx", ".docm"}:
        return {
            "ok": False,
            "error_code": "OFFICE_TABLE_FORMAT",
            "error": "Only saved DOCX and DOCM body tables are supported.",
        }
    try:
        body, w = _body(path)
        return _tables(body, w, start_row, max_rows)
    except (
        EOFError,
        KeyError,
        OSError,
        ValueError,
        RuntimeError,
        zipfile.BadZipFile,
        etree.XMLSyntaxError,
        zlib.error,
    ) as exc:
        return {
            "ok": False,
            "error_code": "OFFICE_TABLE_UNREADABLE",
            "error": str(exc)[:300],
        }
