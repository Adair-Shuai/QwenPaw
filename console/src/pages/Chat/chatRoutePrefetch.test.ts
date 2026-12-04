import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatHistory } from "../../api/types";
import { chatApi } from "../../api/modules/chat";
import * as config from "../../api/config";
import {
  prefetchChatHistory,
  takeChatHistoryPrefetch,
} from "./chatRoutePrefetch";

afterEach(() => {
  window.dispatchEvent(new Event("qwenpaw:auth-changed"));
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("cold-route history prefetch", () => {
  it("shares the matching request exactly once", async () => {
    const history = { messages: [], status: "idle" } as ChatHistory;
    const request = vi.spyOn(chatApi, "getChat").mockResolvedValue(history);
    const controller = new AbortController();

    prefetchChatHistory("chat-share", "agent-a", controller.signal);
    window.dispatchEvent(new StorageEvent("storage", { key: null }));
    prefetchChatHistory("chat-share", "agent-a", controller.signal);

    await expect(
      takeChatHistoryPrefetch("chat-share", "agent-a"),
    ).resolves.toBe(history);
    expect(request).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledWith("chat-share", {
      signal: expect.any(AbortSignal),
      agentId: "agent-a",
      include_app_owned: false,
    });
    expect(takeChatHistoryPrefetch("chat-share", "agent-a")).toBeNull();
  });

  it("drops an aborted request before a later route visit", () => {
    const request = vi
      .spyOn(chatApi, "getChat")
      .mockReturnValue(new Promise<ChatHistory>(() => undefined));
    const first = new AbortController();
    const second = new AbortController();

    prefetchChatHistory("chat-abort", "agent-a", first.signal);
    first.abort();
    expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
    prefetchChatHistory("chat-abort", "agent-a", second.signal);

    expect(request).toHaveBeenCalledTimes(2);
  });

  it.each(["token", "backend"])(
    "rejects the previous %s with the same agent and chat IDs",
    async (field) => {
      const source = vi
        .spyOn(config, field === "token" ? "getApiToken" : "getApiUrl")
        .mockReturnValue("first");
      const request = vi
        .spyOn(chatApi, "getChat")
        .mockResolvedValue({ messages: [] } as ChatHistory);
      await prefetchChatHistory(
        "same-chat",
        "same-agent",
        new AbortController().signal,
      );
      source.mockReturnValue("second");
      expect(takeChatHistoryPrefetch("same-chat", "same-agent")).toBeNull();
      await prefetchChatHistory(
        "same-chat",
        "same-agent",
        new AbortController().signal,
      );
      expect(request).toHaveBeenCalledTimes(2);
    },
  );

  it.each(["auth", "storage"])(
    "rejects a claimed in-flight response after %s changes even if transport ignores abort",
    async (event) => {
      let finish!: (value: ChatHistory) => void;
      const request = vi.spyOn(chatApi, "getChat").mockReturnValue(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      void prefetchChatHistory(
        "same-chat",
        "same-agent",
        new AbortController().signal,
      );
      const claimed = takeChatHistoryPrefetch("same-chat", "same-agent");
      window.dispatchEvent(
        event === "auth"
          ? new Event("qwenpaw:auth-changed")
          : new StorageEvent("storage", { key: "qwenpaw_auth_token" }),
      );
      expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true);
      finish({ messages: [] } as ChatHistory);
      await expect(claimed).rejects.toMatchObject({ name: "AbortError" });
    },
  );

  it("expires an unclaimed completed response", async () => {
    vi.useFakeTimers();
    vi.spyOn(chatApi, "getChat").mockResolvedValue({
      messages: [],
    } as ChatHistory);
    await prefetchChatHistory("expired", "agent", new AbortController().signal);
    vi.advanceTimersByTime(30_000);
    expect(takeChatHistoryPrefetch("expired", "agent")).toBeNull();
  });
});
