# -*- coding: utf-8 -*-
"""Conservative checks on model statements. No inferential truth guarantee."""

from __future__ import annotations

import re
from unicodedata import normalize

_CURRENCIES = {
    alias.casefold(): code
    for code, names in {
        "CNY": ("人民币", "元人民币", "人民币元", "元", "圆", "RMB", "yuan", "renminbi"),
        "USD": ("美元", "美金", "US$", "US dollar", "US dollars"),
        "EUR": ("欧元", "€", "euro", "euros"),
        "GBP": ("英镑", "£", "pound sterling", "pounds sterling"),
        "JPY": ("日元", "日圆", "yen"),
        "HKD": ("港币", "港元", "HK$"),
        "CAD": ("加元", "加币", "CA$"),
        "AUD": ("澳元", "澳币", "AU$"),
        # A bare symbol alone does not prove a particular national currency.
        "$": ("dollar", "dollars"),
        "¥": (),
    }.items()
    for alias in (code, *names)
}
_CURRENCY = (
    "(?i:"
    + "|".join(
        re.escape(key) for key in sorted(_CURRENCIES, key=len, reverse=True)
    )
    + ")"
)
# Keep written amounts literal. A Chinese number without an explicit
# currency or percentage marker may instead be part of an ordinary word.
_ZH_AMOUNT = r"负?[零〇一二两三四五六七八九十百千万亿壹贰叁肆伍陆柒捌玖拾佰仟萬億点]{1,32}"
_QUANTITY = re.compile(
    rf"(?:(?P<sign>(?<!\d)[+-])?(?P<pre>百分之|千分之|{_CURRENCY}) *)?"
    r"(?P<number>(?:(?<!\d)[+-] *)?"
    r"(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?"
    rf"|{_ZH_AMOUNT}(?(pre)|(?= *(?:{_CURRENCY}|[%‰]|个百分点|基点)))) *"
    r"(?P<scale>[十百千万]亿|[十百千]万|亿|万|百|千(?!瓦|克|米|伏)"
    r"|(?i:trillion|billion|million|thousand|hundred|bn|mn|[kmb])"
    r"(?![a-zA-Z]))? *"
    rf"(?P<post>{_CURRENCY}(?![A-Za-z]))? *"
    r"(?P<unit>[%‰]|个百分点|基点|分钟|秒|小时|摄氏度|千瓦时|千瓦|千克|千米|千伏|米|天"
    r"|(?:(?i:percentage points?|per ?cent|basis points?)"
    r"|GPa|MPa|kPa|Pa|bar|mD|°C|°F|mg/L|MW|kW|W|kWh|ms|kg|km"
    r"|[μmkn]?V|[μmkn]?A|mL|[μmkn]?m|NTU|volts?|degrees? Celsius|days?)"
    r"(?![A-Za-z]))?",
)
_SCALES = {
    "百": "hundred",
    "千": "thousand",
    "百万": "million",
    "十亿": "billion",
    "万亿": "trillion",
    "bn": "billion",
    "mn": "million",
}
_MONEY_ABBREVIATIONS = {"k": "thousand", "m": "million", "b": "billion"}
_NAMES = {
    "摄氏度": "°C",
    "degree Celsius": "°C",
    "degrees Celsius": "°C",
    "volt": "V",
    "volts": "V",
    "days": "day",
    "天": "day",
    "percent": "%",
    "per cent": "%",
    "percentage point": "个百分点",
    "percentage points": "个百分点",
    "basis point": "基点",
    "basis points": "基点",
    "百分之": "%",
    "千分之": "‰",
}
_FINISHED = re.compile(
    r"(?:已(?:经)?|顺利|全部|均已|成功)(?:全部|顺利|成功)?(?:完成|结束|解决|做完|交付)"
    r"|完成了|已(?:经)?成功|圆满结束|大功告成"
    r"|\b(?:completed|finished|done|succeeded|resolved|is complete)\b",
    re.I,
)
_ALL = re.compile(
    r"所有|全部|一切|整体|全都|均已|\b(?:all|every|entire|everything)\b",
    re.I,
)
_ACTION = re.compile(
    r"(?:我|Uno)\s*(?:已(?:经)?|会|将)(?:为你|帮你|自动)?\s*"
    r"(?:执行|批准|发送|删除|安排|启动|提交)"
    r"|\b(?:I|Uno) (?:have |has |will )"
    r"(?:run|execute|approv|send|sent|delet|schedul)",
    re.I,
)
_NEGATIVE = re.compile(
    r"(?:尚未|尚无|还没|没[有能]|并未|未(?!来)|没完成|不(?:可|能|予|允许|会|得|曾|通过|同意|批准))"
    r"|\b(?:not|never|isn['’]t|aren['’]t|wasn['’]t|hasn['’]t|"
    r"incomplete|denied|forbidden|prohibited|blocked|cannot|no)\b",
    re.I,
)
_STATES = (
    (_FINISHED, "completed"),
    (re.compile(r"审批通过|批准了|已批准|\bapproved\b", re.I), "approved"),
    (re.compile(r"正在(?:工作|运行|执行)|运行中|\brunning\b", re.I), "running"),
    (re.compile(r"已失败|执行失败|\bfailed\b", re.I), "failed"),
    (re.compile(r"超时|\b(?:timed out|timeout)\b", re.I), "timed_out"),
    (re.compile(r"(?:未|没|不|已|已经)通过|\b(?:passed|rejected)\b", re.I), "decided"),
)
_TERM = re.compile(r"(?=([\u3400-\u9fff]{2}))|([a-z]{4,})", re.I)


def _quantities(text: str, *, within: str = "") -> set[tuple]:
    """Bind the sign, scale and units to each value without conversion."""
    normal = normalize("NFKC", text).replace("−", "-")
    start, end = 0, len(normal)
    if within:
        fragment = normalize("NFKC", within).replace("−", "-")
        start = normal.find(fragment)
        if start < 0:
            return set()
        end = start + len(fragment)
    values = set()
    for match in _QUANTITY.finditer(normal):
        if (
            match.start() < start
            or match.start() + len(match[0].rstrip()) > end
        ):
            continue
        sign, pre, raw, magnitude, post, label = match.groups("")
        currencies = frozenset(
            _CURRENCIES[key]
            for key in (pre.casefold(), post.casefold())
            if key in _CURRENCIES
        )
        scale = magnitude.lower()
        if scale in _MONEY_ABBREVIATIONS:
            scale = _MONEY_ABBREVIATIONS[scale] if currencies else magnitude
        else:
            scale = _SCALES.get(scale, scale)
        number = sign + raw.replace(",", "").replace(" ", "").lower()
        if number.lstrip("+-").startswith("."):
            number = number.replace(".", "0.", 1)
        unit = _NAMES.get(label, _NAMES.get(label.lower(), label))
        if pre in {"百分之", "千分之"}:
            unit = _NAMES[pre] + unit
        values.add((number, currencies, scale, unit))
    return values


def _supported_values(text: str, quote: str, item: dict) -> bool:
    values = _quantities(text)
    if not values:
        return True
    if not values <= _quantities(quote):
        return False
    # A literal quote can still end halfway through "180 万元", or omit
    # the leading currency or minus sign. Count only complete amounts
    # within the quote, not matching numbers elsewhere in the source.
    for name in ("excerpt", "title"):
        field = " ".join(item.get(name, "").split())
        if quote in field and (
            quote == field or values <= _quantities(field, within=quote)
        ):
            return True
    return False


def _related(text: str, quote: str) -> bool:
    """Catch unrelated template text even if its attached quote is genuine."""
    terms = {zh or en for zh, en in _TERM.findall(text.casefold())}
    value = quote.casefold()
    return not terms or any(term in value for term in terms)


def _matches_state(text: str, quote: str, item: dict) -> bool:
    """A reply receipt does not establish that the underlying job is done."""
    if item.get("kind") == "approval" or item.get("role") == "user":
        return False
    excerpt = " ".join(item.get("excerpt", "").split())
    # Evaluate the complete excerpt so a quote cut after "not" cannot
    # support an affirmative. Prefer a local excerpt for ambiguous mixtures.
    if bool(_NEGATIVE.search(text)) != bool(
        _NEGATIVE.search(excerpt or quote),
    ):
        return False
    if _FINISHED.search(text) and _ALL.search(text) and not _ALL.search(quote):
        return False
    for pattern, state in _STATES:
        if not pattern.search(text):
            continue
        if item.get("kind") == "task":
            if item.get("state") != state:
                return False
        elif quote not in excerpt or not pattern.search(quote):
            return False
    return True


def supported(text: str, quote: str, item: dict) -> bool:
    """Reject unsupported values even if they appear in an expert's name."""
    return (
        not _ACTION.search(text)
        and _related(text, quote)
        and _matches_state(text, quote, item)
        and _supported_values(text, quote, item)
    )
