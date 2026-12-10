# -*- coding: utf-8 -*-
import hashlib
import io
import json
import os
import subprocess
from pathlib import Path
from types import SimpleNamespace
import zipfile

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[3]


def test_market_refresh_is_independent_from_desktop_promotion(
    desktop_index,
    monkeypatch,
):
    monkeypatch.syspath_prepend(str(ROOT / "scripts/pack"))
    import publish_plugin_indexes as publisher

    workflows = ROOT / ".github/workflows"
    job = yaml.safe_load((workflows / "market-compatibility.yml").read_text())
    events = job[True]  # PyYAML reads the unquoted workflow key "on" as True.
    triggers = events["workflow_run"]["workflows"]
    for filename in ("release-resume.yml", "desktop-promote.yml"):
        source = (workflows / filename).read_text(encoding="utf-8")
        assert yaml.safe_load(source)["name"] in triggers
        assert "market-compatibility.yml" not in source
    refresh = job["jobs"]["refresh"]
    assert refresh["concurrency"]["group"] == "oss-production-metadata"
    command = refresh["steps"][-1]["run"].split("publish_plugin_indexes.py ")[
        1
    ]
    argv = command.replace('"$OSS_BUCKET"', "fixture-bucket").split()
    key = "metadata/plugins/index.json"
    objects = {
        key: b'{"files":{"demo":{"plugin_id":"demo"}}}',
        "metadata/apps/desktop/index.json": desktop_index(
            "2.3.1b3",
            "2.3.1b4",
        ),
    }

    def connect(bucket):
        assert bucket == "fixture-bucket"
        return SimpleNamespace(
            read=objects.get,
            bucket=SimpleNamespace(
                put_object=lambda k, v, **_: objects.update({k: v}),
            ),
        )

    monkeypatch.setattr(publisher, "CatalogStore", connect)
    publisher.main(argv)
    assert json.loads(objects[key])["supported_desktop_versions"] == [
        "2.3.1b3",
        "2.3.1b4",
    ]


def test_published_window_rolls_without_changing_archives(
    desktop_index,
    monkeypatch,
):
    monkeypatch.syspath_prepend(str(ROOT / "scripts/pack"))
    from market_compatibility import (
        DESKTOP_INDEX,
        WINDOW,
        declared_row,
        desktop_window,
        market_row,
        publication_window,
    )
    from patch_main_index import publish_channel_indexes
    from qwenpaw.plugins.download_catalog import _is_entry_compatible

    archive = {
        "plugin_id": "ugsci",
        "version": "1.0",
        "sha256": "abc",
        "url": "/files/plugins/ugsci.zip",
        "qwenpaw_version": {"min": "2.2.0", "max": "3.0.0"},
    }
    plugin_key = "metadata/plugins/index.json"
    old = {
        "files": {"ugsci-1.0": archive},
        "platforms": {"bundle": {"versions": ["ugsci-1.0"]}},
    }
    blobs = {
        plugin_key: json.dumps(old).encode(),
        DESKTOP_INDEX: desktop_index("2.3.1b1", "2.3.1b3", "2.3.1b4"),
    }
    writes = []

    def put(key, payload, **_):
        writes.append(key)
        blobs[key] = payload

    store = SimpleNamespace(
        read=blobs.get,
        bucket=SimpleNamespace(put_object=put),
    )
    first = publish_channel_indexes(store, {}, refresh=True)
    assert first[WINDOW] == ["2.3.1b3", "2.3.1b4"]
    entry = first["files"]["ugsci-1.0"]
    assert declared_row(entry) == archive
    for host, allowed in [
        ("2.2.2b8", False),
        ("2.3.1b1", False),
        ("2.3.1b3", True),
        ("2.3.1b4", True),
        ("3.0.0", False),
    ]:
        monkeypatch.setattr("qwenpaw.__version__.__version__", host)
        assert _is_entry_compatible(entry) is allowed
    writes.clear()
    assert publish_channel_indexes(store, {}, refresh=True) == first
    assert not writes
    blobs[DESKTOP_INDEX] = desktop_index("2.3.1b3", "2.3.1b4", "2.3.1b5")
    second = publish_channel_indexes(store, {}, refresh=True)
    assert second[WINDOW] == ["2.3.1b4", "2.3.1b5"]
    assert second["files"]["ugsci-1.0"]["qwenpaw_version"]["min"] == "2.3.1b4"
    assert declared_row(second["files"]["ugsci-1.0"]) == archive
    assert writes == [plugin_key]
    # A published window is part of the market snapshot. An independent
    # release can publish its own row while the desktop index is offline.
    desktop_bytes = blobs.pop(DESKTOP_INDEX)
    addition = publish_channel_indexes(store, {"files": {"another": archive}})
    assert addition["files"]["ugsci-1.0"] == second["files"]["ugsci-1.0"]
    assert addition["files"]["another"]["qwenpaw_version"]["min"] == "2.3.1b4"
    blobs[DESKTOP_INDEX] = desktop_bytes
    with pytest.raises(ValueError, match="roll back"):
        publication_window(
            second,
            lambda _: desktop_index("2.3.1b2", "2.3.1b3"),
        )
    with pytest.raises(ValueError, match="Two common"):
        desktop_window(desktop_index("2.3.1b3", "2.3.1b3"))
    window = desktop_window(blobs[DESKTOP_INDEX])
    strict = {**archive, "qwenpaw_version": {"min": "2.3.1b5"}}
    assert market_row(strict, window)["qwenpaw_version"] == {
        "min": "2.3.1b5",
        "max": "2.4.0",
    }
    expired = {**archive, "qwenpaw_version": {"min": "2.2.0"}}
    row = market_row(expired, window)
    assert row["qwenpaw_version"]["max"] == "2.3.0"
    monkeypatch.setattr("qwenpaw.__version__.__version__", "2.3.1b5")
    assert not _is_entry_compatible(row)
    stable = desktop_window(desktop_index("2.3.1rc4", "2.3.1", "2.3.2"))
    row = market_row({**archive, "qwenpaw_version": {"min": "2.3.1"}}, stable)
    for host in ("2.3.1b4", "2.3.1rc4", "2.3.1", "2.3.2"):
        monkeypatch.setattr("qwenpaw.__version__.__version__", host)
        assert _is_entry_compatible(row) is (host in stable.versions)


@pytest.mark.parametrize("retire", ["false", "true"])
def test_single_plugin_publisher_retires_only_by_request(retire):
    workflow = yaml.safe_load(
        (ROOT / ".github/workflows/plugins-release.yml").read_bytes(),
    )
    inputs = workflow[True]["workflow_dispatch"]["inputs"]
    assert inputs["retire_legacy_plugins"]["default"] is False
    steps = workflow["jobs"]["publish-catalog"]["steps"]
    step = next(
        s
        for s in steps
        if s.get("name") == "Publish and verify catalog indexes"
    )
    assert (
        step["env"]["RETIRE_LEGACY_PLUGINS"]
        == "${{ inputs.retire_legacy_plugins }}"
    )
    # Capture argv after the same Bash expansion as the hosted runner.
    shell = (
        str(
            Path(os.environ.get("ProgramFiles", "C:/Program Files"))
            / "Git/bin/bash.exe",
        )
        if os.name == "nt"
        else "bash"
    )
    result = subprocess.run(
        [shell, "-c", 'python() { printf "%s\\n" "$@"; }\n' + step["run"]],
        env={
            **os.environ,
            "OSS_BUCKET": "fixture",
            "RETIRE_LEGACY_PLUGINS": retire,
        },
        capture_output=True,
        text=True,
        check=True,
    )
    expected = [
        "scripts/pack/publish_plugin_indexes.py",
        "dist/plugins/index.json",
        "--bucket",
        "fixture",
    ]
    if retire == "true":
        expected.append("--retire-legacy-plugins")
    assert result.stdout.splitlines() == expected


@pytest.fixture(name="release")
def market_release_fixture(tmp_path, monkeypatch, desktop_index):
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
        "metadata/apps/desktop/index.json": desktop_index(
            "2.3.1b3",
            "2.3.1b4",
        ),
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
    from market_compatibility import DESKTOP_INDEX, desktop_window, market_row

    expected = market_row(row, desktop_window(remote[DESKTOP_INDEX]))
    assert merged["files"] == {**current["files"], "demo-2.0": expected}
    assert writes == [key, "metadata/index.json"]
    assert publish() == merged
    assert writes == [key, "metadata/index.json"]
    merged.update(
        supported_desktop_versions=["2.3.1b3", "2.3.1b4"],
        marketplace_minimum="2.3.1b3",
    )
    merged["files"]["demo-2.0"]["qwenpaw_version"]["min"] = "1.0"
    remote[key] = json.dumps(merged).encode()
    with pytest.raises(ValueError, match="published compatibility differs"):
        publish()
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
