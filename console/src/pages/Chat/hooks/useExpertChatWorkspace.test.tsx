import { act, renderHook, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import type { AgentSummary, ChatSpec } from "../../../api/types";
import { useAgentStore } from "../../../stores/agentStore";
import * as directory from "../../../features/expert-chat/directoryPrefetch";
import { useExpertChatWorkspace } from "./useExpertChatWorkspace";

it("keeps healthy conversations visible during a partial directory retry", async () => {
  const original = useAgentStore.getState();
  const agents = ["default", "peer"].map((id) => ({
    id,
    name: id,
    enabled: true,
  })) as AgentSummary[];
  useAgentStore.setState({ agents, selectedAgent: "default" });
  const chat = {
    id: "existing",
    name: "Existing",
    session_id: "s",
  } as ChatSpec;
  let finish!: (rows: ChatSpec[]) => void;
  const pending = new Promise<ChatSpec[]>((resolve) => {
    finish = resolve;
  });
  let retry = false;
  const read = vi
    .spyOn(directory, "listExpertChats")
    .mockImplementation(async (id) => {
      if (retry) return pending;
      if (id === "peer") throw new Error("temporarily unavailable");
      return [chat];
    });
  const view = renderHook(() => useExpertChatWorkspace(true).navigationProps, {
    wrapper: MemoryRouter,
  });
  try {
    await waitFor(() => expect(view.result.current.loadError).toBeTruthy());
    expect(view.result.current.sessions).toHaveLength(1);
    retry = true;
    act(() => view.result.current.onRetry());
    expect(view.result.current.sessions).toHaveLength(1);
    expect(view.result.current.loading).toBe(false);
    finish([]);
    await waitFor(() => expect(view.result.current.sessions).toHaveLength(0));
  } finally {
    view.unmount();
    read.mockRestore();
    useAgentStore.setState(original);
  }
});
