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

export interface UnoOverview extends UnoSnapshot {
  attention_revision?: string | null;
  task_receipts?: boolean;
  agents: UnoAgent[];
  attention: UnoAttention[];
  proactive: boolean;
  include_memory: boolean;
}

export interface UnoQuestion {
  question: string;
  agent_ids?: string[];
  previous_questions?: string[];
  follow_up?: Record<string, unknown> | null;
  use_model: boolean;
  language: "zh" | "en";
}

export interface UnoAnswer extends UnoSnapshot {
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
      !Array.isArray(data.items) ||
      !Array.isArray(data.issues)
    )
      throw new ApiError(502, "Invalid Uno response");
    return data;
  },
};
