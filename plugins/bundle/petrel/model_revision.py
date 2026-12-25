"""Local-only state for iterative modelling. Only public parameters reach a model."""

import re
from decimal import Decimal

from . import geology, pipeline

SEQUENCE = tuple("geology." + s for s in geology.STAGES)
PRIVATE = {
    "dataset",
    "batch_name",
    "x_prefix",
    "restore_prefix",
    "ambiguous_pros",
    "well_units",
    "well_tolerance_m",
    "checkpoint",
}


class PlanIssue(ValueError):
    pass


def _normalize(steps, dataset):
    if not isinstance(steps, list) or not 1 <= len(steps) <= len(SEQUENCE):
        raise PlanIssue("上一版流程长度无效。请使用从井头开始的地质建模步骤。")
    current = []
    for i, step in enumerate(steps):
        if (
            not isinstance(step, dict)
            or step.get("op") != SEQUENCE[i]
            or not isinstance(step.get("params"), dict)
        ):
            raise PlanIssue(f"第 {i + 1} 步不符合地质阶段顺序。")
        args = dict(step["params"])
        if args.setdefault("dataset", dataset) != dataset:
            raise PlanIssue("上一版流程使用了其他数据集，请重新选择。")
        # A sparse imported row already has the execution defaults. The
        # dataset's recommendations apply only when creating a new stage.
        current.append({"op": SEQUENCE[i], "params": args})
    checked = pipeline.plan(current)
    if not checked["ok"] or checked["requires_confirmation"]:
        error = checked.get("error") or {}
        raise PlanIssue(
            f"上一版第 {error.get('index', '?')} 步无效。请回到工作台校验并修正。"
        )
    return checked["steps"]


def inputs(agent, body):
    dataset = body["dataset"]
    previous = body.get("previous")
    points = body.get("previous_breakpoints", [])
    old = _normalize(previous, dataset) if previous is not None else []
    baseline = []
    run = body.get("basis_run")
    # Saved workflow definitions keep per-node checkpoints, never a session
    # or a trusted receipt. Rebuild the comparison only for a unanimous pin.
    # A partial binding must not silently redirect the unbound nodes.
    pins = [s["params"].get("checkpoint") for s in old[1:]]
    if run is None and pins and pins[0] and all(k == pins[0] for k in pins):
        run = pins[0]
    if run is not None:
        if not isinstance(run, str) or not re.fullmatch("[0-9a-f]{16}", run):
            raise PlanIssue("请重新选择有效的参考批次。")
        if any(k and k != run for k in pins):
            raise PlanIssue(
                "起始批次与参考批次不一致。请核实节点的批次，或解除批次关联后再编排。"
            )
        response = geology.report(agent, dataset, run)
        if not response["ok"]:
            raise geology.Issue(
                "INVALID_CHECKPOINT", response["error"]["message"], "basis_run"
            )
        raw = response["result"]
        if raw.get("run_id") != run or raw.get("dataset") != dataset:
            raise PlanIssue("参考批次不属于所选数据集。")
        baseline = _normalize(
            [
                {"op": "geology." + s, "params": raw["params"][s]}
                for s in geology.STAGES
                if s in raw["params"]
            ],
            dataset,
        )
        if previous is None:
            old = baseline
    if (
        not isinstance(points, list)
        or len(points) > len(old)
        or any(type(i) is not int or not 1 <= i <= len(old) for i in points)
    ):
        raise PlanIssue("上一版的断点与节点不匹配。")
    return old, baseline, sorted(set(points)), run


_DIGITS = str.maketrans("一二三四五六七八九", "123456789")
_NO_EXPORT = (
    r"(?:不(?:要|用|再)?|禁止|无需|移除|取消|删除|去掉|跳过)"
    r"(?:(?:最后1步|第9步|末步)的?)?导出(?!之?前|执行前|的?断点|的?暂停)"
)
_NO_GRID = (
    r"(?:不(?:要|用|再)?|禁止|无需)(?:生成|创建|建立|构建|做|划分)(?:[三3]维|3d)?网格"
)
_INPUTS_ONLY = (
    r"(?:只|仅|先)(?:检查输入|检查资料)|(?:到|至)测井与分层整理"
    r"|(?:仅|只)(?:检查|做|整理|处理|要|保留)(?:井头|井口)[、和与及,+，]*(?:井眼?|测斜)?轨迹"
    r"[、和与及,+，]*(?:整理)?测井(?:与分层)?(?:整理|数据|曲线)?(?=$|[。；，,;！!])"
    r"|(?:只|仅)(?:做|运行|执行|保留|检查)?(?:到|至)(?:整理)?测井(?:整理|数据|曲线)?(?=$|[。；，,;！!])"
)

_STATIONS = r"全量|全站|(?:所有|全部)(?:有效|建模|原始|测)?站|不抽稀"
_BIN = r"(?<![\d.])5(?:\.0+)?(?:米|m)分箱"
_LEGACY = r"(?:旧版?|兼容)(?:模式|规则|方式|采样|分箱)|兼容旧版|" + _BIN
_TRAJECTORY = (
    r"井轨迹?|井眼轨迹|(?:ocean|导出)轨迹|well_tolerance_m"
    r"|(?:导出|保留)(?:全部|所有)(?:有效|建模|测)?站"
)
_UNITS = {"m": 1, "米": 1, "cm": 100, "厘米": 100, "mm": 1000, "毫米": 1000}
_MEASURE = re.compile(
    r"(?<![\d.])([+-]?(?:\d+(?:\.\d+)?|\.\d+))(毫米|厘米|米|mm|cm|m)?"
)
_SAMPLING = (
    r"偏差|容差|误差|加密|抽稀|分箱|自适应|采样|well_tolerance_m|"
    r"导出(?:方式|模式)?(?:设为|改为|改成|设置为|用|=)?[+\-.\d]|"
    + _STATIONS
    + "|"
    + _LEGACY
)


def _sampling_clauses(text):
    # A radius or a layer thickness in a separate instruction is unrelated.
    parts = re.split(r"[，,。；;!?！？]", text)
    clauses = []
    for i, part in enumerate(parts):
        part = re.sub(
            r"(?<![十百千万零一二三四五六七八九])([一二三四五六七八九])(?=毫米|厘米|米)",
            lambda m: m[1].translate(_DIGITS),
            part,
        )
        subject = re.search(_TRAJECTORY, part)
        follows = i and re.search(_TRAJECTORY, parts[i - 1])
        if not subject and re.search(r"邻点|网格|搜索|属性|校正|厚度", part):
            continue
        alternative = follows and re.match(
            r"(?:或|也可以|或者|等价于|改为)?[+\-.\d]", part
        )
        if not (alternative or (subject or follows) and re.search(_SAMPLING, part)):
            continue
        if re.search(r"保留|不变|不改|不动|沿用|维持", part) and not re.search(
            r"[\d.](?:厘米|毫米|米|mm|cm|m)|=|" + _STATIONS + "|" + _LEGACY, part
        ):
            continue
        clauses.append(part)
    return clauses


_NEW_MODEL = re.compile(
    r"(?:建立|构建|创建|搭建|生成|完成|做(?:一个|一套)?)[^，,。；;！？!?]{0,32}(?:模型|建模)"
    r"|(?:静态|地质|自动|多砂组|三维|3d|[dD][1-7](?:-1)?)建模"
)
_EXPORT_INTENT = re.compile(
    r"导出(?!之?前|执行前|的?断点|的?暂停)"
    r"|(?:提供|输出|生成|打包)(?:一个|一份|为)?(?:resqml|epc|hdf5|h5)(?![a-z])"
)
_OTHER_NUMBERS = re.compile(
    r"(?:petrel|fesapi|resqml|eml|hdf5|h5)(?:v?\d+(?:\.\d+){0,2})?"
    r"|(?<![a-z0-9])d[1-7](?:-1)?(?!\d)"
    r"|(?<![\d.])\d+[x×*]\d+(?:[x×*]\d+)?(?![\d.])"
)


_NO_NEW_MODEL = r"(?:别|不(?:再|用|要)?|无需|禁止|跳过)(?:重新|再)?(?:建模|(?:建立|构建|创建|搭建|生成|做)[^，,。；;！？!?]{0,20}模型)"


def _model_and_export(text):
    """Separate a new model request with a deliverable from a parameter-only edit."""
    return bool(
        _NEW_MODEL.search(text)
        and _EXPORT_INTENT.search(text)
        and not re.search(_NO_NEW_MODEL, text)
        and not re.search(
            r"(?:只|仅)(?:需要|把|想|要|需)?(?:调整|改|修改|导出|设置)"
            r"|(?:不(?:要|用|再)?|无需|禁止|跳过)(?:提供|生成|打包|输出)(?:resqml|epc|h5)",
            text,
        )
    )


def trajectory_tolerance(prompt, previous_count):
    """Resolve only the local export option. Never guess a unit or change scope."""
    text = re.sub(r"\s+", "", prompt.lower()).replace("−", "-")
    clauses = _sampling_clauses(text)
    if not clauses:
        return None
    if re.search(_NO_EXPORT, text):
        raise PlanIssue("井轨迹采样仅适用于第 9 步导出，不能同时取消导出。")
    if previous_count != 9 and re.search(_NO_NEW_MODEL, text):
        raise PlanIssue("不重建模型时，请先选择已导出批次，再更改第 9 步的轨迹采样。")
    length = target_length(prompt, previous_count)
    if length not in (None, 9) or re.search(_NO_GRID, text):
        raise PlanIssue("第 9 步井轨迹交换需要完整建模，请勿同时限制在前面的步骤。")
    if (
        previous_count != 9
        and not _model_and_export(text)
        and not (
            "导出" in text
            and re.search(
                r"(?:完整|全部|(?<!第)[9九]步).{0,10}(?:建模|模型|流程)"
                r"|(?:生成|补齐|补全|完整|扩展到|继续到)第?[9九]步"
                r"|(?:建模|建立模型).{0,8}(?:并|和|至|到)导出",
                text,
            )
        )
    ):
        raise PlanIssue(
            "请先载入完整九步流程或已导出批次，或明确要求完整建模并导出。也可在第 9 步手动调整井轨迹偏差。"
        )
    modes = set()
    for part in clauses:
        if re.search(r"第[1-8一二三四五六七八]步", part):
            raise PlanIssue(
                "井轨迹偏差仅调整第 9 步 Ocean 导出采样，不调整前面的井轨迹计算。"
            )
        if re.search(r"不要|不使用|不采用|取消|不再|大约|左右|任选|或者", part):
            raise PlanIssue(
                "第 9 步井轨迹采样要求不明确，请只写最终模式或一个带单位的偏差。"
            )
        if re.search(r"间距|间隔|每[\d.]|(?:米|m)抽稀", part):
            raise PlanIssue("第 9 步只支持建模站的轨迹偏差，不能将采样间距当作偏差。")
        if re.search(_STATIONS, part):
            modes.add(-1)
        if re.search(_LEGACY, part):
            modes.add(0)
        # The legacy bin width is never an adaptive 5 m deviation.
        value = re.sub(r"第?[1-9]步|3维|" + _BIN, "", _OTHER_NUMBERS.sub("", part))
        for match in _MEASURE.finditer(value):
            number, unit = match.groups()
            amount = Decimal(number)
            if value[match.end() :].startswith("分箱"):
                raise PlanIssue(
                    "第 9 步兼容分箱仅支持 5 米。要按偏差加密，请指定偏差和单位。"
                )
            if re.match(r"[a-z]", value[match.end() :]) or (
                not unit and "well_tolerance_m" not in value and amount not in (-1, 0)
            ):
                raise PlanIssue(
                    "请明确第 9 步井轨迹偏差的单位，支持米、厘米或毫米（m、cm、mm）。"
                )
            if amount in (-1, 0):
                if unit not in (None, "米", "m") or re.search(r"自适应|加密", part):
                    raise PlanIssue(
                        "第 9 步的 -1 表示全部站，0 表示旧版 5 米分箱。按偏差加密请填写正值。"
                    )
                modes.add(int(amount))
                continue
            divisor = _UNITS[unit or "m"]
            if not Decimal("0.0001") * divisor <= amount <= 5 * divisor:
                raise PlanIssue(
                    "第 9 步井轨迹偏差须在 0.0001 至 5 米之间。全部站请填 -1，兼容 5 米分箱请填 0。"
                )
            modes.add(float(amount / divisor))
    if len(modes) > 1:
        raise PlanIssue("第 9 步井轨迹导出方式或偏差互相冲突，请只保留一个最终值。")
    if modes & {-1, 0} and any(re.search(r"自适应|加密", s) for s in clauses):
        raise PlanIssue("第 9 步按偏差加密需要正值，不能同时要求全部站或旧版分箱。")
    if not modes:
        raise PlanIssue(
            "第 9 步井轨迹偏差不明确。请指定带单位的偏差、全部站或旧版 5 米分箱。"
        )
    return modes.pop()


_EXPORT_WORDS = re.compile(
    r"well_tolerance_m|ocean|第?[9九]步|请|仅|只|把|将|的|按|用|在|为|设|改|成|置|"
    r"导出|井眼轨迹|井轨迹|轨迹|建模站|原始站|测站|站点|站|抽稀|最大|允许|偏差|误差|"
    r"容差|控制|自适应|加密|采样|方式|模式|不抽稀|全量|全部|所有|保留|兼容|旧版|分箱|"
    r"[+\-−.\d一二三四五六七八九]+|厘米|毫米|米|cm|mm|m|=|≤"
)


def public_export_prompt(prompt):
    """Delegate only the public plan, leaving solved sampling clauses local.

    Unknown tokens keep their entire clause. Don't swallow a second request
    (e.g. simulation, changing the grid, or inserting a breakpoint).
    """
    public = []
    for clause in re.split(r"[，,。；;!?！？]", prompt):
        compact = re.sub(r"\s+", "", clause.lower())
        if not compact:
            continue
        if not _EXPORT_WORDS.sub("", compact) and re.search(
            _TRAJECTORY + "|" + _SAMPLING, compact
        ):
            continue
        public.append(
            re.sub(
                "well_tolerance_m", "井轨迹导出偏差（米）", clause, flags=re.IGNORECASE
            )
        )
    return "请按已有参数生成完整九步草稿，保留第 9 步导出。" + "，".join(public)


_BATCH_FIELD = r"(?:批次名(?:称)?|batch_name)"
_BATCH_EDIT = re.compile(
    _BATCH_FIELD + r"\s*(?:设置为|改为|改成|设为|取为|为|=|:|：)\s*"
    r"(?:[“‘「『\x22']?)([a-z0-9_-]{1,20})(?:[”’」』\x22']?)"
    r"(?=\s*(?:[，,。；;!?！？]|$))",
    re.IGNORECASE,
)


def public_instruction(prompt):
    """Only the local process needs to see an explicitly assigned export prefix."""
    if not re.search(_BATCH_FIELD, prompt, re.IGNORECASE):
        return prompt, None
    if len(re.findall(_BATCH_FIELD, prompt, re.IGNORECASE)) == 1:
        match = _BATCH_EDIT.search(prompt)
        if match:
            public = prompt[: match.start()] + "第9步的本机设置（已在本机处理）"
            return public + prompt[match.end() :], match[1]
        if re.search(
            r"(?:保留|不改|沿用)(?:原有|当前|原)?"
            + _BATCH_FIELD
            + r"(?=\s*[,，。；;]|$)"
            r"|" + _BATCH_FIELD + r"(?:保持)?不变(?=\s*[,，。；;]|$)",
            prompt,
            re.IGNORECASE,
        ):
            return re.sub(_BATCH_FIELD, "本机设置", prompt, flags=re.IGNORECASE), None
    raise PlanIssue(
        "请单独写「批次名称改为 CaseA」，名称限 1–20 个英文字母、数字、下划线或短横线。"
        "也可在第 9 步直接填写。"
    )


def _protected_prefix(text, previous_count):
    """Separate keeping earlier steps intact from truncating a draft."""
    if not previous_count:
        return None
    match = re.search(
        r"(?:保留|保持|沿用|锁定|不改动?|不动)前([1-9])(?:步|个节点)(?!之?前|的?断点)",
        text,
    )
    if not match:
        return None
    rest = text[match.end():]
    locked = int(match[1])
    edits_after = any(
        int(n) > locked for n in re.findall(r"第([1-9])(?:步|个节点)", rest)
    ) or re.search(
        r"(?:重新生成|重新编排|重做|重建|改写|修改|更改|改变|调整|改成|改为|改到|调为|设为|换成|补齐|追加|插入|增加|替换|重算)",
        rest,
    )
    if edits_after or re.match(r"(?:的?参数)?(?:保持)?(?:不动|不改|不变|原样)", rest):
        if locked > previous_count:
            raise PlanIssue("待保留的前置步骤超过当前草稿长度，请先核对原流程。")
        return match
    return None


def target_length(prompt, previous_count):
    """Infer the requested prefix before asking for a model-generated draft."""
    text = re.sub(r"\s+", "", prompt.lower()).translate(_DIGITS)
    prefix = _protected_prefix(text, previous_count)
    if prefix:
        text = text[:prefix.start()] + "，" + text[prefix.end():]
    limit = re.search(
        r"(?:(?:运行|执行|计算|做|只|仅|先|继续|补齐|补全|恢复|扩展|追加|延伸|缩短|截短|截止|保留|结束|延长|增加|补充|补)(?:到|至)"
        r"|截至|截止|止于|停在|补上)第?([1-9])(?:步|个节点)(?!之?前|的?断点)"
        r"|(?:只|仅|保留|先|生成|改为|扩展为|补齐|补全|恢复|缩短为|截为|截取|共)前?([1-9])(?:步|个节点)(?!之?前|的?断点)"
        r"|(?:只|仅|先)(?:执行|做|运行|计算|搭建)前([1-9])(?:步|个节点)(?!之?前|的?断点)"
        r"|(?:until|stopat|extendto)step([1-9])(?!\d)",
        text,
    )
    if limit:
        target = int(next(n for n in limit.groups() if n))
    elif re.search(_INPUTS_ONLY, text):
        target = 3
    elif re.search(
        r"(?:到|至|补上|加上|追加|增加|补齐|补全|并|质检[和与及、])导出(?!之?前|的?断点)"
        r"|完整建模|完整流程|全部9步",
        text,
    ):
        target = 9
    elif re.search(r"(?:到|至|补上|加上|追加|增加|补齐|补全)质检(?!前|之前)", text):
        target = 8
    elif re.search(r"(?:到|至)(?:属性赋值|赋值属性|属性建模)(?!前|之前)", text):
        target = 7
    elif re.search(r"(?:到|至)(?:生成|建立)?网格(?!前|之前)", text):
        target = 6
    elif re.search(_NO_GRID, text):
        target = min(5, previous_count or 9)
    elif re.search(_NO_EXPORT, text):
        target = min(8, previous_count or 9)
    elif _model_and_export(text):
        target = 9
    elif previous_count:
        target = previous_count
    elif re.search(r"只|仅|截至|到.{0,10}为止|先做|only|until|stopat", text):
        return
    else:
        target = 9
    return target


def check_length(prompt, size, previous_count):
    """A parameter edit neither appends an export nor drops an existing stage."""
    target = target_length(prompt, previous_count)
    if target is not None and size != target:
        raise PlanIssue(f"请保留从井头开始的前 {target} 个步骤，不多做也不漏步。")
    if size >= 6 and re.search(_NO_GRID, re.sub(r"\s+", "", prompt.lower())):
        raise PlanIssue("本次不得生成网格及其后续步骤。")


_CLEAR = (
    r"(?:不要保留|不保留|移除|取消|清空|清除|删除|去掉)(?:全部|所有|原有|现有|原来|原)?的?断点(?!位置)"
    r"|不(?:用|要|设|需要|设置)?(?:设|设置|加)?断点|(?:取消|清空|关闭)(?:所有|全部)暂停"
    r"|(?:clear|remove)allbreakpoints"
)
_STOP_STAGES = {
    "井头": 1,
    "井口": 1,
    "井轨迹": 2,
    "测井整理": 3,
    "整理测井": 3,
    "构建层面": 4,
    "边界约束": 5,
    "生成网格": 6,
    "建立网格": 6,
    "网格划分": 6,
    "属性赋值": 7,
    "属性估计": 7,
    "属性建模": 7,
    "质检": 8,
    "导出": 9,
}
_STOP_NAME = "|".join(_STOP_STAGES)
_STOP_SEP = r"(?:、|，|,|和|与|及|以及)"
_STOP_TARGET = (
    r"(?<![\d.])第?[1-9](?:步|个节点)?(?:"
    + _STOP_SEP
    + r"第?[1-9](?:步|个节点)?){0,8}(?<=步|点)"
    + r"|(?:"
    + _STOP_NAME
    + r")(?:"
    + _STOP_SEP
    + r"(?:"
    + _STOP_NAME
    + r")){0,8}"
)
_STOP_EDIT = re.compile(
    r"(?P<remove>删除|取消|移除|去掉|清除|不要在|不在)?"
    r"(?P<targets>" + _STOP_TARGET + r")"
    r"(?:(?:执行)?之?前)?(?:各|都)?(?:再|也|额外|另外)?"
    r"(?:设置?|新增|添加|加上?|放|打)?(?:1个|个)?的?"
    r"(?:断点|暂停|停1下|停住)"
)


def _stop_edits(text):
    """Parse only explicit breakpoint targets, never expose draft state to the LLM."""
    requested, removed = set(), set()
    for match in _STOP_EDIT.finditer(text):
        selected = removed if match["remove"] else requested
        selected.update(int(n) for n in re.findall("[1-9]", match["targets"]))
        selected.update(
            _STOP_STAGES[n] for n in re.findall(_STOP_NAME, match["targets"])
        )
    if requested & removed:
        raise PlanIssue("同一步同时要求保留和取消断点，请明确需要暂停的步骤。")
    return requested, removed


def _breakpoint_revision(prompt, previous, proposed, size):
    """Protect draft-local breakpoints that a model cannot infer from operation parameters."""
    text = re.sub(r"\s+", "", prompt.lower()).translate(_DIGITS)
    current = {n for n in previous if n <= size}
    requested, removed = _stop_edits(text)
    if not (
        requested or removed or re.search(r"断点|暂停|不停|breakpoint|pause", text)
    ):
        return sorted(current)
    if any(i > size for i in requested):
        raise PlanIssue("指定的断点超出流程长度，请先补齐对应阶段。")
    exclusive = re.search(r"(?:只|仅)(?:在|保留|设|于)|其[余他]断点全部取消", text)
    if re.search(_CLEAR, text) or (exclusive and requested):
        return sorted(requested)
    keep = re.search(
        r"(?:保留|保持|维持|沿用|不(?:要|用)?(?:更改|改动?|修改|改变|动|调整))"
        r"(?:原来|原有|原先|现有|已有|当前|之前|旧|原|其他|其余|全部|所有)?的?"
        r"(?:(?:[1-9]步(?:流程)?|步骤|节点|流程|参数)(?:以及|和|与|及|、)){0,3}"
        r"(?:原有|现有|已有|当前|原来|所有|全部|其余|其他)?的?(?:断点|暂停点)"
        r"|(?:断点|暂停点)(?:位置|设置)?(?:保持|维持)?(?:不(?:要|用)?(?:动|变|改|修改|调整)|原样|照旧|保留)"
        r"|(?:keep|preserve)(?:the)?(?:current|original|existing|all)?breakpoints",
        text,
    )
    add = re.search(
        r"新增|追加|添加|另加|再加|再设|加上|再暂停|再停1下|add.*breakpoint", text
    )
    if removed or keep or add:
        extra = requested or (set(proposed) if add and not keep else set())
        return sorted((current | extra) - removed)
    # A provider never sees the local stops. An empty suggestion cannot be
    # interpreted as a request to delete them; clearing is handled above.
    return proposed or sorted(current)


_DIMENSIONS = re.compile(r"(?<![\d.])(\d+)[x×*](\d+)(?:[x×*](\d+))?(?![\d.])")


def _grid_edits(prompt):
    """A literal X in MAPAXES, NX or max_tie is not a dimension separator."""
    text = re.sub(r"\s+", "", prompt.lower())
    requested = set()
    match = _DIMENSIONS.search(text)
    if match:
        requested.update(("nx", "ny"))
        if match[3]:
            requested.add("nz")
    for axis in "xyz":
        if re.search(rf"(?<![a-z])n{axis}(?![a-z])|{axis}向(?:网格|格数)", text):
            requested.add("n" + axis)
    if re.search(r"总层数|纵向|垂向|层数", text):
        requested.add("nz")
    planar = re.search(r"平面网格|水平网格", text)
    if planar and not requested.intersection(("nx", "ny")):
        requested.update(("nx", "ny"))
    if not requested and re.search(r"网格|格数", text):
        requested.update(("nx", "ny", "nz"))
    return requested


def _kept(text, field):
    """A request to retain a named setting is not permission to change it."""
    field = "(?:" + field + ")"
    return bool(
        re.search(
            r"(?:(?:保留|保持|维持|沿用|不(?:要|用)?(?:改动?|动|修改|改变|调整))"
            r"(?:原有|现有|原来|当前|原)?的?(?:grdecl)?" + field + r")"
            r"|"
            + field
            + r"(?:设置|参数|选项)?(?:保持|维持)?(?:原样|原值|不变|不动|照旧|不要动|不修改)",
            text,
        )
    )


def finish(
    steps, points, old, baseline, prior_points, body, *, tolerance=None, batch_name=None
):
    """Keep private unit choices and compute the earliest safe restart locally."""
    run = body.get("basis_run")
    if tolerance is not None and len(steps) != 9:
        raise PlanIssue("井轨迹采样方式属于第 9 步，必须保留完整导出步骤。")
    if batch_name is not None and len(steps) != 9:
        raise PlanIssue("批次名称属于第 9 步，请先补齐导出步骤。")
    changes = []
    for i, step in enumerate(steps):
        args = step["params"]
        local = (
            old[i]["params"]
            if i < len(old)
            else baseline[i]["params"]
            if i < len(baseline)
            else {}
        )
        args.update({k: v for k, v in local.items() if k in PRIVATE})
        if tolerance is not None and i == 8:
            args["well_tolerance_m"] = tolerance
        if batch_name is not None and i == 8:
            args["batch_name"] = batch_name
        if run and i:
            args["checkpoint"] = run
        if local:
            for field, new in args.items():
                before = local.get(field)
                if before != new and (
                    field not in PRIVATE or field in {"well_tolerance_m", "batch_name"}
                ):
                    changes.append(
                        {"index": i + 1, "field": field, "before": before, "after": new}
                    )
    restart = None
    if baseline:
        for i, step in enumerate(steps):
            if i >= len(baseline) or any(
                value != baseline[i]["params"].get(field)
                for field, value in step["params"].items()
                if field != "checkpoint"
            ):
                restart = i + 1
                break
    if old:
        points = _breakpoint_revision(body["prompt"], prior_points, points, len(steps))
        _check_breakpoints(body["prompt"], points)
    flat = re.sub(r"\s+", "", body["prompt"]).translate(_DIGITS)
    prefix = _protected_prefix(flat, len(old))
    if prefix and (
        len(steps) < int(prefix[1])
        or any(item["index"] <= int(prefix[1]) for item in changes)
    ):
        raise PlanIssue(f"用户要求保留前 {prefix[1]} 步，请恢复这些步骤的原参数。")
    if (
        changes
        and re.search(
            r"(?:所有|全部|全体|各步|每步|每个步骤的)参数(?:和断点|与断点)?(?:都|均|全部)?"
            r"(?:保持|维持|沿用)?(?:原样|不变|不改|不动|原值)",
            flat,
        )
        and not re.search(r"其他(?:所有|全部)参数|其余(?:所有|全部)参数", flat)
    ):
        raise PlanIssue("用户要求保留所有参数，补回步骤也应使用参考批次的原值。")
    only_parameters = old and re.search(
        r"(?:只|仅)(?:把|将)?(?:改|调|修改|调整|将|把)|(?:其他|其余)(?:参数|设置|字段)?(?:都|均)?(?:不变|不动|保持|保留)",
        flat,
    )
    if only_parameters:
        single = re.search(
            r"(?:只|仅)(?:把|将)?(?:改|调|修改|调整)?第([1-9])步(?![和与及、至到])",
            flat,
        )
        if single and any(item["index"] != int(single[1]) for item in changes):
            raise PlanIssue(f"用户要求只调整第 {single[1]} 步，请还原其余步骤。")
        known = {
            "neighbors": r"邻点|邻居|neighbors",
            "same_k_radius_m": r"同层|同\s*k|限距|搜索半径|same_k_radius_m",
            "min_wells": r"井数|口井|口控制井|限距|min_wells",
            "mapaxes": r"mapaxes|局部原点|局部坐标|绝对坐标",
            "estimator": r"idw|well_mean|shrink_50|估计方法|估计器|等井权|estimator",
            "tie_radius": r"半径|tie_radius",
            "max_tie": r"残差|最大校正|max_tie",
            "auto_tie": r"校正|半径|留井|auto_tie",
            "fault_buffer": r"缓冲|fault_buffer",
            "min_thickness": r"厚度|min_thickness",
            "max_porosity_pct": r"上限|max_porosity_pct",
            "top": r"顶面|层段|区间|砂组|d[1-7]|top",
            "base": r"底面|层段|区间|砂组|d[1-7]|base",
            "honor_intermediate": r"分层|砂组|中间|层段|区间|d[1-7]|honor_intermediate",
        }
        edits = {
            key
            for key, pattern in known.items()
            if re.search(pattern, body["prompt"], re.IGNORECASE)
        }
        edits.update(_grid_edits(body["prompt"]))
        if changes and re.search(
            r"(?:只|仅)(?:把|将)?(?:改|调|修改|调整|设置)断点", flat
        ):
            raise PlanIssue("仅修改断点时应保留所有计算参数。")
        if tolerance is not None:
            edits.add("well_tolerance_m")
        if batch_name is not None:
            edits.add("batch_name")
        if "same_k_radius_m" in edits and not re.search(
            r"校正|留井|tie_radius|auto_tie", body["prompt"], re.IGNORECASE
        ):
            edits -= {"tie_radius", "auto_tie"}
        if edits and any(item["field"] not in edits for item in changes):
            raise PlanIssue("用户要求只调整指定参数，请还原其余字段。")
    checked = pipeline.plan(steps)
    if not checked["ok"] or checked["requires_confirmation"]:
        raise PlanIssue("请回到工作台核实本机绑定的参数。")
    return (
        checked["steps"],
        points,
        {
            "changes": changes,
            "basis_run": run,
            "restart_at": restart,
            "previous_count": len(old),
        },
    )


def check_neighborhood(prompt, values, previous):
    """Never enable a support mask for an unrelated request or diagnostic."""
    flat = re.sub(r"\s+", "", prompt.lower())
    old = previous[6]["params"] if len(previous) >= 7 else {}
    radius = values.get("same_k_radius_m", 0)
    minimum = values.get("min_wells", 1)
    if len(previous) >= 7:
        layer = r"同(?:一)?(?:k)?层"
        locked = _kept(flat, layer + r"(?:属性|搜索)?限距|限距|井控约束")
        lock_radius = _kept(
            flat, layer + r"(?:水平)?(?:搜索)?半径|搜索半径|same_k_radius_m"
        )
        lock_count = _kept(flat, r"最少(?:控制)?井数|min_wells")
        if ((locked or lock_radius) and radius != old.get("same_k_radius_m", 0)) or (
            (locked or lock_count) and minimum != old.get("min_wells", 1)
        ):
            raise PlanIssue(
                "用户要求保留原有同层井控设置，请还原相应的搜索半径或最少井数。"
            )
    if not re.search(
        r"限距|同(?:一)?(?:k)?层(?:属性|插值|搜索|半径|约束|赋值)|搜索半径|井控约束|最少井数|至少\d+口(?:控制)?井|same_k_radius_m|min_wells",
        flat,
    ) and (
        radius != old.get("same_k_radius_m", 0) or minimum != old.get("min_wells", 1)
    ):
        raise PlanIssue("未要求改变属性搜索范围，请保留原同层搜索半径和最少井数。")
    pattern = r"(?:设为|改为|改成|调成|设置为|调整为|调到|为|=|：|:|取)?"
    requested = re.search(
        r"(?:同(?:一)?(?:k)?层(?:水平)?(?:搜索)?半径|搜索半径|同(?:一)?(?:k)?层限距|same_k_radius_m)"
        + pattern
        + r"(\d+(?:\.\d+)?)(公里|千米|km|米|m)?(?![\d.])",
        flat,
    )
    if requested:
        expected = float(requested[1]) * (
            1000 if requested[2] in {"km", "公里", "千米"} else 1
        )
        if abs(radius - expected) > 1e-8:
            raise PlanIssue(
                "请将同层搜索半径按米填写到 properties.same_k_radius_m，勿改变井点校正半径。"
            )
    count = re.search(
        r"(?:最少(?:控制)?井数|min_wells)" + pattern + r"(\d+)", flat
    ) or re.search(r"(?:至少|最少|不少于)(\d+)口(?:控制)?井", flat)
    if count and minimum != int(count[1]):
        raise PlanIssue("请将属性搜索要求的最少井数填入 properties.min_wells。")
    if re.search(r"(?:禁用|取消|关闭|不启用)(?:同(?:一)?(?:k)?层)?限距", flat):
        if radius or minimum != 1:
            raise PlanIssue(
                "关闭同层限距时，请将 same_k_radius_m 设为 0，min_wells 设为 1。"
            )
    elif (
        re.search(r"(?:开启|启用|改为|采用|使用)同(?:一)?(?:k)?层限距", flat)
        and not radius
    ):
        raise PlanIssue("启用同层限距需要明确同层搜索半径。")


def check_mapaxes(prompt, values, previous):
    """An omitted coordinate preference cannot silently change GRDECL placement."""
    text = re.sub(r"\s+", "", prompt.lower())
    asked = re.search(r"mapaxes|局部原点|局部坐标|绝对坐标", text)
    old = len(previous) >= 9 and previous[8]["params"].get("mapaxes", False)
    flag = values.get("mapaxes", False)
    if (
        len(previous) >= 9
        and flag != old
        and _kept(text, r"mapaxes|局部原点|局部坐标|绝对坐标|坐标设置")
    ):
        raise PlanIssue("用户要求保留原有 GRDECL 坐标设置，请还原 mapaxes。")
    if not asked and bool(old) != flag:
        raise PlanIssue("没有要求更改 GRDECL 坐标，请保留原 mapaxes 选项。")
    if asked:
        off = re.search(
            r"mapaxes(?:=|:|：)?false|(?:关闭|不用|不要|取消|不启用|禁用|不使用)(?:grdecl)?(?:的)?(?:mapaxes|局部原点|局部坐标)|(?:采用|使用|改为|恢复)绝对坐标",
            text,
        )
        on = re.search(
            r"mapaxes(?:=|:|：)?true|(?:启用|开启|采用|使用|改为)(?:grdecl)?(?:的)?(?:mapaxes|局部原点|局部坐标)",
            text,
        )
        if (off and flag) or (on and not off and not flag):
            raise PlanIssue(
                "请按指令设置 export.mapaxes，局部原点为 true，绝对坐标为 false。"
            )


def _check_breakpoints(prompt, points):
    text = re.sub(r"\s+", "", prompt.lower()).translate(_DIGITS)
    required, removed = _stop_edits(text)
    if removed.intersection(points):
        raise PlanIssue("请移除指定步骤的断点。")
    if re.search(_CLEAR, text) and set(points) - required:
        raise PlanIssue("用户要求取消断点。")
    if not required.issubset(points):
        raise PlanIssue(
            "缺少指定的执行前断点，必须包含步骤 "
            + ", ".join(map(str, sorted(required)))
            + "。"
        )


def _check_dimensions(prompt, steps, assign):
    """Check explicit horizontal pairs, triples and named axes after defaults."""
    axes = ((3, "nx"), (3, "ny"), (5, "nz"))

    def require(index, field, value):
        if index >= len(steps) or steps[index]["params"][field] != int(value):
            raise PlanIssue(f"请按要求将第 {index + 1} 步的 {field} 准确设为 {value}。")

    pair = _DIMENSIONS.search(prompt)
    if pair:
        for (index, field), value in zip(axes, pair.groups()):
            if value:
                require(index, field, value)
    for index, field in axes:
        named = re.search(r"(?<![a-z])" + field + assign + r"(\d+)", prompt)
        if named:
            require(index, field, named[1])


def requirements(prompt, steps, points):
    """Check unambiguous constraints instead of relying on a plausible explanation."""
    flat = re.sub(r"\s+", "", prompt.lower())
    order = re.search(
        r"(?<![a-z0-9])d([1-9])(?:-1)?(?:到|至|~|～|—|–|-|to)d([1-9])(?:-1)?(?![0-9])",
        flat,
    )
    if order and len(steps) >= 4:
        top, base = ("d" + x + "-1" for x in order.groups())
        p = steps[3]["params"]
        if p["top"] != top or p["base"] != base:
            raise PlanIssue("顶底面必须与用户指定的两个 D 层位一致。")
        if (
            int(base[1]) - int(top[1]) > 1
            and re.search(r"多砂组|保留中间|逐砂组|分砂组", flat)
            and not re.search(r"不保留中间|忽略中间", flat)
            and not p["honor_intermediate"]
        ):
            raise PlanIssue("多砂组建模须启用 honor_intermediate，保留中间顶面。")
    if re.search(_NO_EXPORT, flat.translate(_DIGITS)) and len(steps) == 9:
        raise PlanIssue("本次不得生成导出步骤。")
    # Revisions are checked after combining the local breakpoints with the
    # suggestion. The model cannot see those prior breakpoints.
    if points is not None:
        _check_breakpoints(prompt, points)
    assign = r"(?:改为|改成|设为|设置为|为|=|调整为|调为|调到|取|:|：)?"
    _check_dimensions(flat, steps, assign)
    layers = re.search(r"(?:总层数|纵向层数)" + assign + r"(\d+)", flat)
    if layers and (len(steps) < 6 or steps[5]["params"]["nz"] != int(layers[1])):
        raise PlanIssue("请在 grid 中按指令准确填写总层数 nz。")
    tie = re.search(
        r"(固定)?(?:井点校正半径|校正半径|tie_radius)(固定)?"
        + assign
        + r"(\d+(?:\.\d+)?)(公里|千米|km|米|m)?(?![\d.])",
        flat,
    )
    if tie:
        radius = float(tie[3]) * (1000 if tie[4] in {"km", "公里", "千米"} else 1)
        params = steps[3]["params"] if len(steps) >= 4 else {}
        if abs(params.get("tie_radius", -1) - radius) > 1e-8:
            raise PlanIssue("请将井点校正半径按米准确填写到 surfaces.tie_radius。")
        if (tie[1] or tie[2]) and params["auto_tie"]:
            raise PlanIssue("固定井点校正半径时必须关闭 surfaces.auto_tie。")
    k = re.search(
        r"邻点数(?:量)?(?:从\d{1,3}(?=改|调|设))?" + assign + r"(\d{1,3})(?!\d)",
        flat,
    )
    if k and (len(steps) < 7 or steps[6]["params"]["neighbors"] != int(k[1])):
        raise PlanIssue("请在 properties 中按指令准确设置 neighbors。")
    if len(steps) >= 7:
        method = re.search(
            r"(?:采用|使用|改成|改为|换成|设为|切换到|estimator=)(idw|well_mean|shrink_50)(?![a-z_0-9])",
            flat,
        )
        if method and steps[6]["params"].get("estimator", "idw") != method[1]:
            raise PlanIssue("请按用户明确指定的方法填写 properties.estimator。")
