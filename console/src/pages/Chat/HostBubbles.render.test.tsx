import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import type { ReactNode } from "react";
import { ConfigProvider } from "antd";
import { ChatAnywhereMessagesContext } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereMessagesContext";
import { StoppedRequestContext } from "./hooks/useMessageEditResend";
import ComposedProvider from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/ChatAnywhere/ComposedProvider";
import AgentScopeRuntimeResponseBuilder from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Builder";
import {
  AgentScopeRuntimeMessageType,
  AgentScopeRuntimeRunStatus,
} from "@agentscope-ai/chat";
import {
  DeferredHistoryContent,
  EagerHistoryContent,
  HostRequestCard,
  HostResponseCard,
} from "./HostBubbles";
import { TurnForkAction } from "./TurnForkAction";
import { WorkspaceQuoteProvider } from "../../features/files-workspace/workspaceQuotes";
import { addAnswerQuote, readAnswerQuotes } from "./answerQuotes";
import { ExpertGroupPresentation } from "../../utils/expertChatModePreference";
import { ExpertRetryContext } from "./expertRetry";
import styles from "./HostBubbles.module.less";
import {
  HistoryFilesInWindow,
  TurnFilesScopeProvider,
} from "../../features/files-workspace/TurnFilesScope";
import { SessionModelControlContext } from "../../features/thinking/sessionModelControl";
import { workspaceApi } from "../../api/modules/workspace";
import { turnFilesApi } from "../../api/modules/turnFiles";
import { toolCallsApi } from "../../api/modules/toolCalls";
import { getApiUrl } from "../../api/config";
import { contentToRequestParts, type CopyableResponse } from "./utils";
import * as lazyAccordion from "./LazyAccordion";
import * as assistantMarkdown from "./AssistantMarkdown";
import { ChatScalar, ChatList } from "../../plugins/registry/slotKeys";
import {
  setAssistantMessageDisplayPreference,
  setShowThinkingPreference,
} from "../../utils/chatDisplayPreference";

const extensions = vi.hoisted(() => ({
  scalar: {} as Record<string, unknown>,
  lists: {} as Record<string, unknown[]>,
}));
vi.mock("../../plugins/registry/useChatExtensions", () => ({
  useChatScalarSnapshot: () => extensions.scalar,
  useChatListSnapshot: () =>
    new Proxy(extensions.lists, {
      get: (target, key: string) => target[key] ?? [],
    }),
}));
vi.mock("../../components/RenderableCodeBlock", () => ({
  renderableCodeComponents: {},
}));
vi.mock("../../features/files-workspace/ResponseArtifactList", () => ({
  default: () => null,
}));
vi.mock("../../components/Chat/MediaDownload", () => ({
  DownloadableAudios: () => null,
}));
vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));
// Keep the real vendor Request/Card and SDK contexts. Only visual leaves are
// stubbed: the shared test design alias omits vendor ConfigProvider internals.
vi.mock("@agentscope-ai/design", async (importOriginal) => {
  const design = await importOriginal<Record<string, unknown>>();
  const { createContext } = await import("react");
  const ConfigContext = createContext({
    getPrefixCls: (suffix?: string) =>
      suffix ? `test-chat-${suffix}` : "test-chat",
  });
  return {
    ...design,
    ConfigProvider: Object.assign(
      ({ children }: { children?: ReactNode }) => <>{children}</>,
      { ConfigContext },
    ),
  };
});
vi.mock("@agentscope-ai/icons", async (importOriginal) => {
  const icons = await importOriginal<Record<string, unknown>>();
  const placeholder = () => <span />;
  return new Proxy(icons, {
    has: (target, key) =>
      Reflect.has(target, key) || String(key).startsWith("Spark"),
    get: (target, key) =>
      Reflect.get(target, key) ??
      (String(key).startsWith("Spark") ? placeholder : undefined),
  });
});
vi.mock("@agentscope-ai/chat/lib/Bubble", () => ({
  default: Object.assign(
    ({
      cards,
    }: {
      cards?: Array<{
        data:
          | { content?: string }
          | Array<{ name?: string; url?: string; src?: string }>;
      }>;
    }) => (
      <div>
        {cards?.map((card, index) => (
          <span key={index}>
            {Array.isArray(card.data)
              ? card.data.map((file) => (
                  <a key={file.url || file.src} href={file.url || file.src}>
                    {file.name}
                  </a>
                ))
              : card.data.content}
          </span>
        ))}
      </div>
    ),
    {
      Spin: () => <span>loading</span>,
      Interrupted: ({ desc }: { desc?: ReactNode }) => (
        <span>interrupted{desc && <span>{desc}</span>}</span>
      ),
    },
  ),
}));
vi.mock(
  "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Request/Actions",
  () => ({
    default: ({ data }: { data?: { created_at?: number } }) => (
      <span data-testid="request-actions" data-created-at={data?.created_at}>
        request-actions
      </span>
    ),
  }),
);
vi.mock(
  "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Reasoning",
  () => ({
    default: ({ data }: { data: { content: Array<{ text?: string }> } }) => (
      <span>{data.content[0]?.text ?? "reasoning content"}</span>
    ),
  }),
);
vi.mock(
  "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Tool",
  () => ({ default: () => <span>tool content</span> }),
);
vi.mock(
  "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Actions",
  () => ({
    default: ({ messageId }: { messageId: string }) => (
      <span data-testid="response-actions">{messageId}</span>
    ),
  }),
);

function provider(
  children: ReactNode,
  nickOrFork?: string | boolean,
  avatar = "/qwenpaw.png",
) {
  const fork = nickOrFork === true;
  const nick = typeof nickOrFork === "string" ? nickOrFork : undefined;
  return (
    <ComposedProvider
      options={{
        api: {},
        ...(nick ? { welcome: { nick, avatar } } : {}),
        actions: fork
          ? {
              list: [
                {
                  key: "fork",
                  render: ({ data }: { data: CopyableResponse }) => (
                    <TurnForkAction
                      data={data}
                      agentId="default"
                      onFork={() => {}}
                      title="fork-action"
                    />
                  ),
                } as never,
              ],
            }
          : undefined,
        session: {
          currentSessionId: undefined,
          api: {
            getSessionList: async () => [],
            getSession: async (id) => ({ id, name: id, messages: [] }),
            createSession: async (draft) => {
              const session = {
                id: "fixture-session",
                name: draft.name || "",
                messages: [],
              };
              return { sessions: [session], session };
            },
            updateSession: async () => [],
            removeSession: async () => [],
          },
        },
      }}
      cards={{}}
    >
      {children}
    </ComposedProvider>
  );
}

beforeEach(() => {
  extensions.scalar = {};
  extensions.lists = {};
  localStorage.clear();
});

it.each(["live", "history"])(
  "distinguishes interrupted calls and genuine expert text in %s group results",
  async (mode) => {
    const messages = [
      [
        "reply",
        "completed",
        "success",
        "[SESSION: review[1]]\n\n(No response received)",
      ],
      [
        "cancel",
        "completed",
        "interrupted",
        "[SESSION: interrupted]\n\nPartial result",
      ],
      ["stop", mode === "live" ? "cancelled" : "canceled", "", ""],
      ["missing", "completed", "success", "Agent [missing] not exists"],
      ["starting", "in_progress", "", ""],
    ].flatMap(([id, status, state, text]) => {
      const tool = { name: "chat_with_agent", call_id: id };
      return [
        {
          id,
          type: "plugin_call",
          status: "completed",
          role: "assistant",
          content: [
            {
              type: "data",
              data: {
                ...tool,
                arguments: JSON.stringify({
                  to_agent: " '" + id + "' ",
                  text: "Who are you?",
                }),
              },
            },
          ],
        },
        {
          id: id + "-out",
          type: "plugin_call_output",
          status,
          role: "tool",
          content: [
            {
              type: "data",
              data: {
                ...tool,
                state,
                output:
                  mode === "live"
                    ? text
                    : JSON.stringify([{ type: "text", text }]),
              },
            },
          ],
        },
      ];
    });
    render(
      provider(
        <ExpertGroupPresentation.Provider value="default">
          <HostResponseCard
            id="group"
            data={{ id: "response", status: "completed", output: messages }}
            isLast
          />
        </ExpertGroupPresentation.Provider>,
        "Default",
      ),
    );
    expect(
      within(screen.getByRole("region", { name: "reply" })).getByText(
        "(No response received)",
      ),
    ).toBeVisible();
    for (const id of ["cancel", "stop"])
      expect(
        within(screen.getByRole("region", { name: id })).getByText(
          "expertChat.interruptedReply",
        ),
      ).toBeVisible();
    expect(
      within(screen.getByRole("region", { name: "missing" })).getByText(
        "expertChat.failedReply",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("region", { name: "starting" })).toBeNull();
  },
);

it("updates the speaking expert and reveals the coordinator summary in the same group turn", async () => {
  const call = {
    id: "request",
    role: "assistant",
    type: "plugin_call",
    status: "completed",
    content: [
      {
        type: "data",
        data: {
          name: "chat_with_agent",
          call_id: "review",
          arguments: JSON.stringify({
            to_agent: "peer",
            text: "Review the report",
          }),
        },
      },
    ],
  };
  const receipt = {
    id: "receipt",
    role: "tool",
    type: "plugin_call_output",
    status: "completed",
    content: [
      {
        type: "data",
        data: {
          name: "chat_with_agent",
          call_id: "review",
          output: "[SESSION: child]\n\nReview complete.",
        },
      },
    ],
  };
  const summaryText = "Coordinator conclusion. ".repeat(32).trim();
  const summary = {
    id: "summary",
    role: "assistant",
    type: "message",
    status: "completed",
    content: [{ type: "text", text: summaryText }],
  };
  const lookup = vi.spyOn(toolCallsApi, "getInfo").mockResolvedValue({
    tool_call_id: "review",
    tool_name: "chat_with_agent",
    session_id: "group",
    agent_id: "owner",
    status: "running",
    elapsed: 1,
    offload_remaining: null,
    kill_remaining: null,
    extra: {
      expert_speech: { agent_id: "peer", text: "Checking the figures." },
    },
  });
  const card = (status: string, output: unknown[]) =>
    provider(
      <TurnFilesScopeProvider
        value={{ kind: "session", agentId: "owner", sessionId: "group" }}
      >
        <ExpertGroupPresentation.Provider value="owner">
          <HostResponseCard
            id="group-turn"
            data={{ id: "turn", status, output }}
            isLast
          />
        </ExpertGroupPresentation.Provider>
      </TurnFilesScopeProvider>,
      "Owner",
    );
  try {
    const view = render(card("in_progress", [call]));
    const peer = within(screen.getByRole("region", { name: "peer" }));
    expect(await peer.findByText("Checking the figures.")).toBeVisible();
    expect(lookup).toHaveBeenCalledWith("group", "review");
    view.rerender(card("in_progress", [call, receipt]));
    expect(peer.getByText("Review complete.")).toBeVisible();
    view.rerender(card("completed", [call, receipt, summary]));
    expect(screen.getByText(summaryText)).toBeVisible();
    expect(screen.queryByText("Checking the figures.")).toBeNull();
  } finally {
    lookup.mockRestore();
  }
});

it("attributes only correlated expert replies and groups empty attempts with one targeted retry", async () => {
  const tool = (
    type: string,
    callId: string,
    data: Record<string, unknown>,
  ) => ({
    id: type + callId,
    role: type === "plugin_call" ? "assistant" : "tool",
    type,
    status: "completed",
    content: [
      {
        type: "data",
        data: { call_id: callId, name: "chat_with_agent", ...data },
      },
    ],
  });
  const call = (id: string, target: string) =>
    tool("plugin_call", id, {
      arguments: JSON.stringify({
        to_agent: target,
        text: "introduce yourself",
      }),
    });
  const output = (id: string, text: string) =>
    tool("plugin_call_output", id, { output: text, state: "success" });
  const empty = "[SESSION: qa]\n\n(No text content in response)";
  const retry = vi.fn().mockResolvedValue(undefined);
  const answer = {
    id: "summary",
    type: "message",
    role: "assistant",
    status: "completed",
    content: [
      {
        type: "text",
        text: "The coordinator's explanation is separate.",
        status: "completed",
      },
    ],
  };
  const messages = [
    call("1", "reviewer"),
    output("1", empty),
    call("2", "reviewer"),
    output("2", empty),
    call("3", "engineer"),
    output(
      "3",
      JSON.stringify([
        { type: "text", text: "[SESSION: engineer]\n\nI study reservoirs." },
      ]),
    ),
    output("unmatched", "[SESSION: other]\n\nUnbound output"),
    answer,
  ];
  render(
    provider(
      <ExpertRetryContext.Provider value={retry}>
        <ExpertGroupPresentation.Provider value="default">
          <HostResponseCard
            id="turn-card"
            data={{ id: "turn", status: "completed", output: messages }}
            isLast
          />
        </ExpertGroupPresentation.Provider>
      </ExpertRetryContext.Provider>,
      "Default",
    ),
  );
  const qa = within(await screen.findByRole("region", { name: "reviewer" }));
  expect(qa.getByText("expertChat.emptyReply")).toBeVisible();
  expect(screen.getAllByRole("region", { name: "reviewer" })).toHaveLength(1);
  const engineer = within(screen.getByRole("region", { name: "engineer" }));
  expect(engineer.getByText("I study reservoirs.")).toBeVisible();
  expect(engineer.queryByText(/coordinator|SESSION|Unbound output/)).toBeNull();
  expect(screen.getByText("expertChat.coordinatorSummary")).toBeVisible();
  fireEvent.click(qa.getByRole("button", { name: "expertChat.retryExpert" }));
  await waitFor(() =>
    expect(retry).toHaveBeenCalledWith(
      "reviewer",
      "introduce yourself",
      "turn-card",
    ),
  );
  expect(
    qa.getByRole("button", { name: "expertChat.retrySent" }),
  ).toBeDisabled();
});

it.each(["live", "history"])(
  "shows numbered web citations and unique sources in a %s assistant response",
  async (mode) => {
    const text =
      "[1] Manual\n    URL: https://docs.example.org/manual\n    excerpt\n\n[2] Bad\n    URL: javascript:alert(1)";
    const output =
      mode === "live" ? text : JSON.stringify([{ type: "text", text }]);
    const result = (id: string, name: string, value: string) => ({
      id,
      role: "tool",
      type: "plugin_call_output",
      status: "completed",
      content: [
        {
          type: "data",
          data: { call_id: id, name, output: value, state: "success" },
        },
      ],
    });
    const answer = {
      id: "answer",
      role: "assistant",
      type: "message",
      status: "completed",
      content: [
        {
          type: "text",
          text: "See [the manual](https://docs.example.org/manual).",
          status: "completed",
        },
      ],
    };
    const view = (output: unknown[]) =>
      provider(
        <HostResponseCard
          id="test"
          data={{ id: "test", status: "completed", output }}
          isLast
        />,
      );
    const { rerender } = render(
      view([
        result("first", "web_search", output),
        result("second", "web_search", output),
        result(
          "other",
          "read_file",
          "[1] File\n    URL: https://other.example",
        ),
        answer,
      ]),
    );
    const citation = await screen.findByRole("link", {
      name: /the manual\s*\[1\]/,
    });
    expect(citation).toHaveAttribute("href", "https://docs.example.org/manual");
    expect(screen.getByRole("link", { name: "Manual" })).toHaveAttribute(
      "href",
      citation.getAttribute("href"),
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    try {
      fireEvent.click(citation);
      expect(open).toHaveBeenCalledWith(
        "https://docs.example.org/manual",
        "_blank",
        "noopener,noreferrer",
      );
    } finally {
      open.mockRestore();
    }
    rerender(view([answer]));
    expect(
      screen.queryByText("chat.webSearchSources", { exact: false }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "the manual" }),
    ).toBeInTheDocument();
  },
);

it("reuses paired tools and citations while assistant text streams", () => {
  const mergeTools = vi.spyOn(
    AgentScopeRuntimeResponseBuilder,
    "mergeToolMessages",
  );
  onTestFinished(() => {
    mergeTools.mockRestore();
  });
  const call = {
    id: "call",
    type: "plugin_call",
    role: "assistant",
    status: "completed",
    content: [
      { type: "data", data: { call_id: "search", name: "web_search" } },
    ],
  };
  const result = (title: string) => ({
    id: "result",
    type: "plugin_call_output",
    role: "tool",
    status: "completed",
    content: [
      {
        type: "data",
        data: {
          call_id: "search",
          output: `[1] ${title}\n    URL: https://example.org/manual`,
        },
      },
    ],
  });
  const first = result("First source");
  const view = (text: string, search = first) =>
    provider(
      <HostResponseCard
        id="streaming-sources"
        data={{
          id: "streaming-sources",
          status: "in_progress",
          output: [
            call,
            search,
            {
              id: "answer",
              type: "message",
              role: "assistant",
              status: "in_progress",
              content: [
                {
                  type: "text",
                  text: `[Manual](https://example.org/manual) ${text}`,
                },
              ],
            },
          ],
        }}
        isLast
      />,
    );
  const { rerender } = render(view("starts"));
  expect(screen.getByRole("link", { name: "Manual[1]" })).toBeVisible();
  expect(screen.getByRole("link", { name: "First source" })).toBeVisible();
  const initialMerges = mergeTools.mock.calls.length;
  expect(initialMerges).toBeGreaterThan(0);

  rerender(view("starts and grows"));
  expect(screen.getByText(/starts and grows/)).toBeVisible();
  expect(mergeTools).toHaveBeenCalledTimes(initialMerges);
  expect(screen.getByRole("link", { name: "Manual[1]" })).toBeVisible();

  rerender(view("starts and grows", result("Updated source")));
  expect(mergeTools.mock.calls.length).toBeGreaterThan(initialMerges);
  expect(screen.getByRole("link", { name: "Updated source" })).toBeVisible();
  expect(screen.queryByRole("link", { name: "First source" })).toBeNull();
});

it("bounds the mounted response card before measuring long markdown content", () => {
  const longToken = "NSHighResolutionCapable".repeat(30);
  const text = [
    "- 普通列表文字应在消息边界内完整换行。",
    `行内代码 \`${longToken}\``,
    `| 尺寸 | ${longToken} |\n| --- | --- |\n| 512@2x | 1024×1024 |`,
    `\`\`\`bash\necho ${longToken}\n\`\`\``,
  ].join("\n\n");
  const response = (status: AgentScopeRuntimeRunStatus) =>
    provider(
      <HostResponseCard
        id="bounded-response"
        data={{
          id: "bounded-response",
          status,
          output: [
            {
              id: "bounded-message",
              type: AgentScopeRuntimeMessageType.MESSAGE,
              role: "assistant",
              status,
              content: [{ type: "text", text, status }],
            },
          ],
        }}
        isLast
      />,
    );
  const view = render(response(AgentScopeRuntimeRunStatus.InProgress));
  const card = view.container.querySelector(
    '[data-global-search-message="bounded-response"]',
  );
  expect(card).toHaveClass(styles.responseCard);
  const layout = getComputedStyle(card!);
  expect(layout.width).toBe("100%");
  expect(layout.minWidth).toBe("0px");
  expect(layout.maxWidth).toBe("100%");
  expect(layout.overflowWrap).toBe("anywhere");
  expect(layout.overflow).not.toMatch(/hidden|clip/);
  expect(card?.querySelector("li")).toHaveTextContent(
    "普通列表文字应在消息边界内完整换行。",
  );
  expect(card?.querySelector("table")).toHaveTextContent(longToken);
  expect(card?.querySelectorAll("code").length).toBeGreaterThanOrEqual(2);
  view.rerender(response(AgentScopeRuntimeRunStatus.Completed));
  expect(
    view.container.querySelector(
      '[data-global-search-message="bounded-response"]',
    ),
  ).toBe(card);
  expect(card).toHaveTextContent(longToken);
});

it("keeps numeric ranges literal in the mounted assistant response", async () => {
  const text = "压力 10~20 MPa，温度 30~40 ℃。~~旧值~~";
  const view = render(
    provider(
      <HostResponseCard
        id="tilde-response"
        data={{
          id: "tilde-response",
          status: AgentScopeRuntimeRunStatus.Completed,
          output: [
            {
              id: "tilde-message",
              type: AgentScopeRuntimeMessageType.MESSAGE,
              role: "assistant",
              status: AgentScopeRuntimeRunStatus.Completed,
              content: [
                {
                  type: "text",
                  text,
                  status: AgentScopeRuntimeRunStatus.Completed,
                },
              ],
            },
          ],
        }}
        isLast
      />,
    ),
  );
  const answer = view.container.querySelector(
    '[data-answer-quote-source="tilde-message:0"]',
  );
  expect(answer).toHaveTextContent("压力 10~20 MPa，温度 30~40 ℃。");
  expect(answer?.querySelectorAll("del")).toHaveLength(1);
  expect(answer?.querySelector("del")).toHaveTextContent("旧值");
});

it("turns a historical inline PROFILE.md mention in the real assistant response into a scoped configuration link", async () => {
  const scope = {
    kind: "session" as const,
    agentId: "agent",
    sessionId: "session",
    chatId: "chat",
  };
  const open = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", open);
  try {
    const view = render(
      provider(
        <TurnFilesScopeProvider value={scope}>
          <HostResponseCard
            id="profile-host"
            data={{
              id: "profile-response",
              status: AgentScopeRuntimeRunStatus.Completed,
              output: [
                {
                  id: "profile-message",
                  type: AgentScopeRuntimeMessageType.MESSAGE,
                  role: "assistant",
                  status: AgentScopeRuntimeRunStatus.Completed,
                  content: [
                    {
                      type: "text",
                      text: "当前的实情是：`PROFILE.md` 仍为空。定完我就写进 PROFILE.md，身份是 `default`。",
                      status: AgentScopeRuntimeRunStatus.Completed,
                    },
                  ],
                },
              ],
            }}
            isLast
          />
        </TurnFilesScopeProvider>,
      ),
    );
    const links = await screen.findAllByRole("link", { name: "PROFILE.md" });
    expect(links).toHaveLength(2);
    fireEvent.click(links[0]);
    expect(open.mock.calls[0][0].detail).toMatchObject({
      agentId: "agent",
      sessionId: "session",
      chatId: "chat",
      target: { source: "profile", path: "PROFILE.md" },
    });
    expect(links[0].closest("[data-answer-quote-source]")).toHaveAttribute(
      "data-answer-quote-source",
      "profile-message:0",
    );
    expect(view.container.querySelector("code")).toHaveTextContent("default");
  } finally {
    window.removeEventListener("qwenpaw:open-file-preview", open);
  }
});

it("opens a file citation from the actual assistant response with its original session and line range", async () => {
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockResolvedValue([
      {
        requested: "src/app.ts",
        path: "src/app.ts",
        root: "project",
        directory: false,
      },
    ]);
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({ turns: [] });
  const scope = {
    kind: "session" as const,
    agentId: "agent",
    sessionId: "session",
    chatId: "chat",
  };
  const open = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", open);
  try {
    render(
      provider(
        <TurnFilesScopeProvider value={scope}>
          <HostResponseCard
            id="host-reference"
            data={{
              id: "response-reference",
              status: AgentScopeRuntimeRunStatus.Completed,
              output: [
                {
                  id: "reference-message",
                  type: AgentScopeRuntimeMessageType.MESSAGE,
                  role: "assistant",
                  status: AgentScopeRuntimeRunStatus.Completed,
                  content: [
                    {
                      type: "text",
                      text: "See [implementation](src/app.ts#L12-L18)",
                      status: AgentScopeRuntimeRunStatus.Completed,
                    },
                  ],
                },
              ],
            }}
            isLast
          />
        </TurnFilesScopeProvider>,
      ),
    );
    fireEvent.click(
      await screen.findByRole("link", { name: "implementation L12–18" }),
    );
    expect(open.mock.calls[0][0].detail).toMatchObject({
      agentId: "agent",
      sessionId: "session",
      chatId: "chat",
      target: {
        source: "workspace",
        path: "src/app.ts",
        line: 12,
        endLine: 18,
      },
    });
    expect(verify).toHaveBeenCalledWith(
      ["src/app.ts"],
      expect.objectContaining(scope),
    );
  } finally {
    list.mockRestore();
    verify.mockRestore();
    window.removeEventListener("qwenpaw:open-file-preview", open);
  }
});

function mockArchivedFiles() {
  const scope = {
    kind: "session" as const,
    agentId: "agent",
    sessionId: "session",
    chatId: "chat",
  };
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({
    turns: [
      {
        id: "turn",
        response_id: "response_archive",
        client_message_id: "client",
        session_id: "session",
        agent_id: "agent",
        started_at: "2026-10-30T00:00:00Z",
        finished_at: "2026-10-30T00:00:01Z",
        status: "completed",
        incomplete: false,
        warnings: [],
        overlap: false,
        files: [
          {
            id: "report",
            root: "workspace",
            path: "output/report.txt",
            name: "report.txt",
            status: "created",
            size: 6,
            binary: false,
            additions: 1,
            deletions: 0,
            before_available: false,
            after_available: true,
            delivered: true,
          },
          {
            id: "image",
            root: "workspace",
            path: "output/preview.png",
            name: "preview.png",
            status: "created",
            size: 100,
            binary: true,
            before_available: false,
            after_available: true,
            delivered: true,
          },
        ],
      },
    ],
  });
  list.mockClear();
  return { scope, list };
}

function fileAnswer(
  text: string,
  status = AgentScopeRuntimeRunStatus.Completed,
  chatId = "chat",
  legacy = false,
) {
  return provider(
    <TurnFilesScopeProvider
      value={{
        kind: "session",
        agentId: "agent",
        sessionId: "session",
        chatId,
      }}
    >
      <HostResponseCard
        id="answer"
        data={{
          id: legacy ? "response_1730000000000-abc" : "response_archive",
          ...(legacy ? { client_message_id: "client" } : {}),
          status,
          output: [
            {
              id: "answer-text",
              role: "assistant",
              type: AgentScopeRuntimeMessageType.MESSAGE,
              status,
              content: [{ type: "text", text, status }],
            },
          ],
        }}
        isLast
      />
    </TurnFilesScopeProvider>,
  );
}

it("tracks completed reply checklists and quotes only outstanding work to the original draft", async () => {
  const draft = "checklist-A";
  const text = "- [x] Review **baseline**\n- [ ] Refit wells\n- [ ] Compare results";
  const card = (status: AgentScopeRuntimeRunStatus, chatId = "chat") => (
    <WorkspaceQuoteProvider
      scope={{ kind: "session", agentId: "agent", sessionId: "session", chatId }}
      draftKey={chatId === "chat" ? draft : "checklist-B"}
      enabled
    >
      {fileAnswer(text, status)}
    </WorkspaceQuoteProvider>
  );
  addAnswerQuote(draft, { messageId: "old", text: "Existing quote" });
  const view = render(card(AgentScopeRuntimeRunStatus.InProgress));
  expect(screen.queryByRole("progressbar")).toBeNull();
  view.rerender(card(AgentScopeRuntimeRunStatus.Completed));
  const box = await screen.findByRole("checkbox", { name: "Refit wells" });
  await waitFor(() => expect(box).toBeEnabled());
  expect(screen.getByText("baseline").tagName).toBe("STRONG");
  expect(screen.getByRole("progressbar")).toHaveAttribute("value", "1");
  fireEvent.click(box);
  expect(screen.getByRole("progressbar")).toHaveAttribute("value", "2");
  fireEvent.click(screen.getByRole("button", { name: "chat.replyList.pending" }));
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "chat.replyList.quote (1)" }));
  expect(readAnswerQuotes(draft)).toMatchObject([
    {messageId: "old", text: "Existing quote"},
    {messageId: "answer-text:0", text: "- [ ] Compare results"},
  ]);
  view.rerender(card(AgentScopeRuntimeRunStatus.Completed, "another-chat"));
  expect(screen.queryByRole("button", {name: /replyList.quote/})).toBeNull();
  expect(readAnswerQuotes("checklist-B")).toEqual([]);
});

it("explores completed assistant tables and quotes only the chosen visible rows into the original draft", async () => {
  const text = [
    "| Well | Rate | Note |",
    "| --- | ---: | --- |",
    "| A | **2** | keep |",
    "| B | -12 | omit |",
    "| C | 10 | keep |",
  ].join("\n");
  const draftKey = "table-answer";
  const scope = {
    kind: "session" as const,
    agentId: "agent",
    sessionId: "session",
    chatId: "chat",
  };
  const renderCard = (
    status: AgentScopeRuntimeRunStatus,
    sessionId = "session",
  ) => (
    <WorkspaceQuoteProvider
      scope={{ ...scope, sessionId }}
      draftKey={sessionId === "session" ? draftKey : "other-draft"}
      enabled
    >
      {fileAnswer(text, status)}
    </WorkspaceQuoteProvider>
  );
  addAnswerQuote(draftKey, {
    messageId: "previous",
    text: "Keep this earlier selection",
  });
  const view = render(renderCard(AgentScopeRuntimeRunStatus.InProgress), {
    wrapper: ({ children }) => (
      <ConfigProvider theme={{ token: { motion: false } }}>
        {children}
      </ConfigProvider>
    ),
  });
  const trigger = "chat.tableExplorer.open";
  expect(screen.queryByRole("button", { name: trigger })).toBeNull();
  view.rerender(renderCard(AgentScopeRuntimeRunStatus.Completed));
  const table = screen.getByRole("table");
  // The first click imports the explorer, then Ant Design mounts its portal.
  const openExplorer = async () => {
    fireEvent.click(await screen.findByRole("button", { name: trigger }));
    const modal = await screen.findByRole(
      "dialog",
      { name: trigger },
      { timeout: 5000 },
    );
    await waitFor(() => expect(modal).toBeVisible());
    return within(modal);
  };
  const dialog = await openExplorer();
  fireEvent.click(dialog.getByRole("button", { name: "Rate" }));
  expect(
    dialog
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.textContent),
  ).toEqual(["B-12omit", "A2keep", "C10keep"]);
  fireEvent.click(dialog.getByRole("checkbox", { name: "B" }));
  fireEvent.click(dialog.getByRole("checkbox", { name: "C" }));
  fireEvent.change(dialog.getByRole("searchbox"), {
    target: { value: "KEEP" },
  });
  expect(dialog.queryByText("omit")).toBeNull();
  fireEvent.click(
    dialog.getByRole("button", { name: "chat.tableExplorer.quote (1)" }),
  );
  expect(readAnswerQuotes(draftKey)).toMatchObject([
    { messageId: "previous", text: "Keep this earlier selection" },
    { messageId: "answer-text:0", text: "Well\tRate\tNote\nC\t10\tkeep" },
  ]);
  expect(screen.getByRole("table")).toBe(table);
  expect(table).toHaveTextContent("omit");
  const reopened = await openExplorer();
  expect(
    reopened.getByRole("button", { name: /tableExplorer.quote/ }),
  ).toBeDisabled();
  view.rerender(renderCard(AgentScopeRuntimeRunStatus.Completed, "other"));
  expect(
    screen.queryByRole("button", { name: /tableExplorer.quote/ }),
  ).toBeNull();
  expect(readAnswerQuotes("other-draft")).toEqual([]);
});

it("verifies Chinese reply links in a single scoped batch only after streaming and downloads the real ZIP", async () => {
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({ turns: [] });
  const paths = [
    "大港-驴驹河-河库9.vol",
    "河库9_THP-BHP对照.csv",
    "河库9_THP-BHP.png",
    "out/插件 1.1.zip",
  ];
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockResolvedValue(
      paths.map((path) => ({
        requested: path,
        path,
        root: "project",
        directory: false,
      })),
    );
  const downloads = await import("../../utils/downloadFileFromUrl");
  const save = vi.spyOn(downloads, "downloadFileFromUrl").mockResolvedValue();
  const open = vi.spyOn(window, "open").mockReturnValue(null);
  try {
    const text = [
      paths.slice(0, 3).join(" / "),
      paths[0],
      "[下载插件](<out/插件 1.1.zip>)",
      "[不存在](out/missing.zip) 与 [越界](../bad.zip)",
      "[打开该飞书会话](https://applink.feishu.cn/client/chat/open?openChatId=oc_demo)",
    ].join("\n\n");
    const view = render(
      fileAnswer(text, AgentScopeRuntimeRunStatus.InProgress),
    );
    expect(view.container.querySelector("[data-file-reference]")).toBeNull();
    expect(verify).not.toHaveBeenCalled();
    view.rerender(fileAnswer(text));
    await screen.findByRole("link", { name: "下载插件" });
    // The history layout can immediately remount the exact same answer.
    view.unmount();
    render(fileAnswer(text));
    const zip = await screen.findByRole("link", { name: "下载插件" });
    expect(verify).toHaveBeenCalledTimes(1);
    expect(verify).toHaveBeenCalledWith(
      [...paths, "out/missing.zip"],
      expect.objectContaining({ agentId: "agent", chatId: "chat" }),
    );
    for (const name of paths.slice(0, 3)) {
      const links = screen.getAllByRole("link", { name });
      expect(links[0]).toHaveAttribute("data-file-reference", name);
    }
    for (const name of ["不存在", "越界"]) {
      expect(screen.getByText(name, { exact: false })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name })).toBeNull();
    }
    fireEvent.click(zip);
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        expect.stringContaining("/workspace/file-download?"),
        "插件 1.1.zip",
        expect.objectContaining({
          headers: expect.objectContaining({
            "X-Agent-Id": "agent",
            "X-Chat-Id": "chat",
          }),
        }),
      ),
    );
    const external = screen.getByRole("link", { name: "打开该飞书会话" });
    expect(external.querySelector(".lucide-globe")).toBeInTheDocument();
    fireEvent.click(external);
    expect(open).toHaveBeenCalledWith(
      "https://applink.feishu.cn/client/chat/open?openChatId=oc_demo",
      "_blank",
      "noopener,noreferrer",
    );
  } finally {
    open.mockRestore();
    save.mockRestore();
    verify.mockRestore();
    list.mockRestore();
  }
});

it("ignores late file verification after a chat switch and fails closed on lookup errors", async () => {
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({ turns: [] });
  let complete!: () => void;
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = () =>
            resolve([
              {
                requested: "same.csv",
                path: "same.csv",
                directory: false,
                root: "project",
              },
            ]);
        }),
    )
    .mockRejectedValue(new Error("lookup unavailable"));
  try {
    const view = render(fileAnswer("same.csv"));
    await waitFor(() => expect(verify).toHaveBeenCalledTimes(1));
    view.rerender(
      fileAnswer(
        "same.csv",
        AgentScopeRuntimeRunStatus.Completed,
        "other-chat",
      ),
    );
    await waitFor(() =>
      expect(verify).toHaveBeenCalledWith(
        ["same.csv"],
        expect.objectContaining({ chatId: "other-chat" }),
      ),
    );
    await act(async () => complete());
    expect(screen.getByText("same.csv")).toBeVisible();
    expect(screen.queryByRole("link", { name: "same.csv" })).toBeNull();
  } finally {
    verify.mockRestore();
    list.mockRestore();
  }
});

it("keeps reply links inert during archive failures and restores only the archived version on retry", async () => {
  const { list, scope } = mockArchivedFiles();
  const archive = await turnFilesApi.list(scope);
  list.mockClear().mockRejectedValue(new Error("archive unavailable"));
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockResolvedValue([
      {
        requested: "report.txt",
        path: "report.txt",
        directory: false,
        root: "project",
      },
    ]);
  vi.useFakeTimers();
  try {
    render(fileAnswer("report.txt"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(12000);
    });
    expect(screen.getByText("report.txt")).toBeVisible();
    expect(screen.queryByRole("link", { name: "report.txt" })).toBeNull();
    expect(verify).not.toHaveBeenCalled();
    list.mockResolvedValue(archive);
    fireEvent.click(screen.getByRole("button", { name: "turnFiles.retry" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(list).toHaveBeenLastCalledWith(scope, {
      responseId: "response_archive",
      refresh: true,
    });
    expect(screen.getByRole("link", { name: "report.txt" })).toHaveAttribute(
      "data-file-reference",
      "output/report.txt",
    );
    expect(verify).not.toHaveBeenCalled();
  } finally {
    vi.useRealTimers();
    list.mockRestore();
    verify.mockRestore();
  }
});

it("never looks up a live file for ambiguous or truncated historical attempts", async () => {
  const { list, scope } = mockArchivedFiles();
  const [turn] = (await turnFilesApi.list(scope)).turns;
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockResolvedValue([]);
  try {
    for (const result of [
      { turns: [turn], has_more: true },
      { turns: [turn, { ...turn, id: "another", response_id: "another" }] },
    ]) {
      list.mockClear().mockResolvedValue(result);
      const view = render(fileAnswer("report.txt", undefined, "chat", true));
      await act(async () => {
        await list.mock.results[0].value;
      });
      expect(list).toHaveBeenCalledWith(
        scope,
        expect.objectContaining({ clientMessageId: "client" }),
      );
      expect(screen.getByText("report.txt")).toBeVisible();
      expect(screen.queryByRole("link", { name: "report.txt" })).toBeNull();
      expect(verify).not.toHaveBeenCalled();
      view.unmount();
    }
  } finally {
    list.mockRestore();
    verify.mockRestore();
  }
});

it("reads archives only for visible history and keeps live and restored cards active", async () => {
  const { scope, list } = mockArchivedFiles();
  const card = (history: boolean) => (
    <HostResponseCard
      id="host"
      data={{
        id: "response_archive",
        status: AgentScopeRuntimeRunStatus.Completed,
        metadata: { qwenpaw_history: history },
        output: [
          {
            id: "answer-text",
            role: "assistant",
            type: AgentScopeRuntimeMessageType.MESSAGE,
            status: AgentScopeRuntimeRunStatus.Completed,
            content: [{ type: "text", text: "report.txt" }],
          },
        ],
      }}
      isLast
    />
  );
  const renderCards = (windowed: boolean, visible: boolean, history = true) =>
    provider(
      <TurnFilesScopeProvider value={scope}>
        <HistoryFilesInWindow.Provider value={windowed}>
          {card(history)}
          {visible && <EagerHistoryContent>{card(true)}</EagerHistoryContent>}
        </HistoryFilesInWindow.Provider>
      </TurnFilesScopeProvider>,
    );
  const report = { name: "turnFiles.openArchive report.txt" };
  try {
    const view = render(renderCards(true, false));
    expect(list).not.toHaveBeenCalled();
    view.rerender(renderCards(true, true));
    expect(await screen.findAllByRole("button", report)).toHaveLength(1);
    expect(list).toHaveBeenCalledTimes(1);
    expect(
      await screen.findAllByRole("link", { name: "report.txt" }),
    ).toHaveLength(1);
    view.rerender(renderCards(false, false));
    expect(await screen.findAllByRole("button", report)).toHaveLength(1);
    expect(list).toHaveBeenCalledTimes(2);
    view.rerender(renderCards(true, false));
    expect(screen.queryByRole("button", report)).toBeNull();
    view.rerender(renderCards(true, false, false));
    expect(await screen.findAllByRole("button", report)).toHaveLength(1);
    expect(list).toHaveBeenCalledTimes(3);
  } finally {
    list.mockRestore();
  }
});

it("opens only unique available archived reply files and never substitutes a mutable namesake", async () => {
  const { list } = mockArchivedFiles();
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockResolvedValue([]);
  const open = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", open);
  try {
    const manifest = await turnFilesApi.list({
      kind: "session",
      agentId: "agent",
      sessionId: "session",
    });
    const files = manifest.turns[0].files;
    files.push(
      { ...files[1], id: "other", path: "another/preview.png" },
      {
        ...files[0],
        id: "gone",
        path: "gone.txt",
        name: "gone.txt",
        status: "deleted",
        after_available: false,
      },
      {
        ...files[0],
        id: "missing",
        path: "lost.txt",
        name: "lost.txt",
        after_available: false,
      },
    );
    list.mockClear();
    render(
      fileAnswer(
        "report.txt 与 preview.png 和 gone.txt，另见 [不可用](lost.txt) 和 [版本](output/report.txt#L5)。",
      ),
    );
    const link = await screen.findByRole("link", { name: "版本 L5" });
    expect(screen.getByRole("link", { name: "report.txt" })).toHaveAttribute(
      "data-file-reference",
      "output/report.txt",
    );
    for (const name of ["preview.png", "gone.txt", "不可用"])
      expect(screen.queryByRole("link", { name })).toBeNull();
    fireEvent.keyDown(link, { key: "Enter" });
    expect(open.mock.calls[0][0].detail.target).toMatchObject({
      source: "artifact",
      path: "output/report.txt",
      line: 5,
      artifact: {
        meta: {
          turnFileArchive: true,
          turnId: "turn",
          fileId: "report",
          version: "after",
        },
      },
    });
    expect(list).toHaveBeenCalledTimes(1);
    expect(verify).not.toHaveBeenCalled();
  } finally {
    window.removeEventListener("qwenpaw:open-file-preview", open);
    verify.mockRestore();
    list.mockRestore();
  }
});

it("downloads the original absolute project archive after a file is replaced or removed", async () => {
  const { list } = mockArchivedFiles();
  const verify = vi
    .spyOn(workspaceApi, "resolveFileReferences")
    .mockResolvedValue([
      {
        requested: "D:/项目 A/插件.zip",
        path: "插件.zip",
        root: "project",
        directory: false,
      },
    ]);
  const downloads = await import("../../utils/downloadFileFromUrl");
  const save = vi.spyOn(downloads, "downloadFileFromUrl").mockResolvedValue();
  try {
    const {
      turns: [turn],
    } = await turnFilesApi.list({
      kind: "session",
      agentId: "agent",
      sessionId: "session",
    });
    const file = {
      ...turn.files[0],
      path: "插件.zip",
      name: "插件.zip",
      binary: true,
    };
    turn.files = [
      { ...file, id: "windows", root: "project:D:\\项目 A" },
      { ...file, id: "mac", root: "project:/Users/me/项目 A" },
      {
        ...file,
        id: "unavailable",
        root: "project:/Users/me/B",
        after_available: false,
      },
    ];
    render(
      fileAnswer(
        "[下载 Windows](<D:/项目 A/插件.zip>) 和 [下载 Mac](file:///Users/me/项目%20A/插件.zip) 与 [下载失效版本](/Users/me/B/插件.zip) 和 插件.zip。",
      ),
    );
    for (const [name, id] of [
      ["下载 Windows", "windows"],
      ["下载 Mac", "mac"],
    ]) {
      fireEvent.click(await screen.findByRole("link", { name }));
      await waitFor(() =>
        expect(save).toHaveBeenCalledWith(
          expect.stringContaining("/turn-files/turn/files/" + id + "?"),
          "插件.zip",
          expect.objectContaining({
            headers: expect.objectContaining({
              "X-Agent-Id": "agent",
              "X-Chat-Id": "chat",
            }),
          }),
        ),
      );
    }
    expect(screen.queryByRole("link", { name: "下载失效版本" })).toBeNull();
    expect(screen.queryByRole("link", { name: "插件.zip" })).toBeNull();
    expect(verify).not.toHaveBeenCalled();
  } finally {
    save.mockRestore();
    verify.mockRestore();
    list.mockRestore();
  }
});

it("mounts the persisted turn file summary in the real response and opens an immutable scoped version", async () => {
  const { scope, list } = mockArchivedFiles();
  const open = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", open);
  try {
    render(
      provider(
        <TurnFilesScopeProvider value={scope}>
          <HostResponseCard
            id="host"
            data={{
              id: "response_archive",
              status: AgentScopeRuntimeRunStatus.Completed,
              output: [],
            }}
            isLast
          />
        </TurnFilesScopeProvider>,
      ),
    );
    const report = await screen.findByRole("button", {
      name: "turnFiles.openArchive report.txt",
    });
    expect(report.closest("[data-global-search-message]")).toHaveAttribute(
      "data-global-search-message",
      "response_archive",
    );
    expect(screen.getByRole("img", { name: "preview.png" })).toHaveAttribute(
      "src",
      expect.stringContaining("turn/files/image"),
    );
    await act(async () => report.click());
    expect(list).toHaveBeenCalledWith(scope, expect.anything());
    expect(open).toHaveBeenCalledOnce();
    const detail = (open.mock.calls[0][0] as CustomEvent).detail;
    expect(detail).toMatchObject({
      agentId: "agent",
      sessionId: "session",
      chatId: "chat",
      target: { source: "artifact" },
    });
    expect(detail.target.artifact.meta).toMatchObject({
      turnFileArchive: true,
      turnId: "turn",
      fileId: "report",
    });
    expect(detail.target.artifactUrl).toContain(
      "/agents/agent/workspace/turn-files/turn/files/report",
    );
  } finally {
    window.removeEventListener("qwenpaw:open-file-preview", open);
    list.mockRestore();
  }
});

it.each([
  AgentScopeRuntimeRunStatus.InProgress,
  AgentScopeRuntimeRunStatus.Completed,
])(
  "renders the configured agent signature for response status %s",
  (status) => {
    const markdown = vi
      .spyOn(assistantMarkdown, "AssistantMarkdown")
      .mockImplementation(() => <span>A test reply</span>);
    try {
      render(
        provider(
          <HostResponseCard
            id="named-response"
            data={{
              id: "response",
              status,
              output: [
                {
                  id: "message",
                  type: AgentScopeRuntimeMessageType.MESSAGE,
                  role: "assistant",
                  status,
                  content: [{ type: "text", text: "A test reply", status }],
                },
              ],
            }}
            isLast
          />,
          "储气库专家",
        ),
      );
      expect(screen.getByText("储气库专家")).toBeInTheDocument();
      expect(screen.queryByText("QwenPaw")).not.toBeInTheDocument();
      expect(
        screen.getByText("A test reply").closest("[data-answer-quote-source]"),
      ).toHaveAttribute("data-answer-quote-source", "message:0");
    } finally {
      markdown.mockRestore();
    }
  },
);
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

it("enlarges scoped images from the actual assistant response without opening the workbench", async () => {
  const fetchImage = vi.fn().mockResolvedValue({
    ok: true,
    blob: async () => new Blob(["image"], { type: "image/png" }),
  });
  vi.stubGlobal("fetch", fetchImage);
  const create = vi
    .spyOn(URL, "createObjectURL")
    .mockReturnValue("blob:host-image");
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({ turns: [] });
  const open = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", open);
  const scope = {
    kind: "session" as const,
    agentId: "image-owner",
    sessionId: "image-session",
    chatId: "image-chat",
  };
  try {
    const view = render(
      provider(
        <TurnFilesScopeProvider value={scope}>
          <HostResponseCard
            id="host-image"
            data={{
              id: "image-response",
              status: AgentScopeRuntimeRunStatus.Completed,
              output: [
                {
                  id: "image-message",
                  role: "assistant",
                  type: AgentScopeRuntimeMessageType.MESSAGE,
                  status: AgentScopeRuntimeRunStatus.Completed,
                  content: [
                    {
                      type: "text",
                      text: "生成的图片。\n\n![结果图](output/figure.png)",
                      status: AgentScopeRuntimeRunStatus.Completed,
                    },
                  ],
                },
              ],
            }}
            isLast
          />
        </TurnFilesScopeProvider>,
      ),
    );
    const image = await screen.findByRole("img", { name: "结果图" });
    expect(image).toBeVisible();
    expect(image).toHaveAttribute("src", "blob:host-image");
    expect(fetchImage.mock.calls[0][1].headers).toMatchObject({
      "X-Agent-Id": scope.agentId,
      "X-Chat-Id": scope.chatId,
    });
    fireEvent.click(image);
    const viewer = await screen.findByRole("dialog", { name: /结果图/ });
    expect(within(viewer).getByRole("img", { name: "结果图" })).toHaveAttribute(
      "src",
      "blob:host-image",
    );
    expect(open).not.toHaveBeenCalled();
    fireEvent.keyDown(viewer, { key: "Escape", keyCode: 27 });
    expect(viewer).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /结果图/ })).toHaveFocus();
    view.unmount();
    expect(revoke).toHaveBeenCalledWith("blob:host-image");
  } finally {
    window.removeEventListener("qwenpaw:open-file-preview", open);
    list.mockRestore();
    create.mockRestore();
    revoke.mockRestore();
    vi.unstubAllGlobals();
  }
});

describe("response rendering continuity", () => {
  let callbacks: IntersectionObserverCallback[];
  beforeEach(() => {
    callbacks = [];
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: IntersectionObserverCallback) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
    vi.spyOn(assistantMarkdown, "AssistantMarkdown").mockImplementation(
      ({ content }) => <span>{content}</span>,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  function response(history: boolean, status: string, steer = false) {
    const output = [
      {
        id: "continuity-answer",
        type: "message",
        role: "assistant",
        status,
        content: [{ type: "text", text: "already rendered answer" }],
        metadata: { qwenpaw_history: history, after_user_message_id: "u1" },
      },
    ];
    if (steer)
      output.unshift({
        ...output[0],
        id: "continuity-steer",
        role: "user",
        content: [{ type: "text", text: "steer instruction" }],
      });
    return {
      id: "continuity-response",
      status,
      output,
      metadata: {
        turn_id: "continuity-turn",
        steer_scope: "continuity-scope",
        initial_user_message_id: "u1",
        qwenpaw_history: history,
        steer_receipts_loaded: true,
      },
    };
  }

  function card(data: ReturnType<typeof response>, id = "continuity-response") {
    return provider(<HostResponseCard id={id} data={data as never} />);
  }

  it.each([
    [false, "completed"],
    [true, "completed"],
    [false, "canceled"],
    [true, "canceled"],
  ] as const)(
    "keeps rendered text at terminal (steer=%s, status=%s)",
    (steer, status) => {
      const view = render(card(response(false, "in_progress", steer)));
      expect(screen.getByText("already rendered answer")).toBeInTheDocument();
      view.rerender(card(response(true, status, steer)));
      expect(screen.getByText("already rendered answer")).toBeInTheDocument();
    },
  );

  it("renders an assistant-only historical fragment when generation resumes", () => {
    const view = render(card(response(true, "completed")));
    expect(screen.queryByText("already rendered answer")).toBeNull();
    view.rerender(card(response(true, "in_progress")));
    expect(screen.getByText("already rendered answer")).toBeInTheDocument();
    view.rerender(card(response(true, "completed")));
    expect(screen.getByText("already rendered answer")).toBeInTheDocument();
  });

  it.each(["message", "turn", "unmount"])(
    "resets live rendering for a new %s identity",
    (identity) => {
      const view = render(card(response(false, "in_progress")));
      expect(screen.getByText("already rendered answer")).toBeInTheDocument();
      const saved = response(true, "completed");
      if (identity === "turn") saved.metadata.turn_id = "another-turn";
      if (identity === "unmount") view.rerender(provider(null));
      view.rerender(
        card(saved, identity === "message" ? "another-response" : undefined),
      );
      expect(screen.queryByText("already rendered answer")).toBeNull();
      act(() =>
        callbacks.forEach((callback) =>
          callback(
            [{ isIntersecting: true } as IntersectionObserverEntry],
            {} as IntersectionObserver,
          ),
        ),
      );
      expect(screen.getByText("already rendered answer")).toBeInTheDocument();
    },
  );

  it.each([false, true])("keeps cold history deferred (steer=%s)", (steer) => {
    render(card(response(true, "completed", steer)));
    expect(screen.queryByText("already rendered answer")).toBeNull();
    act(() =>
      callbacks.forEach((callback) =>
        callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        ),
      ),
    );
    expect(screen.getByText("already rendered answer")).toBeInTheDocument();
  });

  it("inherits eager history rendering from its parent", () => {
    render(
      provider(
        <EagerHistoryContent>
          <HostResponseCard
            id="continuity-response"
            data={response(true, "completed") as never}
          />
        </EagerHistoryContent>,
      ),
    );
    expect(screen.getByText("already rendered answer")).toBeInTheDocument();
    expect(callbacks).toHaveLength(0);
  });
});

describe("merged host bubbles behavior", () => {
  it("bounds mounted reasoning steps inside a large assistant response", () => {
    const output = Array.from({ length: 200 }, (_, index) => ({
      id: `reason-${index}`,
      object: "message",
      type: "reasoning",
      role: "assistant",
      status: "completed",
      content: [{ type: "text", text: `bounded-reason-${index}` }],
    }));
    const view = render(
      provider(
        <HostResponseCard
          id="bounded"
          data={
            {
              id: "bounded",
              object: "response",
              status: "completed",
              output,
            } as never
          }
        />,
      ),
    );
    fireEvent.click(
      view.getByRole("button", { name: "chat.messageDisplay.stepsCompleted" }),
    );
    expect(view.getAllByText(/^bounded-reason-/)).toHaveLength(32);
    expect(view.queryByText("bounded-reason-199")).toBeNull();
  });

  it.each(["⟦ internal summary ⟧", "<!-- ⟦ internal summary ⟧ -->"])(
    "hides historical headline %s without mutating stored content",
    (headline) => {
      vi.stubGlobal("IntersectionObserver", undefined);
      const original = `Visible reply\n\n${headline}`;
      const content = [{ type: "text" as const, text: original }];
      const markdown = vi
        .spyOn(assistantMarkdown, "AssistantMarkdown")
        .mockImplementation(({ content: text }) => <span>{text}</span>);
      try {
        setAssistantMessageDisplayPreference("expanded");
        render(
          provider(
            <HostResponseCard
              id="headline-history"
              data={{
                id: "response",
                status: AgentScopeRuntimeRunStatus.Completed,
                output: [
                  {
                    id: "reply",
                    role: "assistant",
                    type: AgentScopeRuntimeMessageType.MESSAGE,
                    status: AgentScopeRuntimeRunStatus.Completed,
                    metadata: { qwenpaw_history: true },
                    content,
                  },
                ],
              }}
            />,
          ),
        );
        expect(screen.getByText("Visible reply")).toBeInTheDocument();
        expect(screen.queryByText(/internal summary/)).toBeNull();
        expect(content[0].text).toBe(original);
      } finally {
        markdown.mockRestore();
      }
    },
  );

  function assertHistoryExpansionAfterPrepend(
    hasToolResult: boolean,
    groupName: string | RegExp,
  ) {
    setAssistantMessageDisplayPreference("result-collapsed");
    setShowThinkingPreference(true);
    const output = [
      {
        id: "reason",
        type: AgentScopeRuntimeMessageType.REASONING,
        role: "assistant",
        status: "completed",
        content: [{ type: "text", text: "earlier" }],
      },
      {
        id: "tool",
        type: AgentScopeRuntimeMessageType.FUNCTION_CALL,
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "data",
            data: {
              name: "execute_shell_command",
              call_id: "T",
              arguments: "{}",
            },
          },
        ],
      },
    ];
    const receipt = {
      id: "tool-result",
      type: AgentScopeRuntimeMessageType.FUNCTION_CALL_OUTPUT,
      role: "tool",
      status: "completed",
      content: [{ type: "data", data: { call_id: "T", output: "ok" } }],
    };
    const card = (start: number) =>
      provider(
        <EagerHistoryContent>
          <HostResponseCard
            id="history-turn:B"
            data={
              {
                id: "B",
                metadata: { turn_id: "B", qwenpaw_history: true },
                status: "completed",
                output: [...output.slice(start), ...(hasToolResult ? [receipt] : [])],
              } as never
            }
          />
        </EagerHistoryContent>,
      );
    const accordion = vi.spyOn(lazyAccordion, "default");
    try {
      const view = render(card(1));
      const group = screen.getByRole("button", { name: groupName });
      expect(group).toHaveAttribute("aria-expanded", "false");
      const key = accordion.mock.lastCall?.[0].stateKey;
      expect(key).toBeTruthy();
      fireEvent.click(group);
      view.rerender(card(0));
      expect(screen.getByText("earlier")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: groupName })).toBe(group);
      expect(group).toHaveAttribute("aria-expanded", "true");
      expect(accordion.mock.lastCall?.[0].stateKey).toEqual(
        expect.arrayContaining(key as string[]),
      );
    } finally {
      accordion.mockRestore();
    }
  }

  it("retains the same step group and expansion key when history prepends reasoning", () => {
    assertHistoryExpansionAfterPrepend(true, "chat.messageDisplay.stepsCompleted");
  });

  it("retains an interrupted tool group after history prepends reasoning without a receipt", () => {
    assertHistoryExpansionAfterPrepend(
      false,
      /chat\.execution\.actions\.shell.*chat\.execution\.interruptedCount/,
    );
    expect(screen.queryByRole("button", { name: "chat.messageDisplay.stepsCompleted" })).toBeNull();
  });

  it.each(["expanded", "result-collapsed", "process-collapsed"] as const)(
    "keeps a truncation warning visible with %s messages",
    (preference) => {
      setAssistantMessageDisplayPreference(preference);
      const markdown = vi
        .spyOn(assistantMarkdown, "AssistantMarkdown")
        .mockImplementation(({ content }) => <p>{content}</p>);
      try {
        render(
          provider(
            <HostResponseCard
              id="truncated"
              data={{
                id: "response",
                status: AgentScopeRuntimeRunStatus.Completed,
                output: [
                  {
                    id: "partial",
                    role: "assistant",
                    type: AgentScopeRuntimeMessageType.MESSAGE,
                    status: AgentScopeRuntimeRunStatus.Completed,
                    content: [{ type: "text", text: "partial answer" }],
                    metadata: {
                      metadata: {
                        qwenpaw_model_completion: {
                          finish_reason: "length",
                          truncated: true,
                        },
                      },
                    },
                  },
                ],
              }}
            />,
          ),
        );
        expect(screen.getByText("partial answer")).toBeInTheDocument();
        expect(screen.getByRole("status")).toHaveTextContent(
          "chat.outputTruncated",
        );
      } finally {
        markdown.mockRestore();
      }
    },
  );

  it("defers historical content until it approaches the viewport", () => {
    let notify: IntersectionObserverCallback | undefined;
    const disconnect = vi.fn();
    const observe = vi.fn();
    class IntersectionObserverStub {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }

      disconnect = disconnect;
      observe = observe;
      unobserve = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = "300px 0px";
      thresholds = [0];
    }
    vi.stubGlobal("IntersectionObserver", IntersectionObserverStub);

    render(
      <DeferredHistoryContent enabled>
        <span>historical markdown</span>
      </DeferredHistoryContent>,
    );

    expect(screen.queryByText("historical markdown")).not.toBeInTheDocument();
    expect(observe).toHaveBeenCalledTimes(1);
    act(() => {
      notify?.(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    });
    expect(screen.getByText("historical markdown")).toBeInTheDocument();
    expect(disconnect).toHaveBeenCalled();
  });

  it.each([
    [undefined, AgentScopeRuntimeRunStatus.InProgress, true],
    [null, AgentScopeRuntimeRunStatus.InProgress, true],
    [undefined, AgentScopeRuntimeRunStatus.Completed, false],
    [
      AgentScopeRuntimeRunStatus.Completed,
      AgentScopeRuntimeRunStatus.InProgress,
      false,
    ],
  ])(
    "uses message status when text status is %s (message %s)",
    async (status, messageStatus, isStreaming) => {
      const markdown = vi
        .spyOn(assistantMarkdown, "AssistantMarkdown")
        .mockImplementation(() => <></>);
      try {
        setAssistantMessageDisplayPreference("expanded");
        render(
          provider(
            <HostResponseCard
              id="sdk-message"
              data={{
                id: "response",
                status: messageStatus,
                output: [
                  {
                    id: "text-message",
                    type: AgentScopeRuntimeMessageType.MESSAGE,
                    role: "assistant",
                    status: messageStatus,
                    content: [
                      { type: "text", text: "```openui-lang\nroot =", status },
                    ],
                  },
                ],
              }}
              isLast
            />,
          ),
        );
        await act(async () => {});
        const props = markdown.mock.calls[markdown.mock.calls.length - 1][0];
        expect({
          isStreaming: props.isStreaming,
          cursor: props.cursor,
        }).toEqual({
          isStreaming,
          // Preserve the existing vendor cursor behavior for users without plugins.
          cursor: false,
        });
      } finally {
        markdown.mockRestore();
      }
    },
  );

  it("delegates oversized history to the shared Markdown renderer", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const content = Array.from(
      { length: 3000 },
      (_, index) => `## Finding ${index}\n\n${"x".repeat(32)}\n\n`,
    ).join("");
    const markdown = vi
      .spyOn(assistantMarkdown, "AssistantMarkdown")
      .mockImplementation(({ content: chunk }) => (
        <span data-testid="history-markdown-chunk">{chunk}</span>
      ));
    try {
      setAssistantMessageDisplayPreference("expanded");
      render(
        provider(
          <HostResponseCard
            id="history-message"
            data={{
              id: "history-response",
              status: AgentScopeRuntimeRunStatus.Completed,
              output: [
                {
                  id: "large-history-message",
                  type: AgentScopeRuntimeMessageType.MESSAGE,
                  role: "assistant",
                  status: AgentScopeRuntimeRunStatus.Completed,
                  metadata: { qwenpaw_history: true },
                  content: [{ type: "text", text: content }],
                },
              ],
            }}
          />,
        ),
      );

      expect(screen.getAllByTestId("history-markdown-chunk")).toHaveLength(1);
      expect(screen.getByTestId("history-markdown-chunk").textContent).toBe(
        content,
      );
    } finally {
      markdown.mockRestore();
    }
  });

  it("delegates response actions without injecting regenerate", async () => {
    setAssistantMessageDisplayPreference("expanded");
    const output = [
      {
        id: "reason",
        type: AgentScopeRuntimeMessageType.REASONING,
        role: "assistant",
        status: AgentScopeRuntimeRunStatus.Completed,
        content: [],
      },
      {
        id: "tool",
        type: AgentScopeRuntimeMessageType.FUNCTION_CALL,
        role: "assistant",
        status: AgentScopeRuntimeRunStatus.Completed,
        content: [],
      },
    ];
    render(
      provider(
        <HostResponseCard
          id="sdk-message-id"
          data={{
            id: "runtime-response-id",
            status: AgentScopeRuntimeRunStatus.Completed,
            output,
          }}
          isLast
        />,
      ),
    );
    const reasoning = screen.getByText("reasoning content");
    expect(reasoning).toBeInTheDocument();
    expect(reasoning.parentElement?.className).toContain("reasoningStep");
    expect(screen.getByText("tool content")).toBeInTheDocument();
    expect(
      screen.queryByRole("list", { name: "chat.execution.title" }),
    ).not.toBeInTheDocument();
    await act(async () => {
      setShowThinkingPreference(false);
    });
    expect(screen.queryByText("reasoning content")).not.toBeInTheDocument();
    await act(async () => {
      setAssistantMessageDisplayPreference("process-collapsed");
    });
    const collapsedHeader = screen
      .getByText("chat.messageDisplay.stepsCompleted")
      .closest('[class*="-accordion-group-header-close"]');
    expect(collapsedHeader).not.toBeNull();
    expect(screen.queryByText("tool content")).not.toBeInTheDocument();
    fireEvent.click(collapsedHeader!);
    expect(screen.getByText("tool content")).toBeVisible();
    expect(screen.getByTestId("response-actions")).toHaveTextContent(
      "sdk-message-id",
    );
    expect(
      screen.queryByRole("button", { name: "chat.regenerate" }),
    ).not.toBeInTheDocument();
  });

  it("renders every text block in a multi-block reasoning message", () => {
    setAssistantMessageDisplayPreference("expanded");
    render(
      provider(
        <HostResponseCard
          id="multi-reasoning"
          data={{
            id: "response",
            status: AgentScopeRuntimeRunStatus.Completed,
            output: [
              {
                id: "reasoning",
                role: "assistant",
                type: AgentScopeRuntimeMessageType.REASONING,
                status: AgentScopeRuntimeRunStatus.Completed,
                content: [
                  { type: "text", text: "reasoning first" },
                  { type: "text", text: "reasoning last" },
                ],
              },
            ],
          }}
        />,
      ),
    );
    expect(
      screen.getByText("reasoning first reasoning last"),
    ).toHaveTextContent("reasoning first reasoning last");
  });

  it("retains the original request card's content and ordered prepend/append fallback", () => {
    extensions.lists[ChatList.requestPrepend] = [
      {
        pluginId: "test",
        item: {
          id: "late",
          order: 20,
          render: () => <span>prepend-late</span>,
        },
      },
      {
        pluginId: "test",
        item: {
          id: "early",
          order: 10,
          render: () => <span>prepend-early</span>,
        },
      },
    ];
    extensions.lists[ChatList.requestAppend] = [
      {
        pluginId: "test",
        item: { id: "append", render: () => <span>append-content</span> },
      },
    ];
    extensions.scalar[ChatScalar.requestRender] = {
      pluginId: "test",
      value: ({ fallback }: { fallback: () => ReactNode }) => (
        <div data-testid="plugin-request">{fallback()}</div>
      ),
    };
    const { container } = render(
      provider(
        <HostRequestCard
          data={{
            input: [
              {
                role: "user",
                content: [{ type: "text", text: "original request content" }],
              },
            ],
          }}
        />,
      ),
    );
    expect(screen.getByTestId("plugin-request")).toBeInTheDocument();
    expect(container.textContent).toMatch(
      /prepend-early[\s\S]*prepend-late[\s\S]*original request content[\s\S]*append-content[\s\S]*request-actions/,
    );
  });
});

it("shows real execution transitions in the mounted response without mistaking delivered arguments for completion", async () => {
  setAssistantMessageDisplayPreference("result-collapsed");
  const call = {
    id: "call-message",
    type: AgentScopeRuntimeMessageType.FUNCTION_CALL,
    role: "assistant",
    status: AgentScopeRuntimeRunStatus.Completed,
    content: [
      {
        type: "data",
        data: {
          name: "read_file",
          call_id: "call-1",
          arguments: { path: "test.txt" },
        },
      },
    ],
  };
  const output = {
    id: "result-message",
    type: AgentScopeRuntimeMessageType.FUNCTION_CALL_OUTPUT,
    role: "tool",
    status: AgentScopeRuntimeRunStatus.Completed,
    content: [
      { type: "data", data: { call_id: "call-1", output: "File content" } },
    ],
  };
  const view = (status: unknown, messages: unknown[]) =>
    provider(
      <HostResponseCard
        id="response"
        isLast
        data={{ id: "response", status, output: messages }}
      />,
    );
  const { container, rerender } = render(
    view(AgentScopeRuntimeRunStatus.InProgress, [call]),
  );
  const header = (title: string) =>
    screen
      .getByText(title)
      .closest<HTMLElement>(
        '[class*="-accordion-group-header-open"], [class*="-accordion-group-header-close"]',
      )!;
  expect(header("chat.messageDisplay.stepsRunning").className).toContain(
    "-header-open",
  );
  expect(screen.getByText("tool content")).toBeVisible();
  const answer = {
    id: "final-message",
    type: AgentScopeRuntimeMessageType.MESSAGE,
    role: "assistant",
    status: AgentScopeRuntimeRunStatus.Completed,
    content: [{ type: "text", text: "Final answer remains visible" }],
  };
  rerender(view(AgentScopeRuntimeRunStatus.Completed, [call, output, answer]));
  const complete = header("chat.messageDisplay.stepsCompleted");
  expect(complete.className).toContain("-header-close");
  expect(screen.queryByText("tool content")).not.toBeInTheDocument();
  expect(screen.getByText("Final answer remains visible")).toBeVisible();
  fireEvent.click(complete);
  expect(screen.getAllByText("tool content")).toHaveLength(1);
  expect(complete.className).toContain("-header-open");
  rerender(
    view(AgentScopeRuntimeRunStatus.Failed, [
      call,
      {
        ...output,
        content: [
          {
            type: "data",
            data: { call_id: "call-1", state: "error", output: "Failed" },
          },
        ],
      },
    ]),
  );
  const failed = header("chat.messageDisplay.stepsFailed");
  expect(failed.className).toContain("-header-close");
  expect(screen.queryByText("tool content")).not.toBeInTheDocument();
  fireEvent.click(failed);
  expect(screen.getByText("tool content")).toBeVisible();
  rerender(view(AgentScopeRuntimeRunStatus.Canceled, [call]));
  const canceled = header("chat.messageDisplay.stepsCanceled");
  expect(canceled.className).toContain("-header-close");
  expect(screen.queryByText("tool content")).not.toBeInTheDocument();
  fireEvent.click(canceled);
  expect(screen.getByText("tool content")).toBeVisible();
  expect(container.querySelector("[data-execution-process]")).toBeNull();
});

it("uses supplied assistant motion for active tools and static results after the turn ends", () => {
  const avatar = "/ugsci-mono/avatars/assistant-256.png";
  const call = {
    id: "mono-call",
    type: AgentScopeRuntimeMessageType.FUNCTION_CALL,
    role: "assistant",
    status: AgentScopeRuntimeRunStatus.Completed,
    content: [
      {
        type: "data",
        data: {
          name: "read_file",
          call_id: "mono",
          arguments: { path: "sample.txt" },
        },
      },
    ],
  };
  const view = (status: unknown, output: unknown[]) =>
    provider(
      <HostResponseCard
        id="mono-response"
        data={{ id: "mono-response", status, output }}
      />,
      "UGSci",
      avatar,
    );
  const { container, rerender } = render(
    view(AgentScopeRuntimeRunStatus.InProgress, []),
  );
  expect(container.querySelector("[data-assistant-state]")).toHaveAttribute(
    "data-assistant-state",
    "thinking",
  );
  rerender(view(AgentScopeRuntimeRunStatus.InProgress, [call]));
  expect(container.querySelector("[data-assistant-state]")).toHaveAttribute(
    "data-assistant-state",
    "tool-running",
  );
  rerender(view(AgentScopeRuntimeRunStatus.Completed, [call]));
  expect(container.querySelector("[data-assistant-state]")).toHaveAttribute(
    "data-assistant-state",
    "completed",
  );
  rerender(view(AgentScopeRuntimeRunStatus.Failed, [call]));
  expect(container.querySelector("[data-assistant-state]")).toHaveAttribute(
    "data-assistant-state",
    "failed",
  );
  rerender(view(AgentScopeRuntimeRunStatus.Canceled, [call]));
  expect(container.querySelector("[data-assistant-state]")).toHaveAttribute(
    "data-assistant-state",
    "ready",
  );
});

it("opens only this chat's model settings for verified provider failures without retrying", () => {
  const open = vi.fn();
  const scope = {
    kind: "session" as const,
    agentId: "owner",
    sessionId: "runtime",
    chatId: "chat",
  };
  const view = (error: { code: string; message: string }, available = true) =>
    provider(
      <TurnFilesScopeProvider value={scope}>
        <SessionModelControlContext.Provider
          value={available ? { current: { open } } : null}
        >
          <HostResponseCard
            id="direct"
            data={{
              id: "direct",
              status: "failed",
              output: [],
              error,
            }}
          />
        </SessionModelControlContext.Provider>
      </TurnFilesScopeProvider>,
    );
  const dedicated = {
    code: "MODEL_PROVIDER_DISABLED",
    message: "Provider is disabled",
  };
  const { rerender } = render(view(dedicated));
  fireEvent.click(
    screen.getByRole("button", { name: "expertChat.viewSessionModel" }),
  );
  expect(open.mock.calls).toEqual([[scope]]);
  rerender(
    view({
      code: "PROVIDER_ERROR",
      message: "Provider is disabled [dump: /private/local.json]",
    }),
  );
  expect(screen.getByText("expertChat.providerDisabledReason")).toBeVisible();
  expect(screen.queryByText(/private\/local/)).toBeNull();
  rerender(view(dedicated, false));
  expect(screen.getByText("expertChat.providerDisabledReason")).toBeVisible();
  expect(
    screen.queryByRole("button", { name: "expertChat.viewSessionModel" }),
  ).toBeNull();
  for (const error of [
    { code: "TOOL_ERROR", message: "Provider is disabled" },
    { code: "PROVIDER_ERROR", message: "Provider is disabled for a document" },
    { code: "UNKNOWN_AGENT_ERROR", message: "Unknown error" },
  ]) {
    rerender(view(error));
    expect(screen.getByText(error.message)).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "expertChat.viewSessionModel" }),
    ).toBeNull();
  }
  expect(open).toHaveBeenCalledTimes(1);
});

it("keeps an errored provisional response terminal after a later response completes", () => {
  const avatar = "/ugsci-mono/avatars/assistant-256.png";
  const failed = (
    <HostResponseCard
      id="failed"
      data={{
        id: "failed",
        status: AgentScopeRuntimeRunStatus.InProgress,
        output: [],
        error: { code: 400, message: "Model not configured" },
      }}
    />
  );
  const { container, rerender } = render(provider(failed, "UGSci", avatar));
  expect(container.querySelector("[data-assistant-state]")).toHaveAttribute(
    "data-assistant-state",
    "failed",
  );
  expect(screen.getByText("Model not configured")).toBeVisible();
  expect(
    container.querySelector('[data-assistant-state="thinking"]'),
  ).toBeNull();
  rerender(
    provider(
      <>
        {failed}
        <HostResponseCard
          id="later"
          data={{
            id: "later",
            status: AgentScopeRuntimeRunStatus.Completed,
            output: [],
          }}
        />
      </>,
      "UGSci",
      avatar,
    ),
  );
  expect(
    container.querySelector(
      '[data-global-search-message="failed"] [data-assistant-state]',
    ),
  ).toHaveAttribute("data-assistant-state", "failed");
  expect(
    container.querySelector('[data-assistant-state="thinking"]'),
  ).toBeNull();
});

it("does not attribute legacy ambient files or snapshot warnings to a saved greeting without tools", async () => {
  const file = {
    id: "ambient",
    root: "workspace" as const,
    path: "BAI6_run/bai6_sch.inc",
    name: "bai6_sch.inc",
    status: "modified" as const,
    size: 120563,
    binary: true,
    before_available: true,
    after_available: false,
    delivered: false,
  };
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({
    turns: [
      {
        id: "greeting-turn",
        response_id: "greeting",
        session_id: "session",
        agent_id: "agent",
        status: "completed",
        started_at: "2026-11-09",
        incomplete: true,
        overlap: false,
        warnings: ["Snapshot byte budget reached; some contents unavailable"],
        files: [
          file,
          {
            ...file,
            id: "wal",
            name: "history.db-wal",
            path: "history.db-wal",
          },
        ],
      },
    ],
  });
  const updated = vi.fn();
  window.addEventListener("qwenpaw:turn-files-updated", updated);
  try {
    render(
      provider(
        <TurnFilesScopeProvider
          value={{
            kind: "session",
            agentId: "agent",
            sessionId: "session",
            chatId: "chat",
          }}
        >
          <HostResponseCard
            id="greeting"
            data={{
              id: "greeting",
              status: AgentScopeRuntimeRunStatus.Completed,
              output: [
                {
                  id: "answer",
                  type: AgentScopeRuntimeMessageType.MESSAGE,
                  role: "assistant",
                  status: AgentScopeRuntimeRunStatus.Completed,
                  content: [{ type: "text", text: "Hello without tools" }],
                },
              ],
            }}
          />
        </TurnFilesScopeProvider>,
      ),
    );
    await waitFor(() => expect(updated).toHaveBeenCalled());
    expect(list).toHaveBeenCalled();
    expect(screen.getByText("Hello without tools")).toBeVisible();
    expect(screen.queryByText("bai6_sch.inc")).toBeNull();
    expect(screen.queryByText("history.db-wal")).toBeNull();
    expect(screen.queryByText("turnFiles.incomplete")).toBeNull();
  } finally {
    window.removeEventListener("qwenpaw:turn-files-updated", updated);
    list.mockRestore();
  }
});

it("shows the archived workbook as a result card when the tool did not explicitly deliver it", async () => {
  const { scope, list } = mockArchivedFiles();
  const page = await turnFilesApi.list(scope);
  const turn = page.turns[0];
  const workbook = {
    ...turn.files[0],
    id: "workbook",
    path: "output/测试费方案V2.xlsx",
    name: "测试费方案V2.xlsx",
    size: 2048,
    binary: true,
    delivered: false,
  };
  list.mockResolvedValue({
    turns: [
      {
        ...turn,
        tool_activity: true,
        files: [
          {
            ...workbook,
            id: "state",
            path: "steering.sqlite3",
            name: "steering.sqlite3",
          },
          workbook,
          {
            ...workbook,
            id: "missing",
            path: "output/missing.xlsx",
            name: "missing.xlsx",
            after_available: false,
          },
        ],
      },
    ],
  });
  const download = vi
    .spyOn(turnFilesApi, "downloadFile")
    .mockResolvedValue(undefined);
  const preview = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", preview);
  try {
    render(fileAnswer("文件：[测试费方案V2.xlsx](output/测试费方案V2.xlsx)"));
    const files = await screen.findByRole("region", {
      name: "turnFiles.title",
    });
    const card = within(files).getByRole("button", {
      name: "turnFiles.openArchive 测试费方案V2.xlsx",
    });
    expect(card).toHaveTextContent("XLSX");
    expect(card).toHaveTextContent("2.05 kB");
    expect(within(files).queryByText("turnFiles.changedCount")).toBeNull();
    expect(within(files).queryByText("turnFiles.deliveredCount")).toBeNull();
    fireEvent.click(card);
    expect(preview.mock.calls[0][0].detail).toMatchObject({
      agentId: scope.agentId,
      sessionId: scope.sessionId,
      chatId: scope.chatId,
      target: {
        source: "artifact",
        path: workbook.path,
        artifact: {
          meta: { turnId: turn.id, fileId: workbook.id, version: "after" },
        },
      },
    });
    fireEvent.click(
      within(files).getByRole("button", {
        name: "turnFiles.download 测试费方案V2.xlsx",
      }),
    );
    await waitFor(() =>
      expect(download).toHaveBeenCalledWith(scope, turn.id, workbook, "after"),
    );
    expect(preview).toHaveBeenCalledTimes(1);
    const changes = within(files).getByText("turnFiles.otherChanges");
    const stateFile = within(files).getByText("steering.sqlite3");
    expect(stateFile).not.toBeVisible();
    fireEvent.click(changes);
    expect(stateFile).toBeVisible();
    expect(
      within(files).getByRole("button", {
        name: "turnFiles.openArchive missing.xlsx",
      }),
    ).toBeDisabled();
  } finally {
    window.removeEventListener("qwenpaw:open-file-preview", preview);
    list.mockRestore();
    download.mockRestore();
  }
});

it("shows one file card only after a steered reply completes and restores it from history", async () => {
  const { scope, list } = mockArchivedFiles();
  const output = [
    {
      id: "a1",
      role: "assistant",
      content: [{ type: "text", text: "before steer" }],
      metadata: { after_user_message_id: "u1" },
    },
    {
      id: "s1",
      role: "user",
      content: [{ type: "text", text: "change direction" }],
      metadata: {
        input_kind: "steer",
        client_message_id: "c1",
        timestamp: "2026-11-27T06:37:14.385Z",
      },
    },
    {
      id: "a2",
      role: "assistant",
      content: [{ type: "text", text: "after steer" }],
      metadata: { after_user_message_id: "s1" },
    },
  ].map((m) => ({ ...m, type: "message", status: "completed" }));
  const card = (status: string, history = false) =>
    provider(
      <TurnFilesScopeProvider value={scope}>
        <HostResponseCard
          id="host"
          data={
            {
              id: history ? "history-response:turn" : "response_archive",
              status,
              output,
              client_message_id: "client",
              metadata: {
                synthetic_response_id: history,
                qwenpaw_history: history,
              },
            } as never
          }
          isLast
        />
      </TurnFilesScopeProvider>,
    );
  try {
    const view = render(card("in_progress"));
    expect(list).not.toHaveBeenCalled();
    view.rerender(card("completed"));
    const report = { name: "turnFiles.openArchive report.txt" };
    expect(await screen.findAllByRole("button", report)).toHaveLength(1);
    expect(list).toHaveBeenCalledTimes(1);
    view.rerender(card("completed", true));
    expect(await screen.findAllByRole("button", report)).toHaveLength(1);
    expect(list).toHaveBeenLastCalledWith(
      scope,
      expect.objectContaining({ clientMessageId: "client" }),
    );
  } finally {
    list.mockRestore();
  }
});

it("renders a committed steer as a separate user row between assistant segments", () => {
  vi.spyOn(assistantMarkdown, "AssistantMarkdown").mockImplementation(
    ({ content }) => <span>{content}</span>,
  );
  setAssistantMessageDisplayPreference("expanded");
  const output = [
    {
      id: "a1",
      role: "assistant",
      content: [{ type: "text", text: "before steer" }],
      metadata: { after_user_message_id: "u1" },
    },
    {
      id: "s1",
      role: "user",
      content: [{ type: "text", text: "change direction" }],
      metadata: {
        input_kind: "steer",
        client_message_id: "c1",
        timestamp: "2026-11-27T06:37:14.385Z",
      },
    },
    {
      id: "a2",
      role: "assistant",
      content: [{ type: "text", text: "after steer" }],
      metadata: { after_user_message_id: "s1" },
    },
  ].map((m) => ({ ...m, type: "message", status: "completed" }));
  const view = render(
    provider(
      <HostResponseCard
        id="turn"
        data={{ id: "r", status: "completed", output } as never}
      />,
    ),
  );
  expect(view.getByLabelText("chat.steer.user").textContent).toContain(
    "change direction",
  );
  expect(view.getAllByTestId("response-actions")).toHaveLength(1);
  expect(view.getByTestId("request-actions")).toHaveAttribute(
    "data-created-at",
    String(Date.parse("2026-11-27T06:37:14.385Z") / 1000),
  );
});

it.each([false, true])(
  "renders committed steer attachments (history=%s)",
  (history) => {
    vi.spyOn(assistantMarkdown, "AssistantMarkdown").mockImplementation(
      ({ content }) => <span>{content}</span>,
    );
    setAssistantMessageDisplayPreference("expanded");
    const output = [
      {
        id: "a1",
        role: "assistant",
        content: [{ type: "text", text: "before steer" }],
        metadata: { after_user_message_id: "u1" },
      },
      {
        id: "s1",
        role: "user",
        content: [
          { type: "text", text: "change direction" },
          { type: "image", image_url: "/media/183b00d_image.png" },
        ],
        metadata: {
          input_kind: "steer",
          client_message_id: "c1",
          timestamp: "2026-11-27T06:37:14.385Z",
        },
      },
      {
        id: "a2",
        role: "assistant",
        content: [{ type: "text", text: "after steer" }],
        metadata: { after_user_message_id: "s1" },
      },
    ].map((m) => ({ ...m, type: "message", status: "completed" }));
    const view = render(
      provider(
        <HostResponseCard
          id="turn"
          data={
            {
              id: "r",
              status: "completed",
              output,
              metadata: { qwenpaw_history: history },
            } as never
          }
        />,
      ),
    );
    expect(view.getByLabelText("chat.steer.user").textContent).toContain(
      "change direction",
    );
    expect(
      view.getByLabelText("chat.steer.user").querySelector("a"),
    ).toHaveAttribute(
      "href",
      getApiUrl("/files/preview/media/183b00d_image.png"),
    );
    expect(output[1].content[1]).toMatchObject({
      image_url: "/media/183b00d_image.png",
    });
    expect(view.getAllByTestId("response-actions")).toHaveLength(1);
    expect(view.getByTestId("request-actions")).toHaveAttribute(
      "data-created-at",
      String(Date.parse("2026-11-27T06:37:14.385Z") / 1000),
    );
  },
);

it("keeps streaming content and all attachment previews through steer receipt states", async () => {
  const { useSteerStore } = await import("../../stores/steerStore");
  vi.spyOn(assistantMarkdown, "AssistantMarkdown").mockImplementation(
    ({ content }) => <span>{content}</span>,
  );
  setAssistantMessageDisplayPreference("expanded");
  const data = {
    id: "r-stable",
    status: "in_progress",
    metadata: {
      turn_id: "t-stable",
      steer_scope: "scope-stable",
      initial_user_message_id: "u1",
    },
    output: [
      {
        id: "a-stable",
        type: "message",
        role: "assistant",
        status: "in_progress",
        content: [{ type: "text", text: "original running text" }],
        metadata: { after_user_message_id: "u1" },
      },
    ],
  };
  const content = [
    { type: "text", text: "fix next step" },
    { type: "image", image_url: "C:/media/clipboard.png" },
    { type: "file", file_url: "/media/report.pdf", file_name: "report.pdf" },
    { type: "file", file_url: "/media/report.docx", file_name: "report.docx" },
    { type: "file", file_url: "/media/report.xlsx", file_name: "report.xlsx" },
    { type: "file", file_url: "/media/archive.zip", file_name: "archive.zip" },
    { type: "audio", data: "/media/audio.mp3" },
    { type: "video", video_url: "/media/video.mp4" },
  ];
  const originalContent = structuredClone(content);
  const expectedUrls = [
    "C%3A/media/clipboard.png",
    "media/report.pdf",
    "media/report.docx",
    "media/report.xlsx",
    "media/archive.zip",
    "media/audio.mp3",
    "media/video.mp4",
  ].map((path) => getApiUrl(`/files/preview/${path}`));
  const chat = (response: ReactNode) =>
    provider(
      <>
        <div data-testid="previous-user">
          <HostRequestCard
            data={{
              input: [
                { role: "user", content: contentToRequestParts(content) },
              ],
            }}
          />
        </div>
        {response}
      </>,
    );
  const view = render(
    chat(<HostResponseCard id="t-stable" data={data as never} />),
  );
  const original = view.getByText("original running text");
  const previousLinks = Array.from(
    view.getByTestId("previous-user").querySelectorAll("a"),
  );
  expect(previousLinks.map((a) => a.getAttribute("href"))).toEqual(
    expectedUrls,
  );
  let steerNode: HTMLElement | undefined;
  for (const [revision, status] of [
    "submitting",
    "unknown",
    "accepted",
    "applied",
    "sync_failed",
    "failed",
  ].entries()) {
    act(() =>
      useSteerStore.getState().merge("scope-stable", [
        {
          turn_id: "t-stable",
          client_message_id: "c",
          user_message_id:
            status === "submitting" || status === "unknown" ? "" : "s1",
          content,
          status,
          revision,
          append_seq: 1,
        },
      ]),
    );
    const row = view.getByLabelText("chat.steer.user");
    if (steerNode) expect(row).toBe(steerNode);
    steerNode = row;
    for (const delta of ["first delta", "second delta"]) {
      view.rerender(
        chat(
          <HostResponseCard
            id="t-stable"
            data={
              {
                ...data,
                output: [
                  {
                    ...data.output[0],
                    content: [{ type: "text", text: delta }],
                  },
                ],
              } as never
            }
          />,
        ),
      );
      expect(view.getByLabelText("chat.steer.user")).toBe(row);
      expect(view.getByText(delta)).toBe(original);
    }
    view.rerender(
      chat(<HostResponseCard id="t-stable" data={data as never} />),
    );
    expect(
      Array.from(row.querySelectorAll("a"), (a) => a.getAttribute("href")),
    ).toEqual(expectedUrls);
    const currentLinks = Array.from(
      view.getByTestId("previous-user").querySelectorAll("a"),
    );
    expect(currentLinks.map((a) => a.getAttribute("href"))).toEqual(
      expectedUrls,
    );
    currentLinks.forEach((link, index) =>
      expect(link).toBe(previousLinks[index]),
    );
    expect(content).toEqual(originalContent);
    expect(
      useSteerStore.getState().receipts["scope-stable"][0].content,
    ).toEqual(originalContent);
    expect(view.getByText("original running text")).toBe(original);
  }
  expect(view.getByText("original running text")).toBe(original);
  expect(view.getByLabelText("chat.steer.user").textContent).toContain(
    "fix next step",
  );
  expect(view.getAllByTestId("response-actions")).toHaveLength(1);
  view.rerender(
    chat(
      <HostResponseCard
        id="t-stable"
        data={{ ...data, status: "canceled" } as never}
      />,
    ),
  );
  expect(view.queryByText("interrupted")).toBeNull();
  expect(
    view
      .getByTestId("response-actions")
      .compareDocumentPosition(view.getByLabelText("chat.steer.user")) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(view.getByText("original running text")).toBe(original);
  view.rerender(
    chat(
      <HostResponseCard
        id="t-stable"
        data={
          {
            ...data,
            status: "canceled",
            metadata: { ...data.metadata, qwenpaw_history: true },
          } as never
        }
      />,
    ),
  );
  expect(view.queryByText("interrupted")).toBeNull();
  expect(view.getByText("original running text")).toBeInTheDocument();
  expect(view.getAllByTestId("response-actions")).toHaveLength(1);
  act(() => setAssistantMessageDisplayPreference("result-collapsed"));
  view.rerender(
    chat(
      <HostResponseCard
        id="t-stable"
        data={
          {
            ...data,
            status: "canceled",
            output: [
              ...data.output,
              {
                id: "cancelled-thinking",
                type: "reasoning",
                role: "assistant",
                status: "canceled",
                content: [{ type: "text", text: "partial" }],
                metadata: { after_user_message_id: "u1" },
              },
            ],
          } as never
        }
      />,
    ),
  );
  expect(
    view.getAllByRole("button", { name: "chat.messageDisplay.stepsCanceled" }),
  ).toHaveLength(1);
  expect(view.queryByText("interrupted")).toBeNull();
});

it.each([false, true])(
  "does not leave an empty assistant before an immediate steer (placeholder=%s)",
  async (placeholder) => {
    const data = {
      id: "early-response",
      status: "in_progress",
      metadata: {
        turn_id: "early-turn",
        steer_scope: "early-scope",
        initial_user_message_id: "user1",
      },
      output: [],
    };
    const view = render(
      provider(<HostResponseCard id="early" data={data as never} />),
    );
    expect(view.getAllByText("chat.execution.thinking")).toHaveLength(1);
    const steer = {
      id: "steer1",
      role: "user",
      type: "message",
      status: "completed",
      content: [{ type: "text", text: "immediate correction" }],
      metadata: { client_message_id: "early-client" },
    };
    const output = [
      ...(placeholder
        ? [
            {
              id: "empty-assistant",
              role: "assistant",
              type: "message",
              status: "completed",
              content: [{ type: "text", text: "" }],
              metadata: { after_user_message_id: "user1" },
            },
          ]
        : []),
      steer,
    ];
    view.rerender(
      provider(
        <HostResponseCard id="early" data={{ ...data, output } as never} />,
      ),
    );
    expect(view.getAllByText("chat.execution.thinking")).toHaveLength(1);
    const user = view.getByLabelText("chat.steer.user");
    expect(user.parentElement?.firstElementChild).toBe(user);
    expect(view.queryByTestId("response-actions")).toBeNull();
    view.rerender(
      provider(
        <HostResponseCard
          id="early"
          data={
            {
              ...data,
              status: "completed",
              output: [
                ...output,
                {
                  id: "answer-after-steer",
                  role: "assistant",
                  type: "message",
                  status: "completed",
                  content: [{ type: "text", text: "corrected answer" }],
                  metadata: { after_user_message_id: "steer1" },
                },
              ],
            } as never
          }
        />,
      ),
    );
    expect(view.queryByText("chat.execution.thinking")).toBeNull();
    expect(view.getByText("corrected answer")).toBeInTheDocument();
    expect(view.getAllByTestId("response-actions")).toHaveLength(1);
    expect(user.parentElement?.firstElementChild).toBe(user);
    view.rerender(
      provider(
        <HostResponseCard
          id="early"
          data={{ ...data, status: "canceled", output } as never}
        />,
      ),
    );
    expect(view.queryByText("chat.execution.thinking")).toBeNull();
    expect(view.getAllByText("interrupted")).toHaveLength(1);
    expect(view.queryByTestId("response-actions")).toBeNull();
    expect(user.parentElement?.firstElementChild).toBe(user);
    const { useSteerStore } = await import("../../stores/steerStore");
    const retry = vi.fn();
    const pageReceipt = {
      turn_id: "early-turn",
      client_message_id: "failed-input",
      user_message_id: "failed-user",
      append_seq: 1,
      revision: 2,
      status: "failed",
      reason: "cancelled",
      content: [
        { type: "text", text: "retained failed attachment" },
        {
          type: "file",
          file_url: "/media/probe.txt",
          file_name: "probe.txt",
        },
      ],
    };
    useSteerStore.setState({
      receipts: {},
      retry: { "empty-history-scope": retry },
    });
    await act(async () =>
      view.rerender(
        provider(
          <HostResponseCard
            id="early"
            data={
              {
                ...data,
                status: "canceled",
                output: [],
                metadata: {
                  turn_id: "early-turn",
                  steer_scope: "empty-history-scope",
                  can_fork: true,
                  fork_capability_status: "canceled",
                  steer_receipts_loaded: true,
                  steer_receipts: [pageReceipt],
                  qwenpaw_history: true,
                },
              } as never
            }
          />,
          true,
        ),
      ),
    );
    expect(view.queryByRole("button", { name: "fork-action" })).toBeNull();
    expect(retry).not.toHaveBeenCalled();
    expect(view.getByLabelText("chat.steer.user").textContent).toContain(
      "retained failed attachment",
    );
    expect(view.getByRole("link", { name: "probe.txt" })).toHaveAttribute(
      "href",
      getApiUrl("/files/preview/media/probe.txt"),
    );
    expect(view.getAllByText("interrupted")).toHaveLength(1);
    expect(view.queryByTestId("response-actions")).toBeNull();
    act(() => useSteerStore.setState({ receipts: {}, retry: {} }));
  },
);

it("offers recovery only for the latest stopped request in both response layouts", () => {
  const request = {
    input: [
      { role: "user", content: [{ type: "text", text: "original request" }] },
    ],
  };
  const rows = [
    {
      role: "user",
      id: "u",
      cards: [{ code: "AgentScopeRuntimeRequestCard", data: request }],
    },
    { role: "assistant", id: "r" },
  ];
  const renderActions = vi.fn(() => <button>Retry this request</button>);
  const mounted = (isLast: boolean, timeline: boolean) =>
    provider(
      <ChatAnywhereMessagesContext.Provider value={{ messages: rows } as never}>
        <StoppedRequestContext.Provider value={renderActions}>
          <HostResponseCard
            id="r"
            isLast={isLast}
            data={
              {
                id: "r",
                status: "canceled",
                output: [],
                metadata: timeline ? { steer_scope: "test" } : {},
              } as never
            }
          />
        </StoppedRequestContext.Provider>
      </ChatAnywhereMessagesContext.Provider>,
    );
  const view = render(mounted(false, false));
  expect(screen.queryByText("Retry this request")).toBeNull();
  for (const timeline of [false, true]) {
    view.rerender(mounted(true, timeline));
    expect(
      screen.getByRole("button", { name: "Retry this request" }),
    ).toBeVisible();
    expect(renderActions).toHaveBeenLastCalledWith(request);
  }
});

it("acknowledges only the visible final answer after SDK hydration and a rapid session switch", async () => {
  const { useSessionAttention } = await import(
    "../../hooks/useSessionAttention"
  );
  const { useSessionAttentionStore } = await import(
    "../../stores/sessionAttentionStore"
  );
  const { ChatSessionTransition } = await import(
    "./components/ChatSessionTransition"
  );
  const { createSdkSessionAdapter } = await import("./sdkSessionAdapter");
  const list = vi.spyOn(turnFilesApi, "list").mockResolvedValue({ turns: [] });
  const focus = vi.spyOn(document, "hasFocus").mockReturnValue(true);
  const observations = new Map<Element, () => void>();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      private notify: (
        entries: { target: Element; isIntersecting: boolean }[],
      ) => void;
      constructor(
        notify: (
          entries: { target: Element; isIntersecting: boolean }[],
        ) => void,
      ) {
        this.notify = notify;
      }
      observe(target: Element) {
        observations.set(target, () =>
          this.notify([{ target, isIntersecting: true }]),
        );
      }
      disconnect() {}
      unobserve() {}
    },
  );
  const previous = useSessionAttentionStore.getState().seenFinishedAt;
  onTestFinished(() => {
    vi.unstubAllGlobals();
    list.mockRestore();
    focus.mockRestore();
    useSessionAttentionStore.setState({ seenFinishedAt: previous });
  });
  useSessionAttentionStore.setState({
    seenFinishedAt: { "agent:a": null, "agent:b": null },
  });
  const finished = "2026-11-11T11:00:00Z";
  const sessions = ["a", "b"].map((id) => ({
    id,
    name: id,
    lastFinishedAt: finished,
    messages: [],
  }));
  const adapter = createSdkSessionAdapter({
    getSession: async (id: string) => sessions.find((s) => s.id === id),
    getSessionList: async () => sessions,
    updateSession: async () => [],
    removeSession: async () => [],
    createSession: async () => [],
  });
  function Chat({ id, failed = false }: { id: string; failed?: boolean }) {
    const unread = useSessionAttention("agent", sessions, id);
    return (
      <div data-global-search-agent="agent" data-global-search-chat={id}>
        <output>{Array.from(unread).join(",")}</output>
        <ChatSessionTransition
          adapter={adapter}
          sessionId={id}
          error={failed ? new Error("load failed") : undefined}
        >
          {fileAnswer("Reply " + id, AgentScopeRuntimeRunStatus.Completed, id)}
        </ChatSessionTransition>
      </div>
    );
  }
  const view = render(<Chat id="a" />);
  expect(screen.getByText("a,b")).toBeVisible();
  await act(async () => {
    await adapter.api.getSession("a");
  });
  const body = () => document.querySelector('[data-quote-response="true"]')!;
  await waitFor(() => expect(observations.has(body())).toBe(true));
  const stale = observations.get(body())!;
  observations.clear();
  view.rerender(<Chat id="b" failed />);
  stale();
  await act(async () => {
    await adapter.api.getSession("b");
  });
  expect(screen.getByText("a,b")).toBeVisible();
  expect(observations.has(body())).toBe(false);
  view.rerender(<Chat id="b" />);
  await waitFor(() => expect(observations.has(body())).toBe(true));
  observations.get(body())!();
  await waitFor(() => expect(screen.getByText("a")).toBeVisible());
  expect(useSessionAttentionStore.getState().seenFinishedAt).toMatchObject({
    "agent:a": null,
    "agent:b": finished,
  });
});
