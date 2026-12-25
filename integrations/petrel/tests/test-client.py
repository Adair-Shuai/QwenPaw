"""Windows interop smoke test with the production transport on both sides."""

import sys
from pathlib import Path
from windows_host import test_server


def main():
    root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(root.parents[1] / "plugins" / "bundle"))
    from petrel import client

    with test_server(client):
        info = client.request("project.info", {})
        assert info["ok"] and info["result"]["name"] == "试验工程 A", info
        token = info["project"]
        assert token == "session-1", info
        err = client.request("wells.logs", {"well_id": "井甲"}, token)
        assert not err["ok"] and err["error"] == {
            "code": "NOT_FOUND",
            "target": "井甲",
            "message": "未找到指定井",
        }, err
        stale = client.request("project.info", {}, "session-2")
        assert not stale["ok"] and stale["error"]["code"] == "PROJECT_MISMATCH", stale
        again = client.request("project.info", {}, token)
        assert again["ok"] and again["result"] == info["result"], again
    print(
        "PASS Python / C# named pipe, actual PID verification, UTF-8, errors and reconnect"
    )


if __name__ == "__main__":
    main()
