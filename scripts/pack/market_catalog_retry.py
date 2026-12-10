"""Freeze the verified marketplace candidate so a catalog retry can reuse its ZIPs."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

from upload_plugin_artifacts import artifact_plan, check_candidate_versions
from market_compatibility import (
    DECLARED,
    WINDOW,
    catalog_window,
    declared_row,
    market_row,
)


def target_rows(index, identifiers):
    return {
        key: row
        for key, row in index.get("files", {}).items()
        if row.get("plugin_id") in identifiers
    }


def prepare(root, baseline, bucket, source):
    artifact_plan(root, reject_apps=True)
    index = json.loads((root / "index.json").read_bytes())
    identifiers = {row["plugin_id"] for row in index["files"].values()}
    return {
        "source": source,
        "bucket": bucket,
        "index": index,
        "previous": target_rows(baseline, identifiers),
    }


def verified_index(payload, digest, bucket, source, connect):
    if hashlib.sha256(payload).hexdigest() != digest:
        raise ValueError("Saved catalog candidate digest differs")
    receipt = json.loads(payload)
    if (receipt["bucket"], receipt["source"]) != (bucket, source):
        raise ValueError("Saved catalog candidate belongs to another release")
    index = receipt["index"]
    candidates = index["files"]
    store = connect(bucket)
    raw = store.read("metadata/plugins/index.json")
    current = {} if raw is None else json.loads(raw)
    identifiers = {row["plugin_id"] for row in candidates.values()}
    actual = target_rows(current, identifiers)
    previous = receipt["previous"]
    if WINDOW in current:
        window = catalog_window(current, store.read)
        for key, row in actual.items():
            if DECLARED in row and market_row(row, window) != row:
                raise ValueError(
                    f"{key}: published compatibility differs from the market window"
                )

    def declarations(rows):
        return {key: declared_row(row) for key, row in rows.items()}

    if declarations(actual) not in (
        declarations(previous),
        declarations({**previous, **candidates}),
    ):
        raise ValueError(
            "Selected plugin catalog changed since the ZIP upload"
        )
    check_candidate_versions(candidates, actual.values())
    for key, row in candidates.items():
        object_key = row["url"].lstrip("/")
        obj = store.bucket.get_object(object_key)
        checksum = hashlib.sha256()
        total = 0
        while chunk := obj.read(1024 * 1024):
            checksum.update(chunk)
            total += len(chunk)
        if total != row["size_bytes"] or checksum.hexdigest() != row["sha256"]:
            raise ValueError(
                f"{key}: published ZIP differs from saved candidate"
            )
    return index


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bucket", required=True)
    parser.add_argument("--receipt", required=True, type=Path)
    operations = parser.add_subparsers(dest="operation", required=True)
    freeze = operations.add_parser("prepare")
    freeze.add_argument("--root", required=True, type=Path)
    freeze.add_argument("--baseline", required=True, type=Path)
    verify = operations.add_parser("verify")
    verify.add_argument("--sha256", required=True)
    verify.add_argument("--out", required=True, type=Path)
    args = parser.parse_args()
    source = subprocess.check_output(
        ["git", "rev-parse", "HEAD"], text=True
    ).strip()
    if args.operation == "prepare":
        receipt = prepare(
            args.root,
            json.loads(args.baseline.read_bytes()),
            args.bucket,
            source,
        )
        args.receipt.write_text(json.dumps(receipt), encoding="utf-8")
    else:
        from check_plugin_versions import CatalogStore

        index = verified_index(
            args.receipt.read_bytes(),
            args.sha256,
            args.bucket,
            source,
            CatalogStore,
        )
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(index), encoding="utf-8")


if __name__ == "__main__":
    main()
