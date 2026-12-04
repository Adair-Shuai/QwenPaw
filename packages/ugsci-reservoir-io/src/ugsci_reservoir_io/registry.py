# -*- coding: utf-8 -*-
# The reservoir API and adapter protocol expose the format keyword.
# pylint: disable=redefined-builtin
"""Deterministic adapter routing and discoverable support boundaries."""

from __future__ import annotations

import importlib.util
from collections.abc import Iterable

from .adapters.base import Adapter
from .adapters.documents import DocumentAdapter
from .adapters.exchange import ExchangeAdapter
from .adapters.res2df import Res2dfAdapter
from .adapters.resdata import ResdataAdapter
from .adapters.rsimpy import RsimpyAdapter
from .adapters.xtgeo import XTGeoAdapter
from .errors import ReservoirIOError
from .models import Capability, DataKind, Format


class AdapterRegistry:
    (
        "Resolve explicit format/kind pairs; extensions alone never choose a "
        "writer."
    )

    def __init__(self, adapters: Iterable[Adapter] | None = None) -> None:
        self._routes: dict[
            tuple[Format, DataKind],
            tuple[Adapter, Capability],
        ] = {}
        providers = (
            adapters
            if adapters is not None
            else (
                DocumentAdapter(),
                ExchangeAdapter(),
                XTGeoAdapter(),
                RsimpyAdapter(),
                Res2dfAdapter(),
                ResdataAdapter(),
            )
        )
        for adapter in providers:
            self.register(adapter)

    def register(self, adapter: Adapter) -> None:
        (
            "Register an adapter, rejecting ambiguous routes before changing "
            "state."
        )
        keys = [(cap.format, cap.kind) for cap in adapter.capabilities]
        if len(keys) != len(set(keys)) or any(
            key in self._routes for key in keys
        ):
            raise ReservoirIOError(
                "duplicate_adapter",
                "An adapter route is already registered.",
                adapter=adapter.id,
            )
        for cap in adapter.capabilities:
            self._routes[(cap.format, cap.kind)] = (adapter, cap)

    def resolve(
        self,
        format: Format,
        kind: DataKind,
        operation: str,
    ) -> Adapter:
        route = self._routes.get((format, kind))
        if route is None or not getattr(route[1], operation, False):
            raise ReservoirIOError(
                "unsupported_operation",
                "Format/object/operation is not supported.",
                format=format.value,
                kind=kind.value,
                operation=operation,
            )
        return route[0]

    def capabilities(self) -> list[dict[str, object]]:
        """Describe supported operations separately from installed
        dependencies.

        Discovery does not import native modules. An installed module may still
        fail to load its shared libraries, which is reported at operation time.
        """
        result: list[dict[str, object]] = []
        for adapter, cap in self._routes.values():
            missing = [
                name
                for name in cap.dependencies
                if importlib.util.find_spec(name) is None
            ]
            result.append(
                {
                    **cap.model_dump(mode="json"),
                    "adapter": adapter.id,
                    "dependencies_present": not missing,
                    "missing_dependencies": missing,
                    "runtime_verified": False,
                },
            )
        return result
