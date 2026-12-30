import { request } from "../request";
import type {
  ACPAgentConfig,
  ACPConnectionResult,
  ACPConfig,
  ACPNodeRuntimeStatus,
  ACPNodeRuntimeUpdate,
  SSHProject,
  SSHTaskResult,
} from "../types";

function agentHeaders(agentId?: string, revision?: string) {
  if (!agentId && !revision) return undefined;
  const headers: Record<string, string> = {};
  if (agentId) headers["X-Agent-Id"] = agentId;
  if (revision) headers["If-Match"] = `"${revision}"`;
  return headers;
}

function runnerPath(name: string) {
  // The legacy path with this name changes the global Node runtime.
  const prefix =
    name === "node-runtime" ? "/config/acp/runners" : "/config/acp";
  return `${prefix}/${encodeURIComponent(name)}`;
}

export const acpApi = {
  listSSHProjects: (agentId: string, signal: AbortSignal) =>
    request<{ agent_id: string; projects: SSHProject[] }>(
      "/config/acp/ssh/projects",
      { headers: agentHeaders(agentId), signal },
    ),

  runSSHTask: (
    agentId: string,
    { runner, revision }: SSHProject,
    task: string,
    signal: AbortSignal,
  ) =>
    request<SSHTaskResult>("/config/acp/ssh/task", {
      method: "POST",
      headers: agentHeaders(agentId),
      body: JSON.stringify({ agent_id: agentId, runner, revision, task }),
      timeout: 325_000,
      retries: 0,
      signal,
    }),

  getACPConfig: (agentId?: string) =>
    request<ACPConfig>("/config/acp?with_revision=true", {
      headers: agentHeaders(agentId),
    }),

  getACPNodeRuntime: (agentId?: string) =>
    request<ACPNodeRuntimeStatus>("/config/acp/node-runtime", {
      headers: agentHeaders(agentId),
    }),

  getACPAgentConfig: (agentName: string, agentId?: string) =>
    request<ACPAgentConfig>(runnerPath(agentName), {
      headers: agentHeaders(agentId),
    }),

  getACPTestConfig: (runner: string, agentId: string) =>
    request<ACPAgentConfig & { revision: string }>(
      `${runnerPath(runner)}?with_revision=true`,
      { headers: agentHeaders(agentId) },
    ),

  testACPConnection: (
    runner: string,
    agentId: string,
    revision: string,
    signal: AbortSignal,
  ) =>
    request<ACPConnectionResult>(
      `/config/acp/${encodeURIComponent(runner)}/test`,
      {
        method: "POST",
        headers: agentHeaders(agentId),
        body: JSON.stringify({ revision }),
        timeout: 70_000,
        retries: 0,
        signal,
      },
    ),

  updateACPConfig: (
    { config_revision, ...body }: ACPConfig,
    agentId?: string,
  ) =>
    request<ACPConfig>("/config/acp", {
      method: "PUT",
      body: JSON.stringify(body),
      headers: agentHeaders(agentId, config_revision),
    }),

  updateACPNodeRuntime: (body: ACPNodeRuntimeUpdate, agentId?: string) =>
    request<ACPNodeRuntimeStatus>("/config/acp/node-runtime", {
      method: "PUT",
      body: JSON.stringify(body),
      headers: agentHeaders(agentId),
    }),

  updateACPAgentConfig: (
    agentName: string,
    body: ACPAgentConfig,
    agentId?: string,
    configRevision?: string,
  ) =>
    request<ACPAgentConfig & { config_revision?: string }>(
      runnerPath(agentName),
      {
        method: "PUT",
        body: JSON.stringify(body),
        headers: agentHeaders(agentId, configRevision),
      },
    ),
};
