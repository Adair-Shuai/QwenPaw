"""Publish independent plugin or app catalog entries under the OSS metadata lock."""

import argparse
import json
from pathlib import Path

from check_plugin_versions import CatalogStore
from patch_main_index import publish_channel_indexes


# Retirement belongs to the general plugin publisher. An unrelated app or
# channel release only merges entries it actually built.
RETIRED_PLUGINS = {
    "computer-use-tool",
    "qwenpaw-hub",
    "clawhub-hub",
    "modelscope-hub",
    "aliyun-hub",
}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("index", type=Path, nargs="?")
    parser.add_argument("--refresh-desktop-window", action="store_true")
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--retire-legacy-plugins", action="store_true")
    parser.add_argument("--retire-plugin-id", action="append", default=[])
    args = parser.parse_args(argv)
    if args.refresh_desktop_window:
        if args.index or args.retire_plugin_id or args.retire_legacy_plugins:
            parser.error("Desktop window refresh only accepts --bucket")
        publish_channel_indexes(CatalogStore(args.bucket), {}, refresh=True)
        return
    if not args.index:
        parser.error("A candidate index is required")
    merged = publish_channel_indexes(
        CatalogStore(args.bucket),
        json.loads(args.index.read_bytes()),
        set(args.retire_plugin_id)
        | (RETIRED_PLUGINS if args.retire_legacy_plugins else set()),
    )
    args.index.write_text(
        json.dumps(merged, indent=2, ensure_ascii=False), encoding="utf-8"
    )


if __name__ == "__main__":
    main()
