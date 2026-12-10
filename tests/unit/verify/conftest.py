# -*- coding: utf-8 -*-
import json

import pytest


@pytest.fixture
def desktop_index():
    def build(*versions):
        index = {"files": {}, "platforms": {}}
        for platform in ("mac-tauri", "win-tauri"):
            keys = []
            for version in versions:
                key = f"{platform}-{version}"
                keys.append(key)
                index["files"][key] = {
                    "platform": platform,
                    "version": version,
                }
            index["platforms"][platform] = {
                "latest": keys[-1],
                "versions": keys,
            }
        return json.dumps(index).encode()

    return build
