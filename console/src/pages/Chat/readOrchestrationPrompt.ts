import type { IAgentScopeRuntimeRequest } from "@agentscope-ai/chat";

/** Historical Console coordination envelopes contain the exact user input.
 * Only unwrap the complete generated format; a marker alone is ordinary text. */
export function readOrchestrationPrompt(text: string) {
  const header =
    /^(?:\/[\w-]+ )?(?:以下请求包含明确的多智能体指派。你是当前任务的协调者。|用户要求你与指定 Agent 共同协作。你是当前任务的协调者和最终答复者。)\n总体任务：/.exec(
      text,
    );
  if (!header) return;
  const assignments = "\n指派顺序：\n";
  const execution = "\n执行要求：\n- 必须使用 chat_with_agent ";
  const boundary =
    "\n- 所有指派完成后，由你汇总结果、核对衔接关系并向用户给出最终答复。\n用户原始请求：";
  const firstAssignment =
    /\n指派顺序：\n(?=1\. @[^\n]+（agent_id: [^\n]+）\n {3}分工：)/;
  const first = firstAssignment.exec(text);
  if (!first) return;
  const firstExecution = text.indexOf(
    execution,
    first.index + assignments.length,
  );
  if (firstExecution < 0) return;
  const firstBoundary = text.indexOf(boundary, firstExecution);
  if (firstBoundary < 0) return;
  // Saved groups repeat the full original as their task. Use both copies to
  // disambiguate a pasted coordination example inside the user's own text.
  for (
    let marker = firstBoundary;
    marker >= 0;
    marker = text.indexOf(boundary, marker + boundary.length)
  ) {
    const originalStart = marker + boundary.length;
    const start = header[0].length + text.length - originalStart;
    if (start > marker || !text.startsWith(assignments, start)) continue;
    const original = text.slice(originalStart);
    if (!text.startsWith(original, header[0].length)) continue;
    const end = text.lastIndexOf(execution, marker);
    const details = text.slice(start + assignments.length, end);
    if (
      end > start &&
      /^1\. @[^\n]+（agent_id: [^\n]+）\n {3}分工：/.test(details)
    )
      return { text: original, details };
  }
  return {
    text: text.slice(firstBoundary + boundary.length),
    details: text.slice(first.index + assignments.length, firstExecution),
  };
}
export function visibleUserText(text: string): string {
  return readOrchestrationPrompt(text)?.text ?? text;
}

export interface AssignmentDetailItem {
  order: number;
  name: string;
  agentId: string;
  duty?: string;
}

/** Structured view of the generated assignment block. Returns an empty list for
 * ordinary text so callers keep their raw fallback. */
export function parseAssignmentDetails(
  details: string,
): AssignmentDetailItem[] {
  const lines = details.split("\n");
  const items: AssignmentDetailItem[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(\d+)\. @(.+?)（agent_id: ([A-Za-z0-9_.-]+)）$/.exec(
      lines[index],
    );
    if (!match) continue;
    const duty: string[] = [];
    for (let next = index + 1; next < lines.length; next += 1) {
      if (/^\d+\. @/.test(lines[next])) break;
      const dutyLine = /^ {3}分工：(.*)$/.exec(lines[next]);
      if (dutyLine) {
        duty.push(dutyLine[1]);
        continue;
      }
      if (!duty.length || !lines[next].startsWith("   ")) break;
      duty.push(lines[next].slice(3));
    }
    items.push({
      order: Number(match[1]),
      name: match[2],
      agentId: match[3],
      ...(duty.length ? { duty: duty.join("\n") } : {}),
    });
  }
  return items;
}

export function visibleUserContent(content: unknown): string {
  if (typeof content === "string") return visibleUserText(content);
  if (!Array.isArray(content)) return "";
  return content
    .filter((part) => part?.type === "text" && typeof part.text === "string")
    .map((part) => visibleUserText(part.text))
    .join("\n");
}

type DisplayRequest = IAgentScopeRuntimeRequest & {
  assignmentDetails?: string;
};
const projected = new WeakMap<IAgentScopeRuntimeRequest, DisplayRequest>();

/** Project SDK data for the bubble and its actions, retaining the model input
 * outside the rendering path for replay. Stable identity supports ID-less edits. */
export function displayExpertRequest(
  data: IAgentScopeRuntimeRequest,
): DisplayRequest {
  if ((data as DisplayRequest).assignmentDetails) return data;
  const cached = projected.get(data);
  if (cached) return cached;
  if (
    !(data.input || []).some(
      (message) =>
        Array.isArray(message.content) &&
        message.content.some(
          (part) =>
            part.type === "text" &&
            typeof part.text === "string" &&
            /^(?:\/[\w-]+ )?(以下请求包含|用户要求你与)/.test(part.text),
        ),
    )
  )
    return data;
  let details: string | undefined;
  const input = (data.input || []).map((message) => {
    if (message.role !== "user" || !Array.isArray(message.content))
      return message;
    let assignments: string | undefined;
    const content = message.content.map((part) => {
      if (part.type !== "text" || typeof part.text !== "string") return part;
      const parsed = readOrchestrationPrompt(part.text);
      if (!parsed) return part;
      assignments = parsed.details;
      return { ...part, text: parsed.text };
    });
    if (!assignments) return message;
    details = assignments;
    const metadata = (message as { metadata?: Record<string, unknown> })
      .metadata;
    const ids = [
      ...assignments.matchAll(
        /^\d+\. @[^\n]+（agent_id: ([A-Za-z0-9_.-]+)）$/gm,
      ),
    ];
    return {
      ...message,
      content,
      metadata: {
        qwenpaw_agent_mention_dispatch: {
          modes: Object.fromEntries(
            ids.map((match) => [match[1], "collaborate"]),
          ),
        },
        ...metadata,
      },
    };
  });
  if (!details) return data;
  const display = { ...data, input, assignmentDetails: details };
  projected.set(data, display);
  return display;
}
