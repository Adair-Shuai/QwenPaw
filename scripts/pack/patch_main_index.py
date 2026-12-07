#!/usr/bin/env python3
"""Patch the main OSS metadata index to advertise the plugins product.

Ensures the top-level ``metadata/index.json`` has a ``products.plugins``
entry pointing to the plugins sub-index.

Usage::

    python scripts/pack/patch_main_index.py \
        --index main-index.json \
        --out   main-index.json
"""

from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path


def patch_index(index: dict) -> dict:
    """Add/update the ``plugins`` product entry (mutates *index*)."""
    index.setdefault("products", {})
    index["products"]["plugins"] = {
        "name": {"zh-CN": "插件", "en-US": "Plugins"},
        "index_url": "/metadata/plugins/index.json",
    }
    index["updated_at"] = datetime.now(timezone.utc).isoformat()
    return index


def _project_catalog(previous_plugins, new_index, retired_plugin_ids, refresh, read):
    from merge_plugin_index import merge_indexes
    from market_compatibility import (
        MINIMUM,
        WINDOW,
        catalog_window,
        market_row,
        publication_window,
    )

    if refresh:
        if not previous_plugins.get("files"):
            raise ValueError("Existing marketplace catalog is empty")
        plugins = dict(previous_plugins)
        window = publication_window(previous_plugins, read)
        plugins[WINDOW] = window.versions
        plugins[MINIMUM] = str(window.catalog_minimum)
        plugins["files"] = {
            key: market_row(row, window)
            for key, row in previous_plugins["files"].items()
        }
        plugins["updated_at"] = datetime.now(timezone.utc).isoformat()
    else:
        window = catalog_window(previous_plugins, read)
        candidate = dict(new_index)
        candidate["files"] = {
            key: market_row(row, window)
            for key, row in new_index["files"].items()
        }
        if WINDOW in previous_plugins:
            candidate[WINDOW] = previous_plugins[WINDOW]
            candidate[MINIMUM] = previous_plugins[MINIMUM]
        plugins = merge_indexes(
            candidate, previous_plugins, retired_plugin_ids
        )
    return plugins


def publish_channel_indexes(
    store, new_index: dict, retired_plugin_ids=None, *, refresh=False
) -> dict:
    """Publish under the shared metadata lock, restoring failed changes."""
    plugin_key = "metadata/plugins/index.json"
    main_key = "metadata/index.json"
    previous = {key: store.read(key) for key in (plugin_key, main_key)}
    old_plugins = previous[plugin_key]
    old_main = previous[main_key]
    previous_plugins = (
        json.loads(old_plugins) if old_plugins is not None else {}
    )
    plugins = _project_catalog(
        previous_plugins, new_index, retired_plugin_ids, refresh, store.read
    )
    main_index = (
        json.loads(old_main) if old_main is not None else {"version": "1.0"}
    )
    old_product = main_index.get("products", {}).get("plugins")
    patch_index(main_index)
    # A regenerated timestamp alone does not change the public catalog.
    content = {k: v for k, v in plugins.items() if k != "updated_at"}
    previous_content = {
        k: v for k, v in previous_plugins.items() if k != "updated_at"
    }
    changes = []
    if old_plugins is None or content != previous_content:
        changes.append((plugin_key, plugins))
    else:
        plugins = previous_plugins
    if old_product != main_index["products"]["plugins"]:
        changes.append((main_key, main_index))

    headers = {
        "x-oss-object-acl": "public-read",
        "Cache-Control": "public, max-age=60, must-revalidate",
    }
    attempted = []
    try:
        for key, index in changes:
            payload = json.dumps(index, indent=2, ensure_ascii=False).encode()
            attempted.append(key)
            store.bucket.put_object(key, payload, headers=headers)
            if store.read(key) != payload:
                raise RuntimeError(f"Catalog read-back mismatch for {key}")
    except Exception as publish_error:
        errors = []
        for key in reversed(attempted):
            try:
                original = previous[key]
                if original is None:
                    store.bucket.delete_object(key)
                else:
                    store.bucket.put_object(key, original, headers=headers)
                if store.read(key) != original:
                    raise RuntimeError(
                        "restored bytes did not verify"
                    ) from publish_error
            except Exception as exc:
                errors.append(f"{key}: {exc}")
        if errors:
            raise RuntimeError(
                "Catalog restore failed: " + ", ".join(errors)
            ) from publish_error
        raise
    return plugins


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        description="Patch main metadata index with plugins product entry.",
    )
    parser.add_argument(
        "--index",
        required=True,
        type=Path,
        help="Path to the main index.json",
    )
    parser.add_argument(
        "--out",
        required=True,
        type=Path,
        help="Output path for the patched index.json",
    )
    args = parser.parse_args(argv)

    with open(args.index, encoding="utf-8") as f:
        index = json.load(f)

    patched = patch_index(index)

    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(patched, f, indent=2, ensure_ascii=False)


if __name__ == "__main__":
    main()
