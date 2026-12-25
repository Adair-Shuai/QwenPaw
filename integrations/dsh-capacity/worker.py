"""Local workbench. Only the caller's browser receives the session capability."""
import asyncio
import hmac
import json
import os
import secrets
import socket
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn
from fastapi import APIRouter, FastAPI, Request
from fastapi.responses import FileResponse, Response

from backend import bridge, catalog, service, workflow

BASE = Path(__file__).resolve().parent
app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)
router = APIRouter()
service.register(router)
app.include_router(router, prefix="/storage-capacity")
secret = secrets.token_urlsafe(32)
address = None


@app.middleware("http")
async def authorize(request: Request, call_next):
    if request.headers.get("host") != address:
        return Response(status_code=403)
    if request.url.path not in ("/", "/app.js"):
        if not hmac.compare_digest(request.headers.get("x-capacity", "").encode(), secret.encode()):
            return Response(status_code=403)
        if request.headers.get("origin", "http://" + address) != "http://" + address:
            return Response(status_code=403)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers.setdefault("Content-Security-Policy", "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'")
    return response


@app.get("/")
def index():
    return FileResponse(BASE / "index.html")


@app.get("/app.js")
def script():
    return FileResponse(BASE / "app.js", media_type="text/javascript")


def tool(action, args):
    if action == "_connect":
        # Private stdio handshake, never registered as a model tool.
        return {"port": int(address.split(":")[1]), "secret": secret}
    if action == "open":
        if not webbrowser.open("http://" + address + "/#" + secret):
            raise ValueError("浏览器未能启动，请检查默认浏览器。")
        return "已向本机浏览器发送打开库容评估工作台的请求。使用期间请保持 DSH 开启。"
    if action == "schema":
        case = catalog.new_case()
        case["units"].append(catalog.new_unit("评价单元"))
        info = catalog.catalog()
        return {"template": case, "fields": info["fields"], "methods": info["methods"]}
    if action == "evaluate":
        raw = args["case_json"]
        if not isinstance(raw, str) or len(raw) > 500000:
            raise ValueError("请输入不超过 50 万字符的 v2 评估对象。")
        case = json.loads(raw)
        service.validate_case(case)
        result = workflow.evaluate(catalog.normalize_case(case))
        return {k: v for k, v in result.items() if k not in ("case", "input", "snapshot", "input_snapshot", "documents")}
    raise ValueError("未知操作")


async def main():
    global address
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    address = "127.0.0.1:%d" % sock.getsockname()[1]
    config = uvicorn.Config(app, log_level="error", access_log=False, ws="none",
                            proxy_headers=False, timeout_graceful_shutdown=3)
    server = uvicorn.Server(config)
    loop = asyncio.get_running_loop()
    queue = asyncio.Queue()

    def reader():
        for line in sys.stdin.buffer:
            loop.call_soon_threadsafe(queue.put_nowait, line)
        loop.call_soon_threadsafe(queue.put_nowait, None)

    async def handle(msg):
        key = msg["id"]
        if "action" not in msg:
            future = bridge.pending.get(key)
            if future and not future.done():
                future.set_result(msg)
            return
        try:
            value = await asyncio.to_thread(tool, msg["action"], msg["args"])
            bridge.send({"id": key, "result": value})
        except Exception as exc:
            detail = getattr(exc, "detail", str(exc)) if isinstance(exc, (ValueError, KeyError, service.HTTPException)) else "参数或计算异常，请按模板复核。"
            bridge.send({"id": key, "error": str(detail)[:400]})

    async def run():
        while not server.started:
            await asyncio.sleep(0.03)
        threading.Thread(target=reader, daemon=True).start()
        while (line := await queue.get()) is not None:
            await handle(json.loads(line))
        server.should_exit = True

    control = asyncio.create_task(run())
    try:
        await server.serve(sockets=[sock])
    finally:
        control.cancel()
        sock.close()


if __name__ == "__main__":
    asyncio.run(main())
