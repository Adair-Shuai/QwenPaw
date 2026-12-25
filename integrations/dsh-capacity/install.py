"""Install the local DSH overlay without rewriting any existing YAML entries."""
from pathlib import Path
import argparse
import hashlib
import json
import os
import shutil
import sys
import uuid
import yaml

SOURCE = Path(__file__).resolve().parent
BEGIN = "# >>> UGSci storage-capacity >>>"
END = "# <<< UGSci storage-capacity <<<"


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def check_tree(root, files):
    actual = {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
    if actual != set(files):
        raise RuntimeError("安装目录含未登记的文件或缺少文件，请重新解压到空目录。")
    for rel, digest in files.items():
        if sha(root / rel) != digest:
            raise RuntimeError("校验失败 " + rel)


def bundle_patch(module, persona):
    return f"""- insert:
    - id: ugsci-storage-capacity
      name: {module}
    - id: preset-ugsci-capacity
      name: '@deepseek-ai/dsh-agent-preset'
      config:
        id: ugsci-capacity
        name: 库容评估
        description: 储气库库存评价、库容标定、工作气量分析与方法审查
        order: 20
        plugins:
          - id: persona
            name: '@deepseek-ai/dsh-persona'
            config:
              prefix: {persona}
              complete: true
              includeRuntimeContext: false
          - id: compaction
            name: cordis:group
            group: true
            isolate:
              compaction: true
            config:
              - id: compaction-basic
                name: '@deepseek-ai/dsh-compaction-basic'
              - id: command-compact
                name: '@deepseek-ai/dsh-command-compact'
"""


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--home", type=Path, default=Path(os.environ.get("DSH_HOME") or Path.home()/".dsh"))
    parser.add_argument("--profile", default="desktop", choices=["desktop","web"])
    parser.add_argument("--uninstall", action="store_true")
    args = parser.parse_args()
    home = args.home.resolve()
    profile = home / "profiles" / args.profile
    if not (profile / "package.json").is_file():
        raise RuntimeError("请先启动一次 DSH 对应版本并关闭，未找到 " + str(profile))
    patch = profile / "cordis.patch.yml"
    original = patch.read_bytes() if patch.exists() else b""
    text = original.decode("utf-8")
    if (text.count(BEGIN), text.count(END)) not in [(0,0),(1,1)]:
        raise RuntimeError("配置片段已修改，请先核对备份。")
    if BEGIN in text:
        before, section = text.split(BEGIN)
        _, after = section.split(END)
        text = before + after.removeprefix("\r\n").removeprefix("\n")
        if args.uninstall and yaml.compose(text.lstrip("\ufeff")) is None:
            text += "[]\n"
    if "ugsci-storage-capacity" in text or "preset-ugsci-capacity" in text:
        raise RuntimeError("检测到其他方式安装的库容插件，请先检查重复配置。")
    base = home / "extensions" / "ugsci-capacity" / args.profile
    if not args.uninstall:
        manifest = SOURCE / "manifest.json"
        files = json.loads(manifest.read_text(encoding="utf-8"))
        check_tree(SOURCE/"payload", files)
        target = base / sha(manifest)[:16]
        base.mkdir(parents=True,exist_ok=True)
        if not target.exists():
            # On Windows tempfile retries permission failures as name collisions.
            # Use a single unique directory so a denied write fails immediately.
            folder = base / (".install-" + uuid.uuid4().hex)
            folder.mkdir()
            try:
                shutil.copytree(SOURCE / "payload", folder, dirs_exist_ok=True)
                check_tree(folder, files)
                folder.rename(target)
            except Exception:
                shutil.rmtree(folder, ignore_errors=True)
                raise
        check_tree(target, files)
        if isinstance(yaml.compose(text.lstrip("\ufeff")),yaml.SequenceNode) and not yaml.compose(text.lstrip("\ufeff")).value:
            import re
            text = re.sub(r"(?m)^\s*\[\s*\]\s*$", "", text)
        if text and not text.endswith("\n"):
            text += "\n"
        module = json.dumps((target/"host.mjs").as_posix(),ensure_ascii=False)
        persona = json.dumps((target/"inventory.md").read_text(encoding="utf-8"),ensure_ascii=False)
        text += BEGIN + "\n" + bundle_patch(module, persona) + END + "\n"
    if text.encode() == original:
        print("配置已是目标状态。")
        return
    tree = yaml.compose(text.lstrip("\ufeff"))
    if tree and not isinstance(tree, yaml.SequenceNode):
        raise RuntimeError("现有配置不是 YAML 数组，已停止。")
    if original:
        backup = profile / ("capacity-before-" + sha(patch)[:16] + ".bak")
        if not backup.exists():
            backup.write_bytes(original)
    if (patch.read_bytes() if patch.exists() else b"") != original:
        raise RuntimeError("配置正在被修改，请关闭 DSH 后重试。")
    temp = patch.with_name(".capacity-" + uuid.uuid4().hex + ".tmp")
    temp.write_bytes(text.encode())
    temp.replace(patch)
    print("已解除挂载，保留项目与原文件。" if args.uninstall else "已安装库容评估工作台与智能体。重启 DSH，在新会话中选择「库容评估」，输入「打开工作台」。")
    print(patch)


if __name__ == "__main__":
    try:
        main()
    except PermissionError as exc:
        print("访问被拒绝，请检查解压目录和 DSH 目录的读写权限，退出 DSH 后重试。", exc, file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        print("操作失败", str(exc), file=sys.stderr)
        sys.exit(1)
