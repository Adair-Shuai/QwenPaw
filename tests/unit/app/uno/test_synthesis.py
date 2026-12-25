# -*- coding: utf-8 -*-
"""Only one explicitly requested, bounded model pass over cited material."""

import asyncio
import json
from types import SimpleNamespace

import pytest

from qwenpaw.agents import model_factory
from qwenpaw.agents.model_factory import _load_agent_model_settings
from plugins.bundle.uno.core import synthesis
from plugins.bundle.uno.core.models import Ask, Evidence

TEXT = "A 12% increase was reported."
QUOTE = "12% increase"
POINT = {"text": TEXT, "source": 1, "quote": QUOTE}
VALID = json.dumps({"points": [POINT]})


def source(**kw):
    fields = {
        "kind": "message",
        "agent_id": "internal-id",
        "agent_name": "Team A",
        "title": "Review",
        "excerpt": "The lab reported a 12% increase by volume.",
        "role": "assistant",
        "chat_id": "chat-not-for-export",
        "message_id": "msg-not-for-export",
        "task_id": "task-not-for-export",
        "path": "memory/never-share.md",
    }
    return Evidence(**{**fields, **kw})


def ask(**kw):
    return Ask(**{"question": "What changed?", "use_model": True, **kw})


@pytest.mark.parametrize(
    "change",
    [
        {"source": 0},
        {"source": 2},
        {"source": False},
        {"source": "1"},
        {"quote": "12%"},
        {"quote": "15% increase"},
        {"quote": "  "},
        {"text": "[2] Transferred"},
        {"text": "www.untrusted.net"},
        {"text": "A 50% loss was reported."},
        {"text": "A −12% change was reported."},
        {"text": "A 12.50% change was reported."},
        {"text": "<a href='go'>go</a>"},
        {"text": "hello\u202emodel"},
        {"text": "   "},
        {"extra": "attribute"},
    ],
)
def test_unsupported_points_discard_the_entire_model_answer(change):
    data = json.dumps({"points": [POINT, {**POINT, **change}]})
    with pytest.raises(synthesis.ModelIssue, match="MODEL_INVALID_RESPONSE"):
        synthesis.verify_findings(data, synthesis.fragments([source()]))


def test_real_quotes_resolve_to_local_indices_without_duplicates():
    evidence = synthesis.fragments([source(), source(title="复核")])
    data = json.dumps(
        {
            "points": [
                POINT,
                POINT,
                {"text": "待复核", "quote": "复核", "source": 2},
            ],
        },
    )
    result = synthesis.verify_findings(f"```json\n{data}\n```", evidence)
    assert result == f"[1] {TEXT}\n[2] 待复核"


@pytest.mark.parametrize(
    ("quote", "claim", "overrides"),
    [
        ("已提交 6 组复测数据", "测试进展顺利，已完成所有复测任务。", {}),
        ("复核已完成", "所有工作已完成。", {}),
        ("已完成测试", "已完成测试。", {"role": "user"}),
        ("Not completed", "The test was completed.", {}),
        ("Awaiting data", "I have sent the request.", {}),
        ("等待批准", "Uno 已批准。", {}),
        ("已完成测试", "已完成测试。", {"kind": "task", "state": "failed"}),
        (
            "测试数据",
            "测试数据达到了 21%。",
            {"excerpt": "测试数据是 18%。上一版为 21%。"},
        ),
    ],
)
def test_model_cannot_turn_a_partial_step_or_request_into_completion(
    quote,
    claim,
    overrides,
):
    item = source(**{"excerpt": quote, **overrides})
    raw = json.dumps(
        {"points": [{"source": 1, "quote": quote, "text": claim}]},
    )
    with pytest.raises(synthesis.ModelIssue, match="MODEL_INVALID_RESPONSE"):
        synthesis.verify_findings(raw, synthesis.fragments([item]))


@pytest.mark.parametrize(
    ("text", "fields"),
    [
        ("复核已完成。", {"excerpt": "复核已完成"}),
        ("Review completed.", {"excerpt": "Review completed."}),
        (
            "复核已完成。",
            {"kind": "task", "excerpt": "复核", "state": "completed"},
        ),
    ],
)
def test_verified_completion_is_usable_with_the_original_citation(
    text,
    fields,
):
    data = json.dumps(
        {"points": [{"text": text, "quote": fields["excerpt"], "source": 1}]},
    )
    result = synthesis.verify_findings(
        data,
        synthesis.fragments([source(**fields)]),
    )
    assert result == f"[1] {text}"


def test_direct_array_is_held_to_the_same_per_claim_evidence_standard():
    evidence = synthesis.fragments([source()])
    assert (
        synthesis.verify_findings(json.dumps([POINT]), evidence)
        == f"[1] {TEXT}"
    )
    unsupported = [
        json.dumps([POINT, {**POINT, "quote": "irrelevant"}]),
        json.dumps([POINT, {**POINT, "source": 9}]),
        json.dumps([{"text": "irrelevant"}]),
        json.dumps([POINT]) + ",{}",
        "[]",
        json.dumps({"points": [POINT, {**POINT, "text": "周五提交报告。"}]}),
        json.dumps([{**POINT, "text": "The draft is ready."}]),
    ]
    for raw in unsupported:
        with pytest.raises(
            synthesis.ModelIssue,
            match="MODEL_INVALID_RESPONSE",
        ):
            synthesis.verify_findings(raw, evidence)


def test_real_quotes_do_not_justify_wrong_units_or_template_statements():
    measurements = "青山项目，压力为 20 MPa。"
    evidence = synthesis.fragments([source(excerpt=measurements)])
    for text in ["报告约定在周五提交。", "压力为 20 kPa。", "已全部完成。"]:
        raw = json.dumps([{"source": 1, "quote": measurements, "text": text}])
        with pytest.raises(
            synthesis.ModelIssue,
            match="MODEL_INVALID_RESPONSE",
        ):
            synthesis.verify_findings(raw, evidence)


@pytest.mark.parametrize(
    ("quote", "claim"),
    [
        ("红枫港工程预算为 18 万元。", "红枫港工程预算为 18 亿元。"),
        ("红枫港工程预算为 18 万元。", "红枫港工程预算为 18 元。"),
        ("港口工程预算为 18 万元。", "港口工程预算为十八亿元。"),
        ("港口工程预算为壹拾捌万元。", "港口工程预算为壹拾捌亿元。"),
        ("同比增长百分之十八。", "同比增长千分之十八。"),
        ("水分为 .12%。", "水分为 12%。"),
        ("合同总额为 18 万美元。", "合同总额为 18 万元。"),
        ("预算为 18 万元，保证金 6 亿元。", "预算为 18 亿元，保证金 6 万元。"),
        ("采购为 18 万欧元，运费 6 万美元。", "采购为 18 万美元，运费 6 万欧元。"),
        ("Budget USD 8 million, fee EUR 3 million.", "Budget EUR 8 million."),
        ("Budget $8 million and fee $3 billion.", "Budget $8 billion."),
        ("Budget £2.5m and fee €5m.", "Budget €2.5m."),
        ("Revenue was 9 million yuan.", "Revenue was 9 million dollars."),
        ("成本为 12,500 元。", "成本为 12500 万元。"),
        ("增长率为 18%，损失为 6‰。", "增长率为 18‰，损失为 6%。"),
        ("Growth was 18 percent.", "Growth was 18 percentage points."),
        ("同比增长 3 个百分点。", "同比增长 3%。"),
        ("温度为 -3 °C，电压为 3 V。", "温度为 3 °C。"),
        ("压力 18 MPa，压差 6 kPa。", "压力 18 kPa，压差 6 MPa。"),
    ],
)
def test_numeric_claims_bind_currency_scale_and_unit_to_each_value(
    quote,
    claim,
):
    evidence = synthesis.fragments([source(excerpt=quote)])
    raw = json.dumps([{"source": 1, "quote": quote, "text": claim}])
    with pytest.raises(synthesis.ModelIssue, match="MODEL_INVALID_RESPONSE"):
        synthesis.verify_findings(raw, evidence)


@pytest.mark.parametrize(
    ("quote", "claim"),
    [
        ("红枫港工程预算为 18 万元。", "工程预算 18万元。"),
        ("港口工程预算为壹拾捌万元。", "预算壹拾捌万元。"),
        ("同比增长百分之十八。", "同比增长百分之十八。"),
        ("水分为 .12%。", "水分为 0.12%。"),
        ("预算人民币１８万元，运费 3 万美元。", "预算 18 万元。"),
        ("项目成本 12,500 元。", "项目成本 12500 元。"),
        ("Budget USD 8 million, fee EUR 3 million.", "Budget 8 million USD."),
        ("Revenue was 9 million yuan.", "Revenue was CNY 9 million."),
        ("Budget US$8 million.", "Budget USD 8 million."),
        ("Growth was 18 percent.", "Growth was 18%."),
        ("同比增长百分之十八，环比为 6％。", "环比为 6%。"),
        ("同比增长百分之18。", "同比增长 18%。"),
        ("电压 3 volts，温度为 −2 摄氏度。", "温度 -2 °C，电压 3 V。"),
    ],
)
def test_equivalent_amount_formats_keep_the_original_reference(quote, claim):
    evidence = synthesis.fragments([source(excerpt=quote)])
    raw = json.dumps([{"source": 1, "quote": quote, "text": claim}])
    assert synthesis.verify_findings(raw, evidence) == f"[1] {claim}"


@pytest.mark.parametrize(
    ("excerpt", "cut"),
    [
        ("红枫港预算为 18 万元。", "红枫港预算为 18"),
        ("红枫港预算为 180 万元。", "红枫港预算为 18"),
        ("红枫港预算为 18 万元，编号 18。", "红枫港预算为 18"),
        ("The fee was EUR 15 million.", "15 million"),
        ("增长率为 12%。", "增长率为 12"),
    ],
)
def test_short_quote_cannot_hide_the_actual_amount_or_unit(excerpt, cut):
    evidence = synthesis.fragments([source(excerpt=excerpt)])
    raw = json.dumps([{"source": 1, "quote": cut, "text": cut}])
    with pytest.raises(synthesis.ModelIssue, match="MODEL_INVALID_RESPONSE"):
        synthesis.verify_findings(raw, evidence)


async def test_mounted_budget_claim_with_changed_scale_falls_back_locally(
    console,
    monkeypatch,
):
    quote = "红枫港工程预算为 18 万元。"
    incorrect = "红枫港工程预算为 18 亿元。"
    root = console.workspaces["lab"].workspace_dir
    (root / "MEMORY.md").write_text(quote, encoding="utf-8")
    sent = []

    async def generate(messages, *, before_send):
        await before_send()
        payload = json.loads(messages[-1].content[0].text)
        sent.extend(item["excerpt"] for item in payload["evidence"])
        return json.dumps([{"source": 1, "quote": quote, "text": incorrect}])

    monkeypatch.setattr(synthesis, "_call", generate)
    response = await console.api.post(
        "ask",
        json={
            "question": "红枫港工程预算",
            "agent_ids": ["lab"],
            "use_model": True,
        },
    )
    assert response.status_code == 200 and sent == [quote]
    data = response.json()
    assert data["mode"] == "local"
    assert data["model_issue"] == "MODEL_INVALID_RESPONSE"
    assert quote in data["answer"] and incorrect not in data["answer"]
    assert "[1]" in data["answer"] and data["items"][0]["excerpt"] == quote


@pytest.mark.parametrize(
    ("quote", "claim", "attrs"),
    [
        ("港湾样箱尚未签收", "港湾样箱已经签收。", {}),
        ("样品仍在复检，暂不可提货。", "样品未通过放行检查。", {}),
        ("签收", "港湾样箱已签收。", {"excerpt": "尚未签收"}),
        ("West bay is not approved", "West bay is approved.", {}),
        ("Delta uses 3.65 V", "Delta uses 3.65 mV.", {}),
        (
            "Jasper deadline",
            "Jasper has 30 days.",
            {"agent_name": "Expert 30"},
        ),
        ("未确认费用", "已确认费用。", {}),
        ("待办材料", "待办材料复核完毕。", {"role": "user"}),
        (
            "publish_report",
            "publish_report was approved.",
            {"kind": "approval", "state": "pending"},
        ),
        (
            "榆桥报表导出",
            "榆桥报表导出正在运行。",
            {"kind": "task", "state": "timed_out"},
        ),
    ],
)
def test_wrong_polarity_state_and_borrowed_units_cannot_use_a_real_quote(
    quote,
    claim,
    attrs,
):
    item = source(**{"excerpt": quote, "title": quote, **attrs})
    data = json.dumps([{"source": 1, "quote": quote, "text": claim}])
    with pytest.raises(synthesis.ModelIssue, match="MODEL_INVALID_RESPONSE"):
        synthesis.verify_findings(data, synthesis.fragments([item]))


async def test_model_uses_relevant_replies_and_maps_back_to_original_sources(
    monkeypatch,
):
    messages_sent = []
    items = [
        source(excerpt="请放行 L7 样品", role="user"),
        source(excerpt="L70 样品已放行。"),
        source(excerpt="L7 样品仍在复检。"),
    ]

    async def generate(messages, **_kwargs):
        messages_sent.append(json.loads(messages[1].content[0].text))
        return json.dumps(
            [{"source": 1, "quote": "L7 样品仍在复检。", "text": "L7 仍在复检。"}],
        )

    monkeypatch.setattr(synthesis, "_call", generate)
    output = await synthesis.synthesize(
        ask(question="鹿鸣仓的 L7 样品能提货吗？"),
        items,
        partial=False,
    )
    assert output == "[3] L7 仍在复检。"
    (payload,) = messages_sent
    (sent,) = payload["evidence"]
    assert sent["excerpt"] == items[-1].excerpt and sent["source"] == 1
    assert payload["partial"] is True
    assert "L70" not in str(payload) and "请放行" not in str(payload)


async def test_offline_generator_rechecks_and_never_uses_the_host(monkeypatch):
    events = []

    async def other_provider(*_args, **_kwargs):
        pytest.fail("Unexpected use of the global model")

    async def recheck():
        events.append("authorized")

    async def generate(system, payload):
        events.append("generate")
        assert "Uno" in system and "chat-not-for-export" not in payload
        data = json.loads(payload)
        assert data["partial"] and len(data["evidence"]) == 1
        assert "Do not repeat this" not in payload
        return VALID

    monkeypatch.setattr(synthesis, "_call", other_provider)
    items = [source(role="user", excerpt="Do not repeat this"), source()]
    result = await synthesis.synthesize(
        ask(),
        items,
        partial=False,
        before_send=recheck,
        local_generator=generate,
    )
    assert result == "[2] " + TEXT
    assert events == ["authorized", "generate"]

    async def unavailable(*_args):
        raise OSError("Ignored provider diagnostic")

    with pytest.raises(synthesis.ModelIssue) as exc:
        await synthesis.synthesize(
            ask(),
            items,
            partial=False,
            local_generator=unavailable,
        )
    assert exc.value.code == "MODEL_UNAVAILABLE"

    async def revoked():
        raise synthesis.ScopeChanged()

    with pytest.raises(synthesis.ScopeChanged):
        await synthesis.synthesize(
            ask(),
            items,
            partial=False,
            before_send=revoked,
            local_generator=generate,
        )
    with pytest.raises(synthesis.ModelIssue):
        await synthesis.synthesize(
            ask(use_model=False),
            items,
            partial=False,
            local_generator=generate,
        )
    assert events == ["authorized", "generate"]
    response = await synthesis.synthesize(
        ask(),
        [items[0]],
        partial=False,
        local_generator=generate,
    )
    assert response is None and events == ["authorized", "generate"]


async def test_requests_task_receipts_and_approvals_stay_local(monkeypatch):
    def unexpected(*_, **_kw):
        pytest.fail("Host states should not need a model call")

    monkeypatch.setattr(synthesis, "_call", unexpected)
    items = [
        source(excerpt="请批准此操作。", role="user"),
        source(kind="approval", role=None, state="pending"),
        source(kind="task", role=None, state="timed_out"),
    ]
    result = await synthesis.synthesize(ask(), items, partial=False)
    assert result is None


def test_model_fragments_omit_local_paths_and_keep_real_event_dates():
    records = [
        source(
            title=r"D:\样例\研究\甲方报价.xlsx",
            excerpt="已归档 /mnt/local/secrets.txt",
            updated_at=1_766_500_000,
        ),
        source(
            title="file:///home/alpha/private.pdf",
            excerpt=r"见 \\server\share\new.xlsx",
        ),
    ]
    first, second = synthesis.fragments(records)
    assert first["time"].startswith("2025-") and second["time"] is None
    output = str([first, second])
    for name in ("报价", "样例", "mnt", "alpha", "server", "new.xlsx"):
        assert name not in output


async def test_text_only_gateway_gets_strings_after_host_formatting(
    monkeypatch,
):
    from agentscope.formatter import OpenAIChatFormatter

    class Gateway:
        formatter = OpenAIChatFormatter()

        async def __call__(self, messages):
            system, user = await self.formatter.format(messages)
            assert system["role"] == "system"
            assert isinstance(system["content"], str)
            assert json.loads(user["content"])["question"] == "What changed?"
            return VALID

    async def create(**_):
        gateway = Gateway()
        return gateway, gateway.formatter

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    result = await synthesis.synthesize(ask(), [source()], partial=False)
    assert result == f"[1] {TEXT}"


async def test_model_sees_only_bounded_redacted_fragments_without_local_ids(
    monkeypatch,
):
    calls = []

    async def generate(messages, **_):
        calls.append(messages)
        return VALID

    monkeypatch.setattr(synthesis, "_call", generate)
    sources = [
        source(title="密钥：temporary-bad", agent_name="a@example.com"),
        source(excerpt="Bearer not-a-token", title="api_key=an-example"),
        *[source(excerpt=str(i)) for i in range(6)],
        source(excerpt="ninth"),
    ]
    request = ask(
        question="what changed? password=test-value",
        previous_questions=["remember 密码是私有信息", "user@example.com"],
    )
    answer = await synthesis.synthesize(request, sources, partial=False)
    assert answer == f"[1] {TEXT}" and len(calls) == 1
    system, user = calls[0]
    assert system.role == "system" and user.role == "user"
    payload = user.content[0].text
    data = json.loads(payload)
    assert data["partial"] is True
    assert [x["source"] for x in data["evidence"]] == list(range(1, 9))
    assert data["evidence"][0]["role"] == "assistant"
    for private in (
        "not-for-export",
        "internal-id",
        "ninth",
        "temporary-bad",
        "私有信息",
        "an-example",
        "not-a-token",
        "test-value",
        "@example.com",
        "never-share.md",
    ):
        assert private not in payload


async def test_cumulative_stream_closes_without_expert_fallbacks(
    monkeypatch,
):
    seen = []
    closed = []

    async def stream():
        try:
            for length in (12, len(VALID)):
                yield SimpleNamespace(
                    content=[
                        {"type": "thinking", "thinking": "internal"},
                        {"type": "text", "text": VALID[:length]},
                    ],
                )
        finally:
            closed.append(True)

    async def model(messages):
        assert len(messages) == 2
        return stream()

    async def create(**kw):
        seen.append(kw)
        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    result = await synthesis.synthesize(ask(), [source()], partial=False)
    assert result == f"[1] {TEXT}"
    assert len(seen) == 1 and seen[0]["agent_id"] == ""
    settings = _load_agent_model_settings(
        "",
        seen[0]["agent_config"],
    )
    assert settings.model_slot is None and not settings.fallback_slots
    assert settings.retry_config.enabled is False
    assert closed == [True]


async def test_empty_evidence_and_local_consent_never_call_a_provider(
    monkeypatch,
):
    async def unexpected(_, **_kwargs):
        pytest.fail("unexpected provider request")

    monkeypatch.setattr(synthesis, "_call", unexpected)
    for request, items in ((ask(use_model=False), [source()]), (ask(), [])):
        with pytest.raises(synthesis.ModelIssue):
            await synthesis.synthesize(request, items, partial=False)


@pytest.mark.parametrize(
    ("scenario", "code"),
    [
        ("tool_use", "MODEL_INVALID_RESPONSE"),
        ("oversized", "MODEL_INVALID_RESPONSE"),
        ("reasoning", "MODEL_INVALID_RESPONSE"),
        ("exception", "MODEL_UNAVAILABLE"),
        ("timeout", "MODEL_TIMEOUT"),
    ],
)
async def test_stream_failure_closes_once_and_never_discloses_provider_errors(
    scenario,
    code,
    monkeypatch,
):
    closed = []
    started = []

    async def generate():
        try:
            started.append(True)
            if scenario == "timeout":
                await asyncio.Event().wait()
            if scenario == "exception":
                raise ValueError("private URL")
            if scenario == "reasoning":
                yield SimpleNamespace(
                    content=[{"type": "thinking", "text": VALID}],
                )
            elif scenario == "oversized":
                yield "x" * 8193
            else:
                yield SimpleNamespace(
                    content=[
                        {"type": "text", "text": VALID},
                        {"type": "tool_use", "name": "dummy"},
                    ],
                )
        finally:
            closed.append(True)

    async def model(_):
        return generate()

    async def create(**_):
        return model, None

    monkeypatch.setattr(
        model_factory,
        "create_model_and_formatter_async",
        create,
    )
    monkeypatch.setattr(synthesis, "MODEL_TIMEOUT_SECONDS", 0.25)
    with pytest.raises(synthesis.ModelIssue) as caught:
        await synthesis.synthesize(ask(), [source()], partial=False)
    assert started == closed == [True]
    assert caught.value.code == str(caught.value) == code
