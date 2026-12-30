// @vitest-environment jsdom
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useBackgroundTasksStore } from "../../../stores/backgroundTasksStore";
import {
  registerBackgroundTask,
  stopBackgroundWatchersNotInSession,
} from "../../../hooks/useBackgroundTaskWatcher";
import BackgroundTaskPanel from "./BackgroundTaskPanel";

type Stream = {
  onChunk: (chunk: unknown) => void;
  onDone: () => void;
  onError: (error: Error) => void;
};

const api = vi.hoisted(() => ({
  cancel: vi.fn(),
  subscribe: vi.fn<(sid: string, id: string, stream: Stream) => () => void>(
    () => vi.fn(),
  ),
  getOutput: vi.fn(),
  message: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

vi.mock("antd", () => ({ message: api.message }));
vi.mock("../../../utils/resolveBackendSessionId", () => ({
  resolveBackendSessionId: (id: string) => id,
}));
vi.mock("../../../api/modules/toolCalls", () => ({
  toolCallsApi: api,
  subscribeToolCallStream: api.subscribe,
  extractOutputText: (output: { text: string }) => output.text,
}));
vi.mock("../../../i18n", () => ({ default: { t: (key: string) => key } }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (_key: string, fallback: string | { defaultValue: string }) =>
      typeof fallback === "string" ? fallback : fallback.defaultValue,
  }),
}));

afterEach(() => {
  stopBackgroundWatchersNotInSession("");
  vi.clearAllMocks();
});

describe("Background task panel with the real watcher and store", () => {
  it("keeps accepted stops visible and retries only failed requests in this session", async () => {
    for (const [sessionId, toolCallId] of [
      ["active", "tool-a"],
      ["active", "tool-b"],
      ["other", "tool-b"],
    ]) {
      registerBackgroundTask({ sessionId, toolCallId, toolName: toolCallId });
    }
    api.cancel
      .mockResolvedValueOnce({ status: "accepted" })
      .mockRejectedValueOnce(new Error("Coordinator unavailable"))
      .mockResolvedValue({ status: "accepted" });
    render(<BackgroundTaskPanel sessionId="active" defaultCollapsed={false} />);
    fireEvent.click(screen.getByText("Cancel all"));
    expect(
      await screen.findByText("Coordinator unavailable"),
    ).toBeInTheDocument();
    expect(screen.getByText(/Stopping/)).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeDisabled();
    expect(screen.getByText("Retry stop")).toBeEnabled();
    expect(screen.getByText("Clear completed")).toBeDisabled();
    expect(api.cancel).toHaveBeenCalledTimes(2);
    expect(api.message.error).toHaveBeenCalledTimes(1);
    expect(api.message.info).not.toHaveBeenCalled();

    act(() =>
      registerBackgroundTask({
        sessionId: "active",
        toolCallId: "tool-c",
        toolName: "tool-c",
      }),
    );
    fireEvent.click(screen.getByText("Retry failed stops"));
    await waitFor(() =>
      expect(screen.getAllByText(/Stopping/)).toHaveLength(2),
    );
    expect(screen.queryByText("Coordinator unavailable")).toBeNull();
    expect(api.cancel.mock.calls).toEqual([
      ["active", "tool-a"],
      ["active", "tool-b"],
      ["active", "tool-b"],
    ]);
    expect(
      useBackgroundTasksStore
        .getState()
        .tasks.find((task) => task.sessionId === "other")?.stopState,
    ).toBeUndefined();
  });

  it("reconnects interrupted output without cancelling or replaying the task", async () => {
    registerBackgroundTask({
      sessionId: "active",
      toolCallId: "tool-log",
      toolName: "live shell",
    });
    render(<BackgroundTaskPanel sessionId="active" embedded showFinished />);
    fireEvent.click(screen.getByText("live shell"));
    const first = api.subscribe.mock.calls[0][2];
    act(() => {
      first.onChunk({ data: "x".repeat(80001) + "previous" });
      first.onError(new Error("stream HTTP 503"));
    });
    expect(screen.getByText(/stream HTTP 503/)).toBeInTheDocument();
    expect(screen.getByText(/80,000/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Reconnect output"));
    expect(api.subscribe).toHaveBeenCalledTimes(2);
    expect(api.subscribe.mock.calls[1].slice(0, 2)).toEqual([
      "active",
      "tool-log",
    ]);
    expect(screen.getByText(/may be missing/)).toBeInTheDocument();
    const second = api.subscribe.mock.calls[1][2];
    act(() => {
      first.onChunk({ data: "stale" });
      second.onChunk({ data: " next" });
    });
    expect(
      useBackgroundTasksStore
        .getState()
        .tasks[0].liveOutput.endsWith("previous next"),
    ).toBe(true);
    api.getOutput.mockResolvedValue({
      is_closed: true,
      final_state: "success",
      text: "persisted result",
    });
    await act(async () => second.onDone());
    expect(screen.getByText("persisted result")).toBeInTheDocument();
    expect(screen.queryByText(/may be missing/)).toBeNull();
    expect(screen.queryByText(/80,000/)).toBeNull();
    expect(api.cancel).not.toHaveBeenCalled();
  });

  it("keeps the shared output stream until the last panel closes", () => {
    registerBackgroundTask({
      sessionId: "active",
      toolCallId: "tool-share",
      toolName: "shared shell",
    });
    const chat = render(<BackgroundTaskPanel sessionId="active" embedded />);
    const workbench = render(
      <BackgroundTaskPanel sessionId="active" defaultCollapsed={false} />,
    );
    for (const row of screen.getAllByText("shared shell")) fireEvent.click(row);
    expect(api.subscribe).toHaveBeenCalledTimes(1);
    const { value: abort } = api.subscribe.mock.results[0];
    chat.unmount();
    expect(abort).not.toHaveBeenCalled();
    act(() =>
      api.subscribe.mock.calls[0][2].onChunk({ data: "still streaming" }),
    );
    expect(screen.getByText("still streaming")).toBeInTheDocument();
    workbench.unmount();
    expect(abort).toHaveBeenCalledTimes(1);
  });
});
