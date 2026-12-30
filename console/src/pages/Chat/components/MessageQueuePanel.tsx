import { useState, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Input, Tooltip } from "antd";
import { IconButton } from "@agentscope-ai/design";
import {
  GripVertical as SparkDragDotLine,
  Pencil as SparkEditLine,
  Send as SparkSendLine,
  Trash2 as SparkDeleteLine,
  RefreshCw as SparkRefreshLine,
  SkipForward as SparkNextSentenceLine,
  Pause as SparkPauseLine,
  Play as SparkPlayFill,
  Bell as SparkAlertLine,
  CircleAlert as SparkErrorCircleLine,
  Eraser as SparkClearLine,
  ArrowUp,
  Quote,
  PanelRightOpen,
} from "lucide-react";
import { isHistoryReplacement, queueSteeringBlockReason } from "../queueSteering";
import {
  type QueueItem,
  type QueueRunState,
} from "../../../stores/messageQueueStore";

export type { QueueItem };

interface MessageQueuePanelProps {
  items: QueueItem[];
  runState: QueueRunState;
  onRemove: (id: string) => void;
  onEdit: (id: string, text: string) => void;
  onReorder: (items: QueueItem[]) => void;
  onInterruptAndSend: (item: QueueItem) => void;
  onQuote?: (item: QueueItem) => void;
  onSideSend?: (item: QueueItem) => void;
  onSteer?: (item: QueueItem) => void;
  steeringRunId?: string | null;
  steeringAgentId?: string;
  onClear: () => void;
  onPauseResume: () => void;
  onRetry: (id: string) => void;
  onSkip: (id: string) => void;
  /** When true, omit outer chrome/title (used inside ChatSenderTabsPanel). */
  embedded?: boolean;
}

export default function MessageQueuePanel({
  items,
  runState,
  onRemove,
  onEdit,
  onReorder,
  onInterruptAndSend,
  onQuote,
  onSideSend,
  onSteer,
  steeringRunId,
  steeringAgentId = "default",
  onClear,
  onPauseResume,
  onRetry,
  onSkip,
  embedded = false,
}: MessageQueuePanelProps) {
  const { t } = useTranslation();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const dragItemRef = useRef<string | null>(null);
  const editComposingRef = useRef(false);

  const startEdit = useCallback((item: QueueItem) => {
    editComposingRef.current = false;
    setEditingId(item.id);
    setEditText(item.text);
  }, []);

  const confirmEdit = useCallback(() => {
    if (editingId && editText.trim()) {
      onEdit(editingId, editText.trim());
    }
    editComposingRef.current = false;
    setEditingId(null);
    setEditText("");
  }, [editingId, editText, onEdit]);

  const cancelEdit = useCallback(() => {
    editComposingRef.current = false;
    setEditingId(null);
    setEditText("");
  }, []);

  const handleDragStart = useCallback((id: string) => {
    dragItemRef.current = id;
  }, []);

  const dragOverIdRef = useRef<string | null>(null);
  const handleDragOver = useCallback((e: React.DragEvent, id: string) => {
    e.preventDefault();
    if (
      dragItemRef.current &&
      dragItemRef.current !== id &&
      dragOverIdRef.current !== id
    ) {
      dragOverIdRef.current = id;
      setDragOverId(id);
    }
  }, []);

  const handleDrop = useCallback(
    (targetId: string) => {
      const fromId = dragItemRef.current;
      if (!fromId || fromId === targetId) {
        setDragOverId(null);
        return;
      }
      const fromIdx = items.findIndex((it) => it.id === fromId);
      const toIdx = items.findIndex((it) => it.id === targetId);
      if (fromIdx === -1 || toIdx === -1) {
        setDragOverId(null);
        return;
      }
      const next = [...items];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      onReorder(next);
      setDragOverId(null);
      dragItemRef.current = null;
      dragOverIdRef.current = null;
    },
    [items, onReorder],
  );

  const handleDragEnd = useCallback(() => {
    setDragOverId(null);
    dragItemRef.current = null;
    dragOverIdRef.current = null;
  }, []);

  if (items.length === 0) return null;

  const hasSteering = items.some((item) => item.status === "steering");
  const isPausedOrError = runState === "paused" || runState === "error";
  const borderColor = "var(--app-border-subtle)";
  const rowBg = "var(--app-fill-faint)";
  const hoverBg = "var(--app-fill-subtle)";
  const dragOverBg = "var(--app-fill)";
  const mutedColor = "var(--app-text-tertiary)";

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 3,
        padding: embedded ? 0 : "8px 12px",
        maxHeight: 220,
        overflowY: "auto",
        borderRadius: embedded ? 0 : 8,
        background: embedded ? "transparent" : "var(--app-fill-faint)",
        border: embedded ? "none" : `1px solid ${borderColor}`,
      }}
    >
      {!embedded && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 4,
            position: "sticky",
            top: 0,
            zIndex: 1,
            background: "var(--app-surface)",
            paddingTop: 4,
            paddingBottom: 6,
            borderBottom: `1px solid ${borderColor}`,
          }}
        >
          <span
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              fontWeight: 500,
              color: "var(--app-text-secondary)",
              userSelect: "none",
            }}
          >
            {t("chat.queue.title")} ({items.length})
            {runState === "paused" && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  fontSize: 11,
                  color: "var(--app-warning-text)",
                  fontWeight: 400,
                }}
              >
                {t("chat.queue.paused")}
              </span>
            )}
            {runState === "error" && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 3,
                  fontSize: 11,
                  color: "var(--app-error-text)",
                  fontWeight: 400,
                }}
              >
                <SparkErrorCircleLine size="1em" style={{ fontSize: 11 }} />
                {t("chat.queue.sendFailed")}
              </span>
            )}
          </span>
          <span
            style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
          >
            <Tooltip
              title={
                isPausedOrError ? t("chat.queue.resume") : t("chat.queue.pause")
              }
              mouseEnterDelay={0.5}
            >
              <IconButton
                bordered={false}
                size="small"
                iconSize={14}
                icon={
                  isPausedOrError ? (
                    <SparkPlayFill
                      size="1em"
                      style={{ fontSize: 14, color: "var(--app-success-text)" }}
                    />
                  ) : (
                    <SparkPauseLine
                      size="1em"
                      style={{ fontSize: 14, color: "var(--app-warning-text)" }}
                    />
                  )
                }
                aria-label={t(
                  isPausedOrError ? "chat.queue.resume" : "chat.queue.pause",
                )}
                onClick={onPauseResume}
              />
            </Tooltip>
            {items.length > 1 && (
              <Tooltip title={t("chat.queue.clear")} mouseEnterDelay={0.5}>
                <IconButton
                  bordered={false}
                  size="small"
                  iconSize={14}
                  icon={
                    <SparkClearLine
                      size="1em"
                      style={{ fontSize: 14, color: mutedColor }}
                    />
                  }
                  aria-label={t("chat.queue.clear")}
                  onClick={onClear}
                />
              </Tooltip>
            )}
          </span>
        </div>
      )}

      {/* Queue rows */}
      {items.map((item) => {
        const isSteering = item.status === "steering";
        const replacesHistory = isHistoryReplacement(item);
        const locked = isSteering || item.status === "sending";
        const steerBlocked =
          queueSteeringBlockReason(item, steeringAgentId) ||
          (!steeringRunId ? "chat.queue.steerUnavailable" : undefined);
        const statusColor =
          item.status === "failed"
            ? "var(--app-error-text)"
            : locked
            ? "var(--app-accent-text)"
            : "var(--app-success-text)";
        const isHovered = hoveredId === item.id;
        const isEditing = editingId === item.id;
        const quoteButton = onQuote && (
          <IconButton
            bordered={false}
            size="small"
            title={t("chat.queue.quoteDraft")}
            aria-label={t("chat.queue.quoteDraft")}
            icon={<Quote size={14} />}
            onClick={() => onQuote(item)}
          />
        );

        return (
          <div
            key={item.id}
            draggable={!isEditing && !locked}
            onDragStart={() => handleDragStart(item.id)}
            onDragOver={(e) => handleDragOver(e, item.id)}
            onDrop={() => handleDrop(item.id)}
            onDragEnd={handleDragEnd}
            onMouseEnter={() => setHoveredId(item.id)}
            onMouseLeave={() =>
              setHoveredId((prev) => (prev === item.id ? null : prev))
            }
            onFocusCapture={() => setHoveredId(item.id)}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null))
                setHoveredId(null);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              padding: "4px 8px 4px 4px",
              borderRadius: 6,
              fontSize: 12,
              background:
                dragOverId === item.id
                  ? dragOverBg
                  : isHovered
                  ? hoverBg
                  : rowBg,
              cursor: isEditing ? "default" : "grab",
              transition: "background 0.15s ease",
              position: "relative",
              overflow: "hidden",
            }}
          >
            {/* Status bar */}
            <div
              style={{
                position: "absolute",
                left: 0,
                top: 6,
                bottom: 6,
                width: item.status === "pending" ? 0 : 2,
                borderRadius: 2,
                background: statusColor,
                opacity: 0.8,
              }}
            />

            {/* Drag handle */}
            <Tooltip title={t("chat.queue.dragSort")} mouseEnterDelay={0.8}>
              <span
                style={{
                  color: mutedColor,
                  cursor: "grab",
                  paddingLeft: 6,
                  display: "inline-flex",
                  alignItems: "center",
                  flexShrink: 0,
                }}
              >
                <SparkDragDotLine size="1em" style={{ fontSize: 13 }} />
              </span>
            </Tooltip>

            {replacesHistory && (
              <span
                title={t("chat.editResend.rewindDescription")}
                style={{ color: "var(--app-warning-text)", flexShrink: 0 }}
              >
                {t("chat.editResend.rewindSend")}
              </span>
            )}
            {/* Content: editing or display */}
            {isEditing ? (
              <Input.TextArea
                data-queue-editor
                title={t("workspaceFix.queueHint")}
                autoSize={{ minRows: 2, maxRows: 10 }}
                placeholder={t("workspaceFix.queueHint")}
                status={editText.trim() ? undefined : "error"}
                aria-invalid={!editText.trim()}
                size="small"
                autoFocus
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onCompositionStart={() => {
                  editComposingRef.current = true;
                }}
                onCompositionEnd={() => {
                  editComposingRef.current = false;
                }}
                onPressEnter={(e) => {
                  // rc-input invokes onPressEnter before onKeyDown, so this
                  // callback must independently protect candidate confirmation.
                  if (
                    editComposingRef.current ||
                    e.nativeEvent.isComposing ||
                    e.keyCode === 229
                  )
                    return;
                  if (!e.ctrlKey && !e.metaKey) return;
                  e.preventDefault();
                  if (editText.trim()) confirmEdit();
                }}
                onBlur={() => {
                  if (editText.trim()) confirmEdit();
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Escape" &&
                    !editComposingRef.current &&
                    !e.nativeEvent.isComposing &&
                    e.keyCode !== 229
                  )
                    cancelEdit();
                }}
                style={{ flex: 1, fontSize: 12 }}
              />
            ) : (
              <>
                {/* Text */}
                <button
                  type="button"
                  aria-expanded={expandedId === item.id}
                  onClick={() =>
                    setExpandedId((id) => (id === item.id ? null : item.id))
                  }
                  title={item.text}
                  style={{
                    flex: 1,
                    overflow: "hidden",
                    textOverflow: expandedId === item.id ? "clip" : "ellipsis",
                    whiteSpace: expandedId === item.id ? "pre-wrap" : "nowrap",
                    overflowWrap: "anywhere",
                    textAlign: "start",
                    border: 0,
                    background: "transparent",
                    padding: 0,
                    font: "inherit",
                    color:
                      item.status === "failed"
                        ? "var(--app-error-text)"
                        : locked
                        ? "var(--app-accent-text)"
                        : "var(--app-text)",
                    fontWeight: locked ? 500 : 400,
                  }}
                >
                  {item.text}
                  {item.errorMessage && !isSteering && (
                    <span
                      style={{
                        fontSize: 10,
                        color: "var(--app-error-text)",
                        marginLeft: 4,
                      }}
                    >
                      ({item.errorMessage})
                    </span>
                  )}
                </button>

                {/* Attachment previews */}
                {(item.attachments?.length || 0) > 0 && (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 4,
                      flexShrink: 0,
                    }}
                  >
                    {item.attachments!.map((att, ai) => {
                      const isImage = att.type?.startsWith("image/");
                      return (
                        <Tooltip
                          key={ai}
                          title={att.name || att.url}
                          mouseEnterDelay={0.5}
                        >
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 3,
                              padding: "2px 5px",
                              borderRadius: 4,
                              background: "var(--app-fill-subtle)",
                              fontSize: 10,
                              color: mutedColor,
                              maxWidth: 100,
                              overflow: "hidden",
                              whiteSpace: "nowrap" as const,
                            }}
                          >
                            {isImage ? (
                              <img
                                src={att.url}
                                alt={att.name || "image"}
                                style={{
                                  width: 18,
                                  height: 18,
                                  objectFit: "cover" as const,
                                  borderRadius: 3,
                                  flexShrink: 0,
                                }}
                              />
                            ) : (
                              <SparkAlertLine
                                size="1em"
                                style={{ fontSize: 12, flexShrink: 0 }}
                              />
                            )}
                            <span
                              style={{
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                              }}
                            >
                              {att.name || t("chat.queue.file")}
                            </span>
                          </span>
                        </Tooltip>
                      );
                    })}
                  </span>
                )}

                {isSteering ? (
                  <Tooltip
                    title={item.errorMessage || t("chat.queue.steerHint")}
                  >
                    <span
                      role="status"
                      style={{ color: "var(--app-accent-text)", flexShrink: 0 }}
                    >
                      {t(
                        item.errorMessage
                          ? "chat.queue.steerConfirming"
                          : "chat.queue.steerPending",
                      )}
                    </span>
                  </Tooltip>
                ) : onSteer && item.status === "pending" ? (
                  <Tooltip title={t(steerBlocked || "chat.queue.steerHint")}>
                    <span>
                      <button
                        type="button"
                        aria-label={t("chat.queue.steer")}
                        disabled={Boolean(steerBlocked)}
                        onClick={() => onSteer(item)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 3,
                          minHeight: 28,
                          padding: "2px 6px",
                          border: "1px solid var(--app-border-subtle)",
                          borderRadius: 6,
                          background: "var(--app-surface)",
                          fontSize: 12,
                          color: steerBlocked ? mutedColor : "var(--app-text)",
                          cursor: steerBlocked ? "not-allowed" : "pointer",
                        }}
                      >
                        <ArrowUp size={13} />
                        {t("chat.queue.steerShort")}
                      </button>
                    </span>
                  </Tooltip>
                ) : null}

                {/* Awaiting adoption still allows copying a quote into the draft. */}
                {isSteering ? (
                  quoteButton
                ) : (
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 2,
                      flexShrink: 0,
                      opacity: 1,
                      transition: "opacity 0.15s ease",
                    }}
                  >
                    <span
                      data-queue-secondary
                      style={{
                        display:
                          isHovered || item.status === "failed"
                            ? "inline-flex"
                            : undefined,
                      }}
                    >
                      <Tooltip
                        title={t("chat.queue.edit")}
                        mouseEnterDelay={0.5}
                      >
                        <IconButton
                          bordered={false}
                          size="small"
                          iconSize={13}
                          icon={
                            <SparkEditLine
                              size="1em"
                              style={{ fontSize: 13 }}
                            />
                          }
                          aria-label={t("chat.queue.edit")}
                          onClick={() => startEdit(item)}
                          disabled={locked}
                        />
                      </Tooltip>

                      {item.status === "failed" && (
                        <>
                          <Tooltip
                            title={t("chat.queue.retry")}
                            mouseEnterDelay={0.5}
                          >
                            <IconButton
                              bordered={false}
                              size="small"
                              iconSize={13}
                              icon={
                                <SparkRefreshLine
                                  size="1em"
                                  style={{
                                    fontSize: 13,
                                    color: "var(--app-accent-text)",
                                  }}
                                />
                              }
                              aria-label={t("chat.queue.retry")}
                              onClick={() => onRetry(item.id)}
                            />
                          </Tooltip>
                          <Tooltip
                            title={t("chat.queue.skip")}
                            mouseEnterDelay={0.5}
                          >
                            <IconButton
                              bordered={false}
                              size="small"
                              iconSize={13}
                              icon={
                                <SparkNextSentenceLine
                                  size="1em"
                                  style={{ fontSize: 13, color: mutedColor }}
                                />
                              }
                              aria-label={t("chat.queue.skip")}
                              onClick={() => onSkip(item.id)}
                            />
                          </Tooltip>
                        </>
                      )}

                      <Tooltip
                        title={t(
                          hasSteering
                            ? "chat.queue.steerPending"
                            : "chat.queue.interruptAndSend",
                        )}
                        mouseEnterDelay={0.5}
                      >
                        <IconButton
                          bordered={false}
                          size="small"
                          iconSize={13}
                          icon={
                            <SparkSendLine
                              size="1em"
                              style={{ fontSize: 13 }}
                            />
                          }
                          onClick={() => onInterruptAndSend(item)}
                          disabled={locked || hasSteering}
                          aria-label={t("chat.queue.interruptAndSend")}
                        />
                      </Tooltip>
                    </span>
                    {quoteButton}
                    {onSideSend && !replacesHistory && (
                      <IconButton
                        bordered={false}
                        size="small"
                        disabled={locked}
                        title={t("chat.queue.sidebarSend")}
                        aria-label={t("chat.queue.sidebarSend")}
                        icon={<PanelRightOpen size={14} />}
                        onClick={() => onSideSend(item)}
                      />
                    )}
                    <Tooltip
                      title={t("chat.queue.delete")}
                      mouseEnterDelay={0.5}
                    >
                      <IconButton
                        bordered={false}
                        size="small"
                        iconSize={13}
                        icon={
                          <SparkDeleteLine
                            size="1em"
                            style={{
                              fontSize: 13,
                              color: "var(--app-error-text)",
                            }}
                          />
                        }
                        aria-label={t("chat.queue.delete")}
                        onClick={() => onRemove(item.id)}
                        disabled={locked}
                      />
                    </Tooltip>
                  </span>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
