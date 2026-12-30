import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { chatApi } from "../../../api/modules/chat";
import {
  ExpertMessagePreview,
  ExpertPreviewCache,
} from "./ExpertMessagePreview";
import type { AgentSummary } from "../../../api/types";
import ExpertChatNavigation, {
  type ExpertChatEntry,
} from "./ExpertChatNavigation";

const readComputedStyle = window.getComputedStyle.bind(window);
let restoreComputedStyle: (() => void) | undefined;
beforeAll(() => {
  // jsdom reports pseudo-element queries as unhandled errors even though the
  // component only needs the element's own style.
  const spy = vi
    .spyOn(window, "getComputedStyle")
    .mockImplementation((element) => readComputedStyle(element));
  restoreComputedStyle = () => spy.mockRestore();
});
afterAll(() => restoreComputedStyle?.());

vi.mock("react-i18next", () => {
  const messages: Record<string, string> = {
    "agent.status.running": "Running",
    "agent.status.starting": "Starting",
    "agent.status.pending": "Waiting",
    "agent.status.failed": "Failed",
    "expertChat.pinned": "Pinned",
    "expertChat.recent": "Recent conversations",
    "expertChat.today": "Today",
    "expertChat.yesterday": "Yesterday",
    "expertChat.earlier": "Earlier",
    "expertChat.backgroundTasks": "Background tasks",
    "expertChat.channelHistory": "Channel history",
    "expertChat.contacts": "Contacts",
  };
  return {
    useTranslation: () => ({
      t: (
        key: string,
        options?: Record<string, unknown> | string,
        fallback?: unknown,
      ) => {
        const label =
          typeof options === "string"
            ? options
            : typeof options?.defaultValue === "string"
            ? options.defaultValue
            : fallback;
        if (
          key === "expertChat.groupNameSuggestion" &&
          typeof options === "object" &&
          options?.names
        )
          return `${String(options.names)} collaboration`;
        return (
          (typeof label === "string" ? label : undefined) ??
          messages[key] ??
          key.replace(/^expertChat\./, "").replace(/^common\./, "")
        );
      },
      i18n: { language: "en" },
    }),
  };
});

vi.mock("../../../components/AgentAvatar", () => ({
  AgentAvatar: ({ id }: { id: string }) => (
    <span data-testid="agent-avatar" data-agent-id={id} />
  ),
}));

vi.mock("../../../utils/agentDisplayName", () => ({
  getAgentDisplayName: (agent: { name?: string; id: string }) =>
    agent.name ?? agent.id,
}));

vi.mock("../../../utils/ugsciStylePreference", () => ({
  useMinimaxStyle: () => false,
}));

function agent(
  id: string,
  name: string,
  description: string,
  startup_status: AgentSummary["startup_status"] = "running",
): AgentSummary {
  return {
    id,
    name,
    description,
    enabled: true,
    backend: "qwenpaw",
    workspace_dir: "/tmp/" + id,
    startup_status,
  };
}

const agents = [
  agent("default", "Default", "Coordinates the group."),
  agent("peer", "Peer", "Reviews evidence independently."),
  agent("data", "Data", "Prepares the data set.", "pending"),
];

const sessions: ExpertChatEntry[] = [
  {
    id: "group-1",
    agentId: "default",
    title: "Fracture review",
    conversationId: "group-1",
    conversationTitle: "Fracture review",
    kind: "group",
    members: ["peer", "data"],
    updatedAt: "2026-12-06T12:00:00Z",
    pinned: true,
  },
  {
    id: "direct-1",
    agentId: "peer",
    title: "Peer room",
    updatedAt: "2026-12-05T12:00:00Z",
  },
];

function renderNavigation(
  overrides: Partial<Parameters<typeof ExpertChatNavigation>[0]> = {},
) {
  const { onCreateGroup: overrideCreateGroup, ...rest } = overrides;
  const onCreateGroup =
    overrideCreateGroup ?? vi.fn().mockResolvedValue(undefined);
  const props = {
    agents,
    sessions,
    currentAgentId: "default",
    currentSessionId: null,
    onOpenSession: vi.fn(),
    onOpenContact: vi.fn(),
    ...rest,
    onCreateGroup,
  };
  render(<ExpertChatNavigation {...props} />);
  return props;
}

describe("ExpertChatNavigation", () => {
  it("opens the exact pending topic in a grouped expert row and rejects ambiguous runtime matches", async () => {
    const latest = {
      ...sessions[1],
      sessionId: "latest",
      status: "running" as const,
    };
    const earlier = {
      ...latest,
      id: "prior",
      sessionId: "root",
      updatedAt: "2026-11-01T12:00:00Z",
    };
    const request = {
      owner_agent_id: "peer",
      agent_id: "child",
      root_session_id: "root",
      request_id: "request-2",
    };
    const { onOpenSession } = renderNavigation({
      sessions: [latest, earlier, { ...sessions[0], sessionId: "root" }],
      approvals: [
        { ...request, owner_agent_id: "other", request_id: "wrong" },
        request,
      ],
    });
    fireEvent.click(screen.getByText("chat.home.status.approval"));
    await waitFor(() =>
      expect(onOpenSession).toHaveBeenCalledWith({
        ...earlier,
        approvalId: "request-2",
      }),
    );
    cleanup();
    renderNavigation({
      sessions: [latest, earlier, { ...earlier, id: "duplicate" }],
      approvals: [request],
    });
    expect(screen.queryByText("chat.home.status.approval")).toBeNull();
    expect(screen.getByText("chat.statusInProgress")).toBeVisible();
  });
  it("defers previews per starting expert without blocking ready rows or reusing another account's preview", async () => {
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe: () => void;
        constructor(notify: (rows: { isIntersecting: boolean }[]) => void) {
          this.observe = () => notify([{ isIntersecting: true }]);
        }
        disconnect() {}
      },
    );
    type Page = Awaited<ReturnType<typeof chatApi.getChatMessages>>;
    let account = "first";
    const read = vi.spyOn(chatApi, "getChatMessages").mockImplementation(
      async (_, options) =>
        ({
          messages: [
            { role: "assistant", content: account + " " + options?.agentId },
          ],
        }) as Page,
    );
    const props = {
      sessions,
      currentAgentId: "default",
      currentSessionId: null,
      onOpenSession: vi.fn(),
      onOpenContact: vi.fn(),
      onCreateGroup: vi.fn(),
    };
    const navigation = (
      status: AgentSummary["startup_status"],
      revision = 0,
    ) => (
      <ExpertChatNavigation
        {...props}
        directoryRevision={revision}
        agents={[
          { ...agents[0], startup_status: status },
          { ...agents[1], startup_status: undefined },
        ]}
      />
    );
    const view = render(navigation("pending"));
    try {
      expect(await screen.findByText("first peer")).toBeVisible();
      const row = within(screen.getByTitle(sessions[0].title));
      expect(
        row.getByText(sessions[0].title, { selector: "small" }),
      ).toBeVisible();
      view.rerender(navigation("starting"));
      expect(read).toHaveBeenCalledTimes(1);
      expect(read.mock.calls[0][1]?.agentId).toBe("peer");
      view.rerender(navigation("running"));
      expect(await row.findByText("first default")).toBeVisible();
      expect(read).toHaveBeenCalledTimes(2);
      expect(screen.getByText("first peer")).toBeVisible();

      account = "second";
      view.rerender(navigation("starting", 1));
      expect(screen.queryByText("first default")).toBeNull();
      expect(await screen.findByText("second peer")).toBeVisible();
      view.rerender(navigation("running", 1));
      expect(await screen.findByText("second default")).toBeVisible();
      expect(read).toHaveBeenCalledTimes(4);
    } finally {
      view.unmount();
      read.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it("clears a filter on Escape without interrupting composition", () => {
    renderNavigation();
    const input = screen.getByRole("textbox");
    input.focus();
    fireEvent.change(input, { target: { value: "Peer" } });
    fireEvent.keyDown(input, { key: "Escape", isComposing: true });
    expect(input).toHaveValue("Peer");
    fireEvent.keyDown(input, { key: "Escape" });
    expect(input).toHaveValue("");
    expect(input).toHaveFocus();
  });

  it.each(sessions)(
    "starts a topic in the clicked conversation $id",
    async (entry) => {
      const onNewTopic = vi.fn().mockResolvedValue(undefined);
      const { onOpenSession } = renderNavigation({ onNewTopic });
      const row = screen.getByTitle(entry.title);
      fireEvent.click(
        within(row.parentElement!).getByRole("button", {
          name: /^New topic ·/,
        }),
      );
      await waitFor(() =>
        expect(onNewTopic).toHaveBeenCalledWith("New chat", entry),
      );
      expect(onOpenSession).not.toHaveBeenCalled();
    },
  );
  it("renders group member avatars, contact presence and the group action", () => {
    renderNavigation();
    const nav = within(
      screen.getByRole("navigation", { name: "Expert chats" }),
    );
    const group = nav.getByTitle("Fracture review");
    expect(within(group).getAllByTestId("agent-avatar")).toHaveLength(3);
    expect(nav.getByText("Pinned")).toBeVisible();
    expect(nav.getByText("Recent conversations")).toBeVisible();

    fireEvent.click(nav.getByRole("button", { name: "Contacts" }));
    expect(nav.getByText("Reviews evidence independently.")).toBeVisible();
    const peer = nav.getByRole("button", { name: /Peer/ });
    expect(within(peer).getByText("Running")).toBeVisible();
    expect(
      nav.getByRole("button", { name: /Start a group chat/ }),
    ).toBeVisible();
  });

  it("creates a group from selected collaborators and a suggested name", async () => {
    const { onCreateGroup } = renderNavigation();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "New group" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("button", { name: "Create" })).toBeDisabled();
    await user.click(dialog.getByRole("checkbox", { name: /Peer/ }));
    expect(dialog.getByRole("button", { name: "Create" })).toBeDisabled();
    expect(dialog.getByRole("textbox", { name: "Group name" })).toHaveAttribute(
      "placeholder",
      "Peer collaboration",
    );
    fireEvent.change(dialog.getByRole("textbox", { name: "Group name" }), {
      target: { value: "Review group" },
    });
    await waitFor(() =>
      expect(dialog.getByRole("button", { name: "Create" })).toBeEnabled(),
    );
    await user.click(dialog.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(onCreateGroup).toHaveBeenCalledWith(
        "Review group",
        ["peer"],
        "default",
      ),
    );
  });

  it("filters the collaborator picker without losing the selected coordinator", () => {
    renderNavigation();
    fireEvent.click(screen.getByRole("button", { name: "New group" }));
    const dialog = within(screen.getByRole("dialog"));
    expect(
      document.querySelector(".ant-select-selection-item"),
    ).toHaveTextContent("Default");
    fireEvent.change(dialog.getByRole("textbox", { name: "Search experts" }), {
      target: { value: "Data" },
    });
    expect(dialog.queryByRole("checkbox", { name: /Peer/ })).toBeNull();
    expect(dialog.getByRole("checkbox", { name: /Data/ })).toBeInTheDocument();
    expect(
      document.querySelector(".ant-select-selection-item"),
    ).toHaveTextContent("Default");
    fireEvent.keyDown(dialog.getByRole("textbox", { name: "Search experts" }), {
      key: "Escape",
    });
    expect(dialog.getByRole("checkbox", { name: /Peer/ })).toBeInTheDocument();
  });
});

it("releases queued preview rows and cancels offscreen reads until visible again", async () => {
  let observe!: (entries: { isIntersecting: boolean }[]) => void;
  const disconnect = vi.fn();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(callback: typeof observe) {
        observe = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  const cache = new ExpertPreviewCache({});
  type Page = Awaited<ReturnType<typeof chatApi.getChatMessages>>;
  const page = (content: string) =>
    ({
      messages: [{ role: "assistant", content }],
    }) as Page;
  let release!: (value: Page) => void;
  const read = vi
    .spyOn(chatApi, "getChatMessages")
    .mockImplementationOnce(
      () =>
        new Promise<Page>((resolve) => {
          release = resolve;
        }),
    )
    .mockResolvedValueOnce(page("Fresh preview"));
  const view = render(
    <ExpertMessagePreview cache={cache} entry={sessions[0]} />,
  );
  try {
    expect(read).not.toHaveBeenCalled();
    observe([{ isIntersecting: true }]);
    const signal = read.mock.calls[0][1]?.signal;
    expect(signal?.aborted).toBe(false);
    const second = new AbortController();
    const waiting = cache.read(sessions[1], "second", second.signal);
    second.abort();
    await expect(waiting).resolves.toBe("");
    expect(read).toHaveBeenCalledTimes(1);
    observe([{ isIntersecting: false }]);
    expect(signal?.aborted).toBe(true);
    observe([{ isIntersecting: true }]);
    release(page("Stale preview"));
    expect(await screen.findByText("Fresh preview")).toBeVisible();
    expect(screen.queryByText("Stale preview")).toBeNull();
    expect(read).toHaveBeenCalledTimes(2);
    expect(disconnect).toHaveBeenCalled();
  } finally {
    view.unmount();
    read.mockRestore();
    vi.unstubAllGlobals();
  }
});
