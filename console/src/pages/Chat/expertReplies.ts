import type { IAgentScopeRuntimeMessage } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/types";

interface ExpertAttempt {
  callId: string;
  task: string;
  status: "running" | "reply" | "empty" | "failed" | "interrupted";
  text: string;
  /** The tool output carried its session envelope, so authorship is verified. */
  sourceVerified?: boolean;
  providerDisabled?: boolean;
  disabledProviderId?: string;
}

export interface ExpertReplies {
  agentId: string;
  attempts: ExpertAttempt[];
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function decode(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function resultText(value: unknown): string | undefined {
  const parts = decode(value);
  if (
    Array.isArray(parts) &&
    parts.every(
      (part) => record(part)?.type === "text" && typeof part.text === "string",
    )
  )
    return parts.map((part) => part.text).join("\n");
  return typeof value === "string" ? value : undefined;
}

/** Join only named tool calls and tool outputs from this response by call ID.
 * Assistant prose, tool receipts and unbound outputs cannot establish authorship. */
export function collectExpertReplies(
  messages: readonly IAgentScopeRuntimeMessage[],
  running = false,
): ExpertReplies[] {
  const calls = new Map<string, { agentId: string; task: string }>();
  const outputs = new Map<string, Record<string, unknown>>();
  const ambiguous = new Set<string>();
  for (const message of messages) {
    for (const content of message.content || []) {
      const data = record("data" in content ? content.data : null);
      if (
        data?.name !== "chat_with_agent" ||
        typeof data.call_id !== "string" ||
        !data.call_id
      )
        continue;
      if (message.type === "plugin_call" && message.role === "assistant") {
        const args = record(decode(data.arguments));
        if (typeof args?.to_agent !== "string") continue;
        // Mirrors normalize_id() in the tool that actually dispatches the call.
        const agentId = args.to_agent
          .trim()
          .replace(/^["']+|["']+$/g, "")
          .trim();
        if (!agentId) continue;
        if (
          calls.has(data.call_id) &&
          calls.get(data.call_id)?.agentId !== agentId
        )
          ambiguous.add(data.call_id);
        calls.set(data.call_id, {
          agentId,
          task: typeof args.text === "string" ? args.text : "",
        });
      } else if (
        message.type === "plugin_call_output" &&
        message.role === "tool"
      ) {
        // The Python envelope spells this "cancelled"; the SDK uses "canceled".
        const status = String(message.status);
        if (status === "completed") outputs.set(data.call_id, data);
        else if (status === "cancelled" || status === "canceled")
          outputs.set(data.call_id, { ...data, state: "interrupted" });
        else if (status === "failed" || status === "rejected")
          outputs.set(data.call_id, {
            ...data,
            state: data.state === "error" ? "error" : "failed",
          });
      }
    }
  }
  const experts = new Map<string, ExpertReplies>();
  for (const [callId, { agentId, task }] of calls) {
    const output = outputs.get(callId);
    if ((!output && !running) || ambiguous.has(callId)) continue;
    const result = resultText(output?.output);
    const raw = result?.trim();
    const disabledProvider =
      output?.state === "error" && result
        ? /^ERROR: MODEL_PROVIDER_DISABLED\r?\n\[SESSION: [^\r\n]+\](?:\r?\n\[PROVIDER: ([A-Za-z0-9_.-]{1,64})\])?$/.exec(
            result,
          )
        : undefined;
    const header = raw?.match(/^\[SESSION: [^\r\n]+\](?:\r?\n|$)/);
    const body = header ? raw!.slice(header[0].length).trim() : raw ?? "";
    let status: ExpertAttempt["status"];
    if (!output) status = "running";
    else if (output.state === "interrupted") status = "interrupted";
    else if (
      output.state === "error" ||
      output.state === "failed" ||
      /^ERROR:|^Agent \[.+\] not exists$/.test(raw ?? "")
    )
      status = "failed";
    else if (
      raw !== undefined &&
      (!body ||
        body === "(No text content in response)" ||
        raw === "(No response received)")
    )
      status = "empty";
    else if (header) status = "reply";
    else continue;
    const expert: ExpertReplies = experts.get(agentId) ?? {
      agentId,
      attempts: [],
    };
    expert.attempts.push({
      callId,
      task,
      status,
      text: status === "reply" ? body : "",
      ...(header || disabledProvider ? { sourceVerified: true } : {}),
      ...(disabledProvider
        ? { providerDisabled: true, disabledProviderId: disabledProvider[1] }
        : {}),
    });
    experts.set(agentId, expert);
  }
  return [...experts.values()];
}
