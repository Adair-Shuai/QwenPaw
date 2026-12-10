# -*- coding: utf-8 -*-
"""Exercise the installed Beta4 desktop updater on a disposable Windows/macOS account.

CI uses the genuine desktop version badge. On a Mac without Accessibility,
use a signed-in test account, install and start the public Beta4 DMG, then run
this script with --manual --app /path/to/UGSci.app. Wait for its prompt before
clicking the running desktop's version badge and confirming the target release.
"""

import argparse
from collections import deque
import hashlib
import json
import os
from pathlib import Path
import plistlib
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from packaging.version import Version


OLD = "2.3.1b4"
NEW = "2.3.1-beta.5"
ENDPOINT = "https://ugsci-download.oss-cn-beijing.aliyuncs.com/metadata/qwenpaw-tauri-latest.json"
ROOT = Path(__file__).resolve().parents[2]
PROFILE = Path.home() / ".qwenpaw"


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def check_live(target):
    with urlopen(ENDPOINT, timeout=30) as response:
        manifest = json.load(response)
    if manifest["version"] != NEW:
        raise ValueError(
            f"Production desktop pointer is {manifest['version']}, expected {NEW}",
        )
    entry = manifest["platforms"][target]
    if (
        not entry["url"].startswith("https://")
        or not entry["signature"].strip()
    ):
        raise ValueError(f"Missing signed HTTPS update for {target}")


def backend_json(api_path):
    runtime = PROFILE / "runtime/shared/runtime.json"
    ports = []
    for read in (
        lambda: (PROFILE / "desktop_port").read_text().strip(),
        lambda: json.loads(runtime.read_text(encoding="utf-8"))["port"],
    ):
        try:
            port = int(read())
            if 0 < port < 65536:
                ports.append(port)
        except (OSError, ValueError, KeyError):
            continue
    for port in dict.fromkeys(ports):
        try:
            request = Request(
                f"http://127.0.0.1:{port}/api/{api_path}",
                headers={"X-Agent-Id": "default"},
            )
            with urlopen(request, timeout=5) as response:
                return json.load(response)
        except (OSError, ValueError, KeyError):
            continue
    return None


def backend_version():
    payload = backend_json("version")
    return Version(payload["version"]) if payload else None


def read_workspace_marker(sentinel):
    query = urlencode({"root": "workspace", "path": sentinel.name})
    payload = backend_json(f"workspace/file-content?{query}")
    return payload.get("content") if payload else None


def installed_executable(app):
    if sys.platform == "win32":
        import winreg

        key = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\UGSci Desktop"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as handle:
            directory, _ = winreg.QueryValueEx(handle, "InstallLocation")
            version, _ = winreg.QueryValueEx(handle, "DisplayVersion")
        return Path(directory) / "UGSci.exe", Version(version)
    with (app / "Contents/Info.plist").open("rb") as stream:
        info = plistlib.load(stream)
    return app / "Contents/MacOS" / info["CFBundleExecutable"], None


def exact_process(path):
    import psutil

    matches = []
    for process in psutil.process_iter(["exe"], ad_value=None):
        exe = process.info["exe"]
        if exe and Path(exe) == path:
            matches.append(process)
    if len(matches) > 1:
        raise RuntimeError(f"Multiple running instances of {path}")
    return matches[0] if matches else None


def cached_windows_candidate(package, sig):
    # Match Beta4's normal persisted-cache contract. Its installed native code
    # performs the real minisign verification with its embedded public key.
    cache = (
        Path(os.environ["LOCALAPPDATA"])
        / "io.agentscope.qwenpaw.desktop"
        / "cached-update"
    )
    cache.parent.mkdir(parents=True, exist_ok=True)
    if cache.exists():
        raise RuntimeError(
            f"Disposable test account already has an update cache: {cache}",
        )
    with tempfile.TemporaryDirectory(dir=cache.parent) as directory:
        staging = Path(directory) / "cached-update"
        staging.mkdir()
        with package.open("rb") as source:
            header = source.read(4)
        if package.suffix.lower() == ".exe" and header.startswith(b"MZ"):
            extension = ".exe"
        elif package.suffix.lower() == ".zip" and header == b"PK\x03\x04":
            extension = ".zip"
        else:
            raise ValueError(
                "Candidate is not the expected Windows EXE or ZIP",
            )
        signature = sig.read_text(encoding="utf-8").strip()
        if not signature:
            raise ValueError("Missing Windows updater signature")
        dest = staging / f"UGSci-Desktop_{NEW}_windows{extension}"
        shutil.copyfile(package, dest)
        meta = {
            "version": NEW,
            "artifactFile": dest.name,
            "platform": "windows",
            "target": "windows-x86_64",
            "signature": signature,
            "sha256": digest(dest),
        }
        (staging / "update-meta.json").write_text(
            json.dumps(meta),
            encoding="utf-8",
        )
        staging.rename(cache)


def ui_labels():
    labels = {key: set() for key in ("badge", "target", "install")}
    for language in ("en", "zh"):
        with (ROOT / f"console/src/locales/{language}.json").open(
            encoding="utf-8",
        ) as stream:
            modal = json.load(stream)["sidebar"]["updateModal"]
        labels["badge"].update(
            modal[key]
            for key in ("checkUpdates", "updateAvailable", "readyToInstall")
        )
        labels["target"].add(
            modal["targetVersion"].replace("{{version}}", NEW),
        )
        labels["install"].add(modal["installUpdate"])
    return labels


def wait_for(probe, description, seconds=90):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        result = probe()
        if result:
            return result
        time.sleep(1)
    raise TimeoutError(f"Timed out waiting for {description}")


def drive_ax(pid, labels):
    import ApplicationServices as ax

    if not ax.AXIsProcessTrusted():
        raise RuntimeError(
            "macOS runner lacks Accessibility. Use --manual on a signed-in "
            "test Mac as described in this script's help.",
        )
    app = ax.AXUIElementCreateApplication(pid)

    def attribute(node, name):
        error, value = ax.AXUIElementCopyAttributeValue(node, name, None)
        return value if error == 0 else None

    def find(names, role=None):
        nodes = deque([app])
        visited = set()
        while nodes:
            node = nodes.popleft()
            if node in visited:
                continue
            visited.add(node)
            if len(visited) > 8000:
                raise RuntimeError(
                    "Update control not found in first 8000 accessibility nodes",
                )
            if role is None or attribute(node, "AXRole") == role:
                for attr in ("AXTitle", "AXDescription", "AXValue"):
                    value = attribute(node, attr)
                    if isinstance(value, str) and value.strip() in names:
                        return node
            nodes.extend(attribute(node, "AXChildren") or ())
        return None

    def press(names):
        node = wait_for(lambda: find(names, "AXButton"), sorted(names))
        if ax.AXUIElementPerformAction(node, "AXPress") != 0:
            raise RuntimeError(
                "macOS accessibility failed to press update button",
            )

    press(labels["badge"])
    wait_for(lambda: find(labels["target"]), "exact target in installed app")
    press(labels["install"])


def drive_windows(pid, labels):
    cdp = os.environ.get("CDP_URL")
    if cdp:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as pw:
            browser = pw.chromium.connect_over_cdp(cdp)
            origin = os.environ["BASE_URL"] + "/console"
            page = wait_for(
                lambda: next(
                    (
                        page
                        for context in browser.contexts
                        for page in context.pages
                        if page.url.split("?", 1)[0].rstrip("/") == origin
                        or page.url.startswith(origin + "/")
                    ),
                    None,
                ),
                "running desktop's backend-hosted console",
            )

            def pattern(key):
                return re.compile(
                    r"^(?:" + "|".join(map(re.escape, labels[key])) + r")$",
                )

            page.get_by_role("button", name=pattern("badge")).click(
                timeout=90000,
            )
            dialog = page.get_by_role("dialog")
            dialog.get_by_text(pattern("target")).wait_for(timeout=90000)
            dialog.get_by_role("button", name=pattern("install")).click(
                timeout=90000,
            )
        return

    from pywinauto import Desktop

    def find(names, kind=None):
        for window in Desktop(backend="uia").windows(
            process=pid,
            visible_only=False,
        ):
            for node in window.descendants(
                **({"control_type": kind} if kind else {}),
            ):
                if node.element_info.name.strip() in names:
                    return node
        return None

    wait_for(
        lambda: find(labels["badge"], "Button"),
        "native version badge",
    ).invoke()
    wait_for(
        lambda: find(labels["target"]),
        "exact target in installed WebView2",
    )
    wait_for(
        lambda: find(labels["install"], "Button"),
        "native update button",
    ).invoke()


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--target", choices=[NEW], required=True)
    parser.add_argument(
        "--preflight",
        action="store_true",
        help="Check live platform metadata only",
    )
    parser.add_argument(
        "--manual",
        action="store_true",
        help="Operator drives the real desktop on a disposable signed-in account",
    )
    parser.add_argument(
        "--app",
        type=Path,
        help="macOS installed app bundle for manual mode",
    )
    parser.add_argument(
        "--candidate-zip",
        "--candidate-updater",
        dest="candidate",
        type=Path,
        help="Hosted Windows pre-promotion test of install-downloaded",
    )
    parser.add_argument(
        "--candidate-signature",
        type=Path,
        help="Matching production .sig from the signing job",
    )
    args = parser.parse_args()
    if sys.platform not in {"win32", "darwin"}:
        parser.error("Use a Windows or macOS runner")
    if bool(args.candidate) != bool(args.candidate_signature):
        parser.error("Supply both Windows candidate and signature")
    if args.candidate and (
        sys.platform != "win32" or args.manual or args.preflight
    ):
        parser.error(
            "Cached candidates require an automated hosted Windows run",
        )
    if (
        not args.manual
        and not args.preflight
        and os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted"
    ):
        parser.error(
            "Automated updates require a disposable GitHub-hosted runner",
        )
    return args


def start_update(args, pid):
    if args.candidate:
        cached_windows_candidate(args.candidate, args.candidate_signature)
    if args.manual:
        print(
            f"Click the running desktop's version badge, confirm target "
            f"{NEW}, then click Update now.",
            flush=True,
        )
    elif sys.platform == "win32":
        drive_windows(pid, ui_labels())
    else:
        drive_ax(pid, ui_labels())


def windows_commit(journal, started):
    try:
        if journal.stat().st_mtime_ns < started:
            return False
        record = json.loads(journal.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return False
    if not isinstance(record, dict):
        return False
    try:
        recorded_version = Version(str(record.get("targetVersion")))
    except ValueError:
        return False
    if recorded_version != Version(NEW):
        return False
    stage = record.get("stage")
    if isinstance(stage, str) and (
        stage.startswith("full-installer-")
        or stage
        in {
            "failed",
            "setup-pending",
            "rolled-back",
            "rollback-failed",
            "protected-recovery-required",
            "restarted-cleanup-pending",
        }
    ):
        raise RuntimeError(
            f"Automatic update ended at {stage}: {record.get('error')}",
        )
    return record.get("stage") == "restarted" and record.get("error") is None


def main():
    args = parse_args()
    if not args.candidate:
        target = (
            "windows-x86_64" if sys.platform == "win32" else "darwin-aarch64"
        )
        check_live(target)
    if args.preflight:
        return
    app = args.app
    if sys.platform == "darwin" and not app:
        app = Path(os.environ["TAURI_VERIFY_ROOT"]) / "UGSci.app"
    executable, registered = installed_executable(app)
    old_process = exact_process(executable)
    if (
        not old_process
        or backend_version() != Version(OLD)
        or (registered and registered != Version(OLD))
    ):
        raise RuntimeError(
            f"Expected one running installed Beta4 with its healthy backend at {executable}",
        )
    old_hash = digest(executable)
    workspace = PROFILE / "workspaces/default"
    if not workspace.is_dir():
        raise RuntimeError(f"Default workspace not initialized: {workspace}")
    marker = secrets.token_hex(32)
    with tempfile.NamedTemporaryFile(
        dir=workspace,
        prefix="upgrade-check-",
        delete=False,
    ) as stream:
        sentinel = Path(stream.name)
        stream.write(marker.encode())
    try:
        wait_for(
            lambda: read_workspace_marker(sentinel) == marker,
            "Beta4 serving its default workspace file",
        )
        print(
            f"Verified Beta4 at {executable}, PID {old_process.pid}, SHA256 {old_hash}",
            flush=True,
        )
        started = time.time_ns()
        start_update(args, old_process.pid)
        if sys.platform == "win32":
            journal = (
                Path(os.environ["LOCALAPPDATA"])
                / "UGSci/updates/update-journal.json"
            )
            wait_for(
                lambda: windows_commit(journal, started),
                "Beta4 update assistant to commit after health checks",
                seconds=1200,
            )

        def replacement():
            if old_process.is_running() or backend_version() != Version(NEW):
                return None
            return exact_process(executable)

        new_process = wait_for(
            replacement,
            f"native restart and healthy {NEW} backend",
            seconds=1200,
        )
        current, registered = installed_executable(app)
        new_hash = digest(current)
        if (
            current != executable
            or new_hash == old_hash
            or (registered and registered != Version(NEW))
        ):
            raise RuntimeError(
                "Installer did not replace the original installed desktop in place",
            )
        if sentinel.read_bytes() != marker.encode():
            raise RuntimeError("User workspace probe changed across upgrade")
        wait_for(
            lambda: read_workspace_marker(sentinel) == marker,
            "upgraded backend serving the original workspace file",
        )
        if sys.platform == "darwin":
            subprocess.run(
                ["codesign", "--verify", "--deep", "--strict", str(app)],
                check=True,
            )
        print(
            f"PASS {OLD} -> {NEW} at {current}, PID {new_process.pid}, "
            f"SHA256 {new_hash}; workspace probe survived",
        )
    finally:
        sentinel.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
