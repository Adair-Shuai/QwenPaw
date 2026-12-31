"""Local configuration, credential handling and per-destination baselines."""

from __future__ import annotations

import json
import uuid
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from qwenpaw.security import secret_store
from qwenpaw.utils.io_utils import write_json_atomic

from .dav import DavError, normalize_folder, normalize_url
from .vault import encode
from .workspace import Agent, digest


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    revision: str = Field(max_length=64)


class Resolve(Command):
    agent_id: str
    path: str
    token: str
    choice: Literal["local", "remote", "retry"]


class Settings(Command):
    revision: str = ""
    url: str = Field(default="https://dav.jianguoyun.com/dav/", max_length=2048)
    folder: str = "QwenPaw"
    username: str = Field(default="", max_length=512)
    password: str = Field(default="", repr=False, max_length=4096)
    passphrase: str = Field(default="", repr=False, max_length=4096)
    agent_ids: list[str] = Field(default_factory=list, max_length=128)
    scopes: list[Literal["memory", "profile", "files", "chats"]] = ["memory"]
    interval_minutes: Literal[0, 15, 30, 60, 360, 1440] = 0

    @property
    def target(self):
        return digest(encode([self.url, self.username, self.folder]))

    def public(self):
        return {
            **self.model_dump(exclude={"password", "passphrase"}),
            "has_password": bool(self.password),
            "has_passphrase": bool(self.passphrase),
        }

    def check_revision(self, old: Command):
        if self.revision != old.revision:
            raise DavError("changed", "配置已更新，请重新读取设置。")

    def prepare(self, old: Settings, agents: dict[str, Agent] | None = None):
        self.check_revision(old)
        self.url = normalize_url(self.url)
        if len(self.url) > 2048:
            raise DavError("dav_url", "服务器地址编码后过长，请缩短路径。")
        self.folder = normalize_folder(self.folder)
        if len(self.folder) > 500 or len(self.folder.split("/")) > 31:
            raise DavError("dav_folder", "远端目录过长，请缩短路径。")
        self.username = self.username.strip()
        if not self.username or ":" in self.username:
            raise DavError("username", "请输入有效的 WebDAV 账号。")
        if (self.url, self.username) == (old.url, old.username):
            self.password = self.password or old.password
        if not self.password:
            raise DavError("password", "请为当前服务器和账号填写应用密码。")
        if agents is None:  # A connection test never needs the encryption key.
            return
        self.passphrase = self.passphrase or old.passphrase
        if len(self.passphrase.strip()) < 10 or self.passphrase == self.password:
            raise DavError(
                "passphrase", "请另设至少 10 个字符的加密口令，不能使用应用密码。"
            )
        self.agent_ids = list(dict.fromkeys(self.agent_ids))
        self.scopes = list(dict.fromkeys(self.scopes))
        if not self.agent_ids or set(self.agent_ids) - agents.keys():
            raise DavError("agent_ids", "请选择可用的智能体，移除已不存在的智能体。")
        if not self.scopes:
            raise DavError("scopes", "请至少选择一项同步内容。")
        self.revision = uuid.uuid4().hex


def _read(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return default
    except (ValueError, OSError) as exc:
        raise DavError("state", "无法读取本机同步状态，请检查文件和目录权限。") from exc


class Store:
    def __init__(self, root: Path, owner: str):
        # Leave room for the atomic writer's suffix on Windows.
        self.root = root / digest(owner.encode())[:32]
        self.file = self.root / "settings.json"

    def load(self) -> tuple[Settings, dict]:
        doc = _read(self.file, None)
        if doc is None:
            return Settings(), {}
        try:
            # Apply request length limits to the original strings. Fernet
            # tokens for valid UTF-8 credentials can be considerably longer.
            data = dict(doc["config"])
            for name in ("password", "passphrase"):
                value = data.get(name)
                data[name] = ""
                if isinstance(value, str) and secret_store.is_encrypted(value):
                    plain = secret_store.decrypt(value)
                    if plain != value:
                        data[name] = plain
            cfg = Settings.model_validate(data)
            return cfg, doc["bindings"]
        except (KeyError, TypeError, ValueError) as exc:
            raise DavError("state", "本机同步设置损坏，请检查 settings.json。") from exc

    def save(self, cfg: Settings, agents: dict[str, Agent]):
        data = cfg.model_dump()
        for name in ("password", "passphrase"):
            data[name] = secret_store.encrypt(data[name])
        self.root.mkdir(parents=True, exist_ok=True)
        write_json_atomic(
            self.file,
            {
                "config": data,
                "bindings": {k: str(agents[k].root) for k in cfg.agent_ids},
            },
        )

    def state(self, cfg: Settings):
        return _read(
            self.root / (cfg.target[:32] + ".json"),
            {
                "device": uuid.uuid4().hex,
                "seen": [],
                "base": {},
                "last": None,
            },
        )

    def commit(self, cfg: Settings, state: dict):
        write_json_atomic(self.root / (cfg.target[:32] + ".json"), state, indent=None)

    def last(self, cfg: Settings):
        if not cfg.revision:
            return None
        state = self.state(cfg)
        return state["last"] if state.get("revision") == cfg.revision else None
