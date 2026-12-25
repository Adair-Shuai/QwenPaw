# -*- coding: utf-8 -*-
"""Trust background receipts only on hosts with full caller identity."""

from importlib import import_module

try:
    task_store = import_module("qwenpaw.app.task_store")
except ModuleNotFoundError as exc:
    # b5's in-process task list does not prove which owner, expert or chat
    # produced the result. Never match a receipt by session ID alone.
    if exc.name != "qwenpaw.app.task_store":
        raise
    task_store = None
