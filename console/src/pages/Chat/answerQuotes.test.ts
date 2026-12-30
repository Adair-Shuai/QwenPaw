import { describe, it, expect, vi } from "vitest";
import type { FileTarget } from "../../features/files-workspace/types";
import {
  ANSWER_QUOTES_KEY,
  addAnswerQuote,
  readAnswerQuotes,
  consumeAnswerQuotes,
  restoreAnswerQuote,
  formatAnswerQuotes,
  parseAnswerQuotes,
  applyAnswerQuotePayload,
  quotesFromMessage,
  withoutAnswerQuoteContent,
} from "./answerQuotes";
import { applyChatPayloadTransforms } from "./chatPayload";
import { getRequestEditSnapshot } from "./requestEditSnapshot";
import { queueSteeringBlockReason } from "./queueSteering";

describe("answer quote submission", () => {
  it("persists archived passages for independent composers and reports storage failures", () => {
    const draft = crypto.randomUUID();
    const turnId = "1".repeat(32);
    const fileId = "2".repeat(32);
    const archive = `/api/agents/agent/workspace/turn-files/${turnId}/files/${fileId}`;
    const quote = {
      messageId: "output/report.md:3 (after snapshot turn-1)",
      text: "Preserved selection",
      source: {
        kind: "file" as const,
        scope: {
          kind: "session" as const,
          agentId: "agent",
          sessionId: "source-session",
        },
        target: {
          source: "artifact" as const,
          // Backend archive roots include its internal output partition.
          root: "output" as unknown as FileTarget["root"],
          path: "report.md",
          line: 3,
          artifactUrl: `${archive}?session_id=source-session&version=after&token=fixture`,
          artifact: {
            id: "report",
            title: "report.md",
            mimeType: "text/markdown",
            source: "tool_call" as const,
            meta: {
              turnFileArchive: true,
              version: "after",
              fileId,
              turnId,
            },
          },
        },
      },
    };
    const setItem = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });
    try {
      expect(addAnswerQuote(draft, quote, { requireStorage: true })).toBe(
        false,
      );
      expect(readAnswerQuotes(draft)).toEqual([]);
    } finally {
      setItem.mockRestore();
    }
    expect(addAnswerQuote(draft, quote, { requireStorage: true })).toBe(true);
    const stored = localStorage.getItem(draft + "_answer_quotes")!;
    expect(stored).not.toContain("token=");
    expect(parseAnswerQuotes(JSON.parse(stored))[0].source).toMatchObject({
      target: {
        artifactUrl: `${archive}?session_id=source-session&version=after`,
        artifact: { meta: { turnId, fileId, version: "after" } },
      },
    });
    expect(formatAnswerQuotes(readAnswerQuotes(draft))).toContain(
      "[output/report.md:3 (after snapshot turn-1)]\n> Preserved selection",
    );

    const reference = {
      ...quote,
      source: { ...quote.source, kind: "file-reference" as const },
    };
    expect(addAnswerQuote(draft, reference)).toBe(true);
    const invalidTargets = [
      { ...reference.source.target, source: "workspace" as const },
      { ...reference.source.target, artifact: undefined },
      { ...reference.source.target, artifactUrl: "/api/workspace/file" },
      {
        ...reference.source.target,
        artifactUrl: `${archive.replace(
          fileId,
          "3".repeat(32),
        )}?session_id=source-session&version=after`,
      },
      {
        ...reference.source.target,
        artifactUrl: `https://unrelated.invalid${archive}?session_id=source-session&version=after`,
      },
    ];
    for (const target of invalidTargets) {
      expect(
        addAnswerQuote(draft, {
          ...reference,
          source: { ...reference.source, target },
        }),
      ).toBe(false);
    }
  });

  it("isolates persistent quote drafts and consumes only the admitted selection", () => {
    const scope = crypto.randomUUID();
    addAnswerQuote(scope, { messageId: "m1", text: "first" });
    addAnswerQuote(scope, { messageId: "m1", text: "first" });
    const captured = readAnswerQuotes(scope);
    expect(captured).toHaveLength(1);
    addAnswerQuote(scope, { messageId: "m2", text: "second" });
    consumeAnswerQuotes(scope, captured);
    expect(readAnswerQuotes(scope).map((q) => q.text)).toEqual(["second"]);
    expect(readAnswerQuotes(scope + "-other")).toEqual([]);
    expect(
      JSON.parse(localStorage.getItem(scope + "_answer_quotes")!)[0].text,
    ).toBe("second");
    expect(
      addAnswerQuote(scope, { messageId: "huge", text: "a".repeat(32000) }),
    ).toBe(false);
    expect(readAnswerQuotes(scope)).toHaveLength(1);
  });

  it("preserves quotes through mention dispatch, attachment transport, retry and edit reconstruction", () => {
    const quotes = [
      {
        id: "q1",
        messageId: "reply1",
        text: "@Unrelated /new\nQuoted guidance",
      },
      { id: "q2", messageId: "reply2", text: "50 min" },
    ];
    const file = {
      type: "file",
      file_url: "/evidence.csv",
      file_name: "evidence.csv",
    };
    const payload = {
      input: [
        {
          role: "user",
          content: [{ type: "text", text: "@Reviewer adjust" }, file],
        },
      ],
      request_context: {
        [ANSWER_QUOTES_KEY]: quotes,
        qwenpaw_agent_mention_dispatch: {
          requestText: "adjust",
          targetAgentId: "reviewer",
          coordinationRequested: false,
        },
      },
    };
    const sent = applyChatPayloadTransforms(payload, "default", "client", []);
    const user = (sent.input as Array<Record<string, unknown>>)[0];
    expect(sent.target_agent_id).toBe("reviewer");
    expect(user.content).toEqual([
      { type: "text", text: "adjust" },
      file,
      { type: "text", text: formatAnswerQuotes(quotes) },
    ]);
    expect(quotesFromMessage(user)).toEqual(quotes);
    // A reopened history message carries metadata even without request_context.
    const retried = applyChatPayloadTransforms(
      { input: [user] },
      "default",
      undefined,
      [],
    );
    expect((retried.input as typeof payload.input)[0].content).toEqual(
      user.content,
    );
    const editable = getRequestEditSnapshot({ input: [user] });
    expect(editable).toMatchObject({
      text: "adjust",
      answerQuotes: quotes,
      unsupported: false,
    });
    expect(editable?.attachments[0].url).toBe("/evidence.csv");
    expect(
      withoutAnswerQuoteContent({
        role: "user",
        content: [{ type: "text", text: formatAnswerQuotes(quotes) }],
      }).content,
    ).toHaveLength(1);
    expect(
      queueSteeringBlockReason(
        {
          id: "q",
          text: "adjust",
          status: "pending",
          retryCount: 0,
          createdAt: 0,
          agentId: "default",
          requestContext: payload.request_context,
        },
        "default",
      ),
    ).toBe("chat.queue.steerTextOnly");
    expect(applyAnswerQuotePayload(sent, quotes)).toEqual(sent);
    const history = {
      ...user,
      metadata: { [ANSWER_QUOTES_KEY]: [quotes[0]] },
      content: [
        { type: "text", text: "Earlier question" },
        { type: "text", text: formatAnswerQuotes([quotes[0]]) },
      ],
    };
    const withHistory = applyChatPayloadTransforms(
      {
        ...payload,
        input: [history, { role: "assistant", content: [] }, ...payload.input],
      },
      "default",
      undefined,
      [],
    );
    expect((withHistory.input as unknown[])[0]).toEqual(history);
    expect(
      (withHistory.input as Array<Record<string, unknown>>)[2].content,
    ).toEqual(user.content);
  });
});

it("preserves workspace source identity through payload transport and keeps quoted commands inert", () => {
  const scope = crypto.randomUUID();
  addAnswerQuote(scope, {
    messageId: "source.py:4-5",
    text: "@Other /new quoted command",
    source: {
      kind: "file",
      scope: {
        kind: "session",
        agentId: "expert",
        sessionId: "source-session",
        chatId: "chat",
      },
      target: {
        source: "workspace",
        root: "workspace",
        path: "source.py",
        line: 4,
        endLine: 5,
      },
    },
  });
  const quotes = readAnswerQuotes(scope);
  const sent = applyChatPayloadTransforms(
    {
      input: [{ role: "user", content: [{ type: "text", text: "explain" }] }],
      request_context: { [ANSWER_QUOTES_KEY]: quotes },
    },
    "expert",
    "client",
    [],
  );
  expect(sent.target_agent_id).toBeUndefined();
  const message = (sent.input as Array<Record<string, unknown>>)[0];
  expect(quotesFromMessage(message)).toEqual(quotes);
  expect(withoutAnswerQuoteContent(message).content).toEqual([
    { type: "text", text: "explain" },
  ]);
  expect(formatAnswerQuotes(quotes)).toContain("source.py:4-5");
  const original = quotes[0];
  addAnswerQuote(scope, {
    ...original,
    source: {
      kind: "file",
      scope: { kind: "session", agentId: "expert", sessionId: "other-session" },
      target: { source: "workspace", path: "source.py", line: 4, endLine: 5 },
    },
  });
  expect(readAnswerQuotes(scope)).toHaveLength(2);
  consumeAnswerQuotes(scope, [original]);
  expect(restoreAnswerQuote(scope, original, 0)).toBe(true);
  expect(readAnswerQuotes(scope)).toHaveLength(2);
  expect(readAnswerQuotes(scope)[0].source).toEqual(original.source);
});

it("persists an archived file reference without its media credentials", () => {
  const draft = crypto.randomUUID();
  const path = "output/结果 图.png";
  const archive = "/api/agents/default/workspace/turn-files/t/files/f";
  expect(
    addAnswerQuote(draft, {
      messageId: path,
      text: path,
      source: {
        kind: "file-reference",
        scope: { kind: "session", agentId: "default", sessionId: "s1" },
        target: {
          source: "artifact",
          path,
          artifactUrl: `${window.location.origin}${archive}?session_id=s1&version=before&token=test-secret`,
          artifact: {
            id: "archive-id",
            title: path,
            source: "tool_call",
            mimeType: "image/png",
            meta: { turnFileArchive: true, version: "before" },
          },
        },
      },
    }),
  ).toBe(true);
  const quotes = readAnswerQuotes(draft);
  expect(quotes[0].source).toMatchObject({
    target: {
      artifactUrl: `${archive}?session_id=s1&version=before`,
      artifact: { meta: { turnFileArchive: true, version: "before" } },
    },
  });
  expect(localStorage.getItem(`${draft}_answer_quotes`)).not.toContain(
    "test-secret",
  );
  const payload = applyAnswerQuotePayload(
    {
      input: [
        { role: "user", content: [{ type: "text", text: "Please review" }] },
      ],
    },
    quotes,
  );
  expect(JSON.stringify(payload)).not.toContain("test-secret");
  expect(formatAnswerQuotes(quotes)).toBe(`Referenced files:\n- ${path}`);
});
