"""Build the independently installable Petrel companion zip from audited inputs."""

import hashlib
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HOME = Path(__file__).resolve().parent
SOURCE = HOME.parents[1] / "plugins" / "bundle" / "petrel"
FILES = (
    "plugin.json",
    "requirements-geology.txt",
    "plugin.py",
    "tools.py",
    "operations.py",
    "forms.py",
    "studio.py",
    "debugger.py",
    "geology_specs.py",
    "geology.py",
    "geo_preview.py",
    "knowledge.py",
    "modeling_agent.py",
    "model_revision.py",
    "petrel_agent.py",
    "petrel_memory.py",
    "scoped_edit.py",
    "composition.py",
    "library.py",
    "geomodel/__init__.py",
    "geomodel/geometry.py",
    "geomodel/observations.py",
    "geomodel/attributes.py",
    "geomodel/neighborhood.py",
    "geomodel/exchange.py",
    "geomodel/marker_export.py",
    "geomodel/log_export.py",
    "geomodel/fault_export.py",
    "geomodel/resqml.py",
    "geomodel/resqml_export.py",
    "geomodel/validation.py",
    "geomodel/support.py",
    "geomodel/comparison.py",
    "geomodel/sensitivity.py",
    "geomodel/survey_audit.py",
    "geomodel/point_check.py",
    "pipeline.py",
    "router.py",
    "native_steps.json",
    "ui/dist/index.js",
    "flow_integration.py",
    "client.py",
    "series.py",
    "catalog.py",
    "OceanIndex.cs",
    "README.md",
    "PETREL_AGENT.md",
    "FLOWFORGE.md",
    "flows/inventory.json",
    "flows/plane.json",
    "flows/derive.json",
    "flows/workflow.json",
)


def build(directory=HOME / "build"):
    payload = {}
    for name in FILES:
        path = SOURCE / name
        if path.is_symlink() or path.resolve() != path or not path.is_file():
            raise ValueError(f"Expected regular file {path}")
        text = path.read_text(encoding="utf-8-sig")
        if name.endswith(".json"):
            json.loads(text)
        if name.endswith(".py"):
            compile(text, name, "exec")
        payload[name] = text.encode("utf-8")
    manifest = json.loads(payload["plugin.json"])
    if (
        manifest["id"] != "petrel"
        or manifest["type"] != "general"
        or manifest["entry"]["backend"] != "plugin.py"
        or not re.fullmatch(r"\d+\.\d+\.\d+", manifest["version"])
    ):
        raise ValueError("Unexpected Petrel plugin manifest")
    directory.mkdir(parents=True, exist_ok=True)
    archive = directory / f"petrel-{manifest['version']}.zip"
    with ZipFile(archive, "w") as package:
        for name, data in payload.items():
            package.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
    with ZipFile(archive) as package:
        if package.namelist() != list(FILES) or package.testzip():
            raise ValueError("Unexpected contents or CRC mismatch")
        for name, data in payload.items():
            if package.read(name) != data:
                raise ValueError(f"Wrong content for {name}")
    return archive


if __name__ == "__main__":
    path = build()
    print(path, hashlib.sha256(path.read_bytes()).hexdigest())
