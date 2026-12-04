# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Byte-preserving input documents, without claiming simulator syntax
validation.
"""

from __future__ import annotations

from pathlib import Path

from ..errors import ReservoirIOError
from ..models import (
    Capability,
    DataKind,
    DeckDocument,
    Format,
    ReadOptions,
    ReservoirData,
    WriteOptions,
)
from .base import Adapter


class DocumentAdapter(Adapter):
    id = "documents"
    capabilities = tuple(
        Capability(
            format=fmt,
            kind=DataKind.DOCUMENT,
            write=True,
            backend="stdlib",
            limitations=[
                "Text preservation only; no automatic translation of simulator"
                " physics.",
            ],
        )
        for fmt in (Format.ECLIPSE_DECK, Format.CMG_DECK)
    )

    def read(
        self,
        path: Path,
        format: Format,
        kind: DataKind,
        options: ReadOptions,
    ) -> DeckDocument:
        options.require_supported({"encoding"})
        raw = path.read_bytes()
        if b"\x00" in raw:
            raise ReservoirIOError(
                "invalid_document",
                "Binary data cannot be treated as a text deck.",
            )
        document = DeckDocument(
            raw=raw,
            format=format,
            encoding=options.encoding,
        )
        _ = (
            document.text
        )  # Check decoding now; never replace undecodable source bytes.
        return document

    def write(
        self,
        data: ReservoirData,
        path: Path,
        format: Format,
        options: WriteOptions,
    ) -> list[str]:
        if not isinstance(data, DeckDocument) or data.format != format:
            raise ReservoirIOError(
                "unsupported_conversion",
                "Whole-deck cross-simulator translation is not implemented.",
            )
        if options.keyword is not None or options.table_type is not None:
            raise ReservoirIOError(
                "unsupported_option",
                "Document copying does not edit keywords.",
            )
        path.write_bytes(data.raw)
        return [
            "Preserved source document; native simulator syntax has not been"
            " checked.",
        ]

    def readback_options(
        self,
        data: ReservoirData,
        options: WriteOptions,
    ) -> ReadOptions:
        assert isinstance(data, DeckDocument)
        return ReadOptions(encoding=data.encoding)
