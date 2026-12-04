# -*- coding: utf-8 -*-
"""Check expert chat in a production Console using an isolated API fixture."""

import argparse
import json
import re
from contextlib import ExitStack, contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import median
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

# Reviewed alongside docs/FORK_FEATURE_REGRESSION.md. Times are milliseconds.
LIMITS = {
    "first_row": 6000,
    "contacts": 250,
    "history": 250,
    "group_dialog": 350,
    "transcript": 1500,
    "workspace": 650,
}
TITLE = "回归会话"
BODY = "来自回归历史的目标正文"
CHAT = {
    "id": "cad10000-0000-4000-8000-000000000001",
    "session_id": "perf-session",
    "user_id": "default",
    "name": TITLE,
    "source": "chat",
    "channel": "console",
    "status": "idle",
    "updated_at": "2026-11-29T10:00:00Z",
    "created_at": "2026-11-29T10:00:00Z",
    "meta": {},
}


class StaticConsole(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path.startswith("/chat"):
            self.path = "/index.html"
        try:
            super().do_GET()
        except (ConnectionAbortedError, ConnectionResetError, BrokenPipeError):
            # Closing a fresh browser context cancels outstanding asset reads.
            return

    def log_message(self, *args):
        pass


def api_fixture(route):
    path = urlsplit(route.request.url).path
    owner = route.request.headers.get("x-agent-id", "default")
    if path == "/api/agents":
        data = {
            "agents": [
                {
                    "id": key,
                    "name": name,
                    "enabled": True,
                    "backend": "qwenpaw",
                }
                for key, name in [
                    ("default", "值班专家"),
                    ("peer", "对照专家"),
                ]
            ],
        }
    elif path == "/api/chats":
        data = [CHAT] if owner == "default" else []
    elif path == "/api/chats/resolve":
        data = {"agent_id": "default", "chat": CHAT}
    elif (
        path
        in (f"/api/chats/{CHAT['id']}", f"/api/chats/{CHAT['id']}/messages")
        and owner == "default"
    ):
        page = {
            "has_more": False,
            "next_before": None,
            "migration_pending": False,
        }
        data = {
            "status": "idle",
            "history": page,
            **page,
            "messages": [
                {
                    "id": "perf-user",
                    "role": "user",
                    "type": "message",
                    "name": "user",
                    "object": "message",
                    "status": "completed",
                    "content": [
                        {"type": "text", "text": BODY, "status": "completed"},
                    ],
                },
            ],
        }
    elif path == "/api/auth/status":
        data = {"enabled": False, "mode": "standard"}
    elif path == "/api/pawapps":
        data = {"apps": [], "total": 0}
    elif path == "/api/frontend_plugin":
        data = []
    elif path == "/api/plugins/bundled/status":
        data = {"state": "ready", "loaded_count": 0}
    elif path == f"/api/chats/{CHAT['id']}/project-dir":
        data = {
            "project_dir": "/fixture",
            "source": "agent",
            "agent_project_dir": "/fixture",
            "exists": True,
        }
    elif path == "/api/workspace/project-directory/dirs":
        data = {
            "project_dirs": [],
            "source": "agent",
            "workspace_dir": "/fixture",
        }
    elif path == f"/api/chats/{CHAT['id']}/project-dirs":
        data = {
            "project_dirs": [],
            "source": "agent",
            "agent_project_dir": None,
        }
    else:
        return route.fulfill(
            status=404,
            json={"detail": f"No fixture for {path}"},
        )
    return route.fulfill(json=data)


# Start observing before navigation/click. Driver polling never enters timings.
OBSERVER = """() => {
  localStorage.setItem('ugsci_expert_chat_mode', 'experts');
  let start = 0, target = 'first_row', armed;
  window.samples = {};
  document.addEventListener('click', () => {
    if (armed) { target = armed; armed = null; start = performance.now(); }
  }, true);
  window.watchMetric = name => { armed = name; };
  function frame() {
    const nav = document.querySelector('nav[aria-label="专家会话"]');
    const shown = el => el && el.getBoundingClientRect().width > 0;
    const row = nav?.querySelector('button[title="回归会话"]');
    let ready;
    if (target === 'first_row') ready = shown(row);
    if (target === 'contacts') ready =
      Array.from(nav?.querySelectorAll('button') || [])
      .some(el => shown(el) && el.innerText.includes('对照专家'));
    if (target === 'history') ready = shown(row)
      && nav?.querySelector('input')?.placeholder.includes('历史');
    if (target === 'group_dialog') ready =
      shown(document.querySelector('[role="dialog"] input'));
    if (target === 'workspace') ready =
      shown(document.querySelector('aside[aria-label="工作区"]'));
    if (target === 'transcript') ready = location.pathname
      .endsWith('cad10000-0000-4000-8000-000000000001')
      && Array.from(document.querySelectorAll(
        '.qwenpaw-bubble-list,[data-history-message-window]'
      ))
        .some(el => shown(el) && el.innerText.includes('来自回归历史的目标正文'));
    if (ready && !(target in window.samples)) {
      window.samples[target] = Math.round(performance.now() - start);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}"""


def sample(browser, url):
    with browser.new_context(
        locale="zh-CN",
        viewport={"width": 1440, "height": 880},
    ) as ctx:
        ctx.route("**/api/**", api_fixture)
        ctx.add_init_script(f"({OBSERVER})()")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url + "/chat", wait_until="commit")
        page.wait_for_function("'first_row' in window.samples")
        nav = page.get_by_role("navigation", name="专家会话")
        for metric, button in [
            ("contacts", nav.get_by_role("button", name="联系人", exact=True)),
            ("history", nav.get_by_role("button", name="历史", exact=True)),
            (
                "group_dialog",
                nav.get_by_role("button", name="新建群聊", exact=True),
            ),
            ("transcript", nav.get_by_title(TITLE, exact=True)),
            (
                "workspace",
                page.get_by_role("button", name="打开工作区", exact=True),
            ),
        ]:
            page.evaluate("name => window.watchMetric(name)", metric)
            button.click()
            page.wait_for_function(
                "name => name in window.samples",
                arg=metric,
            )
            if metric == "group_dialog":
                page.get_by_role("dialog").get_by_role(
                    "button",
                    name=re.compile(r"取\s*消|Cancel", re.I),
                ).click()
                page.get_by_role("dialog").wait_for(state="hidden")
        if errors:
            raise RuntimeError("Console page errors: " + ", ".join(errors))
        return page.evaluate("window.samples")


@contextmanager
def serve(dist):
    if not (dist / ".vite/manifest.json").is_file():
        raise ValueError(f"No production Console manifest in {dist}")
    handler = partial(StaticConsole, directory=str(dist.resolve()))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dist", type=Path, default=Path("console/dist"))
    parser.add_argument(
        "--channel",
        help="Use an installed browser, e.g. chrome",
    )
    parser.add_argument(
        "--baseline-dist",
        type=Path,
        help="Compare with a pre-merge production build",
    )
    args = parser.parse_args()
    with ExitStack() as stack:
        urls = {"candidate": stack.enter_context(serve(args.dist))}
        if args.baseline_dist:
            urls["baseline"] = stack.enter_context(serve(args.baseline_dist))
        pw = stack.enter_context(sync_playwright())
        browser = pw.chromium.launch(channel=args.channel)
        stack.callback(browser.close)
        samples = {name: [] for name in urls}
        for i in range(5):
            for name in list(urls) if i % 2 else reversed(urls):
                samples[name].append(sample(browser, urls[name]))
    medians = {
        name: {key: median(row[key] for row in rows) for key in LIMITS}
        for name, rows in samples.items()
    }
    budgets = LIMITS.copy()
    if "baseline" in medians:
        for key, before in medians["baseline"].items():
            budgets[key] = min(budgets[key], before + max(32, before * 0.20))
    print(
        json.dumps(
            {
                "samples_ms": samples,
                "median_ms": medians,
                "limits_ms": budgets,
            },
            indent=2,
        ),
    )
    failed = [
        key
        for key, limit in budgets.items()
        if medians["candidate"][key] > limit
    ]
    if failed:
        raise SystemExit(
            "Expert chat performance budget exceeded: " + ", ".join(failed),
        )


if __name__ == "__main__":
    main()
