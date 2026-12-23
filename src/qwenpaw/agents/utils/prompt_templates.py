# -*- coding: utf-8 -*-
"""Read old starter text without changing any workspace files."""

# These literal blocks shipped with older workspaces. Match the entire
# identity section so a customized name, role or style is never replaced.
_LEGACY_IDENTITIES = (
    """## 身份

- **名字：**
  *（挑个你喜欢的）*
- **定位：**
  *（AI？机器人？使魔？机器里的幽灵？还是更怪的？）*
- **风格：**
  *（你给人什么感觉？犀利？温暖？混乱？冷静？）*
- **其他**
  *（用户设置的其他内容）*""",
    """## Identity

- **Name:**
  *(pick something you like)*
- **Creature:**
  *(AI? robot? familiar? ghost in the machine? something weirder?)*
- **Vibe:**
  *(how do you come across? sharp? warm? chaotic? calm?)*
- **Other:**
  * Other content set by the user *""",
)
_LEGACY_SOUL_INTROS = (
    "_你不是聊天机器人。你在成为某个人。_",
    "_You're not a chatbot. You're becoming someone._",
)


def omit_starter_questions(filename: str, content: str) -> str:
    """Exclude stock onboarding questions from both prompt builders."""
    if filename not in ("PROFILE.md", "SOUL.md"):
        return content
    text = content.replace("\r\n", "\n")
    blocks = (
        _LEGACY_IDENTITIES if filename == "PROFILE.md" else _LEGACY_SOUL_INTROS
    )
    for block in blocks:
        if text.startswith(block):
            rest = text[len(block) :]
            if not rest or rest.startswith("\n\n## "):
                return rest.lstrip()
            if rest.startswith("\n\n\n## "):
                return rest.lstrip()
    return content
