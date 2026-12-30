import { ApiError, request } from "../request";
import { checked, type Mission, type MissionFormat } from "./missions";
import { isAction, type UnoAnswer, type UnoQuestion } from "./uno";

// This is an in-memory grant. Neither an old request nor a saved thread
// can recreate it or renew consent.
export type Grant = {
  session: string;
  scope_revision: string;
  model_revision: string;
  agent_id?: string;
  remember: boolean;
};
export type AgentRequest = Pick<
  UnoQuestion,
  "question" | "language" | "context_ref" | "mission_ref" | "previous_questions"
> &
  Omit<Grant, "session"> & {
    request_id: string;
    consent: true;
    recent_tasks?: { id: string; version: number }[];
  };
export type AgentTurn = {
  session: string;
  input: AgentRequest;
  mission?: Mission;
  related?: string;
  format?: MissionFormat;
  uncertain?: boolean;
  missing?: boolean;
};
interface Reply {
  request_id: string;
  scope_revision: string;
  result: UnoAnswer;
  mission?: Mission | null;
  related?: { id: string; version: number } | null;
  format?: MissionFormat | null;
}
export interface AgentMemory {
  id: string;
  kind: "preference" | "goal" | "project";
  text: string;
  mission_id?: string | null;
  status?: string | null;
}
const root = "/uno/agent";
export interface ModelStatus {
  scope_revision: string;
  model_revision: string;
  provider: string;
  model: string;
}
export async function checkModel(scope: string, signal: AbortSignal) {
  const data = await request<ModelStatus>(root + "/model", { signal });
  if (data.scope_revision !== scope)
    throw new ApiError(409, "Changed scope", "UNO_SCOPE_CHANGED");
  if (
    !/^[a-f0-9]{64}$/.test(data.model_revision) ||
    !data.provider ||
    !data.model
  )
    invalid();
  return data;
}
function invalid(): never {
  throw new ApiError(
    502,
    "Invalid collaboration receipt",
    "UNO_AGENT_INVALID_RECEIPT",
  );
}
export function checkedMission(job: Mission, input: AgentRequest) {
  checked(job, input.request_id);
  if (
    job.scope_revision !== input.scope_revision ||
    !job.autonomy ||
    (job.delivery_format !== undefined &&
      !["docx", "xlsx", "pptx", "md"].includes(job.delivery_format)) ||
    job.goal !== input.question ||
    job.steps.some(
      (s) =>
        s.kind === "dispatch" ||
        (input.agent_id && s.agent_id !== input.agent_id),
    )
  )
    invalid();
  return job;
}
export async function runAgent(input: AgentRequest, signal: AbortSignal) {
  const data = await request<Reply>(root, {
    method: "POST",
    body: JSON.stringify(input),
    retries: 0,
    timeout: 180_000,
    signal,
  });
  const answer = data?.result;
  if (
    data?.request_id !== input.request_id ||
    data.scope_revision !== input.scope_revision ||
    answer?.scope_revision !== input.scope_revision ||
    typeof answer.answer !== "string" ||
    !["local", "model"].includes(answer.mode) ||
    !Array.isArray(answer.items) ||
    !Array.isArray(answer.issues) ||
    answer.items.some(
      (item) => !item || (input.agent_id && item.agent_id !== input.agent_id),
    ) ||
    (answer.action != null &&
      (answer.mode !== "local" || !isAction(answer.action))) ||
    (answer.suggestion != null &&
      (answer.suggestion.goal !== input.question ||
        !["dispatch", "mission"].includes(answer.suggestion.kind) ||
        !!data.mission)) ||
    (data.format != null &&
      !["docx", "xlsx", "pptx", "md"].includes(data.format))
  )
    invalid();
  if (data.mission) {
    checkedMission(data.mission, input);
    if (!data.format || data.format !== data.mission.delivery_format) invalid();
  }
  if (data.related != null) {
    const original = input.recent_tasks?.find(
      (ref) => ref.id === data.related?.id,
    );
    if (
      !original ||
      data.mission ||
      data.format ||
      answer.suggestion ||
      answer.mode !== "local" ||
      !Number.isSafeInteger(data.related.version) ||
      data.related.version < original.version
    )
      invalid();
  }
  return data;
}

export async function agentMemory(
  scope_revision: string,
  agent_id: string,
  signal: AbortSignal,
  forget?: string,
) {
  const suffix = forget ? "/forget" : "?" + new URLSearchParams({ agent_id });
  const data = await request<{ scope_revision: string; items: AgentMemory[] }>(
    root + "/memory" + suffix,
    {
      signal,
      ...(forget
        ? {
            method: "POST",
            retries: 0 as const,
            body: JSON.stringify({
              scope_revision,
              ...(agent_id ? { agent_id } : {}),
              id: forget,
            }),
          }
        : {}),
    },
  );
  if (data?.scope_revision !== scope_revision)
    throw new ApiError(409, "Changed memory scope", "UNO_SCOPE_CHANGED");
  if (
    !Array.isArray(data.items) ||
    data.items.some(
      (row) =>
        !row ||
        typeof row.id !== "string" ||
        !row.id ||
        typeof row.text !== "string" ||
        !["project", "goal", "preference"].includes(row.kind),
    ) ||
    new Set(data.items.map((item) => item.id)).size !== data.items.length
  )
    invalid();
  return data.items;
}
