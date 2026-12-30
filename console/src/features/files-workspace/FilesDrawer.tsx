import { PanelRight, MessageSquarePlus } from "lucide-react";
import { Tooltip } from "antd";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
  type ForwardedRef,
} from "react";
import { useTranslation } from "react-i18next";
import { useAppMessage } from "../../hooks/useAppMessage";
import type { FilesDrawerEvent, FilesDrawerState, FileTarget } from "./types";
import type { FilesWorkspaceScope } from "./filesWorkspaceScope";
import { filesWorkspaceScopeKey } from "./filesWorkspaceScope";
import { useWorkspaceQuotes } from "./workspaceQuotes";
import WorkspaceToggle from "./WorkspaceToggle";
import WorkbenchContent from "./WorkbenchContent";
import { preloadDocumentPreview } from "../../components/Workspace/renderers/documentPreviewLoaders";
import { EMPTY_WORKBENCH, useWorkbenchTabsStore } from "./workbenchTabsStore";
import styles from "./FilesWorkspace.module.less";
import { useTheme } from "../../contexts/ThemeContext";

const PREVIEW_WIDTH_STORAGE_KEY = "qwenpaw-files-preview-width";
const WORKSPACE_WIDTH_STORAGE_KEY = "qwenpaw-files-workspace-width";
const FLOATING_WIDTH_STORAGE_KEY = "qwenpaw-files-floating-width";
const MIN_DRAWER_WIDTH = 300;
export const MIN_CHAT_WIDTH = 420;
// Keep the existing breakpoint and first-open width. Only a user resize
// should make a docked workspace narrower than 420px.
export const MIN_DOCKED_FILES_LAYOUT_WIDTH = MIN_CHAT_WIDTH + 420;

function readStoredWidth(key: string): number {
  if (typeof window === "undefined") return 0;
  const stored = Number(localStorage.getItem(key));
  return Number.isFinite(stored) && stored > 0 ? stored : 0;
}

interface FilesDrawerProps {
  state: Exclude<FilesDrawerState, { kind: "closed" }>;
  dispatch: (event: FilesDrawerEvent) => void;
  scope: Extract<FilesWorkspaceScope, { kind: "session" }>;
  runtimeSessionId?: string;
  externalWorkspaceToggle?: boolean;
  dockedOverlay?: boolean;
  dockedWidthLimit?: number;
}

const FilesDrawer = forwardRef<HTMLElement, FilesDrawerProps>(
  function FilesDrawer(props, ref) {
    return (
      <SessionFilesDrawer
        key={filesWorkspaceScopeKey(props.scope)}
        {...props}
        forwardedRef={ref}
      />
    );
  },
);
export default FilesDrawer;

function SessionFilesDrawer({
  state,
  dispatch,
  scope,
  runtimeSessionId,
  externalWorkspaceToggle = false,
  dockedOverlay = false,
  dockedWidthLimit,
  forwardedRef,
}: FilesDrawerProps & { forwardedRef: ForwardedRef<HTMLElement> }) {
  const { t } = useTranslation();
  const requestedPath = state.target?.path;
  const preferredView = state.target?.preferredView;
  useEffect(() => {
    preloadDocumentPreview(requestedPath, preferredView);
  }, [requestedPath, preferredView]);
  const { message } = useAppMessage();
  const quotes = useWorkspaceQuotes();
  const drawerRef = useRef<HTMLElement>(null);
  useImperativeHandle(forwardedRef, () => drawerRef.current!, []);
  const resizeCleanupRef = useRef<(() => void) | undefined>(undefined);
  const [isResizing, setIsResizing] = useState(false);
  const content = useWorkbenchTabsStore(
    (store) => store.scopes[filesWorkspaceScopeKey(scope)] ?? EMPTY_WORKBENCH,
  );
  const selected = content.tabs.find((tab) => tab.id === content.activeId);
  const mode = selected?.kind === "graph" ? "files" : selected?.kind ?? "files";
  const isFloating = state.presentation === "floating";
  const minimumWidth = isFloating ? 280 : MIN_DRAWER_WIDTH;
  const isWorkspace = state.kind === "workspace";
  const [activeFileTarget, setActiveFileTarget] = useState<
    FileTarget | undefined
  >(state.target);
  // An explicit empty selection must not fall back to an already closed file.
  const target = activeFileTarget;
  const { pageStyle = "classic" } = useTheme();
  const baseWidthStorageKey = isFloating
    ? FLOATING_WIDTH_STORAGE_KEY
    : isWorkspace
    ? WORKSPACE_WIDTH_STORAGE_KEY
    : PREVIEW_WIDTH_STORAGE_KEY;
  const widthStorageKey =
    pageStyle === "classic"
      ? baseWidthStorageKey
      : `${baseWidthStorageKey}:${pageStyle}`;
  const [width, setWidth] = useState(() => readStoredWidth(widthStorageKey));

  useLayoutEffect(() => {
    if (resizeCleanupRef.current) {
      resizeCleanupRef.current();
      setIsResizing(false);
    }
    setWidth(readStoredWidth(widthStorageKey));
  }, [dockedOverlay, widthStorageKey]);

  const close = useCallback(() => {
    const trigger = state.trigger;
    dispatch({ type: "CLOSE" });
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus();
    });
  }, [dispatch, state.trigger]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const origin = event.target;
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !event.isComposing &&
        origin instanceof Element &&
        drawerRef.current?.contains(origin) &&
        !origin.closest(
          'input, textarea, [contenteditable="true"], .monaco-editor, [role="dialog"], [role="menu"], [role="listbox"]',
        )
      ) {
        event.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [close]);

  useEffect(() => {
    drawerRef.current?.focus();
    return () => resizeCleanupRef.current?.();
  }, []);

  const maximumResizeWidth = () => {
    const containerWidth =
      drawerRef.current?.parentElement?.getBoundingClientRect().width ??
      window.innerWidth;
    return Math.max(
      minimumWidth,
      isFloating
        ? window.innerWidth - 48
        : dockedWidthLimit ?? containerWidth - MIN_CHAT_WIDTH,
    );
  };

  const resizeFromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const drawer = drawerRef.current;
    if (!drawer || event.button !== 0 || resizeCleanupRef.current) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const pointerId = event.pointerId;
    handle.focus({ preventScroll: true });
    try {
      handle.setPointerCapture?.(pointerId);
    } catch {
      // Some WebViews reject capture. Window listeners still handle the drag.
    }
    setIsResizing(true);
    const startX = event.clientX;
    const originalStyle = drawer.style.width;
    const initial = drawer.offsetWidth || drawer.getBoundingClientRect().width;
    const maximum = maximumResizeWidth();
    const widthAt = (x: number) =>
      Math.min(
        maximum,
        Math.max(minimumWidth, Math.round(initial + startX - x)),
      );
    const move = (nextEvent: PointerEvent) => {
      if (nextEvent.pointerId !== pointerId) return;
      // Preview on the frame without re-rendering every open tab per event.
      drawer.style.width = `${widthAt(nextEvent.clientX)}px`;
    };
    const cleanup = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", pointerCancelled);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", cancelOnEscape, true);
      handle.removeEventListener("lostpointercapture", pointerCancelled);
      drawer.style.width = originalStyle;
      resizeCleanupRef.current = undefined;
      if (handle.hasPointerCapture?.(pointerId)) {
        handle.releasePointerCapture(pointerId);
      }
    };
    const cancel = () => {
      cleanup();
      setIsResizing(false);
    };
    const pointerCancelled = (nextEvent: PointerEvent) => {
      if (nextEvent.pointerId === pointerId) cancel();
    };
    const cancelOnEscape = (nextEvent: KeyboardEvent) => {
      if (nextEvent.key !== "Escape" || nextEvent.isComposing) return;
      nextEvent.preventDefault();
      nextEvent.stopPropagation();
      cancel();
    };
    const up = (nextEvent: PointerEvent) => {
      if (nextEvent.pointerId !== pointerId) return;
      // A fast release can arrive without a final move. Never persist a
      // previous frame's offsetWidth or replace a preference on a click.
      const next = widthAt(nextEvent.clientX);
      cleanup();
      setIsResizing(false);
      if (next === initial || nextEvent.clientX === startX) return;
      setWidth(next);
      localStorage.setItem(widthStorageKey, String(next));
    };
    resizeCleanupRef.current = cleanup;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", pointerCancelled);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", cancelOnEscape, true);
    handle.addEventListener("lostpointercapture", pointerCancelled);
  };

  const drawerStyle = {
    width: width > 0 ? width : undefined,
    maxWidth: isFloating ? undefined : dockedWidthLimit,
  };
  const panelActions = (
    <>
      {isFloating && (
        <Tooltip title={t("delivery.dock")}>
          <button
            type="button"
            className={styles.iconButton}
            aria-label={t("delivery.dock")}
            onClick={() => {
              dispatch(
                state.kind === "workspace"
                  ? {
                      type: "OPEN_WORKSPACE",
                      target,
                      trigger: state.trigger,
                      mode: state.mode,
                      simulationRunId: state.simulationRunId,
                      interactionRequestId: state.interactionRequestId,
                      reviewTarget: state.reviewTarget,
                      sideChatTarget: state.sideChatTarget,
                    }
                  : {
                      type: "OPEN_PREVIEW",
                      target: target ?? state.target,
                      trigger: state.trigger,
                    },
              );
            }}
          >
            <PanelRight size={16} />
          </button>
        </Tooltip>
      )}
      {!externalWorkspaceToggle && <WorkspaceToggle open onToggle={close} />}
    </>
  );
  const footerActions = (
    <>
      {target && quotes && (
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => {
            const added = quotes.add(target.path, {
              kind: "file-reference",
              scope,
              target,
            });
            if (!added) message.warning(t("files.mentionFailed"));
          }}
        >
          <MessageSquarePlus size={15} />
          {t("files.mentionInChat")}
        </button>
      )}
      {!isWorkspace && (
        <button
          type="button"
          className={styles.primaryButton}
          onClick={() => dispatch({ type: "EXPAND_WORKSPACE" })}
        >
          <PanelRight size={15} />
          {t("files.expandWorkspace")}
        </button>
      )}
    </>
  );
  return (
    <aside
      ref={drawerRef}
      data-file-preview={
        state.kind === "preview" && !isFloating ? true : undefined
      }
      data-presentation={isFloating ? "floating" : "docked"}
      className={`${styles.drawer} ${isFloating ? styles.drawerFloating : ""} ${
        isWorkspace ? styles.drawerWorkspace : styles.drawerPreview
      } ${isResizing ? styles.drawerResizing : ""} ${
        dockedOverlay ? styles.drawerOverlay : ""
      }`}
      style={drawerStyle}
      data-workbench-resizing={isResizing || undefined}
      role="region"
      aria-label={t("workbench.tabs.workspace", "工作区")}
      tabIndex={-1}
    >
      {!dockedOverlay && (
        <div
          className={styles.resizeHandle}
          role="separator"
          aria-orientation="vertical"
          aria-label={t("files.resize")}
          aria-valuemin={minimumWidth}
          aria-valuemax={dockedWidthLimit}
          aria-valuenow={
            width ? Math.min(width, dockedWidthLimit ?? width) : undefined
          }
          tabIndex={0}
          onPointerDown={resizeFromPointer}
          onKeyDown={(event) => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
            event.preventDefault();
            if (resizeCleanupRef.current) return;
            const base = drawerRef.current?.offsetWidth || width || 640;
            const next = Math.min(
              Math.max(
                minimumWidth,
                base + (event.key === "ArrowLeft" ? 24 : -24),
              ),
              maximumResizeWidth(),
            );
            localStorage.setItem(widthStorageKey, String(next));
            setWidth(next);
          }}
        />
      )}
      <div className={styles.drawerBody}>
        <WorkbenchContent
          state={state}
          scope={scope}
          runtimeSessionId={runtimeSessionId}
          onLastFileClosed={isFloating ? undefined : close}
          onToggleFilePresentation={() => {
            dispatch({
              type: "SET_PRESENTATION",
              presentation: isFloating ? undefined : "floating",
            });
          }}
          onBackToPreview={
            mode === "files" && isWorkspace && target
              ? () => dispatch({ type: "COLLAPSE_TO_PREVIEW", target })
              : undefined
          }
          panelActions={panelActions}
          footerActions={footerActions}
          onActiveTargetChange={setActiveFileTarget}
          onBrowseMemoryTag={() => dispatch({ type: "EXPAND_WORKSPACE" })}
        />
      </div>
    </aside>
  );
}
