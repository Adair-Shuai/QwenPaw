"""One worker per DSH host. Keep model credentials in DSH."""
import asyncio
import json
import os
import sys
import uuid
from pathlib import Path
from types import SimpleNamespace

from fastapi import HTTPException

WORKING_DIR = Path(os.environ.get("UGSCI_CAPACITY_DATA") or Path(__file__).resolve().parents[2] / "project-data")
pending = {}


def send(message):
    sys.stdout.write(json.dumps(message, ensure_ascii=True, allow_nan=False) + "\n")
    sys.stdout.flush()


class Inventory:
    user_id = "local"

    async def chat(self, prompt, session_id):
        key = uuid.uuid4().hex
        future = pending[key] = asyncio.get_running_loop().create_future()
        try:
            send({"kind": "ask", "id": key, "prompt": prompt})
            reply = await future
            if not reply.get("text"):
                raise HTTPException(503, "DSH_MODEL_UNAVAILABLE · 请在 DSH 设置中检查默认模型与登录状态，再重试本次操作。计算结果已保留。")
            return SimpleNamespace(text=reply["text"])
        finally:
            pending.pop(key, None)
            if future.cancelled():
                send({"kind": "abort", "id": key})


def get_scoped_ctx():
    return Inventory()
