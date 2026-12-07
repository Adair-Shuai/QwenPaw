import React, { useEffect, useState } from "react";
import ReactDOM from "react-dom";
import type {
  IAgentScopeRuntimeWebUIRef,
  IAgentScopeRuntimeWebUIMessage,
} from "@agentscope-ai/chat";
import { useTurnUsageStore } from "./turnUsageStore";
import type { TurnUsageToken } from "./turnUsageStore";

export const TURN_USAGE_META_KEY = "qwenpaw_turn_usage";

export interface TurnUsage {
  ttft_ms?: number;
  output_tokens_per_second?: number;
  provider_id?: string;
  model_name?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  cache_read_tokens?: number;
  cache_write_tokens?: number;
  cache_eligible_input_tokens?: number;
  cache_observed?: boolean;
  cache_hit_rate?: number | null;
  session_cache_read_tokens?: number;
  session_cache_eligible_input_tokens?: number;
  session_cache_observed?: boolean;
  session_cache_hit_rate?: number | null;
  estimated?: boolean;
}

export interface ContextUsage {
  estimated_tokens: number;
  max_input_length: number;
  context_usage_ratio: number;
}

export interface TurnUsageSnapshot {
  usage: TurnUsage | null;
  context_usage: ContextUsage | null;
}

const readNumber = (obj: unknown, key: string): number => {
  if (!obj || typeof obj !== "object") return 0;
  const v = (obj as Record<string, unknown>)[key];
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
};

function parseTurnUsagePayload(raw: unknown): TurnUsageSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const usageRaw = obj.usage;
  const ctxRaw = obj.context_usage;
  const usage =
    usageRaw && typeof usageRaw === "object" ? (usageRaw as TurnUsage) : null;
  const context =
    ctxRaw && typeof ctxRaw === "object" ? (ctxRaw as ContextUsage) : null;
  const usageTotal =
    readNumber(usage, "total_tokens") ||
    readNumber(usage, "prompt_tokens") + readNumber(usage, "completion_tokens");
  const hasUsage = !!usage && usageTotal > 0;
  const hasCtx = !!context && readNumber(context, "estimated_tokens") > 0;
  if (!hasUsage && !hasCtx) return null;
  return {
    usage: hasUsage ? usage : null,
    context_usage: hasCtx ? context : null,
  };
}

/** Read ``qwenpaw_turn_usage`` from backend message metadata wrappers. */
export function extractTurnUsageFromBackendMetadata(
  meta: unknown,
): TurnUsageSnapshot | null {
  if (!meta || typeof meta !== "object") return null;
  const wrapper = meta as Record<string, unknown>;
  const direct = parseTurnUsagePayload(wrapper[TURN_USAGE_META_KEY]);
  if (direct) return direct;
  const inner = wrapper.metadata;
  if (inner && typeof inner === "object") {
    return parseTurnUsagePayload(
      (inner as Record<string, unknown>)[TURN_USAGE_META_KEY],
    );
  }
  return null;
}

export function extractTurnUsageFromOutputMessages(
  messages: Array<{ metadata?: unknown }>,
): TurnUsageSnapshot | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const snap = extractTurnUsageFromBackendMetadata(messages[i]?.metadata);
    if (snap) return snap;
  }
  return null;
}

export function readTurnUsageFromResponseCardData(
  data: Record<string, unknown> | null | undefined,
): TurnUsageSnapshot | null {
  if (!data) return null;
  const usage = data.usage;
  const context = data.context_usage;
  const hasUsage =
    usage &&
    typeof usage === "object" &&
    (readNumber(usage, "total_tokens") > 0 ||
      readNumber(usage, "prompt_tokens") +
        readNumber(usage, "completion_tokens") >
        0);
  const hasCtx =
    context &&
    typeof context === "object" &&
    readNumber(context, "estimated_tokens") > 0;
  if (!hasUsage && !hasCtx) return null;
  return {
    usage: hasUsage ? (usage as TurnUsage) : null,
    context_usage: hasCtx ? (context as ContextUsage) : null,
  };
}

function getResponseCardData(
  cards: IAgentScopeRuntimeWebUIMessage["cards"],
): Record<string, unknown> | null {
  const card = (
    cards as
      | Array<{ code?: string; data?: Record<string, unknown> }>
      | undefined
  )?.find((c) => c?.code === "AgentScopeRuntimeResponseCard");
  return card?.data ?? null;
}

/** Latest turn usage snapshot from assistant response cards (newest first). */
export function extractLatestSnapshotFromCards(
  messages: IAgentScopeRuntimeWebUIMessage[],
): TurnUsageSnapshot | null {
  const assistants = messages.filter((m) => m.role === "assistant");
  for (let i = assistants.length - 1; i >= 0; i--) {
    const data = getResponseCardData(assistants[i].cards);
    if (!data) continue;
    const snap = readTurnUsageFromResponseCardData(data);
    if (snap) return snap;
  }
  return null;
}

function findPatchTargetAssistant(
  messages: IAgentScopeRuntimeWebUIMessage[],
): IAgentScopeRuntimeWebUIMessage | undefined {
  const assistants = messages.filter((m) => m.role === "assistant");
  if (!assistants.length) return undefined;
  // Prefer the latest assistant card that still lacks usage (current turn).
  for (let i = assistants.length - 1; i >= 0; i--) {
    const data = getResponseCardData(assistants[i].cards);
    if (!data) continue;
    const snap = readTurnUsageFromResponseCardData(data);
    if (!snap || !snap.context_usage) {
      return assistants[i];
    }
  }
  for (let i = assistants.length - 1; i >= 0; i--) {
    if (getResponseCardData(assistants[i].cards)) {
      return assistants[i];
    }
  }
  return undefined;
}

export function patchLastResponseCardUsage(
  chatRef: React.RefObject<IAgentScopeRuntimeWebUIRef | null>,
  snapshot: TurnUsageSnapshot,
): boolean {
  const messagesApi = chatRef.current?.messages;
  if (!messagesApi) return false;

  const lastAssistantMsg = findPatchTargetAssistant(
    messagesApi.getMessages() ?? [],
  );
  if (!lastAssistantMsg) return false;

  const data = getResponseCardData(lastAssistantMsg.cards);
  if (!data) return false;

  const prev = readTurnUsageFromResponseCardData(data);
  if (
    prev &&
    readNumber(prev.usage, "total_tokens") ===
      readNumber(snapshot.usage, "total_tokens") &&
    readNumber(prev.usage, "cache_read_tokens") ===
      readNumber(snapshot.usage, "cache_read_tokens") &&
    readNumber(prev.usage, "cache_eligible_input_tokens") ===
      readNumber(snapshot.usage, "cache_eligible_input_tokens") &&
    readNumber(prev.usage, "session_cache_read_tokens") ===
      readNumber(snapshot.usage, "session_cache_read_tokens") &&
    readNumber(prev.usage, "session_cache_eligible_input_tokens") ===
      readNumber(snapshot.usage, "session_cache_eligible_input_tokens") &&
    readNumber(prev.context_usage, "estimated_tokens") ===
      readNumber(snapshot.context_usage, "estimated_tokens")
  ) {
    return true;
  }

  const updatedMsg = JSON.parse(
    JSON.stringify(lastAssistantMsg),
  ) as IAgentScopeRuntimeWebUIMessage;
  const updatedData = getResponseCardData(updatedMsg.cards);
  if (!updatedData) return false;
  if (snapshot.usage) updatedData.usage = snapshot.usage;
  if (snapshot.context_usage) {
    updatedData.context_usage = snapshot.context_usage;
  }
  ReactDOM.flushSync(() => messagesApi.updateMessage(updatedMsg));
  return true;
}

const PATCH_RETRY_MS = 50;
const PATCH_MAX_ATTEMPTS = 40;

export function schedulePatchLastResponseCardUsage(
  chatRef: React.RefObject<IAgentScopeRuntimeWebUIRef | null>,
  snapshot: TurnUsageSnapshot,
  turn?: TurnUsageToken,
): void {
  const isCurrentTurn = () =>
    !turn || useTurnUsageStore.getState().isTurnActive(turn);
  const tryPatch = () =>
    isCurrentTurn() && patchLastResponseCardUsage(chatRef, snapshot);
  if (!isCurrentTurn()) return;
  if (tryPatch()) return;
  let attempt = 0;
  const retry = () => {
    if (!isCurrentTurn()) return;
    if (tryPatch() || attempt >= PATCH_MAX_ATTEMPTS) return;
    attempt += 1;
    window.setTimeout(retry, PATCH_RETRY_MS);
  };
  window.setTimeout(retry, 0);
}

/** Re-calculate context ring denominator after model switch. */
export function patchContextMaxInputLength(
  chatRef: React.RefObject<IAgentScopeRuntimeWebUIRef | null>,
  newMaxInputLength: number,
): void {
  const messagesApi = chatRef.current?.messages;
  if (!messagesApi || newMaxInputLength <= 0) return;

  const allMessages = messagesApi.getMessages() ?? [];
  for (let i = allMessages.length - 1; i >= 0; i--) {
    const msg = allMessages[i];
    if (msg.role !== "assistant") continue;
    const data = getResponseCardData(msg.cards);
    if (!data) continue;
    const snap = readTurnUsageFromResponseCardData(data);
    if (!snap?.context_usage) continue;

    const estimatedTokens = readNumber(snap.context_usage, "estimated_tokens");
    if (
      readNumber(snap.context_usage, "max_input_length") === newMaxInputLength
    ) {
      return;
    }

    const newRatio = Math.min((estimatedTokens / newMaxInputLength) * 100, 100);
    const updatedMsg = JSON.parse(
      JSON.stringify(msg),
    ) as IAgentScopeRuntimeWebUIMessage;
    const updatedData = getResponseCardData(updatedMsg.cards);
    if (!updatedData) return;
    const updatedContext: ContextUsage = {
      estimated_tokens: estimatedTokens,
      max_input_length: newMaxInputLength,
      context_usage_ratio: newRatio,
    };
    updatedData.context_usage = updatedContext;
    ReactDOM.flushSync(() => messagesApi.updateMessage(updatedMsg));
    useTurnUsageStore.getState().setSnapshot({
      usage: snap.usage,
      context_usage: updatedContext,
    });
    return;
  }

  const storeSnap = useTurnUsageStore.getState().snapshot;
  if (
    storeSnap?.context_usage &&
    readNumber(storeSnap.context_usage, "max_input_length") !==
      newMaxInputLength
  ) {
    const estimatedTokens = readNumber(
      storeSnap.context_usage,
      "estimated_tokens",
    );
    const newRatio = Math.min((estimatedTokens / newMaxInputLength) * 100, 100);
    useTurnUsageStore.getState().setSnapshot({
      usage: storeSnap.usage,
      context_usage: {
        estimated_tokens: estimatedTokens,
        max_input_length: newMaxInputLength,
        context_usage_ratio: newRatio,
      },
    });
  }
}

function parseSseDataLines(buffer: string): {
  events: string[];
  rest: string;
} {
  const events: string[] = [];
  let rest = buffer;
  for (;;) {
    const sep = rest.indexOf("\n\n");
    if (sep < 0) break;
    const block = rest.slice(0, sep);
    rest = rest.slice(sep + 2);
    for (const line of block.split("\n")) {
      if (line.startsWith("data: ")) {
        events.push(line.slice(6));
      }
    }
  }
  return { events, rest };
}

function snapshotFromSsePayload(raw: string): TurnUsageSnapshot | null {
  // Fast path: skip the (second) JSON.parse for the vast majority of SSE
  // events — only `type: "turn_usage"` payloads are relevant here.
  if (!raw.includes("turn_usage")) return null;
  try {
    return parseTurnUsageSsePayload(JSON.parse(raw) as Record<string, unknown>);
  } catch {
    return null;
  }
}

// ── Streaming Token Counter ──────────────────────────────────────────────────
function isSuccessfulResponseTerminal(raw: string): boolean {
  try {
    const payload = JSON.parse(raw) as Record<string, unknown>;
    return (
      payload.object === "response" &&
      payload.status === "completed" &&
      !payload.error
    );
  } catch {
    return false;
  }
}

/**
 * Lightweight pub/sub store for real-time streaming token estimation.
 *
 * The `wrapChatResponseUsageStream` TransformStream writes character counts
 * here as SSE chunks arrive; `useStreamingTokens` hook reads from it.
 */

export interface StreamingTokenState {
  /** Estimated output tokens generated so far in the current stream. */
  estimatedTokens: number;
  /** True while a stream is actively producing output. */
  isStreaming: boolean;
}

type StreamingTokenListener = (state: StreamingTokenState) => void;

const _listeners = new Set<StreamingTokenListener>();
let _state: StreamingTokenState = {
  estimatedTokens: 0,
  isStreaming: false,
};

function _notify(): void {
  for (const fn of _listeners) fn(_state);
}

/** Subscribe to streaming token updates. Returns an unsubscribe function. */
export function subscribeStreamingTokens(
  fn: StreamingTokenListener,
): () => void {
  _listeners.add(fn);
  fn(_state); // emit current state immediately
  return () => {
    _listeners.delete(fn);
  };
}

/** React hook: returns the current streaming token state. */
export function useStreamingTokens(): StreamingTokenState {
  const [state, setState] = useState<StreamingTokenState>(_state);
  useEffect(() => subscribeStreamingTokens(setState), []);
  return state;
}

/**
 * Estimate token count from a text string.
 *
 * Heuristic:
 * - CJK characters (Chinese, Japanese, Korean): ~0.7 tokens each
 * - Other characters (ASCII, Latin): ~0.25 tokens each (~4 chars/token)
 *
 * This is intentionally approximate — the exact count is only known
 * by the LLM provider after the response completes.
 */
function estimateTokensFromText(text: string): number {
  if (!text) return 0;
  let cjk = 0;
  let other = 0;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    if (
      (code >= 0x4e00 && code <= 0x9fff) || // CJK Unified Ideographs
      (code >= 0x3400 && code <= 0x4dbf) || // CJK Extension A
      (code >= 0x3000 && code <= 0x303f) || // CJK Symbols and Punctuation
      (code >= 0xff00 && code <= 0xffef) || // Halfwidth and Fullwidth Forms
      (code >= 0x3040 && code <= 0x30ff) || // Hiragana + Katakana
      (code >= 0xac00 && code <= 0xd7af) // Hangul Syllables
    ) {
      cjk++;
    } else {
      other++;
    }
  }
  return Math.ceil(cjk * 0.7 + other * 0.25);
}

/**
 * Extract text content from an SSE event payload.
 *
 * The actual SSE streaming format uses `TextContent` objects:
 *   { "object": "content", "type": "text", "text": "...", "delta": true }
 *
 * These are sent as individual streaming chunks — the `delta` boolean
 * distinguishes streaming fragments from final/complete content blocks.
 */
function extractTextFromSseEvent(payload: Record<string, unknown>): string {
  const obj = payload.object;
  const isDelta = payload.delta === true;
  const text = payload.text;

  // Content events with delta=true (streaming text chunks)
  if (obj === "content" && isDelta && typeof text === "string") {
    return text;
  }

  return "";
}

// ── SSE Stream Wrapper ───────────────────────────────────────────────────────

/**
 * Observe the SSE body and patch usage when the stream finishes.
 *
 * Also tracks streaming token counts in real-time by parsing text deltas
 * from each SSE event.
 */
export function wrapChatResponseUsageStream(
  response: Response,
  chatRef: React.RefObject<IAgentScopeRuntimeWebUIRef | null>,
  turn?: TurnUsageToken,
  onSuccessfulCompletion?: () => void,
  requestStarted?: number,
): Response {
  if (!response.body) return response;

  const decoder = new TextDecoder();
  let buffer = "";
  let streamingTokenCount = 0;
  let completedSuccessfully = false;
  const sessionBase = useTurnUsageStore.getState().snapshot?.usage;

  let firstText: number | undefined;
  let lastText: number | undefined;
  const publishUsage = (snapshot: TurnUsageSnapshot) => {
    if (
      snapshot.usage &&
      requestStarted !== undefined &&
      firstText !== undefined
    ) {
      const duration = (lastText ?? firstText) - firstText;
      snapshot = {
        ...snapshot,
        usage: {
          ...snapshot.usage,
          ttft_ms: firstText - requestStarted,
          ...(duration > 0 && snapshot.usage.completion_tokens
            ? {
                output_tokens_per_second:
                  (snapshot.usage.completion_tokens * 1000) / duration,
              }
            : {}),
        },
      };
    }
    const usage = snapshot.usage;
    const projected =
      usage && sessionBase
        ? {
            ...snapshot,
            usage: {
              ...usage,
              ...(usage.session_cache_read_tokens === undefined &&
              sessionBase.session_cache_read_tokens !== undefined
                ? {
                    session_cache_read_tokens:
                      sessionBase.session_cache_read_tokens +
                      (usage.cache_read_tokens ?? 0),
                  }
                : {}),
              ...(usage.session_cache_eligible_input_tokens === undefined &&
              sessionBase.session_cache_eligible_input_tokens !== undefined
                ? {
                    session_cache_eligible_input_tokens:
                      sessionBase.session_cache_eligible_input_tokens +
                      (usage.cache_eligible_input_tokens ?? 0),
                  }
                : {}),
            },
          }
        : snapshot;
    const store = useTurnUsageStore.getState();
    // A context-only event refreshes the display without charging this turn.
    const displayed =
      !projected.usage && projected.context_usage
        ? { ...projected, usage: store.snapshot?.usage ?? null }
        : projected;
    const accepted = turn
      ? store.setSnapshotForTurn(displayed, turn)
      : (store.setSnapshot(displayed), true);
    if (accepted) schedulePatchLastResponseCardUsage(chatRef, projected, turn);
  };

  // Signal start of streaming
  _state = { estimatedTokens: 0, isStreaming: true };
  _notify();

  const transformed = response.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        controller.enqueue(chunk);
        buffer += decoder.decode(chunk, { stream: true });
        const parsed = parseSseDataLines(buffer);
        buffer = parsed.rest;
        const received = performance.now();
        for (const raw of parsed.events) {
          completedSuccessfully ||= isSuccessfulResponseTerminal(raw);
          const snap = snapshotFromSsePayload(raw);
          if (snap) {
            publishUsage(snap);
          }

          // Estimate streaming tokens from text deltas
          try {
            const payload = JSON.parse(raw) as Record<string, unknown>;
            const text = extractTextFromSseEvent(payload);
            if (text) {
              lastText = received;
              firstText ??= lastText;
              streamingTokenCount += estimateTokensFromText(text);
              _state = {
                estimatedTokens: streamingTokenCount,
                isStreaming: true,
              };
              _notify();
            }
          } catch {
            // Not valid JSON — skip
          }
        }
      },
      flush() {
        buffer += decoder.decode();
        const parsed = parseSseDataLines(`${buffer}\n\n`);
        const received = performance.now();
        for (const raw of parsed.events) {
          completedSuccessfully ||= isSuccessfulResponseTerminal(raw);
          const snap = snapshotFromSsePayload(raw);
          if (snap) {
            publishUsage(snap);
          }

          try {
            const payload = JSON.parse(raw) as Record<string, unknown>;
            const text = extractTextFromSseEvent(payload);
            if (text) {
              lastText = received;
              firstText ??= lastText;
              streamingTokenCount += estimateTokensFromText(text);
            }
          } catch {
            // skip
          }
        }

        // Signal end of streaming
        _state = {
          estimatedTokens: streamingTokenCount,
          isStreaming: false,
        };
        _notify();
        if (completedSuccessfully) onSuccessfulCompletion?.();
      },
    }),
  );

  const reader = transformed.getReader();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const result = await reader.read();
        if (cancelled) return;
        if (result.done) {
          controller.close();
          reader.releaseLock();
        } else {
          controller.enqueue(result.value);
        }
      } catch (error) {
        if (!cancelled) {
          controller.error(error);
          reader.releaseLock();
        }
      }
    },
    async cancel(reason) {
      cancelled = true;
      try {
        if (completedSuccessfully) {
          // The SDK cancels at the terminal before the backend persists
          // completion metadata. Keep observing until the source closes.
          while (!(await reader.read()).done) {
            // The upstream transform consumes usage and notifies on EOF.
          }
        } else {
          await reader.cancel(reason);
        }
      } finally {
        reader.releaseLock();
      }
    },
  });

  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

function parseTurnUsageSsePayload(
  payload: Record<string, unknown>,
): TurnUsageSnapshot | null {
  if (payload.type !== "turn_usage") {
    return null;
  }
  const usage = payload.usage;
  const ctx = payload.context_usage;
  const usageTotal =
    readNumber(usage, "total_tokens") ||
    readNumber(usage, "prompt_tokens") + readNumber(usage, "completion_tokens");
  const hasUsage = usage && typeof usage === "object" && usageTotal > 0;
  const estimatedTokens =
    ctx && typeof ctx === "object"
      ? (ctx as Record<string, unknown>).estimated_tokens
      : undefined;
  const hasCtx =
    typeof estimatedTokens === "number" && Number.isFinite(estimatedTokens);
  if (!hasUsage && !hasCtx) return null;

  return {
    usage: hasUsage ? (usage as TurnUsage) : null,
    context_usage: hasCtx ? (ctx as ContextUsage) : null,
  };
}
