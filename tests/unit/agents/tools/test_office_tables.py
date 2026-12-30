# -*- coding: utf-8 -*-
"""Read actual saved Word tables without invoking a desktop application."""

from zipfile import ZipFile

import pytest
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

from qwenpaw.agents.tools.office_tables import read_word_tables


def test_word_tables_keep_merged_columns_empty_cells_and_paragraphs(tmp_path):
    path = tmp_path / "项目审核.docx"
    doc = Document()
    table = doc.add_table(rows=3, cols=4)
    title = table.cell(0, 0).merge(table.cell(0, 1))
    title.text = "  项目简介  "
    title.add_paragraph("第二段\t内容\n另起一行")
    table.cell(0, 2).text = " "
    table.cell(1, 0).merge(table.cell(2, 0)).text = "经理意见"
    table.cell(2, 3).text = "2026"
    doc.save(path)
    original = path.read_bytes()
    data = read_word_tables(path)
    assert data["ok"] and data["total_rows"] == 3
    assert data["table_count"] == 1 and not data["truncated"]
    first, second, third = data["tables"][0]["rows"]
    assert first["cells"] == [
        {
            "column": 1,
            "column_span": 2,
            "text": "  项目简介  \n第二段\t内容\n另起一行",
        },
        {"column": 3, "text": " "},
        {"column": 4, "text": ""},
    ]
    assert second["cells"][0] == {
        "column": 1,
        "text": "经理意见",
        "vertical_merge": "restart",
    }
    assert third["cells"][0] == {
        "column": 1,
        "text": "",
        "vertical_merge": "continue",
    }
    assert third["cells"][-1] == {"column": 4, "text": "2026"}
    assert path.read_bytes() == original


def test_word_table_pages_cross_table_boundaries(tmp_path):
    path = tmp_path / "report.docx"
    doc = Document()
    for size in (41, 2):
        table = doc.add_table(rows=size, cols=1)
        table.cell(size - 1, 0).text = f"末行 {size}"
    doc.save(path)
    initial = read_word_tables(path)
    assert initial["table_count"] == 2 and initial["total_rows"] == 43
    assert initial["truncated"] and initial["next_row"] == 41
    assert initial["tables"][0]["row_count"] == 41
    middle = read_word_tables(path, start_row=initial["next_row"], max_rows=2)
    left, right = middle["tables"]
    assert left["index"] == 1 and left["rows"][0]["row"] == 41
    assert left["rows"][0]["cells"][0]["text"] == "末行 41"
    assert right["index"] == 2 and right["rows"][0]["row"] == 1
    last = read_word_tables(path, start_row=middle["next_row"])
    assert last["next_row"] is None and not last["truncated"]
    row = last["tables"][0]["rows"][0]
    assert row["row"] == 2 and row["cells"][0]["text"] == "末行 2"
    assert read_word_tables(path, start_row=44)["error_code"] == (
        "OFFICE_TABLE_RANGE"
    )


def test_word_table_nested_content_and_omitted_grid_columns(tmp_path):
    path = tmp_path / "nested.docx"
    doc = Document()
    table = doc.add_table(rows=1, cols=2)
    cell = table.cell(0, 1)
    cell.text = "外层"
    cell.add_table(rows=1, cols=1).cell(0, 0).text = "内层"
    row = doc.element.body.xpath("./w:tbl/w:tr")[0]
    row.remove(row.tc_lst[0])
    offset = OxmlElement("w:gridBefore")
    offset.set(qn("w:val"), "1")
    row.get_or_add_trPr().append(offset)
    doc.save(path)
    data = read_word_tables(path)
    assert data["total_rows"] == 2
    outer, nested = data["tables"]
    assert outer["rows"][0]["cells"] == [{"column": 2, "text": "外层\n"}]
    assert nested["rows"][0]["cells"] == [{"column": 1, "text": "内层"}]


def test_word_table_limits_and_invalid_documents_are_explicit(tmp_path):
    path = tmp_path / "long.docx"
    doc = Document()
    table = doc.add_table(rows=3, cols=3)
    for row in table.rows:
        for cell in row.cells:
            cell.text = "甲" * 4000
    doc.save(path)
    data = read_word_tables(path)
    assert data["truncated"] and data["next_row"] == 3
    cell = data["tables"][0]["rows"][0]["cells"][0]
    assert cell["text_truncated"] and len(cell["text"]) < 4000
    last = read_word_tables(path, start_row=data["next_row"])
    assert last["truncated"] and last["next_row"] is None
    for options in ({"max_rows": 101}, {"start_row": 0}, {"max_rows": False}):
        assert read_word_tables(path, **options)["error_code"] == (
            "OFFICE_TABLE_RANGE"
        )
    assert not read_word_tables(path.with_suffix(".doc"))["ok"]
    path.write_bytes(b"broken")
    assert read_word_tables(path)["error_code"] == "OFFICE_TABLE_UNREADABLE"
    Document().save(path)
    empty = read_word_tables(path)
    assert empty["ok"] and not empty["tables"] and not empty["truncated"]


@pytest.mark.parametrize("with_dtd", [True, False])
def test_docm_reads_only_main_part_and_rejects_entities(tmp_path, with_dtd):
    path = tmp_path / "preview.docm"
    document = (
        '<w:document xmlns:w="http://purl.oclc.org/ooxml/'
        'wordprocessingml/main">'
        "<w:body><w:tbl><w:tr><w:tc><w:sdt><w:sdtContent><w:p>"
        "<w:del><w:r><w:t>旧内容</w:t></w:r></w:del>"
        "<w:hyperlink><w:r><w:t>摘要</w:t></w:r></w:hyperlink>"
        "</w:p></w:sdtContent></w:sdt></w:tc></w:tr></w:tbl></w:body>"
        "</w:document>"
    )
    if with_dtd:
        document = '<!DOCTYPE w:document [<!ENTITY x "hidden">]>' + document
        document = document.replace("摘要", "&x;")
    with ZipFile(path, "w") as package:
        package.writestr("word/document.xml", document)
        package.writestr("word/vbaProject.bin", b"inert macro fixture")
        package.writestr("word/_rels/document.xml.rels", b"not loaded")
    data = read_word_tables(path)
    if with_dtd:
        assert not data["ok"] and "hidden" not in data["error"]
    else:
        assert data["tables"][0]["rows"][0]["cells"][0]["text"] == "摘要"
