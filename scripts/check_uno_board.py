# -*- coding: utf-8 -*-
"""Check Uno's parallel reviews and Markdown delivery in an isolated Console.

Use a real OpenAI-compatible model on loopback. The disposable host contains
only the two synthetic experts from uno_fixture. No saved provider is needed.
"""

import argparse
import asyncio
from contextlib import contextmanager
import json
import logging
import os
from pathlib import Path
import re
import tempfile
import time
from urllib.parse import parse_qs, unquote, urlsplit

from playwright.async_api import expect

from check_uno_plugin import _fresh_page
from check_uno_review import _check_deliveries, local_test_model
from uno_fixture import PROJECT, host

TOPICS = ("青山项目", "孔隙度")
GOAL = "核对岩心孔隙度与测量条件，指出仍缺少的资料。"
REVIEWS = "/api/uno/reviews"
CONFIRM = "/api/uno/review-batches/confirm"


def _button(root, label):
    return root.get_by_role("button", name=label, exact=True)


@contextmanager
def _model_requests():
    """Count the real HTTP sends in this disposable process, without bodies."""
    import httpx

    original = httpx.AsyncClient.send
    requests = []

    async def observe(client, request, *args, **kwargs):
        if request.method == "POST" and request.url.path.endswith(
            ("/chat/completions", "/responses"),
        ):
            requests.append(request.url.path)
        return await original(client, request, *args, **kwargs)

    httpx.AsyncClient.send = observe
    try:
        yield requests
    finally:
        httpx.AsyncClient.send = original


async def _reopen_plans(page, address, board, capture):
    await page.goto(address + "/uno", wait_until="commit")
    for topic in TOPICS:
        pick = board.get_by_role(
            "checkbox",
            name=f"选择复核 · {topic}",
            exact=True,
        )
        await pick.click()
        await expect(pick).to_be_checked()
    await capture("board-selected")
    await _button(board, "核对所选分工").click()
    await expect(_button(page, "确认并行复核")).to_be_enabled(timeout=30000)
    await expect(_button(page, "查看单项复核")).to_have_count(2)
    await expect(page.get_by_text(GOAL, exact=True)).to_be_visible()
    await capture("board-reopened")


async def _verify_plan_cards(page, plans):
    await expect(_button(page, "查看单项复核")).to_have_count(2)
    for plan in plans:
        assert plan["status"] == "planned"
        assert plan["goal"] == (GOAL if plan["topic"] == TOPICS[0] else "")
        column = page.locator("section").filter(
            has=page.get_by_role(
                "heading",
                name=f"事项 {TOPICS.index(plan['topic']) + 1}",
            ),
        )
        card = column.last
        await expect(
            card.get_by_text(plan["topic"], exact=True),
        ).to_be_visible()
        assert {m["agent_id"] for m in plan["members"]} == {
            "default",
            "reviewer",
        }
        for member in plan["members"]:
            assert member["attempt"] == 0 and member["status"] == "planned"
            assert (GOAL in member["assignment"]) == bool(plan["goal"])
            await expect(
                card.get_by_role(
                    "heading",
                    name=member["agent_name"],
                    exact=True,
                ),
            ).to_be_visible()
            assert any(
                plan["topic"] in item["excerpt"] for item in member["items"]
            )


async def _plan_and_confirm(page, address, writes, capture, board, calls):
    await page.get_by_role("textbox", name="向 Uno 提问").fill(
        "并行复核「青山项目」和「孔隙度」",
    )
    await _button(page, "发送").click()
    prepare = _button(page, "生成两项分工")
    await expect(prepare).to_be_enabled()
    for index, topic in enumerate(TOPICS, 1):
        box = page.get_by_role("textbox", name=f"项目名称 {index}")
        await expect(box).to_have_value(topic)
    await page.get_by_role("textbox", name="复核问题 1").fill(GOAL)
    assert not writes, writes
    replies = []

    def collect(response):
        if (
            response.request.method == "POST"
            and response.url == address + REVIEWS
        ):
            replies.append(response)

    page.on("response", collect)
    await prepare.click()
    confirm = _button(page, "确认并行复核")
    await expect(confirm).to_be_enabled(timeout=30000)
    page.remove_listener("response", collect)
    assert writes == [REVIEWS, REVIEWS], writes
    assert len(replies) == 2 and all(reply.ok for reply in replies)
    plans = [await reply.json() for reply in replies]
    assert {p["topic"] for p in plans} == set(TOPICS)
    ids = {plan["id"] for plan in plans}
    assert len(ids) == 2
    await _verify_plan_cards(page, plans)
    await capture("board-plan")
    if calls is not None:
        await _reopen_plans(page, address, board, capture)
        assert writes == [REVIEWS, REVIEWS], writes
        assert not calls, "Planning or reopening triggered inference."
    async with page.expect_response(address + CONFIRM) as sent:
        await confirm.click()
    response = await sent.value
    assert response.ok, response.status
    body = response.request.post_data_json
    assert set(body) == {"ids"} and len(body["ids"]) == 2
    assert set(body["ids"]) == ids
    batch = await response.json()
    assert batch["scope_revision"]
    assert [r["id"] for r in batch["reviews"]] == body["ids"]
    for review in batch["reviews"]:
        assert review["scope_revision"] == batch["scope_revision"]
        assert review["status"] == "running"
        assert len(review["members"]) == 2
        assert all(
            m["status"] == "running" and m["attempt"] == 1
            for m in review["members"]
        )
    return {p["topic"]: p["id"] for p in plans}


async def _deliveries(api, ids):
    # Inspect read-only receipts outside the page. The UI must reflect
    # completion by itself, without any reload or manual refresh.
    async with asyncio.timeout(150):
        while True:
            reply = await api.get(REVIEWS + "?all=true")
            reply.raise_for_status()
            rows = reply.json()["reviews"]
            assert {r["topic"]: r["id"] for r in rows} == ids
            if all(r["status"] not in {"running", "planned"} for r in rows):
                break
            await asyncio.sleep(2)
    deliveries = {}
    for row in rows:
        detail = await api.get(REVIEWS + "/" + row["id"])
        detail.raise_for_status()
        result = detail.json()
        _check_deliveries(result)
        assert row["completed"] == row["total"] == 2 and not row["failed"]
        assert result["topic"] == row["topic"]
        deliveries[row["topic"]] = result
    return deliveries


def _open(board, topic):
    return _button(board, f"打开复核 · {topic} · 已完成")


async def _download(page, address, review, capture):
    desk = page.get_by_role("region", name="跨专家复核", exact=True)
    await expect(
        desk.get_by_role("heading", name=review["topic"], exact=True),
    ).to_be_visible()
    checklist = desk.get_by_role("region", name="交付清单")
    await expect(checklist.get_by_role("listitem")).to_have_count(2)
    await capture("board-delivery")
    url = address + REVIEWS + "/" + review["id"]
    async with page.expect_download() as pending:
        async with page.expect_response(url) as checked:
            await _button(checklist, "下载复核报告").click()
    assert (await checked.value).ok
    download = await pending.value
    assert download.suggested_filename.endswith(".md")
    path = await download.path()
    report = path.read_text(encoding="utf-8")
    assert review["id"] in report and review["summary"] in report
    assert "unrelated-owner" not in report
    assert "18%" in report and "21%" in report
    for member in review["members"]:
        assert member["agent_name"] in report
        for item in member["items"]:
            assert item["excerpt"] in report
            if item["kind"] == "message":
                assert item["message_id"] in report
                assert item["chat_id"] in report
            else:
                assert item["path"] in report
                assert f"行 {item['line']}" in report
    await _button(checklist, "继续复核").click()
    await expect(desk.get_by_role("textbox", name="复核项目")).to_have_value(
        review["topic"],
    )
    await expect(desk.get_by_role("textbox", name="复核问题")).to_have_value(
        review["goal"],
    )
    await _button(page, "返回 Uno 对话").click()
    return {
        "filename": download.suggested_filename,
        "verified_quotes": sum(len(m["items"]) for m in review["members"]),
    }


async def _narrow(page, address, board, capture):
    await page.set_viewport_size({"width": 390, "height": 844})
    await page.goto(address + "/uno", wait_until="commit")
    await _button(page, "事项工作台").click()
    for topic in TOPICS:
        await expect(_open(board, topic)).to_be_visible(timeout=30000)
    await capture("board-mobile")
    widths = []
    for element in [page.locator("[data-uno]"), board]:
        box = await element.evaluate(
            """el => {
              const {left, right} = el.getBoundingClientRect();
              return {left, right, client: el.clientWidth,
                      scroll: el.scrollWidth, viewport: innerWidth};
            }""",
        )
        assert -1 <= box["left"] < box["right"] <= box["viewport"] + 1, box
        assert box["scroll"] <= box["client"] + 1, box
        widths.append(box)
    return widths


async def _research_pair(page, capture):
    await _button(page, "收起事项工作台").click()
    await page.set_viewport_size({"width": 1500, "height": 940})
    await page.get_by_role("textbox", name="向 Uno 提问").fill(
        "同时调研「青山项目」和「孔隙度」",
    )
    await _button(page, "发送").click()
    review = _button(page, "并行交给专家复核")
    await expect(review).to_be_enabled(timeout=30000)
    for topic in TOPICS:
        await page.get_by_role("tab", name=topic, exact=True).click()
        panel = page.get_by_role("tabpanel", name=topic)
        await expect(
            panel.get_by_role("heading", name=f"项目研究简报 · {topic}"),
        ).to_be_visible()
        await expect(_button(panel, "查看来源 1").first).to_be_visible()
    await capture("board-research")
    await review.click()
    for index, topic in enumerate(TOPICS, 1):
        await expect(
            page.get_by_role("textbox", name=f"项目名称 {index}"),
        ).to_have_value(topic)


async def _verify_summary(page, capture, deliveries):
    region = page.get_by_role("region", name="复核汇报", exact=True)
    await expect(region).to_be_visible(timeout=30000)
    for topic in TOPICS:
        await expect(region).to_contain_text(topic, timeout=30000)
    for value in ("18%", "21%"):
        await expect(region).to_contain_text(
            re.compile(value + ".*" + value, re.S),
            timeout=30000,
        )
    text = await region.inner_text()
    assert "unrelated-owner" not in text
    await capture("board-summary")
    for topic in TOPICS:
        heading = page.get_by_role("heading", name=topic, exact=True)
        article = region.get_by_role("article").filter(has=heading)
        await article.locator("summary").click()
        quotes = article.locator("blockquote")
        items = [
            item
            for member in deliveries[topic]["members"]
            for item in member["items"]
        ]
        await expect(quotes).to_have_count(len(items))
        for i, item in enumerate(items):
            quote = quotes.nth(i)
            await expect(quote).to_be_visible()
            await expect(quote.locator("p")).to_have_text(item["excerpt"])
            if item["kind"] == "message":
                link = quote.get_by_role("link")
                target = urlsplit(await link.get_attribute("href"))
                assert unquote(target.path) == "/chat/" + item["chat_id"]
                params = parse_qs(target.query)
                assert params["searchMessage"] == [item["message_id"]]
                assert params["agent"] == [item["agent_id"]]
            else:
                assert item["kind"] == "memory"
                await expect(quote.locator("code")).to_have_text(
                    f"{item['path']} · {item['line']}",
                )
        if topic == TOPICS[0]:
            await capture("board-quotes")
        await article.locator("summary").click()
    return text


async def _archive_action(page, address, review, archived):
    url = address + REVIEWS + "/" + review["id"]
    desk = page.get_by_role("region", name="跨专家复核", exact=True)
    archive, restore = "归档这项复核", "恢复这项复核"
    attempts = [m["attempt"] for m in review["members"]]
    action = _button(desk, archive if archived else restore)
    await expect(action).to_be_enabled(timeout=30000)
    async with page.expect_response(url) as readback:
        async with page.expect_response(url + "/archive") as write:
            await action.click()
    response = await write.value
    assert response.ok and response.request.method == "POST"
    assert response.request.post_data_json == {
        "archived": archived,
        "expected_status": "completed",
        "expected_attempts": attempts,
    }
    receipt = (await response.json())["review"]
    assert receipt["id"] == review["id"]
    assert receipt["archived"] is archived and receipt["attempts"] == attempts
    reread = await readback.value
    assert reread.ok and reread.request.method == "GET"
    latest = await reread.json()
    assert latest["id"] == review["id"] and latest["archived"] is archived
    _check_deliveries(latest)
    assert latest["members"] == review["members"]
    await expect(
        _button(desk, restore if archived else archive),
    ).to_be_enabled()
    return {"archived": archived, "attempts": attempts}


async def _archive_cycle(page, address, board, review, capture):
    await page.goto(address + "/uno", wait_until="commit")
    await _open(board, review["topic"]).click()
    archived = await _archive_action(page, address, review, True)
    await page.goto(address + "/uno", wait_until="commit")
    await expect(_open(board, TOPICS[1])).to_be_visible(timeout=30000)
    await expect(_open(board, review["topic"])).to_have_count(0)
    await board.get_by_role("button", name=re.compile("归档")).click()
    await expect(_open(board, review["topic"])).to_be_visible()
    await expect(_open(board, TOPICS[1])).to_have_count(0)
    await capture("board-archive")
    await _open(board, review["topic"]).click()
    restored = await _archive_action(page, address, review, False)
    await page.goto(address + "/uno", wait_until="commit")
    for topic in TOPICS:
        await expect(_open(board, topic)).to_be_visible(timeout=30000)
    return [archived, restored]


async def board_journey(api, address, headers, args):
    if getattr(args, "resume", False):
        with _model_requests() as calls:
            return await _journey(api, address, headers, args, calls)
    return await _journey(api, address, headers, args, None)


async def _journey(api, address, headers, args, calls):
    async with _fresh_page(address, headers, args) as (page, errors, capture):
        writes = []

        def record(request):
            path = urlsplit(request.url).path
            if request.method == "POST" and path.startswith("/api/uno/"):
                writes.append(path)

        page.on("request", record)
        await page.set_viewport_size({"width": 1500, "height": 940})
        await page.goto(address + "/uno", wait_until="commit")
        board = page.locator('[data-uno] aside[aria-label="事项工作台"]')
        try:
            ids = await _plan_and_confirm(
                page,
                address,
                writes,
                capture,
                board,
                calls,
            )
            start = time.perf_counter()
            await expect(board).to_be_visible()
            await capture("board-running")
            deliveries = await _deliveries(api, ids)
            for topic in TOPICS:
                await expect(_open(board, topic)).to_be_visible(timeout=30000)
            elapsed = round(time.perf_counter() - start, 2)
            await capture("board-complete")
            resume = {}
            if calls is not None:
                resume["resumed_existing_plans"] = True
                resume["summary"] = await _verify_summary(
                    page,
                    capture,
                    deliveries,
                )
                assert len(calls) == 4, calls
            await _open(board, TOPICS[0]).click()
            report = await _download(
                page,
                address,
                deliveries[TOPICS[0]],
                capture,
            )
            widths = await _narrow(page, address, board, capture)
            assert writes == [REVIEWS, REVIEWS, CONFIRM], writes
            await _research_pair(page, capture)
            assert writes == [REVIEWS, REVIEWS, CONFIRM] + ["/api/uno/ask"] * 2
            if calls is not None:
                original = writes.copy()
                resume["archive_cycle"] = await _archive_cycle(
                    page,
                    address,
                    board,
                    deliveries[TOPICS[0]],
                    capture,
                )
                path = REVIEWS + "/" + ids[TOPICS[0]] + "/archive"
                assert writes == original + [path, path], writes
                assert len(calls) == 4, calls
                resume["model_requests"] = len(calls)
            assert not errors, errors
        except Exception:
            if not page.is_closed():
                await capture("board-error")
            raise
        return {
            **resume,
            "review_ids": ids,
            "members": {
                topic: [
                    {k: m[k] for k in ("agent_id", "attempt", "status")}
                    for m in result["members"]
                ]
                for topic, result in deliveries.items()
            },
            "visible_after_confirm_seconds": elapsed,
            "report": report,
            "draft_restored": True,
            "mobile_widths": widths,
            "writes": writes,
        }


async def run(stage, args, key):
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.archive,
        preinstalled=True,
    ) as (api, address, headers):
        with local_test_model(stage, args.model_url, args.model_id, key):
            return await board_journey(api, address, headers, args)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--dist", type=Path, default=PROJECT / "console/dist")
    parser.add_argument("--model-url", required=True)
    parser.add_argument("--model-id", required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--channel", default="chrome")
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Also exercise saved plans, the chat summary and archiving.",
    )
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
        prefix="uno-board-",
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
    print("UNO_BOARD_PASS", flush=True)


if __name__ == "__main__":
    main()
