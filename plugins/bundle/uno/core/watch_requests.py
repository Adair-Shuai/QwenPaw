# -*- coding: utf-8 -*-
"""Recognize explicit study assignments in the user's current utterance."""

import re
from dataclasses import dataclass

from .models import Ask, Preferences, topic_key


@dataclass(frozen=True)
class WatchRequest:
    kind: str
    topic: str = ""


_LIST = re.compile(
    r"(?:你)?(?:现在|目前)?(?:在)?(?:帮我)?(?:正在)?"
    r"(?:盯着?|跟踪|关注)(?:的)?(?:是)?(?:什么|哪些)(?:主题|项目|事情|事)?"
    r"|(?:我|你)(?:现在|目前)?(?:有)?哪些(?:关注主题|委托|关注的项目)"
    r"|(?:列出|查看|显示)(?:我的|你在关注的)?(?:关注主题|关注的项目|委托)"
    r"|what (?:are you (?:currently )?(?:watching|tracking|following)"
    r"(?: for me)?|am i (?:tracking|following))"
    r"|(?:list|show)(?: me)? (?:my |the )?"
    r"(?:watchlist|watch list|tracked topics)",
    re.I,
)
_WATCH = re.compile(
    r"(?:那就|那)?(?:以后|今后|从现在开始)?(?:请)?(?:你)?(?:帮我|替我|给我)?"
    r"(?:持续|继续|长期|开始)?(?:盯着|盯住|盯一下|留意|关注|跟踪|跟进)"
    r"(?:一下|下)?\s*(.*)"
    r"|(?:please )?(?:keep an eye on|start tracking|watch|track|follow)"
    r"(?:\s+(.*))?",
    re.I,
)
_UNWATCH = re.compile(
    r"(?:请)?(?:你)?(?:帮我)?(?:取消关注|停止(?:关注|跟踪|跟进)|不再(?:关注|跟踪)|别再盯着)\s*(.+)"
    r"|(?:please )?(?:stop (?:watching|tracking|following)|unwatch|unfollow)"
    r"\s+(.+)",
    re.I,
)
_QUOTES = {"「": "」", "『": "』", "“": "”", '"': '"', "«": "»", "'": "'"}
_REFERENCE = {
    "这个项目",
    "这个主题",
    "这件事",
    "刚才那个项目",
    "它",
    "this project",
    "this topic",
    "that project",
    "it",
}
_REPORT_TAIL = re.compile(
    r"(?:[，,、]\s*|\s*)(?:有(?:新)?(?:进展|动态|消息|变化|更新)"
    r"(?:时|的话)?(?:就)?(?:告诉我|通知我|提醒我|跟我说)(?:一下|一声)?"
    r"|有(?:新)?(?:进展|动态|更新)(?:时)?(?:请)?提醒(?:我)?)$"
    r"|,\s*(?:let me know|tell me|notify me)(?: (?:if|when) .*)?$",
    re.I,
)


def _subject(raw: str) -> str:
    text = raw.strip()
    if text[:1] in _QUOTES and _QUOTES[text[0]] == text[-1:]:
        text = text[1:-1].strip()
    if not (2 <= len(text) <= 40 and any(c.isalnum() for c in text)):
        return ""
    if not all(c.isalnum() or c in " -_+./&·" for c in text):
        return ""
    if re.search(
        r"(?:然后|以及|并且|什么时候|怎么|哪些|什么|吗|是否|之后|如果|假如|"
        r"要是|不要|不用了|取消吧|算了|提醒我|告诉我|\band\b|\bwhen\b|\bif\b)",
        text,
        re.I,
    ):
        return ""
    return text


def _previous_subject(request: Ask) -> str:
    # Only a topic explicitly named by the user in their previous question.
    # Never pick a subject by reading a model response or source content.
    previous = (request.previous_questions[-1:] or [""])[0].strip()
    project = re.fullmatch(
        r"(?:请)?(?:帮我)?(?:总结|查|看看|梳理)(?:一下)?\s*"
        r"([\w -]{1,38}项目)(?:的)?(?:最近|近期|最新)?(?:的)?(?:进展|动态|工作)[。？?]?",
        previous,
    )
    if project and project[1] not in _REFERENCE:
        return _subject(project[1])
    if not re.match(
        r"^(?:检索|搜索|查|对照|比较|查询|帮我(?:查|盯|关注)|关注|"
        r"search|find|compare|look up|track|watch|keep an eye on)\s*",
        previous,
        re.I,
    ):
        return ""
    quoted = re.findall(
        r'「([^「」]+)」|“([^“”]+)”|«([^«»]+)»|"([^"]+)"',
        previous,
    )
    if len(quoted) == 1:
        return _subject(next(text for text in quoted[0] if text))
    return ""


def _clarification(request: Ask, question: str) -> WatchRequest | None:
    if (
        not request.previous_questions
        or question != request.question.strip().rstrip("。.!！")
    ):
        return None
    prior = request.previous_questions[-1].strip().rstrip("。.!！?？")
    before = _UNWATCH.fullmatch(prior) or _WATCH.fullmatch(prior)
    if not before:
        return None
    subject = next(
        (value.strip() for value in before.groups() if value),
        "",
    )
    if subject and subject.casefold() not in _REFERENCE:
        return None
    if question.casefold() in {"不用了", "算了", "取消", "never mind", "cancel"}:
        return WatchRequest("dismiss")
    topic = _subject(question)
    if not topic:
        return None
    return WatchRequest(
        "unwatch" if _UNWATCH.fullmatch(prior) else "watch",
        topic,
    )


def watch_request(request: Ask) -> WatchRequest | None:
    question = request.question.strip().rstrip("。.!！?？").strip()
    if _LIST.fullmatch(question):
        return WatchRequest("list")
    if (
        question.endswith(("吗", "么", "呢"))
        or re.match(r"(?:关注|跟踪|跟进)的", question)
        or request.question.rstrip().endswith(("?", "？"))
    ):
        # “关注的项目有新进展吗？” must still retrieve actual progress.
        return None
    match = _UNWATCH.fullmatch(question)
    kind = "unwatch" if match else "watch"
    match = match or _WATCH.fullmatch(question)
    if not match:
        return _clarification(request, question)
    raw = next((value for value in match.groups() if value), "").strip()
    raw = _REPORT_TAIL.sub("", raw).strip()
    raw = re.sub(r"(?:的进展|的动态| for me)$", "", raw, flags=re.I)
    if raw.casefold() in _REFERENCE:
        return WatchRequest(kind, _previous_subject(request))
    return WatchRequest(kind, _subject(raw))


def revised_topics(
    prefs: Preferences,
    topic: str,
    *,
    add: bool,
    position: int | None,
) -> Preferences:
    topics = list(prefs.watch_topics)
    key = topic_key(topic)
    if add:
        if not any(topic_key(label) == key for label in topics):
            topics.insert(len(topics) if position is None else position, topic)
    else:
        topics = [label for label in topics if topic_key(label) != key]
    return Preferences.model_validate(
        {**prefs.model_dump(), "watch_topics": topics},
    )


def _proposal_problem(
    request: WatchRequest,
    prefs: Preferences,
    english: bool,
    scoped: bool,
) -> str | None:
    if not request.topic:
        return (
            "Which project or topic did you mean? For example, “Track Atlas”."
            if english
            else "你想让我关注哪个具体主题？请带上项目名，例如“帮我盯着「青山项目」”。"
        )
    if scoped:
        return (
            "A watch covers all permitted experts. Select all and ask again."
            if english
            else "主题关注会查看全部允许访问的专家。请切换到“全部专家”，再交给我关注。"
        )
    watching = any(
        topic_key(t) == topic_key(request.topic) for t in prefs.watch_topics
    )
    if request.kind == "watch" and watching:
        return (
            f"{request.topic} is already on your watch list."
            if english
            else f"「{request.topic}」已经在你的关注清单中。"
        )
    if request.kind == "unwatch" and not watching:
        return (
            f"{request.topic} is not on your watch list."
            if english
            else f"你的关注清单中没有「{request.topic}」。"
        )
    if request.kind == "watch" and len(prefs.watch_topics) >= 8:
        return (
            "Your watch list is full. Remove a topic and ask again."
            if english
            else "8 个关注位置已满。取消一个旧主题后可以再交给我。"
        )
    return None


def watch_reply(
    request: WatchRequest,
    prefs: Preferences,
    *,
    english: bool,
    scoped: bool,
) -> tuple[str, bool]:
    labels = {topic_key(t): t for t in prefs.watch_topics}
    if request.kind == "dismiss":
        return (
            "Your watch list is unchanged." if english else "好的，你的关注清单保持原样。",
            False,
        )
    if request.kind == "list":
        if not labels:
            return (
                "Your watch list is empty." if english else "你目前没有交给我关注的主题。",
                False,
            )
        intro = "Your watch list: " if english else "你交给我关注的主题有"
        state = (
            (
                " Project alerts are enabled."
                if prefs.proactive
                else " Project alerts are paused."
            )
            if english
            else ("。主动提醒已开启。" if prefs.proactive else "。主动提醒已暂停。")
        )
        separator = ", " if english else "、"
        return intro + separator.join(labels.values()) + state, False
    problem = _proposal_problem(request, prefs, english, scoped)
    if problem:
        return problem, False
    if request.kind == "unwatch":
        return (
            f"Remove {request.topic} from your watch list?"
            if english
            else f"要结束对「{request.topic}」的关注吗？确认后我会移除这个主题。",
            True,
        )
    active = (
        (
            " While UGSci runs, I can check for new work in matching chats "
            "even after you leave Uno."
            if prefs.proactive
            else " Alerts are paused. I can save the topic until you resume."
        )
        if english
        else (
            "。UGSci 运行期间，离开此页后我也会检查标题匹配的新会话进展，回来可以在简报中查看。"
            if prefs.proactive
            else "。主动提醒现已暂停，恢复提醒后我会留意新的匹配进展。"
        )
    )
    return (
        f"Add {request.topic} to your watch list?"
        if english
        else f"确认后，我会开始关注「{request.topic}」"
    ) + active, True
