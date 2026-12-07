# -*- coding: utf-8 -*-
"""Stage a Python/console hotfix on the target desktop's signed backend tree."""

from __future__ import annotations

import argparse
import base64
import csv
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

from packaging.version import Version

from component_host import host_fingerprint, published_host_fingerprint
from prepare_component_base import prepare_base
from stage_desktop_components import (
    backend_release_version,
    describe_component,
)

# These inputs define the installed distribution and its shared dependencies.
# Rebuilding that distribution from its target Desktop Build remains available.
BUILD_INPUTS = {
    "pyproject.toml",
    "setup.cfg",
    "setup.py",
    "MANIFEST.in",
    "requirements-desktop.in",
    "requirements-desktop.lock",
    "src/qwenpaw/__version__.py",
}


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args])


def revision(repo):
    return git(repo, "rev-parse", "HEAD").decode().strip()


def replace_console(repo, backend):
    npm = shutil.which("npm")
    if npm is None:
        raise ValueError("npm is required to build the changed console")
    console = repo / "console"
    subprocess.run([npm, "ci"], cwd=console, check=True)
    subprocess.run(
        [npm, "run", "build:tauri-bootstrap"],
        cwd=console,
        check=True,
    )
    subprocess.run([npm, "run", "build:prod"], cwd=console, check=True)
    dist = console / "dist"
    if not (dist / "index.html").is_file() or not any(
        (dist / "assets").glob("*.js"),
    ):
        raise ValueError(
            "console build did not produce index.html and JS assets",
        )
    if any(path.is_symlink() for path in dist.rglob("*")):
        raise ValueError("unexpected link in console build")
    target = backend / "qwenpaw/console"
    shutil.rmtree(target)
    shutil.copytree(dist, target)


def update_record(backend, changed, console_changed):
    (record,) = backend.glob("qwenpaw-*.dist-info/RECORD")
    with record.open(encoding="utf-8", newline="") as stream:
        rows = [
            row
            for row in csv.reader(stream)
            if row[0] not in changed
            and not (console_changed and row[0].startswith("qwenpaw/console/"))
        ]
    if console_changed:
        changed.update(
            p.relative_to(backend).as_posix()
            for p in (backend / "qwenpaw/console").rglob("*")
            if p.is_file()
        )
    for name in sorted(changed):
        path = backend / name
        if path.is_file():
            digest = base64.urlsafe_b64encode(
                hashlib.sha256(path.read_bytes()).digest(),
            )
            rows.append(
                [
                    name,
                    "sha256=" + digest.rstrip(b"=").decode(),
                    str(path.stat().st_size),
                ],
            )
    with record.open("w", encoding="utf-8", newline="") as stream:
        csv.writer(stream, lineterminator="\n").writerows(rows)


# Keep staging and metadata verification together for the signed backend.
# pylint: disable-next=too-many-branches,too-many-statements
def stage_changes(repo, desktop, backend, version):
    descriptor_path = backend / "component.json"
    descriptor = json.loads(descriptor_path.read_bytes())
    if (
        descriptor["id"] != "backend"
        or descriptor["install_scope"] != "desktop-runtime"
    ):
        raise ValueError("expected the signed desktop backend layer")
    if backend_release_version(version) <= Version(descriptor["version"]):
        raise ValueError(
            "backend version must advance the published component",
        )
    meta_path = backend / ".ugsci-component.json"
    metadata = json.loads(meta_path.read_bytes())
    desktop_rev = revision(desktop)
    base = metadata.get("backendSourceCommit", desktop_rev)
    if not re.fullmatch(r"[0-9a-f]{40}", base):
        raise ValueError("invalid signed backend source commit")
    for parent, child in [(desktop_rev, base), (base, "HEAD")]:
        subprocess.run(
            [
                "git",
                "-C",
                str(repo),
                "merge-base",
                "--is-ancestor",
                parent,
                child,
            ],
            check=True,
        )
    if published_host_fingerprint(desktop) != host_fingerprint(repo):
        raise ValueError(
            "desktop host changed; publish the native release first",
        )
    lock = git(repo, "show", "HEAD:requirements-desktop.lock").replace(
        b"\r\n",
        b"\n",
    )
    if metadata["desktopRequirementsSha256"] not in {
        hashlib.sha256(form).hexdigest()
        for form in (lock, lock.replace(b"\n", b"\r\n"))
    }:
        raise ValueError(
            "published dependency lock differs from backend source",
        )
    changed = set()
    console_changed = False
    diff = git(repo, "diff", "--no-renames", "--name-only", "-z", base, "HEAD")
    for name in diff.decode().split("\0"):
        if name in BUILD_INPUTS:
            raise ValueError(f"backend distribution input changed: {name}")
        if name.startswith("console/") and not name.startswith(
            "console/src-tauri/",
        ):
            console_changed = True
        if not name.startswith("src/qwenpaw/"):
            continue
        relative = name.removeprefix("src/")
        if relative.startswith(
            ("qwenpaw/plugins_bundle/", "qwenpaw/console/"),
        ):
            continue  # Separately built plugin mirrors and generated assets.
        if not name.endswith(".py"):
            raise ValueError(
                f"non-Python backend payload changed: {name}; use a Desktop Build",
            )
        dest = backend / relative
        original = git(repo, "ls-tree", base, "--", name)
        if original:
            old_bytes = git(repo, "show", f"{base}:{name}")
            if not dest.is_file() or dest.read_bytes().replace(
                b"\r\n",
                b"\n",
            ) != old_bytes.replace(b"\r\n", b"\n"):
                raise ValueError(
                    f"published backend differs from source baseline: {name}",
                )
        elif dest.exists():
            raise ValueError(
                f"new module would overwrite an existing backend file: {name}",
            )
        entry = git(repo, "ls-tree", "HEAD", "--", name)
        if not entry:
            dest.unlink()
        else:
            if entry.split()[0] not in {b"100644", b"100755"}:
                raise ValueError(
                    f"unexpected Git mode for Python module: {name}",
                )
            data = git(repo, "show", f"HEAD:{name}")
            compile(data, name, "exec")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
            dest.chmod(int(entry.split()[0], 8) & 0o777)
        changed.add(relative)
    if not changed and not console_changed:
        raise ValueError(
            "no backend Python or console changes relative to published source",
        )
    if console_changed:
        replace_console(repo, backend)
    update_record(backend, changed, console_changed)
    metadata["backendSourceCommit"] = revision(repo)
    metadata["backendVersion"] = str(Version(version))
    meta_path.write_text(
        json.dumps(metadata, sort_keys=True, indent=2) + "\n",
        encoding="utf-8",
    )
    descriptor = describe_component(
        backend,
        "backend",
        {
            "path": descriptor["active_path"],
            "kind": descriptor["kind"],
            "version": version,
        },
        version,
    )
    descriptor_path.write_text(
        json.dumps(descriptor, sort_keys=True, indent=2) + "\n",
        encoding="utf-8",
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, required=True)
    parser.add_argument("--desktop-source", type=Path, required=True)
    parser.add_argument("--target", required=True)
    parser.add_argument("--pointer-url", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--version", required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(exist_ok=True, parents=True)
    if any(output.iterdir()):
        raise ValueError("backend staging requires an empty output directory")
    with tempfile.TemporaryDirectory(dir=output.parent) as temporary:
        temp = Path(temporary)
        selection = temp / "selection" / "backend"
        selection.mkdir(parents=True)
        (selection / "component.json").write_text(
            json.dumps(
                {
                    "schema_version": 1,
                    "id": "backend",
                    "version": args.version,
                },
            ),
        )
        prepare_base(
            selection.parent,
            temp / "verified",
            manifest_url=args.pointer_url,
            public_key_b64=os.environ["COMPONENT_SIGNING_PUBLIC_KEY"],
            expected_target=args.target,
            allow_missing=False,
        )
        backend = temp / "verified/backend"
        stage_changes(
            args.repo.resolve(),
            args.desktop_source.resolve(),
            backend,
            args.version,
        )
        backend.rename(output / "backend")


if __name__ == "__main__":
    main()
