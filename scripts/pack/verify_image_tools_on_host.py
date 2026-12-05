"""Install packed image tools on the specified desktop host and exercise their entry points."""

import argparse
import asyncio
import base64
import json
import os
import platform
import tempfile
import zipfile
from pathlib import Path


TOOLS = {
    "gpt-image2-tool": ("generate_image_gpt", "edit_image_gpt"),
    "qwen-image-tool": ("generate_image_qwen", "edit_image_qwen"),
}


async def check(archives, host_src, expected_version, root):
    import qwenpaw
    from agentscope.message import ToolResultState
    from qwenpaw.__version__ import __version__
    from qwenpaw.agents import tools
    from qwenpaw.plugins.archive import safe_extract_zip
    from qwenpaw.plugins.loader import PluginLoader

    actual_src = Path(qwenpaw.__file__).resolve().parents[1]
    if actual_src != host_src.resolve() or __version__ != expected_version:
        raise AssertionError(f"Unexpected host {actual_src} {__version__}")
    print(f"Host {__version__} from {actual_src} on {platform.system()} {platform.machine()}")
    install_dir = root / "home" / "plugins"
    install_dir.mkdir(parents=True)
    loader = PluginLoader([install_dir])
    reference = root / "reference.png"
    reference.write_bytes(base64.b64decode(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8"
        "/x8AAwMCAO+jAUkAAAAASUVORK5CYII="
    ))
    checked = set()
    for archive_path in archives:
        with zipfile.ZipFile(archive_path) as archive:
            staging = root / "staging" / archive_path.stem
            safe_extract_zip(archive, staging)
        manifests = list(staging.glob("*/plugin.json"))
        if len(manifests) != 1:
            raise AssertionError(f"Expected one plugin in {archive_path}")
        source = manifests[0].parent
        manifest = json.loads(manifests[0].read_bytes())
        plugin_id = manifest["id"]
        if plugin_id in checked or plugin_id not in TOOLS:
            raise AssertionError(f"Unexpected plugin {plugin_id}")
        installed = await loader.install_plugin_files(source, allow_install=False)
        assert installed.source_path.resolve() == (install_dir / plugin_id).resolve()
        assert installed.manifest.version == manifest["version"]
        active = await loader.load_plugin(installed.manifest, installed.source_path)
        assert active.enabled and active.status == "active", active.diagnostics
        for name in TOOLS[plugin_id]:
            assert name in tools.__all__, f"Missing tool {name}"
            func = getattr(tools, name)
            arguments = {"prompt": "Offline compatibility check"}
            if name.startswith("edit_"):
                arguments["reference_images"] = [str(reference)]
            result = await func(**arguments)
            assert result.state == ToolResultState.ERROR
            assert any(
                "API key" in str(block) or "not configured" in str(block)
                for block in result.content
            ), result.content
            print(f"  registered and invoked {name}")
        checked.add(plugin_id)
        print(f"Installed {plugin_id} {installed.manifest.version}")
    assert checked == set(TOOLS), f"Checked only {checked}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host-src", required=True, type=Path)
    parser.add_argument("--expected-version", required=True)
    parser.add_argument("archives", nargs="+", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="qwenpaw-image-release-") as directory:
        root = Path(directory)
        os.environ["QWENPAW_WORKING_DIR"] = str(root / "home")
        os.environ["QWENPAW_SECRET_DIR"] = str(root / "secrets")
        os.environ["QWENPAW_RUNTIME_ID"] = "image-plugin-release-smoke"
        asyncio.run(check(args.archives, args.host_src, args.expected_version, root))


if __name__ == "__main__":
    main()
