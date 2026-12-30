import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSession: vi.fn<() => Promise<string | undefined>>(),
  setCurrentSessionId: vi.fn(),
  navigate: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => mocks.navigate,
}));

vi.mock("@agentscope-ai/chat", () => ({
  useChatAnywhereSessions: () => ({
    createSession: mocks.createSession,
  }),
  useChatAnywhereSessionsState: () => ({
    setCurrentSessionId: mocks.setCurrentSessionId,
  }),
}));

import {
  modelViewUrl,
  withPendingModel,
} from "../../../features/session-settings/sessionModel";
import {
  setPendingThinking,
  withPendingThinking,
} from "../../../features/thinking/sessionThinkingApi";
import { useCreateNewSession } from "./useCreateNewSession";
import sessionApi from "../sessionApi";
import { getDraftStorageKey } from "../chatInputDraft";
import { useAgentStore } from "../../../stores/agentStore";
import { getQueueKey } from "../../../stores/messageQueueStore";

describe("useCreateNewSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mocks.createSession.mockResolvedValue("local-session");
  });

  it("opens the blank composer without allocating a backend session", async () => {
    sessionApi.lastActiveChatId = "previous-chat";
    sessionApi.preferredChatId = "previous-chat";
    const agents = useAgentStore.getState();
    agents.setLastChatId(agents.selectedAgent, "previous-chat");
    const { result } = renderHook(() => useCreateNewSession());

    await act(async () => {
      await result.current();
    });

    expect(mocks.navigate).toHaveBeenCalledWith("/chat", {
      replace: true,
      state: { draftView: "new-task" },
    });
    expect(mocks.setCurrentSessionId).toHaveBeenCalledWith(undefined);
    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(sessionApi.lastActiveChatId).toBeNull();
    expect(sessionApi.preferredChatId).toBeNull();
    expect(
      useAgentStore.getState().getLastChatId(agents.selectedAgent),
    ).toBeUndefined();
  });

  it("keeps the main chat when an embedded side chat starts a new session", async () => {
    const prior = window.location.href;
    const agents = useAgentStore.getState();
    agents.setLastChatId(agents.selectedAgent, "main");
    vi.stubGlobal("parent", { location: window.location });
    try {
      window.history.replaceState(null, "", "/chat/child?sidePanel=1");
      const { result } = renderHook(() => useCreateNewSession());
      await act(async () => result.current());
      expect(mocks.navigate).toHaveBeenCalledWith("/chat?sidePanel=1", {
        replace: true,
        state: { draftView: "new-task" },
      });
      expect(sessionApi.lastActiveChatId).toBeNull();
      expect(useAgentStore.getState().getLastChatId(agents.selectedAgent)).toBe(
        "main",
      );
    } finally {
      vi.unstubAllGlobals();
      window.history.replaceState(null, "", prior);
      agents.removeLastChatId(agents.selectedAgent);
    }
  });

  it("keeps repeated new-chat requests empty, including the post-delete action", async () => {
    const { result } = renderHook(() => useCreateNewSession());

    await act(async () => {
      await Promise.all([result.current(), result.current(), result.current()]);
    });

    expect(mocks.createSession).not.toHaveBeenCalled();
    expect(mocks.setCurrentSessionId).toHaveBeenCalledTimes(3);
    expect(mocks.navigate).toHaveBeenLastCalledWith("/chat", {
      replace: true,
      state: { draftView: "new-task" },
    });
  });

  it("keeps the home entry distinct from an explicitly created task", async () => {
    const { result } = renderHook(() => useCreateNewSession());
    await act(async () => {
      await result.current("home");
    });
    expect(mocks.navigate).toHaveBeenLastCalledWith("/chat", {
      replace: true,
      state: { draftView: "home" },
    });
    expect(mocks.createSession).not.toHaveBeenCalled();
  });
  it("discards the old blank draft model and thinking when starting a new task", async () => {
    const agent = useAgentStore.getState().selectedAgent;
    const model = JSON.stringify({
      provider_id: "dashscope",
      model: "deepseek",
    });
    sessionStorage.setItem(`qwenpaw-session-model:${agent}:new`, model);
    sessionStorage.setItem(`approval_level-${getQueueKey(agent)}`, "OFF");
    sessionStorage.setItem("approval_level-draft:other-agent", "STRICT");
    sessionStorage.setItem(`qwenpaw-session-model:${agent}:existing`, model);
    sessionStorage.setItem("qwenpaw-session-model:other-agent:new", model);
    setPendingThinking(
      agent,
      "new",
      { level: "high", budget_tokens: null },
      "dashscope:deepseek",
    );
    const changed = vi.fn();
    window.addEventListener("session-model-changed", changed);
    const { result } = renderHook(() => useCreateNewSession());
    await act(async () => {
      await result.current();
    });
    expect(modelViewUrl(agent, { sessionId: "new" })).toBe(
      "/chats/thinking-default",
    );
    expect(withPendingModel({}, agent, "new")).toEqual({});
    expect(withPendingThinking({}, agent, "new")).toEqual({});
    expect(sessionStorage.getItem(`approval_level-${getQueueKey(agent)}`)).toBeNull();
    expect(sessionStorage.getItem("approval_level-draft:other-agent")).toBe("STRICT");
    expect(
      sessionStorage.getItem(`qwenpaw-thinking:${agent}:new:active`),
    ).toBeNull();
    expect(
      sessionStorage.getItem(`qwenpaw-session-model:${agent}:existing`),
    ).toBe(model);
    expect(
      sessionStorage.getItem("qwenpaw-session-model:other-agent:new"),
    ).toBe(model);
    expect(changed).toHaveBeenCalledOnce();
    const event = changed.mock.calls[0][0] as CustomEvent<{
      agentId: string;
      sessionId: string;
      chatId: string | null;
    }>;
    expect(event.detail).toEqual({
      agentId: agent,
      sessionId: "new",
      chatId: null,
    });
    window.removeEventListener("session-model-changed", changed);
  });

  it("opens a fresh pre-creation draft slot instead of the previous new chat", async () => {
    sessionStorage.clear();
    localStorage.clear();
    const agent = useAgentStore.getState().selectedAgent;
    const previous = getDraftStorageKey(agent);
    const { result } = renderHook(() => useCreateNewSession());

    await act(async () => {
      await result.current();
    });

    expect(getDraftStorageKey(agent)).not.toBe(previous);
    expect(
      previous.startsWith(`qwenpaw_chat_input_draft_${agent}_pending_`),
    ).toBe(true);
  });
});
