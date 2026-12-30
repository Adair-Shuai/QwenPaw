import { useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { useChatAnywhereSessionsState } from "@agentscope-ai/chat";
import { CHAT_BASE_PATH } from "../../../utils/sessionRoute";
import { useAgentStore } from "../../../stores/agentStore";
import { getQueueKey } from "../../../stores/messageQueueStore";
import sessionApi from "../sessionApi";
import { isEmbeddedSideChat } from "../embeddedSideChat";
import { rotatePendingComposer } from "../chatInputDraft";
import { clearPendingModel } from "../../../features/session-settings/sessionModel";
import { dispatchSessionModelChanged } from "../../../features/session-settings/sessionModelEvents";
import { clearPendingThinking } from "../../../features/thinking/sessionThinkingApi";

/**
 * Open the blank composer. The SDK allocates a backend session on first send;
 * opening this page (including after deletion) must not persist an empty chat.
 */
export type ChatDraftView = "home" | "new-task";

export function useCreateNewSession(): (view?: ChatDraftView) => Promise<void> {
  const navigate = useNavigate();
  const { setCurrentSessionId } = useChatAnywhereSessionsState();
  return useCallback(
    async (view: ChatDraftView = "new-task") => {
      rotatePendingComposer(useAgentStore.getState().selectedAgent);
      sessionApi.invalidateSessionCreation();
      sessionApi.finishSessionSwitch();
      sessionApi.lastActiveChatId = null;
      sessionApi.preferredChatId = null;
      const agents = useAgentStore.getState();
      clearPendingModel(agents.selectedAgent, "new");
      clearPendingThinking(agents.selectedAgent, "new");
      sessionStorage.removeItem(`approval_level-${getQueueKey(agents.selectedAgent)}`);
      const embedded = isEmbeddedSideChat();
      if (!embedded) agents.removeLastChatId(agents.selectedAgent);
      setCurrentSessionId(undefined);
      navigate(CHAT_BASE_PATH + (embedded ? "?sidePanel=1" : ""), {
        replace: true,
        state: { draftView: view },
      });
      dispatchSessionModelChanged({
        agentId: agents.selectedAgent,
        sessionId: "new",
        chatId: null,
      });
    },
    [navigate, setCurrentSessionId],
  );
}
