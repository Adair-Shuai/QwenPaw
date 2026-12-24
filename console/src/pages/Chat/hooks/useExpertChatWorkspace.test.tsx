import { act, renderHook, waitFor } from "@testing-library/react";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import zh from "../../../locales/zh.json";
import { chatApi } from "../../../api/modules/chat";
import { ApiError } from "../../../api/request";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import type { AgentSummary, ChatSpec } from "../../../api/types";
import { useAgentStore } from "../../../stores/agentStore";
import * as directory from "../../../features/expert-chat/directoryPrefetch";
import { useExpertChatWorkspace } from "./useExpertChatWorkspace";

it("recovers failed directory reads when an expert finishes starting without reloading healthy owners", async () => {
  const original = useAgentStore.getState();
  const agents = [
    {
      id: "default",
      name: "Default",
      enabled: true,
      startup_status: "running",
    },
    {
      id: "warming",
      name: "Warming",
      enabled: true,
      startup_status: "starting",
    },
  ] as AgentSummary[];
  useAgentStore.setState({ agents, selectedAgent: "default" });
  let ready = false;
  const read = vi
    .spyOn(directory, "listExpertChats")
    .mockImplementation(async (owner) => {
      if (owner === "warming" && !ready) throw new ApiError(503, "booting");
      return [
        { id: "chat-" + owner, name: owner, session_id: owner } as ChatSpec,
      ];
    });
  const view = renderHook(() => useExpertChatWorkspace(true).navigationProps, {
    wrapper: MemoryRouter,
  });
  try {
    await waitFor(() => expect(view.result.current.loadError).toBeTruthy());
    expect(view.result.current.sessions).toHaveLength(1);
    ready = true;
    act(() =>
      useAgentStore.setState({
        agents: [agents[0], { ...agents[1], startup_status: "running" }],
      }),
    );
    await waitFor(() => expect(view.result.current.sessions).toHaveLength(2));
    expect(view.result.current.loadError).toBeUndefined();
    expect(read.mock.calls.map(([owner]) => owner)).toEqual([
      "default",
      "warming",
      "warming",
    ]);
  } finally {
    view.unmount();
    read.mockRestore();
    useAgentStore.setState(original);
  }
});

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
    act(() => {
      void view.result.current.onRetry();
      void view.result.current.onRetry();
    });
    expect(view.result.current.retrying).toBe(true);
    expect(view.result.current.sessions).toHaveLength(1);
    expect(view.result.current.loading).toBe(false);
    finish([]);
    await waitFor(() => expect(view.result.current.retrying).toBe(false));
    expect(view.result.current.loadError).toBeUndefined();
    expect(view.result.current.sessions).toHaveLength(1);
    expect(read.mock.calls.map(([owner]) => owner)).toEqual([
      "default",
      "peer",
      "peer",
    ]);
    act(() => {
      window.dispatchEvent(new Event("focus"));
    });
    await waitFor(() => expect(view.result.current.sessions).toHaveLength(0));
  } finally {
    view.unmount();
    read.mockRestore();
    useAgentStore.setState(original);
  }
});

async function chineseTranslations() {
  const i18n = createInstance();
  await i18n.init({
    lng: "zh",
    resources: { zh: { translation: zh } },
    interpolation: { escapeValue: false },
  });
  return i18n;
}

it("shows localized failures by expert name and rechecks only unresolved owners", async () => {
  const i18n = await chineseTranslations();
  const original = useAgentStore.getState();
  const agents = [
    { id: "owner-500", name: "储层专家", enabled: true },
    { id: "owner-400", name: "地质专家", enabled: true },
  ] as AgentSummary[];
  useAgentStore.setState({ agents, selectedAgent: agents[0].id });
  const read = vi
    .spyOn(directory, "listExpertChats")
    .mockRejectedValueOnce(new ApiError(503, "internal_foo"))
    .mockRejectedValueOnce(new ApiError(403, "internal_bar"))
    .mockResolvedValueOnce([
      { id: "row", name: "已恢复", session_id: "s" } as ChatSpec,
    ])
    .mockRejectedValueOnce(new Error("Not authenticated"))
    .mockResolvedValueOnce([]);
  const view = renderHook(() => useExpertChatWorkspace(true).navigationProps, {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>{children}</MemoryRouter>
      </I18nextProvider>
    ),
  });
  try {
    await waitFor(() =>
      expect(view.result.current.loadError).toContain(
        "当前账号无权查看「地质专家」",
      ),
    );
    expect(view.result.current.loadError).toContain("暂时无法加载「储层专家」");
    expect(view.result.current.loadError).not.toMatch(/owner-|internal_/);
    await act(async () => {
      await view.result.current.onRetry();
    });
    expect(view.result.current.loadError).toContain(
      "请重新登录后再加载「地质专家」",
    );
    expect(view.result.current.loadError).not.toContain("储层专家");
    expect(view.result.current.sessions).toHaveLength(1);
    await act(async () => {
      await view.result.current.onRetry();
    });
    expect(view.result.current.loadError).toBeUndefined();
    expect(read.mock.calls.map(([id]) => id)).toEqual([
      "owner-500",
      "owner-400",
      "owner-500",
      "owner-400",
      "owner-400",
    ]);
  } finally {
    view.unmount();
    read.mockRestore();
    useAgentStore.setState(original);
  }
});

it("keeps failed group creation local without exposing server details or replaying a write", async () => {
  const i18n = await chineseTranslations();
  const original = useAgentStore.getState();
  const agents = [
    { id: "owner-1", name: "开发专家", enabled: true },
    { id: "peer", name: "协作专家", enabled: true },
  ] as AgentSummary[];
  useAgentStore.setState({ agents, selectedAgent: "owner-1" });
  const read = vi.spyOn(directory, "listExpertChats").mockResolvedValue([]);
  const create = vi
    .spyOn(chatApi, "createChat")
    .mockRejectedValueOnce(new ApiError(403, "write_denied: owner-1"))
    .mockRejectedValueOnce(new Error("internal_timeout"));
  const view = renderHook(() => useExpertChatWorkspace(true).navigationProps, {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>{children}</MemoryRouter>
      </I18nextProvider>
    ),
  });
  try {
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    const submit = () =>
      view.result.current.onCreateGroup("讨论组", ["peer"], "owner-1");
    await expect(submit()).rejects.toThrow(
      "当前账号无权与「开发专家」建立会话。",
    );
    expect(create).toHaveBeenCalledTimes(1);
    await expect(submit()).rejects.toThrow(
      "无法确认是否已与「开发专家」建立会话",
    );
    expect(create).toHaveBeenCalledTimes(2);
  } finally {
    view.unmount();
    create.mockRestore();
    read.mockRestore();
    useAgentStore.setState(original);
  }
});

it("shares a draft allocation across roster changes and reports its failure in the current locale", async () => {
  const i18n = await chineseTranslations();
  const original = useAgentStore.getState();
  const owner = { id: "peer", name: "专家甲", enabled: true } as AgentSummary;
  useAgentStore.setState({ agents: [owner], selectedAgent: owner.id });
  const read = vi.spyOn(directory, "listExpertChats").mockResolvedValue([]);
  let fail!: (reason: unknown) => void;
  const create = vi.spyOn(chatApi, "createChat").mockImplementation(
    () =>
      new Promise<ChatSpec>((_, reject) => {
        fail = reject;
      }),
  );
  const expertTopic = {
    owner: owner.id,
    title: "分析",
    storageKey: "test-draft-allocation",
  };
  const view = renderHook(() => useExpertChatWorkspace(true), {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <MemoryRouter
          initialEntries={[{ pathname: "/chat", state: { expertTopic } }]}
        >
          {children}
        </MemoryRouter>
      </I18nextProvider>
    ),
  });
  try {
    await waitFor(() =>
      expect(view.result.current.navigationProps.loading).toBe(false),
    );
    const pending = view.result.current.allocateTopic!();
    act(() => {
      useAgentStore.setState({ agents: [{ ...owner, name: "新名称" }] });
    });
    expect(view.result.current.allocateTopic!()).toBe(pending);
    fail(new Error("Not authenticated"));
    await expect(pending).rejects.toThrow("请重新登录后再与「新名称」建立会话");
    expect(create).toHaveBeenCalledTimes(1);
  } finally {
    view.unmount();
    create.mockRestore();
    read.mockRestore();
    useAgentStore.setState(original);
  }
});
