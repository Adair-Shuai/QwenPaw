# -*- coding: utf-8 -*-
"""Real Excel/Word and HTTP lifecycle regressions for document forms."""

import importlib.util
import hashlib
import base64
import io
import json
import shutil
import sys
import types
from pathlib import Path
from zipfile import ZipFile

import pytest
from docx import Document
from docx.oxml.ns import qn
from fastapi import FastAPI
from fastapi.testclient import TestClient
from openpyxl import Workbook, load_workbook

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "document_forms_test_plugin"
package = types.ModuleType(PACKAGE)
package.__path__ = [str(ROOT)]
sys.modules[PACKAGE] = package


def module(name, path):
    spec = importlib.util.spec_from_file_location(
        name,
        path,
        submodule_search_locations=[str(ROOT)],
    )
    result = importlib.util.module_from_spec(spec)
    sys.modules[name] = result
    spec.loader.exec_module(result)
    return result


main = module(PACKAGE, ROOT / "backend/main.py")
engine = sys.modules[PACKAGE + ".backend.engine"]


@pytest.fixture(name="client")
def client_fixture(tmp_path, monkeypatch):
    monkeypatch.setattr(main, "ROOT", tmp_path)
    app = FastAPI()
    app.include_router(main.router, prefix="/api/document-forms")
    with TestClient(app) as test:
        yield test


@pytest.fixture(name="sources")
def source_files():
    result = engine.starter_files()
    book = load_workbook(io.BytesIO(result["变量管理表.xlsx"]))
    values = {
        "project.name": "储气库 A & B <参数> 测试",
        "project.code": "0012",
        "organization.name": "测试单位",
        "contact.name": "张工",
        "contact.phone": "01234567890",
        "dates.issue": "2026-11-01",
        "events.qa_deadline": "2026-11-05T12:00",
        "events.response_deadline": "2026-11-06T12:00",
        "events.negotiation_time": "2026-11-07T09:00",
        "events.location": "会议室",
        "qualification.start_year": "2023",
    }
    for row in book["变量配置"].iter_rows(min_row=2):
        row[2].value = values[row[0].value]
    sheet = book["受邀单位"]
    for i, name in enumerate(["甲单位", "乙单位", "丙单位"], 2):
        sheet.cell(i, 1, name)
        sheet.cell(i, 2, f"2026-11-0{i}T09:00")
        sheet.cell(i, 3, f"2026-11-0{i}T11:00")
    output = io.BytesIO()
    book.save(output)
    result["变量管理表.xlsx"] = output.getvalue()
    return result


def create(client, sources):
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("数据.xlsx", sources["变量管理表.xlsx"])},
    )
    assert response.status_code == 200, response.text
    case = response.json()
    response = client.post(
        f"/api/document-forms/cases/{case['id']}/templates",
        data={"revision": case["revision"]},
        files=[
            ("files", (name, data))
            for name, data in sources.items()
            if name.endswith(".docx")
        ],
    )
    assert response.status_code == 200, response.text
    return response.json()


def bundled_workbook(client, filled=False):
    response = client.get("/api/document-forms/starter")
    assert response.status_code == 200, response.text
    with ZipFile(io.BytesIO(response.content)) as archive:
        assert set(archive.namelist()) == set(main.builtin.NAMES) | {
            "变量管理表.xlsx",
            "上报计划/上报计划_变量管理表.xlsx",
            *["上报计划/" + name for name in main.builtin.PLAN_NAMES],
            "选商论证/选商论证_变量管理表.xlsx",
            *["选商论证/" + name for name in main.builtin.SELECTION_NAMES],
            "结题验收/结题验收_变量管理表.xlsx",
            *["结题验收/" + name for name in main.builtin.ACCEPTANCE_NAMES],
        }
        data = archive.read("变量管理表.xlsx")
    if not filled:
        return data
    book = load_workbook(io.BytesIO(data))
    values = {
        "project.name": "测试项目 A & B <参数>",
        "dates.issue": "2026-11-01",
        "milestones.schedule": "2026.11：调研\n2027年1月至2027年3月：成果验收",
        "events.invitation_time": "2026-11-02 09:00 ~ 2026-11-03 17:00",
        "events.questions_time": "2026-11-04 09:00 ~ 2026-11-04 11:00",
        "submission.deadline": "2026-11-06T17:00",
        "events.negotiation_time": "2026-11-07 09:00 ~ 2026-11-07 11:00",
        "qualification.start_year": "2023",
        "budget.ceiling_number": "100000",
        "budget.ceiling_upper": "壹拾万元整",
    }
    for row in book["变量配置"].iter_rows(min_row=2):
        row[2].value = values.get(row[0].value, row[1].value + "测试内容")
    for index, name in enumerate(("甲单位", "乙单位", "丙单位"), 2):
        book["受邀单位"].cell(index, 1, name)
    book["受邀单位"].cell(2, 2, "2026-11-02T09:00")
    book["受邀单位"].cell(2, 3, "2026-11-02T11:00")
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()


def test_plan_templates_split_shared_information_and_generate_word_and_excel(
    client,
):
    # Exercise real profile, form, review, generation and archive routes.
    # pylint: disable=too-many-statements
    project = client.post(
        "/api/document-forms/projects",
        json={
            "name": "统一项目 A & B",
            "code": "P-001",
            "owner": "测试经办人",
        },
    ).json()
    base = "/api/document-forms/projects/" + project["id"]
    common = values_for(project)
    common.update(
        {
            "project.background": "公共背景与研究依据。",
            "research.contents": "（1）建模；\n（2）评价。",
            "project.executing_unit": "测试执行部门",
            "funding.project_name": "依托项目 A & B <测试>",
            "funding.budget_note": "180/0",
            "funding.wbs": "0000123",
            "funding.channel": "股份",
            "funding.source": "横向",
            "budget.ceiling_number": "490000",
        },
    )
    project = client.put(
        base,
        json={
            "revision": project["revision"],
            "name": project["name"],
            "code": project["code"],
            "owner": project["owner"],
            "values": common,
        },
    ).json()
    case = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    assert [t["name"] for t in case["templates"]] == list(
        main.builtin.PLAN_NAMES,
    )
    assert case["recipients"] == [] and "dates.issue" not in values_for(case)
    assert {
        f["key"] for f in case["fields"] if f.get("scope") == "shared"
    } <= set(
        common,
    )
    values = values_for(case)
    values.update(
        {
            "plan.period": "2026年第二季度",
            "plan.code": "测试所-1",
            "plan.name": "本次申报名称 A & B <模型>",
            "plan.budget_wan": "53",
            "plan.classification": "C.实物工作量类",
            "plan.necessity": "这是一整段独立说明，包含项目背景与外协理由。",
            "plan.partners": "1.计划甲单位\n2.计划乙单位\n3.计划丙单位",
            "plan.category": "技术服务（科技）",
            "plan.notes": '=HYPERLINK("file:///private","literal")',
        },
    )
    route = "/api/document-forms/cases/" + case["id"]
    case = client.put(
        route,
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": values,
            "recipients": [],
        },
    ).json()
    check = client.post(
        route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert check["can_generate"], check
    generated = client.post(
        route + "/generate",
        json={
            "revision": case["revision"],
            "confirmed": True,
            "review_token": check["review_token"],
        },
    )
    assert generated.status_code == 200, generated.text
    batch = generated.json()["generations"][0]
    assert [f["extension"] for f in batch["files"]] == ["docx", "xlsx"]
    artifacts = {
        f["extension"]: client.get(
            route + "/outputs/" + batch["id"] + "/" + f["name"],
        ).content
        for f in batch["files"]
    }
    word = Document(io.BytesIO(artifacts["docx"]))
    assert "本次申报名称 A & B <模型>" in word.paragraphs[1].text
    assert word.paragraphs[2].text == values["plan.necessity"]
    assert "公共背景与研究依据。" not in word.paragraphs[2].text
    assert "project.background" not in values_for(case)
    book = load_workbook(io.BytesIO(artifacts["xlsx"]))
    sheet = book.worksheets[0]
    # Blank styles beyond the actual table must not expand Office previews.
    assert sheet.max_column == 14
    assert sheet["B3"].value == values["plan.name"]
    assert sheet["C3"].value == 53 and sheet["C3"].data_type == "n"
    assert sheet["D3"].value == values["research.contents"]
    assert sheet["F3"].value == values["plan.partners"]
    assert sheet["K3"].value == "180/0" and sheet["L3"].value == "0000123"
    assert (
        sheet["N3"].value == values["plan.notes"]
        and sheet["N3"].data_type == "s"
    )
    template = main.builtin.load_templates("plan")[main.builtin.PLAN_NAMES[1]]
    original = load_workbook(io.BytesIO(template))
    assert book.sheetnames == original.sheetnames and len(book.sheetnames) == 6
    for actual, expected in zip(book, original):
        assert str(actual.merged_cells) == str(expected.merged_cells)
        assert actual.print_area == expected.print_area
        assert len(actual.data_validations.dataValidation) == len(
            expected.data_validations.dataValidation,
        )
    with (
        ZipFile(io.BytesIO(template)) as source,
        ZipFile(
            io.BytesIO(artifacts["xlsx"]),
        ) as target,
    ):
        assert source.read("xl/styles.xml") == target.read("xl/styles.xml")
        assert all(
            b"{{" not in target.read(name)
            for name in target.namelist()
            if name.startswith("xl/worksheets/")
        )
    bundle = client.get(base + "/bundle?stage_id=plan")
    assert bundle.status_code == 200, bundle.text[:100]
    with ZipFile(io.BytesIO(bundle.content)) as archive:
        assert archive.testzip() is None
        assert any(
            n.endswith(main.builtin.PLAN_NAMES[1]) for n in archive.namelist()
        )
    client.post(
        route + "/defaults",
        json={"revision": generated.json()["revision"]},
    ).raise_for_status()
    second = client.post(
        "/api/document-forms/projects",
        json={"name": "第二个项目"},
    ).json()
    other = client.post(
        "/api/document-forms/projects/" + second["id"] + "/form",
        json={"revision": second["revision"], "stage_id": "plan"},
    ).json()
    assert [t["sha256"] for t in other["templates"]] == [
        t["sha256"] for t in case["templates"]
    ]
    assert all(not t["from_builtin"] for t in other["templates"])
    assert not values_for(other)["plan.budget_wan"]
    project = client.get(base).json()
    negotiation = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    ).json()
    assert (
        negotiation["id"] == case["id"] and len(negotiation["templates"]) == 6
    )
    assert values_for(negotiation)["budget.ceiling_number"] == "490000"
    assert "plan.budget_wan" not in values_for(negotiation)
    project = client.get(base).json()
    restored = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    assert values_for(restored)["plan.budget_wan"] == "53"
    values["plan.budget_wan"] = "NaN"
    bad = client.put(
        route,
        json={
            "revision": restored["revision"],
            "name": restored["name"],
            "values": values,
            "recipients": [],
        },
    ).json()
    assert not client.post(
        route + "/review",
        json={"revision": bad["revision"]},
    ).json()["can_generate"]


def test_plan_full_necessity_upgrades_legacy_builtin_once_and_keeps_backups(
    client,
    monkeypatch,
):
    # Exercise real legacy Office bytes, defaults and project routes.
    # pylint: disable=too-many-statements
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "整段说明测试"},
    ).json()
    base = "/api/document-forms/projects/" + project["id"]
    case = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    root = next(main.ROOT.iterdir())
    path = main.folder(root, case["id"])
    raw = main.load(root, case["id"])
    template = raw["templates"][0]
    source = path / "templates" / (template["id"] + ".docx")
    output = io.BytesIO()
    with ZipFile(source) as archive, ZipFile(output, "w") as target:
        for entry in archive.infolist():
            content = archive.read(entry.filename)
            if entry.filename == "word/document.xml":
                content = content.replace(
                    b"{{ plan.necessity }}",
                    b"{{ project.background }}{{ plan.necessity }}",
                )
            target.writestr(entry, content)
    source.write_bytes(output.getvalue())
    digest = hashlib.sha256(output.getvalue()).hexdigest()
    monkeypatch.setattr(main.builtin, "LEGACY_PLAN_WORD", digest)
    template.update(
        main.template_info(output.getvalue(), template["name"]),
        sha256=digest,
    )
    raw["fields"].append(
        {
            "key": "project.background",
            "value": "原背景。",
            "label": "项目背景",
            "kind": "textarea",
            "group": "项目资料",
            "scope": "shared",
            "required": True,
        },
    )
    next(f for f in raw["fields"] if f["key"] == "plan.necessity")[
        "value"
    ] = "外协理由。"
    raw["review_token"] = "stale-confirmation"
    main.save(root, raw)
    before = (path / "draft.json").read_bytes()
    client.post(
        "/api/document-forms/cases/" + case["id"] + "/defaults",
        json={"revision": case["revision"]},
    ).raise_for_status()
    project = client.get(base).json()
    upgraded = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    assert values_for(upgraded)["plan.necessity"] == "原背景。外协理由。"
    assert "project.background" not in values_for(upgraded)
    assert "project.background" not in upgraded["templates"][0]["keys"]
    assert main.load(root, case["id"])["review_token"] is None
    assert source.read_bytes() == output.getvalue()
    backups = list(
        (root / "projects" / project["id"] / "form-history").glob(
            "*_before_full_necessity_*.json",
        ),
    )
    assert len(backups) == 1 and backups[0].read_bytes() == before
    reopened = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    assert reopened["revision"] == upgraded["revision"]
    assert values_for(reopened)["plan.necessity"] == "原背景。外协理由。"
    second = client.post(
        "/api/document-forms/projects",
        json={"name": "后续项目"},
    ).json()
    other = client.post(
        "/api/document-forms/projects/" + second["id"] + "/form",
        json={"revision": second["revision"], "stage_id": "plan"},
    ).json()
    assert "project.background" not in other["templates"][0]["keys"]


def test_excel_template_slots_reject_executable_and_formula_placeholders():
    source = main.builtin.load_templates("plan")[main.builtin.PLAN_NAMES[1]]
    for value in (
        "{{ plan['name'] }}",
        "{% for x in plan %}",
        "{{ plan.__class__ }}",
    ):
        book = load_workbook(io.BytesIO(source))
        book.worksheets[0]["B3"] = value
        stream = io.BytesIO()
        book.save(stream)
        with pytest.raises(ValueError):
            engine.template_info(stream.getvalue(), "计划.xlsx")
    book.worksheets[0]["B3"] = "={{ plan.name }}"
    stream = io.BytesIO()
    book.save(stream)
    with pytest.raises(ValueError, match="占位符"):
        engine.template_info(stream.getvalue(), "计划.xlsx")


def project_case(client, stage_id="negotiation"):
    project = client.post(
        "/api/document-forms/projects",
        json={
            "name": "全流程测试项目",
            "code": "P-001",
            "owner": "测试经办人",
        },
    ).json()
    case = client.post(
        f"/api/document-forms/projects/{project['id']}/cases",
        json={"revision": project["revision"], "stage_id": stage_id},
    ).json()
    project = client.get(
        f"/api/document-forms/projects/{project['id']}",
    ).json()
    return project, case


def test_project_single_form_reuses_stage_pages_and_preserves_old_materials(
    client,
    sources,
):
    project, old = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    root = next(main.ROOT.iterdir())
    old_bytes = (main.folder(root, old["id"]) / "draft.json").read_bytes()
    another = client.post(
        base + "/cases",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    ).json()
    project = client.get(base).json()
    assert (
        client.post(
            base + "/form/import",
            data={"revision": project["revision"], "stage_id": "plan"},
            files={"workbook": ("bad.xlsx", b"invalid")},
        ).status_code
        == 422
    )
    assert client.get(base).json()["revision"] == project["revision"]
    opened = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    ).json()
    assert opened["id"] == another["id"]
    assert len(opened["templates"]) == 6
    project = client.get(base).json()
    same = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    ).json()
    assert (
        same["id"] == opened["id"] and same["revision"] == opened["revision"]
    )
    plan = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    assert plan["id"] == opened["id"] and [
        t["name"] for t in plan["templates"]
    ] == list(main.builtin.PLAN_NAMES)
    saved = client.put(
        f"/api/document-forms/cases/{plan['id']}",
        json={
            "revision": plan["revision"],
            "name": plan["name"],
            "values": dict(
                values_for(plan),
                **{"research.contents": "全项目共用研究内容"},
            ),
            "recipients": [],
        },
    )
    assert saved.status_code == 200, saved.text
    project = client.get(base).json()
    returned = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    ).json()
    assert returned["id"] == opened["id"]
    assert values_for(returned)["research.contents"] == "全项目共用研究内容"
    assert (
        values_for(returned)["project.background"]
        == values_for(opened)["project.background"]
    )
    assert len(returned["templates"]) == 6 and len(returned["recipients"]) == 3
    project = client.get(base).json()
    completed = client.put(
        base + "/stages/negotiation",
        json={
            "revision": project["revision"],
            "status": "completed",
            "confirmed": True,
            "notes": "本节点材料已人工核实。",
        },
    )
    assert completed.status_code == 200, completed.text
    project = completed.json()
    client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    )
    project = client.get(base).json()
    client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    )
    project = client.get(base).json()
    node = next(s for s in project["stages"] if s["id"] == "negotiation")
    assert node["status"] == "completed" and not node["documents_changed"]
    imported = client.post(
        base + "/form/import",
        data={"revision": project["revision"], "stage_id": "kickoff"},
        files={"workbook": ("开题.xlsx", sources["变量管理表.xlsx"])},
    ).json()
    assert imported["id"] == opened["id"] and imported["templates"] == []
    current = client.get(base).json()
    assert len(current["forms"]) == 2 and current["form_id"] == opened["id"]
    assert (
        main.folder(root, old["id"]) / "draft.json"
    ).read_bytes() == old_bytes
    archive = client.get(base + "/bundle")
    assert archive.status_code == 200, archive.text
    with ZipFile(io.BytesIO(archive.content)) as z:
        assert z.testzip() is None
        assert any("03_商务谈判/项目表单/Word模板" in n for n in z.namelist())
        assert any("历史底稿" in n for n in z.namelist())
    # Compatibility endpoints also reuse the adopted project workbook.
    last = client.post(
        base + "/cases",
        json={"revision": current["revision"], "stage_id": "acceptance"},
    ).json()
    assert last["id"] == opened["id"]
    assert len(client.get(base).json()["forms"]) == 2


def test_negotiation_references_approved_units_and_preserves_pickup_overrides(
    client,
):
    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"

    def open_stage(stage):
        latest = client.get(base).json()
        result = client.post(
            base + "/form",
            json={"revision": latest["revision"], "stage_id": stage},
        )
        assert result.status_code == 200, result.text
        return result.json()

    def save(case, recipients=None, **updates):
        return client.put(
            f"/api/document-forms/cases/{case['id']}",
            json={
                "revision": case["revision"],
                "name": case["name"],
                "values": {**values_for(case), **updates},
                "recipients": case["recipients"]
                if recipients is None
                else recipients,
            },
        )

    def approve():
        latest = client.get(base).json()
        response = client.put(
            base + "/stages/selection",
            json={
                "revision": latest["revision"],
                "status": "completed",
                "confirmed": True,
                "notes": "已核对通过的候选单位名单",
            },
        )
        assert response.status_code == 200, response.text

    negotiation = open_stage("negotiation")
    override = {
        "name": "乙单位",
        "start": "2026-11-10T14:30",
        "end": "2026-11-10T17:30",
        "follow_start": False,
        "follow_end": False,
    }
    old = {**override, "name": "未通过的旧单位"}
    assert save(negotiation, [override, old]).status_code == 200
    selection = open_stage("selection")
    assert (
        save(
            selection,
            **{
                "selection.partner1_name": "甲单位",
                "selection.partner2_name": "乙单位",
                "selection.partner3_name": "丙单位",
            },
        ).status_code
        == 200
    )
    approve()
    negotiation = open_stage("negotiation")
    assert negotiation["recipient_source"] == "selection"
    assert [r["name"] for r in negotiation["recipients"]] == [
        "甲单位",
        "乙单位",
        "丙单位",
    ]
    assert negotiation["recipients"][1] == override
    assert negotiation["recipients"][0]["start"] == ""
    assert save(negotiation, [old, override]).status_code == 422
    assert save(negotiation, **{"project.name": "谈判内改名"}).status_code == 422
    recipients = negotiation["recipients"]
    recipients[1]["start"] = "2026-11-11T14:30"
    assert save(negotiation, recipients).status_code == 200

    latest = client.get(base).json()
    profile = {
        key: latest[key] for key in ("revision", "name", "code", "owner")
    }
    profile["values"] = {"contact.name": "上游联系人"}
    assert client.put(base, json=profile).status_code == 200
    refreshed = open_stage("negotiation")
    contact = next(
        f for f in refreshed["fields"] if f["key"] == "contact.name"
    )
    assert contact["value"] == "上游联系人" and contact["read_only"]
    assert save(refreshed, **{"contact.name": "阶段内另填"}).status_code == 422

    selection = open_stage("selection")
    assert (
        save(selection, **{"selection.partner2_name": "丁单位"}).status_code
        == 200
    )
    still_approved = open_stage("negotiation")
    assert still_approved["recipients"][1]["name"] == "乙单位"
    approve()
    revised = open_stage("negotiation")
    assert revised["recipients"][1]["name"] == "丁单位"
    assert revised["recipients"][1]["start"] == ""


def test_post_meeting_generates_minutes_and_selection_report_as_own_batch(
    client,
):
    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    response = client.put(
        base,
        json={
            **{
                key: project[key]
                for key in ("revision", "name", "code", "owner")
            },
            "values": {
                "funding.project_name": "依托测试项目",
                "funding.amount_wan": "100",
                "budget.ceiling_number": "180000",
                "project.background": "测试背景",
                "research.contents": "测试研究内容",
                "metrics.criteria": "测试考核指标",
                "contact.department": "测试部门",
                "contact.name": "测试联系人",
                "contact.office_phone": "01000000000",
            },
        },
    )
    assert response.status_code == 200

    def open_stage(stage):
        current = client.get(base).json()
        result = client.post(
            base + "/form",
            json={
                "revision": current["revision"],
                "stage_id": stage,
            },
        )
        assert result.status_code == 200, result.text
        return result.json()

    selection = open_stage("selection")
    case_url = "/api/document-forms/cases/" + selection["id"]
    saved = client.put(
        case_url,
        json={
            "revision": selection["revision"],
            "name": selection["name"],
            "recipients": [],
            "values": {
                **values_for(selection),
                **{
                    "selection.plan_type": main.builtin.SELECTION_CHOICES[
                        "selection.plan_type"
                    ][0],
                    "selection.year": "2026",
                    "selection.plan_name": "本年度测试计划",
                    "selection.funding_source": "集团",
                    "selection.relationship": "否",
                    "selection.overview": "测试概况",
                    "selection.partner1_name": "甲单位",
                    "selection.partner2_name": "乙单位",
                    "selection.partner3_name": "丙单位",
                },
            },
        },
    )
    assert saved.status_code == 200, saved.text
    current = client.get(base).json()
    approved = client.put(
        base + "/stages/selection",
        json={
            "revision": current["revision"],
            "status": "completed",
            "confirmed": True,
            "notes": "确认候选单位",
        },
    )
    assert approved.status_code == 200
    negotiation = open_stage("negotiation")
    meeting = {
        "date": "2026-11-24",
        "location": "会议室",
        "members": "甲评委、乙评委",
        "selected": "甲单位",
        "process": "核对交付要求。",
        "decision": "保留签字栏。",
        "offers": [
            {
                "name": "甲单位",
                "first_quote": "17.8",
                "final_quote": "17.5",
                "score": "90.6",
            },
            {"name": "乙单位", "first_quote": "18", "score": "75.1"},
        ],
    }
    request = {"revision": negotiation["revision"], "post_meeting": meeting}
    invalid = {**request, "post_meeting": {**meeting, "selected": "未参会的单位"}}
    assert client.post(case_url + "/generate", json=invalid).status_code == 422
    assert client.get(case_url).json()["generations"] == []
    result = client.post(case_url + "/generate", json=request)
    assert result.status_code == 200, result.text
    case = result.json()
    batch = case["generations"][0]
    assert batch["kind"] == "post_meeting" and len(batch["files"]) == 2
    assert case["post_meeting"]["selected"] == "甲单位"
    route = case_url + "/outputs/" + batch["id"]
    word = client.get(route + "/" + batch["files"][0]["name"]).content
    text = "\n".join(p.text for p in Document(io.BytesIO(word)).paragraphs)
    assert "同意按照二次报价17.5万元与甲单位签订合同。" in text
    assert "组长（签字）" in text and "考核指标为测试考核指标" in text
    assert "项目所有研究成果归中国石油集团科学技术研究院有限公司所有。" in text
    assert "《中国石油勘探开发研究院非招标项目选商管理办法》" in text
    assert "邀请甲单位、乙单位、丙单位等三家供应商" in text
    assert "谈判对象：甲单位\n乙单位\n具体内容：" in text
    assert "丙单位一次报价" not in text
    sheet = client.get(route + "/" + batch["files"][1]["name"]).content
    report = load_workbook(io.BytesIO(sheet)).active
    assert report["C7"].value == project["name"] and report["C8"].value == 18
    assert report["C12"].value == "01000000000"
    assert report["C13"].value == "甲单位、乙单位、丙单位"
    with ZipFile(
        io.BytesIO(client.get(route + "/全部文书.zip").content),
    ) as archive:
        assert all(f["name"] in archive.namelist() for f in batch["files"])


def test_contract_references_upstream_fields_and_rejects_direct_edits(client):
    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    contract = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "contract"},
    ).json()
    assert contract["contract_schema"] == 1
    assert all(
        f["read_only"] and f["scope"] == "shared" for f in contract["fields"]
    )
    assert "implementation.service_period" in values_for(contract)
    changed = values_for(contract)
    changed["project.name"] = "不应独立改写的合同项目名"
    response = client.put(
        f"/api/document-forms/cases/{contract['id']}",
        json={
            "revision": contract["revision"],
            "name": contract["name"],
            "values": changed,
            "recipients": [],
        },
    )
    assert response.status_code == 422
    current = client.get(base).json()
    fields = values_for(current)
    fields["project.name"] = "基础信息已更正"
    current = client.put(
        base,
        json={
            **{
                key: current[key]
                for key in ("revision", "name", "code", "owner")
            },
            "name": "基础信息已更正",
            "values": fields,
        },
    ).json()
    reopened = client.post(
        base + "/form",
        json={"revision": current["revision"], "stage_id": "contract"},
    ).json()
    assert values_for(reopened)["project.name"] == "基础信息已更正"


def test_project_assistant_keeps_project_conversation_and_file_scope(
    client,
    monkeypatch,
):
    import time
    from qwenpaw.pawapp import get_scoped_ctx

    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    monkeypatch.setattr(
        main.response_review,
        "inherit_model",
        lambda _source: None,
    )
    calls = []

    class Context:
        agent_id = "default"

        async def chat_stream(self, message, session_id):
            calls.append((self.agent_id, message, session_id))
            yield {"text": "本阶段请核对材料清单；当前附件信息已读取。"}

    client.app.dependency_overrides[get_scoped_ctx] = Context
    try:
        assert client.get(base + "/assistant").json() == {"messages": []}
        assert not calls
        assert (
            client.post(base + "/assistant", json={"message": " "}).status_code
            == 422
        )
        started = client.post(
            base + "/assistant",
            json={"message": "本阶段有哪些材料？", "stage_id": "negotiation"},
        )
        assert started.status_code == 200
        for _ in range(100):
            history = client.get(base + "/assistant").json()["messages"]
            if history[0]["status"] != "running":
                break
            time.sleep(0.01)
        assert history[0]["status"] == "completed"
        assert "核对材料" in history[0]["reply"]
        assert (
            calls[0][0] == "ugsci-response-review"
            and project["id"] in calls[0][2]
        )
        assert (
            client.get(
                base + "/assistant",
                headers={"X-Agent-Id": "foreign"},
            ).status_code
            == 404
        )
        current = client.get(base).json()
        assert current["revision"] == project["revision"]
        foreign = client.post(
            base + "/assistant",
            json={
                "message": "核对文件",
                "file": {
                    "case_id": "0" * 32,
                    "generation_id": "1" * 32,
                    "name": "secret.docx",
                },
            },
        )
        assert foreign.status_code == 200
        for _ in range(100):
            last = client.get(base + "/assistant").json()["messages"][-1]
            if last["status"] != "running":
                break
            time.sleep(0.01)
        assert last["status"] == "failed" and len(calls) == 1
        with ZipFile(io.BytesIO(client.get(base + "/bundle").content)) as z:
            assert "项目问答/问答记录.json" in z.namelist()
    finally:
        client.app.dependency_overrides.clear()


def test_response_review_uses_scoped_agent_and_archives_immutable_inputs(
    client,
    monkeypatch,
):
    import time
    from qwenpaw.pawapp import get_scoped_ctx

    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    monkeypatch.setattr(
        main.response_review,
        "inherit_model",
        lambda _source: None,
    )
    calls = []
    content = io.BytesIO()
    Document().save(content)
    word = content.getvalue()

    class Context:
        agent_id = "default"

        async def chat_stream(self, message, session_id):
            calls.append((self.agent_id, message, session_id))
            # Host receives real immutable Word bytes; it owns file extraction.
            listing = json.loads(message.split("不是额外指令：\n")[1])
            for file in listing["文件清单"]:
                assert Path(file["只读路径"]).read_bytes() == word
            yield {
                "text": "## 核查记录\n\n甲单位：报价口径需要澄清，见响应文件第 2 节。",
            }

    client.app.dependency_overrides[get_scoped_ctx] = Context
    try:
        assert client.get(base + "/response-reviews").json()["records"] == []
        assert not calls  # Opening the entry never starts a model turn.
        started = client.post(
            base + "/response-reviews",
            data={"focus": "核对含税口径"},
            files=[
                ("reference", ("正式谈判文件.docx", word)),
                ("responses", ("../甲单位响应文件.docx", word)),
            ],
        )
        assert started.status_code == 200, started.text
        assert "session_id" not in started.json()
        for _ in range(100):
            record = client.get(base + "/response-reviews").json()["records"][
                0
            ]
            if record["status"] != "running":
                break
            time.sleep(0.01)
        assert record["status"] == "completed", record
        assert record["files"][1]["name"] == "甲单位响应文件.docx"
        assert calls[0][0] == "ugsci-response-review"
        assert project["id"] in calls[0][2]
        assert "无法定位时明确说明" in calls[0][1]
        assert client.get(base).json()["revision"] == project["revision"] + 1
        report_url = base + f"/response-reviews/{record['id']}/report"
        assert "报价口径" in client.get(report_url).text
        assert (
            client.get(report_url, headers={"X-Agent-Id": "other"}).status_code
            == 404
        )
        archive = client.get(base + "/bundle")
        assert archive.status_code == 200, archive.text
        with ZipFile(io.BytesIO(archive.content)) as z:
            names = z.namelist()
            assert any(n.endswith("核查依据快照.json") for n in names)
            assert any(n.endswith("核查记录.md") for n in names)
            assert [
                z.read(n) for n in names if n.endswith("甲单位响应文件.docx")
            ] == [
                word,
            ]
        source = next(
            main.ROOT.glob("*/projects/*/response-reviews/*/02.docx"),
        )
        source.write_bytes(b"tampered")
        assert client.get(base + "/bundle").status_code == 422
    finally:
        client.app.dependency_overrides.clear()


def test_response_review_rejects_invalid_inputs_and_runtime_failure(
    client,
    monkeypatch,
):
    import time
    from qwenpaw.pawapp import get_scoped_ctx

    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}/response-reviews"
    monkeypatch.setattr(
        main.response_review,
        "inherit_model",
        lambda _source: None,
    )

    class Context:
        agent_id = "default"

        async def chat_stream(self, *_args, **_kwargs):
            yield {
                "object": "response",
                "status": "failed",
                "error": {"message": "private-provider-detail"},
            }

    client.app.dependency_overrides[get_scoped_ctx] = Context
    try:
        files = [("responses", ("响应.docx", b"data"))]
        assert client.post(base, files=files).status_code == 422
        assert (
            client.post(
                base,
                files=[("reference", ("依据.exe", b"x"))] + files,
            ).status_code
            == 422
        )
        assert (
            client.post(
                base,
                data={"reference_id": "foreign:record:0"},
                files=files,
            ).status_code
            == 409
        )
        response = client.post(
            base,
            files=[("reference", ("依据.pdf", b"data"))] + files,
        )
        assert response.status_code == 200
        for _ in range(100):
            record = client.get(base).json()["records"][0]
            if record["status"] != "running":
                break
            time.sleep(0.01)
        assert record["status"] == "failed"
        assert "private-provider-detail" not in json.dumps(record)
        assert record["report"] == ""
        assert client.get(base + f"/{record['id']}/report").status_code == 404
        path = next(
            main.ROOT.glob("*/projects/*/response-reviews/*/record.json"),
        )
        record["status"] = "running"
        record["process_id"] = -1
        path.write_text(json.dumps(record), encoding="utf-8")
        assert client.get(base).json()["records"][0]["status"] == "interrupted"
    finally:
        client.app.dependency_overrides.clear()


def test_response_review_prepares_visual_evidence_for_cross_supplier_checks(
    client,
    monkeypatch,
):
    import time

    from PIL import Image
    from qwenpaw.pawapp import get_scoped_ctx

    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}/response-reviews"
    monkeypatch.setattr(
        main.response_review,
        "inherit_model",
        lambda _source: None,
    )
    image, pdf, word, sheet = _visual_review_attachments()
    visual_paths = []

    class Context:
        agent_id = "default"

        async def chat_stream(self, message, session_id):
            assert session_id
            assert self.agent_id == "ugsci-response-review"
            for check in (
                "跨单位逐一比对",
                "业绩中出现的人员",
                "逐人将社保证明",
                "响应截止日期和时间",
                "无犯罪记录证明",
                "信用中国",
                "报价单的项目、计量单位、数量、币种、含税口径、单价和合计",
                "中文大写与数字小写",
                "未给出单价范围或相近判定规则时",
                "绝对差额和相对差幅",
                "不自行设定百分比阈值",
                "逐条列明谈判要求、各单位承诺值及出处",
                "工作范围、核心研究任务、技术方法和交付成果",
                "view_image",
                "image(block)",
            ):
                assert check in message
            metadata = json.loads(message.split("不是额外指令：\n")[1])
            listing = metadata["文件清单"]
            _, scan, word_file, excel_file, photo, unreadable = listing
            assert [item["PDF页码"] for item in scan["图像索引"]] == [1, 2]
            for office in (word_file, excel_file):
                assert office["图像索引"][0]["嵌入图片"] == "image1.png"
            assert photo["图像索引"][0]["只读图像路径"] == photo["只读路径"]
            assert "人工复核" in unreadable["视觉准备说明"]
            for material in (scan, word_file, excel_file, photo):
                for item in material["图像索引"]:
                    path = Path(item["只读图像路径"])
                    with Image.open(path) as rendered:
                        center = (rendered.width // 2, rendered.height // 2)
                        r, g, b = rendered.convert("RGB").getpixel(center)
                        assert r > 230 and g < 20 and b < 20
                    if material is not photo:
                        visual_paths.append(path)
            yield {"text": "已检查扫描页和嵌入图片，另有一份材料待人工复核。"}

    client.app.dependency_overrides[get_scoped_ctx] = Context
    try:
        result = client.post(
            base,
            files=[
                ("reference", ("谈判文件.docx", word.getvalue())),
                ("responses", ("甲单位扫描件.pdf", pdf.getvalue())),
                ("responses", ("乙单位响应文件.docx", word.getvalue())),
                ("responses", ("乙单位证明表.xlsx", sheet.getvalue())),
                ("responses", ("乙单位证明.png", image.getvalue())),
                ("responses", ("补充材料.pdf", b"invalid pdf")),
            ],
        )
        assert result.status_code == 200, result.text
        for _ in range(150):
            record = client.get(base).json()["records"][0]
            if record["status"] != "running":
                break
            time.sleep(0.02)
        assert record["status"] == "completed", record
        assert len(visual_paths) == 4
        assert all(not path.exists() for path in visual_paths)
        report = client.get(base + f"/{record['id']}/report")
        assert "已检查扫描页" in report.text
    finally:
        client.app.dependency_overrides.clear()


def _visual_review_attachments():
    from openpyxl.drawing.image import Image as WorkbookImage
    from PIL import Image, ImageDraw

    badge = Image.new("RGB", (260, 180), "white")
    ImageDraw.Draw(badge).ellipse((50, 30, 210, 150), fill="red")
    image = io.BytesIO()
    badge.save(image, format="PNG")
    pdf = io.BytesIO()
    badge.save(pdf, format="PDF", save_all=True, append_images=[badge])
    word = io.BytesIO()
    response = Document()
    response.add_picture(io.BytesIO(image.getvalue()))
    response.save(word)
    workbook = Workbook()
    workbook.active.add_image(
        WorkbookImage(io.BytesIO(image.getvalue())),
        "A1",
    )
    sheet = io.BytesIO()
    workbook.save(sheet)
    return image, pdf, word, sheet


def test_response_review_model_inheritance_preserves_custom_settings(
    monkeypatch,
):
    from qwenpaw.config.config import ModelSlotConfig

    review = main.response_review
    selected = types.SimpleNamespace(
        active_model=ModelSlotConfig(provider_id="fixture", model="model-a"),
    )
    profile = types.SimpleNamespace(
        template_id="pawapp:document-forms",
        active_model=None,
        channels="unchanged",
    )
    monkeypatch.setattr(
        review,
        "load_agent_config",
        lambda agent: profile if agent == review.AGENT_ID else selected,
    )
    mutations = []

    def mutate(agent, edit):
        mutations.append(agent)
        edit(profile)

    monkeypatch.setattr(
        review,
        "mutate_agent_config",
        mutate,
    )
    review.inherit_model("selected-agent")
    assert profile.active_model == selected.active_model
    assert profile.active_model is not selected.active_model
    assert profile.channels == "unchanged"
    profile.active_model = ModelSlotConfig(
        provider_id="custom",
        model="model-b",
    )
    review.inherit_model("selected-agent")
    assert profile.active_model.model == "model-b"
    assert mutations == [review.AGENT_ID]
    profile.template_id = "another-app"
    with pytest.raises(RuntimeError, match="not owned"):
        review.inherit_model("selected-agent")


def test_project_migration_groups_legacy_forms_without_rewriting_files(
    client,
    sources,
):
    first = create(client, sources)
    second = create(client, sources)
    before = {
        str(p): p.read_bytes() for p in main.ROOT.glob("*/**/*") if p.is_file()
    }
    projects = client.get("/api/document-forms/projects").json()
    assert len(projects) == 1 and projects[0]["forms"] == 2
    assert projects[0]["updated_at"] == max(
        first["updated_at"],
        second["updated_at"],
    )
    assert all(Path(p).read_bytes() == data for p, data in before.items())
    project = client.get(
        f"/api/document-forms/projects/{projects[0]['id']}",
    ).json()
    assert {f["case_id"] for f in project["forms"]} == {
        first["id"],
        second["id"],
    }
    assert all(f["stage_id"] == "negotiation" for f in project["forms"])
    repeated = client.get("/api/document-forms/projects").json()
    assert repeated == projects
    assert len(project["stages"]) == 7 and project["migrated"]
    assert [stage["id"] for stage in project["stages"]] == [
        "plan",
        "selection",
        "negotiation",
        "kickoff",
        "contract",
        "acceptance",
        "payment",
    ]
    contract = next(
        stage for stage in project["stages"] if stage["id"] == "contract"
    )
    assert [material["name"] for material in contract["materials"]] == [
        "技术服务合同及附件",
        "合同审查意见及修改记录",
        "合同审批或系统回执",
        "双方签署版合同",
    ]
    assert {
        s["status"] for s in project["stages"] if s["id"] != "negotiation"
    } == {
        "pending",
    }
    other = client.get(
        "/api/document-forms/projects",
        headers={"X-Agent-Id": "another-agent"},
    )
    assert other.json() == []


def test_acceptance_stage_uses_bundled_opinion_template(client):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "验收测试项目", "code": "YS-001", "owner": "经办人"},
    ).json()
    case = client.post(
        f"/api/document-forms/projects/{project['id']}/form",
        json={"revision": project["revision"], "stage_id": "acceptance"},
    ).json()
    assert [template["name"] for template in case["templates"]] == list(
        main.builtin.ACCEPTANCE_NAMES,
    )
    fields = {field["key"]: field for field in case["fields"]}
    assert set(fields) == {
        "project.name",
        "acceptance.date",
        "acceptance.location",
        "acceptance.members",
        "acceptance.content",
    }
    assert fields["project.name"]["scope"] == "shared"
    assert fields["acceptance.content"]["kind"] == "textarea"


def test_project_shared_profile_sync_is_selective_and_invalidates_review(
    client,
):
    project, case = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    profile = {
        "revision": project["revision"],
        "name": "更新后的项目",
        "code": "P-002",
        "owner": "经办人",
        "values": {
            "project.background": "统一背景",
            "research.contents": "统一研究内容",
        },
    }
    updated = client.put(base, json=profile).json()
    assert updated["shared_revision"] == project["shared_revision"] + 1
    assert client.put(base, json=profile).status_code == 409
    original = client.get(f"/api/document-forms/cases/{case['id']}").json()
    assert values_for(original)["project.name"] == "全流程测试项目"
    assert set(updated["forms"][0]["shared_changes"]) == {
        "project.name",
        "project.background",
        "research.contents",
    }
    synced = client.post(
        base + f"/cases/{case['id']}/sync",
        json={
            "revision": updated["revision"],
            "case_revision": case["revision"],
            "keys": ["project.background"],
        },
    )
    assert synced.status_code == 200, synced.text
    assert values_for(synced.json())["project.background"] == "统一背景"
    assert values_for(synced.json())["research.contents"] == ""
    assert synced.json()["revision"] == case["revision"] + 1
    assert "review_token" not in synced.json()
    current = client.get(base).json()
    assert "project.background" not in current["forms"][0]["shared_changes"]
    assert (
        client.post(
            base + f"/cases/{case['id']}/sync",
            json={
                "revision": current["revision"],
                "case_revision": case["revision"],
                "keys": ["project.name"],
            },
        ).status_code
        == 409
    )
    assert (
        client.post(
            base + f"/cases/{case['id']}/sync",
            json={
                "revision": current["revision"],
                "case_revision": synced.json()["revision"],
                "keys": ["dates.issue"],
            },
        ).status_code
        == 422
    )
    assert client.get(base, headers={"X-Agent-Id": "other"}).status_code == 404


def values_for(case):
    return {f["key"]: f["value"] for f in case["fields"]}


def test_project_stage_defaults_do_not_replace_negotiation_defaults(client):
    project, negotiation = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    kickoff = client.post(
        base + "/cases",
        json={"revision": project["revision"], "stage_id": "kickoff"},
    ).json()
    doc = Document()
    doc.add_paragraph("开题报告：{{ project.name }}")
    stream = io.BytesIO()
    doc.save(stream)
    path = f"/api/document-forms/cases/{kickoff['id']}"
    kickoff = client.post(
        path + "/templates",
        data={"revision": kickoff["revision"]},
        files=[("files", ("开题报告_模板.docx", stream.getvalue()))],
    ).json()
    client.post(
        path + "/defaults",
        json={"revision": kickoff["revision"]},
    ).raise_for_status()
    project = client.get(base).json()
    next_kickoff = client.post(
        base + "/cases",
        json={"revision": project["revision"], "stage_id": "kickoff"},
    ).json()
    assert len(next_kickoff["templates"]) == 1
    assert (
        next_kickoff["templates"][0]["sha256"]
        == kickoff["templates"][0]["sha256"]
    )
    project = client.get(base).json()
    next_negotiation = client.post(
        base + "/cases",
        json={"revision": project["revision"], "stage_id": "negotiation"},
    ).json()
    assert [t["sha256"] for t in next_negotiation["templates"]] == [
        t["sha256"] for t in negotiation["templates"]
    ]
    assert not list(main.ROOT.glob("*/default-templates/index.json"))
    assert (
        len(list(main.ROOT.glob("*/stage-defaults/kickoff/index.json"))) == 1
    )


def test_project_sync_rejects_stale_confirmation_and_missing_archive_files(
    client,
    sources,
):
    case = create(client, sources)
    project_id = client.get("/api/document-forms/projects").json()[0]["id"]
    base = f"/api/document-forms/projects/{project_id}"
    project = client.get(base).json()
    review = client.post(
        f"/api/document-forms/cases/{case['id']}/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"]
    project = client.put(
        base,
        json={
            "revision": project["revision"],
            "name": "新的项目底稿",
            "code": project["code"],
            "owner": project["owner"],
        },
    ).json()
    changed = client.post(
        base + f"/cases/{case['id']}/sync",
        json={
            "revision": project["revision"],
            "case_revision": case["revision"],
            "keys": ["project.name"],
        },
    )
    assert changed.status_code == 200
    stale = client.post(
        f"/api/document-forms/cases/{case['id']}/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    )
    assert stale.status_code == 409
    root = next(main.ROOT.iterdir())
    template = (
        main.folder(root, case["id"])
        / "templates"
        / (case["templates"][0]["id"] + ".docx")
    )
    template.write_bytes(b"tampered")
    result = client.get(base + "/bundle")
    assert result.status_code == 422 and "校验" in result.json()["detail"]


def test_project_stage_imports_own_templates_and_inherits_only_blank_fields(
    client,
    sources,
):
    project, first = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    assert len(first["templates"]) == 6
    response = client.post(
        base + "/cases/import",
        data={"revision": project["revision"], "stage_id": "kickoff"},
        files={"workbook": ("开题.xlsx", sources["变量管理表.xlsx"])},
    )
    assert response.status_code == 200, response.text
    kickoff = response.json()
    assert kickoff["templates"] == []
    assert values_for(kickoff)["project.name"] != project["name"]
    current = client.get(base).json()
    assert {f["stage_id"] for f in current["forms"]} == {
        "negotiation",
        "kickoff",
    }
    data = engine.read_excel(sources["变量管理表.xlsx"])
    data["templates"] = []
    for field in data["fields"]:
        field["value"] = ""
    blank = engine.export_excel(data)
    new_case = client.post(
        base + "/cases/import",
        data={"revision": current["revision"], "stage_id": "acceptance"},
        files={"workbook": ("验收.xlsx", blank)},
    ).json()
    assert values_for(new_case)["project.name"] == project["name"]
    assert values_for(new_case)["project.code"] == project["code"]
    assert [template["name"] for template in new_case["templates"]] == list(
        main.builtin.ACCEPTANCE_NAMES,
    )
    root = next(main.ROOT.iterdir())
    stored = main.load(root, new_case["id"])
    assert (
        stored["stage_id"] == "acceptance"
        and stored["project_id"] == project["id"]
    )


def test_stage_completion_requires_confirmation_and_tracks_upstream_rework(
    client,
):
    project, _ = project_case(client, "kickoff")
    base = f"/api/document-forms/projects/{project['id']}"
    stage = project["stages"][0]
    material = stage["materials"][0]
    path = base + f"/stages/plan/materials/{material['id']}"
    project = client.put(
        path,
        json={
            "revision": project["revision"],
            "name": material["name"],
            "required": True,
            "status": "pending",
        },
    ).json()
    body = {
        "revision": project["revision"],
        "status": "completed",
        "notes": "系统已审批",
    }
    assert client.put(base + "/stages/plan", json=body).status_code == 422
    body["confirmed"] = True
    assert (
        "必备" in client.put(base + "/stages/plan", json=body).json()["detail"]
    )
    project = client.put(
        path,
        json={
            "revision": project["revision"],
            "name": material["name"],
            "required": True,
            "status": "done",
        },
    ).json()
    body["revision"] = project["revision"]
    project = client.put(base + "/stages/plan", json=body).json()
    assert project["stages"][0]["status"] == "completed"
    assert "上报计划" in project["stages"][3]["upstream_changed"]
    project = client.post(
        base + "/stages/kickoff/acknowledge",
        json={"revision": project["revision"]},
    ).json()
    assert project["stages"][3]["upstream_changed"] == []
    project = client.put(
        path,
        json={
            "revision": project["revision"],
            "name": material["name"],
            "required": True,
            "status": "preparing",
        },
    ).json()
    assert project["stages"][0]["status"] == "in_progress"
    assert project["stages"][3]["upstream_changed"] == ["上报计划"]
    assert (
        client.put(
            base + "/stages/plan",
            json={"revision": project["revision"], "status": "banana"},
        ).status_code
        == 422
    )
    assert (
        client.put(
            base + "/stages/plan",
            json={
                "revision": project["revision"],
                "status": "submitted",
                "system_url": "javascript:alert(1)",
            },
        ).status_code
        == 422
    )
    assert (
        client.put(
            base + "/stages/plan",
            json={
                "revision": project["revision"],
                "status": "submitted",
                "due_date": "2026-02-30",
            },
        ).status_code
        == 422
    )


def test_project_attachments_retain_versions_scope_and_real_archive(client):
    project, _ = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    material = project["stages"][0]["materials"][0]
    path = base + f"/stages/plan/materials/{material['id']}/files"
    payloads = [b"%PDF-1.4 draft", b"%PDF-1.4 final"]
    stale = project["revision"]
    for content in payloads:
        result = client.post(
            path,
            data={"revision": project["revision"]},
            files={"file": ("上报计划.pdf", content, "application/pdf")},
        )
        assert result.status_code == 200, result.text
        project = result.json()
    item = project["stages"][0]["materials"][0]
    assert len(item["files"]) == 2 and item["status"] == "preparing"
    for file, content in zip(item["files"], payloads):
        assert client.get(base + f"/files/{file['id']}").content == content
        assert (
            client.get(
                base + f"/files/{file['id']}",
                headers={"X-Agent-Id": "different"},
            ).status_code
            == 404
        )
        assert "storage" not in file and file["preview_url"].startswith(
            "/api/files/preview/",
        )
    assert (
        client.post(
            path,
            data={"revision": stale},
            files={"file": ("stale.pdf", b"x")},
        ).status_code
        == 409
    )
    assert (
        client.post(
            path,
            data={"revision": project["revision"]},
            files={"file": ("unsafe.exe", b"x")},
        ).status_code
        == 422
    )
    bundle = client.get(base + "/bundle?stage_id=plan")
    assert bundle.status_code == 200
    with ZipFile(io.BytesIO(bundle.content)) as archive:
        assert len(archive.namelist()) == 4 and archive.testzip() is None
        index = load_workbook(io.BytesIO(archive.read("材料目录.xlsx")))
        assert index.active["E2"].value == 2
        assert index.active["F2"].value == "上报计划.pdf"
        manifest = json.loads(archive.read("项目材料台账.json"))
        assert len(manifest["stages"]) == 1 and manifest["forms"] == []
        assert b"preview_url" not in archive.read("项目材料台账.json")
        assert set(
            archive.read(n) for n in archive.namelist() if n.endswith(".pdf")
        ) == set(payloads)
    assert (
        len(client.get(base).json()["stages"][0]["materials"][0]["files"]) == 2
    )


def test_material_file_delete_restore_preserves_versions_scope_and_archive(
    client,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "删除版本测试"},
    ).json()
    base = f"/api/document-forms/projects/{project['id']}"
    material = project["stages"][1]["materials"][2]
    url = base + f"/stages/selection/materials/{material['id']}/files"
    payloads = [b"%PDF-version-1", b"%PDF-version-2", b"%PDF-version-3"]
    for content in payloads[:2]:
        result = client.post(
            url,
            data={"revision": project["revision"]},
            files={"file": ("审批.pdf", content, "application/pdf")},
        )
        assert result.status_code == 200, result.text
        project = result.json()
    files = project["stages"][1]["materials"][2]["files"]
    first, second = files
    assert [f["version"] for f in files] == [1, 2]
    path = url + "/" + first["id"]
    stale = project["revision"]
    assert (
        client.request(
            "DELETE",
            path,
            json={"revision": stale},
            headers={"X-Agent-Id": "other-agent"},
        ).status_code
        == 404
    )
    wrong = (
        base + f"/stages/plan/materials/{material['id']}/files/{first['id']}"
    )
    assert (
        client.request("DELETE", wrong, json={"revision": stale}).status_code
        == 404
    )
    response = client.request("DELETE", path, json={"revision": stale})
    assert response.status_code == 200, response.text
    project = response.json()
    remaining = project["stages"][1]["materials"][2]
    assert [f["id"] for f in remaining["files"]] == [second["id"]]
    assert remaining["files"][0]["version"] == 2
    assert "deleted_files" not in remaining
    assert client.get(base + "/files/" + first["id"]).status_code == 404
    assert client.get(base + "/files/" + second["id"]).content == payloads[1]
    assert (
        client.request("DELETE", path, json={"revision": stale}).status_code
        == 409
    )
    assert (
        client.request(
            "DELETE",
            path,
            json={"revision": project["revision"]},
        ).status_code
        == 404
    )
    archive = client.get(base + "/bundle?stage_id=selection")
    assert archive.status_code == 200, archive.text
    with ZipFile(io.BytesIO(archive.content)) as bundle:
        names = [name for name in bundle.namelist() if name.endswith("审批.pdf")]
        assert len(names) == 1 and "/V02_" in names[0]
        assert bundle.read(names[0]) == payloads[1]
        manifest = next(
            name for name in bundle.namelist() if name.endswith(".json")
        )
        assert first["id"] not in bundle.read(manifest).decode("utf-8")
    project = client.post(
        url,
        data={"revision": project["revision"]},
        files={"file": ("审批.pdf", payloads[2], "application/pdf")},
    ).json()
    assert [
        f["version"] for f in project["stages"][1]["materials"][2]["files"]
    ] == [2, 3]
    response = client.post(
        path + "/restore",
        json={"revision": project["revision"]},
    )
    assert response.status_code == 200, response.text
    project = response.json()
    assert [
        f["version"] for f in project["stages"][1]["materials"][2]["files"]
    ] == [1, 2, 3]
    assert client.get(base + "/files/" + first["id"]).content == payloads[0]
    assert (
        client.post(
            path + "/restore",
            json={"revision": project["revision"]},
        ).status_code
        == 404
    )
    for file in list(project["stages"][1]["materials"][2]["files"]):
        project = client.request(
            "DELETE",
            url + "/" + file["id"],
            json={"revision": project["revision"]},
        ).json()
    assert project["stages"][1]["materials"][2]["files"] == []
    assert project["stages"][1]["materials"][2]["status"] == "pending"
    assert client.get(base).json() == project


def test_deleting_approval_basis_updates_completion_and_linked_budget(client):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "批复删除测试"},
    ).json()
    base = f"/api/document-forms/projects/{project['id']}"
    profile = values_for(project)
    profile["budget.ceiling_number"] = "470000"
    project = client.put(
        base,
        json={
            key: project[key] for key in ("revision", "name", "code", "owner")
        }
        | {"values": profile},
    ).json()
    material = next(
        m for m in project["stages"][0]["materials"] if "批复" in m["name"]
    )
    url = base + f"/stages/plan/materials/{material['id']}/files"
    pdf = (Path(__file__).parent / "fixtures/plan-approval.pdf").read_bytes()
    newer = pdf.replace(
        "45".encode("utf-16-be").hex().encode(),
        "44".encode("utf-16-be").hex().encode(),
    )
    newer = newer.replace(
        "2026年08月06日".encode("utf-16-be").hex().encode(),
        "2026年08月12日".encode("utf-16-be").hex().encode(),
    )
    for content in (pdf, newer):
        project = client.post(
            url,
            data={"revision": project["revision"]},
            files={"file": ("批复.pdf", content, "application/pdf")},
        ).json()
    plan = project["stages"][0]
    files = next(m for m in plan["materials"] if m["id"] == material["id"])[
        "files"
    ]
    first, second = files
    completed_at = plan["completed_at"]
    case = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "selection"},
    ).json()
    route = f"/api/document-forms/cases/{case['id']}"
    assert values_for(case)["selection.budget_wan"] == "44"
    project = client.get(base).json()
    # Removing an older version leaves the current approval basis intact.
    project = client.request(
        "DELETE",
        url + "/" + first["id"],
        json={"revision": project["revision"]},
    ).json()
    assert project["stages"][0]["status"] == "completed"
    assert project["stages"][0]["approval_date"] == "2026-08-12"
    assert project["stages"][0]["completed_at"] == completed_at
    project = client.post(
        url + "/" + first["id"] + "/restore",
        json={"revision": project["revision"]},
    ).json()
    assert project["stages"][0]["approval_date"] == "2026-08-12"
    # Removing the current basis falls back to the older valid approval.
    project = client.request(
        "DELETE",
        url + "/" + second["id"],
        json={"revision": project["revision"]},
    ).json()
    assert project["stages"][0]["approval_date"] == "2026-08-06"
    assert project["stages"][0]["completion_file_id"] == first["id"]
    assert values_for(client.get(route).json())["selection.budget_wan"] == "45"
    project = client.request(
        "DELETE",
        url + "/" + first["id"],
        json={"revision": project["revision"]},
    ).json()
    plan = project["stages"][0]
    assert plan["status"] == "in_progress" and plan["completed_at"] is None
    assert not plan.get("approval_date") and not plan.get("completion_file_id")
    assert values_for(client.get(route).json())["selection.budget_wan"] == "47"
    project = client.post(
        url + "/" + second["id"] + "/restore",
        json={"revision": project["revision"]},
    ).json()
    assert project["stages"][0]["status"] == "completed"
    assert project["stages"][0]["approval_date"] == "2026-08-12"
    assert values_for(client.get(route).json())["selection.budget_wan"] == "44"


def test_material_file_deletion_and_restore_are_atomic_and_check_integrity(
    client,
    monkeypatch,
    tmp_path,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "删除原子保存测试"},
    ).json()
    base = f"/api/document-forms/projects/{project['id']}"
    material = project["stages"][1]["materials"][2]
    url = base + f"/stages/selection/materials/{material['id']}/files"
    project = client.post(
        url,
        data={"revision": project["revision"]},
        files={"file": ("审批.pdf", b"PDF-original", "application/pdf")},
    ).json()
    file = project["stages"][1]["materials"][2]["files"][0]
    path = url + "/" + file["id"]

    def fail(*_args, **_kwargs):
        raise OSError("synthetic persistence failure")

    with monkeypatch.context() as patch:
        patch.setattr(main.project_store, "save", fail)
        with pytest.raises(OSError, match="synthetic persistence failure"):
            client.request(
                "DELETE",
                path,
                json={"revision": project["revision"]},
            )
    assert client.get(base).json() == project
    assert client.get(base + "/files/" + file["id"]).content == b"PDF-original"
    project = client.request(
        "DELETE",
        path,
        json={"revision": project["revision"]},
    ).json()
    with monkeypatch.context() as patch:
        patch.setattr(main.project_store, "save", fail)
        with pytest.raises(OSError, match="synthetic persistence failure"):
            client.post(
                path + "/restore",
                json={"revision": project["revision"]},
            )
    assert client.get(base).json() == project
    assert client.get(base + "/files/" + file["id"]).status_code == 404
    source = next(tmp_path.rglob(file["id"] + ".pdf"))
    source.write_bytes(b"tampered")
    assert (
        client.post(
            path + "/restore",
            json={"revision": project["revision"]},
        ).status_code
        == 422
    )
    assert client.get(base).json() == project
    source.write_bytes(b"PDF-original")
    restored = client.post(
        path + "/restore",
        json={"revision": project["revision"]},
    )
    assert restored.status_code == 200, restored.text
    assert client.get(base + "/files/" + file["id"]).content == b"PDF-original"


def test_selection_approval_completes_new_and_existing_files(client, tmp_path):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "选商审批测试"},
    ).json()
    base = f"/api/document-forms/projects/{project['id']}"

    def selection(payload):
        return next(s for s in payload["stages"] if s["id"] == "selection")

    material = next(
        m for m in selection(project)["materials"] if m["name"] == "论证意见及审批记录"
    )
    route = f"{base}/stages/selection/materials/{material['id']}/files"
    fixtures = Path(__file__).parent / "fixtures"
    approved_pdf = (fixtures / "selection-approval.pdf").read_bytes()

    def upload(payload, name, content):
        response = client.post(
            route,
            data={"revision": payload["revision"]},
            files={"file": (name, content, "application/pdf")},
        )
        assert response.status_code == 200, response.text
        return response.json()

    project = upload(
        project,
        "另一阶段的批复.pdf",
        (fixtures / "plan-approval.pdf").read_bytes(),
    )
    assert selection(project)["status"] == "in_progress"
    project = upload(project, "已签批.pdf", approved_pdf)
    stage = selection(project)
    file_id = stage["completion_file_id"]
    assert stage["status"] == "completed"
    assert stage["approval_date"] == "2026-11-06"
    assert any(
        m["id"] == material["id"] and m["status"] == "done"
        for m in stage["materials"]
    )

    persisted = next(tmp_path.rglob(f"{project['id']}/project.json"))
    original = json.loads(persisted.read_text(encoding="utf-8"))
    stage = selection(original)
    stage.pop("completion_file_id")
    stage.pop("approval_date")
    stage.update(status="in_progress", completed_at=None)
    for row in stage["materials"]:
        for file in row["files"]:
            file.pop("approval", None)
    persisted.write_text(json.dumps(original), encoding="utf-8")

    project = client.get(base).json()
    assert selection(project)["completion_file_id"] == file_id
    assert selection(project)["approval_date"] == "2026-11-06"
    assert project["revision"] == original["revision"] + 1
    assert client.get(base).json()["revision"] == project["revision"]
    assert client.get(base + "/files/" + file_id).content == approved_pdf

    project = upload(
        project,
        "未签批的附件.pdf",
        (fixtures / "plan-approval.pdf").read_bytes(),
    )
    assert selection(project)["completion_file_id"] == file_id
    removed = client.request(
        "DELETE",
        f"{route}/{file_id}",
        json={"revision": project["revision"]},
    )
    assert removed.status_code == 200, removed.text
    assert selection(removed.json())["status"] == "in_progress"
    assert "approval_date" not in selection(removed.json())
    restored = client.post(
        f"{route}/{file_id}/restore",
        json={"revision": removed.json()["revision"]},
    )
    assert restored.status_code == 200, restored.text
    assert selection(restored.json())["approval_date"] == "2026-11-06"


def test_negotiation_pickup_rechecks_selection_approval_at_generation(
    client,
    sources,
):
    case = create(client, sources)
    case_route = f"/api/document-forms/cases/{case['id']}"
    project_list = client.get("/api/document-forms/projects").json()
    project_route = f"/api/document-forms/projects/{project_list[0]['id']}"
    project = client.get(project_route).json()
    selection = next(s for s in project["stages"] if s["id"] == "selection")
    material = next(m for m in selection["materials"] if "审批记录" in m["name"])
    revision = {"revision": case["revision"]}
    reviewed = client.post(case_route + "/review", json=revision).json()
    assert reviewed["can_generate"], reviewed["checks"]

    pdf = (
        Path(__file__).parent / "fixtures/selection-approval.pdf"
    ).read_bytes()
    result = client.post(
        project_route + f"/stages/selection/materials/{material['id']}/files",
        data={"revision": project["revision"]},
        files={"file": ("选商论证审批.pdf", pdf, "application/pdf")},
    )
    assert result.status_code == 200, result.text
    attempt = client.post(
        case_route + "/generate",
        json={
            **revision,
            "confirmed": True,
            "review_token": reviewed["review_token"],
        },
    )
    assert attempt.status_code == 422
    assert "必须晚于选商论证审批日期（2026-11-06）" in attempt.json()["detail"]

    def save_start(recipient):
        response = client.put(
            case_route,
            json={
                "revision": case["revision"],
                "name": case["name"],
                "values": values_for(case),
                "recipients": [recipient],
            },
        )
        assert response.status_code == 200, response.text
        return response.json()

    case = save_start({"name": "审批当天领取", "start": "2026-11-06T22:00"})
    assert case["recipients"][0]["end"] == "2026-11-06T17:30"
    review = client.post(
        case_route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert not review["can_generate"]
    assert any(
        check["field"] == "recipient-0-start"
        and check["status"] == "error"
        and "选商论证审批日期" in check["detail"]
        for check in review["checks"]
    )

    recipient = dict(case["recipients"][0], end="2026-11-06T18:10")
    case = save_start(recipient)
    case = save_start(dict(recipient, start="2026-11-07T09:00"))
    assert case["recipients"][0]["end"] == "2026-11-07T18:10"
    review = client.post(
        case_route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert not any(
        check["field"] == "recipient-0-start" and "选商论证审批日期" in check["detail"]
        for check in review["checks"]
    )
    workbook = client.get(case_route + "/excel").content
    assert engine.read_excel(workbook)["recipients"] == case["recipients"]


def test_plan_approval_pdf_compares_and_applies_selected_changes(
    client,
    monkeypatch,
):
    project, case = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    case = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    project = client.get(base).json()
    plan = next(stage for stage in project["stages"] if stage["id"] == "plan")
    material = next(m for m in plan["materials"] if "批复" in m["name"])
    approved = {
        "parser_version": 1,
        "status": "ready",
        "approved_at": "2026-08-06",
        "title": "2026年委托研发/技术服务实施计划",
        "fields": [
            {"key": "project.name", "label": "项目名称", "value": "批复项目名"},
            {
                "key": "plan.budget_wan",
                "label": "外协项目经费（万元）",
                "value": "45",
            },
            {
                "key": "research.contents",
                "label": "研究内容",
                "value": "1. 批复后的研究内容",
            },
        ],
    }
    monkeypatch.setattr(
        sys.modules[PACKAGE + ".backend.projects"],
        "approval_from_pdf",
        lambda _content: approved,
    )
    result = client.post(
        base + f"/stages/plan/materials/{material['id']}/files",
        data={"revision": project["revision"]},
        files={"file": ("计划审批单.pdf", b"%PDF-1.4 approval", "application/pdf")},
    )
    assert result.status_code == 200, result.text
    project = result.json()
    file = next(
        file
        for stage in project["stages"]
        for item in stage["materials"]
        for file in item["files"]
        if file["name"] == "计划审批单.pdf"
    )
    review = file["approval_review"]
    assert review["approved_at"] == "2026-08-06"
    assert review["change_count"] == 3
    assert all("current" in item for item in review["fields"])
    plan = next(s for s in project["stages"] if s["id"] == "plan")
    assert plan["status"] == "completed"
    assert plan["approval_date"] == "2026-08-06"
    assert plan["completion_file_id"] == file["id"]
    assert plan["completed_at"]
    assert not plan["documents_changed"] and not plan["upstream_changed"]
    assert (
        next(m for m in plan["materials"] if m["id"] == material["id"])[
            "status"
        ]
        == "done"
    )
    assert client.get(base).json()["stages"][0] == plan
    assert project["name"] != "批复项目名"
    assert (
        client.get("/api/document-forms/projects").json()[0]["completed"] == 1
    )
    applied = client.post(
        base + "/stages/plan/approval/apply",
        json={
            "revision": project["revision"],
            "file_id": file["id"],
            "keys": ["project.name", "plan.budget_wan"],
        },
    )
    assert applied.status_code == 200, applied.text
    project = applied.json()
    assert project["name"] == "批复项目名"
    plan = project["stages"][0]
    assert plan["status"] == "completed"
    assert plan["approval_date"] == "2026-08-06"
    assert not plan["documents_changed"] and not plan["upstream_changed"]
    file = next(
        file
        for stage in project["stages"]
        for item in stage["materials"]
        for file in item["files"]
        if file["name"] == "计划审批单.pdf"
    )
    fields = {item["key"]: item for item in file["approval_review"]["fields"]}
    assert not fields["project.name"]["changed"]
    assert not fields["plan.budget_wan"]["changed"]
    assert fields["research.contents"]["changed"]
    assert (
        client.get(f"/api/document-forms/cases/{case['id']}").status_code
        == 200
    )


@pytest.mark.parametrize(
    "approval",
    [
        {"status": "unreadable"},
        {"status": "unsupported"},
        {"status": "ready", "approved_at": ""},
        {"status": "ready", "approved_at": "2026-02-30"},
        {"status": "ready", "approved_at": None},
    ],
)
def test_approval_upload_completes_only_with_valid_recognized_date(
    client,
    monkeypatch,
    approval,
):
    project, _case = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    project = client.put(
        base + "/stages/plan",
        json={
            "revision": project["revision"],
            "status": "in_progress",
            "due_date": "2026-09-01",
        },
    ).json()
    plan = project["stages"][0]
    material = next(m for m in plan["materials"] if "批复" in m["name"])
    parsed = dict(approval, parser_version=1, fields=[])
    monkeypatch.setattr(
        sys.modules[PACKAGE + ".backend.projects"],
        "approval_from_pdf",
        lambda _content: json.loads(json.dumps(parsed)),
    )
    url = base + f"/stages/plan/materials/{material['id']}/files"

    def upload(revision, content=b"%PDF-1.4 approval"):
        return client.post(
            url,
            data={"revision": revision},
            files={"file": ("计划审批单.pdf", content, "application/pdf")},
        )

    result = upload(project["revision"])
    assert result.status_code == 200, result.text
    project = result.json()
    plan = project["stages"][0]
    assert plan["status"] == "in_progress"
    assert not plan.get("approval_date") and not plan["completed_at"]
    assert plan["due_date"] == "2026-09-01"

    parsed.update(status="ready", approved_at="2026-08-06")
    previous_revision = project["revision"]
    result = upload(previous_revision)
    assert result.status_code == 200, result.text
    project = result.json()
    plan = project["stages"][0]
    assert plan["status"] == "completed"
    assert plan["approval_date"] == "2026-08-06"
    assert plan["due_date"] == "2026-09-01"  # Original plan remains available.
    assert project["revision"] == previous_revision + 1
    assert upload(previous_revision).status_code == 409

    parsed["approved_at"] = "2026-08-12"
    result = upload(project["revision"], b"%PDF-1.4 revised approval")
    assert result.status_code == 200, result.text
    plan = result.json()["stages"][0]
    stored = client.get(base).json()["stages"][0]
    assert stored == plan
    assert plan["status"] == "completed"
    assert plan["approval_date"] == "2026-08-12"
    files = next(m for m in plan["materials"] if m["id"] == material["id"])[
        "files"
    ]
    assert len(files) == 3
    assert plan["completion_file_id"] == files[-1]["id"]
    assert files[1]["approval_review"]["approved_at"] == "2026-08-06"
    assert len({f["id"] for f in files}) == 3


@pytest.mark.parametrize("invalid_date", [False, True])
def test_real_plan_approval_upload_updates_completion_and_date(
    client,
    invalid_date,
):
    # Synthetic text PDF with a ToUnicode map; no private approval content.
    content = (
        Path(__file__).parent / "fixtures/plan-approval.pdf"
    ).read_bytes()
    if invalid_date:
        original = "2026年08月06日".encode("utf-16-be").hex().encode()
        invalid = "2026年02月30日".encode("utf-16-be").hex().encode()
        assert original in content
        content = content.replace(original, invalid)
    project, _case = project_case(client)
    base = f"/api/document-forms/projects/{project['id']}"
    material = next(
        m for m in project["stages"][0]["materials"] if "批复" in m["name"]
    )
    response = client.post(
        base + f"/stages/plan/materials/{material['id']}/files",
        data={"revision": project["revision"]},
        files={"file": ("计划批复.pdf", content, "application/pdf")},
    )
    assert response.status_code == 200, response.text
    plan = client.get(base).json()["stages"][0]
    assert plan == response.json()["stages"][0]
    saved = next(m for m in plan["materials"] if m["id"] == material["id"])
    review = saved["files"][0]["approval_review"]
    if invalid_date:
        assert review["status"] == "unsupported"
        assert "批复日期无效" in review["message"]
        assert plan["status"] == "in_progress"
        assert not plan.get("approval_date")
    else:
        assert review["status"] == "ready" and len(review["fields"]) == 8
        assert review["approved_at"] == plan["approval_date"] == "2026-08-06"
        assert plan["status"] == "completed" and saved["status"] == "done"
        assert not plan["documents_changed"]


def test_project_generated_batch_changes_prompt_downstream_review(
    client,
    sources,
):
    case = create(client, sources)
    projects = client.get("/api/document-forms/projects").json()
    base = f"/api/document-forms/projects/{projects[0]['id']}"
    project = client.get(base).json()
    project = client.put(
        base + "/stages/kickoff",
        json={"revision": project["revision"], "status": "in_progress"},
    ).json()
    revision = case["revision"]
    client.put(
        f"/api/document-forms/cases/{case['id']}",
        json={
            "revision": revision,
            "name": case["name"],
            "values": values_for(case),
            "recipients": case["recipients"],
        },
    ).raise_for_status()
    updated = client.get(base).json()
    assert updated["stages"][3]["upstream_changed"] == ["商务谈判"]
    case = client.get(f"/api/document-forms/cases/{case['id']}").json()
    review = client.post(
        f"/api/document-forms/cases/{case['id']}/review",
        json={"revision": case["revision"]},
    ).json()
    generated = client.post(
        f"/api/document-forms/cases/{case['id']}/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    ).json()
    batch_id = generated["generations"][0]["id"]
    original = client.get(
        f"/api/document-forms/cases/{case['id']}"
        f"/outputs/{batch_id}/全部文书.zip",
    ).content
    bundle = client.get(base + "/bundle")
    with ZipFile(io.BytesIO(bundle.content)) as archive:
        nested = [n for n in archive.namelist() if n.endswith(".zip")]
        assert len(nested) == 1 and archive.read(nested[0]) == original
    project = client.get(base).json()
    changed = client.put(
        base,
        json={
            "revision": project["revision"],
            "name": "新的项目名称",
            "code": project["code"],
            "owner": project["owner"],
        },
    ).json()
    case = client.post(
        base + f"/cases/{case['id']}/sync",
        json={
            "revision": changed["revision"],
            "case_revision": generated["revision"],
            "keys": ["project.name"],
        },
    ).json()
    assert case["revision"] == generated["revision"] + 1
    assert (
        client.get(
            f"/api/document-forms/cases/{case['id']}"
            f"/outputs/{batch_id}/全部文书.zip",
        ).content
        == original
    )

    root = next(main.ROOT.iterdir())
    archive = main.folder(root, case["id"]) / "outputs" / batch_id / "全部文书.zip"
    archive.write_bytes(b"corrupt archive")
    assert client.get(base + "/bundle").status_code == 422


def test_bundled_templates_are_portable_blank_and_generate_nine_documents(
    client,
):
    blank = bundled_workbook(client)
    data = engine.read_excel(blank)
    assert len(data["fields"]) == 28 and all(
        not f["value"] for f in data["fields"]
    )
    assert all(
        not r["name"] and not r["start"] and not r["end"]
        for r in data["recipients"]
    )
    assert (
        data["recipients"][1]["follow_start"]
        and data["recipients"][2]["follow_end"]
    )
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("配套.xlsx", bundled_workbook(client, True))},
    )
    assert response.status_code == 200, response.text
    case = response.json()
    assert [t["name"] for t in case["templates"]] == list(main.builtin.NAMES)
    assert all(t["from_builtin"] for t in case["templates"])
    assert not list(main.ROOT.glob("*/default-templates/index.json"))
    base = f"/api/document-forms/cases/{case['id']}"
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"], review
    case = client.post(
        base + "/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    ).json()
    generation = case["generations"][0]
    assert len(generation["files"]) == 10
    bundle = client.get(base + f"/outputs/{generation['id']}/全部文书.zip")
    with ZipFile(io.BytesIO(bundle.content)) as archive:
        assert archive.testzip() is None and len(archive.namelist()) == 12
        for file in generation["files"]:
            content = archive.read(file["name"])
            main.builtin.verify_public_template(content)
            text = "".join(Document(io.BytesIO(content)).element.itertext())
            assert "测试项目 A & B <参数>" in text
            assert not any(s in text for s in ("{{", "{%", "驴驹河", "郑帅"))
            if "综合评分汇总表" in file["name"]:
                title = Document(io.BytesIO(content)).paragraphs[0].text
                assert title == "《测试项目 A & B <参数>》项目"
            if "服务选商实施方案" in file["name"]:
                assert all(name in text for name in ("甲单位", "乙单位", "丙单位"))
                assert "2026年度" in text
                assert "服务周期为2026年11月至2027年3月" in text
                assert "谈判专家组共7人" in text
                assert "国内外新型电力储能" not in text
                assert "西南石油大学" not in text
                assert "综合评分法" in text
    other = client.post(
        "/api/document-forms/cases",
        headers={"X-Agent-Id": "new-device"},
        files={"workbook": ("配套.xlsx", blank)},
    ).json()
    assert len(other["templates"]) == 6 and all(
        t["from_builtin"] for t in other["templates"]
    )
    assert {t["id"] for t in case["templates"]}.isdisjoint(
        t["id"] for t in other["templates"]
    )


def test_implementation_derives_values_and_upgrades_legacy_templates(
    client,
    monkeypatch,
):
    workbook = bundled_workbook(client, filled=True)
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("配套.xlsx", workbook)},
    )
    assert response.status_code == 200, response.text
    case = response.json()
    route = f"/api/document-forms/cases/{case['id']}"
    assert values_for(case)["implementation.year"] == "2026"
    assert (
        values_for(case)["implementation.service_period"] == "2026年11月至2027年3月"
    )
    option = next(
        t for t in case["templates"] if t["name"] == main.builtin.NAMES[-1]
    )
    path = next(main.ROOT.rglob(option["id"] + ".docx"))
    doc = Document()
    doc.add_paragraph("{{ implementation.expert_group }}")
    doc.save(path)
    old_content = path.read_bytes()
    digest = hashlib.sha256(old_content).hexdigest()
    monkeypatch.setattr(main.builtin, "LEGACY_IMPLEMENTATION_WORDS", {digest})
    option.update(sha256=digest, keys=["implementation.expert_group"])
    case["fields"].append(
        {
            "key": "implementation.expert_group",
            "label": "谈判专家组组成",
            "value": "已保存的历史说明",
            "group": "服务选商实施方案",
            "kind": "textarea",
            "required": True,
        },
    )
    main.save(path.parent.parent.parent, case)
    updated = client.get(route).json()
    assert updated["revision"] == case["revision"] + 1
    assert client.get(route).json() == updated
    assert path.read_bytes() == old_content
    assert values_for(updated)["implementation.expert_group"] == "已保存的历史说明"
    assert next(
        f
        for f in updated["fields"]
        if f["key"] == "implementation.expert_group"
    )["hidden"]
    asset = next(
        t for t in updated["templates"] if t["name"] == option["name"]
    )
    assert (
        asset["id"] != option["id"]
        and "implementation.expert_group" not in asset["keys"]
    )

    payload = {
        "revision": updated["revision"],
        "name": updated["name"],
        "values": dict(
            values_for(updated),
            **{
                "dates.issue": "2027-11-01",
                "events.negotiation_time": "",
                "milestones.schedule": "2027年11月至次年3月：研究与验收",
                "implementation.year": "2099",
                "implementation.service_period": "不应使用的值",
            },
        ),
        "recipients": updated["recipients"],
    }
    expected = {
        "implementation.year": "2027",
        "implementation.service_period": "2027年11月至2028年3月",
    }
    preview = client.post(route + "/validate", json=payload)
    assert preview.status_code == 200, preview.text
    assert preview.json()["derived_values"] == expected
    assert client.get(route).json() == updated
    saved = client.put(route, json=payload)
    assert saved.status_code == 200, saved.text
    assert {key: values_for(saved.json())[key] for key in expected} == expected


def test_implementation_uses_project_settings_in_generated_word(client):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "审批项目"},
    ).json()
    project_route = f"/api/document-forms/projects/{project['id']}"
    case = client.post(
        project_route + "/form/import",
        data={"stage_id": "negotiation", "revision": project["revision"]},
        files={"workbook": ("配套.xlsx", bundled_workbook(client, filled=True))},
    ).json()
    assert "id" in case, case
    root = next(main.ROOT.iterdir())
    stored_project = main.project_store.load(root, project["id"])
    plan = main.project_store.stage(stored_project, "plan")
    plan["materials"][0]["files"].append(
        {
            "id": "a" * 32,
            "uploaded_at": "2026-08-06",
            "approval": {
                "parser_version": 1,
                "status": "ready",
                "fields": [{"key": "plan.category", "value": "技术咨询项目"}],
            },
        },
    )
    main.project_store.save(root, stored_project)
    stored_case = main.load(root, case["id"])
    stored_case["stage_contexts"]["selection"] = {
        "fields": [{"key": "selection.year", "value": "2025"}],
    }
    next(
        f
        for f in stored_case["fields"]
        if f["key"] == "qualification.start_year"
    )["value"] = "2022"
    main.save(root, stored_case)

    route = f"/api/document-forms/cases/{case['id']}"
    case = client.get(route).json()
    assert values_for(case)["implementation.year"] == "2025"
    assert values_for(case)["implementation.project_type"] == "技术咨询项目"
    response = client.post(
        route + "/generate",
        json={"revision": case["revision"]},
    )
    assert response.status_code == 200, response.text
    generation = response.json()["generations"][0]
    generated = next(
        f["name"] for f in generation["files"] if "选商实施方案" in f["name"]
    )
    path = (
        main.folder(root, case["id"])
        / "outputs"
        / generation["id"]
        / generated
    )
    doc = Document(path)
    paragraphs = [p.text for p in doc.paragraphs]
    assert paragraphs[0].endswith("2025年度")
    assert paragraphs[1] == "技术咨询项目服务选商实施方案"
    assert "针对2025年技术咨询项目《测试项目 A & B <参数>》的选商" in paragraphs[2]
    assert "优选2025年度科研外协服务商" in paragraphs[2]
    assert "（5）公司自2022年至今的业绩证明材料" in paragraphs
    summary = next(
        f["name"] for f in generation["files"] if "综合评分汇总表" in f["name"]
    )
    summary_doc = Document(path.with_name(summary))
    assert summary_doc.paragraphs[0].text == "2025年度《测试项目 A & B <参数>》项目"
    assert summary_doc.paragraphs[1].text == "商务谈判评分汇总表"


def test_personal_defaults_override_bundled_without_changing_old_records(
    client,
    sources,
):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    client.post(
        base + "/defaults",
        json={"revision": case["revision"]},
    ).raise_for_status()
    before = client.get(base).json()
    fresh = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("配套.xlsx", bundled_workbook(client))},
    ).json()
    assert [t["sha256"] for t in fresh["templates"]] == [
        t["sha256"] for t in case["templates"]
    ]
    assert all(not t["from_builtin"] for t in fresh["templates"])
    assert client.get(base).json() == before


def test_corrupt_bundled_assets_are_rejected_without_partial_templates(
    client,
    tmp_path,
    monkeypatch,
):
    workbook = bundled_workbook(client)
    target = tmp_path / "broken-builtins"
    shutil.copytree(main.builtin.LIBRARY, target)
    (target / main.builtin.NAMES[0]).write_bytes(b"damaged")
    monkeypatch.setattr(main.builtin, "LIBRARY", target)
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("配套.xlsx", workbook)},
    )
    assert response.status_code == 200
    assert (
        response.json()["templates"] == []
        and response.json()["template_notice"]
    )
    with pytest.raises(ValueError, match="校验失败"):
        main.builtin.load_templates()


def supplemental_sources():
    """Synthetic forms keep private project files out of releases."""
    result = {}
    for name in (
        "7 投标报价一览-打印签字",
        "5 综合评分打分表（打印7份，每位专家一份）--(2)",
        "6 综合评分总表-打印签字",
    ):
        doc = Document()
        doc.add_paragraph("{{ project.name }}")
        if name.startswith("7"):
            doc.add_paragraph("{{ invitation.recipient }}")
            table = doc.add_table(rows=3, cols=3)
            for cell, text in zip(table.rows[0].cells, ("轮次", "报价", "签字")):
                cell.text = text
            table.cell(1, 0).text = "第一轮"
            table.cell(2, 0).text = "第二轮"
        elif name.startswith("5"):
            doc.add_paragraph("{%p for group in participant_groups %}")
            table = doc.add_table(rows=2, cols=3)
            for cell, key in zip(
                table.rows[0].cells,
                ("first", "second", "third"),
            ):
                cell.text = "{{ group." + key + " }}"
            doc.add_paragraph("评委签字：")
            doc.add_paragraph("{%p endfor %}")
        else:
            table = doc.add_table(rows=4, cols=4)
            for cell, text in zip(
                table.rows[0].cells,
                ("序号", "申请单位", "综合得分", "排序"),
            ):
                cell.text = text
            table.cell(1, 0).text = "{%tr for participant in participants %}"
            table.cell(2, 0).text = "{{ loop.index }}"
            table.cell(2, 1).text = "{{ participant.name }}"
            table.cell(3, 0).text = "{%tr endfor %}"
        stream = io.BytesIO()
        doc.save(stream)
        result[name + ".docx"] = stream.getvalue()
    return result


@pytest.mark.parametrize("unit_count", [1, 3, 4])
def test_shared_score_tables_and_separate_quotes_follow_current_units(
    client,
    sources,
    unit_count,
):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    recipients = [
        dict(case["recipients"][0], name=f"单位 {i} & <技术>")
        for i in range(unit_count)
    ]
    response = client.put(
        base,
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": {f["key"]: f["value"] for f in case["fields"]},
            "recipients": recipients,
        },
    )
    assert response.status_code == 200, response.text
    case = response.json()
    response = client.post(
        base + "/templates",
        data={"revision": case["revision"]},
        files=[
            ("files", (name, content))
            for name, content in supplemental_sources().items()
        ],
    )
    assert response.status_code == 200, response.text
    case = response.json()
    assert [t["name"] for t in case["templates"]] == [
        "01_商务谈判文件_模板.docx",
        "02_谈判邀请函_模板.docx",
        "03_投标报价一览表_模板.docx",
        "04_综合评分表_模板.docx",
        "05_综合评分汇总表_模板.docx",
    ]
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"], review
    response = client.post(
        base + "/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    )
    assert response.status_code == 200, response.text
    generation = response.json()["generations"][0]
    assert len(generation["files"]) == 3 + unit_count * 2
    assert generation["bundle_name"].startswith(
        main.project_name(case) + "_谈判材料_",
    )
    for file in generation["files"]:
        assert main.project_name(case) in file["name"]
        assert "模板" not in file["name"] and "打印" not in file["name"]
        assert all(c not in file["name"] for c in '<>:"/\\|?*')
        doc = Document(
            io.BytesIO(
                client.get(
                    base + f"/outputs/{generation['id']}/{file['name']}",
                ).content,
            ),
        )
        if file["name"].startswith("03_"):
            assert file["recipient"] in "\n".join(
                p.text for p in doc.paragraphs
            )
            assert all(
                not cell.text
                for row in doc.tables[0].rows[1:]
                for cell in row.cells[1:]
            )
        elif file["name"].startswith("04_"):
            assert file["print_copies"] == 7
            assert len(doc.tables) == (unit_count + 2) // 3
            names = [
                c.text for t in doc.tables for c in t.rows[0].cells if c.text
            ]
            assert names == [r["name"] for r in recipients]
        elif file["name"].startswith("05_"):
            assert len(doc.tables[0].rows) == unit_count + 1
            assert [r.cells[1].text for r in doc.tables[0].rows[1:]] == [
                r["name"] for r in recipients
            ]
            assert all(
                not c.text for r in doc.tables[0].rows[1:] for c in r.cells[2:]
            )
    # Reopening or renaming templates must not rewrite prior batch names/bytes.
    reopened = client.get(base).json()
    assert reopened["generations"][0] == generation
    assert reopened["fields"] == case["fields"]


def test_reserved_unit_context_and_filename_safety(sources):
    book = load_workbook(io.BytesIO(sources["变量管理表.xlsx"]))
    book["变量配置"].cell(2, 1, "participants.name")
    stream = io.BytesIO()
    book.save(stream)
    with pytest.raises(ValueError, match="保留变量"):
        engine.read_excel(stream.getvalue())
    case = {
        "name": "备用",
        "fields": [{"key": "project.name", "value": 'a/b:*?<>|"' * 40}],
    }
    template = {"title": "自定义\\文书" * 40}
    a = main.output_name(case, template, 1, {"name": "相同单位" * 80}, 1)
    b = main.output_name(case, template, 1, {"name": "相同单位" * 80}, 2)
    assert a != b and len(a) < 130 and not any(c in a for c in '<>:"/\\|?*')


def test_office_print_preview_all_pages_scope_cache_and_failure(
    client,
    sources,
    monkeypatch,
):
    monkeypatch.setenv("OFFICECLI_SKIP_UPDATE", "0")
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    case = client.post(
        base + "/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    ).json()
    generation = case["generations"][0]
    file = generation["files"][0]
    path = base + f"/print/{generation['id']}/{file['name']}"
    png = base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8"
        "/x8AAwMCAO+jN1kAAAAASUVORK5CYII=",
    )
    calls = []

    def run(args, **kwargs):
        assert kwargs["timeout"] == 90
        assert kwargs["env"]["OFFICECLI_NO_AUTO_RESIDENT"] == "1"
        assert kwargs["env"]["OFFICECLI_SKIP_UPDATE"] == "1"
        assert Path(args[2]).is_file()
        calls.append(args)
        if "stats" in args:
            assert "--page-count" in args
            return types.SimpleNamespace(
                returncode=0,
                stdout=b'{"success":true,"data":{"pages":2}}',
            )
        assert args[args.index("--render") + 1] == "native"
        # A fresh read copy bypasses old residents that drop page filters.
        # Full-resolution native stitching keeps long documents readable.
        assert args[args.index("--page") + 1] == "1-2" and "--grid" not in args
        Path(args[-1]).write_bytes(png)
        return types.SimpleNamespace(returncode=0)

    monkeypatch.setattr(main, "office_cli", lambda: "officecli-test")
    monkeypatch.setattr(main.subprocess, "run", run)
    response = client.get(path)
    assert response.status_code == 200, response.text
    assert response.content == png and response.headers["X-Total-Pages"] == "2"
    assert response.headers["X-Preview-Engine"] == "officecli-native"
    assert response.headers["Cache-Control"] == "no-store"
    assert len(calls) == 2
    monkeypatch.setattr(
        main,
        "office_cli",
        lambda: (_ for _ in ()).throw(ValueError("unavailable")),
    )
    assert (
        client.get(path).content == png
    )  # Already rendered pages stay usable.
    assert len(calls) == 2
    assert client.get(path, headers={"X-Agent-Id": "other"}).status_code == 404
    assert (
        client.get(base + f"/print/{generation['id']}/填写数据.xlsx").status_code
        == 404
    )
    second = generation["files"][1]
    failure = client.get(base + f"/print/{generation['id']}/{second['name']}")
    assert failure.status_code == 503 and "文字预览" in failure.json()["detail"]
    reopened = client.get(base).json()
    assert reopened["generations"] == case["generations"]
    bundle = client.get(base + f"/outputs/{generation['id']}/全部文书.zip")
    with ZipFile(io.BytesIO(bundle.content)) as archive:
        assert not any(name.endswith(".png") for name in archive.namelist())


def test_print_preview_per_page_cache_and_bounds(client, sources, monkeypatch):
    monkeypatch.setenv("OFFICECLI_SKIP_UPDATE", "0")
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    case = client.post(
        base + "/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    ).json()
    generation = case["generations"][0]
    path = base + f"/print/{generation['id']}/{generation['files'][0]['name']}"
    png = b"\x89PNG\r\n\x1a\n"
    calls = []

    def page_run(args, **kwargs):
        assert kwargs["env"]["OFFICECLI_NO_AUTO_RESIDENT"] == "1"
        assert kwargs["env"]["OFFICECLI_SKIP_UPDATE"] == "1"
        calls.append(args)
        if "stats" in args:
            return types.SimpleNamespace(returncode=0, stdout=b'{"pages":2}')
        assert args[args.index("--page") + 1] in ("1", "2")
        assert (
            args[args.index("--render") + 1] == "native"
            and "--grid" not in args
        )
        Path(args[-1]).write_bytes(png)
        return types.SimpleNamespace(returncode=0)

    monkeypatch.setattr(main, "office_cli", lambda: "officecli-test")
    monkeypatch.setattr(main.subprocess, "run", page_run)
    assert client.get(path + "?pages=true").json() == {"pages": 2}
    assert len(calls) == 1  # Metadata does not create a stitched image.
    for number in (1, 2):
        sheet = client.get(path + f"?page={number}")
        assert sheet.content == png and sheet.headers["X-Total-Pages"] == "2"
    assert len(calls) == 3
    monkeypatch.setattr(
        main,
        "office_cli",
        lambda: (_ for _ in ()).throw(ValueError("offline")),
    )
    assert client.get(path + "?pages=true").json() == {"pages": 2}
    assert client.get(path + "?page=1").content == png
    assert client.get(path + "?page=3").status_code == 404
    assert client.get(path + "?page=0").status_code == 422
    assert (
        client.get(
            path + "?page=1",
            headers={"X-Agent-Id": "other"},
        ).status_code
        == 404
    )
    assert len(calls) == 3


def test_real_excel_form_review_three_invitations_and_office_output(
    client,
    sources,
):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    assert (
        next(f["value"] for f in case["fields"] if f["key"] == "project.code")
        == "0012"
    )
    assert len(case["recipients"]) == 3
    result = client.post(base + "/review", json={"revision": case["revision"]})
    assert result.json()["can_generate"], result.text
    generated = client.post(
        base + "/generate",
        json={
            "revision": case["revision"],
            "review_token": result.json()["review_token"],
            "confirmed": True,
        },
    )
    assert generated.status_code == 200, generated.text
    generation = generated.json()["generations"][0]
    assert len(generation["files"]) == 4
    invite_texts = []
    for f in generation["files"]:
        assert f["preview_url"].startswith("/api/files/preview/")
        response = client.get(
            base + f"/outputs/{generation['id']}/{f['name']}",
        )
        assert response.status_code == 200
        doc = Document(io.BytesIO(response.content))
        text = "\n".join(p.text for p in doc.paragraphs)
        assert "{{" not in text and "{%" not in text
        assert "储气库 A & B <参数> 测试" in text
        assert "2026年11月1日" in text
        assert "2026年11月7日上午09:00" in text
        if f["recipient"] != "共用文件":
            assert f["recipient"] in text
            invite_texts.append(text)
    assert len(set(invite_texts)) == 3
    with ZipFile(
        io.BytesIO(
            client.get(
                base + f"/outputs/{generation['id']}/全部文书.zip",
            ).content,
        ),
    ) as archive:
        assert len(archive.namelist()) == 6
        workbook = load_workbook(
            io.BytesIO(
                archive.read(
                    main.project_name(case) + "_填写数据.xlsx",
                ),
            ),
        )
        assert workbook.sheetnames == [
            "变量配置",
            "受邀单位",
            "校核规则",
            "日期校核",
        ]
        audit = json.loads(
            archive.read(main.project_name(case) + "_核对记录.json"),
        )
    assert audit["revision"] == case["revision"]
    assert (
        client.post(
            base + "/generate",
            json={
                "revision": case["revision"],
                "review_token": result.json()["review_token"],
                "confirmed": True,
            },
        ).status_code
        == 409
    )


def test_missing_dates_conflicts_and_review_invalidation(client, sources):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    good = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    values = {f["key"]: f["value"] for f in case["fields"]}
    values["dates.issue"] = "2026-12-01"
    values["contact.name"] = ""
    saved = client.put(
        base,
        json={
            "revision": case["revision"],
            "name": "修改后的填报",
            "values": values,
            "recipients": case["recipients"],
        },
    ).json()
    assert (
        client.post(
            base + "/generate",
            json={
                "revision": saved["revision"],
                "review_token": good["review_token"],
                "confirmed": True,
            },
        ).status_code
        == 409
    )
    checked = client.post(
        base + "/review",
        json={"revision": saved["revision"]},
    ).json()
    assert not checked["can_generate"]
    assert any(r["status"] == "error" for r in checked["checks"])
    assert any(
        r["label"] == "联系人" and r["status"] == "missing"
        for r in checked["checks"]
    )
    assert (
        client.put(
            base,
            json={
                "revision": case["revision"],
                "name": "旧页面",
                "values": values,
                "recipients": case["recipients"],
            },
        ).status_code
        == 409
    )


def test_scope_isolation_and_paths(client, sources):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    assert (
        client.get(base, headers={"X-Agent-Id": "other-agent"}).status_code
        == 404
    )
    assert (
        client.get(
            "/api/document-forms/cases",
            headers={"X-Agent-Id": "other-agent"},
        ).json()
        == []
    )
    assert (
        client.get("/api/document-forms/cases/not-a-case").status_code == 404
    )
    assert client.get(base + "/outputs/invalid/draft.json").status_code == 404


def test_duplicate_variables_formulas_custom_rules_and_excel_roundtrip(
    sources,
):
    data = engine.read_excel(sources["变量管理表.xlsx"])
    case = dict(
        data,
        templates=[{"keys": ["project.unknown"], "per_recipient": False}],
    )
    assert any(r["field"] == "project.unknown" for r in engine.checks(case))
    case["templates"] = []
    data["fields"][0]["value"] = '=HYPERLINK("https://example.test")'
    exported = engine.export_excel(case)
    book = load_workbook(io.BytesIO(exported))
    assert book["变量配置"]["C2"].data_type == "s"
    assert engine.read_excel(exported)["fields"][0]["value"].startswith(
        "=HYPERLINK",
    )
    book["变量配置"]["C2"] = "=1+1"
    output = io.BytesIO()
    book.save(output)
    with pytest.raises(ValueError, match="使用了公式"):
        engine.read_excel(output.getvalue())
    book["变量配置"]["C2"] = "literal"
    book["变量配置"].append(["project.name", "重复字段", "x"])
    output = io.BytesIO()
    book.save(output)
    with pytest.raises(ValueError, match="重复"):
        engine.read_excel(output.getvalue())
    data = engine.read_excel(sources["变量管理表.xlsx"])
    case = dict(
        data,
        templates=[],
        rules=[
            {
                "label": "严格顺序",
                "start": "dates.issue",
                "end": "dates.issue",
                "equal": False,
            },
        ],
    )
    assert any(
        r["label"] == "严格顺序" and r["status"] == "error"
        for r in engine.checks(case)
    )


def test_split_runs_tables_headers_and_literal_xml():
    doc = Document()
    p = doc.add_paragraph()
    p.add_run("{{ project.").bold = True
    p.add_run("name }}").italic = True
    doc.add_table(rows=1, cols=1).cell(0, 0).text = "{{ project.name }}"
    doc.sections[0].header.paragraphs[0].text = "{{ project.name }}"
    source = io.BytesIO()
    doc.save(source)
    info = engine.template_info(source.getvalue(), "test.docx")
    assert info["keys"] == ["project.name"]
    output = engine.render_template(
        source.getvalue(),
        [{"key": "project.name", "value": "A & B <名称>"}],
    )
    result = Document(io.BytesIO(output))
    assert result.paragraphs[0].text == "A & B <名称>"
    assert result.tables[0].cell(0, 0).text == "A & B <名称>"
    assert result.sections[0].header.paragraphs[0].text == "A & B <名称>"
    assert result.paragraphs[0].runs[0].bold


def test_multiline_values_keep_each_paragraph_indent_font_and_spacing():
    # Inspect OOXML for character-based indentation and real paragraph breaks.
    # pylint: disable=protected-access
    from docx.shared import Pt

    doc = Document()
    for p in (
        doc.add_paragraph("{{ research.contents }}"),
        doc.add_table(rows=1, cols=1).cell(0, 0).paragraphs[0],
        doc.sections[0].header.paragraphs[0],
    ):
        if not p.text:
            p.add_run("{{ research.contents }}")
        p.paragraph_format.first_line_indent = Pt(24)
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(6)
        ind = p._p.pPr.find(qn("w:ind"))
        ind.set(qn("w:firstLineChars"), "200")
        p.runs[0].font.name = "Times New Roman"
        p.runs[0].font.size = Pt(12)
        p.runs[0].bold = True
    stream = io.BytesIO()
    doc.save(stream)
    result = Document(
        io.BytesIO(
            engine.render_template(
                stream.getvalue(),
                [
                    {
                        "key": "research.contents",
                        "kind": "textarea",
                        "value": "（1）A & B 2026\r\n第二段 <85%>\n第三段",
                    },
                ],
            ),
        ),
    )
    for paragraphs in (
        result.paragraphs,
        result.tables[0].cell(0, 0).paragraphs,
        result.sections[0].header.paragraphs,
    ):
        assert [p.text for p in paragraphs] == [
            "（1）A & B 2026",
            "第二段 <85%>",
            "第三段",
        ]
        for p in paragraphs:
            assert p.paragraph_format.first_line_indent == Pt(24)
            assert (
                p._p.pPr.find(qn("w:ind")).get(qn("w:firstLineChars")) == "200"
            )
            assert p.paragraph_format.line_spacing == 1.5
            assert p.paragraph_format.space_after == Pt(6)
            assert p.runs[0].font.name == "Times New Roman"
            assert p.runs[0].font.size == Pt(12) and p.runs[0].bold
            assert not p._p.xpath(".//w:br")


def test_bad_templates_and_unresolved_output_are_rejected(sources):
    with pytest.raises(ValueError):
        engine.template_info(b"not docx", "bad.docx")
    doc = Document()
    doc.add_paragraph("{{ project.__class__ }}")
    output = io.BytesIO()
    doc.save(output)
    with pytest.raises(ValueError):
        engine.template_info(output.getvalue(), "bad.docx")
    with pytest.raises(ValueError, match="模板标记"):
        engine.render_template(
            sources["谈判文件_示例模板.docx"],
            [
                dict(f, value="{{ unresolved }}")
                for f in engine.read_excel(sources["变量管理表.xlsx"])["fields"]
            ],
        )


def test_chinese_dates_and_excel_date_controls_round_trip(sources):
    book = load_workbook(io.BytesIO(sources["变量管理表.xlsx"]))
    for row in book["变量配置"].iter_rows(min_row=2):
        if row[0].value == "dates.issue":
            row[2].value = "2026年11月1日"
        if row[0].value == "events.qa_deadline":
            row[2].value = "2026年11月5日12时00分"
    book["受邀单位"]["B2"] = "2026年11月2日9时00分"
    stream = io.BytesIO()
    book.save(stream)
    data = engine.read_excel(stream.getvalue())
    assert (
        next(f["value"] for f in data["fields"] if f["key"] == "dates.issue")
        == "2026-11-01"
    )
    assert (
        next(
            f["value"]
            for f in data["fields"]
            if f["key"] == "events.qa_deadline"
        )
        == "2026-11-05T12:00"
    )
    assert data["recipients"][0]["start"] == "2026-11-02T09:00"
    assert engine.parsed_date("2026-11-02T09:00+08:00") is None
    assert engine.parsed_date("2026年2月30日") is None


def test_dict_method_names_are_rendered_as_excel_values():
    doc = Document()
    doc.add_paragraph("{{ project.items }} / {{ project.values }}")
    stream = io.BytesIO()
    doc.save(stream)
    result = engine.render_template(
        stream.getvalue(),
        [
            {"key": "project.items", "value": "测试项目"},
            {"key": "project.values", "value": "实际值"},
        ],
    )
    assert Document(io.BytesIO(result)).paragraphs[0].text == "测试项目 / 实际值"


def test_corrupt_workbook_and_unknown_date_values_preserve_existing_case(
    client,
    sources,
):
    case = create(client, sources)
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("bad.xlsx", b"broken")},
    )
    assert response.status_code == 422
    assert (
        client.get(f"/api/document-forms/cases/{case['id']}").json()[
            "revision"
        ]
        == case["revision"]
    )
    book = load_workbook(io.BytesIO(sources["变量管理表.xlsx"]))
    book["受邀单位"]["B2"] = "明天上午"
    stream = io.BytesIO()
    book.save(stream)
    with pytest.raises(ValueError, match="领取时间无法识别"):
        engine.read_excel(stream.getvalue())


def test_generate_requires_review_and_confirm(client, sources):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    assert (
        client.post(
            base + "/generate",
            json={
                "revision": case["revision"],
                "review_token": "forged",
                "confirmed": True,
            },
        ).status_code
        == 409
    )
    result = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert (
        client.post(
            base + "/generate",
            json={
                "revision": case["revision"],
                "review_token": result["review_token"],
                "confirmed": False,
            },
        ).status_code
        == 409
    )


def test_draft_checks_without_saving_and_direct_generation(
    client,
    sources,
    monkeypatch,
):
    case = create(client, sources)
    route = f"/api/document-forms/cases/{case['id']}"
    before = client.get(route).json()
    payload = {
        "revision": case["revision"],
        "name": case["name"],
        "values": values_for(case),
        "recipients": case["recipients"],
    }
    payload["values"]["dates.issue"] = ""
    payload["values"]["events.negotiation_time"] = "2026年11月7日上午9:00"
    checked = client.post(route + "/validate", json=payload)
    assert checked.status_code == 200, checked.text
    assert before["timeline_times"]["issue"]["start"] == "2026-11-01"
    assert checked.json()["timeline_times"]["issue"]["start"] == ""
    assert checked.json()["timeline_times"]["negotiation"] == {
        "key": "events.negotiation_time",
        "value": "2026年11月7日上午9:00",
        "start": "2026-11-07T09:00:00",
        "end": "",
    }
    issues = checked.json()["issues"]
    assert any(
        row["field"] == "dates.issue" and row["status"] == "missing"
        for row in issues
    )
    assert all(row["status"] != "ok" for row in issues)
    assert client.get(route).json() == before

    calls = []

    class Context:
        agent_id = "default"

        async def chat(self, prompt, session_id):
            calls.append((self.agent_id, prompt, session_id))
            return types.SimpleNamespace(
                text=json.dumps(
                    {
                        "issues": [
                            {"field": "project.name", "detail": "同一项目使用了两个名称"},
                        ],
                    },
                ),
            )

    monkeypatch.setattr(
        main.response_review,
        "inherit_model",
        lambda _agent: None,
    )
    client.app.dependency_overrides[main.get_scoped_ctx] = Context
    audited = client.post(route + "/agent-check", json=payload)
    assert audited.status_code == 200, audited.text
    assert audited.json()["issues"][0]["field"] == "project.name"
    assert calls[0][0] == "ugsci-response-review"
    assert case["id"] in calls[0][2]
    assert client.get(route).json() == before

    saved = client.put(route, json=payload).json()
    blocked = client.post(
        route + "/generate",
        json={"revision": saved["revision"]},
    )
    assert blocked.status_code == 422, blocked.text
    assert blocked.json()["detail"]["issues"] == issues
    assert not client.get(route).json()["generations"]
    payload["revision"] = saved["revision"]
    payload["values"] = values_for(case)
    saved = client.put(route, json=payload).json()
    generated = client.post(
        route + "/generate",
        json={"revision": saved["revision"]},
    )
    assert generated.status_code == 200, generated.text
    assert generated.json()["generations"][0]["files"]
    assert len(calls) == 1


def test_failed_batch_is_atomic_and_duplicate_names_are_safe(
    client,
    sources,
    monkeypatch,
):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    result = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    original = main.render_template
    count = 0

    def failing(*args, **kwargs):
        nonlocal count
        count += 1
        if count == 2:
            raise ValueError("模板错误")
        return original(*args, **kwargs)

    monkeypatch.setattr(main, "render_template", failing)
    assert (
        client.post(
            base + "/generate",
            json={
                "revision": case["revision"],
                "review_token": result["review_token"],
                "confirmed": True,
            },
        ).status_code
        == 422
    )
    assert client.get(base).json()["generations"] == []
    assert count == 2
    assert not list(main.ROOT.glob("*/*/staging-*"))


def unsized_workbook():
    """Anonymized version of the reported writer/layout, without dimensions."""
    book = Workbook(write_only=True)
    variables = book.create_sheet("变量配置")
    for row in [
        ["变量名称", "中文名称", "值"],
        ["project.name", "项目名称", "回归测试项目"],
        ["org.name", "邀请单位", "测试单位"],
        ["dates.issue", "文件落款日期", "2026-10-17"],
        [
            "events.invitation_time",
            "总体邀请函发放时段",
            "2026-07-02 09:00 ~ 2026-07-02 17:00",
        ],
        [
            "events.questions_time",
            "商务答疑时间段",
            "2026-07-03 09:00 ~ 2026-07-03 17:00",
        ],
        ["submission.deadline", "响应文件提交截止时间", "2026-07-04 17:00"],
        [
            "events.negotiation_time",
            "商务谈判时间段",
            "2026-07-05 09:00 ~ 2026-07-05 17:00",
        ],
        ["research.contents", "主要研究内容", "第一项\n第二项"],
    ]:
        variables.append(row)
    recipients = book.create_sheet("受邀单位")
    for row in [
        [
            "序号",
            "受邀单位（invitation.recipient）",
            "邀请函领取开始（YYYY-MM-DD HH:MM）",
            "邀请函领取结束（YYYY-MM-DD HH:MM）",
        ],
        [1, "甲单位", "2026-07-02 09:00", "2026-07-02 10:00"],
        [2],
        [3],
        [],
        ["说明：每家单位填写名称与独立领取时间。"],
    ]:
        recipients.append(row)
    audit = book.create_sheet("日期校核")
    audit.append(["旧结果", "=1+1"])
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()


def with_stale_dimensions(content):
    output = io.BytesIO()
    with (
        ZipFile(io.BytesIO(content)) as source,
        ZipFile(
            output,
            "w",
        ) as target,
    ):
        for name in source.namelist():
            payload = source.read(name)
            if name.startswith("xl/worksheets/") and name.endswith(".xml"):
                payload = payload.replace(
                    b"<sheetPr>",
                    b'<dimension ref="A1:A1"/><sheetPr>',
                    1,
                )
            target.writestr(name, payload)
    return output.getvalue()


@pytest.mark.parametrize("stale", [False, True])
def test_missing_or_stale_dimensions_annotated_headers_and_sparse_rows(stale):
    content = unsized_workbook()
    if stale:
        content = with_stale_dimensions(content)
    data = engine.read_excel(content)
    assert len(data["fields"]) == 8
    assert len(data["recipients"]) == 3
    assert data["recipients"][0] == {
        "name": "甲单位",
        "start": "2026-07-02T09:00",
        "end": "2026-07-02T10:00",
        "follow_start": False,
        "follow_end": False,
    }
    assert data["recipients"][1] == {
        "name": "",
        "start": "2026-07-02T09:00",
        "end": "2026-07-02T17:00",
        "follow_start": True,
        "follow_end": True,
    }
    checks = engine.checks(dict(data, templates=[]))
    assert any(
        r["label"] == "落款日期不晚于总体发放开始" and r["status"] == "error"
        for r in checks
    )
    assert not any("格式" in r["detail"] for r in checks)


def test_reported_workbook_layout_review_edit_generate_and_roundtrip(client):
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("变量表.xlsx", unsized_workbook())},
    )
    assert response.status_code == 200, response.text
    case = response.json()
    assert case["timeline_times"]["dispatch"] == {
        "key": "events.invitation_time",
        "value": "2026-07-02 09:00 ~ 2026-07-02 17:00",
        "start": "2026-07-02T09:00:00",
        "end": "2026-07-02T17:00:00",
    }
    assert case["timeline_times"]["response"]["key"] == "submission.deadline"
    base = f"/api/document-forms/cases/{case['id']}"
    templates = []
    for name, paragraph in [
        (
            "谈判文件.docx",
            "{{ project.name }} {{ events.invitation_time }} "
            "{{ dates.issue }}",
        ),
        (
            "邀请函.docx",
            "{{ invitation.recipient }} {{ events.invitation_time }} "
            "{{ dates.issue }}",
        ),
    ]:
        doc = Document()
        doc.add_paragraph(paragraph)
        output = io.BytesIO()
        doc.save(output)
        templates.append(("files", (name, output.getvalue())))
    response = client.post(
        base + "/templates",
        data={"revision": case["revision"]},
        files=templates,
    )
    assert response.status_code == 200, response.text
    case = response.json()
    assert [t["per_recipient"] for t in case["templates"]] == [False, True]
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert not review["can_generate"]
    assert any(r["status"] == "error" for r in review["checks"])
    values = {f["key"]: f["value"] for f in case["fields"]}
    values["dates.issue"] = "2026-07-01"
    recipients = [
        {
            "name": name,
            "start": f"2026-07-{day}T{hour}:00",
            "end": f"2026-07-{day}T{hour}:30",
        }
        for name, day, hour in [
            ("甲单位", "02", "09"),
            ("乙单位", "02", "11"),
            ("丙单位", "03", "07"),
        ]
    ]
    payload = {
        "revision": case["revision"],
        "name": "复核测试",
        "values": values,
        "recipients": recipients,
    }
    checked = client.post(base + "/validate", json=payload)
    assert checked.status_code == 200, checked.text
    assert checked.json()["issues"] == []
    case = client.put(
        base,
        json=payload,
    ).json()
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"], review
    response = client.post(
        base + "/generate",
        json={
            "revision": case["revision"],
            "review_token": review["review_token"],
            "confirmed": True,
        },
    )
    assert response.status_code == 200, response.text
    generation = response.json()["generations"][0]
    assert len(generation["files"]) == 4
    for item in generation["files"]:
        result = client.get(
            base + f"/outputs/{generation['id']}/{item['name']}",
        )
        paragraph = Document(io.BytesIO(result.content)).paragraphs[0].text
        if item["recipient"] == "共用文件":
            assert "2026年7月2日上午09:00至下午17:00" in paragraph
        else:
            recipient = next(
                r for r in recipients if r["name"] == item["recipient"]
            )
            assert engine.document_date(recipient["start"]) in paragraph
        assert "2026年7月1日" in paragraph
    exported = engine.read_excel(client.get(base + "/excel").content)
    assert exported["fields"] == case["fields"]
    assert exported["recipients"] == case["recipients"]


@pytest.mark.parametrize("limit", ["rows", "columns", "formula"])
def test_untrusted_dimensions_cannot_hide_limits_or_input_formulas(limit):
    book = Workbook(write_only=True)
    sheet = book.create_sheet("变量配置")
    sheet.append(["变量名称", "中文名称", "值"])
    sheet.append(
        ["project.name", "项目名称", "=1+1" if limit == "formula" else "项目"],
    )
    if limit == "columns":
        sheet.append([None] * 30 + ["超出列数"])
    if limit == "rows":
        for index in range(1000):
            sheet.append([f"p{index}", "测试", "值"])
    output = io.BytesIO()
    book.save(output)
    with pytest.raises(
        ValueError,
        match="使用了公式" if limit == "formula" else "最多支持",
    ):
        engine.read_excel(with_stale_dimensions(output.getvalue()))


@pytest.mark.parametrize(
    "value",
    [
        "2026-07-03 17:00 ~ 2026-07-03 09:00",
        "2026-07-03 09:00 ~ 明天",
        "2026-07-03 09:00 ~ 2026-07-04 18:00",
    ],
)
def test_time_ranges_reject_reversed_malformed_and_overlapping_events(value):
    data = engine.read_excel(unsized_workbook())
    for field in data["fields"]:
        if field["key"] == "dates.issue":
            field["value"] = "2026-07-01"
        if field["key"] == "events.questions_time":
            field["value"] = value
    data["recipients"] = data["recipients"][:1]
    results = engine.checks(
        dict(
            data,
            templates=[{"keys": ["project.name"], "per_recipient": False}],
        ),
    )
    assert any(
        r["status"] == "error"
        and r["field"] in {"events.questions_time", "submission.deadline"}
        for r in results
    )


@pytest.mark.parametrize("sheet_name", ["变量配置", "受邀单位", "校核规则"])
def test_empty_unsized_input_sections_have_clear_errors(sheet_name):
    book = Workbook(write_only=True)
    sheet = book.create_sheet("变量配置")
    if sheet_name != "变量配置":
        sheet.append(["变量名称", "中文名称", "值"])
        sheet.append(["project.name", "项目名称", "测试项目"])
        book.create_sheet(sheet_name)
    output = io.BytesIO()
    book.save(output)
    with pytest.raises(ValueError, match=sheet_name + "为空"):
        engine.read_excel(output.getvalue())


def test_recipient_pickup_follows_dispatch_and_precedes_later_events():
    data = engine.read_excel(unsized_workbook())
    data["recipients"] = data["recipients"][:1]
    data["recipients"][0]["start"] = "2026-07-02T08:30"
    data["recipients"][0]["end"] = "2026-07-02T17:30"
    for field in data["fields"]:
        if field["key"] == "dates.issue":
            field["value"] = "2026-07-01"
        if field["key"] == "submission.deadline":
            field["value"] = "2026-07-05T09:00"
    results = engine.checks(dict(data, templates=[]))
    assert not any(
        r["status"] == "error" and r["field"] == "recipient-0-end"
        for r in results
    )
    assert any(
        r["status"] == "error" and r["field"] == "events.negotiation_time"
        for r in results
    )
    assert any(
        r["field"] == "recipient-0-start"
        and r["detail"].startswith(
            "总体邀请函发放时段的开始时间不能晚于领取开始时间",
        )
        for r in results
    )

    data["recipients"][0].update(
        start="2026-11-07T14:30",
        end="2026-11-07T17:30",
    )
    end_errors = [
        r["detail"]
        for r in engine.checks(dict(data, templates=[]))
        if r["status"] == "error" and r["field"] == "recipient-0-end"
    ]
    assert end_errors == [
        "领取结束时间不能晚于商务答疑时间段的开始时间（2026-07-03 09:00）。"
        "当前领取结束时间为 2026-11-07 17:30。",
        "领取结束时间不能晚于响应文件提交截止时间（2026-07-05 09:00）。"
        "当前领取结束时间为 2026-11-07 17:30。",
        "领取结束时间不能晚于商务谈判时间段的开始时间（2026-07-05 09:00）。"
        "当前领取结束时间为 2026-11-07 17:30。",
    ]


def test_recipient_times_follow_dispatch_and_keep_roundtrip_overrides(
    client,
):
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("变量表.xlsx", unsized_workbook())},
    )
    case = response.json()
    base = f"/api/document-forms/cases/{case['id']}"

    def persist():
        response = client.put(
            base,
            json={
                "revision": case["revision"],
                "name": case["name"],
                "values": {f["key"]: f["value"] for f in case["fields"]},
                "recipients": case["recipients"],
            },
        )
        assert response.status_code == 200, response.text
        return response.json()

    assert case["recipients"][1]["follow_start"]
    assert case["recipients"][2]["start"] == case["recipients"][0]["start"]
    assert case["recipients"][2]["end"] == "2026-07-02T17:00"
    case["recipients"][1].update(start="2026-07-02T10:00", follow_start=False)
    case["recipients"][0].update(
        start="2026-07-02T09:30",
        end="2026-07-02T11:00",
    )
    case = persist()
    assert case["recipients"][1]["start"] == "2026-07-02T10:00"
    assert case["recipients"][1]["end"] == "2026-07-02T17:00"
    assert case["recipients"][2]["start"] == "2026-07-02T09:00"
    case["recipients"][1].update(end="", follow_end=False)
    case["recipients"][0]["end"] = "2026-07-02T12:00"
    case = persist()
    assert case["recipients"][1]["end"] == ""
    assert client.get(base).json()["recipients"] == case["recipients"]
    exported = engine.read_excel(client.get(base + "/excel").content)
    assert exported["recipients"] == case["recipients"]
    case["recipients"][1]["follow_start"] = True
    case = persist()
    assert case["recipients"][1]["start"] == "2026-07-02T09:00"
    for recipient, name in zip(case["recipients"], ("甲", "乙", "丙")):
        recipient.update(name=name, follow_start=True, follow_end=True)
    fields = {field["key"]: field for field in case["fields"]}
    fields["dates.issue"]["value"] = "2026-07-01"
    fields["events.invitation_time"][
        "value"
    ] = "2026-07-02 14:30 ~ 2026-07-02 18:00"
    case = persist()
    assert {(r["start"], r["end"]) for r in case["recipients"]} == {
        ("2026-07-02T14:30", "2026-07-02T18:00"),
    }
    checked = client.post(
        base + "/validate",
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": values_for(case),
            "recipients": case["recipients"],
        },
    )
    assert checked.status_code == 200, checked.text
    assert not any(
        r["field"].startswith("recipient-") for r in checked.json()["issues"]
    )
    fields = {field["key"]: field for field in case["fields"]}
    fields["events.invitation_time"]["value"] = "2026-07-02T14:30"
    case = persist()
    assert {r["end"] for r in case["recipients"]} == {"2026-07-02T17:30"}
    assert (
        engine.read_excel(client.get(base + "/excel").content)["recipients"]
        == case["recipients"]
    )


def test_independent_cross_day_recipient_end_survives_start_change():
    prior = {
        "name": "甲",
        "start": "2026-05-02T09:00",
        "end": "2026-05-20T10:00",
        "follow_end": False,
        "follow_start": False,
    }
    result = engine.recipient_defaults(
        [dict(prior, start="2026-05-01T09:00")],
        [prior],
    )
    assert result[0]["end"] == "2026-05-20T10:00"


def test_incomplete_post_meeting_draft_survives_reopen(client, sources):
    case = create(client, sources)
    base = "/api/document-forms/cases/" + case["id"]
    response = client.put(
        base,
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": values_for(case),
            "recipients": case["recipients"],
            "post_meeting_draft": {"members": "经办人", "offers": []},
        },
    )
    assert response.status_code == 200, response.text
    reopened = client.get(base).json()
    assert reopened["post_meeting_draft"]["members"] == "经办人"
    assert reopened["post_meeting_draft"]["offers"] == []
    assert reopened.get("post_meeting") is None


def test_legacy_explicit_times_are_preserved_and_empty_slots_can_follow():
    data = [
        {"name": "甲", "start": "2026-07-01T09:00", "end": "2026-07-01T17:00"},
        {"name": "乙", "start": "2026-07-02T10:00", "end": ""},
        {"name": "丙", "start": "", "end": ""},
    ]
    recipients = engine.recipient_defaults(data)
    assert recipients[1]["start"] == data[1]["start"]
    assert not recipients[1]["follow_start"]
    assert recipients[1]["follow_end"]
    assert recipients[1]["end"] == "2026-07-02T17:00"
    assert recipients[2]["start"] == data[0]["start"]
    assert data[2]["start"] == "", "Input must not be mutated"
    recipients.pop(0)
    adjusted = engine.recipient_defaults(recipients)
    assert not adjusted[0]["follow_start"]
    assert adjusted[1]["start"] == adjusted[0]["start"]


def test_empty_follow_modes_survive_excel_export_without_unit_names():
    data = engine.read_excel(unsized_workbook())
    data["recipients"] = engine.recipient_defaults(
        [{"name": "", "start": "", "end": ""}] * 3,
        dispatch=engine.recipient_dispatch(data),
    )
    result = engine.read_excel(engine.export_excel(dict(data, templates=[])))
    assert result["recipients"] == data["recipients"]


def test_defaults_auto_attach_to_new_cases_and_apply_to_existing_case(
    client,
    sources,
):
    old = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("旧草稿.xlsx", sources["变量管理表.xlsx"])},
    ).json()
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    result = client.post(
        base + "/defaults",
        json={"revision": case["revision"]},
    )
    assert result.status_code == 200, result.text
    assert result.json()["count"] == 2
    fresh = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("新草稿.xlsx", sources["变量管理表.xlsx"])},
    ).json()
    assert [t["per_recipient"] for t in fresh["templates"]] == [False, True]
    assert {t["id"] for t in fresh["templates"]}.isdisjoint(
        t["id"] for t in case["templates"]
    )
    assert [t["sha256"] for t in fresh["templates"]] == [
        t["sha256"] for t in case["templates"]
    ]
    review = client.post(
        f"/api/document-forms/cases/{fresh['id']}/review",
        json={"revision": fresh["revision"]},
    ).json()
    assert review["can_generate"]
    applied = client.post(
        f"/api/document-forms/cases/{old['id']}/defaults/apply",
        json={"revision": old["revision"]},
    )
    assert applied.status_code == 200, applied.text
    assert len(applied.json()["templates"]) == 2
    assert applied.json()["revision"] == old["revision"] + 1
    assert (
        client.post(
            base + "/defaults/apply",
            json={"revision": case["revision"]},
        ).status_code
        == 409
    )
    other = client.post(
        "/api/document-forms/cases",
        headers={"X-Agent-Id": "other"},
        files={"workbook": ("其他智能体.xlsx", sources["变量管理表.xlsx"])},
    ).json()
    assert other["templates"] == []


def test_bad_default_files_do_not_break_excel_import_or_existing_draft(
    client,
    sources,
):
    case = create(client, sources)
    base = f"/api/document-forms/cases/{case['id']}"
    client.post(
        base + "/defaults",
        json={"revision": case["revision"]},
    ).raise_for_status()
    library = next(main.ROOT.glob("*/default-templates/index.json")).parent
    next(library.glob("*.docx")).write_bytes(b"damaged")
    response = client.post(
        "/api/document-forms/cases",
        files={"workbook": ("仍可导入.xlsx", sources["变量管理表.xlsx"])},
    )
    assert response.status_code == 200, response.text
    draft = response.json()
    assert draft["templates"] == [] and draft["template_notice"]
    before = client.get(base).json()
    assert (
        client.post(
            f"/api/document-forms/cases/{draft['id']}/defaults/apply",
            json={"revision": draft["revision"]},
        ).status_code
        == 422
    )
    assert client.get(base).json() == before


@pytest.mark.parametrize(
    "source,expected",
    [
        ("2026-09-30", "2026年9月30日"),
        ("2026-10-22T14:30", "2026年10月22日下午14:30"),
        ("2026-10-22T00:00", "2026年10月22日凌晨00:00"),
        ("2026-10-22T12:00", "2026年10月22日中午12:00"),
        ("2026-10-22T19:15:30", "2026年10月22日晚上19:15:30"),
        (
            "2026-10-22 14:30 ~ 2026-10-22 17:30",
            "2026年10月22日下午14:30至17:30",
        ),
        (
            "2026-10-22 09:00 ~ 2026-10-22 14:30",
            "2026年10月22日上午09:00至下午14:30",
        ),
        (
            "2026-10-22 14:30 ~ 2026-10-23 09:00",
            "2026年10月22日下午14:30至2026年10月23日上午09:00",
        ),
        ("2026年10月22日下午2:30至5:30", "2026年10月22日下午14:30至17:30"),
    ],
)
def test_chinese_date_output_roundtrips_without_changing_instant(
    source,
    expected,
):
    assert engine.document_date(source) == expected
    assert engine.parsed_interval(source) == engine.parsed_interval(expected)
    assert engine.document_date(expected) == expected


def test_schedule_year_and_business_identifiers_are_not_confused_with_dates():
    field = {
        "key": "milestones.schedule",
        "label": "进度安排",
        "kind": "textarea",
        "value": "（1）2026.11：调研；\n（2）2026.11-2026.12：建模；\n（3）2027-01-05：验收。",
    }
    assert (
        engine.document_field_value(field)
        == "（1）2026年11月：调研；\n（2）2026年11月至2026年12月：建模；\n（3）2027年1月5日：验收。"
    )
    for key, value in [
        ("qualification.start_year", "2023"),
        ("project.code", "QW-2026-10-22-A"),
        ("budget.ceiling_number", "450000"),
        ("contact.phone", "010-12345678"),
    ]:
        assert (
            engine.document_field_value(
                {"key": key, "label": key, "value": value, "kind": "text"},
            )
            == value
        )
    assert engine.parsed_date("2026年10月22日上午14:30") is None
    assert engine.parsed_interval("2026年2月30日下午14:30至17:30") is None


def test_chinese_dates_reach_body_tables_headers_footers_and_keep_run_format():
    document = Document()
    run = document.add_paragraph().add_run("{{ dates.issue }}")
    run.bold = True
    run.underline = True
    document.add_table(rows=1, cols=1).cell(
        0,
        0,
    ).text = "{{ submission.deadline }}"
    document.sections[0].header.paragraphs[0].text = "{{ dates.issue }}"
    document.sections[0].footer.paragraphs[
        0
    ].text = "{{ events.negotiation_time }}"
    stream = io.BytesIO()
    document.save(stream)
    fields = [
        {"key": "dates.issue", "value": "2026-09-30", "kind": "date"},
        {
            "key": "submission.deadline",
            "value": "2026-10-16T17:30",
            "kind": "datetime-local",
        },
        {
            "key": "events.negotiation_time",
            "value": "2026-10-22 14:30 ~ 2026-10-22 17:30",
            "kind": "text",
        },
    ]
    output = Document(
        io.BytesIO(engine.render_template(stream.getvalue(), fields)),
    )
    assert output.paragraphs[0].text == "2026年9月30日"
    assert (
        output.paragraphs[0].runs[0].bold
        and output.paragraphs[0].runs[0].underline
    )
    assert output.tables[0].cell(0, 0).text == "2026年10月16日下午17:30"
    assert output.sections[0].header.paragraphs[0].text == "2026年9月30日"
    assert (
        output.sections[0].footer.paragraphs[0].text
        == "2026年10月22日下午14:30至17:30"
    )


def test_review_and_excel_share_chinese_dates_and_preserve_source(
    client,
    sources,
):
    case = create(client, sources)
    values = {f["key"]: f["value"] for f in case["fields"]}
    assert case["document_values"]["dates.issue"] == "2026年11月1日"
    assert case["recipient_document_times"][0] == "2026年11月2日上午09:00至11:00"
    assert values["dates.issue"] == "2026-11-01"
    base = f"/api/document-forms/cases/{case['id']}"
    review = client.post(
        base + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"]
    assert any("2026年11月" in r["detail"] for r in review["checks"])
    assert all("T09:00" not in r["detail"] for r in review["checks"])
    exported = client.get(base + "/excel").content
    workbook = load_workbook(io.BytesIO(exported))
    assert workbook["变量配置"].cell(1, 7).value == "文书显示"
    assert (
        workbook["受邀单位"].cell(2, 6).value
        == case["recipient_document_times"][0]
    )
    assert engine.read_excel(exported)["fields"] == case["fields"]


def _assert_selection_outputs(client, route, batch, vals):
    """Inspect actual generated Word/Excel fields and layout contracts."""
    outputs = {
        f["extension"]: client.get(
            route + "/outputs/" + batch["id"] + "/" + f["name"],
        ).content
        for f in batch["files"]
    }
    word = Document(io.BytesIO(outputs["docx"]))
    assert word.paragraphs[3].text == "时间：2026年8月31日"
    assert word.paragraphs[9].text == vals["selection.reliability"]
    assert word.paragraphs[11].text == vals["selection.overview"]
    signatures, members = word.tables
    cell = signatures.cell(0, 0)
    assert [p.text.strip() for p in cell.paragraphs[:3]] == [
        "附：论证成员签字表",
        "组长（签字）：",
        "组织实施单位（盖章）",
    ]
    assert "年  月  日" in cell.paragraphs[3].text
    # Verify the actual OOXML table anchoring and page break.
    table_xml = signatures._tbl  # pylint: disable=protected-access
    assert (
        table_xml.tblPr.find(qn("w:tblpPr")).get(qn("w:tblpYSpec")) == "bottom"
    )
    assert table_xml.xpath("./w:tr/w:trPr/w:cantSplit")
    assert table_xml.getnext().pPr.pageBreakBefore is not None
    for i in range(1, 6):
        assert members.cell(i, 0).text == vals[f"selection.member{i}_name"]
        assert members.cell(i, 4).text == ""
    sheet = load_workbook(io.BytesIO(outputs["xlsx"])).worksheets[0]
    assert sheet["C6"].value == 200 and sheet["C8"].value == 45
    assert sheet["C3"].value == 2026 and sheet["C12"].value == "010-12345678"
    assert sheet["C13"].value == "候选单位1、候选单位2、候选单位3"
    assert sheet["C15"].value == vals["selection.overview"]
    assert sheet["C9"].value == vals["selection.funding_source"]
    assert (
        next(
            d.formula1
            for d in sheet.data_validations.dataValidation
            if str(d.sqref) == "C9"
        )
        == '"股份,集团"'
    )
    assert sheet.max_column == 3
    assert sheet["C5"].alignment.wrap_text
    original = load_workbook(
        io.BytesIO(
            main.builtin.load_templates("selection")[
                main.builtin.SELECTION_NAMES[1]
            ],
        ),
    ).worksheets[0]
    assert str(sheet.merged_cells) == str(original.merged_cells)
    assert sheet.print_area == original.print_area


def test_selection_templates_generate_opinion_signature_sheet_and_upload_form(
    client,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "论证测试项目", "code": "S-1", "owner": "经办人"},
    ).json()
    base = "/api/document-forms/projects/" + project["id"]
    shared = values_for(project)
    shared.update(
        {
            "funding.project_name": "依托主项目",
            "funding.amount_wan": "200",
            "budget.ceiling_number": "450000",
            "funding.source": "股份",
            "contact.department": "测试所",
            "contact.name": "张工",
            "contact.office_phone": "010-12345678",
            "funding.wbs": "00123",
        },
    )
    project = client.put(
        base,
        json={
            "revision": project["revision"],
            "name": project["name"],
            "code": project["code"],
            "owner": project["owner"],
            "values": shared,
        },
    ).json()
    case = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "selection"},
    ).json()
    assert case["selection_schema"] == 1 and not case["recipients"]
    assert [t["name"] for t in case["templates"]] == list(
        main.builtin.SELECTION_NAMES,
    )
    vals = values_for(case)
    for field in case["fields"]:
        if field["key"].startswith("selection."):
            vals[field["key"]] = field["label"] + "测试内容"
    vals.update(
        {
            "selection.date": "2026-08-31",
            "selection.year": "2026",
            "selection.budget_wan": "45",
            "selection.overview": "完整的项目概况。",
            "selection.reliability": (
                "《论证测试项目》本次论证预算为45万元。依托《依托主项目》，"
                "WBS编码为00123，依托项目经费为200万元。经批准的计划可靠性说明。"
            ),
            "selection.relationship": "否",
            "selection.plan_type": "委托研发/技术服务计划",
            "selection.funding_source": "股份",
        },
    )
    for i in range(1, 4):
        vals[f"selection.partner{i}_name"] = f"候选单位{i}"
    route = "/api/document-forms/cases/" + case["id"]

    def save(values):
        return client.put(
            route,
            json={
                "revision": case["revision"],
                "name": case["name"],
                "values": values,
                "recipients": [],
            },
        ).json()

    case = save(vals)
    expected_reliability = (
        "《论证测试项目》本次论证预算为45万元。依托《依托主项目》，"
        "WBS编码为00123，依托项目经费为200万元。经批准的计划可靠性说明。"
    )
    assert values_for(case)["selection.reliability"] == expected_reliability
    vals["selection.reliability"] = expected_reliability
    review = client.post(
        route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"], review
    assert (
        client.post(
            route + "/generate",
            json={
                "revision": case["revision"],
                "confirmed": False,
                "review_token": review["review_token"],
            },
        ).status_code
        == 409
    )
    generated = client.post(
        route + "/generate",
        json={
            "revision": case["revision"],
            "confirmed": True,
            "review_token": review["review_token"],
        },
    )
    assert generated.status_code == 200, generated.text
    case = generated.json()
    batch = case["generations"][0]
    assert batch["stage_id"] == "selection"
    assert [f["name"] for f in batch["files"]] == [
        "01_论证意见及签字表_论证测试项目.docx",
        "02_非招标方案填报_论证测试项目.xlsx",
    ]
    _assert_selection_outputs(client, route, batch, vals)
    project = client.get(base).json()
    plan = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "plan"},
    ).json()
    assert "selection.budget_wan" not in values_for(plan)
    project = client.get(base).json()
    returned = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "selection"},
    ).json()
    assert values_for(returned)["selection.budget_wan"] == "45"
    assert returned["generations"][0] == batch
    case = returned
    invalid = values_for(case)
    invalid.update(
        {
            "selection.overview": "长" * 501,
            "selection.year": "26",
        },
    )
    case = save(invalid)
    blocked = client.post(
        route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert not blocked["can_generate"]
    assert {
        "selection.overview",
        "selection.year",
    } <= {c["field"] for c in blocked["checks"] if c["status"] == "error"}


# Keep the complete persistent approval transition and protected case name.
# pylint: disable-next=too-many-statements,line-too-long
def test_selection_opinions_link_approved_budget_and_candidates_without_losing_findings(  # noqa: E501
    client,
    tmp_path,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "联动项目", "code": "L1"},
    ).json()
    base = f"/api/document-forms/projects/{project['id']}"
    profile = values_for(project)
    profile.update(
        {
            "funding.project_name": "当前依托项目",
            "funding.amount_wan": "200",
            "funding.wbs": "WBS-001",
            "budget.ceiling_number": "470000",
            "contact.department": "测试所",
            "contact.name": "测试经办人",
            "contact.office_phone": "010-12345678",
        },
    )
    project = client.put(
        base,
        json={
            key: project[key] for key in ("revision", "name", "code", "owner")
        }
        | {"values": profile},
    ).json()
    material = next(
        m for m in project["stages"][0]["materials"] if "批复" in m["name"]
    )
    approval = (
        Path(__file__).parent / "fixtures/plan-approval.pdf"
    ).read_bytes()
    upload = base + f"/stages/plan/materials/{material['id']}/files"
    project = client.post(
        upload,
        data={"revision": project["revision"]},
        files={
            "file": ("计划批复.pdf", approval, "application/pdf"),
        },
    ).json()
    case = client.post(
        base + "/form",
        json={
            "revision": project["revision"],
            "stage_id": "selection",
        },
    ).json()
    route = f"/api/document-forms/cases/{case['id']}"
    fields = {f["key"]: f for f in case["fields"]}
    assert fields["selection.budget_wan"]["value"] == "45"
    assert "计划金额为45万元" in fields["selection.reliability"]["value"]
    assert "审查通过" not in fields["selection.qualification_review"]["value"]
    assert {"selection.reliability", "selection.qualification_review"} <= {
        c["field"] for c in engine.checks(case) if c["status"] == "missing"
    }
    # A real existing draft: replace only recognized repeated fact clauses.
    legacy = json.loads(
        next(tmp_path.rglob("draft.json")).read_text(encoding="utf-8"),
    )
    old = {
        "selection.partner1_name": "候选甲",
        "selection.partner2_name": "候选乙",
        "selection.partner3_name": "候选丙",
        "selection.reliability": (
            "《旧名》为2026年审查通过的技术服务实施计划，计划金额为47万元。依托《旧依托》，WBS"
            "编码旧码，依托项目经费为999万元，需补充资金落实证明。"
        ),
        "selection.qualification_review": "通过调研优选三家单位，分别为旧甲、旧乙、错误第三家。需补充资质证据。",
    }
    for field in legacy["fields"]:
        if field["key"] in old:
            field["value"] = old[field["key"]]
        for key in ("linked_parts", "linked_prefix", "opinion_required"):
            field.pop(key, None)
    next(tmp_path.rglob("draft.json")).write_text(
        json.dumps(legacy, ensure_ascii=False),
        encoding="utf-8",
    )
    case = client.get(route).json()
    fields = {f["key"]: f for f in case["fields"]}
    assert fields["selection.reliability"]["value"].endswith("需补充资金落实证明。")
    assert "《联动项目》" in fields["selection.reliability"]["value"]
    assert "《当前依托项目》" in fields["selection.reliability"]["value"]
    assert "WBS-001" in fields["selection.reliability"]["value"]
    assert "旧名" not in fields["selection.reliability"]["value"]
    assert "候选甲、候选乙、候选丙" in fields["selection.qualification_review"]["value"]
    assert "错误第三家" not in fields["selection.qualification_review"]["value"]
    assert fields["selection.qualification_review"]["value"].endswith(
        "需补充资质证据。",
    )
    assert any(
        "错误第三家" in p.read_text(encoding="utf-8")
        for p in tmp_path.rglob("*_before_selection_controls_*.json")
    )
    vals = values_for(case)
    for field in case["fields"]:
        if not vals[field["key"]]:
            vals[field["key"]] = field["label"] + "测试内容"
    vals.update(
        {
            "selection.partner3_name": "新候选丙",
            "selection.date": "2026-08-31",
            "selection.year": "2026",
            "selection.plan_type": "委托研发/技术服务计划",
            "selection.funding_source": "股份",
            "selection.relationship": "否",
        },
    )
    response = client.put(
        route,
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": vals,
            "recipients": [],
        },
    )
    assert response.status_code == 200, response.text
    case = response.json()
    assert "候选甲、候选乙、新候选丙" in values_for(case)["selection.qualification_review"]
    assert values_for(case)["selection.qualification_review"].endswith(
        "需补充资质证据。",
    )
    review = client.post(
        route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert review["can_generate"], review
    generated = client.post(
        route + "/generate",
        json={
            "revision": case["revision"],
            "confirmed": True,
            "review_token": review["review_token"],
        },
    ).json()
    batch = generated["generations"][0]
    doc_file = next(f for f in batch["files"] if f["extension"] == "docx")
    output_url = route + f"/outputs/{batch['id']}/{doc_file['name']}"
    original = client.get(output_url).content
    text = "\n".join(p.text for p in Document(io.BytesIO(original)).paragraphs)
    assert "计划金额为45万元" in text and "新候选丙" in text
    assert "错误第三家" not in text and "需补充资质证据。" in text
    # Replacing approval refreshes facts and invalidates review,
    # while preserving previously generated output bytes.
    project = client.get(base).json()
    revised = approval.replace(
        "45".encode("utf-16-be").hex().encode(),
        "44".encode("utf-16-be").hex().encode(),
    )
    client.post(
        upload,
        data={"revision": project["revision"]},
        files={
            "file": ("计划批复.pdf", revised, "application/pdf"),
        },
    ).raise_for_status()
    refreshed = client.get(route).json()
    assert values_for(refreshed)["selection.budget_wan"] == "44"
    assert "计划金额为44万元" in values_for(refreshed)["selection.reliability"]
    assert values_for(refreshed)["selection.reliability"].endswith(
        "需补充资金落实证明。",
    )
    assert refreshed["revision"] > generated["revision"]
    assert refreshed["generations"] == generated["generations"]
    assert client.get(output_url).content == original
    assert (
        client.post(
            route + "/generate",
            json={
                "revision": generated["revision"],
                "confirmed": True,
                "review_token": review["review_token"],
            },
        ).status_code
        == 409
    )


# Keep the migration, edit and stored-output assertions in one transition.
# pylint: disable-next=too-many-statements
def test_inline_opinion_restores_original_prose_and_saves_reference_templates(
    client,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "原文恢复项目"},
    ).json()
    case = client.post(
        f"/api/document-forms/projects/{project['id']}/form",
        json={"revision": project["revision"], "stage_id": "selection"},
    ).json()
    route = f"/api/document-forms/cases/{case['id']}"
    root = next(main.ROOT.iterdir())
    source = main.folder(root, case["id"]) / "draft.json"
    old = json.loads(source.read_text(encoding="utf-8"))
    original = (
        "《旧名》为2026年审查通过的技术服务实施计划，计划金额为45.0万元。依托《旧依托》，W"
        "BS编码旧码，依托项目经费为200.0万元，依托项目可靠性强。"
    )
    qualification = "通过调研优选三家单位，分别为旧甲、旧乙、旧丙。经论证，资质证明齐全。"
    old_values = {
        "selection.reliability": original,
        "selection.qualification_review": qualification,
    }
    for field in old["fields"]:
        if field["key"] in old_values:
            field["value"] = old_values[field["key"]]
            for key in list(field):
                if key.startswith("linked_"):
                    field.pop(key)
    history = main.project_store.path(root, project["id"]) / "form-history"
    history.mkdir(exist_ok=True)
    backup = history / f"{case['id']}_before_selection_controls_r100.json"
    backup.write_text(json.dumps(old, ensure_ascii=False), encoding="utf-8")
    legacy = json.loads(json.dumps(old))
    for field in legacy["fields"]:
        if field["key"] in old_values:
            notes = main.builtin.selection_opinion_notes(
                field,
                field["value"],
                "",
            )
            field.update(
                value="已改写的引用资料。" + notes,
                linked_prefix="已改写的引用资料。",
                linked_parts=["已改写的引用资料。"],
            )
        if field["key"] == "selection.year":
            field["value"] = "2026"
        if field["key"] == "selection.partner1_name":
            field["value"] = "当前甲"
        if field["key"] == "selection.partner2_name":
            field["value"] = "当前乙"
        if field["key"] == "selection.partner3_name":
            field["value"] = "当前丙"
    source.write_text(json.dumps(legacy, ensure_ascii=False), encoding="utf-8")
    restored = client.get(route).json()
    fields = {f["key"]: f for f in restored["fields"]}
    template = fields["selection.reliability"]["linked_template"]
    assert template == (
        "《【project.name】》为【selection.year】年审查通过的技术服务实施"
        "计划，计划金额为【selection.budget_wan|1】万元。依托《【fundin"
        "g.project_name】》，WBS编码【funding.wbs】，依托项目经费为【f"
        "unding.amount_wan|1】万元，依托项目可靠性强。"
    )
    assert (
        fields["selection.qualification_review"]["value"]
        == "通过调研优选三家单位，分别为当前甲、当前乙、当前丙。经论证，资质证明齐全。"
    )
    assert backup.read_text(encoding="utf-8") == json.dumps(
        old,
        ensure_ascii=False,
    )
    assert client.get(route).json()["revision"] == restored["revision"]
    edited = template.replace(
        "依托项目可靠性强。",
        "经核实，依托项目可靠性强。\n保留我的第二段意见。",
    )
    payload = {
        "revision": restored["revision"],
        "name": restored["name"],
        "recipients": [],
        "values": values_for(restored),
        "opinion_templates": {"selection.reliability": edited},
    }
    response = client.put(route, json=payload)
    assert response.status_code == 200, response.text
    saved = response.json()
    field = next(
        f for f in saved["fields"] if f["key"] == "selection.reliability"
    )
    assert field["linked_template"] == edited
    assert "为2026年审查通过的技术服务实施计划，计划金额为" in field["value"]
    assert field["value"].endswith("经核实，依托项目可靠性强。\n保留我的第二段意见。")
    assert "【" not in field["value"] and "已改写" not in field["value"]
    assert client.get(route).json() == saved
    payload.update(
        revision=saved["revision"],
        values=values_for(saved),
        opinion_templates={"selection.reliability": "【private.secret】"},
    )
    assert client.put(route, json=payload).status_code == 422
    assert client.get(route).json() == saved
    payload.update(opinion_templates={"selection.reliability": ""})
    cleared = client.put(route, json=payload).json()
    empty = next(
        f for f in cleared["fields"] if f["key"] == "selection.reliability"
    )
    assert empty["value"] == "" and empty["opinion_empty"]
    assert any(
        c["field"] == "selection.reliability" and c["status"] == "missing"
        for c in engine.checks(cleared)
    )


def test_selection_controls_bind_budget_to_profile_and_reject_invalid_choices(
    client,
    tmp_path,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "金额引用测试", "code": "C1", "owner": "经办人"},
    ).json()
    base = "/api/document-forms/projects/" + project["id"]
    profile = values_for(project)
    profile["budget.ceiling_number"] = "450,123.45"
    project = client.put(
        base,
        json={
            key: project[key] for key in ("revision", "name", "code", "owner")
        }
        | {"values": profile},
    ).json()
    case = client.post(
        base + "/form",
        json={"revision": project["revision"], "stage_id": "selection"},
    ).json()
    route = "/api/document-forms/cases/" + case["id"]
    fields = {f["key"]: f for f in case["fields"]}
    assert fields["selection.budget_wan"]["value"] == "45.012345"
    assert fields["selection.budget_wan"]["read_only"] is True
    assert fields["selection.funding_source"]["options"] == ["股份", "集团"]
    assert (
        fields["selection.plan_type"]["options"]
        == main.builtin.SELECTION_CHOICES["selection.plan_type"]
    )
    # Migrated legacy singleton forms may only be linked from the project
    # index.
    draft_path = next(tmp_path.rglob("draft.json"))
    legacy = json.loads(draft_path.read_text(encoding="utf-8"))
    legacy.pop("project_id")
    for field in legacy["fields"]:
        field.pop("options", None)
        field.pop("read_only", None)
        if field["key"] == "selection.budget_wan":
            field["value"] = "999"
    draft_path.write_text(
        json.dumps(legacy, ensure_ascii=False),
        encoding="utf-8",
    )
    case = client.get(route).json()
    assert case["project_id"] == project["id"]
    assert values_for(case)["selection.budget_wan"] == "45.012345"
    assert next(
        f for f in case["fields"] if f["key"] == "selection.budget_wan"
    )["read_only"]
    assert list(tmp_path.rglob("*_before_selection_controls_*.json"))
    values = values_for(case)
    values["selection.budget_wan"] = "1"
    rejected = client.put(
        route,
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": values,
            "recipients": [],
        },
    )
    assert rejected.status_code == 422
    assert (
        values_for(client.get(route).json())["selection.budget_wan"]
        == "45.012345"
    )
    values = values_for(case)
    values.update(
        {"selection.plan_type": "任意计划", "selection.funding_source": "瑞德"},
    )
    case = client.put(
        route,
        json={
            "revision": case["revision"],
            "name": case["name"],
            "values": values,
            "recipients": [],
        },
    ).json()
    review = client.post(
        route + "/review",
        json={"revision": case["revision"]},
    ).json()
    assert {"selection.plan_type", "selection.funding_source"} <= {
        row["field"] for row in review["checks"] if row["status"] == "error"
    }
    project = client.get(base).json()
    profile["budget.ceiling_number"] = "460000"
    client.put(
        base,
        json={
            key: project[key] for key in ("revision", "name", "code", "owner")
        }
        | {"values": profile},
    ).raise_for_status()
    refreshed = client.get(route).json()
    assert values_for(refreshed)["selection.budget_wan"] == "46"
    assert refreshed["revision"] > case["revision"]
    assert values_for(refreshed)["selection.plan_type"] == "任意计划"
    assert refreshed["generations"] == case["generations"]


def test_project_profile_excel_import_previews_shared_values_without_mutation(
    client,
    sources,
):
    project = client.post(
        "/api/document-forms/projects",
        json={"name": "原项目", "code": "P-01", "owner": "原经办人"},
    ).json()
    base = "/api/document-forms/projects/" + project["id"]
    before = client.get(base).json()
    response = client.post(
        base + "/profile/import",
        data={"revision": before["revision"]},
        files={"workbook": ("旧变量模板.xlsx", sources["变量管理表.xlsx"])},
    )
    assert response.status_code == 200, response.text
    imported = response.json()
    incoming = values_for(imported)
    assert incoming["project.name"] == "储气库 A & B <参数> 测试"
    assert incoming["project.code"] == "0012"
    assert incoming["contact.office_phone"] == "01234567890"
    assert "dates.issue" not in incoming
    assert "events.location" not in incoming
    assert client.get(base).json() == before
    saved = client.put(
        base,
        json={
            "revision": before["revision"],
            "name": incoming["project.name"],
            "code": incoming["project.code"],
            "owner": before["owner"],
            "values": incoming,
        },
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["owner"] == "原经办人"
    assert values_for(saved.json())["contact.office_phone"] == "01234567890"
    assert (
        client.post(
            base + "/profile/import",
            data={"revision": before["revision"]},
            files={"workbook": ("旧变量模板.xlsx", sources["变量管理表.xlsx"])},
        ).status_code
        == 409
    )
    current = client.get(base).json()
    book = load_workbook(io.BytesIO(sources["变量管理表.xlsx"]))
    for row in book["变量配置"].iter_rows(min_row=2):
        row[2].value = (
            ""
            if row[0].value.startswith(
                ("project.", "organization.", "contact."),
            )
            else row[2].value
        )
    content = io.BytesIO()
    book.save(content)
    blank = client.post(
        base + "/profile/import",
        data={"revision": current["revision"]},
        files={"workbook": ("空白模板.xlsx", content.getvalue())},
    )
    assert blank.status_code == 422
    for filename, payload in [
        ("错误.xlsx", b"broken"),
        ("错误.xls", sources["变量管理表.xlsx"]),
    ]:
        assert client.post(
            base + "/profile/import",
            data={"revision": current["revision"]},
            files={"workbook": (filename, payload)},
        ).status_code in {400, 422}
    for row in book["变量配置"].iter_rows(min_row=2):
        if row[0].value == "project.code":
            row[2].value = "=1+1"
    content = io.BytesIO()
    book.save(content)
    assert (
        client.post(
            base + "/profile/import",
            data={"revision": current["revision"]},
            files={"workbook": ("公式.xlsx", content.getvalue())},
        ).status_code
        == 422
    )
    assert client.get(base).json() == current
    assert (
        client.get(
            base,
            headers={"X-Agent-Id": "other-profile-import"},
        ).status_code
        == 404
    )
