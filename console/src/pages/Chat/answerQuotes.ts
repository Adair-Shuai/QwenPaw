import { getApiBaseUrl } from "../../api/config";
import type { FileTarget } from "../../features/files-workspace/types";
import type { FilesWorkspaceScope } from "../../features/files-workspace/filesWorkspaceScope";

type QuoteScope = Extract<FilesWorkspaceScope, { kind: "session" }>;
export type AnswerFileReferenceSource = {
  kind: "file-reference";
  scope: QuoteScope;
  target: FileTarget;
};
export type AnswerFilePassageSource = {
  kind: "file";
  scope: QuoteScope;
  target: FileTarget;
};
export type AnswerQuoteSource =
  | AnswerFilePassageSource
  | AnswerFileReferenceSource
  | { kind: "terminal"; scope: QuoteScope; terminalId: string; title: string };

export const ANSWER_QUOTES_KEY = "qwenpaw_answer_quotes";
export interface AnswerQuote {
  id: string;
  messageId: string;
  text: string;
  source?: AnswerQuoteSource;
}
const EMPTY: AnswerQuote[] = [];
const drafts = new Map<string, AnswerQuote[]>();
const listeners = new Set<() => void>();
const storageKey = (scope: string) => `${scope}_answer_quotes`;

export function parseAnswerQuotes(value: unknown): AnswerQuote[] {
  if (!Array.isArray(value) || value.length > 12) return EMPTY;
  if (
    !value.every(
      (q) =>
        q &&
        typeof q.id === "string" &&
        typeof q.messageId === "string" &&
        typeof q.text === "string" &&
        q.text.trim() &&
        q.text.length <= 32000,
    ) ||
    value.reduce((n, q) => n + q.text.length, 0) > 32000
  )
    return EMPTY;
  return value.map((quote) => ({
    ...quote,
    source: parseSource(quote.source),
  }));
}

function parseSource(value: unknown): AnswerQuoteSource | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as AnswerQuoteSource;
  const scope = source.scope;
  if (
    !scope ||
    scope.kind !== "session" ||
    typeof scope.agentId !== "string" ||
    typeof scope.sessionId !== "string" ||
    (scope.chatId !== undefined && typeof scope.chatId !== "string")
  )
    return undefined;
  if (source.kind === "terminal")
    return typeof source.terminalId === "string" &&
      typeof source.title === "string"
      ? source
      : undefined;
  if (
    (source.kind !== "file" && source.kind !== "file-reference") ||
    !source.target
  )
    return undefined;
  const target = source.target;
  if (
    typeof target.path !== "string" ||
    ![
      "workspace",
      "profile",
      "memory",
      "daily",
      "digest",
      "attachment",
      "artifact",
    ].includes(target.source)
  )
    return undefined;
  const root: unknown = target.root;
  const outputArchive = root === "output";
  if (
    root !== undefined &&
    !outputArchive &&
    (typeof root !== "string" ||
      !(
        root === "project" ||
        root === "workspace" ||
        root.startsWith("project:")
      ))
  )
    return undefined;
  for (const number of [target.line, target.endLine, target.column]) {
    if (number !== undefined && (!Number.isSafeInteger(number) || number < 1))
      return undefined;
  }
  let artifactUrl = target.artifactUrl;
  const archived = target.artifact?.meta?.turnFileArchive === true;
  if (
    outputArchive &&
    (target.source !== "artifact" ||
      target.artifact?.source !== "tool_call" ||
      typeof target.artifact?.id !== "string" ||
      !archived ||
      !artifactUrl)
  )
    return undefined;
  if (artifactUrl) {
    try {
      const url = new URL(artifactUrl, window.location.origin);
      if (!/^https?:$/.test(url.protocol)) return undefined;
      if (source.kind === "file-reference" || archived) {
        const api = new URL(getApiBaseUrl(), window.location.origin);
        if (
          ![window.location.origin, api.origin].includes(url.origin) ||
          !url.pathname.startsWith("/api/")
        )
          return undefined;
        if (outputArchive) {
          const { turnId, fileId, version } = target.artifact?.meta ?? {};
          if (
            typeof turnId !== "string" ||
            !/^[a-f0-9]{32}$/.test(turnId) ||
            typeof fileId !== "string" ||
            !/^[a-f0-9]{32}$/.test(fileId) ||
            (version !== "before" && version !== "after") ||
            url.searchParams.get("version") !== version ||
            !url.searchParams.get("session_id")
          )
            return undefined;
          const filePath = `/workspace/turn-files/${turnId}/files/${fileId}`;
          const agentPath = `/api/agents/${encodeURIComponent(
            scope.agentId,
          )}${filePath}`;
          if (url.pathname !== agentPath && url.pathname !== `/api${filePath}`)
            return undefined;
        }
        // Persist the resource address without a machine's host or login token.
        for (const key of Array.from(url.searchParams.keys())) {
          if (!["version", "download", "session_id", "chat_id"].includes(key)) {
            url.searchParams.delete(key);
          }
        }
        artifactUrl = `${url.pathname}${url.search}`;
      } else if (url.origin !== window.location.origin) {
        return undefined;
      }
    } catch {
      return undefined;
    }
  }
  // Only source identity is used for navigation. Embedded media is loaded by the host.
  return {
    kind: source.kind,
    scope,
    target: {
      source: target.source,
      path: target.path,
      // The backend's output partition is addressed by the archive URL.
      root: outputArchive ? undefined : target.root,
      line: target.line,
      endLine: target.endLine,
      column: target.column,
      artifactUrl,
      artifact:
        typeof target.artifact?.id === "string"
          ? {
              id: target.artifact.id,
              title: target.path,
              source: "tool_call",
              mimeType: target.artifact.mimeType,
              binaryUrl: artifactUrl,
              ...(archived && target.artifact.meta
                ? {
                    meta: {
                      turnFileArchive: true,
                      turnId: target.artifact.meta.turnId,
                      fileId: target.artifact.meta.fileId,
                      version: target.artifact.meta.version,
                      status: target.artifact.meta.status,
                    },
                  }
                : {}),
            }
          : undefined,
    },
  };
}

export function readAnswerQuotes(scope: string): AnswerQuote[] {
  if (!drafts.has(scope)) {
    try {
      drafts.set(
        scope,
        parseAnswerQuotes(
          JSON.parse(localStorage.getItem(storageKey(scope)) || "null"),
        ),
      );
    } catch {
      drafts.set(scope, EMPTY);
    }
  }
  return drafts.get(scope)!;
}

export function subscribeAnswerQuotes(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (!event.key || event.key.endsWith("_answer_quotes")) {
      drafts.clear();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function write(scope: string, quotes: AnswerQuote[], requireStorage = false) {
  try {
    if (quotes.length)
      localStorage.setItem(storageKey(scope), JSON.stringify(quotes));
    else localStorage.removeItem(storageKey(scope));
  } catch {
    if (requireStorage) return false;
    /* The live draft remains usable when browser storage is full. */
  }
  drafts.set(scope, quotes);
  listeners.forEach((notify) => notify());
  return true;
}

export function addAnswerQuote(
  scope: string,
  quote: Omit<AnswerQuote, "id">,
  options?: { requireStorage?: boolean },
): boolean {
  const current = readAnswerQuotes(scope);
  const source = parseSource(quote.source);
  if (
    (quote.source?.kind === "file-reference" ||
      (options?.requireStorage && quote.source)) &&
    !source
  )
    return false;
  if (
    current.some(
      (q) =>
        q.messageId === quote.messageId &&
        q.text === quote.text &&
        JSON.stringify(q.source) === JSON.stringify(source),
    )
  )
    return options?.requireStorage ? write(scope, current, true) : true;
  if (
    !quote.text.trim() ||
    current.length >= 12 ||
    current.reduce((n, q) => n + q.text.length, quote.text.length) > 32000
  )
    return false;
  return write(
    scope,
    [
      ...current,
      {
        messageId: quote.messageId,
        text: quote.text,
        source,
        id: crypto.randomUUID(),
      },
    ],
    options?.requireStorage,
  );
}

/** Consume only the admitted snapshot, retaining selections added during awaits. */
export function consumeAnswerQuotes(
  scope: string,
  submitted: readonly AnswerQuote[],
) {
  const ids = new Set(submitted.map((q) => q.id));
  write(
    scope,
    readAnswerQuotes(scope).filter((q) => !ids.has(q.id)),
  );
}

/** Restore one removed draft quote without replacing newer selections. */
export function restoreAnswerQuote(
  scope: string,
  quote: AnswerQuote,
  index: number,
): boolean {
  if (parseAnswerQuotes([quote]).length !== 1) return false;
  const current = readAnswerQuotes(scope);
  const sameId = current.find((item) => item.id === quote.id);
  if (sameId)
    return (
      sameId.messageId === quote.messageId &&
      sameId.text === quote.text &&
      JSON.stringify(sameId.source) === JSON.stringify(quote.source)
    );
  if (
    current.some(
      (item) =>
        item.messageId === quote.messageId &&
        item.text === quote.text &&
        JSON.stringify(item.source) === JSON.stringify(quote.source),
    )
  )
    return true;
  const next = [...current];
  const position = Number.isFinite(index)
    ? Math.max(0, Math.min(Math.trunc(index), next.length))
    : next.length;
  next.splice(position, 0, { ...quote });
  if (parseAnswerQuotes(next).length !== next.length) return false;
  write(scope, next);
  return true;
}

export function quotesFromContext(context?: Record<string, unknown>) {
  return parseAnswerQuotes(context?.[ANSWER_QUOTES_KEY]);
}

export function quotesFromMessage(
  message: Record<string, unknown>,
): AnswerQuote[] {
  const metadata = message.metadata as Record<string, unknown> | undefined;
  const direct = quotesFromContext(metadata);
  return direct.length
    ? direct
    : quotesFromContext(metadata?.metadata as Record<string, unknown>);
}

export function formatAnswerQuotes(quotes: readonly AnswerQuote[]) {
  const references = quotes.filter(
    (quote) => quote.source?.kind === "file-reference",
  );
  const passages = quotes.filter(
    (quote) => quote.source?.kind !== "file-reference",
  );
  const blocks: string[] = [];
  if (references.length) {
    blocks.push(
      "Referenced files:\n" +
        references.map((quote) => `- ${quote.text}`).join("\n"),
    );
  }
  if (passages.length) {
    blocks.push(
      (passages.some((quote) => quote.source)
        ? "Quoted passages from workspace and assistant replies:\n"
        : "Quoted passages from assistant replies:\n") +
        passages
          .map(
            (q) =>
              `[${q.messageId}]\n${q.text
                .split("\n")
                .map((line) => `> ${line}`)
                .join("\n")}`,
          )
          .join("\n\n"),
    );
  }
  return blocks.join("\n\n");
}

/** Only remove the exact context block described by the message's own metadata. */
export function withoutAnswerQuoteContent<T extends Record<string, unknown>>(
  message: T,
): T {
  const quotes = quotesFromMessage(message);
  if (!quotes.length || !Array.isArray(message.content)) return message;
  const block = formatAnswerQuotes(quotes);
  return {
    ...message,
    content: message.content.filter(
      (part) => !(part?.type === "text" && part.text === block),
    ),
  };
}

export function attachAnswerQuotes<T extends Record<string, unknown>>(
  message: T,
  quotes: AnswerQuote[],
): T {
  if (!quotes.length) return message;
  return {
    ...message,
    metadata: { ...(message.metadata as object), [ANSWER_QUOTES_KEY]: quotes },
  };
}

/** Runs after mention dispatch: quoted @names and slash commands are just text. */
export function applyAnswerQuotePayload(
  payload: Record<string, unknown>,
  quotes: AnswerQuote[],
) {
  if (!quotes.length || !Array.isArray(payload.input)) return payload;
  const input = [...payload.input];
  for (let i = input.length - 1; i >= 0; i--) {
    if (input[i]?.role !== "user" || !Array.isArray(input[i].content)) continue;
    const message = withoutAnswerQuoteContent(input[i]);
    input[i] = attachAnswerQuotes(
      {
        ...message,
        content: [
          ...message.content,
          { type: "text", text: formatAnswerQuotes(quotes) },
        ],
      },
      quotes,
    );
    break;
  }
  return { ...payload, input };
}
