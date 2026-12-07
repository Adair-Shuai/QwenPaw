# -*- coding: utf-8 -*-
"""Identify the native host actually shipped in a desktop distribution."""

import argparse
import gzip
import hashlib
import json
import os
import plistlib
import re
import stat
import subprocess
import tarfile
import zipfile
from pathlib import Path, PurePosixPath

from component_host import published_host_fingerprint

MAC_PLIST = "UGSci.app/Contents/Info.plist"
MAC_BIN = "UGSci.app/Contents/MacOS"
WINDOWS_BIN = "payload/UGSci.exe"


def mac_executable(raw):
    name = plistlib.loads(raw).get("CFBundleExecutable")
    if (
        not isinstance(name, str)
        or name in {"", ".", ".."}
        or any(c in name for c in ("/", "\\", "\x00"))
    ):
        raise ValueError("Invalid CFBundleExecutable in archived Info.plist")
    return f"{MAC_BIN}/{name}"


def inspect_host(data, fingerprint, target):
    if target == "windows-x86_64":
        header = int.from_bytes(data[60:64], "little")
        native = (
            data[:2] == b"MZ"
            and data[header : header + 6] == b"PE\0\0\x64\x86"
        )
    else:
        # Little-endian Mach-O 64, followed by the target cputype.
        cpu = 0x100000C if target == "macos-aarch64" else 0x1000007
        native = data[:8] == bytes.fromhex("cf fa ed fe") + cpu.to_bytes(
            4,
            "little",
        )
    return {
        "sha256": hashlib.sha256(data).hexdigest(),
        "size": len(data),
        "matches": native and fingerprint.encode("ascii") in data,
    }


def zip_host(archive, target, fingerprint):
    with zipfile.ZipFile(archive) as handle:

        def read_member(name):
            entries = [
                item
                for item in handle.infolist()
                if PurePosixPath(item.filename).as_posix() == name
            ]
            if (
                len(entries) != 1
                or entries[0].is_dir()
                or stat.S_ISLNK(
                    entries[0].external_attr >> 16,
                )
            ):
                raise ValueError(
                    f"Expected one regular archive member: {name}",
                )
            return handle.read(entries[0])

        name = (
            WINDOWS_BIN
            if target == "windows-x86_64"
            else mac_executable(
                read_member(MAC_PLIST),
            )
        )
        return name, inspect_host(read_member(name), fingerprint, target)


def tar_host(archive, target, fingerprint):
    # The launcher may appear before Info.plist. Retain only small digests
    # for MacOS/ entries while the existing gzip integrity scan runs once.
    candidates = {}
    executable = None
    with (
        gzip.open(archive) as compressed,
        tarfile.open(fileobj=compressed, mode="r|") as handle,
    ):
        for entry in handle:
            path = PurePosixPath(entry.name)
            name = path.as_posix()
            if name != MAC_PLIST and path.parent.as_posix() != MAC_BIN:
                continue
            if (
                name == MAC_PLIST and executable is not None
            ) or name in candidates:
                raise ValueError(f"Duplicate archive member: {name}")
            if not entry.isfile():
                if name == MAC_PLIST:
                    raise ValueError(f"Invalid archive member: {name}")
                candidates[name] = None
                continue
            with handle.extractfile(entry) as stream:
                data = stream.read()
            if name == MAC_PLIST:
                executable = mac_executable(data)
            else:
                candidates[name] = inspect_host(data, fingerprint, target)
        # Verify the gzip trailer, even when the tar end markers came first.
        while compressed.read(1024 * 1024):
            pass
    if executable is None or not candidates.get(executable):
        raise ValueError(
            "Missing regular executable declared by archived Info.plist",
        )
    return executable, candidates[executable]


def verify(archive, target, fingerprint):
    if archive.suffix == ".zip":
        name, host = zip_host(archive, target, fingerprint)
    elif target.startswith("macos-") and archive.name.endswith(".app.tar.gz"):
        name, host = tar_host(archive, target, fingerprint)
    else:
        raise ValueError(
            f"Unsupported desktop archive for {target}: {archive}",
        )
    if not host["matches"]:
        raise ValueError(
            f"{archive.name}: {name} does not match {target} host {fingerprint}",
        )
    with archive.open("rb") as stream:
        archive_hash = hashlib.file_digest(stream, "sha256").hexdigest()
    return {
        "schema_version": 1,
        "platform": target,
        "host_fingerprint": fingerprint,
        "archive": archive.name,
        "archive_sha256": archive_hash,
        "executable": name,
        "executable_sha256": host["sha256"],
        "executable_size": host["size"],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--check-receipt", action="store_true")
    parser.add_argument(
        "--target",
        required=True,
        choices=[
            "windows-x86_64",
            "macos-aarch64",
            "macos-x86_64",
        ],
    )
    args = parser.parse_args()
    source = Path.cwd()
    expected = published_host_fingerprint(source)
    build_fingerprint = os.environ.get("QWENPAW_BUILD_HOST_FINGERPRINT")
    if not args.check_receipt and build_fingerprint != expected:
        raise ValueError(
            "Desktop host inputs changed after the initial checkout",
        )
    receipt = verify(args.archive, args.target, expected)
    output = args.archive.with_name(args.archive.name + ".host.json")
    if args.check_receipt:
        expected_commit = os.environ.get("QWENPAW_EXPECTED_DESKTOP_COMMIT")
        if expected_commit and not output.is_file():
            raise ValueError(
                f"Manual promotion requires a source receipt for {args.archive}",
            )
        if output.is_file():
            saved = json.loads(output.read_bytes())
            commit = saved.pop("source_commit", "")
            if expected_commit and commit != expected_commit:
                raise ValueError(
                    f"Desktop receipt source differs from published tag: {commit}",
                )
            if not re.fullmatch(r"[0-9a-f]{40}", commit) or saved != receipt:
                raise ValueError(
                    f"Verified host receipt differs from {args.archive}",
                )
        else:
            # Older build artifacts have no sidecar. The archive itself has
            # still been checked against the pinned release source above.
            print(
                f"Re-verified archived host without a receipt: {args.archive}",
            )
        return
    receipt["source_commit"] = subprocess.check_output(
        ["git", "rev-parse", "HEAD"],
        cwd=source,
        text=True,
    ).strip()
    output.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(
        f"Verified {receipt['executable']} in {args.archive}; receipt {output}",
    )


if __name__ == "__main__":
    main()
