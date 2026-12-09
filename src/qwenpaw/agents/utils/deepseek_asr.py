# -*- coding: utf-8 -*-
"""Batch recognition with the built-in DeepSeek account."""

import io
import logging
import wave
from pathlib import Path
from typing import Iterator

import httpx

from ...utils.io_utils import run_sync_io

logger = logging.getLogger(__name__)
ASR_URL = "https://api.deepseek.com/v1/tools/asr"
MAX_BYTES = 8 * 1024 * 1024
MAX_SECONDS = 120
WAV_RATES = {8000, 16000, 22050, 24000, 32000, 44100, 48000}


class DeepSeekASRError(Exception):
    """A client-facing diagnosis without upstream payloads or credentials."""

    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status = status
        self.code = code


def _api_key() -> str:
    from ...providers.provider_manager import ProviderManager

    provider = ProviderManager.get_instance().builtin_providers.get("deepseek")
    if not provider or not provider.api_key:
        raise DeepSeekASRError(
            400,
            "ASR_CREDENTIALS",
            "Configure the DeepSeek API key in Models.",
        )
    return provider.api_key


def _audio_parts(path: Path) -> Iterator[tuple[str, bytes]]:
    with path.open("rb") as source:
        if source.read(4) == b"OggS":
            source.seek(0)
            data = source.read(MAX_BYTES + 1)
            if len(data) <= MAX_BYTES and b"OpusHead" in data[:256]:
                yield "audio/ogg", data
                return
            raise DeepSeekASRError(
                400,
                "ASR_FORMAT",
                "Use PCM WAV or Ogg Opus up to 8 MiB.",
            )
        source.seek(0)
        try:
            reader = wave.open(source, "rb")
        except (wave.Error, EOFError) as exc:
            raise DeepSeekASRError(
                400,
                "ASR_FORMAT",
                "Use 16-bit PCM WAV or Ogg Opus.",
            ) from exc
        with reader:
            rate = reader.getframerate()
            channels = reader.getnchannels()
            if (
                reader.getsampwidth() != 2
                or channels not in (1, 2)
                or rate not in WAV_RATES
                or not reader.getnframes()
            ):
                raise DeepSeekASRError(
                    400,
                    "ASR_FORMAT",
                    "Unsupported or empty WAV recording.",
                )
            frames = min(
                MAX_SECONDS * rate,
                (MAX_BYTES - 44) // (channels * 2),
            )
            remaining = reader.getnframes()
            while remaining:
                count = min(frames, remaining)
                pcm = reader.readframes(count)
                if len(pcm) != count * channels * 2:
                    raise DeepSeekASRError(
                        400,
                        "ASR_FORMAT",
                        "The WAV recording is incomplete.",
                    )
                remaining -= count
                buffer = io.BytesIO()
                with wave.open(buffer, "wb") as writer:
                    writer.setparams((channels, 2, rate, 0, "NONE", ""))
                    writer.writeframes(pcm)
                yield "audio/wav", buffer.getvalue()


async def transcribe_deepseek_audio(file_path: str) -> str:
    key = await run_sync_io(_api_key)
    parts = _audio_parts(Path(file_path))
    phrases = []
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            while part := await run_sync_io(next, parts, None):
                mime, audio = part
                name = "speech.wav" if mime == "audio/wav" else "speech.ogg"
                response = await client.post(
                    ASR_URL,
                    headers={"Authorization": f"Bearer {key}"},
                    files={"file": (name, audio, mime)},
                )
                if response.status_code in (401, 403):
                    raise DeepSeekASRError(
                        403,
                        "ASR_CREDENTIALS",
                        "Check the DeepSeek API key.",
                    )
                if response.status_code == 402:
                    raise DeepSeekASRError(
                        402,
                        "ASR_BALANCE",
                        "Check the DeepSeek account balance.",
                    )
                if response.status_code in (400, 413):
                    raise DeepSeekASRError(
                        400,
                        "ASR_FORMAT",
                        "Check the audio format and duration.",
                    )
                response.raise_for_status()
                text = response.json()["text"]
                if not isinstance(text, str):
                    raise ValueError("Expected text in ASR response")
                if text.strip():
                    phrases.append(text.strip())
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as exc:
        logger.warning("DeepSeek ASR unavailable (%s)", type(exc).__name__)
        raise DeepSeekASRError(
            503,
            "ASR_UNAVAILABLE",
            "DeepSeek ASR is unavailable. Retry the recording.",
        ) from exc
    finally:
        parts.close()
    return " ".join(phrases)
