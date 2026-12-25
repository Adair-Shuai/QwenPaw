"""Host-side TSV parser acceptance with a real Petrel process before opening a project.

This negative test intentionally requires a NO_PROJECT result for correct inputs.
No project, transaction, UI action, write API, or argument package is requested.
It must never serve as evidence of successful project import.
"""

import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[3]))
from plugins.bundle.petrel import client, geology


def require(valid, message):
    if not valid:
        raise ValueError(message)


def run(pid, batch, agent):
    require(
        pid > 0 and os.environ.get("UGSCI_PETREL_PID") == str(pid),
        "Explicit test PID required",
    )
    mode = (
        "bridge.info",
        "project.info",
        "steps.list",
        "commands.list",
        "geology.check",
    )

    def ask(operation, **params):
        require(
            operation in mode and not client.OPERATIONS[operation].mutation,
            "Read-only ops only",
        )
        reply = client.request(operation, params)
        if operation != "geology.check":
            require(
                reply["ok"] and reply["project"] == "",
                f"{operation}: {reply.get('error', {}).get('code', 'project open')}",
            )
            return reply["result"]
        require(not reply["ok"], "Closed project must not pass handoff")
        return reply["error"]["code"]

    def state():
        live = ask("bridge.info")
        require(
            live["pid"] == pid
            and live["version"] in ("1.2.0", "1.2.1", "1.3.0", "1.4.0")
            and live["protocol"] == 1,
            "Unexpected bridge",
        )
        require(ask("project.info") == {"open": False}, "A project is open")
        return live

    bridge = state()
    meta = geology._read(batch / "run.json")
    dataset = meta["dataset"]
    folder = geology._folder(agent, dataset)
    require(
        batch.resolve(strict=True)
        == (folder / "runs" / meta["run_id"]).resolve(strict=True),
        "Use the registered export",
    )
    records = []
    with geology._lock(folder):
        origin = geology._read(folder / "source.json")
        source = geology._directory(origin["path"])
        geology._audit(origin, source, True)
        actual, path = geology._previous(
            folder, origin, {dataset: meta["run_id"]}, geology.STAGES
        )
        require(
            actual == meta
            and path.resolve() == batch.resolve()
            and meta["stage"] == "export",
            "Run mismatch",
        )
        qc = geology._read(path / "qc.json")
        require(qc["passed"] and qc["inverted_cells"] == 0, "QC gate")
        for stage in ("surfaces", "wells", "grid"):
            require(state() == bridge, "Session changed")
            fields, repaired = geology._stage_file(path, meta, stage, repair=False)
            require(not repaired, "Unexpected cache modification")
            good = fields["sha256"]
            bad = ("0" if good[0] != "0" else "1") + good[1:]
            mismatch = ask("geology.check", file=fields["file"], sha256=bad)
            require(
                mismatch == "GEOLOGY_HASH_MISMATCH",
                "Negative digest control " + stage + " " + mismatch,
            )
            rejected = ask("geology.check", **fields)
            require(
                rejected == "NO_PROJECT",
                "Did not reach project check " + stage + " " + rejected,
            )
            require(state() == bridge, "Session changed")
            records.append(
                {
                    "stage": stage,
                    "sha256": good,
                    "wrong_digest": mismatch,
                    "correct_digest": rejected,
                }
            )
            print(stage, mismatch, rejected, flush=True)
        geology._audit(origin, source, True)

    def ids(op):
        result = []
        for n in range(0, 100000, 200):
            page = ask(op, offset=n, limit=200)
            result.extend(item["id"] for item in page["items"])
            if not page["has_more"]:
                return sorted(result)
        raise ValueError("Too many results")

    steps = ids("steps.list")
    commands = ids("commands.list")
    require(
        len(set(steps)) == len(steps) == 60 and commands, "Host metadata unavailable"
    )
    require(state() == bridge, "Session changed")

    def digest(items):
        return hashlib.sha256(
            json.dumps(items, ensure_ascii=False, separators=(",", ":")).encode()
        ).hexdigest()

    return {
        "bridge": bridge,
        "project_open": False,
        "read_only": True,
        "imported": False,
        "operations": list(mode),
        "run_id": meta["run_id"],
        "checks": records,
        "step_count": len(steps),
        "step_digest": digest(steps),
        "command_count": len(commands),
        "distinct_commands": len(set(commands)),
        "command_digest": digest(commands),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pid", type=int, required=True)
    parser.add_argument("--agent", default="default")
    parser.add_argument("--batch", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    opts = parser.parse_args()
    require(
        not opts.output.exists()
        and not opts.output.resolve().is_relative_to(opts.batch.resolve()),
        "Specify a fresh report path",
    )
    result = run(opts.pid, opts.batch, opts.agent)
    with opts.output.open("x", encoding="utf8") as dest:
        json.dump(result, dest, indent=2, allow_nan=False)
    print(
        "Host parser controls, no project",
        result["step_count"],
        result["command_count"],
    )
