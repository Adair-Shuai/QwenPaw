# -*- coding: utf-8 -*-
"""Stable error codes shared by the Python, CLI and agent interfaces."""

from __future__ import annotations

from typing import Any


class ReservoirIOError(Exception):
    """A recoverable operation failure with machine-readable details."""

    def __init__(self, code: str, message: str, **details: Any) -> None:
        super().__init__(message)
        self.code = code
        self.details = details

    def as_dict(self) -> dict[str, Any]:
        (
            "Return a JSON-compatible error without converting failure into "
            "success."
        )
        return {
            "code": self.code,
            "message": str(self),
            "details": self.details,
        }
