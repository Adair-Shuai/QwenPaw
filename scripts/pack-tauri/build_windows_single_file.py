# -*- coding: utf-8 -*-
"""Build or audit the Windows first-install EXE against the checked offline ZIP."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from pathlib import Path
import subprocess
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
OFFLINE_RUNTIME = "payload/MicrosoftEdgeWebView2RuntimeInstallerX64.exe"
MANIFEST = "checksums.sha256"


def standard_manifest(
    offline: zipfile.ZipFile,
) -> tuple[bytes, dict[str, str]]:
    hashes = {}
    lines = []
    excluded = {OFFLINE_RUNTIME}
    pack_sizes = {}
    optional_pins = {}
    for line in offline.read(MANIFEST).decode("utf-8-sig").splitlines():
        digest, name = line.split("  ", 1)
        if name in hashes or len(bytes.fromhex(digest)) != 32:
            raise ValueError(f"invalid digest or duplicate entry: {name}")
        hashes[name] = digest.lower()
        pack = re.fullmatch(
            r"payload/binaries/channel-runtime/optional-sdks/([0-9a-f]{64})\.whl",
            name,
        )
        if pack:
            if pack[1] != hashes[name]:
                raise ValueError("optional channel SDK digest mismatch")
            with offline.open(name) as stream:
                checksum = hashlib.sha256()
                while block := stream.read(256 * 1024):
                    checksum.update(block)
                actual = checksum.hexdigest()
            if actual != pack[1]:
                raise ValueError("optional channel SDK content mismatch")
            pack_sizes[actual] = offline.getinfo(name).file_size
            excluded.add(name)
        elif re.fullmatch(
            r"payload/binaries/channel-runtime/site/[a-zA-Z_][\w]*/desktop-sdk\.json",
            name,
        ):
            pin = json.loads(offline.read(name))
            if pin["delivery"] == "optional-sdks":
                optional_pins[pin["sha256"]] = pin["size"]
        if name not in excluded:
            lines.append(line)
    if (
        set(offline.namelist()) != set(hashes) | {MANIFEST}
        or len(offline.infolist()) != len(hashes) + 1
    ):
        raise ValueError("offline archive differs from its manifest")
    if optional_pins != pack_sizes:
        raise ValueError(
            "optional channel SDK pins differ from offline payload",
        )
    for name in excluded:
        del hashes[name]
    return ("\n".join(lines) + "\n").encode(), hashes


def authenticode(exe: Path, *, verify_only: bool = False) -> None:
    command = [
        "powershell.exe",
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        str(HERE / "sign_windows_artifacts.ps1"),
        "-Paths",
        str(exe),
    ]
    if verify_only:
        command.append("-VerifyOnly")
    subprocess.run(command, check=True)


def verify_standard(exe: Path, offline: zipfile.ZipFile) -> None:
    manifest, hashes = standard_manifest(offline)
    with exe.open("rb") as stream:
        if stream.read(2) != b"MZ":
            raise ValueError("Windows executable header missing")
    with zipfile.ZipFile(exe) as archive:
        if (
            set(archive.namelist()) != set(hashes) | {MANIFEST}
            or len(archive.infolist()) != len(hashes) + 1
        ):
            raise ValueError(
                "single-file installer payload differs from offline ZIP",
            )
        if archive.read(MANIFEST) != manifest:
            raise ValueError(
                "single-file installer manifest differs from offline ZIP",
            )
        for name, expected in hashes.items():
            with archive.open(name) as stream:
                digest = hashlib.sha256()
                while chunk := stream.read(1024 * 1024):
                    digest.update(chunk)
                if digest.hexdigest() != expected:
                    raise ValueError(
                        f"single-file installer checksum mismatch: {name}",
                    )


def build(exe: Path, offline: zipfile.ZipFile) -> None:
    manifest, hashes = standard_manifest(offline)
    exe.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=exe.parent) as scratch:
        temp = Path(scratch)
        script = temp / "install.ps1"
        script.write_bytes(offline.read("install.ps1"))
        if (
            hashlib.sha256(script.read_bytes()).hexdigest()
            != hashes["install.ps1"]
        ):
            raise ValueError("installer script differs from offline manifest")
        pin = temp / "manifest.digest"
        pin.write_text(hashlib.sha256(manifest).hexdigest(), encoding="ascii")
        output = temp / "Setup.exe"
        compiler = (
            Path(os.environ["WINDIR"])
            / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
        )
        subprocess.run(
            [
                str(compiler),
                "/nologo",
                "/codepage:65001",
                "/optimize+",
                "/target:winexe",
                "/platform:x64",
                "/define:SINGLE_FILE",
                f"/out:{output}",
                f"/resource:{script},UGSci.Install.ps1",
                f"/resource:{pin},UGSci.ManifestDigest",
                f"/win32manifest:{HERE / 'windows_portable_setup.manifest'}",
                f"/win32icon:{HERE.parent / 'pack/assets/icon.ico'}",
                "/reference:System.Windows.Forms.dll",
                "/reference:System.Drawing.dll",
                "/reference:System.IO.Compression.dll",
                "/reference:System.IO.Compression.FileSystem.dll",
                str(HERE / "windows_portable_bootstrap.cs"),
                str(HERE / "windows_installer_style.cs"),
                str(HERE / "windows_single_file_setup.cs"),
            ],
            check=True,
        )
        # Append to the PE so ZIP64 offsets address the real executable stream.
        with zipfile.ZipFile(
            output,
            "a",
            zipfile.ZIP_DEFLATED,
            compresslevel=9,
        ) as archive:
            archive.writestr(MANIFEST, manifest)
            for name in hashes:
                with offline.open(name) as src, archive.open(name, "w") as dst:
                    while chunk := src.read(1024 * 1024):
                        dst.write(chunk)
        verify_standard(output, offline)
        # Authenticode appends the certificate table after the ZIP directory.
        # Ensure the final signed installer still exposes every original byte.
        authenticode(output)
        if os.environ.get("UGSCI_WINDOWS_SIGNING_THUMBPRINT"):
            verify_standard(output, offline)
        os.replace(output, exe)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--portable", required=True, type=Path)
    parser.add_argument("--exe", required=True, type=Path)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    if args.verify and (
        os.environ.get("UGSCI_WINDOWS_SIGNING_THUMBPRINT")
        or os.environ.get("QWENPAW_REQUIRE_PLATFORM_SIGNING", "").lower()
        in ("1", "true", "yes")
    ):
        authenticode(args.exe.resolve(), verify_only=True)
    with zipfile.ZipFile(args.portable) as offline:
        (verify_standard if args.verify else build)(
            args.exe.resolve(),
            offline,
        )


if __name__ == "__main__":
    main()
