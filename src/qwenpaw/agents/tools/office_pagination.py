# -*- coding: utf-8 -*-
"""Read OfficeCLI's rendered page bodies without desktop Word."""

from __future__ import annotations

import asyncio
import re
import sys
from typing import Any

from ...config.utils import get_playwright_chromium_executable_path


class PaginationError(Exception):
    """A failure to measure must not be interpreted as a one-page document."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


# OfficeCLI's HTML starts with *sections*. Its script creates continuation
# pages (including split tables) and publishes PAGES:n after headless reflow.
# Read only the body so repeated headers cannot satisfy a heading check.
_READ_LAYOUT = r"""
async () => {
    await document.fonts.ready;
    const pages = document.querySelectorAll('.page-wrapper > .page');
    const entries = Array.from(pages, page => {
        const body = page.querySelector(':scope > .page-body');
        if (!body) return null;
        const bounds = body.getBoundingClientRect();
        const nodes = body.querySelectorAll('table[data-path]');
        const tables = Array.from(nodes, table => {
            const rect = table.getBoundingClientRect();
            return {
                path: table.dataset.path,
                rows: table.rows.length,
                width_mm: Math.round(rect.width * 25.4 / 96 * 10) / 10,
                outside_body: rect.left < bounds.left - 2 ||
                    rect.right > bounds.right + 2
            };
        });
        const height = parseFloat(getComputedStyle(page).minHeight);
        return {
            text: body.innerText.replace(/\s+/g, ' ').trim(),
            has_objects: !!body.querySelector(
                'table,img,svg,canvas,math,video,object'
            ),
            overflow: height > 0 && page.scrollHeight > height + 3,
            tables
        };
    });
    return {title: document.title, pages: entries};
}
"""


async def _render(html: bytes) -> dict[str, Any]:
    from playwright.async_api import (
        Error as BrowserError,
        TimeoutError as BrowserTimeout,
        async_playwright,
    )

    # A disposable, offline browser only receives the converted HTML, never
    # the user's browser profile, workspace file URL or a live network origin.
    url = "https://office-preview.invalid/"
    policy = (
        "sandbox allow-scripts; default-src 'none'; "
        "script-src 'unsafe-inline'; "
        "style-src 'unsafe-inline'; img-src data:; font-src data:; "
        "base-uri 'none'; form-action 'none'"
    )
    try:
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(
                headless=True,
                executable_path=get_playwright_chromium_executable_path(),
                timeout=10_000,
            )
            try:
                context = await browser.new_context(
                    offline=True,
                    accept_downloads=False,
                    service_workers="block",
                )
                page = await context.new_page()
                page.set_default_timeout(15_000)

                async def local_only(route):
                    if (
                        route.request.url == url
                        and route.request.is_navigation_request()
                    ):
                        await route.fulfill(
                            content_type="text/html; charset=utf-8",
                            headers={"Content-Security-Policy": policy},
                            body=html,
                        )
                    else:
                        await route.abort()

                await context.route("**/*", local_only)
                await page.goto(url)
                await page.wait_for_function(
                    "() => document.title.startsWith('PAGES:')",
                    timeout=3_000,
                )
                return await page.evaluate(_READ_LAYOUT)
            finally:
                await browser.close()
    except BrowserTimeout as exc:
        raise asyncio.TimeoutError from exc
    except BrowserError as exc:
        raise PaginationError(
            "OFFICE_BROWSER_FAILED",
            f"Headless Chromium could not render the file. {str(exc)[:300]}",
        ) from exc


def _render_on_windows(html: bytes) -> dict[str, Any]:
    # Windows Selector loops (e.g. uvicorn) cannot spawn Playwright.
    loop = asyncio.ProactorEventLoop()
    try:
        return loop.run_until_complete(asyncio.wait_for(_render(html), 30))
    finally:
        loop.close()


def _summarize(
    layout: dict[str, Any],
    start_page: int,
    max_pages: int,
    markers: list[str],
) -> dict[str, Any]:
    pages = layout["pages"]
    signal = re.fullmatch(r"PAGES:(\d+)(?:\|MAP:.*)?", layout["title"], re.S)
    if (
        not signal
        or not pages
        or int(signal[1]) != len(pages)
        or not all(pages)
    ):
        raise PaginationError(
            "OFFICE_PAGINATION_INCOMPLETE",
            "OfficeCLI did not confirm a complete set of rendered pages.",
        )
    if start_page > len(pages):
        raise PaginationError(
            "OFFICE_PAGINATION_RANGE",
            f"Page {start_page} exceeds {len(pages)} rendered pages.",
        )

    matches = [{"marker": m, "pages": [], "at_start": []} for m in markers]
    tables: dict[str, list[int]] = {}
    details = []
    for number, body in enumerate(pages, 1):
        text = body["text"]
        if markers:
            compact = "".join(text.split())
            for match in matches:
                phrase = "".join(match["marker"].split())
                if phrase in compact:
                    match["pages"].append(number)
                if compact.startswith(phrase):
                    match["at_start"].append(number)
        for table in body["tables"]:
            span = tables.setdefault(table["path"], [number, number])
            span[1] = number
        if start_page <= number < start_page + max_pages:
            details.append(
                {
                    "page": number,
                    "first_text": text[:80],
                    "last_text": text[-80:],
                    "possibly_blank": not text and not body["has_objects"],
                    "possible_overflow": body["overflow"]
                    or any(t["outside_body"] for t in body["tables"]),
                    "tables": body["tables"][:8],
                    "tables_omitted": max(0, len(body["tables"]) - 8),
                },
            )
    for page in details:
        for table in page["tables"]:
            table["first_page"], table["last_page"] = tables[table["path"]]
    end = details[-1]["page"]
    return {
        "ok": True,
        "renderer": "OfficeCLI HTML (headless Chromium)",
        "native_word_verified": False,
        "page_count": len(pages),
        "pages": details,
        "next_page": end + 1 if end < len(pages) else None,
        "markers": matches,
    }


async def measure_pages(
    html: bytes,
    *,
    start_page: int,
    max_pages: int,
    markers: list[str],
) -> dict[str, Any]:
    """Wait for the renderer without using cached OOXML page counts."""
    if len(html) > 64 * 1024 * 1024:
        raise PaginationError(
            "OFFICE_PREVIEW_TOO_LARGE",
            "The HTML preview exceeds the 64 MiB pagination limit.",
        )
    if sys.platform == "win32" and isinstance(
        asyncio.get_running_loop(),
        asyncio.SelectorEventLoop,
    ):
        layout = await asyncio.to_thread(_render_on_windows, html)
    else:
        layout = await asyncio.wait_for(_render(html), 30)
    return _summarize(layout, start_page, max_pages, markers)
