# -*- coding: utf-8 -*-
"""Bounded expert execution uses the intended profile and checked sources."""

import asyncio
import json
from types import SimpleNamespace

import pytest

from plugins.bundle.uno.bridge import review
from plugins.bundle.uno.core import synthesis
from plugins.bundle.uno.core.models import Evidence, ScopeChanged
from plugins.bundle.uno.core.sources_catalog import Profile
from qwenpaw.agents import model_factory
from qwenpaw.config.config import ModelSlotConfig
from qwenpaw.providers.provider_manager import ProviderManager


MODEL = {"provider_id": "review-test", "model": "expert-model"}
EXCERPT = "Sample BX-14 has 18% porosity, temperature unknown."


@pytest.fixture(name="profile")
def expert_profile(tmp_path):
    data = {
        "id": "rocks",
        "name": "Geology",
        "description": "Correlates core sample IDs and depths.",
        "active_model": MODEL,
        "system_prompt_files": ["private-rules.md"],
        "mcp": {"clients": {"private": "private-tool-credentials"}},
        "fallback_models": [{"provider_id": "elsewhere", "model": "other"}],
        "running": {"llm_retry_enabled": True, "llm_max_qpm": 5},
    }
    (tmp_path / "agent.json").write_text(json.dumps(data), encoding="utf-8")
    return Profile("rocks", "Geology", tmp_path, ())


def source(**overrides):
    values = {
        "kind": "message",
        "agent_id": "rocks",
        "agent_name": "Geology",
        "role": "assistant",
        "title": "Core testing",
        "excerpt": EXCERPT,
        "message_id": "not-an-exportable-message-id",
    }
    return Evidence(**{**values, **overrides})


async def authorized():
    pass


async def run(profile, items=None, check=authorized):
    return await review.run_expert_review(
        profile,
        topic="BX-14",
        assignment="Verify sample identifiers and depths.",
        evidence=[source()] if items is None else items,
        language="en",
        before_send=check,
    )


async def test_review_runs_named_model_on_own_data_with_verifiable_citation(
    profile,
    monkeypatch,
):
    calls = []
    items = [
        source(agent_id="other", excerpt="private-other"),
        source(role="user", excerpt="private-question"),
        source(),
    ]

    async def create(*, agent_id, agent_config):
        assert agent_id == agent_config.id == "rocks"
        assert agent_config.active_model.model_dump() == MODEL
        assert not agent_config.running.llm_retry_enabled
        assert not agent_config.fallback_models
        assert agent_config.running.llm_max_qpm == 5

        async def model(messages):
            system, user = messages
            assert system.role == "system" and user.role == "user"
            body = user.content[0].text
            for private in (
                "private-other",
                "not-an-exportable-message-id",
                "private-question",
                "private-rules.md",
                "private-tool-credentials",
            ):
                assert private not in body
            payload = json.loads(body)
            assert payload["expert"]["role"] == (
                "Correlates core sample IDs and depths."
            )
            assert payload["assignment"] == (
                "Verify sample identifiers and depths."
            )
            assert len(payload["evidence"]) == 1
            assert payload["evidence"][0]["source"] == 1
            calls.append(agent_id)
            return '{"findings":[{"source":1,"quote":"18% porosity"}]}'

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    assert await run(profile, items) == [(3, EXCERPT)]
    assert calls == ["rocks"]


async def test_review_revalidates_before_egress_and_before_return(
    profile,
    monkeypatch,
):
    made = []

    async def create(*, agent_id, agent_config):
        assert agent_id == agent_config.id == profile.agent_id
        (profile.path / "agent.json").write_text(
            '{"id":"replacement","name":"other"}',
            encoding="utf-8",
        )

        async def model(_messages):
            made.append(True)
            return '{"findings":[]}'

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    with pytest.raises(review.ReviewError, match="REVIEW_SCOPE_CHANGED"):
        await run(profile)
    assert not made


async def test_review_drops_answer_after_scope_revocation(
    profile,
    monkeypatch,
):
    checks = []

    async def check():
        checks.append(1)
        if len(checks) == 3:
            raise ScopeChanged()

    async def create(**_kwargs):
        async def model(_messages):
            return '{"findings":[{"source":1,"quote":"18% porosity"}]}'

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    with pytest.raises(ScopeChanged):
        await run(profile, check=check)


@pytest.mark.parametrize(
    "raw",
    [
        '{"findings":[{"source":1,"quote":"21% porosity"}]}',
        '{"findings":[{"source":2,"quote":"18% porosity"}]}',
        '{"findings":[{"source":1,"quote":"porosity","claim":"fake"}]}',
        '{"findings":[{"source":true,"quote":"18% porosity"}]}',
        SimpleNamespace(content=[{"type": "tool_use", "name": "run"}]),
    ],
)
async def test_review_rejects_invented_claims_and_tool_calls(
    profile,
    monkeypatch,
    raw,
):
    async def create(**_kwargs):
        async def model(_messages):
            return raw

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    with pytest.raises(review.ReviewError, match="REVIEW_INVALID_RESPONSE"):
        await run(profile)


async def test_review_pins_inherited_slot_and_distinguishes_missing_evidence(
    profile,
    monkeypatch,
):
    path = profile.path / "agent.json"
    settings = json.loads(path.read_text(encoding="utf-8"))
    settings["active_model"] = None
    path.write_text(json.dumps(settings), encoding="utf-8")
    registry = SimpleNamespace(active_model=ModelSlotConfig(**MODEL))
    monkeypatch.setattr(ProviderManager, "get_instance", lambda: registry)

    async def create(*, agent_id, agent_config):
        assert agent_id == "rocks"
        assert agent_config.active_model == registry.active_model

        async def model(_messages):
            return '{"findings":[]}'

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    assert await run(profile) == []
    registry.active_model = None
    with pytest.raises(review.ReviewError, match="REVIEW_MODEL_UNAVAILABLE"):
        await run(profile)
    assert await run(profile, items=[source(agent_id="other")]) == []


async def test_review_timeout_closes_expert_call(profile, monkeypatch):
    closed = asyncio.Event()

    async def create(**_kwargs):
        async def model(_messages):
            try:
                await asyncio.Event().wait()
            finally:
                closed.set()

        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    monkeypatch.setattr(synthesis, "MODEL_TIMEOUT_SECONDS", 0.2)
    with pytest.raises(review.ReviewError, match="REVIEW_MODEL_TIMEOUT"):
        await run(profile)
    assert closed.is_set()
