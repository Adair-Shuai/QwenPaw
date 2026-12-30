# -*- coding: utf-8 -*-
"""Real staged engine contract. Run explicitly after staging OfficeCLI.

These tests never mock the CLI, and fail if the staged engine is missing.
Only disposable documents under pytest's temporary workspace are edited.
"""

import json
import hashlib
from pathlib import Path
import subprocess
import sys
import zipfile

import pytest

from qwenpaw.officecli_runtime import officecli_environment

ROOT = Path(__file__).resolve().parents[2]
BINARY = (
    ROOT
    / "console/src-tauri/binaries/officecli"
    / ("officecli.exe" if sys.platform == "win32" else "officecli")
)


@pytest.fixture(name="cli")
def _cli_fixture():
    assert BINARY.is_file(), "Stage the reviewed OfficeCLI engine first"
    lock = json.loads(
        (ROOT / "scripts/pack-tauri/officecli-release.json").read_text(
            encoding="utf-8",
        ),
    )
    platform = {"win32": "win", "darwin": "mac"}.get(sys.platform, "linux")
    import platform as system_platform

    architecture = system_platform.machine().lower()
    architecture = {"amd64": "x64", "x86_64": "x64", "aarch64": "arm64"}.get(
        architecture,
        architecture,
    )
    asset = f"officecli-{platform}-{architecture}"
    asset += ".exe" if platform == "win" else ""
    expected = lock["sha256"][asset]
    assert hashlib.sha256(BINARY.read_bytes()).hexdigest() == expected

    def run(*args):
        result = subprocess.run(
            [str(BINARY), *map(str, args)],
            capture_output=True,
            encoding="utf-8",
            errors="replace",
            timeout=60,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
            check=False,
            env=officecli_environment(),
        )
        assert result.returncode == 0, result.stdout + result.stderr
        return result.stdout

    assert run("--version").strip() == "1.0.157"
    yield run
    assert hashlib.sha256(BINARY.read_bytes()).hexdigest() == expected


@pytest.mark.asyncio
@pytest.mark.parametrize("extension", ["docx", "xlsx", "pptx"])
async def test_tools_create_write_and_reopen_real_documents(
    cli,
    tmp_path,
    monkeypatch,
    extension,
):
    import qwenpaw.agents.tools.office_tools as office

    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    monkeypatch.setattr(
        office,
        "_resolve_workspace_path",
        lambda path: str(tmp_path / path),
    )
    monkeypatch.setattr(
        office,
        "get_current_workspace_dir",
        lambda: str(tmp_path),
    )

    def unpack(chunk):
        return json.loads(chunk.content[0].text)

    name = "contract." + extension
    created = unpack(await office.office_create_document(name))
    assert created["ok"], created
    parent, kind, props = {
        "docx": (
            "/body",
            "paragraph",
            {"text": "Engine contract 中文\nSecond paragraph"},
        ),
        "xlsx": ("/", "sheet", {"name": "Contract"}),
        "pptx": ("/", "slide", {}),
    }[extension]
    added = unpack(await office.office_add_element(name, parent, kind, props))
    assert added["ok"], added
    if extension == "xlsx":
        added = unpack(
            await office.office_add_element(
                name,
                "/Contract",
                "cell",
                {"ref": "A1", "value": "Engine contract"},
            ),
        )
        assert added["ok"], added
    elif extension == "pptx":
        added = unpack(
            await office.office_add_element(
                name,
                "/slide[1]",
                "shape",
                {"text": "Engine contract"},
            ),
        )
        assert added["ok"], added

    path = tmp_path / name
    cli("close", path)
    with zipfile.ZipFile(path) as package:
        xml = "".join(
            package.read(item).decode("utf-8")
            for item in package.namelist()
            if item.endswith(".xml")
        )
    assert "Engine contract" in xml
    original = path.read_bytes()
    output = tmp_path / (extension + ".html")
    cli("view", path, "html", "-o", output)
    assert "Engine contract" in output.read_text(encoding="utf-8")
    assert path.read_bytes() == original, "Preview must not alter the source"


@pytest.mark.asyncio
@pytest.mark.usefixtures("cli")
async def test_headless_word_pagination_measures_saved_document(
    tmp_path,
    monkeypatch,
):
    """Exercise real CLI output, browser reflow and the agent tool."""
    from docx import Document
    from docx.shared import Cm

    import qwenpaw.agents.tools.office_tools as office

    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    path = tmp_path / "review.docx"
    doc = Document()
    doc.sections[0].header.paragraphs[0].text = "Repeated header"
    doc.add_heading("Review form", level=1)
    for label in ("Project overview", "Manager comments"):
        table = doc.add_table(rows=1, cols=1)
        table.cell(0, 0).text = label
        doc.add_paragraph()
    doc.add_page_break()
    doc.add_heading("Report body", level=1)
    table = doc.add_table(rows=65, cols=1)
    for idx, row in enumerate(table.rows):
        row.height = Cm(1)
        row.cells[0].text = f"Evidence {idx + 1}"
    doc.save(path)
    original = path.read_bytes()
    chunk = await office.office_check_pagination(
        str(path),
        markers=[
            "Manager comments",
            "Report body",
            "Repeated header",
            "Evidence 65",
        ],
    )
    data = json.loads(chunk.content[0].text)
    assert data["ok"], data
    assert not data["native_word_verified"]
    assert data["page_count"] >= 4
    assert data["markers"][0]["pages"] == [1]
    assert data["markers"][1]["at_start"] == [2]
    assert data["markers"][2]["pages"] == []
    assert data["markers"][3]["pages"] == [data["page_count"]]
    first, second = data["pages"][0]["tables"]
    assert first["width_mm"] == second["width_mm"] > 0
    assert first["last_page"] == second["last_page"] == 1
    assert any(
        part["first_page"] < part["last_page"]
        for page in data["pages"]
        for part in page["tables"]
    )
    assert path.read_bytes() == original

    # Reusing the path after a correction must not return the old page map.
    corrected = Document()
    corrected.add_paragraph("One page only")
    corrected.save(path)
    chunk = await office.office_check_pagination(str(path))
    data = json.loads(chunk.content[0].text)
    assert data["ok"] and data["page_count"] == 1, data
    assert data["pages"][0]["first_text"] == "One page only"


@pytest.mark.asyncio
@pytest.mark.usefixtures("cli")
async def test_word_review_reports_schema_and_verifies_table_edits(
    tmp_path,
    monkeypatch,
):
    from docx import Document
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    import qwenpaw.agents.tools.office_tools as office

    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    monkeypatch.setenv("OFFICECLI_NO_AUTO_RESIDENT", "1")
    target = tmp_path / "review-table.docx"
    name = str(target)
    doc = Document()
    doc.add_paragraph("完成验收")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "阶段"
    table.cell(0, 1).text = "结论"
    table.cell(1, 0).text = "测试"
    table.cell(1, 1).text = "等待复核"
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "1")
    first_row = doc.element.body.xpath("./w:tbl/w:tr")[0]
    first_row.get_or_add_trPr().append(header)
    doc.save(target)

    def unpack(chunk):
        return json.loads(chunk.content[0].text)

    broken = unpack(await office.office_validate_document(name))
    assert not broken["ok"] and broken["status"] == "failed", broken
    assert broken["error_code"] == "OFFICE_SCHEMA_INVALID"
    assert any(
        "tblHeader" in item["path"]
        and item["part"] == "/word/document.xml"
        and "w:val" in item["suggestion"]
        for item in broken["diagnostics"]["items"]
    )
    del header.attrib[qn("w:val")]
    doc.save(target)
    original = target.read_bytes()
    outline = unpack(
        await office.office_view_document(name, "outline", table_max_rows=1),
    )
    assert outline["word_tables"]["next_row"] == 2
    more = unpack(
        await office.office_view_document(name, "tables", table_start_row=2),
    )
    assert more["tables"][0]["rows"][0]["cells"][1]["text"] == "等待复核"
    preview = unpack(
        await office.office_replace_text(
            name,
            "等待复核",
            "完成验收",
            preview_only=True,
        ),
    )
    assert preview["change"]["occurrences"] == 1, preview
    assert target.read_bytes() == original

    edited = unpack(
        await office.office_replace_text(
            name,
            "等待复核",
            "完成验收",
            all_matches=False,
        ),
    )
    assert edited["ok"], edited
    assert edited["verification"]["verified_count"] == 1
    assert Document(target).tables[0].cell(1, 1).text == "完成验收"
    final = unpack(
        await office.office_validate_document(
            name,
            required_text=["完成验收"],
        ),
    )
    assert final["ok"] and final["diagnostics"]["status"] == "passed", final
    assert final["content"]["status"] == "passed", final
    assert len(final["content"]["matches"][0]["paths"]) == 2


@pytest.mark.asyncio
async def test_csv_locale_import_persists_numbers(cli, tmp_path, monkeypatch):
    import qwenpaw.agents.tools.office_tools as office

    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    monkeypatch.setattr(
        office,
        "_resolve_workspace_path",
        lambda path: str(tmp_path / path),
    )
    path = tmp_path / "locale.xlsx"
    csv = tmp_path / "values.csv"
    csv.write_text("name;value\npressure;12,5\n", encoding="utf-8")
    cli("create", path)
    chunk = await office.office_import_data(
        "locale.xlsx",
        "/Sheet1",
        str(csv),
        delimiter=";",
        decimal=",",
    )
    result = json.loads(chunk.content[0].text)
    assert result["ok"], result
    cli("close", path)
    with zipfile.ZipFile(path) as package:
        sheet = package.read("xl/worksheets/sheet1.xml").decode()
    assert ">12.5<" in sheet


def test_word_comments_are_present_in_read_only_html(cli, tmp_path):
    from docx import Document

    doc = Document()
    run = doc.add_paragraph("Commented text").runs[0]
    doc.add_comment(run, "Review comment from UGSci", author="Reviewer")
    path = tmp_path / "comments.docx"
    doc.save(path)
    original = path.read_bytes()
    html = tmp_path / "comments.html"
    cli("view", path, "html", "-o", html)
    preview = html.read_text(encoding="utf-8")
    assert "Review comment from UGSci" in preview
    assert "Reviewer" in preview
    assert path.read_bytes() == original


def test_macro_payload_survives_edit_without_execution(cli, tmp_path):
    from docx import Document

    source = tmp_path / "source.docx"
    Document().save(source)
    macro = tmp_path / "preserved.docm"
    payload = b"inert VBA preservation regression fixture"
    with zipfile.ZipFile(source) as original, zipfile.ZipFile(
        macro,
        "w",
    ) as target:
        for item in original.infolist():
            data = original.read(item.filename)
            if item.filename == "[Content_Types].xml":
                data = data.replace(
                    b"application/vnd.openxmlformats-offic"
                    b"edocument.wordprocessingml.document."
                    b"main+xml",
                    b"application/vnd.ms-word.document.macroEnabled.main+xml",
                )
                data = data.replace(
                    b"</Types>",
                    b'<Override PartName="/word/vbaProject'
                    b'.bin" ContentType="application/vnd.m'
                    b's-office.vbaProject"/></Types>',
                )
            if item.filename == "word/_rels/document.xml.rels":
                data = data.replace(
                    b"</Relationships>",
                    b'<Relationship Id="rIdMacro" '
                    b'Type="http://schemas.microsoft.com/o'
                    b'ffice/2006/relationships/vbaProject" '
                    b'Target="vbaProject.bin"/></Relationships>',
                )
            target.writestr(item.filename, data)
        target.writestr("word/vbaProject.bin", payload)
    cli(
        "add",
        macro,
        "/body",
        "--type",
        "paragraph",
        "--prop",
        "text=Macro preservation edit",
    )
    cli("save", macro)
    cli("close", macro)
    with zipfile.ZipFile(macro) as result:
        assert result.read("word/vbaProject.bin") == payload
        assert b"Macro preservation edit" in result.read("word/document.xml")


@pytest.mark.asyncio
@pytest.mark.usefixtures("cli")
async def test_word_form_inspection_uses_real_engine(
    tmp_path,
    monkeypatch,
):
    from docx import Document
    from docx.oxml import parse_xml
    import qwenpaw.agents.tools.office_tools as office

    doc = Document()
    doc.element.body.insert(
        0,
        parse_xml(
            "\n"
            '      <w:sdt xmlns:w="http://schemas.openxmlform'
            'ats.org/wordprocessingml/2006/main">\n'
            "        <w:sdtPr><w:alias "
            'w:val="Company"/><w:tag w:val="company"/><w:id '
            'w:val="123"/><w:text/></w:sdtPr>\n'
            "        <w:sdtContent><w:p><w:r><w:t>Initial "
            "company</w:t></w:r></w:p></w:sdtContent>\n"
            "      </w:sdt>",
        ),
    )
    path = tmp_path / "form.docx"
    doc.save(path)
    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    monkeypatch.setattr(
        office,
        "_resolve_workspace_path",
        lambda value: str(tmp_path / value),
    )
    chunk = await office.office_view_document("form.docx", "forms")
    result = json.loads(chunk.content[0].text)
    assert result["ok"], result
    assert "company" in json.dumps(result).lower()
    assert "Initial company" in json.dumps(result)


@pytest.mark.asyncio
async def test_excel_review_and_range_use_real_engine(
    cli,
    tmp_path,
    monkeypatch,
):
    import qwenpaw.agents.tools.office_tools as office

    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    source = tmp_path / "blank.xlsx"
    cli("create", source)
    cli("close", source)
    # Set the cached formula error and a standalone error explicitly. B4
    # contains the same literal text as D4 but has a different Excel type.
    sheet = """<worksheet
        xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
      <sheetData>
        <row r="1">
          <c r="B1" t="inlineStr"><is><t>AboveRange</t></is></c>
        </row>
        <row r="2">
          <c r="B2" t="inlineStr"><is><t>已知关键词</t></is></c>
          <c r="E2" t="inlineStr"><is><t>RightOfRange</t></is></c>
        </row>
        <row r="3">
          <c r="C3" t="e"><f>1/0</f><v>#DIV/0!</v></c>
        </row>
        <row r="4">
          <c r="B4" t="inlineStr"><is><t>#REF!</t></is></c>
          <c r="D4" t="e"><v>#REF!</v></c>
        </row>
        <row r="5">
          <c r="D5" t="inlineStr"><is><t>LastIncluded</t></is></c>
        </row>
      </sheetData>
    </worksheet>"""
    path = tmp_path / "review.xlsx"
    with zipfile.ZipFile(source) as base, zipfile.ZipFile(path, "w") as out:
        for name in base.namelist():
            data = base.read(name)
            if name == "xl/workbook.xml":
                data = data.replace(b"Sheet1", b"Budget")
            elif name == "xl/worksheets/sheet1.xml":
                data = sheet.encode("utf-8")
            out.writestr(name, data)

    saved = path.read_bytes()
    chunk = await office.office_validate_document(
        str(path),
        required_text=["已知关键词"],
    )
    report = json.loads(chunk.content[0].text)
    assert report["ok"] and report["status"] == "review", report
    assert report["diagnostics"]["status"] == "passed"
    assert report["issues"]["status"] == "review"
    assert any(
        item["path"] == "Budget!C3" and item["level"] == "review"
        for item in report["issues"]["items"]
    ), report["issues"]
    assert report["cell_errors"]["status"] == "review"
    assert {
        (item["path"], item["message"])
        for item in report["cell_errors"]["items"]
    } == {("/Budget/C3", "#DIV/0!"), ("/Budget/D4", "#REF!")}
    assert report["content"]["status"] == "passed"
    assert report["content"]["matches"] == [
        {"text": "已知关键词", "paths": ["/Budget/B2"]},
    ]

    chunk = await office.office_view_document(
        str(path),
        "text",
        cell_range="Budget!B2:D5",
    )
    result = json.loads(chunk.content[0].text)
    assert result["ok"], result
    text = json.dumps(result["data"], ensure_ascii=False)
    assert "已知关键词" in text and "LastIncluded" in text
    assert "AboveRange" not in text and "RightOfRange" not in text
    assert path.read_bytes() == saved


@pytest.mark.asyncio
async def test_powerpoint_review_locates_shape_with_real_engine(
    cli,
    tmp_path,
    monkeypatch,
):
    import qwenpaw.agents.tools.office_tools as office

    monkeypatch.setattr(office, "_officecli_bin", lambda: str(BINARY))
    path = tmp_path / "review.pptx"
    cli("create", path)
    cli("add", path, "/", "--type", "slide", "--prop", "layout=blank")
    # Cross the right edge even if the host has a different default font.
    cli(
        "add",
        path,
        "/slide[1]",
        "--type",
        "shape",
        "--prop",
        "text=已知关键词 {{项目单位}}",
        "--prop",
        "x=32cm",
        "--prop",
        "y=2cm",
        "--prop",
        "width=8cm",
        "--prop",
        "height=2cm",
    )
    cli("save", path)
    cli("close", path)
    saved = path.read_bytes()
    chunk = await office.office_validate_document(
        str(path),
        required_text=["已知关键词"],
    )
    report = json.loads(chunk.content[0].text)
    assert report["ok"] and report["status"] == "review", report
    assert report["diagnostics"]["status"] == "passed"
    assert report["issues"]["status"] == "review", report["issues"]
    content = report["content"]
    assert content["status"] == "review"
    (placeholder,) = content["placeholders"]
    assert placeholder["marker"] == "{{项目单位}}"
    shape = placeholder["path"]
    assert shape.startswith("/slide[1]/shape[")
    assert content["matches"] == [{"text": "已知关键词", "paths": [shape]}]
    assert any(
        item["path"] == shape and item["level"] == "review"
        for item in report["issues"]["items"]
    ), report["issues"]
    assert path.read_bytes() == saved
