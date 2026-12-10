# -*- coding: utf-8 -*-
"""Exercise the real publisher against real ZIP bytes and fake transport."""
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import zipfile

import oss2
import pytest

REPO = Path(__file__).resolve().parents[4]
VERSION = json.loads(
    (REPO / "plugins/apps/document-forms/plugin.json").read_text(
        encoding="utf-8",
    ),
)["version"]
FILE_ID = f"document-forms-{VERSION}"
spec = importlib.util.spec_from_file_location(
    "document_forms_publisher",
    REPO / "scripts/pack/publish_document_forms.py",
)
publisher = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publisher)


@pytest.fixture(name="release")
def release_fixture(tmp_path, monkeypatch):
    monkeypatch.syspath_prepend(str(REPO / "scripts/pack"))
    root = tmp_path / "dist/document-forms"
    key = f"files/plugins/apps/document-forms/{FILE_ID}.zip"
    archive = root / key.removeprefix("files/plugins/")
    archive.parent.mkdir(parents=True)
    source = REPO / "plugins/apps/document-forms"
    with zipfile.ZipFile(archive, "w") as z:
        for name in [
            "plugin.json",
            "backend/main.py",
            "backend/engine.py",
            "backend/builtin.py",
            "backend/projects.py",
            "backend/review.py",
            "backend/response_visuals.py",
            "backend/spreadsheets.py",
            "ui/index.js",
            "README.md",
            "requirements.txt",
        ]:
            z.writestr("document-forms/" + name, (source / name).read_bytes())
        for path in (source / "templates").iterdir():
            if path.is_file():
                z.writestr(
                    "document-forms/templates/" + path.name,
                    path.read_bytes(),
                )
    payload = archive.read_bytes()
    manifest = json.loads((source / "plugin.json").read_text(encoding="utf-8"))
    entry = {
        "plugin_id": "document-forms",
        "version": VERSION,
        "url": "/" + key,
        "sha256": hashlib.sha256(payload).hexdigest(),
        "qwenpaw_version": manifest["qwenpaw_version"],
    }
    (root / "index.json").write_text(
        json.dumps(
            {"files": {FILE_ID: entry}, "updated_at": "now"},
        ),
        encoding="utf-8",
    )
    old = {
        "supported_desktop_versions": ["2.3.1b3", "2.3.1b4"],
        "marketplace_minimum": "2.3.1b3",
        "files": {"other-1.0": {"plugin_id": "other", "sha256": "keep"}},
        "platforms": {"apps": {"versions": ["other-1.0"]}},
        "custom": "preserved",
    }
    objects = {"metadata/plugins/index.json": json.dumps(old).encode()}
    writes = []

    class Bucket:
        def get_object(self, name):
            if name not in objects:
                raise oss2.exceptions.NoSuchKey(
                    404,
                    {},
                    b"",
                    {"Code": "NoSuchKey"},
                )
            return io.BytesIO(objects[name])

        def put_object(self, name, content, headers=None):
            if name != "metadata/plugins/index.json":
                assert headers["x-oss-forbid-overwrite"] == "true"
            writes.append(name)
            objects[name] = content

    bucket = Bucket()
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(publisher.oss2, "Bucket", lambda *args: bucket)
    for name in [
        "OSS_ACCESS_KEY_ID",
        "OSS_ACCESS_KEY_SECRET",
        "OSS_ENDPOINT",
        "OSS_BUCKET",
    ]:
        monkeypatch.setenv(name, "test")
    return root, key, payload, old, objects, writes


def test_publication_preserves_other_apps_and_verifies_remote_bytes(release):
    root, key, payload, old, objects, writes = release
    publisher.main()
    merged = json.loads(objects["metadata/plugins/index.json"])
    assert objects[key] == payload
    assert merged["files"]["other-1.0"] == old["files"]["other-1.0"]
    assert merged["custom"] == "preserved"
    assert merged["platforms"]["apps"]["versions"] == [
        FILE_ID,
        "other-1.0",
    ]
    assert (
        json.loads((root / "publication.json").read_text())["status"]
        == "published"
    )
    assert writes == [key, "metadata/plugins/index.json"]


def test_immutable_package_mismatch_cannot_modify_catalog(release):
    _, key, _, _, objects, writes = release
    objects[key] = b"existing immutable version"
    original = copy.deepcopy(objects)
    with pytest.raises(AssertionError, match="Immutable"):
        publisher.main()
    assert objects == original
    assert writes == []


def test_bad_package_digest_cannot_upload(release):
    root, _, _, _, _, writes = release
    index = json.loads((root / "index.json").read_text())
    index["files"][FILE_ID]["sha256"] = "invalid"
    (root / "index.json").write_text(json.dumps(index))
    with pytest.raises(AssertionError):
        publisher.main()
    assert writes == []


@pytest.mark.parametrize(
    "kind",
    [
        "missing_template",
        "private_file",
        "filled_schema",
        "bad_digest",
        "private_properties",
        "xlsx_private_values",
    ],
)
def test_bundled_template_gate_blocks_incomplete_or_private_assets(
    release,
    kind,
):
    root, key, _, _, _, writes = release
    path = root / key.removeprefix("files/plugins/")
    with zipfile.ZipFile(path) as z:
        parts = {name: z.read(name) for name in z.namelist()}
    prefix = "document-forms/templates/"
    entries = json.loads(parts[prefix + "index.json"])
    name = prefix + entries[0]["name"]
    if kind == "xlsx_private_values":
        from openpyxl import load_workbook

        name = prefix + "02_科研计划填报_模板.xlsx"
        book = load_workbook(io.BytesIO(parts[name]))
        book.worksheets[0]["B3"] = "private project values"
        stream = io.BytesIO()
        book.save(stream)
        parts[name] = stream.getvalue()
        for entry in entries:
            if entry["name"] == "02_科研计划填报_模板.xlsx":
                entry["sha256"] = hashlib.sha256(parts[name]).hexdigest()
        parts[prefix + "index.json"] = json.dumps(entries).encode()
    elif kind == "missing_template":
        del parts[name]
    elif kind == "private_file":
        parts[prefix + "private-project.docx"] = parts[name]
    elif kind == "filled_schema":
        fields = json.loads(parts[prefix + "variables.json"])
        fields[0]["value"] = "private project"
        parts[prefix + "variables.json"] = json.dumps(fields).encode()
    elif kind == "bad_digest":
        entries[0]["sha256"] = "0" * 64
        parts[prefix + "index.json"] = json.dumps(entries).encode()
    else:
        output = io.BytesIO()
        with zipfile.ZipFile(io.BytesIO(parts[name])) as src, zipfile.ZipFile(
            output,
            "w",
        ) as dst:
            for entry in src.infolist():
                dst.writestr(entry, src.read(entry.filename))
            dst.writestr(
                "docProps/custom.xml",
                b"<private>editor history</private>",
            )
        parts[name] = output.getvalue()
        entries[0]["sha256"] = hashlib.sha256(parts[name]).hexdigest()
        parts[prefix + "index.json"] = json.dumps(entries).encode()
    with zipfile.ZipFile(path, "w") as z:
        for member, content in parts.items():
            z.writestr(member, content)
    index = json.loads((root / "index.json").read_text())
    index["files"][FILE_ID]["sha256"] = hashlib.sha256(
        path.read_bytes(),
    ).hexdigest()
    (root / "index.json").write_text(json.dumps(index))
    with pytest.raises((AssertionError, ValueError)):
        publisher.main()
    assert writes == []
