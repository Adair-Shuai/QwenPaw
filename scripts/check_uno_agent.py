# -*- coding: utf-8 -*-
"""Check an installed Uno agent through real Chrome, hot upgrade and rollback.

Run in a fresh process with a production console build, an installed Chrome
and two locally built, trusted Uno ZIPs. All data and sessions are disposable.

    python scripts/check_uno_agent.py --previous old.zip --archive new.zip
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
from pathlib import Path
import tempfile
import time
from zipfile import ZipFile

from playwright.async_api import expect

from check_uno_plugin import _fresh_page
from uno_fixture import PROJECT, _upload, host, updates

TOPIC = "青山项目"
EXISTING = "旧主题"
WORKER = "uno:watch followed projects"


def _version(archive):
    with ZipFile(archive) as package:
        manifest = json.loads(package.read("uno/plugin.json"))
    assert manifest["id"] == "uno" and manifest["type"] == "general"
    return manifest["version"]


async def _preferences(api):
    response = await api.get("/api/uno/settings")
    response.raise_for_status()
    return response.json()["preferences"]


async def _open(page, address):
    await page.goto(address + "/uno", wait_until="commit")
    await page.get_by_role("textbox", name="向 Uno 提问").wait_for()


def _last_turn(page):
    return (
        page.locator("[data-uno]").get_by_role("log").locator("article").last
    )


async def _ask(page, address, text):
    await page.get_by_role("textbox", name="向 Uno 提问").fill(text)
    async with page.expect_response(address + "/api/uno/ask") as submitted:
        await page.get_by_role("button", name="发送", exact=True).click()
    response = await submitted.value
    assert response.ok, response.status
    answer = await response.json()
    assert answer["mode"] == "local"
    assert "unrelated-owner" not in json.dumps(answer)
    await expect(_last_turn(page)).to_contain_text(text)
    return answer


def _action(data, kind, status):
    action = data["action"]
    assert (action["kind"], action["status"], action["topic"]) == (
        kind,
        status,
        TOPIC,
    )
    return "/api/uno/actions/" + action["id"]


async def _click(page, address, endpoint, label):
    async with page.expect_response(address + endpoint) as submitted:
        await _last_turn(page).get_by_role(
            "button",
            name=label,
            exact=True,
        ).click()
    response = await submitted.value
    assert response.ok, response.status
    return await response.json()


async def _answer_request(page, text):
    await page.get_by_role("textbox", name="向 Uno 提问").fill(text)
    await page.get_by_role("button", name="发送", exact=True).click()


async def _repeat(api, endpoint, kind, status):
    response = await api.post(endpoint, json={})
    response.raise_for_status()
    _action(response.json(), kind, status)


async def _recover_confirmation(page, api, address, headers, path, expected):
    """Lose the successful reply, then reconcile against the real service."""
    sent = asyncio.Event()

    async def lose_reply(route):
        response = await route.fetch(
            headers={**route.request.headers, **headers},
        )
        assert (
            response.ok
            and _action(await response.json(), "watch", "applied") == path
        )
        await route.abort("failed")
        sent.set()

    confirm = path + "/confirm"
    await page.route(address + confirm, lose_reply, times=1)
    turn = _last_turn(page)
    await _answer_request(page, "就这样办")
    await asyncio.wait_for(sent.wait(), timeout=30)
    assert await _preferences(api) == expected
    async with page.expect_response(address + path) as query:
        await turn.get_by_role(
            "button",
            name="核对执行状态",
            exact=True,
        ).click()
    result = await query.value
    assert result.request.method == "GET" and result.ok
    await turn.get_by_role(
        "button",
        name="撤销这次操作",
        exact=True,
    ).wait_for()
    await _repeat(api, confirm, "watch", "applied")
    assert await _preferences(api) == expected


async def _delegate(page, api, address, headers, original, capture):
    await _open(page, address)
    direct = await _ask(page, address, "帮我持续关注「青山项目」")
    pending = _action(direct, "watch", "pending")
    assert await _preferences(api) == original
    await _last_turn(page).get_by_role(
        "button",
        name="确认关注",
        exact=True,
    ).wait_for()
    await capture("pending")
    async with page.expect_response(address + pending + "/cancel") as sent:
        await _answer_request(page, "取消")
    declined = await sent.value
    assert declined.ok
    cancelled = await declined.json()
    assert _action(cancelled, "watch", "cancelled") == pending
    assert await _preferences(api) == original

    orientation = await _ask(page, address, "帮我总结一下青山项目最近的进展")
    assert orientation["topic"] == TOPIC and orientation["items"]
    referral = await _ask(page, address, "那就帮我盯着这个项目")
    path = _action(referral, "watch", "pending")
    assert path != pending and await _preferences(api) == original
    expected = {**original, "watch_topics": [EXISTING, TOPIC]}
    await _recover_confirmation(page, api, address, headers, path, expected)
    await capture("verified")
    return expected, path


async def _while_away(api):
    # No browser stays open and no Uno HTTP request runs during this interval.
    # The timestamp must predate the observer GET to exclude UI-triggered scans.
    await updates()
    after_update = time.time()
    await asyncio.sleep(105)
    observation = time.time()
    response = await api.get("/api/uno/overview")
    response.raise_for_status()
    view = response.json()
    check = view["watch_check"]
    assert check and after_update <= check["checked_at"] < observation
    assert (
        TOPIC in check["topics"]
        and check["matched"] == 2
        and not check["limited"]
    )
    assert sum(n["kind"] == "update" for n in view["attention"]) == 2
    return {
        "closed_seconds": round(observation - after_update, 2),
        "last_check_after_update_seconds": round(
            check["checked_at"] - after_update,
            2,
        ),
        "matched_updates": check["matched"],
    }


async def _return(page, api, address, original, watched, capture):
    await _open(page, address)
    receipt = page.locator("[data-uno]").get_by_text(
        "最近一次关注检查",
        exact=False,
    )
    await expect(receipt).to_contain_text("发现 2 条相关更新")
    await capture("while-away")
    greeting = await _ask(page, address, "我回来了")
    assert greeting["items"] and "[1]" in greeting["answer"]
    listing = await _ask(page, address, "你现在在帮我盯什么？")
    assert TOPIC in listing["answer"] and EXISTING in listing["answer"]

    proposal = await _ask(page, address, "取消关注「青山项目」")
    path = _action(proposal, "unwatch", "pending")
    assert await _preferences(api) == watched
    removed = await _click(page, address, path + "/confirm", "确认取消关注")
    assert _action(removed, "unwatch", "applied") == path
    assert await _preferences(api) == original
    undone = await _click(page, address, path + "/undo", "撤销这次操作")
    assert _action(undone, "unwatch", "undone") == path
    await _repeat(api, path + "/undo", "unwatch", "undone")
    assert await _preferences(api) == watched


async def _unload(api):
    response = await api.delete("/api/plugins/uno")
    response.raise_for_status()
    assert (await api.get("/api/uno/overview")).status_code == 404


def _watchers():
    return [task for task in asyncio.all_tasks() if task.get_name() == WORKER]


async def run(stage, args):
    old_version = _version(args.previous)
    new_version = _version(args.archive)
    assert old_version != new_version, "Supply two different Uno versions"
    async with host(
        stage,
        args.dist,
        preview=False,
        archive=args.previous,
    ) as (
        api,
        address,
        headers,
    ):
        before = await _preferences(api)
        original = {
            **before,
            "watch_topics": [EXISTING],
            "include_memory": False,
        }
        response = await api.put(
            "/api/uno/settings",
            json={"expected": before, "preferences": original},
        )
        response.raise_for_status()
        await _unload(api)
        await _upload(api, args.archive)
        assert await _preferences(api) == original
        async with _fresh_page(address, headers, args) as (
            page,
            errors,
            capture,
        ):
            watched, action = await _delegate(
                page,
                api,
                address,
                headers,
                original,
                capture,
            )
            assert not errors, errors
        # The persisted delegation must resume even if the plugin restarts
        # while all browsers are closed.
        assert len(_watchers()) == 1
        await _unload(api)
        assert not _watchers()
        await _upload(api, args.archive)
        assert len(_watchers()) == 1 and await _preferences(api) == watched
        receipt = await api.get(action)
        receipt.raise_for_status()
        assert _action(receipt.json(), "watch", "applied") == action
        background = await _while_away(api)
        async with _fresh_page(address, headers, args) as (
            page,
            errors,
            capture,
        ):
            await _return(page, api, address, original, watched, capture)
            assert not errors, errors

        assert len(_watchers()) == 1
        await _unload(api)
        assert not _watchers()
        await _upload(api, args.previous)
        assert await _preferences(api) == watched
        response = await api.post(
            "/api/uno/ask",
            json={
                "question": "帮我总结一下青山项目最近的进展",
                "use_model": False,
            },
        )
        response.raise_for_status()
        assert response.json()["items"] and response.json()["mode"] == "local"
    return {
        "upgraded_from": old_version,
        "upgraded_to": new_version,
        "cancel_without_mutation": True,
        "multi_turn_confirmation": True,
        "lost_reply_reconciled": True,
        "background_check": background,
        "welcome_with_sources": True,
        "cross_session_list": True,
        "restart_resumed_delegation": True,
        "undo_and_repeated_command": True,
        "unload_released_watcher": True,
        "rollback_preserved_current_preferences": True,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--previous", type=Path, required=True)
    parser.add_argument(
        "--dist",
        type=Path,
        default=PROJECT / "console" / "dist",
    )
    parser.add_argument("--screens", type=Path)
    parser.add_argument("--report", type=Path)
    parser.add_argument("--channel", default="chrome")
    parser.set_defaults(engine="chromium", preview=False)
    args = parser.parse_args()
    for name in ("archive", "previous", "dist"):
        setattr(args, name, getattr(args, name).resolve(strict=True))
    if args.screens:
        args.screens = args.screens.resolve()
        args.screens.mkdir(parents=True, exist_ok=True)
    if args.report:
        args.report = args.report.resolve()
    previous = Path.cwd()
    with tempfile.TemporaryDirectory(
        prefix="uno-agent-",
        ignore_cleanup_errors=True,
    ) as temp:
        try:
            result = asyncio.run(run(Path(temp), args))
        finally:
            logging.shutdown()
            os.chdir(previous)
    if args.report:
        args.report.write_text(
            json.dumps(result, indent=2) + "\n",
            encoding="utf-8",
        )
    print("UNO_AGENT_PASS", json.dumps(result), flush=True)


if __name__ == "__main__":
    main()
