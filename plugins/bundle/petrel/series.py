"""Local, bounded statistics over legacy Ocean cases.series read receipts."""

import math
import re
from datetime import datetime
from fractions import Fraction
from time import monotonic

from . import client
from .operations import prepare

_OP = "cases.series"
_PAGE = 200
_MAX = 60_000
_SECONDS = 300
_IDENTITY = ("case_id", "metric", "category")
_ISO = re.compile(
    r"(\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d)?)"
    r"(?:\.(\d{1,7}))?(Z|[+-]\d\d:\d\d)?",
    re.ASCII,
)


class _Invalid(ValueError):
    def __init__(self, message, code="SERIES_INVALID"):
        super().__init__(message)
        self.code = code


def _instant(value):
    """Keep .NET's seventh fractional digit when comparing adjacent dates."""
    match = _ISO.fullmatch(value) if isinstance(value, str) else None
    if not match:
        raise _Invalid("样本缺少有效的 ISO 日期或时间。")
    base, fraction, zone = match.groups()
    if len(base) == 10 and (fraction or zone):
        raise _Invalid("日期未指定时间，不能附加秒的小数或时区。")
    try:
        stamp = datetime.fromisoformat(base)
    except ValueError:
        raise _Invalid("样本日期或时间超出有效范围。") from None
    seconds = (
        stamp.toordinal() * 86400
        + stamp.hour * 3600
        + stamp.minute * 60
        + stamp.second
    )
    if zone and zone != "Z":
        hours, minutes = int(zone[1:3]), int(zone[4:])
        if hours > 23 or minutes > 59:
            raise _Invalid("样本的时区偏移量无效。")
        seconds -= (1 if zone[0] == "+" else -1) * (
            hours * 3600 + minutes * 60
        )
    ticks = seconds * 10_000_000 + int((fraction or "").ljust(7, "0"))
    return ticks, bool(zone)


def _finite(value):
    try:
        return type(value) in (float, int) and math.isfinite(value)
    except OverflowError:
        return False


class _Stats:
    def __init__(self, metric=None):
        self.previous = None
        # Preserve state codes without inferring a simulator-specific meaning.
        self.state_counts = None
        if metric in {"WELL_STATE", "Well status", "WSTAT"}:
            self.state_counts = {str(code): 0 for code in range(1, 7)}
            self.state_counts["other"] = 0
        self.aware = None
        self.first_date = self.last_date = None
        self.first = self.last = self.low = self.high = None
        self.valid = self.zeros = self.duplicates = 0
        # Binary floats have power-of-two denominators. One exact running
        # sum avoids both cancellation and overflow before division.
        self.sum = Fraction(0)

    def add(self, sample):
        if not isinstance(sample, dict) or "raw" not in sample:
            raise _Invalid("曲线样本缺少原始值字段。")
        date = sample.get("date")
        ticks, aware = _instant(date)
        raw = sample["raw"]
        if raw is not None and not _finite(raw):
            raise _Invalid("原始值必须是有限数值或明确的 null。")
        if self.previous is None:
            self.first_date, self.first = date, raw
            self.aware = aware
        else:
            if self.aware != aware:
                raise _Invalid("样本混用了带时区和不带时区的时间。")
            if ticks < self.previous:
                raise _Invalid("曲线日期发生倒序，请核对原始结果。")
            self.duplicates += int(ticks == self.previous)
        self.previous = ticks
        self.last_date, self.last = date, raw
        if raw is not None:
            self.zeros += int(raw == 0)
            self.valid += 1
            if self.state_counts is not None:
                bucket = str(int(raw)) if raw in range(1, 7) else "other"
                self.state_counts[bucket] += 1
                return
            self.sum += raw if type(raw) is int else Fraction(raw)
            self.low = raw if self.low is None else min(self.low, raw)
            self.high = raw if self.high is None else max(self.high, raw)

    def result(self, total):
        delta = None
        if (
            self.state_counts is None
            and self.first is not None
            and self.last is not None
        ):
            delta = self.last - self.first
            if not _finite(delta):
                raise _Invalid("首末差值超出有限数值范围，请分段核对。")
        data = {
            "total": total,
            "valid": self.valid,
            "missing": total - self.valid,
            "zeros": self.zeros,
            "duplicate_dates": self.duplicates,
            "first_date": self.first_date,
            "last_date": self.last_date,
            "first": self.first,
            "last": self.last,
            "min": self.low,
            "max": self.high,
            "mean": (
                float(self.sum / self.valid)
                if self.valid and self.state_counts is None
                else None
            ),
            "delta": delta,
        }
        if self.state_counts is not None:
            data["state_counts"] = self.state_counts
        return data


def _page(result, target, offset, first):
    if not isinstance(result, dict):
        raise _Invalid("未收到曲线对象。")
    if any(result.get(k) != v for k, v in target.items()):
        raise _Invalid("模拟方案、指标或分类与请求不一致。", "SERIES_CHANGED")
    total = result.get("total")
    if type(total) is not int or total < 0:
        raise _Invalid("曲线样本总数无效。")
    if total > _MAX:
        raise _Invalid(
            "曲线超过 60000 点。请关闭 full_stats，改用分页读取。",
            "SERIES_LIMIT",
        )
    if (
        type(result.get("offset")) is not int
        or result["offset"] != offset
        or type(result.get("has_more")) is not bool
        or result.get("unit_verified") is not False
    ):
        raise _Invalid("分页起点、后续页标记或单位核实标记异常。")
    provider = result.get("provider")
    if provider not in (None, "project_results"):
        raise _Invalid("未知的曲线来源。")
    for key in ("name", "template"):
        value = result.get(key)
        if (
            key == "template"
            and provider == "project_results"
            and key in result
            and value is None
        ):
            # Modern SummaryVectorId has no legacy property template.
            continue
        if (
            not isinstance(value, str)
            or not value.strip()
            or len(value) > 1024
        ):
            raise _Invalid("曲线名称或模板无效。")
    identity = (total, result["name"], result["template"], provider)
    if first is not None and identity != first:
        raise _Invalid(
            "曲线总数、名称或模板在翻页时发生变化。", "SERIES_CHANGED"
        )
    items = result.get("items")
    if (
        not isinstance(items, list)
        or len(items) != min(_PAGE, total - offset)
        or result["has_more"] != (offset + len(items) < total)
    ):
        raise _Invalid("曲线分页缺项、超出预期或末页标记错误。")
    return identity, items


def summarize(args, project):
    """Read one PID context. Never retry or switch RPCs."""
    if "project" in args:
        return client.failure(
            "INVALID_ARGUMENT", "请仅通过独立参数绑定工程令牌。", "project"
        )
    form = prepare(_OP, {**args, "project": project, "full_stats": True})
    if not form["valid"]:
        return client.failure(
            "INVALID_ARGUMENT",
            "请核对曲线标识、工程令牌和全量统计的分页设置。",
            _OP,
            missing=form["missing"],
            errors=form["errors"],
        )
    target = {key: args[key] for key in _IDENTITY}
    deadline = monotonic() + _SECONDS
    stats = _Stats(metric=target["metric"])
    requests = set()
    first = None
    for offset in range(0, _MAX, _PAGE):
        if monotonic() >= deadline:
            return client.failure(
                "SERIES_TIMEOUT",
                "全曲线读取时间过长，未返回部分统计。请核实宿主状态后再单独读取。",
                _OP,
                offset=offset,
            )
        reply = client._request_once(
            _OP, {**target, "limit": _PAGE, "offset": offset}, project
        )
        if not reply["ok"]:
            return reply
        # The protocol supplies a different request ID per page and a
        # session-scoped project token. No extra project.info RPC is needed.
        if not reply["project"].strip() or len(reply["project"]) > 1024:
            return client.failure(
                "PROJECT_REQUIRED",
                "未取得有效的工程令牌，请重新核对目标工程。",
                "project",
            )
        if offset == 0:
            project = reply["project"]
            first_id = reply["id"]
        try:
            if reply["id"] in requests:
                raise _Invalid("重复的请求标识，请重新检查桥接。")
            requests.add(reply["id"])
            first, items = _page(reply["result"], target, offset, first)
            total, name, template, provider = first
            for sample in items:
                stats.add(sample)
            if offset + len(items) == total:
                return {
                    "ok": True,
                    "v": 1,
                    "id": first_id,
                    "project": project,
                    "result": {
                        **target,
                        "name": name,
                        "template": template,
                        **({"provider": provider} if provider else {}),
                        "unit_verified": False,
                        "full_stats": True,
                        "pages": len(requests),
                        "page_size": _PAGE,
                        **stats.result(total),
                    },
                }
        except _Invalid as exc:
            return client.failure(
                exc.code,
                f"第 {offset // _PAGE + 1} 页核对失败。{exc}未返回部分统计。",
                _OP,
                offset=offset,
                request_id=reply["id"],
            )
    return client.failure("SERIES_LIMIT", "曲线读取超过允许范围。", _OP)
