"""On-demand, read-only public Ocean metadata. No vendor binaries are distributed."""

import os
import subprocess
import tempfile
from collections import Counter
from functools import lru_cache
from pathlib import Path
from threading import Lock

from .client import failure

_LOCK = Lock()


def _public():
    root = os.environ.get(
        "UGSCI_PETREL_ROOT", r"C:\Program Files\Schlumberger\Petrel 2022"
    )
    return Path(root) / "Public"


@lru_cache(maxsize=1)
def _read(public, fingerprint):
    del fingerprint
    compiler = (
        Path(os.environ.get("WINDIR", r"C:\Windows"))
        / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
    )
    source = Path(__file__).with_name("OceanIndex.cs")
    with tempfile.TemporaryDirectory(prefix="petrel-index-") as tmp:
        exe = Path(tmp) / "OceanIndex.exe"
        tab = Path(tmp) / "index.tsv"
        kwargs = {
            "cwd": tmp,
            "env": {**os.environ, "TMP": tmp, "TEMP": tmp},
            "capture_output": True,
            "timeout": 90,
            "creationflags": getattr(subprocess, "CREATE_NO_WINDOW", 0),
        }
        subprocess.run(
            [
                str(compiler),
                "/nologo",
                "/platform:x64",
                "/warnaserror+",
                f"/out:{exe}",
                str(source),
            ],
            check=True,
            **kwargs,
        )
        result = subprocess.run([str(exe), str(public), str(tab)], check=True, **kwargs)
        rows = [
            tuple(line.split("\t", 3))
            for line in tab.read_text(encoding="utf-8-sig").splitlines()
        ]
        notes = result.stderr.decode(errors="replace").splitlines()
        return rows, notes


def _filter(rows, query, assembly, offset, limit):
    name = assembly.casefold().removesuffix(".dll")
    keys = query.strip().casefold().split()
    counts = Counter()
    versions = {}
    hits = []
    for asm, t, k, s in rows:
        if name and asm.casefold() != name:
            continue
        if k == "Assembly":
            versions[asm] = s
            continue
        counts[k] += 1
        if not keys:
            continue
        line = f"{t} {s}".casefold()
        if all(key in line for key in keys):
            rank = (t.rsplit(".", 1)[-1].casefold() not in keys, k != "Type", t)
            hits.append((rank, {"assembly": asm, "type": t, "kind": k, "signature": s}))
    hits.sort(key=lambda h: h[0])
    return {
        "assemblies": versions,
        "counts": dict(counts),
        "total": len(hits),
        "offset": offset,
        "has_more": len(hits) > offset + limit,
        "items": [row for _, row in hits[offset : offset + limit]],
    }


def search(query, assembly, offset, limit):
    if (
        not isinstance(query, str)
        or len(query) > 200
        or len(query.split()) > 12
        or not isinstance(assembly, str)
        or len(assembly) > 160
        or type(offset) is not int
        or offset < 0
        or type(limit) is not int
        or not 1 <= limit <= 100
    ):
        return failure(
            "INVALID_ARGUMENT",
            "搜索至多 12 个词，offset 非负，limit 为 1 至 100",
            "query",
        )
    public = _public()
    if not (public / "Slb.Ocean.Petrel.dll").is_file():
        return failure(
            "OCEAN_NOT_FOUND",
            "检查 UGSCI_PETREL_ROOT 指向含 Public 子目录的安装目录",
            str(public),
        )
    try:
        with _LOCK:
            files = tuple(
                sorted(
                    (f.name, f.stat().st_mtime_ns, f.stat().st_size)
                    for f in public.glob("Slb.Ocean*.dll")
                )
            )
            rows, notes = _read(public, files)
        result = _filter(rows, query, assembly, offset, limit)
    except subprocess.CalledProcessError as exc:
        diagnostic = (exc.stdout or exc.stderr or b"").decode(errors="replace")[:1024]
        return failure("CATALOG_FAILED", diagnostic or str(exc), str(public))
    except (OSError, subprocess.SubprocessError, ValueError) as exc:
        return failure("CATALOG_FAILED", str(exc), str(public))
    if assembly and not result["assemblies"]:
        return failure(
            "ASSEMBLY_NOT_FOUND", "请清空程序集名称，查询可用目录。", assembly
        )
    if not assembly and not result["counts"]:
        return failure(
            "CATALOG_FAILED", "未读取到公开类型", str(public), warnings=notes[:5]
        )
    result.update(
        {
            "public": str(public),
            "declarations_only": True,
            "complete": not notes,
            "warning_count": len(notes),
            "warnings": notes[:5],
        }
    )
    return {"ok": True, "result": result}
