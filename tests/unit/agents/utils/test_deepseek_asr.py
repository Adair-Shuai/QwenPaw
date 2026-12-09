# -*- coding: utf-8 -*-
"""DeepSeek ASR wire contract for the workspace upload route."""

import io
import wave
from email.parser import BytesParser
from email.policy import default
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from qwenpaw.agents.utils import deepseek_asr
from qwenpaw.app.routers import workspace


def _wav(seconds, rate, channels):
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setparams((channels, 2, rate, 0, "NONE", ""))
        out.writeframes(bytes(seconds * rate * channels * 2))
    return buf.getvalue()


def _app(monkeypatch, provider="deepseek_asr"):
    config = SimpleNamespace(
        agents=SimpleNamespace(transcription_provider_type=provider),
    )
    monkeypatch.setattr(workspace, "load_config", lambda: config)
    app = FastAPI()
    app.include_router(workspace.router)
    return TestClient(app)


def _transport(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(
        deepseek_asr.httpx,
        "AsyncClient",
        lambda **kwargs: original(
            transport=httpx.MockTransport(handler),
            **kwargs,
        ),
    )
    monkeypatch.setattr(deepseek_asr, "_api_key", lambda: "test-asr")


@pytest.mark.parametrize("rate,channels", [(16000, 1), (48000, 2)])
def test_uploaded_wav_is_split_within_both_limits_and_joined_in_order(
    monkeypatch,
    rate,
    channels,
):
    frames = []

    def respond(req):
        assert req.method == "POST" and str(req.url) == deepseek_asr.ASR_URL
        assert req.headers["Authorization"] == "Bearer test-asr"
        msg = BytesParser(policy=default).parsebytes(
            b"Content-Type: "
            + req.headers["Content-Type"].encode()
            + b"\r\n\r\n"
            + req.read(),
        )
        (part,) = msg.get_payload()
        assert part.get_param("name", header="content-disposition") == "file"
        assert part.get_content_type() == "audio/wav"
        payload = part.get_payload(decode=True)
        assert len(payload) <= 8 * 1024 * 1024
        with wave.open(io.BytesIO(payload)) as wav:
            assert wav.getframerate() == rate
            assert wav.getnchannels() == channels
            assert 0 < wav.getnframes() <= 120 * rate
            frames.append(wav.getnframes())
        return httpx.Response(200, json={"text": str(len(frames))})

    _transport(monkeypatch, respond)
    client = _app(monkeypatch)
    monkeypatch.setattr(workspace, "check_upload_size", lambda _: None)
    response = client.post(
        "/workspace/transcribe",
        files={
            "file": ("recording.wav", _wav(125, rate, channels), "audio/wav"),
        },
        data={"expected_provider": "deepseek_asr"},
    )
    assert response.status_code == 200, response.text
    assert sum(frames) == 125 * rate
    assert len(frames) > 1
    assert response.json() == {
        "text": " ".join(map(str, range(1, len(frames) + 1))),
    }


def test_provider_change_never_uploads_a_recording(monkeypatch):
    def forbid(_):
        pytest.fail("Unexpected network request")

    _transport(monkeypatch, forbid)
    with _app(monkeypatch, "whisper_api") as client:
        result = client.post(
            "/workspace/transcribe",
            files={"file": ("recording.wav", b"private", "audio/wav")},
            data={"expected_provider": "deepseek_asr"},
        )
    assert result.status_code == 409
    assert result.json()["detail"]["code"] == "ASR_PROVIDER_CHANGED"


@pytest.mark.parametrize(
    "status,code",
    [(401, "ASR_CREDENTIALS"), (402, "ASR_BALANCE"), (429, "ASR_UNAVAILABLE")],
)
def test_asr_service_failures_provide_safe_diagnoses(
    monkeypatch,
    status,
    code,
):
    _transport(
        monkeypatch,
        lambda _: httpx.Response(status, text="private diagnostic"),
    )
    with _app(monkeypatch) as client:
        response = client.post(
            "/workspace/transcribe",
            files={"file": ("recording.wav", _wav(1, 16000, 1), "audio/wav")},
        )
    assert response.status_code >= 400
    assert response.json()["detail"]["code"] == code
    assert "private diagnostic" not in response.text
