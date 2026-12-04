import type { HTMLAttributes } from "react";
import { AnimatePresence } from "motion/react";
import FilesDrawer from "../../../features/files-workspace/FilesDrawer";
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
  const layout = docked
    ? drawer.kind === "preview"
      ? styles.filesPreviewOpen
      : styles.filesWorkspaceOpen
    : "";
  return (
    <div {...hostProps} className={`${styles.chatPageRoot} ${layout}`}>
      {children}
      <AnimatePresence initial={false} mode="popLayout">
        {!transitioning && drawer.kind !== "closed" && (
          <FilesDrawer
            key="session-files-drawer"
            state={drawer}
            dispatch={dispatch}
            scope={scope}
            runtimeSessionId={runtimeSessionId}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
