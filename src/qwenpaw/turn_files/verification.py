# -*- coding: utf-8 -*-
"""Check explicit file deliverables against this turn's evidence only."""

from __future__ import annotations

import csv
import io
import json
import os
import re
import zipfile
from contextvars import ContextVar
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from . import scanner

# A request is a selector, never a grant to open a path. Only verified tool
# receipts or the host's active project snapshot can supply a file.
_FORMAT = r"csv|tsv|xlsx|docx|pptx|pdf|json|txt|md|png|jpe?g|svg|html"
_FILE = re.compile(
    rf"(?<![\w./\\:-])(?:[a-z]:)?[\w.\\/~-]{{1,200}}\.(?:{_FORMAT})"
    r"(?![a-z0-9_])",
    re.I,
)
_ACTION = re.compile(
    r"导出|另存为|保存为|生成|创建|新建|写入|制作|输出为|打包成|转换成|转换为|重试发送|重新发送|"
    r"\b(?:export|generate|create|save|write|produce|make|convert)\b",
    re.I,
)
_QUESTION = re.compile(
    r"如何|怎样|怎么|示例|不要|无需|不需要|不用|解释|演示|讲解|为什么|请问|"
    r"\b(?:how (?:do|to|can)|example|explain|do not|don't|without)\b",
    re.I,
)
_INLINE = re.compile(
    r"直接(?:贴|粘贴|展示|回复)|在(?:对话|聊天)中|格式的回复|无需文件|"
    r"不(?:用|要)(?:生成|创建|保存|执行|写入)|只(?:要|需)(?:代码|文本|示例)|"
    r"\b(?:inline|without (?:a )?file|do not (?:run|create)|code only)\b",
    re.I,
)
_FENCE = re.compile(
    r"\x60{3}(csv|tsv)[ \t]*\r?\n(.*?)\r?\n\x60{3}",
    re.S | re.I,
)
_FORMATS = {"excel": "xlsx", "word": "docx", "powerpoint": "pptx"}
_OFFICE = {
    "xlsx": "xl/workbook.xml",
    "docx": "word/document.xml",
    "pptx": "ppt/presentation.xml",
}
_WRITES = {"write_file", "edit_file", "append_file", "send_file_to_user"}
_DOWNLOAD = re.compile(
    r"供我下载|可(?:以|供)?下载|下载链接|发(?:送)?给我|作为附件|重试发送|重新发送|"
    r"\b(?:download(?:able)?|attach(?:ment)?|send (?:it )?to me)\b",
    re.I,
)
_COUNT = re.compile(
    r"(?<![\d十])(\d{1,6}|[一二两三四五六七八九十])\s*(?:行数据|条记录|条数据|(?:data )?rows\b)",
    re.I,
)
_NUMBERS = dict(zip("一二三四五六七八九十", range(1, 11)))
_NUMBERS["两"] = 2
_ERROR_REASONS = {
    "FILE_DATA_MISMATCH": "content",
    "FILE_CONTENT_ASSERTION_FAILED": "assertion",
    "FILE_CHANGED_DURING_DELIVERY": "changed",
    "FILE_NOT_REGULAR": "not_file",
    "FILE_IS_DIRECTORY": "directory",
    "FILE_PERMISSION_DENIED": "permission",
    "FILE_NOT_FOUND": "missing",
    "OFFICE_ARTIFACT_INVALID": "content",
}
active_delivery: ContextVar[DeliveryEvidence | None] = ContextVar(
    "active_delivery",
    default=None,
)


@dataclass(frozen=True)
class Target:
    """An explicitly requested output, optionally with literal tabular data."""

    name: str
    extension: str
    literal: str | None = None
    rows: int | None = None
    download: bool = False

    def matches(self, path: Path, roots: list[Path]) -> bool:
        if not self.name:
            return path.suffix.lower() == "." + self.extension
        expected = Path(self.name)
        if expected.is_absolute():
            return path == expected
        if expected.parent == Path("."):
            return Path(path.name) == expected
        return any(path == root / expected for root in roots)

    @property
    def label(self) -> str:
        return Path(self.name).name if self.name else self.extension.upper()


def targets_for(request: str) -> list[Target]:
    """Recognize direct export requests without harvesting input filenames."""
    if not request or len(request) > 128_000:
        return []
    instruction = _FENCE.sub(" ", request).split("\x60\x60\x60", 1)[0]
    action = _ACTION.search(instruction)
    if (
        not action
        or _QUESTION.search(instruction[: action.end()])
        or _INLINE.search(instruction)
    ):
        return []
    start = action.end()
    output = instruction[start:]
    if action[0] in {"导出", "生成", "创建", "写入", "制作"}:
        output = re.sub(r"^(?:为|到|至)", "", output)
    if action[0].lower() == "convert":
        output = re.split(r"\b(?:to|into)\b", output, flags=re.I)[-1]
    # Only output names in the action clause, not paths in data or examples.
    output = re.split(
        r"[\n。！？;；]|(?:从|根据|基于)|\b(?:from|using)\b",
        output,
        maxsplit=1,
        flags=re.I,
    )[0][:512]
    output = re.sub(
        rf"(\.(?:{_FORMAT}))(?:以及|和|与|及)",
        r"\1 ",
        output,
        flags=re.I,
    )
    names = list(dict.fromkeys(m[0] for m in _FILE.finditer(output)))
    if len(names) > 8:
        return []
    targets = [Target(n, n.rsplit(".", 1)[1].lower()) for n in names]
    if not targets:
        kind = re.search(
            rf"(?<![a-z0-9_.])({_FORMAT}|excel|word|powerpoint)(?![a-z0-9_])",
            output,
            re.I,
        )
        if kind:
            ext = kind[0].lower()
            if ext in (
                "json",
                "md",
                "txt",
                "html",
                "svg",
                "word",
            ) and not re.search(
                r"文件|文档|附件|下载|导出|\b(?:file|document|export|download)\b",
                instruction,
                re.I,
            ):
                return []
            targets = [Target("", _FORMATS.get(ext, ext))]
    if _DOWNLOAD.search(instruction):
        targets = [replace(t, download=True) for t in targets]
    return _table_requirements(request, instruction, targets)


def _table_requirements(
    request: str,
    instruction: str,
    targets: list[Target],
) -> list[Target]:
    """Only add data constraints that apply to this output."""
    if len(targets) == 1 and targets[0].extension in ("csv", "tsv"):
        # Compare cells only for verbatim exports. Transformations may
        # intentionally change rows, columns or ordering.
        tables = _FENCE.findall(request)
        if not re.search(
            r"合并|计算|分析|筛选|排序|清洗|去重|转换|汇总|修改|增加|翻译|"
            r"merge|filter|sort|convert|summari[sz]e|change|remove|add ",
            instruction,
            re.I,
        ):
            target = targets[0]
            if len(tables) == 1 and tables[0][0].lower() == target.extension:
                return [replace(target, literal=tables[0][1])]
            counts = _COUNT.findall(instruction)
            if len(counts) == 1:
                n = counts[0]
                return [
                    replace(
                        target,
                        rows=int(n) if n.isdecimal() else _NUMBERS[n],
                    ),
                ]
    return targets


def _table_matches(data: bytes, target: Target) -> bool:
    delimiter = "," if target.extension == "csv" else "\t"
    text = scanner.text_content(data)
    if not text:
        return False

    def rows(value: str):
        return csv.reader(
            io.StringIO(value, newline=""),
            delimiter=delimiter,
            strict=True,
        )

    actual = rows(text)
    if target.literal is not None:
        for row in rows(target.literal):
            if next(actual, None) != row:
                return False
        return next(actual, None) is None and bool(target.literal.strip())
    count = 0
    for row in actual:
        count += bool(any(cell.strip() for cell in row))
    if target.rows is None:
        return count > 0
    if not count or count not in (target.rows, target.rows + 1):
        return False
    # Only treat a first row as a header if there are actual records to
    # compare. Single-row exports are ambiguous without a literal table.
    header = count > 1 and csv.Sniffer().has_header(text[:8192])
    return count - int(header) == target.rows


def _valid_contents(state: scanner.FileState, target: Target) -> bool:
    """Structural checks only. Do not run, render or extract contents."""
    data = state.content
    if state.uncertain or not data:
        return False
    ext = target.extension
    if ext in ("csv", "tsv", "json") and len(data) > scanner.MAX_TEXT_BYTES:
        raise ValueError("Text verification budget exceeded")
    if ext in ("csv", "tsv"):
        return _table_matches(data, target)
    if ext in _OFFICE:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            return all(
                archive.getinfo(part).file_size > 0
                for part in ("[Content_Types].xml", _OFFICE[ext])
            )
    if ext == "json":
        json.loads(data)
    return _valid_signature(data, ext)


def _valid_signature(data: bytes, ext: str) -> bool:
    if ext == "pdf":
        return data.startswith(b"%PDF-") and b"%%EOF" in data[-1024:]
    if ext == "png":
        return data.startswith(b"\x89PNG\r\n\x1a\n") and b"IEND" in data[-16:]
    if ext in ("jpg", "jpeg"):
        return data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9")
    return bool(data.strip())


class DeliveryEvidence:
    """Keep paired results independently of context compaction."""

    def __init__(self, targets: list[Target], roots: list[Path]):
        self.targets = targets
        self.roots = roots
        self.pending: dict[str, str] = {}
        self.receipts: dict[Path, dict] = {}
        self.failed: dict[Path, str] = {}
        self.used_tools = False
        self.shell_succeeded = False
        self.blocked = False

    def can_attempt(self, tools: dict) -> bool:
        """A single chance to start work, only with applicable tools."""
        if self.used_tools or self.blocked:
            return False
        if any(t.download for t in self.targets):
            return "send_file_to_user" in tools
        return bool((_WRITES | {"execute_shell_command"}).intersection(tools))

    def observe(self, blocks: list[Any]) -> None:
        for block in blocks:
            kind = getattr(block, "type", "")
            if kind == "tool_call":
                self.used_tools = True
                self.pending[block.id] = block.name
            elif kind == "tool_result":
                if self.pending.pop(block.id, None) != block.name:
                    continue
                if block.state in ("denied", "interrupted"):
                    self.blocked = True
                if (
                    block.name == "execute_shell_command"
                    and block.state == "success"
                ):
                    self.shell_succeeded = True
                if block.name not in _WRITES:
                    continue
                receipt = (block.metadata or {}).get("qwenpaw_file_receipt")
                if (
                    isinstance(receipt, dict)
                    and receipt.get("operation") == block.name
                    and isinstance(receipt.get("path"), str)
                    and Path(receipt["path"]).is_absolute()
                ):
                    path = Path(os.path.abspath(receipt["path"]))
                    if any(t.matches(path, self.roots) for t in self.targets):
                        if block.state == "success":
                            self.receipts[path] = receipt
                            self.failed.pop(path, None)
                        else:
                            self.receipts.pop(path, None)
                            reason = (
                                "send"
                                if block.name == "send_file_to_user"
                                else "write"
                            )
                            self.failed[path] = _ERROR_REASONS.get(
                                block.metadata.get("error_code"),
                                reason,
                            )

    def check_before_send(self, path: Path) -> bool:
        """Reject a known table mismatch before the tool stages an attachment.

        The send tool has already authorized this file and holds its lock.
        Unrelated attachments have no automatic content requirements.
        """
        for target in self.targets:
            if target.literal is None and target.rows is None:
                continue
            if not target.matches(path, self.roots):
                continue
            try:
                with path.open("rb") as stream:
                    data = stream.read(scanner.MAX_TEXT_BYTES + 1)
                return len(data) <= scanner.MAX_TEXT_BYTES and _table_matches(
                    data,
                    target,
                )
            except (ValueError, csv.Error):
                return False
        return True

    def _authorized(self, path: Path) -> bool:
        return any(
            path.is_relative_to(root)
            and not scanner.excluded(
                path.relative_to(root).parts,
                workspace=True,
            )
            for root in self.roots
        )

    def _check(self, target: Target, budget: scanner.Snapshot) -> str | None:
        matches = [p for p in self.receipts if target.matches(p, self.roots)]
        if not matches:
            for path, reason in self.failed.items():
                if target.matches(path, self.roots):
                    return reason
        if (
            not matches
            and self.shell_succeeded
            and target.name
            and not target.download
        ):
            from .lifecycle import current_file_change

            state = current_file_change(target.name, budget)
            if state is not None:
                return None if _valid_contents(state, target) else "content"
        if len(matches) != 1 or not self._authorized(matches[0]):
            return "unconfirmed"
        return self._check_receipt(target, matches[0], budget)

    def _check_receipt(
        self,
        target: Target,
        path: Path,
        budget: scanner.Snapshot,
    ) -> str | None:
        receipt = self.receipts[path]
        fingerprint = (
            f"metadata:{receipt.get('size')}:{receipt.get('mtime_ns')}"
        )
        if receipt["operation"] == "send_file_to_user":
            from .lifecycle import current_delivery

            state = current_delivery(path, fingerprint)
            if state is not None:
                return None if _valid_contents(state, target) else "content"
        elif target.download:
            return "attachment"
        state = scanner.read_file(path, budget, target.label)
        if state.uncertain or state.metadata_fingerprint != fingerprint:
            return "unconfirmed"
        return None if _valid_contents(state, target) else "content"

    def issues(self, *, attachment: bool = False) -> list[tuple[str, str]]:
        budget = scanner.Snapshot()
        issues = []
        for target in self.targets:
            if attachment:
                target = replace(target, download=True)
            try:
                issue = self._check(target, budget)
            except (
                OSError,
                ValueError,
                KeyError,
                RuntimeError,
                csv.Error,
                zipfile.BadZipFile,
            ):
                issue = "unconfirmed"
            if issue:
                issues.append((target.label, issue))
        return issues
