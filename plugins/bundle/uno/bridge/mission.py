# -*- coding: utf-8 -*-
"""One text-only inference per authorized plan or expert assignment."""

from __future__ import annotations

import asyncio
import json

from qwenpaw.exceptions import ProviderDisabledError
from qwenpaw.utils.io_utils import run_sync_io
from ..core import synthesis
from ..core.models import ScopeChanged
from ..core.review_models import ReviewError
from .review import ReviewError as ExpertError, _target as expert_target


async def _target(profile):
    try:
        return await run_sync_io(expert_target, profile)
    except ExpertError as exc:
        if exc.code == "REVIEW_SCOPE_CHANGED":
            raise ScopeChanged() from exc
        if exc.code == "REVIEW_BACKEND_UNSUPPORTED":
            raise ReviewError(422, "UNO_MISSION_EXPERT_UNAVAILABLE") from exc
        raise ReviewError(503, "UNO_MISSION_MODEL_UNAVAILABLE") from exc


async def infer(system: str, body: dict, verify, *, profile=None) -> str:
    """Bind the visible expert's model before setup and again before send."""
    try:
        config = await _target(profile) if profile is not None else None

        async def authorize():
            if profile is not None and await _target(profile) != config:
                raise ScopeChanged()
            await verify()

        if config:
            body = {
                **body,
                "expert": {
                    "name": synthesis.outbound_text(config.name, 80),
                    "role": synthesis.outbound_text(config.description, 240),
                },
            }
        messages = synthesis.text_messages(
            system,
            json.dumps(body, ensure_ascii=False),
        )
        # The worker's lease is 150s. Leave time for model setup, validating
        # references and committing a durable receipt after a longer draft.
        timeout = (
            100 if profile is not None else synthesis.MODEL_TIMEOUT_SECONDS
        )
        async with asyncio.timeout(timeout):
            result = await synthesis.call_text_model(
                messages,
                expert_config=config,
                before_send=authorize,
            )
        await authorize()
        if not result.strip() or len(result) > 8192:
            raise ReviewError(502, "UNO_MISSION_INVALID_RESPONSE")
        return result.strip()
    except (ScopeChanged, ReviewError):
        raise
    except TimeoutError as exc:
        raise ReviewError(504, "UNO_MISSION_MODEL_TIMEOUT") from exc
    except ProviderDisabledError as exc:
        raise ReviewError(503, "UNO_MISSION_MODEL_DISABLED") from exc
    except synthesis.TruncatedResponse as exc:
        raise ReviewError(502, "UNO_MISSION_TRUNCATED") from exc
    except synthesis.ModelIssue as exc:
        raise ReviewError(502, "UNO_MISSION_INVALID_RESPONSE") from exc
    except Exception as exc:
        raise ReviewError(503, "UNO_MISSION_MODEL_UNAVAILABLE") from exc
