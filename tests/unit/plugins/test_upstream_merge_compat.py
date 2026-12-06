# -*- coding: utf-8 -*-
# pylint: disable=protected-access
"""Release bumps must preserve bundled plugins and explicit version gates."""

import json
import importlib.util
import shutil
import zipfile
from pathlib import Path

import pytest

from qwenpaw._version_compat import check_plugin_version_compat
from qwenpaw.plugins.architecture import PluginManifest

ROOT = Path(__file__).resolve().parents[3]
MANIFESTS = sorted(
    [
        *(ROOT / "plugins").glob("*/*/plugin.json"),
        *(ROOT / "src/qwenpaw/plugins_bundle").glob("*/plugin.json"),
    ],
)

# Local llama.cpp uses its versioned provider SDK contract.
SDK_ONLY = ROOT / "plugins/provider/local-llamacpp/plugin.json"


@pytest.mark.parametrize(
    "path",
    MANIFESTS,
    ids=lambda p: str(p.relative_to(ROOT)),
)
def test_shipped_plugin_accepts_current_core(path):
    manifest = PluginManifest.from_dict(
        json.loads(path.read_text(encoding="utf-8")),
    )
    compatible, reason = check_plugin_version_compat(manifest)
    assert compatible, reason


@pytest.mark.parametrize(
    "path",
    MANIFESTS,
    ids=lambda p: str(p.relative_to(ROOT)),
)
@pytest.mark.parametrize(
    "host,expected",
    [
        ("2.4.0b1", True),
        ("2.4.0", True),
        ("2.9.99", True),
        ("3.0.0", False),
        ("3.0.0b1", False),
    ],
)
def test_shipped_plugins_keep_major_version_compatibility_boundary(
    monkeypatch,
    path,
    host,
    expected,
):
    monkeypatch.setattr("qwenpaw.__version__.__version__", host)
    manifest = PluginManifest.from_dict(
        json.loads(path.read_text(encoding="utf-8")),
    )
    if path == SDK_ONLY:
        assert manifest.qwenpaw_version is None
        sdk = json.loads(path.read_bytes())["sdk"]
        assert sdk["version"] and "providers" in sdk["capabilities"]
        assert check_plugin_version_compat(manifest)[0] is True
        return
    assert manifest.qwenpaw_version.max == "3.0.0"
    assert check_plugin_version_compat(manifest)[0] is expected


@pytest.mark.parametrize(
    "relative,previous",
    [
        ("apps/uproject", "0.1.2"),
        ("tool/wan27", "1.0.4"),
        ("apps/agent-kanban", "0.1.4"),
        ("apps/document-forms", "1.5.2"),
        ("apps/storage-capacity", "0.3.1"),
        ("apps/uideas", "0.2.0"),
        ("apps/ulit", "0.1.4"),
        ("apps/wellbore-pressure", "1.3.1"),
        ("bundle/chrome", "0.1.4"),
        ("bundle/cloudpaw", "0.0.4"),
        ("bundle/computer-use", "1.0.6"),
        ("bundle/flowforge", "0.1.9"),
        ("bundle/qwenpaw-openui", "0.2.1"),
        ("bundle/qwenpaw-pet", "0.1.5"),
        ("bundle/qwenpaw-run-center", "0.3.0"),
        ("bundle/ugsci", "0.8.1"),
        ("bundle/ugsci_research", "0.1.6"),
        ("memory/powercontext", "1.0.2"),
        ("channel/azure_bot", "2.0.1"),
        ("hub/aliyun-hub", "1.0.0"),
        ("hub/clawhub-hub", "1.0.0"),
        ("hub/modelscope-hub", "1.0.0"),
        ("hub/qwenpaw-hub", "1.0.0"),
        ("middleware-demo/thinking-log-middleware", "1.0.0"),
        ("tool/gpt-image2", "1.1.1"),
    ],
)
def test_repaired_market_archives_cover_b2_and_advance_versions(
    tmp_path,
    monkeypatch,
    relative,
    previous,
):
    """Validate actual market ZIPs, not just a modified source manifest."""
    from packaging.version import Version

    monkeypatch.setattr("qwenpaw.__version__.__version__", "2.3.0b2")
    spec = importlib.util.spec_from_file_location(
        "plugin_packer_compat",
        ROOT / "scripts/pack/generate_plugin_metadata.py",
    )
    packer = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(packer)
    source = ROOT / "plugins" / relative
    manifest = json.loads((source / "plugin.json").read_text(encoding="utf-8"))
    assert Version(manifest["version"]) > Version(previous)
    archive = tmp_path / f"{manifest['id']}-{manifest['version']}.zip"
    packer._zip_plugin(source, archive, manifest)
    with zipfile.ZipFile(archive) as bundle:
        packaged = json.loads(bundle.read(f"{manifest['id']}/plugin.json"))
    compatible, reason = check_plugin_version_compat(
        PluginManifest.from_dict(packaged),
    )
    assert compatible, reason
    metadata = packer._build_metadata(
        packaged,
        file_id=archive.stem,
        plugin_id=manifest["id"],
        version=manifest["version"],
        kind=relative.split("/")[0],
        zip_path=archive,
        cdn_path=f"/files/plugins/{archive.name}",
    )
    assert metadata["qwenpaw_version"] == packaged["qwenpaw_version"]


@pytest.mark.parametrize(
    "relative,previous,changed_file",
    [
        ("bundle/ugsci", "0.8.1", "expert_presentation.py"),
        ("bundle/flowforge", "0.1.9", "router.py"),
        ("apps/document-forms", "1.5.2", "backend/engine.py"),
    ],
)
def test_b4_bundle_updates_replace_complete_b3_installations(
    tmp_path,
    monkeypatch,
    relative,
    previous,
    changed_file,
):
    """Packaged startup replaces B3 code using static published identities."""
    from packaging.version import Version

    from qwenpaw.plugins import bundled

    origin = ROOT / "plugins" / relative
    manifest = json.loads((origin / "plugin.json").read_text("utf-8"))
    assert Version(manifest["version"]) > Version(previous)
    source = tmp_path / "source"
    source.mkdir()
    for relative_file in {
        "plugin.json",
        changed_file,
        *manifest["entry"].values(),
    }:
        destination = source / relative_file
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(origin / relative_file, destination)
    target = tmp_path / "installed" / manifest["id"]
    shutil.copytree(source, target)
    old_manifest = {**manifest, "version": previous}
    (target / "plugin.json").write_text(json.dumps(old_manifest), "utf-8")
    (target / changed_file).write_text(
        "# previously installed B3 code\n",
        "utf-8",
    )
    bundled._write_bundle_revision(target, f"version:{previous}")
    bundled._write_bundle_complete(target, target)
    (target / "workspace").mkdir()
    (target / "workspace/user.json").write_text('{"keep": true}', "utf-8")
    monkeypatch.setattr(bundled, "_is_development_environment", lambda: False)

    def reject_hash(*_args, **_kwargs):
        raise AssertionError("packaged startup must use immutable versions")

    monkeypatch.setattr(bundled, "_compute_bundle_hash", reject_hash)
    assert bundled._install_or_update_plugin(
        source,
        target,
        manifest["id"],
        manifest,
    )
    assert (target / changed_file).read_bytes() == (
        origin / changed_file
    ).read_bytes()
    assert json.loads((target / "plugin.json").read_text("utf-8")) == manifest
    assert (target / "workspace/user.json").read_text(
        "utf-8",
    ) == '{"keep": true}'
    assert not bundled._install_or_update_plugin(
        source,
        target,
        manifest["id"],
        manifest,
    )


def test_omp_workflows_preserves_published_b3_identity():
    from packaging.version import Version

    manifest = json.loads(
        (ROOT / "plugins/bundle/omp_workflows/plugin.json").read_text("utf-8"),
    )
    assert Version(manifest["version"]) >= Version("0.1.5")


def test_data_app_compatibility_release_advances_version_before_build():
    """The release job builds the Data UI before validating its ZIP."""
    from packaging.version import Version

    path = ROOT / "plugins/apps/qwenpaw-data/plugin.json"
    manifest = PluginManifest.from_dict(
        json.loads(path.read_text(encoding="utf-8")),
    )
    assert Version(manifest.version) > Version("1.0.3")
    assert manifest.qwenpaw_version.max == "3.0.0"


@pytest.mark.parametrize("relative", ["memory/adbpg", "memory/powercontext"])
def test_memory_market_release_advances_incompatible_published_version(
    monkeypatch,
    relative,
):
    from packaging.version import Version

    monkeypatch.setattr("qwenpaw.__version__.__version__", "2.3.0b2")
    manifest = PluginManifest.from_dict(
        json.loads(
            (ROOT / "plugins" / relative / "plugin.json").read_text(
                encoding="utf-8",
            ),
        ),
    )
    assert Version(manifest.version) > Version("1.0.1")
    assert check_plugin_version_compat(manifest) == (True, "")


def test_unspecified_range_does_not_invent_a_legacy_upper_bound():
    manifest = PluginManifest.from_dict({"id": "sdk-probe", "version": "1.0"})
    assert check_plugin_version_compat(manifest) == (True, "")


@pytest.mark.parametrize("host", ["2.2.2", "2.4.0", "2.4.0b1"])
def test_explicit_range_still_rejects_incompatible_core(monkeypatch, host):
    monkeypatch.setattr("qwenpaw.__version__.__version__", host)
    manifest = PluginManifest.from_dict(
        {
            "id": "bounded-probe",
            "version": "1.0",
            "qwenpaw_version": {"min": "2.3.0", "max": "2.4.0"},
        },
    )
    assert check_plugin_version_compat(manifest)[0] is False


def test_explicit_legacy_minimum_keeps_derived_upper_bound():
    manifest = PluginManifest.from_dict(
        {
            "id": "legacy-probe",
            "version": "1.0",
            "min_version": "0.1.0",
        },
    )
    assert check_plugin_version_compat(manifest)[0] is False


@pytest.mark.parametrize(
    "host, compatible",
    [
        ("2.3.0b1", False),
        ("2.3.0b2", True),
        ("2.3.0rc1", True),
        ("2.3.0", True),
        ("2.4.0b1", True),
        ("3.0.0b1", False),
        ("3.0.0", False),
    ],
)
def test_explicit_beta_minimum_preserves_required_api_boundary(
    monkeypatch,
    host,
    compatible,
):
    monkeypatch.setattr("qwenpaw.__version__.__version__", host)
    manifest = PluginManifest.from_dict(
        json.loads(
            (ROOT / "plugins/bundle/flowforge/plugin.json").read_text(
                encoding="utf-8",
            ),
        ),
    )
    assert manifest.qwenpaw_version.min == "2.3.0b2"
    assert check_plugin_version_compat(manifest)[0] is compatible


@pytest.mark.asyncio
async def test_native_uninstall_preserves_intent_and_reinstall_clears_it(
    tmp_path,
    monkeypatch,
):
    from types import SimpleNamespace

    from qwenpaw.app.routers.plugins import uninstall_plugin_source
    from qwenpaw.components import service
    from qwenpaw.plugins.bundled import is_plugin_uninstalled
    from qwenpaw.plugins.testing import PluginTestHost

    from .sdk_author_fixture import make_plugin

    source = make_plugin(
        tmp_path,
        "class Plugin:\n"
        "    def register(self, ctx): pass\n"
        "plugin = Plugin()\n",
        [],
    )
    adoption = {"extension-contract": True}
    monkeypatch.setattr(
        service,
        "is_component_update_adopted",
        lambda name: adoption.get(name, False),
    )
    monkeypatch.setattr(
        service,
        "set_component_update_adoption",
        lambda name, value: adoption.update({name: value}),
    )
    async with PluginTestHost(tmp_path / "host") as host:
        await host.install(source)
        loader = host._loader  # pylint: disable=protected-access
        root = loader.plugin_dirs[0]
        app = SimpleNamespace(state=SimpleNamespace(plugin_loader=loader))
        await uninstall_plugin_source("extension-contract", app=app)
        assert is_plugin_uninstalled("extension-contract", plugins_dir=root)
        assert not adoption["extension-contract"]
        assert loader.get_loaded_plugin("extension-contract") is None
        assert not (root / "extension-contract").exists()
        assert (await host.install(source)).ok
        assert not is_plugin_uninstalled(
            "extension-contract",
            plugins_dir=root,
        )
