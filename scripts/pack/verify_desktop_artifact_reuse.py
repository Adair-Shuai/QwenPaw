"""Validate the GitHub comparison before reusing another commit's desktop build."""

import json
import sys


def _release_metadata(path: str) -> bool:
    return (
        path in {
            ".pre-commit-config.yaml",
            "README.md",
            "README_zh.md",
            "RELEASING.md",
            "RELEASING_zh.md",
            "scripts/fork_backend_suites.json",
            "scripts/verify_update_regressions.py",
        }
        or path.startswith("tests/")
        or (path.startswith("docs/") and path.endswith(".md"))
    )


def comparison_paths(comparison: dict) -> list[str]:
    if comparison.get("status") not in {"ahead", "identical"}:
        raise ValueError("Desktop artifact source is not an ancestor")
    files = comparison.get("files")
    # The compare API returns at most 300 files across all pages. Exactly 300
    # also cannot establish that every path was included.
    if not isinstance(files, list) or len(files) >= 300:
        raise ValueError(
            "Missing or possibly truncated desktop artifact comparison",
        )
    if not files and comparison["status"] != "identical":
        raise ValueError("No changed paths were attested for these commits")
    changed = []
    for change in files:
        if not isinstance(change, dict):
            raise ValueError("Missing desktop artifact change metadata")
        paths = [change.get("filename")]
        if (
            change.get("status") in {"renamed", "copied"}
            or "previous_filename" in change
        ):
            paths.append(change.get("previous_filename"))
        for path in paths:
            if not isinstance(path, str) or not path or not path.isprintable():
                raise ValueError(f"Invalid path in desktop artifact comparison: {path!r}")
            changed.append(path)
    return changed


def verify_comparison(comparison: dict) -> None:
    for path in comparison_paths(comparison):
        if not _release_metadata(path):
            raise ValueError(f"Desktop artifacts cannot cross product change: {path!r}")


if __name__ == "__main__":
    try:
        comparison_payload = json.load(sys.stdin)
        if sys.argv[1:] == ["--paths"]:
            for changed_path in comparison_paths(comparison_payload):
                print(changed_path)
        else:
            verify_comparison(comparison_payload)
    except (ValueError, TypeError, AttributeError) as error:
        sys.exit(
            f"::error::{error}. Build desktop artifacts from the selected commit.",
        )
