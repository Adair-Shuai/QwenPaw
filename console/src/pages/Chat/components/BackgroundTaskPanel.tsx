import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronUp } from "lucide-react";
import {
  selectTasksForSession,
  useBackgroundTasksStore,
  type BackgroundTask,
  type BackgroundTaskKind,
} from "../../../stores/backgroundTasksStore";
import {
  cancelBackgroundTask,
  startBackgroundTaskStream,
  stopBackgroundTaskStream,
} from "../../../hooks/useBackgroundTaskWatcher";
import { message } from "antd";
import {
  hasToolCall,
  useBackgroundTaskActions,
} from "./useBackgroundTaskActions";

/** ~3 collapsed rows (bordered ~36px + 6px gaps) so 1–3 items do not overflow. */
const LIST_MAX_HEIGHT_PX = 120;
const SCROLL_EDGE_PX = 1;
// Chat and the workbench can show the same output at the same time.
const outputViewers = new Map<string, number>();

function measureListOverflow(el: HTMLElement): {
  canScrollUp: boolean;
  canScrollDown: boolean;
} {
  const { scrollTop, clientHeight, scrollHeight } = el;
  return {
    canScrollUp: scrollTop > SCROLL_EDGE_PX,
    canScrollDown: scrollTop + clientHeight < scrollHeight - SCROLL_EDGE_PX,
  };
}

interface BackgroundTaskPanelProps {
  sessionId: string;
  /** When true, omit outer chrome/title (used inside ChatSenderTabsPanel). */
  embedded?: boolean;
  /** When set (embedded), parent owns the finished-task filter. */
  showFinished?: boolean;
  /** Initial collapsed state for hosts that dedicate a full-height panel. */
  defaultCollapsed?: boolean;
  /** Override the task list max height; use `none` for a full-height host. */
  listMaxHeight?: number | "none";
  /** Custom empty state rendered when this session has no background tasks. */
  emptyState?: ReactNode;
  /** Host-specific title for the task timeline. */
  title?: ReactNode;
  /** Limit the panel to ordinary tools or inter-agent processes. */
  kindFilter?: BackgroundTaskKind;
  /** Shared selection callback used by the Agent collaboration views. */
  onTaskSelect?: (task: BackgroundTask) => void;
  /** Task selected by a sibling view (flow/timeline/logs). */
  selectedTaskId?: string | null;
}

function formatDuration(startTime: number, endTime: number | null): string {
  const end = endTime ?? Date.now();
  const secs = Math.max(0, Math.floor((end - startTime) / 1000));
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}m ${s}s`;
}

export default function BackgroundTaskPanel({
  sessionId,
  embedded = false,
  showFinished: showFinishedProp,
  defaultCollapsed = true,
  listMaxHeight = LIST_MAX_HEIGHT_PX,
  emptyState,
  title,
  kindFilter,
  onTaskSelect,
  selectedTaskId,
}: BackgroundTaskPanelProps) {
  const { t } = useTranslation();
  const tasks = useBackgroundTasksStore((s) => s.tasks);
  const sessionTasks = useMemo(
    () =>
      selectTasksForSession(tasks, sessionId).filter(
        (task) => !kindFilter || task.kind === kindFilter,
      ),
    [tasks, sessionId, kindFilter],
  );

  const [collapsed, setCollapsed] = useState(defaultCollapsed);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [localShowFinished, setLocalShowFinished] = useState(false);
  const [listOverflow, setListOverflow] = useState({
    canScrollUp: false,
    canScrollDown: false,
  });
  const listRef = useRef<HTMLDivElement>(null);
  const [, setTick] = useState(0);
  const showBody = embedded || !collapsed;
  const showFinished = showFinishedProp ?? localShowFinished;

  const syncListOverflow = useCallback(() => {
    const el = listRef.current;
    if (!el) {
      setListOverflow({
        canScrollUp: false,
        canScrollDown: false,
      });
      return;
    }
    setListOverflow(measureListOverflow(el));
  }, []);

  useEffect(() => {
    if (!sessionTasks.some((t) => t.status === "running")) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [sessionTasks]);

  const {
    runningTasks,
    finishedTasks,
    batchBusy,
    cancelDisabled,
    failedCount,
    handleCancelAll,
    handleClearFinished,
    removeFinished,
  } = useBackgroundTaskActions(sessionTasks);
  const visibleTasks = showFinished ? sessionTasks : runningTasks;
  const expandedTask = visibleTasks.find(
    (task) => task.toolCallId === expandedId,
  );

  useEffect(() => {
    if (expandedId && !expandedTask) setExpandedId(null);
  }, [expandedId, expandedTask]);

  const expandedToolCallId =
    expandedTask && hasToolCall(expandedTask)
      ? expandedTask.toolCallId
      : undefined;
  const expandedSessionId = expandedTask?.sessionId;
  const expandedStatus = expandedTask?.status;

  useEffect(() => {
    if (
      !showBody ||
      !expandedToolCallId ||
      !expandedSessionId ||
      expandedStatus !== "running"
    ) {
      return;
    }
    const key = JSON.stringify([expandedSessionId, expandedToolCallId]);
    const viewers = outputViewers.get(key) ?? 0;
    outputViewers.set(key, viewers + 1);
    if (!viewers)
      startBackgroundTaskStream(expandedSessionId, expandedToolCallId);
    return () => {
      const remaining = (outputViewers.get(key) ?? 1) - 1;
      if (remaining) outputViewers.set(key, remaining);
      else {
        outputViewers.delete(key);
        stopBackgroundTaskStream(expandedToolCallId, expandedSessionId);
      }
    };
  }, [showBody, expandedToolCallId, expandedSessionId, expandedStatus]);

  useLayoutEffect(() => {
    if (!showBody) return;
    syncListOverflow();
    const el = listRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => syncListOverflow());
    observer.observe(el);
    for (const child of Array.from(el.children)) {
      observer.observe(child);
    }
    return () => observer.disconnect();
  }, [showBody, visibleTasks, showFinished, syncListOverflow]);

  const handleClose = async (task: BackgroundTask) => {
    if (task.status !== "running") {
      removeFinished([task]);
      return;
    }
    try {
      await cancelBackgroundTask(task.sessionId, task.toolCallId);
    } catch {
      // The row retains the backend reason and its own retry action.
      message.error(
        t("tool.control.toast.cancelFailed", "Failed to cancel tool"),
      );
    }
  };

  if (sessionTasks.length === 0) return emptyState ?? null;

  const hasRunning = runningTasks.length > 0;
  const borderColor = "var(--app-border-subtle)";
  const badgeBg = hasRunning
    ? "var(--app-warning-bg)"
    : "var(--app-accent-soft)";
  const badgeColor = hasRunning
    ? "var(--app-warning-text)"
    : "var(--app-accent-text)";
  const badgeCount = hasRunning
    ? runningTasks.length
    : showFinished
    ? finishedTasks.length
    : 0;
  // Mask colors contribute alpha only; they are not rendered theme colors.
  const listMask =
    listOverflow.canScrollUp && listOverflow.canScrollDown
      ? "linear-gradient(to bottom, transparent, black 20px, black calc(100% - 28px), transparent)"
      : listOverflow.canScrollDown
      ? "linear-gradient(to bottom, black 0, black calc(100% - 28px), transparent)"
      : listOverflow.canScrollUp
      ? "linear-gradient(to bottom, transparent, black 20px, black 100%)"
      : undefined;
  const actionBtnStyle: CSSProperties = {
    border: `1px solid ${borderColor}`,
    background: "var(--app-fill-faint)",
    cursor: batchBusy ? "not-allowed" : "pointer",
    color: "var(--app-text-secondary)",
    fontSize: 11,
    padding: "2px 8px",
    borderRadius: 4,
    lineHeight: 1.4,
    opacity: batchBusy ? 0.5 : 1,
  };

  const showFinishedToggle = (
    <label
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        fontSize: 11,
        color: "var(--app-text-secondary)",
        cursor: "pointer",
        userSelect: "none",
        whiteSpace: "nowrap",
      }}
    >
      <input
        type="checkbox"
        checked={showFinished}
        onChange={(e) => setLocalShowFinished(e.target.checked)}
        onClick={(e) => e.stopPropagation()}
      />
      {t("tool.control.bgQueue.showFinished", "Show completed")}
    </label>
  );

  const batchActions = (
    <div
      style={{ display: "flex", gap: 6, flexShrink: 0, alignItems: "center" }}
    >
      {showFinishedProp === undefined && showFinishedToggle}
      <button
        type="button"
        disabled={cancelDisabled}
        onClick={(e) => {
          e.stopPropagation();
          void handleCancelAll();
        }}
        style={{
          ...actionBtnStyle,
          opacity: cancelDisabled ? 0.4 : 1,
          cursor: cancelDisabled ? "not-allowed" : "pointer",
        }}
      >
        {t("tool.control.bgQueue.cancelAll", "Cancel all")}
      </button>
      <button
        type="button"
        disabled={batchBusy || finishedTasks.length === 0}
        onClick={(e) => {
          e.stopPropagation();
          handleClearFinished();
        }}
        style={{
          ...actionBtnStyle,
          opacity: batchBusy || finishedTasks.length === 0 ? 0.4 : 1,
          cursor:
            batchBusy || finishedTasks.length === 0 ? "not-allowed" : "pointer",
        }}
      >
        {t("tool.control.bgQueue.clearAll", "Clear completed")}
      </button>
    </div>
  );

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 6,
        padding: embedded ? 0 : "8px 12px",
        marginBottom: embedded ? 0 : 4,
        borderRadius: embedded ? 0 : 8,
        background: embedded ? "transparent" : "var(--app-fill-faint)",
        border: embedded ? "none" : `1px solid ${borderColor}`,
      }}
    >
      {!embedded && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              border: "none",
              background: "transparent",
              cursor: "pointer",
              padding: 0,
              color: "var(--app-text-secondary)",
              fontSize: 12,
              fontWeight: 500,
              flex: 1,
              minWidth: 0,
            }}
          >
            <span>
              {title ?? t("tool.control.bgQueue.title", "Background tasks")}
            </span>
            {badgeCount > 0 && (
              <span
                style={{
                  fontSize: 11,
                  padding: "0 6px",
                  borderRadius: 10,
                  background: badgeBg,
                  color: badgeColor,
                }}
              >
                {badgeCount}
              </span>
            )}
            <span
              style={{
                marginLeft: "auto",
                opacity: 0.6,
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              {collapsed ? (
                <ChevronDown size={14} aria-hidden />
              ) : (
                <ChevronUp size={14} aria-hidden />
              )}
            </span>
          </button>
          {showBody && batchActions}
        </div>
      )}

      {showBody && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {failedCount > 0 && (
            <div
              role="status"
              style={{ fontSize: 12, color: "var(--app-error-text)" }}
            >
              {t("tool.control.bgQueue.stopFailed", {
                count: failedCount,
                defaultValue: "{{count}} stop requests failed",
              })}{" "}
              <button
                type="button"
                disabled={batchBusy}
                onClick={() => void handleCancelAll(true)}
                style={actionBtnStyle}
              >
                {t("tool.control.bgQueue.retryFailed", "Retry failed stops")}
              </button>
            </div>
          )}
          <div style={{ position: "relative" }}>
            <div
              ref={listRef}
              onScroll={syncListOverflow}
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 6,
                maxHeight: listMaxHeight === "none" ? undefined : listMaxHeight,
                overflowY: "auto",
                WebkitMaskImage: listMask,
                maskImage: listMask,
              }}
            >
              {visibleTasks.length === 0 && (
                <div
                  style={{
                    fontSize: 12,
                    color: "var(--app-text-tertiary)",
                    padding: "6px 8px",
                  }}
                >
                  {!showFinished && finishedTasks.length > 0
                    ? t("tool.control.bgQueue.emptyHiddenFinished", {
                        count: finishedTasks.length,
                        defaultValue: "{{count}} completed (hidden)",
                      })
                    : t(
                        "tool.control.bgQueue.emptyRunning",
                        "No running tasks",
                      )}
                </div>
              )}
              {visibleTasks.map((task) => {
                const isExpanded = expandedId === task.toolCallId;
                const isSelected = selectedTaskId === task.toolCallId;
                const isRunning = task.status === "running";
                const duration = formatDuration(task.startTime, task.endTime);
                const stopping = isRunning && !!task.stopState;
                const showAction = !isRunning || hasToolCall(task);
                const activeLabel =
                  task.stopState === "requesting"
                    ? t("tool.control.bgQueue.requesting", "Requesting stop")
                    : stopping
                    ? t("tool.control.bgQueue.stopping", "Stopping")
                    : t("tool.control.bgQueue.running", "Running");
                const statusText = isRunning
                  ? `${activeLabel} ${duration}`
                  : task.status === "cancelled"
                  ? `${t("tool.control.bgQueue.cancelled", "Cancelled")} · ${t(
                      "tool.control.bgQueue.totalDuration",
                      "Total",
                    )} ${duration}`
                  : task.status === "error"
                  ? `${t("tool.control.bgQueue.failed", "Failed")} · ${t(
                      "tool.control.bgQueue.totalDuration",
                      "Total",
                    )} ${duration}`
                  : `${t(
                      "tool.control.bgQueue.doneLabel",
                      "Task completed",
                    )} · ${t(
                      "tool.control.bgQueue.totalDuration",
                      "Total",
                    )} ${duration}`;
                return (
                  <div
                    key={task.toolCallId}
                    role="button"
                    tabIndex={0}
                    onClick={() =>
                      (() => {
                        onTaskSelect?.(task);
                        setExpandedId((id) =>
                          id === task.toolCallId ? null : task.toolCallId,
                        );
                      })()
                    }
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) return;
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setExpandedId((id) =>
                          id === task.toolCallId ? null : task.toolCallId,
                        );
                        onTaskSelect?.(task);
                      }
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 8px",
                      borderRadius: 6,
                      border: `2px solid ${
                        isSelected || isExpanded
                          ? "var(--app-accent-border)"
                          : "transparent"
                      }`,
                      background:
                        isSelected || isExpanded
                          ? "var(--app-accent-soft)"
                          : "var(--app-fill-faint)",
                      cursor: "pointer",
                      fontSize: 12,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: isRunning
                          ? "var(--app-accent)"
                          : task.status === "cancelled"
                          ? "var(--app-status-idle)"
                          : task.status === "error"
                          ? "var(--app-error)"
                          : "var(--app-success)",
                        flexShrink: 0,
                      }}
                    />
                    <span
                      style={{
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                        color: "var(--app-text)",
                      }}
                      title={task.toolName}
                    >
                      {task.toolName}
                      {isRunning && task.stopError && (
                        <span
                          role="alert"
                          style={{
                            display: "block",
                            whiteSpace: "normal",
                            overflowWrap: "anywhere",
                            color: "var(--app-error-text)",
                          }}
                        >
                          {task.stopError}
                        </span>
                      )}
                      {isRunning && task.statusUnconfirmed && (
                        <span
                          role="status"
                          style={{
                            display: "block",
                            whiteSpace: "normal",
                            color: "var(--app-warning-text)",
                          }}
                        >
                          {t(
                            "tool.control.bgQueue.statusUnconfirmed",
                            "Checking task status again…",
                          )}
                        </span>
                      )}
                    </span>
                    <span
                      style={{
                        color: "var(--app-text-tertiary)",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {statusText}
                    </span>
                    {showAction && (
                      <button
                        type="button"
                        disabled={stopping}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleClose(task);
                        }}
                        style={{
                          border: `1px solid ${
                            isRunning ? "var(--app-error-border)" : borderColor
                          }`,
                          background: "transparent",
                          cursor: stopping ? "not-allowed" : "pointer",
                          opacity: stopping ? 0.5 : 1,
                          color: isRunning
                            ? "var(--app-error-text)"
                            : "var(--app-text-secondary)",
                          fontSize: 11,
                          padding: "1px 8px",
                          borderRadius: 4,
                          flexShrink: 0,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {isRunning
                          ? task.stopError
                            ? t("tool.control.bgQueue.retryStop", "Retry stop")
                            : t("tool.control.bgQueue.cancel", "Cancel")
                          : t("tool.control.bgQueue.remove", "Remove")}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {listOverflow.canScrollDown && (
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  height: 28,
                  fontSize: 11,
                  color: "var(--app-text-secondary)",
                  pointerEvents: "none",
                  background:
                    "linear-gradient(to top, var(--app-surface), transparent)",
                }}
              >
                <ChevronDown size={12} aria-hidden />
                {t("tool.control.bgQueue.scrollMore", "Scroll to view more")}
              </div>
            )}
          </div>
          {expandedTask?.streamError && expandedStatus === "running" && (
            <div
              role="alert"
              style={{
                fontSize: 12,
                color: "var(--app-warning-text)",
                overflowWrap: "anywhere",
              }}
            >
              {t("tool.control.bgQueue.streamLost", "Live output disconnected")}{" "}
              · {expandedTask.streamError}{" "}
              <button
                type="button"
                style={{ ...actionBtnStyle, cursor: "pointer", opacity: 1 }}
                onClick={() =>
                  startBackgroundTaskStream(
                    expandedTask.sessionId,
                    expandedTask.toolCallId,
                  )
                }
              >
                {t("tool.control.bgQueue.reconnect", "Reconnect output")}
              </button>
            </div>
          )}
          {expandedTask?.outputIncomplete && (
            <span
              role="status"
              style={{ fontSize: 11, color: "var(--app-warning-text)" }}
            >
              {t(
                "tool.control.bgQueue.outputIncomplete",
                "Output during the disconnection may be missing.",
              )}
            </span>
          )}
          {expandedTask?.outputTruncated && (
            <span
              role="status"
              style={{ fontSize: 11, color: "var(--app-warning-text)" }}
            >
              {t(
                "tool.control.bgQueue.outputTruncated",
                "Only the last 80,000 characters are shown.",
              )}
            </span>
          )}
          {expandedTask && (
            <pre
              style={{
                margin: 0,
                padding: 8,
                maxHeight: 160,
                overflow: "auto",
                fontSize: 11,
                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                background: "var(--app-surface-sunken)",
                border: `1px solid ${borderColor}`,
                borderRadius: 6,
                color: "var(--app-text)",
              }}
            >
              {(expandedTask.status === "running"
                ? expandedTask.liveOutput
                : expandedTask.result || expandedTask.liveOutput) ||
                t("tool.control.bgQueue.noOutput", "No output yet")}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
