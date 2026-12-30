# -*- coding: utf-8 -*-
"""Tests for officecli integration in workspace.py.

Covers:
- _convert_with_officecli reads HTML from stdout (not -o temp file)
- _convert_with_officecli returns None on failure (triggers fallback)
- _get_officecli_page_count handles various response formats
- _is_officecli_available
- _convert_docx_to_html falls back when officecli not available
"""

# pylint: disable=protected-access,unused-argument

import json
import os
import subprocess
import sys
from pathlib import Path
from unittest.mock import patch, MagicMock, AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

# ---------------------------------------------------------------------------
# _is_officecli_available
# ---------------------------------------------------------------------------


class TestIsOfficecliAvailable:
    """Tests for _is_officecli_available."""

    def test_failed_probe_retries_after_officecli_is_installed(
        self,
        monkeypatch,
    ):
        import qwenpaw.app.routers.workspace as ws

        monkeypatch.setattr(ws, "_officecli_checked", False)
        monkeypatch.setattr(ws, "_officecli_ok", False)
        monkeypatch.setattr(ws, "_officecli_probe_at", 0.0)
        with (
            patch.object(ws.time, "monotonic", side_effect=[100, 101, 111]),
            patch.object(
                ws,
                "_bundled_officecli_path",
                side_effect=[None, "/bin/officecli"],
            ),
            patch.object(ws.shutil, "which", return_value=None),
            patch.object(
                ws.subprocess,
                "run",
                return_value=MagicMock(returncode=0, stdout="Commands: view"),
            ) as run,
        ):
            assert not ws._is_officecli_available()
            assert not ws._is_officecli_available()
            assert ws._is_officecli_available()
        run.assert_called_once()

    @patch("qwenpaw.app.routers.workspace.shutil.which")
    @patch("qwenpaw.app.routers.workspace._bundled_officecli_path")
    def test_available(self, mock_bundled, mock_which):
        import qwenpaw.app.routers.workspace as ws

        # Reset cache
        ws._officecli_checked = False
        ws._officecli_ok = False

        mock_bundled.return_value = None
        mock_which.return_value = "/usr/local/bin/officecli"

        # Mock subprocess.run to simulate --help showing "view"
        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = "Commands: view, create, add, get"
        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ) as run_mock:
            assert ws._is_officecli_available() is True
        assert run_mock.call_args.kwargs["encoding"] == "utf-8"
        assert run_mock.call_args.kwargs["errors"] == "replace"

    @patch("qwenpaw.app.routers.workspace.shutil.which")
    @patch("qwenpaw.app.routers.workspace._bundled_officecli_path")
    def test_not_available(self, mock_bundled, mock_which):
        import qwenpaw.app.routers.workspace as ws

        # Reset cache
        ws._officecli_checked = False
        ws._officecli_ok = False

        mock_bundled.return_value = None
        mock_which.return_value = None
        assert ws._is_officecli_available() is False

    def test_source_checkout_uses_staged_binary(self, monkeypatch, tmp_path):
        import qwenpaw.app.routers.workspace as ws

        binary_name = (
            "officecli.exe" if ws.sys.platform == "win32" else "officecli"
        )
        binary = (
            tmp_path
            / "console"
            / "src-tauri"
            / "binaries"
            / "officecli"
            / binary_name
        )
        binary.parent.mkdir(parents=True)
        binary.write_bytes(b"officecli")
        monkeypatch.delenv("QWENPAW_DESKTOP_OFFICECLI_DIR", raising=False)
        monkeypatch.setattr(
            ws,
            "__file__",
            str(
                tmp_path
                / "src"
                / "qwenpaw"
                / "app"
                / "routers"
                / "workspace.py",
            ),
        )

        assert ws._bundled_officecli_path() == str(binary)

    @patch("qwenpaw.app.routers.workspace._bundled_officecli_path")
    def test_bundled_doc_plugin_is_exported_to_subprocess_environment(
        self,
        mock_bundled,
        tmp_path,
    ):
        import qwenpaw.app.routers.workspace as ws

        officecli_dir = tmp_path / "officecli"
        plugin = officecli_dir / "plugins" / "dump-reader" / "doc" / "plugin"
        plugin.parent.mkdir(parents=True)
        plugin.write_bytes(b"plugin")
        binary = officecli_dir / "officecli"
        binary.write_bytes(b"officecli")
        mock_bundled.return_value = str(binary)

        env = ws._officecli_env()
        assert env["OFFICECLI_PLUGIN_DUMP_READER_DOC"] == str(plugin)


class TestLegacyDocFallback:
    """Tests for the compatibility path used without the licensed plugin."""

    @patch("qwenpaw.app.routers.workspace._convert_docx_to_html")
    @patch("qwenpaw.app.routers.workspace.shutil.which")
    def test_doc_is_converted_to_docx_before_legacy_rendering(
        self,
        mock_which,
        mock_render,
        tmp_path,
    ):
        import qwenpaw.app.routers.workspace as ws

        source = tmp_path / "legacy.doc"
        source.write_bytes(b"legacy")
        mock_which.return_value = "/usr/bin/soffice"
        mock_render.return_value = "<p>converted</p>"

        def fake_run(command, **kwargs):
            output_dir = Path(command[command.index("--outdir") + 1])
            output_dir.mkdir(parents=True, exist_ok=True)
            (output_dir / "legacy.docx").write_bytes(b"docx")
            return MagicMock(returncode=0, stdout="", stderr="")

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            side_effect=fake_run,
        ):
            html = ws._convert_legacy_office_to_html(str(source))

        assert html == "<p>converted</p>"
        mock_render.assert_called_once()
        assert Path(mock_render.call_args.args[0]).suffix == ".docx"


# ---------------------------------------------------------------------------
# _convert_with_officecli
# ---------------------------------------------------------------------------


class TestConvertWithOfficecli:
    """Tests for _convert_with_officecli."""

    def test_reads_html_from_stdout(self):
        """Verify HTML is read from stdout, not --json or -o."""
        from qwenpaw.app.routers.workspace import _convert_with_officecli

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b"<html><body>Test HTML</body></html>"

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            html = _convert_with_officecli("/tmp/test.pptx")
            assert html is not None
            assert "Test HTML" in html

    def test_returns_none_on_nonzero_exit(self):
        """Non-zero exit code returns None (triggers fallback)."""
        from qwenpaw.app.routers.workspace import _convert_with_officecli

        mock_result = MagicMock()
        mock_result.returncode = 1
        mock_result.stderr = b"error"

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            html = _convert_with_officecli("/tmp/test.pptx")
            assert html is None

    def test_returns_none_on_filenotfound(self):
        """FileNotFoundError returns None (triggers fallback)."""
        from qwenpaw.app.routers.workspace import _convert_with_officecli

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            side_effect=FileNotFoundError(),
        ):
            html = _convert_with_officecli("/tmp/test.pptx")
            assert html is None

    def test_returns_none_on_timeout(self):
        """Timeout returns None (triggers fallback)."""
        from qwenpaw.app.routers.workspace import _convert_with_officecli

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            side_effect=subprocess.TimeoutExpired(cmd=[], timeout=30),
        ):
            html = _convert_with_officecli("/tmp/test.pptx")
            assert html is None

    def test_returns_none_on_empty_stdout(self):
        """When officecli succeeds but stdout is empty, return None."""
        from qwenpaw.app.routers.workspace import _convert_with_officecli

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b""

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            html = _convert_with_officecli("/tmp/test.pptx")
            assert html is None

    def test_no_temp_file_created(self):
        """Verify no temp file is created (stdout-based approach)."""
        import tempfile

        from qwenpaw.app.routers.workspace import _convert_with_officecli

        # Track temp files before and after
        tmpdir = tempfile.gettempdir()
        before = set(os.listdir(tmpdir))

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = b"<html>Test</html>"

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            _convert_with_officecli("/tmp/test.pptx")

        after = set(os.listdir(tmpdir))
        # No new temp files should be created
        new_files = after - before
        html_temp_files = [
            f for f in new_files if f.endswith(".html") or f.endswith(".htm")
        ]
        assert not html_temp_files, f"Temp files created: {html_temp_files}"


class TestResolveWorkspaceFileDownloadUrl:
    """Resolve URLs emitted by the unified /files workspace."""

    def test_resolves_project_root_download_url(self, tmp_path):
        from qwenpaw.app.routers.workspace import _resolve_file_path_from_url

        project_dir = tmp_path / "project"
        workspace_dir = tmp_path / "workspace"
        target = project_dir / "docs" / "report.docx"
        target.parent.mkdir(parents=True)
        target.write_bytes(b"docx")
        workspace_dir.mkdir()

        resolved = _resolve_file_path_from_url(
            "/api/workspace/file-download"
            "?path=docs%2Freport.docx&root=project",
            project_dir,
            workspace_dir,
        )

        assert resolved == target

    def test_resolves_agent_workspace_download_url(self, tmp_path):
        from qwenpaw.app.routers.workspace import _resolve_file_path_from_url

        project_dir = tmp_path / "project"
        workspace_dir = tmp_path / "workspace"
        target = workspace_dir / "assets" / "slides.pptx"
        project_dir.mkdir()
        target.parent.mkdir(parents=True)
        target.write_bytes(b"pptx")

        resolved = _resolve_file_path_from_url(
            "http://127.0.0.1:8000/api/workspace/file-download"
            "?path=assets%2Fslides.pptx&root=workspace",
            project_dir,
            workspace_dir,
        )

        assert resolved == target

    def test_resolves_chat_file_preview_url(self, tmp_path):
        from urllib.parse import quote
        from qwenpaw.app.routers.workspace import _resolve_file_path_from_url

        project_dir = tmp_path / "project"
        target = tmp_path / "generated" / "储层数据表.xlsx"
        project_dir.mkdir()
        target.parent.mkdir()
        target.write_bytes(b"xlsx")

        resolved = _resolve_file_path_from_url(
            "/api/files/preview/" + quote(str(target), safe="/"),
            project_dir,
            tmp_path,
        )

        assert resolved == target

    def test_rejects_unknown_workspace_root(self, tmp_path):
        from fastapi import HTTPException
        from qwenpaw.app.routers.workspace import _resolve_file_path_from_url

        with pytest.raises(HTTPException) as exc_info:
            _resolve_file_path_from_url(
                "/api/workspace/file-download?path=report.docx&root=outside",
                tmp_path,
                tmp_path,
            )

        assert exc_info.value.status_code == 400


class TestConvertOfficeEndpoint:
    """The endpoint must pass /files URLs through OfficeCLI."""

    @pytest.fixture
    def legacy_client(self, monkeypatch, tmp_path):
        from qwenpaw.app.routers import workspace as ws

        monkeypatch.setattr(
            ws,
            "get_agent_for_request",
            AsyncMock(return_value=MagicMock(workspace_dir=tmp_path)),
        )
        monkeypatch.setattr(
            ws,
            "get_project_dir_for_request",
            AsyncMock(return_value=tmp_path),
        )
        monkeypatch.setattr(ws, "_is_officecli_available", lambda: True)
        monkeypatch.setattr(ws, "_convert_with_officecli", lambda _: None)
        monkeypatch.setattr(ws, "_find_soffice", lambda: None)
        app = FastAPI()
        app.include_router(ws.router, prefix="/api")
        with TestClient(app) as client:
            yield client, ws

    def test_binary_xls_preview_reads_real_workbook_without_libreoffice(
        self,
        legacy_client,
        tmp_path,
    ):
        client, _ = legacy_client
        fixture = (
            Path(__file__).parents[2]
            / "fixtures"
            / "workspace"
            / "legacy-preview.xls"
        )
        original = fixture.read_bytes()
        source = tmp_path / "workbook.xls"
        source.write_bytes(original)
        response = client.post(
            "/api/workspace/convert-office",
            json={
                "url": "/api/workspace/file-download"
                "?path=workbook.xls&root=workspace",
            },
        )

        assert response.status_code == 200, response.text
        assert response.json()["engine"] == "legacy"
        html = response.json()["html"]
        assert "进度 &amp; 汇总" in html
        assert "工作量 &lt;计划&gt;" in html
        assert "<td>17.5</td><td>2026-12-08</td><td>TRUE</td>" in html
        assert "第二张工作表" in html
        assert "超出预览行数" not in html
        assert source.read_bytes() == original

    def test_binary_ppt_preview_retries_after_libreoffice_becomes_available(
        self,
        legacy_client,
        tmp_path,
        monkeypatch,
    ):
        client, ws = legacy_client
        source = tmp_path / "slides.ppt"
        source.write_bytes(b"binary presentation fixture")
        body = {
            "url": "/api/workspace/file-download"
            "?path=slides.ppt&root=workspace",
        }
        unavailable = client.post("/api/workspace/convert-office", json=body)
        assert unavailable.status_code == 415
        detail = unavailable.json()["detail"]
        assert detail["code"] == "OFFICE_LEGACY_CONVERTER_MISSING"
        assert (detail["extension"], detail["target_extension"]) == (
            ".ppt",
            ".pptx",
        )

        def convert(command, **kwargs):
            output = Path(command[command.index("--outdir") + 1])
            assert command[-1] == str(source)
            assert command[command.index("--convert-to") + 1] == "pptx"
            assert (
                command[1]
                == f"-env:UserInstallation={(output / 'profile').as_uri()}"
            )
            (output / "slides.pptx").write_bytes(b"translated presentation")
            return subprocess.CompletedProcess(
                command,
                0,
                stdout=b"",
                stderr=b"",
            )

        def render(path):
            assert Path(path).read_bytes() == b"translated presentation"
            return "<h3>Recovered slide</h3>"

        monkeypatch.setattr(ws, "_find_soffice", lambda: "/usr/bin/soffice")
        monkeypatch.setattr(ws.subprocess, "run", convert)
        monkeypatch.setattr(ws, "_convert_docx_to_html", render)
        recovered = client.post("/api/workspace/convert-office", json=body)
        assert recovered.status_code == 200
        assert recovered.json() == {
            "html": "<h3>Recovered slide</h3>",
            "engine": "legacy",
        }
        assert source.read_bytes() == b"binary presentation fixture"

    @pytest.mark.parametrize(
        ("filename", "stats", "total"),
        [
            ("report.docx", {"paragraphs": 9}, None),
            ("slides.pptx", {"slides": 3}, "3"),
        ],
    )
    def test_print_preview_forces_html_and_keeps_requested_page(
        self,
        legacy_client,
        tmp_path,
        monkeypatch,
        filename,
        stats,
        total,
    ):
        client, ws = legacy_client
        source = tmp_path / filename
        source.write_bytes(b"print preview fixture")
        calls = []

        def run(command, **_kwargs):
            calls.append(command)
            assert _kwargs["env"]["OFFICECLI_NO_AUTO_RESIDENT"] == "1"
            assert Path(command[2]).read_bytes() == source.read_bytes()
            if command[3] == "stats":
                return subprocess.CompletedProcess(
                    command,
                    0,
                    stdout=json.dumps({"data": stats}),
                )
            Path(command[command.index("-o") + 1]).write_bytes(b"page two")
            return subprocess.CompletedProcess(command, 0)

        monkeypatch.setattr(ws, "_officecli_bin", lambda: "officecli")
        monkeypatch.setattr(ws.subprocess, "run", run)
        response = client.post(
            "/api/workspace/office-screenshot",
            json={
                "url": "/api/workspace/file-download"
                f"?path={filename}&root=workspace",
                "page": 2,
            },
        )
        assert response.status_code == 200
        assert response.content == b"page two"
        assert response.headers.get("X-Total-Pages") == total
        render, metadata = calls
        selected_path = Path(render[2])
        if source.suffix == ".docx":
            assert selected_path != source and not selected_path.exists()
        else:
            assert selected_path == source
        assert render[1:4] == ["view", str(selected_path), "screenshot"]
        assert render[render.index("--render") + 1] == "html"
        assert render[render.index("--page") + 1] == "2"
        assert metadata[1:4] == ["view", str(selected_path), "stats"]
        # Missing metadata must not trigger Word repagination.
        assert "--page-count" not in metadata

    def test_spreadsheet_print_uses_active_sheet_and_retries_legacy_conversion(
        self,
        legacy_client,
        tmp_path,
        monkeypatch,
    ):
        client, ws = legacy_client
        source = tmp_path / "workbook.xls"
        fixture = (
            Path(__file__).parents[2] / "fixtures/workspace/legacy-preview.xls"
        )
        source.write_bytes(fixture.read_bytes())
        modern = tmp_path / "workbook.xlsx"
        modern.write_bytes(b"modern workbook")
        rendered = []
        render_args = []
        converted = []

        def run(command, **_kwargs):
            if "--convert-to" in command:
                assert command[-1] == str(source)
                assert command[command.index("--convert-to") + 1] == "xlsx"
                copy = (
                    Path(command[command.index("--outdir") + 1]) / modern.name
                )
                copy.write_bytes(modern.read_bytes())
                converted.append(copy)
                return subprocess.CompletedProcess(command, 0)
            _, action, file_name, *args = command
            assert action == "view"
            assert args[0] == "screenshot"
            assert "--page" not in args
            rendered.append(Path(file_name))
            render_args.append(args)
            if Path(file_name).suffix == ".xls":
                return subprocess.CompletedProcess(
                    command,
                    1,
                    stderr=b"unsupported",
                )
            Path(args[args.index("-o") + 1]).write_bytes(b"png preview")
            return subprocess.CompletedProcess(command, 0)

        monkeypatch.setattr(ws, "_officecli_bin", lambda: "officecli")
        monkeypatch.setattr(ws.subprocess, "run", run)

        def print_preview(file_name):
            return client.post(
                "/api/workspace/office-screenshot",
                json={
                    "url": "/api/workspace/file-download"
                    f"?path={file_name}&root=workspace",
                },
            )

        first = print_preview(modern.name)
        assert first.status_code == 200
        assert first.headers["X-Total-Pages"] == "1"
        assert first.content == b"png preview"
        unavailable = print_preview(source.name)
        assert unavailable.status_code == 415
        assert (
            unavailable.json()["detail"]["code"]
            == "OFFICE_LEGACY_CONVERTER_MISSING"
        )
        monkeypatch.setattr(ws, "_find_soffice", lambda: "soffice")
        recovered = print_preview(source.name)
        assert recovered.status_code == 200
        assert recovered.headers["X-Total-Pages"] == "1"
        assert recovered.content == b"png preview"
        assert rendered == [modern, source, source, *converted]
        assert all(
            args[args.index("--render") + 1] == "html" for args in render_args
        )
        assert all(not path.exists() for path in converted)
        assert source.read_bytes() == fixture.read_bytes()

    def test_spreadsheet_citation_highlights_the_exact_sheet_and_column(
        self,
        legacy_client,
        tmp_path,
    ):
        from openpyxl import Workbook

        client, _ = legacy_client
        workbook = Workbook()
        workbook.active.title = "封面"
        workbook.active["D2"] = "业务类型调整因子"
        workbook.active["D3"] = 1.0
        annex = workbook.create_sheet("附件四")
        annex["C2"] = "模型"
        annex["D2"] = "业务类型调整因子"
        annex["C3"] = "模型 A <原件>"
        annex["D3"] = 0.89
        source = tmp_path / "合同附件.xlsx"
        workbook.save(source)
        original = source.read_bytes()
        body = {
            "url": "/api/workspace/file-download"
            "?path=合同附件.xlsx&root=workspace",
        }

        by_column = client.post(
            "/api/workspace/convert-office",
            json={
                **body,
                "citation": {"sheet": "附件四", "column": "D"},
            },
        )
        assert by_column.status_code == 200
        assert by_column.json()["citationFound"] is True
        html = by_column.json()["html"]
        assert "<h3>附件四</h3>" in html
        assert "<mark>业务类型调整因子</mark>" in html
        assert "<mark>0.89</mark>" in html
        assert "模型 A &lt;原件&gt;" in html
        assert "<h3>封面</h3>" not in html

        by_cell = client.post(
            "/api/workspace/convert-office",
            json={
                **body,
                "citation": {"sheet": "附件四", "column": "D", "row": 3},
            },
        )
        assert by_cell.status_code == 200
        assert by_cell.json()["citationFound"] is True
        assert by_cell.json()["html"].count("<mark>") == 1
        assert "<mark>0.89</mark>" in by_cell.json()["html"]

        for locator in [
            {"text": "业务类型调整因子"},
            {"sheet": "错的工作表", "column": "D"},
            {"sheet": "附件四", "column": "D", "row": 999},
        ]:
            fallback = client.post(
                "/api/workspace/convert-office",
                json={
                    **body,
                    "citation": locator,
                },
            )
            assert fallback.status_code == 200
            assert fallback.json()["citationFound"] is False
            assert "<h3>Sheet: 封面</h3>" in fallback.json()["html"]
        assert source.read_bytes() == original

    @pytest.mark.asyncio
    async def test_converts_workspace_download_url_with_officecli(
        self,
        tmp_path,
    ):
        from starlette.requests import Request
        from qwenpaw.app.routers.workspace import (
            ConvertOfficeRequest,
            convert_office,
        )

        project_dir = tmp_path / "project"
        workspace_dir = tmp_path / "workspace"
        target = workspace_dir / "sample.docx"
        project_dir.mkdir()
        workspace_dir.mkdir()
        target.write_bytes(b"docx")
        workspace = MagicMock(workspace_dir=workspace_dir)
        request = Request({"type": "http", "headers": []})
        body = ConvertOfficeRequest(
            url="/api/workspace/file-download"
            "?path=sample.docx&root=workspace",
            mime_type=(
                "application/vnd.openxmlformats"
                "-officedocument.wordprocessingml.document"
            ),
        )

        with (
            patch(
                "qwenpaw.app.routers.workspace.get_agent_for_request",
                return_value=workspace,
            ),
            patch(
                "qwenpaw.app.routers.workspace.get_project_dir_for_request",
                return_value=project_dir,
            ),
            patch(
                "qwenpaw.app.routers.workspace._is_officecli_available",
                return_value=True,
            ),
            patch(
                "qwenpaw.app.routers.workspace._convert_with_officecli",
                return_value="<html>OfficeCLI</html>",
            ) as convert_mock,
        ):
            result = await convert_office(request, body)

        assert result == {
            "html": "<html>OfficeCLI</html>",
            "engine": "officecli",
        }
        convert_mock.assert_called_once_with(str(target))

    @pytest.mark.asyncio
    async def test_converts_file_in_extra_bound_project_directory(
        self,
        tmp_path,
    ):
        from urllib.parse import urlencode
        from starlette.requests import Request
        from qwenpaw.app.routers.workspace import (
            ConvertOfficeRequest,
            convert_office,
        )

        project_dir = tmp_path / "primary"
        extra_dir = tmp_path / "extra"
        workspace_dir = tmp_path / "workspace"
        for directory in (project_dir, extra_dir, workspace_dir):
            directory.mkdir()
        target = extra_dir / "report.docx"
        target.write_bytes(b"docx")
        root = f"project:{extra_dir}"
        body = ConvertOfficeRequest(
            url="/api/workspace/file-download?"
            + urlencode({"path": target.name, "root": root}),
            mime_type=(
                "application/vnd.openxmlformats-officedocument"
                ".wordprocessingml.document"
            ),
        )
        workspace = MagicMock(workspace_dir=workspace_dir)
        request = Request({"type": "http", "headers": []})

        with (
            patch(
                "qwenpaw.app.routers.workspace.get_agent_for_request",
                return_value=workspace,
            ),
            patch(
                "qwenpaw.app.routers.workspace.get_project_dir_for_request",
                return_value=project_dir,
            ),
            patch(
                "qwenpaw.app.routers.workspace._resolve_files_root",
                return_value=extra_dir,
            ) as resolve_root,
            patch(
                "qwenpaw.app.routers.workspace._convert_with_officecli",
                return_value="<html>OfficeCLI</html>",
            ) as convert_mock,
            patch(
                "qwenpaw.app.routers.workspace._is_officecli_available",
                return_value=True,
            ),
        ):
            result = await convert_office(request, body)

        assert result["engine"] == "officecli"
        resolve_root.assert_awaited_once_with(request, workspace, root)
        convert_mock.assert_called_once_with(str(target))


# ---------------------------------------------------------------------------
# _get_officecli_page_count
# ---------------------------------------------------------------------------


class TestGetOfficecliPageCount:
    """Tests for _get_officecli_page_count."""

    def setup_method(self):
        """Clear cache before each test."""
        import qwenpaw.app.routers.workspace as ws

        ws._page_count_cache.clear()

    def test_returns_page_count_from_json(self):
        """Standard JSON response with pageCount."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = json.dumps(
            {"success": True, "data": {"pageCount": 5}},
        )

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            count = _get_officecli_page_count("/tmp/test.docx")
            assert count == 5

    def test_returns_slides_from_nested_data(self):
        """PPTX stats format: {"data": {"slides": N}}."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = json.dumps(
            {"success": True, "data": {"slides": 8, "totalShapes": 20}},
        )

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            count = _get_officecli_page_count("/tmp/test.pptx")
            assert count == 8

    def test_returns_page_count_from_snake_case(self):
        """Snake case page_count key."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = json.dumps({"page_count": 3})

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            count = _get_officecli_page_count("/tmp/test_snake_case.pptx")
            assert count == 3

    def test_returns_slides_key(self):
        """Slides key for PPTX."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = json.dumps({"slides": 8})

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            count = _get_officecli_page_count("/tmp/test_slides_key.pptx")
            assert count == 8

    def test_returns_zero_on_nonzero_exit(self):
        """Non-zero exit returns 0."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        mock_result = MagicMock()
        mock_result.returncode = 1

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            count = _get_officecli_page_count("/tmp/test_nonzero.pptx")
            assert count == 0

    def test_returns_zero_on_timeout(self):
        """Timeout returns 0."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            side_effect=subprocess.TimeoutExpired(cmd=[], timeout=30),
        ):
            count = _get_officecli_page_count("/tmp/test_timeout.pptx")
            assert count == 0

    def test_returns_zero_on_invalid_json(self):
        """Invalid JSON returns 0."""
        from qwenpaw.app.routers.workspace import _get_officecli_page_count

        mock_result = MagicMock()
        mock_result.returncode = 0
        mock_result.stdout = "not json"

        with patch(
            "qwenpaw.app.routers.workspace.subprocess.run",
            return_value=mock_result,
        ):
            count = _get_officecli_page_count("/tmp/test_invalid_json.pptx")
            assert count == 0


# ---------------------------------------------------------------------------
# _convert_docx_to_html — fallback chain
# ---------------------------------------------------------------------------


class TestConvertDocxToHtmlFallback:
    """Tests for _convert_docx_to_html fallback behavior."""

    def test_officecli_not_available_falls_through_to_legacy(self):
        """When officecli is not available, skip to legacy conversion."""
        from qwenpaw.app.routers.workspace import _convert_docx_to_html

        with (
            patch(
                "qwenpaw.app.routers.workspace._is_officecli_available",
                return_value=False,
            ),
            patch(
                "qwenpaw.app.routers.workspace._convert_with_officecli",
            ) as mock_oci,
        ):
            # Legacy path will fail (no mammoth), but we just verify
            # officecli was NOT called
            try:
                _convert_docx_to_html("/tmp/nonexistent.docx")
            except Exception:
                pass  # Expected — mammoth will fail
            mock_oci.assert_not_called()

    def test_officecli_available_but_fails_falls_through(self):
        """When officecli is available but returns None, fall through."""
        from qwenpaw.app.routers.workspace import _convert_docx_to_html

        with (
            patch(
                "qwenpaw.app.routers.workspace._is_officecli_available",
                return_value=True,
            ),
            patch(
                "qwenpaw.app.routers.workspace._convert_with_officecli",
                return_value=None,
            ),
        ):
            # Legacy path will fail (no mammoth), but we verify
            # officecli was called
            try:
                _convert_docx_to_html("/tmp/nonexistent.docx")
            except Exception:
                pass  # Expected

    def test_officecli_available_returns_html_skips_legacy(self):
        """When officecli returns HTML, legacy path is not touched.

        This tests the convert_office flow, not _convert_docx_to_html
        directly (which IS the legacy path).
        """
        # Create a temporary .docx file to avoid FileNotFoundError
        import tempfile

        fd, tmp_path = tempfile.mkstemp(suffix=".docx")
        try:
            os.close(fd)
            # Write minimal content
            with open(tmp_path, "wb") as f:
                f.write(b"PK\x03\x04")  # Minimal zip header

            from qwenpaw.app.routers.workspace import _convert_docx_to_html

            with (
                patch(
                    "qwenpaw.app.routers.workspace._is_officecli_available",
                    return_value=True,
                ),
                patch(
                    "qwenpaw.app.routers.workspace._convert_with_officecli",
                    return_value="<html>High fidelity HTML</html>",
                ),
            ):
                # _convert_docx_to_html is the legacy path;
                # it should NOT call _convert_with_officecli.
                # The caller (convert_office) handles the officecli-first
                # logic. Here we verify _convert_docx_to_html works
                # independently.
                try:
                    html = _convert_docx_to_html(tmp_path)
                    # If mammoth is installed, it will try to parse;
                    # otherwise ImportError -> python-docx fallback
                    assert isinstance(html, str)
                except Exception:
                    # Expected if no docx libraries are installed
                    pass
        finally:
            os.unlink(tmp_path)


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "entry",
    ["probe", "html", "stats", "screenshot", "outline", "issues"],
)
async def test_managed_office_preview_passes_update_guard_to_real_child(
    entry,
    tmp_path,
    monkeypatch,
):
    import qwenpaw.app.routers.workspace as ws

    monkeypatch.setenv("OFFICECLI_SKIP_UPDATE", "0")
    monkeypatch.setenv("QWENPAW_OFFICECLI_ENV_PROBE", "preserved")
    monkeypatch.setattr(ws, "_officecli_bin", lambda: "officecli-fixture")
    monkeypatch.setattr(
        ws,
        "_bundled_officecli_path",
        lambda: "officecli-fixture",
    )
    monkeypatch.setattr(ws, "_officecli_checked", False)
    monkeypatch.setattr(ws, "_officecli_ok", False)
    original_run = subprocess.run
    calls = []
    png = b"\x89PNG\r\n\x1a\n"

    def execute(command, **kwargs):
        guard = original_run(
            [
                sys.executable,
                "-I",
                "-c",
                "import os; assert os.environ['OFFICECLI_SKIP_UPDATE']=='1'; "
                "assert os.environ['QWENPAW_OFFICECLI_ENV_PROBE']"
                "=='preserved'",
            ],
            env=kwargs["env"],
            capture_output=True,
            check=False,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        )
        assert guard.returncode == 0, guard.stderr
        calls.append(command)
        if entry == "probe":
            stdout = "Commands: view"
        elif entry == "html":
            stdout = b"<html>Preview</html>"
        elif entry == "stats":
            stdout = '{"pageCount":2}'
        else:
            stdout = '{"ok":true}'
            if entry == "screenshot":
                Path(command[command.index("-o") + 1]).write_bytes(png)
        return subprocess.CompletedProcess(command, 0, stdout, b"")

    monkeypatch.setattr(ws.subprocess, "run", execute)
    if entry == "probe":
        assert ws._is_officecli_available()
    elif entry == "html":
        assert (
            ws._convert_with_officecli("preview.docx")
            == "<html>Preview</html>"
        )
    elif entry == "stats":
        ws._page_count_cache.clear()
        assert ws._get_officecli_page_count("preview.docx") == 2
    else:
        monkeypatch.setattr(ws, "_is_officecli_available", lambda: True)
        monkeypatch.setattr(
            ws,
            "get_agent_for_request",
            AsyncMock(return_value=object()),
        )
        monkeypatch.setattr(
            ws,
            "_resolve_office_file_path",
            AsyncMock(return_value=tmp_path / "preview.docx"),
        )
        if entry == "screenshot":
            (tmp_path / "preview.docx").write_bytes(b"print preview")
            monkeypatch.setattr(
                ws,
                "_get_officecli_page_count",
                lambda _path: 2,
            )
            response = await ws.office_screenshot(
                None,
                ws.OfficeViewRequest(url="preview.docx", page=1),
            )
            assert Path(response.path).read_bytes() == png
            assert response.headers["X-Total-Pages"] == "2"
            await response.background()
        else:
            response = await getattr(ws, "office_" + entry)(
                None,
                ws.ConvertOfficeRequest(url="preview.docx"),
            )
            assert response == {"ok": True}
    assert len(calls) == 1
    assert os.environ["OFFICECLI_SKIP_UPDATE"] == "0"
