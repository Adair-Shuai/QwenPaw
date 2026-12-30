// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (key: string, fallback?: string) =>
      key.startsWith("tool.sections.") ? fallback : key,
  }),
}));

const sessionState = vi.hoisted(() => ({ id: "" }));
vi.mock("./ToolCallSessionContext", () => ({
  useToolCallSessionId: () => sessionState.id,
}));

const hookState = vi.hoisted(() => ({ lastIsCalling: false }));
const rawDisplayMocks = vi.hoisted(() => ({
  formatRawToolValue: vi.fn((value: unknown) => JSON.stringify(value)),
}));

vi.mock("./rawToolDisplay", () => rawDisplayMocks);

vi.mock("../../../../hooks/useToolCallControl", () => ({
  useToolCallControl: (
    _sessionId: string,
    _toolCallId: string | undefined,
    isCalling: boolean,
  ) => {
    hookState.lastIsCalling = isCalling;
    return {
      bannerVisible: false,
      offloadRemaining: 12,
      killRemaining: 30,
      defaultPolicy: "keep_foreground",
      maxInternalTimeoutSecs: null,
      elapsed: 0,
      toggleBanner: vi.fn(),
      closeBanner: vi.fn(),
      updateRemaining: vi.fn(),
    };
  },
}));

vi.mock("./ToolCallControlPopover", () => ({
  OffloadBanner: () => null,
}));

import ToolCardShell from "./ToolCardShell";
import type { ToolCallContent } from "./types";
import { useBackgroundTasksStore } from "../../../../stores/backgroundTasksStore";
import { adaptCardForV1 } from "../adapters/v1Adapter";
import BackgroundTaskPanel from "../../../../pages/Chat/components/BackgroundTaskPanel";
import { toolCallsApi } from "../../../../api/modules/toolCalls";

vi.mock("../../../../contexts/ThemeContext", () => ({
  useTheme: () => ({ isDark: false }),
}));
vi.mock("../../../../hooks/useBackgroundTaskWatcher", () => ({
  cancelBackgroundTask: vi.fn(),
  startBackgroundTaskStream: vi.fn(),
  stopBackgroundTaskStream: vi.fn(),
  stopBackgroundTaskWatcher: vi.fn(),
}));

const content: ToolCallContent = {
  type: "tool_call",
  id: "call-1",
  name: "execute_shell_command",
  params: {},
  result: "output",
  status: "done",
};

const runningContent: ToolCallContent = {
  ...content,
  params: { command: "python verbose_script.py" },
  status: "calling",
};

const streamingInputContent: ToolCallContent = {
  ...runningContent,
  inputProgress: {
    preview: '{"path":"notes.txt"}',
    truncated: false,
  },
};

describe("ToolCardShell lazy body", () => {
  beforeEach(() => {
    sessionState.id = "";
    useBackgroundTasksStore.setState({ tasks: [] });
    localStorage.removeItem("qwenpaw_tool_calls_default_expanded");
    localStorage.removeItem("qwenpaw_tool_display_mode");
    rawDisplayMocks.formatRawToolValue.mockClear();
  });

  it("opens the exact tool call record without expanding the chat step", async () => {
    sessionState.id = "recorded-session";
    const info = vi.spyOn(toolCallsApi, "getInfo").mockResolvedValue({
      session_id: "recorded-session",
      tool_call_id: "call-1",
      tool_name: content.name,
      status: "done",
      elapsed: 4.2,
      offload_remaining: null,
      kill_remaining: null,
      end_state: "completed",
    });
    try {
      const { container } = render(
        <ToolCardShell
          content={content}
          icon={<span />}
          title="A recorded step"
        />,
      );
      expect(info).not.toHaveBeenCalled();
      fireEvent.click(
        screen.getByRole("button", { name: "tool.inspector.open" }),
      );
      const dialog = await screen.findByRole("dialog", {
        name: "tool.inspector.title",
      });
      await within(dialog).findByText("completed");
      expect(info).toHaveBeenCalledWith("recorded-session", "call-1");
      expect(dialog).toHaveTextContent(content.name);
      expect(dialog).toHaveTextContent("output");
      expect(container.querySelector("details")).not.toHaveAttribute("open");
    } finally {
      info.mockRestore();
    }
  });

  it("records agent calls for the workbench trace", () => {
    sessionState.id = "session-1";
    render(
      <ToolCardShell
        content={{
          ...content,
          id: "agent-call-1",
          name: "chat_with_agent",
          params: { to_agent: "research", text: "Inspect files" },
        }}
        icon={<span />}
        title="Agent"
      />,
    );

    expect(useBackgroundTasksStore.getState().tasks).toMatchObject([
      {
        sessionId: "session-1",
        toolCallId: "agent-call-1",
        kind: "agent",
        agentId: "research",
        status: "done",
      },
    ]);
  });

  it("shows no running agent after streamed SDK cards finish and old checks remount", () => {
    sessionState.id = "session-1";
    const Card = adaptCardForV1(({ content }) => (
      <ToolCardShell content={content} title="Agent tool" icon={<span />} />
    ));
    const props = (
      id: string,
      name: string,
      args: string,
      output?: string,
    ) => ({
      data: {
        status: "completed",
        content: [
          { data: { call_id: id, name, arguments: args } },
          ...(output === undefined
            ? []
            : [{ data: { output, state: "success" } }]),
        ],
      },
    });
    const running = props(
      "spawn-call",
      "spawn_subagent",
      '{"task":"Synthetic task"}',
    );
    const submitted = props(
      "spawn-call",
      "spawn_subagent",
      '{"task":"Synthetic task"}',
      "[TASK_ID: task-test]\nTask submitted successfully.",
    );
    const finished = props(
      "check-call",
      "check_agent_task",
      '{"task_id":"task-test"}',
      "[STATUS: finished]\nTask completed.",
    );
    const earlier = props(
      "earlier-check",
      "check_agent_task",
      '{"task_id":"task-test"}',
      "[STATUS: running]",
    );
    const tree = (data: typeof running, old = false) => (
      <>
        <Card {...data} />
        {old && <Card {...earlier} />}
        <BackgroundTaskPanel sessionId="session-1" embedded />
      </>
    );
    const view = render(tree(running));
    view.rerender(tree(submitted));
    expect(useBackgroundTasksStore.getState().tasks).toHaveLength(1);
    expect(useBackgroundTasksStore.getState().tasks[0].status).toBe("running");
    view.rerender(tree(props("check-call", "check_agent_task", "{")));
    expect(useBackgroundTasksStore.getState().tasks).toHaveLength(1);
    view.rerender(tree(finished));
    view.rerender(tree(finished, true));
    expect(useBackgroundTasksStore.getState().tasks).toHaveLength(1);
    expect(useBackgroundTasksStore.getState().tasks[0]).toMatchObject({
      status: "done",
      result: "[STATUS: finished]\nTask completed.",
    });
    expect(
      screen.getByText("tool.control.bgQueue.emptyHiddenFinished"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /bgQueue.running/ }),
    ).not.toBeInTheDocument();
  });

  it("opens file-facing results by default when requested", () => {
    render(
      <ToolCardShell
        content={content}
        icon={<span />}
        title="Send file"
        defaultExpanded
      >
        <div>hello.txt</div>
      </ToolCardShell>,
    );

    const details = screen.getByText("hello.txt").closest("details");
    expect(details).toHaveAttribute("open");
  });

  it("keeps ordinary tool details collapsed and unmounted", () => {
    const { container } = render(
      <ToolCardShell content={content} icon={<span />} title="Ordinary tool">
        <div>raw output</div>
      </ToolCardShell>,
    );

    expect(container.querySelector("details")).not.toHaveAttribute("open");
    expect(screen.queryByText("raw output")).not.toBeInTheDocument();
  });

  it("shows raw input and output after opening a raw-mode card", () => {
    localStorage.setItem("qwenpaw_tool_display_mode", "raw-input-output");
    const rawContent: ToolCallContent = {
      ...content,
      rawInput: '{"command":"pwd"}',
      params: { command: "pwd" },
      result: { stdout: "/workspace" },
    };

    const { container } = render(
      <ToolCardShell content={rawContent} icon={<span />} title="Ordinary tool">
        <div>processed output</div>
      </ToolCardShell>,
    );

    const details = container.querySelector("details");
    expect(details).not.toHaveAttribute("open");
    expect(screen.queryByText("Input")).not.toBeInTheDocument();

    details!.open = true;
    fireEvent(details!, new Event("toggle"));

    expect(screen.getByText("Input")).toBeInTheDocument();
    expect(screen.getByText("Output")).toBeInTheDocument();
    expect(screen.getByText(/command/)).toBeInTheDocument();
    expect(screen.getByText(/workspace/)).toBeInTheDocument();
    expect(screen.queryByText("processed output")).not.toBeInTheDocument();
  });

  it("does not format raw values until the collapsed body is mounted", () => {
    localStorage.setItem("qwenpaw_tool_display_mode", "raw-input-output");
    const rawContent: ToolCallContent = {
      ...content,
      rawInput: { command: "pwd" },
      result: { stdout: "/workspace" },
    };

    const { container, rerender } = render(
      <ToolCardShell content={rawContent} icon={<span />} title="Raw tool" />,
    );

    expect(rawDisplayMocks.formatRawToolValue).not.toHaveBeenCalled();

    const details = container.querySelector("details");
    details!.open = true;
    fireEvent(details!, new Event("toggle"));

    expect(rawDisplayMocks.formatRawToolValue).toHaveBeenCalledTimes(2);

    rawDisplayMocks.formatRawToolValue.mockClear();
    details!.open = false;
    fireEvent(details!, new Event("toggle"));
    rerender(
      <ToolCardShell
        content={{ ...rawContent, result: { stdout: "/updated" } }}
        icon={<span />}
        title="Raw tool"
      />,
    );
    expect(rawDisplayMocks.formatRawToolValue).not.toHaveBeenCalled();

    details!.open = true;
    fireEvent(details!, new Event("toggle"));
    expect(rawDisplayMocks.formatRawToolValue).toHaveBeenCalledTimes(2);
  });

  it("does not auto-open media cards in raw mode", () => {
    localStorage.setItem("qwenpaw_tool_display_mode", "raw-input-output");

    const { container } = render(
      <ToolCardShell
        content={content}
        icon={<span />}
        title="Send file"
        defaultExpanded
      >
        <div>hello.txt</div>
      </ToolCardShell>,
    );

    expect(container.querySelector("details")).not.toHaveAttribute("open");
  });

  it("does not toggle the tool when its summary action is clicked", () => {
    const { container } = render(
      <ToolCardShell
        content={content}
        icon={<span />}
        title="Read file"
        summaryAction={
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            Preview
          </button>
        }
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Preview" }));
    expect(container.querySelector("details")).not.toHaveAttribute("open");
  });

  it("keeps the full tool title available when the label is truncated", () => {
    const title = `Run ${"long-command-argument ".repeat(40)}`;

    const { container } = render(
      <ToolCardShell content={content} icon={<span />} title={title} />,
    );
    const label = container.querySelector(`[title]`);

    expect(label).not.toBeNull();
    expect(label).toHaveAttribute("title", title);
    expect(label).toHaveTextContent(title.trim());
  });

  it("replaces the spinner node when the tool finishes", () => {
    const { container, rerender } = render(
      <ToolCardShell
        content={runningContent}
        icon={<span data-testid="completion-icon" />}
        title="Shell"
        isStreaming
      />,
    );
    const spinner = container.querySelector(
      '[data-assistant-state="tool-running"]',
    );

    expect(spinner).not.toBeNull();

    rerender(
      <ToolCardShell
        content={content}
        icon={<span data-testid="completion-icon" />}
        title="Shell"
      />,
    );

    const completionIcon = screen.getByTestId("completion-icon");
    expect(spinner).not.toBeInTheDocument();
    expect(completionIcon.parentElement).not.toBe(spinner);
  });

  it("mounts the body only after the first expansion", () => {
    const { container } = render(
      <ToolCardShell content={content} icon={<span />} title="Shell">
        <div>Expensive output</div>
      </ToolCardShell>,
    );

    expect(screen.queryByText("Expensive output")).not.toBeInTheDocument();

    const details = container.querySelector("details");
    expect(details).not.toBeNull();
    details!.open = true;
    fireEvent(details!, new Event("toggle"));

    expect(screen.getByText("Expensive output")).toBeInTheDocument();

    details!.open = false;
    fireEvent(details!, new Event("toggle"));
    expect(screen.getByText("Expensive output")).toBeInTheDocument();
  });

  it("groups Parameters and Runtime in one metadata panel", () => {
    const { container } = render(
      <ToolCardShell
        content={runningContent}
        icon={<span />}
        title="Shell"
        isStreaming
        defaultExpanded
      />,
    );

    const metadata = container.querySelector('[class*="toolCallMetadata"]');
    expect(metadata).not.toBeNull();
    expect(metadata).toHaveTextContent("Parameters");
    expect(metadata).toHaveTextContent("Runtime");
  });

  it("keeps streaming input quiet in the summary and preserves its preview", () => {
    const { container } = render(
      <ToolCardShell
        content={streamingInputContent}
        icon={<span />}
        title="Read file"
        isStreaming
        defaultExpanded
      />,
    );

    const summary = container.querySelector("summary");
    expect(summary).toHaveTextContent("tool.loading");
    expect(summary).not.toHaveTextContent("tool.inputProgress");
    const previewTitle = screen.getByText("tool.rawInputPreview");
    const previewBlock = previewTitle.parentElement?.parentElement;
    expect(previewBlock).toHaveTextContent("path");
    expect(previewBlock).toHaveTextContent("notes.txt");
  });
});

describe("ToolCardShell execution gating", () => {
  it("does not treat a pending call as executing", () => {
    // Arguments completed but not dispatched yet — lifecycle queries
    // would only collect 404s.
    render(
      <ToolCardShell
        content={runningContent}
        icon={<span />}
        title="Shell"
        isStreaming
      />,
    );

    expect(hookState.lastIsCalling).toBe(false);
  });

  it("treats a dispatched call as executing", () => {
    render(
      <ToolCardShell
        content={{ ...runningContent, executionStarted: true }}
        icon={<span />}
        title="Shell"
        isStreaming
      />,
    );

    expect(hookState.lastIsCalling).toBe(true);
  });
});
