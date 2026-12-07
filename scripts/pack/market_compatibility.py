"""Project plugin compatibility onto the two published Windows/macOS desktop releases."""

import json
from dataclasses import dataclass

from packaging.version import Version

DESKTOP_INDEX = "metadata/apps/desktop/index.json"
WINDOW = "supported_desktop_versions"
MINIMUM = "marketplace_minimum"
DECLARED = "declared_qwenpaw_version"


@dataclass(frozen=True)
class DesktopWindow:
    oldest: Version
    newest: Version
    catalog_minimum: Version

    @property
    def versions(self):
        return [str(self.oldest), str(self.newest)]


def desktop_window(raw):
    if not raw:
        raise ValueError("Published desktop index is missing")
    index = json.loads(raw)
    histories = []
    latest = set()
    for name in ("win-tauri", "mac-tauri"):
        platform = index["platforms"][name]
        versions = platform["versions"]
        if platform["latest"] not in versions:
            raise ValueError(f"{name}: latest is missing from desktop history")
        rows = [index["files"][key] for key in versions]
        if any(row["platform"] != name for row in rows):
            raise ValueError(
                f"{name}: desktop history contains another platform"
            )
        current = Version(index["files"][platform["latest"]]["version"])
        latest.add(current)
        history = {Version(row["version"]) for row in rows}
        histories.append(
            {version for version in history if version <= current}
        )
    common = sorted(histories[0] & histories[1])
    if len(latest) != 1 or len(common) < 2 or common[-1] not in latest:
        raise ValueError("Two common published desktop versions are required")
    oldest, newest = common[-2:]
    minimum = oldest
    if oldest == Version(oldest.base_version):
        # Shipped clients compare stable minima to the host's *base* release.
        # Use an explicit RC above every published RC for that base, so a
        # stable cutoff cannot accidentally reopen the market to earlier betas.
        candidates = (
            v.pre[1]
            for v in set.union(*histories)
            if v.base_version == oldest.base_version
            and v.pre
            and v.pre[0] == "rc"
        )
        minimum = Version(
            f"{oldest.base_version}rc{max(candidates, default=0) + 1}"
        )
    return DesktopWindow(oldest, newest, minimum)


def publication_window(catalog, read):
    window = desktop_window(read(DESKTOP_INDEX))
    previous = catalog.get(WINDOW)
    if previous and (
        window.oldest < Version(previous[0])
        or window.newest < Version(previous[1])
    ):
        raise ValueError("Refusing to roll back marketplace compatibility")
    return window


def catalog_window(catalog, read):
    if WINDOW not in catalog:
        return publication_window(catalog, read)
    oldest, newest = map(Version, catalog[WINDOW])
    minimum = Version(catalog[MINIMUM])
    if (
        oldest >= newest
        or minimum > oldest
        or minimum.base_version != oldest.base_version
    ):
        raise ValueError("Invalid marketplace compatibility window")
    return DesktopWindow(oldest, newest, minimum)


def bucket_window(catalog, bucket):
    return catalog_window(catalog, lambda key: bucket.get_object(key).read())


def declared_row(row):
    """Recover the catalog input so retries still compare the declared metadata."""
    row = dict(row)
    if DECLARED in row:
        declared = row.pop(DECLARED)
        if declared is None:
            row.pop("qwenpaw_version", None)
        else:
            row["qwenpaw_version"] = declared
    return row


def market_row(row, window):
    row = declared_row(row)
    declared = row.get("qwenpaw_version")
    bounds = (
        declared
        if declared is not None
        else {
            "min": row.get("min_version"),
            "max": row.get("max_version"),
        }
    )
    lower = Version(bounds["min"]) if bounds.get("min") else None
    upper = bounds.get("max")
    if not upper:
        # The installed client derives the next minor from an explicit minimum.
        # With no declared range, keep every host in the supported window.
        base = lower or window.newest
        upper = f"{base.major}.{base.minor + 1}.0"
    Version(upper)
    floor = window.catalog_minimum
    if lower and lower != Version(window.oldest.base_version):
        floor = max(floor, lower)
    row[DECLARED] = declared
    row["qwenpaw_version"] = {"min": str(floor), "max": upper}
    return row
