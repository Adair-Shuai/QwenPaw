# -*- coding: utf-8 -*-
"""Check downloaded packages against a real, owner-scoped local search."""

import io
from uuid import uuid4
from xml.etree import ElementTree
from zipfile import ZipFile

import pytest

from plugins.bundle.uno.core.mission_exports import export_mission
from plugins.bundle.uno.core.mission_models import Mission
from plugins.bundle.uno.core.watch_loop import WatchMonitor


async def _create(console):
    api = console.api
    console.app.state.uno_watch_monitor = WatchMonitor()
    settings = (await api.get("overview")).json()
    assert settings["missions_enabled"]
    key = uuid4().hex
    response = await api.post(
        "missions",
        json={
            "request_id": key,
            "scope_revision": settings["scope_revision"],
            "goal": "核实岩心记录 <A&B>",
            "steps": [
                {"kind": "research", "agent_id": "", "instruction": "岩心"},
            ],
        },
    )
    assert response.status_code == 200, response.text
    result = (await api.get(f"missions/{key}")).json()
    assert result["status"] == "completed", result
    return result


def _contents(data, part):
    with ZipFile(io.BytesIO(data)) as package:
        assert not package.testzip()
        assert part in package.namelist()
        trees = [
            ElementTree.fromstring(package.read(name))
            for name in package.namelist()
            if name.endswith((".xml", ".rels"))
        ]
    assert all(
        element.get("TargetMode") != "External"
        for tree in trees
        for element in tree.iter()
    )
    return "".join("".join(tree.itertext()) for tree in trees)


@pytest.mark.parametrize(
    "extension,part",
    [
        ("md", None),
        ("docx", "word/document.xml"),
        ("pptx", "ppt/presentation.xml"),
        ("xlsx", "xl/workbook.xml"),
    ],
)
async def test_downloads_checked_mission_files(console, extension, part):
    row = await _create(console)
    path = f"missions/{row['id']}/export/{extension}"
    response = await console.api.get(path, params={"version": row["version"]})
    assert response.status_code == 200, response.text[:100]
    assert response.headers["X-Uno-Job"] == row["id"]
    assert response.headers["X-Uno-Scope"] == row["scope_revision"]
    assert response.headers["Cache-Control"] == "no-store"
    assert extension in response.headers["Content-Disposition"]
    body = _contents(response.content, part) if part else response.text
    assert "核实岩心记录" in body and "18%" in body
    assert "secret-of-stranger" not in body
    assert all(
        item["message_id"] in body
        for item in row["steps"][0]["items"]
        if item["kind"] == "message"
    )
    response = await console.api.get(
        path,
        params={"version": row["version"] - 1},
    )
    assert response.status_code == 409
    assert "18%" not in response.text
    console.profiles["lab"].enabled = False
    revoked = await console.api.get(path, params={"version": row["version"]})
    assert revoked.status_code in {404, 409}
    assert "18%" not in revoked.text


async def test_office_export_keeps_text_inert_and_paginates(console):
    job = Mission.model_validate(await _create(console))
    job.steps[0].output = (
        '=HYPERLINK("example","open")\n' + "岩心记录\n" * 64 + "结束"
    )
    xlsx, _ = export_mission(job, "xlsx")
    with ZipFile(io.BytesIO(xlsx)) as package:
        sheet = ElementTree.fromstring(
            package.read("xl/worksheets/sheet2.xml"),
        )
        assert not sheet.findall(".//{*}f")
        assert all(not text.attrib for text in sheet.findall(".//{*}is/{*}t"))
        assert "=HYPERLINK" in "".join(sheet.itertext())
    pptx, _ = export_mission(job, "pptx")
    with ZipFile(io.BytesIO(pptx)) as package:
        slides = [
            k for k in package.namelist() if k.startswith("ppt/slides/slide")
        ]
        assert len(slides) > 7
        assert "结束" in "".join(package.read(k).decode() for k in slides)
