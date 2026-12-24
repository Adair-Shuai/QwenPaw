# -*- coding: utf-8 -*-
"""Tests for runtime prompt contributors."""

from types import SimpleNamespace

import pytest

from qwenpaw.runtime.prompt_contributors import (
    WorkspacePromptFilesContributor,
    build_default_prompt_manager,
)


def _ctx(tmp_path, system_prompt_files):
    return SimpleNamespace(
        workspace_dir=str(tmp_path),
        agent_id="test_agent",
        extras={
            "agent_config": SimpleNamespace(
                system_prompt_files=system_prompt_files,
                language="en",
            ),
            "heartbeat_enabled": False,
            "language": "en",
            "memory_manager": None,
        },
    )


def test_file_references_are_in_the_actual_default_prompt(tmp_path):
    prompt = build_default_prompt_manager().build_sync(_ctx(tmp_path, []))
    assert "### File references" in prompt
    assert "[implementation](src/app.py#L12)" in prompt
    assert "src/app.py#L12-L18" in prompt
    assert "<docs/research notes.md#L8>" in prompt
    assert "Only cite paths and line numbers verified" in prompt
    assert "Keep the exact directory and filename" in prompt
    assert "Never invent a file path or download URL" in prompt


def test_workspace_prompt_files_respects_disabled_files(tmp_path):
    """Configured prompt file list gates SOUL.md and PROFILE.md."""
    (tmp_path / "AGENTS.md").write_text("agents body", encoding="utf-8")
    (tmp_path / "SOUL.md").write_text("soul body", encoding="utf-8")
    (tmp_path / "PROFILE.md").write_text("profile body", encoding="utf-8")

    prompt = build_default_prompt_manager().build_sync(
        _ctx(tmp_path, ["AGENTS.md"]),
    )

    assert "# AGENTS.md" in prompt
    assert "agents body" in prompt
    assert "# SOUL.md" not in prompt
    assert "soul body" not in prompt
    assert "# PROFILE.md" not in prompt
    assert "profile body" not in prompt


def test_workspace_prompt_files_empty_list_disables_workspace_markdown(
    tmp_path,
):
    """An empty configured list is meaningful and disables markdown files."""
    (tmp_path / "AGENTS.md").write_text("agents body", encoding="utf-8")
    (tmp_path / "SOUL.md").write_text("soul body", encoding="utf-8")
    (tmp_path / "PROFILE.md").write_text("profile body", encoding="utf-8")

    fragment = WorkspacePromptFilesContributor().contribute_sync(
        _ctx(tmp_path, []),
    )

    assert fragment is None


def test_workspace_prompt_files_preserves_configured_order_and_custom_files(
    tmp_path,
):
    """Configured file order is the rendered prompt order."""
    (tmp_path / "AGENTS.md").write_text("agents body", encoding="utf-8")
    (tmp_path / "PROFILE.md").write_text("profile body", encoding="utf-8")
    (tmp_path / "CUSTOM.md").write_text("custom body", encoding="utf-8")

    fragment = WorkspacePromptFilesContributor().contribute_sync(
        _ctx(tmp_path, ["PROFILE.md", "CUSTOM.md", "AGENTS.md"]),
    )

    assert fragment is not None
    assert fragment.index("# PROFILE.md") < fragment.index("# CUSTOM.md")
    assert fragment.index("# CUSTOM.md") < fragment.index("# AGENTS.md")


def test_workspace_prompt_files_skips_parent_traversal(tmp_path):
    """Configured prompt files cannot escape the workspace via ``..``."""
    outside = tmp_path.parent / f"{tmp_path.name}_secret.md"
    outside.write_text("secret body", encoding="utf-8")
    (tmp_path / "AGENTS.md").write_text("agents body", encoding="utf-8")

    fragment = WorkspacePromptFilesContributor().contribute_sync(
        _ctx(tmp_path, [f"../{outside.name}", "AGENTS.md"]),
    )

    assert fragment is not None
    body = str(fragment)
    assert "secret body" not in body
    assert "agents body" in body


def test_workspace_prompt_files_skips_symlink_escape(tmp_path):
    """Configured prompt files cannot escape through symlinks."""
    outside = tmp_path.parent / f"{tmp_path.name}_symlink_secret.md"
    outside.write_text("secret body", encoding="utf-8")
    link = tmp_path / "LINK.md"
    try:
        link.symlink_to(outside)
    except (OSError, NotImplementedError):
        pytest.skip("symlinks are not available on this platform")
    fragment = WorkspacePromptFilesContributor().contribute_sync(
        _ctx(tmp_path, ["LINK.md"]),
    )

    assert fragment is None


def test_legacy_default_identity_is_not_a_first_turn_instruction(tmp_path):
    """Existing workspaces keep their own identity, user notes and files."""
    from qwenpaw.agents.prompt import build_system_prompt_from_working_dir

    profile = tmp_path / "PROFILE.md"
    legacy = """## 身份

- **名字：**
  *（挑个你喜欢的）*
- **定位：**
  *（AI？机器人？使魔？机器里的幽灵？还是更怪的？）*
- **风格：**
  *（你给人什么感觉？犀利？温暖？混乱？冷静？）*
- **其他**
  *（用户设置的其他内容）*


## 用户资料

称呼我为李工。"""
    profile.write_bytes(legacy.replace("\n", "\r\n").encode())
    original = profile.read_bytes()
    (tmp_path / "SOUL.md").write_text(
        "_你不是聊天机器人。你在成为某个人。_\n\n## 核心准则\n遵守格式",
        encoding="utf-8",
    )
    files = ["SOUL.md", "PROFILE.md"]
    for result in (
        build_default_prompt_manager().build_sync(_ctx(tmp_path, files)),
        build_system_prompt_from_working_dir(tmp_path, enabled_files=files),
    ):
        assert "称呼我为李工" in result
        assert "遵守格式" in result
        assert "挑个你喜欢的" not in result
        assert "你在成为某个人" not in result
    assert profile.read_bytes() == original

    custom = legacy.replace("挑个你喜欢的", "储层建模顾问")
    profile.write_text(custom, encoding="utf-8")
    result = build_default_prompt_manager().build_sync(_ctx(tmp_path, files))
    assert "储层建模顾问" in result
    assert "称呼我为李工" in result


def test_new_workspace_uses_configured_identity_without_a_naming_interview(
    tmp_path,
):
    """Check the shipped English and Chinese profiles through the runtime."""
    from pathlib import Path

    from qwenpaw.agents import prompt

    templates = Path(prompt.__file__).parent / "md_files"
    for language in ("zh", "en"):
        files = ["SOUL.md", "PROFILE.md"]
        for name in files:
            (tmp_path / name).write_bytes(
                (templates / language / name).read_bytes(),
            )
        result = build_default_prompt_manager().build_sync(
            _ctx(tmp_path, files),
        )
        assert "UGSci" in result
        assert "机器里的幽灵" not in result
        assert "ghost in the machine" not in result
        assert "pick something you like" not in result
