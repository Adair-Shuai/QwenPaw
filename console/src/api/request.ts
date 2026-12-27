import { isDesktopApp } from "../tauri/backendRuntime";
import { getApiToken } from "./config";
import { httpRequest, waitForRetry, type RequestOptions } from "./httpRequest";

export { ApiError, type RequestOptions } from "./httpRequest";

const startupReads = new Set([
  "/chats",
  "/chats/groups",
  "/chats/thinking-default",
  "/workspace/project-directory",
  "/workspace/project-directory/dirs",
]);

async function waitForDesktopAgent(
  path: string,
  headers: Headers,
  signal?: AbortSignal | null,
) {
  if (!startupReads.has(path.split("?")[0]) || !isDesktopApp()) return false;
  const agentId = headers.get("X-Agent-Id") || "default";
  const authorization = headers.get("Authorization");
  // The agent controller already polls the backend. Share its status and
  // keep the first request immediate so it can start a lazy workspace.
  const { useAgentStore, getLastAgentRefresh } = await import(
    "../stores/agentStore"
  );
  if (useAgentStore.getState().selectedAgent !== agentId) return false;
  // The persisted list may still say "running" from the previous process.
  // refreshAgents shares the in-flight status request across all callers.
  const deadline = Date.now() + 180_000;
  const initialVersion = getLastAgentRefresh().version;
  let lastVersion = initialVersion;
  let nextRefresh = 0;
  while (Date.now() < deadline) {
    const { selectedAgent, refreshAgents } = useAgentStore.getState();
    // Two accounts can both select "default". A successful refresh in a
    // different account cannot authorize replaying the old directory read.
    const token = getApiToken();
    if (
      selectedAgent !== agentId ||
      (token ? "Bearer " + token : null) !== authorization
    )
      return false;
    const { version, agents } = getLastAgentRefresh();
    if (version !== initialVersion) {
      const status = agents.find((agent) => agent.id === agentId)
        ?.startup_status;
      if (status !== "pending" && status !== "starting") {
        return status === "running";
      }
    }
    // Recover even if the first list request failed before polling began.
    if (Date.now() >= nextRefresh) {
      if (lastVersion === version) void refreshAgents().catch(() => {});
      lastVersion = version;
      nextRefresh = Date.now() + 5000;
    }
    await waitForRetry(1000, signal);
  }
  return false;
}

export function request<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  return httpRequest<T>(path, options, waitForDesktopAgent);
}
