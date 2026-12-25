"""Installability check in an isolated working directory, without starting Petrel."""

import asyncio
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile


async def check_routes(tools):
    """Match every public Workflow group Workstep property, not just the count."""
    discovered = set()
    for group in ("RegisteredWorksteps+", "OperationGroups.", "ProcessGroups."):
        prefix = "Slb.Ocean.Petrel.Workflow." + group
        offset = 0
        while True:
            chunk = await tools.petrel_api_search(
                prefix + " Workstep", offset=offset, limit=100
            )
            body = json.loads(chunk.content[0].text)
            assert body["ok"] and body["result"]["complete"], body
            page = body["result"]
            for row in page["items"]:
                if row["kind"] != "Property" or not row["type"].startswith(prefix):
                    continue
                match = re.match(
                    r"Slb\.Ocean\.Petrel\.Workflow\.\w*Workstep (\w+) \{ get;",
                    row["signature"],
                )
                if match:
                    discovered.add(match[1])
            if not page["has_more"]:
                break
            offset += len(page["items"])
    source = Path(__file__).resolve().parents[1] / "CatalogRoutes.cs"
    routed = set(
        re.findall(r'\{ "(\w+)", r =>', source.read_text(encoding="utf-8-sig"))
    )
    assert discovered and discovered == routed, (
        discovered - routed,
        routed - discovered,
    )
    print("Matched all public group Workstep properties:", len(discovered))


async def check(archive, tmp):
    for key in ("WORKING_DIR", "SECRET_DIR", "DEPENDENCY_STATE_DIR"):
        os.environ[f"QWENPAW_{key}"] = str(tmp / key.lower())
    from qwenpaw.plugins.architecture import PluginManifest
    from qwenpaw.plugins.archive import find_plugin_root, safe_extract_zip
    from qwenpaw.plugins.loader import PluginLoader

    with ZipFile(archive) as package:
        safe_extract_zip(package, tmp / "petrel")
    source = find_plugin_root(tmp / "petrel")
    assert (source / "requirements-geology.txt").read_text(
        encoding="utf-8"
    ).splitlines() == ["numpy>=1.26,<3", "scipy>=1.11,<2", "h5py>=3.10,<4"]
    manifest = PluginManifest.from_dict(
        json.loads((source / "plugin.json").read_bytes())
    )
    loader = PluginLoader([source.parent])
    from fastapi import FastAPI

    loader.registry.set_plugin_http_app(FastAPI())
    rec = await loader.load_plugin(manifest, source)
    assert rec.enabled and rec.status == "active", (rec.diagnostics, rec.status)
    try:
        hooks = [
            h
            for h in loader.registry.get_startup_hooks()
            if h.hook_name.startswith("register_tool_petrel_")
        ]
        names = {h.hook_name for h in hooks}
        new = {
            "register_tool_petrel_petrel_" + op
            for op in ("edit_preview", "experience", "experiment")
        }
        assert new <= names and len(names - new) == 50 and len(hooks) == 53, names
        for hook in hooks:
            await hook.callback()
        tools = next(
            m
            for m in tuple(sys.modules.values())
            if getattr(m, "__file__", None)
            and Path(m.__file__).resolve() == source / "tools.py"
        )
        from hashlib import sha256
        from importlib import import_module

        package = tools.__package__
        studio = import_module(package + ".studio")
        markers = import_module(package + ".geomodel.marker_export")
        logs = import_module(package + ".geomodel.log_export")
        faults = import_module(package + ".geomodel.fault_export")
        for module in (studio, markers, logs, faults):
            local = Path(module.__file__).resolve()
            assert source in local.parents
            member = local.relative_to(source).as_posix()
            expected = (
                Path(__file__).resolve().parents[3]
                / "plugins"
                / "bundle"
                / "petrel"
                / member
            )
            assert (
                sha256(local.read_bytes()).digest()
                == sha256(
                    expected.read_text(encoding="utf-8-sig").encode("utf-8")
                ).digest()
            )
        assert callable(markers.build_markers) and callable(markers.marker_summary)
        assert callable(logs.build_logs) and callable(logs.log_summary)
        assert callable(faults.fault_exchange) and callable(faults.fault_summary)
        capabilities = studio.definition()["capabilities"]
        assert all(
            capabilities[name]
            for name in (
                "instances",
                "petrel_agent",
                "composition",
                "scoped_edit",
                "tops",
                "logs",
                "faults",
                "debug",
                "library",
                "resqml",
            )
        )
        for op in ("geology.check", "geology.import"):
            for kind in ("tops", "logs", "faults"):
                spec = studio.prepare(
                    op,
                    {
                        "dataset": "geo-abcd123456789abc",
                        "kind": kind,
                        "checkpoint": "a" * 16,
                        "project": "test",
                    },
                )
                assert spec["valid"] and spec["values"]["kind"] == kind
        print(
            "Verified isolated builders, workbench, well tops, well logs, faults and PID selection"
        )
        chunk = await tools.petrel_prepare("surfaces.plane", {"nx": 5})
        result = json.loads(chunk.content[0].text)
        assert "ny" in result["result"]["missing"] and not result["result"]["executed"]
        assert result["ui_tree"]["root"]["kind"] == "Form"
        chunk = await tools.petrel_api_search("GetSurfaceArea")
        data = json.loads(chunk.content[0].text)
        assert data["ok"] and data["result"]["total"] > 0, data
        assert data["result"]["complete"], data["result"]["warnings"]
        await check_routes(tools)
        print(
            "Verified registered tools:",
            len(hooks),
            "Ocean API:",
            data["result"]["counts"],
        )
    finally:
        report = await loader.unload_plugin("petrel")
        assert report.clean, report
        assert not loader.get_loaded_plugin("petrel")
        print("Clean unload")


if __name__ == "__main__":
    # QwenPaw holds a dependency reader lease for the lifetime of the process.
    # Windows releases the file only once the test process has exited.
    if len(sys.argv) == 2:
        with tempfile.TemporaryDirectory(prefix="petrel-zip-") as tmp:
            subprocess.run(
                [sys.executable, __file__, sys.argv[1], "--child", tmp], check=True
            )
    elif len(sys.argv) == 4 and sys.argv[2] == "--child":
        asyncio.run(check(Path(sys.argv[1]), Path(sys.argv[3]).resolve()))
    else:
        raise SystemExit("usage: test-package.py path-to-petrel.zip")
