import { ApiError, request } from "../request";
import { isMissionId } from "./missions";

export interface Dispatch {
  id: string;
  task_id: string;
  chat_id: string;
  title: string;
  agent_id: string;
  scope_revision: string;
  created_at: number;
  output: string;
  status: "completed" | "cancelled" | "failed" | "running" | "unavailable";
  code: string;
  tools: string[];
}

export interface DispatchList {
  scope_revision: string;
  dispatches: Dispatch[];
}
const base = "/uno/dispatches";
const invalid = () =>
  new ApiError(502, "Expert receipt mismatch", "UNO_DISPATCH_UNVERIFIED");
function valid(row: Dispatch, revision: string) {
  return (
    row &&
    isMissionId(row.id) &&
    typeof row.agent_id === "string" &&
    !!row.agent_id &&
    row.scope_revision === revision &&
    Number.isFinite(row.created_at) &&
    typeof row.title === "string" &&
    typeof row.task_id === "string" &&
    typeof row.chat_id === "string" &&
    ![".", ".."].includes(row.chat_id) &&
    typeof row.output === "string" &&
    typeof row.code === "string" &&
    Array.isArray(row.tools) &&
    row.tools.every((x) => typeof x === "string") &&
    ["running", "failed", "cancelled", "completed", "unavailable"].includes(
      row.status,
    ) &&
    (row.status === "unavailable" || (row.chat_id && row.task_id)) &&
    (row.status === "completed" ? !!row.output.trim() : !row.output)
  );
}
export const dispatchApi = {
  async list(signal: AbortSignal) {
    const data = await request<DispatchList>(base, { signal });
    if (
      !data.scope_revision ||
      !Array.isArray(data.dispatches) ||
      !data.dispatches.every((row) => valid(row, data.scope_revision)) ||
      new Set(data.dispatches.map((row) => row.id)).size !==
        data.dispatches.length
    )
      throw invalid();
    return data;
  },
  async start(
    id: string,
    agent: string,
    instruction: string,
    revision: string,
    signal: AbortSignal,
  ) {
    const row = await request<Dispatch>(base, {
      method: "POST",
      body: JSON.stringify({
        request_id: id,
        agent_id: agent,
        instruction,
        confirmed: true,
        scope_revision: revision,
      }),
      signal,
      timeout: 90000,
    });
    if (!valid(row, revision) || row.id !== id || row.agent_id !== agent)
      throw invalid();
    return row;
  },
  async stop(row: Dispatch, signal: AbortSignal) {
    if (!isMissionId(row.id) || !row.task_id) throw invalid();
    const result = await request<Dispatch>(base + "/" + row.id + "/cancel", {
      method: "POST",
      body: JSON.stringify({
        scope_revision: row.scope_revision,
        task_id: row.task_id,
        confirmed: true,
      }),
      signal,
    });
    if (
      !valid(result, row.scope_revision) ||
      result.id !== row.id ||
      result.agent_id !== row.agent_id ||
      result.task_id !== row.task_id
    )
      throw invalid();
    return result;
  },
};
