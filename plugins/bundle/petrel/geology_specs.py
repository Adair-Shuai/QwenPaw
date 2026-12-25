"""Typed offline operations, using exactly the same bounds as the local kernel."""

import re

from .geomodel import _LIMITS, STAGES, neighborhood_errors, sampling_errors

LOCAL = frozenset(f"geology.{s}" for s in STAGES)
TRANSFER = {
    "surfaces": "ocean.tsv",
    "wells": "ocean_wells.tsv",
    "grid": "ocean_grid.tsv",
}
OPTIONAL_TRANSFERS = ("tops", "logs", "faults")
_TITLES = {
    "wells": "核对井头坐标、重复井和 KB，建立独立模型批次。只读源目录。",
    "trajectories": "以最小曲率法计算井轨迹，用 KB 核对海拔基准。",
    "logs": "对齐测井解释、岩性及分层，记录重复与冲突。",
    "surfaces": "选取深度域顶底面并按井点校正，禁止时深混用。",
    "constraints": "检查模型边界和断层交线，建立插值屏障。",
    "grid": "生成分层角点网格，标记交叉、过薄及界外柱。",
    "properties": "按井样本与断层屏障估计网格孔隙度和岩性。",
    "qc": "复核网格方向、厚度、孔隙度及体积。失败时停止导出。",
    "export": "将已校验的网格、属性和 Ocean 交换文件存入独立批次。",
}
_LABELS = {
    "x_prefix": "带号前缀，单位米。未加带号时填 0，须核实坐标系与基准。",
    "top": "顶面砂组顶，例 d3-1。可用 d1-1 至 d7-1。",
    "base": "底面砂组顶，例 d4-1。必须比顶面深。",
    "nx": "X 方向网格数",
    "ny": "Y 方向网格数",
    "nz": "纵向等比例分层数",
    "tie_radius": "井点校正半径，米",
    "auto_tie": "按井交叉验证选择校正半径，允许不校正。关闭时直接使用指定半径。",
    "honor_intermediate": "保留区间内全部砂组顶面。总层数不得少于砂组区间数。",
    "ambiguous_pros": "未注明单位且正值均不超过 1 的井默认 exclude 隔离。核实后填 percent 百分数或 fraction 小数。",
    "well_units": "由本机逐井试算生成，绑定待核实曲线及选择。留空时只用上方统一口径。",
    "max_tie": "剔除超过该残差的控制点，米",
    "min_thickness": "最小层段总厚度，米",
    "fault_buffer": "断层停用缓冲距离，米。0 仍保留插值屏障。",
    "neighbors": "插值邻点数",
    "same_k_radius_m": "同层搜索半径（米）。0 沿用原插值规则，1 至 20000 仅使用同一 K 层、半径内未被断层阻隔的控制点。每井取最近一点。",
    "min_wells": "同层限距时，孔隙度和岩性分别所需的最少井数。孔隙度不足时停用，岩性不足时留空。不能超过邻点数。未启用限距时填 1。",
    "estimator": "孔隙度估计。idw 为空间反距离加权，well_mean 为断层同侧等井权均值，shrink_50 为两者等权混合。后两项用于对照，可能过度平滑。岩性方法不变。",
    "max_porosity_pct": "孔隙度样本上限，百分数",
    "batch_name": "导出对象前缀，最长 20 位英文字母、数字、下划线或连字符。",
    "restore_prefix": "导出时恢复横坐标带号，须与接收工程坐标约定一致。",
    "mapaxes": "仅对 GRDECL 启用局部原点与 MAPAXES。可减少大坐标单精度舍入。接收方须支持 MAPAXES 并核对绝对位置，其他导出文件不变。",
    "well_tolerance_m": "Ocean 交换轨迹。填 0 沿用 5 米分箱，填 -1 输出全部建模站，填 0.0001 至 5 米按建模站三维偏差加密。只核对站点处按 MD 线性插值的偏差。",
}


def specs(operation, param):
    common = {
        "dataset": param(
            str, "请先在独立地质建模页选择只读数据目录，填写所获本机数据集编号。"
        )
    }
    checkpoint = param(
        str, "可选。单独开始时从指定批次读取上游结果，留空使用本数据集最近批次。", ""
    )
    items = {}
    for stage in STAGES:
        fields = dict(common)
        if stage != "wells":
            fields["checkpoint"] = checkpoint
        for key, rule in _LIMITS.get(stage, {}).items():
            low, high = rule[1:] if len(rule) == 3 else (None, None)
            fields[key] = param(type(rule[0]), _LABELS[key], rule[0], low, high)
        items["geology." + stage] = operation(_TITLES[stage], fields)
    exchange = {
        **common,
        "checkpoint": checkpoint,
        "kind": param(
            str,
            "surfaces 为层面，wells 为井轨迹，grid 为网格及属性。前三组核验后，可用精度已验证的井轨迹追加 tops 实测 D 系列井分层（Bridge 1.2.0+）或 logs 测井曲线（Bridge 1.3.0+）。曲线仅含第 3 步已采用的孔隙度小数和原始岩性代码。也可单独追加 faults 原生断层解释（Bridge 1.4.0+），只按归档序号交接断层棒。",
            "surfaces",
        ),
    }
    items["geology.check"] = operation(
        "只读核对新建未命名工程、模型交换文件及已导入对象，确认可导入或已验证。",
        {
            **exchange,
            "expect": param(
                str,
                "status 仅查询，ready 要求允许新增，verified 要求已成功回读。",
                "status",
            ),
        },
    )
    items["geology.import"] = operation(
        "仅向隔离的未命名空白工程或同一批次追加经校验的模型，禁止写入已有工区。",
        exchange,
        True,
    )
    return items


def validate(op, values):
    errors = {}
    if (
        op == "geology.logs"
        and values.get("well_units")
        and values.get("ambiguous_pros") != "exclude"
    ):
        errors["well_units"] = (
            "逐井设置与统一转换冲突。请清除逐井设置或将统一口径改为隔离。"
        )
    if op == "geology.properties":
        errors.update(neighborhood_errors(values))
    if op == "geology.export":
        errors.update(sampling_errors(values))
    if "dataset" in values and not re.fullmatch(r"geo-[a-f0-9]{16}", values["dataset"]):
        errors["dataset"] = "请在地质建模页登记目录并选择本机数据集。"
    for key, rule in _LIMITS.get(op.split(".")[-1], {}).items():
        if key in values and len(rule) == 2 and not re.fullmatch(rule[1], values[key]):
            errors[key] = _LABELS[key]
    if "kind" in values and values["kind"] not in (*TRANSFER, *OPTIONAL_TRANSFERS):
        errors["kind"] = "请选择 surfaces、wells、grid、tops、logs 或 faults。"
    if "expect" in values and values["expect"] not in ("status", "ready", "verified"):
        errors["expect"] = "请选择 status、ready 或 verified。"
    if values.get("checkpoint") and not re.fullmatch(
        "[0-9a-f]{16}", values["checkpoint"]
    ):
        errors["checkpoint"] = "请从地质建模页选取有效的 16 位批次编号。"
    if (
        not errors
        and "top" in values
        and "base" in values
        and values["base"] <= values["top"]
    ):
        errors["base"] = "底面层序须在顶面以下。"
    return errors
