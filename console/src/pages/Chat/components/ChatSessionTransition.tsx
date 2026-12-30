import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Button } from "antd";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../api/request";
import type { createSdkSessionAdapter } from "../sdkSessionAdapter";
import styles from "./ChatSessionTransition.module.less";
import { useSessionSwitchStore } from "../../../stores/sessionSwitchStore";
import ChatRouteNotFoundState from "./ChatRouteNotFoundState";

function handleNewChat() {
  window.dispatchEvent(new CustomEvent("qwenpaw:sidebar-new-chat"));
}

type Props = {
  adapter: ReturnType<typeof createSdkSessionAdapter>;
  sessionId?: string;
  pending?: boolean;
  submitting?: boolean;
  error?: unknown;
  onRetry?: () => void;
  approvalHost?: HTMLDivElement;
  approvalAnchor?: HTMLDivElement | null;
  children: ReactNode;
};

const SubmittingContext = createContext(false);

export function ComposerSubmissionStatus() {
  const submitting = useContext(SubmittingContext);
  const { t } = useTranslation();
  return submitting ? (
    <span className={styles.composerStatus} role="status" data-chat-submitting>
      {t("chat.steer.submitting")}
    </span>
  ) : null;
}

function useSessionReady({ adapter, sessionId, pending, error }: Props) {
  useSyncExternalStore(adapter.subscribe, adapter.getSnapshot);
  return !pending && !error && adapter.isReady(sessionId);
}

/** 保持 SDK 挂载，加载期间锁定旧内容，失效会话展示独立空状态。 */
export function ChatSessionTransition(props: Props) {
  const intent = useSessionSwitchStore((state) => state.intent);
  const sessionReady = useSessionReady(props);
  const ready = !intent && sessionReady;
  const submitting =
    ready &&
    (props.submitting ||
      ((!props.sessionId || props.sessionId === "new") &&
        props.adapter.isCreating()));
  const failed =
    intent?.phase !== "preloading" &&
    (!!props.error || props.adapter.hasFailed(props.sessionId));
  const { t } = useTranslation();
  const routeNotFound =
    props.error instanceof ApiError && props.error.status === 404;
  const unavailable = !ready && failed && routeNotFound;
  const errorKey =
    props.error instanceof ApiError && props.error.status === 409
      ? "chat.routeAmbiguous"
      : "chat.historyLoadFailed";
  const surface = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (surface.current) surface.current.inert = !ready;
    document.dispatchEvent(new Event("qwenpaw:chat-surface-change"));
  }, [ready, failed, props.sessionId]);
  // History can lag behind a verified route. Move the same portal host so a
  // pending decision, its lock and the queue position survive SDK hydration.
  const loadingApprovals = useRef<HTMLDivElement>(null);
  const { approvalHost, approvalAnchor } = props;
  useLayoutEffect(() => {
    const target =
      ready && approvalAnchor ? approvalAnchor : loadingApprovals.current;
    if (!target || !approvalHost) return;
    const focused = document.activeElement;
    target.appendChild(approvalHost);
    if (focused instanceof HTMLElement && approvalHost.contains(focused))
      focused.focus({ preventScroll: true });
  }, [ready, approvalHost, approvalAnchor]);
  useLayoutEffect(() => () => approvalHost?.remove(), [approvalHost]);
  return (
    <div className={styles.container}>
      <div
        ref={surface}
        data-readable-session={ready && !failed ? props.sessionId : undefined}
        aria-busy={!ready && !failed}
        className={`${styles.surface} ${unavailable ? styles.unavailable : ""}`}
        aria-hidden={unavailable || undefined}
      >
        <SubmittingContext.Provider value={Boolean(submitting)}>
          {props.children}
        </SubmittingContext.Provider>
      </div>
      {approvalHost && (
        <div
          ref={loadingApprovals}
          className={styles.loadingApprovals}
          hidden={
            !!intent || props.pending || !!props.error || !props.sessionId
          }
        />
      )}
      {unavailable ? (
        <div className={styles.notFound} role="alert">
          <ChatRouteNotFoundState
            onNewChat={handleNewChat}
            onRetry={props.onRetry}
          />
        </div>
      ) : !ready ? (
        <div
          className={`${styles.status} ${
            failed ? styles.error : styles.pending
          }`}
          role={failed ? "alert" : "status"}
        >
          <span>
            {failed
              ? t(errorKey)
              : intent
              ? t("chat.openingConversation", { name: intent.targetName })
              : t("common.loading")}
          </span>
          {failed && props.onRetry && (
            <Button size="small" type="default" onClick={props.onRetry}>
              {t("common.retry")}
            </Button>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** An empty message list during hydration is not a new conversation. */
export function ReadyChatWelcome(props: Props) {
  return useSessionReady(props) ? props.children : null;
}
