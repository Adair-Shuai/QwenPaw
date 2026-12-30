# -*- coding: utf-8 -*-
"""Check literal text in OfficeCLI query objects without echoing their body."""

import re

_PLACEHOLDER = re.compile(
    r"\{\{[^{}\r\n]{1,80}\}\}|"
    r"【[^【】\r\n]{0,40}待(?:补充|填写|确认)[^【】\r\n]{0,32}】",
)
_MAX_PATHS = 3
_MAX_MARKERS = 8


def validate_required_text(required_text: list[str] | None) -> str | None:
    """An omitted or empty list disables the optional content check."""
    if required_text is None:
        return None
    if (
        not isinstance(required_text, list)
        or len(required_text) > 12
        or any(
            not isinstance(text, str) or not text.strip() or len(text) > 120
            for text in required_text
        )
    ):
        return "Use up to 12 non-empty phrases of at most 120 characters each."
    return None


def _incomplete(reason: str) -> dict:
    return {
        "status": "unverified",
        "error_code": "OFFICE_CONTENT_UNVERIFIED",
        "error": reason,
        "checked_objects": 0,
        "matches": [],
        "missing": [],
        "placeholders": [],
        "placeholders_omitted": 0,
    }


def check_content(result: dict, required_text: list[str]) -> dict:
    """Locate phrases within individual paragraphs, cells or slide shapes."""
    error = validate_required_text(required_text)
    if error or not required_text:
        return _incomplete(error or "No phrases were provided.")
    if (
        not isinstance(result, dict)
        or result.get("ok", result.get("success")) is not True
        or result.get("success", True) is not True
        or result.get("exit_code")
        or result.get("error")
    ):
        return _incomplete("OfficeCLI could not query the document.")
    data = result.get("data")
    if not isinstance(data, dict):
        return _incomplete("OfficeCLI returned no query data.")
    objects = data.get("results")
    if (
        not isinstance(objects, list)
        or type(data.get("matches")) is not int
        or data["matches"] != len(objects)
        or any(
            result.get(key) or data.get(key)
            for key in ("truncated", "hasMore", "has_more", "omitted")
        )
    ):
        return _incomplete("OfficeCLI returned incomplete query results.")

    return _match_objects(objects, required_text)


def _match_objects(objects: list, required_text: list[str]) -> dict:
    """Match literal phrases in a complete query result."""
    locations = {text: [] for text in required_text}
    placeholders = []
    omitted = 0
    for obj in objects:
        if not isinstance(obj, dict) or obj.get("truncated"):
            return _incomplete("An OfficeCLI object is missing or truncated.")
        path = obj.get("path")
        if not isinstance(path, str) or not path.strip():
            return _incomplete("An OfficeCLI object lacks a usable path.")
        text = obj.get("text")
        # Image-only shapes may have a preview or name but no visible text.
        if text is None and ("/shape[" in path or obj.get("type") == "shape"):
            continue
        if not isinstance(text, str):
            return _incomplete("An OfficeCLI object lacks readable text.")
        for phrase, paths in locations.items():
            if (
                len(paths) < _MAX_PATHS
                and phrase in text
                and path not in paths
            ):
                paths.append(path)
        for marker in _PLACEHOLDER.finditer(text):
            if len(placeholders) < _MAX_MARKERS:
                placeholders.append({"path": path, "marker": marker[0]})
            else:
                omitted += 1

    missing = [phrase for phrase, paths in locations.items() if not paths]
    return {
        "status": "review" if missing or placeholders else "passed",
        "checked_objects": len(objects),
        "matches": [
            {"text": phrase, "paths": paths}
            for phrase, paths in locations.items()
            if paths
        ],
        "missing": missing,
        "placeholders": placeholders,
        "placeholders_omitted": omitted,
    }
