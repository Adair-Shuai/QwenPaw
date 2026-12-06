# -*- coding: utf-8 -*-
"""Check the packaged native window before running the shared web/API checks."""

import base64
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import uuid

from desktop_verify import SEL_INPUT, _http


def _wait_for_driver(driver, command):
    for _ in range(30):
        if driver.poll() is not None:
            raise RuntimeError("WebKitWebDriver exited during startup")
        try:
            command("GET", "/status", timeout=2)
            return
        except (RuntimeError, OSError):
            time.sleep(1)
    raise RuntimeError("WebKitWebDriver did not start within 30s")


def main() -> int:
    log_dir = Path(os.environ.get("RUNNER_TEMP", "/tmp"))
    screenshots = log_dir / "verify-screenshots"
    screenshots.mkdir(parents=True, exist_ok=True)
    endpoint = "http://127.0.0.1:9515"
    session = ""

    def command(method, path, body=None, timeout=30):
        return json.loads(_http(method, endpoint + path, body, timeout))[
            "value"
        ]

    env = {
        **os.environ,
        "TAURI_WEBVIEW_AUTOMATION": "true",
        "WEBKIT_DISABLE_COMPOSITING_MODE": "1",
        "WEBKIT_DISABLE_DMABUF_RENDERER": "1",
        "QWENPAW_UI_VERIFY_NONCE": uuid.uuid4().hex,
        "QWENPAW_UI_VERIFY_REPORT_PATH": str(
            log_dir / "qwenpaw-native-ui-report.json",
        ),
    }
    with (
        (log_dir / "qwenpaw-desktop-stdout.log").open("w") as stdout,
        (log_dir / "qwenpaw-desktop-stderr.log").open("w") as stderr,
        subprocess.Popen(
            ["WebKitWebDriver", "--host=127.0.0.1", "--port=9515"],
            env=env,
            stdout=stdout,
            stderr=stderr,
        ) as driver,
    ):
        try:
            _wait_for_driver(driver, command)
            value = command(
                "POST",
                "/session",
                {
                    "capabilities": {
                        "alwaysMatch": {
                            "webkitgtk:browserOptions": {
                                "binary": "/usr/bin/qwenpaw-desktop",
                            },
                        },
                    },
                },
                timeout=180,
            )
            session = "/session/" + value["sessionId"]
            # Do not navigate: the packaged window must load the console itself.
            # CSS :visible is a Playwright extension, so check geometry here.
            script = """
                const done = arguments[arguments.length - 1];
                const input = [...document.querySelectorAll(arguments[0])]
                  .find(el => el.getBoundingClientRect().width > 0 &&
                              el.getBoundingClientRect().height > 0 &&
                              getComputedStyle(el).visibility === 'visible');
                if (!input) { done(null); return; }
                window.__TAURI_INTERNALS__.invoke('agent_host_state').then(
                    state => done(state.phase === 'ready' ? state.port : null),
                    error => done({error: String(error)})
                );
            """
            port = None
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                if driver.poll() is not None:
                    raise RuntimeError("WebKitWebDriver exited during startup")
                try:
                    port = command(
                        "POST",
                        session + "/execute/async",
                        {
                            "script": script,
                            "args": [SEL_INPUT.replace(":visible", "")],
                        },
                    )
                except (RuntimeError, OSError) as exc:
                    # A busy first launch can time out or reject one script.
                    port = {"error": str(exc)}
                if isinstance(port, int):
                    break
                time.sleep(2)
            if not isinstance(port, int) or not 1 <= port <= 65535:
                raise RuntimeError(
                    f"Native window did not render the chat input: {port}",
                )
            base_url = f"http://127.0.0.1:{port}"
            screenshot = command("GET", session + "/screenshot")
            (screenshots / "00-native-window.png").write_bytes(
                base64.b64decode(screenshot),
            )
            print(
                f"PASS  packaged native window rendered at {base_url}",
                flush=True,
            )
            bootstrap = (
                Path.home() / ".qwenpaw/workspaces/default/BOOTSTRAP.md"
            )
            bootstrap.unlink(missing_ok=True)
            return subprocess.run(
                [
                    sys.executable,
                    str(Path(__file__).with_name("desktop_verify.py")),
                    "--base-url",
                    base_url,
                    "--ui-mode",
                    "tauri-linux",
                    "--headed",
                    *sys.argv[1:],
                ],
                env=env,
                check=False,
            ).returncode
        finally:
            # A hung window must not hide the real failure or leak the driver.
            try:
                if session:
                    command("DELETE", session, timeout=10)
            except (RuntimeError, OSError) as exc:
                print(
                    f"WARN  closing native window: {exc}",
                    file=sys.stderr,
                )
            finally:
                driver.terminate()
                try:
                    driver.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    driver.kill()
                    driver.wait()


if __name__ == "__main__":
    sys.exit(main())
