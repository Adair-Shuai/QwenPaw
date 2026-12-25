"""Local-only, bounded, one-operation-per-connection Petrel bridge client."""

import ctypes
import json
import os
import sys
import time
from contextlib import contextmanager
from contextvars import ContextVar
from threading import RLock
from uuid import uuid4

from .operations import OPERATIONS, command_refusal

PIPE = "\\\\.\\pipe\\"
PREFIX = "UGSci.Petrel.v1."
MAX_FRAME = 1024 * 1024
_IN_FLIGHT = RLock()
# None outside a workbench request, "" until a single instance is resolved.
_REQUEST_PID: ContextVar[str | None] = ContextVar("petrel_request_pid", default=None)


def valid_pid(value: str) -> bool:
    return (
        1 <= len(value) <= 10
        and value.isascii()
        and value.isdecimal()
        and value[0] != "0"
        and int(value) <= 0xFFFFFFFF
    )


def pinned_pid() -> str:
    return os.getenv("UGSCI_PETREL_PID", "").strip()


@contextmanager
def bind_instance(pid: str):
    """Bind the workbench request only, including workers inheriting its context."""
    token = _REQUEST_PID.set(pid)
    try:
        yield
    finally:
        _REQUEST_PID.reset(token)


def _petrel_pids(candidates):
    import psutil

    # Windows process snapshots can omit a running desktop process even
    # when a targeted query for the pipe owner's PID is available.
    verified = set()
    for pid in sorted(candidates):
        try:
            process = psutil.Process(pid)
            if process.name().casefold() == "petrel.exe" and process.is_running():
                verified.add(pid)
        except psutil.NoSuchProcess:
            continue
        except (psutil.Error, OSError) as exc:
            # An inaccessible instance must not silently select a different one.
            raise OSError(f"无法核对进程 {pid}（{type(exc).__name__}）") from exc
    return verified


def _connected_pids():
    selected = pinned_pid() or _REQUEST_PID.get()
    candidates = set()
    for name in os.listdir(PIPE):
        if not name.startswith(PREFIX):
            continue
        suffix = name[len(PREFIX) :]
        if valid_pid(suffix) and (not selected or selected == suffix):
            candidates.add(int(suffix))
    # _transact separately checks the actual owner after opening the pipe.
    return sorted(candidates & _petrel_pids(candidates))


def _wait(io, deadline):
    import _winapi as win

    ov, error = io
    if error == win.ERROR_IO_PENDING:
        ms = max(0, int((deadline - time.monotonic()) * 1000))
        if win.WaitForSingleObject(ov.event, ms) == win.WAIT_TIMEOUT:
            ov.cancel()
            ov.GetOverlappedResult(True)
            raise TimeoutError("Petrel 未在期限内回应")
    n, error = ov.GetOverlappedResult(True)
    if error or not n:
        raise OSError(f"命名管道传输失败 ({error})")
    return ov, n


class _NotSubmitted(OSError):
    """No request bytes have been given to the operating system."""


def _transact(pid, payload, timeout):
    import _winapi as win

    path = PIPE + PREFIX + str(pid)
    try:
        win.WaitNamedPipe(path, 3000)
        # SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION
        handle = win.CreateFile(
            path,
            win.GENERIC_READ | win.GENERIC_WRITE,
            0,
            0,
            win.OPEN_EXISTING,
            win.FILE_FLAG_OVERLAPPED | 0x110000,
            0,
        )
    except OSError as exc:
        raise _NotSubmitted(str(exc)) from exc
    try:
        owner = ctypes.c_ulong()
        if (
            not ctypes.windll.kernel32.GetNamedPipeServerProcessId(
                ctypes.c_void_p(handle), ctypes.byref(owner)
            )
            or owner.value != pid
        ):
            raise _NotSubmitted("无法核实管道服务进程与所选 Petrel PID 一致")
        deadline = time.monotonic() + timeout
        _, n = _wait(win.WriteFile(handle, payload, True), deadline)
        if n != len(payload):
            raise OSError("请求未完整发送")
        data = bytearray()
        while len(data) < MAX_FRAME:
            ov, _ = _wait(
                win.ReadFile(handle, min(65536, MAX_FRAME - len(data)), True), deadline
            )
            data.extend(ov.getbuffer())
            if b"\n" in data:
                if data.count(b"\n") != 1 or data[-1] != 10:
                    raise ValueError("响应包含多条消息")
                return bytes(data)
        raise ValueError("响应超过 1 MiB")
    finally:
        win.CloseHandle(handle)


def failure(code, message, target, **details):
    return {
        "ok": False,
        "error": {"code": code, "target": target, "message": message, **details},
    }


def _invalid_pin():
    return failure(
        "INVALID_PETREL_PID",
        "UGSCI_PETREL_PID 不是有效的进程号，请核对启动配置。",
        "UGSCI_PETREL_PID",
        submitted=False,
    )


def instances():
    """Only list pipe/Petrel PID candidates. Never open a pipe or query a project."""
    pinned = pinned_pid()
    if pinned and not valid_pid(pinned):
        return _invalid_pin()
    try:
        pids = _connected_pids() if sys.platform == "win32" else []
    except OSError as exc:
        return failure(
            "BRIDGE_OFFLINE",
            f"无法核对 Petrel 实例（{type(exc).__name__}），请核实进程及当前用户后刷新。",
            pinned or PREFIX,
            retryable=True,
            submitted=False,
            reason="discovery_failed",
        )
    return {"ok": True, "pids": pids, "pinned": int(pinned) if pinned else None}


def _decode(data, request_id, expected_project):
    if len(data) > MAX_FRAME:
        raise ValueError("响应超过 1 MiB")
    body = json.loads(data.decode("utf-8"))
    if (
        not isinstance(body, dict)
        or body.get("id") != request_id
        or type(body.get("v")) is not int
        or body["v"] != 1
        or type(body.get("ok")) is not bool
    ):
        raise ValueError("版本或请求标识不匹配")
    if body["ok"]:
        if not isinstance(body.get("project"), str) or "result" not in body:
            raise ValueError("响应缺少工程或操作结果")
        if expected_project and body["project"] != expected_project:
            raise ValueError("服务端工程已更改")
    else:
        error = body.get("error")
        if not isinstance(error, dict) or not all(
            isinstance(error.get(k), str) for k in ("code", "message", "target")
        ):
            raise ValueError("无效的错误回执")
    json.dumps(body, allow_nan=False)
    return body


def request(op: str, args: dict, project: str = "") -> dict:
    """Never retry a submitted operation on timeout or broken pipe."""
    if op in ("commands.check", "commands.invoke"):
        if isinstance(args, dict):
            args = dict(args)
        blocked = command_refusal(op, args)
        if blocked:
            return {"ok": False, "error": blocked}
        # Keep other requests from this worker out of the preflight /
        # CanExecute / postflight window. Never queue a delayed invocation.
        if not _IN_FLIGHT.acquire(timeout=0 if op == "commands.invoke" else 15):
            return failure(
                "BRIDGE_BUSY",
                "当前仍有一项 Petrel 操作在执行。本次未提交。",
                op,
                submitted=False,
            )
        try:
            if _REQUEST_PID.get() is None:
                with bind_instance(""):
                    return _command_request(op, args, project)
            return _command_request(op, args, project)
        finally:
            _IN_FLIGHT.release()
    if (
        op == "cases.results"
        and isinstance(args, dict)
        and args.get("category") == ""
    ):
        # Older versions accept no category key, even an empty string.
        args = dict(args)
        del args["category"]
    if (
        op == "cases.series"
        and isinstance(args, dict)
        and "full_stats" in args
    ):
        # The legacy Ocean bridge accepts only the original five arguments.
        # Keep the extension local, including when passed explicitly as false.
        args = dict(args)
        full = args.pop("full_stats")
        if type(full) is not bool:
            return failure(
                "INVALID_ARGUMENT", "full_stats 必须为布尔值。", "full_stats"
            )
        if full:
            from .series import summarize

            if _REQUEST_PID.get() is None:
                # A chat tool has no HTTP instance context. Let _request_once
                # bind the first resolved PID for the lifetime of this scan.
                with bind_instance(""):
                    return summarize(args, project)
            return summarize(args, project)
    return _request_once(op, args, project)


def _command_state(project):
    """Inspect on the pinned PID without falling through to another session."""
    reply = _request_once("project.info", {}, project)
    if not reply["ok"]:
        code = reply["error"]["code"]
        return None, "PROJECT_CHANGED" if code == "PROJECT_MISMATCH" else code
    info, current = reply["result"], reply["project"]
    if project and current != project:
        return None, "PROJECT_CHANGED"
    if (
        not isinstance(info, dict)
        or info.get("project_info_available", True) is not True
        or info.get("status")
    ):
        return None, "PROJECT_NOT_READY"
    if (
        info.get("open") is False
        and not current
        and "project_closed" not in info
        and info.get("dirty", False) is False
    ):
        return ("", False, None), None
    if (
        info.get("open") is not True
        or info.get("project_closed")
        or not current.strip()
        or ("writable" in info and type(info["writable"]) is not bool)
        or type(info.get("dirty")) is not bool
    ):
        return None, "PROJECT_NOT_READY"
    return (current, info["dirty"], info.get("writable")), None


def _command_request(op, args, project):
    """Even CanExecute can dirty a project. Guard old and new hosts alike."""
    name = args.get("command_id") if isinstance(args, dict) else None
    if not isinstance(name, str) or not name.strip() or not isinstance(project, str):
        return failure("INVALID_ARGUMENT", "请核实完整命令 ID 和工程。", "command_id")
    invoking = op == "commands.invoke"
    if invoking and not project.strip():
        return failure("PROJECT_REQUIRED", "请先读取目标工程的会话令牌。", "project")

    def blocked(reason, sent, changed=False):
        return failure(
            "COMMAND_STATE_CHANGED" if changed else "COMMAND_STATE_UNVERIFIED",
            (
                "检查命令时工程、可写状态或未保存标记发生变化。"
                if changed
                else "无法确定工程状态，或已有未保存改动。"
            )
            + "已暂停。请仅复查原实例和工程，核实变化前不要重发命令。",
            name,
            reason=reason,
            submitted=sent,
            retryable=False,
        )

    before, reason = _command_state(project)
    if before is None or before[1]:
        return blocked(reason or "ALREADY_DIRTY", False, reason == "PROJECT_CHANGED")
    if invoking and before[2] is False:
        return failure(
            "PROJECT_READ_ONLY",
            "工程为只读，未提交命令。请核实当前工程。",
            "project",
            submitted=False,
            retryable=False,
        )
    token = before[0]
    reply = _request_once(op, args, token)
    if not invoking:
        # Recheck even if CanExecute threw or the response was lost. The
        # postflight is a project query only, never another command check.
        after, reason = _command_state(token)
        if after is None or before != after:
            return blocked(
                reason or "PROJECT_OR_DIRTY_CHANGED",
                (reply.get("error") or {}).get("submitted", True),
                after is not None or reason == "PROJECT_CHANGED",
            )
    if not reply["ok"]:
        error = reply["error"]
        if error["code"].startswith("COMMAND_"):
            error.update(target=name, retryable=False)
        elif not invoking:
            error["retryable"] = False
            if error["code"] == "BRIDGE_IO":
                return blocked("BRIDGE_IO", True)
            if error["code"] == "OCEAN_ERROR":
                return failure(
                    "COMMAND_CONTEXT_UNAVAILABLE",
                    "Petrel 无法在当前上下文判断此命令的状态。请核实对象、"
                    "选择和许可。未调用命令。原始诊断为 " + error["message"],
                    name,
                    reason="OCEAN_ERROR",
                    retryable=False,
                )
        return reply
    item = reply["result"]
    if (
        reply["project"] != token
        or not isinstance(item, dict)
        or item.get("command_id") != name
        or type(item.get("supported")) is not bool
        or type(item.get("enabled")) is not bool
        or item.get("invoked") is not invoking
        or item.get("verified") is not (op == "commands.check")
        or (invoking and not (item["supported"] and item["enabled"]))
    ):
        return failure(
            "OUTCOME_UNKNOWN" if invoking else "COMMAND_STATE_UNVERIFIED",
            "命令回执与目标或操作不符。请先核对工程和实际状态，不要自动重试。",
            name,
            submitted=True,
            retryable=False,
        )
    return reply


def _request_once(op: str, args: dict, project: str) -> dict:
    """One fresh request ID, owner check and project check for every page."""
    if op not in OPERATIONS:
        return failure("UNKNOWN_OPERATION", "操作未注册", op)
    blocked = command_refusal(op, args)
    if blocked:
        return {"ok": False, "error": blocked}
    mutation = OPERATIONS[op].mutation
    if mutation and (not isinstance(project, str) or not project.strip()):
        return failure("PROJECT_REQUIRED", "请先读取目标工程的会话令牌", op)
    if sys.platform != "win32":
        return failure(
            "WINDOWS_REQUIRED", "请在运行 Petrel 的 Windows 主机使用此工具", op
        )
    request_id = uuid4().hex
    try:
        payload = (
            json.dumps(
                {"v": 1, "id": request_id, "op": op, "args": args, "project": project},
                ensure_ascii=False,
                allow_nan=False,
            ).encode("utf-8")
            + b"\n"
        )
    except (ValueError, TypeError, RecursionError) as exc:
        return failure("INVALID_ARGUMENT", str(exc), op)
    if len(payload) > MAX_FRAME:
        return failure("REQUEST_TOO_LARGE", "参数超过 1 MiB，请缩小范围", op)
    try:
        selected = _REQUEST_PID.get()
        pinned = pinned_pid()
        if pinned and not valid_pid(pinned):
            return _invalid_pin()
        if pinned and selected and selected != pinned:
            return failure(
                "PETREL_PID_PINNED",
                "本次未提交。目标与 UGSCI_PETREL_PID 锁定的进程不一致，请刷新实例列表。",
                "X-Petrel-Pid",
                submitted=False,
            )
        selected = pinned or selected
        try:
            pids = _connected_pids()
        except OSError as exc:
            detail = str(exc).strip().rstrip("。. ")
            return failure(
                "BRIDGE_OFFLINE",
                f"本次未提交。{detail}。请核实 Petrel 进程及当前用户，重新检测连接。",
                selected or PREFIX,
                retryable=True,
                submitted=False,
                reason="discovery_failed",
            )
        if selected:
            pids = [pid for pid in pids if str(pid) == selected]
        if not pids:
            if selected and valid_pid(selected):
                return failure(
                    "BRIDGE_OFFLINE",
                    f"本次未提交。未找到指定的 Petrel 进程 {selected} 或其桥接管道，请刷新实例列表并核对连接。",
                    selected,
                    submitted=False,
                    retryable=True,
                    reason="instance_unavailable",
                )
            return failure(
                "BRIDGE_OFFLINE",
                "未找到当前用户可用的 Petrel Bridge。请在 Ocean Plug-in Manager 核对加载状态及版本，重启宿主后复查连接。",
                selected or PREFIX,
            )
        if len(pids) != 1:
            return failure(
                "AMBIGUOUS_SESSION",
                "有多个会话。请在工作台选择目标进程，或在启动 QwenPaw 前设置 UGSCI_PETREL_PID。",
                op,
                pids=pids,
            )
        if _REQUEST_PID.get() == "":
            # Keep subsequent operations in this request on the same process
            # even if it exits and another single instance takes its place.
            _REQUEST_PID.set(str(pids[0]))
        # Parallel FlowForge reads share a one-listener pipe. Don't queue
        # writes behind a long, potentially cancelled operation.
        if not _IN_FLIGHT.acquire(timeout=0 if mutation else 15):
            return failure(
                "BRIDGE_BUSY", "当前仍有一项 Petrel 操作在执行。本次未提交。", op
            )
        try:
            data = _transact(pids[0], payload, 600 if mutation else 120)
        finally:
            _IN_FLIGHT.release()
        reply = _decode(data, request_id, project)
        if op == "bridge.info" and reply["ok"]:
            info = reply["result"]
            if (
                not isinstance(info, dict)
                or type(info.get("pid")) is not int
                or info["pid"] != pids[0]
            ):
                raise ValueError(
                    "Petrel 回执进程号与实际管道进程不符，请重新核对实例。"
                )
        return reply
    except _NotSubmitted as exc:
        detail = str(exc).strip().rstrip("。. ")
        return failure(
            "BRIDGE_OFFLINE",
            f"本次未提交。无法连接 Petrel 进程 {pids[0]}。{detail}。请核对进程、用户及桥接状态后重新检测。",
            str(pids[0]),
            submitted=False,
            retryable=True,
            reason="connect_failed",
        )
    except (OSError, ValueError, RecursionError) as exc:
        return failure(
            "OUTCOME_UNKNOWN" if mutation else "BRIDGE_IO",
            str(exc),
            op,
            request_id=request_id,
            project=project,
            retryable=not mutation,
            recovery=(
                "先检查原对象、运行状态和输出文件，禁止自动重发。"
                if mutation
                else "重新检测目标会话后复查。"
            ),
        )
