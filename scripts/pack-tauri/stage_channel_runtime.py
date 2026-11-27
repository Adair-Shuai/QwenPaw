#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Stage readable channel support from real wheels, without downloading.

The supplied wheelhouse is resolved by pip at release-build time. Existing
native child providers are reused; missing/conflicting dependencies fail the
build. Neither editable environments nor PyInstaller archives are copied.
"""

from __future__ import annotations

import argparse
import ast
import base64
import csv
from email.parser import BytesParser
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import shutil
import stat
import subprocess
import tempfile
from urllib.request import Request, urlopen
import zipfile

import packaging
from packaging.requirements import Requirement
from packaging.tags import parse_tag
from packaging.utils import canonicalize_name
from packaging.version import Version

_SNAPSHOT = r"""
import importlib.metadata as metadata
import json, platform, sys
# This directory contains only the trusted build tool's packaging source.
# The extracted wheel site is metadata input, never an import search path.
sys.path.insert(0, sys.argv[2])
rows = []
providers = list(metadata.distributions())
if sys.argv[1]:
    providers.extend(metadata.distributions(path=[sys.argv[1]]))
for dist in providers:
    direct = json.loads(dist.read_text("direct_url.json") or "{}")
    rows.append({
        "name": dist.metadata["Name"], "version": dist.version,
        "requires": list(dist.requires or []),
        "path": str(dist._path),
        "editable": direct.get("dir_info", {}).get("editable", False),
        "wheel": dist.read_text("WHEEL") or "",
    })
try:
    from packaging.tags import sys_tags
    from packaging.markers import default_environment
    tags = [str(tag) for tag in sys_tags()]
    environment = default_environment()
except ImportError:
    tags, environment = [], {}
print(json.dumps({
    "python": {
        "version": list(sys.version_info[:2]),
        "implementation": sys.implementation.name,
        "cache_tag": sys.implementation.cache_tag,
        "sys_platform": sys.platform, "system": platform.system(),
        "machine": platform.machine(), "supported_tags": tags,
    },
    "environment": environment, "distributions": rows,
}))
"""


def _snapshot(python: Path, site: Path | None = None) -> dict:
    # Target runtimes may not yet contain packaging. Its pure Python build
    # helper computes tags and markers under the target ABI, without executing
    # a wheelhouse provider or substituting this process's platform identity.
    with tempfile.TemporaryDirectory(
        prefix="qwenpaw-channel-snapshot-",
    ) as helper:
        shutil.copytree(
            Path(packaging.__file__).parent,
            Path(helper) / "packaging",
            ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
        )
        result = subprocess.run(
            [
                str(python),
                "-I",
                "-c",
                _SNAPSHOT,
                str(site) if site else "",
                helper,
            ],
            check=True,
            capture_output=True,
            text=True,
            timeout=30,
            cwd=python.parent,
        )
    return json.loads(result.stdout)


def _digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _dependency_wheels(wheelhouse: Path | None):
    if wheelhouse is None:
        return ()
    if not wheelhouse.is_dir():
        raise ValueError("Wheelhouse must be a directory")
    return sorted(wheelhouse.glob("*.whl"))


def _wheel_metadata(path: Path):
    with zipfile.ZipFile(path) as archive:
        names = [
            n
            for n in archive.namelist()
            if n.endswith(".dist-info/METADATA")
            and len(PurePosixPath(n).parts) == 2
        ]
        if len(names) != 1:
            raise ValueError(f"Wheel must have one METADATA: {path.name}")
        message = BytesParser().parsebytes(archive.read(names[0]))
        if any(
            len(message.get_all(key, [])) != 1 for key in ("Name", "Version")
        ):
            raise ValueError(f"Invalid wheel identity: {path.name}")
        return canonicalize_name(message["Name"]), message["Version"]


def _extract_wheel(path: Path, site: Path) -> None:
    """Extract wheel libraries and preserve RECORD ownership after relocation."""
    with zipfile.ZipFile(path) as archive:
        seen = set()
        relocated = {}
        omitted = set()
        for info in archive.infolist():
            relative = PurePosixPath(info.filename)
            if (
                relative.is_absolute()
                or ".." in relative.parts
                or any(char in info.filename for char in "\\:")
                or stat.S_ISLNK(info.external_attr >> 16)
                or info.filename in seen
            ):
                raise ValueError(f"Unsafe wheel member: {path.name}")
            seen.add(info.filename)
            if not relative.parts or info.is_dir():
                continue
            parts = relative.parts
            if parts[0].endswith(".data"):
                if len(parts) >= 3 and parts[1] in {"purelib", "platlib"}:
                    parts = parts[2:]
                    relocated[info.filename] = PurePosixPath(*parts).as_posix()
                else:
                    # Channel support needs libraries, not entrypoint scripts.
                    omitted.add(info.filename)
                    continue
            if parts[:2] == ("qwenpaw", "plugins_bundle"):
                # The selected backend owns bundled applications. A worker
                # needs the SDK and dormant official channel ZIPs, not another
                # independently discoverable copy of those applications.
                omitted.add(info.filename)
                continue
            # Keep ordinary .pth bytes for RECORD integrity. This explicit
            # site is added only to sys.path, never via site.addsitedir, so
            # startup hooks stay inert. Editable providers still fail audit.
            target = site.joinpath(*parts)
            if target.exists():
                raise ValueError(f"Overlapping wheel payload: {target.name}")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(info))
        if relocated or omitted:
            metadata = next(
                name
                for name in archive.namelist()
                if name.endswith(".dist-info/METADATA")
                and len(PurePosixPath(name).parts) == 2
            )
            record = site / PurePosixPath(metadata).with_name("RECORD")
            with record.open(encoding="utf-8", newline="") as stream:
                rows = [
                    row for row in csv.reader(stream) if row[0] not in omitted
                ]
            for row in rows:
                row[0] = relocated.get(row[0], row[0])
            with record.open("w", encoding="utf-8", newline="") as stream:
                csv.writer(stream).writerows(rows)


# These SDKs expose ordinary importable packages. A changed upstream layout
# with native modules, resources or namespaces stays on the normal wheel path.
_ARCHIVABLE_SDKS = {
    "lark-oapi": "lark_oapi",
    "alibabacloud-dingtalk": "alibabacloud_dingtalk",
    "slack-bolt": "slack_bolt",
    "slack-sdk": "slack_sdk",
    "twilio": "twilio",
    "python-telegram-bot": "telegram",
}


def _public_wheel(wheel):
    """Only advertise the immutable PyPI object when this build can read it."""
    blob = wheel.read_bytes()
    key = hashlib.blake2b(blob, digest_size=32).hexdigest()
    url = (
        f"https://files.pythonhosted.org/packages/{key[:2]}/{key[2:4]}/"
        f"{key[4:]}/{wheel.name}"
    )
    try:
        with urlopen(Request(url, method="HEAD"), timeout=5) as response:
            if response.status == 200 and response.headers.get(
                "Content-Length",
            ) == str(len(blob)):
                return url
    except OSError:
        pass
    return ""


def _compact_sdk(site, wheel, dependency, check_public):
    module = _ARCHIVABLE_SDKS.get(dependency)
    if module is None:
        return None
    with zipfile.ZipFile(wheel) as archive:
        names = set(archive.namelist())
        sources = sorted(
            name
            for name in names
            if name.startswith(module + "/") and not name.endswith("/")
        )
        if not sources or any(
            not (name.endswith(".py") or name.endswith("/py.typed"))
            or any(
                str(parent / "__init__.py") not in names
                for parent in PurePosixPath(name).parents
                if parent.parts
            )
            for name in sources
        ):
            return None
        record_name = next(
            name for name in names if name.endswith(".dist-info/RECORD")
        )
    record = site / record_name
    with record.open(encoding="utf-8", newline="") as stream:
        rows = {row[0]: row for row in csv.reader(stream)}
    if not set(sources).issubset(rows):
        raise ValueError("Unowned channel SDK module")
    digest = _digest(wheel)
    url = _public_wheel(wheel) if check_public else ""
    delivery = "optional-sdks" if url else "offline-sdks"
    directory = site.parent / delivery
    directory.mkdir(exist_ok=True)
    shutil.copyfile(wheel, directory / (digest + ".whl"))
    pin = {
        "sha256": digest,
        "size": wheel.stat().st_size,
        "delivery": delivery,
        "url": url,
    }
    # Only remove this wheel's individual members. Shared/unowned files are
    # never removed recursively. The private staging tree is discarded on error.
    for name in sources:
        if name.endswith(".py"):
            (site / name).unlink()
            del rows[name]
    for folder in sorted((site / module).rglob("*"), reverse=True):
        if folder.is_dir() and not any(folder.iterdir()):
            folder.rmdir()
    for name, content in {
        module
        + "/__init__.py": (
            "from qwenpaw.plugins.channel_sdk_packs import load_sdk as _load_sdk\n"
            "_load_sdk(globals())\n"
        ).encode(),
        module + "/desktop-sdk.json": json.dumps(pin, sort_keys=True).encode(),
    }.items():
        if name in rows or (site / name).exists():
            raise ValueError("Channel SDK bootstrap path collision")
        (site / name).write_bytes(content)
        hashed = (
            base64.urlsafe_b64encode(hashlib.sha256(content).digest())
            .decode()
            .rstrip("=")
        )
        rows[name] = (name, "sha256=" + hashed, str(len(content)))
    with record.open("w", encoding="utf-8", newline="") as stream:
        csv.writer(stream).writerows(rows[key] for key in sorted(rows))
    return module


def _validate_closure(
    snapshot: dict,
    host_version: str,
    roots=None,
) -> set[str]:
    """Validate installed metadata, using pip's already-resolved wheel set."""
    rows = {}
    for row in snapshot["distributions"]:
        if row["name"]:
            rows.setdefault(canonicalize_name(row["name"]), []).append(row)
    tags = set(snapshot["python"]["supported_tags"])
    if not tags:
        raise ValueError("Target Python requires packaging metadata/tags")
    pending = (
        [Requirement(f"qwenpaw[channels]=={host_version}")]
        if roots is None
        else list(roots)
    )
    visited = set()
    while pending:
        requirement = pending.pop()
        matches = rows.get(canonicalize_name(requirement.name), [])
        if len(matches) != 1:
            raise ValueError(
                f"Missing or duplicate dependency: {requirement.name}",
            )
        row = matches[0]
        if (
            row["editable"]
            or Version(row["version"]) not in requirement.specifier
        ):
            raise ValueError(f"Invalid dependency provider: {requirement}")
        wheel_tags = {
            str(tag)
            for line in row["wheel"].splitlines()
            if line.startswith("Tag:")
            for tag in parse_tag(line.removeprefix("Tag:").strip())
        }
        if not wheel_tags or not tags.intersection(wheel_tags):
            raise ValueError(
                f"Incompatible/missing wheel tags: {requirement.name}",
            )
        key = (
            canonicalize_name(requirement.name),
            frozenset(requirement.extras),
        )
        if key in visited:
            continue
        visited.add(key)
        for value in row["requires"]:
            child = Requirement(value)
            if child.marker is None or any(
                child.marker.evaluate(
                    {**snapshot["environment"], "extra": extra},
                )
                for extra in ({""} | set(requirement.extras))
            ):
                pending.append(child)
    return {name for name, _extras in visited}


def _write_sdk_catalog(index, modules, snapshot, version, staged):
    requirements = {name: [module] for name, module in modules.items()}
    plugins = {}
    owners = {}
    for row in json.loads(index.read_bytes())["plugins"]:
        plugin = row["plugin_id"]
        with zipfile.ZipFile(index.parent / row["filename"]) as archive:
            manifest = json.loads(archive.read(plugin + "/plugin.json"))
            descriptor = json.loads(
                archive.read(plugin + "/" + manifest["entry"]["descriptor"]),
            )
            owners[descriptor["channel_key"]] = plugin
            if descriptor["schema_version"] == 3:
                groups = manifest.get("optional_dependencies", {})
                lines = [
                    requirement
                    for group in descriptor["requires"]
                    for requirement in groups[group]
                ]
            else:
                lines = (
                    archive.read(plugin + "/requirements.txt")
                    .decode(
                        "utf-8-sig",
                    )
                    .splitlines()
                )
        chosen = set()
        for line in lines:
            declaration = line.partition("#")[0].strip()
            if not declaration:
                continue
            req = Requirement(declaration)
            if req.marker and not req.marker.evaluate(snapshot["environment"]):
                continue
            closure = _validate_closure(snapshot, version, [req])
            needed = {modules[name] for name in closure & modules.keys()}
            if needed:
                chosen.update(needed)
                name = canonicalize_name(req.name)
                requirements[name] = sorted(
                    needed | set(requirements.get(name, [])),
                )
        plugins[plugin] = sorted(chosen)
    catalog = {
        "environment": snapshot["environment"],
        "requirements": requirements,
        "owners": owners,
        "plugins": plugins,
    }
    (staged / "channel-sdks.json").write_text(
        json.dumps(catalog, sort_keys=True),
        encoding="utf-8",
    )


# Closed identity guards are kept together for auditability.
# pylint: disable=too-many-boolean-expressions
# Keep the closed index and identity guards auditable in one validation pass.
# pylint: disable-next=too-many-branches
def _validate_official_resources(site: Path, host_version: str) -> None:
    """Authenticate dormant sources without importing staged code or SDKs."""
    inventory_file = site / "qwenpaw/plugins/official_channel_catalog.py"
    tree = ast.parse(inventory_file.read_text(encoding="utf-8"))
    declarations = []
    for node in tree.body:
        if isinstance(node, ast.AnnAssign) and isinstance(
            node.target,
            ast.Name,
        ):
            if (
                node.target.id == "OFFICIAL_CHANNELS"
                and node.value is not None
            ):
                declarations.append(node.value)
        elif isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == "OFFICIAL_CHANNELS"
            for target in node.targets
        ):
            declarations.append(node.value)
    if len(declarations) != 1:
        raise ValueError("Bundled official inventory missing or ambiguous")
    inventory = ast.literal_eval(declarations[0])
    owners = {row["plugin_id"]: row["channel_key"] for row in inventory}
    if len(owners) != len(inventory):
        raise ValueError("Bundled official inventory duplicate owner")
    directory = site / "qwenpaw/official_channels"
    content = (directory / "index.json").read_bytes()
    if len(content) > 64 * 1024:
        raise ValueError("Bundled official index exceeds limits")
    data = json.loads(content)
    if (
        not isinstance(data, dict)
        or set(data) != {"schema_version", "host_version", "plugins"}
        or type(data["schema_version"]) is not int
        or data["schema_version"] != 1
        or data["host_version"] != host_version
        or not isinstance(data["plugins"], list)
        or any(not isinstance(row, dict) for row in data["plugins"])
        or [row.get("plugin_id") for row in data["plugins"]] != sorted(owners)
    ):
        raise ValueError("Bundled official index identity mismatch")
    for row in data["plugins"]:
        if set(row) != {
            "plugin_id",
            "version",
            "filename",
            "sha256",
            "descriptor_sha256",
            "requirements_sha256",
            "qwenpaw_version",
        }:
            raise ValueError("Bundled official index fields mismatch")
        filename = row["filename"]
        if (
            not isinstance(filename, str)
            or Path(filename).name != filename
            or any(char in filename for char in "\\:")
            or not filename.endswith(".zip")
        ):
            raise ValueError("Bundled official archive filename invalid")
        for field in ("sha256", "descriptor_sha256", "requirements_sha256"):
            value = row[field]
            if (
                not isinstance(value, str)
                or len(value) != 64
                or any(char not in "0123456789abcdef" for char in value)
            ):
                raise ValueError("Bundled official digest invalid")
        payload = (directory / filename).read_bytes()
        if (
            len(payload) > 64 * 1024 * 1024
            or hashlib.sha256(payload).hexdigest() != row["sha256"]
        ):
            raise ValueError("Bundled channel archive digest mismatch")
        _validate_official_archive(
            payload,
            row,
            owners[row["plugin_id"]],
            host_version,
        )
    if {path.name for path in directory.glob("*.zip")} != {
        row["filename"] for row in data["plugins"]
    }:
        raise ValueError("Unexpected official channel archive")


def _validate_official_archive(payload, row, channel_key, host_version):
    """Validate the closed manifest, descriptor and digest archive identity."""
    prefix = row["plugin_id"] + "/"
    with zipfile.ZipFile(io.BytesIO(payload)) as archive:
        names = set()
        for info in archive.infolist():
            relative = PurePosixPath(info.filename)
            if (
                not info.filename.startswith(prefix)
                or relative.is_absolute()
                or ".." in relative.parts
                or any(char in info.filename for char in "\\:")
                or stat.S_ISLNK(info.external_attr >> 16)
                or info.filename in names
            ):
                raise ValueError("Bundled official archive root invalid")
            names.add(info.filename)
        manifest_bytes = archive.read(prefix + "plugin.json")
        manifest = json.loads(manifest_bytes)
        entry = manifest.get("entry", {}).get("descriptor", "")
        if (
            manifest.get("id") != row["plugin_id"]
            or manifest.get("version") != row["version"]
            or manifest.get("type") != "channel"
            or manifest.get("qwenpaw_version") != row["qwenpaw_version"]
            or not isinstance(entry, str)
            or not entry
            or any(char in entry for char in "\\:")
            or any(part in {"", ".", ".."} for part in entry.split("/"))
        ):
            raise ValueError("Bundled official manifest identity mismatch")
        current = Version(host_version)
        if current.pre is not None:
            current = Version(current.base_version)
        minimum = manifest.get("qwenpaw_version", {}).get("min", "0")
        if current < Version(minimum):
            raise ValueError("Bundled official host version incompatible")
        descriptor_bytes = archive.read(prefix + entry)
        descriptor = json.loads(descriptor_bytes)
        version = descriptor.get("schema_version")
        if type(version) is not int or version not in (2, 3):
            raise ValueError("Bundled official channel schema unsupported")
        if version == 2:
            if descriptor.get("requirements_file") != "requirements.txt":
                raise ValueError(
                    "Bundled official channel requirements invalid",
                )
            requirements = archive.read(prefix + "requirements.txt")
        else:
            if not isinstance(descriptor.get("requires"), list):
                raise ValueError(
                    "Bundled official channel requirements invalid",
                )
            requirements = manifest_bytes
        if (
            descriptor.get("channel_key") != channel_key
            or descriptor.get("process_mode") != "runner_process"
            or descriptor.get("dependency_mode") != "shared"
            or hashlib.sha256(descriptor_bytes).hexdigest()
            != row["descriptor_sha256"]
            or hashlib.sha256(requirements).hexdigest()
            != row["requirements_sha256"]
        ):
            raise ValueError("Bundled official source identity mismatch")


# pylint: enable=too-many-boolean-expressions
def stage_channel_runtime(
    *,
    python: Path,
    wheel: Path,
    resource_dir: Path,
    wheelhouse: Path | None = None,
    python_runtime_release: str = "local-verification",
    check_public_sdks: bool = False,
) -> Path:
    """Return a validated runtime manifest; publish nothing on failure."""
    root = resource_dir.resolve(strict=True)
    python = python.parent.resolve(strict=True) / python.name
    python.resolve(strict=True).relative_to(root)
    executable = python.relative_to(root).as_posix()
    wheel = wheel.resolve(strict=True)
    name, version = _wheel_metadata(wheel)
    if name != "qwenpaw":
        raise ValueError("Expected a real qwenpaw host wheel")
    native = _snapshot(python)
    native_names = {
        canonicalize_name(row["name"])
        for row in native["distributions"]
        if row["name"]
    }
    if "qwenpaw" in native_names:
        raise ValueError("Target Python already contains a host distribution")
    destination = root / "binaries/channel-runtime"
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        raise ValueError("Channel runtime destination must be absent")
    staged = Path(
        tempfile.mkdtemp(prefix=".channel-runtime-", dir=destination.parent),
    )
    try:
        site = staged / "site"
        site.mkdir()
        _extract_wheel(wheel, site)
        artifacts = {}
        for artifact in _dependency_wheels(wheelhouse):
            dependency, _version = _wheel_metadata(artifact)
            if dependency in native_names or dependency == "qwenpaw":
                continue
            if dependency in artifacts:
                raise ValueError(f"Duplicate wheel provider: {dependency}")
            _extract_wheel(artifact, site)
            artifacts[dependency] = artifact
        snapshot = _snapshot(python, site)
        channels = _validate_closure(snapshot, version)
        index = site / "qwenpaw/official_channels/index.json"
        _validate_official_resources(site, version)
        core = _validate_closure(snapshot, version, [Requirement("qwenpaw")])
        modules = {}
        optional = (artifacts.keys() & channels) - core
        if not (site / "qwenpaw/plugins/channel_sdk_packs.py").is_file():
            # An older host wheel still expects ordinary installed providers.
            optional.clear()
        for dependency in sorted(optional):
            module = _compact_sdk(
                site,
                artifacts[dependency],
                dependency,
                check_public_sdks,
            )
            if module:
                modules[dependency] = module
        if modules:
            _write_sdk_catalog(index, modules, snapshot, version, staged)
        support = "binaries/channel-runtime/site"
        manifest = {
            "schema_version": 1,
            "host_version": version,
            "preset": "light",
            "python_executable": executable,
            "support_root": support,
            "dependency_paths": [support],
            "python": snapshot["python"],
            "python_runtime_release": python_runtime_release,
            "host_wheel_sha256": _digest(wheel),
            "official_index_sha256": _digest(index),
        }
        (staged / "runtime.json").write_text(
            json.dumps(manifest, indent=2) + "\n",
            encoding="utf-8",
        )
        staged.rename(destination)
        return destination / "runtime.json"
    finally:
        if staged.exists():
            shutil.rmtree(staged)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--python", required=True, type=Path)
    parser.add_argument("--wheel", required=True, type=Path)
    parser.add_argument("--resource-dir", required=True, type=Path)
    parser.add_argument("--wheelhouse", type=Path)
    parser.add_argument("--check-public-sdks", action="store_true")
    parser.add_argument(
        "--python-runtime-release",
        default="local-verification",
    )
    print(stage_channel_runtime(**vars(parser.parse_args())))


if __name__ == "__main__":
    main()
