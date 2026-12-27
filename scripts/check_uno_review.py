# -*- coding: utf-8 -*-
"""Exercise a real Uno expert review in the isolated production Console."""

import argparse
import asyncio
from contextlib import contextmanager
import ipaddress
import json
import logging
import os
from pathlib import Path
import tempfile
import time
from urllib.parse import urlsplit

from playwright.async_api import expect

from check_uno_plugin import _fresh_page
from uno_fixture import PROJECT, host


@contextmanager
def local_test_model(stage, endpoint, model_id, key):
    """Configure only the disposable host, using a supplied loopback model."""
    from qwenpaw.config.config import ModelSlotConfig
    from qwenpaw.constant import SECRET_DIR, WORKING_DIR
    from qwenpaw.providers.openai_provider import OpenAIProvider
    from qwenpaw.providers.provider import ModelInfo
    from qwenpaw.providers.provider_manager import ProviderManager

    assert (stage / "work").resolve() == WORKING_DIR.resolve()
    assert (stage / "secret").resolve() == SECRET_DIR.resolve()
    parsed = urlsplit(endpoint)
    if (
        parsed.scheme != "http"
        or not parsed.hostname
        or not ipaddress.ip_address(parsed.hostname).is_loopback
        or any(
            (parsed.username, parsed.password, parsed.query, parsed.fragment),
        )
    ):
        raise ValueError(
            "Use an OpenAI-compatible model on the loopback interface.",
        )
    manager = ProviderManager.get_instance()
    previous = manager.active_model
    provider = OpenAIProvider(
        id="uno-review-test",
        name="Uno review test",
        base_url=endpoint,
        api_key=key or "local",
        is_custom=True,
        chat_model="OpenAIChatModel",
        models=[ModelInfo(id=model_id, name=model_id, max_input_length=8192)],
        generate_kwargs={"temperature": 0.0, "max_tokens": 450},
    )
    assert provider.id not in manager.custom_providers
    manager.custom_providers[provider.id] = provider
    try:
        manager.active_model = ModelSlotConfig(
            provider_id=provider.id,
            model=model_id,
        )
        yield
    finally:
        manager.active_model = previous
        manager.custom_providers.pop(provider.id, None)


def _check_deliveries(result):
    assert result["status"] == "completed", [
        (m["agent_id"], m["status"], m.get("code")) for m in result["members"]
    ]
    for member in result["members"]:
        assert member["status"] == "completed" and member["attempt"] == 1
        assert member["finding"] and member["items"]
        assert all(
            i["agent_id"] == member["agent_id"] for i in member["items"]
        )
    assert "unrelated-owner" not in json.dumps(result, ensure_ascii=False)


async def _review(api, address, headers, args):
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        await page.goto(address + "/uno", wait_until="commit")
        await page.get_by_role("button", name="专家复核", exact=True).click()
        await page.get_by_role("textbox", name="复核项目").fill("青山项目")
        await page.get_by_role("textbox", name="复核问题").fill(
            "核对岩心孔隙度与测量条件，指出仍缺少的资料。",
        )
        path = "/api/uno/reviews"
        async with page.expect_response(
            lambda r: r.url == address + path and r.request.method == "POST",
        ) as planned:
            await page.get_by_role("button", name="生成分工", exact=True).click()
        reply = await planned.value
        assert reply.ok
        plan = await reply.json()
        assert plan["status"] == "planned"
        assert {m["agent_id"] for m in plan["members"]} == {
            "default",
            "reviewer",
        }
        assert all(m["attempt"] == 0 for m in plan["members"])
        assert len({m["assignment"] for m in plan["members"]}) == 2
        await capture("review-plan")
        detail_url = path + "/" + plan["id"]
        started = time.perf_counter()
        async with page.expect_response(
            address + detail_url + "/confirm",
        ) as sent:
            await page.get_by_role(
                "button",
                name="确认并启动复核",
                exact=True,
            ).click()
        assert (await sent.value).ok
        await page.close()
        # No page remains open. Only inspect the receipt; never resend work.
        async with asyncio.timeout(150):
            while True:
                await asyncio.sleep(2)
                status = await api.get(detail_url)
                status.raise_for_status()
                result = status.json()
                if result["status"] not in {"planned", "running"}:
                    break
        elapsed = round(time.perf_counter() - started, 2)
        assert not errors, errors
    _check_deliveries(result)
    await _verify_reopened(address, headers, args, result)
    return {
        "review_id": plan["id"],
        "closed_page_during_review": True,
        "reopened_from_history": True,
        "elapsed_seconds": elapsed,
        "members": [
            {k: m[k] for k in ("agent_id", "status", "attempt", "finding")}
            for m in result["members"]
        ],
        "summary": result["summary"],
    }


async def _verify_reopened(address, headers, args, result):
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        await page.goto(address + "/uno", wait_until="commit")
        await page.get_by_role("button", name="专家复核", exact=True).click()
        desk = page.get_by_role("region", name="跨专家复核", exact=True)
        await desk.get_by_role("button", name="青山项目").click()
        for member in result["members"]:
            section = page.get_by_role(
                "region",
                name=member["agent_name"],
                exact=True,
            )
            await expect(
                section.get_by_role("heading", name=member["agent_name"]),
            ).to_be_visible()
            await expect(
                section.get_by_text("已完成", exact=True),
            ).to_be_visible()
        assert all(value in result["summary"] for value in ("18%", "21%"))
        await capture("review-delivery")
        member = next(
            m for m in result["members"] if m["agent_id"] == "default"
        )
        section = page.get_by_role(
            "region",
            name=member["agent_name"],
            exact=True,
        )
        index = next(
            k
            for k, item in enumerate(member["items"], 1)
            if "18%" in item["excerpt"]
        )
        await section.get_by_role(
            "button",
            name=f"查看来源 {index}",
            exact=True,
        ).first.click()
        await section.get_by_role("link", name="打开原会话 · 青山项目 · 岩心复测").click()
        await page.wait_for_url("**/chat/demo-default*")
        excerpt = page.get_by_text("青山项目已提交 6 组复测数据，孔隙度为 18%。", exact=True)
        await expect(excerpt.filter(visible=True).first).to_be_visible(
            timeout=30000,
        )
        assert not errors, errors


async def run(stage, args, key):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, address, headers):
        with local_test_model(stage, args.model_url, args.model_id, key):
            return await _review(api, address, headers, args)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument(
        "--model-url",
        required=True,
        help="Loopback model base URL",
    )
    parser.add_argument("--model-id", required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--channel", default="chrome")
    parser.set_defaults(engine="chromium", preview=False)
    args = parser.parse_args()
    args.archive = args.archive.resolve(strict=True)
    args.dist = args.dist.resolve(strict=True)
    args.report = args.report.resolve()
    if args.screens:
        args.screens = args.screens.resolve()
        args.screens.mkdir(parents=True, exist_ok=True)
    key = os.environ.pop("UNO_REVIEW_TEST_KEY", "")
    previous = Path.cwd()
    with tempfile.TemporaryDirectory(
        prefix="uno-review-",
        ignore_cleanup_errors=True,
    ) as tmp:
        try:
            result = asyncio.run(run(Path(tmp), args, key))
        finally:
            logging.shutdown()
            os.chdir(previous)
    args.report.write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print("UNO_REVIEW_PASS", flush=True)


if __name__ == "__main__":
    main()
