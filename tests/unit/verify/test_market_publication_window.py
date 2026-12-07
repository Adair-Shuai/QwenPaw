# -*- coding: utf-8 -*-
"""Exercise the production market writers with local catalog objects."""

import json
from pathlib import Path
import shlex

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]
MARKET = "metadata/plugins/index.json"
MAIN = "metadata/index.json"
DESKTOP = "metadata/apps/desktop/index.json"
OLD = {
    "plugin_id": "keep",
    "version": "1",
    "url": "/files/keep.zip",
    "qwenpaw_version": {"min": "2.0", "max": "3.0"},
}


def desktop(*versions):
    platforms, files = {}, {}
    for platform in ("mac-tauri", "win-tauri"):
        keys = [f"{platform}-{v}" for v in versions]
        platforms[platform] = {"latest": keys[-1], "versions": keys}
        files.update(
            {
                key: {"platform": platform, "version": v}
                for key, v in zip(keys, versions)
            },
        )
    return json.dumps({"platforms": platforms, "files": files}).encode()


class Store:
    def __init__(self):
        self.objects = {
            MARKET: b'{"files":'
            + json.dumps({"keep-1": OLD}).encode()
            + b"}\n",
            MAIN: b'{"products":{"desktop":{}}}\n',
            DESKTOP: desktop("2.3.1b1", "2.3.1b3", "2.3.1b4"),
        }
        self.bucket = self
        self.fail_once = None

    def read(self, key):
        return self.objects.get(key)

    def put_object(self, key, payload, **_):
        self.objects[key] = payload
        if self.fail_once == key:
            self.fail_once = None
            raise OSError("write acknowledgement lost")


@pytest.fixture(name="store")
def fixture_store(monkeypatch):
    monkeypatch.syspath_prepend(str(ROOT / "scripts/pack"))
    return Store()


def command(workflow):
    jobs = yaml.safe_load(
        (ROOT / ".github/workflows" / workflow).read_bytes(),
    )["jobs"]
    matches = [
        step["run"]
        for job in jobs.values()
        for step in job["steps"]
        if "scripts/pack/publish_plugin_indexes.py" in step.get("run", "")
    ]
    assert len(matches) == 1
    return shlex.split(matches[0])[2:]


@pytest.mark.parametrize(
    "name",
    ["apps", "plugins", "creator", "qwenpaw-data", "uproject"],
)
def test_market_workflow_merges_only_candidate(
    name,
    store,
    monkeypatch,
    tmp_path,
):
    import publish_plugin_indexes as publisher

    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(
        publisher,
        "CatalogStore",
        lambda bucket: store if bucket == "fixture" else None,
    )
    args = command(name + "-release.yml")
    path = Path(args[0])
    path.parent.mkdir(parents=True)
    candidate = {"plugin_id": "demo", "version": "1", "url": "/chosen.zip"}
    path.write_text(
        json.dumps({"files": {"demo-1": candidate}}),
        encoding="utf-8",
    )
    publisher.main(
        ["fixture" if arg == "$OSS_BUCKET" else arg for arg in args],
    )
    result = json.loads(store.read(MARKET))["files"]
    assert result["keep-1"] == OLD
    assert result["demo-1"]["qwenpaw_version"]["min"] == "2.3.1b3"
    assert result["demo-1"]["url"] == candidate["url"]


def test_market_refresh_restores_bytes_and_advances_two_versions(
    store,
    monkeypatch,
):
    import publish_plugin_indexes as publisher

    monkeypatch.setattr(publisher, "CatalogStore", lambda _: store)
    args = command("market-compatibility.yml")
    before = dict(store.objects)
    store.fail_once = MAIN
    with pytest.raises(OSError, match="acknowledgement lost"):
        publisher.main(args)
    assert store.objects == before
    publisher.main(args)
    first = json.loads(store.read(MARKET))
    assert first["supported_desktop_versions"] == ["2.3.1b3", "2.3.1b4"]
    assert first["files"]["keep-1"]["qwenpaw_version"] == {
        "min": "2.3.1b3",
        "max": "3.0",
    }
    store.objects[DESKTOP] = desktop("2.3.1b3", "2.3.1b4", "2.3.1b5")
    publisher.main(args)
    second = json.loads(store.read(MARKET))
    assert second["supported_desktop_versions"] == ["2.3.1b4", "2.3.1b5"]
    assert second["files"]["keep-1"]["url"] == OLD["url"]
    store.objects[DESKTOP] = before[DESKTOP]
    unchanged = store.read(MARKET)
    with pytest.raises(ValueError, match="roll back"):
        publisher.main(args)
    assert store.read(MARKET) == unchanged
