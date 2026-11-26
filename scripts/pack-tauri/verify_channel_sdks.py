# -*- coding: utf-8 -*-
"""Probe each bundled channel that uses an archived SDK, without credentials."""

import asyncio
import json
from pathlib import Path
import sys


async def verify(support):
    from qwenpaw.__version__ import __version__
    from qwenpaw.app.channels.process_supervisor import (
        ChannelProcess,
        LaunchSpec,
    )
    from qwenpaw.plugins.architecture import PluginManifest
    from qwenpaw.plugins.channel_adapter import describe_channel
    from qwenpaw.plugins.official_channels import (
        _bundled_archive,
        _bundled_index,
        _extracted_channel_source,
    )

    sources = support / "qwenpaw/official_channels"
    plugins = json.loads((support.parent / "channel-sdks.json").read_bytes())[
        "plugins"
    ]
    for row in _bundled_index(sources)["plugins"]:
        plugin = row["plugin_id"]
        if not plugins[plugin]:
            continue
        payload = _bundled_archive(sources, row)
        with _extracted_channel_source(plugin, row, payload) as source:
            manifest = PluginManifest.from_dict(
                json.loads((source / "plugin.json").read_bytes()),
            )
            driver = describe_channel(source, manifest)
            spec = LaunchSpec(
                python_executable=sys.executable,
                support_root=support,
                code_root=source,
                descriptor_path=driver.descriptor_path,
                source_revision=driver.source_revision,
                descriptor=driver.descriptor,
                requirements=driver.requirements,
                channel_key=driver.descriptor.channel_key,
                instance_id="build-check",
                generation=1,
                qwenpaw_version=__version__,
                config={},
                dependency_paths=(support,),
                startup_timeout=30,
            )
            await ChannelProcess().probe(spec)
            print(f"Verified bundled SDK worker for {plugin}", flush=True)


if __name__ == "__main__":
    sys.path[:0] = sys.argv[2:]
    asyncio.run(verify(Path(sys.argv[1])))
