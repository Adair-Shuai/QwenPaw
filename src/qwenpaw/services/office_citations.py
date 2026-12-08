# -*- coding: utf-8 -*-
"""Read a cited location in the spreadsheet bytes owned by the preview."""

from contextlib import contextmanager
from html import escape
from pathlib import Path
import unicodedata

from pydantic import BaseModel, Field


class SpreadsheetCitation(BaseModel):
    sheet: str | None = Field(default=None, min_length=1, max_length=31)
    column: str | None = Field(default=None, pattern=r"^[A-Z]{1,3}$")
    row: int | None = Field(default=None, ge=1, le=1_048_576)
    text: str | None = Field(default=None, min_length=1, max_length=160)


@contextmanager
def _spreadsheet(source: Path):
    if source.suffix.lower() == ".xls":
        import xlrd

        with xlrd.open_workbook(str(source), on_demand=True) as book:

            def rows(name, top, bottom, left, right):
                sheet = book.sheet_by_name(name)
                for index in range(top - 1, min(bottom, sheet.nrows)):
                    values = sheet.row_values(index)
                    yield values[left - 1 : right]

            yield book.sheet_names(), rows
    else:
        from openpyxl import load_workbook

        book = load_workbook(source, read_only=True, data_only=False)
        try:

            def rows(name, top, bottom, left, right):
                return book[name].iter_rows(
                    min_row=top,
                    max_row=bottom,
                    min_col=left,
                    max_col=right,
                    values_only=True,
                )

            yield book.sheetnames, rows
        finally:
            book.close()


def _normalized(value) -> str:
    return "".join(
        unicodedata.normalize("NFKC", str(value)).split(),
    ).casefold()


def _unique_text_match(rows, sheets, row, column, term):
    match = None
    left, right = (column, column) if column else (1, 96)
    for sheet in sheets:
        values_by_row = rows(sheet, row or 1, row or 2000, left, right)
        for number, values in enumerate(values_by_row, start=row or 1):
            for coordinate, value in enumerate(values, start=left):
                if value is not None and term in _normalized(value):
                    if match is not None:
                        return None
                    match = (sheet, number, coordinate)
    return match


def _citation_location(names, rows, citation, column):
    if not names or (citation.sheet and citation.sheet not in names):
        return None
    sheets = [citation.sheet] if citation.sheet else names
    term = _normalized(citation.text) if citation.text else ""
    if term:
        if len(sheets) > 20:
            return None
        return _unique_text_match(rows, sheets, citation.row, column, term)
    if len(sheets) != 1:
        # A coordinate without a sheet in a multi-sheet file is ambiguous.
        return None
    return sheets[0], citation.row, column


def spreadsheet_citation_preview(
    source: Path,
    citation: SpreadsheetCitation,
) -> str | None:
    """Return a labelled excerpt only when its cited location resolves."""
    from openpyxl.utils.cell import column_index_from_string, get_column_letter

    column = (
        column_index_from_string(citation.column) if citation.column else None
    )
    maximum_columns = 256 if source.suffix.lower() == ".xls" else 16_384
    if column and column > maximum_columns:
        return None
    with _spreadsheet(source) as (names, rows):
        location = _citation_location(names, rows, citation, column)
        if location is None:
            return None
        sheet, row, column = location

        left = max(1, column - 2) if column else 1
        right = min(maximum_columns, column + 2) if column else 12
        top = max(1, row - 3) if row else 1
        bottom = row + 8 if row else 60
        excerpt = list(rows(sheet, top, bottom, left, right))
        if not excerpt or (row and (row - top >= len(excerpt))):
            return None
        cited_rows = [excerpt[row - top]] if row else excerpt
        if column and not any(
            column - left < len(values)
            and values[column - left] not in (None, "")
            for values in cited_rows
        ):
            return None
        headers = "<th></th>" + "".join(
            f"<th scope='col'>{get_column_letter(index)}</th>"
            for index in range(left, right + 1)
        )
        body = []
        for number, values in enumerate(excerpt, start=top):
            cells = []
            for index in range(left, right + 1):
                value = (
                    values[index - left]
                    if index - left < len(values)
                    else None
                )
                visible = (
                    escape(str(value)[:4096]) if value is not None else ""
                )
                if column == index and (row is None or row == number):
                    visible = f"<mark>{visible}</mark>"
                cells.append(f"<td>{visible}</td>")
            body.append(
                f"<tr><th scope='row'>{number}</th>{''.join(cells)}</tr>",
            )
        return (
            f"<h3>{escape(sheet)}</h3>"
            f"<table><thead><tr>{headers}</tr></thead>"
            f"<tbody>{''.join(body)}</tbody></table>"
        )
