# -*- coding: utf-8 -*-
"""Agent-facing Word pagination and read-only rendering contracts."""

import json
import subprocess
from pathlib import Path
from unittest.mock import AsyncMock

import pytest

from qwenpaw.agents.tools import office_pagination as pagination
from qwenpaw.agents.tools import office_tools as office


@pytest.mark.asyncio
async def test_page_checks_use_fresh_copies_and_remove_them_on_failure(
    tmp_path,
    monkeypatch,
):
    source = tmp_path / "changed.docx"
    snapshots = []

    def cli(cmd, **kwargs):
        assert kwargs["env"]["OFFICECLI_NO_AUTO_RESIDENT"] == "1"
        assert kwargs["env"]["OFFICECLI_SKIP_UPDATE"] == "1"
        snapshot = Path(cmd[2])
        assert snapshot != source and snapshot.suffix == ".docx"
        assert snapshot.read_bytes() == source.read_bytes()
        snapshots.append(snapshot)
        raise subprocess.TimeoutExpired(cmd, 60)

    monkeypatch.setattr(office.subprocess, "run", cli)
    for content in (b"initial report", b"corrected"):
        source.write_bytes(content)
        result = await office.office_check_pagination(str(source))
        assert json.loads(result.content[0].text)["error_code"] == (
            "OFFICE_PAGINATION_TIMEOUT"
        )
        assert source.read_bytes() == content
        assert not snapshots[-1].exists()
    assert len(set(snapshots)) == 2
    missing = tmp_path / "missing.docx"
    result = await office.office_check_pagination(str(missing))
    assert json.loads(result.content[0].text)["error_code"] == (
        "OFFICE_DOCUMENT_UNREADABLE"
    )
    assert len(snapshots) == 2


def _page(text="", *, table=False, objects=False, overflow=False):
    return {
        "text": text,
        "has_objects": table or objects,
        "overflow": overflow,
        "tables": (
            [{"path": "/body/table[1]", "rows": 2, "outside_body": False}]
            if table
            else []
        ),
    }


@pytest.fixture(name="html_engine")
def _html_engine(monkeypatch):
    # A normal Word preview can exceed the 50k limit on the user-facing
    # HTML tool. The pagination script at the end must reach the renderer.
    html = b"<html>" + b"x" * 60000 + b"<script>paginate()</script></html>"
    cli = AsyncMock(return_value=subprocess.CompletedProcess([], 0, html, b""))
    monkeypatch.setattr(office, "_officecli_bin", lambda: "officecli")
    monkeypatch.setattr(office, "_communicate_officecli", cli)
    render = AsyncMock(
        return_value={
            "title": "PAGES:5|MAP:_Toc11=3",
            "pages": [
                _page("审核表 " + "项目简介 " * 20 + "经理意见", table=True),
                _page("签字区", table=True, overflow=True),
                _page("报告 正文 结果"),
                _page(),
                _page(objects=True),
            ],
        },
    )
    monkeypatch.setattr(pagination, "_render", render)
    return cli, render


@pytest.mark.asyncio
async def test_word_pagination_reports_split_tables_and_body_boundaries(
    tmp_path,
    html_engine,
):
    cli, render = html_engine
    path = str(tmp_path / "审核表.docx")
    result = await office.office_check_pagination(
        path,
        markers=["经理意见", "报告正文", "未填写"],
        max_pages=1,
    )
    data = json.loads(result.content[0].text)
    assert data["ok"] and not data["native_word_verified"]
    assert data["page_count"] == 5 and data["next_page"] == 2
    assert len(data["pages"]) == 1
    page = data["pages"][0]
    assert page["last_text"].endswith("经理意见")
    assert page["tables"][0]["first_page"] == 1
    assert page["tables"][0]["last_page"] == 2
    assert data["markers"] == [
        {"marker": "经理意见", "pages": [1], "at_start": []},
        {"marker": "报告正文", "pages": [3], "at_start": [3]},
        {"marker": "未填写", "pages": [], "at_start": []},
    ]
    assert cli.await_args.args[0] == ["officecli", "view", path, "html"]
    render.assert_awaited_once_with(cli.return_value.stdout)
    assert not list(tmp_path.iterdir())

    result = await office.office_check_pagination(path, start_page=2)
    data = json.loads(result.content[0].text)
    assert data["pages"][0]["possible_overflow"]
    assert data["pages"][2]["possibly_blank"]
    assert not data["pages"][3]["possibly_blank"]
    assert data["next_page"] is None


@pytest.mark.asyncio
@pytest.mark.parametrize("signal", ["Not paginated", "PAGES:1"])
async def test_pagination_never_accepts_unfinished_or_stale_layout(
    signal,
    html_engine,
    tmp_path,
):
    cli, render = html_engine
    path = str(tmp_path / "draft.docm")
    render.return_value["title"] = signal
    result = await office.office_check_pagination(path)
    data = json.loads(result.content[0].text)
    assert not data["ok"] and data["pagination"] == "unverified"
    assert data["error_code"] == "OFFICE_PAGINATION_INCOMPLETE"
    assert data["file_path"] == path and "page_count" not in data
    assert cli.await_count == 1
    render.return_value["title"] = "PAGES:5"
    result = await office.office_check_pagination(path)
    assert json.loads(result.content[0].text)["page_count"] == 5
    assert cli.await_count == 2


@pytest.mark.asyncio
async def test_pagination_failure_does_not_start_desktop_or_guess(
    html_engine,
    tmp_path,
):
    cli, render = html_engine
    path = str(tmp_path / "test.docx")
    cli.side_effect = [
        FileNotFoundError("officecli"),
        subprocess.TimeoutExpired("officecli", 60),
        subprocess.CompletedProcess([], 1, b"", b"unreadable document"),
        cli.return_value,
    ]
    render.side_effect = pagination.PaginationError(
        "OFFICE_BROWSER_FAILED",
        "Chromium unavailable",
    )
    for code in (
        "OFFICE_ENGINE_UNAVAILABLE",
        "OFFICE_PAGINATION_TIMEOUT",
        "OFFICE_HTML_FAILED",
        "OFFICE_BROWSER_FAILED",
    ):
        result = await office.office_check_pagination(path)
        data = json.loads(result.content[0].text)
        assert data["error_code"] == code
        assert data["pagination"] == "unverified"
        assert "page_count" not in data
    assert cli.await_count == 4
    assert all(
        call.args[0] == ["officecli", "view", path, "html"]
        for call in cli.await_args_list
    )
    assert render.await_count == 1


@pytest.mark.asyncio
async def test_word_stats_use_read_only_html_page_count(
    html_engine,
    monkeypatch,
    tmp_path,
):
    cli, _ = html_engine
    monkeypatch.setattr(office, "_officecli_available", lambda: True)
    path = str(tmp_path / "report.docx")
    cli.side_effect = [
        subprocess.CompletedProcess(
            [],
            0,
            b'{"success":true,"data":{"words":4,"pageCount":1}}',
            b"",
        ),
        cli.return_value,
    ]
    result = await office.office_get_stats(path, page_count=True)
    data = json.loads(result.content[0].text)["data"]
    assert data["pageCount"] == 5 and data["words"] == 4
    assert "HTML" in data["pageCountSource"]
    assert [call.args[0] for call in cli.await_args_list] == [
        ["officecli", "view", path, "stats", "--json"],
        ["officecli", "view", path, "html"],
    ]


@pytest.mark.asyncio
async def test_pagination_rejects_invalid_requests_before_rendering(
    html_engine,
    monkeypatch,
):
    cli, _ = html_engine
    monkeypatch.setattr(office, "_officecli_available", lambda: True)
    for path, options in (
        ("notes.txt", {}),
        ("report.docx", {"start_page": 0}),
        ("report.docx", {"max_pages": 13}),
        ("report.docx", {"markers": [" "]}),
    ):
        result = await office.office_check_pagination(path, **options)
        assert json.loads(result.content[0].text)["ok"] is False
    result = await office.office_view_screenshot("report.docx", render="auto")
    assert json.loads(result.content[0].text)["ok"] is False
    cli.assert_not_awaited()
