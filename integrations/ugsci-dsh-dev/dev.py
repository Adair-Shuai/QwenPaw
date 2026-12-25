"""Use the installed Windows DSH desktop CLI with a dedicated development home."""

import argparse
import asyncio
import json
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
LOCAL = Path(os.environ["LOCALAPPDATA"])
CLI = LOCAL / "Programs/DeepSeek Harness/resources/runtime/cli/bin/dsh.cmd"
DEV = HERE.parents[1] / ".codex-tmp" / "ugsci-dsh-dev"
ARGS = ["-I", "-B", str(HERE / "server.py")]


def prepare():
    if not CLI.is_file():
        raise FileNotFoundError(f"DSH CLI not found at {CLI}")
    work = DEV / "workspace"
    work.mkdir(exist_ok=True, parents=True)
    home = DEV / "home"
    home.mkdir(exist_ok=True)
    temp = DEV / "temp"
    temp.mkdir(exist_ok=True)
    env = os.environ.copy()
    for key in list(env):
        if key.startswith(("DSH_", "DEEPSEEK_")):
            env.pop(key)
    env["DSH_HOME"] = str(home)
    for key in ("TEMP", "TMP", "TMPDIR"):
        env[key] = str(temp)
    # JSON string quoting also works for YAML scalars with spaces or backslashes.
    patch = DEV / "ugsci.generated.yml"
    patch.write_text(
        "- id: session-log-deepseek\n"
        "  config: {enabled: false}\n"
        "- id: mcp-manager\n"
        "  config:\n"
        "    servers:\n"
        "      ugsci:\n"
        "        transport: stdio\n"
        f"        command: {json.dumps(sys.executable)}\n"
        f"        args: {json.dumps(ARGS)}\n"
        f"        cwd: {json.dumps(str(work))}\n",
        encoding="utf-8",
    )
    return [str(CLI), "web", "--patch", str(patch)], env, work


async def check_tool(work):
    from mcp import ClientSession, StdioServerParameters
    from mcp.client.stdio import stdio_client

    params = StdioServerParameters(command=sys.executable, args=ARGS, cwd=str(work))
    async with stdio_client(params) as streams, ClientSession(*streams) as client:
        await client.initialize()
        names = [tool.name for tool in (await client.list_tools()).tools]
        if "convert_units" not in names:
            raise RuntimeError(f"Tool missing. Found {names}")
        print("MCP tools:", ", ".join(names))
        args = {"value": 12, "from_unit": "MPa", "to_unit": "bar"}
        good = await client.call_tool("convert_units", args)
        if good.isError or good.structuredContent != {"value": 120, "unit": "bar", "source": "UGSci"}:
            raise RuntimeError(f"Unexpected result: {good.content}")
        bad = await client.call_tool("convert_units", {**args, "to_unit": "m"})
        if not bad.isError or "invalid_input" not in bad.content[0].text:
            raise RuntimeError("Incompatible units must fail with invalid_input")
        print("PASS: 12 MPa = 120 bar. MPa to m rejected.")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true", help="Check patch and call MCP offline")
    parser.add_argument("--no-open", action="store_true", help="Do not open the browser")
    parser.add_argument("--port", type=int, default=3186)
    args = parser.parse_args()
    cmd, env, work = prepare()
    print("DSH_HOME:", env["DSH_HOME"], flush=True)
    if args.test:
        check = subprocess.run(
            cmd + ["--dump-config"], cwd=work, env=env, capture_output=True, timeout=35
        )
        if check.returncode or b"ugsci:" not in check.stdout or b"server.py" not in check.stdout:
            raise RuntimeError("DSH patch failed. " + check.stderr.decode("utf-8", "replace")[-500:])
        print("PASS: DSH Web configuration includes ugsci")
        asyncio.run(asyncio.wait_for(check_tool(work), timeout=45))
        return 0
    cmd.extend(["--host", "127.0.0.1", "--port", str(args.port)])
    if args.no_open:
        cmd.append("--no-open")
    print("Use Ctrl+C to stop DSH Web.", flush=True)
    return subprocess.call(cmd, cwd=work, env=env)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        sys.exit(0)
