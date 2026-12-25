"""Load the locally built PIP in a disposable .NET process, never in Petrel.

Only use trusted local build output. No host installation, project path,
simulation or model mutation is accepted by this script.
"""

import argparse
import hashlib
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Timer
from unittest.mock import patch
from xml.etree import ElementTree
from zipfile import ZipFile


def load_binary(package, folder):
    dll = "UGSci.PetrelBridge.dll"
    manifest = "UGSci.PetrelBridge_Manifest.xml"
    with ZipFile(package) as archive:
        assert sorted(archive.namelist()) == sorted(["Plugin.xml", manifest, dll])
        plugin = ElementTree.fromstring(archive.read("Plugin.xml")).find("Plugin")
        assert plugin is not None
        assert plugin.findtext("PluginId") == "://UGSci.PetrelBridge/1.5.1.0"
        assert plugin.findtext("AppVersion") == "2022.2"
        assert plugin.findtext("StartMode") == "Startup"
        assert plugin.findtext("PluginTypeName").split(",")[0] == (
            "UGSci.PetrelBridge.BridgePlugin"
        )
        assert plugin.find("Modules/Module").get("TypeName").split(",")[0] == (
            "UGSci.PetrelBridge.BridgeModule"
        )
        deployment = ElementTree.fromstring(archive.read(manifest))
        assert [x.get("Name") for x in deployment.findall("Files/File")] == [dll]
        (folder / dll).write_bytes(archive.read(dll))
    return folder / dll


def probe(client, exe, public, folder):
    with subprocess.Popen(
        [str(exe), str(public)],
        cwd=folder,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        creationflags=subprocess.CREATE_NO_WINDOW,
    ) as child:
        # A stalled startup or an unexpected modal must never block the caller.
        deadline = Timer(25, child.kill)
        deadline.start()
        try:
            banner = child.stdout.readline().strip().split()
            assert banner[0:1] == [b"READY"] and int(banner[1]) > 0, banner
            print("Loaded packaged IModule and", int(banner[1]), "Ocean dependencies")
            with (
                patch.object(client, "_petrel_pids", return_value={child.pid}),
                patch.dict(os.environ, {"UGSCI_PETREL_PID": str(child.pid)}),
            ):
                # Keep the real PID check. Address the probe process exclusively.
                assert client._connected_pids() == [child.pid]
                for op in ("bridge.info", "project.info"):
                    body = client.request(op, {})
                    print(op, body)
                    assert body["ok"], body
                    assert body["project"] == "", body
                    if op == "bridge.info":
                        assert body["result"]["pid"] == child.pid
                        assert body["result"]["version"] == "1.5.1"
                    else:
                        assert body["result"] == {"open": False}
                # This is the package's static list of registered routes.
                # The real availability of any workstep depends on Petrel.
                steps = client.request("steps.list", {"limit": 200})
                assert steps["ok"] and not steps["result"]["has_more"], steps
                ids = [step["id"] for step in steps["result"]["items"]]
                assert len(ids) == len(set(ids)) >= 60, ids
                assert "GetSurfaceArea" in ids and "MakeHorizons" in ids, ids
                print("Distinct packaged step registrations:", len(ids))
                missing = client.request("wells.list", {})
                assert not missing["ok"] and missing["error"]["code"] == "NO_PROJECT", (
                    missing
                )
                stale = client.request("project.info", {}, "stale")
                assert (
                    not stale["ok"] and stale["error"]["code"] == "PROJECT_MISMATCH"
                ), stale
                print("Rejected project-dependent read and stale token")
        finally:
            child.stdin.close()
            try:
                child.wait(timeout=5)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()
            finally:
                deadline.cancel()
        assert child.returncode == 0
        assert client.PREFIX + str(child.pid) not in os.listdir(client.PIPE)


def main():
    root = Path(__file__).resolve().parents[1]
    sys.path.insert(0, str(root.parents[1] / "plugins" / "bundle"))
    from petrel import client

    public = Path(os.environ["ProgramFiles"]) / "Schlumberger/Petrel 2022/Public"
    compiler = (
        Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    )
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--package",
        type=Path,
        default=root / "build/UGSci.PetrelBridge.pip",
        help="Trusted local release candidate to test instead of the default build",
    )
    package = parser.parse_args().package.resolve(strict=True)
    print("PIP SHA256", hashlib.sha256(package.read_bytes()).hexdigest())
    with TemporaryDirectory(prefix="UGSci-pip-probe-") as scratch:
        folder = Path(scratch)
        dll = load_binary(package, folder)
        exe = folder / "PipProbe.exe"
        subprocess.run(
            [
                str(compiler),
                "/nologo",
                "/platform:x64",
                "/warnaserror+",
                f"/reference:{public / 'Slb.Ocean.Core.dll'}",
                f"/reference:{dll}",
                f"/out:{exe}",
                str(root / "tests/PipProbe.cs"),
            ],
            check=True,
            timeout=20,
            cwd=folder,
        )
        probe(client, exe, public, folder)
    print("PASS isolated PIP lifecycle and read-only IPC (outside Petrel)")


if __name__ == "__main__":
    main()
