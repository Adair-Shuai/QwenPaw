"""Require an explicitly selected clean, unnamed host for live UI read tests."""

from urllib.parse import urlsplit

from playwright.sync_api import expect

HOST = "http://127.0.0.1:5173"


def clean_session(page, pid):
    if type(pid) is not int or pid <= 0:
        raise ValueError("Specify the blank test project's positive PID")
    reply = page.request.get(
        HOST + "/api/petrel/connection",
        headers={
            "X-Agent-Id": "default",
            "X-Petrel-Studio": "1",
            "X-Petrel-Pid": str(pid),
        },
        max_redirects=0,
    )
    if not reply.ok:
        raise RuntimeError("No connection to the requested test instance")
    data = reply.json()
    info = data.get("result") or {}
    if (
        data.get("ok") is not True
        or (data.get("bridge") or {}).get("pid") != pid
        or not data.get("project")
        or info.get("open") is not True
        or info.get("unnamed") is not True
        or info.get("dirty") is not False
        or info.get("project_file_present") is not False
    ):
        raise RuntimeError("Only the chosen, unnamed, unmodified instance is allowed")
    return data


def select_instance(panel, pid):
    """Use the actual picker. Do not inject a PID into the workbench request."""
    picker = panel.get_by_label("Petrel 实例 PID", exact=True)
    expect(picker).to_be_visible(timeout=30000)
    if picker.input_value() != str(pid):
        picker.select_option(str(pid))
    expect(picker).to_have_value(str(pid))
    expect(panel.locator(".pt-status.on")).to_be_visible(timeout=30000)


def block_other_host(route, pid, errors):
    request = route.request
    url = urlsplit(request.url)
    if url.path not in ("/api/petrel/connection", "/api/petrel/execute"):
        return False
    if not pid and url.path.endswith("/connection"):
        # A single instance can be auto-selected even in a purely offline test.
        route.abort()
        return True
    if (
        not pid
        or (url.scheme, url.netloc) != ("http", "127.0.0.1:5173")
        or request.headers.get("x-petrel-pid") != str(pid)
    ):
        errors.append("Rejected unpinned or wrong-instance request")
        route.abort()
        return True
    return False
