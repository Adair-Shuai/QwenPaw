"""Compare an exported command inventory with nonexecuting plans and a small
set of availability checks in an explicitly selected blank test project.
Never invoke a Petrel command or switch hosts. No project credentials in output.
"""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

BASE = "http://127.0.0.1:5173/api/petrel/"
SAMPLE = (
    "HelpAbout",
    "ViewWorkflow",
    "ViewSeismic",
    "WellShowPipe",
    "WelltopsShowZoneIcons",
    "HorizonShowInput",
    "WindowSettings",
    "FaciesEditVisible",
    "GridPlayStop",
    "Slb.Petrel.ResEng.Commands.ShowSummaryCases",
    "Slb.P4P.Simulation.ViewAll",
)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("Local Petrel API must not redirect")


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def inspect(pid, catalog, output):
    check(
        pid > 0 and not output.exists(),
        "Choose an explicit PID and a fresh report file",
    )
    wire = build_opener(ProxyHandler({}), NoRedirect())
    raw = catalog.read_bytes()
    original = json.loads(raw.decode("utf-8-sig"))
    ids = original["commands"]
    check(
        original["bridge"]["pid"] == pid
        and original["read_only"] is True
        and original["dirty_before"] is False
        and original["dirty_after"] is False,
        "Mismatched inventory",
    )
    check(
        len(ids) == len(set(ids)) == original["command_count"]
        and 0 < len(ids) <= 100000,
        "Empty or ambiguous command inventory",
    )
    check(all(isinstance(k, str) and k for k in ids), "Invalid command IDs")

    def api(path, steps=None, token=None):
        if path == "connection":
            check(not steps and not token, "Unexpected connection parameters")
            body = None
        elif path == "plan":
            check(
                not token and steps and all(s["op"] == "commands.check" for s in steps),
                "Planning only",
            )
            body = {"steps": steps}
        else:
            check(
                path == "execute" and token and len(steps) == 1,
                "Only one read at a time",
            )
            op = steps[0]["op"]
            check(
                op == "commands.list"
                or (
                    op == "commands.check"
                    and steps[0]["params"]["command_id"] in SAMPLE
                ),
                "Unapproved live operation",
            )
            body = {"read_only": True, "project": token, "steps": steps}
        req = Request(
            BASE + path,
            data=None if body is None else json.dumps(body).encode(),
            headers={
                "X-Agent-Id": "default",
                "X-Petrel-Studio": "1",
                "X-Petrel-Pid": str(pid),
                "Content-Type": "application/json",
            },
        )
        with wire.open(req, timeout=40) as reply:
            return json.load(reply)

    def session():
        state = api("connection")
        info = state.get("result") or {}
        check(
            state.get("ok")
            and state.get("project")
            and state["bridge"] == original["bridge"]
            and info.get("open") is True
            and info.get("unnamed") is True
            and info.get("dirty") is False
            and info.get("project_file_present") is False,
            "Test session has changed",
        )
        return state["project"]

    token = session()

    def read(op, params):
        reply = api("execute", [{"op": op, "params": params}], token)
        check(
            reply.get("ok") is True
            and reply.get("requires_confirmation") is False
            and len(reply["steps"]) == 1,
            "A read failed for " + op,
        )
        step = reply["steps"][0]
        check(step.get("ok") and step["op"] == op, "Unexpected read response")
        return step["result"]

    current = []
    for offset in range(0, len(ids), 200):
        batch = read("commands.list", {"offset": offset, "limit": 200})
        current.extend(c["id"] for c in batch["items"])
        check(batch["has_more"] == (len(current) < len(ids)), "Changed pagination")
    check(
        current == ids and session() == token,
        "Registered commands or selected project changed",
    )
    plans = []
    rejected = []

    def plan(names):
        steps = [{"op": "commands.check", "params": {"command_id": k}} for k in names]
        result = api("plan", steps)
        if not result.get("ok"):
            if len(names) > 1:
                pivot = len(names) // 2
                plan(names[:pivot])
                plan(names[pivot:])
            else:
                problem = result["error"]
                check(
                    (
                        problem["code"] == "INVALID_ARGUMENT"
                        or (
                            problem["code"] == "COMMAND_UNSAFE_PROBE"
                            and problem["target"] == names[0]
                            and problem["submitted"] is False
                            and problem["retryable"] is False
                        )
                    )
                    and "command_id" in problem["errors"]
                    and result["executed"] is False,
                    "Unexplained planning failure",
                )
                rejected.append(
                    {
                        "id": names[0],
                        "code": problem["code"],
                        "reason": problem["errors"]["command_id"],
                    }
                )
            return
        check(
            result["steps"] == steps
            and result["executed"] is False
            and result["requires_confirmation"] is False,
            "Only exact nonexecuting check plans allowed",
        )
        plans.extend(names)

    for i in range(0, len(ids), 40):
        plan(ids[i : i + 40])
    check(
        set(plans).union(r["id"] for r in rejected) == set(ids), "Incomplete coverage"
    )
    print(
        "IDs",
        len(ids),
        "accepted check plans",
        len(plans),
        "invalid",
        len(rejected),
        flush=True,
    )
    sample = []
    for key in SAMPLE:
        if key not in plans:
            continue
        check(session() == token, "Host changed")
        result = read("commands.check", {"command_id": key})
        check(
            result["command_id"] == key
            and result["invoked"] is False
            and result["verified"] is True,
            "Unexpected command check result",
        )
        sample.append(
            {
                k: result[k]
                for k in ("command_id", "enabled", "supported", "invoked", "verified")
            }
        )
        print(key, result["enabled"], result["supported"], flush=True)
    check(session() == token, "Test project changed during inspection")
    report = {
        "bridge": original["bridge"],
        "catalog_sha256": hashlib.sha256(raw).hexdigest(),
        "inventory_matched": True,
        "total": len(ids),
        "planned": len(plans),
        "rejected": rejected,
        "checks": sample,
        "read_only": True,
        "invoked": False,
        "dirty_before": False,
        "dirty_after": False,
    }
    with output.open("x", encoding="utf-8") as out:
        json.dump(report, out, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pid", type=int, required=True)
    parser.add_argument("--catalog", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    inspect(args.pid, args.catalog, args.output)
