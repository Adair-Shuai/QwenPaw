# -*- coding: utf-8 -*-
"""Build or audit the Windows first-install EXE against the checked offline ZIP."""

from __future__ import annotations

import argparse
import hashlib
import os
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
    for line in offline.read(MANIFEST).decode("utf-8-sig").splitlines():
        digest, name = line.split("  ", 1)
        if name in hashes or len(bytes.fromhex(digest)) != 32:
            raise ValueError(f"invalid digest or duplicate entry: {name}")
        hashes[name] = digest.lower()
        if name != OFFLINE_RUNTIME:
            lines.append(line)
    if (
        set(offline.namelist()) != set(hashes) | {MANIFEST}
        or len(offline.infolist()) != len(hashes) + 1
    ):
        raise ValueError("offline archive differs from its manifest")
    del hashes[OFFLINE_RUNTIME]
    return ("\n".join(lines) + "\n").encode(), hashes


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
        os.replace(output, exe)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--portable", required=True, type=Path)
    parser.add_argument("--exe", required=True, type=Path)
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()
    with zipfile.ZipFile(args.portable) as offline:
        (verify_standard if args.verify else build)(
            args.exe.resolve(),
            offline,
        )


if __name__ == "__main__":
    main()
