"""Encrypted WebDAV store. Each installation publishes only its own head.

Immutable objects are uploaded before the small device index. Vector clocks
distinguish concurrent edits from sequential edits without trusting wall clocks,
directory mtimes, or server support for conditional PUT.
"""

from __future__ import annotations

import json
import os
import re
import uuid
from dataclasses import dataclass

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt
from qwenpaw.utils.io_utils import run_sync_io

from .dav import DavClient, DavError
from .workspace import MAX_SIZE, digest

MAX_HEAD = 4 * 1024 * 1024
DEVICE = re.compile("[0-9a-f]{32}")
HEAD = re.compile(r"([0-9a-f]{32})\.qp1")
MAX_DEVICES = 32
MAX_ROWS = 10000
Key = tuple[str, str]


def encode(data) -> bytes:
    return json.dumps(data, sort_keys=True, separators=(",", ":")).encode()


def _derive(passphrase: str, salt: bytes) -> AESGCM:
    key = Scrypt(salt=b"QwenPaw/WebDAV/1" + salt, length=32, n=32768, r=8, p=1)
    return AESGCM(key.derive(passphrase.encode()))


def seal(cipher: AESGCM, name: str, plain: bytes) -> bytes:
    nonce = os.urandom(12)
    return nonce + cipher.encrypt(nonce, plain, name.encode())


def unseal(cipher: AESGCM, name: str, data: bytes) -> bytes:
    try:
        return cipher.decrypt(data[:12], data[12:], name.encode())
    except (ValueError, InvalidTag):
        raise DavError(
            "unlock",
            "无法验证云端数据，请检查加密口令和目录是否与其他设备一致。",
        ) from None


def _invalid() -> DavError:
    return DavError("invalid_head", "云端同步清单不完整或版本不兼容，已停止同步。")


def _older() -> DavError:
    return DavError(
        "older_head",
        "云端设备清单已回退、缺项或版本不一致。请恢复最新清单后重试，已停止同步。",
    )


@dataclass(frozen=True)
class Version:
    device: str
    sha: str
    blob: str
    clock: dict[str, int]

    def newer(self, other: Version) -> bool:
        return self.clock != other.clock and all(
            self.clock.get(k, 0) >= v for k, v in other.clock.items()
        )


def decode(data: bytes, device: str) -> dict[Key, Version]:
    records = {}
    try:
        rows = json.loads(data)
        if not isinstance(rows, list) or len(rows) > MAX_ROWS:
            raise _invalid()
        for agent, path, sha, blob, clock in rows:
            if not (
                isinstance(agent, str)
                and 0 < len(agent) <= 256
                and isinstance(path, str)
                and 0 < len(path) <= 512
                and re.fullmatch("[0-9a-f]{64}", sha)
                and DEVICE.fullmatch(blob)
                and isinstance(clock, dict)
                and device in clock
                and len(clock) <= MAX_DEVICES
                and all(
                    DEVICE.fullmatch(k) and type(v) is int and 0 < v < 2**62
                    for k, v in clock.items()
                )
                and (agent, path) not in records
            ):
                raise _invalid()
            records[agent, path] = Version(device, sha, blob, clock)
    except (ValueError, TypeError, RecursionError):
        raise _invalid() from None
    return records


def _checkpoint(records: dict[Key, Version], previous: dict) -> dict:
    """A device can advance a row, never forget or rewrite its history."""
    result = {}
    for key, row in records.items():
        token = digest(encode(key))
        if token in previous:
            sha, clock = previous[token]
            if any(row.clock.get(k, 0) < n for k, n in clock.items()):
                raise _older()
            if row.clock[row.device] == clock[row.device] and (
                row.sha != sha or row.clock != clock
            ):
                raise _older()
        result[token] = [row.sha, row.clock]
    if not previous.keys() <= result.keys():
        raise _older()
    return result


def _index(rows: dict[str, dict[Key, Version]]) -> dict[Key, list[Version]]:
    """A new reader can also see a missing head through its descendants."""
    result: dict[Key, list[Version]] = {}
    for records in rows.values():
        for key, row in records.items():
            for device, count in row.clock.items():
                if device == row.device:
                    continue
                parent = rows.get(device, {}).get(key)
                if parent is None or parent.clock[device] < count:
                    raise _older()
                if parent.clock[device] == count and not row.newer(parent):
                    raise _older()
            result.setdefault(key, []).append(row)
    return result


class Vault:
    def __init__(
        self,
        heads: DavClient,
        objects: DavClient,
        device: str,
        *,
        checkpoints: dict | None = None,
        staged_objects: dict | None = None,
    ):
        self.heads = heads
        self.objects = objects
        self.device = device
        self.name = device + ".qp1"
        self.keys: dict[str, AESGCM] = {}
        self.original: bytes | None = None
        self.mine: dict[Key, Version] = {}
        self.versions: dict[Key, list[Version]] = {}
        self.salt = os.urandom(16)
        self._staged: set[Key] = set()
        self.checkpoints = checkpoints if checkpoints is not None else {}
        self.staged_objects = staged_objects if staged_objects is not None else {}
        if self.staged_objects:
            try:
                files = self.staged_objects["files"]
                if (
                    not DEVICE.fullmatch(self.staged_objects["salt"])
                    or len(files) > MAX_ROWS
                    or not all(
                        DEVICE.fullmatch(blob) and re.fullmatch("[0-9a-f]{64}", sha)
                        for sha, blob in files.values()
                    )
                ):
                    raise ValueError
            except (AttributeError, KeyError, TypeError, ValueError):
                raise DavError(
                    "state", "本机待上传记录损坏，请检查同步状态。"
                ) from None

    @property
    def staged(self) -> int:
        return len(self._staged)

    async def load(self, passphrase: str, seen: list[str]) -> None:
        # DAV does not provide snapshot reads. Another device may publish
        # between our directory listing and the individual GETs.
        keys = {}
        for attempt in range(2):
            try:
                await self._load(passphrase, seen, keys)
                return
            except DavError as exc:
                if attempt or exc.code != "older_head":
                    raise

    async def _load(self, passphrase: str, seen: list[str], keys: dict) -> None:
        names = [name for name in await self.heads.list_files() if HEAD.fullmatch(name)]
        if len(names) > MAX_DEVICES or set(seen) - set(names):
            raise DavError(
                "missing_head",
                "设备清单缺失或超过 32 台，请检查云端目录后重试。",
            )
        device_keys = {}
        rows = {}
        checkpoints = {}
        original = None
        salt = self.salt
        for name in names:
            device = name[:-4]
            raw = await self.heads.get(name, MAX_HEAD)
            if not raw or len(raw) < 44:
                raise _invalid()
            header = raw[:16]
            if not rows:
                salt = header
            if header not in keys:
                keys[header] = await run_sync_io(_derive, passphrase, header)
            device_keys[device] = keys[header]
            records = await run_sync_io(
                decode,
                unseal(keys[header], name, raw[16:]),
                device,
            )
            checkpoints[device] = await run_sync_io(
                _checkpoint,
                records,
                self.checkpoints.get(device, {}),
            )
            rows[device] = records
            if device == self.device:
                original, salt = raw, header
        if not self.checkpoints.keys() <= checkpoints.keys():
            raise _older()
        versions = await run_sync_io(_index, rows)
        if self.device not in device_keys:
            # Preserve the salt even when the very first head PUT failed.
            journal = self.staged_objects
            if journal.get("device") == self.device:
                salt = bytes.fromhex(journal["salt"])
            if salt not in keys:
                keys[salt] = await run_sync_io(_derive, passphrase, salt)
            device_keys[self.device] = keys[salt]

        # No externally visible partial state if a later head fails validation.
        self.original, self.salt = original, salt
        self.keys, self.versions = device_keys, versions
        self.mine = rows.get(self.device, {})
        self.seen = names
        self.checkpoints.update(checkpoints)
        self._forget_published()
        self._staged.clear()

    def latest(self, key: Key) -> list[Version]:
        versions = self.versions.get(key, [])
        if len(versions) < 2:
            return versions
        # _index has verified that a reference to the current counter
        # strictly dominates that row. No all-pairs comparison is needed.
        superseded = {
            (device, count)
            for row in versions
            for device, count in row.clock.items()
            if device != row.device
        }
        return [
            item
            for item in versions
            if (item.device, item.clock[item.device]) not in superseded
        ]

    async def download(self, version: Version) -> bytes:
        name = version.blob + ".bin"
        data = await self.objects.get(name, MAX_SIZE + 28)
        if data is None:
            raise DavError("missing_blob", "云端缺少文件，请恢复云端数据后重试。")
        plain = unseal(self.keys[version.device], name, data)
        if digest(plain) != version.sha:
            raise DavError("checksum", "云端内容与清单不符，已保留本机文件。")
        return plain

    async def stage(self, key: Key, data: bytes, versions: list[Version]):
        if self.name not in self.seen and len(self.seen) >= MAX_DEVICES:
            raise DavError("head_limit", "已达 32 台设备上限，请使用新的同步目录。")
        if key not in self.mine and len(self.mine) >= MAX_ROWS:
            raise DavError("head_limit", "清单已达 10000 项，请使用新的同步目录。")
        clock: dict[str, int] = {}
        for item in versions:
            for device, value in item.clock.items():
                clock[device] = max(clock.get(device, 0), value)
        clock[self.device] = clock.get(self.device, 0) + 1
        sha = digest(data)
        blob = await self._store(key, data, sha)
        self.mine[key] = Version(self.device, sha, blob, clock)
        self._staged.add(key)

    async def _store(self, key: Key, data: bytes, sha: str) -> str:
        journal = self.staged_objects
        if (
            journal.get("device") != self.device
            or journal.get("salt") != self.salt.hex()
        ):
            journal.clear()
            journal.update(device=self.device, salt=self.salt.hex(), files={})
        files = journal["files"]
        token = digest(encode(key))
        if token in files:
            # A local journal is only a hint. Verify under the CURRENT key
            # and digest before ever referencing a previously uploaded blob.
            old_sha, blob = files[token]
            if old_sha == sha and DEVICE.fullmatch(blob):
                try:
                    await self.download(Version(self.device, sha, blob, {}))
                    return blob
                except DavError as exc:
                    if exc.code not in {"missing_blob", "unlock", "checksum"}:
                        raise

        blob = uuid.uuid4().hex
        name = blob + ".bin"
        content = seal(self.keys[self.device], name, data)
        await self.objects.put(name, content)
        if token not in files and len(files) >= MAX_ROWS:
            files.pop(next(iter(files)))
        files[token] = [sha, blob]
        if await self.objects.get(name, len(content)) != content:
            raise DavError("verify", "云端文件写入后复查失败，请重试此文件。")
        return blob

    def _forget_published(self):
        journal = self.staged_objects
        if not journal or journal.get("device") != self.device:
            return
        files = journal["files"]
        published = {v.blob for v in self.mine.values()}
        for token, (_, blob) in list(files.items()):
            if blob in published:
                del files[token]
        if not files:
            journal.clear()

    def _prepare(self):
        raw = encode(
            [
                [agent, path, v.sha, v.blob, v.clock]
                for (agent, path), v in self.mine.items()
            ]
        )
        if len(raw) + 44 > MAX_HEAD:
            raise DavError("head_limit", "同步清单过大，请为新增内容使用另一个目录。")
        decode(raw, self.device)
        marks = _checkpoint(self.mine, self.checkpoints.get(self.device, {}))
        return self.salt + seal(self.keys[self.device], self.name, raw), marks

    async def publish(self):
        if not self.staged:
            return
        data, marks = await run_sync_io(self._prepare)
        if await self.heads.get(self.name, MAX_HEAD) != self.original:
            raise DavError("changed", "本设备云端清单已变化，请重新预览。")
        await self.heads.put(self.name, data)
        if await self.heads.get(self.name, MAX_HEAD) != data:
            raise DavError("verify", "未能核实云端清单，重新同步前请检查连接。")
        if self.name not in self.seen:
            self.seen.append(self.name)
        for key in self._staged:
            self.versions[key] = [
                v for v in self.versions.get(key, []) if v.device != self.device
            ] + [self.mine[key]]
        self.checkpoints[self.device] = marks
        self._forget_published()
        self.original = data
        self._staged.clear()
