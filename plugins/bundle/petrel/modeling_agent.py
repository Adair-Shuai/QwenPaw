"""Petrel modelling agent. No OS, file, general tool or execution permissions."""

import asyncio
import json
import re

from . import client, geology, knowledge, model_revision, pipeline, router, studio
from .model_revision import PlanIssue
from .operations import OPERATIONS

_SEQUENCE = model_revision.SEQUENCE
_PRIVATE = model_revision.PRIVATE
_AGENT = "Petrel 地质建模助手"
_TOLERANCE_HELP = "第 9 步的井轨迹导出方式由本机设置，模型请省略该参数。"
_PRIVATE_TEXT = re.compile(
    r"[a-z]:[\\/]|\x5c\x5c|(?:/home/|/Users/|/mnt/)|\b(?:sk-|Bearer )\S{10,}",
    re.IGNORECASE,
)


def _public_spec():
    catalog = {}
    for op in _SEQUENCE:
        spec = OPERATIONS[op]
        catalog[op] = {
            "task": spec.description,
            "parameters": {
                k: {
                    "type": v.kind.__name__,
                    "default": v.default,
                    "min": v.low,
                    "max": v.high,
                    "help": v.help,
                }
                for k, v in spec.params.items()
                if k not in _PRIVATE
            },
        }
    return catalog


def _prepare_context(agent, dataset):
    folder = geology._folder(agent, dataset)
    source = geology._read(folder / "source.json", "请先在地质建模页登记本机资料目录。")
    geography = source.get("profile")
    if not geography:
        raise geology.Issue(
            "MISSING_SURFACES",
            "没有匹配的深度面区间。请检查目录结构和 X、Y、Depth 表头后重新登记。",
            "dataset",
        )
    return geography


def _local_defaults(dataset, profile):
    steps = [{"op": op, "params": {"dataset": dataset}} for op in _SEQUENCE]
    steps[0]["params"]["x_prefix"] = profile["x_prefix"]
    if not profile.get("interval"):
        return steps[:3]
    steps[3]["params"].update(top=profile["interval"][0], base=profile["interval"][1])
    return steps


def _safe_previous(steps):
    if steps is None:
        return []
    if not isinstance(steps, list) or not len(steps) <= len(_SEQUENCE):
        raise PlanIssue("上一版草稿无效，请开始新一轮。")
    safe = []
    for i, step in enumerate(steps):
        op = _SEQUENCE[i]
        if (
            not isinstance(step, dict)
            or step.get("op") != op
            or not isinstance(step.get("params"), dict)
        ):
            raise PlanIssue("上一版草稿步骤不匹配。")
        params = {
            k: v
            for k, v in step["params"].items()
            if k not in _PRIVATE and k in OPERATIONS[op].params
        }
        try:
            geology.geomodel.parameters(op.split(".")[1], params)
        except ValueError as exc:
            raise PlanIssue("上一版草稿参数无效。") from exc
        safe.append({"op": op, "params": params})
    return safe


def _decode(response, dataset, profile, previous, prompt, *, draft_size=None):
    raw = response.strip()
    if raw.startswith(("~~~", chr(96) * 3)):
        raw = re.sub(
            r"^(?:~{3}|\x60{3})(?:json)?\s*|\s*(?:~{3}|\x60{3})$",
            "",
            raw,
            flags=re.IGNORECASE,
        )
    try:
        model = json.loads(raw)
    except (TypeError, ValueError, RecursionError):
        raise PlanIssue("请输出合法单个 JSON 对象。") from None
    if not isinstance(model, dict) or set(model) - {
        "steps",
        "breakpoints",
        "reason",
        "unsupported",
    }:
        raise PlanIssue("只允许 steps、breakpoints、reason 或 unsupported。")
    if model.get("unsupported"):
        raise geology.Issue(
            "UNSUPPORTED_TASK",
            "当前助手不能可靠编排该请求。可指定层位、网格、校正、属性、质检和导出，或检索原生接口。",
            "prompt",
        )
    generated = model.get("steps")
    if not isinstance(generated, list) or not 1 <= len(generated) <= len(_SEQUENCE):
        raise PlanIssue("请按九阶段顺序返回本地建模操作。")
    model_revision.check_length(
        prompt, len(generated), len(previous) if draft_size is None else draft_size
    )
    steps = _local_defaults(dataset, profile)[: len(generated)]
    if len(steps) != len(generated):
        raise PlanIssue("当前数据没有匹配的深度面，只能先检查前三步。")
    for i, item in enumerate(generated):
        op = _SEQUENCE[i]
        if (
            not isinstance(item, dict)
            or set(item) - {"op", "params"}
            or item.get("op") != op
            or not isinstance(item.get("params", {}), dict)
        ):
            raise PlanIssue(f"第 {i + 1} 步必须是 {op}，只含 op 和 params。")
        args = item.get("params", {})
        if "well_tolerance_m" in args:
            raise PlanIssue(_TOLERANCE_HELP)
        if set(args) - set(OPERATIONS[op].params) or set(args) & _PRIVATE:
            raise PlanIssue(op + " 含未授权字段。禁止填写本机保留参数。")
        if i < len(previous):
            steps[i]["params"].update(previous[i]["params"])
        steps[i]["params"].update(args)
    points = model.get("breakpoints", [])
    if (
        not isinstance(points, list)
        or len(points) > len(steps)
        or any(type(i) is not int or not 1 <= i <= len(steps) for i in points)
    ):
        raise PlanIssue("断点为此草稿内从 1 开始的数字，停在指定节点执行之前。")
    if len(steps) >= 4:
        p = steps[3]["params"]
        if (
            p.get("top") not in profile["depths"]
            or p.get("base") not in profile["depths"]
        ):
            raise PlanIssue("所选层位没有匹配的本机深度面。")
        if p.get("honor_intermediate"):
            required = [
                f"d{n}-1" for n in range(int(p["top"][1]), int(p["base"][1]) + 1)
            ]
            if not set(required) <= set(profile["depths"]):
                raise PlanIssue("缺少中间深度面。")
            if len(steps) >= 6 and steps[5]["params"].get("nz", 8) < len(required) - 1:
                raise PlanIssue("总层数不能少于砂组区间数。")
    checked = pipeline.plan(steps)
    if not checked["ok"] or checked["requires_confirmation"]:
        e = checked["error"] or {}
        raise PlanIssue(
            "第 " + str(e.get("index", "?")) + " 步的字段、类型、范围或层位顺序无效。"
        )
    model_revision.requirements(prompt, checked["steps"], None if previous else points)
    if len(checked["steps"]) >= 7:
        model_revision.check_neighborhood(
            prompt, checked["steps"][6]["params"], previous
        )
    if len(checked["steps"]) == 9:
        model_revision.check_mapaxes(prompt, checked["steps"][8]["params"], previous)
    reason = model.get("reason", "")
    if not isinstance(reason, str) or len(reason) > 1000:
        raise PlanIssue("reason 请简述选参依据。")
    return checked["steps"], sorted(set(points)), reason[:500]


def _prompt_for_model(prompt, profile, previous, signals):
    # The model never receives paths, names, X/Y, curves, opaque keys, files,
    # material from vendor manuals, project handles, receipts, or arbitrary tools.
    system = (
        "你是 UGSci 的 Petrel 地质建模助手。你只有生成纯 JSON 本地步骤草稿的能力。"
        '禁止执行、联网、写入工程和宣称已有计算结果。输出 {"steps":[{"op":"geology.wells","params":{}}],'
        '"breakpoints":[],"reason":"中文简述选择依据"}。不支持的目标只返回 {"unsupported":true}。'
        "默认生成全部九个步骤，按操作表顺序逐一输出，不能重复、漏步或自行创造接口。"
        "仅明确要求提前结束时可截取从头开始的连续前缀。断点是从 1 开始的步骤号，在该步骤之前暂停。"
        "用户没有要求断点则返回空数组，原有断点由本机保留。参数只可取 parameters 表列出的字段，缺项可用 {}。"
        "修改旧草稿时默认保留上一版的步骤数和未变参数，只在明确要求时扩展或截短。若没有可用深度面，仅能检查前三步。"
        "不要生成 dataset、project、batch_name、checkpoint、x_prefix、restore_prefix、ambiguous_pros、well_units，这些绑定由本机管理。"
        "网格 nx、ny 在 surfaces，nz 在 grid。顶底面必须使用小写 d数字-1，顶面数字更小。"
        "未指定层位按本地推荐区间。跨多个砂组建模要求 honor_intermediate=true，nz 至少为区间数。"
        "使用 auto_tie=true 比较留井误差，除非明确要求固定校正半径或不校正。"
        "孔隙度估计方法 estimator 默认 idw；只有明确指定时才改为 well_mean 或 shrink_50（同侧井均值与局部插值各半）。"
        "同层限距仅在明确要求时启用，properties.same_k_radius_m 是属性搜索半径（米），min_wells 是最少井数，不超过 neighbors。"
        "仅检查同层井控不启用限距。关闭限距须设 same_k_radius_m=0、min_wells=1。切勿把属性搜索半径当作井点校正半径。"
        "只有明确要求使用局部原点或 MAPAXES 时才开启 export.mapaxes，默认保持原导出坐标方式。"
        "质检和导出不得启动动态模拟。给定上一版时保留未要求更改的参数。"
        "若要求准备 Petrel 交接草稿，仅生成本地九步。在 reason 提醒用户校验后手动选择「追加 Petrel 交接」。"
        "若含井分层或测井曲线，提醒用户检查第 9 步的轨迹精度和实测点。"
        "交接测井曲线还需核实第 3 步的孔隙度单位和 Bridge 版本。不得生成导入、核对或其他写入节点。"
        "交接原生断层需核实第 5 步的断层棒与坐标。不得把断层解释说成已有断距或断裂网格。"
        "要求导出 RESQML、EPC 或 H5 交换包时生成至第 9 步，完成后可从已导出批次另行下载，"
        "无需新增步骤、文件名、格式字段或 MAPAXES。不得声称已下载、导入或更改工程。"
        "\n操作表 "
        + json.dumps(_public_spec(), ensure_ascii=False)
        + "\n安全检查 "
        + json.dumps(knowledge.rules(prompt), ensure_ascii=False)
        + "\n本机资料的标准层位类别 "
        + json.dumps({k: profile[k] for k in ("depths", "interval", "picked")})
        + "\n本地知识分类 "
        + json.dumps(signals, ensure_ascii=False)
        + "\n上一版已校验的可调参数 "
        + json.dumps(previous, ensure_ascii=False)
    )
    return system


def _reference_notes(prompt):
    # Read locally available index; initial construction can take time on a cold disk.
    query = (prompt[:145] + " 断层 网格 孔隙度 GRDECL")[:230]
    result = knowledge.search(query, 12, local_excerpt=True)
    if not result.get("ok"):
        return {"items": [], "warnings": [result["error"]["message"]]}, []
    refs = result["result"]
    signals = _signals(refs["items"])
    for hit in refs["items"]:
        hit.pop("excerpt", None)
    return refs, signals


def _document(mode, steps, points, reason, **extra):
    interval = steps[3]["params"] if len(steps) >= 4 else {}
    label = (
        (interval.get("top", "") + " – " + interval.get("base", "")).upper().strip(" –")
    )
    return {
        "ok": True,
        "agent": _AGENT,
        "mode": mode,
        "executed": False,
        "name": " ".join(
            x for x in (label, "地质建模", "AI" if mode == "ai" else "手工") if x
        ),
        "steps": steps,
        "breakpoints": points,
        "reason": reason,
        **extra,
    }


async def plan(agent, body):
    dataset = body.get("dataset")
    mode = body.get("mode")
    if mode not in ("manual", "ai"):
        return client.failure("INVALID_MODE", "请选择手工或 AI 编排。", "mode")
    try:
        profile = await asyncio.to_thread(_prepare_context, agent, dataset)
        if not profile.get("interval") and (
            mode == "manual"
            or not isinstance(body.get("prompt"), str)
            or (
                model_revision.target_length(body["prompt"], 0) not in (1, 2, 3)
                and not re.search(
                    r"检查输入|整理测井|只运行到测井|前[一二三123]步|只检查|先检查|仅检查",
                    body["prompt"],
                )
            )
        ):
            return client.failure(
                "MISSING_SURFACES",
                "没有可匹配的深度面。先选「检查输入」核对前三步，或重新登记层位映射。",
                "dataset",
            )
        if mode == "manual":
            checked = pipeline.plan(_local_defaults(dataset, profile))
            if not checked["ok"]:
                return checked
            return _document(
                "manual",
                checked["steps"],
                [],
                "按相邻深度面共同分层井数推荐区间，可逐步调整。",
            )
        prompt = body.get("prompt")
        if not isinstance(prompt, str) or not 1 <= len(prompt.strip()) <= 2500:
            return client.failure(
                "PROMPT_REQUIRED", "请输入 1 至 2500 字的编排需求。", "prompt"
            )
        if _PRIVATE_TEXT.search(prompt):
            return client.failure(
                "PRIVATE_PROMPT",
                "请在本机单独选择资料，编排指令中不要填写文件路径或密钥。",
                "prompt",
            )
        old, baseline, prior_points, basis = await asyncio.to_thread(
            model_revision.inputs, agent, body
        )
        try:
            prompt, batch_name = model_revision.public_instruction(prompt)
            tolerance = model_revision.trajectory_tolerance(prompt, len(old))
            count = model_revision.target_length(prompt, len(old))
            if batch_name is not None and count not in (None, 9):
                raise PlanIssue("批次名称属于第 9 步，请先补齐导出步骤。")
        except PlanIssue as exc:
            return client.failure("MANUAL_PARAMETER", str(exc), "prompt")
        public_prompt = (
            model_revision.public_export_prompt(prompt)
            if tolerance is not None
            else re.sub(
                "well_tolerance_m", "井轨迹导出偏差（米）", prompt, flags=re.IGNORECASE
            )
        )
        # A shortened draft may still refer to a complete verified run. On an
        # explicit extension restore its omitted stages, without replacing any
        # edits to the current prefix or changing the length of a routine edit.
        remembered = baseline[len(old) : count] if count and count > len(old) else []
        previous = _safe_previous(old + remembered)
        refs, signals = await asyncio.to_thread(_reference_notes, public_prompt)
        system = _prompt_for_model(public_prompt, profile, previous, signals)
        from .petrel_agent import planning_signals

        hints = await asyncio.to_thread(planning_signals, agent, list(_SEQUENCE))
        if hints:
            system += "\n本机核验提示，仅用于检查，不得覆盖用户指定参数。\n" + "\n".join(hints)
        if count is not None:
            system += f"\n请只返回从井头开始的连续 {count} 步，保留未要求改变的参数。"
        if old:
            normalized = re.sub(r"\s+", "", prompt).translate(model_revision._DIGITS)
            prefix = model_revision._protected_prefix(normalized, len(old))
            if prefix:
                system += f"\n请保持前 {prefix[1]} 步的参数不动，继续生成后面的步骤。"
        if remembered:
            system += (
                f"\n当前草稿有 {len(old)} 步。可调参数中随后 {len(remembered)} 步来自已核验的参考批次。"
                "补回这些步骤时沿用原值，除非明确要求修改。"
            )
        if tolerance is not None or batch_name is not None:
            system += (
                "\n第 9 步的本机设置已由应用校验。你只需生成完整的九步流程，"
                "保留未要求改变的可调参数，不额外增加操作。"
            )
        try:
            model, model_name = router.active_model(agent)
        except Exception:  # noqa: BLE001 - providers may expose configuration and keys in errors
            return client.failure(
                "MODEL_UNAVAILABLE",
                "请检查当前专家的模型配置。可保留当前输入或使用手工步骤。",
                "model",
            )
        diagnosis = []
        for attempt in range(1, 4):
            user = public_prompt + (
                "\n上次校验未通过，请只修正以下问题并重新输出完整 JSON。"
                + diagnosis[-1]
                if diagnosis
                else ""
            )
            try:
                answer = await asyncio.wait_for(
                    router._call_model(model, user, system), timeout=100
                )
            except Exception as exc:  # noqa: BLE001 - do not expose provider response bodies
                return client.failure(
                    "MODEL_REQUEST_FAILED",
                    f"模型调用失败（{type(exc).__name__}）。请检查当前专家的模型配置后重试。",
                    "model",
                )
            try:
                steps, points, reason = _decode(
                    answer, dataset, profile, previous, prompt, draft_size=len(old)
                )
                steps, points, revision = model_revision.finish(
                    steps,
                    points,
                    old,
                    baseline,
                    prior_points,
                    {**body, "prompt": prompt, "basis_run": basis},
                    tolerance=tolerance,
                    batch_name=batch_name,
                )
            except PlanIssue as exc:
                diagnosis.append(str(exc))
                continue
            blocked = studio.check_permissions(steps, agent)
            if blocked:
                return blocked
            return _document(
                "ai",
                steps,
                points,
                reason,
                model=model_name,
                attempts=attempt,
                repairs=diagnosis,
                references=refs,
                **revision,
            )
        return client.failure(
            "INVALID_MODEL_DRAFT",
            "三次草稿校验均未通过。" + diagnosis[-1],
            "prompt",
            repairs=diagnosis,
        )
    except geology.Issue as exc:
        return exc.response
    except (PlanIssue, OSError, ValueError) as exc:
        return client.failure("INVALID_MODEL_INPUT", str(exc)[:240], "prompt")


_CONCEPTS = (
    "PORO",
    "PVT",
    "GRDECL",
    "COORD",
    "ZCORN",
    "ACTNUM",
    "DIMENS",
    "SCHEDULE",
    "EQUIL",
    "SCAL",
    "SWOF",
    "SGOF",
    "SATNUM",
    "COMPDAT",
    "WELSPECS",
    "WCONPROD",
    "WCONINJE",
    "PVTO",
    "PVTG",
    "Relative permeability",
    "Capillary pressure",
    "History matching",
    "Completion",
    "Well control",
    "Fluid",
    "Borehole",
    "Workstep",
    "RESQML",
    "HDF5",
    "GetSurfaceArea",
    "PillarGridRoot",
    "CreateGrid",
    "StructuredSurface",
    "PillarGrid",
    "Property",
    "Transaction",
    "WellLog",
    "WellLogVersion",
    "LogVersionCollection",
    "WellLogSample",
    "SetSamples",
    "CreateWellLog",
    "CreateWellLogVersion",
    "Grid",
    "Layering",
    "Fault",
    "FaultInterpretation",
    "FaultInterpretationPolyline",
    "CreateFaultInterpretation",
    "SetPolylines",
    "Boundary",
    "Facies",
    "Porosity",
    "Permeability",
    "Variogram",
    "Well",
    "Survey",
    "Trajectory",
    "Well tops",
    "WellRoot",
    "GetOrCreateBoreholeCollection",
    "Marker",
    "MarkerCollection",
    "CreateMarker",
    "Stratigraphy",
    "Depth",
    "TVD",
    "Horizon",
    "TWT",
    "Upscaling",
    "Saturation",
    "Reservoir",
    "Initialization",
    "Simulation",
    "Workflow",
    "ECLIPSE",
    "Corner point",
    "Petrel",
    "Ocean",
    "Import",
    "Export",
    "Unit",
    "CRS",
)


def _signals(hits):
    # Retrieve from full text locally. Only a closed vocabulary and source
    # categories, never phrases, paths or code from manuals, reach the model.
    sources = []
    for hit in hits:
        if hit["kind"] not in knowledge.COLLECTIONS:
            continue
        text = (hit["title"] + " " + hit.get("excerpt", "")).casefold()
        matches = [term for term in _CONCEPTS if term.casefold() in text]
        if matches:
            sources.append({"collection": hit["kind"], "concepts": matches})
    return sources[:10]


def _comparison_notes(agent, dataset, rid, reference_id):
    comparison = geology.compare_runs(agent, dataset, rid, reference_id)
    if not comparison["ok"]:
        raise geology.Issue(
            "COMPARISON_UNAVAILABLE", comparison["error"]["message"], "reference_id"
        )
    result = comparison["result"]
    if not result["comparable"]:
        return [
            "两批的空间或分层条件不一致。只能分别核对，不得逐格或按总体积变化推断优劣。"
        ]
    stats = result["comparison"]
    notes = ["已按同网格对比基准批次和本批次。静态孔隙体积不能直接换算储量。"]
    if not stats["common_cells"]:
        notes.append("基准批次与本批次没有共同活动格，无法计算共同格属性差异")
    if stats["added_cells"] or stats["removed_cells"]:
        notes.append(
            "两批活动范围发生变化，应把共同格的属性变化与新增、停用格贡献分开解释"
        )
    if stats["porosity_gt_1pp"]:
        notes.append("部分共同活动格的孔隙度差异超过一个百分点")
    if stats["lith_changed"]:
        notes.append("在两批都有岩性数据的共同活动格中，部分岩性代码发生变化")
    return notes


def _unit_notes(agent, dataset, rid):
    impact = geology.unit_sensitivity(agent, dataset, rid)
    if not impact["ok"]:
        raise geology.Issue(
            "UNIT_CHECK_UNAVAILABLE", impact["error"]["message"], "run_id"
        )
    options = impact["result"]["variants"]
    valid = [v for v in options if v["available"]]
    notes = [
        (
            "已固定构造和网格试算小值孔隙度的隔离、百分数和小数口径。"
            "试算不能判定真实单位，需按原始曲线表头和解释规范逐井确认。"
        )
    ]
    if len(valid) < len(options):
        notes.append("有单位口径因井点支持不足无法形成有效模型")
    if any(v["added_cells"] or v["removed_cells"] for v in valid):
        notes.append("改变单位口径会影响活动范围，应分开比较共同格和覆盖变化")
    if any(v["gt_1pp"] for v in valid):
        notes.append("改变单位口径时，共同活动格中存在超过一个百分点的孔隙度差异")
    return notes


def _survey_notes(agent, dataset, rid):
    result = geology.survey_diagnostics(agent, dataset, rid)
    if not result["ok"]:
        raise geology.Issue("SURVEY_UNAVAILABLE", result["error"]["message"], "run_id")
    values = result["result"]["summary"]
    flags = {
        "invalid_wells": "测斜表存在无效站，需查原始空值码和测深覆盖。",
        "large_turn_wells": "相邻测斜站方向突变，需要逐段核对测深、井斜、方位及异常填充值。",
        "long_equal_wells": "井斜与方位存在连续相同的非零值，需核对串列或复制问题。",
        "long_start_wells": "有井从井口到首个有效站的未测段较长，应复核其间样点定位。",
        "large_gap_wells": "相邻有效站测深间隔较大，需检查站间插值。",
        "missing_surveys": "部分井缺少测斜文件。",
        "insufficient_surveys": "部分井有效测斜站不足。",
        "offset_wells": "井点表与建模轨迹在相同测深的位置有差异。核对原始测斜版本、方位基准、Z 正方向和是否按直井投点，不能按偏差直接修正。",
        "outside_wells": "有井点超出有效轨迹的测深范围，禁止用端点或外推代替。",
    }
    notes = ["已完成井轨迹筛查，命中条件只用于复核，不能据此自动修正。"] + [
        msg for key, msg in flags.items() if values.get(key)
    ]
    points = result["result"].get("point_check", {})
    if points.get("issues") or points.get("unmatched"):
        notes.append("部分井点文件或井号未能匹配，请先核实格式、单位与井名。")
    return notes


def _selected_unit_notes(agent, dataset, rid, choices):
    result = geology.unit_sensitivity(agent, dataset, rid, selections=choices)
    if not result["ok"]:
        raise geology.Issue(
            "SELECTION_UNAVAILABLE", result["error"]["message"], "selections"
        )
    value = result["result"]
    notes = [
        "已按本机选择逐井试算未标单位的孔隙度。试算没有写入模型，不能据此认定曲线单位。"
    ]
    if value["gt_1pp"]:
        notes.append("逐井试算中部分共同格的孔隙度绝对变化超过一个百分点。")
    if value["added_cells"] or value["removed_cells"]:
        notes.append(
            "逐井试算改变了活动范围。需分开复核共同格和新增或停用格的孔隙体积。"
        )
    if value["pore_delta_m3"] * value["pore_common_delta_m3"] < 0:
        notes.append("逐井试算的共同格和总体孔隙体积变化方向相反，不宜按总量评判优劣。")
    if any(
        not row["after"]["samples"] and row["policy"] != "exclude"
        for row in value["rows"]
    ):
        notes.append("逐井试算中部分采用转换的曲线未形成入模控制点。")
    return notes


def _qa_context(
    agent,
    dataset,
    rid,
    include_validation=False,
    support_radius=None,
    include_units=False,
    reference_id=None,
    include_surveys=False,
    individual_units=None,
):
    data = geology.report(agent, dataset, rid)
    if not data["ok"]:
        raise geology.Issue("REPORT_UNAVAILABLE", data["error"]["message"], "run_id")
    info = data["result"]["details"]
    diagnostics = []
    # Only server-derived categories reach the model. Never forward a receipt,
    # a run ID, a supplied comparison, a value or a free-form backend message.
    if include_units:
        diagnostics.extend(_unit_notes(agent, dataset, rid))
    if include_surveys:
        diagnostics.extend(_survey_notes(agent, dataset, rid))
    if individual_units is not None:
        diagnostics.extend(_selected_unit_notes(agent, dataset, rid, individual_units))
    if reference_id is not None:
        diagnostics.extend(_comparison_notes(agent, dataset, rid, reference_id))
    if support_radius is not None:
        support = geology.check_support(agent, dataset, rid, support_radius)
        if not support["ok"]:
            raise geology.Issue(
                "SUPPORT_UNAVAILABLE", support["error"]["message"], "radius_m"
            )
        coverage = support["result"]
        diagnostics.append(
            "已按指定水平半径核对同一 K 层、未被断层交线遮挡的控制井数。"
            "井数不代表井点包围、断层封闭性或储量可信度。"
        )
        for key, title in (("poro", "孔隙度"), ("lith", "岩性")):
            if coverage[key][0]:
                diagnostics.append(
                    title + "在部分活动格的检查半径内无同层可见控制井，需复核外推范围"
                )
            if any(
                layer[key + "_wells"] == 0 and layer["active_cells"]
                for layer in coverage["layers"]
            ):
                diagnostics.append(title + "有活动层完全缺少同层控制井")
        if 2 * coverage["both_ge3"] < coverage["active_cells"]:
            diagnostics.append("多数活动格未同时获得孔隙度与岩性各至少三口近井的支持")
    if include_validation:
        checked = geology.validate_wells(agent, dataset, rid)
        if not checked["ok"]:
            raise geology.Issue(
                "VALIDATION_UNAVAILABLE", checked["error"]["message"], "run_id"
            )
        scores = checked["result"]["overall"]
        for key, label, metric, greater in (
            ("poro", "孔隙度", "mae_pp", False),
            ("lith", "岩性", "accuracy", True),
        ):
            values = scores[key]
            score, base = values[metric], values["baseline_" + metric]
            if score is None or base is None:
                diagnostics.append(label + "没有足够的可预测井格用于整井留出验证")
            else:
                improved = score > base if greater else score < base
                diagnostics.append(
                    label
                    + "整井留出验证"
                    + ("优于" if improved else "未优于")
                    + "简单井统计对照，只能说明上尺度控制点表现"
                )
            if values.get("unsupported"):
                diagnostics.append(label + "部分井格在拿掉整口井后没有预测支持")
    if "wells" in info:
        diagnostics.append("需要核实 XY 同一投影和 KB 高程基准")
    if info.get("trajectories", {}).get("invalid_stations"):
        diagnostics.append("剔除了无效测站")
    if info.get("logs", {}).get("conflicting_markers"):
        diagnostics.append("排除了冲突分层拾取")
    qc = info.get("qc", {})
    if qc.get("neighborhood"):
        diagnostics.append(
            "已启用同一 K 层限距和按井去重的插值约束。孔隙度井数不足的格子停用，岩性不足则留空。需同时比较留井可预测比例和几何覆盖，不能直接按孔隙体积排序"
        )
    ambiguous = qc.get("ambiguous_pros") or info.get("logs", {}).get(
        "ambiguous_pros", {}
    )
    if ambiguous.get("wells"):
        diagnostics.append(
            "存在未标单位且正孔隙度样本都小于等于 1 的井，当前方式 "
            + {
                "exclude": "已隔离",
                "percent": "按百分数",
                "fraction": "按小数",
                "mixed": "按本机逐井设置解释，需核对各井的解释依据",
            }.get(ambiguous.get("action"), "待核对")
        )
    if qc.get("single_well_risk"):
        diagnostics.append("个别层段或属性只有单井支持，不能扩展到全区")
    if qc.get("intervals"):
        diagnostics.append("保留中间砂组顶面，按真实分层进行属性约束")
        if any(not all(i["active_per_k"]) for i in qc["intervals"]):
            diagnostics.append("存在完全未激活的分层")
    if qc.get("fault_segments"):
        diagnostics.append("存在用于插值屏障的断层交线，但断距和封堵性未建模")
    if info.get("properties", {}).get("poro", {}).get("unsupported"):
        diagnostics.append("已停用无孔隙度支持的单元")
    for surface in qc.get("cross_validation", {}).values():
        if not surface["samples"]:
            diagnostics.append("部分解释面无直接分层井点控制")
        elif surface["selected_radius_m"] == 0:
            diagnostics.append("至少一个层位采用原始深度面")
        if surface["samples"] and surface["after_mae_m"] > surface["before_mae_m"]:
            diagnostics.append("部分校正后的留井误差增大")
    if info.get("export"):
        diagnostics.append(
            "本机已导出静态网格和 Ocean 交换文件，可在该批次另行下载 RESQML 交换包，工程是否接收需独立核实"
        )
    return list(dict.fromkeys(diagnostics))


async def advice(agent, body):
    """Answer a modelling question using safe, locally generated diagnostics."""
    question = body.get("prompt")
    if not isinstance(question, str) or not 1 <= len(question.strip()) <= 300:
        return client.failure("PROMPT_REQUIRED", "请输入 1 至 300 字的问题。", "prompt")
    if _PRIVATE_TEXT.search(question):
        return client.failure("PRIVATE_PROMPT", "请移除文件路径或密钥。", "prompt")
    flags = []
    if body.get("run_id"):
        try:
            flags = await asyncio.to_thread(
                _qa_context,
                agent,
                body.get("dataset"),
                body["run_id"],
                body.get("include_validation") is True,
                body.get("support_radius_m"),
                body.get("include_units") is True,
                body.get("reference_id"),
                body.get("include_surveys") is True,
                body.get("individual_units"),
            )
        except geology.Issue as exc:
            return exc.response
    scope = body.get("kind", "")
    topic = await asyncio.to_thread(
        knowledge.search, question, 12, local_excerpt=True, kind=scope
    )
    if not topic["ok"]:
        return topic
    facts = topic["result"]
    if scope and not facts["items"]:
        return client.failure(
            "NO_REFERENCE",
            "指定来源未检索到相关资料，问题还未发送。请调整关键词或选择全部资料。",
            "kind",
        )
    concepts = _signals(facts["items"])
    rules = knowledge.rules(question)
    system = (
        "你是负责解释与质检的 Petrel 地质建模助手，没有执行权限。用中文在 300 字以内回答。"
        "结合用户问题，给出可验证的检查与修正步骤，指出需要用户确认的物理量或地质假设。"
        "本机检索给你受控关键词与检查规则，关键词仅代表相关资料，不能用它断言菜单位置或接口参数。"
        "工程情况只能依据本机核实的诊断，不知道的事实不要猜测。没有井名、数量、数值、位置、许可及工程状态。"
        "不要引用假想的手册章节，不输出命令或代码，不要声称运行操作或已完成任何变更。"
        "以下为允许提到的本地建模步骤及其用途。"
        + json.dumps(
            {k: OPERATIONS[k].description for k in _SEQUENCE}, ensure_ascii=False
        )
        + "\n核对规则 "
        + json.dumps(rules, ensure_ascii=False)
        + "\n相关术语 "
        + json.dumps(concepts, ensure_ascii=False)
        + "\n本机核实的现象 "
        + json.dumps(flags, ensure_ascii=False)
    )
    try:
        model, name = router.active_model(agent)
    except Exception:  # noqa: BLE001 - provider construction is an external boundary
        return client.failure(
            "MODEL_UNAVAILABLE", "请先为当前专家配置可用的模型。", "model"
        )
    try:
        text = await asyncio.wait_for(
            router._call_model(model, question, system), timeout=90
        )
        if not text:
            raise ValueError()
    except Exception as exc:  # noqa: BLE001 - sanitize provider-specific errors
        return client.failure(
            "MODEL_REQUEST_FAILED",
            f"模型未返回回答（{type(exc).__name__}）。可先查看本机检索结果。",
            "model",
        )
    return {
        "ok": True,
        "executed": False,
        "result": {
            "answer": text[:3000],
            "model": name,
            "diagnostics": flags,
            "references": facts,
        },
    }
