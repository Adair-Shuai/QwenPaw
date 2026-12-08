import { useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import { AnimatePresence } from "motion/react";
import FilesDrawer, {
  MIN_CHAT_WIDTH,
  MIN_DOCKED_FILES_LAYOUT_WIDTH,
} from "../../../features/files-workspace/FilesDrawer";
import type { FilesWorkspaceScope } from "../../../features/files-workspace/filesWorkspaceScope";
import type { FilesDrawerEvent } from "../../../features/files-workspace/types";
import { useSessionFilesDrawer } from "../../../stores/filesSurfaceStore";
import styles from "../index.module.less";

interface Props extends HTMLAttributes<HTMLDivElement> {
  scope: Extract<FilesWorkspaceScope, { kind: "session" }>;
  scopeKey: string;
  transitioning: boolean;
  runtimeSessionId?: string;
  dispatch: (event: FilesDrawerEvent) => void;
}

// UGSci merge guard: subscribe here so opening the drawer does not render
// the SDK transcript again or replace its composer.
export default function ChatFilesLayout({
  children,
  scope,
  scopeKey,
  transitioning,
  runtimeSessionId,
  dispatch,
  ...hostProps
}: Props) {
  const drawer = useSessionFilesDrawer(scopeKey);
  const docked = drawer.kind !== "closed" && drawer.presentation !== "floating";
  const rootRef = useRef<HTMLDivElement>(null);
  const [dockedWidth, setDockedWidth] = useState<number | undefined>();

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!docked || transitioning || !root) {
      setDockedWidth(undefined);
      return;
    }
    const chat = root.querySelector<HTMLElement>(
      `:scope > .${styles.chatMainArea}`,
    );
    const narrowViewport = window.matchMedia("(max-width: 1024px)");
    const measure = () => {
      // The expert navigation can be an inline sibling. Keep its width out of
      // the space reserved for the chat and the workbench.
      const available = root.clientWidth - (chat?.offsetLeft ?? 0);
      if (available <= 0) return;
      setDockedWidth(narrowViewport.matches ? 0 : available);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    if (chat) observer.observe(chat);
    narrowViewport.addEventListener("change", measure);
    return () => {
      observer.disconnect();
      narrowViewport.removeEventListener("change", measure);
    };
  }, [docked, transitioning]);

  const dockedOverlay =
    docked &&
    dockedWidth !== undefined &&
    dockedWidth <= MIN_DOCKED_FILES_LAYOUT_WIDTH;
  const layout = docked
    ? drawer.kind === "preview"
      ? styles.filesPreviewOpen
      : styles.filesWorkspaceOpen
    : "";
  return (
    <div
      {...hostProps}
      ref={rootRef}
      className={`${styles.chatPageRoot} ${layout} ${
        dockedOverlay ? styles.filesDockedOverlay : ""
      }`}
    >
      {children}
      <AnimatePresence initial={false} mode="popLayout">
        {!transitioning && drawer.kind !== "closed" && (
          <FilesDrawer
            key="session-files-drawer"
            state={drawer}
            dispatch={dispatch}
            scope={scope}
            runtimeSessionId={runtimeSessionId}
            dockedOverlay={dockedOverlay}
            dockedWidthLimit={
              docked && dockedWidth !== undefined && !dockedOverlay
                ? dockedWidth - MIN_CHAT_WIDTH
                : undefined
            }
          />
        )}
      </AnimatePresence>
    </div>
  );
}
