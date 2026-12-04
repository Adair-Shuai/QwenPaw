# -*- coding: utf-8 -*-
"""Real filesystem coverage for durable per-turn changes and deliveries."""

from __future__ import annotations

import io
import json
import subprocess
import zipfile
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from qwenpaw.app.chats.manager import ChatManager
from qwenpaw.app.chats.models import ChatSpec, ChatsFile
from qwenpaw.app.chats.repo.json_repo import JsonChatRepository
from qwenpaw.app.chats.session import SafeJSONSession
from qwenpaw.turn_files import scanner
from qwenpaw.turn_files.store import TurnFileStore, get_store
from qwenpaw.app.routers import turn_files as router


def start(store, project, **overrides):
    values = {
        "session_id": "session-a",
        "user_id": "user-a",
        "channel": "console",
        "agent_id": "agent-a",
        "client_message_id": "client-a",
        "response_id": "response-a",
        "roots": [(f"project:{project}", project)],
    }
    values.update(overrides)
    return store.start(**values)


@pytest.fixture(name="directories")
def _directories(tmp_path):
    workspace, project = tmp_path / "workspace", tmp_path / "project"
    workspace.mkdir()
    project.mkdir()
    return workspace, project


def test_real_turn_diff_uses_dirty_baseline_without_touching_git_index(
    directories,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    subprocess.run(
        ["git", "init", str(project)],
        check=True,
        capture_output=True,
    )
    dirty = project / "dirty.txt"
    dirty.write_bytes(b"staged\r\n")
    subprocess.run(["git", "-C", str(project), "add", "dirty.txt"], check=True)
    index = (project / ".git" / "index").read_bytes()
    dirty.write_bytes(b"user uncommitted\r\n")
    deleted = project / "removed.txt"
    deleted.write_text("old", encoding="utf-8")
    store = TurnFileStore(workspace)
    capture = start(store, project)
    dirty.write_bytes(b"user uncommitted\r\nagent addition\r\n")
    deleted.unlink()
    (project / "shell-created.txt").write_text("new file", encoding="utf-8")
    result = store.finish(capture)
    files = {item["path"]: item for item in result["files"]}
    assert set(files) == {"dirty.txt", "removed.txt", "shell-created.txt"}
    assert files["dirty.txt"]["status"] == "modified"
    assert files["dirty.txt"]["additions"] == 1
    assert files["removed.txt"]["status"] == "deleted"
    assert files["shell-created.txt"]["status"] == "created"
    assert (
        store.get_file(
            result["id"],
            files["dirty.txt"]["id"],
            version="before",
            session_id="session-a",
        )[0]
        == b"user uncommitted\r\n"
    )
    assert (project / ".git" / "index").read_bytes() == index
    assert dirty.read_bytes().endswith(b"agent addition\r\n")
    assert not result["incomplete"]


def test_unchanged_preexisting_files_do_not_appear(directories):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    (project / "draft.txt").write_text("already dirty", encoding="utf-8")
    store = TurnFileStore(workspace)
    result = store.finish(start(store, project))
    assert result["files"] == []
    assert not result["incomplete"]


def test_delivery_versions_survive_same_turn_changes_and_restart(directories):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    file = project / "report.txt"
    file.write_bytes(b"original")
    store = TurnFileStore(workspace)
    capture = start(store, project)
    assert store.record_delivery(capture, file)
    file.write_bytes(b"first delivery")
    assert store.record_delivery(capture, file)
    file.write_bytes(b"final working copy")
    result = store.finish(capture, "canceled")
    assert result["status"] == "canceled"
    assert len(result["files"]) == 3
    assert len({item["id"] for item in result["files"]}) == 3
    reopened = TurnFileStore(workspace)
    reads = {
        reopened.get_file(result["id"], item["id"], session_id="session-a")[0]
        for item in result["files"]
    }
    assert reads == {b"original", b"first delivery", b"final working copy"}
    changed = next(
        item for item in result["files"] if item["status"] == "modified"
    )
    assert not changed["delivered"]
    assert reopened.diff(
        result["id"],
        changed["id"],
        session_id="session-a",
    ) == {
        "before": "original",
        "after": "final working copy",
        "truncated": False,
    }
    assert all(
        "_after_blob" not in item
        for item in reopened.get_turn(result["id"], session_id="session-a")[
            "files"
        ]
    )


def test_final_delivery_merges_with_change_and_old_turn_stays_immutable(
    directories,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    file = project / "report.txt"
    file.write_text("version one", encoding="utf-8")
    assert store.record_delivery(capture, file)
    first = store.finish(capture)
    assert len(first["files"]) == 1
    assert first["files"][0]["delivered"]
    capture = start(store, project)
    file.write_text("version two", encoding="utf-8")
    store.finish(capture)
    file.unlink()
    assert (
        store.get_file(
            first["id"],
            first["files"][0]["id"],
            session_id="session-a",
        )[0]
        == b"version one"
    )


def test_explicit_external_delivery_captures_only_authorized_file(
    directories,
    tmp_path,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    external = tmp_path / "temporary-report.txt"
    external.write_bytes(b"delivered bytes")
    sibling = tmp_path / "unrelated.txt"
    sibling.write_bytes(b"do not collect")
    assert store.record_delivery(capture, external)
    external.unlink()
    result = store.finish(capture)
    assert len(result["files"]) == 1
    item = result["files"][0]
    assert item["delivered"] and item["status"] == "delivered"
    assert item["path"] == "temporary-report.txt"
    assert (
        store.get_file(result["id"], item["id"], session_id="session-a")[0]
        == b"delivered bytes"
    )
    assert not result["incomplete"]


def test_history_filters_apply_before_limit(directories):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    first = store.finish(start(store, project, response_id="response-first"))
    store.finish(start(store, project, response_id="response-second"))
    found = store.list_turns(
        session_id="session-a",
        response_id="response-first",
        limit=1,
    )
    assert [item["id"] for item in found] == [first["id"]]


@pytest.mark.asyncio
async def test_history_pagination_filters_scope_before_page_boundaries(
    directories,
    monkeypatch,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = get_store(workspace)
    expected_ids = set()
    for index in range(5):
        result = store.finish(
            start(store, project, response_id=f"page-{index}"),
        )
        expected_ids.add(result["id"])
        store.finish(start(store, project, session_id="other-session"))
    scope = {
        "session_id": "session-a",
        "agent_id": "agent-a",
        "user_id": "user-a",
        "channel": "console",
    }
    expected = [item["id"] for item in store.list_turns(**scope)]
    assert set(expected) == expected_ids
    assert [
        item["id"] for item in store.list_turns(**scope, limit=2, offset=2)
    ] == expected[2:4]

    class Chats:
        async def get_chat(self, _chat_id):
            return SimpleNamespace(
                session_id="session-a",
                user_id="user-a",
                channel="console",
            )

    async def resolve(_request):
        return SimpleNamespace(
            agent_id="agent-a",
            workspace_dir=workspace,
            chat_manager=Chats(),
        )

    monkeypatch.setattr(router, "get_agent_for_request", resolve)
    app = FastAPI()
    app.include_router(router.router)
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        pages = []
        for offset in (0, 2, 4):
            response = await client.get(
                "/workspace/turn-files",
                params={
                    "session_id": "session-a",
                    "limit": 2,
                    "offset": offset,
                },
                headers={"X-Chat-Id": "chat-a"},
            )
            assert response.status_code == 200
            page = response.json()
            pages.extend(item["id"] for item in page["turns"])
            assert page["has_more"] is (offset < 4)
            if offset < 4:
                assert page["next_offset"] == offset + 2
            else:
                assert "next_offset" not in page
        assert pages == expected
        response = await client.get(
            "/workspace/turn-files",
            params={
                "session_id": "session-a",
                "limit": 1,
                "response_id": "page-0",
            },
            headers={"X-Chat-Id": "chat-a"},
        )
        assert len(response.json()["turns"]) == 1
        assert response.json()["has_more"] is False
        response = await client.get(
            "/workspace/turn-files",
            params={"session_id": "session-a", "offset": -1},
            headers={"X-Chat-Id": "chat-a"},
        )
        assert response.status_code == 422


def test_delivery_is_durable_before_finish_and_id_survives_final_merge(
    directories,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    from qwenpaw.turn_files.store import _ACTIVE

    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    path = project / "report.txt"
    path.write_bytes(b"sent successfully")
    assert store.record_delivery(capture, path)
    running = store.get_turn(capture.id, session_id="session-a")
    assert running["status"] == "running"
    file_id = running["files"][0]["id"]
    assert (
        TurnFileStore(workspace).get_file(
            capture.id,
            file_id,
            session_id="session-a",
        )[0]
        == b"sent successfully"
    )
    # A new process has no active in-memory owner, but still retains delivery.
    _ACTIVE.pop(capture.id)
    interrupted = TurnFileStore(workspace).get_turn(
        capture.id,
        session_id="session-a",
    )
    assert interrupted["status"] == "interrupted"
    assert (
        interrupted["incomplete"]
        and interrupted["files"][0]["after_available"]
    )
    finished = store.finish(capture)
    assert len(finished["files"]) == 1
    assert finished["files"][0]["id"] == file_id
    assert not capture.before.files and not capture.deliveries


def test_failed_manifest_write_releases_capture_and_keeps_delivered_version(
    directories,
    monkeypatch,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    from qwenpaw.turn_files.store import _ACTIVE

    workspace, project = directories
    store = TurnFileStore(workspace)
    path = project / "report.txt"
    path.write_bytes(b"before")
    capture = start(store, project)
    path.write_bytes(b"already delivered")
    store.record_delivery(capture, path)
    durable_file_id = store.get_turn(capture.id, session_id="session-a")[
        "files"
    ][0]["id"]
    path.write_bytes(b"final edit")

    def disk_full(_manifest):
        raise OSError("disk full")

    monkeypatch.setattr(store, "_write", disk_full)
    with pytest.raises(OSError, match="disk full"):
        store.finish(capture)
    assert capture.id not in _ACTIVE
    assert capture.finished
    assert not capture.before.files and not capture.deliveries
    assert capture.manifest["status"] == "interrupted"
    persisted = store.get_turn(capture.id, session_id="session-a")
    assert persisted["status"] == "interrupted" and persisted["incomplete"]
    assert (
        store.get_file(capture.id, durable_file_id, session_id="session-a")[0]
        == b"already delivered"
    )


def test_binary_changes_are_archived_without_text_diff(directories):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    (project / "image.bin").write_bytes(b"\x00\xff\x01")
    result = store.finish(capture)
    item = result["files"][0]
    assert item["binary"] and item["after_available"]
    assert "additions" not in item
    with pytest.raises(ValueError, match="Binary"):
        store.diff(result["id"], item["id"], session_id="session-a")


def test_limits_and_read_errors_report_incomplete_without_false_deletions(
    directories,
    monkeypatch,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    (project / "a.txt").write_bytes(b"old")
    (project / "b.txt").write_bytes(b"old")
    capture = start(store, project)
    monkeypatch.setattr(scanner, "MAX_FILES", 1)
    result = store.finish(capture)
    assert result["incomplete"] and result["warnings"]
    assert not any(item["status"] == "deleted" for item in result["files"])
    monkeypatch.setattr(scanner, "MAX_FILES", 2000)
    monkeypatch.setattr(scanner, "MAX_FILE_BYTES", 5)
    capture = start(store, project)
    (project / "huge.bin").write_bytes(b"0123456789")
    result = store.finish(capture)
    item = next(item for item in result["files"] if item["path"] == "huge.bin")
    assert item["status"] == "created" and not item["after_available"]
    assert result["incomplete"]
    capture = start(store, project)
    real_read = scanner.read_file

    def unreadable(path, snapshot, display):
        if path.name == "a.txt":
            raise PermissionError("file locked")
        return real_read(path, snapshot, display)

    monkeypatch.setattr(scanner, "read_file", unreadable)
    result = store.finish(capture)
    assert result["incomplete"]
    assert not any(
        item["path"] == "a.txt" and item["status"] == "deleted"
        for item in result["files"]
    )


def test_archive_budget_and_truncated_diff_are_explicit(
    directories,
    monkeypatch,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    (project / "first.txt").write_bytes(b"12345678")
    (project / "second.txt").write_bytes(b"abcdefgh")
    monkeypatch.setattr(scanner, "MAX_TOTAL_BYTES", 10)
    result = store.finish(capture)
    assert result["incomplete"]
    assert sum(item["after_available"] for item in result["files"]) == 1
    item = next(item for item in result["files"] if item["after_available"])
    monkeypatch.setattr(scanner, "MAX_TEXT_BYTES", 4)
    difference = store.diff(result["id"], item["id"], session_id="session-a")
    assert difference["truncated"] and len(difference["after"]) == 4


def test_overlapping_agents_are_marked_without_serializing_turns(
    directories,
    tmp_path,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    first, second = TurnFileStore(workspace), TurnFileStore(
        tmp_path / "other-agent",
    )
    a = start(first, project)
    b = start(second, project, agent_id="agent-b", session_id="session-b")
    (project / "shared.txt").write_bytes(b"concurrent")
    assert first.finish(a)["overlap"]
    assert second.finish(b)["overlap"]


def test_output_root_excludes_internal_state_credentials_and_reparse_points(
    directories,
    monkeypatch,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, _project = directories
    store = TurnFileStore(workspace)
    capture = start(store, workspace, roots=[("workspace", workspace)])
    for name in (
        "sessions",
        "harnesses",
        "node_modules",
        "checkpoints",
        "output",
        "linked",
    ):
        (workspace / name).mkdir(exist_ok=True)
        (workspace / name / "file.txt").write_bytes(b"content")
    (workspace / ".env.local").write_bytes(b"secret")
    original_linked = scanner.linked
    linked_inode = (workspace / "linked").lstat().st_ino
    monkeypatch.setattr(
        scanner,
        "linked",
        lambda info: original_linked(info) or info.st_ino == linked_inode,
    )
    result = store.finish(capture)
    assert [item["path"] for item in result["files"]] == ["output/file.txt"]
    assert result["incomplete"]
    assert scanner.linked(SimpleNamespace(st_mode=0, st_file_attributes=0x400))
    capture = start(store, workspace, roots=[("output", workspace / "output")])
    (workspace / "output" / "file.txt").write_bytes(b"new output")
    result = store.finish(capture)
    assert result["files"][0]["root"] == "workspace"
    assert result["files"][0]["path"] == "output/file.txt"


def test_scope_traversal_and_blob_integrity_are_enforced(directories):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    (project / "report.txt").write_bytes(b"data")
    result = store.finish(capture)
    item = result["files"][0]
    for scope in (
        {"session_id": "session-b"},
        {"session_id": "session-a", "user_id": "user-b"},
        {"session_id": "session-a", "channel": "other"},
        {"session_id": "session-a", "agent_id": "agent-b"},
    ):
        with pytest.raises(FileNotFoundError):
            store.get_file(result["id"], item["id"], **scope)
    for identifier in ("../secret", "a/../../", "a" * 64, ""):
        with pytest.raises(FileNotFoundError):
            store.get_turn(identifier, session_id="session-a")
    manifest = json.loads(
        (
            workspace / ".turn-files" / "turns" / f'{result["id"]}.json'
        ).read_text(),
    )
    (
        workspace
        / ".turn-files"
        / "blobs"
        / manifest["files"][0]["_after_blob"]
    ).write_bytes(b"corrupt")
    with pytest.raises(FileNotFoundError, match="integrity"):
        store.get_file(result["id"], item["id"], session_id="session-a")


def test_bundle_separates_roots_and_preserves_multiple_delivery_versions(
    directories,
    tmp_path,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    other = tmp_path / "other"
    other.mkdir()
    store = TurnFileStore(workspace)
    capture = start(
        store,
        project,
        roots=[(f"project:{project}", project), (f"project:{other}", other)],
    )
    (project / "same.txt").write_bytes(b"first")
    store.record_delivery(capture, project / "same.txt")
    (project / "same.txt").write_bytes(b"second")
    (other / "same.txt").write_bytes(b"other")
    result = store.finish(capture)
    with zipfile.ZipFile(
        io.BytesIO(store.bundle(result["id"], session_id="session-a")),
    ) as archive:
        names = [
            name for name in archive.namelist() if name != "turn-manifest.json"
        ]
        assert len(names) == len(set(names)) == 3
        assert {archive.read(name) for name in names} == {
            b"first",
            b"second",
            b"other",
        }


@pytest.mark.parametrize("damage", ["missing", "corrupt"])
@pytest.mark.parametrize("operation", ["file", "diff", "bundle"])
def test_damaged_archive_never_falls_back_to_mutable_workspace_bytes(
    directories,
    damage,
    operation,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    path = project / "report.txt"
    path.write_bytes(b"immutable delivered report")
    assert store.record_delivery(capture, path)
    turn = store.finish(capture)
    entry = turn["files"][0]
    path.write_bytes(b"later private workspace draft")
    manifest_path = workspace / ".turn-files" / "turns" / f"{turn['id']}.json"
    manifest_bytes = manifest_path.read_bytes()
    manifest = json.loads(manifest_bytes)
    blob = (
        workspace
        / ".turn-files"
        / "blobs"
        / manifest["files"][0]["_after_blob"]
    )
    if damage == "missing":
        blob.unlink()
    else:
        blob.write_bytes(b"tampered archive")
    reopened = TurnFileStore(workspace)
    with pytest.raises(FileNotFoundError):
        if operation == "bundle":
            reopened.bundle(turn["id"], session_id="session-a")
        elif operation == "diff":
            reopened.diff(turn["id"], entry["id"], session_id="session-a")
        else:
            reopened.get_file(turn["id"], entry["id"], session_id="session-a")
    assert path.read_bytes() == b"later private workspace draft"
    assert manifest_path.read_bytes() == manifest_bytes
    assert reopened.get_turn(turn["id"], session_id="session-a") == turn


def test_deletion_only_bundle_keeps_the_clearly_labeled_before_version(
    directories,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    file = project / "deleted.txt"
    file.write_bytes(b"before deletion")
    store = TurnFileStore(workspace)
    capture = start(store, project)
    file.unlink()
    result = store.finish(capture)
    with zipfile.ZipFile(
        io.BytesIO(store.bundle(result["id"], session_id="session-a")),
    ) as archive:
        names = [
            name
            for name in archive.namelist()
            if name.startswith("deleted-before/")
        ]
        assert len(names) == 1
        assert archive.read(names[0]) == b"before deletion"


@pytest.mark.asyncio
async def test_http_routes_enforce_chat_identity_and_serve_archived_bytes(
    directories,
    monkeypatch,
):
    # Pytest injects the declared fixture by its public name.
    # pylint: disable=redefined-outer-name
    workspace, project = directories
    store = get_store(workspace)
    capture = start(store, project)
    file = project / "report #1.txt"
    file.write_bytes(b"archived")
    result = store.finish(capture)
    file.write_bytes(b"changed after turn")
    chat = SimpleNamespace(
        session_id="session-a",
        user_id="user-a",
        channel="console",
    )

    class Chats:
        async def get_chat(self, chat_id):
            return chat if chat_id == "chat-a" else None

        async def list_chats(self, **_kwargs):
            return [chat]

    async def resolve(_request):
        return SimpleNamespace(
            agent_id="agent-a",
            workspace_dir=workspace,
            chat_manager=Chats(),
        )

    monkeypatch.setattr(router, "get_agent_for_request", resolve)
    app = FastAPI()
    app.include_router(router.router)
    base = f'/workspace/turn-files/{result["id"]}'
    file_url = f'{base}/files/{result["files"][0]["id"]}'
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        response = await client.get(
            "/workspace/turn-files",
            params={"session_id": "session-a"},
            headers={"X-Agent-Id": "agent-a", "X-Chat-Id": "chat-a"},
        )
        assert (
            response.status_code == 200 and len(response.json()["turns"]) == 1
        )
        response = await client.get(
            file_url,
            params={
                "session_id": "session-a",
                "chat_id": "chat-a",
                "download": "false",
            },
        )
        assert response.status_code == 200 and response.content == b"archived"
        assert "sandbox" in response.headers["content-security-policy"]
        assert "%23" in response.headers["content-disposition"]
        for params, headers in (
            ({"session_id": "session-b"}, {"X-Chat-Id": "chat-a"}),
            (
                {"session_id": "session-a", "chat_id": "other"},
                {"X-Chat-Id": "chat-a"},
            ),
            ({"session_id": "session-a"}, {"X-Agent-Id": "agent-b"}),
        ):
            response = await client.get(
                file_url,
                params=params,
                headers=headers,
            )
            assert response.status_code == 404
        response = await client.get(
            file_url,
            params={"session_id": "session-a", "version": "../../secret"},
        )
        assert response.status_code == 422
        response = await client.get(
            f"{file_url}/diff",
            params={"session_id": "session-a"},
        )
        assert response.json() == {
            "before": "",
            "after": "archived",
            "truncated": False,
        }
        response = await client.get(
            f"{base}/download",
            params={"session_id": "session-a"},
        )
        assert (
            response.status_code == 200
            and response.headers["content-type"] == "application/zip"
        )


@pytest.mark.parametrize("before_limited", [False, True])
def test_unavailable_snapshot_bytes_do_not_manufacture_a_file_modification(
    directories,
    monkeypatch,
    before_limited,
):
    workspace, project = directories
    (project / "unchanged.inc").write_bytes(b"unchanged engineering input")
    store = TurnFileStore(workspace)
    original_budget = scanner.MAX_TOTAL_BYTES
    if before_limited:
        monkeypatch.setattr(scanner, "MAX_TOTAL_BYTES", 0)
    capture = start(store, project)
    monkeypatch.setattr(
        scanner,
        "MAX_TOTAL_BYTES",
        original_budget if before_limited else 0,
    )
    result = store.finish(capture)
    assert result["files"] == []
    assert not result["incomplete"]
    assert result["warnings"] == []
    assert result["scan_warnings"] == [
        "Snapshot byte budget reached; some contents unavailable",
    ]


# pylint: disable-next=line-too-long
def test_workspace_sqlite_sidecars_are_internal_but_project_databases_remain_user_files(  # noqa: E501
    directories,
):
    workspace, project = directories
    names = ("history.db-wal", "history.db-shm", "history.db-journal")
    store = TurnFileStore(workspace)
    capture = start(store, workspace, roots=[("workspace", workspace)])
    for name in names:
        (workspace / name).write_bytes(b"runtime database maintenance")
    result = store.finish(capture)
    assert result["files"] == []
    capture = start(store, project)
    for name in names:
        (project / name).write_bytes(b"user database output")
    assert {row["path"] for row in store.finish(capture)["files"]} == set(
        names,
    )


def test_no_tool_attribution_correction_preserves_original_rows_but_blocks_downloads(  # noqa: E501
    directories,
):
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    (project / "ambient.txt").write_bytes(b"another session")
    result = store.finish(capture)
    row = result["files"][0]
    path = store.directory / "turns" / (result["id"] + ".json")
    original = json.loads(path.read_text("utf-8"))
    original["tool_activity"] = False
    original["incomplete"] = True
    original["warnings"] = ["Snapshot byte budget reached"]
    path.write_text(json.dumps(original), encoding="utf-8")
    corrected = store.get_turn(result["id"], session_id="session-a")
    assert corrected["files"] == []
    assert not corrected["incomplete"] and corrected["warnings"] == []
    with pytest.raises(FileNotFoundError):
        store.get_file(result["id"], row["id"], session_id="session-a")
    assert json.loads(path.read_text("utf-8"))["files"][0]["id"] == row["id"]
    assert (project / "ambient.txt").read_bytes() == b"another session"


def test_legacy_runtime_rows_are_filtered_without_hiding_project_databases(
    directories,
):
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    (project / "history.db-wal").write_bytes(b"project data")
    result = store.finish(capture)
    project_row = result["files"][0]
    path = store.directory / "turns" / (result["id"] + ".json")
    original = json.loads(path.read_text("utf-8"))
    original["files"].append(
        {
            **original["files"][0],
            "id": "a" * 32,
            "root": "workspace",
        },
    )
    path.write_text(json.dumps(original), encoding="utf-8")
    corrected = store.get_turn(result["id"], session_id="session-a")
    assert [row["id"] for row in corrected["files"]] == [project_row["id"]]
    with pytest.raises(FileNotFoundError):
        store.get_file(result["id"], "a" * 32, session_id="session-a")
    assert len(json.loads(path.read_text("utf-8"))["files"]) == 2


@pytest.mark.parametrize("workspace_root", [False, True])
def test_unchanged_capacity_omissions_do_not_mark_deliveries_incomplete(
    directories,
    monkeypatch,
    workspace_root,
):
    """Keep real deliveries complete despite unrelated scan capacity limits."""
    workspace, project = directories
    root = workspace if workspace_root else project
    monkeypatch.setattr(scanner, "MAX_FILE_BYTES", 12)
    monkeypatch.setattr(scanner, "MAX_TOTAL_BYTES", 24)
    (root / "large.GRID").write_bytes(b"grid" * 20)
    for name in ("a.bin", "b.bin", "c.bin"):
        (root / name).write_bytes(b"existing")
    image = root / "z.png"
    image.write_bytes(b"\x89PNG")
    store = TurnFileStore(workspace)
    capture = start(
        store,
        root,
        roots=[
            ("workspace" if workspace_root else f"project:{project}", root),
        ],
    )
    assert capture.before.incomplete
    assert store.record_delivery(capture, image)
    result = store.finish(capture)
    assert result["status"] == "completed"
    assert not result["incomplete"] and result["warnings"] == []
    assert set(result["scan_warnings"]) == {
        "File exceeds snapshot size limit: large.GRID",
        "Snapshot byte budget reached; some contents unavailable",
    }
    assert len(result["files"]) == 1
    row = result["files"][0]
    assert row["path"] == "z.png" and row["delivered"]
    assert row["status"] == "delivered" and row["after_available"]
    assert (
        store.get_file(capture.id, row["id"], session_id="session-a")[0]
        == b"\x89PNG"
    )
    path = store.directory / "turns" / f"{capture.id}.json"
    persisted = json.loads(path.read_text("utf-8"))
    assert persisted["incomplete"] and persisted["warnings"]
    assert store.get_turn(capture.id, session_id="session-a") == result
    assert store.list_turns(session_id="session-a")[0] == result


@pytest.mark.parametrize(
    "operation",
    ["create", "modify", "delete", "deliver"],
)
def test_capacity_omissions_remain_errors_for_changed_or_delivered_files(
    directories,
    monkeypatch,
    operation,
):
    """Keep unavailable changed and explicitly delivered versions visible."""
    workspace, project = directories
    path = project / "large.GRID"
    monkeypatch.setattr(scanner, "MAX_FILE_BYTES", 8)
    if operation != "create":
        path.write_bytes(b"original grid bytes")
    store = TurnFileStore(workspace)
    capture = start(store, project)
    if operation in {"create", "modify"}:
        path.write_bytes(b"new large grid content")
    elif operation == "delete":
        path.unlink()
    else:
        assert not store.record_delivery(capture, path)
    result = store.finish(capture)
    assert result["incomplete"]
    assert "File exceeds snapshot size limit: large.GRID" in result["warnings"]
    row = next(row for row in result["files"] if row["path"] == "large.GRID")
    version = "before" if operation == "delete" else "after"
    assert not row[f"{version}_available"]
    with pytest.raises(FileNotFoundError):
        store.get_file(
            capture.id,
            row["id"],
            session_id="session-a",
            version=version,
        )


def test_unavailable_baseline_does_not_invent_a_modification_for_delivery(
    directories,
    monkeypatch,
):
    """A metadata-stable delivery does not require a missing before version."""
    workspace, project = directories
    path = project / "report.txt"
    path.write_bytes(b"unchanged delivery")
    store = TurnFileStore(workspace)
    with monkeypatch.context() as limited:
        limited.setattr(scanner, "MAX_TOTAL_BYTES", 0)
        capture = start(store, project)
    assert store.record_delivery(capture, path)
    result = store.finish(capture)
    row = result["files"][0]
    assert row["status"] == "delivered" and row["after_available"]
    assert not row["before_available"]
    assert not result["incomplete"] and result["warnings"] == []
    assert result["scan_warnings"]


def test_legacy_capacity_diagnostics_are_normalized_without_rewriting_evidence(
    directories,
):
    """Normalize historical read views while preserving original manifests."""
    workspace, project = directories
    store = TurnFileStore(workspace)
    capture = start(store, project)
    (project / "report.txt").write_bytes(b"archived report")
    result = store.finish(capture)
    path = store.directory / "turns" / f"{capture.id}.json"
    original = json.loads(path.read_text("utf-8"))
    original.update(
        incomplete=True,
        warnings=[
            "File exceeds snapshot size limit: unrelated.GRID",
            "Snapshot byte budget reached; some contents unavailable",
        ],
    )
    path.write_text(json.dumps(original), encoding="utf-8")
    saved = path.read_bytes()
    corrected = store.get_turn(capture.id, session_id="session-a")
    assert not corrected["incomplete"] and corrected["warnings"] == []
    assert corrected["scan_warnings"] == original["warnings"]
    assert (
        store.get_file(
            capture.id,
            result["files"][0]["id"],
            session_id="session-a",
        )[0]
        == b"archived report"
    )
    assert path.read_bytes() == saved
    original["warnings"].append("Directory scan limit reached")
    path.write_text(json.dumps(original), encoding="utf-8")
    corrected = store.get_turn(capture.id, session_id="session-a")
    assert corrected["incomplete"]
    assert corrected["warnings"] == ["Directory scan limit reached"]
    original["warnings"] = [
        f"File exceeds snapshot size limit: old-{index}.GRID"
        for index in range(100)
    ]
    path.write_text(json.dumps(original), encoding="utf-8")
    corrected = store.get_turn(capture.id, session_id="session-a")
    assert corrected["incomplete"] and len(corrected["warnings"]) == 100
    assert "scan_warnings" not in corrected


async def test_origin_chat_can_preview_legacy_assignment_files_after_follow_up(
    directories,
    tmp_path,
    monkeypatch,
):
    workspace, project = directories
    expert_dir = tmp_path / "expert"
    expert_dir.mkdir()
    created = datetime.now(timezone.utc) - timedelta(minutes=1)
    identity = {
        "session_id": "1795351396489-example",
        "user_id": "user-a",
        "channel": "console",
    }
    origin = ChatSpec(
        **identity,
        id="origin-chat",
        meta={"console_placeholder_name": "@Expert"},
        created_at=created,
        last_finished_at=datetime.now(timezone.utc),
    )
    expert = ChatSpec(
        **identity,
        id="expert-chat",
        created_at=created + timedelta(seconds=1),
        last_finished_at=created + timedelta(seconds=2),
    )
    owner_repo = JsonChatRepository(workspace / "chats.json")
    expert_repo = JsonChatRepository(expert_dir / "chats.json")
    await owner_repo.save(ChatsFile(chats=[origin]))
    await expert_repo.save(ChatsFile(chats=[expert]))
    for directory in (workspace, expert_dir):
        await SafeJSONSession(
            str(directory / "sessions"),
        ).seed_session_state(**identity, state={"agent": {"state": {}}})
    config = SimpleNamespace(
        agents=SimpleNamespace(
            profiles={
                key: SimpleNamespace(workspace_dir=str(path), enabled=True)
                for key, path in (
                    ("agent-a", workspace),
                    ("expert", expert_dir),
                )
            },
        ),
    )
    monkeypatch.setattr(
        "qwenpaw.app.chats.resolver.load_config",
        lambda: config,
    )

    legacy_store = get_store(expert_dir)
    capture = start(legacy_store, project, **identity, agent_id="expert")
    (project / "report.txt").write_bytes(b"expert report")
    old_turn = legacy_store.finish(capture)
    file_id = old_turn["files"][0]["id"]
    store = get_store(workspace)
    current = store.finish(
        start(store, project, **identity, response_id="follow-up"),
    )

    # A legacy copy sorts ahead of both rows. The current manifest must still
    # win by ID before the merged result is sorted and paginated.
    duplicate = dict(
        current,
        started_at="9999",
        agent_id="expert",
        _user_id=identity["user_id"],
        _channel=identity["channel"],
    )
    manifest_path = (
        legacy_store.directory / "turns" / (current["id"] + ".json")
    )
    manifest_path.write_text(json.dumps(duplicate), encoding="utf-8")

    async def resolve(_request):
        return SimpleNamespace(
            agent_id="agent-a",
            workspace_dir=workspace,
            chat_manager=ChatManager(repo=owner_repo),
        )

    monkeypatch.setattr(router, "get_agent_for_request", resolve)
    app = FastAPI()
    app.include_router(router.router)
    base = "/workspace/turn-files"
    params = {"session_id": origin.session_id}
    headers = {"X-Agent-Id": "agent-a", "X-Chat-Id": origin.id}
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app),
        base_url="http://test",
    ) as client:
        for offset, turn in enumerate((current, old_turn)):
            response = await client.get(
                base,
                params={**params, "limit": 1, "offset": offset},
                headers=headers,
            )
            assert response.status_code == 200
            assert [row["id"] for row in response.json()["turns"]] == [
                turn["id"],
            ]
            assert (
                response.json()["turns"][0]["started_at"] == turn["started_at"]
            )
            assert response.json()["has_more"] is (offset == 0)
        path = f"{base}/{old_turn['id']}/files/{file_id}"
        response = await client.get(path, params=params, headers=headers)
        assert response.status_code == 200
        assert response.content == b"expert report"
        wrong_chat = await client.get(
            path,
            params=params,
            headers={**headers, "X-Chat-Id": expert.id},
        )
        assert wrong_chat.status_code == 404
