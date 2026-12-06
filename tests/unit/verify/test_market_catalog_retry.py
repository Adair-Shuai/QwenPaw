# -*- coding: utf-8 -*-
import hashlib
import io
import json
from pathlib import Path
from types import SimpleNamespace
import zipfile

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]


@pytest.fixture(name="release")
def market_release_fixture(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(ROOT / "scripts/pack"))
    import market_catalog_retry as retry
    from patch_main_index import publish_channel_indexes

    relative = "tool/demo/demo-2.0.zip"
    path = tmp_path / relative
    path.parent.mkdir(parents=True)
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("demo/plugin.json", '{"id":"demo","version":"2.0"}')
    archive = path.read_bytes()
    row = {
        "plugin_id": "demo",
        "version": "2.0",
        "url": "/files/plugins/" + relative,
        "filename": path.name,
        "size_bytes": len(archive),
        "sha256": hashlib.sha256(archive).hexdigest(),
    }
    index = {"files": {"demo-2.0": row}}
    (tmp_path / "index.json").write_text(json.dumps(index))
    base = {"files": {"demo-1.0": {**row, "version": "1.0"}}}
    receipt = json.dumps(
        retry.prepare(tmp_path, base, "bucket", "source"),
    ).encode()
    sha = hashlib.sha256(receipt).hexdigest()
    path.unlink()
    remote = {
        "metadata/plugins/index.json": json.dumps(base).encode(),
        row["url"][1:]: archive,
    }
    writes = []

    def put(key, data, **_):
        remote[key] = data
        writes.append(key)

    store = SimpleNamespace(
        read=remote.get,
        bucket=SimpleNamespace(
            get_object=lambda key: io.BytesIO(remote[key]),
            put_object=put,
            delete_object=remote.pop,
        ),
    )

    def publish(payload=receipt, digest=sha, bucket="bucket", source="source"):
        verified = retry.verified_index(
            payload,
            digest,
            bucket,
            source,
            lambda _: store,
        )
        return publish_channel_indexes(store, verified)

    return publish, remote, row, writes


def test_retry_reuses_actual_bytes_and_preserves_later_unrelated_entries(
    release,
):
    publish, remote, row, writes = release
    key = "metadata/plugins/index.json"
    current = json.loads(remote[key])
    current["files"]["unrelated-3.0"] = {
        "plugin_id": "unrelated",
        "version": "3.0",
    }
    remote[key] = json.dumps(current).encode()
    merged = publish()
    assert merged["files"] == {**current["files"], "demo-2.0": row}
    assert writes == [key, "metadata/index.json"]
    assert publish() == merged
    assert writes == [key, "metadata/index.json"]


@pytest.mark.parametrize(
    "change",
    [
        "receipt",
        "bucket",
        "commit",
        "missing-zip",
        "same-length-tamper",
        "newer-target",
        "removed-target",
        "same-version-conflict",
    ],
)
def test_retry_verifies_inputs_before_writing_online_catalog(release, change):
    publish, remote, row, writes = release
    args = {}
    blob = row["url"][1:]
    key = "metadata/plugins/index.json"
    if change == "receipt":
        args["payload"] = b"{}"
    elif change == "bucket":
        args["bucket"] = "other"
    elif change == "commit":
        args["source"] = "other"
    elif change == "missing-zip":
        del remote[blob]
    elif change == "same-length-tamper":
        remote[blob] = bytes(len(remote[blob]))
    else:
        current = json.loads(remote[key])
        if change == "removed-target":
            current["files"].clear()
        elif change == "newer-target":
            current["files"]["demo-3.0"] = {**row, "version": "3.0"}
        else:
            current["files"]["demo-2.0"] = {**row, "sha256": "bad"}
        remote[key] = json.dumps(current).encode()
    with pytest.raises((ValueError, KeyError)):
        publish(**args)
    assert writes == []


@pytest.mark.parametrize(
    ("workflow", "producer"),
    [
        ("plugins-release.yml", "upload-oss"),
        ("channel-release.yml", "publish"),
    ],
)
def test_failed_catalog_job_can_rerun_without_rebuilding(workflow, producer):
    jobs = yaml.safe_load(
        (ROOT / ".github/workflows" / workflow).read_bytes(),
    )["jobs"]
    parent = jobs[producer]
    assert parent["needs"] == "prepare-archives"
    prepare = jobs["prepare-archives"]
    assert (
        prepare["outputs"]["archive-id"]
        == "${{ steps.archives.outputs.artifact-id }}"
    )
    upload_steps = parent["steps"]
    assert (
        upload_steps[0]["with"]["ref"]
        == "${{ needs.prepare-archives.outputs.source }}"
    )
    packed = next(
        s
        for s in upload_steps
        if s.get("uses") == "actions/download-artifact@v4"
    )
    assert (
        packed["with"]["artifact-ids"]
        == "${{ needs.prepare-archives.outputs.archive-id }}"
    )
    upload_commands = "\n".join(s.get("run", "") for s in upload_steps)
    assert (
        "--check --strict" in upload_commands
        and "--reject-apps" in upload_commands
    )
    for command in (
        "prepare_plugin_versions.py",
        "generate_plugin_metadata.py",
        "git push",
    ):
        assert command not in upload_commands
    child = jobs["publish-catalog"]
    assert child["needs"] == producer
    assert child["if"] == next(
        s["if"] for s in parent["steps"] if s.get("id") == "save"
    )
    assert (
        parent["outputs"]["candidate-id"]
        == "${{ steps.save.outputs.artifact-id }}"
    )
    assert (
        parent["outputs"]["candidate-sha"]
        == "${{ steps.freeze.outputs.sha256 }}"
    )
    steps = child["steps"]
    assert (
        steps[0]["with"]["ref"]
        == "${{ needs." + producer + ".outputs.source }}"
    )
    download = next(
        s for s in steps if s.get("uses") == "actions/download-artifact@v4"
    )
    assert (
        download["with"]["artifact-ids"]
        == "${{ needs." + producer + ".outputs.candidate-id }}"
    )
    commands = "\n".join(s.get("run", "") for s in steps)
    assert 'verify --sha256 "$CANDIDATE_SHA"' in commands
    assert commands.index("verify --sha256") < commands.index(
        "publish_",
        commands.index("verify --sha256"),
    )
    for command in (
        "prepare_plugin_versions.py",
        "generate_plugin_metadata.py",
        "upload_plugin_artifacts.py",
        "git push",
    ):
        assert command not in commands
