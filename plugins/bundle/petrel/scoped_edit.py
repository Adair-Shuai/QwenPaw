"""Propose scalar edits without opening data or executing steps."""

import asyncio
import json
import re
import unicodedata

from . import client, router, studio
from .operations import EMPTY, OPERATIONS, prepare

# Explicit allowlist. New operations, e.g. transfers, never opt in implicitly.
# A rule plane can be edited as a draft. Its name, coordinates and the
# write/confirmation contract are never part of the model channel.
_PUBLIC = {
    "geology.surfaces": (
        "nx",
        "ny",
        "top",
        "base",
        "tie_radius",
        "max_tie",
        "auto_tie",
        "honor_intermediate",
    ),
    "geology.grid": ("nz", "min_thickness"),
    "geology.constraints": ("fault_buffer",),
    "geology.properties": (
        "neighbors",
        "same_k_radius_m",
        "min_wells",
        "estimator",
        "max_porosity_pct",
    ),
    "surfaces.plane": ("nx", "ny", "dx", "dy", "dz_di", "dz_dj"),
    "surfaces.area": ("in_3d",),
}
_ALIASES = {
    "nx": r"[xi](?:方)?向(?:网格数|节点数|格数)",
    "ny": r"[yj](?:方)?向(?:网格数|节点数|格数)",
    "nz": r"(?<!断)(?:总|网格|垂向|纵向|分)?层数|(?:垂向|纵向)?分层(?=\d+层)",
    "neighbors": r"(?:插值)?(?:邻点|邻居|近邻)(?:数(?:量)?)?",
    "min_wells": r"最[少小](?:控制)?井数|至少(?=\d+口井)",
    "same_k_radius_m": r"同(?:层|一?k层?)(?:搜索半径|半径|限距)",
    "tie_radius": r"(?:井点)?校正半径",
    "max_tie": r"(?:最大校正|校正上限|残差上限)",
    "min_thickness": r"最小(?:层段总|层段|层)?厚度",
    "max_porosity_pct": r"(?:最大孔隙度|孔隙度(?:样本)?上限)",
    "fault_buffer": r"断层(?:停用)?缓冲(?:带|区|距离|宽度)?",
    "dx": r"[ix](?:方)?向(?:网格|节点)?间距",
    "dy": r"[jy](?:方)?向(?:网格|节点)?间距",
    "dz_di": r"i(?:方)?向(?:每格)?标高增量",
    "dz_dj": r"j(?:方)?向(?:每格)?标高增量",
    "limit": r"每页(?:条数|数量|显示)?|本页条数",
    "offset": r"偏移量|跳过",
}
_METRES = {
    "tie_radius",
    "max_tie",
    "fault_buffer",
    "same_k_radius_m",
    "min_thickness",
}
_ASSIGN = r"(?:改为|改成|改到|设为|设成|设置为|调整到|调整为|调为|调到|变为|固定为|固定|取|为|=|:)?"
_SECRET = re.compile(
    r"[a-z]:[\\/]|[\\/]{2}|/(?:[\w.-]+/)|(?:key|token|密码|密钥|令牌)\s*[:=]|"
    r"(?:sk-|bearer )\S{8,}|geo-[a-f\d]{16}|[a-f\d]{16,}|"
    r"dataset|checkpoint|batch_name|well_units|ambiguous_pros|x_prefix|"
    r"well_tolerance_m|restore_prefix|mapaxes|project|[a-z]+_id|"
    r"(?<![a-z0-9_])[xyz]0(?![a-z0-9_])|资料目录|数据集|坐标原点|起点坐标|"
    r"工程名|井名|井单位|轨迹偏差|带号|批次|坐标前缀|对象名称|规则面名称",
    re.IGNORECASE,
)
_STRUCTURE = re.compile(
    r"写入|提交|执行|运行|导入|追加|插入|删除|移动|复制|重排|修改断点|调整断点|"
    r"(?:添加|增加|取消|清空|去掉|设置|设为|移除).{0,5}(?:断点|暂停|节点|步骤|交接)"
)
_LAYER = re.compile(r"d[1-7]-1")
_METHODS = ("idw", "well_mean", "shrink_50")
_STEP = re.compile(r"第(\d+)(?:步?(?:至|到|[-~])第?(\d+))?(?:步|个?节点)")
_DIGITS = str.maketrans("一二三四五六七八九", "123456789")


class _Issue(Exception):
    def __init__(self, code, message, target="prompt", index=None):
        details = {} if index is None else {"index": index}
        self.error = client.failure(code, message, target, **details)


def _fields(op):
    spec = OPERATIONS[op]
    if not spec.mutation and {"limit", "offset"} <= spec.params.keys():
        return ("limit", "offset")
    return _PUBLIC.get(op, ())


def _ordinal(match):
    number = match[0].translate(_DIGITS)
    tens, sep, ones = number.partition("十")
    if not sep:
        return number
    return str(int(tens or 1) * 10 + int(ones or 0))


def _validate(body):
    if not isinstance(body, dict) or body.keys() - {
        "steps",
        "start",
        "end",
        "prompt",
        "mode",
    }:
        raise _Issue("INVALID_EDIT", "请从当前草稿重新选择改参范围。", "steps")
    steps, start, end = (body.get(k) for k in ("steps", "start", "end"))
    if (
        not isinstance(steps, list)
        or type(start) is not int
        or type(end) is not int
        or not 1 <= start <= end <= len(steps) <= 40
    ):
        raise _Issue(
            "INVALID_RANGE",
            "请选择草稿内连续的步骤，起始步不能晚于结束步。",
            "start",
        )
    for i, row in enumerate(steps, 1):
        if (
            not isinstance(row, dict)
            or set(row) != {"op", "params"}
            or not isinstance(row["op"], str)
            or row["op"] not in OPERATIONS
            or not isinstance(row["params"], dict)
        ):
            raise _Issue(
                "INVALID_EDIT", "请检查该步的操作名和参数对象。", "steps", i
            )
    prompt = body.get("prompt")
    if (
        not isinstance(prompt, str)
        or not 1 <= len(prompt.strip()) <= 1000
        or body.get("mode", "auto") not in ("auto", "ai")
    ):
        raise _Issue(
            "INVALID_EDIT", "请填写 1 至 1000 字的改参要求并检查改参方式。"
        )
    prompt = unicodedata.normalize("NFKC", prompt.strip())
    text = re.sub(r"\s+", "", prompt.lower())
    # "Keep the original batch" is not a request to edit or share one.
    text = re.sub(
        r"(?:保留|不改|不变更)(?:原有|原|现有)?批次|批次(?:保持)?不变",
        "",
        text,
    )
    point = r"第?[\d一二三四五六七八九十、]+步(?:的)?(?:断点|暂停点)"
    text = re.sub(
        r"(?:保留|保持|不改)(?:原有|原|现有)?"
        + point
        + "|"
        + point
        + r"(?:保持)?不变",
        "",
        text,
    )
    if _SECRET.search(text) or re.search(r"bearer\s+\S{8,}", prompt, re.I):
        raise _Issue(
            "PRIVATE_EDIT",
            "请移除路径、标识、凭据或资料设置。此类字段须在本机手动核实。",
        )
    request = re.sub(
        r"(?:不(?:要|用)?|无需|禁止|不做)(?:进行)?(?:写入|执行|运行|提交|导入)",
        "",
        text,
    )
    if _STRUCTURE.search(request):
        raise _Issue(
            "PROTECTED_EDIT",
            "这里只预览参数。结构、断点、交接或执行请使用工作台原有控件。",
        )
    if re.search(
        r"(?:不(?:要|得|能|应|用)?(?!变)|禁止|勿|别)"
        r"(?:[^,。;]{0,10}(?:改|调|设|用|开|选)|[^,。;]{0,6}(?:面积|校正))",
        request,
    ):
        raise _Issue(
            "AMBIGUOUS_EDIT",
            "请直接写出要调整的参数和目标值，避免使用否定句指定改动。",
        )
    text = re.sub(
        r"(?:[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])(?=步|个?节点|至第|到第)",
        _ordinal,
        text,
    )
    text = re.sub(
        r"(?<=[为成到取=:])(?:[一二三四五六七八九]?十[一二三四五六七八九]?|[一二三四五六七八九])"
        r"(?=层|条|个|口井|[,。;]|$)",
        _ordinal,
        text,
    )
    if re.search(r"\d,\d", text):
        raise _Issue(
            "AMBIGUOUS_EDIT",
            "请去掉数字之间的逗号，每个参数只指定一个目标值。",
        )
    return steps, start, end, prompt, text


def _scope(steps, start, end, text):
    # A concrete step reference narrows the chosen scope, never widens it.
    chosen = set()
    for match in _STEP.finditer(text):
        lo, hi = int(match[1]), int(match[2] or match[1])
        if not start <= lo <= hi <= end:
            raise _Issue(
                "OUT_OF_SCOPE",
                "指令提到选区外或逆序的步骤，请核实范围。",
                "start",
                start,
            )
        chosen.update(range(lo, hi + 1))
    scope = {}
    for i in range(start, end + 1):
        if chosen and i not in chosen:
            continue
        row = steps[i - 1]
        if _fields(row["op"]):
            scope[i] = row
    if not scope:
        raise _Issue(
            "PROTECTED_EDIT",
            "这一步没有可公开调整的参数。请选择建模、规则面、面积或分页步骤。",
            "steps",
            min(chosen) if chosen else start,
        )
    return scope


def _parse(text, scope):
    """Resolve literal assignments locally and constrain any model response."""
    named = set()
    expected = {}

    def locate(field):
        indices = [
            i for i, row in scope.items() if field in _fields(row["op"])
        ]
        if not indices:
            raise _Issue(
                "OUT_OF_SCOPE",
                f"范围内没有可修改的 {field}。请检查选区。",
                field,
                min(scope),
            )
        if len(indices) > 1:
            raise _Issue(
                "AMBIGUOUS_EDIT",
                f"多步含有 {field}，请只选其中一步或写明步号。",
                field,
                indices[0],
            )
        return indices[0], field

    def put(field, value):
        key = locate(field)
        if key in expected and expected[key] != value:
            raise _Issue(
                "AMBIGUOUS_EDIT",
                f"请为 {field} 指定一个最终值。",
                field,
                key[0],
            )
        expected[key] = value

    for m in re.finditer(
        r"(?<![\d.])(\d+)[x×*乘](\d+)(?:[x×*乘](\d+))?(?![\d.])", text
    ):
        pos = m.end()
        if re.match(r"[x×*乘]\d|(?:米|千米|公里|km|m|厘米|毫米)", text[pos:]):
            raise _Issue(
                "AMBIGUOUS_EDIT",
                "网格尺寸请提供两个或三个方向的格数，不要使用长度单位。",
            )
        for key, value in zip(("nx", "ny", "nz"), m.groups()):
            if value:
                put(key, int(value))
    for key, alias in _ALIASES.items():
        name = rf"(?:(?<![a-z_]){key}(?![a-z_])|{alias})"
        if re.search(name, text):
            named.add(key)
        for m in re.finditer(
            name
            + _ASSIGN
            + r"([+-]?\d+(?:\.\d+)?)(厘米|毫米|千米|公里|米|km|cm|mm|m|%|条|口井|层|个)?",
            text,
        ):
            i, _ = locate(key)
            value, unit = m.groups()
            spec = OPERATIONS[scope[i]["op"]].params[key]
            pos = m.end()
            if re.match(
                r"[\d.]|e[-+\d]|(?:或(?:者)?|到|至|[、~-])\d", text[pos:]
            ):
                raise _Issue(
                    "AMBIGUOUS_EDIT", f"请为 {key} 明确一个最终值。", key, i
                )
            if spec.kind is int and (
                "." in value or unit not in (None, "条", "口井", "层", "个")
            ):
                raise _Issue("INVALID_PARAMETER", f"{key} 需要整数。", key, i)
            number = spec.kind(value)
            if unit in ("km", "公里", "千米") and key in _METRES:
                number *= 1000
            elif (
                spec.kind is float
                and unit
                and not (
                    (unit in ("米", "m") and key != "max_porosity_pct")
                    or (unit == "%" and key == "max_porosity_pct")
                )
            ):
                raise _Issue(
                    "INVALID_PARAMETER",
                    f"请核实 {key} 的单位后重新填写。",
                    key,
                    i,
                )
            put(key, number)
            if key == "tie_radius" and "固定" in text:
                put("auto_tie", False)
    for m in re.finditer(
        r"d(\d)(?:-1)?(?:到|至|~|—|–|-)d(\d)(?:-1)?(?!\d)", text
    ):
        put("top", "d" + m[1] + "-1")
        put("base", "d" + m[2] + "-1")
    for m in re.finditer(
        r"(顶面|底面|top|base)" + _ASSIGN + r"d(\d)(?:-1)?(?!\d)", text
    ):
        put("top" if m[1] in ("顶面", "top") else "base", "d" + m[2] + "-1")
    for m in re.finditer(
        r"(?<![a-z_])(idw|well_mean|shrink_50)(?![a-z_])", text
    ):
        put("estimator", m[1])
    for key, yes, no in (
        ("in_3d", r"(?:三维|3d)(?:表)?面积", r"(?:投影|二维|平面)(?:表)?面积"),
        (
            "auto_tie",
            r"(?:启用|开启|打开)自动校正",
            r"(?:禁用|关闭|取消)自动校正",
        ),
        (
            "honor_intermediate",
            r"(?<!不)保留中间(?:层|顶面)",
            r"(?:忽略|不保留)中间(?:层|顶面)",
        ),
    ):
        for pattern, value in ((yes, True), (no, False)):
            if re.search(
                pattern + "|" + key + _ASSIGN + ("true" if value else "false"),
                text,
            ):
                put(key, value)
    return expected, named


def _intent(text, scope):
    # Respect per-clause step numbers. In particular, never silently swap
    # "step 6 neighbors, step 7 layers" into a superficially valid request.
    expected, named = {}, set()
    for part in re.split(r"[,。;]|(?<![至到~-])(?=第\d+(?:步|个?节点))", text):
        if not part:
            continue
        marker = _STEP.match(part)
        subset = scope
        if marker and marker[2] is None:
            i = int(marker[1])
            if i not in scope:
                raise _Issue(
                    "PROTECTED_EDIT",
                    "指定的步骤没有可调整的公开字段。",
                    "steps",
                    i,
                )
            subset = {i: scope[i]}
        values, fields = _parse(part, subset)
        for key, value in values.items():
            if expected.get(key, value) != value:
                raise _Issue(
                    "AMBIGUOUS_EDIT",
                    f"请为 {key[1]} 指定一个最终值。",
                    key[1],
                    key[0],
                )
        expected.update(values)
        named.update(fields)
    available = {key for row in scope.values() for key in _fields(row["op"])}
    if named - available:
        field = min(named - available)
        raise _Issue(
            "OUT_OF_SCOPE",
            f"范围内没有可修改的 {field}。请检查选区。",
            field,
            min(scope),
        )
    missing = named - {field for _, field in expected}
    if expected and missing:
        field = min(missing)
        raise _Issue(
            "AMBIGUOUS_EDIT",
            f"请补充 {field} 的明确目标值，或分次提出修改。",
            field,
            min(scope),
        )
    return expected, named


def _public_value(row, field):
    """Only validated scalars reach the model, even in broken forms."""
    spec = OPERATIONS[row["op"]].params[field]
    value = row["params"].get(field, spec.default)
    if value is EMPTY or spec.error(value):
        return None
    if spec.kind is str:
        if field == "estimator":
            return value if value in _METHODS else None
        return value if _LAYER.fullmatch(value) else None
    return value


def _context(scope):
    result = []
    for i, row in scope.items():
        fields = {}
        for key in _fields(row["op"]):
            rule = OPERATIONS[row["op"]].params[key]
            fields[key] = {
                "value": _public_value(row, key),
                "type": rule.kind.__name__,
                "min": rule.low,
                "max": rule.high,
                "help": rule.help,
            }
        result.append({"index": i, "op": row["op"], "fields": fields})
    return result


def _unique(pairs):
    result = dict(pairs)
    if len(result) != len(pairs):
        raise ValueError("Duplicate field")
    return result


async def _suggest(agent_id, scope, prompt):
    from .petrel_agent import planning_signals

    hints = await asyncio.to_thread(
        planning_signals, agent_id, [row["op"] for row in scope.values()]
    )
    system = (
        "你只修改草稿的选区参数。仅返回 JSON "
        '{"changes":[{"index":7,"field":"neighbors","value":6}]}。'
        "index 是下列原步号。只返回必要的差异，不得返回整稿、解释、私有字段或新步骤。"
        "严格遵守用户限定的字段、目标值、类型、上下限和字段间约束。"
        "用户要求重新生成时只建议现有可调参数。意图不明确时返回空 changes。"
        "不得索取数据、调用工具或执行。可调参数如下。\n"
    ) + json.dumps(_context(scope), ensure_ascii=False, allow_nan=False)
    if hints:
        system = (
            "本机复核提示只用于核验，不可改变选区和编辑目标。\n"
            + "\n".join(hints)
            + "\n"
            + system
        )
    try:
        model, model_name = router.active_model(agent_id)
    except Exception:  # noqa: BLE001 - provider details must stay private
        raise _Issue(
            "MODEL_UNAVAILABLE",
            "请检查当前专家的模型配置，或用自动识别明确填写目标值。",
            "model",
        ) from None
    try:
        raw = await asyncio.wait_for(
            router._call_model(model, prompt, system), timeout=100
        )
    except Exception:  # noqa: BLE001
        raise _Issue(
            "MODEL_REQUEST_FAILED",
            "模型请求未完成。请核实当前专家的连接后重试本次改参。",
            "model",
        ) from None
    try:
        answer = json.loads(
            re.sub(r"^\x60{3}(?:json)?\s*|\s*\x60{3}$", "", raw, flags=re.I),
            object_pairs_hook=_unique,
        )
        if (
            not isinstance(answer, dict)
            or set(answer) != {"changes"}
            or not isinstance(answer["changes"], list)
        ):
            raise ValueError()
    except (ValueError, TypeError, RecursionError):
        raise _Issue(
            "INVALID_PROPOSAL",
            "模型没有按要求返回字段差异，请明确参数与目标值后重试。",
            "model",
        ) from None
    return answer["changes"], model_name


def _verify(scope, proposals, expected, named):
    changes, seen, updated = [], set(), {}
    for item in proposals:
        if not isinstance(item, dict) or item.keys() != {
            "index",
            "field",
            "value",
        }:
            raise _Issue(
                "INVALID_PROPOSAL", "请只提交步号、字段和新值。", "model"
            )
        i, field, value = item["index"], item["field"], item["value"]
        if type(i) is not int or i not in scope:
            raise _Issue(
                "OUT_OF_SCOPE",
                "建议越过当前可改范围，请核对选区后重试。",
                "start",
                min(scope),
            )
        row = scope[i]
        op = row["op"]
        key = (i, field)
        if not isinstance(field, str) or field not in _fields(op):
            raise _Issue(
                "PROTECTED_EDIT",
                "建议包含受保护或不存在的字段，请只调整可公开参数。",
                "params",
                i,
            )
        if (
            key in seen
            or (expected and (key not in expected or expected[key] != value))
            or (not expected and named and field not in named)
        ):
            raise _Issue(
                "CONFLICTING_EDIT",
                f"{field} 重复或与指定目标不符，请核实。",
                field,
                i,
            )
        seen.add(key)
        spec = OPERATIONS[op].params[field]
        error = spec.error(value)
        if error:
            raise _Issue("INVALID_PARAMETER", f"{field} {error}。", field, i)
        before = _public_value(row, field)
        if before == value:
            continue
        updated.setdefault(i, {})[field] = value
        changes.append(
            {
                "index": i,
                "op": op,
                "field": field,
                "before": before,
                "after": value,
                "was_set": field in row["params"],
            }
        )
    for (i, field), value in expected.items():
        if (i, field) not in seen and _public_value(scope[i], field) != value:
            raise _Issue(
                "CONFLICTING_EDIT",
                f"建议遗漏了 {field} 的目标值，请核实。",
                field,
                i,
            )
    for i, values in updated.items():
        row = scope[i]
        # Check related constraints (e.g. min_wells <= neighbors) without
        # requiring unrelated unfinished rows, private inputs or object IDs.
        params = {
            k: v for k, v in row["params"].items() if k in _fields(row["op"])
        }
        errors = prepare(row["op"], {**params, **values})["errors"]
        if errors:
            field, reason = next(iter(errors.items()))
            raise _Issue("INVALID_PARAMETER", f"{field} {reason}", field, i)
    if not changes:
        raise _Issue(
            "NO_CHANGE",
            "没有可应用的差异。请核对当前值或进一步说明修改要求。",
            "prompt",
            min(scope),
        )
    return sorted(changes, key=lambda item: (item["index"], item["field"]))


async def propose(agent_id, body):
    """Validate one proposal, with no side effects and no automatic retries."""
    try:
        steps, start, end, prompt, text = _validate(body)
        scope = _scope(steps, start, end, text)
        expected, named = _intent(text, scope)
        use_ai = body.get("mode") == "ai" or not expected
        if expected:
            scope = {i: scope[i] for i in sorted({i for i, _ in expected})}
        elif named:
            scope = {
                i: row
                for i, row in scope.items()
                if named.intersection(_fields(row["op"]))
            }
        targets = list(scope)
        blocked = studio.check_permissions(
            [{"op": scope[i]["op"]} for i in targets], agent_id
        )
        if blocked:
            error = dict(blocked["error"])
            if "index" in error:
                error["index"] = targets[error["index"] - 1]
            return {"ok": False, "executed": False, "error": error}
        model_name = None
        if use_ai:
            proposals, model_name = await _suggest(agent_id, scope, prompt)
        else:
            proposals = [
                {"index": i, "field": field, "value": value}
                for (i, field), value in expected.items()
            ]
        changes = _verify(scope, proposals, expected, named)
        first = changes[0]["index"]
        return {
            "ok": True,
            "executed": False,
            "mode": "ai" if use_ai else "local",
            "start": start,
            "end": end,
            "changes": changes,
            "restart_at": first,
            "affected_until": len(steps),
            "reusable_through": first - 1,
            **({"model": model_name} if model_name else {}),
        }
    except _Issue as exc:
        return {**exc.error, "executed": False}
