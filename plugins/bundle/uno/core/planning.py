# -*- coding: utf-8 -*-
"""Small, inspectable retrieval plan. User questions never become actions."""

from __future__ import annotations

import re
from dataclasses import dataclass, replace
from typing import Literal

from .models import Ask, FollowUp, RetrievalIntent
from .periods import (
    InvalidPeriod,
    calendar_window,
    compare_previous,
    previous_day,
)

Intent = Literal[RetrievalIntent, "help"]

# Only strip boilerplate from a question if doing so identifies a specific
# source or a work-status request. A topic such as "储层压力" must survive.
_HELP = re.compile(
    r"^(?:(?:hi|hello|你好|您好|嗨)[!！,，\s]*)?(?:@?uno[,，!！\s]*)?"
    r"(?:(?:请|我想了解)?(?:你是谁|你都?能做什么|你会什么|介绍一下你自己|怎么用|有什么功能|帮助)"
    r"|who are you|what can you do|help)?[?？!！。. ]*$",
    re.I,
)
_MEMORY = re.compile(
    r"记忆(?:里|中(?![\u3400-\u9fff]))?|备忘|记了什么|记住了|你还?记得|还记得|"
    r"记下了?|回忆一下|之前说过|以前说过|上次说过|"
    r"\b(?:memor(?:y|ies)|remember)\b",
    re.I,
)
_UPDATES = re.compile(
    r"(?:我)?关注的(?:项目|主题|关键词|任务)|关注主题|"
    r"(?:我)?关注的(?=.+(?:进度|进展|动态|更新|新消息|变化))|"
    r"\b(?:watched (?:topics?|projects?)|topics? I follow)\b",
    re.I,
)
_ATTENTION = re.compile(
    r"待办|待审批|(?:需要我|等我|得我|要我)(?:拍板|确认|处理)?|要紧的事|"
    r"关注|跟进|阻塞|卡住|待处理|优先处理|"
    r"等待(?:我)?审批|需要审批|审批|待批准|批准|需要处理|"
    r"\b(?:attention|follow[ -]?up|blockers?|blocked|waiting on me|stuck|"
    r"(?:pending )?approvals?|action items?)\b",
    re.I,
)
_RUNNING = re.compile(
    r"进行中|运行中|正在(?:做|执行|运行|忙|处理|工作)|"
    r"谁还?在(?:做|忙|工作|执行|运行)|任务还?在跑|在跑的任务|"
    r"\b(?:running|in progress|right now|currently working)\b",
    re.I,
)
_FAILED = re.compile(
    r"失败|超时|出错|报错|没成功|\b(?:fail(?:ed|ures?)?|timed? out|timeouts?)\b",
    re.I,
)
_STATES = {
    "pending": re.compile(r"审批|批准|\bapprovals?\b", re.I),
    "failed": re.compile(r"失败|出错|报错|没成功|\bfail(?:ed|ures?)?\b", re.I),
    "timed_out": re.compile(r"超时|\b(?:timed? out|timeouts?)\b", re.I),
}
_COMPLETED = re.compile(
    r"已(?:经)?(?:完成|结束)|完成了|做完|干完活|交付了|"
    r"\b(?:completed|finished|what['’]s done)\b",
    re.I,
)
_FOLLOW = re.compile(
    r"^(?:那(?:么)?|然后|后来|接下来|还有|继续|换成|改看|"
    r"再(?:帮我|看下|看一下|看看?|查一下|查查)|"
    r"what about\b|how about\b|and\b|then\b)[，, ]*",
    re.I,
)
_REFER_BACK = re.compile(
    r"^(?:请|能否|可以|再)?(?:详细|展开|具体|讲|说|解释|继续|补充|"
    r"为什么|怎么办|怎么处理|怎么样|还有|更多|有依据)"
    r"(?:些|一点|点|介绍|说明|解释|讲|说|一[下些]|吗|呢|吧|么|的|原因|细节|信息|有吗)*+$"
    r"|^(?:why|more|tell me more|go on|what next|what else|"
    r"continue|more details)$",
    re.I,
)
_GENERIC = re.compile(
    r"早上好|早安|下午好|晚上好|汇报|(?:工作)?[日周月]报|(?:生成|来|出)一份|一个|"
    r"当前|新消息|有啥|执行|最该|还在|些|下|"
    r"请|帮我|给我|一下|汇总|总结|回顾|概括|看看|看下|查询|列出|查看|梳理|"
    r"最近|近期|目前|现在|最新|分别|各位|每位|每个|各个|全部|所有|哪些|哪位|哪几|有什么|"
    r"已经|事情|事项|需要|审批|处理|优先|等待|新变化|更新|"
    r"什么|多少|情况|一份|进度|新?进展|简报|近况|工作|任务|活动|动态|消息|"
    r"做过|做了|干了|在干|干什么|干嘛|嘛|干|都在|大家|你们|专家|助手|智能体|这位|谁|如何|"
    r"有没有|怎么样|的|和|与|在|了|有|都|是|吗|呢|啊|吧|我|个|谁|正在|做|忙|"
    r"\b(?:what['’]s(?: new(?: across)?)?|who['’]s|team['’]s|summari[sz]e|"
    r"(?:daily|weekly|monthly) (?:digest|report)|"
    r"uno|agents?|experts?|team|everyone|work(?:ing)?|tasks?|latest|"
    r"recent(?:ly)?|progress|overview|brief(?:ing)?|activity|status|summary|"
    r"updates?|done|have|has|been|what|who|is|are|were|which|the|a|an|all|of|"
    r"this|my|you|me|on|show|give|please|about|any|how|did|do|need|"
    r"needs|waiting|for|our|we|was|doing|and|or)\b",
    re.I,
)
_SEARCH_VERBS = re.compile(
    r"^(?:(?:帮我|请问|请|我想知道|我想了解|给我|找出|搜一搜|搜索|查找|找一找|检索|查询|查一下|"
    r"查一查|找一下|搜一下|调取|关于|相关的|一下|回忆|告诉我|有没有|谁在处理|汇总|总结|"
    r"回顾|梳理|看看|看下|跟我说说|说说|简述|最新的?|最近的?|"
    r"在(?=会话|聊天)|从(?=会话|聊天)|"
    r"please\b|search(?: for)?\b|find\b|look up\b|about\b)\s*)+",
    re.I,
)
_VALUE_REQUEST = re.compile(
    r"(?:目前|现在|具体)?(?:是|为|有)?多少(?:呢|啊|来着)?$",
)
_TOPIC_END = re.compile(
    r"(?:相关的?|(?:的|有没有|有什么|有)?(?:最新|最近|近期|目前|现在)?的?"
    r"(?:新?进展|进度|情况|近况|动态|更新|新消息)|"
    r"到哪(?:一?步|里|儿)?了|(?:怎么样|怎样|如何)了?|"
    r"有什么(?:决定|结论|约定|记录|变化)?|做了什么|有哪些|了吗|吗|的|呢|吧|啊)++$",
)
_EXPLICIT_SEARCH = re.compile(
    r"^(?:(?:请|帮我|给我|please\b)\s*)*(?:检索|搜索|search\b|look up\b)",
    re.I,
)
_GREETING = re.compile(r"^@?uno(?:\b|(?=[\u3400-\u9fff]))[，,！! ]*", re.I)
_RESEARCH = re.compile(
    r"^(?:(?:请(?:帮我)?|帮我)调研(?=[\w ·-]{1,64}项目[。.!！?？]*$)|"
    r"(?:(?:请|帮我|给我|生成(?:一份)?|做(?:一份)?|please\b)\s*)*"
    r"(?:调研一下|(?:调研|(?:项目)?研究简报)(?=$|[\s「«“\"：:。.!！?？])"
    r"|(?:a )?research brief\b(?:\s+(?:on|for)\b)?))"
    r"\s*[:：]?\s*",
    re.I,
)
_RESEARCH_QUOTED = re.compile(
    r"(?:「(?P<cn>.*)」|«(?P<en>.*)»|“(?P<curly>.*)”|\"(?P<ascii>.*)\")"
    r"(?P<context>[^「」«»“”\"]*)",
)


def research_subject(question: str) -> str | None:
    """A request about research remains a search unless explicitly invoked."""
    text = _GREETING.sub("", question.strip())
    match = _RESEARCH.match(text)
    return text[match.end() :].strip() if match else None


_QUOTED = re.compile(
    r"(?P<prefix>[^「«]{0,128}?)(?P<verb>对照|对比|比较|compare|检索|搜索|"
    r"search(?: for)?|关注的?|watched)\s*(?:「(?P<cn>.+)」|«(?P<en>.+)»)"
    r"(?P<suffix>[^「」«»]{0,128})",
    re.I,
)
_COMPARE = re.compile(
    r"^(?:(?:请|帮我|给我|横向|please\b)\s*)*"
    r"(?:对照|对比|比较|比一比|\bcompare\b)(?:一下)?\s*",
    re.I,
)
_EXPERT_GROUP = re.compile(
    r"(?:各(?:位|个)?|不同|(?:这|那)?(?:两|几|多|[二三四五六七八九十]|\d+)(?:位|名|个))"
    r"(?:专家|智能体)(?:关于|对)?",
)
_DIFFERENCE = re.compile(
    r"(?:有(?:什么|何)不(?:同|一样)|有(?:什么|何)(?:差异|分歧)|"
    r"(?:是否)?(?:一致|相同|一样)吗?|有(?:没有)?(?:差异|分歧)吗)$",
)
_COMPARE_TERMS = re.compile(
    r"的?(?:意见|看法|结论|判断|建议|说法|差异|分歧|结果|记录)(?:有何不同)?$|"
    r"\b(?:across|between|from|opinions?|findings?|results?|different)\b",
    re.I,
)
_NOTE_REQUEST = re.compile(
    r"(?:的|相关)记忆(?:里|中)?$|\b(?:in|from) (?:my |the )?memor(?:y|ies)$",
    re.I,
)
_NOTE_COLLECTION = re.compile(
    r"(?:全部|所有|最近|长期|重要)?(?:专家|智能体)?的?记忆|(?:my |all )?memor(?:y|ies)",
    re.I,
)
_DIGEST_PERIODS = (
    (re.compile(r"日报|\bdaily (?:digest|report)\b", re.I), "今天"),
    (re.compile(r"周报|\bweekly (?:digest|report)\b", re.I), "本周"),
    (re.compile(r"月报|\bmonthly (?:digest|report)\b", re.I), "本月"),
)


@dataclass(frozen=True)
class Plan:
    intent: Intent
    query: str
    agent_ids: list[str] | None
    window: tuple[float, float] | None = None
    history: int = 0
    literal: bool = False
    notes_only: bool = False
    states: frozenset[str] = frozenset()

    @property
    def memory_only(self) -> bool:
        return self.intent == "memory" or self.notes_only

    def in_window(self, timestamp: float | None) -> bool:
        return self.window is None or (
            timestamp is not None
            and self.window[0] <= timestamp < self.window[1]
        )


def _select_agents(
    text: str,
    directory: dict[str, str],
    selected: list[str] | None,
) -> tuple[str, list[str] | None]:
    """An unknown @mention never widens the selection."""
    names: dict[str, set[str]] = {}
    ids: dict[str, set[str]] = {}
    for agent_id, name in directory.items():
        name = name.strip().casefold()
        if name:
            names.setdefault(name, set()).add(agent_id)
        ids.setdefault(agent_id.casefold(), set()).add(agent_id)
    found: set[str] = set()
    for alias in sorted(names.keys() | ids.keys(), key=len, reverse=True):
        bare = alias in names and (len(alias) > 2 or not alias.isascii())
        marker = "@?" if bare else "@"
        # Keep versioned names distinct, while allowing a Chinese label
        # immediately followed by an explicit date.
        boundary = r"(?![a-z0-9_+-]|\.[a-z0-9_])"
        if not alias[-1].isascii():
            date = r"(?=\d{4}[-/年]\d{1,2}[-/月]\d{1,2}(?!\d))"
            boundary = f"(?:{boundary}|{date})"
        pattern = r"(?<![a-z0-9_@.])" + marker + re.escape(alias) + boundary
        mentions = list(re.finditer(pattern, text, flags=re.I))
        if not mentions:
            continue
        for mention in mentions:
            # Bare labels refer to display names. @id remains unambiguous
            # even if another person happens to be named after this ID.
            explicit = mention[0].startswith("@")
            choices = ids[alias] if explicit and alias in ids else names[alias]
            if len(choices) > 1 and selected is not None:
                choices = choices.intersection(selected)
            if len(choices) != 1:
                return text, []
            found.update(choices)
        text = re.sub(pattern, " ", text, flags=re.I)
    if re.search(r"(?<![a-zA-Z0-9_.+-])@[^\s,，]+", text):
        return text, []
    if found:
        return text, [key for key in (selected or directory) if key in found]
    return text, selected


def _topic(text: str) -> str:
    """Keep lexical words such as 有机质 or 和田 intact."""
    text = _SEARCH_VERBS.sub("", text.strip())
    # Resolve multi-word requests such as "daily digest" as a whole. Never
    # remove fragments of a remaining project name from the search phrase.
    if " " in text and not _GENERIC.sub("", text).strip():
        return ""
    words = []
    for part in re.split(r"[\s,，。?？!！、:：]+", text):
        if not part or not _GENERIC.sub("", part):
            continue
        part = _TOPIC_END.sub("", part).removeprefix("的")
        if part and _GENERIC.sub("", part):
            words.append(part)
    return " ".join(words)


def _comparison_subject(
    text: str,
    selected: list[str] | None,
    *,
    named: bool,
) -> tuple[str, int] | None:
    if match := _COMPARE.match(text):
        text = text[match.end() :].strip()
    elif (
        len(selected or []) >= 2 or _EXPERT_GROUP.search(text)
    ) and _DIFFERENCE.search(text):
        text = _DIFFERENCE.sub("", text)
    else:
        return None
    subject, notes = _NOTE_REQUEST.subn("", text)
    if selected and named:
        # Stripping two names can leave a conjunction before the object.
        subject = re.sub(r"^(?:和|与|及)\s+", "", subject.strip()).strip()
        if re.fullmatch(
            r"对.+的(?:意见|看法|判断|建议|结论|说法)(?:有何不同)?",
            subject,
        ):
            subject = subject[1:]
    return _COMPARE_TERMS.sub(" ", _EXPERT_GROUP.sub(" ", subject)), notes


def _quoted_intent(verb: str) -> Intent:
    if _EXPLICIT_SEARCH.search(verb):
        return "search"
    if verb.startswith("关注") or verb.lower() == "watched":
        return "updates"
    return "compare"


def _requested_states(text: str, intent: Intent) -> frozenset[str]:
    if intent not in {"attention", "failed"}:
        return frozenset()
    if re.search(r"阻塞|卡住|\b(?:stuck|blockers?)\b", text, re.I):
        return frozenset()
    return frozenset(
        key for key, value in _STATES.items() if value.search(text)
    )


def _digest_window(text: str, now: float) -> tuple[float, float] | None:
    """Supply a calendar window only for an unqualified report request."""
    for pattern, default in _DIGEST_PERIODS:
        if pattern.search(text):
            return calendar_window(default, now)[1]
    return None


def _classify(text: str) -> tuple[Intent, str]:
    intent: Intent = "overview"
    for matcher, kind in (
        (_MEMORY, "memory"),
        (_UPDATES, "updates"),
        (_ATTENTION, "attention"),
        (_FAILED, "failed"),
        (_RUNNING, "running"),
        (_COMPLETED, "completed"),
    ):
        if matcher.search(text):
            intent = kind
            text = matcher.sub(" ", text)
            if kind == "attention":
                text = _FAILED.sub(" ", text)
            break
    if intent == "updates":
        text = re.sub(
            r"(?:最近|近期|目前)?(?:有没有|有(?:什么|哪些|啥)?|是否有)新?变化(?:吗|了|呢)?$",
            "",
            text,
        )
    if intent in {"attention", "updates", "failed", "completed", "running"}:
        text = re.sub(
            r"的?(?:有?哪些)?后台任务(?=$|[\s,，。?？!！、]|都|是否|有?哪些)|"
            r"\bbackground tasks?\b|"
            r"有哪些[人事]|有人|批准|或者|有什么变化|新消息|"
            r"(?<!\S)或(?!\S)|\b(?:there|something|anything)\b",
            " ",
            text,
            flags=re.I,
        )
    if intent == "memory":
        text = re.sub(
            r"长期|记载|重要|记录|^\s*(?:从|你|中|里|中的|里的)(?=的|\s|关于|有)|"
            r"那个|那件|那份|那条|东西叫(?:做)?什么|用的是|还是|时要|"
            r"\b(?:important|recorded|long.term|in|from|saved)\b",
            " ",
            text,
            flags=re.I,
        ).strip()
        text = re.sub(r"^(?:从|你)\s+", "", text)
        text = re.sub(r"^(?:之前|以前|上次)的(?=.)", "", text)
    return intent, text


def _parse(
    text: str,
    directory: dict[str, str],
    selected: list[str] | None,
    now: float,
) -> Plan:
    text = _GREETING.sub("", text)
    subject = research_subject(text)
    if subject is None:
        return _parse_work(text, directory, selected, now)
    quoted = _RESEARCH_QUOTED.fullmatch(subject)
    context = quoted["context"] if quoted else subject
    context, selected = _select_agents(context, directory, selected)
    context, window = calendar_window(context, now)
    context = context.strip(" \t,，。.!！?？")
    if quoted:
        subject = next((s for s in quoted.groups()[:-1] if s), "")
        if context and selected != []:
            subject = ""
    else:
        subject = context.strip()
    if (
        len(subject) > 256
        or not subject.isprintable()
        or not any(char.isalnum() for char in subject)
        or (not quoted and subject.startswith(("「", "«", "“", '"')))
    ):
        subject = ""
    return Plan("research", subject, selected, window, literal=True)


def _parse_work(
    text: str,
    directory: dict[str, str],
    selected: list[str] | None,
    now: float,
) -> Plan:
    # A watched topic may itself contain an expert name, @, dates,
    # punctuation or a status word. Only the actual UI selection scopes it.
    quoted = _QUOTED.fullmatch(text)
    if quoted and (topic := (quoted["cn"] or quoted["en"]).strip()):
        context, selected = _select_agents(
            quoted["prefix"] + " " + quoted["suffix"],
            directory,
            selected,
        )
        _, window = calendar_window(context, now)
        return Plan(
            _quoted_intent(quoted["verb"]),
            topic,
            selected,
            window,
            literal=True,
        )
    before = text
    text, selected = _select_agents(text, directory, selected)
    named = text != before
    text, window = calendar_window(text, now)
    text = text.strip(" \t\r\n,，.。?？!！")
    if _EXPLICIT_SEARCH.search(text) and not _NOTE_REQUEST.search(text):
        query = _SEARCH_VERBS.sub("", text).strip()
        if _NOTE_COLLECTION.fullmatch(query):
            return Plan("memory", "", selected, window)
        if query:
            return Plan("search", query, selected, window)
    comparison = _comparison_subject(text, selected, named=named)
    if comparison is not None:
        subject, notes = comparison
        return Plan(
            "compare",
            _topic(subject),
            selected,
            window,
            notes_only=bool(notes),
        )
    original = text
    intent, text = _classify(text)
    if intent in {"overview", "memory"} and _VALUE_REQUEST.search(text):
        subject = _topic(_VALUE_REQUEST.sub("", text))
        if subject:
            return Plan(
                "value",
                subject,
                selected,
                window,
                notes_only=intent == "memory",
            )
    query = _topic(text)
    if query and intent == "overview":
        intent = "search"
    elif intent == "overview" and window is None:
        window = _digest_window(original, now)
    states = _requested_states(original, intent)
    return Plan(intent, query, selected, window, states=states)


def _turn(
    question: str,
    directory: dict[str, str],
    selected: list[str] | None,
    now: float,
    previous: Plan | None,
) -> Plan:
    text = _GREETING.sub("", question).strip(" ,，.。!！?？")
    if previous is None or research_subject(text) is not None:
        return _parse(text, directory, selected, now)
    shortened, prefixed = _FOLLOW.subn("", text, count=1)
    window = previous_day(text, previous.window, now) or compare_previous(
        shortened,
        previous.window,
        now,
    )
    if window:
        return replace(previous, window=window, history=previous.history + 1)
    more = _REFER_BACK.fullmatch(shortened)
    if not (more or prefixed or text.endswith("呢")):
        current = _parse(text, directory, selected, now)
        if current.intent == "overview" and current.window:
            # A date alone refines the last turn. A full request such as
            # “昨天所有专家的进展” must still start a new, explicit scope.
            other, _ = calendar_window(text, now)
            if other.strip() in {"", "的"}:
                return replace(
                    previous,
                    window=current.window,
                    history=previous.history + 1,
                )
        return current
    if re.fullmatch(
        r"(?:其他|其余|其它|别的)的?(?:专家|智能体)(?:的)?呢?",
        shortened,
    ):
        # A relative switch may never escape a manual expert selection
        # or turn an unresolved @mention into an all-expert search.
        others = previous.agent_ids
        if previous.agent_ids:
            others = [
                key
                for key in (directory if selected is None else selected)
                if key in directory and key not in previous.agent_ids
            ]
        return replace(
            previous,
            agent_ids=others,
            history=previous.history + 1,
        )
    current = _parse("" if more else shortened, directory, None, now)
    return _refine(current, previous, selected, shortened)


def _refine(
    current: Plan,
    previous: Plan,
    selected: list[str] | None,
    shortened: str,
) -> Plan:
    scope = current.agent_ids
    if scope is None:
        scope = previous.agent_ids
    elif selected is not None:
        scope = [key for key in selected if key in scope]
    if re.search(r"全部专家|所有专家|\ball experts\b", shortened, re.I):
        scope = selected if current.agent_ids is None else scope
    # A new topic must replace the old phrase. Pure follow-ups can instead
    # narrow the date or change the expert without losing the topic.
    topic = current.query or previous.query
    intent = current.intent
    if intent == "memory" and not current.query and previous.intent == "value":
        return replace(
            previous,
            agent_ids=scope,
            window=current.window or previous.window,
            history=previous.history + 1,
            notes_only=True,
        )
    if intent in {"search", "overview"} and (
        not current.query or previous.intent in {"memory", "compare"}
    ):
        intent = previous.intent
        if intent == "overview" and topic:
            intent = "search"
    return Plan(
        intent,
        topic,
        scope,
        current.window or previous.window,
        history=previous.history + 1,
        literal=current.literal or (not current.query and previous.literal),
        states=previous.states if intent != current.intent else current.states,
        notes_only=current.notes_only
        or (
            intent in {"compare", "value"}
            and previous.memory_only
            and not current.query
        ),
    )


def is_help(question: str) -> bool:
    """A greeting needs no access to the owner's materials."""
    return bool(_HELP.fullmatch(question))


def _previous(
    filters: FollowUp,
    selected: list[str] | None,
    directory: dict[str, str],
) -> Plan:
    # Filters are supplied by the browser. Intersect them with the current
    # selection. Eligibility and ownership are verified again by the reader.
    active = selected
    if filters.agent_ids is not None:
        active = [
            key
            for key in (selected or directory)
            if key in directory and key in filters.agent_ids
        ]
    return Plan(
        filters.intent,
        filters.query,
        active,
        filters.window,
        history=2,
        literal=filters.literal,
        notes_only=filters.notes_only,
        states=frozenset(filters.states),
    )


def plan_question(request: Ask, directory: dict[str, str], now: float) -> Plan:
    """Resolve follow-ups using only prior user questions."""
    if is_help(request.question):
        return Plan("help", "", request.agent_ids)
    if request.follow_up and len(request.previous_questions) == 3:
        previous = _previous(request.follow_up, request.agent_ids, directory)
        return _turn(
            request.question,
            directory,
            request.agent_ids,
            now,
            previous,
        )
    previous = None
    for question in request.previous_questions:
        if not _HELP.fullmatch(question):
            try:
                previous = _turn(
                    question,
                    directory,
                    request.agent_ids,
                    now,
                    previous,
                )
            except InvalidPeriod:
                previous = None
        else:
            previous = None
    return _turn(request.question, directory, request.agent_ids, now, previous)
