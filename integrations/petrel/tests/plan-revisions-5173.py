"""Check real AI plans and revisions on 5173. Never dispatch or save a draft.

Supply the registered D3–D4 workflow (64 x 72 x 8, IDW, 8 neighbors) and
its matching reference run.json. The test calls only the local planning
route. The configured model receives general instructions and public
parameters. No user-provided prose is read as a prompt.
"""

import argparse
import hashlib
import json
import re
import time
from dataclasses import dataclass
from pathlib import Path
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

STAGES = [
    "wells",
    "trajectories",
    "logs",
    "surfaces",
    "constraints",
    "grid",
    "properties",
    "qc",
    "export",
]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("The local endpoint must not redirect.")


@dataclass
class Case:
    tag: str
    prompt: str
    length: int
    points: list
    restart: int | None
    values: dict
    previous: int = 9
    prior: tuple = (8, 9)


CASES = [
    Case(
        "well-logs-faults",
        "从井头开始完整地质建模并导出。使用 64×72×8 网格，"
        "井轨迹按最大偏差 1 厘米加密。质检和导出前各暂停。"
        "准备好后续的 Petrel 井分层、测井曲线与原生断层解释交接。",
        9,
        [8, 9],
        None,
        {"nx": 64, "ny": 72, "nz": 8, "well_tolerance_m": 0.01},
        0,
        (),
    ),
    Case(
        "faults-only",
        "从井头开始完整地质建模，准备好后续 Petrel 原生断层解释。"
        "只需要基础三组和断层解释。保留井轨迹导出的 5 米分箱。导出前暂停。",
        9,
        [9],
        None,
        {"well_tolerance_m": 0.0},
        0,
        (),
    ),
    Case(
        "add-stop",
        "只把邻点数改为 6，其他参数保持不变。保留当前断点，在第 7 步前再暂停。",
        9,
        [7, 8, 9],
        7,
        {"neighbors": 6},
    ),
    Case(
        "short",
        "只把邻点数改为 6，前面步骤不变，保留第 7 步前的断点。",
        7,
        [7],
        7,
        {"neighbors": 6},
        7,
        (7,),
    ),
    Case(
        "extend",
        "保留现有步骤和断点，补上质检，在质检前暂停，不要导出。",
        8,
        [7, 8],
        None,
        {},
        7,
        (7,),
    ),
    Case(
        "tie",
        "请把井点校正半径固定为 1.2 公里。其他参数不变，去掉质检前的断点。",
        9,
        [9],
        4,
        {"tie_radius": 1200, "auto_tie": False},
    ),
    Case(
        "new",
        "请从井头开始完整建模，D2 到 D5 多砂组，保留中间顶面，平面网格 56×60，总层数 12，用 IDW，邻点数 6，同层搜索半径 1.5 公里，至少 3 口井，质检和导出前各设断点。请导出 MAPAXES 格式的 GRDECL，井轨迹导出偏差控制在 1 厘米。",
        9,
        [8, 9],
        None,
        {
            "top": "d2-1",
            "base": "d5-1",
            "honor_intermediate": True,
            "nx": 56,
            "ny": 60,
            "nz": 12,
            "estimator": "idw",
            "neighbors": 6,
            "min_wells": 3,
            "same_k_radius_m": 1500,
            "mapaxes": True,
            "well_tolerance_m": 0.01,
        },
        0,
        (),
    ),
    Case(
        "edit-grid",
        "只修改平面网格，NX=55，NY=66，其他设置都不变。",
        9,
        [8, 9],
        4,
        {"nx": 55, "ny": 66},
    ),
    Case(
        "drop-exports", "保留到第 6 步为止，在生成网格前设一个断点。", 6, [6], None, {}
    ),
    Case(
        "early", "先检查输入，只做前 3 步，在第 3 步前暂停。", 3, [3], None, {}, 0, ()
    ),
    Case(
        "take-stop",
        "其他设置保持不变，只在属性赋值和质检之前设断点。",
        9,
        [7, 8],
        None,
        {},
    ),
    Case(
        "triple",
        "保留原断点，另外在第 2、4、7 步之前各加一个断点。",
        9,
        [2, 4, 7, 8, 9],
        None,
        {},
    ),
    Case(
        "no-stop",
        "不要改现有断点，只把同层搜索半径调成1.5公里，至少3口井，其他参数保持不变。",
        9,
        [8, 9],
        7,
        {"same_k_radius_m": 1500, "min_wells": 3},
    ),
    Case(
        "rename",
        "现在只想改批次名为 CaseA，其余设置保留。",
        9,
        [8, 9],
        9,
        {"batch_name": "CaseA"},
    ),
    Case(
        "change-before", "只在第7步执行前设置断点，其他断点全部取消。", 9, [7], None, {}
    ),
    Case(
        "just-stops",
        "保持当前9步和参数，去掉第八步断点，第七步前再停一下。",
        9,
        [7, 9],
        None,
        {},
    ),
    Case(
        "subgoal",
        "只做井头、轨迹、测井整理，第三步前暂停，不要生成网格，也不导出。",
        3,
        [3],
        None,
        {},
        0,
        (),
    ),
    Case("remove-end", "其余参数与断点不动，去掉最后一步导出。", 8, [8], None, {}),
    Case(
        "dims",
        "平面网格改为72×64，地层改成 D1 到 D5，保留中间面，总层数 16，其他参数不变。",
        9,
        [8, 9],
        4,
        {
            "nx": 72,
            "ny": 64,
            "top": "d1-1",
            "base": "d5-1",
            "honor_intermediate": True,
            "nz": 16,
        },
    ),
]


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def require(condition, detail):
    if not condition:
        raise ValueError(detail)


def validate(case, reply, dataset, run):
    require(reply.get("ok") is True, reply.get("error", {}).get("code", "no plan"))
    require(reply["mode"] == "ai" and reply["executed"] is False, "mode")
    steps = reply["steps"]
    expected = ["geology." + key for key in STAGES[: case.length]]
    require([s["op"] for s in steps] == expected, "steps")
    require(reply["breakpoints"] == case.points, "breakpoints")
    require(reply["restart_at"] == case.restart, "restart_at")
    require(reply["previous_count"] == case.previous, "previous_count")
    if case.previous:
        require(reply["basis_run"] == run, "basis_run")
        diff = {c["field"]: c["after"] for c in reply["changes"]}
        require(diff == case.values and len(diff) == len(reply["changes"]), "diff")
    values = {}
    for i, step in enumerate(steps):
        params = step["params"]
        require(params["dataset"] == dataset, "dataset")
        if i and case.previous:
            require(params["checkpoint"] == run, "checkpoint")
        values.update(params)
    for field, value in case.values.items():
        require(values[field] == value, "value " + field)
    require(1 <= reply["attempts"] <= 3 and reply["model"], "provider")


def check(args):
    doc, ref = read(args.document), read(args.reference)
    dataset, run = ref["dataset"], ref["run_id"]
    require(re.fullmatch("geo-[0-9a-f]{16}", dataset), "unknown dataset")
    require(
        re.fullmatch("[0-9a-f]{16}", run) and ref["stage"] == "export",
        "missing reference",
    )
    require(
        [s["op"] for s in doc["steps"]] == ["geology." + s for s in STAGES],
        "baseline steps",
    )
    require(
        all(s["params"]["dataset"] == dataset for s in doc["steps"]), "baseline dataset"
    )
    settings = {k: v for s in doc["steps"] for k, v in s["params"].items()}
    require(
        [settings[k] for k in ("top", "base", "nx", "ny", "nz", "neighbors")]
        == ["d3-1", "d4-1", 64, 72, 8, 8],
        "baseline parameters",
    )
    opener = build_opener(NoRedirect(), ProxyHandler({}))
    endpoint = "http://127.0.0.1:5173/api/petrel/model/plan"
    headers = {
        "X-Agent-Id": "default",
        "X-Petrel-Studio": "1",
        "Content-Type": "application/json",
    }
    args.output.mkdir(parents=True, exist_ok=False)
    before = sha(args.reference)
    results = []
    for case in CASES:
        body = {"mode": "ai", "dataset": dataset, "prompt": case.prompt}
        if case.previous:
            body.update(
                previous=doc["steps"][: case.previous],
                previous_breakpoints=case.prior,
                basis_run=run,
            )
        request = Request(
            endpoint, data=json.dumps(body).encode("ascii"), headers=headers
        )
        start = time.perf_counter()
        with opener.open(request, timeout=370) as response:
            reply = json.load(response)
        error = ""
        try:
            validate(case, reply, dataset, run)
        except (ValueError, KeyError, TypeError) as exc:
            error = str(exc)[:140]
        record = {
            "name": case.tag,
            "passed": not error,
            "error": error,
            "seconds": round(time.perf_counter() - start, 2),
            "length": len(reply.get("steps", [])),
            "prompt": case.prompt,
            "fields": case.values,
            "points": reply.get("breakpoints"),
            "restart": reply.get("restart_at"),
            "model": reply.get("model"),
            "attempts": reply.get("attempts"),
            "executed": reply.get("executed"),
        }
        results.append(record)
        print(
            case.tag,
            error or "OK",
            record["length"],
            record["points"],
            record["attempts"],
            flush=True,
        )
        with (args.output / (case.tag + ".json")).open("x", encoding="utf-8") as file:
            json.dump(
                {"expected": vars(case), "response": reply},
                file,
                indent=2,
                ensure_ascii=False,
            )
    require(sha(args.reference) == before, "reference changed")
    with (args.output / "verified.json").open("x", encoding="utf-8") as file:
        json.dump(
            {
                "reference_sha256": before,
                "document_sha256": sha(args.document),
                "endpoint": "model/plan",
                "cases": results,
            },
            file,
            ensure_ascii=False,
            indent=2,
        )
    require(all(r["passed"] for r in results), "see failed cases")
    print(
        "PASS", len(results), "AI plans and revisions, no execution or project access"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("document", "reference", "output"):
        parser.add_argument("--" + option, required=True, type=Path)
    check(parser.parse_args())
