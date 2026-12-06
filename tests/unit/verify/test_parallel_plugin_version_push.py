# -*- coding: utf-8 -*-
"""Exercise concurrent version reservations on a shared Git ref."""

import json
from pathlib import Path
import subprocess

import pytest

PACK = Path(__file__).resolve().parents[3] / "scripts/pack"


def git(repo, *args):
    return subprocess.check_output(["git", *args], cwd=repo, text=True).strip()


def manifest(repo, plugin, version, **extra):
    path = repo / "plugins/tool" / plugin / "plugin.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps({"id": plugin, "version": version, **extra}),
        encoding="utf-8",
    )
    return path


@pytest.fixture(name="releases")
def release_repos(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(PACK))
    import prepare_plugin_versions as prepare

    remote = tmp_path / "upstream.git"
    git(tmp_path, "init", "--bare", "-b", "main", str(remote))
    seed = tmp_path / "seed"
    git(tmp_path, "clone", str(remote), str(seed))
    git(seed, "config", "user.email", "test@example.com")
    git(seed, "config", "user.name", "Test")
    for name in ("one", "two"):
        manifest(seed, name, "1.0.0")
    git(seed, "add", ".")
    git(seed, "commit", "-m", "initial")
    git(seed, "push", "origin", "main")
    first, second = tmp_path / "first", tmp_path / "second"
    for repo in (first, second):
        # Match an Actions checkout pinned to the dispatch SHA.
        git(tmp_path, "clone", "--depth", "1", remote.as_uri(), str(repo))
        git(repo, "checkout", "--detach")
        git(repo, "config", "user.email", "test@example.com")
        git(repo, "config", "user.name", "Test")
    return prepare, first, second, remote


def test_independent_reservation_retries_nonfastforward(releases, monkeypatch):
    prepare, first, second, remote = releases
    original = subprocess.run
    pushes = []

    def race(command, *args, **kwargs):
        if command[:2] == ["git", "push"] and kwargs.get("cwd") == first:
            pushes.append(command)
            if len(pushes) == 1:
                prepare.commit_versions(
                    second,
                    [manifest(second, "two", "1.0.1")],
                    "main",
                    {"two"},
                )
                pushes.append(git(remote, "rev-parse", "main"))
        check = kwargs.pop("check", False)
        return original(command, *args, check=check, **kwargs)

    monkeypatch.setattr(subprocess, "run", race)
    # Keep generated build output out of the merge commit.
    (first / "built.zip").write_bytes(b"prepared package")
    prepare.commit_versions(
        first,
        [manifest(first, "one", "1.0.1")],
        "main",
        {"one"},
    )
    first_push, other_commit, retry = pushes
    assert (
        first_push
        == retry
        == ["git", "push", "origin", "HEAD:refs/heads/main"]
    )
    head = git(first, "rev-parse", "HEAD")
    assert head == git(remote, "rev-parse", "main")
    git(remote, "merge-base", "--is-ancestor", other_commit, head)
    assert git(first, "ls-files", "built.zip") == ""
    assert (first / "built.zip").read_bytes() == b"prepared package"
    for name in ("one", "two"):
        assert (
            json.loads(
                git(remote, "show", f"{head}:plugins/tool/{name}/plugin.json"),
            )["version"]
            == "1.0.1"
        )


@pytest.mark.parametrize(
    "change",
    ["target", "host", "compatibility", "downgrade", "build", "malformed"],
)
def test_stale_prepared_package_requires_new_build(releases, change):
    prepare, first, second, remote = releases
    if change == "host":
        (second / "host.py").write_text("changed", encoding="utf-8")
    elif change == "build":
        (second / "plugins/tool/two/build.js").write_text(
            "changed",
            encoding="utf-8",
        )
    elif change == "malformed":
        (second / "plugins/tool/two/plugin.json").write_text(
            "{}",
            encoding="utf-8",
        )
    elif change == "compatibility":
        manifest(second, "two", "1.0.1", min_version="2.3.1")
    elif change == "downgrade":
        manifest(second, "two", "0.9")
    else:
        manifest(second, "one", "1.0.1")
    git(second, "add", ".")
    git(second, "commit", "-m", "intervening change")
    git(second, "push", "origin", "HEAD:refs/heads/main")
    with pytest.raises(ValueError, match="rebuild the selected extension"):
        # Even without allocation, check the archived source.
        prepare.commit_versions(first, [], "main", {"one"})
    assert git(remote, "rev-parse", "main") == git(second, "rev-parse", "HEAD")
