import { createContext, useContext, useMemo, type ReactNode } from "react";
import {
  addAnswerQuote,
  type AnswerQuoteSource,
} from "../../pages/Chat/answerQuotes";
import { getActiveSenderTextarea } from "../../pages/Chat/utils";
import { openFilePreview } from "./openFilePreview";
import { useWorkbenchTabsStore } from "./workbenchTabsStore";
import { useFilesSurfaceStore } from "../../stores/filesSurfaceStore";
import { getApiBaseUrl } from "../../api/config";
import { buildAuthenticatedMediaUrl } from "../../api/authHeaders";
import { SIDE_CHAT_REFERENCE_EVENT, type FileTarget } from "./types";
import {
  filesWorkspaceScopeKey,
  type FilesWorkspaceScope,
} from "./filesWorkspaceScope";

type SessionScope = Extract<FilesWorkspaceScope, { kind: "session" }>;
interface WorkspaceQuotes {
  scope: SessionScope;
  addAnswer: (messageId: string, text: string) => boolean;
  add: (text: string, source: AnswerQuoteSource) => boolean;
  askInSideChat?: (
    text: string,
    target: FileTarget,
    trigger: HTMLElement,
    signal: AbortSignal,
  ) => Promise<boolean>;
}
const Context = createContext<WorkspaceQuotes | null>(null);

export function WorkspaceQuoteProvider({
  scope,
  draftKey,
  enabled,
  askInSideChat,
  children,
}: {
  scope: SessionScope;
  draftKey: string;
  enabled: boolean;
  askInSideChat?: WorkspaceQuotes["askInSideChat"];
  children: ReactNode;
}) {
  const { agentId, sessionId, chatId, projectDirOverride } = scope;
  const value = useMemo<WorkspaceQuotes | null>(() => {
    if (!enabled) return null;
    return {
      scope: {
        kind: "session",
        agentId,
        sessionId,
        chatId,
        projectDirOverride,
      },
      askInSideChat,
      addAnswer: (messageId, text) => addAnswerQuote(draftKey, { messageId, text }),
      add: (text, source) => {
        const label =
          source.kind !== "terminal"
            ? `${source.target.path}${
                source.target.line
                  ? `:${source.target.line}-${
                      source.target.endLine ?? source.target.line
                    }`
                  : ""
              }`
            : source.title;
        const added = addAnswerQuote(draftKey, {
          messageId: label,
          text,
          source,
        });
        if (added) getActiveSenderTextarea()?.focus();
        return added;
      },
    };
  }, [
    enabled,
    draftKey,
    agentId,
    sessionId,
    chatId,
    projectDirOverride,
    askInSideChat,
  ]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useWorkspaceQuotes() {
  return useContext(Context);
}

export function openQuoteSource(
  source: AnswerQuoteSource,
  currentScope?: SessionScope,
  trigger: HTMLElement | null = null,
) {
  const draftSource =
    !source.scope.chatId &&
    (source.scope.sessionId === "new" ||
      /^\d+-[a-z0-9]+$/.test(source.scope.sessionId));
  const sameChat = Boolean(
    source.scope.chatId && source.scope.chatId === currentScope?.chatId,
  );
  const scope =
    currentScope?.agentId === source.scope.agentId && (draftSource || sameChat)
      ? currentScope
      : source.scope;
  if (
    source.kind !== "terminal" &&
    window.parent !== window &&
    currentScope?.chatId !== source.scope.chatId &&
    new URLSearchParams(window.location.search).get("sidePanel") === "1"
  ) {
    window.parent.postMessage(
      { type: SIDE_CHAT_REFERENCE_EVENT, path: source.target.path },
      window.location.origin,
    );
    return;
  }
  if (
    source.kind === "file" &&
    source.target.artifact?.meta?.turnFileArchive !== true
  ) {
    openFilePreview({ ...source.target, preferredView: "text" }, null, scope);
    return;
  }
  if (source.kind !== "terminal") {
    const target = source.target;
    const artifactUrl = target.artifactUrl
      ? buildAuthenticatedMediaUrl(
          `${getApiBaseUrl()}${target.artifactUrl}`,
          scope.agentId,
        )
      : undefined;
    openFilePreview(
      {
        ...target,
        ...(source.kind === "file" ? { preferredView: "text" } : {}),
        artifactUrl,
        artifact: target.artifact && {
          ...target.artifact,
          binaryUrl: artifactUrl,
        },
      },
      trigger,
      scope,
    );
    return;
  }
  const key = filesWorkspaceScopeKey(scope);
  useWorkbenchTabsStore.getState().open(key, {
    id: "terminal:default",
    kind: "terminal",
    title: source.title,
    terminalTarget: { id: source.terminalId, nonce: crypto.randomUUID() },
  });
  useFilesSurfaceStore.getState().dispatchSession(key, {
    type: "OPEN_WORKSPACE",
    mode: "terminal",
    trigger: null,
  });
}
