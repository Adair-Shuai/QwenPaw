import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import zh from "@/locales/zh.json";
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/common_setup";
import ChatHeaderTitle from "./index";
import styles from "./index.module.less";

const {
  mockUseChatAnywhereSessionsState,
  updateChat,
  getSessionList,
  syncSessions,
} = vi.hoisted(() => ({
  updateChat: vi.fn(),
  getSessionList: vi.fn(),
  syncSessions: vi.fn(),
  mockUseChatAnywhereSessionsState: vi.fn(),
}));

vi.mock("@agentscope-ai/chat", () => ({
  useChatAnywhereSessionsState: mockUseChatAnywhereSessionsState,
}));

vi.mock("../../../../api/modules/chat", () => ({ chatApi: { updateChat } }));
vi.mock("../../sessionApi", () => ({
  default: {
    getActiveOwner: () => "default",
    isActiveOwner: () => true,
    getSessionList,
    getEffectiveSessionId: (id: string) => id,
  },
}));
vi.mock("../../../../stores/sessionListStore", () => ({
  syncSessionsGlobal: syncSessions,
}));

async function renderChineseTitle() {
  const i18n = createInstance();
  await i18n.init({ lng: "zh", resources: { zh: { translation: zh } } });
  renderWithProviders(
    <I18nextProvider i18n={i18n}>
      <ChatHeaderTitle />
    </I18nextProvider>,
  );
}

describe("ChatHeaderTitle", () => {
  it("translates the SDK placeholder without writing a new title", async () => {
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [{ id: "sess-1", name: "New Chat" }],
      currentSessionId: "sess-1",
    });
    await renderChineseTitle();
    expect(screen.getAllByText("新对话")[0]).toBeVisible();
    expect(updateChat).not.toHaveBeenCalled();
  });
  it("displays the current session name", () => {
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [{ id: "sess-1", name: "My Chat" }],
      currentSessionId: "sess-1",
    });
    renderWithProviders(<ChatHeaderTitle />);
    expect(screen.getAllByText("My Chat")[0]).toBeInTheDocument();
  });

  it("displays the localized new chat title when session name is empty", async () => {
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [{ id: "sess-1", name: "" }],
      currentSessionId: "sess-1",
    });
    await renderChineseTitle();
    expect(screen.getAllByText("新对话")[0]).toBeInTheDocument();
  });

  it("displays the localized new chat title when no matching session exists", async () => {
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [],
      currentSessionId: null,
    });
    await renderChineseTitle();
    expect(screen.getAllByText("新对话")[0]).toBeInTheDocument();
  });

  it("displays the correct session name after switching currentSessionId", () => {
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [
        { id: "sess-1", name: "Chat A" },
        { id: "sess-2", name: "Chat B" },
      ],
      currentSessionId: "sess-2",
    });
    renderWithProviders(<ChatHeaderTitle />);
    expect(screen.getAllByText("Chat B")[0]).toBeInTheDocument();
    expect(screen.queryByText("Chat A")).not.toBeInTheDocument();
  });

  it("keeps a long session list inside the bounded dropdown", async () => {
    const user = userEvent.setup();
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: Array.from({ length: 30 }, (_, index) => ({
        id: `sess-${index}`,
        name: `Chat ${index}`,
      })),
      currentSessionId: "sess-0",
      setCurrentSessionId: vi.fn(),
    });

    renderWithProviders(<ChatHeaderTitle />);
    const trigger = screen.getByRole("button", { name: "chat.switchSession" });
    await user.click(trigger);

    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(
      (await screen.findByRole("menu")).closest(
        ".qwenpaw-dropdown, .ant-dropdown",
      ),
    ).toHaveClass(styles.sessionDropdown);
  });
});

describe("Conversation title editing", () => {
  it("saves a trimmed title to the backend and synchronizes the sidebar", async () => {
    const user = userEvent.setup();
    const list = [{ id: "chat-rename", name: "New title" }];
    updateChat.mockResolvedValue({});
    getSessionList.mockResolvedValue(list);
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [
        {
          id: "chat-rename",
          name: "Old title",
          updatedAt: "2026-09-22T08:00:00Z",
        },
      ],
      currentSessionId: "chat-rename",
    });
    renderWithProviders(<ChatHeaderTitle />);
    expect(screen.getByText("chat.lastActive")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Old title" }));
    expect(screen.queryByText("chat.lastActive")).not.toBeInTheDocument();
    const input = screen.getByRole("textbox", {
      name: "chat.contextMenu.rename",
    });
    await user.clear(input);
    await user.type(input, " New title {Enter}");
    expect(updateChat).toHaveBeenCalledWith("chat-rename", {
      name: "New title",
    });
    expect(syncSessions).toHaveBeenCalledWith(list);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByText("chat.lastActive")).toBeInTheDocument();
  });
  it("cancels with Escape without saving", async () => {
    const user = userEvent.setup();
    updateChat.mockClear();
    mockUseChatAnywhereSessionsState.mockReturnValue({
      sessions: [
        {
          id: "chat-cancel",
          name: "Keep name",
          updatedAt: "2026-09-22T08:00:00Z",
        },
      ],
      currentSessionId: "chat-cancel",
    });
    renderWithProviders(<ChatHeaderTitle />);
    await user.click(screen.getByRole("button", { name: "Keep name" }));
    expect(screen.queryByText("chat.lastActive")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox"), "changed{Escape}");
    expect(updateChat).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Keep name" }),
    ).toBeInTheDocument();
    expect(screen.getByText("chat.lastActive")).toBeInTheDocument();
  });
});

it("distinguishes duplicate titles with activity time and channel", async () => {
  mockUseChatAnywhereSessionsState.mockReturnValue({
    sessions: [
      {
        id: "sess-1",
        name: "Hi",
        updatedAt: "2026-09-21T10:15:00Z",
        channel: "console",
      },
      {
        id: "sess-2",
        name: "Hi",
        updatedAt: "2026-09-22T11:30:00Z",
        channel: "telegram",
      },
    ],
    currentSessionId: "sess-1",
  });
  renderWithProviders(<ChatHeaderTitle />);
  await userEvent.click(
    screen.getByRole("button", { name: "chat.switchSession" }),
  );
  const menu = await screen.findByRole("menu");
  expect(
    [...menu.querySelectorAll("time")].map((time) => time.dateTime),
  ).toEqual(["2026-09-21T10:15:00.000Z", "2026-09-22T11:30:00.000Z"]);
  expect(menu).toHaveTextContent("console");
  expect(menu).toHaveTextContent("telegram");
});
