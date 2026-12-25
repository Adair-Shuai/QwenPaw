"""Build an installable DSH Plugin Manager directory ZIP from the offline runtime."""
import hashlib
import json
import tempfile
import subprocess
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

from install import bundle_patch, check_tree

HERE = Path(__file__).resolve().parent
DIST = HERE.parents[1]/"dist"
NAME = "dsh-plugin-ugsci-capacity"
VERSION = "1.1.0"
OUT = DIST / f"UGSci-Capacity-Plugin-{VERSION}-win64.zip"
TITLE = "UGSci 库容评估"
DESCRIPTION = "从侧栏打开库容评估，整理项目资料、计算工作气量并导出报告。包含库容评估智能体，适用于 Windows x64。"
README = """# UGSci 库容评估

适用于 Windows x64 的 DeepSeek Harness 桌面端，基于 0.3.0-rc.1 验证。

## 安装与使用

1. 将整个目录解压到固定位置。打开 DSH 插件页，选择添加插件，输入含 package.json 的本地目录路径。安装完成后保留目录。已使用 1.0.0 脚本安装的用户先用旧版 Uninstall.cmd 解除旧配置，保留项目。
2. 从 DSH 左侧「库容评估」打开主面板。入口隐藏时请在「更多」中查找。也可在库容评估模式中输入“打开工作台”。工作台仅供本机 DSH 所有者使用。
3. 新建评估，按步骤导入和复核资料，运行计算并导出报告。聊天中的计算只使用对话提供的参数，不会改写项目。
4. 评估助手和方法审查会将相关内容和所选资料片段发给 DSH 默认模型。请先确认资料允许发送。计算结果需由工程师复核。

项目按本地配置保存，桌面端默认位于用户目录 .dsh/extensions/ugsci-capacity/desktop/project-data。升级或卸载前请备份项目。禁用插件后关联模式的会话可能需要重新启用插件才能打开。
"""


def main():
    with tempfile.TemporaryDirectory(dir=DIST) as temp:
        base = Path(temp)
        with ZipFile(DIST/"UGSci-Capacity-DSH-1.0.0-win64.zip") as legacy:
            for path in legacy.namelist():
                if path.startswith("payload/"):
                    legacy.extract(path, base)
            root = base/"payload"
            check_tree(root, json.loads(legacy.read("manifest.json")))
        for file, source in (("host.mjs","host.mjs"),("backend/bridge.py","bridge.py"),("worker.py","worker.py"),("inventory.md","inventory.md")):
            (root/file).write_bytes((HERE/source).read_bytes())
        persona = json.dumps((root/"inventory.md").read_text(encoding="utf8"),ensure_ascii=False)
        (root/"cordis.patch.yml").write_text(bundle_patch(json.dumps(NAME),persona),encoding="utf8")
        (root/"README.md").write_text(README,encoding="utf8")
        (root/"icon.svg").write_bytes((HERE/"icon.svg").read_bytes())
        (root/"locale").mkdir()
        for lang,title,desc in (("zh", TITLE, DESCRIPTION),("en","UGSci gas storage capacity","Evaluate underground gas storage in a local workbench with a specialist agent. Windows x64.")):
            (root/"locale"/(lang+".json")).write_text(json.dumps({"meta":{"title":title,"description":desc}},ensure_ascii=False),encoding="utf8")
        meta={"name":NAME,"version":VERSION,"description":DESCRIPTION,"private":True,"type":"module",
              "exports":{".":"./host.mjs","./client":"./client.js","./locale/*.json":"./locale/*.json","./icon":"./icon.svg"},
              "files":sorted(x.name for x in root.iterdir())+["client.js"],
              "dsh":{"bundle":{"patch":"./cordis.patch.yml"},"client":{"platform":"web","immediately":True,
                     "inject":["@deepseek-ai/dsh-client-ui-layout","@deepseek-ai/dsh-client-ui-sidebar","@deepseek-ai/dsh-client-locale"]}}}
        (root/"package.json").write_text(json.dumps(meta,ensure_ascii=False,indent=2),encoding="utf8")
        subprocess.run(["node",str(HERE/"native.mjs"),str(root)],check=True)
        files={NAME+"/"+p.relative_to(root).as_posix():p for p in root.rglob("*") if p.is_file()}
        with ZipFile(OUT,"w",ZIP_DEFLATED) as z:
            for rel,p in files.items():
                z.write(p,rel)
        with ZipFile(OUT) as z:
            assert set(z.namelist())==set(files)
            for rel,p in files.items():
                assert z.read(rel)==p.read_bytes()
                assert not any(s in rel for s in ("project-data","__pycache__","visualization/data","sessions/"))
    print(OUT,hashlib.sha256(OUT.read_bytes()).hexdigest())


if __name__=="__main__":
    main()
