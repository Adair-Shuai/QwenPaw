/**
 * Tracks offloaded tool calls with polling and opens output SSE on demand.
 * Updates backgroundTasksStore with liveOutput and final status/result.
 */

import { message } from "antd";
import i18n from "../i18n";
import {
  extractOutputText,
  subscribeToolCallStream,
  toolCallsApi,
} from "../api/modules/toolCalls";
import {
  LIVE_OUTPUT_MAX,
  useBackgroundTasksStore,
  type BackgroundTaskStatus,
} from "../stores/backgroundTasksStore";
import { resolveBackendSessionId } from "../utils/resolveBackendSessionId";

const POLL_INTERVAL_MS = 3000;

type AbortFn = () => void;

const activeStatusWatchers = new Map<string, AbortFn>();
const activeOutputStreams = new Map<string, AbortFn>();
const finalizedIds = new Map<string, number>();
const FINALIZED_TTL_MS = 60 * 60 * 1000;
const FINALIZED_MAX = 2000;

function watcherKey(sessionId: string, toolCallId: string): string {
  return `${sessionId}\u0000${toolCallId}`;
}
function isFinalized(sessionId: string, toolCallId: string): boolean {
  const key = watcherKey(sessionId, toolCallId);
  const at = finalizedIds.get(key);
  if (at === undefined) return false;
  if (Date.now() - at > FINALIZED_TTL_MS) {
    finalizedIds.delete(key);
    return false;
  }
  return true;
}
function markFinalized(sessionId: string, toolCallId: string): void {
  finalizedIds.set(watcherKey(sessionId, toolCallId), Date.now());
  while (finalizedIds.size > FINALIZED_MAX) {
    const oldest = finalizedIds.keys().next().value;
    if (oldest === undefined) break;
    finalizedIds.delete(oldest);
  }
}

function chunkToText(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const p = payload as { data?: unknown; type?: string };
  const data = p.data;
  if (data == null) return "";
  if (typeof data === "string") return data;
  if (typeof data === "object") {
    const d = data as Record<string, unknown>;
    if (typeof d.text === "string") return d.text;
    if (typeof d.content === "string") return d.content;
    // ToolChunk / ToolResponse-like: content may be array of blocks
    if (Array.isArray(d.content)) {
      return d.content
        .map((b) =>
          b &&
          typeof b === "object" &&
          typeof (b as { text?: string }).text === "string"
            ? (b as { text: string }).text
            : "",
        )
        .filter(Boolean)
        .join("");
    }
    try {
      return JSON.stringify(data);
    } catch {
      return "";
    }
  }
  return String(data);
}

function findTask(sessionId: string, toolCallId: string) {
  return useBackgroundTasksStore
    .getState()
    .tasks.find(
      (task) => task.sessionId === sessionId && task.toolCallId === toolCallId,
    );
}

type TerminalStatus = Exclude<BackgroundTaskStatus, "running">;

function terminalStatus(state?: string | null): TerminalStatus | undefined {
  if (state === "interrupted" || state === "cancelled") return "cancelled";
  if (state === "error" || state === "failed") return "error";
  if (state === "success" || state === "completed" || state === "done")
    return "done";
}

function markUnconfirmed(sessionId: string, toolCallId: string) {
  const task = findTask(sessionId, toolCallId);
  if (task?.status !== "running" || task.statusUnconfirmed) return;
  useBackgroundTasksStore
    .getState()
    .updateTaskForSession(sessionId, toolCallId, {
      statusUnconfirmed: true,
    });
}

async function finalizeFromOutput(
  sessionId: string,
  toolCallId: string,
  confirmed?: TerminalStatus,
): Promise<void> {
  if (isFinalized(sessionId, toolCallId)) return;
  // The SSE sentinel can arrive before the coordinator assigns final_state.
  // Keep observing during the read, including when the last request was a stop.
  let result = "";
  let status = confirmed;
  try {
    const output = await toolCallsApi.getOutput(sessionId, toolCallId);
    if (output.is_closed === false) return;
    const finalStatus = terminalStatus(output.final_state);
    if (!status || finalStatus === "cancelled" || finalStatus === "error") {
      status = finalStatus;
    }
    result = extractOutputText(output);
  } catch (error) {
    const notFound =
      (error as { status?: number })?.status === 404 ||
      (error instanceof Error && /\b404\b/.test(error.message));
    // A collected result may still have a known status from the poll.
    if (!notFound) status = undefined;
  }

  const task = findTask(sessionId, toolCallId);
  if (task?.status !== "running" || isFinalized(sessionId, toolCallId)) return;
  if (!status) {
    markUnconfirmed(sessionId, toolCallId);
    return;
  }

  markFinalized(sessionId, toolCallId);
  stopBackgroundTaskWatcher(toolCallId, sessionId);
  useBackgroundTasksStore
    .getState()
    .updateTaskForSession(sessionId, toolCallId, {
      status,
      stopState: undefined,
      stopError: undefined,
      statusUnconfirmed: false,
      streamError: undefined,
      outputIncomplete: !result && task.outputIncomplete,
      outputTruncated: result
        ? result.length > LIVE_OUTPUT_MAX
        : task.outputTruncated,
      result: result.slice(-LIVE_OUTPUT_MAX) || task.liveOutput || null,
    });

  const toolName = task.toolName || toolCallId;
  if (status === "cancelled") {
    message.info(
      i18n.t("tool.control.toast.bgCancelled", {
        tool: toolName,
        defaultValue: `Background tool cancelled: ${toolName}`,
      }),
    );
  } else if (status === "error") {
    message.error(
      i18n.t("tool.control.toast.bgFailed", {
        tool: toolName,
        defaultValue: `Background tool failed: ${toolName}`,
      }),
    );
  } else {
    message.success(
      i18n.t("tool.control.toast.bgComplete", {
        tool: toolName,
        defaultValue: `Background tool complete: ${toolName}`,
      }),
    );
  }
}

function startPolling(sessionId: string, toolCallId: string): AbortFn {
  let stopped = false;
  let inFlight = false;
  let missingCount = 0;
  let confirmed: TerminalStatus | undefined;
  const timer = setInterval(async () => {
    if (stopped || inFlight) return;
    if (findTask(sessionId, toolCallId)?.status !== "running") {
      stopBackgroundTaskWatcher(toolCallId, sessionId);
      return;
    }
    inFlight = true;
    try {
      // The entry may be collected while a failed /output read is retried.
      if (confirmed) {
        await finalizeFromOutput(sessionId, toolCallId, confirmed);
        return;
      }
      const info = await toolCallsApi.getInfo(sessionId, toolCallId);
      if (stopped) return;
      if (!info) {
        missingCount += 1;
        if (missingCount >= 3) await finalizeFromOutput(sessionId, toolCallId);
        return;
      }
      missingCount = 0;
      if (info.status === "running" || info.status === "offloaded") {
        if (findTask(sessionId, toolCallId)?.statusUnconfirmed) {
          useBackgroundTasksStore
            .getState()
            .updateTaskForSession(sessionId, toolCallId, {
              statusUnconfirmed: false,
            });
        }
        return;
      }
      confirmed =
        terminalStatus(info.end_state) ??
        (info.force_cancelled ? "cancelled" : terminalStatus(info.status));
      await finalizeFromOutput(sessionId, toolCallId, confirmed);
    } catch {
      if (stopped) return;
      try {
        const { items } = await toolCallsApi.list(sessionId);
        if (
          !stopped &&
          !items.some((item) => item.tool_call_id === toolCallId)
        ) {
          await finalizeFromOutput(sessionId, toolCallId);
        }
      } catch {
        if (!stopped) markUnconfirmed(sessionId, toolCallId);
      }
    } finally {
      inFlight = false;
    }
  }, POLL_INTERVAL_MS);

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

/**
 * Register a task in the background queue and start status polling.
 * Idempotent: safe for both manual offload and system auto-offload.
 *
 * sessionId may be empty on the first turn before the local session resolves.
 * We still enqueue the task so the panel can display it.
 */
export function registerBackgroundTask(opts: {
  sessionId: string;
  toolCallId: string;
  toolName: string;
  startTime?: number;
  /** When true, read /output immediately and retain polling until it resolves. */
  alreadyCompleted?: boolean;
}): void {
  const {
    toolCallId,
    toolName,
    startTime = Date.now(),
    alreadyCompleted = false,
  } = opts;
  if (!toolCallId) return;

  const resolvedSessionId = resolveBackendSessionId(opts.sessionId);
  if (isFinalized(resolvedSessionId, toolCallId)) return;

  useBackgroundTasksStore.getState().addTask({
    toolCallId,
    toolName: toolName || toolCallId,
    sessionId: resolvedSessionId,
    startTime,
  });

  const backfillSessionId = (sid: string) => {
    useBackgroundTasksStore.setState((state) => ({
      tasks: state.tasks.map((t) =>
        t.toolCallId === toolCallId && !t.sessionId
          ? { ...t, sessionId: sid }
          : t,
      ),
    }));
  };

  if (alreadyCompleted) {
    const hydrate = (sid: string) => {
      if (!sid) return false;
      backfillSessionId(sid);
      startBackgroundTaskWatcher(sid, toolCallId);
      void finalizeFromOutput(sid, toolCallId);
      return true;
    };
    if (!hydrate(resolvedSessionId)) {
      let attempts = 0;
      const timer = setInterval(() => {
        attempts += 1;
        const sid = resolveBackendSessionId();
        if (hydrate(sid) || attempts >= 240) {
          clearInterval(timer);
        }
      }, 250);
    }
    return;
  }

  // Watcher needs a session id for API paths; retry briefly if still empty.
  const startWatcher = (sid: string) => {
    if (!sid) return false;
    startBackgroundTaskWatcher(sid, toolCallId);
    // Back-fill sessionId on the task if it was empty at enqueue time.
    backfillSessionId(sid);
    return true;
  };

  if (!startWatcher(resolvedSessionId)) {
    let attempts = 0;
    const timer = setInterval(() => {
      attempts += 1;
      const sid = resolveBackendSessionId();
      if (startWatcher(sid) || attempts >= 240) {
        clearInterval(timer);
      }
    }, 250);
  }
}

/**
 * Start polling an offloaded tool call status. Idempotent per toolCallId.
 */
export function startBackgroundTaskWatcher(
  sessionId: string,
  toolCallId: string,
): void {
  if (
    activeStatusWatchers.has(watcherKey(sessionId, toolCallId)) ||
    isFinalized(sessionId, toolCallId)
  ) {
    return;
  }
  activeStatusWatchers.set(
    watcherKey(sessionId, toolCallId),
    startPolling(sessionId, toolCallId),
  );
}

/** Open live output for a visible task. Idempotent per toolCallId. */
export function startBackgroundTaskStream(
  sessionId: string,
  toolCallId: string,
): void {
  if (
    activeOutputStreams.has(watcherKey(sessionId, toolCallId)) ||
    isFinalized(sessionId, toolCallId)
  ) {
    return;
  }

  let active = true;
  let transportAbort: AbortFn = () => {};
  const stop = () => {
    active = false;
    transportAbort();
  };

  if (findTask(sessionId, toolCallId)?.streamError) {
    useBackgroundTasksStore
      .getState()
      .updateTaskForSession(sessionId, toolCallId, {
        streamError: undefined,
      });
  }
  transportAbort = subscribeToolCallStream(sessionId, toolCallId, {
    onChunk: (payload) => {
      if (!active) return;
      const text = chunkToText(payload);
      if (text) {
        useBackgroundTasksStore
          .getState()
          .appendLiveOutputForSession(sessionId, toolCallId, text);
      }
    },
    onDone: () => {
      if (!active) return;
      active = false;
      activeOutputStreams.delete(watcherKey(sessionId, toolCallId));
      void finalizeFromOutput(sessionId, toolCallId);
    },
    onError: (error) => {
      if (!active) return;
      active = false;
      activeOutputStreams.delete(watcherKey(sessionId, toolCallId));
      useBackgroundTasksStore
        .getState()
        .updateTaskForSession(sessionId, toolCallId, {
          streamError:
            error instanceof Error
              ? error.message
              : i18n.t(
                  "tool.control.bgQueue.streamLost",
                  "Live output disconnected",
                ),
          outputIncomplete: true,
        });
    },
  });
  activeOutputStreams.set(watcherKey(sessionId, toolCallId), stop);
}

/** Stop live output without changing the task or its status polling. */
export function stopBackgroundTaskStream(
  toolCallId: string,
  sessionId?: string,
): void {
  for (const [key, abort] of activeOutputStreams) {
    if (
      sessionId !== undefined
        ? key === watcherKey(sessionId, toolCallId)
        : key.endsWith(`\u0000${toolCallId}`)
    ) {
      activeOutputStreams.delete(key);
      abort();
    }
  }
}

/** Stop tracking a task, optionally limited to its session. */
export function stopBackgroundTaskWatcher(
  toolCallId: string,
  sessionId?: string,
): void {
  for (const [key, abort] of activeStatusWatchers) {
    if (
      sessionId !== undefined
        ? key === watcherKey(sessionId, toolCallId)
        : key.endsWith(`\u0000${toolCallId}`)
    ) {
      activeStatusWatchers.delete(key);
      abort();
    }
  }
  stopBackgroundTaskStream(toolCallId, sessionId);
}

function stopFailureReason(error: unknown): string {
  const status = (error as { status?: number })?.status;
  if (status === 404)
    return i18n.t("tool.control.toast.notFound", "Tool call not found.");
  if (status === 409)
    return i18n.t("tool.control.toast.conflict", "The tool state changed.");
  // request.ts appends the raw HTTP body after the parsed message.
  const detail = error instanceof Error ? error.message.split(" - ")[0] : "";
  return (
    detail.slice(0, 240) ||
    i18n.t("tool.control.toast.cancelFailed", "Failed to cancel tool")
  );
}

/** The cancel endpoint only acknowledges a request. Polling and SSE own the outcome. */
export async function cancelBackgroundTask(
  sessionId: string,
  toolCallId: string,
): Promise<void> {
  const sid = (sessionId || "").trim();
  if (!sid) {
    message.error(
      i18n.t("tool.control.toast.cancelFailed", "Failed to cancel tool"),
    );
    throw new Error("Missing backend session id for cancel");
  }
  const task = findTask(sid, toolCallId);
  if (task?.status !== "running" || task.stopState) return;
  const update = useBackgroundTasksStore.getState().updateTaskForSession;
  update(sid, toolCallId, { stopState: "requesting", stopError: undefined });
  startBackgroundTaskWatcher(sid, toolCallId);
  try {
    await toolCallsApi.cancel(sid, toolCallId);
  } catch (error) {
    if (findTask(sid, toolCallId)?.stopState === "requesting") {
      update(sid, toolCallId, {
        stopState: undefined,
        stopError: stopFailureReason(error),
      });
    }
    throw error;
  }
  if (findTask(sid, toolCallId)?.stopState === "requesting") {
    update(sid, toolCallId, { stopState: "stopping" });
  }
}

/**
 * Stop watchers and drop store rows that do not belong to the given session.
 * Call before hydrating a newly selected session to avoid leaking SSE/poll.
 * Pass an empty session id to tear down every tracked task (e.g. blank "new" chat).
 * Orphan rows with empty sessionId are always treated as stale on switch.
 */
export function stopBackgroundWatchersNotInSession(
  backendSessionId: string,
): void {
  const store = useBackgroundTasksStore.getState();
  const staleTasks = store.tasks.filter(
    (task) =>
      !backendSessionId ||
      !task.sessionId ||
      task.sessionId !== backendSessionId,
  );
  for (const task of staleTasks) {
    stopBackgroundTaskWatcher(task.toolCallId, task.sessionId);
  }
  store.removeTasksForSession(staleTasks);
}

/**
 * Rehydrate the background task panel from the backend list of still-offloaded
 * tool calls. Idempotent with live registerBackgroundTask paths.
 */
export async function hydrateBackgroundTasksForSession(
  backendSessionId: string,
): Promise<void> {
  if (!backendSessionId) return;
  try {
    const { items } = await toolCallsApi.list(backendSessionId);
    for (const item of items) {
      if (item.status !== "offloaded") continue;
      const elapsedMs = Math.max(0, Math.round((item.elapsed || 0) * 1000));
      registerBackgroundTask({
        sessionId: item.session_id || backendSessionId,
        toolCallId: item.tool_call_id,
        toolName: item.tool_name || item.tool_call_id,
        startTime: Date.now() - elapsedMs,
      });
    }
  } catch (err) {
    console.error(
      "[hydrateBackgroundTasksForSession] list failed:",
      backendSessionId,
      err,
    );
  }
}
