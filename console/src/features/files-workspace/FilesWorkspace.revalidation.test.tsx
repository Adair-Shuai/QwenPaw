import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  useCodingTabsStore,
  type EditorTab,
} from "../../stores/codingTabsStore";
import { ApiError } from "../../api/request";
import { WorkspaceSaveConflict } from "../../api/workspaceErrors";
import FilesWorkspace from "./FilesWorkspace";

const SCOPE_KEY = "agent:agent-a";
const TAB_PATH = "notes.md";

const harness = vi.hoisted(() => ({
  editorProps: null as {
    onSaveFile: (path: string, content: string) => Promise<void>;
    onTabContentChange: (path: string, content: string) => void;
    onTabDirtyChange: (path: string, dirty: boolean) => void;
    onTabSelect: (path: string) => void;
  } | null,
  getFileMetadata: vi.fn(),
  loadFileText: vi.fn(),
  saveFileContent: vi.fn(),
  uploadFiles: vi.fn(),
}));

vi.mock("../../stores/codingModeStore", () => ({
  useCodingMode: () => ({ codingMode: false }),
}));

vi.mock("../../api/modules/workspace", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api/modules/workspace")>()),
  workspaceApi: {
    getFileMetadata: harness.getFileMetadata,
    loadFileText: harness.loadFileText,
    loadMemoryFile: vi.fn(),
    saveFileContent: harness.saveFileContent,
    uploadFiles: harness.uploadFiles,
  },
}));

vi.mock("./FilesNavigator", () => ({
  default: () => <div>navigator</div>,
}));

vi.mock("./MemoryGraphView", () => ({
  default: () => <div>memory graph</div>,
}));

vi.mock("../../pages/Coding/TabbedEditor", () => ({
  default: (props: NonNullable<typeof harness.editorProps>) => {
    harness.editorProps = props;
    return <div>editor</div>;
  },
}));

vi.mock("../../pages/Coding/GitPanel", () => ({
  default: () => <div>git</div>,
}));

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((next) => {
    resolve = next;
  });
  return { promise, resolve };
}

function openCleanTab(active: boolean) {
  const tab: EditorTab = {
    path: TAB_PATH,
    displayPath: TAB_PATH,
    content: "before",
    dirty: false,
    source: "workspace",
    previewKind: "text",
    etag: "v1",
  };
  useCodingTabsStore.setState({
    tabsByAgent: { [SCOPE_KEY]: [tab] },
    activeTabByAgent: { [SCOPE_KEY]: active ? TAB_PATH : "" },
    diffsByAgent: {},
  });
}

function currentTab() {
  return useCodingTabsStore.getState().tabsByAgent[SCOPE_KEY][0];
}

describe("FilesWorkspace revalidation lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    harness.editorProps = null;
    harness.getFileMetadata.mockResolvedValue({
      path: TAB_PATH,
      size: 6,
      modified_at: "",
      preview_kind: "text",
      etag: "v1",
    });
    harness.loadFileText.mockReset();
    harness.saveFileContent.mockReset();
    harness.uploadFiles.mockReset();
    useCodingTabsStore.setState({
      tabsByAgent: {},
      activeTabByAgent: {},
      diffsByAgent: {},
    });
  });

  it("keeps reopened unsaved edits when an old instance responds", async () => {
    const oldLoad = createDeferred<{ content: string; etag: string }>();
    const reopenedLoad = createDeferred<{
      content: string;
      etag: string;
    }>();
    harness.loadFileText
      .mockReturnValueOnce(oldLoad.promise)
      .mockReturnValueOnce(reopenedLoad.promise);
    openCleanTab(true);

    const firstView = render(
      <FilesWorkspace scope={{ kind: "agent", agentId: "agent-a" }} />,
    );
    await waitFor(() => expect(harness.loadFileText).toHaveBeenCalledOnce());
    firstView.unmount();

    const reopenedView = render(
      <FilesWorkspace scope={{ kind: "agent", agentId: "agent-a" }} />,
    );
    await waitFor(() => expect(harness.loadFileText).toHaveBeenCalledTimes(2));
    act(() => {
      harness.editorProps?.onTabContentChange(TAB_PATH, "unsaved local edit");
      harness.editorProps?.onTabDirtyChange(TAB_PATH, true);
    });

    await act(async () => {
      oldLoad.resolve({ content: "old server response", etag: "old" });
      await oldLoad.promise;
    });

    expect(currentTab()).toMatchObject({
      content: "unsaved local edit",
      dirty: true,
      etag: "v1",
    });

    await act(async () => {
      reopenedLoad.resolve({ content: "new response", etag: "new" });
      await reopenedLoad.promise;
    });
    expect(currentTab()).toMatchObject({
      content: "unsaved local edit",
      dirty: true,
      etag: "v1",
    });
    reopenedView.unmount();
  });

  it("compares a conflicted draft and overwrites only the reviewed version", async () => {
    openCleanTab(true);
    harness.loadFileText.mockResolvedValue({ content: "disk", etag: "v2" });
    render(<FilesWorkspace scope={{ kind: "agent", agentId: "agent-a" }} />);
    await waitFor(() => expect(currentTab().etag).toBe("v2"));
    act(() => {
      harness.editorProps!.onTabContentChange(TAB_PATH, "draft");
      harness.editorProps!.onTabDirtyChange(TAB_PATH, true);
    });
    harness.loadFileText.mockResolvedValue({
      content: "changed again",
      etag: "v3",
    });
    harness.saveFileContent
      .mockRejectedValueOnce(new WorkspaceSaveConflict(TAB_PATH))
      .mockRejectedValueOnce(new WorkspaceSaveConflict(TAB_PATH))
      .mockResolvedValue({ etag: "v5" });
    let save!: Promise<void>;
    await act(async () => {
      save = harness
        .editorProps!.onSaveFile(TAB_PATH, "draft")
        .then(() => harness.editorProps!.onTabDirtyChange(TAB_PATH, false));
    });
    expect(currentTab()).toMatchObject({ content: "draft", dirty: true });
    const buttons = await screen.findByRole("dialog");
    const compare = buttons.querySelector(
      "button.ant-btn",
    ) as HTMLButtonElement;
    fireEvent.click(compare);
    expect(screen.getByDisplayValue("changed again")).toBeInTheDocument();
    harness.loadFileText.mockResolvedValue({
      content: "third-party edit",
      etag: "v4",
    });
    fireEvent.click(buttons.querySelector("button.ant-btn-dangerous")!);
    expect(
      await screen.findByDisplayValue("third-party edit"),
    ).toBeInTheDocument();
    expect(currentTab()).toMatchObject({ content: "draft", dirty: true });
    expect(harness.saveFileContent).toHaveBeenCalledTimes(2);
    fireEvent.click(buttons.querySelector("button.ant-btn-dangerous")!);
    await act(async () => {
      await save;
    });
    expect(currentTab()).toMatchObject({
      content: "draft",
      dirty: false,
      etag: "v5",
    });
    expect(harness.saveFileContent.mock.lastCall?.slice(0, 3)).toEqual([
      TAB_PATH,
      "draft",
      "v4",
    ]);
  });

  it("reloads the disk version only after the user selects it", async () => {
    openCleanTab(true);
    harness.loadFileText.mockResolvedValue({ content: "original", etag: "v1" });
    render(<FilesWorkspace scope={{ kind: "agent", agentId: "agent-a" }} />);
    await waitFor(() => expect(currentTab().content).toBe("original"));
    act(() => {
      harness.editorProps!.onTabContentChange(TAB_PATH, "local draft");
      harness.editorProps!.onTabDirtyChange(TAB_PATH, true);
    });
    harness.saveFileContent.mockRejectedValueOnce(
      new WorkspaceSaveConflict(TAB_PATH),
    );
    harness.loadFileText.mockResolvedValue({ content: "on disk", etag: "v2" });
    let outcome!: Promise<unknown>;
    await act(async () => {
      outcome = harness
        .editorProps!.onSaveFile(TAB_PATH, "local draft")
        .catch((error: unknown) => error);
    });
    const dialog = await screen.findByRole("dialog");
    expect(currentTab()).toMatchObject({
      content: "local draft",
      dirty: true,
      etag: "v1",
    });
    fireEvent.click(dialog.querySelectorAll("button.ant-btn")[1]);
    await act(async () => {
      expect(await outcome).toBeInstanceOf(WorkspaceSaveConflict);
    });
    expect(currentTab()).toMatchObject({
      content: "on disk",
      dirty: false,
      etag: "v2",
    });
    expect(harness.saveFileContent).toHaveBeenCalledTimes(1);
  });

  it("recreates an externally deleted file using exclusive upload", async () => {
    openCleanTab(true);
    harness.loadFileText.mockResolvedValue({ content: "original", etag: "v1" });
    render(<FilesWorkspace scope={{ kind: "agent", agentId: "agent-a" }} />);
    await waitFor(() => expect(currentTab().content).toBe("original"));
    act(() => {
      harness.editorProps!.onTabContentChange(TAB_PATH, "my draft");
      harness.editorProps!.onTabDirtyChange(TAB_PATH, true);
    });
    harness.saveFileContent.mockRejectedValueOnce(
      new WorkspaceSaveConflict(TAB_PATH),
    );
    harness.loadFileText.mockRejectedValueOnce(
      new ApiError(404, "File removed"),
    );
    let save!: Promise<void>;
    await act(async () => {
      save = harness.editorProps!.onSaveFile(TAB_PATH, "my draft");
    });
    const dialog = await screen.findByRole("dialog");
    const button = dialog.querySelector("button.ant-btn-dangerous")!;
    harness.uploadFiles.mockResolvedValueOnce({});
    harness.loadFileText.mockResolvedValueOnce({
      content: "my draft",
      etag: "restored",
    });
    fireEvent.click(button);
    await act(async () => {
      await save;
    });
    const [[file], directory, overwrite] = harness.uploadFiles.mock.calls[0];
    expect(file.name).toBe(TAB_PATH);
    expect(directory).toBe("");
    expect(overwrite).toBeUndefined();
    expect(currentTab().etag).toBe("restored");
    expect(harness.saveFileContent).toHaveBeenCalledTimes(1);
  });

  it("keeps saved content when an earlier refresh responds", async () => {
    const refresh = createDeferred<{ content: string; etag: string }>();
    harness.loadFileText.mockReturnValue(refresh.promise);
    harness.saveFileContent.mockResolvedValue({
      path: TAB_PATH,
      size: 16,
      etag: "v2",
    });
    openCleanTab(false);

    render(<FilesWorkspace scope={{ kind: "agent", agentId: "agent-a" }} />);
    act(() => harness.editorProps?.onTabSelect(TAB_PATH));
    await waitFor(() => expect(harness.loadFileText).toHaveBeenCalledOnce());
    act(() => {
      harness.editorProps?.onTabContentChange(TAB_PATH, "saved local edit");
      harness.editorProps?.onTabDirtyChange(TAB_PATH, true);
    });
    await act(async () => {
      await harness.editorProps?.onSaveFile(TAB_PATH, "saved local edit");
      harness.editorProps?.onTabDirtyChange(TAB_PATH, false);
    });

    expect(currentTab()).toMatchObject({
      content: "saved local edit",
      dirty: false,
      etag: "v2",
    });

    await act(async () => {
      refresh.resolve({ content: "before", etag: "v1" });
      await refresh.promise;
    });

    expect(currentTab()).toMatchObject({
      content: "saved local edit",
      dirty: false,
      etag: "v2",
    });
  });
});
