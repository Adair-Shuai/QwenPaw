# -*- coding: utf-8 -*-
"""Checkpoint persistence for isolated channel workers."""

import json
import os
from types import SimpleNamespace

from qwenpaw.app.channels.isolated_proxy import IsolatedChannelProxy


def test_checkpoint_retries_transient_windows_replace_error(
    tmp_path,
    monkeypatch,
):
    path = tmp_path / "channel_state" / "checkpoint.json"
    channel = SimpleNamespace(_state={}, _state_path=lambda: path)
    params = SimpleNamespace(
        key="stream",
        schema_version=1,
        value={"offset": 7},
    )
    original = os.replace
    attempts = 0

    def temporarily_locked(source, destination):
        nonlocal attempts
        if destination == path:
            attempts += 1
            if attempts == 1:
                error = PermissionError("transient Windows file lock")
                error.winerror = 5
                raise error
        original(source, destination)

    monkeypatch.setattr(os, "replace", temporarily_locked)
    # pylint: disable-next=protected-access
    assert IsolatedChannelProxy._state_operation(channel, "put", params) == {
        "stored": True,
    }
    assert attempts == 2
    assert json.loads(path.read_text(encoding="utf-8")) == {
        "stream": {"schema_version": 1, "value": {"offset": 7}},
    }
