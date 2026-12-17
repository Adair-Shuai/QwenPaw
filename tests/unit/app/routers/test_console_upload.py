# -*- coding: utf-8 -*-
"""Chat attachments use bounded I/O and preserve the console API contract."""

from io import BytesIO
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.testclient import TestClient
from PIL import Image

from qwenpaw import constant
from qwenpaw.app.routers import console


@pytest.fixture(autouse=True)
def isolated_channel(tmp_path, monkeypatch):
    """Bind the public router to an isolated channel directory."""

    async def channel(name):
        assert name == "console"
        return SimpleNamespace(media_dir=tmp_path)

    async def workspace(_request):
        return SimpleNamespace(
            channel_manager=SimpleNamespace(get_channel=channel),
        )

    monkeypatch.setattr(console, "get_agent_for_request", workspace)
    monkeypatch.setattr(constant, "UPLOAD_MAX_SIZE_MB", 1)


@pytest.fixture(name="uploads")
def fixture_uploads():
    """Exercise multipart parsing through the public endpoint."""
    app = FastAPI()
    app.include_router(console.router)
    with TestClient(app) as client:
        yield client


def test_console_upload_preserves_verified_image(uploads, tmp_path):
    """Use the real image verifier and keep the stored name private."""
    raw = BytesIO()
    Image.new("RGB", (3, 2)).save(raw, "PNG")
    response = uploads.post(
        "/console/upload",
        files={"file": ("../my photo.png", raw.getvalue(), "image/png")},
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["file_name"] == "my_photo.png"
    assert payload["size"] == len(raw.getvalue())
    (saved,) = tmp_path.iterdir()
    assert saved.name.endswith("_my_photo.png")
    assert saved.read_bytes() == raw.getvalue()
    assert Path(payload["url"]).is_absolute()
    assert Path(payload["url"]).samefile(saved)


@pytest.mark.parametrize(
    "name,data,kind",
    [
        ("broken.png", b"invalid", "application/octet-stream"),
        ("broken.bin", b"invalid", "image/png"),
        ("large.bin", b"x" * (1024 * 1024 + 1), "application/octet-stream"),
    ],
    ids=["extension", "mime", "oversize"],
)
def test_console_upload_rejection_leaves_no_files(
    uploads,
    tmp_path,
    name,
    data,
    kind,
):
    """Reject corrupt images and over-limit attachments without residue."""
    response = uploads.post(
        "/console/upload",
        files={"file": (name, data, kind)},
    )
    assert response.status_code == 400
    assert not list(tmp_path.iterdir())


@pytest.mark.asyncio
async def test_console_upload_reads_bounded_chunks(tmp_path: Path):
    """Verify the real bytes and size cap even with missing size metadata."""

    class BoundedStream(BytesIO):
        """Fail any caller requesting an unbounded read."""

        def read(self, size=-1):
            assert 0 < size <= 256 * 1024
            return super().read(size)

    body = b"a" * (1024 * 1024)
    result = await console.post_console_upload(
        None,
        UploadFile(BoundedStream(body), filename="data.bin"),
    )
    assert result["size"] == len(body)
    (saved,) = tmp_path.iterdir()
    with pytest.raises(HTTPException) as caught:
        await console.post_console_upload(
            None,
            UploadFile(
                BoundedStream(body + b"b"),
                filename="data.bin",
                size=1,
            ),
        )
    assert caught.value.status_code == 400
    assert list(tmp_path.iterdir()) == [saved]
    assert saved.read_bytes() == body


@pytest.mark.asyncio
async def test_interrupted_console_upload_removes_partial_file(tmp_path):
    """A source read failure cannot leave a half-written attachment."""

    class InterruptedStream(BytesIO):
        """Disconnect only after the first write."""

        def read(self, size=-1):
            if self.tell():
                raise OSError("disconnected")
            return super().read(size)

    with pytest.raises(OSError, match="disconnected"):
        await console.post_console_upload(
            None,
            UploadFile(InterruptedStream(b"first"), filename="test.bin"),
        )
    assert not list(tmp_path.iterdir())
