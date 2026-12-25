"""Export machine-readable tools and local Ocean declarations. No IPC or project I/O."""

import json
from pathlib import Path
import re
import sys

HOME = Path(__file__).resolve().parent
sys.path.insert(0, str(HOME.parents[1] / "plugins" / "bundle"))


def export(output):
    from agentscope.tool import FunctionTool
    from petrel.catalog import _public, _read
    from petrel.operations import OPERATIONS
    from petrel.plugin import plugin

    class Registry:
        def __init__(self):
            self.tools = {}

        def register_tool(self, *, tool_name, tool_func, description, **_):
            self.tools[tool_name] = {
                "description": description,
                "input_schema": FunctionTool(tool_func).input_schema,
            }

        def register_prompt_section(self, **_):
            pass

        def register_http_router(self, router, *, prefix, **_):
            assert prefix == "/petrel" and len(router.routes) >= 7

    registry = Registry()
    plugin.register(registry)
    for op, spec in OPERATIONS.items():
        registry.tools["petrel_" + op.replace(".", "_")].update(
            operation=op, requires_confirmation=spec.mutation
        )
    rows, warnings = _read(_public(), ())
    if warnings or not rows:
        raise RuntimeError(
            f"Unable to read complete Ocean declarations: {warnings[:5]}"
        )
    output.mkdir(parents=True, exist_ok=True)
    api = output / "Petrel-Ocean-2022.2.tsv"
    api.write_text(
        "".join("\t".join(row) + "\n" for row in rows), encoding="utf-8", newline="\n"
    )
    routes = (HOME / "CatalogRoutes.cs").read_text(encoding="utf-8-sig")
    names = dict(re.findall(r'\{ "(\w+)", r => r\.([^ }]+)', routes))
    native = {}
    prefix = "Slb.Ocean.Petrel.Workflow."
    groups = tuple(
        prefix + group
        for group in ("OperationGroups.", "ProcessGroups.", "RegisteredWorksteps+")
    )
    for asm, owner, kind, signature in rows:
        if kind != "Property" or not owner.startswith(groups):
            continue
        match = re.fullmatch(
            r"Slb\.Ocean\.Petrel\.Workflow\.(\w*Workstep) (\w+) \{ get; \}", signature
        )
        if not match:
            continue
        typename, name = match.groups()
        native[name] = dict(
            assembly=asm,
            group=owner,
            route=names[name],
            type=typename,
            requires_session_check=True,
        )
    if not names or native.keys() != names.keys():
        raise ValueError(
            "Installed Ocean registration groups differ from bridge routes"
        )
    # A public typed InvokeSimple overload provides a schema hint. The live
    # argument package remains authoritative and may require interactive input.
    package_fields = {}
    methods = {}
    for _, owner, kind, sig in rows:
        if not owner.startswith(prefix):
            continue
        if owner.endswith("Arguments") and kind == "Property":
            package_fields.setdefault(owner, []).append(sig)
        if kind == "Method" and sig.startswith("System.Void InvokeSimple("):
            methods[owner] = sig
    for step in native.values():
        name = step["type"]
        if name == "Workstep":
            continue
        sig = methods.get(prefix + name)
        if sig:
            step["overload"] = sig
            package = sig.split("(", 1)[1].split(" ", 1)[0].rstrip(")")
            if package in package_fields:
                step["public_properties"] = package_fields[package]
    doc = {
        "target": "Petrel 2022.2",
        "tools": registry.tools,
        "native_steps": native,
        "assembly_versions": {a: s for a, _, k, s in rows if k == "Assembly"},
    }
    out = output / "Petrel-tools.json"
    out.write_text(
        json.dumps(doc, indent=2, ensure_ascii=False, allow_nan=False), encoding="utf-8"
    )
    print(
        len(registry.tools),
        "tools,",
        len(native),
        "native routes,",
        len(rows),
        "public index rows",
    )
    print(out, api)


if __name__ == "__main__":
    export(HOME / "build")
