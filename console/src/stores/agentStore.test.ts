import { describe, it, expect, beforeEach, vi } from "vitest";
import { getLastAgentRefresh, useAgentStore } from "./agentStore";
import type { AgentSummary } from "@/api/types/agents";

const mocks = vi.hoisted(() => ({
  listAgents: vi.fn(),
}));

vi.mock("../api/modules/agents", () => ({
  agentsApi: {
    listAgents: mocks.listAgents,
  },
}));

const mockAgent = (id: string): AgentSummary =>
  ({ id, name: `Agent ${id}` }) as AgentSummary;

describe("agentStore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset to initial state before each test
    useAgentStore.setState({
      selectedAgent: "default",
      agents: [],
      lastChatIdByAgent: {},
    });
  });

  // ---------------------------------------------------------------------------
  // Initial state
  // ---------------------------------------------------------------------------

  it('initial selectedAgent is "default"', () => {
    expect(useAgentStore.getState().selectedAgent).toBe("default");
  });

  it("initial agents is an empty array", () => {
    expect(useAgentStore.getState().agents).toEqual([]);
  });

  // ---------------------------------------------------------------------------
  // setSelectedAgent
  // ---------------------------------------------------------------------------

  it("setSelectedAgent updates selectedAgent", () => {
    useAgentStore.getState().setSelectedAgent("agent-123");
    expect(useAgentStore.getState().selectedAgent).toBe("agent-123");
  });

  // ---------------------------------------------------------------------------
  // setAgents
  // ---------------------------------------------------------------------------

  it("setAgents replaces the entire agents list", () => {
    const agents = [mockAgent("1"), mockAgent("2")];
    useAgentStore.getState().setAgents(agents);
    expect(useAgentStore.getState().agents).toEqual(agents);
  });

  it("setAgents with empty array clears the list", () => {
    useAgentStore.getState().setAgents([mockAgent("1")]);
    useAgentStore.getState().setAgents([]);
    expect(useAgentStore.getState().agents).toEqual([]);
  });

  it("deduplicates concurrent agent refresh requests", async () => {
    const before = getLastAgentRefresh().version;
    let resolveRequest!: (value: { agents: AgentSummary[] }) => void;
    mocks.listAgents.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }),
    );

    const firstRefresh = useAgentStore.getState().refreshAgents();
    const secondRefresh = useAgentStore.getState().refreshAgents();

    expect(mocks.listAgents).toHaveBeenCalledOnce();
    resolveRequest({ agents: [mockAgent("1")] });
    await Promise.all([firstRefresh, secondRefresh]);

    expect(getLastAgentRefresh().version).toBe(before + 1);
    expect(useAgentStore.getState().agents).toEqual([mockAgent("1")]);
    useAgentStore.getState().updateAgent("1", { pinned: true });
    expect(getLastAgentRefresh()).toEqual({
      version: before + 1,
      agents: [mockAgent("1")],
    });
  });

  it("allows a new refresh after the previous request settles", async () => {
    mocks.listAgents.mockResolvedValue({ agents: [] });

    await useAgentStore.getState().refreshAgents();
    await useAgentStore.getState().refreshAgents();

    expect(mocks.listAgents).toHaveBeenCalledTimes(2);
  });

  it("reuses the startup directory for the selector and refreshes on explicit requests", async () => {
    const refresh = useAgentStore.getState().refreshAgents;
    mocks.listAgents.mockResolvedValue({ agents: [mockAgent("default")] });
    await refresh();
    await refresh({ maxAgeMs: 3000 });
    expect(mocks.listAgents).toHaveBeenCalledTimes(1);
    await refresh({ force: true, maxAgeMs: 3000 });
    expect(mocks.listAgents).toHaveBeenCalledTimes(2);
  });

  it("discards a late directory and reads fresh agents after the account changes", async () => {
    const refresh = useAgentStore.getState().refreshAgents;
    const tokenKey = "qwenpaw_auth_token";
    const originalToken = localStorage.getItem(tokenKey);
    let finish!: (value: { agents: AgentSummary[] }) => void;
    mocks.listAgents
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      )
      .mockResolvedValueOnce({ agents: [mockAgent("second")] });
    try {
      localStorage.setItem(tokenKey, "first-account");
      const oldRequest = refresh();
      localStorage.setItem(tokenKey, "second-account");
      await refresh({ maxAgeMs: 3000 });
      finish({ agents: [mockAgent("first")] });
      await oldRequest;
      expect(mocks.listAgents).toHaveBeenCalledTimes(2);
      expect(useAgentStore.getState().agents).toEqual([mockAgent("second")]);
    } finally {
      if (originalToken === null) localStorage.removeItem(tokenKey);
      else localStorage.setItem(tokenKey, originalToken);
    }
  });

  it("force refresh re-queries after an in-flight stale refresh", async () => {
    let resolveInitial!: (value: { agents: AgentSummary[] }) => void;
    mocks.listAgents
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveInitial = resolve;
        }),
      )
      .mockResolvedValueOnce({
        agents: [mockAgent("default"), mockAgent("new-agent")],
      });

    const initialRefresh = useAgentStore.getState().refreshAgents();
    const forcedRefresh = useAgentStore
      .getState()
      .refreshAgents({ force: true });

    resolveInitial({ agents: [mockAgent("default")] });
    await Promise.all([initialRefresh, forcedRefresh]);

    expect(mocks.listAgents).toHaveBeenCalledTimes(2);
    expect(useAgentStore.getState().agents.map((agent) => agent.id)).toEqual([
      "default",
      "new-agent",
    ]);
  });

  it("allows a new refresh after the previous request fails", async () => {
    const before = getLastAgentRefresh();
    mocks.listAgents
      .mockRejectedValueOnce(new Error("request failed"))
      .mockResolvedValueOnce({ agents: [mockAgent("1")] });

    await expect(useAgentStore.getState().refreshAgents()).rejects.toThrow(
      "request failed",
    );
    expect(getLastAgentRefresh()).toBe(before);
    await useAgentStore.getState().refreshAgents();

    expect(mocks.listAgents).toHaveBeenCalledTimes(2);
    expect(useAgentStore.getState().agents).toEqual([mockAgent("1")]);
  });

  // ---------------------------------------------------------------------------
  // refreshAgents — selectedAgent validation
  // ---------------------------------------------------------------------------

  it("resets selectedAgent to default when it no longer exists after refresh", async () => {
    useAgentStore.setState({ selectedAgent: "deleted-agent" });
    mocks.listAgents.mockResolvedValue({
      agents: [mockAgent("default"), mockAgent("agent-1")],
    });

    await useAgentStore.getState().refreshAgents();

    expect(useAgentStore.getState().selectedAgent).toBe("default");
    expect(useAgentStore.getState().agents).toHaveLength(2);
  });

  it("keeps selectedAgent when it still exists after refresh", async () => {
    useAgentStore.setState({ selectedAgent: "agent-1" });
    mocks.listAgents.mockResolvedValue({
      agents: [mockAgent("default"), mockAgent("agent-1")],
    });

    await useAgentStore.getState().refreshAgents();

    expect(useAgentStore.getState().selectedAgent).toBe("agent-1");
  });

  it("falls back to first agent when default is not in the list and selected is stale", async () => {
    useAgentStore.setState({ selectedAgent: "deleted-agent" });
    mocks.listAgents.mockResolvedValue({
      agents: [mockAgent("agent-1"), mockAgent("agent-2")],
    });

    await useAgentStore.getState().refreshAgents();

    expect(useAgentStore.getState().selectedAgent).toBe("agent-1");
  });

  it("falls back to 'default' string when agent list is empty and selected is stale", async () => {
    useAgentStore.setState({ selectedAgent: "deleted-agent" });
    mocks.listAgents.mockResolvedValue({ agents: [] });

    await useAgentStore.getState().refreshAgents();

    expect(useAgentStore.getState().selectedAgent).toBe("default");
  });

  // ---------------------------------------------------------------------------
  // addAgent
  // ---------------------------------------------------------------------------

  it("addAgent appends to the end of the list", () => {
    useAgentStore.getState().setAgents([mockAgent("1")]);
    useAgentStore.getState().addAgent(mockAgent("2"));
    expect(useAgentStore.getState().agents).toHaveLength(2);
    expect(useAgentStore.getState().agents[1].id).toBe("2");
  });

  it("addAgent on empty list results in length 1", () => {
    useAgentStore.getState().addAgent(mockAgent("1"));
    expect(useAgentStore.getState().agents).toHaveLength(1);
  });

  // ---------------------------------------------------------------------------
  // removeAgent
  // ---------------------------------------------------------------------------

  it("removeAgent removes the agent with matching id", () => {
    useAgentStore
      .getState()
      .setAgents([mockAgent("1"), mockAgent("2"), mockAgent("3")]);
    useAgentStore.getState().removeAgent("2");
    const ids = useAgentStore.getState().agents.map((a) => a.id);
    expect(ids).toEqual(["1", "3"]);
  });

  it("removeAgent with non-existent id does not throw and list is unchanged", () => {
    useAgentStore.getState().setAgents([mockAgent("1")]);
    useAgentStore.getState().removeAgent("999");
    expect(useAgentStore.getState().agents).toHaveLength(1);
  });

  // ---------------------------------------------------------------------------
  // updateAgent
  // ---------------------------------------------------------------------------

  it("updateAgent modifies fields of the matching agent", () => {
    useAgentStore.getState().setAgents([mockAgent("1"), mockAgent("2")]);
    useAgentStore.getState().updateAgent("1", { name: "Updated Name" });
    const agent = useAgentStore.getState().agents.find((a) => a.id === "1");
    expect(agent?.name).toBe("Updated Name");
  });

  it("updateAgent only modifies the target, leaving others unchanged", () => {
    useAgentStore.getState().setAgents([mockAgent("1"), mockAgent("2")]);
    useAgentStore.getState().updateAgent("1", { name: "New Name" });
    const agent2 = useAgentStore.getState().agents.find((a) => a.id === "2");
    expect(agent2?.name).toBe("Agent 2");
  });

  it("updateAgent with non-existent id does not throw and list is unchanged", () => {
    useAgentStore.getState().setAgents([mockAgent("1")]);
    expect(() =>
      useAgentStore.getState().updateAgent("999", { name: "Ghost" }),
    ).not.toThrow();
    expect(useAgentStore.getState().agents).toHaveLength(1);
  });

  // ---------------------------------------------------------------------------
  // lastChatIdByAgent
  // ---------------------------------------------------------------------------

  it("setLastChatId stores chat id per agent", () => {
    useAgentStore.getState().setLastChatId("agent-1", "chat-1");
    expect(useAgentStore.getState().getLastChatId("agent-1")).toBe("chat-1");
  });

  it("removeLastChatId removes the stored chat id for an agent", () => {
    useAgentStore.getState().setLastChatId("agent-1", "chat-1");
    useAgentStore.getState().setLastChatId("agent-2", "chat-2");
    useAgentStore.getState().removeLastChatId("agent-1");
    expect(useAgentStore.getState().getLastChatId("agent-1")).toBeUndefined();
    expect(useAgentStore.getState().getLastChatId("agent-2")).toBe("chat-2");
  });

  it("removeLastChatId with non-existent id does not throw and leaves others", () => {
    useAgentStore.getState().setLastChatId("agent-1", "chat-1");
    expect(() =>
      useAgentStore.getState().removeLastChatId("agent-999"),
    ).not.toThrow();
    expect(useAgentStore.getState().getLastChatId("agent-1")).toBe("chat-1");
  });

  it("setLastChatId does not persist temporary local timestamp ids", () => {
    useAgentStore.getState().setLastChatId("agent-1", "1785114733908-0l0jmai");
    expect(useAgentStore.getState().getLastChatId("agent-1")).toBeUndefined();
  });

  it("setLastChatId removes existing entry when given a temporary local id", () => {
    useAgentStore.getState().setLastChatId("agent-1", "chat-1");
    useAgentStore.getState().setLastChatId("agent-1", "1785114733908-0l0jmai");
    expect(useAgentStore.getState().getLastChatId("agent-1")).toBeUndefined();
    expect(useAgentStore.getState().getLastChatId("agent-2")).toBeUndefined();
  });
});
