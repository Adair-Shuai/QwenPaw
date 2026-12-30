import { renderWithProviders } from "@/test/common_setup";
import { ConfigProvider } from "antd";
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceQuoteProvider } from "./workspaceQuotes";
import { useWorkspaceSideChat } from "./useWorkspaceSideChat";
import WorkspaceSelection from "./WorkspaceSelection";
import { chatApi } from "../../api/modules/chat";
import { getDraftStorageKey } from "../../pages/Chat/chatInputDraft";
import { AnswerQuoteComposer } from "../../pages/Chat/components/AnswerQuoteComposer";
import { readAnswerQuotes } from "../../pages/Chat/answerQuotes";
import { OPEN_FILE_PREVIEW_EVENT } from "./openFilePreview";
import FilesDrawer from "./FilesDrawer";
import ChatFilesLayout from "../../pages/Chat/components/ChatFilesLayout";
import chatStyles from "../../pages/Chat/index.module.less";
import workbenchStyles from "./WorkbenchTabs.module.less";
import { documentPreviewLoaders } from "../../components/Workspace/renderers/documentPreviewLoaders";
import { useFilesSurfaceStore } from "../../stores/filesSurfaceStore";
import { filesWorkspaceScopeKey } from "./filesWorkspaceScope";
import { notifyProjectDirectoryChanged } from "../project-directory/projectDirectoryChangeEvent";
import { useWorkbenchTabsStore } from "./workbenchTabsStore";
import i18n from "../../i18n";
import { filesDrawerReducer } from "./filesDrawerState";
import { workspaceApi } from "../../api/modules/workspace";
import { agentsApi } from "../../api/modules/agents";
import type { FileTarget } from "./types";
import { useBackgroundTasksStore } from "../../stores/backgroundTasksStore";
import { useCodingTabsStore } from "../../stores/codingTabsStore";
import type { FilesDrawerState } from "./types";
import { cloneElement, createRef, useEffect, useReducer } from "react";
import { slotRegistry } from "../../plugins/registry/store";
import { ThemeProvider, useTheme } from "../../contexts/ThemeContext";
import { PAGE_STYLES } from "../../utils/pageStyle";
import { downloadFileFromUrl } from "../../utils/downloadFileFromUrl";
import {
  turnFilesApi,
  type TurnFileManifest,
} from "../../api/modules/turnFiles";
import { turnFileTarget } from "./turnFileTarget";

const nativeFiles = vi.hoisted(() => ({
  open: vi.fn().mockResolvedValue(undefined),
  reveal: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("./deliveryFileNative", async (original) => ({
  ...(await original<typeof import("./deliveryFileNative")>()),
  isDeliveryNativeAvailable: () => true,
  listDeliveryApplications: vi.fn(async () => ({
    applications: [
      { id: "default", name: "System Viewer", isDefault: true },
      { id: "other", name: "Other Viewer", isDefault: false },
    ],
    canOpenDefault: true,
    canChooseApplication: true,
  })),
  openDeliveryFile: nativeFiles.open,
  revealDeliveryFile: nativeFiles.reveal,
}));

vi.mock("../../monacoSetup", () => ({}));
vi.mock("@monaco-editor/react", () => ({
  default: ({
    value,
    language,
    options,
    onChange,
    keepCurrentModel,
  }: {
    value: string;
    language?: string;
    options?: { readOnly?: boolean };
    keepCurrentModel?: boolean;
    onChange?: (value: string) => void;
  }) => (
    <textarea
      data-testid="monaco-editor"
      aria-label="Code editor"
      data-language={language}
      data-preserve-model={String(Boolean(keepCurrentModel))}
      readOnly={options?.readOnly}
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    />
  ),
  DiffEditor: () => <div />,
}));
vi.mock("../../hooks/useWorkspaceWatch", () => ({
  useWorkspaceWatch: vi.fn(),
}));
vi.mock("./FilesNavigator", () => ({
  default: () => <div data-testid="file-navigator">File navigator</div>,
}));

const clipboardMocks = vi.hoisted(() => ({
  copyText: vi.fn().mockResolvedValue(undefined),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock("../../utils/clipboard", () => ({
  copyText: clipboardMocks.copyText,
}));

vi.mock("../../hooks/useAppMessage", () => ({
  useAppMessage: () => ({
    message: {
      error: clipboardMocks.error,
      success: clipboardMocks.success,
    },
  }),
}));

vi.mock("../../api/modules/workspace", () => ({
  workspaceApi: {
    listDirectory: vi.fn().mockResolvedValue({
      directory: "output",
      entries: [
        {
          name: "report.docx",
          path: "output/report.docx",
          kind: "file",
          size: 42,
          modified_at: "",
          preview_kind: "binary",
        },
      ],
      next_cursor: null,
      has_more: false,
    }),
    getFileMetadata: vi.fn().mockResolvedValue({
      path: "hello.txt",
      size: 5,
      modified_at: "",
      preview_kind: "text",
      etag: "etag",
    }),
    loadFileText: vi.fn().mockResolvedValue({
      content: "hello",
      etag: "etag",
    }),
    getFileDownloadUrl: vi.fn((path: string) => `/api/files/download/${path}`),
    saveFileContent: vi.fn().mockResolvedValue({ etag: "saved-etag" }),
    loadFile: vi.fn().mockResolvedValue({
      content: "profile content",
    }),
    loadDailyMemory: vi.fn().mockResolvedValue({ content: "memory content" }),
    loadMemoryFile: vi.fn().mockResolvedValue({ content: "memory content" }),
    revealInFileManager: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("../../utils/downloadFileFromUrl", () => ({
  downloadFileFromUrl: vi.fn(),
}));

async function findHtmlFrame(title: string) {
  return waitFor(
    () => {
      const frame = screen
        .queryAllByTitle(title)
        .find((element) => element.tagName === "IFRAME");
      expect(frame).toBeVisible();
      return frame!;
    },
    { timeout: 12_000 },
  );
}

describe("FilesDrawer", () => {
  beforeEach(() => {
    useWorkbenchTabsStore.setState({ scopes: {} });
    vi.spyOn(agentsApi, "getAgent").mockResolvedValue({
      id: "default",
      name: "Default",
      running: { memory_manager_backend: "remelight" },
    });
    useCodingTabsStore.setState({
      tabsByAgent: {},
      activeTabByAgent: {},
      diffsByAgent: {},
    });
    vi.mocked(workspaceApi.loadFileText)
      .mockReset()
      .mockResolvedValue({ content: "hello", etag: "etag" });
  });
  const interactionScope = {
    kind: "session" as const,
    agentId: "default",
    sessionId: "interactions",
  };

  it("opens and closes the session workspace without rerendering the chat transcript", async () => {
    const scope = { ...interactionScope, sessionId: "render-isolation" };
    const scopeKey = filesWorkspaceScopeKey(scope);
    const dispatch = (event: Parameters<typeof filesDrawerReducer>[1]) =>
      useFilesSurfaceStore.getState().dispatchSession(scopeKey, event);
    const Transcript = vi.fn(() => <textarea aria-label="Message draft" />);
    renderWithProviders(
      <ChatFilesLayout
        scope={scope}
        scopeKey={scopeKey}
        transitioning={false}
        dispatch={dispatch}
      >
        <Transcript />
      </ChatFilesLayout>,
    );
    const renders = Transcript.mock.calls.length;
    const trigger = screen.getByRole("button", {
      name: i18n.t("files.openWorkspace"),
    });
    const draft = screen.getByRole("textbox", { name: "Message draft" });
    fireEvent.change(draft, { target: { value: "keep my draft" } });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    await screen.findByTestId("file-navigator", {}, { timeout: 12_000 });
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("region", {
        name: i18n.t("workbench.tabs.workspace"),
      }),
    ).toBeNull();
    expect(screen.getByRole("textbox", { name: "Message draft" })).toBe(draft);
    expect(draft).toHaveValue("keep my draft");
    expect(Transcript).toHaveBeenCalledTimes(renders);
  });

  it("collapses the chat workspace only when closing a file leaves no other tabs", async () => {
    const scope = { ...interactionScope, sessionId: "last-side-file" };
    const scopeKey = filesWorkspaceScopeKey(scope);
    const dispatch = (event: Parameters<typeof filesDrawerReducer>[1]) =>
      useFilesSurfaceStore.getState().dispatchSession(scopeKey, event);
    renderWithProviders(
      <ChatFilesLayout
        scope={scope}
        scopeKey={scopeKey}
        transitioning={false}
        dispatch={dispatch}
      >
        <div />
      </ChatFilesLayout>,
    );
    const toggle = screen.getByRole("button", {
      name: i18n.t("files.openWorkspace"),
    });
    const closeFile = (name: string) =>
      fireEvent.click(
        screen.getByRole("button", {
          name: `${i18n.t("workbench.tabs.close")} ${name}`,
        }),
      );
    for (const path of ["first.txt", "second.txt"]) {
      act(() =>
        dispatch({
          type: "OPEN_PREVIEW",
          target: { source: "workspace", path },
          trigger: toggle,
        }),
      );
      await screen.findByRole("tab", { name: new RegExp(path) });
    }
    closeFile("second.txt");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("tab", { name: /first.txt/ })).toBeVisible();
    closeFile("first.txt");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("region", {
        name: i18n.t("workbench.tabs.workspace"),
      }),
    ).not.toBeInTheDocument();

    fireEvent.click(toggle);
    const recent = screen.getByRole("region", {
      name: i18n.t("workbench.empty.recent"),
    });
    fireEvent.click(within(recent).getByRole("button", { name: /first.txt/ }));
    await screen.findByRole("tab", { name: /first.txt/ });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );
    closeFile("first.txt");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("tab")).toBeVisible();
  });

  it("switches a narrow workbench to an overlay and restores its split width", () => {
    const scope = { ...interactionScope, sessionId: "narrow-workbench" };
    const scopeKey = filesWorkspaceScopeKey(scope);
    const dispatch = (event: Parameters<typeof filesDrawerReducer>[1]) =>
      useFilesSurfaceStore.getState().dispatchSession(scopeKey, event);
    const observed = new Map<Element, () => void>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        private readonly measure: () => void;
        constructor(measure: () => void) {
          this.measure = measure;
        }
        observe(element: Element) {
          observed.set(element, this.measure);
        }
        unobserve() {}
        disconnect() {}
      },
    );
    const widthKey = "qwenpaw-files-workspace-width:dual-sidebar";
    localStorage.setItem(widthKey, "600");
    try {
      const { unmount } = renderWithProviders(
        <ChatFilesLayout
          data-testid="chat-files-layout"
          scope={scope}
          scopeKey={scopeKey}
          transitioning={false}
          dispatch={dispatch}
        >
          <div className={chatStyles.chatMainArea} data-testid="chat-main" />
        </ChatFilesLayout>,
      );
      const root = screen.getByTestId("chat-files-layout");
      const chat = screen.getByTestId("chat-main");
      let rootWidth = 1300;
      vi.spyOn(root, "clientWidth", "get").mockImplementation(() => rootWidth);
      vi.spyOn(chat, "offsetLeft", "get").mockReturnValue(200);
      act(() => observed.get(root)!());
      act(() => dispatch({ type: "OPEN_WORKSPACE", trigger: null }));
      const drawer = screen.getByRole("region", {
        name: i18n.t("workbench.tabs.workspace"),
      });
      const resizeHandle = () =>
        screen.queryByRole("separator", { name: i18n.t("files.resize") });
      expect(drawer).toHaveStyle({ width: "600px", maxWidth: "680px" });
      vi.spyOn(drawer, "offsetWidth", "get").mockReturnValue(600);
      fireEvent.pointerDown(resizeHandle()!, { clientX: 500 });
      fireEvent.pointerMove(window, { clientX: 455 });
      expect(drawer).toHaveStyle({ width: "645px" });

      rootWidth = 1000;
      act(() => observed.get(root)!());
      expect(root).toHaveClass(chatStyles.filesDockedOverlay);
      expect(resizeHandle()).not.toBeInTheDocument();
      expect(drawer).not.toHaveAttribute("data-workbench-resizing");
      fireEvent.pointerUp(window);
      expect(localStorage.getItem(widthKey)).toBe("600");

      rootWidth = 1300;
      act(() => observed.get(root)!());
      expect(root).not.toHaveClass(chatStyles.filesDockedOverlay);
      expect(resizeHandle()).toBeInTheDocument();
      expect(
        screen.getByRole("region", {
          name: i18n.t("workbench.tabs.workspace"),
        }),
      ).toBe(drawer);
      expect(drawer).toHaveStyle({ width: "600px", maxWidth: "680px" });
      unmount();
    } finally {
      localStorage.removeItem(widthKey);
      vi.unstubAllGlobals();
    }
  });

  it("keeps seven labelled side activities and docked controls available with an empty workspace", async () => {
    const dispatch = vi.fn();
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={dispatch}
        scope={{ ...interactionScope, sessionId: "layout-empty" }}
      />,
    );
    await screen.findByTestId("file-navigator", {}, { timeout: 12_000 });
    const rail = screen.getByRole("navigation", {
      name: i18n.t("workbench.activities"),
    });
    const activities = [
      "files",
      "interactions",
      "browser",
      "terminal",
      "review",
      "agents",
      "genui",
      "compute",
      "simulation",
    ];
    expect(within(rail).getAllByRole("button")).toHaveLength(9);
    for (const activity of activities) {
      const name = i18n.t(`workbench.activity.${activity}`);
      const button = within(rail).getByRole("button", { name });
      expect(button).toHaveTextContent(
        i18n.t(`workbench.activityShort.${activity}`),
      );
      expect(button).toHaveAttribute("title", name);
    }
    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    const bar = drawer.querySelector<HTMLElement>("[data-workbench-tabbar]")!;
    const collapse = within(bar).getByRole("button", {
      name: i18n.t("files.collapseWorkspace"),
    });
    const buttons = bar.querySelectorAll("button");
    expect(buttons[buttons.length - 1]).toBe(collapse);
    expect(
      within(bar).queryByRole("button", { name: i18n.t("common.close") }),
    ).toBeNull();
    fireEvent.click(collapse);
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
  });

  it("exposes its DOM element to the open and close animation container", () => {
    const ref = createRef<HTMLElement>();
    renderWithProviders(
      <FilesDrawer
        ref={ref}
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    expect(ref.current).toBe(
      screen.getByRole("region", { name: i18n.t("workbench.tabs.workspace") }),
    );
  });

  it("opens Markdown relatives in the same preview root", async () => {
    vi.mocked(workspaceApi.loadFileText).mockResolvedValue({
      content: "[next](./b.md)",
      etag: "v1",
    });
    const dispatch = vi.fn();
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "preview",
          target: {
            source: "workspace",
            root: "workspace",
            path: "docs/a.md",
          },
          trigger: null,
        }}
        dispatch={dispatch}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
          chatId: "chat-1",
        }}
      />,
    );
    await act(async () => {
      await documentPreviewLoaders.markdown();
    });
    fireEvent.click(
      await screen.findByRole("link", { name: "next" }, { timeout: 12_000 }),
    );
    await waitFor(() =>
      expect(
        useCodingTabsStore.getState().tabsByAgent["session:default:session-1"],
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            displayPath: "docs/b.md",
            workspaceRoot: "workspace",
          }),
        ]),
      ),
    );
  });

  it.each(["Escape", "close button"])(
    "restores the original trigger after Markdown navigation and %s",
    async (closeMethod) => {
      vi.mocked(workspaceApi.loadFileText).mockImplementation(async (path) => ({
        content: path === "docs/a.md" ? "[next](./b.md)" : "# Linked document",
        etag: "v1",
      }));
      const user = userEvent.setup();

      function PreviewHarness() {
        const [state, dispatch] = useReducer(filesDrawerReducer, {
          kind: "closed",
        });
        return (
          <>
            <button
              type="button"
              onClick={(event) =>
                dispatch({
                  type: "OPEN_PREVIEW",
                  target: {
                    source: "workspace",
                    root: "workspace",
                    path: "docs/a.md",
                  },
                  trigger: event.currentTarget,
                })
              }
            >
              Open preview
            </button>
            {state.kind !== "closed" && (
              <FilesDrawer
                state={state}
                dispatch={dispatch}
                scope={{
                  kind: "session",
                  agentId: "default",
                  sessionId: "session-1",
                  chatId: "chat-1",
                }}
              />
            )}
          </>
        );
      }

      renderWithProviders(<PreviewHarness />);
      const trigger = screen.getByRole("button", { name: "Open preview" });
      await user.click(trigger);
      await user.click(
        await screen.findByRole("link", { name: "next" }, { timeout: 12_000 }),
      );
      expect(
        await screen.findByRole("heading", { name: "Linked document" }),
      ).toBeInTheDocument();

      if (closeMethod === "Escape") {
        await user.keyboard("{Escape}");
      } else {
        await user.click(
          screen.getByRole("button", {
            name: i18n.t("files.collapseWorkspace"),
          }),
        );
      }

      await waitFor(() => expect(trigger).toHaveFocus());
      expect(screen.queryByRole("region")).not.toBeInTheDocument();
    },
  );

  it("collapses a header-opened workspace using the actual active file", async () => {
    const target: FileTarget = {
      source: "workspace",
      path: "selected.txt",
      root: "project",
    };
    useCodingTabsStore.getState().openTab("session:default:interactions", {
      ...target,
      workspaceRoot: target.root,
      content: "kept",
      dirty: true,
    });
    useCodingTabsStore
      .getState()
      .setActiveTab("session:default:interactions", target.path);
    const dispatch = vi.fn();
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={dispatch}
        scope={interactionScope}
      />,
    );
    await screen.findByRole(
      "tab",
      { name: /selected.txt/ },
      { timeout: 10000 },
    );
    fireEvent.click(
      await screen.findByRole("button", { name: i18n.t("delivery.fileMenu") }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: /backToPreview|返回预览|Back to Preview/i,
      }),
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: "COLLAPSE_TO_PREVIEW",
      target: expect.objectContaining(target),
    });
  });

  it("does not close for Escape in chat, inputs, composition or a child overlay", async () => {
    const dispatch = vi.fn();
    renderWithProviders(
      <>
        <textarea aria-label="Chat input" />
        <FilesDrawer
          state={{ kind: "workspace", trigger: null }}
          dispatch={dispatch}
          scope={interactionScope}
        />
      </>,
    );
    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Chat input" }), {
      key: "Escape",
    });
    fireEvent.keyDown(drawer, { key: "Escape", isComposing: true });
    const consumed = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    consumed.preventDefault();
    fireEvent(drawer, consumed);
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    fireEvent.keyDown(
      screen.getByRole("textbox", { name: /浏览器地址|Browser address/ }),
      { key: "Escape" },
    );
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.keyDown(drawer, { key: "Escape" });
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
  });

  it("does not move focus when a second file is requested", async () => {
    const dispatch = vi.fn();
    const { rerender } = renderWithProviders(
      <>
        <textarea aria-label="Chat input" />
        <FilesDrawer
          state={{
            kind: "preview",
            target: { source: "workspace", path: "one.txt" },
            trigger: null,
          }}
          dispatch={dispatch}
          scope={interactionScope}
        />
      </>,
    );
    await screen.findByRole("tab", { name: /one.txt/ });
    screen.getByRole("textbox", { name: "Chat input" }).focus();
    rerender(
      <>
        <textarea aria-label="Chat input" />
        <FilesDrawer
          state={{
            kind: "preview",
            target: { source: "workspace", path: "two.txt" },
            trigger: null,
          }}
          dispatch={dispatch}
          scope={interactionScope}
        />
      </>,
    );
    await screen.findByRole("tab", { name: /two.txt/ });
    expect(screen.getByRole("textbox", { name: "Chat input" })).toHaveFocus();
  });

  it("keeps an explicit compute request visible while file tabs hydrate", async () => {
    useCodingTabsStore.getState().openTab("session:default:interactions", {
      path: "restored.txt",
      source: "workspace",
      content: "",
      dirty: false,
    });
    useCodingTabsStore
      .getState()
      .setActiveTab("session:default:interactions", "restored.txt");
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", mode: "compute", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await waitFor(() => expect(workspaceApi.loadFileText).toHaveBeenCalled());
    expect(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.compute"),
      }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("replaces the current tool immediately when a file is opened", async () => {
    const scope = interactionScope;
    const dispatch = vi.fn();
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    vi.mocked(workspaceApi.loadFileText).mockImplementationOnce(
      () => new Promise(() => {}),
    );
    rerender(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: { source: "workspace", path: "slow.txt" },
          trigger: null,
        }}
        dispatch={dispatch}
        scope={scope}
      />,
    );
    expect(
      screen.getByRole("button", { name: i18n.t("workbench.activity.files") }),
    ).toHaveAttribute("aria-pressed", "true");
    await waitFor(() =>
      expect(workspaceApi.loadFileText).toHaveBeenCalledWith(
        "slow.txt",
        undefined,
        undefined,
        undefined,
      ),
    );
  });

  it("does not carry a previous session's active file into an empty workspace", async () => {
    const dispatch = vi.fn();
    const state: Exclude<FilesDrawerState, { kind: "closed" }> = {
      kind: "workspace",
      target: { source: "workspace", path: "only-a.txt" },
      trigger: null,
    };
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={state}
        dispatch={dispatch}
        scope={interactionScope}
      />,
    );
    await screen.findByRole("tab", { name: /only-a.txt/ });
    rerender(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={dispatch}
        scope={{ ...interactionScope, sessionId: "another-session" }}
      />,
    );
    expect(
      screen.queryByRole("tab", { name: /only-a.txt/ }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("only-a.txt")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: /backToPreview|返回预览|Back to Preview/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("clears closed file actions instead of falling back to the opening request", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "preview",
          target: { source: "workspace", path: "closed.txt" },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByRole("tab", { name: /closed.txt/ });
    fireEvent.click(
      screen.getByRole("button", { name: /(?:close|关闭).*closed.txt/i }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("tab", { name: /closed.txt/ }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("button", { name: /closed.txt/ })).toBeVisible();
    expect(
      screen.queryByRole("button", {
        name: /mentionInChat|在聊天中引用|Mention in chat/i,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /expandWorkspace|展开工作区|Expand workspace/i,
      }),
    ).toBeEnabled();
  });

  it("retains browser history, address drafts and the iframe across tool switches", async () => {
    const props = {
      state: { kind: "workspace" as const, trigger: null },
      dispatch: vi.fn(),
      scope: interactionScope,
    };
    const { rerender } = renderWithProviders(<FilesDrawer {...props} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    const address = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    for (const url of [
      "https://example.com/first",
      "https://example.com/second",
    ]) {
      fireEvent.change(address, { target: { value: url } });
      fireEvent.keyDown(address, { key: "Enter" });
    }
    const frame = screen.getByTitle(/工作台浏览器|Workbench browser/);
    fireEvent.change(address, { target: { value: "unfinished address" } });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.activity.files") }),
    );
    expect(frame).not.toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    expect(screen.getByTitle(/工作台浏览器|Workbench browser/)).toBe(frame);
    expect(address).toHaveValue("unfinished address");
    fireEvent.click(screen.getByRole("button", { name: /^(后退|Back)$/ }));
    expect(screen.getByTitle(/工作台浏览器|Workbench browser/)).toHaveAttribute(
      "src",
      "https://example.com/first",
    );
    rerender(
      <FilesDrawer
        {...props}
        scope={{ ...interactionScope, sessionId: "other-browser-session" }}
      />,
    );
    expect(frame).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    expect(
      screen.getByRole("button", { name: /^(后退|Back)$/ }),
    ).toBeDisabled();
  });

  it("retains unsaved edits across closing and reopening the workspace", async () => {
    const props = {
      state: {
        kind: "preview" as const,
        target: { source: "workspace" as const, path: "draft.py" },
        trigger: null,
      },
      scope: interactionScope,
      dispatch: vi.fn(),
    };
    const { rerender } = renderWithProviders(<FilesDrawer {...props} />);
    await screen.findByTestId("monaco-editor");
    fireEvent.click(
      screen.getByRole("button", { name: /^(Edit|编辑|files\.edit)$/i }),
    );
    fireEvent.change(screen.getByTestId("monaco-editor"), {
      target: { value: "unsaved draft" },
    });
    rerender(<></>);
    rerender(<FilesDrawer {...props} />);
    expect(await screen.findByTestId("monaco-editor")).toHaveValue(
      "unsaved draft",
    );
  });

  it("restores per-style file widths without replacing the active editor or its unsaved draft", async () => {
    localStorage.setItem("qwenpaw-page-style", "classic");
    localStorage.setItem("qwenpaw-files-preview-width", "480");
    localStorage.setItem("qwenpaw-files-preview-width:deepseek", "600");
    function Controls() {
      const { setPageStyle } = useTheme();
      return (
        <>
          {PAGE_STYLES.map(({ id }) => (
            <button key={id} onClick={() => setPageStyle(id)}>
              {id}
            </button>
          ))}
        </>
      );
    }
    renderWithProviders(
      <ThemeProvider syncRemote={false}>
        <Controls />
        <FilesDrawer
          state={{
            kind: "preview",
            target: { source: "workspace", path: "draft.py" },
            trigger: null,
          }}
          dispatch={vi.fn()}
          scope={interactionScope}
        />
      </ThemeProvider>,
    );
    await screen.findByTestId("monaco-editor");
    fireEvent.click(
      screen.getByRole("button", { name: /^(Edit|编辑|files\.edit)$/i }),
    );
    const editing = screen.getByTestId("monaco-editor");
    fireEvent.change(editing, {
      target: { value: "style-independent unsaved draft" },
    });
    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    expect(drawer).toHaveStyle({ width: "480px" });
    fireEvent.click(screen.getByRole("button", { name: "deepseek" }));
    expect(drawer).toHaveStyle({ width: "600px" });
    fireEvent.click(screen.getByRole("button", { name: "classic" }));
    expect(drawer).toHaveStyle({ width: "480px" });
    expect(screen.getByTestId("monaco-editor")).toBe(editing);
    expect(editing).toHaveValue("style-independent unsaved draft");
  });

  it("keeps native files usable after a compute plugin is removed", async () => {
    const registration = slotRegistry.fill(
      "workspace-test",
      "chat.workbench.compute",
      () => <div>Registered computation</div>,
    );
    try {
      renderWithProviders(
        <FilesDrawer
          scope={interactionScope}
          dispatch={vi.fn()}
          state={{ kind: "workspace", mode: "compute", trigger: null }}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText("Registered computation")).toBeVisible(),
      );
      act(() => registration.dispose());
      expect(
        screen.queryByText("Registered computation"),
      ).not.toBeInTheDocument();
      expect(screen.getByText(/暂无推导记录/)).toBeVisible();
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.activity.files"),
        }),
      );
      expect(await screen.findByTestId("file-navigator")).toBeVisible();
    } finally {
      act(() => registration.dispose());
    }
  });

  it("releases the simulation view on hide and reflects provider removal", async () => {
    const namespace = ((
      window as unknown as {
        QwenPaw?: { runCenter?: { SimulationMonitor?: () => React.ReactNode } };
      }
    ).QwenPaw ??= {});
    const previous = namespace.runCenter;
    const released = vi.fn();
    function Monitor() {
      useEffect(() => released, []);
      return <div>Live simulation view</div>;
    }
    namespace.runCenter = { SimulationMonitor: Monitor };
    try {
      renderWithProviders(
        <FilesDrawer
          scope={interactionScope}
          dispatch={vi.fn()}
          state={{
            kind: "workspace",
            mode: "simulation",
            simulationRunId: "sim_smoke",
            trigger: null,
          }}
        />,
      );
      await waitFor(() =>
        expect(screen.getByText("Live simulation view")).toBeVisible(),
      );
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.activity.files"),
        }),
      );
      expect(released).toHaveBeenCalledOnce();
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.activity.simulation"),
        }),
      );
      await waitFor(() =>
        expect(screen.getByText("Live simulation view")).toBeVisible(),
      );
      act(() => {
        delete namespace.runCenter;
        window.dispatchEvent(new Event("qwenpaw:simulation-monitor-ready"));
      });
      expect(
        screen.queryByText("Live simulation view"),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("尚未加载");
      expect(released).toHaveBeenCalledTimes(2);
    } finally {
      namespace.runCenter = previous;
    }
  });

  it("shows native file size and keeps expansion available after a load failure", async () => {
    const { rerender } = renderWithProviders(
      <FilesDrawer
        scope={interactionScope}
        dispatch={vi.fn()}
        state={{
          kind: "preview",
          target: { source: "workspace", path: "size.txt" },
          trigger: null,
        }}
      />,
    );
    await screen.findByRole("tab", { name: /size.txt/ });
    await waitFor(() =>
      expect(
        screen.getByText(/(?:预览|Preview).*5.*(?:字节|bytes)/i),
      ).toBeVisible(),
    );
    vi.mocked(workspaceApi.loadFileText).mockRejectedValueOnce(
      new Error("missing"),
    );
    rerender(
      <FilesDrawer
        scope={{ ...interactionScope, sessionId: "missing" }}
        dispatch={vi.fn()}
        state={{
          kind: "preview",
          target: { source: "workspace", path: "missing.txt" },
          trigger: null,
        }}
      />,
    );
    await screen.findByRole("alert");
    expect(
      screen.getByRole("button", {
        name: /expandWorkspace|展开工作区|Expand workspace/i,
      }),
    ).toBeEnabled();
  });

  it("restores focus to its connected opener when closed", async () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    try {
      const dispatch = vi.fn();
      renderWithProviders(
        <FilesDrawer
          state={{ kind: "workspace", trigger }}
          dispatch={dispatch}
          scope={interactionScope}
        />,
      );
      fireEvent.click(
        screen.getByRole("button", { name: i18n.t("files.collapseWorkspace") }),
      );
      await waitFor(() => expect(trigger).toHaveFocus());
      expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
    } finally {
      trigger.remove();
    }
  });

  it("removes global pointer listeners when closed during resizing", async () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    fireEvent.pointerDown(screen.getByRole("separator"), { clientX: 500 });
    unmount();
    expect(remove).toHaveBeenCalledWith("pointermove", expect.any(Function));
    expect(remove).toHaveBeenCalledWith("pointerup", expect.any(Function));
    act(() => {
      fireEvent.pointerMove(window, { clientX: 200 });
    });
    expect(localStorage.getItem("qwenpaw-files-workspace-width")).toBeNull();
  });
  // Keep this at the drawer boundary: replacing FilesWorkspace with a single
  // preview must fail even if TabbedEditor's own unit tests still pass.
  it.each([
    ["example.py", "python"],
    ["example.ts", "typescript"],
    ["example.js", "javascript"],
  ])(
    "uses the built-in code surface and preserves edits across preview toggles: %s",
    async (path, language) => {
      renderWithProviders(
        <FilesDrawer
          state={{
            kind: "preview",
            target: { source: "workspace", path, root: "project" },
            trigger: null,
          }}
          dispatch={vi.fn()}
          scope={{
            kind: "session",
            agentId: "default",
            sessionId: "code-session",
          }}
        />,
      );
      await waitFor(() =>
        expect(screen.getByTestId("monaco-editor")).toHaveAttribute("readonly"),
      );
      const preview = screen.getByTestId("monaco-editor");
      expect(preview).toHaveAttribute("readonly");
      expect(preview).toHaveAttribute("data-language", language);
      expect(preview).toHaveValue("hello");
      fireEvent.click(
        screen.getByRole("button", { name: /^(Edit|编辑|files\.edit)$/i }),
      );
      const editor = await screen.findByTestId("monaco-editor");
      expect(editor).not.toHaveAttribute("readonly");
      fireEvent.change(editor, { target: { value: "updated code" } });
      fireEvent.click(
        screen.getByRole("button", {
          name: /^(Preview|预览|files\.preview)$/i,
        }),
      );
      await waitFor(() =>
        expect(screen.getByTestId("monaco-editor")).toHaveAttribute("readonly"),
      );
      expect(screen.getByTestId("monaco-editor")).toHaveValue("updated code");
      fireEvent.click(
        screen.getByRole("button", { name: /^(Edit|编辑|files\.edit)$/i }),
      );
      expect(screen.getByTestId("monaco-editor")).toHaveValue("updated code");
    },
  );

  it("retains file tabs across preview expansion and reveals the active file", async () => {
    const dispatch = vi.fn();
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "tabs-session",
      chatId: "tabs-chat",
    };
    const first = {
      source: "workspace" as const,
      path: "first.txt",
      root: "project" as const,
    };
    const second = { ...first, path: "second.txt" };
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={{ kind: "preview", target: first, trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );
    await screen.findByRole("tab", { name: /first.txt/ });
    expect(screen.queryByTestId("file-navigator")).not.toBeInTheDocument();
    rerender(
      <FilesDrawer
        state={{ kind: "preview", target: second, trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );
    await screen.findByRole("tab", { name: /second.txt/ });
    expect(screen.getByRole("tab", { name: /first.txt/ })).toBeInTheDocument();
    rerender(
      <FilesDrawer
        state={{ kind: "workspace", target: second, trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );
    await screen.findByTestId("file-navigator");
    fireEvent.click(screen.getByRole("tab", { name: /first.txt/ }));
    rerender(
      <FilesDrawer
        state={{ kind: "preview", target: second, trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );
    expect(screen.getByRole("tab", { name: /first.txt/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("tab", { name: /second.txt/ })).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.activity.files") }),
    );
    expect(screen.getByRole("tab", { name: /first.txt/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      screen.queryByRole("button", {
        name: i18n.t("workspace.revealInFileManager"),
      }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("delivery.fileMenu") }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: i18n.t("workspace.revealInFileManager"),
      }),
    );
    await waitFor(() =>
      expect(workspaceApi.revealInFileManager).toHaveBeenCalledWith(
        "first.txt",
        "tabs-chat",
        "project",
        undefined,
        "default",
      ),
    );
  });

  beforeEach(() => {
    useCodingTabsStore.setState({
      tabsByAgent: {},
      activeTabByAgent: {},
      diffsByAgent: {},
    });
    vi.clearAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useBackgroundTasksStore.setState({ tasks: [] });
  });

  it("shows the backend session's agent trace in the right workbench", async () => {
    useBackgroundTasksStore.getState().addTask(
      {
        sessionId: "backend-session",
        toolCallId: "agent-call",
        toolName: "Agent · research",
        agentId: "research",
        taskSummary: "研究报告",
        startTime: Date.now(),
      },
      { kind: "agent" },
    );
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "local-session",
        }}
        runtimeSessionId="backend-session"
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.activity.agents") }),
    );
    expect((await screen.findAllByText("研究报告")).length).toBeGreaterThan(0);
  });

  it("copies the complete text file content", async () => {
    clipboardMocks.copyText.mockClear();
    clipboardMocks.success.mockClear();
    const user = userEvent.setup();

    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "preview",
          target: {
            source: "workspace",
            path: "hello.txt",
            root: "project",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
        }}
      />,
    );

    const copyButton = await screen.findByRole("button", {
      name: /copy|复制/i,
    });
    const downloadButton = screen.getByRole("button", {
      name: /download|下载/i,
    });

    expect(
      copyButton.compareDocumentPosition(downloadButton) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await user.click(copyButton);

    await waitFor(() => {
      expect(clipboardMocks.copyText).toHaveBeenCalledWith("hello");
      expect(clipboardMocks.success).toHaveBeenCalled();
    });
  });

  it("does not repeat the Workspace label in the expanded header", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "hello.txt",
            root: "project",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
        }}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /hello.txt/ })).toBeVisible(),
    );
    expect(await screen.findByTestId("file-navigator")).toBeInTheDocument();
    expect(
      screen.queryByText((content) =>
        ["工作区", "Workspace", "files.workspace"].includes(content),
      ),
    ).not.toBeInTheDocument();
  });

  it("restores the directory navigator in expanded workspace", async () => {
    const dispatch = vi.fn();
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={dispatch}
        scope={{ kind: "session", agentId: "default", sessionId: "session-1" }}
      />,
    );

    expect(await screen.findByTestId("file-navigator")).toBeInTheDocument();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("adds a clickable draft reference for a spaced path and keeps Preview open", async () => {
    const dispatch = vi.fn();
    const user = userEvent.setup();
    const draftKey = crypto.randomUUID();
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "session-1",
    };
    const target: FileTarget = {
      source: "workspace",
      path: "output/结果 图.txt",
      root: "workspace",
    };
    renderWithProviders(
      <WorkspaceQuoteProvider scope={scope} draftKey={draftKey} enabled>
        <div className="sender">
          <textarea aria-label="Question draft" defaultValue="Please review" />
        </div>
        <AnswerQuoteComposer
          scope={draftKey}
          rootRef={createRef<HTMLDivElement>()}
          enabled
        />
        <FilesDrawer
          state={{
            kind: "preview",
            target,
            trigger: null,
          }}
          dispatch={dispatch}
          scope={scope}
        />
      </WorkspaceQuoteProvider>,
    );

    const mention = await screen.findByRole(
      "button",
      { name: /mentionInChat|Mention in Chat|在聊天中引用/i },
      { timeout: 12_000 },
    );
    await user.click(mention);

    const draft = screen.getByRole("textbox", { name: "Question draft" });
    expect(draft).toHaveValue("Please review");
    expect(draft).toHaveFocus();
    const chip = within(
      document.querySelector("[data-answer-quotes]")!,
    ).getByRole("button", { name: "结果 图.txt" });
    expect(chip).toHaveAttribute("title", target.path);
    const open = vi.fn();
    window.addEventListener(OPEN_FILE_PREVIEW_EVENT, open, { once: true });
    await user.click(chip);
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith(
        expect.objectContaining({
          detail: expect.objectContaining({
            ...scope,
            target: expect.objectContaining(target),
          }),
        }),
      ),
    );
    expect(readAnswerQuotes(draftKey)).toHaveLength(1);
    expect(dispatch).not.toHaveBeenCalledWith({ type: "CLOSE" });
    expect(mention).toBeVisible();
    await user.click(
      screen.getByRole("button", {
        name: i18n.t("chat.answerQuote.remove", { text: target.path }),
      }),
    );
    expect(chip).not.toBeInTheDocument();
    expect(readAnswerQuotes(draftKey)).toHaveLength(0);
  });

  it("keeps pointer resizing direct until the gesture ends", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
        }}
      />,
    );

    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    const separator = screen.getByRole("separator");
    vi.spyOn(drawer, "getBoundingClientRect")
      .mockReturnValueOnce({ width: 500 } as DOMRect)
      .mockReturnValue({ width: 600 } as DOMRect);
    vi.spyOn(drawer.parentElement!, "getBoundingClientRect").mockReturnValue({
      width: 1200,
    } as DOMRect);
    fireEvent.pointerDown(separator, { clientX: 420 });
    expect(drawer.className).toContain("drawerResizing");

    fireEvent.pointerMove(window, { clientX: 320 });
    expect(drawer).toHaveStyle({ width: "600px" });
    fireEvent.pointerUp(window, { clientX: 320 });
    await waitFor(() => {
      expect(drawer.className).not.toContain("drawerResizing");
    });
    expect(drawer).toHaveStyle({ width: "600px" });
    expect(
      localStorage.getItem("qwenpaw-files-workspace-width:dual-sidebar"),
    ).toBe("600");
  });

  it("lets the docked workspace shrink from 420px and commits the release position", () => {
    const widthKey = "qwenpaw-files-workspace-width:dual-sidebar";
    localStorage.removeItem(widthKey);
    const view = renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null, mode: "interactions" }}
        scope={interactionScope}
        dispatch={vi.fn()}
        dockedWidthLimit={517}
      />,
    );
    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    const handle = screen.getByRole("separator", {
      name: i18n.t("files.resize"),
    });
    // 1259px window, 322px sidebar, 420px initial workspace. The rendered
    // frame may still report the old width when the release event arrives.
    const rendered = vi
      .spyOn(drawer, "offsetWidth", "get")
      .mockReturnValue(420);
    fireEvent.pointerDown(handle, { clientX: 839, pointerId: 1 });
    fireEvent.pointerMove(window, { clientX: 879, pointerId: 1 });
    expect(drawer).toHaveStyle({ width: "380px" });
    expect(localStorage.getItem(widthKey)).toBeNull();
    fireEvent.pointerUp(window, { clientX: 909, pointerId: 1 });
    expect(drawer).toHaveStyle({ width: "350px" });
    expect(localStorage.getItem(widthKey)).toBe("350");
    expect(handle).toHaveAttribute("aria-valuenow", "350");

    rendered.mockReturnValue(350);
    fireEvent.pointerDown(handle, { clientX: 909, pointerId: 2 });
    fireEvent.pointerUp(window, { clientX: 1060, pointerId: 2 });
    expect(drawer).toHaveStyle({ width: "300px" });
    expect(localStorage.getItem(widthKey)).toBe("300");
    rendered.mockReturnValue(300);
    fireEvent.pointerDown(handle, { clientX: 959, pointerId: 3 });
    fireEvent.pointerUp(window, { clientX: 500, pointerId: 3 });
    expect(drawer).toHaveStyle({ width: "517px" });
    expect(localStorage.getItem(widthKey)).toBe("517");
    view.unmount();
  });

  it("keeps the saved width on a click and recovers when pointer capture is unavailable", () => {
    const widthKey = "qwenpaw-files-workspace-width:dual-sidebar";
    localStorage.setItem(widthKey, "720");
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        scope={interactionScope}
        dispatch={vi.fn()}
        dockedWidthLimit={517}
      />,
    );
    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    const handle = screen.getByRole("separator", {
      name: i18n.t("files.resize"),
    });
    vi.spyOn(drawer, "offsetWidth", "get").mockReturnValue(517);
    handle.setPointerCapture = () => {
      throw new DOMException("Unknown pointer", "NotFoundError");
    };
    fireEvent.pointerDown(handle, { clientX: 742 });
    fireEvent.pointerUp(window, { clientX: 742 });
    expect(localStorage.getItem(widthKey)).toBe("720");
    expect(drawer).not.toHaveAttribute("data-workbench-resizing");
    fireEvent.pointerDown(handle, { clientX: 742 });
    fireEvent.pointerMove(window, { clientX: 792 });
    fireEvent.pointerUp(window, { clientX: 792 });
    expect(drawer).toHaveStyle({ width: "467px" });
    expect(localStorage.getItem(widthKey)).toBe("467");
  });

  it.each(["pointercancel", "lostpointercapture", "Escape", "blur"])(
    "discards an unfinished workspace resize after %s",
    (interruption) => {
      const dispatch = vi.fn();
      const widthKey = "qwenpaw-files-workspace-width:dual-sidebar";
      localStorage.setItem(widthKey, "520");
      renderWithProviders(
        <FilesDrawer
          state={{ kind: "workspace", trigger: null }}
          dispatch={dispatch}
          scope={interactionScope}
        />,
      );
      const drawer = screen.getByRole("region", {
        name: i18n.t("workbench.tabs.workspace"),
      });
      const handle = screen.getByRole("separator", {
        name: i18n.t("files.resize"),
      });
      vi.spyOn(drawer, "offsetWidth", "get").mockImplementation(() =>
        parseInt(drawer.style.width, 10),
      );
      vi.spyOn(drawer.parentElement!, "getBoundingClientRect").mockReturnValue({
        width: 1200,
      } as DOMRect);
      fireEvent.pointerDown(handle, { clientX: 500, pointerId: 1 });
      fireEvent.pointerMove(window, { clientX: 440, pointerId: 1 });
      expect(drawer).toHaveStyle({ width: "580px" });

      switch (interruption) {
        case "pointercancel":
          fireEvent.pointerCancel(window, { pointerId: 1 });
          break;
        case "lostpointercapture":
          fireEvent.lostPointerCapture(handle, { pointerId: 1 });
          break;
        case "Escape":
          fireEvent.keyDown(drawer, { key: "Escape" });
          break;
        case "blur":
          fireEvent.blur(window);
          break;
      }

      expect(drawer).toHaveStyle({ width: "520px" });
      expect(drawer).not.toHaveAttribute("data-workbench-resizing");
      expect(dispatch).not.toHaveBeenCalledWith({ type: "CLOSE" });
      fireEvent.pointerMove(window, { clientX: 300, pointerId: 1 });
      fireEvent.pointerUp(window, { pointerId: 1 });
      expect(drawer).toHaveStyle({ width: "520px" });
      expect(localStorage.getItem(widthKey)).toBe("520");
    },
  );

  it("uses left and right arrow keys from the right-side resize edge", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
        }}
      />,
    );

    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    const separator = screen.getByRole("separator");
    vi.spyOn(drawer.parentElement!, "getBoundingClientRect").mockReturnValue({
      width: 1200,
    } as DOMRect);

    fireEvent.keyDown(separator, { key: "ArrowLeft" });
    await waitFor(() => {
      expect(drawer).toHaveStyle({ width: "664px" });
    });

    fireEvent.keyDown(separator, { key: "ArrowRight" });
    await waitFor(() => {
      expect(drawer).toHaveStyle({ width: "640px" });
    });
  });

  it("applies persisted widths when the drawer mode changes", () => {
    localStorage.setItem("qwenpaw-files-preview-width:dual-sidebar", "480");
    localStorage.setItem("qwenpaw-files-workspace-width:dual-sidebar", "720");
    const dispatch = vi.fn();
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "session-1",
    };
    const target = {
      source: "workspace",
      path: "hello.txt",
      root: "project",
    } satisfies FileTarget;
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={{ kind: "preview", target, trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );

    expect(
      screen.getByRole("region", { name: i18n.t("workbench.tabs.workspace") }),
    ).toHaveStyle({
      width: "480px",
    });

    rerender(
      <FilesDrawer
        state={{ kind: "workspace", target, trigger: null }}
        dispatch={dispatch}
        scope={scope}
      />,
    );

    expect(
      screen.getByRole("region", { name: i18n.t("workbench.tabs.workspace") }),
    ).toHaveStyle({
      width: "720px",
    });
  });

  // -------------------------------------------------------------------------
  // Download button — regression for #4670
  // Clicking the download button in the preview header must trigger the
  // downloadFileFromUrl helper with the correct URL and filename.
  // -------------------------------------------------------------------------
  it("download button triggers downloadFileFromUrl on click (#4670)", async () => {
    const { downloadFileFromUrl } = await import(
      "../../utils/downloadFileFromUrl"
    );
    const user = userEvent.setup();

    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "preview",
          target: {
            source: "workspace",
            path: "docs/readme.md",
            root: "project",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
        }}
      />,
    );

    const downloadBtn = await screen.findByRole("button", {
      name: /files\.download|Download|下载/i,
    });
    expect(downloadBtn).toBeInTheDocument();

    await user.click(downloadBtn);

    await waitFor(() => {
      expect(downloadFileFromUrl).toHaveBeenCalledOnce();
    });
    // Verify the URL and filename passed to the download helper
    expect(downloadFileFromUrl).toHaveBeenCalledWith(
      expect.stringContaining("readme.md"),
      "readme.md",
      expect.objectContaining({
        headers: expect.any(Object),
      }),
    );
  });

  it("supports exporting a profile tab through the restored editor", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "preview",
          target: {
            source: "profile",
            path: "config.yaml",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={{
          kind: "session",
          agentId: "default",
          sessionId: "session-1",
        }}
      />,
    );

    await waitFor(() =>
      expect(workspaceApi.loadFile).toHaveBeenCalledWith(
        "config.yaml",
        "default",
      ),
    );

    expect(
      await screen.findByRole("button", {
        name: /files\.download|Download|下载/i,
      }),
    ).toBeInTheDocument();
  });
  it.each(["page.html", "page.htm"])(
    "opens %s in the scoped browser by default without creating a popup",
    async (path) => {
      const popup = vi.spyOn(window, "open").mockReturnValue(null);
      vi.mocked(workspaceApi.loadFileText).mockResolvedValue({
        content: "<h1>Local web page</h1>",
        etag: "web-v1",
      });
      const { rerender } = renderWithProviders(
        <FilesDrawer
          state={{
            kind: "workspace",
            target: { source: "workspace", path, root: "workspace" },
            trigger: null,
          }}
          scope={interactionScope}
          dispatch={vi.fn()}
        />,
      );
      await waitFor(
        () =>
          expect(
            screen.getByRole("button", {
              name: i18n.t("workbench.activity.browser"),
            }),
          ).toHaveAttribute("aria-pressed", "true"),
        { timeout: 12_000 },
      );
      await act(async () => {
        await documentPreviewLoaders.html();
      });
      const frame = await findHtmlFrame(path);
      expect(frame).toBeVisible();
      expect(frame).toHaveAttribute("sandbox", "allow-scripts");
      expect(frame.getAttribute("srcdoc")).toContain("Local web page");
      expect(
        screen.getByRole("textbox", { name: /浏览器地址|Browser address/ }),
      ).toHaveValue(path);
      expect(popup).not.toHaveBeenCalled();
      const tabs =
        useCodingTabsStore.getState().tabsByAgent[
          "session:default:interactions"
        ];
      expect(tabs).toHaveLength(1);
      expect(tabs[0]).toMatchObject({
        displayPath: path,
        workspaceRoot: "workspace",
      });
      fireEvent.click(screen.getByRole("button", { name: "GenUI" }));
      expect(frame).not.toBeVisible();
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.activity.browser"),
        }),
      );
      expect(
        screen
          .getAllByTitle(path)
          .find((element) => element.tagName === "IFRAME"),
      ).toBe(frame);
      rerender(
        <FilesDrawer
          state={{ kind: "workspace", trigger: null }}
          scope={{ ...interactionScope, sessionId: "other-web-session" }}
          dispatch={vi.fn()}
        />,
      );
      expect(frame).not.toBeInTheDocument();
      expect(
        screen
          .queryAllByTitle(path)
          .find((element) => element.tagName === "IFRAME"),
      ).toBeUndefined();
      popup.mockRestore();
    },
    45_000,
  );

  it("opens edited HTML from the preview button in the browser using the same dirty buffer", async () => {
    const popup = vi.spyOn(window, "open").mockReturnValue(null);
    vi.mocked(workspaceApi.loadFileText).mockResolvedValue({
      content: "<h1>Original</h1>",
      etag: "web-v1",
    });
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "draft.html",
            preferredView: "text",
          },
          trigger: null,
        }}
        scope={interactionScope}
        dispatch={vi.fn()}
      />,
    );
    const editor = await screen.findByTestId("monaco-editor");
    const draft = "<h1>Unsaved webpage</h1>";
    fireEvent.change(editor, { target: { value: draft } });
    fireEvent.click(
      screen.getByRole("button", { name: /^(Preview|预览|files\.preview)$/i }),
    );
    fireEvent.click(
      await screen.findByRole("button", {
        name: /openHtmlInBrowser|在浏览器中打开|Open in browser/i,
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", {
          name: i18n.t("workbench.activity.browser"),
        }),
      ).toHaveAttribute("aria-pressed", "true"),
    );
    const frame = await findHtmlFrame("draft.html");
    expect(frame.getAttribute("srcdoc")).toContain("Unsaved webpage");
    const tabs =
      useCodingTabsStore.getState().tabsByAgent["session:default:interactions"];
    expect(tabs).toHaveLength(1);
    expect(tabs[0]).toMatchObject({ content: draft, dirty: true });
    expect(popup).not.toHaveBeenCalled();
    const address = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    fireEvent.change(address, {
      target: { value: "https://example.com/next" },
    });
    fireEvent.keyDown(address, { key: "Enter" });
    expect(screen.getByTitle(/工作台浏览器|Workbench browser/)).toHaveAttribute(
      "src",
      "https://example.com/next",
    );
    fireEvent.click(screen.getByRole("button", { name: /^(Back|后退)$/ }));
    expect(
      (await findHtmlFrame("draft.html")).getAttribute("srcdoc"),
    ).toContain("Unsaved webpage");
    popup.mockRestore();
  });

  it("does not let a slow HTML load replace a deliberately selected GenUI panel", async () => {
    let finish!: (value: { content: string; etag: string }) => void;
    vi.mocked(workspaceApi.loadFileText).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: { source: "workspace", path: "slow.html" },
          trigger: null,
        }}
        scope={interactionScope}
        dispatch={vi.fn()}
      />,
    );
    await waitFor(() => expect(workspaceApi.loadFileText).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "GenUI" }));
    await act(async () =>
      finish({ content: "<h1>Slow web page</h1>", etag: "web-v1" }),
    );
    expect(screen.getByRole("button", { name: "GenUI" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "GenUI" })).toHaveAttribute(
      "title",
      "GenUI",
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    expect((await findHtmlFrame("slow.html")).getAttribute("srcdoc")).toContain(
      "Slow web page",
    );
  });

  it("distinguishes before and after archives in real workbench tabs and preserves their bytes", async () => {
    const file = {
      id: "report",
      name: "report.py",
      path: "output/report.py",
      root: "workspace" as const,
      status: "modified" as const,
      delivered: true,
      size: 6,
      before_size: 5,
      binary: false,
      before_available: true,
      after_available: true,
    };
    const turn: TurnFileManifest = {
      id: "versioned-turn",
      session_id: "runtime-original",
      agent_id: "default",
      status: "completed",
      started_at: "2026-11-16",
      incomplete: false,
      overlap: false,
      warnings: [],
      files: [file],
    };
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(
      async (url) =>
        new Response(
          String(url).includes("version=before")
            ? "before bytes"
            : "after bytes",
          {
            headers: { "Content-Type": "text/plain" },
          },
        ),
    );
    const archiveScope = { ...interactionScope, sessionId: "runtime-original" };
    const props = { scope: interactionScope, dispatch: vi.fn() };
    const { rerender } = renderWithProviders(
      <FilesDrawer
        {...props}
        state={{
          kind: "workspace",
          trigger: null,
          target: turnFileTarget(archiveScope, turn, file, "after"),
        }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("after bytes"),
    );
    rerender(
      <FilesDrawer
        {...props}
        state={{
          kind: "workspace",
          trigger: null,
          target: turnFileTarget(archiveScope, turn, file, "before"),
        }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("before bytes"),
    );
    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(2);
    const previous = tabs.find(
      (tab) =>
        tab.textContent?.includes(i18n.t("turnFiles.previousVersionLabel")),
    )!;
    expect(previous).toHaveAttribute("aria-selected", "true");
    expect(
      within(previous).getByText(i18n.t("turnFiles.previousVersionLabel")),
    ).toBeVisible();
    const after = tabs.find((tab) => tab !== previous)!;
    fireEvent.click(after);
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("after bytes"),
    );
    fireEvent.click(previous);
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("before bytes"),
    );
    expect(screen.getByTestId("monaco-editor")).toHaveAttribute("readonly");
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual(
      expect.arrayContaining([
        expect.stringContaining("version=before"),
        expect.stringContaining("version=after"),
      ]),
    );
    for (const [url] of fetcher.mock.calls) {
      expect(String(url)).toContain("versioned-turn/files/report");
      expect(String(url)).toContain("session_id=runtime-original");
    }
    expect(workspaceApi.loadFileText).not.toHaveBeenCalled();
  });

  it("keeps archived HTML resources in their original turn when opened in the browser", async () => {
    const html = {
      id: "html",
      name: "index.html",
      path: "design/index.html",
      root: "workspace" as const,
      status: "created" as const,
      delivered: true,
      size: 80,
      binary: false,
      before_available: false,
      after_available: true,
    };
    const turn: TurnFileManifest = {
      id: "browser-archive",
      session_id: "runtime-original",
      agent_id: "default",
      status: "completed",
      started_at: "2026-11-05",
      incomplete: true,
      overlap: false,
      warnings: [],
      files: [html],
    };
    const getArchive = vi.spyOn(turnFilesApi, "get").mockResolvedValue(turn);
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        new Response(
          '<link rel="stylesheet" href="missing.css"><h1>Archived browser page</h1>',
          { headers: { "Content-Type": "text/html" } },
        ),
      );
    const target = turnFileTarget(
      { ...interactionScope, sessionId: "runtime-original" },
      turn,
      html,
    );
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", target, trigger: null }}
        scope={interactionScope}
        dispatch={vi.fn()}
      />,
    );
    const frame = await findHtmlFrame("index.html");
    expect(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(getArchive).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "runtime-original",
        agentId: "default",
      }),
      "browser-archive",
    );
    expect(frame.getAttribute("srcdoc")).toContain("Archived browser page");
    expect(frame.getAttribute("srcdoc")).toContain("data:text/css,");
    const missing = await screen.findByText(/design\/missing\.css/);
    expect(missing.closest('[role="status"]')).toBeVisible();
    fireEvent.click(screen.getByText(/查看详情|turnFiles.warningDetails/));
    expect(missing).toBeVisible();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(String(fetcher.mock.calls[0][0])).toContain(
      "browser-archive/files/html",
    );
    expect(workspaceApi.loadFileText).not.toHaveBeenCalled();
  });

  it("opens mixed content in one strip and restores an independent browser draft from recent content", async () => {
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: i18n.t("workbench.start.tools") }),
      ).toBeVisible(),
    );
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.all") }),
    ).toBeDisabled();
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.newBrowser") }),
    );
    const firstAddress = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    for (const url of [
      "https://example.com/first",
      "https://example.com/second",
    ]) {
      fireEvent.change(firstAddress, { target: { value: url } });
      fireEvent.keyDown(firstAddress, { key: "Enter" });
    }
    fireEvent.change(firstAddress, {
      target: { value: "unfinished first address" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );

    const secondAddress = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    expect(secondAddress).toHaveValue("");
    fireEvent.change(secondAddress, {
      target: { value: "unfinished second address" },
    });
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    rerender(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "mixed.txt",
            preferredView: "text",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    const mixedEditor = await screen.findByTestId("monaco-editor");
    fireEvent.change(mixedEditor, { target: { value: "mixed content draft" } });
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: /example.com/ }));
    expect(firstAddress).toBeVisible();
    expect(firstAddress).toHaveValue("unfinished first address");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} example.com`,
      }),
    );
    expect(secondAddress).toBeVisible();
    expect(secondAddress).toHaveValue("unfinished second address");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} ${i18n.t(
          "workbench.tabs.newTab",
        )}`,
      }),
    );
    expect(mixedEditor).toHaveValue("mixed content draft");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} mixed.txt`,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.discard") }),
    );
    expect(
      screen.getByRole("heading", {
        name: i18n.t("workbench.empty.recent"),
      }),
    ).toBeVisible();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /example.com/ }));
    expect(
      screen.getByRole("textbox", { name: /浏览器地址|Browser address/ }),
    ).toHaveValue("unfinished first address");
    fireEvent.click(screen.getByRole("button", { name: /^(后退|Back)$/ }));
    expect(
      screen.getByRole("textbox", { name: /浏览器地址|Browser address/ }),
    ).toHaveValue("https://example.com/first");
  });

  it("keeps dirty native buffers after cancel or save failure and closes only after a successful scoped save", async () => {
    const dispatch = vi.fn();
    renderWithProviders(
      <ConfigProvider theme={{ token: { motion: false } }}>
        <FilesDrawer
          state={{
            kind: "workspace",
            target: {
              source: "workspace",
              root: "workspace",
              path: "notes/draft.txt",
              preferredView: "text",
            },
            trigger: null,
          }}
          dispatch={dispatch}
          scope={interactionScope}
        />
      </ConfigProvider>,
    );
    const editor = await screen.findByTestId("monaco-editor");
    fireEvent.change(editor, { target: { value: "carefully retained draft" } });
    const closeFile = () =>
      fireEvent.click(
        screen.getByRole("button", {
          name: `${i18n.t("workbench.tabs.close")} draft.txt`,
        }),
      );
    closeFile();
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /^(取消|Cancel)$/,
      }),
    );
    expect(editor).toHaveValue("carefully retained draft");
    expect(dispatch).not.toHaveBeenCalledWith({ type: "CLOSE" });
    vi.mocked(workspaceApi.saveFileContent).mockRejectedValueOnce(
      new Error("conflicting file revision"),
    );
    closeFile();
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.saveClose") }),
    );
    await waitFor(() =>
      expect(screen.getByText("conflicting file revision")).toBeVisible(),
    );
    expect(screen.getByRole("tab", { name: /draft.txt/ })).toBeVisible();
    expect(dispatch).not.toHaveBeenCalledWith({ type: "CLOSE" });
    expect(
      useCodingTabsStore.getState().tabsByAgent[
        "session:default:interactions"
      ][0],
    ).toMatchObject({ content: "carefully retained draft", dirty: true });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.saveClose") }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("tab", { name: /draft.txt/ }),
      ).not.toBeInTheDocument(),
    );
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
    expect(workspaceApi.saveFileContent).toHaveBeenLastCalledWith(
      "notes/draft.txt",
      "carefully retained draft",
      "etag",
      undefined,
      "workspace",
      undefined,
    );
    expect(
      useCodingTabsStore.getState().tabsByAgent["session:default:interactions"],
    ).toEqual([]);
    expect(
      screen.getByRole("heading", {
        name: i18n.t("workbench.empty.recent"),
      }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /draft.txt/ }));
    await screen.findByRole("tab", { name: /draft.txt/ });
    expect(
      useCodingTabsStore.getState().tabsByAgent[
        "session:default:interactions"
      ][0].workspaceRoot,
    ).toBe("workspace");
  });

  it("shows only this runtime's running tasks in the empty workspace and closes their view without cancelling work", async () => {
    const dispatch = vi.fn();
    const store = useBackgroundTasksStore.getState();
    store.addTask({
      toolCallId: "current-task",
      toolName: "scientific_tool",
      taskSummary: "当前计算",
      sessionId: "backend-current",
      startTime: Date.now(),
    });
    store.addTask({
      toolCallId: "other-task",
      toolName: "private_tool",
      taskSummary: "其他会话",
      sessionId: "backend-other",
      startTime: Date.now(),
    });
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={dispatch}
        scope={interactionScope}
        runtimeSessionId="backend-current"
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          name: i18n.t("workbench.empty.backgroundTitle"),
        }),
      ).toBeVisible(),
    );
    expect(screen.queryByText("其他会话")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /当前计算/ }));
    expect(screen.getByRole("tab", { name: /当前计算/ })).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} 当前计算`,
      }),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("heading", {
          name: i18n.t("workbench.empty.backgroundTitle"),
        }),
      ).toBeVisible(),
    );
    expect(dispatch).not.toHaveBeenCalledWith({ type: "CLOSE" });
    expect(
      useBackgroundTasksStore
        .getState()
        .tasks.find((task) => task.toolCallId === "current-task")?.status,
    ).toBe("running");
  });

  it("does not reopen a late file read after the user closes the remaining content", async () => {
    let finish!: (value: { content: string; etag: string }) => void;
    vi.mocked(workspaceApi.loadFileText).mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: { source: "workspace", path: "late.txt" },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await waitFor(() => expect(workspaceApi.loadFileText).toHaveBeenCalled());
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} ${i18n.t(
          "workbench.tabs.newTab",
        )}`,
      }),
    );
    await act(async () => finish({ content: "late result", etag: "late" }));
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(
      useCodingTabsStore.getState().tabsByAgent[
        "session:default:interactions"
      ] ?? [],
    ).toEqual([]);
    expect(
      screen.getByRole("heading", {
        name: i18n.t("workbench.empty.recent"),
      }),
    ).toBeVisible();
  });

  it("applies the native directory-rebinding boundary to content tabs and recent files without resetting remote drafts", async () => {
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "old-project.txt",
            root: "project",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByRole("tab", { name: /old-project.txt/ });
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} old-project.txt`,
      }),
    );
    rerender(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "project-view.txt",
            root: "project",
            preferredView: "visualization",
            artifact: {
              id: "project-view",
              title: "Project view",
              source: "link",
              mimeType: "text/plain",
              textContent: "Project preview",
            },
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByRole("tab", { name: /project-view.txt/ });
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    const address = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    fireEvent.change(address, { target: { value: "remote draft" } });
    act(() =>
      notifyProjectDirectoryChanged(interactionScope, { preserveTabs: true }),
    );
    expect(
      screen.getByRole("tab", { name: /project-view.txt/ }),
    ).toBeInTheDocument();
    act(() =>
      notifyProjectDirectoryChanged({
        ...interactionScope,
        sessionId: "another-session",
      }),
    );
    expect(
      screen.getByRole("tab", { name: /project-view.txt/ }),
    ).toBeInTheDocument();
    act(() => notifyProjectDirectoryChanged(interactionScope));
    expect(
      screen.queryByRole("tab", { name: /project-view.txt/ }),
    ).not.toBeInTheDocument();
    expect(address).toHaveValue("remote draft");
    const model =
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"];
    expect(model.tabs).toHaveLength(1);
    expect(model.recent).toEqual([]);
  });

  it("closes several native file views atomically and clears the final active buffer reference", async () => {
    const dispatch = vi.fn();
    const { rerender } = renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: { source: "workspace", path: "first.txt" },
          trigger: null,
        }}
        dispatch={dispatch}
        scope={interactionScope}
      />,
    );
    await screen.findByRole("tab", { name: /first.txt/ });
    rerender(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: { source: "workspace", path: "second.txt" },
          trigger: null,
        }}
        dispatch={dispatch}
        scope={interactionScope}
      />,
    );
    await screen.findByRole("tab", { name: /second.txt/ });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.all") }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.closeAll") }),
    );
    expect(dispatch).toHaveBeenCalledWith({ type: "CLOSE" });
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    const native = useCodingTabsStore.getState();
    expect(native.tabsByAgent["session:default:interactions"]).toEqual([]);
    expect(native.activeTabByAgent["session:default:interactions"]).toBe("");
    expect(
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"]
        .recent,
    ).toHaveLength(2);
  });

  it("opens a Codex-style new tab with working tools and restores recent views without losing the native draft", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "starter.txt",
            preferredView: "text",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    const editor = await screen.findByTestId("monaco-editor");
    fireEvent.change(editor, { target: { value: "starter draft" } });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );
    const page = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.newTab"),
    });
    expect(
      within(page).getByRole("heading", {
        name: i18n.t("workbench.start.tools"),
      }),
    ).toBeInTheDocument();
    expect(
      within(page).getByRole("heading", {
        name: i18n.t("workbench.start.common"),
      }),
    ).toBeInTheDocument();
    expect(
      within(page).getByRole("heading", {
        name: i18n.t("workbench.empty.recent"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: /浏览器地址|Browser address/ }),
    ).toHaveValue("");
    fireEvent.click(
      within(page).getByRole("button", {
        name: i18n.t("workbench.start.openView", {
          name: i18n.t("workbench.activity.compute"),
        }),
      }),
    );
    expect(
      screen.getByRole("tab", {
        name: new RegExp(i18n.t("workbench.activity.compute")),
      }),
    ).toHaveAttribute("aria-selected", "true");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} ${i18n.t(
          "workbench.activity.compute",
        )}`,
      }),
    );
    // The launch consumed the blank tab; closing returns to the native draft.
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toBeVisible(),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );
    const recent = within(
      screen.getByRole("region", { name: i18n.t("workbench.tabs.newTab") }),
    ).getByRole("region", { name: i18n.t("workbench.empty.recent") });
    fireEvent.click(
      within(recent).getByRole("button", {
        name: new RegExp(i18n.t("workbench.activity.compute")),
      }),
    );
    expect(
      screen.getByRole("tab", {
        name: new RegExp(i18n.t("workbench.activity.compute")),
      }),
    ).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("tab", { name: /starter.txt/ }));
    expect(editor).toHaveValue("starter draft");
    expect(
      useCodingTabsStore.getState().tabsByAgent["session:default:interactions"],
    ).toHaveLength(1);
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.openFile") }),
    );
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toBeVisible(),
    );
    expect(screen.getByTestId("monaco-editor")).toHaveValue("starter draft");
    expect(
      screen.queryByRole("tab", {
        name: new RegExp(i18n.t("workbench.tabs.newTab")),
      }),
    ).not.toBeInTheDocument();
  });

  it.each([
    "review",
    "interactions",
    "agents",
    "genui",
    "compute",
    "simulation",
  ])(
    "replaces only the originating new tab when launching %s from its start page",
    async (kind) => {
      renderWithProviders(
        <FilesDrawer
          state={{ kind: "workspace", trigger: null }}
          dispatch={vi.fn()}
          scope={interactionScope}
        />,
      );
      await screen.findByTestId("file-navigator");
      const add = screen.getByRole("button", {
        name: i18n.t("workbench.tabs.addTab"),
      });
      for (let i = 0; i < 3; i++) fireEvent.click(add);
      const before =
        useWorkbenchTabsStore.getState().scopes["session:default:interactions"]
          .tabs;
      fireEvent.click(screen.getAllByRole("tab")[1]);
      const page = screen.getByRole("region", {
        name: i18n.t("workbench.tabs.newTab"),
      });
      fireEvent.click(
        within(page).getByRole("button", {
          name: i18n.t("workbench.start.openView", {
            name: i18n.t(`workbench.activity.${kind}`),
          }),
        }),
      );
      const after =
        useWorkbenchTabsStore.getState().scopes["session:default:interactions"];
      expect(after.tabs).toEqual([
        before[0],
        expect.objectContaining({ kind }),
        before[2],
      ]);
      expect(after.activeId).toBe(after.tabs[1].id);
      expect(after.recent).toEqual([]);
      expect(screen.getAllByRole("tab")).toHaveLength(3);
      expect(screen.getAllByRole("tab")[1]).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await waitFor(() =>
        expect(
          screen.getByRole("tabpanel", {
            name: new RegExp(i18n.t(`workbench.activity.${kind}`)),
          }),
        ).toBeVisible(),
      );
    },
  );

  it("focuses the current new tab address and preserves its draft when another tool is opened", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByTestId("file-navigator");
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.newBrowser") }),
    );
    const address = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    expect(address).toHaveFocus();
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    fireEvent.change(address, { target: { value: "unfinished.example/path" } });
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.start.openView", {
          name: i18n.t("workbench.activity.compute"),
        }),
      }),
    );
    expect(screen.getAllByRole("tab")).toHaveLength(2);
    fireEvent.click(
      screen.getByRole("tab", {
        name: new RegExp(i18n.t("workbench.tabs.newTab")),
      }),
    );
    expect(address).toHaveValue("unfinished.example/path");
  });

  it("reuses an already open tool in the new tab position without duplicating its view", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByTestId("file-navigator");
    const openCompute = () =>
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.start.openView", {
            name: i18n.t("workbench.activity.compute"),
          }),
        }),
      );
    openCompute();
    const add = screen.getByRole("button", {
      name: i18n.t("workbench.tabs.addTab"),
    });
    fireEvent.click(add);
    fireEvent.click(add);
    const before =
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"]
        .tabs;
    openCompute();
    const after =
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"];
    expect(after.tabs).toEqual([before[1], before[0]]);
    expect(after.activeId).toBe(before[0].id);
    expect(after.recent).toEqual([]);
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it.each([550, 930])(
    "offers split directions that match the rendered panes at %i px",
    async (width) => {
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
        function (this: HTMLElement) {
          return this.classList.contains(workbenchStyles.panes) ? width : 0;
        },
      );
      renderWithProviders(
        <FilesDrawer
          state={{ kind: "workspace", trigger: null }}
          dispatch={vi.fn()}
          scope={interactionScope}
        />,
      );
      const add = screen.getByRole("button", {
        name: i18n.t("workbench.tabs.addTab"),
      });
      fireEvent.click(add);
      fireEvent.click(add);
      fireEvent.contextMenu(screen.getAllByRole("tab")[0]);
      const menu = await screen.findByRole("menu");
      const right = within(menu).queryByRole("menuitem", {
        name: i18n.t("workbench.split.right"),
      });
      const down = within(menu).getByRole("menuitem", {
        name: i18n.t("workbench.split.down"),
      });
      if (width === 550) expect(right).not.toBeInTheDocument();
      else expect(right).toHaveAttribute("aria-disabled", "false");
      fireEvent.click(right ?? down);

      const separator = screen.getByRole("separator", {
        name: i18n.t("workbench.split.resize"),
      });
      expect(separator).toHaveAttribute(
        "aria-orientation",
        width === 550 ? "horizontal" : "vertical",
      );
    },
  );

  it("launches a tool inside the secondary new tab without replacing the primary pane", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{ kind: "workspace", trigger: null }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByTestId("file-navigator");
    const add = screen.getByRole("button", {
      name: i18n.t("workbench.tabs.addTab"),
    });
    fireEvent.click(add);
    const primaryAddress = screen.getByRole("textbox", {
      name: /浏览器地址|Browser address/,
    });
    fireEvent.change(primaryAddress, { target: { value: "primary draft" } });
    fireEvent.click(add);
    const before =
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"]
        .tabs;
    fireEvent.contextMenu(screen.getAllByRole("tab")[1]);
    fireEvent.click(await screen.findByText(i18n.t("workbench.split.right")));
    const secondary = screen
      .getAllByRole("tabpanel")
      .find((panel) => panel.id.endsWith("-secondary"))!;
    fireEvent.click(
      within(secondary).getByRole("button", {
        name: i18n.t("workbench.start.openView", {
          name: i18n.t("workbench.activity.compute"),
        }),
      }),
    );
    const after =
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"];
    expect(after.tabs).toHaveLength(2);
    expect(after.activeId).toBe(before[0].id);
    expect(after.secondaryId).toBe("compute:default");
    await waitFor(() => expect(primaryAddress).toBeVisible());
    expect(primaryAddress).toHaveValue("primary draft");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(2);
    expect(
      screen.getByRole("tabpanel", {
        name: new RegExp(i18n.t("workbench.activity.compute")),
      }),
    ).toBeVisible();
  });

  it("replaces a new tab after a recent native file finishes loading", async () => {
    renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "recent.txt",
            preferredView: "text",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={interactionScope}
      />,
    );
    await screen.findByTestId("monaco-editor");
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("workbench.tabs.close")} recent.txt`,
      }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.tabs.addTab") }),
    );
    const recent = screen.getByRole("region", {
      name: i18n.t("workbench.empty.recent"),
    });
    fireEvent.click(within(recent).getByRole("button", { name: /recent.txt/ }));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /recent.txt/ })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    expect(screen.getAllByRole("tab")).toHaveLength(1);
    expect(await screen.findByText("hello")).toBeVisible();
    expect(
      useWorkbenchTabsStore.getState().scopes["session:default:interactions"]
        .recent,
    ).toEqual([]);
  });
  it("opens a side conversation from selected report text and seeds only the new draft", async () => {
    const scope = {
      ...interactionScope,
      sessionId: "parent-quotes",
      chatId: "chat-parent",
    };
    const scopeKey = filesWorkspaceScopeKey(scope);
    const mainDraft = getDraftStorageKey(scope.agentId, scope.chatId);
    const dispatch = (event: Parameters<typeof filesDrawerReducer>[1]) =>
      useFilesSurfaceStore.getState().dispatchSession(scopeKey, event);
    const create = vi.spyOn(chatApi, "createChat").mockResolvedValue({
      id: "chat-child",
      session_id: "side-session",
      user_id: "user",
      channel: "console",
      created_at: null,
      updated_at: null,
    });
    function App({ active = true }: { active?: boolean }) {
      const askInSideChat = useWorkspaceSideChat(scope, "user", true);
      return (
        <WorkspaceQuoteProvider
          scope={scope}
          draftKey={mainDraft}
          enabled
          askInSideChat={askInSideChat}
        >
          <ChatFilesLayout
            scope={scope}
            scopeKey={scopeKey}
            transitioning={false}
            dispatch={dispatch}
          >
            <WorkspaceSelection
              active={active}
              target={{
                source: "workspace",
                root: "workspace",
                path: "output/report.md",
              }}
              content={"Introduction\nSelected evidence"}
            >
              <p>Selected evidence</p>
            </WorkspaceSelection>
          </ChatFilesLayout>
        </WorkspaceQuoteProvider>
      );
    }
    try {
      const view = renderWithProviders(<App />);
      const range = document.createRange();
      range.selectNodeContents(screen.getByText("Selected evidence"));
      Object.defineProperty(range, "getBoundingClientRect", {
        value: () => ({ left: 40, top: 100, bottom: 120 }),
      });
      act(() => {
        window.getSelection()!.removeAllRanges();
        window.getSelection()!.addRange(range);
        document.dispatchEvent(new Event("selectionchange"));
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.quotes.askInSideChat"),
        }),
      );
      const frame = await screen.findByTitle(
        i18n.t("workbench.activity.side-chat"),
      );
      expect(frame).toHaveAttribute("src", "/chat/chat-child?sidePanel=1");
      expect(create).toHaveBeenCalledTimes(1);
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
          user_id: "user",
          meta: { qwenpaw_side_chat_parent: "chat-parent" },
        }),
        scope.agentId,
      );
      expect(readAnswerQuotes(mainDraft)).toEqual([]);
      expect(
        readAnswerQuotes(getDraftStorageKey(scope.agentId, "chat-child")),
      ).toMatchObject([
        {
          text: "Selected evidence",
          source: {
            kind: "file",
            scope,
            target: { path: "output/report.md", line: 2, endLine: 2 },
          },
        },
      ]);
      act(() => dispatch({ type: "CLOSE" }));
      let complete!: (
        chat: Awaited<ReturnType<typeof chatApi.createChat>>,
      ) => void;
      create.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            complete = resolve;
          }),
      );
      const secondRange = document.createRange();
      secondRange.selectNodeContents(screen.getByText("Selected evidence"));
      Object.defineProperty(secondRange, "getBoundingClientRect", {
        value: () => ({ left: 40, top: 100, bottom: 120 }),
      });
      act(() => {
        window.getSelection()!.removeAllRanges();
        window.getSelection()!.addRange(secondRange);
        document.dispatchEvent(new Event("selectionchange"));
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.quotes.askInSideChat"),
        }),
      );
      view.rerender(<App active={false} />);
      await act(async () => {
        complete({
          id: "late-chat-child",
          session_id: "late-side",
          user_id: "user",
          channel: "console",
          created_at: null,
          updated_at: null,
        });
      });
      expect(
        screen.queryByTitle(i18n.t("workbench.activity.side-chat")),
      ).toBeNull();
      expect(
        readAnswerQuotes(getDraftStorageKey(scope.agentId, "late-chat-child")),
      ).toHaveLength(1);
    } finally {
      create.mockRestore();
    }
  });

  it("quotes a selection from the mounted workspace preview and locates its original scoped file lines", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "new",
    };
    const draftKey = crypto.randomUUID();
    vi.mocked(workspaceApi.loadFileText).mockResolvedValue({
      content:
        "---\ntitle: Example\n---\n\n> selected passage\n> continuation\n\nlast",
      etag: "quote",
    });
    const quoteView = (
      <WorkspaceQuoteProvider scope={scope} draftKey={draftKey} enabled>
        <FilesDrawer
          state={{
            kind: "workspace",
            target: {
              source: "workspace",
              path: "quoted.md",
              root: "workspace",
            },
            trigger: null,
          }}
          dispatch={vi.fn()}
          scope={scope}
        />
        <div className="sender">
          <textarea
            data-sender-input="true"
            aria-label="Question draft"
            defaultValue="Keep my question"
          />
        </div>
        <AnswerQuoteComposer
          scope={draftKey}
          rootRef={createRef<HTMLDivElement>()}
          enabled
        />
      </WorkspaceQuoteProvider>
    );
    const view = renderWithProviders(quoteView);
    const text = await screen.findByText(
      "selected passage continuation",
      {},
      { timeout: 12000 },
    );
    const range = document.createRange();
    range.selectNodeContents(text);
    Object.defineProperty(range, "getBoundingClientRect", {
      value: () => ({ left: 40, top: 100, bottom: 120 }),
    });
    act(() => {
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    view.rerender(cloneElement(quoteView, { scope: { ...scope } }));
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("workbench.quotes.ask") }),
    );
    expect(readAnswerQuotes(draftKey)[0]).toMatchObject({
      text: "selected passage\ncontinuation",
      source: {
        kind: "file",
        scope,
        target: { path: "quoted.md", root: "workspace", line: 5, endLine: 6 },
      },
    });
    expect(screen.getByRole("textbox", { name: "Question draft" })).toHaveValue(
      "Keep my question",
    );
    const navigate = vi.fn();
    window.addEventListener(OPEN_FILE_PREVIEW_EVENT, navigate);
    try {
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.quotes.locate", { name: "quoted.md:5-6" }),
        }),
      );
      expect(navigate.mock.calls[0][0].detail).toMatchObject({
        agentId: "default",
        sessionId: "new",
        target: { path: "quoted.md", line: 5, endLine: 6 },
      });
      view.rerender(
        cloneElement(quoteView, {
          scope: {
            ...scope,
            sessionId: "resolved-preview",
            chatId: "saved-preview",
          },
        }),
      );
      fireEvent.click(
        screen.getByRole("button", {
          name: i18n.t("workbench.quotes.locate", { name: "quoted.md:5-6" }),
        }),
      );
      expect(
        navigate.mock.calls[navigate.mock.calls.length - 1][0].detail,
      ).toMatchObject({
        agentId: "default",
        sessionId: "resolved-preview",
        chatId: "saved-preview",
        target: { path: "quoted.md", line: 5, endLine: 6 },
      });
    } finally {
      window.removeEventListener(OPEN_FILE_PREVIEW_EVENT, navigate);
      window.getSelection()?.removeAllRanges();
    }
  });

  it("splits two native file views and keeps both dirty buffers after merging", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "split-native",
    };
    const view = renderWithProviders(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "first.txt",
            preferredView: "text",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={scope}
      />,
    );
    const first = await screen.findByTestId("monaco-editor");
    fireEvent.change(first, { target: { value: "first draft" } });
    view.rerender(
      <FilesDrawer
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            path: "second.txt",
            preferredView: "text",
          },
          trigger: null,
        }}
        dispatch={vi.fn()}
        scope={scope}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /second.txt/ })).toHaveAttribute(
        "aria-selected",
        "true",
      ),
    );
    fireEvent.contextMenu(screen.getByRole("tab", { name: /first.txt/ }));
    fireEvent.click(await screen.findByText(i18n.t("workbench.split.right")));
    const secondary = await screen.findByRole("tabpanel", {
      name: /first.txt/,
    });
    const editor = within(secondary).getByTestId("monaco-editor");
    expect(editor).toHaveValue("first draft");
    expect(editor).toHaveAttribute("data-preserve-model", "true");
    fireEvent.change(editor, { target: { value: "split draft" } });
    expect(screen.getAllByTestId("monaco-editor")).toHaveLength(2);
    fireEvent.click(
      within(secondary).getByRole("button", {
        name: i18n.t("workbench.split.merge"),
      }),
    );
    expect(screen.getAllByTestId("monaco-editor")).toHaveLength(1);
    expect(
      useCodingTabsStore
        .getState()
        .tabsByAgent["session:default:split-native"].find(
          (tab) => tab.path === "first.txt",
        ),
    ).toMatchObject({ dirty: true, content: "split draft" });
  });
});

it("docks a floating archived preview without duplicating its tab and restores the origin on close", async () => {
  const scope = {
    kind: "session" as const,
    agentId: "default",
    sessionId: "floating-test",
  };
  const target: FileTarget = {
    source: "artifact",
    path: "report.txt",
    artifact: {
      id: "floating-before",
      title: "report.txt",
      source: "tool_call",
      textContent: "archived before",
      mimeType: "text/plain",
      meta: {
        turnFileArchive: true,
        version: "before",
        turnId: "turn",
        fileId: "file",
      },
    },
  };
  function Harness() {
    const [state, dispatch] = useReducer(filesDrawerReducer, {
      kind: "closed",
    });
    return (
      <>
        <button
          onClick={(event) =>
            dispatch({
              type: "OPEN_PREVIEW",
              target,
              trigger: event.currentTarget,
              presentation: "floating",
            })
          }
        >
          Open floating archive
        </button>
        {state.kind !== "closed" && (
          <FilesDrawer state={state} dispatch={dispatch} scope={scope} />
        )}
      </>
    );
  }
  renderWithProviders(<Harness />);
  const origin = screen.getByRole("button", { name: "Open floating archive" });
  fireEvent.click(origin);
  const drawer = await screen.findByRole("region", {
    name: i18n.t("workbench.tabs.workspace"),
  });
  expect(drawer).toHaveAttribute("data-presentation", "floating");
  expect(await screen.findByTestId("monaco-editor")).toHaveValue(
    "archived before",
  );
  expect(screen.getByTestId("monaco-editor")).toHaveAttribute("readonly");
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("delivery.dock") }),
  );
  expect(drawer).toHaveAttribute("data-presentation", "docked");
  expect(screen.getAllByRole("tab", { name: /report.txt/ })).toHaveLength(1);
  expect(screen.getByTestId("monaco-editor")).toHaveValue("archived before");
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("files.collapseWorkspace") }),
  );
  await waitFor(() => expect(origin).toHaveFocus());
});

describe("workbench header application choices", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(workspaceApi.loadDailyMemory)
      .mockReset()
      .mockResolvedValue({ content: "memory content" });
    useWorkbenchTabsStore.setState({ scopes: {} });
    useCodingTabsStore.setState({
      tabsByAgent: {},
      activeTabByAgent: {},
      diffsByAgent: {},
    });
    vi.mocked(workspaceApi.loadFileText).mockResolvedValue({
      content: "saved text",
      etag: "saved",
    });
  });

  function openActions(container: HTMLElement) {
    const element = container.querySelector<HTMLElement>(
      '[data-file-toolbar] [data-workbench-file-actions="open"]',
    );
    expect(element).not.toBeNull();
    return within(element!);
  }

  it("opens the selected archived version from the real workbench header and follows tab changes", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "route-header",
      chatId: "header-chat",
    };
    const archiveScope = { ...scope, sessionId: "runtime-header" };
    const file = {
      id: "header-file",
      name: "report.csv",
      path: "output/report.csv",
      root: "workspace" as const,
      status: "modified" as const,
      delivered: true,
      binary: false,
      before_available: true,
      after_available: true,
      size: 5,
      before_size: 6,
    };
    const turn: TurnFileManifest = {
      id: "header-turn",
      agent_id: "default",
      session_id: "runtime-header",
      started_at: "2026-11-17",
      status: "completed",
      incomplete: false,
      overlap: false,
      warnings: [],
      files: [file],
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(
      async (url) =>
        new Response(
          String(url).includes("version=before") ? "before" : "after",
          { headers: { "Content-Type": "text/csv" } },
        ),
    );
    const after = turnFileTarget(archiveScope, turn, file, "after");
    const before = turnFileTarget(archiveScope, turn, file, "before");
    after.preferredView = before.preferredView = "text";
    const props = {
      scope,
      runtimeSessionId: "runtime-header",
      dispatch: vi.fn(),
    };
    const view = renderWithProviders(
      <FilesDrawer
        {...props}
        state={{ kind: "preview", target: after, trigger: null }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("after"),
    );
    fireEvent.click(
      await openActions(view.container).findByRole("button", {
        name: /System Viewer.*report.csv/,
      }),
    );
    await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(1));
    expect(nativeFiles.open).toHaveBeenLastCalledWith(
      expect.objectContaining({
        artifact: expect.objectContaining({
          meta: expect.objectContaining({
            version: "after",
            turnId: "header-turn",
          }),
        }),
      }),
      archiveScope,
      undefined,
      expect.any(Object),
    );
    view.rerender(
      <FilesDrawer
        {...props}
        state={{ kind: "preview", target: before, trigger: null }}
      />,
    );
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("before"),
    );
    const more = within(
      view.container.querySelector<HTMLElement>("[data-workbench-tabbar]")!,
    ).getByRole("button", {
      name: i18n.t("delivery.fileMenu"),
    });
    fireEvent.click(more);
    expect(
      within(await screen.findByRole("menu")).queryByRole("menuitem", {
        name: i18n.t("workspace.revealInFileManager"),
      }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      await screen.findByRole("menuitem", {
        name: i18n.t("turnFiles.downloadPrevious"),
      }),
    );
    expect(downloadFileFromUrl).toHaveBeenLastCalledWith(
      new URL(before.artifactUrl!, window.location.origin).href,
      file.name,
      expect.objectContaining({
        headers: expect.objectContaining({ "X-Chat-Id": "header-chat" }),
      }),
    );
    expect(more).toHaveFocus();
    fireEvent.click(
      await openActions(view.container).findByRole("button", {
        name: `${i18n.t("delivery.openWith")} report.csv`,
      }),
    );
    fireEvent.click(
      await screen.findByRole("menuitem", { name: "Other Viewer" }),
    );
    await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(2));
    expect(nativeFiles.open).toHaveBeenLastCalledWith(
      expect.objectContaining({
        artifact: expect.objectContaining({
          meta: expect.objectContaining({ version: "before" }),
        }),
      }),
      archiveScope,
      "other",
      expect.any(Object),
    );
    expect(
      openActions(view.container).getByRole("button", {
        name: /System Viewer.*report.csv/,
      }),
    ).toBeVisible();
    const current = nativeFiles.open.mock.calls[1][3].isCurrent;
    expect(current()).toBe(true);
    fireEvent.click(
      screen
        .getAllByRole("tab")
        .find(
          (tab) =>
            !tab.textContent?.includes(
              i18n.t("turnFiles.previousVersionLabel"),
            ),
        )!,
    );
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue("after"),
    );
    await waitFor(() => expect(current()).toBe(false));
    fireEvent.click(
      await openActions(view.container).findByRole("button", {
        name: /System Viewer.*report.csv/,
      }),
    );
    await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(3));
    expect(nativeFiles.open.mock.calls[2][0].artifact.meta.version).toBe(
      "after",
    );
    fireEvent.click(
      screen.getByRole("button", {
        name: i18n.t("workbench.activity.browser"),
      }),
    );
    expect(
      view.container.querySelector("[data-workbench-file-actions]"),
    ).toBeNull();
  });

  it("copies the active path and toggles floating from the workbench file menu without reopening the draft", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "header-file-menu",
    };
    const target: FileTarget = {
      source: "workspace",
      root: "workspace",
      path: "output/notes.md",
      preferredView: "text",
    };
    function Harness() {
      const [state, dispatch] = useReducer(filesDrawerReducer, {
        kind: "closed",
      });
      return (
        <>
          <button
            onClick={(event) =>
              dispatch({
                type: "OPEN_PREVIEW",
                target,
                trigger: event.currentTarget,
              })
            }
          >
            Open test file
          </button>
          {state.kind !== "closed" && (
            <FilesDrawer state={state} dispatch={dispatch} scope={scope} />
          )}
        </>
      );
    }
    const view = renderWithProviders(<Harness />);
    const origin = screen.getByRole("button", { name: "Open test file" });
    fireEvent.click(origin);
    const editor = await screen.findByTestId("monaco-editor");
    fireEvent.change(editor, { target: { value: "track this draft" } });
    const drawer = screen.getByRole("region", {
      name: i18n.t("workbench.tabs.workspace"),
    });
    const more = within(
      view.container.querySelector<HTMLElement>("[data-workbench-tabbar]")!,
    ).getByRole("button", {
      name: i18n.t("delivery.fileMenu"),
    });
    async function choose(action: string) {
      fireEvent.click(more);
      fireEvent.click(
        await screen.findByRole("menuitem", { name: i18n.t(action) }),
      );
    }
    fireEvent.click(more);
    const copy = await screen.findByRole("menuitem", {
      name: i18n.t("delivery.copyPath"),
    });
    fireEvent.keyDown(copy, { key: "Escape" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(more).toHaveFocus();
    await choose("delivery.copyPath");
    expect(clipboardMocks.copyText).toHaveBeenCalledWith(target.path);
    await choose("delivery.floatPreview");
    expect(drawer).toHaveAttribute("data-presentation", "floating");
    await choose("delivery.dock");
    expect(drawer).toHaveAttribute("data-presentation", "docked");
    expect(screen.getByTestId("monaco-editor")).toBe(editor);
    expect(editor).toHaveValue("track this draft");
    expect(screen.getAllByRole("tab", { name: /notes.md/ })).toHaveLength(1);
    expect(workspaceApi.saveFileContent).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("files.collapseWorkspace") }),
    );
    await waitFor(() => expect(origin).toHaveFocus());
  });

  it("opens the current unsaved buffer from the header without saving or clearing the editor", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "header-draft",
    };
    const view = renderWithProviders(
      <FilesDrawer
        scope={scope}
        runtimeSessionId="runtime-draft"
        dispatch={vi.fn()}
        state={{
          kind: "workspace",
          target: {
            source: "workspace",
            root: "workspace",
            path: "notes.md",
            preferredView: "text",
          },
          trigger: null,
        }}
      />,
    );
    const editor = await screen.findByTestId("monaco-editor");
    fireEvent.change(editor, { target: { value: "unsaved preview content" } });
    fireEvent.click(
      await openActions(view.container).findByRole("button", {
        name: /System Viewer.*notes.md/,
      }),
    );
    await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(1));
    expect(nativeFiles.open).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "artifact",
        artifactUrl: undefined,
        artifact: expect.objectContaining({
          title: "notes.md",
          textContent: "unsaved preview content",
        }),
      }),
      { ...scope, sessionId: "runtime-draft" },
      undefined,
      expect.any(Object),
    );
    expect(
      nativeFiles.open.mock.calls[0][0].artifact.binaryUrl,
    ).toBeUndefined();
    expect(workspaceApi.saveFileContent).not.toHaveBeenCalled();
    expect(editor).toHaveValue("unsaved preview content");
    expect(
      useCodingTabsStore.getState().tabsByAgent[
        "session:default:header-draft"
      ][0].dirty,
    ).toBe(true);
  });

  it.each(["profile", "memory", "daily", "digest"] as const)(
    "opens loaded %s file content from the workbench header",
    async (source) => {
      const scope = {
        kind: "session" as const,
        agentId: "default",
        sessionId: `header-${source}`,
      };
      const content =
        source === "profile" ? "profile content" : "memory content";
      const view = renderWithProviders(
        <FilesDrawer
          scope={scope}
          dispatch={vi.fn()}
          state={{
            kind: "workspace",
            target: { source, path: "notes.md", preferredView: "text" },
            trigger: null,
          }}
        />,
      );
      await waitFor(() =>
        expect(screen.getByTestId("monaco-editor")).toHaveValue(content),
      );
      fireEvent.click(
        await openActions(view.container).findByRole("button", {
          name: /System Viewer.*notes.md/,
        }),
      );
      await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(1));
      expect(nativeFiles.open).toHaveBeenCalledWith(
        expect.objectContaining({
          source: "artifact",
          artifact: expect.objectContaining({
            title: "notes.md",
            textContent: content,
          }),
        }),
        scope,
        undefined,
        expect.any(Object),
      );
      expect(
        useCodingTabsStore.getState().tabsByAgent[
          `session:default:header-${source}`
        ][0].dirty,
      ).toBe(false);
    },
  );

  it("waits for restored text content before allowing external open", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "restored-header",
    };
    const target = {
      source: "memory" as const,
      path: "notes.md",
      preferredView: "text" as const,
    };
    useCodingTabsStore.getState().openTab("session:default:restored-header", {
      path: "memory::notes.md",
      source: "memory",
      displayPath: "notes.md",
      previewKind: "text",
      preferredView: "text",
      content: "",
      dirty: false,
    });
    useCodingTabsStore
      .getState()
      .setActiveTab("session:default:restored-header", "memory::notes.md");
    let finishLoad!: (value: { content: string }) => void;
    const pending = new Promise<{ content: string }>((resolve) => {
      finishLoad = resolve;
    });
    vi.mocked(workspaceApi.loadDailyMemory).mockReturnValue(pending);
    const view = renderWithProviders(
      <FilesDrawer
        scope={scope}
        dispatch={vi.fn()}
        state={{ kind: "workspace", target, trigger: null }}
      />,
    );
    await waitFor(() => expect(finishLoad).toBeTypeOf("function"));
    expect(
      openActions(view.container).getByRole("button", {
        name: `${i18n.t("delivery.open")} notes.md`,
      }),
    ).toBeDisabled();
    expect(nativeFiles.open).not.toHaveBeenCalled();
    await act(async () => finishLoad({ content: "restored memory" }));
    await waitFor(() =>
      expect(screen.getByTestId("monaco-editor")).toHaveValue(
        "restored memory",
      ),
    );
    const open = await openActions(view.container).findByRole("button", {
      name: /System Viewer.*notes.md/,
    });
    expect(open).toBeEnabled();
    fireEvent.click(open);
    await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(1));
    expect(nativeFiles.open.mock.calls[0][0].artifact.textContent).toBe(
      "restored memory",
    );
  });

  it("normalizes SDK artifact session aliases and retains the filename extension in the header", async () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "header-generated",
    };
    const view = renderWithProviders(
      <FilesDrawer
        scope={scope}
        runtimeSessionId="header-generated"
        dispatch={vi.fn()}
        state={{
          kind: "preview",
          trigger: null,
          target: {
            source: "artifact",
            path: "generated-notes.md",
            preferredView: "text",
            artifact: {
              id: "generated-header",
              title: "generated-notes",
              extension: "md",
              mimeType: "text/markdown",
              textContent: "generated content",
              source: "generated",
              agentId: "default",
              sessionId: "default:header-generated",
            },
          },
        }}
      />,
    );
    await screen.findByTestId("monaco-editor");
    fireEvent.click(
      await openActions(view.container).findByRole("button", {
        name: /System Viewer.*generated-notes.md/,
      }),
    );
    await waitFor(() => expect(nativeFiles.open).toHaveBeenCalledTimes(1));
    expect(nativeFiles.open).toHaveBeenCalledWith(
      expect.objectContaining({
        artifact: expect.objectContaining({
          title: "generated-notes.md",
          sessionId: "header-generated",
          textContent: "generated content",
        }),
      }),
      scope,
      undefined,
      expect.any(Object),
    );
  });
});
