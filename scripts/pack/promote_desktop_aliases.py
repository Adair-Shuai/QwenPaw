#!/usr/bin/env python3
"""Publish legacy desktop URLs as OSS symlinks to versioned packages."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

import oss2
from packaging.version import Version

DESKTOP_PREFIX = "files/apps/desktop/"
ARTIFACTS = (
    ("win-tauri", "Windows-updater.exe"),
    ("win-tauri", "Windows-portable.zip"),
    ("win-tauri", "Windows-setup.exe"),
    ("mac-tauri", "macOS.dmg"),
    ("mac-tauri", "macOS.zip"),
    ("mac-tauri", "macOS.app.tar.gz"),
)
INDEX_KEYS = (
    "metadata/qwenpaw-tauri-latest.json",
    "metadata/apps/desktop/index.json",
    "metadata/index.json",
)
PUBLIC = {"x-oss-object-acl": "public-read"}
MUTABLE = {**PUBLIC, "Cache-Control": "public, max-age=0, must-revalidate"}
MISSING = (oss2.exceptions.NoSuchKey, oss2.exceptions.NotFound)


def artifact_keys(version: str) -> tuple[str, ...]:
    return tuple(
        f"{DESKTOP_PREFIX}{platform}/UGSci-Tauri-{version}-{suffix}"
        for platform, suffix in ARTIFACTS
    )


def metadata_key(key: str) -> str:
    return f"metadata/{key.removeprefix('files/')}.json"


def symlink_target(bucket, key: str, head) -> str | None:
    if head.headers.get("x-oss-object-type") != "Symlink":
        return None
    return bucket.get_symlink(key).target_key


def put_link(bucket, key: str, target: str) -> None:
    # PutSymlink can replace the existing object and set its ACL in one call.
    bucket.put_symlink(target, key, headers=MUTABLE)
    if bucket.get_symlink(key).target_key != target:
        raise ValueError(f"OSS returned the wrong target for {key}")


def check_desktop_versions(backup: Path, candidate: str) -> None:
    """Compare the exact snapshot that would be restored on promotion failure."""
    newest = Version(candidate)
    updater, index = (backup / key for key in INDEX_KEYS[:2])
    if updater.is_file():
        wire = json.loads(updater.read_bytes())["version"]
        # Tauri carries a Python post release in SemVer build metadata.
        base, sep, post = wire.partition("+post.")
        current = Version(base)
        if sep:
            if not post.isdecimal():
                raise ValueError("Invalid desktop post release")
            prefix = current.public.split(".dev")[0]
            dev = f".dev{current.dev}" if current.dev is not None else ""
            current = Version(f"{prefix}.post{post}{dev}")
        if newest < current:
            raise ValueError(f"Desktop updater downgrade: {current} -> {newest}")
    if index.is_file():
        doc = json.loads(index.read_bytes())
        for platform in ("win-tauri", "mac-tauri"):
            key = doc["platforms"][platform]["latest"]
            current = Version(doc["files"][key]["version"])
            if newest < current:
                raise ValueError(f"Desktop index downgrade: {current} -> {newest}")


def snapshot(bucket, backup: Path) -> None:
    backup.mkdir(parents=True, exist_ok=True)
    aliases = artifact_keys("latest")
    objects = {}
    for key in (
        *aliases,
        *(metadata_key(key) for key in aliases),
        *INDEX_KEYS,
    ):
        try:
            head = bucket.head_object(key)
        except MISSING:
            objects[key] = None
            continue
        target = symlink_target(bucket, key, head)
        if target:
            if key in INDEX_KEYS:
                raise ValueError(f"Expected a JSON document at {key}")
            objects[key] = {"target": target}
            continue
        local = backup / key
        local.parent.mkdir(parents=True, exist_ok=True)
        bucket.get_object_to_file(key, str(local))
        objects[key] = {
            name: head.headers[name]
            for name in (
                "Content-Type",
                "Cache-Control",
                "Content-Disposition",
            )
            if name in head.headers
        }
    (backup / "snapshot.json").write_text(
        json.dumps(objects), encoding="utf-8"
    )


def restore(bucket, backup: Path) -> None:
    objects = json.loads(
        (backup / "snapshot.json").read_text(encoding="utf-8")
    )
    failed = []
    for key, previous in objects.items():
        try:
            if previous is None:
                bucket.delete_object(key)
            elif "target" in previous:
                put_link(bucket, key, previous["target"])
            else:
                oss2.resumable_upload(
                    bucket,
                    key,
                    str(backup / key),
                    headers={**PUBLIC, **previous},
                )
        except (oss2.exceptions.OssError, OSError, ValueError) as error:
            print(f"Could not restore {key}: {error}", flush=True)
            failed.append(key)
    if failed:
        raise RuntimeError(
            f"Desktop pointer rollback failed for {', '.join(failed)}"
        )


def verify_public_link(public_url: str, etag: str, size: int) -> None:
    request = Request(
        public_url,
        headers={"Range": "bytes=0-0", "Cache-Control": "no-cache"},
    )
    with urlopen(request, timeout=30) as response:
        if (
            response.status != 206
            or response.headers.get("Content-Range") != f"bytes 0-0/{size}"
            or response.headers.get("ETag", "").strip('"') != etag
            or len(response.read(2)) != 1
        ):
            raise ValueError(
                f"Public alias did not serve the versioned object: {public_url}"
            )


def alias_pairs(bucket, version: str, historical: bool = False):
    for alias, target in zip(artifact_keys("latest"), artifact_keys(version)):
        # Existing releases only have their offline ZIP and migration bridge.
        # A partially present standard download must still fail verification.
        if historical and target.endswith("-Windows-setup.exe"):
            for key in (alias, target, metadata_key(alias), metadata_key(target)):
                try:
                    bucket.head_object(key)
                    break
                except MISSING:
                    continue
            else:
                continue
        yield alias, target


def promote(bucket, version: str, public_base: str, historical: bool = False) -> None:
    for key, target in alias_pairs(bucket, version, historical):
        metadata = bucket.get_object(metadata_key(target)).read()
        doc = json.loads(metadata)
        head = bucket.head_object(target)
        expected_metadata = {
            "version": version,
            "url": f"/{target}",
            "filename": target.rsplit("/", 1)[-1],
            "size_bytes": head.content_length,
        }
        if (
            any(
                doc.get(field) != value
                for field, value in expected_metadata.items()
            )
            or head.headers.get("x-oss-object-type") == "Symlink"
            or not re.fullmatch(r"[a-f0-9]{64}", doc.get("sha256", ""))
        ):
            raise ValueError(
                f"Versioned desktop metadata mismatch for {target}"
            )
        put_link(bucket, key, target)
        public_url = (
            f"{public_base.rstrip('/')}/{key.removeprefix(DESKTOP_PREFIX)}"
        )
        verify_public_link(public_url, head.etag, head.content_length)
        # A client holding older metadata must still get the bytes it describes.
        alias_metadata = metadata_key(key)
        bucket.put_object(
            alias_metadata,
            metadata,
            headers={**MUTABLE, "Content-Type": "application/json"},
        )
        if bucket.get_object(alias_metadata).read() != metadata:
            raise ValueError(f"OSS readback failed for {alias_metadata}")
        print(f"{key} -> {target}", flush=True)


def protected_targets(bucket) -> set[str]:
    targets = set()
    for key in artifact_keys("latest"):
        try:
            head = bucket.head_object(key)
        except MISSING:
            continue
        target = symlink_target(bucket, key, head)
        if target:
            targets.add(target)

    indexes = {}
    for key in INDEX_KEYS[:2]:
        try:
            indexes[key] = json.loads(bucket.get_object(key).read())
        except MISSING:
            indexes[key] = {}
    updater, desktop = (indexes[key] for key in INDEX_KEYS[:2])
    active_downloads = [
        platform["url"] for platform in updater.get("platforms", {}).values()
    ]
    active_downloads.extend(
        desktop["files"][platform["latest"]]["url"]
        for platform in desktop.get("platforms", {}).values()
        if platform.get("latest")
    )
    for url in active_downloads:
        key = urlsplit(url).path.lstrip("/")
        if key.startswith(DESKTOP_PREFIX):
            targets.add(key)
    return targets | {metadata_key(target) for target in targets}


def current_alias_version(bucket, public_base: str) -> tuple[str, int]:
    manifest = json.loads(bucket.get_object(INDEX_KEYS[0]).read())
    version = str(Version(manifest["version"]))
    targets = artifact_keys(version)
    for platform, key in (
        ("windows-x86_64", targets[0]),
        ("darwin-aarch64", targets[-1]),
    ):
        signed = manifest["platforms"][platform]
        url = f"{public_base.rstrip('/')}/{key.removeprefix(DESKTOP_PREFIX)}"
        if signed["url"] != url or not signed["signature"]:
            raise ValueError(
                f"Current updater manifest target mismatch for {platform}"
            )

    duplicate_bytes = 0
    for alias, target in alias_pairs(bucket, version, historical=True):
        legacy = bucket.head_object(alias)
        versioned = bucket.head_object(target)
        if (
            not legacy.etag
            or legacy.etag != versioned.etag
            or legacy.content_length != versioned.content_length
        ):
            raise ValueError(
                f"Current alias does not match the immutable package: {alias}"
            )
        if symlink_target(bucket, alias, legacy) is None:
            duplicate_bytes += legacy.content_length
    return version, duplicate_bytes


def migrate_current(bucket, public_base: str, backup: Path) -> None:
    version, duplicate_bytes = current_alias_version(bucket, public_base)
    snapshot(bucket, backup)
    try:
        promote(bucket, version, public_base, historical=True)
    except Exception:
        restore(bucket, backup)
        raise
    print(
        f"Replaced {duplicate_bytes} bytes of duplicate desktop alias objects",
        flush=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    for name in ("snapshot", "restore"):
        sub = commands.add_parser(name)
        sub.add_argument("backup", type=Path)
        if name == "snapshot":
            sub.add_argument("--candidate")
    publish = commands.add_parser("promote")
    publish.add_argument("version")
    publish.add_argument("public_base")
    migrate = commands.add_parser("migrate-current")
    migrate.add_argument("public_base")
    migrate.add_argument("backup", type=Path)
    commands.add_parser("protected-targets")
    args = parser.parse_args()
    bucket = oss2.Bucket(
        oss2.Auth(
            os.environ["OSS_ACCESS_KEY_ID"],
            os.environ["OSS_ACCESS_KEY_SECRET"],
        ),
        os.environ["OSS_ENDPOINT"],
        os.environ["OSS_BUCKET"],
    )
    if args.command == "snapshot":
        snapshot(bucket, args.backup)
        if args.candidate:
            check_desktop_versions(args.backup, args.candidate)
    elif args.command == "restore":
        restore(bucket, args.backup)
    elif args.command == "promote":
        promote(bucket, args.version, args.public_base)
    elif args.command == "migrate-current":
        migrate_current(bucket, args.public_base, args.backup)
    else:
        print("\n".join(sorted(protected_targets(bucket))))


if __name__ == "__main__":
    main()
