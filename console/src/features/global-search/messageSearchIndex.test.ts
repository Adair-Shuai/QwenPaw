import { expect, it, vi } from "vitest";
import { request } from "../../api/request";
import { MessageSearchIndex, textContent } from "./messageSearchIndex";
import { formatAgentOrchestrationPrompt } from "../../pages/Chat/components/agentMentionUtils";
import {
  createSearchRequestPool,
  searchWorkspace,
  type SearchSnapshot,
} from "./search";

vi.mock("../../api/request", () => ({ request: vi.fn() }));
it("indexes each expert user block by its original text, preserving assistant text", () => {
  const original = "@研究 你们都是谁？\n用户原始请求：原文保留";
  const modelInput = formatAgentOrchestrationPrompt(original, "", [
    { mention: "@研究", agentId: "researcher", task: "内部调度" },
  ]);
  const blocks = [
    { type: "text", text: "前言" },
    { type: "text", text: modelInput },
  ];
  expect(textContent(blocks, true)).toBe("前言\n" + original);
  expect(textContent(blocks)).toBe("前言\n" + modelInput);
});
const chat = {
  id: "same-id",
  session_id: "runtime",
  name: "Topic",
  updated_at: "2026-11-06",
};
function search(
  index: MessageSearchIndex,
  query: string,
  owner = "one",
  signal = new AbortController().signal,
  limit = 100,
) {
  const snapshots: SearchSnapshot[] = [];
  return searchWorkspace({
    query,
    agentId: owner,
    kind: "message",
    archived: true,
    days: 0,
    limit,
    signal,
    messageIndex: index,
    onProgress: (s) => snapshots.push(s),
  }).then(() => snapshots[snapshots.length - 1]);
}

it("evicts idle search bodies with one timer and cancels it on clear", () => {
  vi.useFakeTimers();
  try {
    const index = new MessageSearchIndex();
    const row = chat as Parameters<MessageSearchIndex["set"]>[1];
    const messages = [
      {
        role: "user" as const,
        id: "m",
        ordinal: 0,
        text: "ABC",
        folded: "abc",
      },
    ];
    index.set("a", row, messages);
    vi.advanceTimersByTime(20_000);
    index.set("b", row, messages);
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(40_000);
    expect(index["entries"].size).toBe(1);
    expect(index.get("b", row)).toBe(messages);
    vi.advanceTimersByTime(20_000);
    expect(index["entries"].size).toBe(0);
    expect(index["size"]).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    index.set("c", row, messages);
    index.clear();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it("reuses full message text across queries only for the same authorized topic revision", async () => {
  const index = new MessageSearchIndex();
  let listed = true;
  let modified = "2026-11-06";
  let running = false;
  let reads = 0;
  vi.mocked(request).mockImplementation(async (path, options) => {
    const owner = (options?.headers as Record<string, string>)["X-Agent-Id"];
    if (path.startsWith("/chats?")) {
      expect(path).toBe("/chats?include_app_owned=false");
      return listed
        ? [
            {
              ...chat,
              updated_at: modified,
              status: running ? "running" : "idle",
              archived: true,
            },
            { ...chat, id: "app", meta: { pawapp: { app_id: "forms" } } },
          ]
        : [];
    }
    expect(path).toContain("/chats/same-id?");
    reads++;
    return {
      messages: [
        {
          role: "assistant",
          id: owner,
          content: "first " + "x".repeat(5000) + " second " + modified,
        },
      ],
    };
  });
  expect((await search(index, "first")).results).toHaveLength(1);
  expect((await search(index, "SECOND")).results[0]).toMatchObject({
    messageId: "one",
    archived: true,
  });
  expect(reads).toBe(1);
  expect((await search(index, "second", "two")).results[0]?.messageId).toBe(
    "two",
  );
  expect(reads).toBe(2);
  modified = "2026-11-07";
  expect((await search(index, modified)).results).toHaveLength(1);
  expect(reads).toBe(3);
  running = true;
  await search(index, "first");
  await search(index, "first");
  expect(reads).toBe(5);
  listed = false;
  expect((await search(index, "second", "two")).results).toEqual([]);
  expect(reads).toBe(5);
});

it("does not index a cancelled, failed or incomplete history as a complete scan", async () => {
  const index = new MessageSearchIndex();
  const abort = new AbortController();
  let reads = 0;
  vi.mocked(request).mockImplementation(async (path) => {
    if (path.startsWith("/chats?")) return [chat];
    reads++;
    if (reads === 1) abort.abort();
    if (reads === 2) throw new Error("history unavailable");
    return {
      messages: [{ role: "user", content: "needle" }],
      history: { has_more: reads === 3 },
    };
  });
  expect((await search(index, "needle", "one", abort.signal)).results).toEqual(
    [],
  );
  expect((await search(index, "needle")).failed).toBe(1);
  expect((await search(index, "needle")).limited).toBe(true);
  expect((await search(index, "needle")).limited).toBe(false);
  expect((await search(index, "needle")).results).toHaveLength(1);
  expect(reads).toBe(4);
});

it("uses advertised batch search and reads full history only for unresolved legacy topics", async () => {
  const index = new MessageSearchIndex();
  const paths: string[] = [];
  vi.mocked(request).mockImplementation(async (path, options) => {
    paths.push(path);
    if (path.startsWith("/chats?")) {
      options?.onResponseHeaders?.(
        new Headers({ "X-QwenPaw-Message-Search": "1" }),
      );
      return [chat, { ...chat, id: "legacy" }];
    }
    if (path === "/chats/search/messages") {
      expect(options?.body).toBe(
        JSON.stringify({ query: "needle", chat_ids: ["same-id", "legacy"] }),
      );
      expect(options?.headers).toMatchObject({ "X-Agent-Id": "one" });
      return {
        hits: [
          {
            chat_id: "same-id",
            message_id: "some-message",
            role: "assistant",
            excerpt: "some Needle",
          },
        ],
        fallback_ids: ["legacy"],
        scanned: 1,
        limited: true,
        failed: 1,
      };
    }
    expect(path).toContain("/chats/legacy?");
    return {
      messages: [{ id: "older", role: "user", content: "legacy Needle" }],
    };
  });
  const result = await search(index, "needle");
  expect(result).toMatchObject({
    scanned: 2,
    total: 2,
    failed: 1,
    limited: true,
  });
  expect(result.results.map((hit) => hit.messageId)).toEqual([
    "some-message",
    "older",
  ]);
  expect(paths).toHaveLength(3);
});

it("searches 101 uncached topics across both message batches", async () => {
  const ids = Array.from({ length: 101 }, (_, i) => String(i));
  const batches: string[][] = [];
  vi.mocked(request).mockImplementation(async (path, options) => {
    if (path.startsWith("/chats?")) {
      options?.onResponseHeaders?.(
        new Headers({ "X-QwenPaw-Message-Search": "1" }),
      );
      return ids.map((id) => ({ ...chat, id }));
    }
    expect(path).toBe("/chats/search/messages");
    const batch: string[] = JSON.parse(String(options?.body)).chat_ids;
    batches.push(batch);
    return {
      hits: [
        {
          chat_id: batch[0],
          message_id: batch[0],
          role: "user",
          excerpt: "needle",
        },
      ],
      scanned: batch.length,
      limited: false,
      fallback_ids: [],
      failed: 0,
    };
  });
  const result = await search(
    new MessageSearchIndex(),
    "needle",
    "one",
    undefined,
    200,
  );
  expect(batches).toEqual([ids.slice(0, 100), ["100"]]);
  expect(result.scanned).toBe(101);
  expect(result.results.map((hit) => hit.chatId)).toEqual(["0", "100"]);
});

it("shares six network slots across owners and never starts queued reads after cancellation", async () => {
  const abort = new AbortController();
  const read = createSearchRequestPool(abort.signal);
  let finish!: () => void;
  const active = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const calls: string[] = [];
  vi.mocked(request).mockImplementation(async (path) => {
    calls.push(path);
    await active;
    return [];
  });
  const pending = Array.from({ length: 14 }, (_, i) => read("/" + i));
  expect(calls).toHaveLength(6);
  abort.abort();
  finish();
  const results = await Promise.allSettled(pending);
  expect(calls).toHaveLength(6);
  expect(results.filter((r) => r.status === "rejected")).toHaveLength(8);
});
