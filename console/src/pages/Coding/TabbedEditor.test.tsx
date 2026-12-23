// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useEffect, useRef, type ComponentProps } from "react";
import TabbedEditor from "./TabbedEditor";
import "../../components/Workspace/renderers/MarkdownRenderer";
import { useCodingTabsStore } from "../../stores/codingTabsStore";
import { rendererRegistry } from "../../components/Workspace/store/rendererRegistry";
import { updateArtifactPreview } from "../../features/files-workspace/openFilePreview";
import type { FileTarget } from "../../features/files-workspace/types";

const SCOPE_KEY = "agent:default";
const navigationMocks = vi.hoisted(() => ({
  enabled: false,
  setSelection: vi.fn(),
  reveal: vi.fn(),
}));

const pointer = {
  onDidChangeModel: vi.fn(),
  onDidChangeCursorPosition: vi.fn(),
  onDidScrollChange: vi.fn(),
  onMouseDown: vi.fn(),
  onMouseMove: vi.fn(),
  onMouseUp: vi.fn(),
  setPosition: vi.fn(),
  getSelections: () => [
    { isEmpty: () => false, getSelectionStart: () => ({ equals: () => true }) },
  ],
};

const clipboardMocks = vi.hoisted(() => ({
  copyText: vi.fn().mockResolvedValue(undefined),
  error: vi.fn(),
  success: vi.fn(),
}));

vi.mock("../../monacoSetup", () => ({}));

vi.mock("@monaco-editor/react", () => ({
  default: function MockEditor({
    value,
    onMount,
  }: {
    value: string;
    onMount?: (editor: unknown) => void;
  }) {
    const initialOnMount = useRef(onMount);
    useEffect(() => {
      if (navigationMocks.enabled)
        initialOnMount.current?.({
          getModel: () => ({
            getLanguageId: () => "python",
            getLineCount: () => 80,
            getLineMaxColumn: () => 40,
          }),
          ...pointer,
          setSelection: navigationMocks.setSelection,
          revealLinesInCenter: navigationMocks.reveal,
          focus: vi.fn(),
          onDidChangeCursorSelection: () => ({ dispose: vi.fn() }),
        });
    }, []);
    if (!navigationMocks.enabled)
      onMount?.({
        ...pointer,
        getModel: () => ({ getLanguageId: () => "markdown", uri: "test.md" }),
        getValue: () => "",
        onDidChangeCursorSelection: () => ({ dispose: vi.fn() }),
      });
    return <div data-testid="editor-value">{value}</div>;
  },
  DiffEditor: () => <div data-testid="diff-editor" />,
}));

vi.mock("../../hooks/useWorkspaceWatch", () => ({
  useWorkspaceWatch: vi.fn(),
}));

vi.mock("../../contexts/ThemeContext", () => ({
  useTheme: () => ({ isDark: false }),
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

function Harness({
  onSaveFile,
  onDownloadFile,
  onOpenFile,
  previewActive,
  previewManagedUpdates,
  navigation,
}: {
  onSaveFile: (path: string, content: string) => Promise<void>;
  onDownloadFile?: (path: string) => Promise<void>;
  onOpenFile?: (target: FileTarget) => void;
  previewActive?: boolean;
  previewManagedUpdates?: boolean;
  navigation?: ComponentProps<typeof TabbedEditor>["navigation"];
}) {
  const tabs = useCodingTabsStore(
    (state) => state.tabsByAgent[SCOPE_KEY] ?? [],
  );
  const activeTabPath = useCodingTabsStore(
    (state) => state.activeTabByAgent[SCOPE_KEY] ?? "",
  );
  const store = useCodingTabsStore();

  return (
    <TabbedEditor
      tabs={tabs}
      activeTabPath={activeTabPath}
      scopeKey={SCOPE_KEY}
      onTabSelect={(path) => store.setActiveTab(SCOPE_KEY, path)}
      onTabClose={(path) => store.closeTab(SCOPE_KEY, path)}
      onCloseOtherTabs={(path) => {
        tabs.forEach((tab) => {
          if (tab.path !== path) store.closeTab(SCOPE_KEY, tab.path);
        });
        store.setActiveTab(SCOPE_KEY, path);
      }}
      onTabDirtyChange={(path, dirty) =>
        store.setTabDirty(SCOPE_KEY, path, dirty)
      }
      onTabContentChange={(path, content) =>
        store.setTabContent(SCOPE_KEY, path, content)
      }
      onDownloadFile={onDownloadFile}
      onOpenFile={onOpenFile}
      onSaveFile={onSaveFile}
      previewActive={previewActive}
      previewManagedUpdates={previewManagedUpdates}
      navigation={navigation}
    />
  );
}

describe("TabbedEditor Markdown navigation (#8528)", () => {
  it("applies a pending file reference after the destination tab becomes active", () => {
    navigationMocks.enabled = true;
    navigationMocks.setSelection.mockClear();
    navigationMocks.reveal.mockClear();
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [
          { path: "old.py", content: "unsaved old file", dirty: true },
          { path: "target.py", content: "target", dirty: false },
        ],
      },
      activeTabByAgent: { [SCOPE_KEY]: "old.py" },
      diffsByAgent: {},
    });
    try {
      render(
        <Harness
          onSaveFile={vi.fn()}
          navigation={{ path: "target.py", line: 8, endLine: 12, sequence: 1 }}
        />,
      );
      expect(navigationMocks.setSelection).not.toHaveBeenCalled();
      act(() =>
        useCodingTabsStore.getState().setActiveTab(SCOPE_KEY, "target.py"),
      );
      expect(navigationMocks.setSelection).toHaveBeenLastCalledWith(
        expect.objectContaining({ startLineNumber: 8, endLineNumber: 12 }),
      );
      expect(navigationMocks.reveal).toHaveBeenLastCalledWith(8, 12);
      expect(
        useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY][0],
      ).toMatchObject({ content: "unsaved old file", dirty: true });
    } finally {
      navigationMocks.enabled = false;
    }
  });
  it.each([
    ["docs/a.md", undefined],
    ["workspace-root::docs/a.md", "workspace"],
    [
      "project:C:/Projects/secondary::docs/a.md",
      "project:C:/Projects/secondary",
    ],
  ] as const)("retains the root of persisted tab %s", async (path, root) => {
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [{ path, content: "[next](./b.md)", dirty: false }],
      },
      activeTabByAgent: { [SCOPE_KEY]: path },
      diffsByAgent: {},
    });
    const onOpenFile = vi.fn();
    render(<Harness onSaveFile={vi.fn()} onOpenFile={onOpenFile} />);
    fireEvent.click(
      await screen.findByRole("link", { name: "next" }, { timeout: 12_000 }),
    );
    expect(onOpenFile).toHaveBeenCalledWith({
      source: "workspace",
      path: "docs/b.md",
      root,
    });
  });
});

describe("TabbedEditor preview activity", () => {
  it("autosaves only opted-in versioned Markdown after editing stops", async () => {
    const path = "report.md";
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [
          {
            path,
            content: "# Report",
            dirty: true,
            source: "workspace",
            etag: "v1",
          },
        ],
      },
      activeTabByAgent: { [SCOPE_KEY]: path },
      diffsByAgent: { [SCOPE_KEY]: {} },
    });
    const save = vi.fn(async () => undefined);
    vi.useFakeTimers();
    const view = render(<Harness onSaveFile={save} />);
    try {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(save).not.toHaveBeenCalled();
      fireEvent.click(
        screen.getByRole("checkbox", { name: /Autosave|自动保存/ }),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1200);
      });
      act(() =>
        useCodingTabsStore
          .getState()
          .setTabContent(SCOPE_KEY, path, "# Latest"),
      );
      await act(async () => {
        await vi.advanceTimersByTimeAsync(900);
      });
      expect(save).not.toHaveBeenCalled();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(save).toHaveBeenCalledTimes(1);
      expect(save).toHaveBeenCalledWith(path, "# Latest");
      save.mockRejectedValueOnce(new Error("disk unavailable"));
      act(() => {
        useCodingTabsStore.getState().setTabContent(SCOPE_KEY, path, "# Draft");
        useCodingTabsStore.getState().setTabDirty(SCOPE_KEY, path, true);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(save).toHaveBeenCalledTimes(2);
      expect(
        useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY][0],
      ).toMatchObject({
        dirty: true,
        content: "# Draft",
      });
      expect(screen.getByText(/retry manually|手动重试/)).toBeVisible();
    } finally {
      view.unmount();
      vi.useRealTimers();
    }
  });

  it("keeps legacy artifact subscriptions unless its host manages updates", async () => {
    const artifact = {
      id: "managed-update-artifact",
      title: "generated.md",
      source: "generated" as const,
      mimeType: "text/markdown",
      textContent: "# Initial generated content",
    };
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [
          {
            path: "artifact::generated.md",
            displayPath: "generated.md",
            content: artifact.textContent,
            dirty: false,
            source: "artifact",
            previewKind: "text",
            artifact,
          },
        ],
      },
      activeTabByAgent: { [SCOPE_KEY]: "artifact::generated.md" },
      diffsByAgent: { [SCOPE_KEY]: {} },
    });
    const onSaveFile = vi.fn(async () => undefined);
    const view = render(<Harness onSaveFile={onSaveFile} />);
    await screen.findByRole(
      "heading",
      { name: "Initial generated content" },
      { timeout: 12_000 },
    );
    act(() =>
      updateArtifactPreview(artifact.id, { textContent: "# Legacy update" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Legacy update" }),
    ).toBeInTheDocument();

    view.rerender(<Harness onSaveFile={onSaveFile} previewManagedUpdates />);
    act(() =>
      updateArtifactPreview(artifact.id, {
        textContent: "# Bypassed store update",
      }),
    );
    expect(
      screen.queryByRole("heading", { name: "Bypassed store update" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Legacy update" }),
    ).toBeInTheDocument();
  });

  it("releases hidden renderer resources and retains tabs and unsaved content", async () => {
    const mounted = vi.fn();
    const disposed = vi.fn();
    const registration = rendererRegistry.register({
      id: "test-resource-preview",
      name: "Resource Preview",
      mimeTypes: ["application/x-resource-preview"],
      extensions: ["resourcepreview"],
      component: function ResourcePreview() {
        useEffect(() => {
          mounted();
          return () => disposed();
        }, []);
        return <div data-testid="resource-preview">Preview resource</div>;
      },
    });
    const tab = {
      path: "scene.resourcepreview",
      content: "unsaved scene",
      dirty: true,
      previewKind: "binary" as const,
      artifact: {
        id: "resource-artifact",
        title: "scene.resourcepreview",
        source: "generated" as const,
        mimeType: "application/x-resource-preview",
        textContent: "unsaved scene",
      },
    };
    useCodingTabsStore.setState({
      tabsByAgent: { [SCOPE_KEY]: [tab] },
      activeTabByAgent: { [SCOPE_KEY]: tab.path },
      diffsByAgent: { [SCOPE_KEY]: {} },
    });
    const onSaveFile = vi.fn(async () => undefined);
    const view = render(
      <Harness onSaveFile={onSaveFile} previewActive={false} />,
    );
    try {
      expect(mounted).not.toHaveBeenCalled();
      expect(
        screen.getByRole("tab", { name: /scene.resourcepreview/i }),
      ).toBeInTheDocument();
      view.rerender(<Harness onSaveFile={onSaveFile} />);
      expect(await screen.findByTestId("resource-preview")).toBeInTheDocument();
      expect(mounted).toHaveBeenCalledTimes(1);

      view.rerender(<Harness onSaveFile={onSaveFile} previewActive={false} />);
      expect(screen.queryByTestId("resource-preview")).not.toBeInTheDocument();
      expect(disposed).toHaveBeenCalledTimes(1);
      expect(useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY]).toEqual([
        tab,
      ]);
      expect(useCodingTabsStore.getState().activeTabByAgent[SCOPE_KEY]).toBe(
        tab.path,
      );

      view.rerender(<Harness onSaveFile={onSaveFile} previewActive />);
      expect(await screen.findByTestId("resource-preview")).toBeInTheDocument();
      expect(mounted).toHaveBeenCalledTimes(2);
    } finally {
      view.unmount();
      registration.dispose();
    }
    expect(disposed).toHaveBeenCalledTimes(2);
  });
});

describe("TabbedEditor diff resolution", () => {
  beforeEach(() => {
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [{ path: "hello.txt", content: "original", dirty: false }],
      },
      activeTabByAgent: { [SCOPE_KEY]: "hello.txt" },
      diffsByAgent: {
        [SCOPE_KEY]: {
          "hello.txt": { original: "original", modified: "changed" },
        },
      },
    });
  });

  it("saves the restored content after undo instead of a stale empty editor", async () => {
    const onSaveFile = vi.fn(async () => undefined);
    const { container } = render(<Harness onSaveFile={onSaveFile} />);

    const undoLabel = await screen.findByText(/undoAll|全部回退/i);
    fireEvent.click(undoLabel.closest("button") as HTMLButtonElement);

    await waitFor(() => {
      expect(onSaveFile).toHaveBeenCalledWith("hello.txt", "original");
      expect(
        useCodingTabsStore.getState().diffsByAgent[SCOPE_KEY],
      ).not.toHaveProperty("hello.txt");
    });

    fireEvent.keyDown(container.firstElementChild as HTMLElement, {
      key: "s",
      ctrlKey: true,
    });

    await waitFor(() => {
      expect(onSaveFile).toHaveBeenLastCalledWith("hello.txt", "original");
    });
    expect(onSaveFile).not.toHaveBeenCalledWith("hello.txt", "");
  });
});

describe("TabbedEditor clipboard action", () => {
  beforeEach(() => {
    clipboardMocks.copyText.mockClear();
    clipboardMocks.success.mockClear();
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [
          {
            path: "hello.txt",
            content: "unsaved content",
            dirty: true,
            previewKind: "text",
          },
        ],
      },
      activeTabByAgent: { [SCOPE_KEY]: "hello.txt" },
      diffsByAgent: { [SCOPE_KEY]: {} },
    });
  });

  it("copies the current in-memory file content", async () => {
    render(
      <Harness
        onSaveFile={vi.fn(async () => undefined)}
        onDownloadFile={vi.fn(async () => undefined)}
      />,
    );
    const copyButton = screen.getByRole("button", { name: /copy|复制/i });
    const downloadButton = screen.getByRole("button", {
      name: /download|下载/i,
    });

    expect(
      copyButton.compareDocumentPosition(downloadButton) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(clipboardMocks.copyText).toHaveBeenCalledWith("unsaved content");
      expect(clipboardMocks.success).toHaveBeenCalled();
    });
  });
});

describe("TabbedEditor tab context menu", () => {
  beforeEach(() => {
    useCodingTabsStore.setState({
      tabsByAgent: {
        [SCOPE_KEY]: [
          { path: "one.txt", content: "one", dirty: false },
          { path: "two.txt", content: "two", dirty: false },
          { path: "three.txt", content: "three", dirty: false },
        ],
      },
      activeTabByAgent: { [SCOPE_KEY]: "one.txt" },
      diffsByAgent: { [SCOPE_KEY]: {} },
    });
  });

  it("closes the tab that was right-clicked", async () => {
    render(<Harness onSaveFile={vi.fn(async () => undefined)} />);

    fireEvent.contextMenu(screen.getByRole("tab", { name: /two\.txt/i }));
    fireEvent.click(await screen.findByText(/closeTab|关闭标签页/i));

    await waitFor(() => {
      expect(
        useCodingTabsStore
          .getState()
          .tabsByAgent[SCOPE_KEY].map((tab) => tab.path),
      ).toEqual(["one.txt", "three.txt"]);
      expect(useCodingTabsStore.getState().activeTabByAgent[SCOPE_KEY]).toBe(
        "one.txt",
      );
    });
  });

  it("keeps and activates the tab used to close the others", async () => {
    render(<Harness onSaveFile={vi.fn(async () => undefined)} />);

    fireEvent.contextMenu(screen.getByRole("tab", { name: /two\.txt/i }));
    fireEvent.click(await screen.findByText(/closeOtherTabs|关闭其他标签页/i));

    await waitFor(() => {
      expect(useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY]).toHaveLength(
        1,
      );
      expect(useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY][0].path).toBe(
        "two.txt",
      );
      expect(useCodingTabsStore.getState().activeTabByAgent[SCOPE_KEY]).toBe(
        "two.txt",
      );
    });
  });

  it("closes a tab with the middle mouse button", async () => {
    render(<Harness onSaveFile={vi.fn(async () => undefined)} />);

    fireEvent(
      screen.getByRole("tab", { name: /two\.txt/i }),
      new MouseEvent("auxclick", { bubbles: true, button: 1 }),
    );

    await waitFor(() => {
      expect(
        useCodingTabsStore
          .getState()
          .tabsByAgent[SCOPE_KEY].map((tab) => tab.path),
      ).toEqual(["one.txt", "three.txt"]);
    });
  });

  it("searches and activates a file from the open-files panel", async () => {
    render(<Harness onSaveFile={vi.fn(async () => undefined)} />);

    fireEvent.click(
      screen.getByRole("button", { name: /openFiles|已打开文件/i }),
    );
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByRole("searchbox"), {
      target: { value: "two" },
    });

    expect(within(dialog).getByText("two.txt")).toBeInTheDocument();
    expect(within(dialog).queryByText("three.txt")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByText("two.txt"));

    await waitFor(() => {
      expect(useCodingTabsStore.getState().activeTabByAgent[SCOPE_KEY]).toBe(
        "two.txt",
      );
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("closes every tab from the open-files panel", async () => {
    render(<Harness onSaveFile={vi.fn(async () => undefined)} />);

    fireEvent.click(
      screen.getByRole("button", { name: /openFiles|已打开文件/i }),
    );
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: /closeAllTabs|关闭全部标签页/i,
      }),
    );

    await waitFor(() => {
      expect(useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY]).toEqual([]);
    });
  });
});

describe("TabbedEditor hosted preview controls", () => {
  it("refreshes content and exposes common file actions in one toolbar", async () => {
    const onLoadFile = vi.fn(async () => "<h1>Updated</h1>");
    const onContentChange = vi.fn();
    const onDownloadFile = vi.fn(async () => undefined);
    const onRevealFile = vi.fn(async () => undefined);

    render(
      <TabbedEditor
        tabs={[
          {
            path: "index.html",
            displayPath: "index.html",
            content: "<h1>Before</h1>",
            dirty: false,
            source: "workspace",
            previewKind: "text",
          },
        ]}
        activeTabPath="index.html"
        scopeKey={SCOPE_KEY}
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
        onCloseOtherTabs={vi.fn()}
        onTabDirtyChange={vi.fn()}
        onTabContentChange={onContentChange}
        onLoadFile={onLoadFile}
        onDownloadFile={onDownloadFile}
        onRevealFile={onRevealFile}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /reload|重新加载|刷新/i }),
    );
    await waitFor(() => {
      expect(onLoadFile).toHaveBeenCalledWith("index.html");
      expect(onContentChange).toHaveBeenCalledWith(
        "index.html",
        "<h1>Updated</h1>",
      );
    });

    fireEvent.click(screen.getByRole("button", { name: /download|下载/i }));
    fireEvent.click(
      screen.getByRole("button", { name: /file manager|文件夹/i }),
    );
    expect(onDownloadFile).toHaveBeenCalledWith("index.html");
    expect(onRevealFile).toHaveBeenCalledWith("index.html");
  });

  it("lets generated artifacts save from preview mode", async () => {
    const onSaveFile = vi.fn(async () => undefined);

    render(
      <TabbedEditor
        tabs={[
          {
            path: "artifact::AI 回复.md",
            displayPath: "AI 回复.md",
            content: "# Hello",
            dirty: false,
            source: "artifact",
            previewKind: "text",
            readOnly: false,
          },
        ]}
        activeTabPath="artifact::AI 回复.md"
        scopeKey={SCOPE_KEY}
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
        onCloseOtherTabs={vi.fn()}
        onTabDirtyChange={vi.fn()}
        onTabContentChange={vi.fn()}
        onSaveFile={onSaveFile}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: /saveToWorkspace|保存到工作区/i }),
    );
    await waitFor(() => {
      expect(onSaveFile).toHaveBeenCalledWith(
        "artifact::AI 回复.md",
        "# Hello",
      );
    });
  });

  it("uses the same preview and edit switch as workspace markdown files", () => {
    render(
      <TabbedEditor
        tabs={[
          {
            path: "artifact::默认文件名太容易撞.md",
            displayPath: "默认文件名太容易撞.md",
            content: "# Hello",
            dirty: false,
            source: "artifact",
            previewKind: "text",
            readOnly: false,
          },
        ]}
        activeTabPath="artifact::默认文件名太容易撞.md"
        scopeKey={SCOPE_KEY}
        onTabSelect={vi.fn()}
        onTabClose={vi.fn()}
        onCloseOtherTabs={vi.fn()}
        onTabDirtyChange={vi.fn()}
        onTabContentChange={vi.fn()}
        onSaveFile={vi.fn(async () => undefined)}
      />,
    );

    const preview = screen.getByRole("button", {
      name: /preview|预览|files\.preview/i,
    });
    const edit = screen.getByRole("button", {
      name: /edit|编辑|files\.edit/i,
    });
    expect(preview).toBeInTheDocument();
    expect(edit).toBeInTheDocument();

    fireEvent.click(edit);
    expect(screen.getByTestId("editor-value")).toHaveTextContent("# Hello");
    const element = document.createElement("div");
    element.className = "view-lines";
    const position = { lineNumber: 1, column: 3 };
    const mouse = (posx: number, detail = 1) => ({
      target: { element, position },
      event: { leftButton: true, detail, posx, posy: 10 },
    });
    const down = pointer.onMouseDown.mock.calls.slice(-1)[0][0];
    const up = pointer.onMouseUp.mock.calls.slice(-1)[0][0];
    pointer.setPosition.mockClear();
    down(mouse(10));
    up(mouse(12));
    expect(pointer.setPosition).toHaveBeenCalledWith(position);
    down(mouse(10, 2));
    up(mouse(10, 2));
    down(mouse(10));
    up(mouse(40));
    expect(pointer.setPosition).toHaveBeenCalledTimes(1);
  });
});
