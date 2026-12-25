# -*- coding: utf-8 -*-
"""Actionability and ownership checks against real approvals and disk state."""

from datetime import datetime

import pytest

from qwenpaw.app.approvals import (
    ApprovalRequestSummary,
    ApprovalService,
    service,
)
from qwenpaw.security.tool_guard.approval import ApprovalDecision
from plugins.bundle.uno.core.models import (
    AgentSummary,
    Evidence,
    Preferences,
    Snapshot,
)
from plugins.bundle.uno.core.proactive import ProactiveEngine, is_quiet
from plugins.bundle.uno.core.state import UnoState

_NOW = 1_800_000_000.0
_SCOPE = "account:owner"


def _activity(
    task_id: str,
    state: str,
    *,
    agent: str = "lab",
    updated: float = _NOW - 100,
) -> Evidence:
    return Evidence(
        kind="task",
        agent_id=agent,
        agent_name="Lab",
        chat_id="chat",
        title="User-supplied title saying the task timed out",
        excerpt="Private raw material",
        updated_at=updated,
        task_id=task_id,
        state=state,
    )


def _snapshot(*activities: Evidence) -> Snapshot:
    return Snapshot(
        agents=[
            AgentSummary(agent_id="lab", name="Lab", status="ready"),
            AgentSummary(agent_id="editor", name="Editor", status="ready"),
        ],
        ready_agent_ids={"lab", "editor"},
        activities=list(activities),
    )


def _chat(state: str, *, at: float = _NOW - 50) -> Evidence:
    return Evidence(
        kind="chat",
        agent_id="lab",
        agent_name="Lab",
        chat_id="chat",
        title="I may have failed",
        state=state,
        updated_at=at,
    )


@pytest.fixture(name="live_approvals")
def _live_approvals(monkeypatch):
    instance = ApprovalService()
    monkeypatch.setattr(service, "_approval_service", instance)
    return instance


async def _pending(approvals: ApprovalService, **overrides):
    fields = {
        "session_id": "child",
        "root_session_id": "root",
        "owner_agent_id": "lab",
        "agent_id": "editor",
        "user_id": "owner",
        "channel": "console",
        "timeout_seconds": 300,
        "summary": ApprovalRequestSummary(
            source_type="driver_policy",
            name="edit_file",
            result_summary="Private approval reasoning",
            payload={"tool_call": {"input": {"secret": "Private input"}}},
        ),
    }
    return await approvals.create_pending_summary(**{**fields, **overrides})


def _local(hour: int, minute: int = 0) -> float:
    return datetime(2026, 2, 4, hour, minute).timestamp()


def test_quiet_hours_use_server_local_day_and_wrap_at_midnight():
    overnight = Preferences(quiet_start=22, quiet_end=7)
    day = Preferences(quiet_start=9, quiet_end=17)
    assert not is_quiet(Preferences(), _local(3))
    assert not is_quiet(overnight, _local(21, 59))
    assert is_quiet(overnight, _local(22))
    assert is_quiet(overnight, _local(0))
    assert is_quiet(overnight, _local(6, 59))
    assert not is_quiet(overnight, _local(7))
    assert not is_quiet(day, _local(8, 59))
    assert is_quiet(day, _local(9))
    assert is_quiet(day, _local(16, 59))
    assert not is_quiet(day, _local(17))


async def test_silence_affects_badges_but_explicit_visits_retain_work(
    tmp_path,
):
    engine = ProactiveEngine(UnoState(tmp_path))
    now = _local(23)
    snap = _snapshot(_activity("t", "failed", updated=now - 120))
    quiet = Preferences(quiet_start=22, quiet_end=7)
    assert is_quiet(quiet, now)
    notices = await engine.attention(_SCOPE, snap, quiet, now=now)
    assert [n.evidence.task_id for n in notices] == ["t"]
    disabled = Preferences(proactive=False)
    assert not await engine.attention(_SCOPE, snap, disabled, now=now)


async def test_only_current_structured_task_outcomes_can_trigger(tmp_path):
    engine = ProactiveEngine(UnoState(tmp_path))
    hidden = _activity("archived", "failed")
    snap = _snapshot(
        _activity("one", "failed"),
        _activity("two", "timed_out", updated=_NOW - 90),
        _activity("three", "completed", updated=_NOW - 20),
        _activity("four", "running"),
        _activity("five", "cancelled"),
        _activity("six", "idle"),
        _activity("seven", "not_a_state"),
        _activity("eight", "failed", updated=_NOW + 1),
        _activity("nine", "failed", updated=_NOW - 72 * 3600),
        _activity("ten", "completed", updated=_NOW - 24 * 3600),
        _activity("eleven", "failed", agent="missing"),
        hidden.model_copy(update={"chat_id": None}),
        hidden.model_copy(update={"task_id": None}),
        hidden.model_copy(update={"updated_at": None}),
        hidden.model_copy(update={"kind": "message"}),
        hidden.model_copy(update={"kind": "memory"}),
        hidden.model_copy(update={"kind": "chat", "state": "completed"}),
    )
    snap.items = [hidden]
    notices = await engine.attention(_SCOPE, snap, Preferences(), now=_NOW)
    assert [n.kind for n in notices] == ["timed_out", "failed"]
    assert [n.evidence.task_id for n in notices] == ["two", "one"]
    enabled = Preferences(completion_alerts=True)
    notices = await engine.attention(_SCOPE, snap, enabled, now=_NOW)
    assert [n.evidence.task_id for n in notices] == ["two", "one", "three"]
    assert notices[-1].created_at == _NOW - 20


async def test_duplicate_work_and_retries_keep_independent_identity(tmp_path):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    first = _activity("task", "failed")
    latest = first.model_copy(update={"title": "Latest", "updated_at": _NOW})
    second = _activity("retry", "failed")
    other_agent = _activity("task", "failed", agent="editor")
    snap = _snapshot(first, latest, first, second, other_agent)
    notices = await engine.attention(_SCOPE, snap, Preferences(), now=_NOW)
    assert len({n.id for n in notices}) == len(notices) == 3
    assert notices[0].evidence.title == "Latest"
    await store.feedback(_SCOPE, notices[0].id, "dismiss", now=_NOW)
    snap.activities = [other_agent, second, first]
    visible = await engine.attention(_SCOPE, snap, Preferences(), now=_NOW)
    assert {n.id for n in visible} == {n.id for n in notices[1:]}
    foreign = await engine.attention("other", snap, Preferences(), now=_NOW)
    assert len(foreign) == 3
    assert {n.id for n in foreign}.isdisjoint({n.id for n in notices})
    assert first.excerpt.encode() not in store.path.read_bytes()
    assert first.title.encode() not in store.path.read_bytes()


async def test_newer_task_transition_displaces_out_of_order_failure(tmp_path):
    engine = ProactiveEngine(UnoState(tmp_path))
    failed = _activity("work", "failed")
    finished = _activity("work", "completed", updated=_NOW)
    for snap in [_snapshot(finished, failed), _snapshot(failed, finished)]:
        assert not await engine.attention(
            _SCOPE,
            snap,
            Preferences(),
            now=_NOW,
        )
        notices = await engine.attention(
            _SCOPE,
            snap,
            Preferences(completion_alerts=True),
            now=_NOW,
        )
        assert [n.kind for n in notices] == ["completed"]


async def test_chat_failure_tracks_terminal_turn_not_changing_preview(
    tmp_path,
):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    failure = _chat("failed")
    visit = _snapshot(
        failure.model_copy(update={"message_id": "q", "excerpt": "why?"}),
    )
    notices = await engine.attention(_SCOPE, visit, Preferences(), now=_NOW)
    assert [n.kind for n in notices] == ["failed"]
    data = _snapshot(failure)
    badge = await engine.attention(_SCOPE, data, Preferences(), now=_NOW)
    assert badge[0].id == notices[0].id
    await store.feedback(_SCOPE, notices[0].id, "dismiss", now=_NOW)
    assert not await engine.attention(_SCOPE, data, Preferences(), now=_NOW)
    # Another failed turn in the same chat must not inherit the dismissal.
    data.activities = [_chat("failed", at=_NOW)]
    fresh = await engine.attention(_SCOPE, data, Preferences(), now=_NOW)
    assert fresh[0].id != notices[0].id


@pytest.mark.parametrize("outcome", ["running", "completed", "cancelled"])
async def test_chat_failure_clears_on_a_newer_turn_even_when_out_of_order(
    tmp_path,
    outcome,
):
    engine = ProactiveEngine(UnoState(tmp_path))
    failure = _chat("failed")
    current = _chat(outcome, at=_NOW)
    enabled = Preferences(completion_alerts=True)
    for snap in [_snapshot(failure, current), _snapshot(current, failure)]:
        assert not await engine.attention(_SCOPE, snap, enabled, now=_NOW)


async def test_duplicate_chat_failure_prefers_specific_task_timeout(tmp_path):
    engine = ProactiveEngine(UnoState(tmp_path))
    first = _chat("failed", at=_NOW)
    precise = _activity("t", "timed_out", updated=_NOW - 0.1)
    same_id_other = first.model_copy(update={"agent_id": "editor"})
    snap = _snapshot(first, precise, same_id_other)
    items = await engine.attention(_SCOPE, snap, Preferences(), now=_NOW)
    assert [(item.kind, item.evidence.agent_id) for item in items] == [
        ("failed", "editor"),
        ("timed_out", "lab"),
    ]


async def test_large_backlog_keeps_independent_in_scope_failures(tmp_path):
    engine = ProactiveEngine(UnoState(tmp_path))
    completed = _chat("completed")
    snap = _snapshot(
        *(
            completed.model_copy(update={"chat_id": f"chat-{index}"})
            for index in range(4000)
        ),
        _activity("failure", "failed"),
        _activity("timeout", "timed_out"),
        _activity("timeout", "timed_out"),
        _activity("excluded", "failed", agent="editor"),
        _chat("failed", at=_NOW - 300),
    )
    items = await engine.attention(
        _SCOPE,
        snap,
        Preferences(excluded_agent_ids=["editor"]),
        now=_NOW,
    )
    assert {n.evidence.task_id for n in items} == {"failure", "timeout"}
    assert len(items) == 2


async def test_snooze_survives_restart_and_revocation_always_wins(tmp_path):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    snap = _snapshot(_activity("task", "failed"))
    (notice,) = await engine.attention(_SCOPE, snap, Preferences(), now=_NOW)
    await store.feedback(_SCOPE, notice.id, "snooze", now=_NOW)
    restarted = ProactiveEngine(UnoState(tmp_path))

    async def after(seconds: float, **options):
        return await restarted.attention(
            _SCOPE,
            snap,
            Preferences(**options),
            now=_NOW + seconds,
        )

    assert not await after(3599)
    assert await after(3600) == [notice]
    assert await after(3601) == [notice]
    assert not await after(3602, excluded_agent_ids=["lab"])
    snap.ready_agent_ids.remove("lab")
    assert not await after(3603)
    snap.ready_agent_ids.add("lab")
    snap.activities.clear()
    assert not await after(3604)


async def test_pending_child_approval_routes_only_to_authorized_root(
    tmp_path,
    live_approvals,
):
    request = await _pending(live_approvals)
    for invalid in [
        {"user_id": "someone-else"},
        {"channel": "mail"},
        {"owner_agent_id": "editor"},
        {"agent_id": "hidden"},
        {"root_session_id": "somewhere-else"},
        {"timeout_seconds": 0},
    ]:
        await _pending(live_approvals, **invalid)
    now = request.created_at + 10
    snap = _snapshot(_activity("failed", "failed", updated=now - 1))
    snap.chat_scope = {
        ("lab", "root", "owner", "console"): "verified-root",
        ("lab", "root", "owner", "mail"): "not-console",
    }
    engine = ProactiveEngine(UnoState(tmp_path))
    notices = await engine.attention(_SCOPE, snap, Preferences(), now=now)
    assert [n.kind for n in notices] == ["approval", "failed"]
    approval = notices[0]
    assert approval.evidence.chat_id == "verified-root"
    assert approval.evidence.agent_id == "lab"
    assert approval.evidence.agent_name == "Lab"
    assert approval.evidence.approval_id == request.request_id
    assert approval.evidence.title == "edit_file"
    assert "Private" not in approval.model_dump_json()
    assert not request.future.done()
    assert await live_approvals.get_request(request.request_id) is request

    preferences = Preferences(excluded_agent_ids=["editor"])
    masked = await engine.attention(_SCOPE, snap, preferences, now=now)
    assert masked == notices[1:]
    preferences = Preferences(excluded_agent_ids=["lab"])
    assert not await engine.attention(_SCOPE, snap, preferences, now=now)
    await live_approvals.resolve_request(
        request.request_id,
        ApprovalDecision.DENIED,
    )
    assert (
        await engine.attention(_SCOPE, snap, Preferences(), now=now)
        == notices[1:]
    )


async def test_expired_or_orphaned_approvals_are_not_replayed(
    tmp_path,
    live_approvals,
):
    request = await _pending(live_approvals)
    engine = ProactiveEngine(UnoState(tmp_path))
    snap = _snapshot()
    now = request.created_at
    assert not await engine.attention(_SCOPE, snap, Preferences(), now=now)
    snap.chat_scope = {("lab", "root", "owner", "console"): "chat"}
    assert await engine.attention(_SCOPE, snap, Preferences(), now=now)
    assert not await engine.attention(
        _SCOPE,
        snap,
        Preferences(),
        now=now + request.timeout_seconds,
    )
    assert not request.future.done()


async def test_selected_owner_can_review_a_cross_expert_approval_privately(
    tmp_path,
    live_approvals,
):
    engine = ProactiveEngine(UnoState(tmp_path))
    worker = "private-worker-28"
    request = await _pending(live_approvals, agent_id=worker)
    foreign = await _pending(
        live_approvals,
        owner_agent_id=worker,
        agent_id=worker,
    )
    unrelated = await _pending(
        live_approvals,
        agent_id=worker,
        user_id="another-owner",
    )
    now = request.created_at + 1
    hidden = _activity("private-task", "failed", agent=worker, updated=now)
    hidden.agent_name = "Invisible expert"
    selected = Snapshot(
        agents=[AgentSummary(agent_id="lab", name="Lab", status="ready")],
        ready_agent_ids={"lab"},
        activities=[hidden],
        approval_requester_ids={worker},
        chat_scope={("lab", "root", "owner", "console"): "verified-root"},
    )
    assert worker not in selected.model_dump_json()
    (notice,) = await engine.attention(
        _SCOPE,
        selected,
        Preferences(),
        now=now,
    )
    assert notice.kind == "approval"
    assert notice.evidence.approval_id == request.request_id
    assert notice.evidence.agent_id == "lab"
    assert notice.evidence.agent_name == "Lab"
    assert notice.evidence.chat_id == "verified-root"
    for secret in (
        worker,
        hidden.agent_name,
        hidden.task_id,
        "another-owner",
        "Private",
        foreign.request_id,
        unrelated.request_id,
    ):
        assert secret not in notice.model_dump_json()

    global_view = selected.model_copy(deep=True)
    global_view.approval_requester_ids.clear()
    global_view.agents.append(
        AgentSummary(agent_id=worker, name=hidden.agent_name, status="ready"),
    )
    global_view.ready_agent_ids.add(worker)
    global_view.activities.clear()
    assert await engine.attention(
        _SCOPE,
        global_view,
        Preferences(),
        now=now,
    ) == [notice]
    # A requester-only permission cannot turn another expert into an owner,
    # even if a stale routing entry still points at their chat.
    selected.chat_scope[worker, "root", "owner", "console"] = "foreign"
    assert await engine.attention(
        _SCOPE,
        selected,
        Preferences(),
        now=now,
    ) == [notice]
    for name in ("lab", worker):
        excluded = Preferences(excluded_agent_ids=[name])
        assert not await engine.attention(_SCOPE, selected, excluded, now=now)
    selected.approval_requester_ids.clear()
    assert not await engine.attention(_SCOPE, selected, Preferences(), now=now)
    assert not request.future.done()


async def test_approval_resolved_while_loading_feedback_does_not_resurface(
    tmp_path,
    live_approvals,
    monkeypatch,
):
    request = await _pending(live_approvals)
    store = UnoState(tmp_path)
    read = store.suppressed

    async def resolve_during_read(scope, *, now):
        blocked = await read(scope, now=now)
        await live_approvals.resolve_request(
            request.request_id,
            ApprovalDecision.DENIED,
        )
        return blocked

    monkeypatch.setattr(store, "suppressed", resolve_during_read)
    snap = _snapshot()
    snap.chat_scope = {("lab", "root", "owner", "console"): "chat"}
    notices = await ProactiveEngine(store).attention(
        _SCOPE,
        snap,
        Preferences(),
    )
    assert request.future.done()
    assert notices == []


def _project(
    task_id: str,
    *,
    state: str = "completed",
    at: float = _NOW - 100,
    title: str = "青山 / ＡＣＭＥ  项目 摘要",
) -> Evidence:
    return _activity(task_id, state, updated=at).model_copy(
        update={"title": title, "excerpt": "青山 private", "role": "user"},
    )


async def test_watch_does_not_mix_identifiers_or_hide_rare_updates(tmp_path):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    prefs = Preferences(watch_topics=["青禾-2", "Atlas", "青山"])
    await store.save_settings(_SCOPE, prefs, now=_NOW - 1000)
    snap = _snapshot(
        _project("near", title="青禾-20 方案"),
        _project("decimal", title="青禾-2.1"),
        _project("inside", title="Atlassian"),
        _project("other", title="Ａｔｌａｓ 项目", at=_NOW - 301),
        _project("second", title="青禾-20 和青禾-2", at=_NOW - 300),
        _project("failure", title="不在名单", state="failed", at=_NOW - 360),
        *[
            _project(f"bulk-{i}", title=f"青山报告 {i}", at=_NOW - i)
            for i in range(30)
        ],
    )
    notices = await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    assert len(notices) == 33
    assert notices[0].kind == "failed"
    assert [n.topic for n in notices[1:4]] == ["青山", "青禾-2", "Atlas"]
    assert [n.evidence.task_id for n in notices[2:4]] == ["second", "other"]
    assert notices[4].evidence.task_id == "bulk-1"


async def test_watch_matches_only_new_confirmed_titles_after_activation(
    tmp_path,
):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    saved = Preferences(watch_topics=["青山", "acme 项目"])
    await store.save_settings(_SCOPE, saved, now=_NOW - 1000)
    snap = _snapshot(
        _project("before", at=_NOW - 1001),
        _project("equal", at=_NOW - 1000),
        _project("first", at=_NOW - 999),
        _project("future", at=_NOW + 1),
        _project("body-only", title="Review"),
        _project("still-running", state="running"),
        _project("cancelled", state="cancelled"),
        _project("private-chat").model_copy(update={"chat_id": None}),
        _project("old-state", at=_NOW - 222),
        _project("old-state", state="running"),
    )
    snap.items = [_project("not-an-activity")]
    (notice,) = await engine.attention(_SCOPE, snap, saved, now=_NOW)
    assert notice.kind == "update"
    assert notice.topic == "acme 项目"
    assert notice.evidence.task_id == "first"
    assert notice.created_at == _NOW - 999
    assert not notice.evidence.excerpt and notice.evidence.role is None
    assert "private" not in notice.model_dump_json()
    assert not await engine.attention("different", snap, saved, now=_NOW)
    assert not await engine.attention(
        _SCOPE,
        snap,
        saved.model_copy(update={"excluded_agent_ids": ["lab"]}),
        now=_NOW,
    )
    assert not await engine.attention(
        _SCOPE,
        _snapshot(notice.evidence),
        saved,
        now=notice.created_at + 72 * 3600,
    )


async def test_watch_prioritizes_failures_and_collapses_generic_completion(
    tmp_path,
):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    prefs = Preferences(watch_topics=["青山"], completion_alerts=True)
    await store.save_settings(_SCOPE, prefs, now=_NOW - 90 * 3600)
    snap = _snapshot(
        _project("fresh", at=_NOW - 1),
        _project("older", at=_NOW - 71 * 3600),
        _project("expired", at=_NOW - 72 * 3600),
        _project("timeout", state="timed_out"),
        _project("failed", state="failed", at=_NOW - 30),
        _project("else", title="Other work", at=_NOW),
    )
    notices = await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    assert [(n.kind, n.evidence.task_id) for n in notices] == [
        ("failed", "failed"),
        ("timed_out", "timeout"),
        ("update", "fresh"),
        ("update", "older"),
        ("completed", "else"),
    ]
    generic = Preferences(completion_alerts=True)
    await store.save_settings(_SCOPE, generic, now=_NOW)
    after = await engine.attention(_SCOPE, snap, generic, now=_NOW)
    assert [(n.kind, n.evidence.task_id) for n in after[2:]] == [
        ("completed", "else"),
        ("completed", "fresh"),
    ]
    assert after[-1].id == notices[2].id


@pytest.mark.usefixtures("live_approvals")
async def test_watch_chat_requires_direct_scope_and_prefers_task_receipt(
    tmp_path,
):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    prefs = Preferences(watch_topics=["青山"])
    await store.save_settings(_SCOPE, prefs, now=_NOW - 1000)
    chat = _chat("completed").model_copy(
        update={"title": "青山", "message_id": "anchor"},
    )
    snap = _snapshot(_chat("failed", at=_NOW - 200), chat)
    assert not await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    snap.chat_scope = {("lab", "other", "owner", "mail"): "chat"}
    assert not await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    snap.chat_scope = {("lab", "root", "owner", "console"): "chat"}
    (first,) = await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    assert first.kind == "update"
    assert first.evidence.message_id == "anchor"
    snap.activities.append(_project("specific", at=_NOW - 50.1))
    (second,) = await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    assert second.evidence.task_id == "specific"
    snap.activities = [chat, _chat("running", at=_NOW)]
    assert not await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    snap.activities = [chat.model_copy(update={"updated_at": _NOW})]
    (third,) = await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    assert third.id != first.id
    snap.activities.clear()
    assert not await engine.attention(_SCOPE, snap, prefs, now=_NOW)


async def test_watch_feedback_survives_edits_and_stops_at_new_work(
    tmp_path,
):
    store = UnoState(tmp_path)
    engine = ProactiveEngine(store)
    prefs = Preferences(watch_topics=["青山", "acme 项目"])
    await store.save_settings(_SCOPE, prefs, now=_NOW - 1000)
    snap = _snapshot(_project("work"))
    (first,) = await engine.attention(_SCOPE, snap, prefs, now=_NOW)
    revised = Preferences(watch_topics=["Ａｃｍｅ 项目", "青山"])
    await store.save_settings(_SCOPE, revised, now=_NOW)
    (renamed,) = await engine.attention(_SCOPE, snap, revised, now=_NOW)
    assert renamed.topic == "Ａｃｍｅ 项目"
    assert renamed.id == first.id
    await store.feedback(_SCOPE, first.id, "snooze", now=_NOW)
    engine = ProactiveEngine(UnoState(tmp_path))
    assert not await engine.attention(_SCOPE, snap, revised, now=_NOW + 3599)
    assert await engine.attention(_SCOPE, snap, revised, now=_NOW + 3600) == [
        renamed,
    ]
    await store.feedback(_SCOPE, first.id, "dismiss", now=_NOW + 3600)
    assert not await engine.attention(_SCOPE, snap, revised, now=_NOW + 3601)
    snap.activities = [_project("work", at=_NOW + 3602)]
    (new,) = await engine.attention(_SCOPE, snap, revised, now=_NOW + 3602)
    assert new.id != first.id
    await store.save_settings(_SCOPE, Preferences(), now=_NOW + 3603)
    assert not await engine.attention(_SCOPE, snap, revised, now=_NOW + 3604)
    await store.save_settings(_SCOPE, revised, now=_NOW + 3605)
    assert not await engine.attention(_SCOPE, snap, revised, now=_NOW + 3606)
