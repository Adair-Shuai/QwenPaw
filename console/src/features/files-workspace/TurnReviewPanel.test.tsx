import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { renderWithProviders } from "../../test/common_setup";
import i18n from "../../i18n";
import {
  turnFilesApi,
  type TurnFileManifest,
} from "../../api/modules/turnFiles";
import TurnReviewPanel from "./TurnReviewPanel";
import TurnFileSummary from "./TurnFileSummary";
import ChatFilesLayout from "../../pages/Chat/components/ChatFilesLayout";
import { filesWorkspaceScopeKey } from "./filesWorkspaceScope";
import { useFilesSurfaceStore } from "../../stores/filesSurfaceStore";
import type { FilesDrawerEvent } from "./types";

vi.mock("../../monacoSetup", () => ({}));
vi.mock("@monaco-editor/react", () => ({
  DiffEditor: ({
    original,
    modified,
  }: {
    original: string;
    modified: string;
  }) => (
    <div data-testid="archive-diff">
      {original} → {modified}
    </div>
  ),
}));
vi.mock("../../api/modules/turnFiles", async (original) => ({
  ...(await original<typeof import("../../api/modules/turnFiles")>()),
  turnFilesApi: {
    list: vi.fn(),
    get: vi.fn(),
    diff: vi.fn(),
    fileUrl: vi.fn(() => "/archive"),
  },
}));

const scope = {
  kind: "session" as const,
  agentId: "default",
  sessionId: "review",
  chatId: "chat-review",
};
const makeTurn = (id: string): TurnFileManifest => ({
  id,
  session_id: "review",
  agent_id: "default",
  status: "completed",
  started_at: "2026-11-11T10:00:00Z",
  incomplete: false,
  warnings: [],
  overlap: false,
  files: [
    {
      id: `${id}-file`,
      root: "workspace",
      path: `${id}.txt`,
      name: `${id}.txt`,
      status: "modified",
      size: 5,
      binary: false,
      before_available: true,
      after_available: true,
      delivered: false,
      additions: 1,
      deletions: 1,
    },
  ],
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(turnFilesApi.list).mockResolvedValue({
    turns: [makeTurn("new"), makeTurn("old")],
    has_more: true,
  });
  vi.mocked(turnFilesApi.diff).mockResolvedValue({
    before: "archived before",
    after: "archived after",
    truncated: false,
  });
});

it("reviews the selected real archived turn and requests its exact diff instead of current file contents", async () => {
  renderWithProviders(<TurnReviewPanel scope={scope} active />);
  const select = await screen.findByRole("combobox", {
    name: i18n.t("workbench.review.turn"),
  });
  fireEvent.change(select, { target: { value: "old" } });
  const diff = await screen.findByTestId(
    "archive-diff",
    {},
    { timeout: 10_000 },
  );
  expect(diff).toHaveTextContent("archived before → archived after");
  expect(turnFilesApi.diff).toHaveBeenCalledWith(scope, "old", "old-file");
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("workbench.review.older") }),
  );
  await waitFor(() =>
    expect(turnFilesApi.list).toHaveBeenLastCalledWith(
      scope,
      expect.objectContaining({ offset: 20, limit: 20 }),
    ),
  );
});

it("shows archive errors and retries the scoped turn history through its normal refresh control", async () => {
  vi.mocked(turnFilesApi.list).mockRejectedValueOnce(new Error("offline"));
  renderWithProviders(<TurnReviewPanel scope={scope} active />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    i18n.t("workbench.review.loadFailed"),
  );
  fireEvent.click(
    screen.getByRole("button", { name: i18n.t("common.refresh") }),
  );
  expect(await screen.findByRole("combobox")).toHaveValue("new");
});

it("shows an empty review for an unsaved chat without requesting a nonexistent archive", async () => {
  renderWithProviders(
    <TurnReviewPanel
      scope={{ kind: "session", agentId: "default", sessionId: "new" }}
      active
    />,
  );
  expect(
    await screen.findByText(i18n.t("workbench.review.empty")),
  ).toBeVisible();
  expect(turnFilesApi.list).not.toHaveBeenCalled();
});

it("opens an exact archived change from chat and reuses its review tab for the next file", async () => {
  const turn = { ...makeTurn("direct"), response_id: "response-direct" };
  turn.files.push({
    ...turn.files[0],
    id: "other-file",
    name: "other.txt",
    path: "nested/other.txt",
  });
  vi.mocked(turnFilesApi.list).mockResolvedValue({ turns: [turn] });
  vi.mocked(turnFilesApi.get).mockResolvedValue(turn);
  const scopeKey = filesWorkspaceScopeKey(scope);
  const dispatch = (event: FilesDrawerEvent) =>
    useFilesSurfaceStore.getState().dispatchSession(scopeKey, event);
  renderWithProviders(
    <ChatFilesLayout
      scope={scope}
      scopeKey={scopeKey}
      transitioning={false}
      dispatch={dispatch}
    >
      <TurnFileSummary scope={scope} responseId={turn.response_id} completed />
    </ChatFilesLayout>,
  );
  const files = await screen.findByRole("region", {
    name: i18n.t("turnFiles.title"),
  });
  const openChange = (name: string) =>
    fireEvent.click(
      within(files).getByRole("button", {
        name: `${i18n.t("turnFiles.diff")} ${name}`,
      }),
    );
  openChange("direct.txt");
  const drawer = await screen.findByRole("region", {
    name: i18n.t("workbench.tabs.workspace"),
  });
  await within(drawer).findByTestId("archive-diff", {}, { timeout: 10_000 });
  expect(turnFilesApi.get).toHaveBeenCalledWith(scope, "direct");
  expect(turnFilesApi.diff).toHaveBeenLastCalledWith(
    scope,
    "direct",
    "direct-file",
  );
  openChange("other.txt");
  await waitFor(() =>
    expect(turnFilesApi.diff).toHaveBeenLastCalledWith(
      scope,
      "direct",
      "other-file",
    ),
  );
  expect(within(drawer).getAllByRole("tab")).toHaveLength(1);
  expect(turnFilesApi.get).toHaveBeenCalledTimes(1);
  dispatch({ type: "CLOSE" });
});
