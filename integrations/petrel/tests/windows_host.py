"""Windows interop smoke test with the production transport on both sides."""

import os
import subprocess
from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch


@contextmanager
def test_server(client):
    root = Path(__file__).resolve().parents[1]
    compiler = (
        Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    )
    with TemporaryDirectory() as directory:
        exe = Path(directory) / "BridgeTestServer.exe"
        subprocess.run(
            [
                str(compiler),
                "/nologo",
                "/codepage:65001",
                "/platform:x64",
                "/warnaserror+",
                "/r:System.Web.Extensions.dll",
                f"/out:{exe}",
                str(root / "BridgeService.cs"),
                str(root / "PipeHost.cs"),
                str(root / "Operations.Inputs.cs"),
                str(root / "tests/PipeTests.cs"),
            ],
            check=True,
            timeout=30,
        )
        with subprocess.Popen(
            [str(exe), "--serve"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            creationflags=subprocess.CREATE_NO_WINDOW,
        ) as host:
            try:
                assert host.stdout.readline().strip() == b"READY"
                # Scope discovery to the child process. The production client
                # still checks the pipe owner's real PID using kernel32.
                with (
                    patch.object(client, "_petrel_pids", return_value={host.pid}),
                    patch.dict(os.environ, {"UGSCI_PETREL_PID": str(host.pid)}),
                ):
                    yield host.pid
            finally:
                host.stdin.close()
                try:
                    host.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    host.kill()
                    host.wait()
            assert host.returncode == 0
