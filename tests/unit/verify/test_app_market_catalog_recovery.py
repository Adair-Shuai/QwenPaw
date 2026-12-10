# -*- coding: utf-8 -*-
"""Exercise the production market writers with local catalog objects."""

import importlib
import io
import json
from pathlib import Path

import pytest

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
        self.concurrent_catalog = None
        self.fail_read_after_put = False
        self.fail_read_once = False

    def read(self, key):
        return self.objects.get(key)

    def get_object(self, key):
        if self.fail_read_once:
            self.fail_read_once = False
            raise OSError("catalog read timed out")
        return io.BytesIO(self.objects[key])

    def put_object(self, key, payload, **_):
        self.objects[key] = payload
        if self.fail_read_after_put:
            self.fail_read_after_put = False
            self.fail_read_once = True
        if self.fail_once == key:
            self.fail_once = None
            if self.concurrent_catalog is not None:
                self.objects[key] = self.concurrent_catalog
            raise OSError("write acknowledgement lost")


@pytest.fixture(name="store")
def fixture_store(monkeypatch):
    monkeypatch.syspath_prepend(str(ROOT / "scripts/pack"))
    return Store()


@pytest.mark.parametrize(
    "app",
    ["document-forms", "wellbore-pressure", "storage-capacity"],
)
def test_market_application_archive_and_scoped_catalog(
    app,
    store,
    monkeypatch,
    tmp_path,
):
    from generate_plugin_metadata import discover_and_pack

    module = "publish_" + app.replace("-", "_")
    workflow = ROOT / ".github/workflows" / (app + "-release.yml")
    assert f"run: python scripts/pack/{module}.py" in workflow.read_text(
        "utf8",
    )
    publisher = importlib.import_module(module)
    monkeypatch.chdir(tmp_path)
    root = Path("dist") / app
    index, failures = discover_and_pack(
        ROOT / "plugins",
        root,
        "/files/plugins",
        only=[app],
    )
    assert not failures
    (root / "index.json").write_text(json.dumps(index))
    file_id, row = next(iter(index["files"].items()))
    blob = row["url"].lstrip("/")
    store.objects[blob] = (
        root / blob.removeprefix("files/plugins/")
    ).read_bytes()
    for name in (
        "OSS_ACCESS_KEY_ID",
        "OSS_ACCESS_KEY_SECRET",
        "OSS_ENDPOINT",
        "OSS_BUCKET",
    ):
        monkeypatch.setenv(name, "fixture")
    monkeypatch.setattr(publisher.oss2, "Bucket", lambda *_: store)
    if app == "storage-capacity":
        # Signed pointer preparation and promotion run in the app's own suite.
        from market_compatibility import bucket_window

        old = json.loads(store.read(MARKET))
        result = publisher.merge_catalog(
            old,
            index,
            window=bucket_window(old, store),
        )
    else:
        before = dict(store.objects)
        store.fail_once = MARKET
        with pytest.raises(OSError, match="acknowledgement lost"):
            publisher.main()
        assert store.objects == before
        store.fail_read_after_put = True
        with pytest.raises(OSError, match="catalog read timed out"):
            publisher.main()
        assert store.objects == before
        assert not (root / "publication.json").exists()
        store.fail_once = MARKET
        other = json.dumps({"files": {"another": OLD}}).encode()
        store.concurrent_catalog = other
        with pytest.raises(
            RuntimeError,
            match="catalog changed after promotion",
        ):
            publisher.main()
        assert store.objects == {**before, MARKET: other}
        assert not (root / "publication.json").exists()
        store.objects[MARKET] = before[MARKET]
        publisher.main()
        result = json.loads(store.read(MARKET))
    assert result["files"]["keep-1"] == OLD
    assert result["files"][file_id]["qwenpaw_version"]["min"] == "2.3.1b3"
    assert result["files"][file_id]["sha256"] == row["sha256"]
