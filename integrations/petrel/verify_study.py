"""Check the private Petrel study in place with Python 3.10+, no external dependencies.

Read-only. Does not import extension code or load the project. Call with the
delivery directory or place this script next to SHA256SUMS. Pass --source only
to compare the original source tree with its pre-run fingerprint.
"""

import argparse
import hashlib
import itertools
import json
import math
import re
import stat
import sys
from pathlib import Path
from xml.etree import ElementTree
from zipfile import BadZipFile, ZipFile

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
EXPORTS = {
    "model.grdecl",
    "properties.csv",
    "ties.csv",
    "ocean.tsv",
    "ocean_wells.tsv",
    "ocean_grid.tsv",
}
RUN_FILES = {s + ".json" for s in STAGES} | {s + ".npz" for s in STAGES[:7]} | EXPORTS
MANIFEST = "SHA256SUMS"
VERSION = "1.9.0"
BRIDGE = "1.2.0"
UI = "检查/5173-" + VERSION
COMBINED_UI = "检查/5173-1.6.2"
COMBINED_ZIP = "检查/早期验证/1.6.2/安装包/petrel-1.6.2.zip"
RESUME = "检查/5173-1.6.4/区间复用/"
OCEAN_LOG = f"检查/Ocean离线验证-{BRIDGE}-十三批.log"
REPLAY = "检查/安装包全量复算-" + VERSION
# Keep the original desktop test and its exact build together.
BASELINE = f"检查/早期验证/{VERSION}/安装包/"
ZIP = BASELINE + "petrel-" + VERSION + ".zip"
PIPE = BASELINE + "UGSci.PetrelBridge.pip"
RELEASE = "1.9.2"
RELEASE_BASE = f"检查/早期验证/{RELEASE}/安装包/"
RELEASE_ZIP = RELEASE_BASE + "petrel-" + RELEASE + ".zip"
RELEASE_PIPE = RELEASE_BASE + "UGSci.PetrelBridge.pip"
CURRENT = "1.11.0"
DESKTOP_BASE = f"检查/早期验证/{CURRENT}/安装包/"
CURRENT_ZIP = DESKTOP_BASE + f"petrel-{CURRENT}.zip"
CURRENT_PIPE = "安装包/UGSci.PetrelBridge.pip"
CURRENT_UI = f"检查/5173-{CURRENT}/"
CURRENT_REPEAT = f"检查/重复复算-{CURRENT}/"
CURRENT_DLL = "32c237dcb92cd87906a06b2761021d3066f083c3573fc46c5e3a1dc958a3f369"
CURRENT_WEB = "ce529b7e2bfcff451ddba90131e5ae9afbd9c665521e60b0cfa4ad896e6fbc19"
RELEASE_UI = "检查/5173-" + RELEASE + "/"
RELEASE_AI = RELEASE_UI + "AI建模与井分层交接/"
REPEAT = "检查/重复复算-" + RELEASE + "/"
# Preserve the originating batch and its native browser receipts.
FRESH = "检查/5173-1.8.2/RESQML/"
FULL = FRESH + "最新批次/"
LATEST = "AI-D3-D4-全程"
QA = "检查/RESQML/"
SAMPLES = {
    "00-D34-Latest": FULL,
    "01-D34-AI-1cm": "模型/AI-D3-D4-轨迹1cm/",
    "02-D25-AI-limited": "模型/AI-D2-D5-多砂组限距/",
    "03-D25-Resume": RESUME + "派生模型/",
    "04-D34-AI": "模型/AI-D3-D4/",
    "05-D34-Manual": "模型/手工-D3-D4/",
    "06-D34-Stepwise": "模型/逐节点搭建-D3-D4/",
    "07-D34-Alternative": "模型/AI-D3-D4-属性对照/",
    "08-D25-AI": "模型/AI-D2-D5/",
    "09-D15-AI": "模型/AI-D1-D5/",
    "10-D34-Limited": "模型/AI-D3-D4-同层限距/",
    "11-D34-Limited-Manual": "模型/手工-D3-D4-同层限距/",
    "12-D34-MAPAXES": "模型/AI-D3-D4-限距-MAPAXES/",
    "13-D34-Manual-MAPAXES": "模型/手工-D3-D4-限距-MAPAXES/",
    "14-D34-Manual-1cm": "模型/手工-D3-D4-轨迹1cm/",
}


def check(ok, why):
    if not ok:
        raise ValueError(why)


def read(p):
    return json.loads(p.read_text(encoding="utf-8-sig"))


def sha(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def regular(path):
    result = path.lstat()
    linked = getattr(result, "st_file_attributes", 0) & getattr(
        stat, "FILE_ATTRIBUTE_REPARSE_POINT", 1024
    )
    check(not linked and not stat.S_ISLNK(result.st_mode), "不读取链接或联接目录")
    return result


def files(base):
    def visit(p):
        mode = regular(p).st_mode
        if stat.S_ISDIR(mode):
            for child in p.iterdir():
                yield from visit(child)
        else:
            check(stat.S_ISREG(mode), "只支持普通文件")
            yield p.relative_to(base).as_posix(), p

    return dict(visit(base))


def source_digest(rows):
    h = hashlib.sha256()
    for rel, size, ticks, value in sorted(rows):
        payload = [rel, int(size), int(ticks), value.lower()]
        h.update(
            (
                json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
            ).encode("utf-8")
        )
    return h.hexdigest()


def check_source(path, info):
    indexed = files(path)
    check(len(indexed) == info["files"], "原始资料文件数量变化")
    rows = []
    for rel, p in indexed.items():
        before = regular(p)
        digest = sha(p)
        after = regular(p)
        check(
            (before.st_size, before.st_mtime_ns) == (after.st_size, after.st_mtime_ns),
            "源文件正在变化",
        )
        # The baseline was recorded via .NET LastWriteTimeUtc.Ticks, epoch 0001.
        ticks = after.st_mtime_ns // 100 + 621355968000000000
        rows.append((rel, after.st_size, ticks, digest))
    check(
        source_digest(rows) == info["tree_sha256"],
        "资料内容、文件名、大小或修改时间变化",
    )
    check(sum(r[1] for r in rows) == info["bytes"], "资料字节数变化")
    print(f"源目录一致，共 {len(rows)} 个文件")


def check_manifest(items):
    expected = {}
    for line in items[MANIFEST].read_text("utf-8-sig").splitlines():
        digest, sep, name = line.partition("  ")
        check(
            sep and re.fullmatch("[0-9a-f]{64}", digest) and name not in expected,
            "清单记录无效",
        )
        expected[name] = digest
    # No paths from an untrusted manifest are joined or opened.
    present = set(items) - {MANIFEST}
    check(len({s.casefold() for s in items}) == len(items), "同名文件冲突")
    changed = sorted(present.symmetric_difference(expected))
    check(not changed, f"清单与目录不一致，增减了 {len(changed)} 个文件。{changed[:2]}")
    for name, digest in expected.items():
        check(sha(items[name]) == digest, "文件摘要不一致  " + name)
    print(f"清单一致，共 {len(present)} 个文件")
    return expected


def check_models(items, digests):
    batches = {}
    for rel, file in items.items():
        if not re.fullmatch(r"模型/[^/]+/run\.json", rel):
            continue
        label = rel.split("/")[1]
        base = f"模型/{label}/"
        run = read(file)
        check(
            run["stage"] == "export" and set(run["hashes"]) == RUN_FILES,
            "模型阶段不完整  " + label,
        )
        for k, v in run["hashes"].items():
            check(digests[base + k] == v, "模型文件与运行记录不符  " + label + "/" + k)
        check(set(run["params"]) == set(STAGES), "阶段参数不全  " + label)
        parent = None
        for name in STAGES:
            stage = read(items[base + name + ".json"])
            check(
                stage["parent"] == parent
                and stage["stage"] == name
                and stage["params"] == run["params"][name],
                f"阶段参数或来源不匹配  {label}/{name}",
            )
            if name + ".npz" in RUN_FILES:
                check(stage["sha256"] == digests[base + name + ".npz"], "数组摘要错误")
            parent = digests[base + name + ".json"]
        qc = read(items[base + "qc.json"])
        check(
            qc["passed"] is True and qc["inverted_cells"] == 0,
            "模型质检记录异常  " + label,
        )
        active = qc["active_cells"]
        check(
            0 < active <= qc["total_cells"] and qc["pore_volume_m3"] > 0,
            "活动单元或体积无效",
        )
        proof = "检查/XTGeo/" + label
        if proof + ".json" in items:
            check_result = read(items[proof + ".json"])
        else:
            combo = read(items[proof + "-双版本对照.json"])
            check(combo["run_id"] == run["run_id"], "网格回读与模型不对应")
            check_result = combo["absolute"]
        check(
            check_result["checked"] is True and check_result["active"] == active,
            "回读与质检不符  " + label,
        )
        path = f"网格兼容/{label}/"
        proof = read(items[path + "precision.json"])
        original = run["hashes"]["model.grdecl"]
        shifted = run["params"]["export"].get("mapaxes", False)
        check(
            proof["source_deck_sha256"] == original
            and proof["run_id"] == run["run_id"],
            "原网格与精度复核不符",
        )
        for key in ("absolute", "mapaxes"):
            measurement = proof[key]["xtgeo"]
            source = shifted == (key == "mapaxes")
            expected = (
                original if source else digests[path + "model-" + key + ".grdecl"]
            )
            check(
                measurement["deck_sha256"] == expected
                and proof[key]["checked"] is True
                and measurement["nactive"] == active
                and proof[key]["group"] == check_result["group"]
                and (measurement["grdecl_origin_m"] is not None) == (key == "mapaxes"),
                "网格坐标系或标识不符  " + label + "/" + key,
            )
            for volume in ("bulk_volume_m3", "pore_volume_m3"):
                observed = abs(measurement[volume] / qc[volume] - 1)
                check(
                    math.isclose(
                        observed, measurement[volume + "_relative_error"], abs_tol=1e-12
                    ),
                    "读回体积误差与质检不符  " + label + "/" + key,
                )
        result = proof["mapaxes"]["xtgeo"]
        check(
            proof["mapaxes"]["volume_target_met"] is True,
            "局部坐标复核未达标",
        )
        for v in ("bulk", "pore"):
            check(
                abs(result[v + "_volume_m3_relative_error"]) < 1e-5,
                "局部坐标体积复核超出阈值",
            )
        batches[label] = (run, active, {k: run["hashes"][k] for k in EXPORTS})
    check(
        len(batches) == 13 and len({v[0]["run_id"] for v in batches.values()}) == 13,
        "需有十三个不同批次",
    )
    check(
        len({(v[0]["dataset"], v[0]["fingerprint"]) for v in batches.values()}) == 1,
        "批次资料来源不一致",
    )
    for suffix in ("", "-同层限距", "-限距-MAPAXES", "-轨迹1cm"):
        check(
            batches["AI-D3-D4" + suffix][2] == batches["手工-D3-D4" + suffix][2],
            "手工与 AI 文件不同",
        )
    check(
        batches["逐节点搭建-D3-D4"][2] == batches["AI-D3-D4"][2], "逐节点与 AI 文件不同"
    )
    print(
        f"批次 {len(batches)} 个，逐项核实 {len(batches) * len(RUN_FILES)} 份记录、网格回读以及手工和 AI 导出对照"
    )
    return batches


def check_replay(items, digests, batches):
    with ZipFile(items[ZIP]) as z:
        meta = json.loads(z.read("plugin.json"))
        check(meta["version"] == VERSION, "扩展版本不符")
    with ZipFile(items[PIPE]) as z:
        check(
            len(z.namelist()) == 3
            and set(z.namelist())
            == {
                "Plugin.xml",
                "UGSci.PetrelBridge.dll",
                "UGSci.PetrelBridge_Manifest.xml",
            }
            and z.getinfo("Plugin.xml").file_size < 65536
            and z.getinfo("UGSci.PetrelBridge.dll").file_size in range(1024, 8 << 20)
            and z.getinfo("UGSci.PetrelBridge_Manifest.xml").file_size < 1 << 20
            and z.testzip() is None,
            "Ocean 端安装包清单或内容错误",
        )
        plugin = ElementTree.fromstring(z.read("Plugin.xml"))
        check(
            plugin.findtext("Plugin/PluginId") == f"://UGSci.PetrelBridge/{BRIDGE}.0",
            "Ocean 端版本不符",
        )
    workflows = {}
    for rel, file in items.items():
        if not re.fullmatch(r"流程/[^/]+\.json", rel):
            continue
        doc = read(file)
        check(
            doc["name"] == file.stem and file.stem not in workflows, "流程名重复或不符"
        )
        workflows[file.stem] = (doc, digests[rel])
    used = set()
    latest = read(items[FULL + "run.json"])
    reference, count, results = batches["AI-D3-D4-轨迹1cm"]
    check(
        latest["run_id"] not in {b[0]["run_id"] for b in batches.values()}
        and latest["derived_from"] is None
        and latest["stage"] == "export"
        and all(
            latest[k] == reference[k]
            for k in ("dataset", "fingerprint", "params", "hashes")
        )
        and latest["hashes"] == {k: digests[FULL + k] for k in RUN_FILES},
        "AI 从头运行的来源或 22 份产物不符合基准",
    )
    combined = {**batches, LATEST: (latest, count, results)}
    for label, (run, active, export) in combined.items():
        ref = REPLAY + "/" + label + ".json"
        if ref not in items:
            continue
        proof = read(items[ref])
        live = read(items[f"检查/流程复跑/{label}.json"])
        name = proof["name"]
        workflow, declared = workflows[name]
        check(name not in used and live["workflow"] == name, "复跑流程不对应")
        used.add(name)
        check(
            proof["zip_sha256"] == digests[ZIP] and proof["version"] == VERSION,
            "复算软件版本不符",
        )
        check(
            proof["document_sha256"] == declared
            and proof["reference_sha256"]
            == digests[(FULL if label == LATEST else f"模型/{label}/") + "run.json"],
            "运行记录与复算文件不符",
        )
        check(
            proof["reference_id"]
            == run["run_id"]
            == live["source"]
            != live["replayed"],
            "复跑批次编号不符",
        )
        check(
            proof["checkpoints_reused"] == 0
            and proof["inverted_cells"] == 0
            and proof["stages"] == STAGES,
            "复算阶段无效",
        )
        check(
            live["read_only"] is True and live["source_unchanged"] is True,
            "流程复跑保护状态异常",
        )
        check(live["breakpoints"] == workflow["breakpoints"], "断点设置与运行不符")
        check(
            live["stages"]
            == ["geology." + k for k in STAGES]
            == [s["op"] for s in workflow["steps"]],
            "流程阶段顺序不一致",
        )
        check(
            all(s["params"]["dataset"] == run["dataset"] for s in workflow["steps"]),
            "流程资料不符",
        )
        check(active == proof["active_cells"] == live["active"], "复算活动格不一致")
        check(
            proof["matched_exports"] == live["export_hashes"] == export,
            "未能复现六份产物  " + label,
        )
    check(used == set(workflows) and len(used) == 10, "需有十套流程及其复算记录")
    trace = read(items[FRESH + "断点执行.json"])
    last_name = trace["name"]
    flow = workflows[last_name][0]
    interactive = read(items[FRESH + "双版本导出.json"])
    plan = interactive["plan"]
    check(
        last_name == read(items[REPLAY + "/" + LATEST + ".json"])["name"]
        and flow["steps"] == plan["steps"]
        and trace["breakpoints"] == flow["breakpoints"] == plan["breakpoints"] == [8, 9]
        and all(not s["params"].get("checkpoint") for s in flow["steps"])
        and trace["steps"] == list(range(1, 10))
        and trace["run_id"] == latest["run_id"]
        and trace["compared"] == "AI-D3-D4-轨迹1cm"
        and trace["differences"] == {}
        and trace["read_only"] is True
        and plan["executed"] is False
        and plan["model"]
        and 1 <= plan["attempts"] <= 3,
        "全程 AI 草稿、断点或执行批次与回执不一致",
    )
    for path, members, sid in (
        (
            f"{UI}/流程库与结果链接.json",
            used - {last_name},
            batches["AI-D3-D4"][0]["run_id"],
        ),
        (FRESH + "十套流程.json", used, latest["run_id"]),
        (UI + "/十套流程.json", used, latest["run_id"]),
    ):
        library = read(items[path])
        check(
            set(library["workflows"]) == members
            and len(library["workflows"]) == len(members)
            and library["writes"] == 0
            and library["checkpoint"] == sid
            and library["plans"] == [9] * len(members) + [9, 3, 9, 3],
            "流程库浏览器核对与流程不一致",
        )
    plans = read(items[f"{UI}/AI编排回归.json"])
    check(
        plans["document_sha256"] in [v[1] for v in workflows.values()]
        and plans["reference_sha256"] == digests["模型/AI-D3-D4/run.json"]
        and plans["endpoint"] == "model/plan"
        and len(plans["cases"]) == 17
        and len({v["name"] for v in plans["cases"]}) == 17
        and all(
            v["passed"] is True and v["executed"] is False and 1 <= v["attempts"] <= 3
            for v in plans["cases"]
        ),
        "AI 编排测试不通过或与基准不符",
    )
    print(
        f"核实 {len(used)} 套流程，5173 复跑及空目录全量复算各 {len(used) * len(EXPORTS)} 份导出一致"
    )


def check_combined(items, digests, batches):
    # The original 5173 execution and its independent control predate the
    # latest replay. Bind them to their actual package, not the current ZIP.
    plan = read(items[f"{COMBINED_UI}/组合指令.json"])["response"]
    control = read(items[f"{COMBINED_UI}/组合试算.json"])
    live = read(items[f"{COMBINED_UI}/组合断点.json"])
    model = batches["AI-D2-D5-多砂组限距"][0]
    workflow = read(items["流程/" + live["name"] + ".json"])
    p = model["params"]
    check(
        plan["ok"]
        and plan["mode"] == "ai"
        and plan["executed"] is False
        and plan["steps"] == workflow["steps"]
        and plan["breakpoints"]
        == live["breakpoints"]
        == workflow["breakpoints"]
        == [8, 9]
        and live["steps"] == list(range(1, 10))
        and live["read_only"] is True
        and not live["differences"]
        and live["run_id"] == model["run_id"]
        and live["compared"] == control["run_id"] != model["run_id"]
        and control["hashes"] == model["hashes"]
        and control["zip"] == digests[COMBINED_ZIP],
        "综合案例的 AI 草稿、断点或独立试算不对应",
    )
    surf = p["surfaces"]
    check(
        (surf["top"], surf["base"], surf["nx"], surf["ny"], p["grid"]["nz"])
        == ("d2-1", "d5-1", 56, 60, 12)
        and surf["honor_intermediate"]
        and p["properties"]["same_k_radius_m"] == 1500
        and p["properties"]["min_wells"] == 3
        and p["properties"]["neighbors"] == 6
        and p["export"]["mapaxes"]
        and p["export"]["well_tolerance_m"] == 0.01,
        "综合案例的实际参数不符合要求",
    )
    print("核实多砂组限距、轨迹与坐标联合运行的两个断点和 22 份文件")


def check_resume(items, digests, batches):
    label = "AI-D2-D5-多砂组限距"
    old = batches[label][0]
    name = read(items[f"{COMBINED_UI}/组合断点.json"])["name"]
    original = read(items[f"流程/{name}.json"])["steps"]
    history = read(items[RESUME + "verified.json"])
    check(
        history["reloaded"] is True
        and history["project_writes"] == 0
        and history["local_steps"] == [7, 8, 9]
        and history["post_operations"] == ["model/plan", "plan", "debug"]
        and history["reference_sha256"] == digests[f"模型/{label}/run.json"]
        and history["document_sha256"] == digests[f"流程/{name}.json"]
        and history["range_sha256"] == digests[RESUME + "range.json"],
        "重载草稿的关联、执行区间或回执异常",
    )
    rounds = history["rounds"]
    stops = [3, 8, 9]
    changed = [
        [],
        [],
        [(7, "neighbors", 6, 7)],
        [(7, "neighbors", 7, 6)],
        [(9, "mapaxes", True, False)],
        [(7, "neighbors", 6, 7)],
        [(7, "neighbors", 7, 6)],
    ]
    check(len(rounds) == 7, "缺少 AI 修订记录")
    for idx, row in enumerate(rounds):
        check(
            row["round"] == idx + 1
            and row["executed"] is False
            and 1 <= row["attempts"] <= 3
            and row["model"]
            and row["pinned"] is (idx < 6)
            and row["steps"] == (3 if idx == 0 else 9)
            and row["previous_count"] == (3 if idx == 1 else 9)
            and row["breakpoints"] == ([3] if idx < 3 else stops)
            and row["restart_at"] == [None, None, 7, None, 9, 7, None][idx]
            and [
                (c["index"], c["field"], c["before"], c["after"])
                for c in row["changes"]
            ]
            == changed[idx],
            f"多轮编排的第 {idx + 1} 轮与预期的参数、断点或续算位置不符",
        )
    proof = read(items[RESUME + "range.json"])
    plan = read(items[RESUME + "workflow.json"])
    replay = read(items[RESUME + "replayed.json"])
    latest = read(items[UI + "/区间全量复算.json"])
    latest_draft = read(items[UI + "/多轮编排.json"])
    check(
        replay["version"] == "1.6.4"
        and replay["zip_sha256"]
        == digests["检查/早期验证/1.6.4/安装包/petrel-1.6.4.zip"]
        and latest["version"] == VERSION
        and latest["zip_sha256"] == digests[ZIP]
        and {**replay, "version": VERSION, "zip_sha256": digests[ZIP]} == latest
        and latest_draft["project_writes"] == 0
        and latest_draft["local_steps"] == []
        and latest_draft["post_operations"] == ["model/plan", "plan"]
        and latest_draft["reloaded"] is True
        and all(
            latest_draft[k] == history[k]
            for k in ("reference_sha256", "document_sha256")
        )
        and len(latest_draft["rounds"]) == 7
        and all(
            b["executed"] is False
            and 1 <= b["attempts"] <= 3
            and all(
                a[k] == b[k]
                for k in (
                    "round",
                    "prompt",
                    "previous_count",
                    "steps",
                    "changes",
                    "pinned",
                    "restart_at",
                    "breakpoints",
                )
            )
            for a, b in zip(history["rounds"], latest_draft["rounds"])
        ),
        "区间执行初版与现版编排或独立全量复算不符",
    )
    base = RESUME + "派生模型/"
    run = read(items[base + "run.json"])
    prefix = [s + t for s in STAGES[:6] for t in (".json", ".npz")]
    check(
        proof["indices"] == [7, 8, 9]
        and proof["breakpoints"] == [8, 9]
        and plan["breakpoints"] == stops
        and proof["run_id"] == replay["reference_id"] == run["run_id"] != old["run_id"]
        and proof["derived_from"] == run["derived_from"] == old["run_id"]
        and run["dataset"] == old["dataset"]
        and run["fingerprint"] == old["fingerprint"]
        and proof["run_sha256"]
        == replay["reference_sha256"]
        == digests[base + "run.json"]
        and proof["workflow_sha256"]
        == replay["document_sha256"]
        == digests[RESUME + "workflow.json"]
        and proof["reused"] == prefix
        and all(proof["hashes"][k] == old["hashes"][k] for k in prefix)
        and proof["hashes"]
        == run["hashes"]
        == {k: digests[base + k] for k in RUN_FILES}
        and [s["op"] for s in plan["steps"]] == ["geology." + s for s in STAGES],
        "派生批次、断点或前六步复用结果不一致",
    )
    for i, s in enumerate(STAGES):
        parameters = dict(old["params"][s])
        desired = dict(original[i]["params"])
        if i == 6:
            desired["neighbors"] = parameters["neighbors"] = 7
        if i == 8:
            desired["mapaxes"] = False
            del parameters["mapaxes"]
        if i:
            desired["checkpoint"] = old["run_id"]
        stage = read(items[base + s + ".json"])
        check(
            plan["steps"][i]["params"] == desired
            and run["params"][s] == stage["params"] == parameters
            and stage["parent"]
            == (proof["hashes"][STAGES[i - 1] + ".json"] if i else None)
            and (i >= 7 or stage["sha256"] == digests[base + s + ".npz"]),
            f"派生批次第 {i + 1} 步发生额外变化",
        )
    qc = read(items[base + "qc.json"])
    check(
        replay["checkpoints_reused"] == 0
        and replay["stages"] == STAGES
        and replay["matched_exports"] == {k: digests[base + k] for k in EXPORTS}
        and qc["passed"] is True
        and replay["inverted_cells"]
        == qc["inverted_cells"]
        == proof["inverted_cells"]
        == 0
        and replay["active_cells"] == qc["active_cells"] == proof["active_cells"] > 0,
        "区间运行与空目录全量复算不一致",
    )
    earlier = read(items[RESUME + "前一次分支记录.json"])
    frames = read(items[RESUME + "precision.json"])
    log = items[RESUME + "ocean.log"].read_text("utf-8-sig").splitlines()
    check(
        earlier["run_id"] != run["run_id"]
        and earlier["derived_from"] == old["run_id"]
        and earlier["params"] == run["params"]
        and earlier["hashes"] == run["hashes"]
        and frames["run_id"] == run["run_id"]
        and frames["source_deck_sha256"]
        == frames["absolute"]["xtgeo"]["deck_sha256"]
        == digests[base + "model.grdecl"]
        and frames["mapaxes"]["xtgeo"]["deck_sha256"]
        == digests[RESUME + "model-mapaxes.grdecl"]
        and frames["mapaxes"]["volume_target_met"] is True
        and all(
            frames[k]["checked"] is True
            and frames[k]["xtgeo"]["nactive"] == qc["active_cells"]
            for k in ("absolute", "mapaxes")
        ),
        "区间重复执行、坐标系或回读记录不一致",
    )
    check(
        len(log) == 4
        and re.fullmatch(r"Geology offline checks passed: [1-9]\d*", log[3])
        and all(
            log[i].startswith(k + ": ")
            and log[i].endswith("sha256=" + digests[base + k])
            for i, k in enumerate(("ocean.tsv", "ocean_wells.tsv", "ocean_grid.tsv"))
        ),
        "派生模型的 Ocean 核对文件不符",
    )
    print("核实七轮 AI 修订、草稿重载、区间 7–9 的两个断点及独立全量复算")


def check_exchange(items, digests, batches):
    lines = items[OCEAN_LOG].read_text(encoding="utf-8-sig").splitlines()
    check(len(lines) == len(batches) * 5 + 1, "Ocean 离线核对行数错误")
    done = set()
    count = 0
    for idx in range(0, len(lines) - 1, 5):
        label = lines[idx].removeprefix("[").removesuffix("]")
        check(label in batches and label not in done, "Ocean 批次重复或未知")
        done.add(label)
        run = batches[label][0]
        base = f"模型/{label}/"
        opts = run["params"]["export"]
        export = read(items[base + "export.json"])
        prefix = opts["batch_name"]
        token = f"Ocean-v1|{digests[base + 'properties.json']}|{prefix}|{opts['restore_prefix']}"
        if opts.get("well_tolerance_m"):
            token += f"|well_tolerance_m={opts['well_tolerance_m']}"
        group = hashlib.sha256(token.encode("ascii")).hexdigest()
        check(group == export["batch_sha256"], "交接标识与模型不一致  " + label)
        files = ("ocean.tsv", "ocean_wells.tsv", "ocean_grid.tsv")
        for off, (name, kind) in enumerate(zip(files, ("Map", "Wells", "Grid")), 1):
            line = lines[idx + off]
            check(
                line.startswith(name + ": ")
                and line.endswith("sha256=" + digests[base + name]),
                "离线核对的文件摘要不一致  " + label + "/" + name,
            )
            tag = f"{prefix}_{kind}_{group[:8]}"
            with items[base + name].open(encoding="utf-8") as f:
                head = f.readline(1024).rstrip("\r\n")
            check(
                head == f"UGSciPetrel\t1\t{tag}\t{group}"
                and export["batch_names"][kind] == tag,
                "交接文件的标识不匹配  " + label + "/" + name,
            )
        checks = re.fullmatch(r"Geology offline checks passed: (\d+)", lines[idx + 4])
        check(checks and int(checks[1]) > 0, "Ocean 离线核对记录格式无效")
        count += int(checks[1])
    check(
        lines[-1]
        == f"Total suites: {len(done)}  TSV: {3 * len(done)}  Checks: {count}",
        "Ocean 离线核对计数不符",
    )
    print(f"核实 {3 * len(done)} 份交接文件和 Ocean 解析器 {count} 项离线检查记录")


def check_holdouts(items, digests, batches):
    trial = read(items["检查/井控估计留出对照/results.json"])
    labels = {
        "AI-D3-D4",
        "AI-D3-D4-同层限距",
        "AI-D2-D5",
        "AI-D1-D5",
        "AI-D2-D5-多砂组限距",
    }
    cases = trial["cases"]
    check(
        set(cases) == labels and trial["scenarios_per_batch"] == 13,
        "留出批次或试验组数不符",
    )
    presets = [(0, [0, 0], 0)] + [
        (side, list(origin), buffer)
        for side, buffer in ((1000, 0), (2000, 0), (1000, 500))
        for origin in itertools.product((0, 0.5), repeat=2)
    ]
    for label, batch in cases.items():
        check(
            batch["run_sha256"] == digests[f"模型/{label}/run.json"]
            and batch["config"] == batches[label][0]["params"]["properties"]
            and [
                (r["block_size_m"], r["offset_fraction"], r["exclusion_buffer_m"])
                for r in batch["cases"]
            ]
            == presets,
            "留出对照的模型、参数或空间分组不匹配  " + label,
        )
    for field, method, sign in (
        ("poro", "k_median", -1),
        ("poro", "shrink", -1),
        ("lith", "k_vote", 1),
    ):
        for label, batch in cases.items():
            recorded = trial["improvement"][method][label]
            for metric in ("score", "equal_well"):
                for anchor in ("production", "simple"):
                    values = [row[field][metric] for row in batch["cases"]]
                    differences = [sign * (s[method] - s[anchor]) for s in values]
                    summary = recorded[metric + "_vs_" + anchor]
                    check(
                        all(math.isfinite(x) for x in differences)
                        and math.isclose(
                            differences[0], summary["whole"], abs_tol=1e-10
                        )
                        and sum(d > 1e-8 for d in differences[1:]) == summary["better"]
                        and sum(d < -1e-8 for d in differences[1:]) == summary["worse"]
                        and summary["better"] + summary["worse"] + summary["tied"]
                        == 12,
                        f"留出对照与原始分数不一致  {label}/{method}/{metric}/{anchor}",
                    )
    print("核实五批、65 组留井和空间留块的参数及汇总")


def check_support(items, digests, batches):
    root = "检查/逐井单位组合/"
    units = read(items[root + "插件复算.json"])
    experiment = read(items[root + "combinations.json"])
    cases = experiment["models"]
    wells = experiment["well_order"]
    headers = read(items["检查/井头交叉核对/headers-ok.json"])
    outlier = headers["head_outlier"]
    check(
        headers["run_sha256"] == digests[f"模型/{headers['run']}/run.json"]
        and len(wells) == len(set(wells)) == 3
        and experiment["source_and_model_file_stats_unchanged"] is True
        and experiment["all_uniform_checks_exact"] is True,
        "基础井头或单位试验记录不匹配",
    )
    groups = {"AI-D3-D4", "AI-D3-D4-同层限距", "AI-D2-D5", "AI-D1-D5"}
    check(
        units["scenarios_sha256"] == digests[root + "combinations.json"]
        and set(units["verified"]) == set(cases) == groups,
        "逐井组合核对与对照组不符",
    )
    scenarios = {"".join(t) for t in itertools.product("EPF", repeat=3)}
    effects = {"E": "exclude", "P": "percent", "F": "fraction"}
    for label in sorted(groups):
        ref = batches[label][0]
        expected = digests[f"模型/{label}/run.json"]
        base = read(items[f"模型/{label}/qc.json"])
        results = units["verified"][label]
        variant = cases[label]["variants"]
        check(
            results["run"] == ref["run_id"]
            and results["original"] == expected
            and len(results["comparisons"]) == len(scenarios)
            and set(results["comparisons"]) == set(variant) == scenarios,
            "逐井组合缺失或来源不符  " + label,
        )
        for code, result in variant.items():
            stats = result["metrics"]
            check(
                stats["qc_passed"] is True
                and stats["inverted_cells"] == 0
                and stats["pore_volume_m3"] > 0
                and stats["active_cells"] > 0
                and result["policies"]
                == {w: effects[c] for w, c in zip(wells, code, strict=True)},
                "逐井解释或质检结果异常  " + label + "/" + code,
            )
        check(
            len(results["rebuilt"]) == 2
            and {v["scenario"] for v in results["rebuilt"]} == {"PFE", "FEP"},
            "逐井组合完整复算数量错误",
        )
        for replay in results["rebuilt"]:
            model = variant[replay["scenario"]]["metrics"]
            check(
                replay["stages"] == STAGES
                and replay["active_cells"] == model["active_cells"]
                and math.isclose(
                    replay["pore_volume_m3"], model["pore_volume_m3"], rel_tol=1e-10
                ),
                "逐井组合复算统计不一致  " + label,
            )
        trials = read(items[f"检查/井头交叉核对/trial-{label}.json"])
        for mode in ("shift", "remove"):
            trial = trials[mode]
            qc = trial["trial_qc"]
            same = trial["identical_arrays"]
            check(
                trial["reference_sha256"] == expected
                and trial["source_run"] == ref["run_id"]
                and trial["well"] == outlier["well"]
                and trial["steps"] == STAGES
                and trial["exclude"] is (mode == "remove")
                and trial["delta_xy_m"]
                == (outlier["database_minus_primary_xy_m"] if mode == "shift" else None)
                and same["actnum"]
                and same["poro"]
                and same["lith"] is False
                and qc["passed"] is True
                and qc["inverted_cells"] == 0
                and qc["active_cells"] == base["active_cells"]
                and math.isclose(
                    qc["pore_volume_m3"], base["pore_volume_m3"], rel_tol=1e-10
                ),
                f"井头试验来源或结论不符  {label}/{mode}",
            )
    print("核实 108 组单位解释、8 次逐井完整复算和 8 次井头对照")


def check_sampling(items, digests, batches):
    base = "AI-D3-D4"
    original = batches[base][0]
    audit = read(items["检查/井轨迹独立复算/survey_audit.json"])
    trials = read(items["检查/井轨迹导出/metrics.json"])
    check(
        audit["model"] == trials["dataset"] == base
        and len(audit["model_files_sha256"]) == 8
        and trials["previous_tsv_match"] is True
        and trials["serial_stack_match"] is True,
        "井轨迹审查基准无效",
    )
    for mapping in (audit["model_files_sha256"], trials["hashes"]):
        for k, value in mapping.items():
            if k != "survey_sha256":
                check(value == digests[f"模型/{base}/{k}"], "井轨迹基准文件不符  " + k)
    target = trials["schemes"]["0.01+markers"]
    browser = "检查/5173-1.6.1/井轨迹导出/"
    evidence = read(items[browser + "verified.json"])
    proposal = evidence["cases"]["ai"]["assistant"]
    check(
        evidence["source"] == original["run_id"]
        and evidence["host_writes"] == 0
        and proposal["executed"] is False
        and proposal["restart_at"] == 9
        and proposal["changes"]
        == [{"index": 9, "field": "well_tolerance_m", "before": 0, "after": 0.01}],
        "1 厘米草稿的实际变更不符",
    )
    previous = None
    for mode, label in (("ai", "AI-D3-D4-轨迹1cm"), ("manual", "手工-D3-D4-轨迹1cm")):
        current = batches[label][0]
        event = evidence["cases"][mode]
        draft = read(items[browser + mode + "-validated.json"])
        check(
            previous is None
            or all(previous[key] == draft[key] for key in ("steps", "breakpoints")),
            "轨迹手工参数与 AI 参数不符",
        )
        previous = draft
        product = read(items[f"模型/{label}/export.json"])
        stats = product["well_station_qc"]
        check(
            event["run_id"] == current["run_id"]
            and event["hashes"] == current["hashes"]
            and current["derived_from"] == original["run_id"]
            and event["dispatches"] == [9]
            and event["unchanged"] == 18
            and current["params"]["export"]["well_tolerance_m"] == 0.01
            and event["stats"] == stats
            and stats["source_stations"] == audit["counts"]["computed"] == 682577
            and stats["markers"] == trials["markers"] == 405
            and product["well_stations"]
            == event["saved_stations"]
            == target["stations"]
            == 80570
            and items[f"模型/{label}/ocean_wells.tsv"].stat().st_size
            == target["bytes"],
            f"轨迹导出来源、参数或站数不符  {label}",
        )
        for field, key, maximum in (
            ("max_station_error_m", "linear_after_tsv", 0.01),
            ("max_marker_error_m", "linear_markers", 1e-6),
        ):
            check(
                0 <= stats[field] <= maximum
                and math.isclose(
                    stats[field], target["accuracy"][key]["distance_m"], abs_tol=1e-11
                ),
                f"轨迹误差与独立计算不符  {label}/{field}",
            )
    print("核实 682,577 个建模站、405 个分层点与 80,570 个导出站的对照记录")


BENCH = "检查/5173-1.12.0/"
BENCH_ZIP = "安装包/petrel-1.12.0.zip"
CATALOG = "本机接口索引/"
DESKTOP_CATALOG = f"检查/早期验证/{CURRENT}/" + CATALOG
DRAFTS = CATALOG + "节点草稿/"
CATALOG_LOG = UI + "/原生草稿导入.json"


def _check_catalog_version(items, digests, folder, receipt, release, bundle):
    """Join the on-disk API export, static viewer and browser round trip."""
    html = folder + "接口与步骤速查.html"
    proof = read(items[receipt])
    check(
        proof["sha256"] == digests[html]
        and proof["workbench"] is True
        and proof["executed"] is False
        and proof["catalog_network"] == 0,
        "接口速查离线检验或 5173 导入记录不一致",
    )
    payload = items[html].read_text(encoding="utf-8")
    _, tag, tail = payload.partition('type="application/json">')
    check(tag and "</script>" in tail, "接口速查缺少数据")
    view = json.loads(tail.partition("</script>")[0])
    tools_file = "Petrel-tools.json"
    api_file = "Petrel-Ocean-2022.2.tsv"
    raw = read(items[folder + tools_file])
    sources = [tools_file, api_file]
    if release in (CURRENT, "1.12.0"):
        sources.extend(["Petrel-live-catalog.json", "command-checks.json"])
    check(
        view["target"] == raw["target"] == "Petrel 2022.2"
        and view["version"] == release
        and view["inputs"] == {key: digests[folder + key] for key in sources},
        "速查版本或底层索引摘要不一致",
    )
    with ZipFile(items[bundle]) as z:
        names = json.loads(z.read("native_steps.json"))
    check(
        len(names) == len(set(names)) == 60
        and set(names)
        == raw["native_steps"].keys()
        == view["native"].keys()
        == proof["templates"].keys()
        and len(proof["direct"]) == len(set(proof["direct"])) == 16
        and set(proof["direct"]) <= set(names)
        and {k for k in items if k.startswith(DRAFTS)}
        == {DRAFTS + n + ".json" for n in names},
        "扩展、速查与已验证草稿的步骤登记不符",
    )
    tools = raw["tools"]
    check(
        sorted(tools) == sorted(proof["tools"]) == sorted(view["tools"])
        and len(tools) == 50
        and len({v["operation"] for v in tools.values() if v.get("operation")}) == 40,
        "工具清单或操作数不符",
    )
    for key, tool in tools.items():
        shown = view["tools"][key].copy()
        check(
            shown.pop("title", "") and shown == tool, "工具参数或确认策略不符  " + key
        )

    versions = {}
    types = {}
    count = 0
    with items[folder + api_file].open(encoding="utf-8-sig") as fp:
        for line in fp:
            asm, owner, kind, signature = line.rstrip("\r\n").split("\t")
            if kind == "Assembly":
                check(not owner and asm not in versions, "程序集版本记录重复")
                versions[asm] = signature
                continue
            count += 1
            if kind == "Type":
                check(owner and owner not in types and asm in versions, "类型登记不符")
                types[owner] = [asm, signature, []]
            else:
                check(types[owner][0] == asm, "成员的声明类型不符")
                types[owner][2].append([kind, signature])
    check(
        len(versions) == 40
        and versions == raw["assembly_versions"] == view["versions"]
        and count == view["count"] == 43472
        and len(types) == 5726
        and types == view["types"],
        "程序集版本、公开声明或类型数量不符",
    )
    for key in names:
        shown = view["native"][key].copy()
        direct = key in proof["direct"]
        check(
            ("inputs" in shown) == direct
            and isinstance(shown.pop("inputs", {}), dict)
            and shown.pop("title", "")
            and shown == raw["native_steps"][key]
            and shown["requires_session_check"] is True
            and shown["route"].endswith("." + key),
            "原生步骤参数或绑定不符  " + key,
        )
        origin = types[shown["group"]]
        prop = "Slb.Ocean.Petrel.Workflow." + shown["type"] + " " + key + " { get; }"
        check(
            origin[0] == shown["assembly"] and ["Property", prop] in origin[2],
            "原生步骤缺少对应的 Ocean 声明  " + key,
        )
        expected = {"name": key, "breakpoints": [1]}
        if direct:
            op, params = "steps.run", {"step": key, "parameters": {}}
        else:
            op, params = "workflows.run", {"workflow_id": "", "bindings": {}}
            expected["workflowSteps"] = {"1": key}
        expected["steps"] = [{"op": op, "params": params}]
        path = DRAFTS + key + ".json"
        check(
            read(items[path]) == expected and proof["templates"][key] == digests[path],
            "步骤草稿与实际导入的内容、断点或绑定不一致  " + key,
        )
    return view["tools"], view.get("host")


CATALOG_CURRENT_LOG = BENCH + "原生草稿导入.json"
COMMAND_OUT = BENCH + "原生与命令/"


def check_catalog(items, digests, _batches):
    earlier, _ = _check_catalog_version(
        items, digests, f"检查/早期验证/{VERSION}/" + CATALOG, CATALOG_LOG, VERSION, ZIP
    )
    desktop = _check_catalog_version(
        items,
        digests,
        DESKTOP_CATALOG,
        CURRENT_UI + "原生草稿导入.json",
        CURRENT,
        CURRENT_ZIP,
    )
    tools, host = _check_catalog_version(
        items, digests, CATALOG, CATALOG_CURRENT_LOG, "1.12.0", BENCH_ZIP
    )
    check(desktop == (tools, host), "桌面版与当前版的接口契约或实机命令索引不同")
    changed = {k for k in tools if earlier.get(k) != tools[k]}
    check(
        changed == {"petrel_geology_import", "petrel_geology_check"}
        and all(
            all(
                word in tools[key]["input_schema"]["properties"]["kind"]["description"]
                for word in ["tops", "logs", "faults"]
            )
            for key in changed
        ),
        "当前版交接工具的参数范围与索引不符",
    )
    check(host is not None, "速查页缺少命令目录")
    print(
        "核实三个版本索引的 43,472 项公开声明、50 个工具、60 份原生步骤草稿，未执行原生草稿"
    )


def check_command_catalog(items, digests, _batches):
    _check_commands(items, digests, DESKTOP_CATALOG, CURRENT_UI + "原生与命令/")
    _check_commands(items, digests, CATALOG, COMMAND_OUT)
    print(
        "复用同一份实机盘点，逐版核对 3,468 个命令、11 个上下文结果、3,466 份只读草稿及 14 份 5173 导入。未触发命令。"
    )


def _check_commands(items, digests, catalog, output):
    data = catalog + "Petrel-live-catalog.json"
    tested = catalog + "command-checks.json"
    html = catalog + "接口与步骤速查.html"
    payload = (
        items[html].read_text(encoding="utf-8").partition('type="application/json">')[2]
    )
    view = json.loads(payload.partition("</script>")[0])
    inv = read(items[data])
    receipt = read(items[tested])
    proof = read(items[output + "commands-verified.json"])
    cmds = inv["commands"]
    expected = {
        "pid": 78656,
        "hostVersion": "2022.2",
        "version": "1.2.0",
        "protocol": 1,
    }
    check(
        receipt["bridge"] == inv["bridge"] == expected
        and all(
            o["read_only"] is True and o["dirty_before"] is o["dirty_after"] is False
            for o in (inv, receipt)
        )
        and inv["stale_token_rejected"]
        is inv["workflow_inspected"]
        is receipt["inventory_matched"]
        is True
        and inv["inventory_counts"]
        == {
            k + ".list": int(k == "workflows")
            for k in ["wells", "grids", "surfaces", "cases", "workflows"]
        }
        and receipt["invoked"] is proof["invoked"] is False
        and proof["network"] == 0
        and proof["pages"] == 70
        and proof["host"] == receipt["catalog_sha256"] == digests[data]
        and proof["checks"] == digests[tested]
        and proof["catalog"] == digests[html],
        "命令目录、只读现场、浏览器记录或版本对不上",
    )
    check(
        inv["summary"] == {"bindable": 16, "native_inputs": 44}
        and inv["native_only_validation_refusals"] == 44
        and inv["native_steps"].keys() == view["native"].keys()
        and all(
            row["can_bind"] is ("inputs" in view["native"][name])
            for name, row in inv["native_steps"].items()
        ),
        "现场绑定能力与步骤表不符",
    )
    rejected = receipt["rejected"]
    checked = receipt["checks"]
    failures = {k for k in cmds if k.strip() != k}
    live = {entry["command_id"] for entry in checked}
    check(
        len(cmds) == len(set(cmds)) == inv["command_count"] == receipt["total"] == 3468
        and len(failures) == len(rejected) == 2
        and {x["id"] for x in rejected} == failures
        and all(
            x["code"] == "INVALID_ARGUMENT" and "首尾空格" in x["reason"]
            for x in rejected
        )
        and proof["blocked"] == sorted(failures)
        and len(live) == len(checked) == 11
        and all(
            row["invoked"] is False
            and row["verified"] is True
            and all(type(row[k]) is bool for k in ("enabled", "supported"))
            for row in checked
        ),
        "现场命令 ID、拒绝原因或上下文核对范围不符",
    )
    check(
        view["host"]
        == {
            "bridge": expected["version"],
            "commands": cmds,
            "checked": [
                {k: row[k] for k in ("command_id", "enabled", "supported")}
                for row in checked
            ],
            "rejected": [{k: row[k] for k in ("id", "reason")} for row in rejected],
        },
        "离线页未保留现场命令 ID 和核对结果",
    )
    plans = proof["downloads"]
    samples = proof["templates"]
    wb = proof["workbench"]
    check(
        len(plans) == receipt["planned"] == 3466
        and set(plans) == set(cmds) - failures
        and live <= set(samples) <= set(plans)
        and len(samples)
        == len(wb["loaded"])
        == len(set(wb["loaded"]))
        == wb["calls"]["plan"]
        == 14
        and set(wb["loaded"]) == set(samples)
        and set(wb["calls"])
        <= {"schema", "instances", "library", "connection", "plan", "datasets"},
        "只读检查草稿数量、下载或 5173 载入不符",
    )
    for i, name in enumerate(cmds, 1):
        if name in failures:
            continue
        draft = {
            "name": ("检查命令 · " + name)[:120],
            "steps": [{"op": "commands.check", "params": {"command_id": name}}],
            "breakpoints": [1],
        }
        raw = (json.dumps(draft, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
        check(
            hashlib.sha256(raw).hexdigest() == plans[name],
            "命令草稿包含其他步骤或标识变化 " + name,
        )
        if name in samples:
            filename = f"Petrel-Check-{i:04d}.json"
            check(
                samples[name] == filename
                and digests[output + "命令样例/" + filename] == plans[name],
                "命令检查样例与实际下载不同 " + name,
            )


POINT_STUDY = "检查/井点与轨迹对照/"
POINT_PROOF = UI + "/井点对照.json"


def check_points(items, digests, batches):
    report = read(items[POINT_STUDY + "results.json"])
    live = read(items[POINT_PROOF])
    files_checked = report["file_proof"]
    source = files_checked["all_source"]
    baseline = "AI-D3-D4-轨迹1cm"
    stats = live["summary"]
    advice = live["advice"]
    notes = "".join(advice["diagnostics"])
    check(
        source["files"] == 1058
        and source["frac_sha256"] == live["points_sha256"]
        and source["every_file_equal"] is True
        and source["sha256_before"] == source["sha256_after"]
        and live["reference_sha256"] == digests[f"模型/{baseline}/run.json"]
        and live["run"] == batches[baseline][0]["run_id"]
        and live["requests"] == ["model/surveys", "model/advice"]
        and live["writes"] == 0
        and advice["executed"] is False
        and advice["model"]
        and advice["answer"].strip()
        and "井点超出有效轨迹" in notes
        and "相同测深的位置有差异" in notes
        and not any(key in notes for key in live["wells"]),
        "井点源资料、工程保护或助手复核不符",
    )
    wells = report["point_comparison"]
    check(
        len(wells) == stats["wells"] == 4
        and set(wells) == set(live["wells"])
        and not stats["issues"]
        and len(stats["files"]) == 1
        and stats["threshold_m"] == 3
        and stats["unmatched"] == 0,
        "井点文件范围或筛查条件不符",
    )
    for field, count in (
        ("rows", 1120),
        ("outside", 258),
        ("matched", 862),
        ("above", 479),
    ):
        check(
            stats[field]
            == stats["files"][0][field]
            == count
            == sum(row[field] for row in live["wells"].values()),
            "井点对照行数不符  " + field,
        )
    for name, data in wells.items():
        view = live["wells"][name]
        check(
            data["rows"] == view["rows"] == view["matched"] + view["outside"]
            and data["distinct_md"] == view["distinct_md"]
            and data["compared_md"] == view["matched_md"]
            and data["excluded_rows"] == view["outside"]
            and view["above"] <= view["matched"]
            and 0 < view["peak_bins"] <= 32
            and math.isclose(
                math.hypot(*view["max_delta_m"]), view["max_m"], abs_tol=1e-8
            )
            and view["range"]["from_md"] <= view["max_md"] <= view["range"]["to_md"]
            and view["max_line"] > 0,
            "逐井对照、峰值方向或测深与独立核查不符",
        )
    candidates = {name for name, v in live["wells"].items() if v["above"]}
    fit = [name for name, d in wells.items() if d.get("rotation")]
    check(
        len(candidates) == 3 and len(fit) == 1 and fit[0] in candidates,
        "旋转试验目标不一致",
    )
    angle = wells[fit[0]]["rotation"]
    split = angle["split"]
    check(
        len(split) == 2
        and split[0]["fit_n"] == split[1]["hold_n"] == 53
        and split[1]["fit_n"] == split[0]["hold_n"] == 52
        and split[0]["fit_md_m"] == split[1]["hold_md_m"]
        and split[1]["fit_md_m"] == split[0]["hold_md_m"]
        and split[0]["fit_md_m"][1] < split[0]["hold_md_m"][0]
        and all(
            0 < v["hold_rotated_xy_rms_m"] < v["hold_original_xy_rms_m"] for v in split
        ),
        "井点分段验证范围或留出统计不符",
    )
    rotated = "rotate_" + fit[0]
    scenarios = {"reference": [], rotated: [], "without_three": sorted(candidates)}
    scenarios.update({"without_" + k: [k] for k in candidates})
    labels = {baseline, "AI-D3-D4-同层限距", "AI-D2-D5-多砂组限距"}
    check(set(report["batches"]) == labels, "缺少井点位置敏感性试算")
    for label, batch in report["batches"].items():
        record, active, _ = batches[label]
        path = f"模型/{label}/"
        before = files_checked[label]
        expected = hashlib.sha256(
            json.dumps(
                {k: digests[path + k] for k in RUN_FILES | {"run.json"}},
                sort_keys=True,
                separators=(",", ":"),
            ).encode()
        ).hexdigest()
        original = read(items[path + "qc.json"])
        trials = batch["trials"]
        check(
            before["files"] == 23
            and before["every_file_equal"] is True
            and expected == before["sha256_before"] == before["sha256_after"]
            and before["run_sha256"] == digests[path + "run.json"]
            and batch["original_params"] == record["params"]
            and all(original[k] == v for k, v in batch["base_qc"].items())
            and set(trials) == set(scenarios)
            and trials["reference"]["all_array_stages_exact"] is True
            and set(trials["reference"]["nonidentical_files"])
            <= {"qc.json", "export.json"},
            "轨迹敏感性试验改变了原批次或基线不符  " + label,
        )
        for code, excluded in scenarios.items():
            trial = trials[code]
            qc = trial["qc"]
            changes = trial["result"]
            branch = trial["track"]
            check(
                trial["stages"] == STAGES
                and trial["excluded"] == excluded
                and trial["experimental_rotation_deg"]
                == (angle["clockwise_deg"] if code == rotated else None)
                and branch["tracks"] == 140 - len(excluded)
                and branch["unchanged_other_wells"] is True
                and qc["passed"] is True
                and qc["inverted_cells"] == 0
                and active
                == qc["active_cells"]
                == changes["active_ref"]
                == changes["active_now"]
                and changes["geometry_equal"] is True
                and changes["gained"]
                == changes["lost"]
                == changes["corner_z_changes"]
                == 0
                and changes["arrays_identical"]["actnum"] is True
                and math.isclose(
                    changes["pore_ref_m3"], original["pore_volume_m3"], rel_tol=1e-10
                )
                and math.isclose(
                    changes["pore_now_m3"], qc["pore_volume_m3"], rel_tol=1e-10
                )
                and math.isclose(
                    changes["pore_delta_m3"],
                    changes["pore_now_m3"] - changes["pore_ref_m3"],
                    abs_tol=1e-5,
                ),
                "轨迹重算步骤、排井范围、网格或体积不符  " + label,
            )
        check(
            trials[rotated]["track"]["max_xy_m"] < 1e-6
            and trials[rotated]["track"]["max_z_m"] == 0,
            "旋转试算与独立坐标核对不符",
        )
    print("核实 1,120 行井点、862 条测深内对照、258 条越界及三批 18 次完整重算")


def check_resdata(items, digests, batches):
    entry = read(items["检查/resdata/readback.json"])
    results = entry["results"]
    extra = "5173-1.6.4-区间复用"
    check(
        entry["inputs"] == len(results) == 14
        and entry["decks"] == 28
        and entry["code_sha256"] == digests["检查/resdata/readback.py"]
        and {r["label"] for r in results} == set(batches) | {extra},
        "resdata 回读记录不完整",
    )
    for row in results:
        label = row["label"]
        base = RESUME + "派生模型/" if label == extra else "模型/" + label + "/"
        alternate = RESUME if label == extra else "网格兼容/" + label + "/"
        run = read(items[base + "run.json"])
        qc = read(items[base + "qc.json"])
        check(
            row["run_id"] == run["run_id"]
            and row["source_hashes_verified"] is True
            and row["active"] == qc["active_cells"]
            and row["cells"] == qc["total_cells"]
            and row["source_qc_bulk_m3"] == qc["bulk_volume_m3"]
            and row["source_qc_pore_m3"] == qc["pore_volume_m3"]
            and row["lith_matches_npz"] is True,
            "resdata 来源或属性不符 " + label,
        )
        for kind in ("mapaxes", "absolute"):
            obj = row[kind]
            local = kind == "mapaxes"
            primary = local == bool(run["params"]["export"].get("mapaxes", False))
            name = "model.grdecl" if primary else f"model-{kind}.grdecl"
            check(
                obj["file"] == name
                and obj["sha256"] == digests[(base if primary else alternate) + name]
                and obj["mapaxes_once"] is local
                and obj["format"] == kind
                and obj["active_indices_exact"] is True
                and obj["actnum_exact"] is True
                and obj["cell_corners"] == row["cells"] * 8
                and obj["min_dz_m"] > 0
                and obj["min_all_cell_m3"] > 0,
                "resdata 格角或活动掩码不符 " + label,
            )
            for key in ("bulk", "pore"):
                target = row["source_" + key + "_m3"]
                rel = abs(obj[key + "_m3"] / target - 1)
                check(
                    math.isclose(rel, obj[key + "_rel"], abs_tol=1e-12)
                    and (not local or rel < 1e-5),
                    "resdata 体积误差记录不符 " + label,
                )
            if local:
                check(
                    obj["xy_distance_max_m"] < 0.001
                    and obj["coordinate_1mm_met"] is True
                    and obj["volume_target_met"] is True,
                    "MAPAXES 读回误差过大 " + label,
                )
    print("核实 resdata 回读的 14 对 GRDECL、活动格与两种坐标编码")


def inspect_zip(path, mode, sid):
    # Inputs remain in the archive. Never extract paths supplied by a manifest.
    stem = f"model-{sid}-{mode}"
    expected = {stem + ".epc", stem + ".h5"}
    with ZipFile(path) as z:
        check(
            len(z.namelist()) == 4
            and set(z.namelist()) == expected | {"manifest.json", "README.txt"}
            and all(0 < f.file_size <= (64 << 20) for f in z.infolist())
            and z.getinfo("manifest.json").file_size < 65536,
            "交换包成员异常 " + sid,
        )
        meta = json.loads(z.read("manifest.json"))
        payload = {name: hashlib.sha256(z.read(name)).hexdigest() for name in expected}
        check(
            meta["sha256"] == payload
            and meta["run_id"] == sid
            and meta["stem"] == stem
            and meta["profile"] == mode
            and meta["format"] == "RESQML 2.0.1"
            and b"BULKVOL" in z.read("README.txt"),
            "交换包数据与说明不符 " + sid,
        )
    return meta, {ext: payload[stem + ext] for ext in (".epc", ".h5")}


def check_resqml(items, digests, batches):
    index = read(items["RESQML/downloads.json"])
    recent = read(items[QA + "quality.json"])
    live = read(items[FRESH + "双版本导出.json"])
    seed = SAMPLES["01-D34-AI-1cm"]
    check(
        set(index) == set(recent) == set(SAMPLES)
        and len({r["run_id"] for r in index.values()}) == len(SAMPLES)
        and {base for base in SAMPLES.values() if base.startswith("模型/")}
        == {f"模型/{k}/" for k in batches},
        "RESQML 复核批次缺失或重复",
    )
    check(
        live["before_and_after"]
        == {k: digests[seed + k] for k in RUN_FILES | {"run.json"}}
        and live["stale"] == "STALE_INPUTS"
        and live["advice"]["executed"] is False
        and live["writes"] == 0
        and live["post"] == ["model/resqml"] * 3 + ["model/advice", "model/plan"],
        "交换包过期重试或浏览器只读状态异常",
    )
    prop_names = ["ACTNUM", "BULKVOL", "LITH", "PORO"]
    total = 0
    for key, base in SAMPLES.items():
        run = read(items[base + "run.json"])
        sid = run["run_id"]
        export = read(items[base + "export.json"])
        qc = read(items[base + "qc.json"])
        rec = index[key]
        old_path = QA + "016/" + key + ".readback.json"
        old = read(items[old_path])
        proof = read(items[QA + "016/" + key + ".check.json"])
        source = proof["original"]
        other = recent[key]
        check(
            rec["run_id"] == other["run_id"] == sid
            and rec["dataset"] == run["dataset"]
            and run["hashes"] == {k: digests[base + k] for k in RUN_FILES}
            and re.fullmatch("[a-f0-9]{16}", sid),
            "RESQML 来源批次或阶段摘要不符 " + key,
        )
        dims = [export[k] for k in ("nx", "ny", "nz")]
        cells = math.prod(dims)
        points = math.prod(n + 1 for n in dims)
        count = export["well_stations"]
        active = qc["active_cells"]
        with items[base + "ocean_wells.tsv"].open(encoding="utf-8") as trace:
            wells = {
                a[1]: int(a[2])
                for line in trace
                if line.startswith("WELL\t")
                for a in [line.strip().split("\t")]
            }
        check(
            sum(wells.values()) == count
            and len(wells) == 140
            and qc["passed"] is True
            and qc["inverted_cells"] == 0
            and cells == qc["total_cells"],
            "井数、格数或质检不符 " + key,
        )
        verified_sources = {
            "run.json",
            "surfaces.npz",
            "grid.npz",
            "properties.npz",
            "wells.npz",
            "trajectories.npz",
            "logs.npz",
            "export.json",
            "ocean_wells.tsv",
        }
        check(
            proof["xml_h5_sha_verified"] is True
            and proof["complete"] is True
            and proof["native_warning_count"] == 0
            and proof["missing"] == []
            and source["source_unchanged"] is True
            and source["source_sha256_verified"] is True
            and source["original_hashes"]
            == {k: digests[base + k] for k in verified_sources}
            and source["source_stations"] == 682577
            and source["source_markers"] == 405
            and source["verified_native_arrays"] == 4 + 2 * len(wells),
            "FESAPI 0.16 与源数组的逐值校验不完整 " + key,
        )
        check(
            old["ok"] is True
            and old["complete"] is True
            and old["unchanged"] is True
            and old["sdk"].startswith("FesapiCs.0.16.")
            and not old["warnings"]
            and old["grid"]["nodes"] == proof["grid_nodes"] == other["nodes"] == points
            and old["grid"]["cells"] == cells
            and old["grid"]["crs"]["depth"] is True
            and old["grid"]["right_handed"] is False
            and old["grid"]["xyz_sha256"] == old["grid"]["xyz_global_sha256"]
            and sorted(old["properties"])
            == proof["properties"]
            == other["properties"]
            == prop_names
            and all(a["elements"] == cells for a in old["properties"].values())
            and old["properties"]["BULKVOL"]["unit"] == "m3"
            and old["properties"]["ACTNUM"]["ones"]
            == source["active_cells"]
            == other["active_cells"]
            == active
            and {n: w["count"] for n, w in old["wells"].items()} == wells
            and proof["wells"] == old["well_count"] == other["wells"] == len(wells)
            and proof["stations"] == old["well_stations"] == other["stations"] == count,
            "两种读取器的网格、属性或井数不对应 " + key,
        )
        check(
            other["compared_to_older"] == digests[old_path]
            and other["profile"] == "eml"
            and other["midpoints"] == count - len(wells)
            and 0 <= other["max_midpoint_error_m"] < 1e-7
            and other["ijk"] == source["dimensions_ijk"] == dims
            and 0 <= other["symmetric_max_abs_m3"] < 1e-7
            and other["active_lith_missing"]
            == source["lithology_nulls"] - (cells - active),
            "测深插值、空值或体积检查失败 " + key,
        )
        total += other["midpoints"]
        for mode, media in (("petrel2022", "resqml"), ("eml", "eml")):
            file = f"RESQML/{key}/model-{sid}-{mode}.zip"
            check(rec[mode] == digests[file], "交换包摘要不符 " + key)
            m, payload = inspect_zip(items[file], mode, sid)
            check(
                payload[".h5"] == rec["h5"]
                and m["batch_sha256"] == export["batch_sha256"]
                and m["source_export_sha256"] == digests[base + "export.json"]
                and m["ijk"] == dims
                and m["stations"] == count
                and m["wells"] == len(wells)
                and m["active_cells"] == active
                and m["active_lith_missing"] == other["active_lith_missing"]
                and m["sampling"] == export.get("well_station_qc", {"mode": "5 m bins"})
                and m["crs"] == "unknown"
                and m["prefix_added_m"] == export["prefix_added"],
                "交换包与模型参数不对应 " + key,
            )
            if mode == "petrel2022":
                check(
                    old["source_sha256"] == m["sha256"]
                    and proof["epc_sha256"] == payload[".epc"],
                    "旧版连接器回执与交换包不符 " + key,
                )
            else:
                check(other["files"] == m["sha256"], "EML 回读与交换包不符 " + key)
            if base == seed:
                download = live["downloads"][mode]
                check(
                    live["run_id"] == sid
                    and live["dataset"] == rec["dataset"]
                    and download["zip"] == rec[mode]
                    and download["hdf5"] == rec["h5"]
                    and download["size"] == items[file].stat().st_size,
                    "实际浏览器下载不符",
                )
            typed = read(items[QA + f"结构/{key}-{mode}.json"])
            obj = typed["metrics"]
            check(
                typed["files"] == payload
                and typed["errors"] == {}
                and not typed["notes"]
                and obj["external_part_type"] == media
                and obj["strict_parsed"] == 4 * len(wells) + 9
                and obj["hdf_uuid_matches"] is True
                and obj["hdf_datasets"] == obj["hdf_paths"] == 2 * len(wells) + 5
                and obj["incoming"] == obj["outgoing"] == obj["reference_pairs"]
                and obj["total_cells"] == cells
                and obj["active_cells"] == active
                and obj["well_stations"] == count
                and obj["inverted_pillar_intervals"]
                == obj["flat_pillar_intervals"]
                == 0
                and obj["valid_lith"] == active - m["active_lith_missing"]
                and obj["valid_poro"] == active,
                "交换包对象、单位或拓扑复核未通过 " + key,
            )
            for field in ("bulk_volume_m3", "pore_volume_m3"):
                value = other["reference"][field]
                pair = (
                    other["one_diagonal"][field] + other["opposite_diagonal"][field]
                ) * 0.5
                check(
                    qc[field] == m[field]
                    and all(
                        math.isclose(value, x, rel_tol=2e-10)
                        for x in (pair, obj[field], m[field])
                    ),
                    "交换包体积与回读不符 " + key,
                )
    print(
        f"核实 {len(index) * 2} 份 RESQML 交换包、两代 FESAPI 读回、resqpy 和 {total:,} 个井轨迹中点"
    )


NATIVE = "检查/Petrel原生工程/"
DESKTOP = "检查/5173-1.9.0/Petrel桌面实测/"
NATIVE_FLOW = "Petrel交接流程/"
PARTS = ("surfaces", "wells", "grid", "tops")
TOTALS = (11622, 80570, 79569, 317)
LAYER_COUNTS = {"d3-1": 85, "d3-2": 83, "d4-1": 76, "d4-2": 73}
OBJECT_COUNTS = (
    {"SURFACE": 2, "POINTS": 2, "LINE": 248},
    {"WELL": 140},
    {"GRID": 1},
    {"TOPS": 1, "MARKER": 317, "STRATIGRAPHY_COLLECTIONS": 1},
)


def _observed_counts(completed):
    return {k: v for group in OBJECT_COUNTS[:completed] for k, v in group.items()}


def _positive(counts):
    check(all(type(n) is int and n >= 0 for n in counts.values()), "对象计数无效")
    return {k: n for k, n in counts.items() if n}


def _check_native_geometry(objects):
    surface, wells, (grid,), (tops,) = objects
    check(
        sum(p["samples"] for p in surface) == TOTALS[0]
        and {k: sum(p["kind"] == k for p in surface) for k in OBJECT_COUNTS[0]}
        == OBJECT_COUNTS[0]
        and [
            (p["name"], p["samples"], p["missing"])
            for p in surface
            if p["kind"] == "SURFACE"
        ]
        == [("CL_d3-1", 4745, 58), ("CL_d4-1", 4745, 68)],
        "面、约束点或线回读不符",
    )
    check(
        len({w["name"] for w in wells}) == 140
        and all(
            w["kind"] == "WELL" and w["working_verified"] is True and w["missing"] == 0
            for w in wells
        )
        and sum(w["samples"] for w in wells) == TOTALS[1]
        and sum(w["md_samples"] for w in wells) == 1084,
        "井轨迹、测深或井名不符",
    )
    check(
        grid["kind"] == "GRID"
        and grid["dimensions"] == [64, 72, 8]
        and (grid["nodes"], grid["cells"], grid["active_mask_cells"])
        == (42705, 36864, 23964)
        and grid["mask_is_property"] is True
        and grid["nodes"] + grid["cells"] == TOTALS[2]
        and [(p["name"], p["samples"], p["missing"]) for p in grid["properties"]]
        == [("ACTNUM", 36864, 0), ("PORO", 36864, 12900), ("LITH", 36864, 13069)],
        "网格结构、掩码与属性不符",
    )
    check(
        tops["kind"] == "TOPS"
        and tops["samples"] == TOTALS[3]
        and tops["wells"] == 85
        and tops["horizon_count"] == len(tops["horizons"]) == 4
        and {h["name"]: h["samples"] for h in tops["horizons"]} == LAYER_COUNTS
        and tops["zone_count"] == 3
        and tops["missing_pairs"] == 23
        and tops["missing_zones_excluded"] is True
        and all(
            0 <= tops[k] <= 1e-6
            for k in ("max_md_error_m", "max_trajectory_error_m", "max_marker_error_m")
        ),
        "井分层测深、位置、缺失井层或层序不符",
    )
    rows = (
        [item for group in objects for item in group]
        + grid["properties"]
        + tops["horizons"]
    )
    ids = {r["id"] for r in rows}
    check(
        len(ids) == len(rows)
        and all(re.fullmatch(r"://[a-f0-9-]{36}/[a-f0-9-]{36}", v) for v in ids),
        "对象标识重复或缺失",
    )
    return ids


def _exit_observation(state, error, observed):
    if observed:
        return (
            state["domain_exit_events"] == [{"type": error, "terminating": False}] * 2
            and "stderr_exceptions" not in state
        )
    return state["stderr_exceptions"] == [error] and "domain_exit_events" not in state


def _check_native_zip(items, digests, project, *, observed=False):
    name, stem = project["name"], project["stem"]
    proof = NATIVE + name + "/"
    files = read(items[proof + "before-reopen.json"])
    archive = "Petrel工程/" + name + ".zip"
    check(
        files == read(items[proof + "after-reopen.json"])
        and len(files) == project["files"]
        and files[stem + ".pet"] == project["pet_sha256"]
        and stem + ".ptd/Data.ptd" in files
        and stem + ".ptd/Model.ptd" in files
        and project["zip_sha256"] == digests[archive],
        "工程文件与重开前后指纹不符 " + name,
    )
    with ZipFile(items[archive]) as packed:
        names = packed.namelist()
        check(
            len(names) == len({n.casefold() for n in names}) == len(files)
            and set(names) == set(files)
            and sum(entry.file_size for entry in packed.infolist()) <= 32 << 20,
            "工程包不完整或有额外文件 " + name,
        )
        for entry in packed.infolist():
            n = entry.filename
            check(
                (n == stem + ".pet" or n.startswith(stem + ".ptd/"))
                and not any(k in n for k in ("\\", ":"))
                and not ({".", "..", ""} & set(n.split("/")))
                and not stat.S_ISLNK(entry.external_attr >> 16)
                and hashlib.sha256(packed.read(entry)).hexdigest() == files[n],
                "包内工程文件不符 " + n,
            )
    if project["mode"] == "desktop":
        check(
            files
            == read(items[DESKTOP + "closed-before.json"])
            == read(items[DESKTOP + "closed-after.json"]),
            "桌面重开和独立进程读回的不是同一份工程",
        )
    state = read(items[proof + "engine-exit.json"])
    error = (
        "System.AccessViolationException"
        if project["mode"] == "desktop"
        else "System.ArgumentException"
    )
    check(
        state["teardown_returned"] is True
        and state["process_exit_code"] == 0
        and state["clean_shutdown"] is False
        and _exit_observation(state, error, observed),
        "隔离测试引擎退出诊断缺失或与记录不一致",
    )


def _blocked_inventory(row):
    return (
        row["inventory_only"] is True
        and row["verified"] is False
        and row["ready"] is False
        and row["owned"] is False
        and row["already_imported"] is True
        and row["blocked_code"] == "GEOLOGY_TEST_PROJECT_REQUIRED"
    )


def _check_native_exchange(items, digests, ai, manual):
    tags = ("ocean.tsv", "ocean_wells.tsv", "ocean_grid.tsv")
    marker = "Petrel工程/ocean_tops.tsv"
    check(
        all(ai["hashes"][n] == manual["hashes"][n] for n in (*tags, "logs.npz")),
        "手工和 AI 交接输入不符",
    )
    hashes = [ai["hashes"][n] for n in tags] + [digests[marker]]
    check(
        hashes[-1]
        == "cacddb69c7f46a3e0769314aeb0e5b9a8d7cd473c34190ff4f6cbf8ce8bdedb9",
        "井分层文件摘要不符",
    )
    group = "6d38616a9abed2598eb3f4fda8c5cff4ea5ff89bd5d0afbc73138b07b10c2dbc"
    lines = [
        row.split("\t") for row in items[marker].read_text("utf-8-sig").splitlines()
    ]
    check(
        lines[:2]
        == [
            ["UGSciPetrel", "1", "CL_Tops_" + group[:8], group],
            ["TOPS", "CL_Tops", hashes[1], ai["hashes"]["logs.npz"], "4", "317"],
        ],
        "井分层输入引用的日志或轨迹不符",
    )
    groups = {}
    n = 2
    for layer, count in LAYER_COUNTS.items():
        check(lines[n] == ["HORIZON", layer, str(count)], "分层输入层序或数量错误")
        picks = lines[n + 1 : n + count + 1]
        check(
            all(
                len(x) == 5
                and float(x[1]) >= 0
                and all(math.isfinite(float(v)) for v in x[1:])
                for x in picks
            ),
            "井分层文件的测深或坐标无效",
        )
        groups[layer] = {x[0] for x in picks}
        check(len(groups[layer]) == count, "井层组合重复或遗漏")
        n += count + 1
    check(
        n == len(lines)
        and len(set.union(*groups.values())) == 85
        and len(set.intersection(*groups.values())) == 73,
        "井分层文件的完整井数量不符",
    )
    return hashes, group


def _check_native_flow(items, digests, ai, manual, folder=NATIVE_FLOW, parts=PARTS):
    library = read(items[folder + "library.json"])
    n = 3 * len(parts)
    check(
        [d["file"] for d in library] == ["manual.json", "ai.json", "full.json"],
        "交接流程库不完整",
    )
    for entry, pin in zip(library, [manual["run_id"], ai["run_id"], ""]):
        key = folder + entry["file"]
        doc = read(items[key])
        points = list(range(2, n + 1, 3)) if pin else [8, 9, 10, *range(11, 10 + n, 3)]
        check(
            entry["doc_sha256"] == digests[key]
            and doc["name"] == entry["name"]
            and entry["revision"] >= 1
            and entry["breakpoints"] == doc["breakpoints"] == points
            and len(doc["steps"]) == entry["steps"] == (n if pin else n + 9),
            "流程文件或断点不符 " + entry["name"],
        )
        if not pin:
            baseline = read(items[REPLAY + "/" + LATEST + ".json"])["document_sha256"]
            check(
                any(
                    digests[k] == baseline and read(p)["steps"] == doc["steps"][:9]
                    for k, p in items.items()
                    if k.startswith("流程/") and k.endswith(".json")
                ),
                "完整交接流程的前九步与 AI 参考流程不符",
            )
        for i, row in enumerate(doc["steps"][-n:]):
            j = i % 3
            expected = {
                "dataset": ai["dataset"],
                "checkpoint": pin,
                "kind": parts[i // 3],
            }
            if j != 1:
                expected["expect"] = "ready" if j == 0 else "verified"
            check(
                row
                == {
                    "op": "geology.import" if j == 1 else "geology.check",
                    "params": expected,
                },
                "交接步骤、批次或核对条件错误 " + entry["name"],
            )


def _check_desktop_handoff(items, ai, hashes, group):
    bridge = {"pid": 366092, "version": "1.2.0", "hostVersion": "2022.2", "protocol": 1}
    host = read(items[DESKTOP + "closed-host.json"])
    check(
        host["bridge"] == bridge
        and host["project_open"] is False
        and host["read_only"] is True
        and host["imported"] is False
        and [
            (c["stage"], c["sha256"], c["wrong_digest"], c["correct_digest"])
            for c in host["checks"]
        ]
        == [
            (k, h, "GEOLOGY_HASH_MISMATCH", "NO_PROJECT")
            for k, h in zip(PARTS[:3], hashes)
        ],
        "关闭工程时的摘要保护不符",
    )
    catalog = read(items[DESKTOP + "Petrel-live-catalog.json"])
    check(
        catalog["bridge"] == bridge
        and catalog["read_only"] is True
        and catalog["dirty_before"] is catalog["dirty_after"] is False
        and catalog["stale_token_rejected"] is True
        and catalog["summary"] == {"bindable": 16, "native_inputs": 44}
        and len(catalog["native_steps"]) == 60
        and sum(r["can_bind"] for r in catalog["native_steps"].values()) == 16
        and catalog["command_count"] == len(set(catalog["commands"])) == 3468
        and all(
            catalog["inventory_counts"][k + ".list"] == 0
            for k in ["wells", "grids", "surfaces", "cases"]
        ),
        "桌面空白测试工程或实测接口目录不符",
    )
    for i in range(5):
        receipt = read(items[DESKTOP + f"stage-{i}.json"])
        check(
            receipt["bridge"] == bridge
            and receipt["completed"] == i
            and receipt["run_id"] == ai["run_id"]
            and receipt["group_sha256"] == group
            and receipt["objects"] == _observed_counts(i)
            and receipt["read_only"] is receipt["state_unchanged"] is True
            and len(receipt["stages"]) == 4,
            "实测交接阶段记录不符",
        )
        for j, row in enumerate(receipt["stages"]):
            status = "verified" if j < i else "status" if i < 3 and j == 3 else "ready"
            check(
                row["status"] == status
                and row["sha256"] == hashes[j]
                and row["kind"] == PARTS[j]
                and row["readback"] is (j < i)
                and row["records"] == TOTALS[j],
                "实测分组回读状态不符",
            )
    inventory = read(items[DESKTOP + "inventory.json"])
    check(
        inventory["read_only"] is True
        and inventory["bridge"] == bridge
        and inventory["before"] == inventory["after"]
        and inventory["before"]["name"] == "D34-5173.pet"
        and inventory["before"]["project_file_present"] is True
        and len(inventory["checks"]) == 4
        and all(
            _blocked_inventory(r)
            and r["kind"] == PARTS[j]
            and r["before"] == r["after"]
            and r["sha256"] == hashes[j]
            for j, r in enumerate(inventory["checks"])
        ),
        "保存后盘点或写入保护不符",
    )


def check_native(items, digests, batches):
    ai = read(items[FULL + "run.json"])
    manual = batches["手工-D3-D4-轨迹1cm"][0]
    hashes, group = _check_native_exchange(items, digests, ai, manual)
    _check_native_flow(items, digests, ai, manual)
    _check_desktop_handoff(items, ai, hashes, group)
    projects = read(items[NATIVE + "projects.json"])
    check(
        [(p["name"], p["mode"], p["files"], p["run_id"], p["stem"]) for p in projects]
        == [
            ("D34-5173", "desktop", 162, ai["run_id"], "D34-5173"),
            ("Native-AI", "engine", 12, ai["run_id"], "QA-D34"),
            ("Native-Manual", "engine", 12, manual["run_id"], "QA-D34"),
        ],
        "原生工程或批次不符",
    )
    ids = set()
    for project in projects:
        _check_native_zip(items, digests, project)
        base = NATIVE + project["name"] + "/"
        objects = []
        for j, kind in enumerate(PARTS):
            event = read(items[base + "import-" + kind + ".json"])
            geometry = read(items[base + "geometry-" + kind + ".json"])
            inventory = read(items[base + "reopened-" + kind + ".json"])
            check(
                event["sha256"]
                == geometry["sha256"]
                == inventory["sha256"]
                == hashes[j]
                and event["records"] == geometry["records"] == TOTALS[j]
                and event["group_sha256"] == group
                and event["units"] == "m/m/m/m"
                and event["crs_status"] == "unset"
                and event["metric_confirmed"] is True
                and event["inventory_only"] is False
                and all(
                    event[k] is True
                    for k in (
                        "same_group",
                        "same_reference",
                        "owned",
                        "stage_owned",
                        "same_digest",
                        "content_matches",
                        "verified",
                    )
                )
                and _positive(event["before"]) == _observed_counts(j)
                and _positive(event["after"]) == _observed_counts(j + 1)
                and event["objects"] == geometry["objects"]
                and geometry["exact"] is True
                and _blocked_inventory(inventory),
                "工程交接、只读重开或回读不符 " + project["name"] + "/" + kind,
            )
            objects.append(geometry["objects"])
            if project["mode"] == "desktop":
                check(
                    event["run_id"] == ai["run_id"]
                    and event["kind"] == kind
                    and event["transfer_status"] == "verified",
                    "5173 写入回执与批次不符",
                )
            else:
                for n in range(5):
                    row = read(items[base + f"stage-{n}-{kind}.json"])
                    check(
                        row["sha256"] == hashes[j]
                        and row["verified"] is (n > j)
                        and row["ready"] is (n <= j and (j < 3 or n == 3))
                        and row["before"] == row["after"]
                        and _positive(row["before"]) == _observed_counts(n),
                        "引擎各组写入前后盘点不符",
                    )
        current = _check_native_geometry(objects)
        check(not ids.intersection(current), "不同原生工程的对象标识重用")
        ids.update(current)
    print(
        "3 个原生工程、186 个工程文件、4 组写入与回读、317 个实测井分层及交接断点已核对。独立引擎退出异常另有记录。"
    )


def _verify_metadata(items, root, run, observed, changes):
    old = run["hashes"]
    diff = {k for k in RUN_FILES if old[k] != observed[k]}
    check(
        diff == set(changes) and diff <= {"qc.json", "export.json"},
        "复算的数值载荷、交换件或差异清单不符",
    )
    for key, edits in changes.items():
        obj = read(items[root + key])
        check(
            edits
            and (
                set(edits) == {"parent"}
                if key == "export.json"
                else set(edits) <= {"assumptions", "pore_volume_m3", "intervals"}
            ),
            "复算元数据出现未声明的字段",
        )
        for k, pair in edits.items():
            before, after = pair["archive"], pair["current"]
            check(obj[k] == before and before != after, "历史元数据与原文件不同")
            obj[k] = after
            if k == "parent":
                check(
                    before == old["qc.json"] and after == observed["qc.json"],
                    "导出与质检记录不对应",
                )
                continue
            if k == "assumptions":
                check(
                    len(before) == len(after)
                    and run["params"]["surfaces"]["honor_intermediate"]
                    and len(set(after) - set(before)) == 1
                    and any("逐 K 层独立搜索" in msg for msg in after),
                    "多层方法说明修改不符",
                )
                continue
            if k == "intervals":

                def rest(rows):
                    return [
                        {a: b for a, b in row.items() if a != "pore_volume_m3"}
                        for row in rows
                    ]

                check(rest(before) == rest(after), "分层体积之外的参数发生变化")
                values = [
                    (a["pore_volume_m3"], b["pore_volume_m3"])
                    for a, b in zip(before, after, strict=True)
                ]
            else:
                values = [(before, after)]
            check(
                all(
                    math.isfinite(a)
                    and math.isfinite(b)
                    and abs(a - b) <= 4 * max(math.ulp(a), math.ulp(b))
                    for a, b in values
                ),
                "体积差异超出四个双精度间距",
            )
        rebuilt = (
            (json.dumps(obj, ensure_ascii=False, allow_nan=False, indent=2) + "\n")
            .replace("\n", "\r\n")
            .encode()
        )
        check(
            hashlib.sha256(rebuilt).hexdigest() == observed[key],
            "元数据变化不能解释归档摘要",
        )


def _check_repeat_set(items, digests, version, bundle, folder):
    cases = {
        "ai-first": "04-D34-AI",
        "manual": "05-D34-Manual",
        "ai-multi": "08-D25-AI",
        "combined": "02-D25-AI-limited",
        "compare": "07-D34-Alternative",
        "latest": "00-D34-Latest",
        "limited": "10-D34-Limited",
        "mapaxes": "12-D34-MAPAXES",
        "range": "03-D25-Resume",
        "sampling": "01-D34-AI-1cm",
        "wide": "09-D15-AI",
    }
    docs = {
        digests[k]: read(v)
        for k, v in items.items()
        if re.fullmatch(r"流程/[^/]+\.json", k) or k == RESUME + "workflow.json"
    }
    used = set()
    for key, slot in cases.items():
        name = SAMPLES[slot]
        run = read(items[name + "run.json"])
        path = folder + "1线程/" + key
        other = folder + "8线程/" + key
        for suffix in (".json", ".audit.json"):
            check(
                digests[path + suffix] == digests[other + suffix],
                "不同线程数的复算结果不一致 " + key,
            )
        receipt = read(items[path + ".json"])
        record = read(items[path + ".audit.json"])
        check(
            all(
                receipt[k] == record[k]
                for k in (
                    "reference_id",
                    "version",
                    "zip_sha256",
                    "checkpoints_reused",
                    "document_sha256",
                )
            )
            and receipt["reference_id"] == run["run_id"]
            and receipt["version"] == version
            and receipt["zip_sha256"] == digests[bundle]
            and receipt["checkpoints_reused"] == receipt["inverted_cells"] == 0
            and receipt["stages"] == STAGES
            and receipt["reference_sha256"] == digests[name + "run.json"]
            and receipt["document_sha256"] in docs
            and receipt["active_cells"] == read(items[name + "qc.json"])["active_cells"]
            and receipt["matched_exports"] == {k: run["hashes"][k] for k in EXPORTS},
            "当前版本复算缺少来源、数据或工作流 " + key,
        )
        meta = docs[receipt["document_sha256"]]
        check(
            meta["name"] == receipt["name"]
            and len(meta["steps"]) == 9
            and [r["op"] for r in meta["steps"]]
            == ["geology." + stage for stage in STAGES],
            "复算流程不符",
        )
        used.add(receipt["document_sha256"])
        h = record["hashes"]
        check(
            set(h) == RUN_FILES
            and h == record["repeat_hashes"]
            and record["exact_reference_count"]
            == sum(a == h[k] for k, a in run["hashes"].items()),
            "两轮复算的 22 份文件不一致",
        )
        _verify_metadata(items, name, run, h, record["reference_differences"])
    check(used == set(docs) and len(used) == 11, "缺少复算流程")


def check_repeats(items, digests, _batches):
    _check_repeat_set(items, digests, RELEASE, RELEASE_ZIP, REPEAT)
    _check_repeat_set(items, digests, CURRENT, CURRENT_ZIP, CURRENT_REPEAT)
    qc = {
        read(items[root + "run.json"])["run_id"]: read(items[root + "qc.json"])
        for root in SAMPLES.values()
    }
    expected = {
        (rid, i): (s["pore_volume_m3"], s["active_cells"])
        for rid, r in qc.items()
        for i, s in enumerate([r] + r.get("intervals", []))
    }
    prior = {}
    for threads in (1, 4, 8):
        rows = read(items[f"检查/1.9.2体积求和/{threads}.json"])
        current = {(q["run_id"], q["interval"]): q["stable"] for q in rows}
        check(
            set(current) == set(expected)
            and len(current) == len(rows) == 28
            and (not prior or current == prior)
            and all(
                (r["original"], r["active"]) == expected[(r["run_id"], r["interval"])]
                and r["stable"] == r["fsum"]
                and math.isfinite(r["stable"])
                and abs(r["stable"] - r["original"]) <= 4 * math.ulp(r["stable"])
                for r in rows
            ),
            "体积汇总与独立求和或不同线程数的结果不符",
        )
        prior = current
    print(
        "1.9.2 和 1.11.0 各复算 11 套模型，每套四次，核查 22 份结果及 28 项体积求和。"
    )


def check_release(items, digests, batches):
    check(
        digests[RELEASE_ZIP]
        == "cb57c0205b2cd717902658ecc979be956cc393e68efe1f80ffc74725c54a890b"
        and digests[RELEASE_PIPE]
        == "dcef7de0cc6b1430f3ee735e4855b5085ea3e516b40093540629a988148a43b2"
        and digests[ZIP]
        == "d82bb184898fe7c08905d8661eb57399bec01802010dff2baaa8694a56bd7625"
        and digests[PIPE]
        == "cd336993ed5b2355937e0d8fc579b158ccbd4655ace42f202afe9d9346a3d025",
        "插件包与已核验版本不同",
    )
    with ZipFile(items[RELEASE_ZIP]) as z:
        check(
            len(set(z.namelist())) == len(z.namelist()) == 44
            and z.testzip() is None
            and json.loads(z.read("plugin.json"))["version"] == RELEASE
            and len(json.loads(z.read("native_steps.json"))) == 60
            and z.read("ui/dist/index.js"),
            "发布扩展内容与原生步骤不符",
        )
    with ZipFile(items[RELEASE_PIPE]) as z:
        check(
            len(z.namelist()) == 3
            and z.testzip() is None
            and set(z.namelist())
            == {
                "Plugin.xml",
                "UGSci.PetrelBridge.dll",
                "UGSci.PetrelBridge_Manifest.xml",
            }
            and ElementTree.fromstring(z.read("Plugin.xml")).findtext("Plugin/PluginId")
            == "://UGSci.PetrelBridge/1.2.1.0",
            "桥接版本或内容不符",
        )
    ai = read(items[FULL + "run.json"])
    manual = batches["手工-D3-D4-轨迹1cm"][0]
    host = read(items[DESKTOP + "Petrel-live-catalog.json"])["bridge"]
    tested = read(items[RELEASE_AI + "verified.json"])
    raw = read(items[RELEASE_AI + "draft.json"])
    loaded = read(items[RELEASE_AI + "draft-21.json"])
    reference = read(items[NATIVE_FLOW + "full.json"])
    check(
        tested["bridge"] == host
        and tested["same_clean_project"] is True
        and tested["project_writes"] == 0
        and tested["validated"] == [9, 21]
        and tested["stops"] == [8, 9, 10, 11]
        and tested["reference"] == ai["run_id"]
        and tested["reference_sha256"] == digests[FULL + "run.json"]
        and tested["checked_draft"] == digests[NATIVE_FLOW + "full.json"]
        and raw["executed"] is False
        and raw["attempts"] == tested["ai_attempts"]
        and 1 <= raw["attempts"] <= 3
        and raw["breakpoints"] == [8, 9]
        and raw["steps"] == loaded["steps"][:9]
        and all(reference[k] == loaded[k] for k in ("steps", "breakpoints")),
        "AI 本地草稿、载入的交接流程或首个写入断点不符",
    )
    events = tested["events"]

    def prefix_matches(rows):
        return (
            len(rows) == 10
            and [r["index"] for r in rows] == list(range(1, 11))
            and [r["op"] for r in rows]
            == [s["op"] for s in raw["steps"]] + ["geology.check"]
            and all(r["run_id"] == rows[0]["run_id"] for r in rows)
            and rows[7]["passed"] is True
            and set(rows[8]["reference_matches"]) == RUN_FILES
            and rows[9]["kind"] == "surfaces"
            and rows[9]["ready"] is True
            and rows[9]["sha256"] == ai["hashes"]["ocean.tsv"]
        )

    check(
        prefix_matches(events)
        and events[7]["inverted_cells"] == 0
        and events[9]["empty"] is True
        and events[8]["matched_exports"] == {k: ai["hashes"][k] for k in EXPORTS},
        "AI 交接与实测模型文件不符或越过首个写入断点",
    )
    runs = {ai["run_id"], manual["run_id"], events[0]["run_id"]}
    for key, rid in (
        ("manual", manual["run_id"]),
        ("ai", ai["run_id"]),
        ("full", None),
    ):
        result = read(items[RELEASE_UI + "三套流程重载/" + key + ".json"])
        rows = result["steps"]
        last = rows[-1]
        check(
            result["doc"] == key
            and result["bridge"] == host
            and result["project_writes"] == 0
            and result["unchanged"] is result["same_session"] is True
            and result["plans"][-1] == key
            and sorted(result["plans"]) == ["ai", "full", "manual"]
            and last["op"] == "geology.check"
            and last["run_id"] == result["run_id"]
            and last["transfer_status"] == "ready"
            and last["ready"] is True
            and last["inventory_only"] is False
            and last["sha256"] == ai["hashes"]["ocean.tsv"]
            and last["before"] == last["after"]
            and _positive(last["after"]) == {},
            "流程重载、工程状态或预检摘要错误 " + key,
        )
        if rid:
            check(
                last["run_id"] == rid
                and len(rows) == last["index"] == 1
                and result["stops"] == [2],
                "固定批次引用或断点不符",
            )
        else:
            check(
                prefix_matches(rows) and result["stops"] == [8, 9, 10, 11],
                "重新加载的 AI 九步或工程预检未通过",
            )
            runs.add(last["run_id"])
    check(len(runs) == 4, "两次从头执行和两次固定批次的标识应各自不同")
    refs = read(items[RELEASE_UI + "知识库与AI问答.json"])
    check(
        len(refs["counts"]) == 19
        and sum(refs["counts"].values()) == refs["total"] == 56784
        and len(refs["queries"]) >= 15
        and refs["queries"]["Ocean API / CreateMarker"] >= 1
        and refs["scope_miss_prevented"] is True
        and refs["writes"] == 0
        and refs["adviser"]["executed"] is False
        and refs["adviser"]["answered"] is True,
        "本机资料范围或问答边界不符",
    )
    plans = read(items[RELEASE_UI + "AI编排回归.json"])
    revision = read(items[RELEASE_UI + "多轮编排.json"])
    check(
        len(plans["cases"]) == 17
        and len({p["name"] for p in plans["cases"]}) == 17
        and all(
            p["passed"] is True and p["executed"] is False and 1 <= p["attempts"] <= 3
            for p in plans["cases"]
        )
        and revision["project_writes"] == 0
        and revision["reloaded"] is True
        and revision["local_steps"] == []
        and revision["post_operations"] == ["model/plan", "plan"]
        and len(revision["rounds"]) == 7
        and all(r["executed"] is False for r in revision["rounds"]),
        "AI 计划、断点修改或修订验证结果错误",
    )
    print(
        "已核验工作台 1.9.2、Bridge 1.2.1 包、AI 组合草稿、三套流程重载与实测写入前断点。"
    )


EXTENDED = PARTS + ("logs", "faults")
PART_TOTALS = dict(zip(EXTENDED, TOTALS + (59260, 1848)))
PART_COUNTS = dict(
    zip(EXTENDED, OBJECT_COUNTS + ({"LOG": 2, "WELL_LOG": 215}, {"FAULT": 34}))
)
PART_NAME = dict(zip(EXTENDED, ("Map", "Wells", "Grid", "Tops", "Logs", "Faults")))
CURVES = (("PORO", "CL_PROS", 96, 44492), ("LITH", "CL_LITH_CODE", 119, 14768))
FIVE = NATIVE_FLOW + "含测井/"
SIX = NATIVE_FLOW + "六组/"
STOPS = [8, 9, 10, 11, 14, 17, 20, 23, 26]
LIVE_MODEL = "deepseek-v4-flash"
BINARY_QA = "检查/Bridge-1.4.0/"


def _read_rows(path):
    return [line.split("\t") for line in path.read_text("utf-8-sig").splitlines()]


def _curve_data(rows, pos, spec, wells):
    curve, name, num, count = spec
    check(rows[pos] == ["CURVE", curve, name, str(num), str(count)], "曲线头错误")
    pos += 1
    seen = set()
    total = zero = 0
    for _ in range(num):
        tag, well, size_text = rows[pos]
        size = int(size_text)
        check(
            tag == "WELL" and well in wells - seen and size > 0,
            "测井曲线重复或缺少来源井",
        )
        seen.add(well)
        pos += 1
        last = -1.0
        for i in range(pos, pos + size):
            md, value = map(float, rows[i])
            check(math.isfinite(md) and md >= 0 and md > last, "测深倒序、重复或无效")
            last = md
            if curve == "PORO":
                check(0 <= value <= 1, "孔隙度曲线越界")
            else:
                check(value.is_integer() and 0 <= value <= 214, "原始岩性代码无效")
                zero += value == 0
        pos += size
        total += size
    check(
        total == count and (curve != "LITH" or zero == 4160), "曲线样本总数或零值错误"
    )
    return pos, seen


def _check_log_input(items, digests, ai, manual, hashes, group):
    tag = "Petrel工程/ocean_logs.tsv"
    digest = digests[tag]
    source = ai["hashes"]["logs.npz"]
    rows = _read_rows(items[tag])
    check(
        digest == "6031244eeb0d99e9ec8957840c5c95c81d2452c4144edb44ab2fbb29994b9216"
        and rows[:2]
        == [
            ["UGSciPetrel", "1", "CL_Logs_" + group[:8], group],
            ["LOGS", hashes[1], source, "2", "215", "59260"],
        ],
        "测井输入或来源摘要不符",
    )
    wells = {
        r[1] for r in _read_rows(items[FULL + "ocean_wells.tsv"]) if r[0] == "WELL"
    }
    seen = set()
    pos = 2
    for spec in CURVES:
        pos, names = _curve_data(rows, pos, spec, wells)
        seen.update(names)
    check(
        pos == len(rows) and len(wells) == 140 and len(seen) == 127, "井曲线数量不一致"
    )
    summary = {
        "wells": 127,
        "curves": 215,
        "samples": 59260,
        "versions": {
            key: {"wells": n, "samples": samples} for key, _, n, samples in CURVES
        },
    }
    refs = read(items[NATIVE + "logs-source.json"])
    check(
        refs
        == [
            {
                "run_id": run["run_id"],
                "sha256": digest,
                "summary": summary,
                "ship": folder,
                "source_sha256": source,
                "wells_sha256": hashes[1],
            }
            for run, folder in (
                (ai, FULL.rstrip("/")),
                (manual, "模型/手工-D3-D4-轨迹1cm"),
            )
        ],
        "测井来源批次、轨迹或曲线统计错误",
    )
    return digest


def _check_sticks(path, group):
    rows = _read_rows(path)
    check(
        rows[0] == ["UGSciPetrel", "1", "CL_Map_" + group[:8], group],
        "断层来源批次不符",
    )
    other = set()
    counts = {}
    sequence = 0
    for pos, row in enumerate(rows):
        if row[0] != "LINE":
            continue
        _, name, text = row
        match = re.fullmatch(r"(CL_fault[1-9]\d*)_stick([1-9]\d*)", name)
        if not match:
            check(name not in other, "重复的边界或迹线")
            other.add(name)
            continue
        size = int(text)
        data = rows[pos + 1 : pos + 1 + size]
        check(
            len(data) == size
            and size >= 2
            and all(
                len(x) == 3 and all(math.isfinite(float(v)) for v in x) for x in data
            ),
            "无效的深度域断层棒",
        )
        fault, index = match.groups()
        sticks, points = counts.get(fault, (0, 0))
        sequence += 1
        check(int(index) == sequence, "本批次的断层棒全局序号不连续或重复")
        counts[fault] = (sticks + 1, points + size)
    check(
        other == {"CL_boundary"} | {f"CL_trace{i}" for i in range(1, 60)}
        and set(counts) == {f"CL_fault{i}" for i in range(1, 35)}
        and sum(v[0] for v in counts.values()) == 188
        and sum(v[1] for v in counts.values()) == 1848,
        "断层编号、棒或点总数不符，或混入了边界和迹线",
    )
    return counts


def _log_geometry(rows):
    check(len(rows) == 2, "缺少测井曲线版本")
    for log, (curve, name, n, count) in zip(rows, CURVES):
        check(
            log["kind"] == "LOG"
            and log["name"] == name
            and log["curve"] == curve
            and log["samples"] == count
            and log["wells"] == n
            and log["missing"] == 0
            and log["native_domain"] == "MD"
            and log["native_index_verified"] is True
            and log["max_md_error_m"] == 0
            and 0 <= log["max_value_error"] <= (3e-8 if curve == "PORO" else 0)
            and log["template"] == ("Porosity" if curve == "PORO" else "General")
            and log["display_unit"].strip() == ("m3/m3" if curve == "PORO" else "")
            and re.fullmatch("[a-f0-9]{64}", log["child_signature"]),
            "测井曲线版本、索引、单位或数值有误 " + name,
        )


def _fault_geometry(rows, counts, batch):
    check(
        len(rows) == 34
        and len({p["folder_id"] for p in rows}) == 1
        and {p["name"]: (p["sticks"], p["samples"]) for p in rows} == counts
        and all(
            p["kind"] == "FAULT"
            and p["folder_name"] == batch
            and p["domain"] == "ELEVATION_DEPTH"
            and p["context_free"] is True
            and p["missing"] == p["max_xyz_error_m"] == 0
            and re.fullmatch("[a-f0-9]{64}", p["child_signature"])
            for p in rows
        ),
        "原生断层解释、文件夹、坐标或断层棒分组错误",
    )


def _inventory(order):
    return {k: v for part in order for k, v in PART_COUNTS[part].items()}


def _phase_checks(items, base, order, index, event):
    part = order[index]
    for n in range(len(order) + 1):
        row = read(items[base + f"stage-{n}-{part}.json"])
        check(
            row["sha256"] == event["sha256"]
            and row["batch"] == event["batch"]
            and row["verified"] is (n > index)
            and row["ready"] is (n <= index and (index < 3 or n >= 3))
            and row["before"] == row["after"]
            and _positive(row["before"]) == _inventory(order[:n])
            and row["objects"] == (event["objects"] if n > index else []),
            f"交接第 {n} 组后盘点错误 " + base + part,
        )


def _pipe_checks(items, base, part, event):
    before = read(items[base + f"ready-0-{part}.json"])
    after = read(items[base + f"verify-{part}.json"])
    check(
        before["before"] == before["after"] == event["before"]
        and after["before"] == after["after"] == event["after"]
        and before["sha256"] == after["sha256"] == event["sha256"]
        and before["batch"] == after["batch"] == event["batch"]
        and before["objects"] == []
        and after["objects"] == event["objects"]
        and before["ready"] is after["verified"] is True
        and before["verified"] is after["ready"] is False
        and before["unnamed"] is before["writable"] is before["name_blank"] is True
        and before["already_imported"] is after["inventory_only"] is False
        and after["content_matches"] is after["stage_owned"] is True,
        "真实管道写入前后盘点或回执有误 " + base + part,
    )
    if part in EXTENDED[3:]:
        check(
            before == read(items[base + f"ready-1-{part}.json"]),
            "补充组写入前未重新核对同一状态 " + part,
        )


def _extended_event(items, base, order, index, source, digest, mode):
    part = order[index]
    event = read(items[base + f"import-{part}.json"])
    geometry = read(items[base + f"geometry-{part}.json"])
    later = read(items[base + f"reopened-{part}.json"])
    group = source["group"]
    check(
        event["sha256"] == geometry["sha256"] == later["sha256"] == digest
        and event["batch"] == later["batch"] == f"CL_{PART_NAME[part]}_{group[:8]}"
        and event["records"]
        == geometry["records"]
        == later["records"]
        == PART_TOTALS[part]
        and event["group_sha256"] == later["group_sha256"] == group
        and event["units"] == "m/m/m/m"
        and event["crs_status"] == "unset"
        and event["inventory_only"] is False
        and all(
            event[k] is True
            for k in (
                "metric_confirmed",
                "same_group",
                "same_reference",
                "owned",
                "stage_owned",
                "same_digest",
                "content_matches",
                "verified",
            )
        )
        and _positive(event["before"]) == _inventory(order[:index])
        and _positive(event["after"]) == _inventory(order[: index + 1])
        and event["objects"] == geometry["objects"]
        and geometry["exact"] is True
        and _blocked_inventory(later)
        and later["objects"] == []
        and later["before"] == later["after"]
        and _positive(later["before"]) == _inventory(order),
        "交接工程摘要、单位、对象或保存后只读保护有误 " + base + part,
    )
    if part == "logs":
        check(
            event["summary"] == "LOG=2"
            and event["wells_sha256"] == source["digests"]["wells"]
            and event["logs_sha256"] == source["logs"],
            "测井来源文件错误",
        )
        _log_geometry(geometry["objects"])
    if part == "faults":
        check(event["summary"] == "FAULT=34", "断层数量错误")
        _fault_geometry(geometry["objects"], source["sticks"], event["batch"])
    if mode == "pipe":
        _pipe_checks(items, base, part, event)
    elif mode == "matrix":
        _phase_checks(items, base, order, index, event)
    return geometry["objects"]


def _extended_geometry(items, base, order, source, mode):
    groups = {
        part: _extended_event(
            items, base, order, i, source, source["digests"][part], mode
        )
        for i, part in enumerate(order)
    }
    if "tops" in groups:
        ids = _check_native_geometry([groups[part] for part in PARTS])
    else:
        standard = NATIVE + "D34-AI-27/"
        for k in PARTS[:3]:
            ref = read(items[standard + "geometry-" + k + ".json"])["objects"]
            check(
                [(r["kind"], r["name"]) for r in groups[k]]
                == [(r["kind"], r["name"]) for r in ref],
                "省略井分层时基础对象不符",
            )
        ids = {r["id"] for k in PARTS[:3] for r in groups[k]}
        check(len(ids) == 393, "基础组标识缺失或重复")
    extra = [p["id"] for k in ("logs", "faults") for p in groups.get(k, [])]
    if "faults" in groups:
        extra.append(groups["faults"][0]["folder_id"])
    check(
        len(set(extra)) == len(extra)
        and not ids.intersection(extra)
        and all(re.fullmatch(r"://[a-f0-9-]{36}/[a-f0-9-]{36}", v) for v in extra),
        "附加组或断层文件夹标识错误",
    )
    return ids | set(extra)


def _check_engine_binary(items, base):
    stamp = items[base + "active-binary.txt"].read_text("utf-8-sig").splitlines()
    check(
        len(stamp) == 2
        and stamp[1] == CURRENT_DLL
        and stamp[0].startswith("UGSci.PetrelBridge, Version=1.4.0.0,"),
        "实际加载的桥接文件摘要不匹配",
    )


def _test_engine(items, base, order, binary, *, observed=False):
    state = read(items[base + "engine-exit.json"])
    check(
        state["order"] == list(order)
        and state["teardown_returned"] is True
        and state["process_exit_code"] == 0
        and state["clean_shutdown"] is False
        and _exit_observation(state, "System.ArgumentException", observed),
        "独立引擎退出状态或顺序不符",
    )
    check(
        read(items[base + "before-reopen.json"])
        == read(items[base + "after-reopen.json"]),
        "独立工程重开前后内容不同",
    )
    if binary:
        _check_engine_binary(items, base)
        saved = read(items[base + "saved.json"])
        opened = read(items[base + "reopened.json"])
        check(
            saved["name"] == opened["name"] == "D34-Faults.pet"
            and saved["writable"] is True
            and opened["writable"] is False
            and all(
                p["open"] is p["project_file_present"] is True
                and p["dirty"] is p["unnamed"] is p["project_closed"] is False
                for p in [saved, opened]
            ),
            "没有执行保存和只读重开",
        )


def _expected_calls(events, source):
    info = {
        "op": "bridge.info",
        "ok": True,
        "batch": None,
        "sha256": None,
        "ready": None,
        "verified": None,
    }
    calls = [info]
    for i, row in enumerate(events[9:]):
        part = EXTENDED[i // 3]
        preflight = i % 3 == 0
        writing = i % 3 == 1
        digest = source["digests"][part]
        check(
            row["kind"] == part
            and row["records"] == PART_TOTALS[part]
            and row["status"] == ("ready" if preflight else "verified")
            and row["sha256"] == digest,
            "节点状态、输入摘要或记录数错误",
        )
        if i >= 9:
            calls.append(info)
            if writing:
                calls.append(calls[-2])
        calls.append(
            {
                "op": row["op"],
                "ok": True,
                "batch": f"CL_{PART_NAME[part]}_{source['group'][:8]}",
                "sha256": digest,
                "ready": None if writing else preflight,
                "verified": not preflight,
            }
        )
    return calls


def _ui_trace(items, base, engine, doc, confirmation):
    ui = read(items[base + "ui-verified.json"])
    prompt = read(items[base + "ui-draft.json"])
    check(
        ui["base"] == "http://127.0.0.1:5173"
        and ui["ui"] == "vite_5173"
        and ui["ai"] == "live_5173"
        and ui["api"] == "isolated_testclient"
        and ui["engine"] == engine
        and ui["confirmation"] == confirmation
        and ui["validated"] == [9, 27]
        and ui["errors"] == []
        and ui["completed"] is True
        and ui["received"] == 27
        and ui["stops"] == STOPS
        and ui["web_confirmed_steps"] == STOPS[3:]
        and prompt["steps"] == doc["steps"][:9]
        and prompt["breakpoints"] == [8, 9]
        and prompt["executed"] is False
        and prompt["mode"] == "ai"
        and prompt["model"] == LIVE_MODEL
        and 1 <= prompt["attempts"] <= 3
        and read(items[base + "ui-approved.json"])
        == {"steps": doc["steps"], "breakpoints": STOPS},
        "5173 生成、页面载入、断点、确认环境或回执不符",
    )
    for k in (8, 11, 20, 23, 26, 28, "proposal"):
        with items[base + f"ui-{k}.png"].open("rb") as stream:
            check(stream.read(8) == b"\x89PNG\r\n\x1a\n", "缺少有效的页面截图")


def _check_pipe_run(items, base, project, source, mode, ref):
    confirmation = "bridge_dialog" if mode == "interactive" else "isolated_fixture"
    record = read(items[base + "flow-evidence.json"])
    state = read(items[base + "test-ready.json"])
    engine = record["engine"]
    check(
        engine
        == {
            "pid": state["pid"],
            "protocol": 1,
            "version": "1.4.0",
            "hostVersion": "2022.2",
        }
        and state["unrelated_project"] is False
        and state["version"] == "1.4.0.0"
        and record["same_session"] is record["real_named_pipe"] is True
        and record["process_scope"] == "dedicated_sdk_child"
        and record["confirmation"] == confirmation
        and record["workflow"] == ("manual" if mode == "manual" else "ai")
        and record["reviewed_source"] == ref["run_id"]
        and record["run_id"] == project["run_id"]
        and record["hashes"] == ref["hashes"]
        and record["web_sha256"] == CURRENT_WEB
        and record["binary_sha256"] == CURRENT_DLL
        and read(items[base + "pipe-record.json"])
        == {
            "writes": 6,
            "checks": 15,
            "approvals": 6,
            "approval_mode": confirmation,
            "same_project": True,
        },
        "隔离运行边界、版本、原始批次或管道交接次数不符 " + mode,
    )
    doc = read(items[SIX + "full.json"])
    rows = record["events"]
    check(
        len(rows) == 27
        and [r["index"] for r in rows] == list(range(1, 28))
        and [r["op"] for r in rows] == [step["op"] for step in doc["steps"]]
        and [r["sha256"] for r in rows[:9]]
        == [ref["hashes"][k + ".npz"] for k in STAGES[:7]] + [None, None]
        and all(r["status"] is None and r["kind"] is None for r in rows[:9])
        and record["calls"] == _expected_calls(rows, source),
        "27 步交接与实际请求顺序或摘要不符 " + mode,
    )
    if mode in ("ui", "interactive"):
        _ui_trace(items, base, engine, doc, confirmation)
    elif mode == "manual":
        raw = read(items[base + "manual-tested-plan.json"])
        key = SIX + "full-manual.json"
        saved = read(items[key])
        entry = read(items[SIX + "library-manual.json"])
        for index, defaults in (
            (2, {"well_units": ""}),
            (6, {"same_k_radius_m": 0, "min_wells": 1, "estimator": "idw"}),
            (8, {"mapaxes": False}),
        ):
            raw["steps"][index]["params"] = {
                **defaults,
                **raw["steps"][index]["params"],
            }
        check(
            raw == saved
            and saved["steps"] == doc["steps"]
            and entry["name"] == saved["name"] != doc["name"]
            and entry["file"] == "full-manual.json"
            and entry["doc_sha256"] == sha(items[key])
            and entry["steps"] == 27
            and entry["revision"] >= 1
            and entry["breakpoints"] == saved["breakpoints"] == STOPS,
            "手工流程、参数默认值或已保存的断点不符",
        )
    return engine["pid"]


def _check_fault_rejections(items):
    base = BINARY_QA + "mut/"
    record = read(items[base + "mutation.json"])
    before = read(items[base + "pre-tamper.json"])
    shifted = read(items[base + "other-filename.json"])
    check(
        record
        == {
            "same_object": True,
            "initial_verified": True,
            "source": "CL_fault1_stick1",
            "vertices": 20,
            "offset_m": 0.25,
            "code": "GEOLOGY_PRIOR_MISMATCH",
            "target": "Map",
            "unsaved": True,
        }
        and before["content_matches"] is before["verified"] is True
        and before["objects"] == read(items[base + "import-faults.json"])["objects"]
        and before["sha256"] == shifted["sha256"]
        and before["batch"] == shifted["batch"]
        and shifted["ready"] is shifted["verified"] is shifted["stage_owned"] is False
        and shifted["blocked_code"] == "GEOLOGY_FAULTS_PREREQUISITES"
        and shifted["before"] == shifted["after"],
        "故意改变坐标或替换来源后的保护证据失效",
    )
    partial = read(items["检查/Bridge-1.3.0/partial-write.json"])
    check(
        partial["before"] == partial["after"]
        and partial["before"]["WELL_LOG"] == partial["before"]["LOG"] == 1
        and partial["ready"] is partial["verified"] is partial["stage_owned"] is False
        and partial["blocked_code"] == "GEOLOGY_TEST_PROJECT_REQUIRED",
        "未能拦住残留的半组测井曲线",
    )


def _check_group_orders(items, source):
    for key, order in (
        ("only", PARTS[:3] + ("logs",)),
        ("swap", PARTS[:3] + ("logs", "tops")),
    ):
        base = "检查/Bridge-1.3.0/" + key + "/"
        _test_engine(items, base, order, False)
        _extended_geometry(items, base, order, source, "subset")
    for key, order in (
        ("ai", EXTENDED),
        ("manual", EXTENDED),
        ("only", PARTS[:3] + ("faults",)),
        ("swap", PARTS[:3] + ("faults", "logs", "tops")),
    ):
        base = BINARY_QA + key + "/"
        _test_engine(items, base, order, True)
        _extended_geometry(items, base, order, source, "matrix")
        if key != "swap":
            rec = read(items[base + "offline-replay.json"])
            check(
                rec["groups"] == list(order)
                and rec["generated_sha256_count"] == 22
                and rec["ok"] is True
                and rec["live_petrel"] is False
                and rec["mode"] == "offline replay of recorded Ocean receipts"
                and rec["steps"] == 3 * len(order)
                and rec["calls"] == 4 * len(order) - 3
                and rec["faults"]
                == {
                    "faults": 34,
                    "ids_folders_signatures_match": True,
                    "max_error_m": 0,
                    "points": 1848,
                    "sticks": 188,
                    "state_after_each_group": ["blocked"] * 3
                    + ["ready"] * (len(order) - 3)
                    + ["verified"],
                },
                "离线回放状态或记录与实际组次不符 " + key,
            )
    _check_fault_rejections(items)


def _extended_source(items, digests, batches):
    ai = read(items[FULL + "run.json"])
    manual = batches["手工-D3-D4-轨迹1cm"][0]
    hashes, group = _check_native_exchange(items, digests, ai, manual)
    logs = _check_log_input(items, digests, ai, manual, hashes, group)
    source = {
        "group": group,
        "digests": dict(zip(EXTENDED, [*hashes, logs, hashes[0]])),
        "logs": ai["hashes"]["logs.npz"],
        "sticks": _check_sticks(items[FULL + "ocean.tsv"], group),
    }
    return ai, manual, source


def check_extended(items, digests, batches):
    ai, manual, source = _extended_source(items, digests, batches)
    _check_native_flow(items, digests, ai, manual, FIVE, EXTENDED[:-1])
    _check_native_flow(items, digests, ai, manual, SIX, EXTENDED)
    logs = read(items[NATIVE + "logs-projects.json"])
    full = read(items[NATIVE + "faults-projects.json"])
    check(
        [(x["name"], x["run_id"]) for x in logs]
        == [("Native-AI-Logs", ai["run_id"]), ("Native-Manual-Logs", manual["run_id"])]
        and [x["name"] for x in full] == ["D34-AI-27", "D34-Manual-27", "D34-UI-27"]
        and len({x["run_id"] for x in logs + full}) == 5
        and all(
            re.fullmatch(r"[0-9a-f]{16}", x["run_id"])
            and x["files"] == 12
            and x["mode"] == "engine"
            and x["stem"] == ("D34-Logs" if x in logs else "D34-Faults")
            for x in logs + full
        ),
        "五组或六组交接工程与批次不符",
    )
    ids = set()
    pids = set()
    for n, p in enumerate(logs + full):
        _check_native_zip(items, digests, p)
        base = NATIVE + p["name"] + "/"
        if n < 2:
            current = _extended_geometry(items, base, EXTENDED[:-1], source, "matrix")
        else:
            _test_engine(items, base, EXTENDED, True)
            current = _extended_geometry(items, base, EXTENDED, source, "pipe")
            pids.add(
                _check_pipe_run(
                    items,
                    base,
                    p,
                    source,
                    ("ai", "manual", "ui")[n - 2],
                    manual if n == 3 else ai,
                )
            )
        check(not ids.intersection(current), "不同测试工程的对象标识重复")
        ids.update(current)
    check(
        len(pids) == 3
        and read(items[DESKTOP + "Petrel-live-catalog.json"])["bridge"]["pid"]
        not in pids,
        "三个独立进程与桌面 PID 必须可区分",
    )
    _check_group_orders(items, source)
    print(
        "五组和六组工程复核通过。三次 27 步运行使用独立 Ocean 引擎和测试确认，含一次 5173 页面实测。"
    )


def _current_packages(items, digests):
    for version, base, n, web, bridge, pip, dll, count in (
        (
            "1.10.0",
            "检查/早期验证/1.10.0/安装包/",
            45,
            "7ea00646f4ae3ca083fffc6d1ffa8981871a1bc66df154a329bf083784510feb",
            "1.3.0",
            "f292031e49be84e932ff476931818fc0dab78b3191e7098d21a935df203b38f0",
            "a0716dc33dbdc0cc3fe4f8cd65d12f16b9d653f8f92e03d15409b4752b383077",
            568,
        ),
        (
            CURRENT,
            DESKTOP_BASE,
            46,
            CURRENT_WEB,
            "1.4.0",
            "b09ab6465ebb77e63cf1615dfa3bbd9232eb7cddb34096bcb4692fd13ddd04a0",
            CURRENT_DLL,
            589,
        ),
    ):
        bundle = base + "petrel-" + version + ".zip"
        ocean = base + "UGSci.PetrelBridge.pip"
        check(
            digests[bundle] == web
            and digests[ocean] == pip
            and (version != CURRENT or digests[CURRENT_PIPE] == pip),
            "插件或桥接包摘要不符 " + version,
        )
        with ZipFile(items[bundle]) as z:
            check(
                len(z.namelist()) == len(set(z.namelist())) == n
                and z.testzip() is None
                and json.loads(z.read("plugin.json"))["version"] == version
                and len(json.loads(z.read("native_steps.json"))) == 60
                and all(
                    z.read(x)
                    for x in (
                        "debugger.py",
                        "library.py",
                        "modeling_agent.py",
                        "geomodel/log_export.py",
                        "ui/dist/index.js",
                    )
                )
                and ("geomodel/fault_export.py" in z.namelist())
                == (version == CURRENT),
                "插件包内实现或步骤不符 " + version,
            )
            if version == CURRENT:
                for key, label in (
                    ("README.md", "插件操作指南.md"),
                    ("requirements-geology.txt", "requirements-geology.txt"),
                    ("FLOWFORGE.md", "FLOWFORGE.md"),
                ):
                    check(
                        z.read(key)
                        == items[base + label].read_bytes().replace(b"\r\n", b"\n"),
                        "随包说明与扩展不符 " + key,
                    )
        with ZipFile(items[ocean]) as z:
            check(
                len(z.namelist()) == 3
                and z.testzip() is None
                and set(z.namelist())
                == {
                    "Plugin.xml",
                    "UGSci.PetrelBridge.dll",
                    "UGSci.PetrelBridge_Manifest.xml",
                }
                and ElementTree.fromstring(z.read("Plugin.xml")).findtext(
                    "Plugin/PluginId"
                )
                == "://UGSci.PetrelBridge/" + bridge + ".0"
                and hashlib.sha256(z.read("UGSci.PetrelBridge.dll")).hexdigest() == dll,
                "桥接包或程序集摘要与引擎不符 " + version,
            )
        log = items["检查/插件回归-" + version + ".log"].read_text("utf-8-sig")
        tests = items["检查/Petrel单元测试-" + version + ".log"].read_text("utf-8-sig")
        check(
            "Matched all public group Workstep properties: 60" in log
            and "Verified registered tools: 50" in log
            and log.strip().endswith("Clean unload")
            and tests.strip().splitlines()[-1].startswith(str(count) + " passed in "),
            "插件包回归或后端用例数不符 " + version,
        )
    for name, message in {
        "ocean140-approval": "PASS 26 hidden WinForms owner, placement, PID, cancel, timeout and disconnect checks",
        "ocean140-pip": "PASS isolated PIP lifecycle and read-only IPC (outside Petrel)",
        "Geo-4": "Geology offline checks passed: 1794",
        "Geo-5": "Geology offline checks passed: 1796",
        "Geo-Fault": "Geology offline checks passed: 557",
        "Ocean-13-individual": "Total suites: 13  TSV: 39  Checks: 19549",
        "OpsOceanTests": "Ocean offline checks passed, 60 distinct native routes.",
        "OpsTests": "Operation inputs and calculations passed: 30 checks.",
        "test-pipe": "PASS named pipe, WinForms UI, framing, UTF-8, limits, approval, project and target checks, replay, timeout",
    }.items():
        check(
            items[BINARY_QA + name + ".log"]
            .read_text("utf-8-sig")
            .strip()
            .endswith(message),
            "缺少原生回归结果 " + name,
        )


def _check_older_bridge(items, digests, version):
    host = read(items[DESKTOP + "Petrel-live-catalog.json"])["bridge"]
    ref = read(items[FULL + "run.json"])
    tests = [("AI建模与井分层交接", NATIVE_FLOW), ("测井交接版本保护", FIVE)]
    if version == CURRENT:
        tests.append(("断层解释版本保护", SIX))
    for label, workflow in tests:
        base = "检查/5173-" + version + "/" + label + "/"
        data = read(items[base + "verified.json"])
        plan = read(items[base + "draft.json"])
        doc = read(items[workflow + "full.json"])
        check(
            data["bridge"] == host
            and host["version"] == "1.2.0"
            and data["reference"] == ref["run_id"]
            and data["reference_sha256"] == digests[FULL + "run.json"]
            and data["checked_draft"] == digests[workflow + "full.json"]
            and data["same_clean_project"] is True
            and data["project_writes"] == 0
            and data["ai_attempts"] == plan["attempts"]
            and 1 <= plan["attempts"] <= 3
            and plan["steps"] == doc["steps"][:9]
            and plan["breakpoints"] == [8, 9]
            and plan["model"] == LIVE_MODEL
            and plan["executed"] is False,
            "旧桥接桌面状态、模型或草稿不符 " + label,
        )
        if workflow == NATIVE_FLOW:
            events = data["events"]
            loaded = read(items[base + "draft-21.json"])
            check(
                data["validated"] == [9, 21]
                and data["stops"] == STOPS[:4]
                and all(loaded[k] == doc[k] for k in ["steps", "breakpoints"])
                and len(events) == 10
                and [r["index"] for r in events] == list(range(1, 11))
                and [r["op"] for r in events] == [s["op"] for s in doc["steps"][:10]]
                and all(r["run_id"] == events[0]["run_id"] for r in events)
                and events[7]["passed"] is True
                and events[7]["inverted_cells"] == 0
                and set(events[8]["reference_matches"]) == RUN_FILES
                and events[8]["matched_exports"]
                == {k: ref["hashes"][k] for k in EXPORTS}
                and events[9]["kind"] == "surfaces"
                and events[9]["ready"] is events[9]["empty"] is True
                and events[9]["sha256"] == ref["hashes"]["ocean.tsv"],
                "21 步兼容流程或首个写入断点被越过 " + version,
            )
        else:
            check(
                data["blocked_old_bridge"] is True
                and data["validated"] == data["events"] == data["stops"] == [],
                "旧桥接错误放行 " + label,
            )


def check_current(items, digests, _batches):
    _current_packages(items, digests)
    for version in ("1.10.0", CURRENT):
        _check_older_bridge(items, digests, version)
    refs = read(items[CURRENT_UI + "知识库与AI问答.json"])
    check(
        len(refs["counts"]) == 19
        and sum(refs["counts"].values()) == refs["total"] == 56784
        and len(refs["queries"]) == 23
        and all(n > 0 for n in refs["queries"].values())
        and all(
            "Ocean API / " + k in refs["queries"]
            for k in (
                "CreateMarker",
                "WellLogVersion",
                "SetSamples",
                "CreateFaultInterpretation",
                "FaultInterpretationPolyline",
            )
        )
        and refs["scope_miss_prevented"] is True
        and refs["writes"] == 0
        and refs["adviser"]["executed"] is False
        and refs["adviser"]["answered"] is True,
        "本机资料、专用检索或只读问答缺失",
    )
    plans = read(items[CURRENT_UI + "AI编排回归.json"])
    revisions = read(items[CURRENT_UI + "多轮编排.json"])
    for doc, key, tag in (
        (plans, "D3–D4 · AI 地质建模", "AI-D3-D4"),
        (revisions, "D2–D5 · AI 多砂组限距与精细井轨迹", "AI-D2-D5-多砂组限距"),
    ):
        check(
            doc["document_sha256"] == digests["流程/" + key + ".json"]
            and doc["reference_sha256"] == digests["模型/" + tag + "/run.json"],
            "AI 回归引用了其他流程",
        )
    cases = plans["cases"]
    by_name = {row["name"]: row for row in cases}
    check(
        plans["endpoint"] == "model/plan"
        and len(cases) == len(by_name) == 19
        and all(
            row["passed"] is True
            and row["executed"] is False
            and row["model"] == LIVE_MODEL
            and 1 <= row["attempts"] <= 3
            for row in cases
        )
        and by_name["well-logs-faults"]["length"]
        == by_name["faults-only"]["length"]
        == 9
        and by_name["well-logs-faults"]["points"] == [8, 9]
        and by_name["faults-only"]["points"] == [9]
        and by_name["well-logs-faults"]["fields"]
        == {"nx": 64, "ny": 72, "nz": 8, "well_tolerance_m": 0.01},
        "AI 编排用例、交接准备参数或断点不符",
    )
    rounds = revisions["rounds"]
    check(
        revisions["project_writes"] == 0
        and revisions["reloaded"] is True
        and revisions["local_steps"] == []
        and revisions["post_operations"] == ["model/plan", "plan"]
        and [r["round"] for r in rounds] == list(range(1, 8))
        and [r["steps"] for r in rounds] == [3] + [9] * 6
        and [r["breakpoints"] for r in rounds] == [[3]] * 3 + [[3, 8, 9]] * 4
        and [r["restart_at"] for r in rounds] == [None, None, 7, None, 9, 7, None]
        and all(
            r["executed"] is False
            and r["model"] == LIVE_MODEL
            and 1 <= r["attempts"] <= 3
            for r in rounds
        ),
        "七轮连续修订、参数保留、断点或重新载入失败",
    )
    print(
        "1.11.0 工作台和 1.4.0 桥接包通过核对，实测 19 个 AI 编排场景、七轮修订和 23 项资料检索。"
    )


DESKTOP_LATEST = "检查/5173-1.11.0/真实桌面/"
DESKTOP_MANUAL = "检查/5173-1.11.0/手工桌面/"
DESKTOP_PROJECTS = (
    ("D34-Manual-21", "D34-Manual-21", "desktop21", 115, "5cff0a0be9574aa8"),
    ("D34-UI-21", "D34-UI-21", "desktop21", 162, "2541ea4c48d645c0"),
    ("D34-Desktop-27", "D34-Faults", "desktop27", 104, "4e0303a4ef7643f2"),
)


def _saved_desktop(items, digests, project, parts, source):
    base = NATIVE + project["name"] + "/"
    _check_native_zip(items, digests, project)
    _check_engine_binary(items, base)
    start = read(items[base + "initial.json"])
    end = read(items[base + "reopened.json"])
    check(
        start["open"] is start["unnamed"] is start["writable"] is True
        and start["dirty"] is start["project_file_present"] is False
        and end["name"] == project["stem"] + ".pet"
        and end["open"] is end["project_file_present"] is True
        and end["unnamed"]
        is end["writable"]
        is end["dirty"]
        is end["project_closed"]
        is False
        and read(items[base + "engine-exit.json"])["order"] == list(parts)
        and read(items[base + "known-files.json"])
        == read(items[base + "before-reopen.json"]),
        "重开工程名称、只读状态或文件清单有误 " + base,
    )
    return _extended_geometry(items, base, parts, source, "desktop")


def _desktop_run(items, ai, run_id, base):
    manual = base == DESKTOP_MANUAL
    ui = read(items[base + "ui-verified.json"])
    draft = read(items[base + "ui-draft.json"])
    plan = read(items[base + "ui-approved.json"])
    ref = read(items[NATIVE_FLOW + "full.json"])
    check(
        ui["base"] == "http://127.0.0.1:5173"
        and ui["ui"] == "vite_5173"
        and ui["api"] == "live_5173"
        and ui["ai"] == ("not_used" if manual else "live_5173")
        and ui["confirmation"] == "desktop_dialog"
        and ui["stops"] == STOPS[:7]
        and ui["web_confirmed_steps"] == STOPS[3:7]
        and ui["validated"] == ([9, 9, 21] if manual else [9, 21])
        and ui["received"] == 21
        and ui["completed"] is True
        and ui["errors"] == []
        and ui["engine"]
        == {"pid": 78656, "version": "1.2.0", "protocol": 1, "hostVersion": "2022.2"},
        "桌面 21 步的连接、断点或确认记录不符 " + base,
    )
    if manual:
        original = ref["steps"][8]
        initial = {
            "op": original["op"],
            "params": {**original["params"], "well_tolerance_m": 0.0},
        }
        check(
            ui["mode"] == "manual"
            and draft
            == {
                "mode": "manual",
                "steps": [*ref["steps"][:8], initial],
                "breakpoints": [],
                "executed": False,
            }
            and plan["steps"][8]["params"]["well_tolerance_m"] == 0.01,
            "手工草案或轨迹采样调整与实测不符",
        )
    else:
        check(
            draft["mode"] == "ai"
            and draft["attempts"] == 1
            and draft["executed"] is False
            and draft["model"] == LIVE_MODEL
            and draft["steps"] == plan["steps"][:9]
            and draft["breakpoints"] == STOPS[:2],
            "桌面 AI 草案或初始断点有误",
        )
    check(
        plan["steps"] == ref["steps"]
        and plan["breakpoints"] == ref["breakpoints"]
        and read(items[base + "matched.json"])
        == {"run_id": run_id, "reference": ai["run_id"], "hashes": ai["hashes"]},
        "已确认流程或 22 份文件摘要不一致 " + base,
    )
    first = read(items[base + "first-9.json"])
    check(len(first) == 9, "桌面试跑前九步缺失")
    for n, stage in enumerate(STAGES):
        expected = read(items[FULL + stage + ".json"])
        row = first[n]
        fields = (
            "stage",
            "params",
            "parent",
            "sha256",
            "batch_sha256",
            "nx",
            "ny",
            "nz",
            "passed",
            "active_cells",
            "total_cells",
            "inverted_cells",
        )
        check(
            row["index"] == n + 1
            and row["ok"] is True
            and row["op"] == plan["steps"][n]["op"] == "geology." + stage
            and row["run_id"] == run_id
            and {
                k: v for k, v in row.items() if k not in ("index", "ok", "op", "run_id")
            }
            == {k: expected[k] for k in fields if k in expected},
            "桌面试跑阶段参数、校验值或批次有误 " + stage,
        )
    return plan, ui["engine"]["pid"]


def _desktop_confirmations(items, project, plan, pid, base):
    evidence = NATIVE + project["name"] + "/"
    run_id = project["run_id"]
    ids = set()
    for part, i in zip(PARTS, STOPS[3:7]):
        rows = []
        for j in (i - 1, i, i + 1):
            row = read(items[base + f"step-{j}.json"])
            result = row["result"]
            check(
                row["ok"] is True
                and row["index"] == j
                and row["op"] == plan["steps"][j - 1]["op"]
                and result["kind"] == part
                and result["run_id"] == run_id
                and re.fullmatch(r"[0-9a-f]{32}", row["request_id"])
                and row["request_id"] not in ids,
                f"桌面第 {j} 步请求、操作或批次有误",
            )
            ids.add(row["request_id"])
            rows.append(result)
        before, event, after = rows
        pending = read(items[base + f"paused-{i}.json"])
        check(
            event == read(items[evidence + f"import-{part}.json"])
            and pending
            == {
                "index": i,
                "pid": pid,
                "batch": event["batch"],
                "sha256": event["sha256"],
                "records": event["records"],
                "ready": True,
                "run": run_id,
            }
            and before["before"] == before["after"] == event["before"]
            and after["before"] == after["after"] == event["after"]
            and all(
                before[k] == event[k] == after[k]
                for k in ("batch", "sha256", "group_sha256", "records")
            )
            and before["objects"] == []
            and after["objects"] == event["objects"]
            and before["transfer_status"] == "ready"
            and event["transfer_status"] == after["transfer_status"] == "verified"
            and before["unnamed"] is before["writable"] is before["ready"] is True
            and before["verified"]
            is before["already_imported"]
            is after["ready"]
            is False
            and after["verified"]
            is after["stage_owned"]
            is after["content_matches"]
            is True,
            "桌面写入确认、实测回执或只读复查不符 " + part,
        )


def _desktop_values(value):
    """Strip per-project native keys after verifying each project's stable IDs."""
    if isinstance(value, dict):
        return {
            k: _desktop_values(v)
            for k, v in value.items()
            if k not in ("id", "child_signature")
        }
    if isinstance(value, list):
        return [_desktop_values(v) for v in value]
    return value


def check_desktop_latest(items, digests, batches):
    ai, _, source = _extended_source(items, digests, batches)
    projects = read(items[NATIVE + "manual-view-project.json"]) + read(
        items[NATIVE + "saved-view-projects.json"]
    )
    check(
        tuple(
            (p["name"], p["stem"], p["mode"], p["files"], p["run_id"]) for p in projects
        )
        == DESKTOP_PROJECTS,
        "桌面工程、执行批次或工程类型错误",
    )
    manual, four, six = projects
    used = set()
    for project, base in ((manual, DESKTOP_MANUAL), (four, DESKTOP_LATEST)):
        ids = _saved_desktop(items, digests, project, PARTS, source)
        check(used.isdisjoint(ids), "两个独立桌面工程出现相同对象 ID")
        used.update(ids)
        plan, pid = _desktop_run(items, ai, project["run_id"], base)
        _desktop_confirmations(items, project, plan, pid, base)
    check(
        used.isdisjoint(_saved_desktop(items, digests, six, EXTENDED, source)),
        "六组桌面工程与四组对象 ID 重合",
    )

    def geometry(p, part):
        return _desktop_values(
            read(items[NATIVE + p["name"] + "/geometry-" + part + ".json"])
        )

    for part in PARTS:
        check(
            geometry(manual, part) == geometry(four, part),
            "手工与 AI 桌面工程回读对照不同 " + part,
        )
    origin = NATIVE + "D34-UI-27/"
    trace = read(items[origin + "flow-evidence.json"])
    saved = NATIVE + six["name"] + "/"
    check(
        trace["run_id"] == six["run_id"]
        and trace["confirmation"] == "isolated_fixture"
        and trace["engine"]["pid"] != pid
        and trace["process_scope"] == "dedicated_sdk_child"
        and all(
            read(items[origin + k + "-" + part + ".json"])
            == read(items[saved + k + "-" + part + ".json"])
            for part in EXTENDED
            for k in ("geometry", "import")
        ),
        "保存三维视图前后对象、几何或六组来源不符",
    )
    print(
        "手工与 AI 各 21 步，共 8 次桌面确认。两套桌面工程、六组视图副本与 381 个工程文件均通过复核。"
    )


MODULE_27 = NATIVE + "D34-Bridge-27/"
CONFIRMATION_SHOTS = {
    11: "8216efe5b64150317b4180174e38c20c209596ad19eed07c4695e130748a3cf2",
    14: "060208d2106711ab7f71159901345cade52f2f0a1e180f5df2c25fe8e13d973c",
    17: "cb94f72831984211f5aecf86f5cf6addadc6864889e4a443ed9ecbc0c54f02f8",
    20: "1b6d7500c32a441d9f7f1d15e080135edbca99fb3f9425125ea9cb5ba2c68555",
    23: "4ff1a32bfc0d5692024d40b7d609c6aa014b14de0c209491da9abd324f575f7e",
    26: "1076ae9706c86bcaa8cf479749284819522ffb888227ca4d498ae6375df4fb78",
}


def check_interactive_module(items, digests, batches):
    ai, _, source = _extended_source(items, digests, batches)
    base = MODULE_27
    projects = read(items[NATIVE + "module-project.json"])
    check(len(projects) == 1, "缺少单独运行的模块验收工程")
    project = projects[0]
    check(
        project["run_id"] == "a24f8390ddf74c7d"
        and project["mode"] == "engine"
        and project["files"] == 12
        and project["name"] == "D34-Bridge-27"
        and project["stem"] == "D34-Faults"
        and project["pet_sha256"]
        == "27ed3bbf6ace7daad265ac1f80b567c74b15d1d059f7b93aa1d8f22b0e65f8a8",
        "六次对话框确认的工程身份错误",
    )
    _check_native_zip(items, digests, project, observed=True)
    _test_engine(items, base, EXTENDED, True, observed=True)
    _extended_geometry(items, base, EXTENDED, source, "pipe")
    pid = _check_pipe_run(items, base, project, source, "interactive", ai)
    state = read(items[base + "test-ready.json"])
    check(
        pid == 363436
        and state["module"] == "UGSci.PetrelBridge.BridgeModule"
        and state["sdk"] == "2022.2"
        and state["window"] == 20000736
        and state["confirmation"] == "bridge_dialog"
        and read(items[base + "matched.json"])
        == {
            "run_id": project["run_id"],
            "reference": ai["run_id"],
            "hashes": ai["hashes"],
        },
        "隔离模块与测试确认、项目批次或安装包混用",
    )
    trace = items[base + "stages.log"].read_text("utf-8-sig")
    position = -1
    for marker in (
        f"process={pid}",
        "blank=True dirty=False writable=True",
        "unmodified module ready in blank test project",
        "module disintegrated",
        "save to new file",
        "closed, reopening read-only",
        "persistent readback complete",
        "full module test complete",
        "teardown complete",
        "domain completed code=0",
        "Process exit, domain=2",
        "Unhandled System.ArgumentException terminating=False",
        "Unhandled System.ArgumentException terminating=False",
    ):
        position = trace.find(marker, position + 1)
        check(position != -1, "模块生命周期或退出诊断缺失 " + marker)
    for part, n in zip(EXTENDED, STOPS[3:]):
        ready = read(items[base + f"ready-0-{part}.json"])
        geo = read(items[base + f"geometry-{part}.json"])
        check(
            digests[base + f"approve-{n}.jpg"] == CONFIRMATION_SHOTS[n]
            and read(items[base + f"paused-{n}.json"])
            == {
                "index": n,
                "pid": pid,
                "ready": True,
                "run": project["run_id"],
                "batch": ready["batch"],
                "records": ready["records"],
                "sha256": ready["sha256"],
            }
            and geo["dirty"] is True
            and f"compared {part} n={len(geo['objects'])} same IDs and metadata=True dirty=True"
            in trace,
            f"第 {n} 步窗口、预检或重开核对状态错误",
        )
    for part, key in (
        ("tops", "marker_summary"),
        ("logs", "log_summary"),
        ("faults", "fault_summary"),
    ):
        check(
            read(items[base + f"recheck-{part}.json"])
            == {
                "raw_equal": True,
                "changed": [],
                "added_by_workbench": sorted(
                    ("elapsed_s", "kind", key, "run_id", "transfer_status")
                ),
            },
            "可选组原始复查与工作台补充字段不符 " + part,
        )
    print(
        "独立 Ocean 引擎内的 Bridge 1.4.0 模块完成 27 步、6 次窗口确认和 15 次核对。重开文件一致，退出异常已单列。"
    )


REUSE_UI = CURRENT_UI + "流程复用/"


def _export_hash(doc):
    # JSON in the UI has a single number type. Keep booleans distinct from integers.
    def plain(obj):
        if isinstance(obj, dict):
            return {k: plain(v) for k, v in obj.items()}
        if isinstance(obj, list):
            return [plain(item) for item in obj]
        return int(obj) if isinstance(obj, float) and obj.is_integer() else obj

    normalized = {"workflowSteps": {}, "breakpoints": [], **doc}
    payload = json.dumps(
        plain(normalized),
        ensure_ascii=False,
        allow_nan=False,
        sort_keys=True,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def check_flow_reuse(items, digests, batches):
    receipt = read(items[REUSE_UI + "verified.json"])
    library = read(items[REUSE_UI + "library-check.json"])
    saved = NATIVE_FLOW + "full-manual.json"
    special = {saved, RESUME + "workflow.json"}
    expected = {
        path
        for path in items
        if re.fullmatch(
            r"流程/[^/]+\.json|Petrel交接流程/(?:含测井/|六组/)?(?:ai|manual|full|full-manual)\.json",
            path,
        )
    } | special
    entries = receipt["inputs"]
    records = library["definitions"]
    online = {r["path"]: r for r in records}
    check(
        receipt["url"] == library["url"] == "http://127.0.0.1:5173/petrel"
        and receipt["contexts"] == 2
        and receipt["errors"] == []
        and receipt["requests"]
        == {"plan": 64, "library": 67, "schema": 3, "instances": 3}
        and library["workbench"] == CURRENT
        and library["methods"] == ["GET /api/petrel/library"]
        and len(expected) == len(entries) == 22
        and {row["path"] for row in entries} == expected
        and len({row["name"] for row in entries}) == 22
        and len(records) == len(online) == 20
        and set(online) == expected - special
        and sum(r["steps"] for r in entries) == 309,
        "流程复用记录缺失、重复、请求异常或来源不符",
    )
    for r in entries:
        # Only look up paths already indexed in the supplied directory.
        path = r["path"]
        flow = read(items[path])
        encoded = _export_hash(flow)
        check(
            digests[path] == r["sha256"]
            and r["name"] == flow["name"]
            and r["steps"] == len(flow["steps"])
            and r["breakpoints"] == flow["breakpoints"]
            and r["file"] == r["reloaded"] == encoded
            and (
                ("library" not in r)
                if path in special
                else (
                    r["library"] == encoded == online[path]["definition_sha256"]
                    and online[path]["name"] == flow["name"]
                )
            ),
            "流程参数、文件、重载或流程库摘要不符 " + path,
        )
    manual = read(items[saved])
    approved = read(items[DESKTOP_MANUAL + "ui-approved.json"])
    check(
        _export_hash(manual) == _export_hash({**approved, "name": manual["name"]})
        and manual["breakpoints"] == STOPS[:7]
        and len(manual["steps"]) == 21,
        "可复用的手工 21 步定义与桌面确认时不符",
    )
    for filename, digest in {
        "ai-27.png": "07cb6a4b44cafccbad4cfbc8fb5f81fa0fde58c985bd5710d61cd763930788a2",
        "manual-21.png": "c951fdd13ccc0b1fc6961d1b52dc3094644cce3d3a9bcdc3b1950355c2bb3546",
        "study-flows-5173.py": "6879515dfe2f8b21ad5f5ea4806fe919f2937d8230690c22cde045b9b6486fd5",
    }.items():
        check(
            digests[REUSE_UI + filename] == digest,
            "流程复用的截图或复验脚本变化 " + filename,
        )
    print("核实 22 份流程导入、22 份草稿重开和 20 套跨浏览器复用的 64 次校验。")


BENCH_UI = "e68f163be4ef4e1ef455bfc5a2bc05df9a2bc61c45585964d5a48f8a0c0aefa5"


def _check_reads(host):
    inventory = (
        "project.info",
        "wells.list",
        "grids.list",
        "surfaces.list",
        "cases.list",
        "workflows.list",
    )
    segments = [
        ("按断点运行", [1, 2], "第 3 步前"),
        ("继续", [], "预检暂停 · 第 3 步前"),
        ("单步", [3], "第 4 步前"),
        ("继续", [4, 5], "第 6 步前"),
        ("仅运行当前", [6], "本次执行结束"),
        ("运行区间", [2], "第 3 步前"),
        ("继续", [3, 4], "本次执行结束"),
    ]
    expected = []
    for _, reads, _ in segments:
        if not reads:
            expected.append(
                {
                    "index": 3,
                    "end": 5,
                    "blocked": 4,
                    "code": "INVALID_ARGUMENT",
                    "executed": False,
                }
            )
        for i in reads:
            expected.append(
                {
                    "index": i,
                    "end": reads[-1],
                    "op": inventory[i - 1],
                    "completed": list(range(1, i + 1)),
                }
            )
    check(
        host["bridge"] == "1.2.0"
        and host["unnamed_clean_same_session"] is True
        and host["breakpoints"] == [3, 6]
        and host["requests"]
        == {
            "schema": 2,
            "instances": 4,
            "connection": 2,
            "library": 3,
            "plan": 2,
            "debug": 10,
        }
        and [(a["action"], a["receipts"], a["status"]) for a in host["actions"]]
        == segments
        and host["events"] == expected
        and host["events"][2]["executed"] is False,
        "实机暂停、预检、单步、按区间续跑或只读回执不符",
    )


def _check_composition(items, manual, ai):
    # The 21-step hand-built template has the same numeric values as the
    # 27-step handoff. Browser exports use the exact JSON representation below.
    first = read(items["Petrel交接流程/full-manual.json"])["steps"]
    full = read(items["Petrel交接流程/六组/full-manual.json"])["steps"]
    check(
        len(first) == 21 and len(full) == 27 and first == full[:21],
        "手工建模流程前缀不符",
    )
    parts = ["surfaces", "wells", "grid", "tops", "logs", "faults"]
    for kind, order in (
        ("all", parts[:3]),
        ("all_tops", parts[:4]),
        ("base_faults", parts[:3] + ["faults"]),
        ("all_logs", parts[:5]),
        ("all_faults", parts),
    ):
        expect = first[:18]
        for part in order[3:]:
            start = 9 + 3 * parts.index(part)
            expect.extend((first if part == "tops" else full)[start : start + 3])
        digest = hashlib.sha256(
            json.dumps(
                expect, sort_keys=True, ensure_ascii=False, separators=(",", ":")
            ).encode()
        ).hexdigest()
        check(
            manual[kind]
            == {
                "groups": order,
                "count": len(expect),
                "steps": digest,
                "breakpoints": STOPS[: len(order) + 3],
            },
            "手工拼装的组别、参数或断点不符 " + kind,
        )
    check(
        manual["all_components_and_limit"] == 40
        and manual["chained_areas"] == [4000, 4472.13595499958]
        and manual["model_repaired_and_reopened"] is True
        and manual["malformed_rejected"] == 2
        and manual["journal"]["categories"] > 0
        and manual["journal"]["paused_muted"] is True
        and all(
            re.fullmatch("[a-f0-9]{64}", manual[k])
            for k in ("native_reference_repair", "agent_then_manual", "blank_to_local")
        ),
        "组件上限、引用试算、导入校验或搭建经验记录异常",
    )
    check(
        ai["draft"]["mode"] == "ai"
        and ai["draft"]["executed"] is False
        and ai["draft"]["model"] == "deepseek-v4-flash"
        and ai["draft"]["attempts"] == 1
        and ai["draft"]["breakpoints"] == [8, 9]
        and ai["combined"]["breakpoints"] == STOPS
        and ai["combined"]["steps"] == manual["all_faults"]["steps"],
        "AI 草稿执行状态、模型、断点或组合参数不符",
    )


def check_workbench(items, digests, batches):
    check(
        digests[BENCH_ZIP]
        == "98fb11fb74c96110d4cb4e944ec7fd2d57a1fd38073a29f89aecb1db33c6d429",
        "工作台 1.12.0 安装包已变化",
    )
    with ZipFile(items[BENCH_ZIP]) as z:
        check(
            len(z.namelist()) == len(set(z.namelist())) == 46
            and z.testzip() is None
            and json.loads(z.read("plugin.json"))["version"] == "1.12.0"
            and hashlib.sha256(z.read("ui/dist/index.js")).hexdigest() == BENCH_UI
            and len(json.loads(z.read("native_steps.json"))) == 60
            and all(
                z.read(name)
                == items["安装包/" + title].read_bytes().replace(b"\r\n", b"\n")
                for name, title in (
                    ("README.md", "README.md"),
                    ("README.md", "插件操作指南.md"),
                    ("FLOWFORGE.md", "FLOWFORGE.md"),
                    ("requirements-geology.txt", "requirements-geology.txt"),
                )
            ),
            "工作台 1.12.0 安装包内容或说明不符",
        )

    def receipt(folder):
        return read(items[BENCH + folder + "/verified.json"])

    hand, planned, host, reuse = map(
        receipt, ("手工搭建", "AI分段", "实机调试", "复用")
    )
    check(
        all(
            r["url"] == "http://127.0.0.1:5173/petrel"
            and r["errors"] == []
            and set(r["requests"])
            <= (
                {"schema", "instances", "library", "plan"}
                | (
                    {"connection", "debug"}
                    if r is host
                    else {"datasets", "preview", "draft", "debug"}
                    if r is hand
                    else {
                        "datasets",
                        "model/report",
                        "model/preview",
                        "model/plan",
                        "debug",
                    }
                    if r is planned
                    else set()
                )
            )
            for r in (hand, planned, host, reuse)
        ),
        "工作台请求越界或存在页面错误",
    )
    check(
        hand["requests"]["draft"] == planned["requests"]["model/plan"] == 1
        and hand["requests"]["debug"] == planned["requests"]["debug"] == 9
        and reuse == read(items[REUSE_UI + "verified.json"]),
        "工作台建模、草稿重开或流程复用不符",
    )
    _check_reads(host)
    manual, ai = hand["checks"], planned["checks"]
    _check_composition(items, manual, ai)
    runs = (manual["local"], ai["batch"])
    comparison = read(items[BENCH + "四批结果核对.json"])
    hashes = batches["AI-D3-D4-轨迹1cm"][0]["hashes"]
    check(
        all(
            r["executed"] == list(range(1, 10))
            and r["active"] == 23964
            and r["inverted"] == 0
            for r in runs
        )
        and [r["id"] for r in runs] == ["7b5dea236c614455", "ad4dd30718d743ba"]
        and comparison["reference"] == runs[1]["reference"] == DESKTOP_PROJECTS[1][-1]
        and len(hashes) == 22
        and hashes == comparison["hashes"] == runs[1]["hashes"]
        and comparison["by_batch"]
        == {i: hashes for i in [DESKTOP_PROJECTS[0][-1], runs[0]["id"], runs[1]["id"]]},
        "手工与 AI 执行范围、网格或四批建模产物不符",
    )
    draft, helpdesk = receipt("草稿保护"), receipt("知识库")
    check(
        draft["mode"] == "installed"
        and draft["tabs"] == 2
        and draft["errors"] == []
        and draft["reads"] == {"bundle": 4, "schema": 4}
        and draft["asset"] == BENCH_UI,
        "多标签草稿测试未使用对应版本或读取异常",
    )
    counts, queries, adviser = (
        helpdesk["counts"],
        helpdesk["queries"],
        helpdesk["adviser"],
    )
    check(
        len(counts) == 19
        and sum(counts.values()) == helpdesk["total"] == 56784
        and counts["Ocean API"] == 43472
        and len(queries) == 28
        and min(queries.values()) > 0
        and all(
            "全部 / " + q in queries
            for q in (
                "搭建工作流时删除节点",
                "双标签草稿冲突",
                "区间调试",
                "写入结果未知",
                "连续引用",
            )
        )
        and helpdesk["scope_miss_prevented"] is True
        and helpdesk["writes"] == 0
        and adviser["answered"] is True
        and adviser["executed"] is False
        and adviser["collection"] == "SCAL",
        "本机检索、范围限制、问答或工作台故障定位缺失",
    )
    print(
        "核实工作台 1.12.0、5 套手工组合、AI 分段、四批各 22 份产物、实机断点和 28 项检索。"
    )


def check_evidence(items, digests):
    batches = check_models(items, digests)
    check_replay(items, digests, batches)
    check_combined(items, digests, batches)
    check_resume(items, digests, batches)
    check_exchange(items, digests, batches)
    check_resdata(items, digests, batches)
    check_resqml(items, digests, batches)
    check_holdouts(items, digests, batches)
    check_support(items, digests, batches)
    check_sampling(items, digests, batches)
    check_catalog(items, digests, batches)
    check_command_catalog(items, digests, batches)
    check_points(items, digests, batches)
    check_native(items, digests, batches)
    check_repeats(items, digests, batches)
    check_release(items, digests, batches)
    check_extended(items, digests, batches)
    check_current(items, digests, batches)
    check_desktop_latest(items, digests, batches)
    check_interactive_module(items, digests, batches)
    check_flow_reuse(items, digests, batches)
    check_workbench(items, digests, batches)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path, nargs="?", default=Path(__file__).parent)
    parser.add_argument("--source", type=Path)
    args = parser.parse_args()
    items = files(args.folder.absolute())
    digests = check_manifest(items)
    check_evidence(items, digests)
    if args.source:
        check_source(args.source.absolute(), read(items["检查/源目录指纹.json"]))
    print("复核通过。仅核查文件及既有记录，未执行建模、调用 AI 或访问 Petrel。")


if __name__ == "__main__":
    try:
        main()
    except (
        OSError,
        KeyError,
        TypeError,
        ValueError,
        BadZipFile,
        ElementTree.ParseError,
    ) as exc:
        print(f"复核未通过，请检查对应文件。{exc}", file=sys.stderr)
        sys.exit(1)
