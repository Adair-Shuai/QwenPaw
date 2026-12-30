import { useCallback, useLayoutEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { getApiBaseUrl, getApiToken } from "../../api/config";
import { chatApi } from "../../api/modules/chat";
import {
  addAnswerQuote,
  parseAnswerQuotes,
  type AnswerFilePassageSource,
} from "../../pages/Chat/answerQuotes";
import { getDraftStorageKey } from "../../pages/Chat/chatInputDraft";
import { useFilesSurfaceStore } from "../../stores/filesSurfaceStore";
import { SESSION_LIST_REFRESH_EVENT } from "../../stores/sessionListStore";
import {
  filesWorkspaceScopeKey,
  type FilesWorkspaceScope,
} from "./filesWorkspaceScope";
import type { FileTarget } from "./types";

export function useWorkspaceSideChat(
  scope: Extract<FilesWorkspaceScope, { kind: "session" }>,
  userId: string,
  enabled: boolean,
) {
  const { t } = useTranslation();
  const scopeKey = filesWorkspaceScopeKey(scope);
  const activation = useRef(0);
  const pending = useRef<number>();
  const lastAttempt = useRef<{
    key: string;
    sessionId: string;
    chatId?: string;
  }>();
  useLayoutEffect(() => {
    activation.current += 1;
    return () => {
      activation.current += 1;
    };
  }, [scopeKey, scope.chatId, scope.projectDirOverride, enabled]);
  const open = useCallback(
    async (
      text: string,
      target: FileTarget,
      trigger: HTMLElement,
      signal: AbortSignal,
    ) => {
      if (!enabled || !scope.chatId || signal.aborted) return false;
      const visit = activation.current;
      if (pending.current === visit) return false;
      const name =
        target.path.replace(/\\/g, "/").split("/").pop() || target.path;
      const title = `${t(
        "workbench.activity.side-chat",
        "Side conversation",
      )} · ${name}`;
      const range = target.line
        ? `:${target.line}${
            target.endLine && target.endLine !== target.line
              ? `-${target.endLine}`
              : ""
          }`
        : "";
      const archive =
        target.artifact?.meta?.turnFileArchive === true
          ? ` (${
              target.artifact.meta.version === "before" ? "before" : "after"
            } snapshot${
              typeof target.artifact.meta.turnId === "string"
                ? ` ${target.artifact.meta.turnId}`
                : ""
            })`
          : "";
      const messageId = `${target.path}${range}${archive}`;
      const quote = parseAnswerQuotes([
        {
          id: "selection",
          messageId,
          text,
          source: { kind: "file", scope, target },
        },
      ])[0];
      if (quote?.source?.kind !== "file") return false;
      const source: AnswerFilePassageSource = quote.source;
      const token = getApiToken();
      const base = getApiBaseUrl();
      pending.current = visit;
      try {
        const attemptKey = JSON.stringify([
          visit,
          token,
          base,
          userId,
          source,
          text,
        ]);
        if (lastAttempt.current?.key !== attemptKey) {
          lastAttempt.current = {
            key: attemptKey,
            sessionId: `side-${crypto.randomUUID()}`,
          };
        }
        const attempt = lastAttempt.current;
        const chatId =
          attempt.chatId ??
          (
            await chatApi.createChat(
              {
                session_id: attempt.sessionId,
                user_id: userId,
                channel: "console",
                name: title.slice(0, 120),
                meta: { qwenpaw_side_chat_parent: scope.chatId },
              },
              scope.agentId,
            )
          ).id;
        if (
          activation.current !== visit ||
          token !== getApiToken() ||
          base !== getApiBaseUrl()
        )
          return false;
        attempt.chatId = chatId;
        if (
          !chatId ||
          !addAnswerQuote(
            getDraftStorageKey(scope.agentId, chatId),
            {
              messageId,
              text,
              source,
            },
            { requireStorage: true },
          )
        )
          return false;
        if (lastAttempt.current === attempt) lastAttempt.current = undefined;
        document.dispatchEvent(new Event(SESSION_LIST_REFRESH_EVENT));
        if (signal.aborted) return false;
        useFilesSurfaceStore.getState().dispatchSession(scopeKey, {
          type: "OPEN_WORKSPACE",
          mode: "side-chat",
          sideChatTarget: { chatId, title, source },
          trigger,
        });
        return true;
      } finally {
        if (pending.current === visit) pending.current = undefined;
      }
    },
    [enabled, scope, scopeKey, t, userId],
  );
  return enabled && scope.chatId ? open : undefined;
}
