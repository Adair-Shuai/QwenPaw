import { useTranslation } from "../../core/locale";
import { ApiError } from "../../api/request";
import type { UnoEvidence } from "../../api/modules/uno";

type Phrase = [string, string];
export type Say = (...phrase: Phrase) => string;
export function researchQuestion(topic: string, say: Say) {
  return say("调研「" + topic + "」", "Research brief on «" + topic + "»");
}

export type ReviewDraft = { topic: string; goal: string; id?: string };
export type ReviewPair = [ReviewDraft, ReviewDraft];

function namedProjects(text: string, review: boolean) {
  const prefix = review
    ? /^(?:(?:请|帮我)?(?:同时|并行|分别)?复核\s*|review\s+)/iu
    : /^(?:(?:请|帮我)?(?:同时|并行|分别)?调研\s*|research\s+)/iu;
  if (!prefix.test(text)) return;
  const names = text.replace(prefix, "");
  // Keep literals intact. For unquoted names require two explicit project
  // suffixes so a single project and its question cannot be split by "和".
  return (
    /^「([^「」\r\n]{1,128})」\s*(?:和|与|、|以及)\s*「([^「」\r\n]{1,128})」[。！!]?$/u.exec(
      names,
    ) ||
    /^“([^“”\r\n]{1,128})”\s*(?:和|与|、|以及)\s*“([^“”\r\n]{1,128})”[。！!]?$/u.exec(
      names,
    ) ||
    /^«([^«»\r\n]{1,128})»\s+and\s+«([^«»\r\n]{1,128})»(?:\s+in parallel)?[.!]?$/iu.exec(
      names,
    ) ||
    /^([\p{L}\p{N}·_-]{1,40}?项目)\s*(?:和|与|、|以及)\s*([\p{L}\p{N}·_-]{1,40}?项目)[。！!]?$/u.exec(
      names,
    )
  );
}

export function researchPair(text: string): [string, string] | undefined {
  const pair = namedProjects(text, false);
  if (!pair) return;
  const a = pair[1].trim(),
    b = pair[2].trim();
  if (a !== b && [a, b].every((t) => /[\p{L}\p{N}]/u.test(t))) return [a, b];
}

/** Only split explicit requests. Never pass a second project's text to the first. */
export function reviewPair(text: string): ReviewPair | undefined {
  const pair = namedProjects(text, true);
  if (pair)
    return [
      { topic: pair[1].trim(), goal: "" },
      { topic: pair[2].trim(), goal: "" },
    ];
  const parts = text.split(/\s*(?:[；;]|\r?\n)\s*/u);
  if (parts.length !== 2) return;
  const [a, b] = parts.map(reviewDraft);
  if (a && b && a.goal.length <= 500 && b.goal.length <= 500) return [a, b];
}
/** Open an editable local draft only when a single project can be identified. */
export function reviewDraft(text: string) {
  const explicit =
    /^(?:请|帮我)?(?:两位专家|跨专家)?复核「([^「」\r\n]{1,128})」([^「」\r\n]*)$/u.exec(
      text,
    ) || /^review\s+«([^«»\r\n]{1,128})»([^«»\r\n]*)$/iu.exec(text);
  if (explicit?.[1].trim() && (!explicit[2] || !explicit[2].includes("项目"))) {
    return {
      topic: explicit[1].trim(),
      goal: explicit[2].replace(/[。.!！\s]/g, "") ? text : "",
    };
  }
  const named =
    /^(?:请(?:帮我)?|帮我)?(?:两位专家|跨专家)?复核([\p{L}\p{N}·_-]{1,40}?项目)(?:的([^；;「」\r\n]+))?[。!！?？]?$/u.exec(
      text,
    );
  if (
    named &&
    !/(?:的|专家|其他|其它|所有|全部|这个|那个)/u.test(named[1]) &&
    !named[2]?.includes("项目")
  )
    return { topic: named[1], goal: named[2] ? text : "" };
  const check =
    /^(?:请|帮我)?查清(?:楚)?([\p{L}\p{N}·_-]{1,40}?项目)([^「」\r\n]+)$/u.exec(
      text,
    );
  if (
    check &&
    !check[2].includes("项目") &&
    /为何|为什么|差异|分歧|矛盾|不同/.test(check[2])
  )
    return { topic: check[1], goal: text };
  return undefined;
}
const zh: Say = (chinese) => chinese;
const en: Say = (_, english) => english;
export function useUnoLanguage() {
  const { i18n } = useTranslation();
  const chinese = i18n.language.toLowerCase().startsWith("zh");
  return {
    say: chinese ? zh : en,
    language: chinese ? ("zh" as const) : ("en" as const),
  };
}

const times = new Map<Say, Intl.DateTimeFormat>();
export function timestamp(value: number | null, say: Say) {
  if (!value) return "";
  const date = new Date(value * 1000);
  if (Number.isNaN(date.getTime())) return "";
  let formatter = times.get(say);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(say("zh-CN", "en"), {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    times.set(say, formatter);
  }
  return formatter.format(date);
}

const sources: Record<UnoEvidence["kind"], Phrase> = {
  chat: ["会话", "Chat"],
  message: ["消息", "Message"],
  memory: ["记忆", "Memory"],
  task: ["任务", "Task"],
  approval: ["审批", "Approval"],
};
export function sourceLabel(item: UnoEvidence, say: Say) {
  if (item.kind === "message" && item.role) {
    return item.role === "user"
      ? say("用户提问", "User request")
      : say("专家回复", "Expert reply");
  }
  const state = item.state;
  if (state === "running") return say("执行中", "Running");
  if (state === "failed") return say("执行失败", "Failed");
  if (state === "timed_out") return say("执行超时", "Timed out");
  if (state === "completed")
    return item.kind === "chat"
      ? say("本轮已结束", "Turn ended")
      : say("已完成", "Completed");
  if (state === "cancelled") return say("已取消", "Cancelled");
  return say(...sources[item.kind]);
}

const problems: Record<string, Phrase> = {
  UNO_CONTEXT_CHANGED: [
    "原答复的依据或任务版本已变化。请重读原记录，核对来源后再追问。",
    "The source or mission version changed. Reopen the original record and verify its sources before following up.",
  ],
  AGENT_UNAVAILABLE: ["专家暂不可用", "Expert unavailable"],
  AGENT_STARTING: ["专家正在启动", "Expert starting"],
  AGENT_FAILED: ["专家启动失败", "Expert failed to start"],
  HISTORY_UNAVAILABLE: ["未能读取会话历史", "Chat history unavailable"],
  MEMORY_UNAVAILABLE: ["未能读取记忆", "Memory unavailable"],
  TASKS_UNAVAILABLE: ["未能读取任务", "Tasks unavailable"],
  SOURCE_TIMEOUT: ["读取超时", "Read timed out"],
  MODEL_UNAVAILABLE: ["全局模型不可用", "Global model unavailable"],
  MODEL_TIMEOUT: ["全局模型响应超时", "Global model timed out"],
  UNO_AGENT_CAPACITY: [
    "已有 20 项协作在排队或执行。请先暂停一项，或等待完成。",
    "20 tasks are active. Pause one or let it finish.",
  ],
  UNO_AGENT_INVALID_RECEIPT: [
    "协作回执无法核验，请重读原任务。",
    "The receipt could not be verified. Reload the original task.",
  ],
  UNO_MEMORY_NOT_FOUND: [
    "当前范围内没有此条记忆，请重读。",
    "Memory not found in this scope. Reload the list.",
  ],
  UNO_MODEL_BUSY: [
    "Uno 正在分析另一个问题，请稍后重试。",
    "Uno is analysing another question. Try again shortly.",
  ],
  UNO_NOT_READY: [
    "服务正在启动，请稍后重试。",
    "The service is starting. Try again shortly.",
  ],
  UNO_SOURCE_UNAVAILABLE: [
    "工作记录暂不可用，请稍后重试。",
    "Work records are temporarily unavailable. Try again shortly.",
  ],
  MODEL_INVALID_RESPONSE: [
    "未能核对模型回复",
    "Model response could not be verified",
  ],
  UNO_OWNER_REQUIRED: [
    "仅工作区所有者可使用 Uno，请检查登录账号。",
    "Uno is available to the workspace owner. Check your account.",
  ],
  UNO_STATE_UNAVAILABLE: [
    "无法读取 Uno 状态，请检查 UGSci 设置后重试。",
    "Could not read Uno’s state. Check UGSci settings, then try again.",
  ],
};
export function reason(code: string, say: Say): string {
  const phrase = problems[code];
  return Array.isArray(phrase)
    ? say(...phrase)
    : say("部分信息未能获取", "Some information was unavailable");
}

export function failure(error: unknown, say: Say) {
  if (error instanceof ApiError) {
    if (error.reason) return reason(error.reason, say);
    if (error.status === 401 || error.status === 403)
      return reason("UNO_OWNER_REQUIRED", say);
    if (error.status === 503) return reason("UNO_SOURCE_UNAVAILABLE", say);
    if (error.status === 404)
      return say(
        "当前服务没有提供这个入口，请检查服务版本。",
        "This feature is unavailable. Check the server version.",
      );
    if (error.status === 429)
      return say(
        "请求较多，请稍后重试。",
        "Too many requests. Please try again later.",
      );
  }
  return say(
    "请求未完成，请检查连接后重试。",
    "Request failed. Check your connection and try again.",
  );
}
