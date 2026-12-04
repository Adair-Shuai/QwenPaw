# -*- coding: utf-8 -*-
"""Small deterministic numerical operations, independent of file formats."""

from __future__ import annotations

import math

import numpy as np
from pydantic import Field

from .errors import ReservoirIOError
from .models import Contract, PropertyData


class ScaleProperty(Contract):
    """Multiply active cells within zero-based, half-open I/J/K intervals."""

    factor: float = Field(gt=0, allow_inf_nan=False)
    bounds: tuple[
        tuple[int, int],
        tuple[int, int],
        tuple[int, int],
    ] | None = None


def scale_property(
    data: PropertyData,
    operation: ScaleProperty,
) -> PropertyData:
    (
        "Return a modified copy, retaining the input array and inactive-cell "
        "mask."
    )
    bounds = operation.bounds or tuple((0, int(n)) for n in data.values.shape)
    for (start, stop), size in zip(bounds, data.values.shape, strict=True):
        if not 0 <= start < stop <= size:
            raise ReservoirIOError(
                "invalid_selection",
                "Bounds must satisfy 0 <= start < stop <= dimension.",
            )
    selection = tuple(slice(start, stop) for start, stop in bounds)
    values = np.ma.array(data.values, dtype=np.float64, copy=True)
    selected_count = int(values[selection].count())
    values[selection] *= operation.factor
    if not np.isfinite(values.compressed()).all() or not math.isfinite(
        operation.factor,
    ):
        raise ReservoirIOError(
            "nonfinite_values",
            "Scaling would create nonfinite active values.",
        )
    metadata = data.metadata.model_copy(deep=True)
    metadata.attributes["last_operation"] = {
        "operation": "scale_property",
        "factor": operation.factor,
        "bounds": [[start, stop] for start, stop in bounds],
        "indexing": "zero-based-half-open",
        "selected_active_cells": selected_count,
    }
    return PropertyData(values, metadata)
