import {
  ExpansionContext,
  createExpansionState,
} from "../../components/Chat/expansionState";
import { partialPageOwner, retainReadingWindow } from "./retainReadingWindow";
import { TurnForkAction } from "./TurnForkAction";
import {
  sessionSwitch,
  useSessionSwitchStore,
} from "../../stores/sessionSwitchStore";
import { MESSAGE_QUEUE_ENABLED, STEER_SUBMIT_QUEUE } from "./chatFeatures";
import { useSteerSender } from "./useSteerSender";
import { useMessageHistoryNavigation } from "./useMessageHistoryNavigation";
import { BOTTOM_THRESHOLD_PX, distanceFromBottom } from "./bottomFollow";
import { ChatBottomFollow } from "./ChatBottomFollow";
import { ChatSessionActivation } from "./components/ChatSessionActivation";
import {
  ChatSessionTransition,
  ComposerSubmissionStatus,
  ReadyChatWelcome,
} from "./components/ChatSessionTransition";
import ChatHome from "./components/ChatHome";
import {
  ExpertComposerMention,
  ExpertHeading,
  ExpertMembers,
} from "./components/ExpertIdentity";
import ExpertChatNavigation from "./components/ExpertChatNavigation";
import {
  displayExpertRequest,
  readOrchestrationPrompt,
} from "./readOrchestrationPrompt";
import { createPortal } from "react-dom";
import {
  ExpertGroupPresentation,
  ExpertSpeaker,
  ExpertChatSidebarTarget,
  useExpertChatMode,
} from "../../utils/expertChatModePreference";
import {
  captureExpertGroupMentionContext,
  useExpertChatWorkspace,
} from "./hooks/useExpertChatWorkspace";
import { useChatRouteResolution } from "./hooks/useChatRouteResolution";
import { prefetchChatHistory } from "./chatRoutePrefetch";
import { useAdvisorDecisionAvailability } from "./hooks/useAdvisorDecisionAvailability";
import { useQueueSteering } from "./hooks/useQueueSteering";
import { isHistoryReplacement, queueSteeringBlockReason } from "./queueSteering";
import { BusyDeliveryOptions } from "./components/BusyDeliveryOptions";
import {
  StoppedRequestContext,
  useMessageEditResend,
} from "./hooks/useMessageEditResend";
import { useContextInspection } from "./hooks/useContextInspection";
import { useContextDraftSources } from "./hooks/useContextDraftSources";
import {
  addAnswerQuote,
  ANSWER_QUOTES_KEY,
  readAnswerQuotes,
  consumeAnswerQuotes,
  attachAnswerQuotes,
  quotesFromContext,
  withoutAnswerQuoteContent,
} from "./answerQuotes";
import { ChatImageMenu } from "./components/ChatImageMenu";
import { ComposerMetrics } from "./components/ComposerMetrics";
import { AnswerQuoteComposer } from "./components/AnswerQuoteComposer";
import { renderQuotedRequest } from "./components/AnswerQuoteRequest";
import { recoverQueuedSteering } from "./queueSteeringRecovery";
import { loadSessionModel } from "../../features/session-settings/sessionModel";
import { useProjectSessionPreferences } from "../../features/session-settings/useProjectSessionPreferences";
import {
  migratePendingSessionSettings,
  withPendingSessionSettings,
} from "@/features/session-settings/pendingSessionSettings";
import { setPendingThinking } from "@/features/thinking/sessionThinkingApi";
import { SessionThinking } from "@/features/thinking/SessionThinking";
import {
  SessionModelControlContext,
  type SessionModelControl,
} from "@/features/thinking/sessionModelControl";
import {
  AgentScopeRuntimeWebUI,
  useChatAnywhereSessionsState,
  IAgentScopeRuntimeWebUIOptions,
  type IAgentScopeRuntimeRequest,
  type IAgentScopeRuntimeWebUIInputData,
  type IAgentScopeRuntimeWebUISession,
  type IAgentScopeRuntimeWebUISenderBeforeSubmitResult,
  type IAgentScopeRuntimeWebUIRef,
  type IAgentScopeRuntimeWebUISubmissionContext,
  type IAgentScopeRuntimeWebUITransportContext,
} from "@agentscope-ai/chat";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Alert, Button, Modal, Result, Tooltip } from "antd";
import { flushSync } from "react-dom";
import { useAppMessage } from "../../hooks/useAppMessage";
import { useIsMobile } from "../../hooks/useIsMobile";
import {
  CircleAlert as ExclamationCircleOutlined,
  Copy,
  RotateCw,
  Settings as SettingOutlined,
  TriangleAlert,
  Square,
} from "lucide-react";
import { usePlugins } from "../../plugins/PluginContext";
import { bindChatSubmit } from "../../plugins/hostSdk/chatSubmit";
import { bindChatComposer } from "../../plugins/hostSdk/composer";
import { enqueuePluginSubmission } from "./pluginSubmission";
import { useTranslation } from "react-i18next";
import i18n from "../../i18n";
import { useLocation, useNavigate } from "react-router-dom";
import { findSearchMessage } from "../../features/global-search/messageTarget";
import sessionApi, { mergeHistoryMessages } from "./sessionApi";
import { useWorkbenchRequests } from "../../features/files-workspace/useWorkbenchRequests";
import {
  hasSavedReply,
  latestLocalReceipt,
  captureLiveTurn,
  captureResumedTurn,
  confirmHistoryResponse,
  getPendingHistoryWriter,
  type PendingHistoryWriter,
  hasPendingLiveTurn,
  hasUncapturedLiveTurn,
  historyPagingId,
  historyAnchorId,
  responseTurnId,
  reconcileHistorySnapshot,
  unfinishedLocalReceipt,
} from "./chatHistoryRefresh";
import {
  consumeAcceptedDraft,
  getDraftStorageKey,
  rotatePendingComposer,
  useChatInputDraft,
} from "./chatInputDraft";
import {
  stopBackgroundQueue,
  setBackgroundAbort,
  clearBackgroundAbortIfCurrent,
  hasBackgroundQueue,
} from "./backgroundQueueRegistry";
import {
  attachClientMessageId,
  createClientMessageId,
  QWENPAW_CLIENT_MESSAGE_ID_KEY,
} from "../../utils/clientMessageId";
import defaultConfig, { getDefaultConfig } from "./OptionsPanel/defaultConfig";
import { chatApi } from "../../api/modules/chat";
import { ApiError } from "../../api/request";
import { agentApi } from "../../api/modules/agent";
import { skillApi } from "../../api/modules/skill";
import { getApiToken, getApiUrl } from "../../api/config";
import { ExpertRetryContext, getExpertRetryQuestion } from "./expertRetry";
import { buildAuthHeaders } from "../../api/authHeaders";
import { providerApi } from "../../api/modules/provider";
import type { SkillSpec } from "../../api/types";
import {
  AdvisorModelsPill,
  useIsAdvisorConversation,
} from "./ModelSelector/AdvisorModelsPill";
import { useTheme } from "../../contexts/ThemeContext";
import { useAgentStore } from "../../stores/agentStore";
import {
  findSessionPrefillText,
  syncSessionsGlobal,
  useSessionListStore,
} from "../../stores/sessionListStore";
import {
  beginLoopModeSubmission,
  fetchActiveLoopMode,
  fetchAvailableLoopModes,
  markLoopModeRunning,
  prepareLoopModeMessage,
  useLoopStore,
} from "../../stores/loopStore";
import { buildLoopSlashSuggestions } from "./loopSlashSuggestions";
import { InlineMarkdown } from "../../components/Markdown/InlineMarkdown";
import { LoopModeSelector } from "../../components/LoopInput";
import { useChatAnywhereInput } from "@agentscope-ai/chat";
import { useChatAnywhereI18n } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereI18nContext";
import styles from "./index.module.less";
import {
  CHAT_WIDE_MODE_CHANGE_EVENT,
  getChatWideModePreference,
} from "@/utils/chatLayoutPreference";
import { toChatThemeHex } from "@/utils/chatThemeColor";
import { getInterfaceTheme } from "@/utils/interfaceStyle";
import ChatActionGroup from "./components/ChatActionGroup";
import ContextUsageIndicator from "./components/ContextUsageIndicator";
import { wrapChatResponseUsageStream } from "./turnUsage";
import { batchLiveChatDeltas } from "./liveDeltaBatch";
import {
  ForegroundReplyRecovery,
  type SavedChatSession,
} from "./foregroundReplyRecovery";
import { SESSION_LIST_REFRESH_EVENT } from "../../stores/sessionListStore";
import { wrapReplayFastForward } from "./replayFastForward";
import { clearTurnStopped, markTurnStopped } from "./stoppedTurns";
import { useTurnUsageStore } from "./turnUsageStore";
import ChatHeaderTitle from "./components/ChatHeaderTitle";
import {
  buildFallbackSystemMessage,
  buildMediaOmittedSystemMessage,
  mediaOmittedNoticeKey,
  modelFallbackEventKey,
  parseMediaOmittedNotice,
  parseModelFallbackEvents,
  type MediaOmittedNotice,
  type ModelFallbackEvent,
} from "./fallbackNotice";
import ChatSessionInitializer from "./components/ChatSessionInitializer";
import { ApprovalCard } from "../../components/ApprovalCard/ApprovalCard";
import { commandsApi } from "../../api/modules/commands";
import type { PendingApproval } from "../../api/modules/console";
import { useApprovalContext } from "../../contexts/ApprovalContext";
import {
  useChatScalarSnapshot,
  useChatListSnapshot,
} from "../../plugins/registry/useChatExtensions";
import { PluginSlotBoundary } from "../../plugins/registry/PluginSlotBoundary";
import {
  resolveLocalized,
  type ChatApprovalRendererItem,
  type ChatActionSpec,
  type ChatToolRendererItem,
  type ChatCardItem,
  type ChatRequestData,
  type WelcomeRenderProps,
} from "../../plugins/registry/types";
import { ChatScalar, ChatList } from "../../plugins/registry/slotKeys";
import { HostResponseCard } from "./HostBubbles";
import {
  ReplyRecoveryContext,
  type ReplyRecovery,
} from "./replyRecoveryContext";
import {
  HistoryFilesInWindow,
  TurnFilesScopeProvider,
} from "../../features/files-workspace/TurnFilesScope";
import { HistoryMessageWindowCard } from "./HistoryMessageWindow";
import { ChatUserMessageNavigation } from "./ChatUserMessageNavigation";
import {
  createHistoryMessageWindowCard,
  HISTORY_MESSAGE_WINDOW_CARD,
  historyMessageWindow,
  splitHistoryMessagesIntoTurnRows,
  olderBoundary,
  boundHistoryRows,
  type HistoryNavigationMode,
} from "./historyMessageWindowStore";
import { cancelSdkChatRequest } from "./sdkCancellation";
import {
  awaitInChatScope,
  awaitQueueAcceptance,
  recoverSendingQueueHead,
  waitForChatIdle,
  waitForChatStatusIdle,
} from "./chatRunLifecycle";
import { applyChatPayloadTransforms } from "./chatPayload";
import ComposerAddMenu from "./components/ComposerAddMenu";

import AgentMentionController from "./components/AgentMentionController";
import ComposerTokenHighlights from "./components/ComposerTokenHighlights";
import {
  getAgentMentionModesSnapshot,
  type AgentMentionModesSnapshot,
} from "./components/agentMentionModes";
import { getAgentDisplayName } from "../../utils/agentDisplayName";
import {
  getQueuedAgentMentionContext,
  attachExpertRetryTarget,
  getSubmittedAgentMention,
  withExpertGroupDispatch,
} from "./agentMentionSubmission";
import { createSdkSessionAdapter } from "./sdkSessionAdapter";
import { migrateChatSessionPreferences } from "./chatSessionPreferences";
import {
  buildChatSubmissionContext,
  resolveChatRequestSnapshot,
} from "./sdkRequestSnapshot";
import { DownloadableAudios } from "../../components/Chat/MediaDownload";
import { withGenericFallback } from "../../components/Chat/ToolCards/adapters/v1Adapter";
import {
  createHeadlineFilterState,
  filterHeadlineDelta,
  flushHeadlineFilter,
  type HeadlineStreamFilterState,
  stripScrollHeadlineTextBlocks,
} from "./headlineFilter";
import ChatFilesLayout from "./components/ChatFilesLayout";
import {
  fileRequestMatchesScope,
  type OpenFilePreviewDetail,
} from "../../features/files-workspace/openFilePreview";
import { headerWorkspaceToggleEvent } from "../../features/files-workspace/filesDrawerState";
import SessionProjectDirectory from "../../features/project-directory/SessionProjectDirectory";
import { WorkspaceQuoteProvider } from "../../features/files-workspace/workspaceQuotes";
import { useWorkspaceSideChat } from "../../features/files-workspace/useWorkspaceSideChat";
import TerminalDock from "../../features/terminal/TerminalDock";
import { useTerminalEnabled } from "../../features/terminal/useTerminalEnabled";
import { migrateTerminalGroup } from "../../features/terminal/terminalIdentity";
import {
  sessionFilesScopeKey,
  type FilesWorkspaceScope,
} from "../../features/files-workspace/filesWorkspaceScope";
import {
  filePathFromPreviewUrl,
  parseInternalFileLink,
  rootForFileReference,
} from "../../features/files-workspace/internalFileLinks";
import type {
  FilesDrawerEvent,
  FileTarget,
} from "../../features/files-workspace/types";
import { chatProjectDirectoryApi } from "../../api/modules/chatProjectDirectory";
import { projectDirectoryApi } from "../../api/modules/projectDirectory";
import {
  getPendingProjectDirectory,
  setPendingProjectDirectory,
} from "../../features/project-directory/pendingProjectDirectory";
import { notifyProjectDirectoryChanged } from "../../features/project-directory/projectDirectoryChangeEvent";
import { useFilesSurfaceStore } from "../../stores/filesSurfaceStore";
import {
  useSessionTerminalOpen,
  useTerminalSurfaceStore,
} from "../../stores/terminalSurfaceStore";
import { useCodingTabsStore } from "../../stores/codingTabsStore";
import { useWorkbenchTabsStore } from "../../features/files-workspace/workbenchTabsStore";
import { RichFileReferenceInputProvider } from "./RichFileReferenceInput";
import { LongTextPasteInput, LongTextPasteProvider } from "./LongTextPaste";
import type { ParsedFileReference } from "./fileReferenceFormatting";
import {
  captureMessageScrollAnchor,
  focusMessageScrollerOnClick,
  getMessageScroller,
  getUnscrollableHistoryTarget,
  isOldestLoadedMessageVisible,
  needsHistoryFill,
  preserveReverseMessageViewport,
  preventMessageGapSelection,
  scrollMessageListToLatest,
  SCROLL_TO_LATEST_EVENT,
  scrollReverseMessageList,
} from "./messageScroll";
import { LONG_CHAT_USER_MESSAGE_ANCHORS } from "./longChatPerformance";
import { isApprovalInCurrentScope } from "./approvalScope";
import { buildSubmissionBizParams } from "./submissionBizParams";

type SdkResponseParser = NonNullable<
  NonNullable<IAgentScopeRuntimeWebUIOptions["api"]>["responseParser"]
>;
type ParsedWireChunk =
  | ReturnType<SdkResponseParser>
  | { object: "message"; type: "heartbeat" }
  | null;

interface ApprovalMessageData {
  requestId: string;
  sessionId: string;
  rootSessionId: string;
  agentId: string;
  ownerAgentId?: string;
  toolName: string;
  toolSource?: string;
  severity: string;
  findingsCount: number;
  findingsSummary: string;
  toolParams: Record<string, unknown>;
  createdAt: number;
  timeoutSeconds: number;
  // One-line rationale the agent emitted before requesting this tool call.
  reasoning?: string;
  // Approval-scope choice (console-only). When isGeneralized is true the
  // card offers Approve Pattern (similar) vs Approve Exact (exact).
  isGeneralized?: boolean;
  exactTarget?: string;
  similarTarget?: string;
  approvalBehavior?: PendingApproval["approval_behavior"];
  sourceType: string;
}

function resolveBackendChatId(chatId?: string | null): string | undefined {
  if (!chatId) return undefined;
  const identity = sessionApi.getSessionIdentity(chatId);
  if (!identity.sessionId) return undefined;
  if (identity.chatId) return identity.chatId;
  const resolved = sessionApi.getRealIdForSession(chatId);
  if (resolved) return resolved;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    chatId,
  )
    ? chatId
    : undefined;
}

import WhisperSpeechButton, {
  WhisperSpeechButtonRef,
} from "./components/WhisperSpeechButton";
import BrowserSpeechButton from "./components/BrowserSpeechButton";

import {
  toDisplayUrl,
  toStoredName,
  copyText,
  extractCopyableText,
  extractTranscriptTurnId,
  buildModelError,
  normalizeContentUrls,
  extractUserMessageText,
  getActiveSenderTextarea,
  getSenderTextareaFromTarget,
  setTextareaValue,
  formatMessageTime,
  type CopyableResponse,
  type RuntimeLoadingBridgeApi,
} from "./utils";
import {
  CHAT_BASE_PATH,
  buildChatPath,
  getSessionIdFromPath,
} from "../../utils/sessionRoute";
import { isEmbeddedSideChat } from "./embeddedSideChat";
import { useUploadLimitStore } from "../../stores/uploadLimitStore";
import ChatSenderTabsPanel from "./components/ChatSenderTabsPanel";
import ChatWidthControls from "./components/ChatWidthControls";
import { useSubmissionAdmission } from "./hooks/useSubmissionAdmission";
import ComposerAccessibilityLabels from "./components/ComposerAccessibilityLabels";
import ApprovalQueueOverlay from "./components/ApprovalQueueOverlay";
import {
  selectTasksForSession,
  useBackgroundTasksStore,
} from "../../stores/backgroundTasksStore";
import {
  hydrateBackgroundTasksForSession,
  stopBackgroundWatchersNotInSession,
} from "../../hooks/useBackgroundTaskWatcher";
import ApprovalLevelToggle from "./components/ApprovalLevelToggle";
import BackendApprovalToggle from "./components/BackendApprovalToggle";
import BackendModelSelector from "./components/BackendModelSelector";
import { useAgentRunningConfigApprovalLevel } from "../../hooks/useAgentRunningConfigApprovalLevel";
import { normalizeLevel, type ToolExecutionLevel } from "../../utils/approval";
import {
  useMessageQueueStore,
  getQueueKey,
  isDraftQueueKey,
  recoverLegacyDraftQueue,
  type QueueItem,
  type QueueItemInput,
  nextQueueId,
  MAX_QUEUE_SIZE,
  STORAGE_PREFIX,
  findQueueItemSessionId,
  withSendLock,
  withBackgroundSendLock,
  holdOwnershipLock,
} from "../../stores/messageQueueStore";
import {
  requiresQwenPawModel,
  supportsAgentAttachments,
  useBackendCapabilities,
} from "../../utils/agentBackend";

// ---------------------------------------------------------------------------
// Background queue sender — keeps sending after ChatPage unmounts.
// Supports multiple concurrent sessions: each session has its own controller.
// The controller registry lives in backgroundQueueRegistry (unit-tested).
// ---------------------------------------------------------------------------

/**
 * Convert a queue item's attachments array into the content-item format
 * expected by the backend POST body.
 */
function buildAttachmentContentItems(
  attachments: Array<{ url: string; name?: string; type?: string }> | undefined,
): Array<{ type: string; [key: string]: unknown }> {
  if (!attachments || attachments.length === 0) return [];
  return attachments.map((a) => {
    const storedUrl = toStoredName(a.url);
    if (a.type?.startsWith("image/")) {
      return { type: "image", image_url: storedUrl };
    }
    if (a.type?.startsWith("video/")) {
      return { type: "video", video_url: storedUrl };
    }
    if (a.type?.startsWith("audio/")) {
      return { type: "audio", data: storedUrl };
    }
    return { type: "file", file_url: storedUrl, file_name: a.name || "file" };
  });
}

/**
 * Read completed SDK uploads from the immutable beforeSubmit payload.
 * CoPaw still owns queue execution, but attachment identity must come from
 * the submission snapshot rather than from the textarea or DOM preview.
 */
function getSubmissionAttachments(
  data: IAgentScopeRuntimeWebUIInputData,
): Array<{ url: string; name?: string; type?: string; size?: number }> {
  const files =
    data.attachments && data.attachments.length > 0
      ? data.attachments
      : data.fileList ?? [];
  return files.flatMap((file) => {
    const response =
      file.response && typeof file.response === "object"
        ? (file.response as { url?: unknown; thumbUrl?: unknown })
        : undefined;
    const url =
      (typeof file.url === "string" && file.url) ||
      (typeof response?.url === "string" && response.url) ||
      (typeof file.thumbUrl === "string" && file.thumbUrl) ||
      (typeof response?.thumbUrl === "string" && response.thumbUrl) ||
      "";
    if (!url) return [];
    return [
      {
        url,
        name: file.name,
        type: file.type,
        size: file.size,
      },
    ];
  });
}

/**
 * Clear the SDK Sender's attachment preview by clicking all remove buttons.
 * Deferred to next tick so React commits pending state updates first.
 */
function clearSenderAttachments(): void {
  setTimeout(() => {
    const senderRoot = document
      .querySelector('[class*="sender-header"] [class*="attachment-list-card"]')
      ?.closest('[class*="sender"]');
    if (senderRoot) {
      const removeBtns = senderRoot.querySelectorAll<HTMLButtonElement>(
        'button[class*="attachment-list-card-remove"]',
      );
      removeBtns.forEach((btn) => {
        btn.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true }),
        );
      });
    }
  }, 0);
}

async function startBackgroundQueue(
  queueKey: string,
  backendSessionId: string,
  chatIdForStatus: string,
) {
  if (!MESSAGE_QUEUE_ENABLED) return;
  // Stop only THIS session's previous background sender (if any)
  stopBackgroundQueue(queueKey);
  if (useMessageQueueStore.getState().getQueue(queueKey).length === 0) return;

  const ctrl = new AbortController();
  setBackgroundAbort(queueKey, ctrl);

  // Let React finish releasing the foreground ownership lock when this sender
  // was started by an unmount/session-switch cleanup. A different mounted tab
  // that still owns this conversation keeps the lock and must render the
  // queued response itself; background consumers must not silently drain its
  // SSE stream.
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  while (!ctrl.signal.aborted) {
    const shouldContinue = await withBackgroundSendLock(
      queueKey,
      async () => {
        // Always read the latest queue from the store: items may have been
        // added / removed / reordered by the user, by other tabs, or by the
        // foreground page mounting again.
        const current = useMessageQueueStore.getState().getQueue(queueKey);
        if (current.length === 0) return false;

        // Navigation does not abandon accepted user input, nor allow a later
        // queued task to overtake an uncertain steering request.
        const steeringItem = current.find((item) => item.status === "steering");
        if (steeringItem) {
          await recoverQueuedSteering(
            chatIdForStatus,
            queueKey,
            steeringItem,
            ctrl.signal,
          );
          if (ctrl.signal.aborted) return false;
          if (
            useMessageQueueStore
              .getState()
              .getQueue(queueKey)
              .some((item) => item.status === "steering")
          ) {
            await new Promise<void>((resolve) => {
              const done = () => {
                clearTimeout(timer);
                ctrl.signal.removeEventListener("abort", done);
                resolve();
              };
              const timer = setTimeout(done, 1500);
              ctrl.signal.addEventListener("abort", done, { once: true });
              if (ctrl.signal.aborted) done();
            });
          }
          return !ctrl.signal.aborted;
        }

        // Respect pause/error state.
        const rs = useMessageQueueStore.getState().getRunState(queueKey);
        if (rs === "paused" || rs === "error") return false;

        const waitingItem = current[0];
        if (!["pending", "sending"].includes(waitingItem.status)) return false;

        // Wait until the backend finishes the currently running task before
        // sending the next one. This preserves order task1 → task2 → task3
        // and prevents firing while task1 is still generating.
        try {
          if (waitingItem.status === "sending") {
            await recoverSendingQueueHead(
              chatIdForStatus,
              ctrl.signal,
              waitingItem.agentId || "default",
              queueKey,
              i18n.t("chat.queue.sendFailed"),
            );
            return true;
          }
          const idle = await waitForChatIdle(
            chatIdForStatus,
            ctrl.signal,
            waitingItem.agentId || "default",
            queueKey,
          );
          if (!idle) return false;
        } catch (error) {
          if (ctrl.signal.aborted) return false;
          const store = useMessageQueueStore.getState();
          if (!["paused", "error"].includes(store.getRunState(queueKey))) {
            store.setItemStatus(
              queueKey,
              waitingItem.id,
              "failed",
              error instanceof Error
                ? error.message
                : i18n.t("chat.queue.sendFailed"),
            );
          }
          return false;
        }

        // The user may pause, clear, edit or reorder while status is in flight.
        // Never submit the snapshot taken before that await.
        const store = useMessageQueueStore.getState();
        if (
          ctrl.signal.aborted ||
          ["paused", "error"].includes(store.getRunState(queueKey))
        )
          return false;
        const item = store.getQueue(queueKey)[0];
        if (!item || item.status !== "pending") return false;
        if (item.id !== waitingItem.id) return true;
        const clientMessageId = item.clientMessageId ?? item.id;

        // Mark as sending — visible to other tabs and to the foreground page
        // if the user navigates back. Crucially we do NOT remove the item
        // before the request completes, so a navigate-back during sending
        // still shows the item in the queue.
        useMessageQueueStore
          .getState()
          .setItemStatus(queueKey, item.id, "sending");

        let fetchSucceeded = false;
        // True once fetch() has resolved with an HTTP response. For a streaming
        // chat endpoint, this means the backend has already accepted the
        // request and started generating — the backend keeps producing the turn
        // and the foreground SDK's reconnect will pick it up.
        let fetchStarted = false;
        try {
          const authHeaders = buildAuthHeaders();
          const queueAgentId = item.agentId || "default";
          const queuedContext = getQueuedAgentMentionContext(item);
          const requestAgentId =
            getSubmittedAgentMention(queuedContext)?.targetAgentId ||
            queueAgentId;
          // Use the agent ID captured at enqueue time to prevent cross-agent
          // delivery when the user switches agents after queueing.
          authHeaders["X-Agent-Id"] = queueAgentId;
          const pendingRequest = withPendingSessionSettings(
            applyChatPayloadTransforms(
              {
                ...item.bizParams,
                ...(queuedContext ? { request_context: queuedContext } : {}),
                input: [
                  {
                    role: "user",
                    metadata: {
                      [QWENPAW_CLIENT_MESSAGE_ID_KEY]: clientMessageId,
                    },
                    content: [
                      { type: "text", text: item.text },
                      ...buildAttachmentContentItems(item.attachments),
                    ],
                  },
                ],
                session_id: item.backendSessionId || backendSessionId,
                user_id: item.userId || DEFAULT_USER_ID,
                channel: item.channel || DEFAULT_CHANNEL,
                stream: true,
              },
              requestAgentId,
              clientMessageId,
              undefined,
              queuedContext,
            ),
            queueAgentId,
            queueKey,
          );
          // Do not abort the POST: receipt may still be unknown when the
          // foreground takes over. Only the local wait belongs to this scope.
          const response = fetch(getApiUrl("/console/chat"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...authHeaders,
            },
            body: JSON.stringify(pendingRequest.requestBody),
          });
          // Headers can arrive after this worker has released its locks.
          // Close that abandoned subscription without cancelling the backend run.
          void response.then(
            (res) => {
              if (ctrl.signal.aborted) void res.body?.cancel().catch(() => {});
            },
            () => {},
          );
          const res = await awaitInChatScope(response, ctrl.signal);
          // Abort may race with the continuation after headers were resolved.
          if (ctrl.signal.aborted) {
            void res.body?.cancel().catch(() => {});
            return false;
          }

          if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
          }
          setPendingThinking(queueAgentId, queueKey, null);
          if (pendingRequest.projectDir) {
            setPendingProjectDirectory(queueAgentId, queueKey, null);
            notifyProjectDirectoryChanged(
              { kind: "session", agentId: queueAgentId, sessionId: queueKey },
              { preserveTabs: true },
            );
          }
          fetchStarted = true;

          // Drain while this worker owns the connection. EOF is not proof of
          // backend completion; the next iteration checks authoritative status.
          const reader = res.body?.getReader();
          if (reader) {
            const cancelReader = () => {
              // Do not await cancellation: even the stream's cancel hook may
              // remain pending. Releasing local locks must not depend on it.
              void reader.cancel().catch(() => {});
            };
            ctrl.signal.addEventListener("abort", cancelReader, { once: true });
            try {
              if (ctrl.signal.aborted) cancelReader();
              while (!ctrl.signal.aborted) {
                const r = await awaitInChatScope(reader.read(), ctrl.signal);
                if (r.done) break;
              }
            } finally {
              ctrl.signal.removeEventListener("abort", cancelReader);
              reader.releaseLock();
            }
          }
          fetchSucceeded = true;
        } catch {
          // Once accepted, a broken stream must not turn this into an unsent
          // item. The server owns the run and persists it for reconnection.
          fetchSucceeded = fetchStarted;
        }

        if (ctrl.signal.aborted) {
          if (fetchStarted) {
            // The accepted run continues server-side after its SSE subscriber
            // disconnects; foreground history/reconnect owns the result.
            useMessageQueueStore.getState().remove(queueKey, item.id);
          }
          // Without headers receipt is unknown. Keep `sending` for history
          // reconciliation; scope cancellation is neither failure nor a retry.
          return false;
        }

        if (fetchSucceeded) {
          // Accepted requests leave the unsent queue, just as in the SDK path.
          useMessageQueueStore.getState().remove(queueKey, item.id);
        } else {
          // Network/HTTP failure: keep the item visible with `failed` status
          // so the user can retry from the queue panel on next visit.
          useMessageQueueStore
            .getState()
            .setItemStatus(
              queueKey,
              item.id,
              "failed",
              i18n.t("chat.queue.sendFailed"),
            );
          return false;
        }
        return true;
      },
      ctrl.signal,
    );
    if (!shouldContinue) break;
  }

  clearBackgroundAbortIfCurrent(queueKey, ctrl);
}

/**
 * Scan localStorage for all sessions with pending queue items and start
 * background senders for each one (except the excluded foreground session
 * and any that already have an active background sender).
 */
function startAllBackgroundQueues(excludeSessionId?: string) {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (!key || !key.startsWith(STORAGE_PREFIX)) continue;
    const sessionId = key.slice(STORAGE_PREFIX.length);
    if (sessionId === excludeSessionId || isDraftQueueKey(sessionId)) continue;
    // Skip sessions already running a background sender
    if (hasBackgroundQueue(sessionId)) continue;
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const items: Array<{ status: string }> = Array.isArray(parsed)
        ? parsed
        : parsed.items;
      if (!items || items.length === 0) continue;
      // Only start if there are actionable items
      const hasPending = items.some(
        (it) =>
          it.status === "pending" ||
          it.status === "sending" ||
          it.status === "steering",
      );
      if (!hasPending) continue;
      // Check runState: respect paused queues
      const runState = Array.isArray(parsed) ? "idle" : parsed.runState;
      if (
        runState === "paused" &&
        !items.some((item) => item.status === "steering")
      )
        continue;
    } catch {
      continue;
    }
    // For background sending, resolve the actual session_id the backend
    // expects (chat.session_id), which may differ from the localStorage key
    // (chat.id). Prefer the snapshot stored in the queue item (captured at
    // enqueue time) because the session list may have been cleared after an
    // agent switch. Fall back to sessionApi lookup, then to the key itself.
    let backendSessionId: string | undefined;
    try {
      const raw2 = localStorage.getItem(key);
      if (raw2) {
        const parsed2 = JSON.parse(raw2);
        const itemsArr: Array<{ backendSessionId?: string }> = Array.isArray(
          parsed2,
        )
          ? parsed2
          : parsed2.items;
        backendSessionId = itemsArr?.[0]?.backendSessionId || undefined;
      }
    } catch {
      // ignore
    }
    if (!backendSessionId) {
      backendSessionId = sessionApi.getBackendSessionId(sessionId);
    }
    const chatIdForStatus =
      sessionApi.getRealIdForSession(sessionId) || sessionId;
    // A reload has no in-memory run state. Restore the complete persisted
    // queue (especially pause/error) before a receipt can remove a claim.
    useMessageQueueStore.getState().loadFromStorage(sessionId);
    startBackgroundQueue(sessionId, backendSessionId, chatIdForStatus);
  }
}

// ---------------------------------------------------------------------------

interface SessionInfo {
  session_id?: string;
  user_id?: string;
  channel?: string;
}

interface CommandSuggestion {
  command: string;
  value: string;
  description: string;
}

function payloadCompletesResponse(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;

  const record = payload as Record<string, unknown>;
  return record.object === "response" && record.status === "completed";
}

function payloadResetsContext(payload: Record<string, unknown>): boolean {
  const output = Array.isArray(payload.output) ? payload.output : [];
  return output.some((item) => {
    if (!item || typeof item !== "object") return false;
    const metadata = (item as Record<string, unknown>).metadata;
    return (
      metadata !== null &&
      typeof metadata === "object" &&
      (metadata as Record<string, unknown>).context_reset === true
    );
  });
}

function resetCurrentContextUsage(): void {
  const store = useTurnUsageStore.getState();
  const maxInputLength =
    store.snapshot?.context_usage?.max_input_length ??
    store.activeMaxInputLength ??
    131072;
  store.invalidateTurn();
  store.setSnapshot({
    usage: null,
    context_usage: {
      estimated_tokens: 0,
      max_input_length: maxInputLength,
      context_usage_ratio: 0,
    },
  });
}

function renderSuggestionLabel(command: string, description?: string) {
  return (
    <div
      className={`${styles.suggestionLabel} ${
        description ? "" : styles.suggestionLabelCompact
      }`}
    >
      <span className={styles.suggestionCommand}>{command}</span>
      {description ? (
        <span className={styles.suggestionDescription}>
          <InlineMarkdown markdown={description} />
        </span>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const DEFAULT_USER_ID = "default";
const DEFAULT_CHANNEL = "console";
const ACTIVE_RUN_POLL_INTERVAL_MS = 5000;
const ACTIVE_RUN_SETTLE_MS = 1000;
const MAX_AUTO_RESUME_ATTEMPTS = 3;

function createActiveRunSync(key: string, visit: object | null) {
  return {
    key,
    visit,
    sawRunning: false,
    resumeStartedAt: null as number | null,
    awaitingHeaders: 0,
    disconnected: undefined as
      | { writer: PendingHistoryWriter; revision: number; latest?: string }
      | undefined,
    recovery: { attempts: 0, notified: false },
    sawOffline: !navigator.onLine,
  };
}
// Carried by the SDK's in-memory submission snapshot, never sent on the wire.
const DIRECT_SUBMISSION = Symbol("directSubmission");
type DirectSubmission = {
  onTransportStart?: (sessionId?: string) => (() => void) | undefined;
  switchVersion: number;
  modelCheck?: {
    agentId: string;
    chatId: string;
    result: Promise<Awaited<ReturnType<typeof loadSessionModel>> | null>;
  };
  onAccepted?: (sessionId?: string) => void;
};
type DirectSubmissionContext = Record<string, unknown> & {
  [DIRECT_SUBMISSION]?: () => DirectSubmission | undefined;
};

function takeDirectSubmissionOnce(submission: DirectSubmission) {
  // The SDK clones context and reuses it for regenerate (a new submission).
  let pending: DirectSubmission | undefined = submission;
  return () => {
    const current = pending;
    pending = undefined;
    return current;
  };
}

// Stable fallback so an absent queue entry doesn't produce a fresh array
// reference on every render (which would invalidate the options memo).
const EMPTY_QUEUE: QueueItem[] = [];

function isSkillAvailableInConsole(skill: SkillSpec): boolean {
  if (!skill.enabled) return false;
  const channels = skill.channels?.length ? skill.channels : ["all"];
  return channels.includes("all") || channels.includes(DEFAULT_CHANNEL);
}

function sanitizeHeadlinePayload(
  node: unknown,
  streamState: HeadlineStreamFilterState,
): void {
  if (!node || typeof node !== "object") return;
  if (!Array.isArray(node)) {
    const record = node as Record<string, unknown>;
    if (typeof record.delta === "string") {
      record.delta = filterHeadlineDelta(record.delta, streamState);
    }
  }
  stripScrollHeadlineTextBlocks(node);
}

// ---------------------------------------------------------------------------
// Custom hooks
// ---------------------------------------------------------------------------

/** Handle IME composition events to prevent premature Enter key submission. */
function useIMEComposition(isChatActive: () => boolean) {
  const isComposingRef = useRef(false);

  useEffect(() => {
    const handleCompositionStart = () => {
      if (!isChatActive()) return;
      isComposingRef.current = true;
    };

    const handleCompositionEnd = () => {
      if (!isChatActive()) return;
      // Small delay for Safari on macOS, which fires keydown after
      // compositionend within the same event loop tick.  Keep this as
      // short as possible so fast typists who hit Space+Enter in quick
      // succession are not blocked.
      setTimeout(() => {
        isComposingRef.current = false;
      }, 50);
    };

    const suppressImeEnter = (e: KeyboardEvent) => {
      if (!isChatActive()) return;
      const target = e.target as HTMLElement;
      if (target?.tagName === "TEXTAREA" && e.key === "Enter" && !e.shiftKey) {
        // e.isComposing is the standard flag; isComposingRef covers the
        // post-compositionend grace period needed by Safari.
        if (isComposingRef.current || e.isComposing) {
          e.stopPropagation();
          e.stopImmediatePropagation();
          e.preventDefault();
          return false;
        }
      }
    };

    document.addEventListener("compositionstart", handleCompositionStart, true);
    document.addEventListener("compositionend", handleCompositionEnd, true);
    // Listen on both keydown (Safari) and keypress (legacy) in capture phase.
    document.addEventListener("keydown", suppressImeEnter, true);
    document.addEventListener("keypress", suppressImeEnter, true);

    return () => {
      document.removeEventListener(
        "compositionstart",
        handleCompositionStart,
        true,
      );
      document.removeEventListener(
        "compositionend",
        handleCompositionEnd,
        true,
      );
      document.removeEventListener("keydown", suppressImeEnter, true);
      document.removeEventListener("keypress", suppressImeEnter, true);
    };
  }, [isChatActive]);

  return isComposingRef;
}

function sortByOrder<T extends { item: { order?: number } }>(arr: T[]): T[] {
  return arr
    .slice()
    .sort((a, b) => (a.item.order ?? 100) - (b.item.order ?? 100));
}

/** Fetch and track multimodal capabilities for the active model. */
function useMultimodalCapabilities(
  refreshKey: number,
  locationPathname: string,
  _isChatActive: () => boolean,
  selectedAgent: string,
  usesQwenPawBackend: boolean,
  sessionId: string,
  chatId: string | null | undefined,
) {
  const [multimodalCaps, setMultimodalCaps] = useState<{
    supportsMultimodal: boolean;
    supportsImage: boolean;
    supportsVideo: boolean;
  }>({ supportsMultimodal: false, supportsImage: false, supportsVideo: false });

  const updateCapsIfChanged = useCallback(
    (next: {
      supportsMultimodal: boolean;
      supportsImage: boolean;
      supportsVideo: boolean;
    }) => {
      setMultimodalCaps((prev) =>
        prev.supportsMultimodal === next.supportsMultimodal &&
        prev.supportsImage === next.supportsImage &&
        prev.supportsVideo === next.supportsVideo
          ? prev
          : next,
      );
    },
    [],
  );

  const capsRevision = useRef(0);
  const fetchMultimodalCaps = useCallback(async () => {
    const revision = ++capsRevision.current;
    const noCaps = {
      supportsMultimodal: false,
      supportsImage: false,
      supportsVideo: false,
    };
    if (!usesQwenPawBackend) {
      updateCapsIfChanged(noCaps);
      return;
    }
    try {
      const activeModels = await loadSessionModel(selectedAgent, {
        sessionId,
        chatId,
      });
      if (revision !== capsRevision.current) return;
      const activeProviderId = activeModels?.active_llm?.provider_id;
      const activeModelId = activeModels?.active_llm?.model;
      if (!activeProviderId || !activeModelId) {
        updateCapsIfChanged(noCaps);
        return;
      }
      const model = await providerApi.previewModelInfo(
        activeProviderId,
        activeModelId,
      );
      if (revision !== capsRevision.current) return;
      updateCapsIfChanged({
        supportsMultimodal: Boolean(
          model?.supports_multimodal ||
            model?.supports_image ||
            model?.supports_video,
        ),
        supportsImage: model?.supports_image ?? false,
        supportsVideo: model?.supports_video ?? false,
      });
    } catch {
      if (revision === capsRevision.current) updateCapsIfChanged(noCaps);
    }
  }, [
    selectedAgent,
    sessionId,
    chatId,
    updateCapsIfChanged,
    usesQwenPawBackend,
  ]);

  // Fetch caps on mount and whenever refreshKey changes
  useEffect(() => {
    void fetchMultimodalCaps();
    return () => {
      capsRevision.current += 1;
    };
  }, [fetchMultimodalCaps, refreshKey]);

  // Re-sync caps only when navigating FROM a non-chat page back to chat.
  const prevChatPathRef = useRef(locationPathname);
  useEffect(() => {
    const prev = prevChatPathRef.current;
    prevChatPathRef.current = locationPathname;
    const wasOutsideChat = !prev.startsWith("/chat");
    const isNowInChat = locationPathname.startsWith("/chat");
    if (wasOutsideChat && isNowInChat) {
      fetchMultimodalCaps();
    }
  }, [locationPathname, fetchMultimodalCaps]);

  return { multimodalCaps, fetchMultimodalCaps };
}

function RuntimeLoadingBridge({
  bridgeRef,
  onLoadingChange,
  sessionAdapter,
  sessionId,
  agentTransition,
}: {
  bridgeRef: { current: RuntimeLoadingBridgeApi | null };
  onLoadingChange?: (loading: boolean | string) => void;
  sessionAdapter: ReturnType<typeof createSdkSessionAdapter>;
  sessionId?: string;
  agentTransition: boolean;
}) {
  // Observe readiness inside the SDK subtree. Replacing options when a load
  // settles can restart SDK loading before it commits the received history.
  useSyncExternalStore(sessionAdapter.subscribe, sessionAdapter.getSnapshot);
  const disabled = agentTransition || !sessionAdapter.isReady(sessionId);
  const { i18n } = useTranslation();
  const setSdkLocale = useChatAnywhereI18n((value) => value.setLocale);
  useEffect(() => {
    if (typeof setSdkLocale === "function") {
      setSdkLocale(i18n.language.startsWith("zh") ? "cn" : "en");
    }
  }, [i18n.language, setSdkLocale]);
  const setDisabled = useChatAnywhereInput((value) => value.setDisabled);
  const setSessionDisabled = useChatAnywhereInput(
    (value) => value.setSessionDisabled,
  );
  const { currentSessionId } = useChatAnywhereSessionsState();
  useEffect(() => {
    // Route readiness belongs to the target Chat, not the SDK's previous
    // active session while its controlled selection is still catching up.
    if (sessionId) setSessionDisabled?.(sessionId, disabled);
    else if (!currentSessionId) setDisabled?.(disabled);
  }, [sessionId, currentSessionId, disabled, setDisabled, setSessionDisabled]);
  const { loading, setLoading, getLoading, setSessionLoading } =
    useChatAnywhereInput(
      (value) =>
        ({
          loading: value.loading,
          setLoading: value.setLoading,
          getLoading: value.getLoading,
          setSessionLoading: value.setSessionLoading,
        }) as { loading: boolean | string } & RuntimeLoadingBridgeApi,
    );

  useEffect(() => {
    if (!setLoading || !getLoading) {
      bridgeRef.current = null;
      return;
    }

    bridgeRef.current = {
      setLoading,
      getLoading,
      setSessionLoading,
    };

    return () => {
      if (bridgeRef.current?.setLoading === setLoading) {
        bridgeRef.current = null;
      }
    };
  }, [getLoading, setLoading, setSessionLoading, bridgeRef]);

  useEffect(() => {
    onLoadingChange?.(loading ?? false);
  }, [loading, onLoadingChange]);

  return null;
}

const timestampStyle: React.CSSProperties = {
  fontSize: 12,
  color: "var(--app-text-quaternary)",
  whiteSpace: "nowrap",
};

/**
 * Temporary local session ids (created before the first message is sent) are
 * not real backend sessions and must never be used for URL restore, session
 * preference, or persistence.
 */
const isLocalTimestampId = (id: string | null | undefined): boolean =>
  !!id && /^\d+-[a-z0-9]+$/.test(id);

// Registry snapshots can change when unrelated plugins register. Keep existing
// component types stable for the lifetime of the registered renderer itself.
const pluginRendererWrappers = new WeakMap<object, Map<string, unknown>>();
const wrapPluginRenderer = <Props extends object>(
  pluginId: string,
  toolName: string,
  FC: React.FC<Props>,
) => {
  let wrappers = pluginRendererWrappers.get(FC);
  if (!wrappers) {
    wrappers = new Map();
    pluginRendererWrappers.set(FC, wrappers);
  }
  const key = JSON.stringify([pluginId, toolName]);
  const cached = wrappers.get(key) as React.FC<Props> | undefined;
  if (cached) return cached;
  const Wrapped: React.FC<Props> = (props) => (
    <PluginSlotBoundary
      slot={`customToolRender:${toolName}`}
      pluginId={pluginId}
    >
      <FC {...props} />
    </PluginSlotBoundary>
  );
  wrappers.set(key, Wrapped);
  return Wrapped;
};

export default function ChatPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    isDark,
    previewTheme: customTheme = {},
    interfaceStyle = "classic",
    pageStyle = "classic",
  } = useTheme();
  const previewTheme = useMemo(
    () => getInterfaceTheme(customTheme, interfaceStyle),
    [customTheme, interfaceStyle],
  );
  const selectedAgent = useAgentStore((state) => state.selectedAgent);
  const agents = useAgentStore((state) => state.agents);
  // useLocation().pathname is already basename-relative. React Router
  // strips the basename before exposing it (Desktop `/console/chat/<id>`
  // is `/chat/<id>` here). Do not strip again: a basename of `/chat`
  // would erase the session id. Raw window.location stays in hostSdk.
  const routeChatId = useMemo(
    () => getSessionIdFromPath(location.pathname),
    [location.pathname],
  );
  const approvalRequestId = useMemo(
    () => new URLSearchParams(location.search).get("approval"),
    [location.search],
  );
  const routeAgentId = useMemo(
    () => new URLSearchParams(location.search).get("agent")?.trim(),
    [location.search],
  );
  const prevSelectedAgentRef = useRef(selectedAgent);
  const [agentTransitionTarget, setAgentTransitionTarget] = useState<{
    originKey: string;
    agentId: string;
    chatId?: string;
  } | null>(null);
  const isAgentTransition =
    prevSelectedAgentRef.current !== selectedAgent ||
    agentTransitionTarget !== null;
  const routeResolution = useChatRouteResolution(
    isAgentTransition ? undefined : routeChatId,
    selectedAgent,
    routeAgentId || selectedAgent,
  );
  const { agentSwitchTarget, retry: retryRouteResolution } = routeResolution;
  const isSessionTransition = isAgentTransition || routeResolution.blocked;

  useEffect(() => {
    const error = routeResolution.error;
    if (
      !approvalRequestId ||
      !(error instanceof ApiError) ||
      ![404, 409].includes(error.status)
    ) {
      return;
    }
    navigate("/inbox?tab=approvals", { replace: true });
  }, [approvalRequestId, navigate, routeResolution.error]);

  const isAgentTransitionRef = useRef(isAgentTransition);
  isAgentTransitionRef.current = isAgentTransition;
  // All host consumers, including Files and loop hooks, must wait for the
  // target Agent's route. The raw URL still belongs to the previous Agent.
  const isSessionTransitionRef = useRef(isSessionTransition);
  isSessionTransitionRef.current = isSessionTransition;
  const chatId =
    isSessionTransition || routeChatId === "new" ? undefined : routeChatId;
  const prefillText = useSessionListStore((state) =>
    findSessionPrefillText(state.sessions, chatId, state.resolvedRouteSession),
  );
  // The explicit /chat route is a fresh draft, even if history remembers an
  // older active Chat. Storage identity must follow the same route as the SDK.
  const [approvalContainer, setApprovalContainer] =
    useState<HTMLDivElement | null>(null);
  const [approvalHost] = useState(() => document.createElement("div"));
  const expertMode = useExpertChatMode(location.search);
  const expertSidebarTarget = useContext(ExpertChatSidebarTarget);
  const expertWorkspace = useExpertChatWorkspace(
    expertMode,
    routeChatId,
    sessionApi.prefetchListedHistory,
  );
  const expertMembers = expertWorkspace.activeGroupMemberIds;
  const expertHistoryKind = expertWorkspace.activeHistoryKind;
  const expertInputPending =
    expertWorkspace.navigating || !expertWorkspace.ready;
  const expertHeading = expertMode
    ? expertWorkspace.activeConversationTitle
    : undefined;
  const queueSessionId = chatId ?? "new";
  const queueKey = getQueueKey(selectedAgent, queueSessionId);
  const transformHistorySessionRef =
    useRef<
      (
        id: string,
        session: IAgentScopeRuntimeWebUISession,
        disconnectedWriter?: PendingHistoryWriter,
        directory?: boolean,
      ) => IAgentScopeRuntimeWebUISession
    >();
  const topicDraft = expertWorkspace.draft;
  const allocateTopic = expertWorkspace.allocateTopic;
  const sdkSessionAdapter = useMemo(
    () =>
      createSdkSessionAdapter(
        sessionApi.bindToOwner(),
        (id, session) => {
          // SDK 1.2 only clears hydrated idle state when its own queue is enabled.
          // CoPaw owns the queue: clear the loaded Chat's cached connection state
          // before readiness wakes its sender. Never clear another Chat's stream.
          if (session && !session.generating) {
            runtimeLoadingBridgeRef.current?.setSessionLoading?.(id, false);
          }
        },
        (id, session) =>
          session
            ? transformHistorySessionRef.current?.(id, session) ?? session
            : session,
      ),
    [selectedAgent],
  );
  const sdkSessionApi = useMemo(
    () =>
      allocateTopic
        ? sdkSessionAdapter.withSessionCreator(
            sessionApi.bindToOwner(allocateTopic).createSession,
          )
        : sdkSessionAdapter.api,
    [sdkSessionAdapter, allocateTopic],
  );
  const { enabled: terminalEnabled, confirmed: terminalCapabilityConfirmed } =
    useTerminalEnabled();
  const backendChatId = resolveBackendChatId(chatId);
  const decisionScope = `${selectedAgent}:${queueSessionId}:${
    backendChatId ?? ""
  }`;
  const [decisionAvailability, setDecisionAvailability] = useState<{
    scope: string;
    configured: boolean | undefined;
  }>();
  const decisionModelConfigured =
    decisionAvailability?.scope === decisionScope
      ? decisionAvailability.configured
      : undefined;
  const handleDecisionConfiguredChange = useCallback(
    (configured: boolean | undefined) => {
      setDecisionAvailability({ scope: decisionScope, configured });
    },
    [decisionScope],
  );
  useEffect(() => {
    sessionApi.setVisibleSession(
      queueSessionId === "new" ? null : queueSessionId,
    );
    if (backendChatId)
      void sessionApi.getSession(queueSessionId).catch(() => undefined);
  }, [selectedAgent, queueSessionId, backendChatId]);

  const pendingProjectDir = backendChatId
    ? undefined
    : getPendingProjectDirectory(selectedAgent, queueSessionId) ?? undefined;
  const sessionScope = useMemo<
    Extract<FilesWorkspaceScope, { kind: "session" }>
  >(() => {
    // Preserve explicit invalidation when the surrounding owner or registry changes.
    void queueKey;
    return {
      kind: "session",
      agentId: selectedAgent,
      sessionId: queueSessionId,
      chatId: backendChatId,
      projectDirOverride: pendingProjectDir,
    };
  }, [
    backendChatId,
    pendingProjectDir,
    queueSessionId,
    selectedAgent,
    queueKey,
  ]);
  const currentSessionFilesScopeKey = sessionFilesScopeKey(
    selectedAgent,
    queueSessionId,
  );
  const terminalOpen = useSessionTerminalOpen(currentSessionFilesScopeKey);
  const setTerminalOpen = useCallback(
    (open: boolean) =>
      useTerminalSurfaceStore
        .getState()
        .setSessionOpen(currentSessionFilesScopeKey, open),
    [currentSessionFilesScopeKey],
  );
  useEffect(() => {
    if (terminalCapabilityConfirmed && !terminalEnabled) {
      setTerminalOpen(false);
    }
  }, [terminalCapabilityConfirmed, terminalEnabled, setTerminalOpen]);
  const dispatchFilesDrawer = useCallback(
    (event: FilesDrawerEvent) => {
      useFilesSurfaceStore
        .getState()
        .dispatchSession(currentSessionFilesScopeKey, event);
    },
    [currentSessionFilesScopeKey],
  );
  const toggleFilesWorkspace = useCallback(
    (trigger: HTMLElement) => {
      const current = useFilesSurfaceStore.getState().sessionDrawers[
        currentSessionFilesScopeKey
      ] ?? { kind: "closed" as const };
      dispatchFilesDrawer(headerWorkspaceToggleEvent(current, trigger));
    },
    [currentSessionFilesScopeKey, dispatchFilesDrawer],
  );
  useEffect(() => {
    const toggle = (event: Event) => {
      if (!isChatActiveRef.current) return;
      const trigger = (event as CustomEvent<{ trigger?: HTMLElement }>).detail
        ?.trigger;
      if (trigger instanceof HTMLElement) toggleFilesWorkspace(trigger);
    };
    window.addEventListener("qwenpaw:toggle-files-workspace", toggle);
    return () =>
      window.removeEventListener("qwenpaw:toggle-files-workspace", toggle);
  }, [toggleFilesWorkspace]);
  const loopAvailableModes = useLoopStore((state) => state.availableModes);
  const { message } = useAppMessage();
  const saveExpertTopic = () => {
    if (!allocateTopic || isSessionTransition) return;
    void sdkSessionApi
      .createSession({})
      .then((result) => {
        if (!Array.isArray(result))
          sessionApi.activateCreatedSession(result.session.id);
      })
      .catch((error) => {
        if (error?.name !== "AbortError") message.error(String(error));
      });
  };

  useEffect(() => {
    const openPreview = (event: Event) => {
      if (!isChatActiveRef.current) return;
      const customEvent = event as CustomEvent<OpenFilePreviewDetail>;
      if (
        !customEvent.detail?.target ||
        !fileRequestMatchesScope(
          customEvent.detail,
          sessionScope,
          sessionApi.getSessionIdentity(
            sessionScope.chatId || sessionScope.sessionId,
          ).sessionId,
        )
      )
        return;
      dispatchFilesDrawer({
        type: "OPEN_PREVIEW",
        target: customEvent.detail.target,
        trigger: customEvent.detail.trigger ?? null,
        ...(customEvent.detail.presentation
          ? { presentation: customEvent.detail.presentation }
          : {}),
      });
    };
    window.addEventListener("qwenpaw:open-file-preview", openPreview);
    return () =>
      window.removeEventListener("qwenpaw:open-file-preview", openPreview);
  }, [dispatchFilesDrawer, sessionScope]);

  const handleInternalFileLink = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const element = event.target;
      if (!(element instanceof Element)) return;
      const anchor = element.closest<HTMLAnchorElement>("a[href]");
      if (!anchor) return;
      if (anchor.hasAttribute("data-file-reference")) return;
      const target = parseInternalFileLink(anchor.getAttribute("href") ?? "");
      if (!target) return;
      event.preventDefault();
      event.stopPropagation();
      dispatchFilesDrawer({
        type: "OPEN_PREVIEW",
        target,
        trigger: anchor,
      });
    },
    [dispatchFilesDrawer],
  );

  const [isWideMode, setIsWideMode] = useState(getChatWideModePreference);

  useEffect(() => {
    const syncWideMode = () => {
      setIsWideMode(getChatWideModePreference());
    };

    window.addEventListener(CHAT_WIDE_MODE_CHANGE_EVENT, syncWideMode);
    return () => {
      window.removeEventListener(CHAT_WIDE_MODE_CHANGE_EVENT, syncWideMode);
    };
  }, []);

  const [showModelPrompt, setShowModelPrompt] = useState(false);
  const [rateLimitAlternatives, setRateLimitAlternatives] = useState<
    Array<{
      provider_id: string;
      provider_name: string;
      model_id: string;
      model_name: string;
    }>
  >([]);
  const selectedAgentInfo = agents.find((agent) => agent.id === selectedAgent);
  const selectedAgentDisplayName = getAgentDisplayName(
    selectedAgentInfo ?? { id: selectedAgent, name: "" },
    t,
  );
  const expertHeaderTitle = topicDraft
    ? expertHeading || selectedAgentDisplayName
    : routeChatId === "new" ||
      (!routeChatId && location.state?.draftView === "new-task")
    ? t("chat.newTask")
    : !routeChatId
    ? t("sidebar.dualSidebar.home", "Home")
    : isSessionTransition || expertInputPending
    ? t("chat.openingConversationShort")
    : expertHeading || selectedAgentDisplayName;
  const expertHeaderContext =
    !chatId && !topicDraft ? selectedAgentDisplayName : undefined;
  const selectedAgentBackend = selectedAgentInfo?.backend ?? "qwenpaw";
  const backendCapabilities = useBackendCapabilities(selectedAgentInfo);
  const usesQwenPawBackend = requiresQwenPawModel(selectedAgentBackend);
  // An Advisor conversation runs two models, so its pill shows the pair.
  const advisorConversation = useIsAdvisorConversation();
  const projectSettings = useProjectSessionPreferences(
    selectedAgent,
    queueSessionId,
    queueKey,
    usesQwenPawBackend && !advisorConversation && !isSessionTransition,
    queueSessionId === "new" ? location.key : undefined,
  );
  useAdvisorDecisionAvailability({
    active: usesQwenPawBackend && advisorConversation && !isSessionTransition,
    agentId: selectedAgent,
    sessionId: queueSessionId,
    chatId: backendChatId,
    onChange: handleDecisionConfiguredChange,
  });
  const backendCommands = useMemo(
    () => backendCapabilities?.commands ?? [],
    [backendCapabilities?.commands],
  );
  const approvalPresets = useMemo(
    () => backendCapabilities?.approval_presets ?? [],
    [backendCapabilities?.approval_presets],
  );
  const supportsAttachments = supportsAgentAttachments(
    selectedAgentBackend,
    backendCapabilities,
  );
  const { toolRenderConfig } = usePlugins();
  const extScalar = useChatScalarSnapshot();
  const extLists = useChatListSnapshot();
  // Renderer functions are React component types. Recreating them for sender,
  // ownership or route updates remounts plugin cards and restarts their work.
  const pluginToolRenderers = useMemo(() => {
    const pluginToolRenderers: Record<string, ChatToolRendererItem["render"]> =
      {};
    for (const e of extLists[ChatList.customToolRender]) {
      pluginToolRenderers[e.item.toolName] = wrapPluginRenderer(
        e.pluginId,
        e.item.toolName,
        e.item.render,
      );
    }
    return pluginToolRenderers;
  }, [extLists[ChatList.customToolRender]]);
  const pluginCards = useMemo(() => {
    const pluginCards: Record<string, ChatCardItem["render"]> = {};
    for (const e of extLists[ChatList.cards]) {
      pluginCards[e.item.cardName] = wrapPluginRenderer(
        e.pluginId,
        e.item.cardName,
        e.item.render,
      );
    }

    return pluginCards;
  }, [extLists[ChatList.cards]]);
  const customToolRenderConfig = useMemo(
    () => withGenericFallback({ ...toolRenderConfig, ...pluginToolRenderers }),
    [toolRenderConfig, pluginToolRenderers],
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const retrySession = useCallback(() => {
    retryRouteResolution();
    setRefreshKey((version) => version + 1);
  }, [retryRouteResolution]);
  const chatRef = useRef<IAgentScopeRuntimeWebUIRef>(null);
  const sessionModelControl = useRef<SessionModelControl>(null);
  const activeRunSyncRef = useRef(createActiveRunSync("", null));
  const applyRefreshedHistory = useCallback(
    (
      sessionId: string,
      session: IAgentScopeRuntimeWebUISession,
      disconnectedWriter?: PendingHistoryWriter,
    ) => {
      const sdk = chatRef.current?.messages;
      if (!sdk) return;
      const previous = sdk.getSessionMessages(sessionId);
      const preparing = Boolean(
        runtimeLoadingBridgeRef.current?.getLoading?.(),
      );
      if (preparing) captureResumedTurn(previous, queueVisitRef.current);
      // The SDK allocates its request and response before invoking fetch.
      // Keep that short preparation window intact until capture is possible.
      if (hasUncapturedLiveTurn(previous, preparing)) return;
      const sync = activeRunSyncRef.current;
      const last = session.messages[session.messages.length - 1];
      sync.disconnected = disconnectedWriter?.receipt
        ? {
            writer: disconnectedWriter,
            revision: runSyncRevisionRef.current,
            latest: last && responseTurnId(last),
          }
        : undefined;
      const history =
        transformHistorySessionRef.current?.(
          sessionId,
          session,
          disconnectedWriter,
        )?.messages ??
        reconcileHistorySnapshot(
          previous,
          session.messages,
          true,
          disconnectedWriter,
        );
      sdk.setSessionMessages(sessionId, history);
      return history;
    },
    [],
  );
  const runtimeLoadingBridgeRef = useRef<RuntimeLoadingBridgeApi | null>(null);
  const headlineStreamFilterRef = useRef<HeadlineStreamFilterState>(
    createHeadlineFilterState(),
  );
  const pendingFallbackEventsRef = useRef<ModelFallbackEvent[]>([]);
  const pendingFallbackEventKeysRef = useRef<Set<string>>(new Set());
  const pendingMediaOmittedRef = useRef<MediaOmittedNotice | null>(null);
  // Use sessionApi.lastActiveChatId when available to avoid "new" collision
  const queueSessionIdRef = useRef(queueSessionId);
  queueSessionIdRef.current = queueSessionId;
  const queueKeyRef = useRef(queueKey);
  queueKeyRef.current = queueKey;
  // A -> new -> A is a new visit even when its queue key is identical. Late
  // async completions from the first visit must not replace the new timer.
  const queueVisit = useMemo(
    () => ({
      expansion: createExpansionState(),
      key: queueKey,
      agentId: selectedAgent,
      sessionId: queueSessionId,
    }),
    [queueKey, selectedAgent, queueSessionId],
  );
  const queueVisitRef = useRef(queueVisit);
  queueVisitRef.current = queueVisit;
  const {
    begin: beginAdmission,
    isPending: isAdmissionPending,
    inputKey,
  } = useSubmissionAdmission();
  const queueExecutionScopeRef = useRef(new AbortController());
  useEffect(() => {
    const controller = new AbortController();
    queueExecutionScopeRef.current = controller;
    return () => controller.abort();
  }, [queueSessionId, selectedAgent, queueKey]);
  const messageQueue =
    useMessageQueueStore((s) => s.queues[queueKey]) ?? EMPTY_QUEUE;
  const messageQueueRef = useRef(messageQueue);
  messageQueueRef.current = messageQueue;
  const autoSendTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueRunState = useMessageQueueStore((s) => s.runStates[queueKey]);

  const sessionApprovalLevelRef = useRef<ToolExecutionLevel | null>(null);
  const backendControlsRef = useRef<Record<string, unknown>>({});
  const runningConfigApprovalLevel = useAgentRunningConfigApprovalLevel();
  const captureRequestContext = useCallback(
    (
      context?: Record<string, unknown>,
      text?: string,
      modes?: AgentMentionModesSnapshot,
      originalText = text,
    ) => ({
      ...context,
      ...(text !== undefined
        ? captureExpertGroupMentionContext(
            text,
            agents,
            (agent) => getAgentDisplayName(agent, t),
            context,
            modes,
            expertMembers,
            originalText,
          )
        : {}),
      ...(usesQwenPawBackend
        ? {
            approval_level:
              sessionApprovalLevelRef.current ?? runningConfigApprovalLevel,
          }
        : Object.keys(backendControlsRef.current).length > 0
        ? { backend_controls: { ...backendControlsRef.current } }
        : {}),
    }),
    [usesQwenPawBackend, runningConfigApprovalLevel, agents, t, expertMembers],
  );

  // Track pending attachments for queue support
  const pendingFileListRef = useRef<
    {
      uid: string;
      name: string;
      url: string;
      thumbUrl?: string;
      type?: string;
      size?: number;
    }[]
  >([]);

  // Build SDK fileList from QueueItem.attachments
  // SDK reads file.response.url for image_url / file_url (see AgentScopeRuntimeRequestBuilder)
  const buildFileList = useCallback(
    (item: {
      attachments?: {
        url: string;
        name?: string;
        type?: string;
        size?: number;
      }[];
    }) => {
      if (!item.attachments || item.attachments.length === 0) return undefined;
      return item.attachments.map((a) => ({
        uid: a.url,
        name: a.name ?? "file",
        url: a.url,
        thumbUrl: a.type?.startsWith("image/") ? a.url : undefined,
        status: "done" as const,
        response: { url: a.url },
        size: a.size,
        type: a.type,
      }));
    },
    [],
  );

  const [historyViewActive, setHistoryViewActive] = useState(false);
  const latestViewRef = useRef(false);
  const pendingLatestScrollRef = useRef<string>();
  const restoreLatestHistory = useCallback((scrollToBottom = false): void => {
    const visibleSessionId = chatIdRef.current;
    if (!visibleSessionId) return;
    const root = chatMessagesAreaRef.current;
    if (scrollToBottom) historyLoadAbortRef.current?.abort();
    if (!historyMessageWindow.getSnapshot()) {
      // SDK reading is already preserved by its viewport controller. Keep
      // terminal snapshots in this outlet without changing its scroll intent.
      latestViewRef.current = true;
      const scroll = scrollToBottom && root && getMessageScroller(root);
      if (scroll) scrollMessageListToLatest(scroll);
      return;
    }
    const historyScroll = root?.querySelector<HTMLElement>(
      '[data-history-message-window="true"]',
    );
    if (
      !scrollToBottom &&
      (!historyScroll ||
        distanceFromBottom(historyScroll) > BOTTOM_THRESHOLD_PX ||
        historyMessageWindow.getSnapshot()?.loading ||
        (historyMessageWindow.getSnapshot()?.canLoadNewer ??
          sessionApi.isBrowsingHistory(visibleSessionId)))
    ) {
      // A queued/new run must not replace the history the reader is viewing.
      historyMessageWindow.setReturnToLatest(visibleSessionId, () =>
        restoreLatestHistory(true),
      );
      return;
    }
    latestViewRef.current = true;
    const scroller = root && getMessageScroller(root);
    if (scroller?.className.includes("bubble-list-order-desc")) {
      // Both explicit return and an already-following send enter latest.
      // Release the old SDK anchor before replacing its children.
      scroller.dispatchEvent(new Event(SCROLL_TO_LATEST_EVENT));
      scroller.scrollTop = 0;
    }
    const latest = sessionApi.showLatestHistory(visibleSessionId);
    const previous =
      chatRef.current?.messages.getSessionMessages(visibleSessionId) ?? [];

    pendingLatestScrollRef.current = visibleSessionId;
    historyLoadAbortRef.current?.abort();
    // The portal and the SDK CSS visibility must change in the same commit.
    flushSync(() => {
      setHistoryViewActive(false);
      historyMessageWindow.end(visibleSessionId);
      chatRef.current?.messages.setSessionMessages(
        visibleSessionId,
        reconcileHistorySnapshot(previous, latest ?? [], false),
      );
    });
  }, []);

  /**
   * Execute one CoPaw-owned queue item through the SDK Run pipeline.
   * CoPaw keeps ordering/persistence/Web Locks; the SDK owns message creation,
   * request acceptance, SSE parsing and the mounted component lifecycle.
   */
  const [editHistoryRefresh, setEditHistoryRefresh] = useState<{
    queueKey: string;
  } | null>(null);
  const executeQueuedItem = useCallback(
    async (item: QueueItem, allowPaused = false): Promise<boolean> => {
      if (!MESSAGE_QUEUE_ENABLED) return false;
      const signal = queueExecutionScopeRef.current.signal;
      const canSend = () =>
        !signal.aborted &&
        isChatActiveRef.current &&
        isOwnerRef.current &&
        queueKeyRef.current === queueKey &&
        sdkSessionAdapter.isReady(chatIdRef.current) &&
        (item.agentId || selectedAgent) === selectedAgent;
      if (!canSend()) return false;
      const locateQueue = () =>
        findQueueItemSessionId(
          useMessageQueueStore.getState().queues,
          item.id,
          queueKey,
        );
      const initialQueueId = locateQueue();
      const execution = chatRef.current?.execution;
      if (
        !initialQueueId ||
        !execution ||
        useMessageQueueStore
          .getState()
          .getQueue(initialQueueId)
          .some((entry) => entry.status === "steering")
      )
        return false;

      const agentId = item.agentId || selectedAgent;
      const runtimeSessionId =
        item.backendSessionId ||
        (queueSessionId !== "new"
          ? sessionApi.getBackendSessionId(queueSessionId)
          : undefined);
      const userId = item.userId || DEFAULT_USER_ID;
      const channel = item.channel || DEFAULT_CHANNEL;

      try {
        // SDK loading is local connection state. Stop/disconnect can clear it
        // while the backend is still producing the previous turn.
        if (
          queueSessionId !== "new" &&
          !sessionApi.isUnresolvedLocalSession(queueSessionId)
        ) {
          const idle = await waitForChatIdle(
            sessionApi.getRealIdForSession(queueSessionId) || queueSessionId,
            signal,
            agentId,
            queueKey,
          );
          if (!idle) return false;
          // A retry may already have a durable receipt. Reconcile the visible
          // history as well as the queue before creating another SDK request
          // card.
          if (canSend() && (item.retryCount > 0 || !locateQueue())) {
            const recovered = await sessionApi.refreshSession(
              queueSessionId,
              signal,
            );
            if (!canSend() || !recovered || recovered.generating) return false;
            applyRefreshedHistory(queueSessionId, recovered);
            if (!locateQueue()) return true;
          }
        }
        const store = useMessageQueueStore.getState();
        const freshQueueId = locateQueue();
        if (!canSend() || !freshQueueId) return false;
        const freshQueue = store.getQueue(freshQueueId);
        const freshItem = freshQueue.find((entry) => entry.id === item.id);
        const runState = store.getRunState(freshQueueId);
        if (
          // A receipt anywhere in this queue must settle before a new turn
          // can overtake it, including after reconnecting to an idle backend.
          freshQueue.some((entry) => entry.status === "steering") ||
          !freshItem ||
          freshItem.status !== "pending" ||
          runState === "error" ||
          (!allowPaused && runState === "paused")
        )
          return false;
        item = freshItem;
        store.setCurrentSendingId(item.id);
        store.setItemStatus(freshQueueId, item.id, "sending");
        const accepted = await awaitQueueAcceptance(
          execution.execute(
            {
              query: beginLoopModeSubmission(item.text),
              fileList: buildFileList(item),
              session_id: runtimeSessionId,
              user_id: userId,
              channel,
              agent_id: agentId,
              biz_params: item.bizParams,
              context: buildChatSubmissionContext(
                getQueuedAgentMentionContext(item),
                { sessionId: runtimeSessionId, userId, channel },
                agentId,
              ),
            },
            {
              source: "host-queue",
              clientRequestId: item.clientMessageId ?? item.id,
              sessionId: queueSessionId === "new" ? undefined : queueSessionId,
            },
          ),
          signal,
        );

        const currentQueueId = locateQueue();
        if (accepted.accepted) {
          if (currentQueueId) {
            useMessageQueueStore.getState().remove(currentQueueId, item.id);
          }
          if (isHistoryReplacement(item)) {
            setEditHistoryRefresh({
              queueKey,
            });
          }
          return true;
        }

        if (currentQueueId) {
          useMessageQueueStore
            .getState()
            .setItemStatus(
              currentQueueId,
              item.id,
              "failed",
              accepted.error instanceof Error
                ? accepted.error.message
                : i18n.t("chat.queue.sendFailed"),
            );
        }
      } catch (error) {
        // The old SDK Run may stay disconnected indefinitely after switching
        // Agents. Release its Web Lock now; the next owner reconciles the
        // persisted sending marker against backend receipts before retrying.
        if (signal.aborted) return false;
        const currentQueueId = locateQueue();
        if (currentQueueId) {
          useMessageQueueStore
            .getState()
            .setItemStatus(
              currentQueueId,
              item.id,
              "failed",
              error instanceof Error
                ? error.message
                : i18n.t("chat.queue.sendFailed"),
            );
        }
      } finally {
        const store = useMessageQueueStore.getState();
        if (store.currentSendingId === item.id) store.setCurrentSendingId(null);
      }
      return false;
    },
    [
      applyRefreshedHistory,
      buildFileList,
      i18n,
      queueSessionId,
      selectedAgent,
      queueKey,
      sdkSessionAdapter,
    ],
  );

  // Single-tab ownership: only one tab per conversation may send. Other tabs
  // are queue-only (input is enqueued instead of submitted). The owner is
  // determined by an exclusive Web Lock keyed by sessionId; when the owner
  // tab closes, another tab acquires the lock and becomes the owner.
  const [ownership, setOwnership] = useState({
    visit: queueVisit,
    owner: false,
    resolved: false,
  });
  // A new route cannot inherit the previous Chat's queue-only/owner state,
  // even for the render before the ownership effect resets it.
  const isOwner = ownership.visit === queueVisit && ownership.owner;
  const ownershipResolved =
    ownership.visit === queueVisit && ownership.resolved;
  const isOwnerRef = useRef(false);
  isOwnerRef.current = isOwner;
  useEffect(() => {
    setOwnership({ visit: queueVisit, owner: false, resolved: false });
    const ctrl = new AbortController();
    let requested = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    const acquireWhenReady = () => {
      // A URL may still refer to a different Agent's Chat, especially after
      // a switch/reload. An unloaded or rejected session cannot own its queue.
      if (
        requested ||
        ctrl.signal.aborted ||
        isSessionTransition ||
        !sdkSessionAdapter.isReady(chatId)
      )
        return;
      requested = true;
      void recoverLegacyDraftQueue(queueKey, ctrl.signal)
        .catch((error) => {
          if (!ctrl.signal.aborted)
            console.error("Unable to recover legacy chat queue", error);
        })
        .then(() => {
          if (ctrl.signal.aborted) return;
          return holdOwnershipLock(
            queueKey,
            () => {
              if (!ctrl.signal.aborted)
                setOwnership({
                  visit: queueVisit,
                  owner: true,
                  resolved: true,
                });
            },
            ctrl.signal,
          );
        })
        .catch((error) => {
          if (!ctrl.signal.aborted)
            console.error("Unable to acquire chat queue ownership", error);
        });
      // Only a valid loaded session can be classified as a queue-only tab.
      fallbackTimer = setTimeout(() => {
        if (!ctrl.signal.aborted)
          setOwnership((current) =>
            current.visit === queueVisit
              ? { ...current, resolved: true }
              : current,
          );
      }, 300);
    };
    const unsubscribe = sdkSessionAdapter.subscribe(acquireWhenReady);
    acquireWhenReady();
    return () => {
      ctrl.abort();
      unsubscribe();
      clearTimeout(fallbackTimer);
    };
  }, [chatId, queueKey, queueVisit, sdkSessionAdapter, isSessionTransition]);

  const syncLoopModeStatus = useCallback(() => {
    if (isSessionTransition) return Promise.resolve();
    const sessionReference =
      chatId ?? (queueSessionId !== "new" ? queueSessionId : undefined);
    const verifiedChatId = resolveBackendChatId(sessionReference);
    const backendSessionId = verifiedChatId
      ? sessionApi.getSessionIdentity(sessionReference).sessionId
      : "";
    return fetchActiveLoopMode({
      chatId: verifiedChatId,
      sessionId: backendSessionId,
    });
  }, [queueSessionId, chatId, isSessionTransition]);

  useEffect(() => {
    const controller = new AbortController();
    useLoopStore.getState().resetSessionMode();
    void fetchAvailableLoopModes(controller.signal);
    const verifiedChatId = resolveBackendChatId(chatId);
    if (verifiedChatId && !isSessionTransition) {
      void fetchActiveLoopMode({
        chatId: verifiedChatId,
        sessionId: sessionApi.getSessionIdentity(chatId).sessionId,
        signal: controller.signal,
      });
    }
    return () => controller.abort();
  }, [chatId, isSessionTransition, selectedAgent]);

  // Whether this tab is confirmed to be a non-owner (queue-only) tab.
  // Stays false until ownership check completes, preventing a flash of
  // the "other tab is owner" banner on every session switch.
  const isQueueOnlyTab = MESSAGE_QUEUE_ENABLED && ownershipResolved && !isOwner;
  const hasQueueItems = MESSAGE_QUEUE_ENABLED && messageQueue.length > 0;

  // Backend session id for the background-task panel (list API + store filter).
  // Listed chats already have a runtime ID. Resolve it with the route rather
  // than committing an empty panel, followed by a second SDK configuration.
  const listedRuntimeId = useMemo(() => {
    // Session mappings belong to the current Agent, even if the next
    // Agent happens to have a chat with the same display ID.
    const { sessionId } = queueVisit;
    if (!backendChatId || !sessionId || sessionId === "new") return "";
    const mapped = sessionApi.getBackendSessionId(sessionId);
    return mapped !== sessionId ||
      sessionApi.getRealIdForSession(sessionId) != null
      ? mapped
      : "";
  }, [backendChatId, queueVisit]);
  const [resolvedTaskSession, setResolvedTaskSession] = useState<{
    visit: typeof queueVisit;
    id: string;
  }>();
  const bgBackendSessionId =
    listedRuntimeId ||
    (resolvedTaskSession?.visit === queueVisit ? resolvedTaskSession.id : "");
  // Count only this session's bg tasks so other sessions don't force empty
  // sender chrome / layout padding.
  const bgTaskCount = useBackgroundTasksStore(
    (s) => selectTasksForSession(s.tasks, bgBackendSessionId).length,
  );
  const showSenderBeforeUI = isQueueOnlyTab || hasQueueItems || bgTaskCount > 0;

  // On session load / switch: prune other sessions' watchers, then rehydrate
  // still-offloaded tools from GET /tool-calls/{session_id}.
  useEffect(() => {
    if (!queueSessionId || queueSessionId === "new" || !backendChatId) {
      stopBackgroundWatchersNotInSession("");
      return;
    }

    let cancelled = false;

    const resolveBackendSessionId = async (): Promise<string> => {
      // Prefer sessionApi mapping; do not trust window.currentSessionId here —
      // it can briefly still hold the previous session after a switch.
      for (let i = 0; i < 20 && !cancelled; i++) {
        const mapped = sessionApi.getBackendSessionId(queueSessionId);
        const knownInList =
          mapped !== queueSessionId ||
          sessionApi.getRealIdForSession(queueSessionId) != null;
        if (mapped && knownInList) return mapped;
        await new Promise((r) => setTimeout(r, 250));
      }
      return sessionApi.getBackendSessionId(queueSessionId) || queueSessionId;
    };

    void (async () => {
      const backendSid = listedRuntimeId || (await resolveBackendSessionId());
      if (cancelled || !backendSid) return;
      if (!listedRuntimeId)
        setResolvedTaskSession({ visit: queueVisit, id: backendSid });
      stopBackgroundWatchersNotInSession(backendSid);
      await hydrateBackgroundTasksForSession(backendSid);
    })();

    return () => {
      cancelled = true;
    };
  }, [backendChatId, queueSessionId, queueVisit, listedRuntimeId]);

  const scheduleNextSend = useCallback(() => {
    if (!MESSAGE_QUEUE_ENABLED) return;
    if (
      queueVisitRef.current !== queueVisit ||
      queueExecutionScopeRef.current.signal.aborted
    )
      return;
    if (autoSendTimerRef.current) clearTimeout(autoSendTimerRef.current);
    autoSendTimerRef.current = setTimeout(() => {
      if (
        queueVisitRef.current !== queueVisit ||
        queueExecutionScopeRef.current.signal.aborted
      )
        return;
      autoSendTimerRef.current = null;
      if (!isChatActiveRef.current) return;
      if (chatLoadingRef.current) return;
      // Only the owner tab is allowed to actually send.
      if (!isOwnerRef.current) return;
      // Respect pause/error state — read fresh from store
      const state = useMessageQueueStore.getState().getRunState(queueKey);
      if (state === "paused" || state === "error") return;
      const q = messageQueueRef.current;
      if (q.length === 0 || q.some((item) => item.status === "steering"))
        return;
      const next = q[0];
      if (!["pending", "sending"].includes(next.status)) return;
      // Acquire the per-session send lock so concurrent tabs don't both fire
      // the same item. If another tab holds the lock, drop this attempt; the
      // cross-tab broadcast will refresh our queue and the next loading→idle
      // transition will retry.
      void withSendLock(queueKey, async () => {
        const signal = queueExecutionScopeRef.current.signal;
        if (queueKeyRef.current !== queueKey || signal.aborted) return;
        await recoverSendingQueueHead(
          sessionApi.getRealIdForSession(queueSessionId) || queueSessionId,
          signal,
          next.agentId || selectedAgent,
          queueKey,
          i18n.t("chat.queue.sendFailed"),
        );
        // Re-check: another tab may have already removed this item via
        // broadcast, or a session switch may have happened.
        const fresh = useMessageQueueStore.getState().getQueue(queueKey);
        if (
          signal.aborted ||
          queueKeyRef.current !== queueKey ||
          !isOwnerRef.current ||
          fresh.length === 0 ||
          fresh[0].status !== "pending" ||
          ["paused", "error"].includes(
            useMessageQueueStore.getState().getRunState(queueKey),
          )
        )
          return;
        await executeQueuedItem(fresh[0]);
      });
    }, 500);
  }, [
    executeQueuedItem,
    queueSessionId,
    queueKey,
    queueVisit,
    i18n,
    selectedAgent,
  ]);

  // Reload queue when switching sessions or on first mount
  const prevQueueSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!MESSAGE_QUEUE_ENABLED) return;
    const isFirstMount = prevQueueSessionIdRef.current === null;
    const isSameSession = prevQueueSessionIdRef.current === queueKey;

    if (!isFirstMount && isSameSession) return;

    // Cancel any pending auto-send from the old session
    if (autoSendTimerRef.current) {
      clearTimeout(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    prevChatLoadingRef.current = false;

    // If we just migrated "new" → queueSessionId, the in-memory store already
    // holds the authoritative items. Skip loadFromStorage which would no-op
    // (storage already has the data) but also don't double-process.
    const migratedTo = useMessageQueueStore.getState().consumeMigratedTo();
    if (migratedTo !== queueKey) {
      useMessageQueueStore.getState().loadFromStorage(queueKey);
    }

    prevQueueSessionIdRef.current = queueKey;

    // If the new session has queued items, schedule auto-send after React
    // updates messageQueueRef (next render). The 500ms delay ensures refs
    // are current and the session-switch is fully settled.
    const newQueue = useMessageQueueStore.getState().getQueue(queueKey);
    if (newQueue.length > 0) {
      scheduleNextSend();
    }
  }, [queueSessionId, scheduleNextSend, queueKey]);
  const [chatLoading, setChatLoading] = useState<boolean | string>(false);
  const chatLoadingRef = useRef<boolean | string>(false);
  chatLoadingRef.current = chatLoading;
  const queueSteering = useQueueSteering({
    chatId: backendChatId ?? undefined,
    queueKey,
    agentId: selectedAgent,
    enabled: usesQwenPawBackend && !isSessionTransition,
    isOwner,
  });
  const {
    steer: handleQueueSteer,
    steerDraft,
    activeRunId: steeringRunId,
  } = queueSteering;
  const refreshedSteeringHistory = useRef(0);
  useEffect(() => {
    if (
      ((!queueSteering.historyRevision ||
        queueSteering.historyRevision === refreshedSteeringHistory.current) &&
        editHistoryRefresh?.queueKey !== queueKey) ||
      chatLoading ||
      !isOwner ||
      !backendChatId ||
      isSessionTransition
    )
      return;
    const revision = queueSteering.historyRevision;
    const edited =
      editHistoryRefresh?.queueKey === queueKey ? editHistoryRefresh : null;
    const ctrl = new AbortController();
    void (async () => {
      const idle = await waitForChatIdle(
        backendChatId,
        ctrl.signal,
        selectedAgent,
        queueKey,
      );
      if (!idle || ctrl.signal.aborted || chatLoadingRef.current) return;
      const recovered = await sessionApi.refreshSession(
        queueSessionId,
        ctrl.signal,
      );
      if (
        ctrl.signal.aborted ||
        chatLoadingRef.current ||
        !recovered ||
        recovered.generating
      )
        return;
      applyRefreshedHistory(queueSessionId, recovered);
      refreshedSteeringHistory.current = revision;
      if (edited)
        setEditHistoryRefresh((value) => (value === edited ? null : value));
    })().catch(() => {
      /* The next normal history load also restores the instruction. */
    });
    return () => ctrl.abort();
  }, [
    applyRefreshedHistory,
    queueSteering.historyRevision,
    editHistoryRefresh,
    chatLoading,
    isOwner,
    backendChatId,
    isSessionTransition,
    selectedAgent,
    queueKey,
    queueSessionId,
  ]);
  const { submit: submitSteer, hasPending: hasPendingSteer } = useSteerSender(
    backendChatId || undefined,
    selectedAgent,
    usesQwenPawBackend && !MESSAGE_QUEUE_ENABLED,
    Boolean(chatLoading),
  );

  const prevChatLoadingRef = useRef<boolean | string>(false);
  const pendingHandoffRefreshRef = useRef<string | null>(null);
  useEffect(() => {
    if (isQueueOnlyTab) pendingHandoffRefreshRef.current = queueKey;
    if (
      !isOwner ||
      chatLoading ||
      pendingHandoffRefreshRef.current !== queueKey ||
      queueSessionId === "new"
    )
      return;
    const controller = new AbortController();
    void withSendLock(queueKey, async () => {
      const idle = await waitForChatIdle(
        sessionApi.getRealIdForSession(queueSessionId) || queueSessionId,
        controller.signal,
        selectedAgent,
        queueKey,
      );
      if (!idle) return;
      const session = await sessionApi.refreshSession(
        queueSessionId,
        controller.signal,
      );
      if (
        !session ||
        session.generating ||
        controller.signal.aborted ||
        !isOwnerRef.current ||
        chatLoadingRef.current ||
        queueSessionIdRef.current !== queueSessionId ||
        !isChatActiveRef.current
      )
        return;
      // Update only this Chat through the SDK's public message API. Do not
      // remount the input or write session selection while handing over.
      applyRefreshedHistory(queueSessionId, session);
      pendingHandoffRefreshRef.current = null;
    }).finally(() => {
      if (!controller.signal.aborted) scheduleNextSend();
    });
    return () => controller.abort();
  }, [
    applyRefreshedHistory,
    isOwner,
    isQueueOnlyTab,
    chatLoading,
    queueSessionId,
    selectedAgent,
    scheduleNextSend,
    queueKey,
  ]);
  useEffect(() => {
    const scheduleReadyQueue = () => {
      if (
        sdkSessionAdapter.isReady(chatIdRef.current) &&
        isOwnerRef.current &&
        messageQueueRef.current.length > 0
      )
        scheduleNextSend();
    };
    scheduleReadyQueue();
    return sdkSessionAdapter.subscribe(scheduleReadyQueue);
  }, [sdkSessionAdapter, scheduleNextSend]);
  const { approvals, setApprovals } = useApprovalContext();
  const [approvalRequests, setApprovalRequests] = useState<
    Map<string, ApprovalMessageData>
  >(new Map());
  const isMobile = useIsMobile();
  const [chatSkills, setChatSkills] = useState<SkillSpec[]>([]);
  const consoleSkills = useMemo(
    () => chatSkills.filter(isSkillAvailableInConsole),
    [chatSkills],
  );

  useEffect(() => {
    if (!usesQwenPawBackend) {
      setChatSkills([]);
      return;
    }
    let cancelled = false;
    skillApi
      .listSkills(selectedAgent)
      .then((skills) => {
        if (cancelled) return;
        const nextSkills = Array.isArray(skills) ? skills : [];
        setChatSkills(nextSkills);
      })
      .catch((error) => {
        console.warn("[ChatSkills] failed to load slash skills", {
          selectedAgent,
          error,
        });
        if (!cancelled) setChatSkills([]);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedAgent, usesQwenPawBackend]);

  const isChatActiveRef = useRef(false);
  const isChatRoute =
    location.pathname === "/" || location.pathname.startsWith("/chat");
  const isChatActivePage = isChatRoute && !isSessionTransition;
  isChatActiveRef.current = isChatActivePage;

  const isChatActive = useCallback(() => isChatActiveRef.current, []);
  const getWorkbenchRuntimeSessionId = useCallback(
    () =>
      queueSessionId !== "new"
        ? sessionApi.getSessionIdentity(queueSessionId).sessionId
        : undefined,
    [queueSessionId],
  );
  useWorkbenchRequests({
    scope: sessionScope,
    isActive: isChatActive,
    getRuntimeSessionId: getWorkbenchRuntimeSessionId,
    dispatch: dispatchFilesDrawer,
  });

  const [runningVisit, setRunningVisit] = useState<object | null>(null);
  const [stoppingVisit, setStoppingVisit] = useState<object | null>(null);
  const showDetachedRunStop =
    runningVisit === queueVisit && !isSessionTransition;
  const stoppingDetachedRun = stoppingVisit === queueVisit;
  const recheckRunAfterStopFailureRef = useRef<(() => void) | null>(null);
  const stopBackendRun = useCallback(async () => {
    if (
      !backendChatId ||
      queueVisitRef.current !== queueVisit ||
      !isChatActiveRef.current
    ) {
      return;
    }
    setStoppingVisit(queueVisit);
    try {
      // A disconnected run can outlive the SDK's sender loading state.
      const canceled = await chatRef.current?.execution.cancel({
        sessionId: queueSessionId,
      });
      if (canceled?.status === "failed") throw canceled.error;
      if (!canceled || canceled.status === "not-found") {
        const result = await chatApi.stopChat(backendChatId, selectedAgent);
        if (result.stopped) markTurnStopped(queueSessionId);
      }
      setRunningVisit((visit) => (visit === queueVisit ? null : visit));
    } catch (error) {
      if (queueVisitRef.current === queueVisit) {
        message.error(
          error instanceof Error
            ? error.message
            : t("chat.composer.stopFailed"),
        );
        recheckRunAfterStopFailureRef.current?.();
      }
    } finally {
      setStoppingVisit((visit) => (visit === queueVisit ? null : visit));
    }
  }, [backendChatId, message, queueSessionId, queueVisit, selectedAgent, t]);
  const notifyRecoveryExhaustedRef = useRef<(retry: () => void) => void>();
  notifyRecoveryExhaustedRef.current = (retry) => {
    message.error({
      content: (
        <>
          {t("chat.recoveryExhausted")}
          <Button type="link" size="small" onClick={retry}>
            {t("common.retry")}
          </Button>
        </>
      ),
      duration: 12,
    });
  };
  const runSyncRevisionRef = useRef(0);
  const foregroundReply = useRef<ForegroundReplyRecovery>();
  const checkUnfinishedTurnRef = useRef<() => void>();
  const [replyRecovery, setReplyRecovery] = useState<
    (ReplyRecovery & { visit: object }) | null
  >(null);

  useEffect(() => {
    if (
      !usesQwenPawBackend ||
      !backendChatId ||
      queueSessionId === "new" ||
      isSessionTransition
    ) {
      return;
    }

    const controller = new AbortController();
    let inFlight = false;
    let recheckPending = false;
    const syncKey = `${selectedAgent}:${queueSessionId}`;
    if (
      activeRunSyncRef.current.key !== syncKey ||
      activeRunSyncRef.current.visit !== queueVisit
    ) {
      activeRunSyncRef.current = createActiveRunSync(syncKey, queueVisit);
    }
    const syncState = activeRunSyncRef.current;
    let settleUntil = 0;
    let confirmed:
      | { revision: number; receipt: string; session: SavedChatSession }
      | undefined;
    const isCurrent = (revision: number) =>
      !controller.signal.aborted &&
      activeRunSyncRef.current === syncState &&
      queueVisitRef.current === syncState.visit &&
      revision === runSyncRevisionRef.current;
    const sdkLoading = () =>
      Boolean(
        runtimeLoadingBridgeRef.current?.getLoading?.() ??
          chatLoadingRef.current,
      );
    const currentMessages = () =>
      chatRef.current?.messages.getSessionMessages(queueSessionId) ?? [];
    // A missing SDK handle is normal for a direct POST, but cannot prove
    // that an arbitrary restored or queued writer has stopped.
    const localReceipt = (receipt: string | undefined) =>
      receipt &&
      foregroundReply.current?.owns(receipt, selectedAgent, queueVisit)
        ? receipt
        : undefined;
    const pendingReceipt = () =>
      localReceipt(unfinishedLocalReceipt(currentMessages()));
    const reportRecovery = (
      receipt: string,
      reason: ReplyRecovery["reason"],
    ) => {
      const messages = currentMessages();
      const bubble = messages[messages.length - 1];
      if (
        bubble?.role !== "assistant" ||
        unfinishedLocalReceipt(messages) !== receipt ||
        sdkLoading()
      ) {
        return;
      }
      if (!bubble.cards?.length) {
        // Before the first content frame the SDK has only a bare placeholder.
        // Give that same bubble a response card so it can show its recovery UI.
        chatRef.current?.messages.updateMessage(
          {
            ...bubble,
            cards: [
              {
                code: "AgentScopeRuntimeResponseCard",
                data: {
                  object: "response",
                  id: bubble.id,
                  status: "in_progress",
                  output: [],
                },
              },
            ],
          },
          queueSessionId,
        );
      }
      setReplyRecovery((previous) =>
        previous?.visit === queueVisit &&
        previous.messageId === bubble.id &&
        previous.reason === reason
          ? previous
          : {
              visit: queueVisit,
              messageId: bubble.id,
              reason,
              retry: () => {
                if (!controller.signal.aborted && pendingReceipt() === receipt)
                  void syncRun();
              },
            },
      );
    };
    const refreshMessages = async (
      revision: number,
      {
        requireIdle,
        receipt,
      }: { requireIdle?: boolean; receipt?: string } = {},
      confirmedSession?: SavedChatSession,
    ) => {
      const session =
        confirmedSession ??
        (await sessionApi.refreshSession(queueSessionId, controller.signal));
      if (!session || !isCurrent(revision)) return false;
      if (receipt && !hasSavedReply(session.messages, receipt)) {
        if (!session.generating)
          reportRecovery(receipt, "chat.replyMissingFromHistory");
        return false;
      }

      // Capture the writer *before* awaiting the SDK, which may switch
      // runs without publishing an event during the lookup.
      const candidate = requireIdle
        ? getPendingHistoryWriter(currentMessages(), queueVisit)
        : undefined;
      const activeRun = await chatRef.current?.execution.getActiveRun(
        queueSessionId,
      );
      if (
        (activeRun && activeRun.getState() !== "disconnected") ||
        (!activeRun && sdkLoading()) ||
        (requireIdle
          ? session.generating || sdkLoading()
          : syncState.resumeStartedAt !== null) ||
        (receipt && latestLocalReceipt(currentMessages()) !== receipt) ||
        !isCurrent(revision) ||
        queueSessionIdRef.current !== queueSessionId ||
        !isChatActiveRef.current
      ) {
        return false;
      }
      let disconnectedWriter: PendingHistoryWriter | undefined;
      if (candidate) {
        const current = getPendingHistoryWriter(currentMessages(), queueVisit);
        if (
          current?.owner !== candidate.owner ||
          current.turnId !== candidate.turnId ||
          current.receipt !== candidate.receipt
        )
          return false;
        if (
          activeRun?.getState() === "disconnected" ||
          (!activeRun && receipt && receipt === current.owner.receipt)
        )
          disconnectedWriter = current;
      }
      // Decide from the visible outlet after the await, before replacing
      // messages. A hidden SDK anchor does not represent the reader's intent.
      if (session.generating && historyMessageWindow.getSnapshot())
        restoreLatestHistory();
      const applied = applyRefreshedHistory(
        queueSessionId,
        session,
        disconnectedWriter,
      );
      if (applied && !hasPendingLiveTurn(applied)) setReplyRecovery(null);
      return Boolean(applied && (!requireIdle || !hasPendingLiveTurn(applied)));
    };
    const syncRun = async () => {
      if (
        inFlight ||
        syncState.awaitingHeaders ||
        controller.signal.aborted ||
        !isChatActiveRef.current
      )
        return;
      ensureExecutionSubscription();
      inFlight = true;
      const requestRevision = runSyncRevisionRef.current;
      try {
        const runStatus = await chatApi.getChatStatus(backendChatId, {
          agentId: selectedAgent,
          signal: controller.signal,
        });
        if (!isCurrent(requestRevision)) return;

        if (runStatus.status === "running") {
          confirmed = undefined;
          const firstRunningObservation = !syncState.sawRunning;
          const execution = chatRef.current?.execution;
          const activeRun = await execution?.getActiveRun(queueSessionId);
          if (!isCurrent(requestRevision)) return;
          // A terminal SDK event can precede backend cleanup. Without a
          // backend run ID, only defer briefly before trusting a fresh poll.
          if (!activeRun && performance.now() < settleUntil) return;
          settleUntil = 0;
          setRunningVisit(queueVisit);
          if (!activeRun && sdkLoading()) return;
          if (activeRun && activeRun.getState() !== "disconnected") {
            if (activeRun.getState() === "streaming")
              syncState.recovery = { attempts: 0, notified: false };
            syncState.resumeStartedAt = null;
            return;
          }
          if (syncState.recovery.attempts >= MAX_AUTO_RESUME_ATTEMPTS) {
            if (!syncState.recovery.notified) {
              const exhausted = syncState.recovery;
              exhausted.notified = true;
              notifyRecoveryExhaustedRef.current?.(() => {
                // This action belongs to one visit and one failed attachment.
                // Recheck status before resuming. Never submit a new turn.
                if (
                  !isCurrent(requestRevision) ||
                  syncState.recovery !== exhausted
                )
                  return;
                syncState.recovery = { attempts: 0, notified: false };
                syncState.resumeStartedAt = null;
                void syncRun();
              });
            }
            return;
          }
          if (syncState.resumeStartedAt !== null) {
            // A restored transport may have disconnected before subscription.
            // Give an attachment time to start, then trust its current state.
            if (
              sdkLoading() ||
              performance.now() - syncState.resumeStartedAt <
                ACTIVE_RUN_POLL_INTERVAL_MS
            ) {
              return;
            }
            syncState.resumeStartedAt = null;
          }
          if (!execution) return;
          if ((firstRunningObservation || !activeRun) && !pendingReceipt()) {
            if (!(await refreshMessages(requestRevision))) return;
          }
          if (!isCurrent(requestRevision)) return;
          syncState.sawRunning = true;
          syncState.resumeStartedAt = performance.now();
          const recovery = syncState.recovery;
          recovery.attempts += 1;
          try {
            await execution.resume({
              sessionId: queueSessionId,
              source: "direct",
            });
            if (isCurrent(requestRevision)) setReplyRecovery(null);
          } catch (error) {
            if (isCurrent(requestRevision) && syncState.recovery === recovery) {
              syncState.resumeStartedAt = null;
            }
            throw error;
          }
          return;
        }

        settleUntil = 0;
        setRunningVisit(null);
        if (runStatus.status !== "idle") return;
        if (sdkLoading()) {
          const receipt = pendingReceipt();
          if (!receipt) return;
          const saved = await foregroundReply.current?.checkIdle(
            receipt,
            selectedAgent,
            () => sessionApi.refreshSession(queueSessionId, controller.signal),
            () =>
              isCurrent(requestRevision) &&
              isChatActiveRef.current &&
              queueSessionIdRef.current === queueSessionId &&
              pendingReceipt() === receipt &&
              sdkLoading(),
          );
          if (saved && isCurrent(requestRevision)) {
            syncState.sawRunning = true;
            confirmed = { revision: requestRevision, receipt, session: saved };
          }
          return;
        }
        if (!syncState.sawRunning && !pendingReceipt()) return;
        // A successful replay may already have painted the final text while
        // persistence lags. Never replace it with an older idle snapshot.
        const receipt = localReceipt(latestLocalReceipt(currentMessages()));
        const saved =
          confirmed?.revision === requestRevision &&
          confirmed.receipt === receipt
            ? confirmed.session
            : undefined;
        confirmed = undefined;
        if (
          (await refreshMessages(
            requestRevision,
            {
              requireIdle: true,
              receipt,
            },
            saved,
          )) &&
          isCurrent(requestRevision)
        ) {
          syncState.sawRunning = false;
          syncState.resumeStartedAt = null;
          syncState.recovery = { attempts: 0, notified: false };
        }
      } catch (error) {
        if (isCurrent(requestRevision)) {
          const receipt = pendingReceipt();
          if (receipt) reportRecovery(receipt, "chat.replyCheckUnavailable");
          console.warn("Failed to synchronize active chat run", error);
        }
      } finally {
        inFlight = false;
        if (recheckPending) {
          recheckPending = false;
          void syncRun();
        }
      }
    };

    const recheck = () => {
      if (inFlight) recheckPending = true;
      else void syncRun();
    };
    checkUnfinishedTurnRef.current = () => {
      if (pendingReceipt()) recheck();
    };
    recheckRunAfterStopFailureRef.current = () => {
      runSyncRevisionRef.current += 1;
      settleUntil = 0;
      syncState.resumeStartedAt = null;
      recheck();
    };

    let subscribedTo: IAgentScopeRuntimeWebUIRef["execution"] | undefined;
    let unsubscribeExecution: (() => void) | undefined;
    const ensureExecutionSubscription = () => {
      const execution = chatRef.current?.execution;
      if (!execution || execution === subscribedTo) return;
      unsubscribeExecution?.();
      subscribedTo = execution;
      unsubscribeExecution = execution.subscribe((event) => {
        if (
          event.sessionId !== queueSessionId ||
          !isCurrent(runSyncRevisionRef.current)
        )
          return;
        // Any new writer transition invalidates an in-flight idle snapshot.
        runSyncRevisionRef.current += 1;
        if (event.state === "streaming") {
          syncState.recovery = { attempts: 0, notified: false };
          syncState.resumeStartedAt = null;
        } else if (event.state === "disconnected") {
          syncState.sawRunning = true;
          syncState.resumeStartedAt = null;
        }
        const terminal =
          event.state === "completed" ||
          event.state === "failed" ||
          event.state === "canceled";
        settleUntil = terminal ? performance.now() + ACTIVE_RUN_SETTLE_MS : 0;
        if (!terminal) return;
        syncState.resumeStartedAt = null;
        setRunningVisit((visit) => (visit === queueVisit ? null : visit));
      });
    };
    ensureExecutionSubscription();

    const retryWhenVisible = () => {
      if (!document.hidden) void syncRun();
    };
    const retryTimer = window.setInterval(
      retryWhenVisible,
      ACTIVE_RUN_POLL_INTERVAL_MS,
    );
    const observeOffline = () => {
      syncState.sawOffline = true;
    };
    const retryWhenOnline = () => {
      if (syncState.sawOffline) {
        syncState.sawOffline = false;
        syncState.recovery = { attempts: 0, notified: false };
        syncState.resumeStartedAt = null;
      }
      retryWhenVisible();
    };
    window.addEventListener("offline", observeOffline);
    window.addEventListener("online", retryWhenOnline);
    document.addEventListener("visibilitychange", retryWhenVisible);
    return () => {
      controller.abort();
      checkUnfinishedTurnRef.current = undefined;
      recheckRunAfterStopFailureRef.current = null;
      unsubscribeExecution?.();
      window.clearInterval(retryTimer);
      window.removeEventListener("offline", observeOffline);
      window.removeEventListener("online", retryWhenOnline);
      document.removeEventListener("visibilitychange", retryWhenVisible);
    };
  }, [
    applyRefreshedHistory,
    restoreLatestHistory,
    backendChatId,
    isSessionTransition,
    queueSessionId,
    queueVisit,
    selectedAgent,
    usesQwenPawBackend,
  ]);

  useLayoutEffect(() => {
    sessionApi.invalidateSessionCreation();
    return () => sessionApi.invalidateSessionCreation();
  }, [chatId, selectedAgent, isChatActivePage, allocateTopic]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !isChatActive()) return;
      const textarea = event.target;
      if (!(textarea instanceof HTMLTextAreaElement)) return;
      if (!textarea.closest('[class*="sender"]')) return;
      if (
        !textarea.value.startsWith("/") ||
        /\s/.test(textarea.value.slice(1))
      ) {
        return;
      }

      const selectedItem =
        document.querySelector(
          '[role="menuitemcheckbox"][aria-checked="true"]',
        ) || document.querySelector('[role="menuitem"][aria-current="true"]');
      if (!(selectedItem instanceof HTMLElement)) return;

      const selectedValue = selectedItem.getAttribute("data-path-key")?.trim();
      if (!selectedValue) return;

      event.preventDefault();
      event.stopPropagation();
      setTextareaValue(textarea, `/${selectedValue} `);
      textarea.focus();
    };

    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isChatActive]);

  // Consume approvals from Context and filter by current agent and session.
  // Uses a serialized key to avoid creating a new Map (and triggering
  // re-renders of the entire Chat tree) when the filtered result is identical.
  const prevApprovalKeyRef = useRef("");

  const approvalSessionId = chatId
    ? sessionApi.getSessionIdentity(chatId).sessionId || chatId
    : "";
  useEffect(() => {
    const sessionApprovals = approvals.filter((approval) =>
      isApprovalInCurrentScope(
        {
          agentId: approval.agent_id,
          ownerAgentId: approval.owner_agent_id,
          rootSessionId: approval.root_session_id,
        },
        selectedAgent,
        approvalSessionId,
        isSessionTransition,
      ),
    );

    // Build a stable key from the filtered request IDs so we can skip
    // the Map rebuild when nothing changed (avoids re-render every 2.5s poll).
    const approvalKey = sessionApprovals
      .map((a) => a.request_id)
      .sort()
      .join(",");

    if (approvalKey === prevApprovalKeyRef.current) return;
    prevApprovalKeyRef.current = approvalKey;

    const newMap = new Map<string, ApprovalMessageData>();
    for (const approval of sessionApprovals) {
      newMap.set(approval.request_id, {
        requestId: approval.request_id,
        sessionId: approval.session_id,
        rootSessionId: approval.root_session_id,
        agentId: approval.agent_id,
        ownerAgentId: approval.owner_agent_id,
        toolName: approval.tool_name,
        toolSource: approval.tool_source,
        severity: approval.severity,
        findingsCount: approval.findings_count,
        findingsSummary: approval.findings_summary,
        toolParams: approval.tool_params,
        createdAt: approval.created_at,
        timeoutSeconds: approval.timeout_seconds,
        reasoning: approval.reasoning,
        isGeneralized: approval.is_generalized,
        exactTarget: approval.exact_target,
        similarTarget: approval.similar_target,
        approvalBehavior: approval.approval_behavior,
        sourceType: approval.source_type,
      });
    }

    setApprovalRequests(newMap);
  }, [approvals, approvalSessionId, isSessionTransition, selectedAgent]);

  const approvalRenderers = useMemo(() => {
    const renderers = new Map<
      string,
      { pluginId: string; item: ChatApprovalRendererItem }
    >();
    for (const entry of extLists[ChatList.approvalRenderers]) {
      renderers.set(entry.item.sourceType, entry);
    }
    return renderers;
  }, [extLists]);

  const dismissApproval = useCallback(
    (requestId: string) => {
      setApprovals((previous) =>
        previous.filter((item) => item.request_id !== requestId),
      );
      setApprovalRequests((previous) => {
        const next = new Map(previous);
        next.delete(requestId);
        return next;
      });
    },
    [setApprovals, setApprovalRequests],
  );

  const handleApprove = useCallback(
    async (requestId: string, scope?: "exact" | "similar") => {
      const request = approvalRequests.get(requestId);
      if (!request) throw new ApiError(404, "Approval request unavailable");

      const rootSessionId = request.rootSessionId || request.sessionId;
      const currentChatId = chatIdRef.current;
      const currentRootSessionId = currentChatId
        ? sessionApi.getSessionIdentity(currentChatId).sessionId ||
          currentChatId
        : "";
      if (
        !sessionSwitch.canSubmit() ||
        !isApprovalInCurrentScope(
          {
            agentId: request.agentId,
            ownerAgentId: request.ownerAgentId,
            rootSessionId,
          },
          selectedAgentRef.current,
          currentRootSessionId,
          isSessionTransitionRef.current,
        )
      ) {
        throw new ApiError(
          409,
          "Approval request is outside the active session",
        );
      }

      await commandsApi.sendApprovalCommand(
        "approve",
        requestId,
        rootSessionId,
        undefined,
        scope,
      );
      dismissApproval(requestId);
      message.success(t("approval.approved"));
    },
    [approvalRequests, t, message, dismissApproval],
  );

  const handleDeny = useCallback(
    async (requestId: string) => {
      const request = approvalRequests.get(requestId);
      if (!request) throw new ApiError(404, "Approval request unavailable");

      // Use currentSessionId (root session) instead of request.sessionId (sub-agent session)
      const rootSessionId = request.rootSessionId || request.sessionId;
      const currentChatId = chatIdRef.current;
      const currentRootSessionId = currentChatId
        ? sessionApi.getSessionIdentity(currentChatId).sessionId ||
          currentChatId
        : "";
      if (
        !sessionSwitch.canSubmit() ||
        !isApprovalInCurrentScope(
          {
            agentId: request.agentId,
            ownerAgentId: request.ownerAgentId,
            rootSessionId,
          },
          selectedAgentRef.current,
          currentRootSessionId,
          isSessionTransitionRef.current,
        )
      ) {
        throw new ApiError(
          409,
          "Approval request is outside the active session",
        );
      }

      await commandsApi.sendApprovalCommand("deny", requestId, rootSessionId);
      dismissApproval(requestId);
      message.success(
        t(
          request.approvalBehavior === "session_app"
            ? "approval.appDenied"
            : "approval.denied",
        ),
      );
    },
    [approvalRequests, t, message, dismissApproval],
  );

  // Use custom hooks for better separation of concerns
  const isComposingRef = useIMEComposition(isChatActive);
  const { multimodalCaps, fetchMultimodalCaps } = useMultimodalCapabilities(
    refreshKey,
    location.pathname,
    isChatActive,
    selectedAgent,
    usesQwenPawBackend,
    queueSessionId,
    backendChatId,
  );

  const embeddedSideChat = isEmbeddedSideChat(location.search);
  const setLastChatId = useAgentStore((state) =>
    embeddedSideChat ? undefined : state.setLastChatId,
  );
  const getLastChatId = useAgentStore((state) => state.getLastChatId);
  const removeLastChatId = useAgentStore((state) =>
    embeddedSideChat ? undefined : state.removeLastChatId,
  );
  const setLastChatIdRef = useRef(setLastChatId);
  setLastChatIdRef.current = setLastChatId;
  const getLastChatIdRef = useRef(getLastChatId);
  getLastChatIdRef.current = getLastChatId;
  const removeLastChatIdRef = useRef(removeLastChatId);
  removeLastChatIdRef.current = removeLastChatId;
  const selectedAgentRef = useRef(selectedAgent);
  selectedAgentRef.current = selectedAgent;

  const lastSessionIdRef = useRef<string | null>(null);
  /** Tracks the stale auto-selected session ID that was skipped on init, so we can suppress its late-arriving onSessionSelected callback. */
  const staleAutoSelectedIdRef = useRef<string | null>(null);
  const chatIdRef = useRef(chatId);
  const navigateRef = useRef(navigate);
  const locationRef = useRef(location);
  locationRef.current = location;

  useEffect(() => {
    const handler = () => {
      void fetchMultimodalCaps();
    };
    window.addEventListener("model-switched", handler);
    return () => window.removeEventListener("model-switched", handler);
  }, [fetchMultimodalCaps]);

  const chatMessagesAreaRef = useRef<HTMLDivElement>(null);
  const speechButtonRef = useRef<WhisperSpeechButtonRef>(null);
  const [voiceProvider, setVoiceProvider] = useState<string | null>(null);
  useEffect(() => {
    let generation = 0;
    const refresh = () => {
      const request = ++generation;
      agentApi
        .getTranscriptionProviderType()
        .then(({ transcription_provider_type }) => {
          if (generation === request)
            setVoiceProvider(transcription_provider_type);
        })
        .catch(() => {
          if (generation === request) setVoiceProvider("disabled");
        });
    };
    setVoiceProvider(null);
    refresh();
    window.addEventListener("voice-provider-changed", refresh);
    return () => {
      generation++;
      window.removeEventListener("voice-provider-changed", refresh);
    };
  }, [selectedAgent]);

  const handleSpeechTranscription = useCallback((text: string) => {
    const textarea =
      chatMessagesAreaRef.current?.querySelector<HTMLTextAreaElement>(
        ".qwenpaw-sender textarea",
      );
    if (textarea) {
      const currentValue = textarea.value || "";
      const separator =
        !currentValue || /[\s。！？，；：]$/.test(currentValue) ? "" : " ";
      const newValue = currentValue + separator + text;
      setTextareaValue(textarea, newValue);
      textarea.focus();
    }
  }, []);

  useMessageHistoryNavigation(chatRef, isChatActive, isComposingRef, chatId);
  const linkedDraft =
    location.pathname === CHAT_BASE_PATH
      ? new URLSearchParams(location.search).get("q")
      : null;
  const {
    getSubmitScope,
    handoverComposerDraft,
    storageKey: composerDraftKey,
    onDraftChange,
    onDraftConsumed,
    readSubmissionDraft,
  } = useChatInputDraft(
    isChatActivePage && linkedDraft === null,
    selectedAgent,
    routeChatId,
    prefillText,
    topicDraft?.storageKey,
  );
  const importedDraftLocation = useRef<string>();
  useEffect(() => {
    if (
      !isChatActivePage ||
      linkedDraft === null ||
      importedDraftLocation.current === location.key
    ) {
      return;
    }
    importedDraftLocation.current = location.key;
    if (linkedDraft.trim()) rotatePendingComposer(selectedAgent, linkedDraft);

    const params = new URLSearchParams(location.search);
    params.delete("q");
    navigate(
      {
        pathname: location.pathname,
        search: params.toString(),
        hash: location.hash,
      },
      { replace: true, state: location.state },
    );
  }, [isChatActivePage, linkedDraft, location, navigate, selectedAgent]);
  const quoteDraftKey = composerDraftKey;
  const {
    draftSources: contextDraftSources,
    onRemoveSource: removeContextSource,
    removedSource: removedContextSource,
    onUndoRemove: undoContextRemoval,
    invalidateUndo: invalidateContextUndo,
  } = useContextDraftSources({ scopeKey: queueKey, quoteScope: quoteDraftKey });
  const contextAdmissions = useRef(new Map<object, number>());
  const [contextAdmissionRevision, setContextAdmissionRevision] = useState(0);
  const contextAdmissionBusy = contextAdmissions.current.has(queueVisit);
  const trackComposerSubmission = useCallback(
    (visit: object, key: string) => {
      const release = beginAdmission(visit, key);
      if (!release) return;
      const pending = contextAdmissions.current;
      pending.set(visit, (pending.get(visit) ?? 0) + 1);
      setContextAdmissionRevision((revision) => revision + 1);
      return () => {
        release();
        const remaining = (pending.get(visit) ?? 1) - 1;
        if (remaining) pending.set(visit, remaining);
        else pending.delete(visit);
        setContextAdmissionRevision((revision) => revision + 1);
      };
    },
    [beginAdmission],
  );
  const visibleContextDraftSources = useMemo(
    () =>
      contextAdmissionBusy
        ? contextDraftSources.map((source) => ({ ...source, removable: false }))
        : contextDraftSources,
    [contextDraftSources, contextAdmissionBusy],
  );
  const handleRemoveContextSource = useCallback(
    (id: string) => {
      if (!contextAdmissions.current.has(queueVisitRef.current))
        removeContextSource(id);
    },
    [removeContextSource],
  );
  const handleUndoContextRemoval = useCallback(() => {
    if (contextAdmissions.current.has(queueVisitRef.current)) return;
    if (!undoContextRemoval()) message.warning(t("chat.answerQuote.limit"));
  }, [undoContextRemoval, message, t]);
  const contextIdentity = sessionApi.getSessionIdentity(chatId);
  const contextExecutionBusy = Boolean(chatLoading || steeringRunId);
  const {
    inspectionScopeKey: contextInspectionScopeKey,
    details: contextDetails,
    detailsLoading: contextDetailsLoading,
    detailsError: contextDetailsError,
    onOpenChange: onContextOpenChange,
    onRetry: retryContextInspection,
  } = useContextInspection({
    scopeKey: queueKey,
    agentId: selectedAgent,
    chatId: backendChatId,
    sessionId: contextIdentity.sessionId || undefined,
    userId: contextIdentity.userId || undefined,
    enabled: usesQwenPawBackend && isChatActivePage && !isSessionTransition,
    executionBusy: contextExecutionBusy,
  });
  useEffect(() => {
    if (!isChatActivePage) return;
    const binding = bindChatComposer({
      element: getActiveSenderTextarea,
      scope: () => {
        if (
          !isChatActiveRef.current ||
          isSessionTransitionRef.current ||
          isComposingRef.current
        )
          return null;
        return {
          agentId: selectedAgent,
          sessionId:
            sessionApi.getSessionIdentity(chatIdRef.current || "").sessionId ||
            null,
          chatId: resolveBackendChatId(chatIdRef.current) || null,
        };
      },
      write: (text) => {
        const textarea = getActiveSenderTextarea();
        if (textarea) {
          setTextareaValue(textarea, text);
          textarea.focus();
        }
      },
      model: async () => {
        const result = await loadSessionModel(selectedAgent, {
          sessionId: queueSessionId,
          chatId: backendChatId,
        });
        const model = result.active_llm;
        return model
          ? { provider_id: model.provider_id, model_id: model.model }
          : null;
      },
    });
    return () => binding.dispose();
  }, [
    isChatActivePage,
    selectedAgent,
    routeChatId,
    queueSessionId,
    backendChatId,
    queueKey,
  ]);
  // ── Message Queue ───────────────────────────────────────────────────────

  // Stop background sender for THIS session when ChatPage mounts (foreground
  // takes over); start background senders for all OTHER sessions with pending
  // items. On unmount (or session switch), start bg sender for THIS session.
  useEffect(() => {
    if (!MESSAGE_QUEUE_ENABLED) return;
    const currentQueueSessionId = queueKey;
    stopBackgroundQueue(currentQueueSessionId);
    // Kick off background senders for other sessions that have pending items
    startAllBackgroundQueues(currentQueueSessionId);
    return () => {
      if (autoSendTimerRef.current) {
        clearTimeout(autoSendTimerRef.current);
        autoSendTimerRef.current = null;
      }
      // Only the owner tab may continue sending in the background; non-owner
      // tabs leave the queue alone for the owner (or next owner) to handle.
      if (!isOwnerRef.current) return;
      const remaining = messageQueueRef.current;
      if (remaining.length > 0) {
        // Use captured queueSessionId from this effect instance, not the
        // ref (which may already point to the next session after re-render).
        const queueKey = currentQueueSessionId;
        const backendSessionId =
          sessionApi.getBackendSessionId(queueKey) || queueKey;
        // Skip if no real backend session yet (e.g. "new" chat that never
        // resolved an id) — the items remain in storage to be picked up by
        // the next foreground load.
        if (
          backendSessionId &&
          !isDraftQueueKey(queueKey) &&
          !sessionApi.isUnresolvedLocalSession(queueKey)
        ) {
          // Resolve the chat UUID for status polling. queueKey may be a
          // local timestamp if the URL hasn't been replaced yet; in that
          // case sessionApi keeps the real backend UUID under realId.
          const chatIdForStatus =
            sessionApi.getRealIdForSession(queueKey) || queueKey;
          startBackgroundQueue(queueKey, backendSessionId, chatIdForStatus);
        }
      }
    };
  }, [queueSessionId, queueKey]);

  // Auto-send next queue item when:
  // 1. Response just completed (loading→idle), OR
  // 2. The queue changes while idle (including cross-tab receipt removal or
  //    resume). A head change need not pass through an empty queue.
  // Uses a delayed timer so session switches can cancel it before it fires.
  useEffect(() => {
    const wasLoading = prevChatLoadingRef.current;
    prevChatLoadingRef.current = chatLoading;

    const responseJustCompleted = wasLoading && !chatLoading;
    const itemsJustQueued = messageQueue.length > 0 && !chatLoading;

    if (responseJustCompleted) {
      // EOF may clear SDK loading without a response terminal. Check durable
      // history now; the visible-page poll also covers a late backend save.
      checkUnfinishedTurnRef.current?.();
      // Refresh loop mode before scheduling the next item. The execution
      // that owns the sending marker clears it in its own finally block.
      void syncLoopModeStatus().finally(scheduleNextSend);
    } else if (itemsJustQueued) {
      scheduleNextSend();
    }
  }, [
    chatLoading,
    messageQueue,
    queueRunState,
    scheduleNextSend,
    syncLoopModeStatus,
  ]);

  // When this tab acquires ownership (e.g., previous owner closed), kick the
  // queue: any pending items left behind should now be sent by us.
  useEffect(() => {
    if (!isOwner) return;
    if (chatLoadingRef.current) return;
    const q = useMessageQueueStore.getState().getQueue(queueKey);
    if (q.length > 0) {
      scheduleNextSend();
    }
  }, [isOwner, queueSessionId, scheduleNextSend, queueKey]);

  // A retry is a new foreground turn addressed to just the failed member.
  // It must never consume the composer draft or become a steer on another run.
  const retryVisit = useRef<object | null>(null);
  const retryMembers = useRef(expertMembers);
  retryMembers.current = expertMembers;
  const retryExpert = useCallback(
    async (agentId: string, task: string, messageId: string) => {
      const owner = sessionApi.getActiveOwner();
      const token = getApiToken();
      const chatUrl = getApiUrl("/console/chat");
      const signal = queueExecutionScopeRef.current.signal;
      const canSend = () =>
        !signal.aborted &&
        sessionApi.isActiveOwner(owner) &&
        token === getApiToken() &&
        chatUrl === getApiUrl("/console/chat") &&
        isChatActiveRef.current &&
        !isSessionTransitionRef.current &&
        queueVisitRef.current === queueVisit &&
        chatId === chatIdRef.current &&
        retryMembers.current.includes(agentId) &&
        sdkSessionAdapter.isReady(chatId) &&
        useAgentStore
          .getState()
          .agents.some(
            (agent) =>
              agent.id === agentId &&
              agent.enabled &&
              agent.available_in_chat !== false,
          );
      const busy = () =>
        Boolean(
          chatLoadingRef.current ||
            hasPendingSteer() ||
            contextAdmissions.current.has(queueVisit) ||
            messageQueueRef.current.length,
        );
      const execution = chatRef.current?.execution;
      if (!execution || !backendChatId || !chatId || !canSend())
        throw new Error(t("chat.pluginSubmission.staleConversation"));
      if (busy() || retryVisit.current === queueVisit)
        throw new Error(t("chat.steer.pluginBusy"));
      const question =
        getExpertRetryQuestion(
          historyMessageWindow.getSnapshot()?.turnRows.flat() ??
            chatRef.current?.messages.getSessionMessages(chatId) ??
            [],
          messageId,
        ) || task;
      if (!question.trim())
        throw new Error(t("chat.pluginSubmission.notReady"));
      retryVisit.current = queueVisit;
      try {
        const status = await chatApi.getChatStatus(backendChatId, {
          agentId: selectedAgent,
          signal,
        });
        if (!canSend())
          throw new Error(t("chat.pluginSubmission.staleConversation"));
        if (status.status !== "idle" || busy())
          throw new Error(t("chat.steer.pluginBusy"));
        const identity = sessionApi.getSessionIdentity(chatId);
        const context = withExpertGroupDispatch(
          captureRequestContext(),
          question,
          [agentId],
          "",
          task,
        );
        restoreLatestHistory();
        await execution.execute(
          {
            query: question,
            session_id: identity.sessionId,
            user_id: identity.userId,
            channel: identity.channel,
            agent_id: selectedAgent,
            context: buildChatSubmissionContext(
              context,
              identity,
              selectedAgent,
            ),
          },
          { source: "direct", sessionId: chatId },
        );
      } finally {
        if (retryVisit.current === queueVisit) retryVisit.current = null;
      }
    },
    [
      backendChatId,
      captureRequestContext,
      chatId,
      hasPendingSteer,
      queueVisit,
      restoreLatestHistory,
      sdkSessionAdapter,
      selectedAgent,
      t,
    ],
  );

  // Plugin actions use the same durable queue without consuming composer drafts.
  useEffect(() => {
    if (!isChatActivePage) return;
    const binding = bindChatSubmit(async (input) => {
      if (expertInputPending)
        throw new Error(t("chat.pluginSubmission.notReady"));
      const switchVersion = useSessionSwitchStore.getState().version;
      if (!sessionSwitch.canSubmit(switchVersion))
        throw new Error(t("chat.pluginSubmission.staleConversation"));
      if (!MESSAGE_QUEUE_ENABLED) {
        const identity = sessionApi.getSessionIdentity(chatIdRef.current || "");
        const requested = sessionApi.getSessionIdentity(input.sessionId);
        if (
          !isChatActiveRef.current ||
          isSessionTransitionRef.current ||
          !sdkSessionAdapter.isReady(chatIdRef.current) ||
          input.agentId !== selectedAgent ||
          (identity.chatId || identity.sdkSessionId) !==
            (requested.chatId || requested.sdkSessionId)
        ) {
          throw new Error(t("chat.pluginSubmission.staleConversation"));
        }
        if (chatLoadingRef.current) throw new Error(t("chat.steer.pluginBusy"));
        const originalChat = chatIdRef.current;
        if (usesQwenPawBackend && identity.chatId) {
          const status = await chatApi.getChatStatus(identity.chatId, {
            agentId: selectedAgent,
          });
          if (status.status === "running")
            throw new Error(t("chat.steer.pluginBusy"));
        }
        if (
          originalChat !== chatIdRef.current ||
          !sessionSwitch.canSubmit(switchVersion) ||
          selectedAgent !== selectedAgentRef.current
        ) {
          throw new Error(t("chat.pluginSubmission.staleConversation"));
        }
        const execution = chatRef.current?.execution;
        if (!execution) throw new Error(t("chat.pluginSubmission.notReady"));
        await execution.execute(
          {
            query: input.query,
            session_id: identity.sessionId,
            user_id: identity.userId,
            channel: identity.channel,
            agent_id: selectedAgent,
            context: buildChatSubmissionContext(
              {
                ...captureRequestContext(undefined, input.query),
                [DIRECT_SUBMISSION]: takeDirectSubmissionOnce({
                  switchVersion,
                }),
              },
              identity,
              selectedAgent,
            ),
          },
          { source: "direct", sessionId: chatIdRef.current },
        );
        return;
      }
      enqueuePluginSubmission(input, {
        active: isChatActiveRef.current && !isSessionTransitionRef.current,
        ready: sdkSessionAdapter.isReady(chatIdRef.current),
        agentId: selectedAgent,
        currentSessionId: chatIdRef.current || "",
        queueKey,
        resolveIdentity: (id) => sessionApi.getSessionIdentity(id),
        prepareQuery: (query) =>
          usesQwenPawBackend ? prepareLoopModeMessage(query) : query,
        requestContext: captureRequestContext(
          undefined,
          usesQwenPawBackend
            ? prepareLoopModeMessage(input.query)
            : input.query,
          undefined,
          input.query,
        ),
        queueFullMessage: t("chat.queue.queueFull", { max: MAX_QUEUE_SIZE }),
        staleMessage: t("chat.pluginSubmission.staleConversation"),
      });
    });
    return () => binding.dispose();
  }, [
    isChatActivePage,
    selectedAgent,
    queueKey,
    sdkSessionAdapter,
    captureRequestContext,
    expertInputPending,
    usesQwenPawBackend,
    t,
  ]);

  const editResend = useMessageEditResend({
    visit: queueVisit,
    queueKey,
    agentId: selectedAgent,
    enabled: isChatActivePage && !isSessionTransition,
    allowRewind: usesQwenPawBackend && MESSAGE_QUEUE_ENABLED,
    rewindIndexSessionId:
      chatLoading || showDetachedRunStop || hasQueueItems || contextAdmissionBusy
        ? undefined
        : queueSessionId,
    supportsAttachments,
    agents,
    displayName: (agent) => getAgentDisplayName(agent, t),
    isReady: () =>
      !expertInputPending && sdkSessionAdapter.isReady(chatIdRef.current),
    getIdentity: () => sessionApi.getSessionIdentity(queueSessionId),
    prepareQuery: (text) =>
      usesQwenPawBackend ? prepareLoopModeMessage(text) : text,
    captureContext: captureRequestContext,
    groupMembers:
      expertMode || expertMembers.length ? expertMembers : undefined,
  });
  const { rewindEditor } = editResend;
  const rewinding = Boolean(rewindEditor);

  const deliverDraft = useCallback(
    async (
      textarea: HTMLTextAreaElement,
      correction?: AbortSignal,
      key?: KeyboardEvent,
    ) => {
      if (
        !isChatActive() ||
        isComposingRef.current ||
        expertInputPending ||
        !sdkSessionAdapter.isReady(chatIdRef.current) ||
        isSessionTransition
      )
        return;
      const val = textarea.value.trim();
      if (textarea.dataset.agentMentionActive === "true") return;
      if (!val && pendingFileListRef.current.length === 0) return;
      key?.preventDefault();
      key?.stopPropagation();
      if (
        isAdmissionPending(queueVisitRef.current, {
          text: val,
          attachments: pendingFileListRef.current,
          mentionModes: getAgentMentionModesSnapshot(),
        })
      )
        return;
      const currentQ = useMessageQueueStore.getState().getQueue(queueKey);
      if (currentQ.length >= MAX_QUEUE_SIZE) {
        message.warning(t("chat.queue.queueFull", { max: MAX_QUEUE_SIZE }));
        return;
      }
      const queueText = prepareLoopModeMessage(val);
      const submittedQuotes = readAnswerQuotes(quoteDraftKey);
      const enqueueIdentity = sessionApi.getSessionIdentity(
        queueSessionId === "new" ? "" : queueSessionId,
      );
      const input: QueueItemInput = {
        text: queueText,
        attachments:
          pendingFileListRef.current.length > 0
            ? pendingFileListRef.current.map((f) => ({
                url: f.url,
                name: f.name,
                type: f.type,
                size: f.size,
              }))
            : undefined,
        agentId: selectedAgent,
        backendSessionId: enqueueIdentity.sessionId,
        userId: enqueueIdentity.userId,
        channel: enqueueIdentity.channel,
        requestContext: captureRequestContext(
          submittedQuotes.length
            ? { [ANSWER_QUOTES_KEY]: submittedQuotes }
            : undefined,
          queueText,
          undefined,
          val,
        ),
        bizParams: buildSubmissionBizParams(enqueueIdentity),
      };
      if (correction) {
        const item: QueueItem = {
          ...input,
          id: nextQueueId(),
          clientMessageId: createClientMessageId(),
          status: "pending",
          createdAt: Date.now(),
          retryCount: 0,
        };
        const blocked = queueSteeringBlockReason(item, selectedAgent);
        if (blocked) {
          message.warning(t(blocked));
          return;
        }
        const visit = queueVisitRef.current;
        const revision = runSyncRevisionRef.current;
        const canClaim = () =>
          textarea.isConnected &&
          textarea.value.trim() === val &&
          !pendingFileListRef.current.length &&
          !readAnswerQuotes(quoteDraftKey).length &&
          (Boolean(chatLoadingRef.current) || showDetachedRunStop) &&
          visit === queueVisitRef.current &&
          revision === runSyncRevisionRef.current &&
          sessionSwitch.canSubmit();
        const claimed = await steerDraft(item, {
          signal: correction,
          canClaim,
          onClaimed: () => {
            invalidateContextUndo();
            setTextareaValue(textarea, "");
          },
        });
        if (!claimed && !correction.aborted && visit === queueVisitRef.current)
          message.warning(t("chat.queue.steerRejected"));
        return;
      }
      invalidateContextUndo();
      useMessageQueueStore.getState().enqueue(queueKey, input);
      consumeAnswerQuotes(quoteDraftKey, submittedQuotes);
      // Clear tracked attachments after enqueuing
      pendingFileListRef.current = [];
      setTextareaValue(textarea, "");
      // Clear sender attachment preview. Defer to next tick so React commits
      // any pending state updates (e.g. from setTextareaValue) before we
      // interact with the Attachments component's remove buttons.
      clearSenderAttachments();
    },
    [
      steerDraft,
      showDetachedRunStop,
      isChatActive,
      queueSessionId,
      selectedAgent,
      captureRequestContext,
      expertInputPending,
      queueKey,
      sdkSessionAdapter,
      isSessionTransition,
      isAdmissionPending,
      quoteDraftKey,
      invalidateContextUndo,
      isComposingRef,
      message,
      t,
    ],
  );

  // Keep Enter's default queue behavior while running or between queued turns.
  useEffect(() => {
    if (!MESSAGE_QUEUE_ENABLED || rewinding) return;
    const handleEnterEnqueue = (event: KeyboardEvent) => {
      if (
        event.key !== "Enter" ||
        event.shiftKey ||
        event.isComposing ||
        (event.target instanceof Element &&
          event.target.closest(
            "[data-message-edit-resend], [data-queue-editor], [data-busy-delivery]",
          ))
      )
        return;
      const force = event.ctrlKey || event.metaKey;
      const busy =
        messageQueueRef.current.length > 0 || autoSendTimerRef.current !== null;
      if (
        !force &&
        ((!chatLoadingRef.current && !showDetachedRunStop && !busy) ||
          event.altKey)
      )
        return;
      const textarea = force
        ? getActiveSenderTextarea()
        : getSenderTextareaFromTarget(event.target);
      if (textarea) void deliverDraft(textarea, undefined, event);
    };
    document.addEventListener("keydown", handleEnterEnqueue, true);
    return () =>
      document.removeEventListener("keydown", handleEnterEnqueue, true);
  }, [deliverDraft, showDetachedRunStop, rewinding]);

  const handleQueueRemove = useCallback(
    (id: string) => {
      // Preserve explicit invalidation when the surrounding owner or registry changes.
      void queueSessionId;

      const queue = useMessageQueueStore.getState();
      const item = queue.getQueue(queueKey).find((entry) => entry.id === id);
      if (item && item.status !== "sending" && item.status !== "steering") {
        queue.remove(queueKey, id);
      }
    },
    [queueSessionId, queueKey],
  );

  const handleQueueEdit = useCallback(
    (id: string, text: string) => {
      // Preserve explicit invalidation when the surrounding owner or registry changes.
      void queueSessionId;

      const previous = useMessageQueueStore
        .getState()
        .getQueue(queueKey)
        .find((item) => item.id === id);
      const previousContext =
        previous && getQueuedAgentMentionContext(previous);
      const previousMention = getSubmittedAgentMention(previousContext);
      const autoPrefix = previousMention?.autoLoopPrefix;
      useMessageQueueStore
        .getState()
        .edit(
          queueKey,
          id,
          text,
          undefined,
          undefined,
          captureRequestContext(
            previousContext,
            text,
            previousMention?.modes ?? previous?.agentMentionModes ?? {},
            autoPrefix && text.startsWith(autoPrefix)
              ? text.slice(autoPrefix.length)
              : text,
          ),
        );
    },
    [queueSessionId, queueKey, captureRequestContext],
  );

  const handleQueueReorder = useCallback(
    (reordered: QueueItem[]) => {
      // Preserve explicit invalidation when the surrounding owner or registry changes.
      void queueSessionId;

      useMessageQueueStore.getState().reorder(queueKey, reordered);
    },
    [queueSessionId, queueKey],
  );

  const handleQueueInterruptAndSend = useCallback(
    (item: QueueItem) => {
      const switchVersion = useSessionSwitchStore.getState().version;
      if (!sessionSwitch.canSubmit(switchVersion) || !isOwnerRef.current)
        return;
      const freshQueue = useMessageQueueStore.getState().getQueue(queueKey);
      const fresh = freshQueue.find((entry) => entry.id === item.id);
      if (
        freshQueue.some((entry) => entry.status === "steering") ||
        !fresh ||
        fresh.status === "sending"
      )
        return;
      const signal = queueExecutionScopeRef.current.signal;
      const agentId = item.agentId || selectedAgent;
      const sessionId = chatIdRef.current;
      void withSendLock(queueKey, async () => {
        if (
          !sessionSwitch.canSubmit(switchVersion) ||
          signal.aborted ||
          queueSessionIdRef.current !== queueSessionId
        )
          return;
        const lockedQueue = useMessageQueueStore.getState().getQueue(queueKey);
        const lockedItem = lockedQueue.find((entry) => entry.id === item.id);
        if (
          lockedQueue.some((entry) => entry.status === "steering") ||
          !lockedItem ||
          lockedItem.status === "sending"
        )
          return;
        try {
          if (sessionId) {
            const resolvedId =
              sessionApi.getRealIdForSession(sessionId) ?? sessionId;
            const canceled = await chatRef.current?.execution.cancel({
              sessionId: queueSessionId,
            });
            if (canceled?.status === "failed") throw canceled.error;
            // A reconnect may have no SDK Run handle; the backend still owns
            // that task and must receive the explicitly scoped Stop.
            if (!canceled || canceled.status === "not-found") {
              await chatApi.stopChat(resolvedId, agentId);
            }
          }
          if (signal.aborted || !sessionSwitch.canSubmit(switchVersion)) return;
          const store = useMessageQueueStore.getState();
          const current = store
            .getQueue(queueKey)
            .find((entry) => entry.id === item.id);
          if (!current) return;
          // Explicit send on a failed item is a user-requested retry. Keep
          // automatic scheduling blocked until Stop has actually succeeded.
          if (current.status === "failed") {
            store.setItemStatus(queueKey, current.id, "pending");
            if (store.getRunState(queueKey) === "error") {
              store.setRunState(queueKey, "running");
            }
          }
          // executeQueuedItem confirms backend idle and re-reads the item.
          // Explicit send remains available while the rest of the queue is paused.
          await executeQueuedItem(item, true);
        } catch (error) {
          if (signal.aborted) return;
          useMessageQueueStore
            .getState()
            .setItemStatus(
              queueKey,
              item.id,
              "failed",
              error instanceof Error
                ? error.message
                : i18n.t("chat.queue.sendFailed"),
            );
        }
      });
    },
    [executeQueuedItem, queueSessionId, selectedAgent, queueKey, i18n],
  );

  const [sideChat, setSideChat] = useState<{
    source: string;
    id: string;
  } | null>(null);
  const handleSidebarSend = useCallback(
    async (item: QueueItem) => {
      const source = queueKey;
      const signal = queueExecutionScopeRef.current.signal;
      const result = await withSendLock(source, async () => {
        const store = useMessageQueueStore.getState();
        const current = store
          .getQueue(source)
          .find((row) => row.id === item.id);
        if (
          signal.aborted ||
          !isOwnerRef.current ||
          !current ||
          isHistoryReplacement(current) ||
          !["pending", "failed"].includes(current.status)
        )
          return false;
        const target = current.sideDestination ?? {
          id: "",
          session_id: "side-" + current.id,
          channel: current.channel || DEFAULT_CHANNEL,
          user_id: current.userId || DEFAULT_USER_ID,
        };
        store.setItemStatus(source, current.id, "sending", undefined, target);
        try {
          const agent = current.agentId || selectedAgent;
          const destination = target.id
            ? target
            : await chatApi.createChat(
                {
                  session_id: target.session_id,
                  user_id: target.user_id,
                  channel: target.channel,
                  name:
                    current.text.slice(0, 40) || current.attachments?.[0]?.name,
                },
                agent,
              );
          store.setItemStatus(source, current.id, "sending", undefined, {
            id: destination.id,
            session_id: destination.session_id,
            user_id: destination.user_id,
            channel: destination.channel,
          });
          const context = getQueuedAgentMentionContext(current);
          const payload = applyChatPayloadTransforms(
            {
              ...current.bizParams,
              request_context: context,
              input: [
                {
                  role: "user",
                  content: [
                    { type: "text", text: current.text },
                    ...buildAttachmentContentItems(current.attachments),
                  ],
                },
              ],
              session_id: destination.session_id,
              channel: destination.channel,
              user_id: destination.user_id,
              stream: true,
            },
            getSubmittedAgentMention(context)?.targetAgentId || agent,
            current.clientMessageId || current.id,
            undefined,
            context,
          );
          const response = await fetch(getApiUrl("/console/chat"), {
            method: "POST",
            headers: {
              ...buildAuthHeaders(),
              "X-Agent-Id": agent,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          });
          if (!response.ok) throw new Error("HTTP " + response.status);
          store.remove(source, current.id);
          void response.body?.cancel().catch(() => {});
          document.dispatchEvent(new Event(SESSION_LIST_REFRESH_EVENT));
          if (!signal.aborted) setSideChat({ source, id: destination.id });
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          store.setItemStatus(source, current.id, "failed", reason);
          message.error(reason);
        }
        return true;
      });
      if (result === null) message.info(t("chat.queue.busyRetry"));
    },
    [queueKey, selectedAgent, t],
  );

  const handleQueueClear = useCallback(() => {
    // Preserve explicit invalidation when the surrounding owner or registry changes.
    void queueSessionId;

    useMessageQueueStore.getState().clear(queueKey);
  }, [queueSessionId, queueKey]);

  const handleQueuePauseResume = useCallback(() => {
    // Preserve explicit invalidation when the surrounding owner or registry changes.
    void queueSessionId;

    if (!sessionSwitch.canSubmit()) return;
    const current = useMessageQueueStore.getState().getRunState(queueKey);
    if (current === "paused" || current === "error") {
      const store = useMessageQueueStore.getState();
      const head = store.getQueue(queueKey)[0];
      if (head?.status === "failed" && head.sideDestination) {
        store.setRunState(queueKey, "running");
        void handleSidebarSend(head);
        return;
      }
      if (head?.status === "failed") {
        store.setItemStatus(queueKey, head.id, "pending");
      }
      useMessageQueueStore.getState().setRunState(queueKey, "running");
      // Try to resume sending immediately
      if (!chatLoadingRef.current && isOwnerRef.current) {
        void withSendLock(queueKey, async () => {
          const q = useMessageQueueStore.getState().getQueue(queueKey);
          if (q.length === 0) return;
          const head = q[0];
          await executeQueuedItem(head);
        });
      }
    } else {
      useMessageQueueStore.getState().setRunState(queueKey, "paused");
    }
  }, [executeQueuedItem, queueSessionId, queueKey, handleSidebarSend]);

  const handleQueueRetry = useCallback(
    (id: string) => {
      // Preserve explicit invalidation when the surrounding owner or registry changes.
      void queueSessionId;

      if (!sessionSwitch.canSubmit()) return;
      const row = useMessageQueueStore
        .getState()
        .getQueue(queueKey)
        .find((entry) => entry.id === id);
      if (row?.sideDestination) {
        void handleSidebarSend(row);
        return;
      }
      useMessageQueueStore.getState().setItemStatus(queueKey, id, "pending");
      useMessageQueueStore.getState().setRunState(queueKey, "running");
      // Trigger send if idle
      if (!chatLoadingRef.current && isOwnerRef.current) {
        void withSendLock(queueKey, async () => {
          const q = useMessageQueueStore.getState().getQueue(queueKey);
          const target = q.find((it) => it.id === id);
          if (!target) return;
          await executeQueuedItem(target);
        });
      }
    },
    [executeQueuedItem, queueSessionId, queueKey, handleSidebarSend],
  );

  const handleQueueSkip = useCallback(
    (id: string) => {
      if (!sessionSwitch.canSubmit()) return;
      const store = useMessageQueueStore.getState();
      const skipped = store.getQueue(queueKey).find((item) => item.id === id);
      store.remove(queueKey, id);
      const paused = store.getRunState(queueKey) === "paused";
      if (!paused) store.setRunState(queueKey, "running");
      // After skip, try to continue sending
      if (!chatLoadingRef.current && isOwnerRef.current) {
        void withSendLock(queueKey, async () => {
          if (skipped?.retryCount) {
            const signal = queueExecutionScopeRef.current.signal;
            const idle = await waitForChatIdle(
              sessionApi.getRealIdForSession(queueSessionId) || queueSessionId,
              signal,
              selectedAgent,
              queueKey,
            );
            if (!idle || signal.aborted) return;
            const recovered = await sessionApi.refreshSession(
              queueSessionId,
              signal,
            );
            if (signal.aborted || queueSessionIdRef.current !== queueSessionId)
              return;
            if (recovered && !recovered.generating) {
              applyRefreshedHistory(queueSessionId, recovered);
            }
          }
          if (
            useMessageQueueStore.getState().getRunState(queueKey) === "paused"
          )
            return;
          const q = useMessageQueueStore.getState().getQueue(queueKey);
          if (q.length === 0) return;
          const next = q[0];
          await executeQueuedItem(next);
        });
      }
    },
    [
      applyRefreshedHistory,
      executeQueuedItem,
      queueSessionId,
      selectedAgent,
      queueKey,
    ],
  );
  // ── End Message Queue ───────────────────────────────────────────────────

  const onFileCardClick = useCallback(
    (fileInfo: { name?: string; size?: number; url?: string }) => {
      if (!fileInfo.url) return;
      const target: FileTarget = {
        source: "attachment",
        path:
          filePathFromPreviewUrl(fileInfo.url) ||
          fileInfo.name ||
          fileInfo.url.split("?")[0].split("/").pop() ||
          t("files.title"),
        artifactUrl: fileInfo.url,
      };
      dispatchFilesDrawer({
        type: "OPEN_PREVIEW",
        target,
        trigger: null,
      });
    },
    [dispatchFilesDrawer, t],
  );

  const openInlineFileReference = useCallback(
    async (reference: ParsedFileReference, trigger: HTMLElement) => {
      let root: FileTarget["root"] = "project";
      try {
        const agentDirectory = await projectDirectoryApi.get();
        const backendChatId = resolveBackendChatId(chatId);
        const projectDirectory = backendChatId
          ? (await chatProjectDirectoryApi.get(backendChatId, selectedAgent))
              .project_dir
          : agentDirectory.path;
        root = rootForFileReference(
          reference.path,
          projectDirectory,
          agentDirectory.workspace_dir ?? agentDirectory.path,
        );
      } catch {
        root = "project";
      }
      const target: FileTarget = {
        source: "workspace",
        path: reference.path,
        root,
        line: reference.startLine,
        endLine: reference.endLine,
      };
      dispatchFilesDrawer({
        type: reference.kind === "editor" ? "OPEN_WORKSPACE" : "OPEN_PREVIEW",
        target,
        trigger,
      });
    },
    [chatId, dispatchFilesDrawer, selectedAgent],
  );

  // Shortcut key for voice recording (Ctrl+Shift+M or Cmd+Shift+M on Mac)
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if (!isChatActive()) return;
      // Check for Ctrl+Shift+M (Windows/Linux) or Cmd+Shift+M (Mac)
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "m"
      ) {
        e.preventDefault();
        if (!e.repeat) speechButtonRef.current?.toggleRecording();
      }
    };
    document.addEventListener("keydown", handleShortcut);
    return () => document.removeEventListener("keydown", handleShortcut);
  }, [isChatActive]);
  chatIdRef.current = chatId;
  navigateRef.current = navigate;

  // Route selection remains authoritative even when the SDK serves cached
  // history and emits no onSessionSelected callback. Do not persist the old
  // Agent's raw route during the transition gate (chatId is undefined then).
  useEffect(() => {
    if (topicDraft && !isSessionTransition) {
      lastSessionIdRef.current = null;
      sessionApi.lastActiveChatId = null;
      sessionApi.preferredChatId = null;
    }
    if (!chatId) return;
    lastSessionIdRef.current = chatId;
    sessionApi.trackNavigatedSession(chatId, setLastChatId, selectedAgent);
  }, [chatId, selectedAgent, setLastChatId, topicDraft, isSessionTransition]);

  const handleCompactCommand = useCallback(() => {
    const execution = chatRef.current?.execution;
    if (
      !execution ||
      !queueSessionId ||
      queueSessionId === "new" ||
      chatLoadingRef.current ||
      steeringRunId
    )
      return;
    const identity = sessionApi.getSessionIdentity(queueSessionId);
    // This explicit command starts its own visible turn. Leave the older
    // history outlet before the SDK allocates its request and response.
    restoreLatestHistory(true);
    execution.execute(
      {
        query: "/compact",
        session_id: identity.sessionId,
        user_id: identity.userId,
        channel: identity.channel,
        agent_id: selectedAgent,
        context: buildChatSubmissionContext(
          captureRequestContext(),
          identity,
          selectedAgent,
        ),
      },
      { sessionId: queueSessionId, source: "direct" },
    );
  }, [
    queueSessionId,
    selectedAgent,
    captureRequestContext,
    steeringRunId,
    restoreLatestHistory,
  ]);

  const handleNewCommand = useCallback(() => {
    const usageState = useTurnUsageStore.getState();
    const maxInputLength =
      usageState.activeMaxInputLength ??
      usageState.snapshot?.context_usage?.max_input_length;
    usageState.setSnapshot(
      maxInputLength
        ? {
            usage: null,
            context_usage: {
              estimated_tokens: 0,
              max_input_length: maxInputLength,
              context_usage_ratio: 0,
            },
          }
        : null,
    );
    chatRef.current?.input.submit({ query: "/new" });
  }, []);

  // Tell sessionApi which session to put first in getSessionList, so the library's
  // useMount auto-selects the correct session without an extra getSession round-trip.
  // When URL has no chatId (e.g. navigating back from /settings), fall back to the
  // last actively selected session to avoid jumping to the first session on re-mount.
  // Never use a temporary local timestamp id here: it would be passed to the SDK
  // as preferredChatId and could be navigated to as a bogus URL.
  const safeLastActive = isLocalTimestampId(sessionApi.lastActiveChatId)
    ? null
    : sessionApi.lastActiveChatId;
  const safeLastStored = isLocalTimestampId(getLastChatId(selectedAgent))
    ? null
    : getLastChatId(selectedAgent);
  const effectiveChatId =
    isSessionTransition || topicDraft
      ? undefined
      : chatId || safeLastActive || safeLastStored;
  if (effectiveChatId && sessionApi.preferredChatId !== effectiveChatId) {
    sessionApi.preferredChatId = effectiveChatId;
  }

  // Register session API event callbacks for URL synchronization

  const selectedBackendRef = useRef(selectedAgentBackend);
  selectedBackendRef.current = selectedAgentBackend;
  useEffect(() => {
    const buildCurrentSessionPath = (sessionId?: string) => {
      const path = sessionId ? buildChatPath(sessionId) : CHAT_BASE_PATH;
      return isEmbeddedSideChat(locationRef.current.search)
        ? path + "?sidePanel=1"
        : path;
    };

    const migrateSessionResources = (
      agentId: string,
      fromId: string,
      toId: string,
    ) => {
      if (fromId === toId) return;
      migratePendingSessionSettings(agentId, fromId, toId);
      migrateTerminalGroup(agentId, fromId, toId);
      migrateChatSessionPreferences(
        getQueueKey(agentId, fromId),
        toId,
        selectedBackendRef.current,
      );
      const fromScopeKey = sessionFilesScopeKey(agentId, fromId);
      const toScopeKey = sessionFilesScopeKey(agentId, toId);
      useCodingTabsStore.getState().migrateScope(fromScopeKey, toScopeKey);
      useWorkbenchTabsStore.getState().migrateScope(fromScopeKey, toScopeKey);
      useFilesSurfaceStore.getState().migrateSession(fromScopeKey, toScopeKey);
      useTerminalSurfaceStore
        .getState()
        .migrateSession(fromScopeKey, toScopeKey);
      try {
        if (MESSAGE_QUEUE_ENABLED)
          useMessageQueueStore
            .getState()
            .migrateQueue(getQueueKey(agentId, fromId), toId, agentId);
      } catch {
        // ignore migration errors
      }
    };

    sessionApi.onSessionIdResolved = (tempId, realId) => {
      if (!isChatActiveRef.current) return;
      const agentId = selectedAgentRef.current;
      migrateSessionResources(agentId, tempId, realId);
      // The first send stays on /chat until this id exists. Move the
      // follow-up typed there onto the new session before the route changes.
      handoverComposerDraft(
        agentId,
        realId,
        locationRef.current.state?.expertTopic?.storageKey,
      );
      lastSessionIdRef.current = realId;
      sessionApi.trackNavigatedSession(
        realId,
        setLastChatIdRef.current,
        selectedAgentRef.current,
      );
      navigateRef.current(buildCurrentSessionPath(realId), { replace: true });
    };

    sessionApi.onSessionRemoved = (removedId) => {
      // Drop the persisted last-chat id for the current agent when it points
      // at the removed session, so agent-switch restore doesn't resurrect a
      // deleted conversation.
      const agentId = selectedAgentRef.current;
      if (getLastChatIdRef.current(agentId) === removedId) {
        removeLastChatIdRef.current?.(agentId);
      }
      // Same for the in-memory re-mount fallback used when the URL has no
      // chatId (e.g. navigating back from /settings).
      const lastActive = sessionApi.lastActiveChatId;
      if (
        lastActive &&
        (lastActive === removedId ||
          sessionApi.getRealIdForSession(lastActive) === removedId)
      ) {
        sessionApi.lastActiveChatId = null;
      }

      // Clean up the queue and abort any in-flight background send for the
      // removed session so stale items don't linger in storage or get sent
      // after the conversation is deleted. Navigation to a fresh chat is
      // owned by the delete handlers (via the "qwenpaw:sidebar-new-chat"
      // event), so this callback stays focused on resource cleanup and can
      // run regardless of which session is currently active.
      try {
        useMessageQueueStore.getState().clear(removedId);
      } catch {
        // ignore
      }
      stopBackgroundQueue(removedId);
      const removedScopeKey = sessionFilesScopeKey(
        selectedAgentRef.current,
        removedId,
      );
      useCodingTabsStore.getState().removeScope(removedScopeKey);
      useWorkbenchTabsStore.getState().removeScope(removedScopeKey);
      useFilesSurfaceStore.getState().removeSession(removedScopeKey);
      useTerminalSurfaceStore.getState().removeSession(removedScopeKey);
    };

    sessionApi.onSessionSelected = (
      sessionId: string | null | undefined,
      realId: string | null,
    ) => {
      if (!isChatActiveRef.current) return;
      // `/chat` deliberately has no session. A history request started before
      // opening the blank composer must not navigate back when it completes.
      // First-send allocation navigates through onSessionCreated instead.
      if (!chatIdRef.current) return;

      // Issue #4557: When a user-initiated session switch is in progress,
      // handleSessionClick owns the navigate call. Do NOT navigate here
      // to avoid race conditions and infinite loops.
      if (sessionApi.isSessionSwitching) return;

      // If the user just created a new chat that hasn't sent its first message
      // yet, suppress the library's auto-selection of another session.
      // The pending session will enter the sidebar (and become the selected
      // session) only after triggerResolve fires onSessionIdResolved.
      if (
        sessionApi.lastActiveChatId &&
        sessionApi.isUnresolvedLocalSession(sessionApi.lastActiveChatId)
      ) {
        return;
      }

      // Update URL when session is selected and different from current
      const targetId = realId || sessionId;
      if (!targetId) return;
      const resolvedTarget = sessionApi.getEffectiveSessionId(targetId, null);
      const resolvedRouteId = chatIdRef.current
        ? sessionApi.getEffectiveSessionId(chatIdRef.current)
        : null;

      // If a preferred chatId from the URL exists and no navigation has happened yet,
      // skip the library's initial auto-selection (always first session).
      // The controlled session option applies the URL selection.
      if (
        chatIdRef.current &&
        lastSessionIdRef.current === null &&
        resolvedTarget !== resolvedRouteId
      ) {
        lastSessionIdRef.current = targetId;
        // Record the stale ID so its delayed getSession callback is also suppressed.
        staleAutoSelectedIdRef.current = targetId;
        return;
      }

      // Suppress the stale getSession callback that arrives after the correct session loads.
      if (
        staleAutoSelectedIdRef.current &&
        staleAutoSelectedIdRef.current === targetId
      ) {
        staleAutoSelectedIdRef.current = null;
        return;
      }

      // History completion is an observation, not a new selection intent.
      // A late result must not replace the route the user already selected.
      if (chatIdRef.current && resolvedRouteId !== resolvedTarget) {
        return;
      }

      // Never navigate to a temporary local timestamp id. The SDK may
      // auto-select an unresolved local session after an agent switch;
      // ignoring it keeps the URL stable until the user sends a message or
      // selects a real backend session.
      if (isLocalTimestampId(resolvedTarget)) return;

      // Auto-registered and imported Chats can leave their runtime session_id
      // in an existing URL. Canonicalizing that route must carry every
      // session-scoped host resource with it, especially an already-paused
      // message queue, before navigation switches the queue key.
      if (sessionId && realId && sessionId !== realId) {
        migrateSessionResources(selectedAgentRef.current, sessionId, realId);
      }

      if (
        resolvedTarget !== lastSessionIdRef.current &&
        targetId !== lastSessionIdRef.current
      ) {
        lastSessionIdRef.current = resolvedTarget;
        sessionApi.trackNavigatedSession(
          resolvedTarget,
          setLastChatIdRef.current,
          selectedAgentRef.current,
        );
        navigateRef.current(
          {
            pathname: buildChatPath(resolvedTarget),
            search: locationRef.current.search,
          },
          { replace: true },
        );
      }
    };

    sessionApi.onSessionCreated = (sessionId) => {
      if (!isChatActiveRef.current) return;
      const agentId = selectedAgentRef.current;
      migratePendingSessionSettings(agentId, "new", sessionId);
      migrateTerminalGroup(agentId, "new", sessionId);
      migrateChatSessionPreferences(
        getQueueKey(agentId),
        sessionId,
        selectedBackendRef.current,
      );
      const fromScopeKey = sessionFilesScopeKey(agentId, "new");
      const toScopeKey = sessionFilesScopeKey(agentId, sessionId);
      useCodingTabsStore.getState().migrateScope(fromScopeKey, toScopeKey);
      useWorkbenchTabsStore.getState().migrateScope(fromScopeKey, toScopeKey);
      useFilesSurfaceStore.getState().migrateSession(fromScopeKey, toScopeKey);
      useTerminalSurfaceStore
        .getState()
        .migrateSession(fromScopeKey, toScopeKey);
      try {
        if (MESSAGE_QUEUE_ENABLED)
          useMessageQueueStore
            .getState()
            .migrateQueue(getQueueKey(agentId), sessionId, agentId);
      } catch {
        // ignore
      }
      lastSessionIdRef.current = sessionId;
      sessionApi.lastActiveChatId = sessionId;
      // Do not persist a temporary local timestamp id. It would otherwise be
      // restored on agent switch and appear as an unknown id in the URL. The
      // real backend UUID is persisted by onSessionIdResolved after the first
      // message is sent.
      if (isLocalTimestampId(sessionId)) {
        removeLastChatIdRef.current?.(selectedAgentRef.current);
      } else {
        setLastChatIdRef.current?.(selectedAgentRef.current, sessionId);
        handoverComposerDraft(
          agentId,
          sessionId,
          locationRef.current.state?.expertTopic?.storageKey,
        );
      }
      navigateRef.current(
        buildCurrentSessionPath(isLocalTimestampId(sessionId) ? undefined : sessionId),
        { replace: true },
      );
    };

    return () => {
      sessionApi.onSessionIdResolved = null;
      sessionApi.onSessionRemoved = null;
      sessionApi.onSessionSelected = null;
      sessionApi.onSessionCreated = null;
    };
  }, [handoverComposerDraft]);

  // Only a server-resolved cross-agent route can start reading history
  // during SDK handoff. Manual agent switches still open a blank composer.
  useEffect(() => {
    const target = agentSwitchTarget.current;
    if (
      !routeChatId ||
      target?.agentId !== selectedAgent ||
      target.referenceId !== routeChatId ||
      target.chatId !== routeChatId
    )
      return;
    const controller = new AbortController();
    void prefetchChatHistory(
      routeChatId,
      selectedAgent,
      controller.signal,
    ).catch(() => undefined);
    return () => controller.abort();
  }, [agentSwitchTarget, routeChatId, selectedAgent]);

  // Refresh chat on Agent changes and start on a blank composer.
  // The store's Agent header changes before effects can replace the old URL.
  // Unmount the old SDK during that render so it cannot fetch the old UUID
  // using the new Agent. The effect below navigates before mounting again.
  useEffect(() => {
    // The canonical route can commit before the ownership effect below.
    // Do not consume the same Agent switch again once its target is staged.
    if (agentTransitionTarget?.agentId === selectedAgent) return;
    const prevAgent = prevSelectedAgentRef.current;
    if (prevAgent !== selectedAgent && prevAgent !== undefined) {
      // Session ownership has already advanced: sessionApi subscribes to the
      // agent store and claims the new epoch synchronously with the change,
      // so in-flight results owned by the previous agent are stale by now.

      useTurnUsageStore.getState().invalidateTurn();
      // Block the queue sender until the new Agent owns the SDK session.
      setChatLoading(true);

      // Save current chat ID for the agent we're leaving.
      // Skip temporary local timestamp ids — they are not real backend
      // sessions and should not be restored later.
      const currentChatId = lastSessionIdRef.current;
      if (currentChatId && prevAgent && !isLocalTimestampId(currentChatId)) {
        setLastChatId?.(prevAgent, currentChatId);
      }

      // Deep-link resolution carries an explicit target. Manual switches
      // continue to start on a blank composer without allocating a Chat.
      const resolvedTarget = agentSwitchTarget.current;
      const targetChatId =
        resolvedTarget?.agentId === selectedAgent &&
        resolvedTarget.referenceId === routeChatId
          ? resolvedTarget.chatId
          : undefined;
      agentSwitchTarget.current = null;
      setAgentTransitionTarget({
        originKey: locationRef.current.key,
        agentId: selectedAgent,
        chatId: targetChatId,
      });
      sessionApi.preferredChatId = targetChatId ?? null;
      sessionApi.lastActiveChatId = targetChatId ?? null;
      const sourceQuery = new URLSearchParams(locationRef.current.search);
      const nextQuery = new URLSearchParams();
      if (embeddedSideChat) nextQuery.set("sidePanel", "1");
      if (targetChatId) {
        if (approvalRequestId) nextQuery.set("approval", approvalRequestId);
        const messageId = sourceQuery.get("searchMessage");
        if (messageId && sourceQuery.get("agent") === selectedAgent) {
          nextQuery.set("agent", selectedAgent);
          nextQuery.set("searchMessage", messageId);
        }
      }
      if (import.meta.env.DEV && sourceQuery.get("previewLayout") === "experts")
        nextQuery.set("previewLayout", "experts");
      const expertDraftState =
        !targetChatId &&
        locationRef.current.state?.expertTopic?.owner === selectedAgent
          ? locationRef.current.state
          : undefined;
      if (expertDraftState) nextQuery.set("agent", selectedAgent);
      navigateRef.current(
        {
          pathname: targetChatId ? buildChatPath(targetChatId) : CHAT_BASE_PATH,
          search: nextQuery.toString(),
        },
        { replace: true, state: expertDraftState },
      );
      // Mark the current session as stale so late-arriving onSessionSelected
      // callbacks from the OLD library instance are suppressed (Bug: after
      // agent switch, old library's in-flight getSession may complete and
      // trigger onSessionSelected for the wrong session).
      staleAutoSelectedIdRef.current = lastSessionIdRef.current;
      lastSessionIdRef.current = null;

      setRefreshKey((prev) => prev + 1);
    }
    // Do not commit this ref yet. Persisting the previous Agent's Chat can
    // trigger an urgent external-store render before the target state above
    // commits; the old ref keeps every consumer gated during that window.
    if (prevAgent === undefined) {
      prevSelectedAgentRef.current = selectedAgent;
    }
  }, [
    selectedAgent,
    embeddedSideChat,
    setLastChatId,
    getLastChatId,
    agentSwitchTarget,
    approvalRequestId,
    routeChatId,
    agentTransitionTarget?.agentId,
  ]);

  useEffect(() => {
    if (
      agentTransitionTarget?.agentId === selectedAgent &&
      (agentTransitionTarget.chatId === routeChatId ||
        agentTransitionTarget.originKey !== location.key)
    ) {
      // Another navigation may have won before the staged route committed.
      // Let the normal ownership gate resolve the actual location.
      if (agentTransitionTarget.chatId !== routeChatId) {
        sessionApi.preferredChatId = null;
        sessionApi.lastActiveChatId = null;
      }
      prevSelectedAgentRef.current = selectedAgent;
      setAgentTransitionTarget(null);
    }
  }, [agentTransitionTarget, location.key, routeChatId, selectedAgent]);

  const copyResponse = useCallback(
    async (response: CopyableResponse) => {
      const text = extractCopyableText(response);
      if (!text) return;

      try {
        await copyText(text);
        message.success(t("common.copied"));
      } catch {
        message.error(t("common.copyFailed"));
      }
    },
    [message, t],
  );

  const preparingForkRef = useRef<string | null>(null);
  const forkResponse = useCallback(
    async (response: CopyableResponse) => {
      const owner = sessionApi.getActiveOwner();
      const originChatId = chatIdRef.current;
      const preparationKey = `${owner.agentId}:${owner.generation}:${originChatId}`;
      if (preparingForkRef.current === preparationKey) return;
      let turnId = extractTranscriptTurnId(response);
      if (backendChatId && !turnId) {
        const prepared = sessionApi.getPreparedForkTurnId(
          backendChatId,
          (response.output || []).flatMap((item) => (item.id ? [item.id] : [])),
        );
        if (prepared) {
          preparingForkRef.current = preparationKey;
          const hide = message.loading(t("chat.forkPreparing"), 0);
          try {
            turnId = await prepared;
          } finally {
            hide();
            if (preparingForkRef.current === preparationKey)
              preparingForkRef.current = null;
          }
          if (
            !sessionApi.isActiveOwner(owner) ||
            chatIdRef.current !== originChatId
          )
            return;
        }
      }
      if (!backendChatId || !turnId) {
        message.error(t("chat.forkUnavailable"));
        return;
      }
      {
        try {
          const capability = await chatApi.forkCapability(
            backendChatId,
            turnId,
            selectedAgent,
          );
          if (!capability.can_fork) {
            message.warning(
              capability.reason === "Backend cannot fork"
                ? t("chat.forkUnsupported")
                : capability.reason ===
                  "This turn has no completed native fork boundary"
                ? t("chat.forkBoundaryMissing")
                : capability.reason || t("chat.forkUnavailable"),
            );
            return;
          }
        } catch (error) {
          message.error(error instanceof Error ? error.message : String(error));
          return;
        }
      }
      const confirmation = Modal.confirm({
        title: t("chat.forkTitle"),
        content: t("chat.forkDescription"),
        okText: t("chat.fork"),
        cancelText: t("common.cancel", "Cancel"),
        onOk: async () => {
          confirmation.update({
            cancelButtonProps: { disabled: true },
            keyboard: false,
            maskClosable: false,
          });
          try {
            const forked = await chatApi.forkChat(
              backendChatId,
              turnId,
              selectedAgent,
            );
            confirmation.destroy();
            if (!sessionApi.isActiveOwner(owner)) return;
            sessionApi.registerForkedChat(forked, owner);
            sessionApi.preferredChatId = forked.id;
            sessionApi.lastActiveChatId = forked.id;
            setLastChatId?.(selectedAgent, forked.id);
            navigate(
              buildChatPath(forked.id) + (embeddedSideChat ? "?sidePanel=1" : ""),
            );
            message.success(t("chat.forkCreated"));
            void sessionApi
              .getSessionList()
              .then((sessions) => {
                if (sessionApi.isActiveOwner(owner)) {
                  syncSessionsGlobal(sessions);
                }
              })
              .catch((error) => {
                console.warn("Failed to refresh chats after fork", error);
              });
          } catch (error) {
            try {
              const sessions = await sessionApi.getSessionList();
              if (sessionApi.isActiveOwner(owner)) {
                syncSessionsGlobal(sessions);
              }
            } catch (refreshError) {
              console.warn(
                "Failed to confirm chats after fork error",
                refreshError,
              );
            }
            confirmation.update({
              cancelButtonProps: { disabled: false },
              keyboard: true,
              maskClosable: true,
            });
            message.error(
              error instanceof Error ? error.message : t("chat.forkFailed"),
            );
            throw error;
          }
        },
      });
    },
    [
      backendChatId,
      embeddedSideChat,
      message,
      navigate,
      selectedAgent,
      setLastChatId,
      t,
      usesQwenPawBackend,
    ],
  );

  const recoverReplayOverflow = useCallback(
    (displayChatId: string, canonicalChatId: string, agentId: string) => {
      replayRecoveryRef.current?.abort();
      const controller = new AbortController();
      replayRecoveryRef.current = controller;

      void waitForChatStatusIdle(canonicalChatId, controller.signal, agentId)
        .then(async (idle) => {
          if (
            !idle ||
            controller.signal.aborted ||
            chatIdRef.current !== displayChatId ||
            selectedAgentRef.current !== agentId ||
            !isOwnerRef.current
          ) {
            return;
          }
          const recovered = await sessionApi.refreshSession(
            displayChatId,
            controller.signal,
          );
          if (
            !recovered ||
            recovered.generating ||
            controller.signal.aborted ||
            chatIdRef.current !== displayChatId ||
            selectedAgentRef.current !== agentId ||
            !isOwnerRef.current
          ) {
            return;
          }
          const receipt = unfinishedLocalReceipt(
            chatRef.current?.messages.getSessionMessages(displayChatId) ?? [],
          );
          if (!receipt || hasSavedReply(recovered.messages, receipt)) {
            applyRefreshedHistory(displayChatId, recovered);
          }
        })
        .catch((error) => {
          if (controller.signal.aborted) return;
          console.error("Failed to recover chat history:", error);
          message.error(
            t("chat.historyLoadFailed", "Failed to load chat history"),
          );
        })
        .finally(() => {
          if (replayRecoveryRef.current === controller) {
            replayRecoveryRef.current = null;
          }
        });
    },
    [applyRefreshedHistory, message, t],
  );

  const sendChatRequest = useCallback(
    async (
      data: {
        input?: Array<Record<string, unknown>>;
        signal?: AbortSignal;
        submission?: IAgentScopeRuntimeWebUISubmissionContext;
        chatSessionId?: string;
        clientRequestId?: string;
      } & Partial<
        Pick<
          IAgentScopeRuntimeWebUIInputData,
          | "session_id"
          | "user_id"
          | "channel"
          | "agent_id"
          | "context"
          | "biz_params"
        >
      >,
      submission?: DirectSubmission,
    ): Promise<Response> => {
      if (!data.input?.length) {
        throw new Error(
          "Chat submission has no input; wait for session history to load",
        );
      }
      const context = data.context ?? {};
      const switchVersion =
        submission?.switchVersion ?? useSessionSwitchStore.getState().version;
      const assertCurrentSubmission = () => {
        if (data.signal?.aborted || !sessionSwitch.canSubmit(switchVersion)) {
          throw new DOMException("Chat submission superseded", "AbortError");
        }
      };
      assertCurrentSubmission();
      const transportData = { ...data, context };
      pendingFallbackEventsRef.current = [];
      pendingFallbackEventKeysRef.current.clear();
      pendingMediaOmittedRef.current = null;
      // Snapshot legacy state before the first await. SDK 1.2 supplies the
      // immutable submission route in data for direct and queued sends.
      const fallbackLocalChatId =
        data.chatSessionId ||
        data.session_id ||
        chatIdRef.current ||
        sessionApi.lastActiveChatId;
      const fallbackIdentity = sessionApi.getSessionIdentity(
        fallbackLocalChatId || undefined,
      );
      const entrySnapshot = resolveChatRequestSnapshot(
        transportData,
        fallbackIdentity,
        {},
        selectedAgent,
      );
      // Resolve routing from the immutable submission, never the next composer draft.
      let mentionContext = entrySnapshot.context;
      if (!getSubmittedAgentMention(mentionContext)) {
        const last = withoutAnswerQuoteContent(
          data.input[data.input.length - 1],
        );
        const text = extractUserMessageText(last);
        const sameChat =
          chatId &&
          entrySnapshot.agentId === selectedAgent &&
          (fallbackLocalChatId === chatId ||
            (backendChatId && fallbackIdentity.chatId === backendChatId));
        const members = sameChat ? expertMembers : [];
        const metadata = last.metadata as Record<string, unknown> | undefined;
        const retryTarget = metadata?.qwenpaw_expert_retry_agent_id;
        if (typeof retryTarget === "string") {
          const target = agents.find((agent) => agent.id === retryTarget);
          if (
            !sameChat ||
            ((expertMode || members.length) &&
              !members.includes(retryTarget)) ||
            !target?.enabled ||
            target.available_in_chat === false
          )
            throw new Error(
              t("expertChat.missingMembers", {
                names: target ? getAgentDisplayName(target, t) : retryTarget,
              }),
            );
          const original = readOrchestrationPrompt(text)?.text ?? text;
          const task =
            typeof metadata?.qwenpaw_expert_retry_task === "string"
              ? metadata.qwenpaw_expert_retry_task
              : original;
          mentionContext = withExpertGroupDispatch(
            mentionContext,
            original,
            [retryTarget],
            "",
            task,
          );
        } else {
          mentionContext = captureExpertGroupMentionContext(
            text,
            agents,
            (agent) => getAgentDisplayName(agent, t),
            entrySnapshot.context,
            {},
            members,
          );
        }
      }
      const requestAgentId =
        getSubmittedAgentMention(mentionContext)?.targetAgentId ||
        entrySnapshot.agentId;
      // Every turn goes through this fetch, including the SDK's own regenerate.
      // Clear only this session: another session may still have a stopped turn.
      clearTurnStopped(entrySnapshot.sessionId);
      const syncState = activeRunSyncRef.current;
      if (
        syncState.key === `${entrySnapshot.agentId}:${fallbackLocalChatId}` &&
        syncState.visit === queueVisitRef.current
      ) {
        syncState.recovery = { attempts: 0, notified: false };
        syncState.resumeStartedAt = null;
      }
      const approvalAtSubmission =
        typeof entrySnapshot.context.approval_level === "string"
          ? normalizeLevel(entrySnapshot.context.approval_level)
          : sessionApprovalLevelRef.current ?? runningConfigApprovalLevel;
      const controlsAtSubmission = entrySnapshot.context.backend_controls ?? {
        ...backendControlsRef.current,
      };
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...buildAuthHeaders(),
      };
      if (entrySnapshot.agentId) {
        headers["X-Agent-Id"] = entrySnapshot.agentId;
      }

      const submissionVisit = queueVisitRef.current;
      const sdkMessages = fallbackLocalChatId
        ? chatRef.current?.messages.getSessionMessages(fallbackLocalChatId) ??
          []
        : [];
      const owner = captureLiveTurn(
        sdkMessages,
        data.input[data.input.length - 1],
        data.clientRequestId || data.submission?.queueItemId,
        submissionVisit,
      );
      if (owner && isHistoryReplacement({ requestContext: mentionContext })) {
        owner.unacceptedRewind = true;
      }
      if (owner && fallbackLocalChatId === chatIdRef.current) {
        // A rejected model gate still leaves a local pair to navigate to.
        historyMessageWindow.setReturnToLatest(fallbackLocalChatId, () =>
          restoreLatestHistory(true),
        );
      }

      const requestUsesQwenPawBackend =
        requestAgentId === entrySnapshot.agentId
          ? usesQwenPawBackend
          : requiresQwenPawModel(
              agents.find((agent) => agent.id === requestAgentId)?.backend ??
                "qwenpaw",
            );
      if (requestUsesQwenPawBackend) {
        const modelScope = {
          sessionId:
            requestAgentId !== entrySnapshot.agentId
              ? "new"
              : fallbackLocalChatId || "new",
          chatId:
            requestAgentId !== entrySnapshot.agentId
              ? undefined
              : resolveBackendChatId(fallbackLocalChatId || undefined),
        };
        const check = submission?.modelCheck;
        const activeModels = await (check &&
        check.agentId === requestAgentId &&
        check.chatId === modelScope.chatId
          ? check.result
          : loadSessionModel(requestAgentId, modelScope).catch(() => null));
        assertCurrentSubmission();
        if (
          !activeModels?.active_llm?.provider_id ||
          !activeModels?.active_llm?.model
        ) {
          setShowModelPrompt(true);
          return buildModelError();
        }
      }

      if (
        owner &&
        queueVisitRef.current === submissionVisit &&
        fallbackLocalChatId === chatIdRef.current
      ) {
        restoreLatestHistory();
      }

      const { input = [], biz_params } = data;
      const session: SessionInfo = input[input.length - 1]?.session || {};
      const lastInput = input.slice(-1);
      const lastMsg = lastInput[0];
      const clientMessageId =
        lastMsg?.role === "user"
          ? data.clientRequestId ||
            data.submission?.queueItemId ||
            createClientMessageId()
          : undefined;
      if (owner) owner.receipt = clientMessageId;
      const rewrittenLastMsg: Record<string, unknown> | undefined = lastMsg
        ? clientMessageId
          ? attachClientMessageId(lastMsg, clientMessageId)
          : lastMsg
        : undefined;
      const rewrittenInput: Array<Record<string, unknown>> =
        rewrittenLastMsg?.content && Array.isArray(rewrittenLastMsg.content)
          ? [
              {
                ...rewrittenLastMsg,
                content: rewrittenLastMsg.content.map(normalizeContentUrls),
              },
            ]
          : rewrittenLastMsg
          ? [rewrittenLastMsg]
          : [];

      // Keep the receipt identity on the SDK's visible user card as well as
      // the wire request. Regenerate targets this identity, never text.
      if (clientMessageId && fallbackLocalChatId) {
        const api = chatRef.current?.messages;
        const users = api
          ?.getSessionMessages(fallbackLocalChatId)
          .filter((entry) => entry.role === "user");
        const user = users?.[users.length - 1];
        if (api && user) {
          const dispatch = getSubmittedAgentMention(mentionContext);
          const assignment = dispatch?.coordinationRequested
            ? readOrchestrationPrompt(dispatch.requestText)
            : undefined;
          api.updateMessage(
            {
              ...user,
              cards: (user.cards || []).map((card) =>
                card.code === "AgentScopeRuntimeRequestCard"
                  ? {
                      ...card,
                      data: {
                        ...card.data,
                        ...(assignment
                          ? { assignmentDetails: assignment.details }
                          : {}),
                        ...(dispatch?.retryAgentId
                          ? {
                              qwenpaw_expert_retry_agent_id:
                                dispatch.retryAgentId,
                            }
                          : {}),
                        input: card.data.input.map(
                          (entry: Record<string, unknown>) =>
                            attachExpertRetryTarget(
                              attachAnswerQuotes(
                                attachClientMessageId(entry, clientMessageId),
                                quotesFromContext(mentionContext),
                              ),
                              dispatch,
                            ),
                        ),
                      },
                    }
                  : card,
              ),
            },
            fallbackLocalChatId,
          );
        }
      }

      const requestSnapshot = resolveChatRequestSnapshot(
        transportData,
        fallbackIdentity,
        session,
        selectedAgent,
      );
      const usageTurn = useTurnUsageStore
        .getState()
        .beginTurn(requestSnapshot.agentId, requestSnapshot.sessionId);
      let requestBody: Record<string, unknown> = {
        input: rewrittenInput,
        session_id: requestSnapshot.sessionId,
        user_id: requestSnapshot.userId || DEFAULT_USER_ID,
        channel: requestSnapshot.channel || DEFAULT_CHANNEL,
        stream: true,
        ...(Object.keys(mentionContext).length > 0
          ? { request_context: mentionContext }
          : {}),
        ...biz_params,
      };

      requestBody = applyChatPayloadTransforms(
        requestBody,
        requestAgentId,
        clientMessageId,
        extLists[ChatList.requestPayloadTransforms],
        usesQwenPawBackend
          ? { approval_level: approvalAtSubmission }
          : { backend_controls: controlsAtSubmission },
      );
      let projectSessionId: string | null = null;
      let appliedProjectDir: string | null = null;

      if (usesQwenPawBackend) {
        projectSessionId =
          fallbackLocalChatId ?? String(requestBody.session_id || "new");
        const pendingRequest = withPendingSessionSettings(
          requestBody,
          requestSnapshot.agentId,
          projectSessionId,
        );
        requestBody = pendingRequest.requestBody;
        appliedProjectDir = pendingRequest.projectDir ?? null;
      }

      headlineStreamFilterRef.current = createHeadlineFilterState();

      assertCurrentSubmission();
      const requestStarted = performance.now();
      const activity =
        usesQwenPawBackend && clientMessageId
          ? (foregroundReply.current ??= new ForegroundReplyRecovery()).begin(
              clientMessageId,
              requestSnapshot.agentId,
              submissionVisit,
            )
          : undefined;
      // A direct sender may not publish a Run until headers arrive. Ignore
      // stale polls and prevent a resume from aborting our original POST.
      const currentSync = activeRunSyncRef.current;
      const tracksSubmission =
        currentSync.key === `${entrySnapshot.agentId}:${fallbackLocalChatId}` &&
        currentSync.visit === submissionVisit;
      if (tracksSubmission) {
        runSyncRevisionRef.current += 1;
        currentSync.awaitingHeaders += 1;
      }
      let response: Response;
      try {
        response = await fetch(getApiUrl("/console/chat"), {
          method: "POST",
          headers,
          body: JSON.stringify(requestBody),
          signal: data.signal,
        });
      } finally {
        if (tracksSubmission) currentSync.awaitingHeaders -= 1;
      }

      const localIdToResolve = fallbackLocalChatId;
      if (response.ok && owner?.unacceptedRewind) {
        owner.unacceptedRewind = false;
      }
      if (response.ok) submission?.onAccepted?.(data.chatSessionId);
      if (response.ok && projectSessionId) {
        setPendingThinking(requestSnapshot.agentId, projectSessionId, null);
      }
      if (response.ok && localIdToResolve) {
        if (appliedProjectDir && projectSessionId) {
          setPendingProjectDirectory(
            requestSnapshot.agentId,
            projectSessionId,
            null,
          );
          notifyProjectDirectoryChanged(
            {
              kind: "session",
              agentId: requestSnapshot.agentId,
              sessionId: projectSessionId,
            },
            { preserveTabs: true },
          );
        }
        sessionApi.invalidateConvertedCache(
          sessionApi.getRealIdForSession(localIdToResolve) || localIdToResolve,
        );
        sessionApi.triggerResolve(localIdToResolve);
      }

      return batchLiveChatDeltas(
        wrapChatResponseUsageStream(
          wrapReplayFastForward(response, 0, () => {
            if (fallbackLocalChatId) {
              recoverReplayOverflow(
                fallbackLocalChatId,
                sessionApi.getRealIdForSession(fallbackLocalChatId) ||
                  fallbackLocalChatId,
                requestSnapshot.agentId,
              );
            }
          }),
          chatRef,
          usageTurn,
          usesQwenPawBackend
            ? () =>
                document.dispatchEvent(new Event(SESSION_LIST_REFRESH_EVENT))
            : undefined,
          requestStarted,
        ),
        data.signal,
        undefined,
        activity,
        true, // Deliver the first live text immediately; keep replay batched.
      );
    },
    [
      extLists,
      selectedAgent,
      runningConfigApprovalLevel,
      usesQwenPawBackend,
      agents,
      t,
      recoverReplayOverflow,
      chatId,
      backendChatId,
      expertMode,
      expertMembers,
      restoreLatestHistory,
    ],
  );

  const customFetch = useCallback(
    async (data: Parameters<typeof sendChatRequest>[0]) => {
      const { [DIRECT_SUBMISSION]: take, ...context } = (data.context ??
        {}) as DirectSubmissionContext;
      const submission = take?.();
      const finish = submission?.onTransportStart?.(data.chatSessionId);
      try {
        return await sendChatRequest({ ...data, context }, submission);
      } finally {
        finish?.();
      }
    },
    [sendChatRequest],
  );

  const handleFileUpload = useCallback(
    async (options: {
      file: File;
      onSuccess: (body: { url?: string; thumbUrl?: string }) => void;
      onError?: (e: Error) => void;
      onProgress?: (e: { percent?: number }) => void;
    }) => {
      const { file, onSuccess, onError, onProgress } = options;
      try {
        // Warn when model has no multimodal support
        if (usesQwenPawBackend && !multimodalCaps.supportsMultimodal) {
          message.warning(t("chat.attachments.multimodalWarning"));
        } else if (
          multimodalCaps.supportsImage &&
          !multimodalCaps.supportsVideo &&
          !file.type.startsWith("image/")
        ) {
          // Warn (not block) when only image is supported
          message.warning(t("chat.attachments.imageOnlyWarning"));
        }
        const sizeMb = file.size / 1024 / 1024;
        const uploadLimit = useUploadLimitStore.getState().uploadMaxSizeMb;
        if (uploadLimit !== null && sizeMb > uploadLimit) {
          message.error(
            t("chat.attachments.fileSizeExceeded", {
              limit: uploadLimit,
              size: sizeMb.toFixed(2),
            }),
          );
          onError?.(new Error(`File size exceeds ${uploadLimit}MB`));
          return;
        }

        const res = await chatApi.uploadFile(file);
        onProgress?.({ percent: 100 });
        const previewUrl = chatApi.filePreviewUrl(res.url);
        onSuccess({ url: previewUrl });
        // Track uploaded file for queue attachment support
        pendingFileListRef.current = [
          ...pendingFileListRef.current,
          {
            uid: res.url,
            name: file.name,
            url: previewUrl,
            type: file.type,
            size: file.size,
          },
        ];
      } catch (e) {
        onError?.(e instanceof Error ? e : new Error(String(e)));
      }
    },
    [multimodalCaps, t, usesQwenPawBackend, message],
  );

  const {
    renderAction: renderEditAction,
    renderRequest: renderEditRequest,
    renderStoppedActions,
  } = editResend;
  useLayoutEffect(() => {
    const requestedSession = pendingLatestScrollRef.current;
    if (historyViewActive || !requestedSession) return;
    pendingLatestScrollRef.current = undefined;
    if (requestedSession !== chatId) return;
    const root = chatMessagesAreaRef.current;
    const scroller = root && getMessageScroller(root);
    if (!scroller) return;
    scrollMessageListToLatest(scroller);
  }, [chatId, historyViewActive]);
  const historyLoadRef = useRef<Promise<void> | null>(null);
  const historyLoadAbortRef = useRef<AbortController | null>(null);
  const historyLoadFailedRef = useRef(false);
  const historyLoadSessionRef = useRef(chatId);
  const replayRecoveryRef = useRef<AbortController | null>(null);
  const [historyLoadFailed, setHistoryLoadFailed] = useState(false);
  historyLoadSessionRef.current = chatId;

  useEffect(() => {
    historyLoadAbortRef.current?.abort();
    historyLoadAbortRef.current = null;
    historyLoadRef.current = null;
    historyLoadFailedRef.current = false;
    replayRecoveryRef.current?.abort();
    replayRecoveryRef.current = null;

    latestViewRef.current = false;
    historyMessageWindow.end();
    setHistoryViewActive(false);
    setHistoryLoadFailed(false);
    return () => {
      historyLoadAbortRef.current?.abort();
      replayRecoveryRef.current?.abort();
    };
  }, [chatId, selectedAgent]);

  const navigateToHistoryUserMessage = useCallback(
    (
      entry: {
        messageId: string;
        anchor: string | { messageId: string };
      },
      mode: HistoryNavigationMode = "replace",
      visitSignal?: AbortSignal,
    ) => {
      const sessionId = chatIdRef.current;
      if (!sessionId || visitSignal?.aborted) return;
      if (mode === "append-newer" && historyLoadRef.current) return;
      if (
        mode === "append-newer" &&
        historyMessageWindow.getSnapshot()?.newerLoadFailed
      )
        return;
      const boundaryMessage =
        mode === "append-newer"
          ? (historyMessageWindow.getSnapshot()?.turnRows ?? [])
              .flat()
              .reverse()
              .find((item) => item.role === "user")
          : undefined;
      const boundaryMessageId = boundaryMessage?.id;
      const pagingId = historyPagingId(boundaryMessage);
      if (mode === "append-newer" && !pagingId) return;
      historyMessageWindow.setNewerLoadFailed(sessionId, false);
      historyLoadAbortRef.current?.abort();
      const controller = new AbortController();
      const abort = () => controller.abort();
      visitSignal?.addEventListener("abort", abort, { once: true });
      historyLoadAbortRef.current = controller;
      if (!historyMessageWindow.getSnapshot()) {
        sessionApi.syncVisibleHistory(
          sessionId,
          chatRef.current?.messages.getSessionMessages(sessionId) ?? [],
        );
      }
      historyMessageWindow.setLoading(sessionId, true);
      const isLatestTarget =
        historyMessageWindow.getSnapshot()?.userMessages.slice(-1)[0]
          ?.messageId === entry.messageId;
      const load = sessionApi
        .loadHistoryAtAnchor(
          sessionId,
          entry.anchor,
          mode === "append-newer" ? pagingId : entry.messageId,
          controller.signal,
          mode,
          isLatestTarget,
        )
        .then(({ messages, noMore, pendingForwardFill }) => {
          if (controller.signal.aborted || chatIdRef.current !== sessionId) {
            return;
          }
          if (mode === "append-newer" && messages.length === 0) {
            historyMessageWindow.setCanLoadNewer(sessionId, false);
            return;
          }
          if (mode === "replace")
            historyMessageWindow.setCanLoadNewer(sessionId, !isLatestTarget);
          if (!historyMessageWindow.getSnapshot()) {
            const messagesApi = chatRef.current?.messages;
            if (messagesApi) {
              const isRunning = runtimeLoadingBridgeRef.current?.getLoading?.();
              latestViewRef.current = false;
              const session = transformHistorySessionRef.current?.(
                sessionId,
                {
                  id: sessionId,
                  name: sessionId,
                  messages,
                  historyPage: { has_more: !noMore },
                } as IAgentScopeRuntimeWebUISession,
                undefined,
                true,
              );
              if (session && historyMessageWindow.getSnapshot()) {
                // Keep the response card owned by the active stream mounted.
                messagesApi.setSessionMessages(
                  sessionId,
                  isRunning
                    ? [
                        ...session.messages,
                        ...messagesApi
                          .getSessionMessages(sessionId)
                          .filter(
                            (item) =>
                              !session.messages.some(
                                (kept) => kept.id === item.id,
                              ),
                          ),
                      ]
                    : session.messages,
                );
                return;
              }
              messagesApi.setSessionMessages(
                sessionId,
                mergeHistoryMessages(
                  messages,
                  messagesApi.getSessionMessages(sessionId),
                ),
              );
            }
            return;
          }
          const allTurnRows =
            mode === "append-newer"
              ? splitHistoryMessagesIntoTurnRows(
                  mergeHistoryMessages(
                    (historyMessageWindow.getSnapshot()?.turnRows ?? []).flat(),
                    messages,
                  ),
                )
              : splitHistoryMessagesIntoTurnRows(messages);
          const currentWindow = historyMessageWindow.getSnapshot();
          const protectedMessageId =
            currentWindow?.activeMessageId ?? boundaryMessageId;
          const protectedIndex = protectedMessageId
            ? allTurnRows.findIndex((row) =>
                row.some((item) => item.id === protectedMessageId),
              )
            : -1;
          const protectedRows =
            protectedIndex >= 0 ? allTurnRows.length - protectedIndex : 1;
          const turnRows = boundHistoryRows(
            allTurnRows,
            "newest",
            mode === "append-newer"
              ? Math.max(
                  splitHistoryMessagesIntoTurnRows(messages).length + 1,
                  protectedRows,
                )
              : 1,
          );

          historyMessageWindow.setTurnRows(
            sessionId,
            turnRows,
            mode === "append-newer" && currentWindow
              ? currentWindow.canLoadOlder ||
                  turnRows.length < allTurnRows.length
              : !noMore,
            pendingForwardFill,
            mode === "append-newer"
              ? currentWindow?.olderContinuation
              : undefined,
          );
        })
        .catch((error) => {
          if (
            controller.signal.aborted ||
            chatIdRef.current !== sessionId ||
            (error instanceof DOMException && error.name === "AbortError")
          ) {
            return;
          }
          if (mode === "append-newer") {
            historyMessageWindow.setNewerLoadFailed(sessionId, true);
            return;
          }
          // The global locator reports an unavailable exact message itself.
          if (visitSignal) return;
          message.error(
            t("chat.historyNavigationFailed", "Failed to locate message"),
          );
        })
        .finally(() => {
          visitSignal?.removeEventListener("abort", abort);
          const ownsLoad = historyLoadRef.current === load;
          if (ownsLoad) {
            historyLoadRef.current = null;
          }
          if (historyLoadAbortRef.current === controller) {
            historyLoadAbortRef.current = null;
          }
          if (ownsLoad) {
            historyMessageWindow.setLoading(sessionId, false);
          }
        });
      historyLoadRef.current = load;
      return load;
    },
    [message, t],
  );

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const messageId = params.get("searchMessage");
    if (
      !messageId ||
      !chatId ||
      isSessionTransition ||
      !isChatActivePage ||
      params.get("agent") !== selectedAgent ||
      routeChatId !== (backendChatId || chatId)
    ) {
      return;
    }
    const root = chatMessagesAreaRef.current?.closest<HTMLElement>(
      "[data-global-search-chat]",
    );
    if (!root) return;
    const visit = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let started = false;
    const locateWhenReady = () => {
      if (started) return;
      if (sdkSessionAdapter.hasFailed(chatId)) {
        delete root.dataset.globalSearchLoadingMessage;
        return;
      }
      root.dataset.globalSearchLoadingMessage = messageId;
      if (!sdkSessionAdapter.isReady(chatId)) return;
      started = true;
      // Give the SDK's initial history commit the first chance to show the row.
      timer = setTimeout(() => {
        if (
          visit.signal.aborted ||
          findSearchMessage(root, messageId) ||
          root.dataset.globalSearchAgent !== selectedAgent ||
          root.dataset.globalSearchChat !== routeChatId
        ) {
          delete root.dataset.globalSearchLoadingMessage;
          return;
        }
        const load = navigateToHistoryUserMessage(
          { messageId, anchor: { messageId } },
          "replace",
          visit.signal,
        );
        void Promise.resolve(load).finally(() => {
          if (!visit.signal.aborted) {
            delete root.dataset.globalSearchLoadingMessage;
          }
        });
      }, 0);
    };
    const unsubscribe = sdkSessionAdapter.subscribe(locateWhenReady);
    locateWhenReady();
    return () => {
      visit.abort();
      clearTimeout(timer);
      unsubscribe();
      delete root.dataset.globalSearchLoadingMessage;
    };
  }, [
    backendChatId,
    chatId,
    isChatActivePage,
    isSessionTransition,
    location.key,
    location.search,
    navigateToHistoryUserMessage,
    routeChatId,
    sdkSessionAdapter,
    selectedAgent,
  ]);

  const cancelPendingHistoryInteraction = useCallback(() => {
    historyLoadAbortRef.current?.abort();
  }, []);

  const loadOlderHistory = useCallback(
    (target: HTMLElement, accumulate = false) => {
      const sessionId = chatIdRef.current;
      if (!sessionId || historyLoadRef.current || historyLoadFailedRef.current)
        return;
      const snapshot = historyMessageWindow.getSnapshot();
      const cursor = snapshot?.olderContinuation;
      const continuation =
        cursor &&
        snapshot.turnRows.some((row) =>
          row.some((item) => item.id === cursor.id),
        )
          ? cursor.before
          : undefined;
      const user =
        snapshot && !continuation
          ? olderBoundary(snapshot.turnRows)
          : undefined;
      const beforeMessageId = historyPagingId(user);
      if (
        user &&
        !beforeMessageId &&
        (!snapshot?.canLoadOlder || (user as { history?: boolean }).history)
      )
        return;
      const messagesApi = chatRef.current?.messages;
      if (!messagesApi) return;
      // During a route switch, getMessages() can still belong to the old chat.
      const visibleHistory = messagesApi.getSessionMessages(sessionId);
      // Automatic viewport fill must not replace a live SDK response with a
      // static snapshot. Deliberate scrolling can still open older history.
      const hasLiveMessages = (items: typeof visibleHistory) =>
        items.some((item) => !(item as { history?: boolean }).history);
      if (accumulate && !snapshot && hasLiveMessages(visibleHistory)) return;
      if (!snapshot) {
        sessionApi.syncVisibleHistory(sessionId, visibleHistory);
      }
      const controller = new AbortController();
      historyLoadAbortRef.current = controller;
      historyMessageWindow.setLoading(sessionId, true);
      setHistoryLoadFailed(false);
      const load = sessionApi
        .loadOlderHistory(
          sessionId,
          controller.signal,
          accumulate,
          beforeMessageId,
          ...(continuation ? [continuation] : []),
        )
        .then(({ messages, pageMessages, noMore, nextBefore }) => {
          if (
            controller.signal.aborted ||
            historyLoadSessionRef.current !== sessionId
          )
            return;
          const current = historyMessageWindow.getSnapshot();
          const prefix = pageMessages ?? messages;
          if (!prefix.length) {
            if (current)
              historyMessageWindow.setTurnRows(
                sessionId,
                current.turnRows,
                !noMore,
                current.pendingForwardFill,
                current.olderContinuation,
              );
            return;
          }
          const live = messagesApi.getSessionMessages(sessionId);
          if (accumulate && !current && hasLiveMessages(live)) return;
          const existing = current?.turnRows.flat() ?? live;
          const sync = activeRunSyncRef.current;
          const pending = sync.disconnected;
          const running = runtimeLoadingBridgeRef.current?.getLoading?.();
          const eligible =
            pending &&
            !running &&
            pending.revision === runSyncRevisionRef.current &&
            pending.writer.owner.visit === queueVisitRef.current;
          const merged = mergeHistoryMessages(prefix, existing, "prepend");
          const recovered =
            eligible &&
            sessionApi.confirmDisconnectedHistory(
              sessionId,
              live,
              merged,
              pending.writer,
            );
          const tail = merged[merged.length - 1];
          const newer = Boolean(
            recovered && tail && responseTurnId(tail) !== pending.latest,
          );
          if (recovered) {
            sync.disconnected = undefined;
            runSyncRevisionRef.current++;
            sync.sawRunning = false;
            sync.resumeStartedAt = null;
            sync.recovery = { attempts: 0, notified: false };
          }
          const all = splitHistoryMessagesIntoTurnRows(merged);
          const boundary = current?.turnRows[0]?.[0];
          const keep = boundary
            ? all.findIndex((row) => row.some((m) => m.id === boundary.id)) + 1
            : 0;
          const turnRows = boundHistoryRows(
            all,
            "oldest",
            Math.max(keep, splitHistoryMessagesIntoTurnRows(prefix).length + 1),
          );
          const owner = partialPageOwner(prefix[0], turnRows);
          const olderContinuation =
            nextBefore && owner ? { id: owner, before: nextBefore } : undefined;
          const trimmed = turnRows.length < all.length;
          if (current) {
            historyMessageWindow.setTurnRows(
              sessionId,
              turnRows,
              !noMore,
              current.pendingForwardFill,
              olderContinuation,
            );
            if (recovered) {
              messagesApi.setSessionMessages(sessionId, [
                createHistoryMessageWindowCard(sessionId),
              ]);
              historyMessageWindow.setReturnToLatest(
                sessionId,
                newer ? () => restoreLatestHistory(true) : undefined,
              );
              historyMessageWindow.setCanLoadNewer(sessionId, newer || trimmed);
            } else if (trimmed)
              historyMessageWindow.setCanLoadNewer(sessionId, true);
            return;
          }
          const retainLive =
            !recovered &&
            (running ||
              hasPendingLiveTurn(live) ||
              live.some((m) => !(m as { history?: boolean }).history));
          const anchor =
            distanceFromBottom(target) > BOTTOM_THRESHOLD_PX
              ? captureMessageScrollAnchor(target)
              : null;
          historyMessageWindow.begin({
            sessionId,
            liveVisit: queueVisitRef.current,
            turnRows,
            focusOnMount: target.contains(document.activeElement),
            initialScrollAnchor: anchor
              ? { ...anchor, id: historyAnchorId(anchor.id, live, merged) }
              : undefined,
            canLoadOlder: !noMore,
            canLoadNewer:
              trimmed || newer ? true : recovered ? false : undefined,
            olderContinuation,
            livePending: Boolean(
              running || (!recovered && hasPendingLiveTurn(live)),
            ),
            onLoadOlder: loadOlderHistory,
            onFillOlder: (scroll) => loadOlderHistory(scroll),
            onNavigateToUserMessage: navigateToHistoryUserMessage,
            onCancelPending: cancelPendingHistoryInteraction,
            onReturnToLatest:
              retainLive || newer
                ? () => restoreLatestHistory(true)
                : undefined,
          });
          messagesApi.setSessionMessages(sessionId, [
            createHistoryMessageWindowCard(sessionId),
            ...(retainLive ? live : []),
          ]);
          setHistoryViewActive(true);
        })
        .catch((error) => {
          if (
            controller.signal.aborted ||
            historyLoadSessionRef.current !== sessionId ||
            (error instanceof DOMException && error.name === "AbortError")
          ) {
            return;
          }
          historyLoadFailedRef.current = true;
          setHistoryLoadFailed(true);
        })
        .finally(() => {
          const ownsLoad = historyLoadRef.current === load;
          if (ownsLoad) {
            historyLoadRef.current = null;
          }
          if (historyLoadAbortRef.current === controller) {
            historyLoadAbortRef.current = null;
          }
          if (ownsLoad) historyMessageWindow.setLoading(sessionId, false);
        });
      historyLoadRef.current = load;
    },
    [
      chatId,
      cancelPendingHistoryInteraction,
      navigateToHistoryUserMessage,
      restoreLatestHistory,
    ],
  );

  transformHistorySessionRef.current = (
    requestedId,
    session,
    disconnectedWriter,
    directory = false,
  ) => {
    const visibleSessionId = chatIdRef.current;
    if (
      !visibleSessionId ||
      sessionApi.getEffectiveSessionId(requestedId, null) !==
        sessionApi.getEffectiveSessionId(visibleSessionId, null)
    ) {
      return session;
    }
    const previous =
      chatRef.current?.messages.getSessionMessages(visibleSessionId) ?? [];
    const messages = reconcileHistorySnapshot(
      previous,
      session.messages,
      true,
      disconnectedWriter,
    );
    if (!session.messages.length) return { ...session, messages };
    const page = (
      session as {
        historyPage?: { has_more?: boolean; next_before?: string | null };
      }
    ).historyPage;
    const current = historyMessageWindow.getSnapshot();
    const scroller =
      !current && chatMessagesAreaRef.current
        ? getMessageScroller(chatMessagesAreaRef.current)
        : null;
    const initialScrollAnchor =
      scroller && distanceFromBottom(scroller) > BOTTOM_THRESHOLD_PX
        ? captureMessageScrollAnchor(scroller) ?? undefined
        : undefined;
    const retained =
      !directory &&
      page?.has_more &&
      initialScrollAnchor &&
      !sessionApi.isBrowsingHistory(requestedId)
        ? retainReadingWindow(previous, messages, initialScrollAnchor)
        : undefined;
    if (
      !current &&
      (latestViewRef.current || session.generating) &&
      !retained
    ) {
      setHistoryViewActive(false);
      return { ...session, messages };
    }
    const projected = {
      ...session,
      messages: [createHistoryMessageWindowCard(visibleSessionId), ...messages],
    };
    if (
      current &&
      (sessionApi.isBrowsingHistory(requestedId) ||
        current.onReturnToLatest ||
        current.initialScrollAnchor ||
        current.loading)
    ) {
      const confirmed = current.turnRows.map((row) =>
        row.map((m) =>
          confirmHistoryResponse(
            m,
            previous,
            messages,
            queueVisitRef.current,
            disconnectedWriter,
          ),
        ),
      );
      if (
        confirmed.some((row, i) =>
          row.some((m, j) => m !== current.turnRows[i][j]),
        )
      ) {
        historyMessageWindow.setTurnRows(
          visibleSessionId,
          confirmed,
          current.canLoadOlder,
          current.pendingForwardFill,
          current.olderContinuation,
        );
      }
      const tail = current.turnRows[current.turnRows.length - 1]?.slice(-1)[0];
      const last = messages[messages.length - 1];
      const advanced = Boolean(last && last.id !== tail?.id);
      if (advanced || session.generating || hasPendingLiveTurn(messages)) {
        historyMessageWindow.setCanLoadNewer(visibleSessionId, true);
        historyMessageWindow.setReturnToLatest(visibleSessionId, () =>
          restoreLatestHistory(true),
        );
      }
      return projected;
    }
    const turnRows =
      retained?.turnRows ??
      splitHistoryMessagesIntoTurnRows(directory ? session.messages : messages);
    if (!turnRows.length) return session;
    if (retained) historyLoadAbortRef.current?.abort();
    historyMessageWindow.begin({
      sessionId: visibleSessionId,
      liveVisit: queueVisitRef.current,
      turnRows,
      initialScrollAnchor,
      canLoadOlder: Boolean(page?.has_more),
      canLoadNewer: retained?.canLoadNewer,
      livePending: Boolean(session.generating || hasPendingLiveTurn(messages)),
      olderContinuation:
        retained?.partialId && page?.next_before
          ? { id: retained.partialId, before: page.next_before }
          : undefined,
      userMessages: [],
      onLoadOlder: loadOlderHistory,
      onFillOlder: (target) => loadOlderHistory(target),
      onNavigateToUserMessage: navigateToHistoryUserMessage,
      onCancelPending: cancelPendingHistoryInteraction,
      onReturnToLatest:
        session.generating ||
        retained?.canLoadNewer ||
        runtimeLoadingBridgeRef.current?.getLoading?.() ||
        hasPendingLiveTurn(messages)
          ? () => restoreLatestHistory(true)
          : undefined,
    });
    historyMessageWindow.setLoading(visibleSessionId, false);
    setHistoryViewActive(true);
    return projected;
  };

  const handleHistoryScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (historyMessageWindow.getSnapshot()) return;
      const target = event.target;
      const oldestLoadedMessage = chatRef.current?.messages.getMessages()?.[0];
      const oldestLoadedElement = oldestLoadedMessage?.id
        ? document.getElementById(oldestLoadedMessage.id)
        : null;
      if (
        !(target instanceof HTMLElement) ||
        distanceFromBottom(target) <= BOTTOM_THRESHOLD_PX ||
        target.scrollHeight <= target.clientHeight ||
        !isOldestLoadedMessageVisible(target, oldestLoadedElement) ||
        historyLoadRef.current
      ) {
        return;
      }
      loadOlderHistory(target);
    },
    [loadOlderHistory],
  );

  useEffect(() => {
    const root = chatMessagesAreaRef.current;
    if (!root || !chatId || isSessionTransition || historyViewActive) {
      return undefined;
    }

    let frame = 0;
    const check = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const target = getMessageScroller(root);
        if (target && needsHistoryFill(target) && !historyLoadRef.current) {
          loadOlderHistory(target, true);
        }
      });
    };
    const mutationObserver = new MutationObserver(check);
    mutationObserver.observe(root, { childList: true, subtree: true });
    const resizeObserver = new ResizeObserver(check);
    resizeObserver.observe(root);
    check();

    return () => {
      cancelAnimationFrame(frame);
      mutationObserver.disconnect();
      resizeObserver.disconnect();
    };
  }, [chatId, historyViewActive, isSessionTransition, loadOlderHistory]);

  useLayoutEffect(() => {
    const root = chatMessagesAreaRef.current;
    if (root && !historyViewActive) return preserveReverseMessageViewport(root);
  }, [queueKey, historyViewActive]);

  useEffect(() => {
    const root = chatMessagesAreaRef.current;
    if (!root) return;

    const handleMessagesWheel = (event: WheelEvent) => {
      if (
        !event.cancelable ||
        event.ctrlKey ||
        (event.target instanceof Element &&
          event.target.closest('[data-history-message-window="true"]'))
      ) {
        return;
      }
      const handled = scrollReverseMessageList(
        root,
        event.target,
        event.deltaY,
        event.deltaMode,
      );
      if (handled) {
        event.preventDefault();
        return;
      }

      if (event.deltaY > 0) return;

      const oldestLoadedMessage = chatRef.current?.messages.getMessages()?.[0];
      const oldestLoadedElement = oldestLoadedMessage?.id
        ? document.getElementById(oldestLoadedMessage.id)
        : null;
      const historyTarget = getUnscrollableHistoryTarget(
        root,
        event.target,
        oldestLoadedElement,
        event.deltaY,
      );
      if (!historyTarget) return;

      event.preventDefault();
      if (historyLoadRef.current) return;
      loadOlderHistory(historyTarget);
    };

    root.addEventListener("selectstart", preventMessageGapSelection);
    root.addEventListener("wheel", handleMessagesWheel, {
      capture: true,
      passive: false,
    });
    return () => {
      root.removeEventListener("selectstart", preventMessageGapSelection);
      root.removeEventListener("wheel", handleMessagesWheel, true);
    };
  }, [loadOlderHistory]);

  const options = useMemo(() => {
    // Retain the existing sender and owner invalidation boundaries.
    void bgTaskCount;
    void contextAdmissionRevision;
    void contextDraftSources;
    void hasQueueItems;
    void isOwner;
    void isWideMode;
    void pageStyle;
    const i18nConfig = getDefaultConfig(t);
    const hostCommands: CommandSuggestion[] = [
      {
        command: "/new",
        value: "new",
        description: "",
      },
      {
        command: "/clear",
        value: "clear",
        description: t("chat.commands.clear.description"),
      },
    ];
    const nativeCommands: CommandSuggestion[] = usesQwenPawBackend
      ? [
          {
            command: "/compact",
            value: "compact",
            description: t("chat.commands.compact.description"),
          },
          {
            command: "/skills",
            value: "skills",
            description: t("chat.commands.skills.description"),
          },
        ]
      : backendCommands.map((item) => ({
          command: `/${item.name}`,
          value: item.name,
          description: t(
            `chat.commands.${item.name}.description`,
            item.description,
          ),
        }));
    const commandSuggestions = [...hostCommands, ...nativeCommands];
    const reservedCommands = new Set(
      commandSuggestions.map((item) => item.command.slice(1).trim()),
    );
    const loopCommandNames = new Set(
      loopAvailableModes.map((mode) => mode.slash_command).filter(Boolean),
    );
    // Loop/plugin modes (goal, mission, OMP, custom) share GET /loops with
    // LoopModeSelector; include them in the slash menu when the QwenPaw
    // backend is active. Empty slash_command (default mode) is skipped.
    const loopSuggestions: CommandSuggestion[] = usesQwenPawBackend
      ? buildLoopSlashSuggestions(
          loopAvailableModes,
          reservedCommands,
          t,
          i18n.language,
        )
      : [];
    const skillSuggestions: CommandSuggestion[] = consoleSkills
      .filter(
        (skill) =>
          !reservedCommands.has(skill.name) &&
          !loopCommandNames.has(skill.name),
      )
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((skill) => ({
        command: `/${skill.name}`,
        value: skill.name,
        description: "",
      }));
    const resolveSubmission = async (
      data: IAgentScopeRuntimeWebUIInputData,
      onTransportStart: NonNullable<DirectSubmission["onTransportStart"]>,
    ): Promise<boolean | IAgentScopeRuntimeWebUISenderBeforeSubmitResult> => {
      if (
        isComposingRef.current ||
        expertInputPending ||
        isSessionTransitionRef.current ||
        !sessionSwitch.canSubmit() ||
        !sdkSessionAdapter.isReady(chatIdRef.current)
      )
        return false;
      // Capture the original route and input before checking backend status.
      // SDK 1.2 owns submission cancellation; the host owns queued snapshots.
      const admissionVisit = queueVisitRef.current;
      const switchVersion = useSessionSwitchStore.getState().version;
      const enqueueIdentity = sessionApi.getSessionIdentity(
        data.session_id ||
          chatIdRef.current ||
          (queueSessionId === "new" ? "" : queueSessionId),
      );
      const backendChatId = resolveBackendChatId(chatIdRef.current);
      const textarea = getActiveSenderTextarea();
      const val = data.query.trim() || textarea?.value.trim() || "";
      const draftStorageKey = composerDraftKey;
      const submittedDraft = readSubmissionDraft();
      const submittedScope = getSubmitScope();
      const consumeUnmountedDraft = (key = draftStorageKey) => {
        // The mounted SDK checks text, mentions and the clear/retype epoch.
        // Only a replaced sender needs the host to finish its cleanup.
        if (!textarea?.isConnected || submittedScope !== getSubmitScope())
          consumeAcceptedDraft(key, submittedDraft);
      };
      invalidateContextUndo();
      const submittedQuotes = readAnswerQuotes(quoteDraftKey);
      const submittedFiles = new Set(pendingFileListRef.current);
      const submittedAttachments = getSubmissionAttachments(data);
      const queueAttachments =
        submittedAttachments.length > 0
          ? submittedAttachments
          : pendingFileListRef.current.map((f) => ({
              url: f.url,
              name: f.name,
              type: f.type,
              size: f.size,
            }));
      const mentionModesAtSubmission = { ...getAgentMentionModesSnapshot() };
      const pendingProjectSettings = projectSettings?.pending.current;
      if (queueSessionId === "new" && pendingProjectSettings) {
        await pendingProjectSettings;
        if (
          queueVisitRef.current !== admissionVisit ||
          submittedScope !== getSubmitScope() ||
          !sessionSwitch.canSubmit(switchVersion) ||
          projectSettings?.pending.current
        )
          return false;
      }
      const requestContext = captureRequestContext(
        {
          ...data.context,
          ...(submittedQuotes.length
            ? { [ANSWER_QUOTES_KEY]: submittedQuotes }
            : {}),
        },
        val,
        mentionModesAtSubmission,
      );
      let backendRunning = false;
      let modelCheck: DirectSubmission["modelCheck"];
      const queueBusy = () =>
        MESSAGE_QUEUE_ENABLED &&
        (!isOwnerRef.current ||
          Boolean(chatLoadingRef.current) ||
          useMessageQueueStore.getState().getQueue(queueKey).length > 0 ||
          autoSendTimerRef.current !== null);
      if (!queueBusy() && usesQwenPawBackend && backendChatId) {
        if (!chatLoadingRef.current && !hasPendingSteer()) {
          // The model and run status are independent reads. Only the direct
          // submission for this same agent and canonical chat may use this result.
          modelCheck = {
            agentId: selectedAgent,
            chatId: backendChatId,
            result: loadSessionModel(selectedAgent, {
              sessionId: chatIdRef.current || "new",
              chatId: backendChatId,
            }).catch(() => null),
          };
        }
        try {
          // Completed SSE can precede TaskTracker cleanup. Retain upstream's
          // admission check so a send in that gap joins the durable queue.
          const chat = await chatApi.getChatStatus(backendChatId, {
            agentId: selectedAgent,
          });
          backendRunning = chat.status === "running";
        } catch {
          if (!MESSAGE_QUEUE_ENABLED) {
            message.warning(t("chat.steer.statusUnknown"));
            return false;
          }
        }
      }
      // 预加载不改变路由；意图版本也能识别切换后又取消回原会话。
      if (!sessionSwitch.canSubmit(switchVersion)) return false;
      const sameVisit = queueVisitRef.current === admissionVisit;
      // Keep the render-time busy state: an in-flight submission must not
      // fall through to SDK enqueue if the run ends during the status check.
      if (
        !MESSAGE_QUEUE_ENABLED &&
        (backendRunning ||
          chatLoading ||
          chatLoadingRef.current ||
          hasPendingSteer())
      ) {
        try {
          const content = [
            ...(val ? [{ type: "text", text: val }] : []),
            ...buildAttachmentContentItems(submittedAttachments),
          ];
          const sent = await submitSteer(content);
          if (sent && queueVisitRef.current === admissionVisit) {
            consumeUnmountedDraft();
            pendingFileListRef.current = pendingFileListRef.current.filter(
              (file) => !submittedFiles.has(file),
            );
          }
          return {
            proceed: false,
            clear: sent && queueVisitRef.current === admissionVisit,
          };
        } catch (error) {
          message.warning(
            error instanceof Error ? error.message : String(error),
          );
          return false;
        }
      }
      if (!MESSAGE_QUEUE_ENABLED && !sameVisit) return false;
      // Retain this enqueue path for restoring queues with manual steer.
      // It is currently disabled by MESSAGE_QUEUE_ENABLED.
      // Recheck after the await: another submission or navigation may have
      // changed the queue while the status response was in flight.
      if (
        MESSAGE_QUEUE_ENABLED &&
        (backendRunning || !sameVisit || queueBusy())
      ) {
        if (!val && queueAttachments.length === 0) return false;
        const currentQ = useMessageQueueStore.getState().getQueue(queueKey);
        if (currentQ.length >= MAX_QUEUE_SIZE) {
          message.warning(t("chat.queue.queueFull", { max: MAX_QUEUE_SIZE }));
          return false;
        }
        const queueText = usesQwenPawBackend
          ? prepareLoopModeMessage(val)
          : val;
        useMessageQueueStore.getState().enqueue(queueKey, {
          text: queueText,
          attachments:
            queueAttachments.length > 0 ? queueAttachments : undefined,
          agentId: selectedAgent,
          backendSessionId: enqueueIdentity.sessionId,
          userId: enqueueIdentity.userId,
          channel: enqueueIdentity.channel,
          requestContext: captureRequestContext(
            requestContext,
            queueText,
            mentionModesAtSubmission,
            val,
          ),
          bizParams: {
            ...data.biz_params,
            ...buildSubmissionBizParams(enqueueIdentity),
          },
        });
        consumeAnswerQuotes(quoteDraftKey, submittedQuotes);
        if (sameVisit) {
          pendingFileListRef.current = [];
          consumeUnmountedDraft();
        } else if (
          enqueueIdentity.sessionId &&
          backendChatId &&
          !hasBackgroundQueue(queueKey)
        ) {
          // Navigation cleanup ran before this item existed. Start the old
          // queue with its captured Agent/Chat identity and preserve new input.
          void startBackgroundQueue(
            queueKey,
            enqueueIdentity.sessionId,
            backendChatId,
          );
        }
        // Let the SDK clear precisely the enqueued input/attachment revision.
        return { proceed: false, clear: sameVisit };
      }

      runSyncRevisionRef.current += 1;
      setReplyRecovery(null);
      replayRecoveryRef.current?.abort();
      const prepared = usesQwenPawBackend
        ? beginLoopModeSubmission(data.query)
        : data.query;
      consumeAnswerQuotes(quoteDraftKey, submittedQuotes);
      // beforeSubmit runs before the SDK allocates a new session. An empty
      // route therefore has no runtime identity yet; let the SDK supply the
      // new local ID instead of freezing a stale history/global identity.
      const identity = sessionApi.getSessionIdentity(
        data.session_id || chatIdRef.current || "",
      );

      return {
        proceed: true,
        query: prepared,
        session_id: identity.sessionId || undefined,
        context: buildChatSubmissionContext(
          {
            ...captureRequestContext(
              requestContext,
              prepared,
              mentionModesAtSubmission,
              data.query,
            ),
            [DIRECT_SUBMISSION]: takeDirectSubmissionOnce({
              switchVersion,
              modelCheck,
              onTransportStart,
              // Match the SDK's acceptance-based cleanup and leave an
              // interrupted draft (or newer edits) intact.
              onAccepted: (sessionId?: string) => {
                consumeUnmountedDraft();
                if (!chatId && sessionId) {
                  const resolvedId = sessionApi.getRealIdForSession(sessionId);
                  consumeUnmountedDraft(
                    getDraftStorageKey(selectedAgent, resolvedId || sessionId),
                  );
                }
                pendingFileListRef.current = pendingFileListRef.current.filter(
                  (file) => !submittedFiles.has(file),
                );
              },
            }),
          },
          identity,
          selectedAgent,
        ),
        biz_params: data.biz_params,
      };
    };

    const handleBeforeSubmit = async (
      data: IAgentScopeRuntimeWebUIInputData,
    ): Promise<boolean | IAgentScopeRuntimeWebUISenderBeforeSubmitResult> => {
      if (
        retryVisit.current === queueVisitRef.current &&
        !chatLoadingRef.current
      )
        return false;
      const submittedAttachments = getSubmissionAttachments(data);
      const visit = queueVisitRef.current;
      const key = inputKey({
        text:
          data.query.trim() || getActiveSenderTextarea()?.value.trim() || "",
        attachments:
          submittedAttachments.length > 0
            ? submittedAttachments
            : pendingFileListRef.current,
        mentionModes: getAgentMentionModesSnapshot(),
      });
      // Keep the input intact: the first admission owns its exact cleanup.
      const finish = trackComposerSubmission(visit, key);
      if (!finish) return false;
      try {
        return await resolveSubmission(data, (sessionId) => {
          const current = queueVisitRef.current;
          const firstSend =
            !chatId &&
            sessionId &&
            chatIdRef.current &&
            selectedAgentRef.current === selectedAgent &&
            (chatIdRef.current === sessionId ||
              chatIdRef.current === sessionApi.getRealIdForSession(sessionId));
          if (current === visit || firstSend)
            return trackComposerSubmission(current, key);
        });
      } finally {
        finish();
      }
    };

    // ── Resolve plugin extension snapshots ────────────────────────────────
    const locale = i18n.language;
    const extGreeting = resolveLocalized(
      extScalar[ChatScalar.welcomeGreeting]?.value,
      locale,
    );
    const extDescription = resolveLocalized(
      extScalar[ChatScalar.welcomeDescription]?.value,
      locale,
    );
    const extAvatar = resolveLocalized(
      extScalar[ChatScalar.welcomeAvatar]?.value,
      locale,
    );
    const extNick = resolveLocalized(
      extScalar[ChatScalar.welcomeNick]?.value,
      locale,
    );
    const extPrompts = resolveLocalized(
      extScalar[ChatScalar.welcomePrompts]?.value,
      locale,
    );
    const extLeftTitle = resolveLocalized(
      extScalar[ChatScalar.headerLeftTitle]?.value,
      locale,
    );
    const extLeftLogo = resolveLocalized(
      extScalar[ChatScalar.headerLeftLogo]?.value,
      locale,
    );
    const extColorPrimary = extScalar[ChatScalar.themeColorPrimary]?.value;
    const configuredColorPrimary = toChatThemeHex(
      isDark
        ? previewTheme.dark?.accent ?? previewTheme.accent
        : previewTheme.accent,
      defaultConfig.theme.colorPrimary ?? "#FF7F16",
    );
    const colorPrimary = toChatThemeHex(
      extColorPrimary,
      configuredColorPrimary,
    );
    const extPlaceholder = resolveLocalized(
      extScalar[ChatScalar.senderPlaceholder]?.value,
      locale,
    );
    const extDisclaimer = resolveLocalized(
      extScalar[ChatScalar.senderDisclaimer]?.value,
      locale,
    );

    // Whole-section render overrides (plugin can fully replace welcome / leftHeader)
    const extWelcomeRenderEntry = extScalar[ChatScalar.welcomeRender];
    const extWelcomeRender = extWelcomeRenderEntry?.value;
    const extLeftHeaderRenderEntry =
      extScalar[ChatScalar.headerLeftHeaderRender];
    const extLeftHeaderRender = extLeftHeaderRenderEntry?.value;

    const wrappedWelcomeRender = extWelcomeRender
      ? (props: WelcomeRenderProps) => (
          <PluginSlotBoundary
            slot={ChatScalar.welcomeRender}
            pluginId={extWelcomeRenderEntry!.pluginId}
          >
            {extWelcomeRender(props)}
          </PluginSlotBoundary>
        )
      : undefined;

    const pluginRightHeader = sortByOrder(extLists[ChatList.rightHeader]).map(
      (e) => (
        <PluginSlotBoundary
          key={e.item.id}
          slot={ChatList.rightHeader}
          pluginId={e.pluginId}
        >
          {e.item.node}
        </PluginSlotBoundary>
      ),
    );
    const pluginSenderPrefix = sortByOrder(extLists[ChatList.senderPrefix]).map(
      (e) => (
        <PluginSlotBoundary
          key={e.item.id}
          slot={ChatList.senderPrefix}
          pluginId={e.pluginId}
        >
          {e.item.node}
        </PluginSlotBoundary>
      ),
    );
    const pluginSuggestions = extLists[ChatList.senderSuggestions].flatMap(
      (e) => {
        const resolved = resolveLocalized(e.item.items, locale) ?? [];
        return resolved.map((s) => ({ label: s.label, value: s.value }));
      },
    );
    const activePluginSuggestions = usesQwenPawBackend ? pluginSuggestions : [];

    const wrapActionSpec = (
      pluginId: string,
      slot: string,
      spec: ChatActionSpec,
    ) => ({
      icon: spec.icon,
      render: spec.render
        ? (ctx: { data: unknown }) => (
            <PluginSlotBoundary slot={slot} pluginId={pluginId}>
              {spec.render!(ctx)}
            </PluginSlotBoundary>
          )
        : undefined,
      onClick: spec.onClick
        ? (ctx: { data: unknown }) => {
            try {
              spec.onClick!(ctx);
            } catch (err) {
              console.error(
                `[plugin:${pluginId}] action ${spec.id} onClick threw:`,
                err,
              );
            }
          }
        : undefined,
    });

    const pluginActions = extLists[ChatList.actions].map((e) =>
      wrapActionSpec(e.pluginId, ChatList.actions, e.item.item),
    );
    const pluginRequestActions = extLists[ChatList.requestActions].map((e) =>
      wrapActionSpec(e.pluginId, ChatList.requestActions, e.item.item),
    );

    const requestRenderEntry = extScalar[ChatScalar.requestRender];
    const requestRender = requestRenderEntry?.value;
    const requestOptions: IAgentScopeRuntimeWebUIOptions["request"] = {
      render: ({ data, fallback }) =>
        renderEditRequest({
          data: displayExpertRequest(data),
          fallback: () => {
            if (!(requestRenderEntry && requestRender))
              return renderQuotedRequest(data, fallback());
            const fallbackNode = renderQuotedRequest(data, fallback());
            return (
              <PluginSlotBoundary
                slot={ChatScalar.requestRender}
                pluginId={requestRenderEntry.pluginId}
                fallback={fallbackNode}
              >
                {requestRender({
                  data: displayExpertRequest(
                    data,
                  ) as unknown as ChatRequestData,
                  fallback: () => fallbackNode,
                })}
              </PluginSlotBoundary>
            );
          },
        }),
      prepend: sortByOrder(extLists[ChatList.requestPrepend]).map((entry) => ({
        id: entry.item.id,
        order: entry.item.order,
        render: ({ data }: { data: IAgentScopeRuntimeRequest }) => (
          <PluginSlotBoundary
            slot={ChatList.requestPrepend}
            pluginId={entry.pluginId}
          >
            {entry.item.render({ data: data as unknown as ChatRequestData })}
          </PluginSlotBoundary>
        ),
      })),
      append: sortByOrder(extLists[ChatList.requestAppend]).map((entry) => ({
        id: entry.item.id,
        order: entry.item.order,
        render: ({ data }: { data: IAgentScopeRuntimeRequest }) => (
          <PluginSlotBoundary
            slot={ChatList.requestAppend}
            pluginId={entry.pluginId}
          >
            {entry.item.render({ data: data as unknown as ChatRequestData })}
          </PluginSlotBoundary>
        ),
      })),
    };

    const baseSuggestions = [
      ...commandSuggestions,
      ...loopSuggestions,
      ...skillSuggestions,
    ].map((item) => ({
      label: renderSuggestionLabel(item.command, item.description),
      value: item.value,
    }));
    const composerCommands = [
      ...commandSuggestions,
      ...loopSuggestions,
      ...skillSuggestions,
      ...activePluginSuggestions.map((item) => ({
        command: `/${item.value}`,
        value: item.value,
        description: typeof item.label === "string" ? item.label : "",
      })),
    ].filter(
      (item, index, items) =>
        items.findIndex((entry) => entry.value === item.value) === index,
    );
    const userMessageAnchorsConfig = {
      ...defaultConfig.theme.bubbleList.userMessageAnchors,
      ...LONG_CHAT_USER_MESSAGE_ANCHORS,
      enabled: false,
    };

    // leftHeader: whole-section render wins, otherwise partial merge {logo, title}.
    const mergedLeftHeader =
      extLeftHeaderRender !== undefined ? (
        <PluginSlotBoundary
          slot={ChatScalar.headerLeftHeaderRender}
          pluginId={extLeftHeaderRenderEntry!.pluginId}
        >
          {extLeftHeaderRender}
        </PluginSlotBoundary>
      ) : (
        {
          ...defaultConfig.theme.leftHeader,
          ...(extLeftTitle !== undefined ? { title: extLeftTitle } : {}),
          ...(extLeftLogo !== undefined ? { logo: extLeftLogo } : {}),
        }
      );

    return {
      ...i18nConfig,
      theme: {
        ...defaultConfig.theme,
        darkMode: isDark,
        colorPrimary,
        bubbleList: {
          ...defaultConfig.theme.bubbleList,
          // Durable history is paged by the host in a bounded block window.
          // The SDK's simulated pager adds a fixed 300 ms delay per local
          // slice and would serialize backend cursor progress behind it.
          pagination: false,
          userMessageAnchors: userMessageAnchorsConfig,
        },
        leftHeader: mergedLeftHeader,
        rightHeader: (
          <>
            <ChatUserMessageNavigation
              sessionId={chatId}
              onNavigate={navigateToHistoryUserMessage}
              onCancel={cancelPendingHistoryInteraction}
            />
            <ChatSessionInitializer />
            <ChatSessionActivation
              sessionId={chatId}
              sdkRef={chatRef}
              adapter={sdkSessionAdapter}
            />
            <RuntimeLoadingBridge
              bridgeRef={runtimeLoadingBridgeRef}
              onLoadingChange={setChatLoading}
              sessionAdapter={sdkSessionAdapter}
              sessionId={chatId}
              agentTransition={isSessionTransition || expertInputPending}
            />
            <ComposerAccessibilityLabels />
            {expertMode ? (
              <ExpertHeading
                title={expertHeaderTitle}
                owner={selectedAgent}
                ownerName={selectedAgentDisplayName}
                members={chatId ? expertMembers : []}
                historyKind={expertHistoryKind}
                contextLabel={expertHeaderContext}
              />
            ) : (
              <>
                <span className={styles.pageHeaderContext}>
                  {selectedAgentDisplayName}
                  <span>/</span>
                </span>
                <ChatHeaderTitle />
              </>
            )}
            <span className={styles.headerSpacer} />
            {expertMode && (
              <ExpertMembers
                owner={selectedAgent}
                members={expertMembers}
                agents={agents}
              />
            )}
            <ChatActionGroup />
            {pluginRightHeader}
          </>
        ),
      },
      welcome: {
        ...i18nConfig.welcome,
        nick: extNick ?? selectedAgentDisplayName,
        avatar:
          extAvatar ??
          `${import.meta.env.BASE_URL}ugsci-mono/avatars/assistant-256.png`,
        ...(extGreeting !== undefined ? { greeting: extGreeting } : {}),
        ...(extDescription !== undefined
          ? { description: extDescription }
          : {}),
        ...(extPrompts !== undefined ? { prompts: extPrompts } : {}),
        // SDK uses `render` if present and ignores the other fields.
        render: (props: WelcomeRenderProps) => (
          <ReadyChatWelcome
            adapter={sdkSessionAdapter}
            sessionId={chatId}
            pending={isSessionTransition}
          >
            {wrappedWelcomeRender ? (
              wrappedWelcomeRender(props)
            ) : (
              <ChatHome
                {...props}
                agentId={selectedAgent}
                currentSessionId={chatId}
                customGreeting={extGreeting !== undefined}
              />
            )}
          </ReadyChatWelcome>
        ),
      },
      sender: {
        ...i18nConfig?.sender,
        components: { input: LongTextPasteInput },
        beforeSubmit: handleBeforeSubmit,
        actionAffix: <ComposerSubmissionStatus />,
        getSubmitScope,
        onDraftChange,
        onDraftConsumed,
        queue:
          usesQwenPawBackend && !MESSAGE_QUEUE_ENABLED && Boolean(chatLoading)
            ? {
                ...STEER_SUBMIT_QUEUE,
                onSessionNotReady: () =>
                  message.warning(t("chat.steer.statusUnknown")),
              }
            : false,
        allowSpeech: false,
        beforeUI: (
          <>
            <ComposerTokenHighlights
              agents={agents}
              selectedAgentId={selectedAgent}
              skillNames={consoleSkills.map((skill) => skill.name)}
              commandNames={[
                ...commandSuggestions,
                ...loopSuggestions,
                ...activePluginSuggestions,
              ].map((item) => item.value)}
            />
            <div ref={setApprovalContainer} data-execution-approvals />
            {MESSAGE_QUEUE_ENABLED &&
              !rewindEditor &&
              (Boolean(chatLoading) || showDetachedRunStop) &&
              !isSessionTransition &&
              !expertInputPending && (
                <BusyDeliveryOptions
                  key={queueKey}
                  canSteer={
                    usesQwenPawBackend && Boolean(backendChatId) && isOwner
                  }
                  onDeliver={deliverDraft}
                />
              )}
            {showSenderBeforeUI && (
              <>
                {isQueueOnlyTab && (
                  <Alert
                    className={styles.composerQueueNotice}
                    type="info"
                    showIcon
                    banner
                    message={t("chat.queue.otherTabOwner")}
                  />
                )}
                <ChatSenderTabsPanel
                  bgSessionId={bgBackendSessionId}
                  queueSessionId={queueKey}
                  onRemove={handleQueueRemove}
                  onEdit={handleQueueEdit}
                  onReorder={handleQueueReorder}
                  onInterruptAndSend={handleQueueInterruptAndSend}
                  onQuote={(item) => {
                    if (
                      !addAnswerQuote(quoteDraftKey, {
                        messageId: item.id,
                        text: item.text,
                      })
                    ) {
                      message.warning(t("chat.answerQuote.limit"));
                      return;
                    }
                    getActiveSenderTextarea()?.focus();
                  }}
                  onSideSend={isQueueOnlyTab ? undefined : handleSidebarSend}
                  onSteer={handleQueueSteer}
                  steeringRunId={steeringRunId}
                  steeringAgentId={selectedAgent}
                  onClear={handleQueueClear}
                  onPauseResume={handleQueuePauseResume}
                  onRetry={handleQueueRetry}
                  onSkip={handleQueueSkip}
                />
              </>
            )}
            <AnswerQuoteComposer
              key={quoteDraftKey}
              expertConclusionScope={
                expertMode && backendChatId
                  ? { agentId: selectedAgent, chatId: backendChatId }
                  : undefined
              }
              scope={quoteDraftKey}
              rootRef={chatMessagesAreaRef}
              enabled={!isSessionTransition && isChatActivePage && !rewindEditor}
            />
            {rewindEditor}
          </>
        ),
        prefix: (
          <>
            {usesQwenPawBackend && !isSessionTransition && (
              <span data-composer-directory>
                <SessionProjectDirectory
                  compact
                  scope={sessionScope}
                  rememberSession={projectSettings}
                  className={styles.senderProjectControl}
                />
              </span>
            )}
            {usesQwenPawBackend && expertMode && expertMembers.length > 0 && (
              <ExpertComposerMention
                disabled={expertInputPending || isSessionTransition}
              />
            )}
            {!supportsAttachments && (
              <ComposerAddMenu
                commands={composerCommands}
                allowAgent={usesQwenPawBackend}
                modeControl={
                  usesQwenPawBackend && (
                    <LoopModeSelector
                      chatId={backendChatId}
                      agentId={selectedAgent}
                    />
                  )
                }
              />
            )}
            {usesQwenPawBackend ? (
              <span data-composer-approval>
                <ApprovalLevelToggle
                  sessionId={queueKey}
                  projectKey={projectSettings?.projectKey}
                  compact
                  runningConfigApprovalLevel={runningConfigApprovalLevel}
                  decisionModelConfigured={decisionModelConfigured}
                  className={styles.senderApprovalControl}
                  onChange={(sessionOverride) => {
                    sessionApprovalLevelRef.current = sessionOverride;
                  }}
                />
              </span>
            ) : approvalPresets.length > 0 ? (
              <span data-composer-approval>
                <BackendApprovalToggle
                  backend={selectedAgentBackend}
                  sessionId={queueKey}
                  compact
                  presets={approvalPresets}
                  className={styles.senderApprovalControl}
                  onChange={(settings) => {
                    backendControlsRef.current = settings;
                  }}
                />
              </span>
            ) : null}
            {(usesQwenPawBackend || backendCapabilities?.context_usage) && (
              <span data-composer-context>
                <span className={styles.senderContextAffix}>
                  <ContextUsageIndicator
                    showValue
                    scopeKey={contextInspectionScopeKey}
                    draftSources={visibleContextDraftSources}
                    details={contextDetails}
                    detailsLoading={contextDetailsLoading}
                    detailsError={contextDetailsError}
                    onOpenChange={onContextOpenChange}
                    onRetry={retryContextInspection}
                    onRemoveSource={handleRemoveContextSource}
                    removedSource={
                      contextAdmissionBusy ? null : removedContextSource
                    }
                    onUndoRemove={handleUndoContextRemoval}
                    executionBusy={contextExecutionBusy}
                    onCompact={handleCompactCommand}
                    onNew={handleNewCommand}
                  />
                </span>
              </span>
            )}
            <span data-composer-model>
              {usesQwenPawBackend && !isSessionTransition ? (
                advisorConversation ? (
                  <AdvisorModelsPill />
                ) : (
                  <SessionThinking
                    agentId={selectedAgent}
                    projectKey={projectSettings?.projectKey}
                    sessionId={queueSessionId}
                    chatId={backendChatId}
                    onDecisionConfiguredChange={handleDecisionConfiguredChange}
                  />
                )
              ) : backendCapabilities?.model_selection ? (
                <BackendModelSelector
                  backendId={selectedAgentBackend}
                  capabilities={backendCapabilities}
                />
              ) : null}
            </span>
            {voiceProvider && voiceProvider !== "disabled" ? (
              <span data-composer-voice>
                <WhisperSpeechButton
                  key={JSON.stringify([queueKey, voiceProvider])}
                  provider={voiceProvider}
                  ref={speechButtonRef}
                  onTranscription={handleSpeechTranscription}
                />
              </span>
            ) : (
              voiceProvider === "disabled" && (
                <BrowserSpeechButton
                  key={queueKey}
                  ref={speechButtonRef}
                  onTranscription={handleSpeechTranscription}
                  onOpenSettings={() => {
                    const { pathname, search, hash } = locationRef.current;
                    navigateRef.current("/settings/voice", {
                      state: { settingsReturnTo: pathname + search + hash },
                    });
                  }}
                />
              )
            )}
            {showDetachedRunStop && !chatLoading && (
              <Tooltip title={t("chat.composer.stop")}>
                <Button
                  className={styles.detachedRunStop}
                  aria-label={t("chat.composer.stop")}
                  icon={<Square size="1em" />}
                  loading={stoppingDetachedRun}
                  onClick={() => void stopBackendRun()}
                />
              </Tooltip>
            )}
            {pluginSenderPrefix}
          </>
        ),
        ...(supportsAttachments
          ? {
              attachments: {
                multiple: true,
                trigger: function (props: { disabled?: boolean }) {
                  const uploadLimit =
                    useUploadLimitStore.getState().uploadMaxSizeMb;
                  const tooltipKey = multimodalCaps.supportsMultimodal
                    ? multimodalCaps.supportsImage &&
                      !multimodalCaps.supportsVideo
                      ? "chat.attachments.tooltipImageOnly"
                      : "chat.attachments.tooltip"
                    : "chat.attachments.tooltipNoMultimodal";
                  const tooltipTitle =
                    uploadLimit !== null
                      ? `${t(tooltipKey)}, ${t(
                          "chat.attachments.fileSizeLimit",
                          {
                            limit: uploadLimit,
                          },
                        )}`
                      : t(tooltipKey);
                  return (
                    <ComposerAddMenu
                      commands={composerCommands}
                      allowAgent={usesQwenPawBackend}
                      modeControl={
                        usesQwenPawBackend && (
                          <LoopModeSelector
                            chatId={backendChatId}
                            agentId={selectedAgent}
                          />
                        )
                      }
                      uploadEnabled
                      attachmentTooltip={tooltipTitle}
                      disabled={props?.disabled}
                    />
                  );
                },
                customRequest: handleFileUpload,
              },
            }
          : {}),
        placeholder: extPlaceholder ?? t("chat.composer.placeholder"),
        disclaimer: "",
        afterUI: (
          <ComposerMetrics
            disclaimer={extDisclaimer ?? t("chat.queue.disclaimer")}
          />
        ),
        suggestions: [...baseSuggestions, ...activePluginSuggestions],
      },
      session: {
        multiple: true,
        // The URL is the source of truth for the visible conversation. Passing
        // the key even when it is undefined enables the SDK's controlled
        // session mode, so `/chat` stays an empty new-chat page and the first
        // createSession call cannot be overwritten by the previous session's
        // in-flight load.
        currentSessionId: chatId,
        hideBuiltInSessionList: true,
        api: sdkSessionApi,
        onCurrentSessionChange: (id?: string) =>
          sessionApi.activateCreatedSession(id),
      },
      api: {
        ...defaultConfig.api,
        fetch: customFetch,
        // The installed SDK filters null frames and short wire heartbeats;
        // its parser declaration only lists complete message models.
        responseParser: ((chunk: string): ParsedWireChunk => {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(chunk) as Record<string, unknown>;
          } catch {
            return { object: "message", type: "heartbeat" };
          }
          if (!payload || typeof payload !== "object") {
            return { object: "message", type: "heartbeat" };
          }
          // CoPaw's wire enum uses "cancelled"; the SDK uses "canceled".
          // Preserve cancellation instead of fabricating a completed, empty
          // assistant reply, including unfinished tool/content statuses.
          if (payload.object === "response" && payload.status === "cancelled") {
            payload.status = "canceled";
            for (const output of Array.isArray(payload.output)
              ? payload.output
              : []) {
              if (
                ["created", "in_progress", "cancelled"].includes(output.status)
              )
                output.status = "canceled";
              for (const content of Array.isArray(output.content)
                ? output.content
                : []) {
                if (
                  ["created", "in_progress", "cancelled"].includes(
                    content.status,
                  )
                )
                  content.status = "canceled";
              }
            }
          }
          markLoopModeRunning();
          sanitizeHeadlinePayload(payload, headlineStreamFilterRef.current);

          if (payloadResetsContext(payload)) {
            resetCurrentContextUsage();
          }

          for (const event of parseModelFallbackEvents(payload)) {
            const key = modelFallbackEventKey(event);
            if (pendingFallbackEventKeysRef.current.has(key)) continue;
            pendingFallbackEventKeysRef.current.add(key);
            pendingFallbackEventsRef.current.push(event);
          }

          const mediaOmitted = parseMediaOmittedNotice(payload);
          if (mediaOmitted) {
            const current = pendingMediaOmittedRef.current;
            if (
              !current ||
              mediaOmittedNoticeKey(current) !==
                mediaOmittedNoticeKey(mediaOmitted)
            ) {
              pendingMediaOmittedRef.current = mediaOmitted;
            }
          }

          if (payloadCompletesResponse(payload)) {
            const trailing = flushHeadlineFilter(
              headlineStreamFilterRef.current,
            );
            headlineStreamFilterRef.current = createHeadlineFilterState();
            const output = payload.output;
            // A completed response normally carries canonical full output,
            // which already contains any ordinary trailing prefix. Use the
            // flushed delta only when that canonical output is absent, so it
            // is neither lost nor duplicated.
            // Durable replay omits the output field after replaying the real
            // messages. Let the SDK retain them on this compact terminal.
            if (
              (Array.isArray(output) && output.length === 0) ||
              (!output && (trailing || payload.error))
            ) {
              const errorMsg =
                (payload.error as { message?: string } | undefined)?.message ||
                t("chat.emptyOutputError");
              payload.output = [
                {
                  type: "message",
                  role: "assistant",
                  content: [{ type: "text", text: trailing || errorMsg }],
                },
              ];
            }
            if (pendingFallbackEventsRef.current.length > 0) {
              const fallbackMessage = buildFallbackSystemMessage(
                pendingFallbackEventsRef.current,
                (event) =>
                  t("chat.modelFallbackNotice", {
                    from: `${event.from_provider_id || ""}:${
                      event.from_model_id || ""
                    }`.replace(/^:/, ""),
                    to: `${event.to_provider_id || ""}:${
                      event.to_model_id || ""
                    }`.replace(/^:/, ""),
                    reason: event.reason_kind || "unknown",
                  }),
              );
              const output = Array.isArray(payload.output)
                ? payload.output
                : [];
              payload.output = [fallbackMessage, ...output];
              pendingFallbackEventsRef.current = [];
              pendingFallbackEventKeysRef.current.clear();
            }
            if (pendingMediaOmittedRef.current) {
              const notice = pendingMediaOmittedRef.current;
              const reason = notice.reason ? ` (${notice.reason})` : "";
              const mediaMessage = buildMediaOmittedSystemMessage(
                notice,
                t("chat.mediaOmittedNotice", {
                  count: notice.count,
                  reason,
                }),
              );
              const output = Array.isArray(payload.output)
                ? payload.output
                : [];
              payload.output = [...output, mediaMessage];
              pendingMediaOmittedRef.current = null;
            }
          }

          if (payload.type === "turn_usage") {
            return null;
          }

          if (payload.type === "reconnect_required") {
            console.warn(
              "Chat stream buffer overflow; history resync required",
            );
            return { object: "message", type: "heartbeat" } as ReturnType<
              NonNullable<
                NonNullable<
                  IAgentScopeRuntimeWebUIOptions["api"]
                >["responseParser"]
              >
            >;
          }

          // Replay boundary marker from the reconnect stream. The
          // fast-forward wrapper strips it at the byte level; if one
          // still slips through, map it to the SDK's heartbeat no-op —
          // returning null here would crash the response builder
          // mid-stream and drop every subsequent live token.
          if (payload.type === "replay_end") {
            return { object: "message", type: "heartbeat" } as ReturnType<
              NonNullable<
                NonNullable<
                  IAgentScopeRuntimeWebUIOptions["api"]
                >["responseParser"]
              >
            >;
          }

          if (payload.type === "rate_limited") {
            const alts =
              (payload.alternatives as typeof rateLimitAlternatives) || [];
            setRateLimitAlternatives(alts);
            message.warning(t("chat.rateLimitHit"));
            return null;
          }

          return payload as unknown as ReturnType<
            NonNullable<
              NonNullable<
                IAgentScopeRuntimeWebUIOptions["api"]
              >["responseParser"]
            >
          >;
        }) as SdkResponseParser,
        replaceMediaURL: (url: string) => {
          return toDisplayUrl(url);
        },
        onFileCardClick,
        async cancel(
          data: IAgentScopeRuntimeWebUITransportContext & {
            abort?: () => void;
          },
        ) {
          const snapshot = resolveChatRequestSnapshot(
            data,
            {},
            {},
            selectedAgent,
          );
          const stopped = await cancelSdkChatRequest(data, {
            resolveBackendSessionId: (sessionId) =>
              sessionApi.getRealIdForSession(sessionId),
            stopChat: (sessionId) =>
              chatApi.stopChat(sessionId, snapshot.agentId),
            onError: (error) => {
              console.error("Failed to stop chat:", error);
              message.error(
                error instanceof Error
                  ? error.message
                  : t("chat.queue.sendFailed"),
              );
            },
          });
          if (stopped) {
            markTurnStopped(data.session_id || data.chatSessionId);
          }
        },
        async reconnect(
          data: IAgentScopeRuntimeWebUITransportContext & {
            signal?: AbortSignal;
          },
        ) {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
            ...buildAuthHeaders(),
          };

          const reconnectSessionId = data.chatSessionId || data.session_id;
          if (reconnectSessionId) {
            captureResumedTurn(
              chatRef.current?.messages.getSessionMessages(
                reconnectSessionId,
              ) ?? [],
              queueVisitRef.current,
            );
          }
          const reconnectIdentity =
            sessionApi.getSessionIdentity(reconnectSessionId);
          const snapshot = resolveChatRequestSnapshot(
            data,
            reconnectIdentity,
            {},
            selectedAgent,
          );
          const syncKey = `${snapshot.agentId}:${reconnectSessionId}`;
          if (queueSessionIdRef.current === reconnectSessionId) {
            if (
              activeRunSyncRef.current.key !== syncKey ||
              activeRunSyncRef.current.visit !== queueVisitRef.current
            ) {
              activeRunSyncRef.current = createActiveRunSync(
                syncKey,
                queueVisitRef.current,
              );
            }
            activeRunSyncRef.current.sawRunning = true;
            activeRunSyncRef.current.resumeStartedAt = performance.now();
          }
          const syncState = activeRunSyncRef.current;
          const recovery = syncState.recovery;
          const releaseAttempt = () => {
            if (
              syncState.key === syncKey &&
              activeRunSyncRef.current === syncState &&
              queueVisitRef.current === syncState.visit &&
              syncState.recovery === recovery
            )
              syncState.resumeStartedAt = null;
          };
          // Attaching to a live turn only invalidates this session's stop.
          clearTurnStopped(snapshot.sessionId);
          headers["X-Agent-Id"] = snapshot.agentId;
          const usageTurn = useTurnUsageStore
            .getState()
            .beginTurn(snapshot.agentId, snapshot.sessionId);
          headlineStreamFilterRef.current = createHeadlineFilterState();
          let response: Response;
          try {
            response = await fetch(
              getApiUrl("/console/chat?materialized_replay=1"),
              {
                method: "POST",
                headers,
                body: JSON.stringify({
                  reconnect: true,
                  session_id: snapshot.sessionId,
                  user_id: snapshot.userId,
                  channel: snapshot.channel,
                }),
                signal: data.signal,
              },
            );
          } catch (error) {
            releaseAttempt();
            throw error;
          }
          if (!response.ok) releaseAttempt();

          const displayChatId = chatIdRef.current;
          const canonicalChatId = displayChatId
            ? sessionApi.getRealIdForSession(displayChatId) || displayChatId
            : null;

          // Fast-forward the replayed section: render the already
          // generated part instantly instead of re-animating it.
          return wrapChatResponseUsageStream(
            batchLiveChatDeltas(
              wrapReplayFastForward(response, "materialized", () => {
                if (displayChatId && canonicalChatId) {
                  recoverReplayOverflow(
                    displayChatId,
                    canonicalChatId,
                    snapshot.agentId,
                  );
                }
              }),
              data.signal,
            ),
            chatRef,
            usageTurn,
            usesQwenPawBackend
              ? () =>
                  document.dispatchEvent(new Event(SESSION_LIST_REFRESH_EVENT))
              : undefined,
          );
        },
      },
      customToolRenderConfig,
      request: requestOptions,
      cards: {
        // CoPaw still owns assistant Markdown/media/artifact rendering. User
        // request extensions use the SDK's public request seam above.
        AgentScopeRuntimeResponseCard: HostResponseCard,
        [HISTORY_MESSAGE_WINDOW_CARD]: HistoryMessageWindowCard,
        Audios: DownloadableAudios,
        ...pluginCards,
      },
      actions: {
        list: [
          {
            icon: (
              <span title={t("common.copy")}>
                <Copy />
              </span>
            ),
            onClick: ({ data }: { data: CopyableResponse }) => {
              void copyResponse(data);
            },
          },
          ...(usesQwenPawBackend ||
          (backendCapabilities?.fork_mode &&
            backendCapabilities.fork_mode !== "none")
            ? [
                {
                  key: "fork",
                  render: ({ data }: { data: CopyableResponse }) => (
                    <TurnForkAction
                      data={data}
                      chatId={backendChatId || undefined}
                      agentId={selectedAgent}
                      onFork={forkResponse}
                      title={t("chat.fork")}
                    />
                  ),
                },
              ]
            : []),
          {
            render: ({
              data,
            }: {
              data: { created_at?: number; completed_at?: number };
            }) => {
              return (
                <span style={timestampStyle}>
                  {formatMessageTime(
                    data?.completed_at ?? data?.created_at ?? 0,
                  )}
                </span>
              );
            },
          },
          ...pluginActions,
        ],
        replace: !usesQwenPawBackend,
        right: false,
      },
      requestActions: {
        list: [
          {
            render: ({ data }: { data: { created_at?: number } }) => {
              return (
                <span style={timestampStyle}>
                  {formatMessageTime(data?.created_at ?? 0)}
                </span>
              );
            },
          },
          {
            icon: (
              <span title={t("common.copy")}>
                <Copy />
              </span>
            ),
            onClick: ({
              data,
            }: {
              data: { input?: Array<{ content?: unknown }> };
            }) => {
              const text = (data?.input || [])
                .map(extractUserMessageText)
                .join("\n")
                .trim();
              if (text) {
                void copyText(text)
                  .then(() => message.success(t("common.copied")))
                  .catch(() => message.error(t("common.copyFailed")));
              }
            },
          },
          { render: renderEditAction },
          ...pluginRequestActions,
        ],
      },
    } as unknown as IAgentScopeRuntimeWebUIOptions;
  }, [
    customFetch,
    cancelPendingHistoryInteraction,
    navigateToHistoryUserMessage,
    copyResponse,
    renderEditAction,
    renderEditRequest,
    rewindEditor,
    forkResponse,
    submitSteer,
    hasPendingSteer,
    getSubmitScope,
    onDraftChange,
    onDraftConsumed,
    readSubmissionDraft,
    chatLoading,
    handleFileUpload,
    t,
    i18n.language,
    isDark,
    previewTheme,
    multimodalCaps,
    customToolRenderConfig,
    pluginCards,
    extScalar,
    extLists,
    consoleSkills,
    loopAvailableModes,
    advisorConversation,
    projectSettings,
    backendChatId,
    decisionModelConfigured,
    handleDecisionConfiguredChange,
    selectedAgent,
    selectedAgentBackend,
    selectedAgentDisplayName,
    expertHeaderTitle,
    expertHeaderContext,
    expertMembers,
    expertHistoryKind,
    expertMode,
    expertInputPending,
    backendCapabilities,
    backendCommands,
    approvalPresets,
    usesQwenPawBackend,
    supportsAttachments,
    runningConfigApprovalLevel,
    captureRequestContext,
    inputKey,
    trackComposerSubmission,
    queueSessionId,
    onFileCardClick,
    voiceProvider,
    handleSpeechTranscription,
    isWideMode,
    hasQueueItems,
    isQueueOnlyTab,
    showSenderBeforeUI,
    chatLoading,
    showDetachedRunStop,
    stoppingDetachedRun,
    stopBackendRun,
    handleQueueRemove,
    handleQueueEdit,
    handleQueueReorder,
    handleQueueInterruptAndSend,
    handleSidebarSend,
    handleQueueSteer,
    steeringRunId,
    deliverDraft,
    handleQueueClear,
    handleQueuePauseResume,
    handleQueueRetry,
    handleQueueSkip,
    handleCompactCommand,
    handleNewCommand,
    isMobile,
    sessionScope,
    pageStyle,
    isOwner,
    bgTaskCount,
    bgBackendSessionId,
    chatId,
    sdkSessionApi,
    sdkSessionAdapter,
    isSessionTransition,
    queueKey,
    quoteDraftKey,
    isChatActivePage,
    composerDraftKey,
    contextDraftSources,
    visibleContextDraftSources,
    contextAdmissionBusy,
    contextAdmissionRevision,
    contextDetails,
    contextInspectionScopeKey,
    contextDetailsLoading,
    contextDetailsError,
    onContextOpenChange,
    retryContextInspection,
    handleRemoveContextSource,
    removedContextSource,
    handleUndoContextRemoval,
    invalidateContextUndo,
    contextExecutionBusy,
    agents,
    isComposingRef,
    message,
    recoverReplayOverflow,
  ]);

  // Skip an SDK layout/theme pass on host-only changes. SDK state and
  // subscribed contexts still update independently, including live replies.
  const chatRuntime = useMemo(
    () => (
      <AgentScopeRuntimeWebUI
        ref={chatRef}
        key={refreshKey}
        options={options}
      />
    ),
    [refreshKey, options],
  );

  // UGSci merge guard: navigation belongs to the route, not the SDK session.
  // Keep the selected tab, search field and scroll position during resolution.
  const expertNavigation = expertMode && isChatRoute && (
    <ExpertChatNavigation
      {...expertWorkspace.navigationProps}
      approvals={approvals}
    />
  );
  const chatSurface = (
    <TerminalDock
      scope={sessionScope}
      isDark={isDark}
      open={!isSessionTransition && terminalEnabled && terminalOpen}
      setOpen={setTerminalOpen}
    >
      <ChatFilesLayout
        data-chat-home-host
        data-expert-mode={expertMode || undefined}
        data-global-search-chat={backendChatId || chatId}
        data-global-search-agent={selectedAgent}
        scope={sessionScope}
        scopeKey={currentSessionFilesScopeKey}
        transitioning={isSessionTransition}
        runtimeSessionId={bgBackendSessionId}
        dispatch={dispatchFilesDrawer}
        onClickCapture={handleInternalFileLink}
        onClick={
          topicDraft
            ? (event) => {
                const target = event.target;
                if (
                  target instanceof Element &&
                  event.currentTarget.contains(target) &&
                  !target.closest("nav[data-expanded]") &&
                  !target.closest(
                    ".qwenpaw-sender-actions-btn, .ant-sender-actions-btn",
                  ) &&
                  target.closest(
                    'button:not(:disabled), [role="menuitem"], [role="option"]',
                  )
                )
                  saveExpertTopic();
              }
            : undefined
        }
      >
        {expertSidebarTarget
          ? createPortal(expertNavigation, expertSidebarTarget)
          : expertNavigation}
        {/* Main chat area */}
        <div className={styles.chatMainArea}>
          {(!expertMode || expertWorkspace.continueWithAvailable) &&
            expertInputPending &&
            expertWorkspace.navigationProps.loadError && (
              <Alert
                type="warning"
                showIcon
                message={expertWorkspace.navigationProps.loadError}
                action={
                  <>
                    <Button
                      loading={expertWorkspace.navigationProps.retrying}
                      onClick={expertWorkspace.navigationProps.onRetry}
                    >
                      {t("common.retry")}
                    </Button>
                    {expertWorkspace.continueWithAvailable && (
                      <Button onClick={expertWorkspace.continueWithAvailable}>
                        {t(
                          expertWorkspace.coordinatorOnly
                            ? "expertChat.continueCoordinator"
                            : "expertChat.continueAvailable",
                        )}
                      </Button>
                    )}
                  </>
                }
              />
            )}
          <div
            ref={chatMessagesAreaRef}
            onChangeCapture={
              topicDraft
                ? (event) => {
                    if (
                      event.target instanceof HTMLInputElement &&
                      event.target.type === "file" &&
                      event.target.files?.length
                    )
                      saveExpertTopic();
                  }
                : undefined
            }
            data-chat-wide={isWideMode ? "true" : "false"}
            onClick={focusMessageScrollerOnClick}
            onScrollCapture={handleHistoryScroll}
            className={[
              styles.chatMessagesArea,
              historyViewActive && styles.historyMode,
              isWideMode && styles.wideMode,
              advisorConversation && styles.advisorComposer,
            ]
              .filter(Boolean)
              .join(" ")}
          >
            <ChatBottomFollow
              rootRef={chatMessagesAreaRef}
              sessionId={chatId}
              disabled={historyViewActive || isSessionTransition}
            />
            {historyLoadFailed && (
              <Alert
                banner
                className={styles.historyNotice}
                icon={<TriangleAlert size={16} />}
                type="error"
                message={t(
                  "chat.olderHistoryLoadFailed",
                  "Failed to load older messages",
                )}
                action={
                  <Tooltip title={t("common.retry", "Retry")}>
                    <Button
                      aria-label={t("common.retry", "Retry")}
                      icon={<RotateCw size={15} />}
                      size="small"
                      type="text"
                      onClick={() => {
                        const target = chatMessagesAreaRef.current;
                        if (!target) return;
                        historyLoadFailedRef.current = false;
                        loadOlderHistory(target);
                      }}
                    />
                  </Tooltip>
                }
              />
            )}
            <LongTextPasteProvider
              enabled={supportsAttachments}
              scopeKey={queueKey}
            >
              <RichFileReferenceInputProvider
                onOpenReference={(reference, trigger) =>
                  void openInlineFileReference(reference, trigger)
                }
              >
                <ChatSessionTransition
                  adapter={sdkSessionAdapter}
                  approvalHost={approvalHost}
                  approvalAnchor={approvalContainer}
                  submitting={contextAdmissionBusy}
                  sessionId={chatId}
                  pending={isSessionTransition || expertWorkspace.navigating}
                  error={routeResolution.error}
                  onRetry={retrySession}
                >
                  {!isAgentTransition && (
                    <TurnFilesScopeProvider value={sessionScope}>
                      <SessionModelControlContext.Provider
                        value={
                          usesQwenPawBackend &&
                          !advisorConversation &&
                          !isSessionTransition
                            ? sessionModelControl
                            : null
                        }
                      >
                        <StoppedRequestContext.Provider
                          value={renderStoppedActions}
                        >
                          <ReplyRecoveryContext.Provider
                            value={
                              replyRecovery?.visit === queueVisit
                                ? replyRecovery
                                : null
                            }
                          >
                            <ExpansionContext.Provider
                              value={queueVisit.expansion}
                            >
                              <HistoryFilesInWindow.Provider
                                value={historyViewActive}
                              >
                                {chatRuntime}
                              </HistoryFilesInWindow.Provider>
                            </ExpansionContext.Provider>
                          </ReplyRecoveryContext.Provider>
                        </StoppedRequestContext.Provider>
                      </SessionModelControlContext.Provider>
                    </TurnFilesScopeProvider>
                  )}
                </ChatSessionTransition>
                <AgentMentionController
                  active={isChatActivePage && !isSessionTransition}
                  theme={isDark ? "dark" : "light"}
                  agents={agents}
                  selectedAgent={selectedAgent}
                />
              </RichFileReferenceInputProvider>
            </LongTextPasteProvider>
            <ChatWidthControls rootRef={chatMessagesAreaRef} />
          </div>

          {/* Rate-limit guidance banner */}
          {usesQwenPawBackend && rateLimitAlternatives.length > 0 && (
            <div className={styles.rateLimitBanner}>
              <span className={styles.rateLimitText}>
                {t("chat.rateLimitMessage")}
              </span>
              <div className={styles.rateLimitActions}>
                {rateLimitAlternatives.slice(0, 3).map((alt) => (
                  <Button
                    key={`${alt.provider_id}/${alt.model_id}`}
                    size="small"
                    type="default"
                    onClick={async () => {
                      try {
                        await providerApi.setActiveLlm({
                          provider_id: alt.provider_id,
                          model: alt.model_id,
                          scope: "agent",
                          agent_id: selectedAgent,
                        });
                        window.dispatchEvent(new CustomEvent("model-switched"));
                        message.success(
                          t("chat.rateLimitSwitched", {
                            model: alt.model_name,
                          }),
                        );
                        setRateLimitAlternatives([]);
                      } catch {
                        message.error(t("modelSelector.switchFailed"));
                      }
                    }}
                  >
                    {alt.model_name}
                  </Button>
                ))}
                <Button
                  size="small"
                  type="link"
                  onClick={() => setRateLimitAlternatives([])}
                >
                  {t("common.close")}
                </Button>
              </div>
            </div>
          )}

          <ApprovalQueueOverlay
            focusedRequestId={approvalRequestId}
            focusKey={location.key}
            container={approvalHost}
            items={
              isChatActivePage && approvalSessionId
                ? Array.from(approvalRequests.values()).filter((request) =>
                    isApprovalInCurrentScope(
                      request,
                      selectedAgent,
                      approvalSessionId,
                      isSessionTransition,
                    ),
                  )
                : []
            }
            renderItem={(request) => {
              const renderer = approvalRenderers.get(request.sourceType);
              const CustomApprovalCard = renderer?.item.render;
              const defaultApprovalCard = (
                <ApprovalCard
                  compact
                  requestId={request.requestId}
                  agentId={request.agentId}
                  ownerAgentId={request.ownerAgentId}
                  toolName={request.toolName}
                  toolSource={request.toolSource}
                  severity={request.severity}
                  findingsCount={request.findingsCount}
                  findingsSummary={request.findingsSummary}
                  toolParams={request.toolParams}
                  reasoning={request.reasoning}
                  createdAt={request.createdAt}
                  timeoutSeconds={request.timeoutSeconds}
                  sessionId={request.sessionId}
                  rootSessionId={request.rootSessionId}
                  isGeneralized={request.isGeneralized}
                  exactTarget={request.exactTarget}
                  similarTarget={request.similarTarget}
                  approvalBehavior={request.approvalBehavior}
                  onApprove={(reqId, scope) => handleApprove(reqId, scope)}
                  onDeny={handleDeny}
                  onCancel={() => {
                    const routeChatId = chatIdRef.current;
                    const routeIdentity =
                      sessionApi.getSessionIdentity(routeChatId);
                    const rootSessionId =
                      request.rootSessionId || request.sessionId;
                    const resolvedChatId = resolveBackendChatId(routeChatId);

                    if (
                      sessionSwitch.canSubmit() &&
                      !isSessionTransitionRef.current &&
                      rootSessionId &&
                      routeIdentity.sessionId === rootSessionId &&
                      resolvedChatId
                    ) {
                      console.log(
                        "[Chat] Calling stopChat with:",
                        resolvedChatId,
                      );
                      chatApi
                        .stopChat(resolvedChatId)
                        .then(() => {
                          console.log("[Chat] stopChat succeeded");
                          setApprovals((prev) =>
                            prev.filter(
                              (item) => item.root_session_id !== rootSessionId,
                            ),
                          );
                        })
                        .catch((err) => {
                          console.error("[Chat] stopChat failed:", err);
                        });
                    } else {
                      console.warn(
                        "[Chat] Ignoring stale approval cancel target",
                      );
                    }
                  }}
                />
              );
              return CustomApprovalCard ? (
                <PluginSlotBoundary
                  slot={`approval:${request.sourceType}`}
                  pluginId={renderer.pluginId}
                  fallback={defaultApprovalCard}
                >
                  <CustomApprovalCard
                    approval={request}
                    onResolved={() => dismissApproval(request.requestId)}
                  />
                </PluginSlotBoundary>
              ) : (
                defaultApprovalCard
              );
            }}
          />

          <Modal
            open={usesQwenPawBackend && showModelPrompt}
            closable={false}
            footer={null}
            width={480}
            styles={{
              content: isDark
                ? {
                    background: "var(--app-surface)",
                    boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
                  }
                : undefined,
            }}
          >
            <Result
              icon={
                <ExclamationCircleOutlined
                  size="1em"
                  style={{ color: "#faad14" }}
                />
              }
              title={
                <span
                  style={{
                    color: isDark ? "rgba(255,255,255,0.88)" : undefined,
                  }}
                >
                  {t("modelConfig.promptTitle")}
                </span>
              }
              subTitle={
                <span
                  style={{
                    color: isDark ? "rgba(255,255,255,0.55)" : undefined,
                  }}
                >
                  {t("modelConfig.promptMessage")}
                </span>
              }
              extra={[
                <Button key="skip" onClick={() => setShowModelPrompt(false)}>
                  {t("modelConfig.skipButton")}
                </Button>,
                <Button
                  key="configure"
                  type="primary"
                  icon={<SettingOutlined size="1em" />}
                  onClick={() => {
                    setShowModelPrompt(false);
                    navigate("/models");
                  }}
                >
                  {t("modelConfig.configureButton")}
                </Button>,
              ]}
            />
          </Modal>
        </div>
        {/* End of main chat area */}
      </ChatFilesLayout>
    </TerminalDock>
  );
  const askInSideChat = useWorkspaceSideChat(
    sessionScope,
    sessionApi.getSessionIdentity(queueSessionId).userId || DEFAULT_USER_ID,
    !isSessionTransition && isChatActivePage &&
      new URLSearchParams(location.search).get("sidePanel") !== "1",
  );
  return (
    <WorkspaceQuoteProvider
      scope={sessionScope}
      draftKey={quoteDraftKey}
      enabled={!isSessionTransition && isChatActivePage}
      askInSideChat={askInSideChat}
    >
      <ExpertGroupPresentation.Provider
        value={expertMode && expertMembers.length ? selectedAgent : undefined}
      >
        <ExpertSpeaker.Provider value={expertMode ? selectedAgent : undefined}>
          <ExpertRetryContext.Provider
            value={
              expertMode &&
              usesQwenPawBackend &&
              expertMembers.length &&
              !expertInputPending &&
              !chatLoading &&
              !showDetachedRunStop &&
              !isSessionTransition
                ? retryExpert
                : null
            }
          >
            <ChatImageMenu scope={queueKey}>{chatSurface}</ChatImageMenu>
            {sideChat?.source === queueKey && (
              <aside
                className={styles.queueSideChat}
                aria-label={t("chat.queue.sidebarTitle")}
              >
                <header>
                  {t("chat.queue.sidebarTitle")}
                  <button
                    type="button"
                    aria-label={t("common.close")}
                    onClick={() => setSideChat(null)}
                  >
                    ×
                  </button>
                </header>
                <iframe
                  title={t("chat.queue.sidebarTitle")}
                  src={`/chat/${encodeURIComponent(sideChat.id)}?sidePanel=1`}
                />
              </aside>
            )}
          </ExpertRetryContext.Provider>
        </ExpertSpeaker.Provider>
      </ExpertGroupPresentation.Provider>
    </WorkspaceQuoteProvider>
  );
}
