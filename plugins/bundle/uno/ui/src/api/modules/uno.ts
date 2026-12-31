import { ApiError, request } from "../request";

export interface UnoAgent {
  agent_id: string;
  name: string;
  status: "idle" | "running" | "starting" | "failed";
  chat_count: number;
  running_count: number;
  updated_at: number | null;
}

export interface UnoEvidence {
  kind: "chat" | "task" | "message" | "memory" | "approval";
  agent_id: string;
  agent_name: string;
  title: string;
  excerpt: string;
  updated_at: number | null;
  chat_id?: string | null;
  message_id?: string | null;
  task_id?: string | null;
  path?: string | null;
  line?: number | null;
  state?: string | null;
  role?: "user" | "assistant" | null;
  approval_id?: string | null;
  expires_at?: number | null;
}

export interface UnoIssue {
  agent_id?: string | null;
  code: string;
}

export interface UnoAttention {
  id: string;
  kind: "approval" | "failed" | "timed_out" | "completed" | "update";
  topic?: string | null;
  evidence: UnoEvidence;
  created_at: number;
}

export type UnoFeedback = "snooze" | "dismiss";

interface UnoSnapshot {
  scope_revision?: string;
  items: UnoEvidence[];
  issues: UnoIssue[];
  limited: boolean;
  generated_at: number;
}

export interface UnoBadge {
  scope_revision?: string;
  attention_revision?: string | null;
  count: number;
  quiet: boolean;
}

export interface UnoWatchCheck {
  checked_at: number;
  topics: string[];
  matched: number;
  limited: boolean;
}

export interface UnoOverview extends UnoSnapshot {
  agent_enabled?: boolean;
  coordinator?: boolean;
  threads_enabled?: boolean;
  missions_enabled?: boolean;
  projects_enabled?: boolean;
  dispatch_enabled?: boolean;
  watch_topics?: string[] | null;
  watch_check?: UnoWatchCheck | null;
  attention_revision?: string | null;
  task_receipts?: boolean;
  agents: UnoAgent[];
  attention: UnoAttention[];
  proactive: boolean;
  include_memory: boolean;
}

export interface UnoQuestion {
  question: string;
  context_ref?: string;
  mission_ref?: { id: string; version: number };
  assist?: boolean;
  agent_ids?: string[];
  previous_questions?: string[];
  follow_up?: Record<string, unknown> | null;
  use_model: boolean;
  language: "zh" | "en";
}

export interface UnoAction {
  id: string;
  kind: "watch" | "unwatch";
  proposed_scope_revision?: string | null;
  topic: string;
  status: "pending" | "applied" | "undone" | "cancelled";
}

export interface UnoActionReceipt {
  action: UnoAction;
  proactive: boolean;
  previous_scope_revision: string;
  scope_revision: string;
}

export function isAction(value: unknown): value is UnoAction {
  if (!value || typeof value !== "object") return false;
  const action = value as Partial<UnoAction>;
  return (
    typeof action.id === "string" &&
    /^[a-f0-9]{32}$/.test(action.id) &&
    (action.kind === "watch" || action.kind === "unwatch") &&
    (action.proposed_scope_revision == null ||
      (typeof action.proposed_scope_revision === "string" &&
        /^[a-f0-9]{32}$/.test(action.proposed_scope_revision))) &&
    typeof action.topic === "string" &&
    Boolean(action.topic.trim()) &&
    ["pending", "applied", "undone", "cancelled"].includes(action.status ?? "")
  );
}

export type UnoActionOperation = "check" | "confirm" | "cancel" | "undo";

export interface UnoTable {
  columns: string[];
  rows: string[][];
}

export interface UnoReportTable extends UnoTable {
  caption: string;
  title?: string;
  introduction?: string[];
  notes?: string[];
}

export interface UnoAnswer extends UnoSnapshot {
  context_ref?: string | null;
  table?: UnoTable | null;
  report_tables?: UnoReportTable[];
  suggestion?: { kind: "mission" | "dispatch"; goal: string } | null;
  history_tag?: string | null;
  research_brief?: boolean;
  action?: UnoAction | null;
  answer: string;
  follow_up?: Record<string, unknown> | null;
  mode: "local" | "model";
  model_issue?: string | null;
  topic?: string | null;
  scoped?: boolean;
}

export const unoApi = {
  async overview(signal: AbortSignal, agent?: string) {
    const query = agent ? "?" + new URLSearchParams({ agent_id: agent }) : "";
    const data = await request<UnoOverview>("/uno/overview" + query, {
      signal,
    });
    // An older embedded host can return the console HTML for an unknown API path.
    if (
      !Array.isArray(data?.agents) ||
      !Array.isArray(data.attention) ||
      !Array.isArray(data.items) ||
      !Array.isArray(data.issues)
    )
      throw new ApiError(404, "Uno overview unavailable");
    return data;
  },
  async attention(signal: AbortSignal) {
    const data = await request<UnoBadge>("/uno/attention", {
      signal,
      timeout: 15_000,
    });
    if (!Number.isInteger(data?.count) || typeof data.quiet !== "boolean")
      throw new ApiError(404, "Uno attention unavailable");
    return data;
  },
  async feedback(id: string, action: UnoFeedback, signal: AbortSignal) {
    const result = await request<unknown>(
      "/uno/attention/" + encodeURIComponent(id) + "/feedback",
      {
        signal,
        method: "POST",
        body: JSON.stringify({ action }),
      },
    );
    if (result !== undefined)
      throw new ApiError(502, "Invalid Uno feedback response");
  },
  async action(
    target: UnoAction,
    operation: UnoActionOperation,
    signal: AbortSignal,
  ) {
    const path = "/uno/actions/" + encodeURIComponent(target.id);
    const result = await request<UnoActionReceipt>(
      operation === "check" ? path : path + "/" + operation,
      operation === "check"
        ? { signal }
        : { method: "POST", body: "{}", signal, retries: 0 },
    );
    if (
      !isAction(result?.action) ||
      result.action.id !== target.id ||
      result.action.kind !== target.kind ||
      result.action.topic !== target.topic ||
      typeof result.proactive !== "boolean" ||
      !result.previous_scope_revision ||
      typeof result.previous_scope_revision !== "string" ||
      !result.scope_revision ||
      typeof result.scope_revision !== "string"
    )
      throw new ApiError(502, "Invalid Uno action receipt");
    return result;
  },
  async ask(input: UnoQuestion, signal: AbortSignal) {
    const data = await request<UnoAnswer>("/uno/ask", {
      signal,
      method: "POST",
      body: JSON.stringify(input),
      timeout: 65_000,
      retries: 0,
    });
    if (
      typeof data?.answer !== "string" ||
      (data.action != null &&
        (data.mode !== "local" || !isAction(data.action))) ||
      !Array.isArray(data.items) ||
      !Array.isArray(data.issues)
    )
      throw new ApiError(502, "Invalid Uno response");
    return data;
  },
};
