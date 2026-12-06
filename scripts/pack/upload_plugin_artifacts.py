#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Publish every indexed plugin ZIP, preserving immutable object contents."""

from __future__ import annotations

import argparse
import filecmp
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import tempfile
import zipfile
from urllib.parse import urlsplit


def _check_archive_identity(source, relative, row, reject_apps, expected_ids):
    if reject_apps and relative.parts[0] == "apps":
        raise ValueError("Applications require an independent release")
    with zipfile.ZipFile(source) as archive:
        manifest = json.loads(
            archive.read(f"{row['plugin_id']}/plugin.json"),
        )
    if expected_ids is not None and (
        relative.parent.name != row["plugin_id"]
        or relative.name != f"{row['plugin_id']}-{row['version']}.zip"
    ):
        raise ValueError(
            f"Plugin artifact path differs from its identity: {relative}"
        )
    if (
        manifest.get("id") != row["plugin_id"]
        or manifest.get("version") != row["version"]
    ):
        raise ValueError(
            f"Plugin manifest identity differs from index: {relative}"
        )
    if reject_apps and manifest.get("type") == "app":
        raise ValueError("Applications require an independent release")


def artifact_plan(
    root: Path,
    *,
    reject_apps: bool = False,
    expected_ids: set[str] | None = None,
) -> list[tuple[Path, str]]:
    """Require a complete index-to-artifact mapping before touching OSS."""
    root = root.resolve(strict=True)
    index = json.loads((root / "index.json").read_text("utf-8"))
    files = index.get("files")
    if not isinstance(files, dict) or not files:
        raise ValueError("Plugin index must contain release artifacts")
    if expected_ids is not None:
        actual_ids = [row["plugin_id"] for row in files.values()]
        if sorted(actual_ids) != sorted(expected_ids):
            raise ValueError(
                f"Expected release IDs {sorted(expected_ids)}, got {sorted(actual_ids)}"
            )
    plan = {}
    for row in files.values():
        parsed = urlsplit(row["url"])
        prefix = "/files/plugins/"
        relative = PurePosixPath(parsed.path.removeprefix(prefix))
        unsafe_url = any(
            (
                parsed.scheme,
                parsed.netloc,
                parsed.query,
                parsed.fragment,
                not parsed.path.startswith(prefix),
                relative.is_absolute(),
                ".." in relative.parts,
                any(char in relative.as_posix() for char in "\\:%"),
                relative.suffix != ".zip",
                row["filename"] != relative.name,
            ),
        )
        if unsafe_url:
            raise ValueError(f"Unsafe plugin artifact URL: {row['url']}")
        source = root.joinpath(*relative.parts)
        if (
            not source.is_file()
            or not source.resolve().is_relative_to(root)
            or source.is_symlink()
        ):
            raise ValueError(f"Indexed plugin artifact is missing: {relative}")
        with source.open("rb") as stream:
            digest = hashlib.file_digest(stream, "sha256").hexdigest()
        if digest != row["sha256"] or source.stat().st_size != row["size_bytes"]:
            raise ValueError(f"Indexed plugin artifact differs: {relative}")
        if reject_apps or expected_ids is not None:
            _check_archive_identity(source, relative, row, reject_apps, expected_ids)
        key = relative.as_posix()
        if key in plan:
            raise ValueError(f"Duplicate plugin artifact URL: {key}")
        plan[key] = source
    actual = {path.relative_to(root).as_posix() for path in root.rglob("*.zip")}
    if actual != plan.keys():
        raise ValueError("Plugin ZIP inventory differs from release index")
    return [(source, key) for key, source in sorted(plan.items())]


def _oss(arguments: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["ossutil", *arguments],
        capture_output=True,
        text=True,
        check=False,
    )


def _sdk_command(bucket_name: str):
    from check_plugin_versions import CatalogStore

    store = CatalogStore(bucket_name)
    prefix = f"oss://{bucket_name}/"

    def run(arguments):
        operation, source, *rest = arguments
        try:
            if source.startswith(prefix):
                key = source[len(prefix):]
                if operation == "stat":
                    if not store.bucket.object_exists(key):
                        return subprocess.CompletedProcess(arguments, 1, "", "NoSuchKey")
                elif operation == "cp" and len(rest) == 1:
                    store.bucket.get_object_to_file(key, rest[0])
                else:
                    raise ValueError("Invalid immutable object operation")
            else:
                destination = rest[0]
                if operation != "cp" or not destination.startswith(prefix):
                    raise ValueError("Invalid immutable upload destination")
                store.bucket.put_object_from_file(
                    destination[len(prefix):],
                    source,
                    headers={
                        "x-oss-forbid-overwrite": "true",
                        "x-oss-object-acl": "public-read",
                        "Cache-Control": "public, max-age=31536000, immutable",
                    },
                )
        except store.oss.exceptions.NoSuchKey:
            return subprocess.CompletedProcess(arguments, 1, "", "NoSuchKey")
        return subprocess.CompletedProcess(arguments, 0, "", "")

    return run


def _copy(source: str, destination: str, *, run, upload: bool = False) -> None:
    command = ["cp", source, destination]
    if upload:
        command.extend(
            [
                "--acl",
                "public-read",
                "--meta",
                "x-oss-forbid-overwrite:true#"
                "Cache-Control:public, max-age=31536000, immutable",
            ],
        )
    result = run(command)
    if result.returncode:
        raise RuntimeError(result.stdout + result.stderr)


def upload_artifacts(
    root: Path,
    bucket: str,
    *,
    sdk: bool = False,
    preflight_only: bool = False,
    reject_apps: bool = False,
    expected_ids: set[str] | None = None,
) -> None:
    """Validate immutable objects and optionally upload new archives."""
    plan = artifact_plan(root, reject_apps=reject_apps, expected_ids=expected_ids)
    run = _sdk_command(bucket) if sdk else _oss
    existing, conflicts = set(), []
    with tempfile.TemporaryDirectory(prefix="qwenpaw-plugin-upload-") as work:
        for index, (source, relative) in enumerate(plan):
            uri = f"oss://{bucket}/files/plugins/{relative}"
            result = run(["stat", uri])
            if result.returncode == 0:
                remote = Path(work) / str(index)
                _copy(uri, str(remote), run=run)
                if not filecmp.cmp(source, remote, shallow=False):
                    conflicts.append(relative)
                existing.add(relative)
            elif not re.search(
                r"StatusCode.?[:=]? ?404|NoSuchKey|ObjectNotExist",
                result.stdout + result.stderr,
                re.IGNORECASE,
            ):
                raise RuntimeError(result.stdout + result.stderr)
        if conflicts:
            raise ValueError(
                "Plugin content changed without a version bump: "
                + ", ".join(conflicts),
            )
        if preflight_only:
            print(
                f"Verified {len(plan)} plugin versions "
                "against immutable OSS objects",
            )
            return
        for index, (source, relative) in enumerate(plan):
            if relative in existing:
                print(f"Reusing unchanged immutable plugin: {relative}")
                continue
            uri = f"oss://{bucket}/files/plugins/{relative}"
            _copy(str(source), uri, run=run, upload=True)
            remote = Path(work) / f"uploaded-{index}"
            _copy(uri, str(remote), run=run)
            if not filecmp.cmp(source, remote, shallow=False):
                raise ValueError(f"Remote plugin verification failed: {uri}")
            print(f"Published and verified plugin: {relative}")


def check_candidate_versions(candidates, current_rows):
    from packaging.version import Version

    for key, row in candidates.items():
        for other in current_rows:
            if other.get("plugin_id") != row["plugin_id"]:
                continue
            if Version(other["version"]) > Version(row["version"]):
                raise ValueError(f"{key}: newer version already published")
            if Version(other["version"]) == Version(row["version"]) and (
                row["sha256"],
                row["url"],
            ) != (other["sha256"], other["url"]):
                raise ValueError(f"{key}: published version identity differs")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path("dist/plugins"))
    parser.add_argument("--bucket", required=True)
    parser.add_argument(
        "--current-catalog", action="store_true",
        help="Reject outdated candidates before publishing",
    )
    parser.add_argument("--sdk", action="store_true")
    parser.add_argument("--reject-apps", action="store_true")
    parser.add_argument(
        "--expect-id", action="append", help="Exact set of selected plugin IDs"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--preflight", action="store_true")
    args = parser.parse_args()
    expected = set(args.expect_id) if args.expect_id else None
    if args.check:
        count = len(
            artifact_plan(
                args.root, reject_apps=args.reject_apps, expected_ids=expected
            )
        )
        if args.current_catalog:
            from check_plugin_versions import CatalogStore

            raw = CatalogStore(args.bucket).read("metadata/plugins/index.json")
            current = json.loads(raw).get("files", {}) if raw is not None else {}
            candidates = json.loads((args.root / "index.json").read_bytes())["files"]
            check_candidate_versions(candidates, current.values())
        print(f"Validated {count} indexed plugin ZIPs")
    else:
        upload_artifacts(
            args.root,
            args.bucket,
            sdk=args.sdk,
            preflight_only=args.preflight,
            reject_apps=args.reject_apps,
            expected_ids=expected,
        )


if __name__ == "__main__":
    main()
