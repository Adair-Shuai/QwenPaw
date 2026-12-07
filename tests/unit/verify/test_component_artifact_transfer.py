# -*- coding: utf-8 -*-
"""Exercise the component publisher against a local immutable object store."""

import os
from pathlib import Path
import subprocess

import yaml

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts/pack/transfer_component_artifacts.sh"
BASH = (
    Path(os.environ.get("ProgramFiles", "C:/Program Files"))
    / "Git/bin/bash.exe"
    if os.name == "nt"
    else "bash"
)


def test_rehearsal_upload_readback_and_retry(tmp_path):
    # Bash functions model only the storage boundary. Real transfers and byte
    # comparisons run through the same shell entry point used in the workflow.
    (tmp_path / "transfer.sh").write_bytes(SCRIPT.read_bytes())
    store = tmp_path / "store"
    store.mkdir()
    root = tmp_path / "release"
    (root / "artifacts").mkdir(parents=True)
    driver = r"""
export store="$PWD/store"
export TMPDIR="$PWD"
ossutil() {
  local operation="$1" src="$2" dest="${3:-}"
  src="${src/#oss:\/\/bucket\//$store/}"
  dest="${dest/#oss:\/\/bucket\//$store/}"
  case "$operation" in
    stat) [[ -f "$src" ]] || { echo NoSuchKey >&2; return 1; } ;;
    cp)
      [[ ! -e "$dest" ]] || return 2
      if [[ "$3" == oss://* ]]; then
        [[ "${*:4}" == *"x-oss-forbid-overwrite:true#"* ]] || return 3
      fi
      mkdir -p "$(dirname "$dest")" && cp "$src" "$dest"
      ;;
    *) return 4 ;;
  esac
}
export -f ossutil
bash transfer.sh "$1" release
"""
    (tmp_path / "drive.sh").write_text(driver, encoding="utf-8", newline="\n")

    def run(mode, success=True):
        result = subprocess.run(
            [BASH, "drive.sh", mode],
            cwd=tmp_path,
            capture_output=True,
            env={**os.environ, "OSS_BUCKET": "bucket"},
            check=False,
        )
        assert (result.returncode == 0) == success, result.stderr

    run("rehearse", success=False)
    keys = ["artifacts/first/delta.zip", "artifacts/second/delta.zip"]
    for key in keys:
        path = root / key
        path.parent.mkdir()
        path.write_bytes(key.encode())
    run("rehearse")
    assert not list(store.iterdir())
    run("upload")
    run("upload")  # A retry verifies existing objects and performs no writes.
    run("readback")
    for key in keys:
        path = store / key
        original = path.read_bytes()
        assert original == (root / key).read_bytes()
        path.write_bytes(b"X" * len(original))
        run("upload", success=False)
        run("readback", success=False)
        assert path.read_bytes() != original
        path.write_bytes(original)


def test_release_rehearses_same_transfer_before_artifact_handoff():
    workflow = ROOT / ".github/workflows/component-release.yml"
    jobs = yaml.safe_load(workflow.read_bytes())["jobs"]
    build = jobs["build-components"]["steps"]
    publish = jobs["publish-components"]["steps"]
    script = "bash scripts/pack/transfer_component_artifacts.sh"
    rehearse = next(
        i
        for i, step in enumerate(build)
        if step.get("name") == "Rehearse component artifact paths"
    )
    handoff = next(
        i
        for i, step in enumerate(build)
        if step.get("uses", "").startswith("actions/upload-artifact@")
    )
    assert rehearse < handoff
    checkout = next(
        step
        for step in build
        if step.get("name") == "Checkout component release infrastructure"
    )
    options = checkout["with"]
    assert options["ref"] == "${{ github.workflow_sha }}"
    assert options["path"] == ".release-tools"
    assert build[0]["with"]["ref"] == "${{ needs.prepare-source.outputs.sha }}"
    includes = options["sparse-checkout"].splitlines()
    assert "/scripts/pack-tauri/" in includes
    assert "/scripts/pack/transfer_component_artifacts.sh" in includes
    prepare = next(
        step
        for step in build
        if step.get("name") == "Fetch and verify previous component base"
    )
    assert (
        "python .release-tools/scripts/pack-tauri/prepare_component_base.py"
        in prepare["run"]
    )
    assert "--verified-manifests" in prepare["run"]
    assert build[rehearse]["run"].strip() == (
        "bash .release-tools/scripts/pack/transfer_component_artifacts.sh "
        "rehearse component-release"
    )
    for name, mode in [
        ("Upload immutable component artifacts first", "upload"),
        ("Verify artifacts exist on OSS", "readback"),
    ]:
        step = next(step for step in publish if step.get("name") == name)
        assert step["run"].strip() == f"{script} {mode} component-release"
