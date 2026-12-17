import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { chatApi } from "../../api/modules/chat";
import { getApiToken, getApiUrl, isAuthStorageChange } from "../../api/config";
import { ApiError } from "../../api/request";
import { useAgentStore } from "../../stores/agentStore";
import { CHAT_BASE_PATH, getSessionIdFromPath } from "../../utils/sessionRoute";
import { lazyWithRetry } from "../../utils/lazyWithRetry";
import { prefetchChatHistory } from "./chatRoutePrefetch";
import { markChatPainted } from "./chatFirstPaint";
import ChatRouteNotFoundState from "./components/ChatRouteNotFoundState";
import styles from "./ChatRouteGate.module.less";

const loadChatPage = () => import("./index");
const ChatPage = lazyWithRetry(loadChatPage, "Chat/index");

function ChatFirstFrame() {
  useEffect(() => {
    const frame = requestAnimationFrame(markChatPainted);
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}

type GateState = "resolving" | "ready" | "not-found" | "error";

function ChatRouteFallback({
  children,
  onNewChat,
  role = "status",
}: {
  children: ReactNode;
  onNewChat: () => void;
  role?: "alert" | "status";
}) {
  useEffect(() => {
    window.addEventListener("qwenpaw:sidebar-new-chat", onNewChat);
    return () =>
      window.removeEventListener("qwenpaw:sidebar-new-chat", onNewChat);
  }, [onNewChat]);

  return (
    <div className={styles.gate} role={role}>
      {children}
    </div>
  );
}

export default function ChatRouteGate() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const reference = getSessionIdFromPath(location.pathname);
  const needsResolution = reference !== undefined && reference !== "new";
  const [state, setState] = useState<GateState>(
    needsResolution ? "resolving" : "ready",
  );
  const [attempt, setAttempt] = useState(0);
  const activated = useRef(!needsResolution);
  const resolutionController = useRef<AbortController | null>(null);
  const handleNewChat = useCallback(() => {
    resolutionController.current?.abort();
    sessionStorage.setItem("qwenpaw_pending_new_chat", "1");
    navigate(CHAT_BASE_PATH, { replace: true });
  }, [navigate]);

  useEffect(() => {
    if (activated.current) return;
    if (!needsResolution || !reference) {
      activated.current = true;
      setState("ready");
      return;
    }

    const controller = new AbortController();
    resolutionController.current = controller;
    const api = getApiUrl("/chats");
    const token = getApiToken();
    const restart = () => {
      if (activated.current || controller.signal.aborted) return;
      controller.abort();
      setAttempt((value) => value + 1);
    };
    const onStorage = (event: StorageEvent) => {
      if (isAuthStorageChange(event, token)) restart();
    };
    const isCurrent = () => {
      if (api !== getApiUrl("/chats") || token !== getApiToken()) restart();
      return !controller.signal.aborted;
    };
    window.addEventListener("qwenpaw:auth-changed", restart);
    window.addEventListener("storage", onStorage);
    const resolveRoute = async () => {
      setState("resolving");
      try {
        // Loading UI code is independent of resolving the Chat's owner. Data
        // reads below still wait for the canonical, server-verified identity.
        const pageModule = loadChatPage();
        void pageModule.catch(() => undefined);
        const currentAgentId = useAgentStore.getState().selectedAgent;
        const { agent_id: agentId, chat } = await chatApi.resolveChat(
          reference,
          {
            currentAgentId,
            signal: controller.signal,
          },
        );
        if (!isCurrent()) return;

        if (agentId !== currentAgentId) {
          useAgentStore.getState().setSelectedAgent(agentId);
        }
        void prefetchChatHistory(chat.id, agentId, controller.signal).catch(
          () => undefined,
        );
        // The mounted SDK consumes this same bounded request and keeps the
        // composer locked until history is ready.
        const [{ default: sessionApi }] = await Promise.all([
          import("./sessionApi"),
          pageModule,
        ]);
        if (!isCurrent()) return;
        sessionApi.registerResolvedChat(chat, sessionApi.getActiveOwner());
        activated.current = true;
        setState("ready");
      } catch (error) {
        if (
          controller.signal.aborted ||
          (error instanceof DOMException && error.name === "AbortError")
        ) {
          return;
        }
        setState(
          error instanceof ApiError && error.status === 404
            ? "not-found"
            : "error",
        );
      }
    };

    void resolveRoute();
    return () => {
      controller.abort();
      window.removeEventListener("qwenpaw:auth-changed", restart);
      window.removeEventListener("storage", onStorage);
    };
  }, [attempt, reference, needsResolution]);

  if (state === "not-found") {
    return (
      <ChatRouteFallback onNewChat={handleNewChat} role="alert">
        <ChatRouteNotFoundState onNewChat={handleNewChat} />
      </ChatRouteFallback>
    );
  }

  if (state === "error") {
    return (
      <ChatRouteFallback onNewChat={handleNewChat} role="alert">
        <div className={styles.error}>
          <span>{t("chat.sessionLoadFailed")}</span>
          <button
            className={styles.retry}
            type="button"
            onClick={handleNewChat}
          >
            {t("chat.newTask")}
          </button>
          <button
            className={styles.retry}
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
          >
            {t("common.retry")}
          </button>
        </div>
      </ChatRouteFallback>
    );
  }

  if (state === "resolving") {
    return (
      <ChatRouteFallback onNewChat={handleNewChat}>
        {t("common.loading")}
      </ChatRouteFallback>
    );
  }

  return (
    <Suspense
      fallback={
        <ChatRouteFallback onNewChat={handleNewChat}>
          {t("common.loading")}
        </ChatRouteFallback>
      }
    >
      <ChatPage />
      <ChatFirstFrame />
    </Suspense>
  );
}
