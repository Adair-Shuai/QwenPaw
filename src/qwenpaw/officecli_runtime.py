# -*- coding: utf-8 -*-
"""Process settings for the host-managed, release-pinned OfficeCLI engine."""

import os
import shutil
import tempfile
from collections.abc import Iterator, Mapping
from contextlib import contextmanager
from pathlib import Path


@contextmanager
def saved_office_copy(source: Path) -> Iterator[Path]:
    """Read the saved bytes under a new name, never a stale OfficeCLI resident.

    NO_AUTO_RESIDENT prevents creation, but does not bypass an already open
    document. Closing that resident could flush its old contents onto disk.
    """
    with tempfile.TemporaryDirectory(prefix="office-read-") as directory:
        snapshot = Path(directory) / source.name
        shutil.copyfile(source, snapshot)
        yield snapshot


# Keep the Word preview API available to the workspace router.
saved_word_copy = saved_office_copy


def officecli_environment(
    environment: Mapping[str, str] | None = None,
    **overrides: str,
) -> dict[str, str]:
    """Preserve caller settings while keeping engine updates host-managed."""
    merged = dict(
        os.environ if environment is None else environment,
        **overrides,
    )
    result = {
        key: value
        for key, value in merged.items()
        if key.upper() != "OFFICECLI_SKIP_UPDATE"
    }
    result["OFFICECLI_SKIP_UPDATE"] = "1"
    return result
