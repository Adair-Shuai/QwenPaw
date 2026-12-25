# -*- coding: utf-8 -*-
"""Route real delegated approvals through the owner-only Console API."""

from datetime import datetime, timezone

import pytest

from qwenpaw.app.approvals import (
    ApprovalRequestSummary,
    ApprovalService,
    service,
)
from qwenpaw.security.tool_guard.approval import ApprovalDecision


@pytest.fixture(name="approvals")
def _approvals(monkeypatch):
    host = ApprovalService()
    monkeypatch.setattr(service, "_approval_service", host)
    return host


async def _pending(
    host: ApprovalService,
    *,
    user: str = "default",
    timeout: int = 300,
):
    return await host.create_pending_summary(
        session_id="worker-private",
        root_session_id="private-lab",
        owner_agent_id="lab",
        agent_id="qa",
        user_id=user,
        channel="console",
        timeout_seconds=timeout,
        summary=ApprovalRequestSummary(
            source_type="driver_policy",
            name="edit_file",
            result_summary="private reasoning",
            payload={"tool_call": {"input": "private arguments"}},
        ),
    )


async def _selected(api, agent: str = "lab"):
    response = await api.get("overview", params={"agent_id": agent})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    result = response.json()
    assert [a["agent_id"] for a in result["agents"]] == [agent]
    assert all(item["agent_id"] == agent for item in result["items"])
    return result


async def _review(api):
    result = await api.post(
        "ask",
        json={"question": "有哪些任务需要我跟进？", "agent_ids": ["lab"]},
    )
    assert result.status_code == 200
    return result.json()


@pytest.mark.parametrize("change", ["profile", "root_chat"])
@pytest.mark.parametrize("route", ["overview", "attention", "ask", "feedback"])
async def test_revoke_during_approval_read_never_returns_stale_scope(
    console,
    approvals,
    monkeypatch,
    route,
    change,
):
    api = console.api
    pending = await _pending(approvals)
    initial = (await api.get("overview")).json()
    (notice,) = initial["attention"]
    assert notice["evidence"]["approval_id"] == pending.request_id
    read_pending = approvals.get_all_pending_by_agent
    retired = False

    async def change_during_read(agent):
        nonlocal retired
        if not retired:
            retired = True
            if change == "profile":
                console.profiles["lab"].enabled = False
            else:
                repo = console.workspaces["lab"].repo
                rows = await repo.load()
                root = next(c for c in rows.chats if c.id == "chat-lab")
                root.archived_at = datetime.now(timezone.utc)
                await repo.save(rows)
        return await read_pending(agent)

    monkeypatch.setattr(
        approvals,
        "get_all_pending_by_agent",
        change_during_read,
    )
    if route == "feedback":
        response = await api.post(
            f"attention/{notice['id']}/feedback",
            json={"action": "dismiss"},
        )
    elif route == "ask":
        response = await api.post(
            route,
            json={"question": "有哪些待审批？", "agent_ids": ["lab"]},
        )
    else:
        response = await api.get(route)
    assert retired
    assert response.status_code == 409
    assert response.json()["detail"]["reason"] == "UNO_SCOPE_CHANGED"
    for value in ("岩心", "private-lab", "edit_file", pending.request_id):
        assert value not in response.text
    refreshed = (await api.get("overview")).json()
    assert not refreshed["attention"]
    assert all(i["chat_id"] != "chat-lab" for i in refreshed["items"])
    assert not pending.future.done()


async def test_http_approval_routes_only_to_verified_owner(console, approvals):
    api = console.api
    # Two real rows share a session ID. Only the exact Console owner may
    # follow a child approval back to their conversation.
    repo = console.workspaces["lab"].repo
    catalog = await repo.load()
    other = next(c for c in catalog.chats if c.user_id == "stranger")
    other.session_id = "private-lab"
    await repo.save(catalog)
    pending = await _pending(approvals)
    foreign = await _pending(approvals, user="stranger")
    badge = (await api.get("attention")).json()
    overview = (await api.get("overview")).json()
    assert badge == {
        "count": 1,
        "quiet": False,
        "scope_revision": overview["scope_revision"],
        "attention_revision": overview["attention_revision"],
    }
    (global_notice,) = overview["attention"]
    selected = await _selected(api)
    assert selected["attention"] == [global_notice]
    evidence = global_notice["evidence"]
    assert global_notice["kind"] == "approval"
    assert evidence["agent_id"] == "lab" and evidence["chat_id"] == "chat-lab"
    assert evidence["approval_id"] == pending.request_id
    assert evidence["title"] == "edit_file"
    review = await _review(api)
    assert review["items"] == [evidence]
    assert "edit_file" in review["answer"]
    for secret in (
        "approval_requester_ids",
        "worker-private",
        "private arguments",
        "private reasoning",
        "private-lab",
        "stranger",
        foreign.request_id,
        "qa",
        "复核专家",
        "独立核对",
    ):
        assert secret not in str(selected)
        assert secret not in str(review)
    assert not (await _selected(api, "qa"))["attention"]
    assert not pending.future.done()
    await approvals.resolve_request(
        pending.request_id,
        ApprovalDecision.DENIED,
    )
    assert not (await _selected(api))["attention"]
    assert not (await api.get("attention")).json()["count"]
    assert not foreign.future.done()


async def test_short_approval_cannot_be_snoozed_past_its_deadline(
    console,
    approvals,
):
    api = console.api
    pending = await _pending(approvals, timeout=180)
    (notice,) = (await api.get("overview")).json()["attention"]
    expiry = notice["evidence"]["expires_at"]
    assert expiry == pending.created_at + 180
    endpoint = f"attention/{notice['id']}/feedback"
    rejected = await api.post(endpoint, json={"action": "snooze"})
    assert rejected.status_code == 409
    assert rejected.json()["detail"]["reason"] == "UNO_NOTICE_STALE"
    assert (await api.get("attention")).json()["count"] == 1
    dismissed = await api.post(endpoint, json={"action": "dismiss"})
    assert dismissed.status_code == 204
    assert (await api.get("attention")).json()["count"] == 0
    answer = await api.post("ask", json={"question": "现在有哪些待审批？"})
    assert answer.json()["items"] == [notice["evidence"]]
    assert "待审批" in answer.json()["answer"]
    assert not pending.future.done()
    await approvals.resolve_request(
        pending.request_id,
        ApprovalDecision.DENIED,
    )
    assert not (await _review(api))["items"]


async def test_badge_replacement_changes_identity_at_constant_count(
    console,
    approvals,
):
    api = console.api
    first = await _pending(approvals)
    before = (await api.get("attention")).json()
    assert (await api.get("attention")).json() == before
    await approvals.resolve_request(first.request_id, ApprovalDecision.DENIED)
    second = await _pending(approvals)
    after = (await api.get("attention")).json()
    assert before["count"] == after["count"] == 1
    assert before["scope_revision"] == after["scope_revision"]
    assert before["attention_revision"] != after["attention_revision"]
    assert second.request_id not in str(after)
    assert "edit_file" not in str(after)
    full = (await api.get("overview")).json()
    assert full["attention_revision"] == after["attention_revision"]
    assert (await _selected(api))["attention_revision"] is None


async def test_http_approval_revocation_and_snooze_preserve_host_decision(
    console,
    approvals,
):
    api = console.api
    pending = await _pending(approvals, timeout=7200)
    (notice,) = (await _selected(api))["attention"]
    endpoint = f"attention/{notice['id']}/feedback"
    before = (await api.get("settings")).json()["preferences"]
    restricted = {**before, "excluded_agent_ids": ["qa"]}
    update = await api.put(
        "settings",
        json={"expected": before, "preferences": restricted},
    )
    assert update.json() == restricted
    assert not (await _selected(api))["attention"]
    assert not (await _review(api))["items"]
    assert not (await api.get("attention")).json()["count"]
    stale = await api.post(endpoint, json={"action": "dismiss"})
    assert stale.status_code == 409
    restored = await api.put(
        "settings",
        json={"expected": restricted, "preferences": before},
    )
    assert restored.json() == before
    assert (await _selected(api))["attention"] == [notice]
    snoozed = await api.post(endpoint, json={"action": "snooze"})
    assert snoozed.status_code == 204
    assert not (await _selected(api))["attention"]
    assert not (await api.get("overview")).json()["attention"]
    assert not (await api.get("attention")).json()["count"]
    assert not pending.future.done()
    assert await approvals.get_request(pending.request_id) is pending
    assert (await _review(api))["items"] == [notice["evidence"]]
