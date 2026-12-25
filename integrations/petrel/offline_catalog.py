"""Build an offline reference for this installation. No IPC, imports of the SDK or project access."""

import argparse
import base64
import hashlib
import html
import json
import re
from pathlib import Path

HOME = Path(__file__).resolve().parent
PLUGIN = HOME.parents[1] / "plugins" / "bundle" / "petrel"
STATIC = HOME / "review"
KINDS = {"Type", "Property", "Constructor", "Field", "Method", "Event"}

# This offline utility must also reject plans made before the host safety guard.
_UNSAFE_PROBE = "Slb.Petrel.ResEng.Commands.SplittingAndGroupingSubjectSettingsDialog"

# These are search aids. The registration name remains the node title.
NAMES = {
    "ConvertHorizonToSurface": "层位转换为构造面",
    "CreateFractureNetwork": "创建裂缝网络",
    "DefineObjectiveFunction": "定义目标函数",
    "DefineSimulationCase": "定义模拟方案",
    "DefineWellSegmentation": "定义井段划分",
    "DepthConvert3DGrid": "三维网格深度转换",
    "EditPolygons": "编辑多边形",
    "EliminateInside": "去除边界内面数据",
    "EliminateOutside": "去除边界外面数据",
    "Expand": "扩展构造面",
    "Extrapolate": "构造面外推",
    "ExtrapolateWithinBoundary": "边界内构造面外推",
    "FaciesModeling": "相建模",
    "FaultAnalysis": "断层分析",
    "GeneralDepthConversion": "通用深度转换",
    "GeometricalModeling": "几何建模",
    "GetSurfaceArea": "计算构造面面积",
    "HistoryMatchAnalysis": "历史拟合分析",
    "Layering": "网格分层",
    "LoadSimulationResults": "加载模拟结果",
    "MakeAquifer": "建立含水层",
    "MakeContacts": "建立流体界面",
    "MakeDevelopmentStrategy": "建立开发策略",
    "MakeEditSurface": "创建或编辑面",
    "MakeFluidModel": "建立流体模型",
    "MakeHorizons": "建立层位",
    "MakeLocalGrids": "创建局部网格",
    "MakeLocalUpdate": "局部更新",
    "MakeMultipointFaciesPattern": "建立多点相模式",
    "MakeRockPhysicsFunctions": "建立岩石物理函数",
    "MakeSimpleGrid": "建立简单网格",
    "MakeVelocityModel": "建立速度模型",
    "MakeZones": "建立层段",
    "MapBasedVolumeCalculation": "基于平面图计算体积",
    "MaximumCurvature": "最大曲率",
    "MeanCurvature": "平均曲率",
    "MinimumCurvature": "最小曲率",
    "PetrophysicalModeling": "储层物性建模",
    "PillarGridding": "柱状网格划分",
    "RealizeSeismic": "生成地震数据体",
    "RecalculateSavedSearches": "重新计算已保存的搜索",
    "Refine": "构造面加密",
    "RefreshGroupAttributeSearches": "刷新组属性搜索",
    "Resample": "构造面重采样",
    "RunSimulationCase": "运行模拟方案",
    "ScaleUpFractureNetworkProperties": "裂缝网络属性粗化",
    "ScaleUpProperties": "网格属性粗化",
    "ScaleUpStructure": "构造粗化",
    "ScaleUpWellLogs": "测井曲线上尺度",
    "SeismicInterpretation": "地震解释",
    "SeparatorModeling": "分离器建模",
    "SurfaceAttributes": "构造面属性",
    "ThermalBoundaryCondition": "热边界条件",
    "TrendModeling": "趋势建模",
    "VolumeAndAreaVersusDepth": "体积和面积随深度变化",
    "VolumeAttributes": "体属性",
    "VolumeBelowSurface": "面下体积",
    "VolumeCalculation": "体积计算",
    "WellCompletionDesign": "完井设计",
    "WellPathDesign": "井轨迹设计",
}
OTHER = {
    "petrel_prepare": "准备操作参数",
    "petrel_api_search": "查找 Ocean 声明",
    "petrel_knowledge_search": "检索本机知识",
    "petrel_experience": "检索实践经验",
    "petrel_edit_preview": "预览流程区间修改",
    "petrel_experiment": "组合建模试验",
    "petrel_model_draft": "生成地质建模草稿",
    "petrel_pipeline_plan": "校验流程",
    "petrel_pipeline_preview": "离线试算流程",
    "petrel_pipeline_execute": "按顺序执行流程",
    "petrel_flow_value": "读取流程结果",
    "petrel_flow_draft": "生成流程草稿",
    "petrel_flow_compose": "组合流程节点",
}


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check(ok, message):
    if not ok:
        raise ValueError(message)


def titles():
    out = {}
    for file, const in (("index.jsx", "names"), ("geology.jsx", "geologyNames")):
        js = (PLUGIN / "ui/src" / file).read_text(encoding="utf-8")
        body = re.search(rf"const\s+{const}\s*=\s*\{{(.*?)\}};", js, re.DOTALL)
        check(body, f"Missing titles in {file}")
        out.update(re.findall(r'"([a-z_]+\.[a-z_]+)"\s*:\s*"([^"]+)"', body.group(1)))
    return out


def collect(source):
    data = source / "Petrel-tools.json"
    index = source / "Petrel-Ocean-2022.2.tsv"
    registry = read(data)
    direct = read(PLUGIN / "ui/src/native-inputs.json")
    routes = registry["native_steps"]
    assemblies = registry["assembly_versions"]
    names = read(PLUGIN / "native_steps.json")
    tools = registry["tools"]
    check(
        set(names) == set(routes) == set(NAMES) and len(set(names)) == len(names),
        "Unexpected step registry",
    )
    check(set(direct) <= set(names), "Unexpected argument package")
    ops = titles()
    registered = {t["operation"] for t in tools.values() if t.get("operation")}
    check(registered == set(ops), "Re-export the current tool catalog")
    check(
        {k for k, v in tools.items() if not v.get("operation")} == set(OTHER),
        "Review tool list",
    )
    for key, tool in tools.items():
        op = tool.get("operation")
        if op:
            check("petrel_" + op.replace(".", "_") == key, "Incorrect tool binding")
            check(
                type(tool["requires_confirmation"]) is bool, "Missing confirmation mode"
            )
        tool["title"] = ops[op] if op else OTHER[key]
        fields = tool["input_schema"].get("properties", {})
        check(
            set(tool["input_schema"].get("required", [])) <= fields.keys(),
            "Missing tool argument",
        )
    types = {}
    versions = {}
    count = 0
    with index.open("r", encoding="utf-8-sig") as fp:
        for line in fp:
            asm, typ, kind, member = line.rstrip("\r\n").split("\t")
            check(
                asm in assemblies and member,
                "Unregistered assembly or empty declaration",
            )
            if kind == "Assembly":
                check(asm not in versions and not typ, "Unexpected assembly entry")
                versions[asm] = member
                continue
            check(kind in KINDS and typ, "Unsupported API entry")
            count += 1
            if kind == "Type":
                check(typ not in types, "Ambiguous type name")
                types[typ] = [asm, member, []]
            else:
                check(typ in types and types[typ][0] == asm, "Missing declaring type")
                types[typ][2].append([kind, member])
    check(
        versions == assemblies and bool(types), "Cached assembly versions do not match"
    )
    for key, route in routes.items():
        pkg = types[route["group"]]
        signature = (
            "Slb.Ocean.Petrel.Workflow." + route["type"] + " " + key + " { get; }"
        )
        check(
            route["assembly"] == pkg[0] and ["Property", signature] in pkg[2],
            "Mismatched native origin " + key,
        )
        check(
            route["route"].endswith("." + key)
            and route["requires_session_check"] is True,
            "Unexpected route",
        )
        route["title"] = NAMES[key]
        if key in direct:
            route["inputs"] = direct[key]
    return {
        "version": read(PLUGIN / "plugin.json")["version"],
        "target": registry["target"],
        "tools": tools,
        "native": {k: routes[k] for k in names},
        "versions": versions,
        "types": types,
        "count": count,
        "inputs": {p.name: sha(p) for p in (index, data)},
    }


def attach_commands(catalog, host, checks):
    """Include only paired read results. A command ID is not an execution grant."""
    inv, report = read(host), read(checks)
    bridge = inv["bridge"]
    check(
        inv["read_only"] is True
        and report["read_only"] is True
        and inv["dirty_before"] is inv["dirty_after"] is False
        and report["dirty_before"] is report["dirty_after"] is False
        and inv["stale_token_rejected"] is True
        and report["invoked"] is False
        and report["inventory_matched"] is True
        and report["catalog_sha256"] == sha(host)
        and report["bridge"] == bridge
        and "Petrel " + bridge["hostVersion"] == catalog["target"],
        "Require matching, read-only catalog and availability reports",
    )
    names = inv["commands"]
    check(
        len(names) == len(set(names)) == inv["command_count"] == report["total"]
        and all(
            isinstance(k, str)
            and 0 < len(k) <= 1024
            and not any(ord(c) < 32 for c in k)
            for k in names
        ),
        "Missing, invalid or duplicate command IDs",
    )
    available = {entry["command_id"]: entry for entry in report["checks"]}
    blocked = {entry["id"]: entry for entry in report["rejected"]}
    for name in names:
        if name.strip().casefold() == _UNSAFE_PROBE.casefold():
            check(
                blocked.get(name, {}).get("code") == "COMMAND_UNSAFE_PROBE",
                f"Stale command safety plan for {name}. "
                "Revalidate with /plan on workbench 1.17.1 or later, "
                "without querying the command in Petrel.",
            )
    check(
        len(available) == len(report["checks"])
        and len(blocked) == len(report["rejected"])
        and len(names) - len(blocked) == report["planned"]
        and not set(available).intersection(blocked)
        and set(available).union(blocked) <= set(names)
        and all(k.strip() == k or k in blocked for k in names)
        and all(
            entry["invoked"] is False
            and entry["verified"] is True
            and isinstance(entry["supported"], bool)
            and isinstance(entry["enabled"], bool)
            for entry in available.values()
        )
        and all(
            entry["code"] in ("INVALID_ARGUMENT", "COMMAND_UNSAFE_PROBE")
            and isinstance(entry["reason"], str)
            and entry["reason"].strip()
            for entry in blocked.values()
        ),
        "Inconsistent command plans or status checks",
    )
    check(
        set(inv["native_steps"]) == set(catalog["native"])
        and all(
            info.get("can_bind") is ("inputs" in catalog["native"][key])
            for key, info in inv["native_steps"].items()
        ),
        "Workstep inputs differ from live catalog",
    )
    catalog["host"] = {
        "bridge": bridge["version"],
        "commands": names,
        "checked": [
            {k: entry[k] for k in ("command_id", "enabled", "supported")}
            for entry in available.values()
        ],
        "rejected": [
            {k: entry[k] for k in ("id", "reason")} for entry in blocked.values()
        ],
    }
    catalog["inputs"].update(
        {"Petrel-live-catalog.json": sha(host), "command-checks.json": sha(checks)}
    )


def build(source, output, *, host=None, checks=None):
    catalog = collect(source)
    if host is not None or checks is not None:
        check(
            host is not None and checks is not None,
            "Provide --host and --checks together",
        )
        attach_commands(catalog, host, checks)
    data = (
        json.dumps(catalog, ensure_ascii=False, allow_nan=False, separators=(",", ":"))
        .replace("<", r"\u003c")
        .replace(">", r"\u003e")
        .replace("&", r"\u0026")
    )
    script = (STATIC / "catalog.js").read_text(encoding="utf-8")
    style = (STATIC / "catalog.css").read_text(encoding="utf-8")
    check(
        "</script" not in script.lower() and "</style" not in style.lower(),
        "Unexpected closing tag",
    )
    app = (STATIC / "catalog.html").read_text(encoding="utf-8")
    for key, value in {
        "TARGET": html.escape(catalog["target"]),
        "STYLE": style,
        "JS": script,
        "HASH": base64.b64encode(hashlib.sha256(script.encode()).digest()).decode(),
        "DATA": data,
    }.items():
        check(app.count("##" + key + "##") == 1, "Invalid catalog template")
        app = app.replace("##" + key + "##", value)
    with output.open("x", encoding="utf-8", newline="\n") as f:
        f.write(app)
    print(
        f"{len(catalog['native'])} steps, {len(catalog['tools'])} tools, {catalog['count']} declarations, sha256={sha(output)}"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "source", type=Path, help="Directory produced by export_catalog.py"
    )
    parser.add_argument("output", type=Path, help="New offline HTML file")
    parser.add_argument("--host", type=Path, help="Read-only Petrel-live-catalog.json")
    parser.add_argument("--checks", type=Path, help="Matching command-checks.json")
    args = parser.parse_args()
    build(args.source, args.output, host=args.host, checks=args.checks)
