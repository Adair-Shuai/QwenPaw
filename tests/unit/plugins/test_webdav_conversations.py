"""Check the WebDAV adapter against real workspace catalogs and chat APIs."""

import json
from types import SimpleNamespace
from uuid import UUID, uuid4

import pytest

from plugins.bundle.webdav_sync.conversations import (
    export_conversations,
    import_conversation,
    repair_pending,
)
from plugins.bundle.webdav_sync.dav import DavError
from qwenpaw.app.chats.manager import ChatManager
from qwenpaw.app.chats.models import ChatSpec, ChatUpdate
from qwenpaw.app.chats.repo import JsonChatRepository
from qwenpaw.app.chats.session import DatabaseSession
from qwenpaw.app.chats.transcript_catalog import TranscriptCatalog
from qwenpaw.config.config import AgentProfileConfig
from qwenpaw.schemas import FileContent, Message, TextContent

pytestmark = pytest.mark.asyncio


@pytest.fixture
def devices(tmp_path):
    workspaces = []
    for name in ("desktop", "laptop"):
        root = tmp_path / name
        store = TranscriptCatalog(root)
        workspaces.append(
            SimpleNamespace(
                agent_id="researcher",
                config=AgentProfileConfig(id="researcher", name="研究员"),
                workspace_dir=root,
                chat_manager=ChatManager(
                    repo=JsonChatRepository(root / "chats.json"),
                ),
                session=DatabaseSession(
                    catalog=store,
                    legacy_save_dir=str(root / "sessions"),
                ),
                transcript_store=store,
            ),
        )
    yield workspaces
    for workspace in workspaces:
        workspace.transcript_store.close()


def _identity(chat):
    return dict(
        session_id=chat.session_id,
        user_id=chat.user_id,
        channel=chat.channel,
    )


def _turn(workspace, chat, question, answer):
    store = workspace.transcript_store
    target = dict(**_identity(chat), turn_id=str(uuid4()))
    store.start_turn(**target)
    for position, (role, text) in enumerate(
        (("user", question), ("assistant", answer)),
    ):
        store.upsert_message(
            **target,
            ordinal=position,
            message=Message(role=role, content=[TextContent(text=text)]),
        )
    store.finish_turn(**target, status="completed")


async def _create(workspace, *, user_id="default", **kwargs):
    return await workspace.chat_manager.create_chat(
        ChatSpec(
            name="研究问题",
            session_id=str(uuid4()),
            user_id=user_id,
            **kwargs,
        ),
    )


async def test_native_roundtrip_continuation_and_branch_protection(devices):
    home, office = devices
    chat = await _create(home)
    _turn(home, chat, "第一次提问", "第一次回答")
    name = f"{chat.id}.json"
    first = (await export_conversations(home))[name]
    assert await import_conversation(office, name, first)
    assert not await import_conversation(office, name, first)
    assert await export_conversations(office) == {name: first}
    (copy,) = await office.chat_manager.list_chats()
    context = await office.session.get_session_state_dict(**_identity(copy))
    assert [
        message["content"][0]["text"]
        for message in context["agent"]["state"]["context"]
    ] == ["第一次提问", "第一次回答"]

    _turn(office, copy, "继续提问", "第二次回答")
    extended = (await export_conversations(office))[name]
    assert extended != first
    assert not await import_conversation(office, name, first)
    assert await export_conversations(office) == {name: extended}
    assert await import_conversation(home, name, extended)
    assert await export_conversations(home) == {name: extended}
    assert not await import_conversation(home, name, extended)
    assert len(await home.chat_manager.list_chats()) == 2
    original = home.transcript_store.get_page(**_identity(chat))
    assert len(original.messages) == 2

    # Editing the original after receiving the copy creates a separate branch.
    _turn(home, chat, "分叉问题", "分叉回答")
    forked = await export_conversations(home)
    assert len(forked) == 2
    assert forked[name] == extended
    (branch,) = set(forked) - {name}
    assert branch == f"{UUID(branch[:-5])}.json"
    assert json.loads(forked[branch])["messages"][-1]["text"] == "分叉回答"
    assert await export_conversations(home) == forked


async def test_only_console_text_no_tools_or_application_data(devices):
    home, _ = devices
    for options in (
        {"source": "cron"},
        {"source": "subagent"},
        {"channel": "discord"},
        {"meta": {"pawapp": {"app_id": "mail"}}},
        {"status": "running"},
    ):
        other = await _create(home, **options)
        _turn(home, other, "hidden question", "hidden answer")
    chat = await _create(
        home, meta={"runtime_context": {"project_dir": "hidden"}}
    )
    home.transcript_store.import_legacy_messages(
        **_identity(chat),
        messages=[
            Message(
                role="user",
                content=[
                    TextContent(text="visible"),
                    FileContent(file_url="file:///hidden"),
                ],
                metadata={"private": "hidden"},
            ),
            Message(role="system", content=[TextContent(text="hidden")]),
            Message(
                role="user",
                metadata={"qwenpaw_tag": "scroll_memory"},
                content=[TextContent(text="hidden memory")],
            ),
            Message(
                role="user",
                metadata={"metadata": {"qwenpaw_tag": "task_notification"}},
                content=[TextContent(text="hidden background report")],
            ),
            Message(
                role="assistant",
                type="reasoning",
                content=[TextContent(text="hidden")],
            ),
            Message(role="tool", content=[TextContent(text="hidden")]),
            Message(role="assistant", content=[TextContent(text="answer")]),
        ],
    )
    exported = await export_conversations(home)
    assert list(exported) == [f"{chat.id}.json"]
    (data,) = exported.values()
    assert b"hidden" not in data
    assert json.loads(data)["messages"] == [
        {"role": "user", "text": "visible"},
        {"role": "assistant", "text": "answer"},
    ]


async def test_paging_and_rejected_untrusted_state(devices):
    home, office = devices
    chat = await _create(home)
    home.transcript_store.import_legacy_messages(
        **_identity(chat),
        messages=[
            Message(role="user", content=[TextContent(text=str(index))])
            for index in range(103)
        ],
    )
    name = f"{chat.id}.json"
    data = (await export_conversations(home))[name]
    assert [item["text"] for item in json.loads(data)["messages"]] == [
        str(index) for index in range(103)
    ]
    for key, payload in (
        ("../other.json", data),
        (name, data.replace(b'"user"', b'"system"')),
        (name, data.replace(b'"user"', b'"tool"')),
        (name, json.dumps({**json.loads(data), "cwd": "private"}).encode()),
    ):
        with pytest.raises(DavError) as error:
            await import_conversation(office, key, payload)
        assert error.value.code in {"chat_format", "chat_name"}
        assert "private" not in str(error.value)
    assert await office.chat_manager.list_chats() == []


async def test_retry_after_index_failure_does_not_duplicate_chat(
    devices,
    monkeypatch,
):
    from qwenpaw.agents.context.scroll.history import HistoryStore

    home, office = devices
    chat = await _create(home)
    _turn(home, chat, "复查", "记录")
    name = f"{chat.id}.json"
    data = (await export_conversations(home))[name]

    def fail_index(*_args, **_kwargs):
        raise OSError("private database path")

    with monkeypatch.context() as patch:
        patch.setattr(HistoryStore, "append_many", fail_index)
        with pytest.raises(DavError) as error:
            await import_conversation(office, name, data)
        assert error.value.code == "chat_import"
        assert "private" not in str(error.value)

    # Index the already materialized snapshot without recreating it.
    assert not await import_conversation(office, name, data)
    (saved,) = await office.chat_manager.list_chats()
    path = office.workspace_dir / "transcripts" / (saved.storage_id + ".db")
    history = HistoryStore(path)
    try:
        assert history.count(saved.session_id) == 2
    finally:
        history.close()


async def test_damaged_session_isolated_and_can_be_retried(devices, monkeypatch):
    home, _ = devices
    good = await _create(home)
    damaged = await _create(home)
    _turn(home, good, "first", "answer")
    _turn(home, damaged, "second", "answer")
    original = home.transcript_store.get_page

    def read(**query):
        if query["session_id"] == damaged.session_id:
            raise OSError("private database path")
        return original(**query)

    with monkeypatch.context() as patch:
        patch.setattr(home.transcript_store, "get_page", read)
        failures = {}
        data = await export_conversations(home, failures=failures)
        assert list(data) == [f"{good.id}.json"]
        error = failures[f"{damaged.id}.json"]
        assert error.code == "chat_read"
        assert "private" not in error.message

    assert len(await export_conversations(home)) == 2


async def test_only_default_owner_and_verified_imports(devices, monkeypatch):
    from qwenpaw.app import auth

    home, office = devices
    monkeypatch.setattr(auth, "is_auth_enabled", lambda: True)
    monkeypatch.setattr(auth, "registered_username", lambda: "my-account")
    default = await _create(home)
    own = await _create(home, user_id="my-account")
    other = await _create(home, user_id="unrelated")
    for chat in (own, other, default):
        _turn(home, chat, "question", "reply")
    data = await export_conversations(home)
    assert set(data) == {f"{own.id}.json", f"{default.id}.json"}

    name = f"{own.id}.json"
    assert await import_conversation(office, name, data[name])
    (valid,) = await office.chat_manager.list_chats()
    forged = await _create(office, user_id="unrelated", meta=valid.meta)
    _turn(office, forged, "private", "reply")
    assert await export_conversations(office) == {name: data[name]}

    monkeypatch.setattr(auth, "is_auth_enabled", lambda: False)
    assert list(await export_conversations(home)) == [f"{default.id}.json"]


async def test_running_copy_blocks_old_remote_revision_and_allows_retry(devices):
    home, office = devices
    chat = await _create(home)
    _turn(home, chat, "first", "answer")
    name = f"{chat.id}.json"
    old = (await export_conversations(home))[name]
    _turn(home, chat, "later", "answer")
    latest = (await export_conversations(home))[name]
    assert await import_conversation(office, name, latest)
    (copy,) = await office.chat_manager.list_chats()

    async def status(chat_id):
        return "running" if chat_id == copy.id else "idle"

    office.task_tracker = SimpleNamespace(get_status=status)
    failures = {}
    assert await export_conversations(office, failures=failures) == {}
    assert failures[name].code == "chat_busy"
    with pytest.raises(DavError) as error:
        await import_conversation(office, name, old)
    assert error.value.code == "chat_busy"
    assert len(await office.chat_manager.list_chats()) == 1
    office.task_tracker = None
    assert await export_conversations(office) == {name: latest}


@pytest.mark.parametrize("change", ["title", "answer", "same_original"])
async def test_chosen_cloud_copy_survives_sync_and_archive(devices, change):
    home, office = devices
    chat = await _create(home)
    _turn(home, chat, "first", "answer")
    name = f"{chat.id}.json"
    first = (await export_conversations(home))[name]
    bindings = {}
    await import_conversation(office, name, first, bindings=bindings)
    (copy,) = await office.chat_manager.list_chats()
    _turn(office, copy, "office continuation", "private branch")
    await export_conversations(office, bindings=bindings)
    if change == "title":
        await home.chat_manager.patch_chat(chat.id, ChatUpdate(name="新标题"))
    elif change == "answer":
        _turn(home, chat, "home continuation", "reply")
    cloud = (await export_conversations(home))[name]
    assert await import_conversation(office, name, cloud, bindings=bindings)
    assert await export_conversations(office, bindings=bindings) == {name: cloud}
    # Re-read persisted bindings exactly as the next plugin launch does.
    bindings = json.loads(json.dumps(bindings))
    assert await export_conversations(office, bindings=bindings) == {name: cloud}
    chosen = bindings[name]["active"]
    assert chosen != copy.id
    await office.chat_manager.archive_chat(chosen)
    assert await export_conversations(office, bindings=bindings) == {}
    _turn(office, copy, "deliberate edit", "new branch")
    fresh = await export_conversations(office, bindings=bindings)
    assert len(fresh) == 1 and name not in fresh
    assert fresh == await export_conversations(office, bindings=bindings)


async def test_title_change_on_equal_copy_and_later_divergence(devices):
    home, office = devices
    chat = await _create(home)
    _turn(home, chat, "initial", "answer")
    name = f"{chat.id}.json"
    bindings = {}
    first = (await export_conversations(home, bindings=bindings))[name]
    await import_conversation(office, name, first)
    (copy,) = await office.chat_manager.list_chats()
    await office.chat_manager.patch_chat(copy.id, ChatUpdate(name="other"))
    renamed = (await export_conversations(office))[name]
    await import_conversation(home, name, renamed, bindings=bindings)
    await home.chat_manager.patch_chat(chat.id, ChatUpdate(name="local rename"))
    data = await export_conversations(home, bindings=bindings)
    assert json.loads(data[name])["title"] == "local rename"
    _turn(office, copy, "continue", "there")
    extended = (await export_conversations(office))[name]
    await import_conversation(home, name, extended, bindings=bindings)
    assert await export_conversations(home, bindings=bindings) == {name: extended}
    _turn(home, chat, "new local path", "response")
    forked = await export_conversations(home, bindings=bindings)
    assert forked[name] == extended and len(forked) == 2
    assert forked == await export_conversations(home, bindings=bindings)


@pytest.mark.parametrize("resume", [True, False])
async def test_pending_import_requires_original_content_and_copy(
    devices,
    monkeypatch,
    resume,
):
    from qwenpaw.agents.context.scroll.history import HistoryStore

    home, office = devices
    chat = await _create(home)
    _turn(home, chat, "question", "answer")
    name = f"{chat.id}.json"
    first = (await export_conversations(home))[name]
    bindings = {}

    def fail(*_args, **_kwargs):
        raise OSError("offline")

    with monkeypatch.context() as patch:
        patch.setattr(HistoryStore, "append_many", fail)
        with pytest.raises(DavError) as error:
            await import_conversation(office, name, first, bindings=bindings)
        assert error.value.code == "chat_import"
    failures = {}
    assert (
        await export_conversations(
            office,
            bindings=bindings,
            failures=failures,
        )
        == {}
    )
    assert failures[name].code == "chat_pending"
    with pytest.raises(DavError) as error:
        await import_conversation(
            office,
            name,
            first.replace(b"answer", b"unexpected"),
            bindings=bindings,
        )
    assert error.value.code == "changed"
    (copy,) = await office.chat_manager.list_chats()
    if resume:
        assert not await import_conversation(
            office, name, first, bindings=bindings
        )
        assert "pending" not in bindings[name]
        assert await export_conversations(office, bindings=bindings) == {
            name: first
        }
    else:
        _turn(office, copy, "local change", "new text")
        with pytest.raises(DavError) as error:
            await import_conversation(office, name, first, bindings=bindings)
        assert error.value.code == "changed"
    assert len(await office.chat_manager.list_chats()) == 1


async def _pending_copy(devices, monkeypatch):
    from qwenpaw.agents.context.scroll.history import HistoryStore

    home, office = devices
    original = await _create(home)
    _turn(home, original, "one", "answer")
    name = f"{original.id}.json"
    bindings = {}
    first = (await export_conversations(home))[name]
    await import_conversation(office, name, first, bindings=bindings)
    previous = bindings[name]["active"]
    _turn(home, original, "two", "answer")
    latest = (await export_conversations(home))[name]

    def fail(*_args, **_kwargs):
        raise OSError("no space")

    with monkeypatch.context() as patch:
        patch.setattr(HistoryStore, "append_many", fail)
        with pytest.raises(DavError) as error:
            await import_conversation(office, name, latest, bindings=bindings)
        assert error.value.code == "chat_import"
    (target,) = [
        chat
        for chat in await office.chat_manager.list_chats()
        if chat.id != previous
    ]
    return office, name, target, bindings


@pytest.mark.parametrize("change", ["none", "continue", "delete", "archive"])
async def test_repair_local_copy_without_publishing_stale_version(
    devices,
    monkeypatch,
    change,
):
    from qwenpaw.agents.context.scroll.history import HistoryStore

    office, name, target, bindings = await _pending_copy(devices, monkeypatch)
    previous = bindings[name]["seen"].copy()
    if change == "continue":
        _turn(office, target, "third", "continued locally")
    if change == "delete":
        await office.chat_manager.delete_chats([target.id])
    if change == "archive":
        await office.chat_manager.archive_chat(target.id)

    matching = await repair_pending(office, name, bindings)
    assert matching == (change == "none")
    binding = bindings[name]
    assert binding["active"] == target.id
    assert "pending" not in binding and "pending_source" not in binding
    assert previous.items() <= binding["seen"].items()
    result = await export_conversations(office, bindings=bindings)
    if change in ("delete", "archive"):
        assert result == {}
        return
    if change == "continue":
        assert (
            json.loads(result[name])["messages"][-1]["text"]
            == "continued locally"
        )
    path = office.workspace_dir / "transcripts" / (target.storage_id + ".db")
    history = HistoryStore(path)
    try:
        assert history.count(target.session_id) == 4
    finally:
        history.close()


async def test_repair_rechecks_target_and_preserves_pending_on_failure(
    devices,
    monkeypatch,
):
    from qwenpaw.agents.context.scroll.history import HistoryStore

    office, name, target, bindings = await _pending_copy(devices, monkeypatch)
    stale = json.loads(json.dumps(bindings))
    stale[name]["pending_source"] += ":invalid"
    with pytest.raises(DavError) as error:
        await repair_pending(office, name, stale)
    assert error.value.code == "changed"

    async def running(chat_id):
        assert chat_id == target.id
        return "running"

    office.task_tracker = SimpleNamespace(get_status=running)
    with pytest.raises(DavError) as error:
        await repair_pending(office, name, bindings)
    assert error.value.code == "chat_busy"
    office.task_tracker = None

    def fail(*_args, **_kwargs):
        raise OSError("private path")

    with monkeypatch.context() as patch:
        patch.setattr(HistoryStore, "append_many", fail)
        with pytest.raises(DavError) as error:
            await repair_pending(office, name, bindings)
        assert error.value.code == "chat_import"
        assert "private path" not in error.value.message
        assert bindings[name]["pending"]
    assert await repair_pending(office, name, bindings)
