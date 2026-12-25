# -*- coding: utf-8 -*-
"""Conservative numeric lookups. A shared metric alone is not an answer."""

from __future__ import annotations

import re
from dataclasses import dataclass

from .models import topic_match

# Allow a subject immediately followed by a metric, e.g. 青山孔隙度.
# Unknown compound names must match in full. Never guess from the last
# two characters of a measure or from an unrelated value in the same chat.
_METRIC = re.compile(
    r"(?:孔隙度|孔隙率|渗透率|饱和度|含水率|注入量|储量|产量|"
    r"地层压力|井底压力|压力|温度|密度|流量|浓度|厚度|深度|"
    r"预算|成本|单价|总价|工期|数量|金额|时长|耗时|延迟|准确率)$",
)
# Reject other project names between the subject and observation. Retain
# short sample identifiers and common measurement context in the citation.
_NEUTRAL = re.compile(
    r"项目|工程|井区|区块|样品|试样|岩心|数据|结果|提交|记录|"
    r"本次|最新|复测|测得|实测|平均|测试|检测|报告|"
    r"[ \t，,：:·/的已第组号#井段为0-9一二三四五六七八九十]",
)
_NUMBER = re.compile(
    r"[ \t]*+(?:为|是|等于|约为|达到|[:：=])?[ \t]*+(?:约|大约|[~≈])?"
    r"[ \t]*+[+\-−]?(?:\d+(?:\.\d+)?|\.\d+)",
)
_END = re.compile(r"[。\n\r！!；;？?]|[,，](?!\d{3}\b)")


@dataclass(frozen=True)
class ValueTarget:
    subject: str
    label: str

    @classmethod
    def parse(cls, question: str) -> ValueTarget:
        # The query is NFKC-normalized and the date, expert, and question
        # suffix were already handled by the planner.
        owner, _, label = question.rpartition("的")
        if owner.strip() and label.strip():
            return cls(owner.strip(), label.strip())
        if "项目" in question:
            owner, _, label = question.rpartition("项目")
            if label.strip():
                return cls(owner + "项目", label.strip())
        if match := _METRIC.search(question):
            return cls(question[: match.start()].strip(), match[0])
        return cls("", question)

    def _start(self, text: str, index: int) -> int:
        if not self.subject:
            return max(0, index - 42)
        offset = text.rfind(self.subject, max(0, index - 90), index)
        if offset < 0:
            return -1
        gap = text[offset + len(self.subject) : index]
        if len(gap) > 48 or _NEUTRAL.sub("", gap):
            return -1
        # For example, A2 must not match A20, A2.1 or XA2.
        if not topic_match(text[max(0, offset - 1) : index], self.subject):
            return -1
        return offset

    def span(self, text: str) -> tuple[int, int] | None:
        """Require an explicit value directly attached to the named metric."""
        offset = 0
        while self.label and (at := text.find(self.label, offset)) >= 0:
            offset = at + len(self.label)
            reading = _NUMBER.match(text, offset)
            if reading is None:
                continue
            start = self._start(text, at)
            if start < 0 or reading.end() - start > 200:
                continue
            end = min(len(text), start + 238)
            if stop := _END.search(text, reading.end(), end):
                if stop[0] in "？?":
                    continue
                end = stop.start()
            return start, end
        return None
