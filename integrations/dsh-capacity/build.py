"""Build the standalone DSH extension from the active PawApp sources on Windows x64."""
import hashlib
import importlib.metadata as md
import json
from pathlib import Path
import shutil
import subprocess
import sys
from zipfile import ZipFile, ZIP_DEFLATED

SRC = Path(__file__).resolve().parent
ROOT = SRC.parents[1]
APP = ROOT / "plugins/apps/storage-capacity"
CACHE = ROOT / ".codex-tmp/capacity-build"
OUT = ROOT / "dist/UGSci-Capacity-DSH-1.0.0-win64.zip"
EMBED = CACHE / "python.zip"
EMBED_SHA = "009d6bf7e3b2ddca3d784fa09f90fe54336d5b60f0e0f305c37f400bf83cfd3b"
DEPS = """fastapi starlette pydantic pydantic-core annotated-types typing-inspection
typing-extensions annotated-doc anyio idna sniffio uvicorn click h11 colorama
python-multipart pypdf openpyxl et-xmlfile python-docx lxml PyYAML""".split()


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def runtime(dest):
    if sys.version_info[:2] != (3,11) or sha(EMBED) != EMBED_SHA:
        raise RuntimeError("Expected official Python 3.11.9 embeddable Windows x64 ZIP and 3.11 build environment")
    with ZipFile(EMBED) as archive:
        archive.extractall(dest)
    (dest/"python311._pth").write_text("python311.zip\n.\npackages\n..\n",encoding="ascii")
    deps = dest / "packages"
    for name in DEPS:
        dist = md.distribution(name)
        prefix = Path(sys.prefix)
        if name == "PyYAML" and not Path(dist.locate_file("yaml/__init__.py")).is_file():
            prefix = Path(sys.base_prefix)
            dist = next(md.distributions(name=name, path=[str(prefix/"Lib/site-packages")]))
        for item in dist.files:
            if any(x.lower() in ("..","__pycache__","tests","test") for x in item.parts):
                continue
            if item.suffix in (".pyc",".pdb",".pyo") or item.name in ("direct_url.json","RECORD","REQUESTED"):
                continue
            path = Path(dist.locate_file(item))
            if not path.is_file() or not path.resolve().is_relative_to(prefix.resolve()):
                raise ValueError(str(path))
            (deps / item).parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(path, deps / item)


def backend(dest):
    dest.mkdir()
    for stem in ("__init__","assistant","catalog","intake","methods","reports","workbench","workflow"):
        shutil.copyfile(APP/"backend"/(stem+".py"),dest/(stem+".py"))
    shutil.copyfile(SRC/"bridge.py",dest/"bridge.py")
    s=(APP/"backend/service.py").read_text(encoding="utf8")
    a=s.index("from qwenpaw.constant")
    b=s.index("from .catalog",a)
    s=s[:a]+"from .bridge import WORKING_DIR, get_scoped_ctx\n\n"+s[b:]
    a=s.index("def scope(")
    b=s.index("def folder(",a)
    s=s[:a]+'def scope():\n    return ROOT / "local"\n\n\n'+s[b:]
    for msg in ("评估助手未完成请求", "库存评价智能体未完成审查"):
        start=s.index("except Exception as exc:",s.rindex("try:",0,s.index(msg)))
        spaces=" "*(start-s.rindex("\n",0,start)-1)
        s=s[:start]+"except HTTPException:\n"+spaces+"    raise\n"+spaces+s[start:]
    for wording in ("Inventory-agent 和模型配置", "Inventory-agent 与模型配置"):
        s=s.replace(wording, "DSH 默认模型及登录状态")
    if "qwenpaw." in s:
        raise RuntimeError("Unexpected host dependency")
    (dest/"service.py").write_text(s,encoding="utf8")


def build():
    import tempfile
    OUT.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=CACHE) as folder:
        stage = Path(folder)
        payload = stage / "payload"
        payload.mkdir()
        backend(payload/"backend")
        runtime(payload/"runtime")
        for f in ("host.mjs","inventory.md","worker.py","index.html"):
            shutil.copyfile(SRC/f,payload/f)
        subprocess.run(["node",str(SRC/"bundle.mjs"),str(payload)],check=True)
        for f in ("install.py","README.md"):
            shutil.copyfile(SRC/f,stage/f)
        for action in ("Install","Uninstall"):
            flag="--uninstall" if action=="Uninstall" else ""
            (stage/(action+".cmd")).write_bytes((
                '@echo off\r\nsetlocal\r\nchcp 65001 >nul\r\n'
                '"%~dp0payload\\runtime\\python.exe" -X utf8 -B "%~dp0install.py" '+flag+' %*\r\n'
                'set "rc=%errorlevel%"\r\nif "%~1"=="" pause\r\nexit /b %rc%\r\n'
            ).encode())
        files={p.relative_to(payload).as_posix():sha(p) for p in sorted(payload.rglob("*")) if p.is_file()}
        (stage/"manifest.json").write_text(json.dumps(files,sort_keys=True,indent=1),encoding="utf8")
        with ZipFile(OUT,"w",ZIP_DEFLATED,compresslevel=6) as z:
            for p in sorted(stage.rglob("*")):
                if p.is_file():
                    z.write(p,p.relative_to(stage).as_posix())
    with ZipFile(OUT) as z:
        assert z.testzip() is None
        assert {p for p in z.namelist() if p.startswith("payload/")} == {"payload/"+p for p in files}
        for path,digest in files.items():
            data=z.read("payload/"+path)
            assert hashlib.sha256(data).hexdigest()==digest
            assert not any(x in path.lower() for x in ["visualization/data","credentials.yaml","history.db","sessions/","__pycache__","agent.json"])
            if path.endswith((".py",".js",".mjs",".json",".md",".txt")):
                assert b"C:\\Users\\shuai" not in data, path
    print(OUT,OUT.stat().st_size,sha(OUT))


if __name__=="__main__":
    build()
