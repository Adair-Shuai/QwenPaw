/** Session-wide GenUI external store shared by every response bubble. */
import type {
  GenUiSnapshot,
  GenUiTreeResult,
  GenUiPatchPayload,
} from "../types/genUi";

type ReactFn = any;

export interface GenUiStoreState {
  snapshots: Record<string, GenUiSnapshot>;
  setSnapshot: (snapshot: GenUiSnapshot) => void;
  applyPatch: (
    payload: GenUiPatchPayload,
    tree: GenUiSnapshot["tree"],
    revision: number,
    sessionId?: string,
  ) => void;
  getSnapshot: (sessionId: string, uiId: string) => GenUiSnapshot | undefined;
  clearSession: (sessionId: string) => void;
  hydrateFromMessages: (sessionId: string, output: unknown[]) => void;
}

const MAX_SNAPSHOTS = 256;
let snapshots: Record<string, GenUiSnapshot> = {};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getSnapshots = () => snapshots;

// A global selector cache would keep evicted trees alive after their bubbles
// unmount. Keep one result per mounted subscriber and reuse it across updates
// to unrelated cards without serializing keys on every store notification.
function makeSelector(sessionId: string, ids: readonly string[]) {
  const keys = Array.from(new Set(ids.filter(Boolean)), (id) =>
    genUiSnapshotKey(sessionId, id),
  );
  let previous: GenUiSnapshot[] = [];
  return () => {
    let index = 0;
    for (const key of keys) {
      const snap = snapshots[key];
      if (!snap) continue;
      if (previous[index] !== snap) {
        previous = keys.map((id) => snapshots[id]).filter(Boolean);
        return previous;
      }
      index++;
    }
    if (index < previous.length) previous = previous.slice(0, index);
    return previous;
  };
}

export function genUiSnapshotKey(sessionId: string, uiId: string): string {
  // The session namespace may itself contain colons (e.g. app sessions).
  return `${encodeURIComponent(sessionId)}::${uiId}`;
}

function coerceGenUiEnvelope(parsed: any): GenUiTreeResult | null {
  if (!parsed || typeof parsed !== "object") return null;
  if (
    parsed.ok === true &&
    (parsed.kind === "genui" || parsed.kind === "genui_patch")
  ) {
    return parsed as GenUiTreeResult;
  }
  if (parsed.genui && typeof parsed.genui === "object") {
    return coerceGenUiEnvelope(parsed.genui);
  }
  if (parsed.ui && typeof parsed.ui === "object") {
    return coerceGenUiEnvelope(parsed.ui.genui);
  }
  return null;
}

export function parseGenUiResult(resultText: string): GenUiTreeResult | null {
  if (!resultText || typeof resultText !== "string") return null;
  try {
    const parsed = JSON.parse(resultText);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        const text = item?.type === "text" ? item.text : undefined;
        const nested =
          typeof text === "string"
            ? parseGenUiResult(text)
            : coerceGenUiEnvelope(item);
        if (nested) return nested;
      }
      return null;
    }
    return coerceGenUiEnvelope(parsed);
  } catch {
    return null;
  }
}

export function parseGenUiError(resultText: string): GenUiTreeResult | null {
  if (!resultText || typeof resultText !== "string") return null;
  try {
    const parsed = JSON.parse(resultText);
    if (Array.isArray(parsed)) {
      const text = parsed.find((item: any) => item?.type === "text")?.text;
      return typeof text === "string" ? parseGenUiError(text) : null;
    }
    return parsed && parsed.ok === false ? parsed : null;
  } catch {
    return null;
  }
}

const TOOL_OUTPUT_TYPES = new Set([
  "plugin_call_output",
  "function_call_output",
  "tool_call_output",
  "mcp_call_output",
  "component_call_output",
]);
const GENUI_TOOL_NAMES = new Set(["emit_ui_tree", "emit_ui_patch"]);

export function extractGenUiResults(output: unknown): GenUiTreeResult[] {
  if (!Array.isArray(output)) return [];
  const results: GenUiTreeResult[] = [];
  const visit = (value: unknown, allowSiblingEnvelope = false): void => {
    if (!value || typeof value !== "object") return;
    if (Array.isArray(value)) {
      // AgentScope's live V1 envelope keeps the tool call and its output as
      // sibling content blocks. Associate them before recursively visiting
      // nested wrappers so an unrelated JSON payload can never become GenUI.
      const siblingNames = allowSiblingEnvelope
        ? value
            .map((item: any) => item?.data?.name ?? item?.name)
            .filter((name: unknown) => Boolean(name))
            .map((name: unknown) => String(name))
        : [];
      if (allowSiblingEnvelope && siblingNames.length) {
        const namedEmit = siblingNames.some((name: string) =>
          GENUI_TOOL_NAMES.has(name),
        );
        for (const item of value as any[]) {
          const rawValue =
            item?.data?.output ??
            item?.output ??
            item?.data?.result ??
            item?.result ??
            item?.data?.content ??
            item?.content;
          if (rawValue == null) continue;
          const textValue =
            typeof rawValue === "string" ? rawValue : JSON.stringify(rawValue);
          const parsed =
            parseGenUiResult(textValue) ||
            (namedEmit ? parseGenUiError(textValue) : null);
          if (parsed) results.push(parsed);
        }
      }
      value.forEach((item) => visit(item));
      return;
    }
    const block = value as Record<string, any>;
    if (block.type === "tool_result") {
      const outputBlocks = Array.isArray(block.output) ? block.output : [];
      const texts = outputBlocks
        .filter((item: any) => item?.type === "text")
        .map((item: any) => item.text);
      const rawValue = texts.length ? texts.join("\n") : block.output;
      const candidates = texts.length
        ? texts
        : [typeof rawValue === "string" ? rawValue : JSON.stringify(rawValue)];
      for (const textValue of candidates) {
        const parsed =
          parseGenUiResult(textValue) ||
          (GENUI_TOOL_NAMES.has(String(block.name || ""))
            ? parseGenUiError(textValue)
            : null);
        if (parsed) results.push(parsed);
      }
      return;
    }
    const isToolEnvelope = TOOL_OUTPUT_TYPES.has(String(block.type || ""));
    Object.entries(block).forEach(([key, child]) =>
      visit(child, isToolEnvelope && key === "content"),
    );
  };
  // The live SDK and replay adapter wrap AgentScope messages differently;
  // recursively accept both without coupling GenUI to vendor card internals.
  visit(output);
  for (const raw of output) {
    if (!raw || typeof raw !== "object") continue;
    const msg = raw as Record<string, unknown>;
    // Historical/replayed responses use AgentScope's native message shape:
    // {role, content:[{type:"tool_result", name, output:[{type:"text",text}]}]}.
    // Live vendor envelopes below use plugin_call_output instead.
    if (
      !TOOL_OUTPUT_TYPES.has(String(msg.type || "")) ||
      !Array.isArray(msg.content)
    )
      continue;
    const content = msg.content as Array<Record<string, any>>;
    const name = content[0]?.data?.name;
    if (!name) continue;
    const value = content[1]?.data?.output;
    if (value == null) continue;
    const text = typeof value === "string" ? value : JSON.stringify(value);
    const parsed =
      parseGenUiResult(text) ||
      (GENUI_TOOL_NAMES.has(String(name)) ? parseGenUiError(text) : null);
    if (parsed) results.push(parsed);
  }
  return Array.from(
    new Map(
      results.map((item) => [
        `${item.kind}:${item.ui_id}:${item.revision}`,
        item,
      ]),
    ).values(),
  );
}

function setSnapshot(snapshot: GenUiSnapshot): void {
  const key = genUiSnapshotKey(snapshot.sessionId, snapshot.uiId);
  // Domain IDs describe an operation, not a globally unique card.
  const existing = snapshots[key];
  if (existing && snapshot.revision < existing.revision) return;
  const next = { ...snapshots };
  // Old hosts may replay the same provisional result under its real identity.
  // Retire the matching copy only. Never import its revision, tree or metadata.
  const provisionalKey = genUiSnapshotKey("__current_chat__", snapshot.uiId);
  const pending = snapshots[provisionalKey];
  if (
    key !== provisionalKey &&
    pending &&
    pending.revision === snapshot.revision &&
    pending.sourceToolCallId === snapshot.sourceToolCallId &&
    pending.messageId === snapshot.messageId &&
    JSON.stringify(pending.tree) === JSON.stringify(snapshot.tree)
  ) {
    delete next[provisionalKey];
  }
  if (
    existing?.calculationBaseRevision !== undefined &&
    snapshot.calculationBaseRevision === existing.revision
  ) {
    snapshot = {
      ...snapshot,
      calculationBaseRevision: existing.calculationBaseRevision,
    };
  }
  next[key] =
    existing && snapshot.revision === existing.revision
      ? { ...existing, ...snapshot, tree: existing.tree }
      : snapshot;
  const ordered = Object.entries(next).sort(
    ([, a], [, b]) => b.updatedAt - a.updatedAt,
  );
  snapshots = Object.fromEntries(ordered.slice(0, MAX_SNAPSHOTS));
  emit();
}

export function hydrateGenUiFromMessages(
  sessionId: string,
  output: unknown[],
): void {
  for (const result of extractGenUiResults(output)) {
    if (!result.ui_id || !result.tree) continue;
    setSnapshot({
      schemaVersion: "1",
      uiId: result.ui_id,
      revision: result.revision || 1,
      tree: result.tree,
      sessionId,
      sourceToolCallId: result.tool_call_id,
      ...(result.kind === "genui_patch" && result.ui_id.startsWith("ui_dom_")
        ? { calculationBaseRevision: result.base_revision }
        : {}),
      updatedAt: Date.now(),
    });
  }
}

const actions = {
  setSnapshot,
  applyPatch(
    payload: GenUiPatchPayload,
    tree: GenUiSnapshot["tree"],
    revision: number,
    explicitSessionId?: string,
  ) {
    const host = (window as any).QwenPaw?.host;
    const sessionId = explicitSessionId ?? host?.getCurrentSessionId?.();
    if (!sessionId) return;
    const key = genUiSnapshotKey(sessionId, payload.ui_id);
    const existing = snapshots[key];
    if (!existing || revision <= existing.revision) return;
    setSnapshot({
      ...existing,
      tree,
      revision,
      ...(payload.ui_id.startsWith("ui_dom_")
        ? { calculationBaseRevision: payload.base_revision }
        : {}),
      updatedAt: Date.now(),
    });
  },
  getSnapshot: (sessionId: string, uiId: string) =>
    snapshots[genUiSnapshotKey(sessionId, uiId)],
  clearSession(sessionId: string) {
    snapshots = Object.fromEntries(
      Object.entries(snapshots).filter(
        ([, value]) => value.sessionId !== sessionId,
      ),
    );
    emit();
  },
  hydrateFromMessages: hydrateGenUiFromMessages,
};

export function GenUiStoreProvider({ children }: { children: any }) {
  return children;
}

export function useGenUiActions(): Omit<GenUiStoreState, "snapshots"> {
  return actions;
}

export function useGenUiSnapshots(
  sessionId: string,
  uiIds: readonly string[],
): GenUiSnapshot[] {
  const React = (window as any).QwenPaw?.host?.React as ReactFn | undefined;
  if (!React) throw new Error("useGenUiSnapshots: host React not available");
  const idList = JSON.stringify(uiIds);
  const read = React.useMemo(
    () => makeSelector(sessionId, JSON.parse(idList)),
    [sessionId, idList],
  );
  return React.useSyncExternalStore(subscribe, read, read);
}

export function clearSession(sessionId: string): void {
  actions.clearSession(sessionId);
}

export function useGenUiStore(): GenUiStoreState {
  const React = (window as any).QwenPaw?.host?.React as ReactFn | undefined;
  if (!React) throw new Error("useGenUiStore: host React not available");
  const current = React.useSyncExternalStore(
    subscribe,
    getSnapshots,
    getSnapshots,
  );
  return { snapshots: current, ...actions };
}

export function resetGenUiStore(): void {
  snapshots = {};
  emit();
}
