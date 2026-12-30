import { useRef } from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App, ConfigProvider } from "antd";
import { I18nextProvider } from "react-i18next";
import ComposedProvider from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/ChatAnywhere/ComposedProvider";
import NativeRequestCard from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Request/Card";
import { Markdown } from "@agentscope-ai/chat";
import { WorkspaceQuoteProvider } from "../../../features/files-workspace/workspaceQuotes";
import { OPEN_FILE_PREVIEW_EVENT } from "../../../features/files-workspace/openFilePreview";
import i18n, { i18nReady } from "../../../i18n";
import { AnswerQuoteComposer } from "./AnswerQuoteComposer";
import ExpertConclusions from "./ExpertConclusions";
import { readExcerpts, type ExpertConclusionScope } from "../expertConclusions";
import { renderQuotedRequest } from "./AnswerQuoteRequest";
import { formatAgentOrchestrationPrompt } from "./agentMentionUtils";
import { getRequestEditSnapshot } from "../requestEditSnapshot";
import { extractUserMessageText } from "../utils";
import { readOrchestrationPrompt } from "../readOrchestrationPrompt";
import {
  applyAnswerQuotePayload,
  readAnswerQuotes,
  type AnswerQuote,
} from "../answerQuotes";

vi.mock("@agentscope-ai/design", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  ConfigProvider: (await import("antd")).ConfigProvider,
}));
beforeAll(async () => {
  await i18nReady;
  await i18n.changeLanguage("en");
});
afterEach(() => {
  cleanup();
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
});
function Fixture({
  scope,
  enabled = true,
  conclusionScope,
}: {
  scope: string;
  enabled?: boolean;
  conclusionScope?: ExpertConclusionScope;
}) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      <section
        data-answer-quote-source="m1:0"
        data-global-search-message="m1"
        data-testid="message-scroller"
      >
        <p>First answer passage</p>
        <pre>
          <code>print(42)</code>
        </pre>
        <button>Do not quote controls</button>
      </section>
      <section data-answer-quote-source="m2">
        <table>
          <tbody>
            <tr>
              <td>Rendered OpenUI cell</td>
            </tr>
          </tbody>
        </table>
        <input aria-label="Plugin draft" defaultValue="preserved" />
      </section>
      <p>User message outside assistant</p>
      <div className="sender">
        <textarea
          data-sender-input="true"
          aria-label="Question"
          defaultValue="Keep my question"
        />
      </div>
      <AnswerQuoteComposer
        scope={scope}
        rootRef={ref}
        enabled={enabled}
        expertConclusionScope={conclusionScope}
      />
    </div>
  );
}
function tree(scope: string, enabled = true) {
  return (
    <I18nextProvider i18n={i18n}>
      <App>
        <Fixture scope={scope} enabled={enabled} />
      </App>
    </I18nextProvider>
  );
}
function select(
  node: Node,
  end = node,
  measure = () => new DOMRect(40, 80, 120, 20),
) {
  const range = document.createRange();
  range.selectNodeContents(node);
  if (end !== node) range.setEndAfter(end);
  Object.defineProperty(range, "getBoundingClientRect", {
    value: measure,
  });
  act(() => {
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
}
describe("compact answer quote composer", () => {
  it("confirms selected answer text locally and returns to its exact source", async () => {
    const scope = { agentId: "expert-a", chatId: crypto.randomUUID() };
    const onLocate = vi.fn();
    const content = (
      <I18nextProvider i18n={i18n}>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <App>
            <Fixture scope={scope.chatId} conclusionScope={scope} />
            <ExpertConclusions {...scope} onLocate={onLocate} />
          </App>
        </ConfigProvider>
      </I18nextProvider>
    );
    const view = render(content);
    for (let i = 0; i < 2; i++) {
      select(screen.getByText("First answer passage"));
      fireEvent.click(screen.getByRole("button", { name: "Save conclusion" }));
    }
    expect(readExcerpts(scope)).toHaveLength(1);
    expect(readExcerpts({ ...scope, agentId: "expert-b" })).toEqual([]);
    expect(readExcerpts({ ...scope, chatId: "other-chat" })).toEqual([]);
    view.unmount();
    render(content);
    fireEvent.click(
      screen.getByRole("button", { name: "Confirmed conclusions" }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    await waitFor(() =>
      expect(dialog.getByText("First answer passage")).toBeVisible(),
    );
    fireEvent.click(
      dialog.getByRole("button", { name: "View source message" }),
    );
    expect(onLocate).toHaveBeenCalledWith("m1");
    fireEvent.click(
      screen.getByRole("button", { name: "Confirmed conclusions" }),
    );
    fireEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Remove conclusion",
      }),
    );
    expect(readExcerpts(scope)).toEqual([]);
  });
  it("keeps keyboard quoting bound to the active scope and focused action", () => {
    const scope = crypto.randomUUID();
    const view = render(tree(scope));
    select(screen.getByText("First answer passage"));
    const action = screen.getByRole("button", { name: "Quote" });
    expect(action).toHaveAttribute("aria-keyshortcuts", "Alt+Shift+Q");
    action.focus();
    act(() => document.dispatchEvent(new Event("selectionchange")));
    expect(action).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "q", altKey: true, shiftKey: true });
    expect(readAnswerQuotes(scope)).toHaveLength(1);
    select(screen.getByText("print(42)"));
    view.rerender(tree(scope + "-other"));
    fireEvent.keyDown(document, { key: "q", altKey: true, shiftKey: true });
    expect(readAnswerQuotes(scope)).toHaveLength(1);
    expect(readAnswerQuotes(scope + "-other")).toEqual([]);
    view.rerender(tree(scope, false));
    select(screen.getByText("print(42)"));
    fireEvent.keyDown(document, { key: "q", altKey: true, shiftKey: true });
    expect(readAnswerQuotes(scope)).toHaveLength(1);
  });

  it("repositions a visible quote after scrolling and hides it when clipped", () => {
    render(tree(crypto.randomUUID()));
    const passage = screen.getByText("First answer passage");
    const scroller = screen.getByTestId("message-scroller");
    vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(
      new DOMRect(20, 60, 300, 140),
    );
    let top = 80;
    const selectPassage = () =>
      select(passage, passage, () => new DOMRect(40, top, 120, 20));

    selectPassage();
    expect(
      screen.getByRole("button", { name: "Quote" }).parentElement,
    ).toHaveStyle({ top: "38px" });
    top = 120;
    fireEvent.scroll(scroller);
    expect(window.getSelection()?.toString()).toBe("First answer passage");
    expect(
      screen.getByRole("button", { name: "Quote" }).parentElement,
    ).toHaveStyle({ top: "78px" });

    top = 205;
    fireEvent.scroll(scroller);
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();

    top = 80;
    selectPassage();
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.scroll(scroller);
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();
  });

  it("keeps the quote preview closed on double-click and opens it on a single click", async () => {
    render(tree(crypto.randomUUID()));
    select(screen.getByText("First answer passage"));
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    const label = screen.getByRole("button", {
      name: "View quote: First answer passage",
    });
    vi.useFakeTimers();
    try {
      fireEvent.click(label, { detail: 1 });
      fireEvent.click(label, { detail: 2 });
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
      fireEvent.click(label, { detail: 1 });
      act(() => {
        vi.advanceTimersByTime(500);
      });
    } finally {
      vi.useRealTimers();
    }
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "First answer passage",
    );
  });

  it("quotes rendered text and code independently while preserving draft and plugin inputs", async () => {
    const scope = crypto.randomUUID();
    const view = render(tree(scope));
    select(screen.getByText("First answer passage"));
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    select(screen.getByText("print(42)"));
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    select(screen.getByText("Rendered OpenUI cell"));
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(readAnswerQuotes(scope).map((q) => q.text)).toEqual([
      "First answer passage",
      "print(42)",
      "Rendered OpenUI cell",
    ]);
    expect(screen.getByLabelText("Question")).toHaveValue("Keep my question");
    expect(screen.getByLabelText("Plugin draft")).toHaveValue("preserved");
    fireEvent.click(
      screen.getByRole("button", { name: "View quote: print(42)" }),
    );
    expect(await screen.findByRole("tooltip")).toHaveTextContent("print(42)");
    fireEvent.click(
      screen.getByRole("button", { name: "Remove quote: print(42)" }),
    );
    expect(readAnswerQuotes(scope)).toHaveLength(2);
    view.rerender(tree(scope + "-other"));
    expect(screen.queryByLabelText("Selected quotes")).not.toBeInTheDocument();
    view.rerender(tree(scope));
    expect(screen.getByLabelText("Selected quotes")).toHaveTextContent(
      "First answer passage",
    );
  });
  it("rejects non-answer, cross-message and interactive selections and dismisses stale menus", () => {
    const view = render(tree(crypto.randomUUID()));
    select(screen.getByText("User message outside assistant"));
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();
    select(
      screen.getByText("First answer passage"),
      screen.getByText("Rendered OpenUI cell"),
    );
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();
    select(screen.getByText("Do not quote controls"));
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();
    select(screen.getByText("First answer passage"));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();
    select(screen.getByText("First answer passage"));
    view.rerender(tree("disabled", false));
    expect(
      screen.queryByRole("button", { name: "Quote" }),
    ).not.toBeInTheDocument();
  });
  it("renders stored quotes collapsed with the real SDK card and retains media and actions", () => {
    const scope = {
      kind: "session" as const,
      agentId: "default",
      sessionId: "fixture",
      chatId: "fixture-chat",
    };
    const path = "output/结果 图.png";
    const manualMarkdown = "![示例](output/其他%20图.png)";
    const quotes: AnswerQuote[] = [
      { id: "a", messageId: "reply", text: "Detailed quote" },
      {
        id: "file-reference",
        messageId: path,
        text: path,
        source: {
          kind: "file-reference",
          scope,
          target: { source: "workspace", path, root: "workspace" },
        },
      },
    ];
    const payload = applyAnswerQuotePayload(
      {
        input: [
          {
            role: "user",
            type: "message",
            content: [
              {
                type: "text",
                text: formatAgentOrchestrationPrompt("My question", "", [
                  {
                    agentId: "review",
                    mention: "@review",
                    task: "Review the input",
                  },
                ]),
              },
              { type: "text", text: manualMarkdown },
              { type: "file", file_url: "/file.csv", file_name: "file.csv" },
            ],
          },
        ],
      },
      quotes,
    );
    const action = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <ConfigProvider>
          <App>
            <WorkspaceQuoteProvider scope={scope} draftKey="fixture" enabled>
              <ComposedProvider
                options={{
                  api: {},
                  request: {
                    render: ({ data, fallback }) =>
                      renderQuotedRequest(data, fallback()),
                  },
                  requestActions: {
                    list: [
                      {
                        render: ({ data }) => (
                          <button onClick={() => action(data)}>
                            Original action
                          </button>
                        ),
                      },
                    ],
                  },
                  session: {
                    api: {
                      getSessionList: async () => [],
                      getSession: async (id) => ({
                        id,
                        name: id,
                        messages: [],
                      }),
                      createSession: async () => ({
                        sessions: [],
                        session: {
                          id: "fixture",
                          name: "fixture",
                          messages: [],
                        },
                      }),
                      updateSession: async () => [],
                      removeSession: async () => [],
                    },
                  },
                }}
                cards={{
                  Text: ({ data }) => <Markdown {...data} />,
                  Files: () => <span>file.csv</span>,
                }}
              >
                <NativeRequestCard
                  data={
                    payload as unknown as import("react").ComponentProps<
                      typeof NativeRequestCard
                    >["data"]
                  }
                />
              </ComposedProvider>
            </WorkspaceQuoteProvider>
          </App>
        </ConfigProvider>
      </I18nextProvider>,
    );
    expect(screen.getByText("My question")).toBeVisible();
    const details = screen
      .getByText(/指派详情|Assignment details/)
      .closest("details");
    expect(details).not.toHaveAttribute("open");
    expect(details).toHaveTextContent("Review the input");
    expect(screen.queryByText(/必须使用 chat_with_agent/)).toBeNull();
    expect(screen.getByText("file.csv")).toBeVisible();
    expect(screen.getByText(manualMarkdown)).toBeVisible();
    expect(screen.queryByRole("img", { name: "示例" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Referenced files/)).not.toBeInTheDocument();
    const reference = screen.getByRole("button", { name: "结果 图.png" });
    expect(reference).toHaveAttribute("title", path);
    const open = vi.fn();
    window.addEventListener(OPEN_FILE_PREVIEW_EVENT, open, { once: true });
    fireEvent.click(reference);
    expect(open).toHaveBeenCalledWith(
      expect.objectContaining({
        detail: expect.objectContaining({
          ...scope,
          target: expect.objectContaining({ path, root: "workspace" }),
        }),
      }),
    );
    expect(screen.getByText("1 quote").closest("details")).not.toHaveAttribute(
      "open",
    );
    expect(screen.queryByText(/Quoted passages/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("1 quote"));
    expect(screen.getByText("Detailed quote")).toBeVisible();
    fireEvent.click(screen.getByText("Original action"));
    expect(action).toHaveBeenCalledOnce();
    const displayed = action.mock.calls[0][0];
    expect(displayed.input.map(extractUserMessageText).join("\n")).toBe(
      "My question\n" + manualMarkdown,
    );
    expect(getRequestEditSnapshot(displayed)?.text).toBe(
      "My question\n" + manualMarkdown,
    );
  });

  it("preserves multiline user text and ignores ordinary mentions of the dispatch marker", () => {
    const text = "第一行\n用户原始请求：这是引文\n";
    expect(readOrchestrationPrompt(text)).toBeUndefined();
    const wire = formatAgentOrchestrationPrompt(text, "", [
      { agentId: "one", mention: "@one", task: "" },
      { agentId: "two", mention: "@two", task: "" },
    ]);
    expect(readOrchestrationPrompt("/goal " + wire)?.text).toBe(text);
    const quoted = "解释一下这段历史指派\n" + wire;
    const next = formatAgentOrchestrationPrompt(quoted, quoted, [
      { agentId: "actual", mention: "@actual", task: "" },
    ]);
    expect(readOrchestrationPrompt(next)).toEqual({
      text: quoted,
      details:
        "1. @actual（agent_id: actual）\n   分工：结合原始请求完成对应专业任务",
    });
  });
});
