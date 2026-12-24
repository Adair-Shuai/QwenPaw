import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgentSummary } from "../api/types/agents";
import { agentsApi } from "../api/modules/agents";
import { getApiToken, getApiUrl, isAuthStorageChange } from "../api/config";
import { menuRegistry } from "../plugins/registry/store";

/**
 * Storage key used by both sessionStorage (per-tab state) and localStorage
 * (cross-tab shared state).
 */
const STORAGE_KEY = "qwenpaw-agent-storage";

/**
 * localStorage key that remembers the last-used agent across browser sessions.
 * New tabs read this to set their initial selectedAgent.
 */
const LAST_USED_AGENT_KEY = "qwenpaw-last-used-agent";

export interface RefreshAgentsOptions {
  /** Re-query after waiting for any in-flight refresh (used after creation). */
  force?: boolean;
  /** Reuse the startup read only for the selector's initial mount. */
  maxAgeMs?: number;
}

/** Returns true for temporary local session ids like 1785114733908-0l0jmai. */
const isLocalTimestamp = (id: string): boolean => /^\d+-[a-z0-9]+$/.test(id);

let agentRefresh:
  | { url: string; token: string; promise: Promise<void> }
  | undefined;
let lastRead: { at: number; url: string; token: string } | undefined;
let accountRevision = 0;
function invalidateRefresh() {
  accountRevision += 1;
  agentRefresh = undefined;
  lastRead = undefined;
}
if (typeof window !== "undefined") {
  window.addEventListener("qwenpaw:auth-changed", invalidateRefresh);
  window.addEventListener("storage", (event) => {
    if (isAuthStorageChange(event, agentRefresh?.token ?? lastRead?.token))
      invalidateRefresh();
  });
}

// Only server responses certify startup status. Keep the latest snapshot
// separate from the persisted list, which can also change through local edits.
let lastAgentRefresh = { version: 0, agents: [] as AgentSummary[] };

export function getLastAgentRefresh() {
  return lastAgentRefresh;
}

interface AgentStore {
  selectedAgent: string;
  agents: AgentSummary[];
  /** Per-agent last active chat ID for restoring on agent switch */
  lastChatIdByAgent: Record<string, string>;
  setSelectedAgent: (agentId: string) => void;
  setAgents: (agents: AgentSummary[]) => void;
  refreshAgents: (options?: RefreshAgentsOptions) => Promise<void>;
  addAgent: (agent: AgentSummary) => void;
  removeAgent: (agentId: string) => void;
  updateAgent: (agentId: string, updates: Partial<AgentSummary>) => void;
  setLastChatId: (agentId: string, chatId: string) => void;
  removeLastChatId: (agentId: string) => void;
  getLastChatId: (agentId: string) => string | undefined;
}

/**
 * Determines the initial selectedAgent for this tab.
 *
 * Priority:
 *  1. sessionStorage (returning to a tab that already picked an agent)
 *  2. localStorage lastUsedAgent (new tab inherits the most recent choice)
 *  3. "default"
 */
function getInitialSelectedAgent(): string {
  // 1. sessionStorage: returning to a tab that already picked an agent
  try {
    const sessionValue = sessionStorage.getItem(STORAGE_KEY);
    if (sessionValue) {
      const parsed = JSON.parse(sessionValue);
      const agent = parsed?.state?.selectedAgent;
      if (agent) return agent;
    }
  } catch {
    /* ignore */
  }
  // 2. Dedicated localStorage key (written by setSelectedAgent)
  try {
    const lastUsed = localStorage.getItem(LAST_USED_AGENT_KEY);
    if (lastUsed) return lastUsed;
  } catch {
    /* ignore */
  }
  // 3. Shared localStorage state (written by persist middleware)
  try {
    const shared = localStorage.getItem(STORAGE_KEY);
    if (shared) {
      const parsed = JSON.parse(shared);
      const agent = parsed?.state?.selectedAgent;
      if (agent) return agent;
    }
  } catch {
    /* ignore */
  }
  return "default";
}

export const useAgentStore = create<AgentStore>()(
  persist(
    (set, get) => ({
      selectedAgent: getInitialSelectedAgent(),
      agents: [],
      lastChatIdByAgent: {},

      setSelectedAgent: (agentId) => {
        set({ selectedAgent: agentId });
        menuRegistry.refresh();
        // Persist to localStorage so new tabs inherit this choice
        try {
          localStorage.setItem(LAST_USED_AGENT_KEY, agentId);
        } catch {
          /* ignore */
        }
      },

      setAgents: (agents) => set({ agents }),

      refreshAgents: async (options) => {
        const force = options?.force === true;
        const url = getApiUrl("/agents");
        const token = getApiToken();
        const revision = accountRevision;
        const isCurrent = () =>
          revision === accountRevision &&
          url === getApiUrl("/agents") &&
          token === getApiToken();
        if (
          !force &&
          options?.maxAgeMs &&
          lastRead?.url === url &&
          lastRead.token === token &&
          Date.now() - lastRead.at < options.maxAgeMs
        )
          return;
        if (agentRefresh?.url === url && agentRefresh.token === token) {
          if (!force) return agentRefresh.promise;

          // A creation can race with the initial sidebar refresh. Wait for
          // that stale request, then perform a new request so the just-created
          // agent is present before callers select it.
          const pending = agentRefresh;
          try {
            await pending.promise;
          } catch {
            // The forced request below gets a chance to recover from failure.
          }
          // Another forced caller may already have started the fresh request.
          // Reuse it instead of issuing a third request.
          if (!isCurrent()) return;
          if (agentRefresh && agentRefresh !== pending)
            return agentRefresh.promise;
        }

        const request = agentsApi.listAgents().then((response) => {
          if (!isCurrent()) return;
          lastRead = { at: Date.now(), url, token };
          lastAgentRefresh = {
            version: lastAgentRefresh.version + 1,
            agents: response.agents,
          };
          const fetchedAgents = response.agents;
          const currentSelected = get().selectedAgent;
          // If the currently selected agent no longer exists in the backend,
          // reset to "default" to prevent 404 errors on agent-scoped API calls
          // (e.g. /api/skills, /api/mcp) that send X-Agent-Id.
          const stillExists = fetchedAgents.some(
            (a) => a.id === currentSelected,
          );
          if (!stillExists) {
            const fallback =
              fetchedAgents.find((a) => a.id === "default")?.id ||
              fetchedAgents[0]?.id ||
              "default";
            set({ agents: fetchedAgents, selectedAgent: fallback });
            try {
              localStorage.setItem(LAST_USED_AGENT_KEY, fallback);
            } catch {
              /* ignore */
            }
            menuRegistry.refresh();
          } else {
            set({ agents: fetchedAgents });
          }
        });
        agentRefresh = { url, token, promise: request };
        try {
          await request;
        } finally {
          if (agentRefresh?.promise === request) {
            agentRefresh = undefined;
          }
        }
      },

      addAgent: (agent) =>
        set((state) => ({
          agents: [...state.agents, agent],
        })),

      removeAgent: (agentId) => {
        const shouldRefresh = get().selectedAgent === agentId;
        set((state) => {
          const remainingChatIds = { ...state.lastChatIdByAgent };
          delete remainingChatIds[agentId];
          return {
            agents: state.agents.filter((a) => a.id !== agentId),
            lastChatIdByAgent: remainingChatIds,
            ...(state.selectedAgent === agentId
              ? { selectedAgent: "default" }
              : {}),
          };
        });
        if (shouldRefresh) menuRegistry.refresh();
      },

      updateAgent: (agentId, updates) =>
        set((state) => ({
          agents: state.agents.map((a) =>
            a.id === agentId ? { ...a, ...updates } : a,
          ),
        })),

      setLastChatId: (agentId, chatId) => {
        // Never persist a temporary local timestamp id. These ids only exist
        // in memory before the first message is sent and should not be
        // restored on agent switch.
        if (isLocalTimestamp(chatId)) {
          get().removeLastChatId(agentId);
          return;
        }
        if (get().lastChatIdByAgent[agentId] === chatId) return;
        set((state) => ({
          lastChatIdByAgent: { ...state.lastChatIdByAgent, [agentId]: chatId },
        }));
      },

      removeLastChatId: (agentId) => {
        if (
          !Object.prototype.hasOwnProperty.call(
            get().lastChatIdByAgent,
            agentId,
          )
        )
          return;
        set((state) => {
          const remainingChatIds = { ...state.lastChatIdByAgent };
          delete remainingChatIds[agentId];
          return { lastChatIdByAgent: remainingChatIds };
        });
      },

      getLastChatId: (agentId) => get().lastChatIdByAgent[agentId],
    }),
    {
      name: STORAGE_KEY,
      storage: {
        getItem: (name) => {
          try {
            // Read per-tab state from sessionStorage
            const value = sessionStorage.getItem(name);
            if (value) return JSON.parse(value);
          } catch {
            /* ignore */
          }
          // Fall back to localStorage for shared data (agents list, etc.)
          try {
            const shared = localStorage.getItem(name);
            return shared ? JSON.parse(shared) : null;
          } catch (error) {
            console.error(`Failed to parse agent storage "${name}":`, error);
            localStorage.removeItem(name);
            return null;
          }
        },
        setItem: (name, value) => {
          let serialized: string;
          try {
            serialized = JSON.stringify(value);
          } catch (error) {
            console.error(
              `Failed to serialize agent storage "${name}":`,
              error,
            );
            return;
          }
          try {
            // Per-tab state (includes selectedAgent)
            sessionStorage.setItem(name, serialized);
          } catch {
            /* ignore */
          }
          try {
            // Shared state (agents list, lastChatIdByAgent)
            localStorage.setItem(name, serialized);
          } catch (error) {
            console.error(`Failed to save agent storage "${name}":`, error);
          }
        },
        removeItem: (name) => {
          sessionStorage.removeItem(name);
          localStorage.removeItem(name);
        },
      },
    },
  ),
);
