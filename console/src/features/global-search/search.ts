import { request } from "../../api/request";
import type { ChatSpec, ChatHistory } from "../../api/types";
import type { TurnFilesResponse } from "../../api/modules/turnFiles";
import { indexMessages, type MessageSearchIndex } from "./messageSearchIndex";
export { textContent } from "./messageSearchIndex";

export type SearchKind = "all" | "chat" | "message" | "file" | "artifact";
export interface SearchResult {
  key: string;
  kind: Exclude<SearchKind, "all">;
  chatId: string;
  agentId: string;
  title: string;
  text: string;
  chatName: string;
  timestamp: string;
  messageId?: string;
  role?: "user" | "assistant";
  archived: boolean;
}
export interface SearchSnapshot {
  results: SearchResult[];
  scanned: number;
  total: number;
  failed: number;
  limited: boolean;
}
/** Share six HTTP slots between catalogs and full histories across all owners. */
export function createSearchRequestPool(signal: AbortSignal): typeof request {
  const waiting: (() => void)[] = [];
  let active = 0;
  return async <T>(path: string, options?: Parameters<typeof request>[1]) => {
    if (active < 6) active++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      signal.throwIfAborted();
      return await request<T>(path, options);
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}
export function excerpt(text: string, query: string, length = 260): string {
  const match = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  const start = Math.max(0, match - 70);
  return `${start ? "…" : ""}${text.slice(start, start + length)}${
    text.length > start + length ? "…" : ""
  }`;
}

/** Read-only, bounded, cancellable search. Every request freezes agent ownership. */
export async function searchWorkspace(options: {
  query: string;
  agentId: string;
  chatId?: string;
  kind: SearchKind;
  archived: boolean;
  days: number;
  limit: number;
  signal: AbortSignal;
  messageIndex?: MessageSearchIndex;
  read?: typeof request;
  onProgress: (snapshot: SearchSnapshot) => void;
}): Promise<void> {
  const { signal, agentId, kind } = options;
  const read = options.read ?? request;
  const headers = { "X-Agent-Id": agentId };
  const query = options.query.trim().toLocaleLowerCase();
  const matches = (text: string) => text.toLocaleLowerCase().includes(query);
  const state: SearchSnapshot = {
    results: [],
    scanned: 0,
    total: 0,
    failed: 0,
    limited: false,
  };
  const publish = () => {
    if (!signal.aborted)
      options.onProgress({ ...state, results: [...state.results] });
  };
  let supportsMessageSearch = false;
  const chats = await read<ChatSpec[]>(
    `/chats?include_app_owned=false${
      options.archived ? "" : "&archived=false"
    }`,
    {
      headers,
      signal,
      onResponseHeaders: (response) => {
        supportsMessageSearch =
          response.get("X-QwenPaw-Message-Search") === "1";
      },
    },
  );
  if (signal.aborted) return;
  const since = options.days ? Date.now() - options.days * 86400000 : 0;
  const eligible = chats
    .filter(
      (c) =>
        c.id &&
        (!options.chatId || c.id === options.chatId) &&
        (options.archived || !(c.archived || c.archived_at)) &&
        // Some older servers ignore include_app_owned on the list endpoint.
        !(c.meta?.pawapp as { app_id?: string } | undefined)?.app_id &&
        (!since || Date.parse(c.updated_at || c.created_at || "") >= since),
    )
    .sort((a, b) =>
      (b.updated_at || b.created_at || "").localeCompare(
        a.updated_at || a.created_at || "",
      ),
    );
  state.total = eligible.length;
  const push = (value: SearchResult) => {
    if (state.results.length < 500) state.results.push(value);
    else state.limited = true;
  };
  const base = (chat: ChatSpec) => ({
    chatId: chat.id,
    agentId,
    chatName: chat.name || chat.id,
    timestamp: chat.updated_at || chat.created_at || "",
    archived: !!(chat.archived || chat.archived_at),
  });
  if (kind === "all" || kind === "chat") {
    for (const chat of eligible)
      if (matches(chat.name || chat.id)) {
        push({
          ...base(chat),
          key: `chat:${chat.id}`,
          kind: "chat",
          title: chat.name || chat.id,
          text: "",
        });
      }
  }
  if ((!query && kind === "all") || kind === "chat") {
    state.scanned = eligible.length;
    publish();
    return;
  }
  let batch = eligible.slice(0, options.limit);
  state.limited = state.limited || batch.length < eligible.length;
  publish();
  const searchedMessages = new Set<string>();
  if (
    supportsMessageSearch &&
    (options.messageIndex || options.chatId) &&
    !!query &&
    (kind === "message" || (kind === "all" && !!options.chatId)) &&
    query.length <= 512 &&
    batch.length
  ) {
    const topics = new Map(batch.map((chat) => [chat.id, chat]));
    const missing = batch.filter(
      (chat) => !options.messageIndex?.get(agentId, chat),
    );
    for (let offset = 0; offset < missing.length; offset += 100) {
      if (signal.aborted) return;
      const chunk = missing.slice(offset, offset + 100);
      const result = await read<{
        hits: {
          chat_id: string;
          message_id: string;
          role: "user" | "assistant";
          excerpt: string;
        }[];
        fallback_ids: string[];
        scanned: number;
        failed: number;
        limited: boolean;
      }>("/chats/search/messages", {
        method: "POST",
        headers,
        signal,
        body: JSON.stringify({
          query,
          chat_ids: chunk.map((chat) => chat.id),
        }),
      });
      if (signal.aborted) return;
      for (const hit of result.hits) {
        const chat = topics.get(hit.chat_id);
        if (!chat) continue;
        push({
          ...base(chat),
          kind: "message",
          key: `message:${chat.id}:${hit.message_id}`,
          title: hit.excerpt,
          text: hit.excerpt,
          messageId: hit.message_id,
          role: hit.role,
        });
      }
      state.failed += result.failed;
      state.limited ||= result.limited;
      const fallback = new Set(result.fallback_ids);
      for (const chat of chunk) {
        if (!fallback.has(chat.id)) searchedMessages.add(chat.id);
      }
      if (kind === "message") state.scanned += result.scanned;
      publish();
    }
    if (kind === "message")
      batch = batch.filter((chat) => !searchedMessages.has(chat.id));
  }
  let cursor = 0;
  await Promise.all(
    Array.from({ length: options.read ? 6 : 3 }, async () => {
      while (cursor < batch.length && !signal.aborted) {
        const chat = batch[cursor++];
        if (
          !searchedMessages.has(chat.id) &&
          (kind === "all" || kind === "message")
        ) {
          try {
            let messages = options.messageIndex?.get(agentId, chat);
            if (!messages) {
              const history = await read<ChatHistory>(
                `/chats/${encodeURIComponent(chat.id)}?include_app_owned=false`,
                { headers, signal },
              );
              if (signal.aborted) return;
              messages = indexMessages(history);
              if (history.history?.has_more) state.limited = true;
              else if (
                history.status !== "running" &&
                !history.history?.migration_pending
              )
                options.messageIndex?.set(agentId, chat, messages);
            }
            for (const msg of messages) {
              if (msg.folded.includes(query))
                push({
                  ...base(chat),
                  key: `message:${chat.id}:${msg.ordinal}`,
                  kind: "message",
                  title: excerpt(msg.text, query, 240),
                  role: msg.role,
                  text: excerpt(msg.text, query, 4000),
                  messageId: msg.id,
                });
            }
          } catch {
            if (signal.aborted) return;
            state.failed++;
          }
        }
        if (kind === "all" || kind === "file" || kind === "artifact") {
          try {
            const params = new URLSearchParams({
              session_id: chat.session_id,
              chat_id: chat.id,
              limit: "100",
            });
            const page = await read<TurnFilesResponse>(
              `/agents/${encodeURIComponent(
                agentId,
              )}/workspace/turn-files?${params}`,
              { headers, signal },
            );
            if (page.has_more) state.limited = true;
            for (const turn of page.turns)
              for (const file of turn.files) {
                const fileKind = file.delivered ? "artifact" : "file";
                if (kind !== "all" && kind !== fileKind) continue;
                if (!matches(`${file.name}\n${file.path}`)) continue;
                push({
                  ...base(chat),
                  key: `file:${chat.id}:${turn.id}:${file.id}`,
                  kind: fileKind,
                  title: file.name,
                  text: file.path,
                  timestamp: turn.finished_at || turn.started_at,
                  messageId: turn.response_id,
                });
              }
          } catch {
            if (signal.aborted) return;
            state.failed++;
          }
        }
        state.scanned++;
        publish();
      }
    }),
  );
}
