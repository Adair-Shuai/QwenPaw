// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  SessionFilesScope,
  TurnFileDiff,
  TurnFileManifest,
} from "../../api/modules/turnFiles";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  diff: vi.fn(),
  downloadFile: vi.fn(),
  downloadBundle: vi.fn(),
  openNative: vi.fn(),
}));
vi.mock("../../api/modules/turnFiles", () => ({
  TURN_FILES_UPDATED_EVENT: "qwenpaw:turn-files-updated",
  turnFilesSessionId: (scope: SessionFilesScope) =>
    scope.sessionId.replace("route-", "runtime-"),
  turnFilesApi: {
    ...mocks,
    fileUrl: (
      scope: SessionFilesScope,
      turn: string,
      file: string,
      version: string,
    ) =>
      `/api/agents/${scope.agentId}/workspace/turn-files/${turn}/files/${file}?version=${version}&session_id=${scope.sessionId}`,
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, options?: { count?: number }) =>
      options?.count == null ? key : `${key}:${options.count}`,
  }),
}));
vi.mock("./TurnFileDiffViewer", () => ({
  default: ({ diff }: { diff: TurnFileDiff }) => (
    <div data-testid="read-only-diff">
      {diff.before} → {diff.after}
    </div>
  ),
}));
vi.mock("./deliveryFileNative", async (original) => ({
  ...(await original<typeof import("./deliveryFileNative")>()),
  isDeliveryNativeAvailable: () => true,
  listDeliveryApplications: vi.fn(async () => ({
    applications: [{ id: "default", name: "Test App", isDefault: true }],
    canOpenDefault: true,
    canChooseApplication: true,
  })),
  openDeliveryFile: mocks.openNative,
}));
import TurnFileSummary from "./TurnFileSummary";

const scope: SessionFilesScope = {
  kind: "session",
  agentId: "agent-a",
  sessionId: "route-a",
  chatId: "chat-a",
};
function manifest(patch: Partial<TurnFileManifest> = {}): TurnFileManifest {
  return {
    id: "turn-a",
    response_id: "response-real-a",
    client_message_id: "client-a",
    session_id: "runtime-a",
    agent_id: "agent-a",
    status: "completed",
    started_at: "2026-10-30T10:00:00Z",
    finished_at: "2026-10-30T10:01:00Z",
    incomplete: false,
    warnings: [],
    overlap: false,
    files: [
      {
        id: "file-a",
        root: "project",
        path: "output/report.md",
        name: "report.md",
        status: "modified",
        size: 20,
        before_size: 10,
        binary: false,
        additions: 3,
        deletions: 1,
        before_available: true,
        after_available: true,
        delivered: true,
      },
    ],
    ...patch,
  };
}
function renderSummary(
  props: Partial<React.ComponentProps<typeof TurnFileSummary>> = {},
) {
  return render(
    <TurnFileSummary
      scope={scope}
      responseId="response-real-a"
      clientMessageId="client-a"
      completed
      fallback={<p>legacy file hints</p>}
      {...props}
    />,
  );
}

async function openFileMenu(name: string) {
  const trigger = await screen.findByRole("button", {
    name: `turnFiles.openArchive ${name}`,
  });
  fireEvent.contextMenu(trigger);
  return screen.findByRole("menu");
}

async function fileMenuItem(name: string, label: string) {
  const menu = await openFileMenu(name);
  return within(menu).findByRole("menuitem", {
    name: label.startsWith("turnFiles.download") ? "delivery.saveAs" : label,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.list.mockResolvedValue({ turns: [manifest()] });
  mocks.downloadFile.mockResolvedValue(undefined);
  mocks.downloadBundle.mockResolvedValue(undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("TurnFileSummary", () => {
  it("disambiguates same-name archived deliverables with the shortest parent suffix", async () => {
    const first = {
      ...manifest().files[0],
      name: "report.md",
      path: "long/run-a/output/report.md",
    };
    const second = {
      ...first,
      id: "file-b",
      path: "long/run-b/output/report.md",
    };
    mocks.list.mockResolvedValue({
      turns: [manifest({ files: [first, second] })],
    });
    const deliveryCard = renderSummary();
    expect(
      await screen.findByRole("button", {
        name: "turnFiles.openArchive run-a/output/report.md",
      }),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", {
        name: "turnFiles.download run-b/output/report.md",
      }),
    );
    await waitFor(() =>
      expect(mocks.downloadFile).toHaveBeenCalledWith(
        { ...scope, sessionId: "runtime-a" },
        "turn-a",
        second,
        "after",
      ),
    );
    deliveryCard.unmount();

    mocks.list.mockResolvedValue({
      turns: [
        manifest({
          files: [first, second].map((file) => ({
            ...file,
            delivered: false,
            status: "created",
            before_available: false,
            before_size: 0,
            deletions: 0,
          })),
        }),
      ],
    });
    renderSummary();
    for (const path of ["run-a/output/report.md", "run-b/output/report.md"]) {
      expect(
        await screen.findByRole("button", {
          name: `turnFiles.openArchive ${path}`,
        }),
      ).toBeVisible();
      expect(
        screen.getByRole("button", { name: `turnFiles.diff ${path}` }),
      ).toBeEnabled();
    }
  });
  it("keeps browser card and primary preview on the archived version with menu downloads", async () => {
    const turn = manifest();
    const preview = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", preview);
    try {
      renderSummary();
      fireEvent.click(
        await screen.findByRole("button", {
          name: "turnFiles.openArchive report.md",
        }),
      );
      fireEvent.click(
        await screen.findByRole("button", {
          name: "delivery.openUsing report.md",
        }),
      );
      expect(preview).toHaveBeenCalledTimes(1);
      expect(mocks.openNative).toHaveBeenCalledWith(
        expect.objectContaining({
          artifact: expect.objectContaining({
            meta: expect.objectContaining({ version: "after" }),
          }),
        }),
        { ...scope, sessionId: "runtime-a" },
        undefined,
        expect.any(Object),
      );
      for (const [event] of preview.mock.calls) {
        expect((event as CustomEvent).detail).toMatchObject({
          agentId: scope.agentId,
          sessionId: scope.sessionId,
          chatId: scope.chatId,
          target: {
            source: "artifact",
            path: "output/report.md",
            artifact: {
              sessionId: "runtime-a",
              meta: {
                turnFileArchive: true,
                turnId: "turn-a",
                fileId: "file-a",
                version: "after",
              },
            },
          },
        });
      }
      expect(
        screen.queryByRole("menuitem", { name: "delivery.saveAs" }),
      ).not.toBeInTheDocument();
      fireEvent.click(await fileMenuItem("report.md", "turnFiles.download"));
      await waitFor(() =>
        expect(mocks.downloadFile).toHaveBeenCalledWith(
          { ...scope, sessionId: "runtime-a" },
          "turn-a",
          turn.files[0],
          "after",
        ),
      );
      expect(mocks.downloadFile).toHaveBeenCalledTimes(1);
      expect(preview).toHaveBeenCalledTimes(1);
      expect(mocks.openNative).toHaveBeenCalledWith(
        expect.objectContaining({
          artifact: expect.objectContaining({
            meta: expect.objectContaining({ version: "after" }),
          }),
        }),
        { ...scope, sessionId: "runtime-a" },
        undefined,
        expect.any(Object),
      );
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", preview);
    }
  });

  it("disables unavailable browser delivery actions while retaining the available turn archive", async () => {
    const turn = manifest();
    turn.files.push({
      ...turn.files[0],
      id: "unavailable",
      name: "missing.pdf",
      path: "output/missing.pdf",
      binary: true,
      before_available: false,
      after_available: false,
    });
    mocks.list.mockResolvedValue({ turns: [turn] });
    const preview = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", preview);
    try {
      renderSummary();
      const card = await screen.findByRole("button", {
        name: "turnFiles.openArchive missing.pdf",
      });
      expect(card).toBeDisabled();
      fireEvent.click(card);
      const primary = screen.getByRole("button", {
        name: "delivery.open missing.pdf",
      });
      expect(primary).toBeDisabled();
      fireEvent.click(primary);
      const download = await fileMenuItem("missing.pdf", "turnFiles.download");
      expect(download).toHaveAttribute("aria-disabled", "true");
      fireEvent.click(download);
      expect(mocks.downloadFile).not.toHaveBeenCalled();
      expect(preview).not.toHaveBeenCalled();
      const bundle = screen.getByRole("button", {
        name: "turnFiles.downloadTurn",
      });
      expect(bundle).toBeEnabled();
      fireEvent.click(bundle);
      await waitFor(() =>
        expect(mocks.downloadBundle).toHaveBeenCalledWith(
          { ...scope, sessionId: "runtime-a" },
          "turn-a",
        ),
      );
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", preview);
    }
  });

  it("shows delivered images inline and links archived sibling pages without inventing deliveries", async () => {
    const image = {
      ...manifest().files[0],
      id: "image",
      name: "preview.png",
      path: "design/preview.png",
      binary: true,
    };
    const page = {
      ...image,
      id: "html",
      name: "index.html",
      path: "design/index.html",
      binary: false,
      delivered: false,
    };
    const unrelated = { ...page, id: "unrelated", path: "another/index.html" };
    const missing = {
      ...page,
      id: "missing",
      name: "missing.html",
      path: "design/missing.html",
      after_available: false,
    };
    mocks.list.mockResolvedValue({
      turns: [manifest({ files: [image, page, unrelated, missing] })],
    });
    const open = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", open);
    try {
      renderSummary();
      const thumbnail = await screen.findByRole("img", { name: "preview.png" });
      expect(thumbnail).toHaveAttribute(
        "src",
        expect.stringContaining("turn-a/files/image?version=after"),
      );
      expect(screen.getByText("turnFiles.deliveredCount:1")).toBeVisible();
      const pages = screen.getByRole("navigation", {
        name: "turnFiles.relatedPages",
      });
      expect(within(pages).getAllByRole("button")).toHaveLength(1);
      fireEvent.click(
        within(pages).getByRole("button", {
          name: "turnFiles.openRelatedPage index.html",
        }),
      );
      expect(open.mock.calls[0][0].detail.target.artifact.meta).toMatchObject({
        turnFileArchive: true,
        fileId: "html",
        turnSessionId: "runtime-a",
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: "turnFiles.previewImage preview.png",
        }),
      );
      const viewer = await screen.findByRole("dialog", {
        name: "turnFiles.previewImage preview.png",
      });
      expect(
        within(viewer).getByRole("img", { name: "preview.png" }),
      ).toHaveAttribute("src", thumbnail.getAttribute("src"));
      expect(open).toHaveBeenCalledTimes(1);
      fireEvent.keyDown(viewer, { key: "Escape", keyCode: 27 });
      expect(viewer).not.toBeInTheDocument();
      fireEvent.error(thumbnail);
      expect(screen.getByText("turnFiles.imagePreviewFailed")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "turnFiles.retry" }));
      expect(screen.getByRole("img", { name: "preview.png" })).toHaveAttribute(
        "src",
        thumbnail.getAttribute("src"),
      );
      expect(
        screen.getByRole("button", {
          name: "turnFiles.openArchive preview.png",
        }),
      ).toBeEnabled();
      expect(
        await fileMenuItem("preview.png", "turnFiles.download"),
      ).not.toHaveAttribute("aria-disabled", "true");
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", open);
    }
  });

  it("renders four deliveries before expanding and retains each immutable file scope", async () => {
    const files = Array.from({ length: 6 }, (_, index) => ({
      ...manifest().files[0],
      id: `delivery-${index}`,
      name: `delivery-${index}.md`,
      path: `reports/delivery-${index}.md`,
    }));
    mocks.list.mockResolvedValue({ turns: [manifest({ files })] });
    const preview = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", preview);
    try {
      const { container } = renderSummary();
      await screen.findByText("delivery-0.md");
      expect(container.querySelectorAll('[data-featured="true"]')).toHaveLength(
        4,
      );
      expect(screen.queryByText("delivery-4.md")).not.toBeInTheDocument();
      const expand = screen.getByRole("button", {
        name: "turnFiles.showAll:6",
      });
      fireEvent.click(expand);
      expect(container.querySelectorAll('[data-featured="true"]')).toHaveLength(
        6,
      );
      fireEvent.click(
        screen.getByRole("button", {
          name: "turnFiles.openArchive delivery-5.md",
        }),
      );
      expect(preview.mock.calls[0][0].detail).toMatchObject({
        agentId: "agent-a",
        sessionId: "route-a",
        chatId: "chat-a",
        target: {
          path: "reports/delivery-5.md",
          root: "project",
          artifact: {
            sessionId: "runtime-a",
            meta: {
              turnId: "turn-a",
              fileId: "delivery-5",
              version: "after",
            },
          },
        },
      });
      fireEvent.click(
        screen.getByRole("button", { name: "turnFiles.collapse" }),
      );
      expect(container.querySelectorAll('[data-featured="true"]')).toHaveLength(
        4,
      );
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", preview);
    }
  });

  it("previews and downloads the previous immutable version from the compact file menu", async () => {
    const preview = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", preview);
    try {
      renderSummary();
      fireEvent.click(await screen.findByText("turnFiles.versionDetails"));
      fireEvent.click(
        await screen.findByRole("button", {
          name: "turnFiles.openBefore report.md",
        }),
      );
      expect(preview.mock.calls[0][0].detail).toMatchObject({
        agentId: "agent-a",
        sessionId: "route-a",
        chatId: "chat-a",
        target: {
          artifact: {
            sessionId: "runtime-a",
            meta: {
              turnId: "turn-a",
              fileId: "file-a",
              version: "before",
            },
          },
        },
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: "turnFiles.downloadPrevious report.md",
        }),
      );
      await waitFor(() =>
        expect(mocks.downloadFile).toHaveBeenCalledWith(
          { ...scope, sessionId: "runtime-a" },
          "turn-a",
          manifest().files[0],
          "before",
        ),
      );
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", preview);
    }
  });

  it("prioritizes deliveries and keeps secondary archived changes accessible after expansion", async () => {
    const delivered = manifest().files[0];
    const removed = {
      ...delivered,
      id: "removed",
      name: "old.md",
      path: "old.md",
      status: "deleted" as const,
      delivered: false,
      after_available: false,
    };
    mocks.list.mockResolvedValue({
      turns: [manifest({ files: [removed, delivered] })],
    });
    mocks.diff.mockResolvedValue({
      before: "old",
      after: "",
      truncated: false,
    });
    renderSummary();
    const primary = await screen.findByRole("button", {
      name: "turnFiles.openArchive report.md",
    });
    expect(primary).toBeVisible();
    const secondary = screen
      .getByText("turnFiles.otherChanges")
      .closest("details")!;
    const before = within(secondary).getByText("old.md");
    expect(before).not.toBeVisible();
    fireEvent.click(within(secondary).getByText("turnFiles.otherChanges"));
    expect(before).toBeVisible();
    await openFileMenu("old.md");
    expect(
      screen.queryByRole("menuitem", { name: "turnFiles.openCurrent" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "turnFiles.diff" }));
    expect(await screen.findByTestId("read-only-diff")).toHaveTextContent(
      "old →",
    );
    fireEvent.click(within(secondary).getByText("turnFiles.otherChanges"));
    expect(screen.getByTestId("read-only-diff")).not.toBeVisible();
    fireEvent.click(within(secondary).getByText("turnFiles.otherChanges"));
    expect(screen.getByTestId("read-only-diff")).toBeVisible();
    expect(mocks.diff).toHaveBeenCalledTimes(1);
    fireEvent.click(await fileMenuItem("old.md", "turnFiles.downloadBefore"));
    await waitFor(() =>
      expect(mocks.downloadFile).toHaveBeenCalledWith(
        { ...scope, sessionId: "runtime-a" },
        "turn-a",
        removed,
        "before",
      ),
    );
  });

  it("reveals the other changes when switching the comparison from a generated result", async () => {
    const result = { ...manifest().files[0], delivered: false };
    const change = {
      ...result,
      id: "notes",
      name: "notes.md",
      path: "notes.md",
    };
    mocks.list.mockResolvedValue({
      turns: [manifest({ files: [result, change] })],
    });
    mocks.diff
      .mockResolvedValueOnce({
        before: "draft",
        after: "report",
        truncated: false,
      })
      .mockResolvedValueOnce({
        before: "draft",
        after: "notes",
        truncated: false,
      });
    renderSummary();
    fireEvent.click(await fileMenuItem("report.md", "turnFiles.diff"));
    expect(await screen.findByTestId("read-only-diff")).toHaveTextContent(
      "report",
    );
    const changes = screen
      .getByText("turnFiles.otherChanges")
      .closest("details");
    expect(changes).not.toHaveAttribute("open");
    fireEvent.click(
      screen.getByRole("button", { name: "turnFiles.selectFile report.md" }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: /notes.md/ }));
    expect(changes).toHaveAttribute("open");
    const diff = await within(changes!).findByTestId("read-only-diff");
    expect(diff).toBeVisible();
    expect(diff).toHaveTextContent("notes");
  });

  it("expands delivery and change lists independently without hiding unavailable deliveries", async () => {
    const file = manifest().files[0];
    const changes = Array.from({ length: 7 }, (_, index) => ({
      ...file,
      id: `change-${index}`,
      name: `change-${index}.md`,
      delivered: false,
    }));
    const deliveries = Array.from({ length: 7 }, (_, index) => ({
      ...file,
      id: `delivery-${index}`,
      name: `delivery-${index}.md`,
      after_available: index !== 0,
    }));
    mocks.list.mockResolvedValue({
      turns: [manifest({ files: [...changes, ...deliveries] })],
    });
    renderSummary();
    expect(
      await screen.findByRole("button", {
        name: "turnFiles.openArchive delivery-0.md",
      }),
    ).toBeDisabled();
    expect(screen.getByText("turnFiles.unavailable")).toBeVisible();
    expect(screen.queryByText("delivery-6.md")).not.toBeInTheDocument();
    const expandDeliveries = screen
      .getAllByRole("button", { name: "turnFiles.showAll:7" })
      .find((button) => !button.closest("details"))!;
    fireEvent.click(expandDeliveries);
    expect(screen.getByText("delivery-6.md")).toBeVisible();
    const secondary = screen
      .getByText("turnFiles.otherChanges")
      .closest("details")!;
    fireEvent.click(within(secondary).getByText("turnFiles.otherChanges"));
    expect(screen.queryByText("change-6.md")).not.toBeInTheDocument();
    fireEvent.click(
      within(secondary).getByRole("button", { name: "turnFiles.showAll:7" }),
    );
    expect(screen.getByText("change-6.md")).toBeVisible();
    fireEvent.click(expandDeliveries);
    expect(screen.queryByText("delivery-6.md")).not.toBeInTheDocument();
    expect(screen.getByText("change-6.md")).toBeVisible();
  });

  it("does not represent unknown line counts as zero changes", async () => {
    const turn = manifest();
    turn.files[0] = {
      ...turn.files[0],
      additions: undefined,
      deletions: undefined,
    };
    mocks.list.mockResolvedValue({ turns: [turn] });
    renderSummary();
    await screen.findByRole("region", { name: "turnFiles.title" });
    expect(
      screen.queryByLabelText("turnFiles.lineChanges"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("+0")).not.toBeInTheDocument();
  });

  it("keeps polling an empty running manifest after the chat response ends", async () => {
    vi.useFakeTimers();
    mocks.list
      .mockResolvedValueOnce({
        turns: [manifest({ status: "running", files: [] })],
      })
      .mockResolvedValue({ turns: [manifest({ status: "cancelled" })] });
    renderSummary();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(screen.getByText("legacy file hints")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("turnFiles.capturing");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    expect(
      screen.getByRole("region", { name: "turnFiles.title" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("legacy file hints")).not.toBeInTheDocument();
    expect(screen.getByText("turnFiles.interrupted")).toBeInTheDocument();
    expect(screen.queryByText("turnFiles.capturing")).not.toBeInTheDocument();
  });

  it("offers a real retry when capture is still running after bounded polling", async () => {
    vi.useFakeTimers();
    mocks.list.mockResolvedValue({
      turns: [manifest({ status: "running", files: [] })],
    });
    renderSummary();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(mocks.list).toHaveBeenCalledTimes(6);
    expect(screen.getByText("legacy file hints")).toBeInTheDocument();
    mocks.list.mockResolvedValue({ turns: [manifest()] });
    fireEvent.click(screen.getByRole("button", { name: "turnFiles.retry" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(
      screen.getByRole("region", { name: "turnFiles.title" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("turnFiles.capturing")).not.toBeInTheDocument();
    expect(mocks.list).toHaveBeenLastCalledWith(scope, {
      refresh: true,
      responseId: "response-real-a",
    });
  });
  it("waits for a completed turn before looking for an authoritative manifest", async () => {
    const view = renderSummary({ completed: false });
    expect(screen.getByText("legacy file hints")).toBeInTheDocument();
    expect(mocks.list).not.toHaveBeenCalled();
    view.rerender(
      <TurnFileSummary
        scope={scope}
        responseId="response-real-a"
        completed
        fallback="legacy file hints"
      />,
    );
    expect(
      await screen.findByRole("region", { name: "turnFiles.title" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("legacy file hints")).not.toBeInTheDocument();
  });

  it("opens the immutable version and current file through distinct scoped native targets", async () => {
    const preview = vi.fn();
    window.addEventListener("qwenpaw:open-file-preview", preview);
    try {
      renderSummary();
      fireEvent.click(
        await screen.findByRole("button", {
          name: "turnFiles.openArchive report.md",
        }),
      );
      const historical = (preview.mock.calls[0][0] as CustomEvent).detail;
      expect(historical).toMatchObject({
        agentId: "agent-a",
        sessionId: "route-a",
        chatId: "chat-a",
        target: {
          source: "artifact",
          path: "output/report.md",
          root: "project",
          artifact: {
            sessionId: "runtime-a",
            meta: { turnFileArchive: true, version: "after" },
          },
        },
      });
      expect(historical.target.artifactUrl).toContain(
        "/turn-a/files/file-a?version=after",
      );
      fireEvent.click(await fileMenuItem("report.md", "turnFiles.openCurrent"));
      expect((preview.mock.calls[1][0] as CustomEvent).detail).toMatchObject({
        sessionId: "route-a",
        target: {
          source: "workspace",
          path: "output/report.md",
          root: "project",
        },
      });
      fireEvent.click(await fileMenuItem("report.md", "turnFiles.download"));
      await waitFor(() =>
        expect(mocks.downloadFile).toHaveBeenCalledWith(
          { ...scope, sessionId: "runtime-a" },
          "turn-a",
          manifest().files[0],
          "after",
        ),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "turnFiles.downloadTurn" }),
        ).toBeEnabled(),
      );
      fireEvent.click(
        screen.getByRole("button", { name: "turnFiles.downloadTurn" }),
      );
      expect(mocks.downloadBundle).toHaveBeenCalledWith(
        { ...scope, sessionId: "runtime-a" },
        "turn-a",
      );
      expect(
        screen.getByText("turnFiles.deliveredCount:1"),
      ).toBeInTheDocument();
    } finally {
      window.removeEventListener("qwenpaw:open-file-preview", preview);
    }
  });

  it("labels deleted versions and never offers to open their current workspace file", async () => {
    const turn = manifest();
    turn.files[0] = {
      ...turn.files[0],
      status: "deleted",
      after_available: false,
      delivered: false,
    };
    mocks.list.mockResolvedValue({ turns: [turn] });
    renderSummary();
    expect(
      await screen.findByText("turnFiles.beforeVersion"),
    ).toBeInTheDocument();
    await openFileMenu("report.md");
    expect(
      screen.queryByRole("menuitem", { name: "turnFiles.openCurrent" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("menuitem", { name: "delivery.saveAs" }));
    expect(mocks.downloadFile).toHaveBeenCalledWith(
      expect.anything(),
      "turn-a",
      turn.files[0],
      "before",
    );
  });

  it("does not offer unavailable archives or text comparisons for binary files", async () => {
    const turn = manifest();
    turn.files[0] = {
      ...turn.files[0],
      binary: true,
      before_available: false,
      after_available: false,
    };
    turn.incomplete = true;
    turn.overlap = true;
    turn.warnings = ["File exceeded the capture limit"];
    mocks.list.mockResolvedValue({ turns: [turn] });
    renderSummary();
    expect(await screen.findByText("turnFiles.incomplete")).toBeInTheDocument();
    expect(screen.getByText("turnFiles.overlap")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "turnFiles.openArchive report.md" }),
    ).toBeDisabled();
    const download = await fileMenuItem("report.md", "turnFiles.download");
    expect(download).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(download);
    expect(mocks.downloadFile).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("menuitem", { name: "turnFiles.diff" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("File exceeded the capture limit"),
    ).toBeInTheDocument();
  });

  it("never matches another attempt, agent, or session by a shared client message ID", async () => {
    mocks.list.mockResolvedValue({
      turns: [
        manifest({ response_id: "response-other" }),
        manifest({ agent_id: "other-agent" }),
        manifest({ session_id: "runtime-other" }),
      ],
    });
    renderSummary();
    await waitFor(() => expect(mocks.list).toHaveBeenCalled());
    expect(screen.getByText("legacy file hints")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("keeps file hints when multiple attempts share a historical client ID", async () => {
    mocks.list.mockResolvedValue({
      turns: [manifest(), manifest({ id: "other", response_id: "another" })],
    });
    renderSummary({ responseId: undefined });
    await waitFor(() =>
      expect(mocks.list).toHaveBeenCalledWith(
        scope,
        expect.objectContaining({ clientMessageId: "client-a" }),
      ),
    );
    expect(screen.getByText("legacy file hints")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("uses a client message identity for old history with a synthesized response ID", async () => {
    renderSummary({ responseId: "response_1730000000000-abc123" });
    expect(
      await screen.findByRole("region", { name: "turnFiles.title" }),
    ).toBeInTheDocument();
  });

  it("drops late list results after switching conversations", async () => {
    let resolveOld!: (value: { turns: TurnFileManifest[] }) => void;
    mocks.list
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
      )
      .mockResolvedValue({ turns: [] });
    const view = renderSummary();
    view.rerender(
      <TurnFileSummary
        scope={{ ...scope, sessionId: "route-b", chatId: "chat-b" }}
        responseId="response-real-b"
        completed
        fallback="other conversation"
      />,
    );
    await act(async () => {
      resolveOld({ turns: [manifest()] });
    });
    expect(screen.getByText("other conversation")).toBeInTheDocument();
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("retries temporary list failures but bounds polling for pre-feature history", async () => {
    vi.useFakeTimers();
    mocks.list.mockRejectedValue(new Error("temporarily unavailable"));
    renderSummary();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(15000);
    });
    expect(mocks.list).toHaveBeenCalledTimes(6);
    expect(screen.getByText("legacy file hints")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "turnFiles.captureFailed",
    );
    expect(
      screen.getByRole("button", { name: "turnFiles.retry" }),
    ).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30000);
    });
    expect(mocks.list).toHaveBeenCalledTimes(6);
  });

  it("recovers an initially missing archive after capture finishes", async () => {
    vi.useFakeTimers();
    mocks.list
      .mockResolvedValueOnce({ turns: [] })
      .mockResolvedValue({ turns: [manifest()] });
    renderSummary();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(450);
    });
    expect(
      screen.getByRole("region", { name: "turnFiles.title" }),
    ).toBeInTheDocument();
    expect(mocks.list).toHaveBeenLastCalledWith(scope, {
      responseId: "response-real-a",
    });
  });

  it("loads a read-only comparison on demand and retries a failed comparison", async () => {
    mocks.diff.mockRejectedValueOnce(new Error("busy")).mockResolvedValue({
      before: "old text",
      after: "new text",
      truncated: true,
    });
    renderSummary();
    fireEvent.click(await fileMenuItem("report.md", "turnFiles.diff"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "turnFiles.diffFailed",
    );
    fireEvent.click(screen.getByRole("button", { name: "turnFiles.retry" }));
    expect(await screen.findByTestId("read-only-diff")).toHaveTextContent(
      "old text → new text",
    );
    expect(screen.getByText("turnFiles.diffTruncated")).toBeInTheDocument();
    expect(mocks.diff).toHaveBeenLastCalledWith(
      { ...scope, sessionId: "runtime-a" },
      "turn-a",
      "file-a",
    );
  });

  it("discards a comparison response after its file was collapsed", async () => {
    let resolveDiff!: (value: TurnFileDiff) => void;
    mocks.diff.mockReturnValue(
      new Promise((resolve) => {
        resolveDiff = resolve;
      }),
    );
    renderSummary();
    fireEvent.click(await fileMenuItem("report.md", "turnFiles.diff"));
    fireEvent.click(await fileMenuItem("report.md", "turnFiles.diff"));
    await act(async () => {
      resolveDiff({ before: "old", after: "new", truncated: false });
    });
    expect(screen.queryByTestId("read-only-diff")).not.toBeInTheDocument();
  });

  it("replaces misleading legacy hints even when the captured turn has no file changes", async () => {
    mocks.list.mockResolvedValue({ turns: [manifest({ files: [] })] });
    const { container } = renderSummary();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

it("opens concrete capture reasons directly from the incomplete warning", async () => {
  const warning = "File exceeds snapshot size limit: BAI6_run/grid.EGRID";
  mocks.list.mockResolvedValue({
    turns: [
      manifest({
        incomplete: true,
        warnings: [warning],
        files: [
          {
            ...manifest().files[0],
            path: "BAI6_run/grid.EGRID",
            name: "grid.EGRID",
            after_available: false,
          },
        ],
      }),
    ],
  });
  renderSummary();
  const notice = await screen.findByText("turnFiles.incomplete");
  const disclosure = notice.closest("summary");
  expect(disclosure).not.toBeNull();
  expect(screen.getByText(warning)).not.toBeVisible();
  fireEvent.click(disclosure!);
  expect(screen.getByText(warning)).toBeVisible();
});

it("keeps complete deliveries usable when an older host reports unrelated scan limits", async () => {
  const warnings = [
    "File exceeds snapshot size limit: BAI6_run/grid.EGRID",
    "Snapshot byte budget reached; some contents unavailable",
  ];
  mocks.list.mockResolvedValue({
    turns: [manifest({ incomplete: true, warnings })],
  });
  renderSummary();
  const info = await screen.findByText("turnFiles.scanDetails");
  expect(screen.queryByText("turnFiles.incomplete")).not.toBeInTheDocument();
  expect(info.closest("summary")?.className ?? "").not.toContain("notice");
  expect(screen.getByText(warnings[0])).not.toBeVisible();
  fireEvent.click(info);
  expect(screen.getByText(warnings[0])).toBeVisible();
  const download = await fileMenuItem("report.md", "turnFiles.download");
  fireEvent.click(download);
  expect(mocks.downloadFile).toHaveBeenCalledWith(
    expect.objectContaining({ agentId: "agent-a", sessionId: "runtime-a" }),
    "turn-a",
    expect.objectContaining({ id: "file-a" }),
    "after",
  );
});

it("keeps missing before versions and scan failures visible beside complete deliveries", async () => {
  const missing = { ...manifest().files[0], before_available: false };
  const warning = "Snapshot byte budget reached; some contents unavailable";
  mocks.list.mockResolvedValue({
    turns: [
      manifest({ incomplete: true, files: [missing], warnings: [warning] }),
    ],
  });
  const view = renderSummary();
  const notice = await screen.findByText("turnFiles.incomplete");
  fireEvent.click(notice);
  expect(screen.getByText(warning)).toBeVisible();
  expect(
    screen.getByRole("button", { name: "turnFiles.openArchive report.md" }),
  ).toBeEnabled();
  expect(screen.queryByText("turnFiles.scanDetails")).not.toBeInTheDocument();
  view.unmount();
  const scanFailure = "Directory scan limit reached";
  mocks.list.mockResolvedValue({
    turns: [manifest({ incomplete: true, warnings: [scanFailure] })],
  });
  renderSummary();
  fireEvent.click(await screen.findByText("turnFiles.incomplete"));
  expect(screen.getByText(scanFailure)).toBeVisible();
});

it("keeps proven deliveries when hiding unowned ambient changes from a legacy turn", async () => {
  const delivered = manifest().files[0];
  const ambient = {
    ...delivered,
    id: "ambient",
    path: "other-session.txt",
    name: "other-session.txt",
    delivered: false,
  };
  mocks.list.mockResolvedValue({
    turns: [manifest({ files: [delivered, ambient] })],
  });
  renderSummary({ includeObservedChanges: false });
  expect(await screen.findByText("report.md")).toBeVisible();
  expect(screen.queryByText("other-session.txt")).toBeNull();
  expect(
    screen.getByRole("button", { name: "turnFiles.openArchive report.md" }),
  ).toBeEnabled();
});

it("switches archived files in the compact comparison dropdown and discards the old pending diff", async () => {
  const first = manifest().files[0];
  const second = {
    ...first,
    id: "file-b",
    name: "second.md",
    path: "other/second.md",
    additions: 5,
    deletions: 2,
  };
  const binary = {
    ...first,
    id: "file-image",
    name: "image.png",
    path: "image.png",
    binary: true,
  };
  mocks.list.mockResolvedValue({
    turns: [manifest({ files: [first, second, binary] })],
  });
  let resolveOld!: (diff: TurnFileDiff) => void;
  mocks.diff
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockResolvedValue({
      before: "second before",
      after: "second after",
      truncated: false,
    });
  renderSummary();
  fireEvent.click(await fileMenuItem("report.md", "turnFiles.diff"));
  fireEvent.click(
    screen.getByRole("button", { name: "turnFiles.selectFile report.md" }),
  );
  fireEvent.click(
    await screen.findByRole("menuitem", { name: /other\/second.md/ }),
  );
  expect(await screen.findByTestId("read-only-diff")).toHaveTextContent(
    "second before → second after",
  );
  await act(async () =>
    resolveOld({ before: "stale", after: "stale", truncated: false }),
  );
  expect(screen.getByTestId("read-only-diff")).toHaveTextContent(
    "second before → second after",
  );
  expect(mocks.diff).toHaveBeenLastCalledWith(
    { ...scope, sessionId: "runtime-a" },
    "turn-a",
    "file-b",
  );
  expect(
    screen.getByRole("button", { name: "turnFiles.diffSplit" }),
  ).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(
    screen.getByRole("button", { name: "turnFiles.diffUnified" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "turnFiles.diffWrap" }));
  expect(
    screen.getByRole("button", { name: "turnFiles.diffUnified" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(
    screen.getByRole("button", { name: "turnFiles.diffWrap" }),
  ).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(
    screen.getByRole("button", { name: "turnFiles.selectFile second.md" }),
  );
  const selected = await screen.findByRole("menuitem", {
    name: /other\/second.md/,
  });
  expect(selected.className).toContain("selected");
  fireEvent.click(screen.getByRole("menuitem", { name: "image.png" }));
  expect(screen.getByText("turnFiles.diffUnsupported")).toBeVisible();
  expect(mocks.diff).toHaveBeenCalledTimes(2);
});

it("previews changed cards and card padding while the split button opens the default application", async () => {
  const file = { ...manifest().files[0], delivered: false };
  mocks.list.mockResolvedValue({ turns: [manifest({ files: [file] })] });
  const preview = vi.fn();
  window.addEventListener("qwenpaw:open-file-preview", preview);
  try {
    renderSummary();
    const card = await screen.findByRole("button", {
      name: "turnFiles.openArchive report.md",
    });
    fireEvent.click(card);
    fireEvent.click(card.closest("li")!);
    expect(preview).toHaveBeenCalledTimes(2);
    expect(mocks.diff).not.toHaveBeenCalled();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "delivery.openUsing report.md",
      }),
    );
    await waitFor(() => expect(mocks.openNative).toHaveBeenCalledTimes(1));
    expect(preview).toHaveBeenCalledTimes(2);
    fireEvent.click(
      screen.getByRole("button", { name: "delivery.openWith report.md" }),
    );
    fireEvent.click(await screen.findByRole("menuitem", { name: /Test App/ }));
    await waitFor(() => expect(mocks.openNative).toHaveBeenCalledTimes(2));
    expect(preview).toHaveBeenCalledTimes(2);
  } finally {
    window.removeEventListener("qwenpaw:open-file-preview", preview);
  }
});
