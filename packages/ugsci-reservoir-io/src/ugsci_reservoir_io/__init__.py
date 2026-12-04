# -*- coding: utf-8 -*-
"""UGSci Reservoir IO: typed reservoir data operations for Python and agents.
"""

from .api import ReservoirIO, describe_data
from .checkers import (
    DeckCheckBackend,
    DeckCheckOptions,
    StaticChecker,
    StaticCheckReport,
)
from .errors import ReservoirIOError
from .models import (
    DataKind,
    DataMetadata,
    DeckDocument,
    Format,
    GridData,
    PropertyData,
    ReadOptions,
    TableData,
    ValidationReport,
    WriteOptions,
    WriteReceipt,
)
from .operations import ScaleProperty, scale_property
from .text_edit import LineScope, PatchResult, TextEdit, patch_document

__version__ = "0.1.0"

__all__ = [
    "DataKind",
    "DataMetadata",
    "DeckCheckBackend",
    "DeckCheckOptions",
    "DeckDocument",
    "Format",
    "GridData",
    "LineScope",
    "PatchResult",
    "PropertyData",
    "ReadOptions",
    "ReservoirIO",
    "ReservoirIOError",
    "ScaleProperty",
    "StaticCheckReport",
    "StaticChecker",
    "TableData",
    "TextEdit",
    "ValidationReport",
    "WriteOptions",
    "WriteReceipt",
    "describe_data",
    "patch_document",
    "scale_property",
]
