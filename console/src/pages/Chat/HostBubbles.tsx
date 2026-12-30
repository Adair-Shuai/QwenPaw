import { ExpertAvatar } from "./components/ExpertIdentity";
import { ExpertGroupReplies } from "./components/ExpertGroupReplies";
import { collectExpertReplies } from "./expertReplies";
import {
  ExpertGroupPresentation,
  ExpertSpeaker,
} from "../../utils/expertChatModePreference";
import { ResponseExpansionId } from "../../components/Chat/expansionState";
import { getHistoryContentFragment } from "./sessionApi/historyFragments";
import { contentToRequestParts, type CopyableResponse } from "./utils";
import { ForkBoundary } from "./ForkBoundary";
import {
  projectTurnTimeline,
  type TimelineRow,
  selectTurnSteerReceipts,
  type SteerResponseMetadata,
} from "./steerTimeline";
import { useSteerStore, EMPTY_STEERS } from "../../stores/steerStore";
/**
 * pages/Chat/HostBubbles.tsx — host-side response renderer for CoPaw-specific
 * Markdown, media download, artifact, and plugin behavior.
 *
 * Why wrappers:
 * - We register HostResponseCard into options.cards so the SDK Cards
 *   dispatcher invokes it instead of the vendor default.
 * - The wrapper itself subscribes to the chat extension registry via hooks,
 *   so it re-renders when plugins register/dispose — no need to rebuild the
 *   parent useMemo (and avoid re-mounting bubbles on every plugin change).
 *
 * SDK 1.2 integrations use the public request.render/prepend/append seam.
 * HostRequestCard retains the original vendor-card wrapper for callers that
 * register it directly; do not also configure the same public request slots.
 * Vendor response primitives remain private dependencies because CoPaw
 * replaces individual Markdown/media/tool rendering rather than only framing
 * the default response bubble.
 */
import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { StoppedRequestContext } from "./hooks/useMessageEditResend";
import { ReplyRecoveryContext } from "./replyRecoveryContext";
import { displayExpertRequest } from "./readOrchestrationPrompt";
import { useContextSelector } from "use-context-selector";
import { ChatAnywhereMessagesContext } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereMessagesContext";
import VendorRequestCard from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Request/Card";
import AgentScopeRuntimeResponseBuilder from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Builder";
import ResponseActions from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Actions";
import ResponseError from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Error";
import ResponseReasoning from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Reasoning";
import ResponseTool from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/AgentScopeRuntime/Response/Tool";
import {
  AgentScopeRuntimeContentType,
  AgentScopeRuntimeMessageType,
  AgentScopeRuntimeRunStatus,
  Bubble,
  DefaultCards,
  Markdown,
  type IAgentScopeRuntimeMessage,
  type IAgentScopeRuntimeResponse,
} from "@agentscope-ai/chat";
import { useChatAnywhereOptions } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereOptionsContext";
import { Avatar, Button, Flex, Spin } from "antd";
import {
  UgsciAssistantVisual,
  type AssistantVisualState,
} from "@/components/UgsciAssistantVisual";
import {
  describeExecutionStep,
  summarizeToolSteps,
  toolIssueTarget,
} from "./components/executionStepModel";
import { useToolCallTurnEnded } from "@/components/Chat/ToolCards/shared/ToolCallTurnContext";
import { useTranslation } from "react-i18next";
import { AlertTriangle } from "lucide-react";
import { hasTruncatedModelOutput } from "./completionNotice";
import { AssistantMarkdown } from "./AssistantMarkdown";
import { collectWebSources, WebSourceContext } from "./webSearchSources";
import { ExternalMarkdownLink } from "../../components/Markdown/externalLinkComponents";
import { useEffectiveFontSize } from "@/contexts/FontSizeContext";
import { stripScrollHeadlines } from "./headlineFilter";
import {
  useChatScalarSnapshot,
  useChatListSnapshot,
} from "../../plugins/registry/useChatExtensions";
import { ChatScalar, ChatList } from "../../plugins/registry/slotKeys";
import { PluginSlotBoundary } from "../../plugins/registry/PluginSlotBoundary";
import type {
  ChatRequestData,
  ChatResponseData,
} from "../../plugins/registry/types";
import { DownloadableAudios } from "../../components/Chat/MediaDownload";
import { ToolCallTurnBoundary } from "./turnEndedProvider";
import ResponseArtifactList from "../../features/files-workspace/ResponseArtifactList";
import { ReplyFileProvider } from "../../features/files-workspace/ReplyFileReferences";
import TurnFileSummary from "../../features/files-workspace/TurnFileSummary";
import {
  HistoryFilesInWindow,
  useTurnFilesScope,
} from "../../features/files-workspace/TurnFilesScope";
import { SessionModelControlContext } from "../../features/thinking/sessionModelControl";
import { isToolLikeResponseMessageType } from "./responseMessageTypes";
import {
  countCollapsedSteps,
  filterThinkingMessages,
  findActiveStepBlockIndex,
  findLastStepBlockIndex,
  getCollapsedGroupStatus,
  getCollapsedStepPresentation,
  getCollapsedStepRenderKey,
  getResponseMessageDisplayMode,
  groupResponseMessages,
} from "./messageDisplay";
import styles from "./HostBubbles.module.less";
import LazyAccordion from "./LazyAccordion";
import {
  getAssistantMessageDisplayPreference,
  getShowThinkingPreference,
  subscribeChatDisplayPreference,
  type AssistantMessageDisplayPreference,
} from "../../utils/chatDisplayPreference";
import {
  MeasuredMessageWindow,
  RESPONSE_WINDOW_LIMIT,
} from "./MeasuredMessageWindow";
import {
  createMessageWindowState,
  MessageWindowStateContext,
} from "./messageWindowState";

function ResponseWindow<T>({
  items,
  id,
  fragmented,
  itemKey,
  render,
}: {
  items: T[];
  fragmented?: boolean;
  id: string;
  itemKey: (item: T, index: number) => string;
  render: (item: T, index: number) => React.ReactNode;
}) {
  return (
    <MeasuredMessageWindow
      cacheKey={id}
      fragmented={fragmented}
      ids={items.map(itemKey)}
      estimate={120}
      maxItems={RESPONSE_WINDOW_LIMIT}
    >
      {(index) => render(items[index], index)}
    </MeasuredMessageWindow>
  );
}

function sortByOrder<T extends { item: { order?: number } }>(arr: T[]): T[] {
  return arr
    .slice()
    .sort((a, b) => (a.item.order ?? 100) - (b.item.order ?? 100));
}

const DeferHistoryContentContext = React.createContext(true);

export function EagerHistoryContent({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DeferHistoryContentContext.Provider value={false}>
      <HistoryFilesInWindow.Provider value={false}>
        {children}
      </HistoryFilesInWindow.Provider>
    </DeferHistoryContentContext.Provider>
  );
}

export function DeferredHistoryContent({
  children,
  enabled,
}: {
  children: React.ReactNode;
  enabled: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(
    () => !enabled || typeof IntersectionObserver === "undefined",
  );

  useEffect(() => {
    if (!enabled || nearViewport || !rootRef.current) return undefined;
    const root = rootRef.current.closest<HTMLElement>(
      '[data-history-message-window="true"], ' +
        '[class*="chat-anywhere-message-list-bubble-scroll"]',
    );
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        setNearViewport(true);
        observer.disconnect();
      },
      { root, rootMargin: "300px 0px" },
    );
    observer.observe(rootRef.current);
    return () => observer.disconnect();
  }, [enabled, nearViewport]);

  const showContent = !enabled || nearViewport;
  return (
    <div
      ref={rootRef}
      className={showContent ? undefined : styles.deferredHistoryContent}
    >
      {showContent ? children : null}
    </div>
  );
}

const HostMessage = React.memo(function HostMessage({
  data,
}: {
  data: IAgentScopeRuntimeMessage;
}) {
  const replaceMediaURL = useChatAnywhereOptions(
    (options) => options.api?.replaceMediaURL,
  );
  const onFileCardClick = useChatAnywhereOptions(
    (options) => options.api?.onFileCardClick,
  );
  const formatMediaURL = (url?: string) =>
    url ? replaceMediaURL?.(url) || url : url;
  const baseFontSize = useEffectiveFontSize();
  const metadata = (
    data as IAgentScopeRuntimeMessage & {
      metadata?: Record<string, unknown> | null;
    }
  ).metadata;
  const history = Boolean(metadata?.qwenpaw_history);
  const deferHistoryContent = React.useContext(DeferHistoryContentContext);

  if (!data.content?.length) return null;

  // A prepended page shifts local indices but not transcript positions.
  const fragment = getHistoryContentFragment({ metadata });
  const contentId = (index: number) => {
    const absolute = (fragment?.content_start ?? 0) + index;
    const skipped =
      fragment?.serialized_start !== undefined &&
      absolute >= (fragment.serialized_content_index ?? fragment.content_start);
    return `${data.id}:${absolute + (skipped ? 1 : 0)}`;
  };

  return (
    <>
      <ResponseWindow
        items={data.content}
        fragmented={Boolean(fragment)}
        id={`${data.id}:content`}
        itemKey={(_item, index) => contentId(index)}
        render={(item, index) => {
          switch (item.type) {
            case AgentScopeRuntimeContentType.TEXT:
              return (
                <DeferredHistoryContent
                  key={index}
                  enabled={history && deferHistoryContent}
                >
                  <div
                    data-global-search-message={data.id}
                    data-answer-quote-source={
                      data.role === "assistant"
                        ? `${data.id}:${index}`
                        : undefined
                    }
                    className={styles.quoteResponse}
                    data-quote-response={
                      data.role === "assistant" ? "true" : undefined
                    }
                  >
                    {history ? (
                      <AssistantMarkdown
                        // Commit the new prefix before the history window
                        // measures the anchor, bypassing deferred text reuse.
                        key={
                          fragment &&
                          fragment.text_content_index ===
                            fragment.content_start + index
                            ? fragment.text_start
                            : 0
                        }
                        messageId={contentId(index)}
                        content={stripScrollHeadlines(item.text)}
                        interactiveLists={
                          data.role === "assistant" && !fragment
                        }
                        cursor={false}
                        isStreaming={false}
                      />
                    ) : (
                      <AssistantMarkdown
                        messageId={contentId(index)}
                        content={item.text}
                        interactiveLists={
                          data.role === "assistant" &&
                          (data.status ?? item.status) ===
                            AgentScopeRuntimeRunStatus.Completed
                        }
                        cursor={
                          item.status === AgentScopeRuntimeRunStatus.InProgress
                        }
                        // Native text deltas omit content.status; the message owns
                        // their lifecycle. Keep the legacy cursor separate.
                        isStreaming={
                          (item.status ?? data.status) ===
                          AgentScopeRuntimeRunStatus.InProgress
                        }
                      />
                    )}
                  </div>
                </DeferredHistoryContent>
              );
            case AgentScopeRuntimeContentType.REFUSAL:
              return (
                <Markdown
                  key={index}
                  content={item.refusal}
                  raw
                  baseFontSize={baseFontSize}
                />
              );
            case AgentScopeRuntimeContentType.IMAGE:
              return (
                <DefaultCards.Images
                  key={index}
                  data={[{ url: formatMediaURL(item.image_url) }]}
                />
              );
            case AgentScopeRuntimeContentType.VIDEO:
              return (
                <DefaultCards.Videos
                  key={index}
                  data={[
                    {
                      poster: formatMediaURL(item.video_poster),
                      src: formatMediaURL(item.video_url) || "",
                    },
                  ]}
                />
              );
            case AgentScopeRuntimeContentType.FILE:
              return (
                <DefaultCards.Files
                  key={index}
                  data={[
                    {
                      name: item.file_name || item.fileName || item.file_id,
                      size: item.file_size,
                      url: formatMediaURL(item.file_url),
                    },
                  ]}
                  onClick={onFileCardClick}
                />
              );
            case AgentScopeRuntimeContentType.AUDIO:
              return (
                <DownloadableAudios
                  key={index}
                  data={[
                    { src: formatMediaURL(item.audio_url || item.data) || "" },
                  ]}
                />
              );
            default:
              return <div key={index}>{JSON.stringify(item)}</div>;
          }
        }}
      />
    </>
  );
});

const ResponseMessage = React.memo(function ResponseMessage({
  item,
}: {
  item: IAgentScopeRuntimeMessage;
}) {
  return renderResponseMessageContent(item);
});

function renderResponseMessage(item: IAgentScopeRuntimeMessage) {
  // The SDK keeps unchanged messages by reference across live updates.
  return <ResponseMessage key={responseMessageKey(item)} item={item} />;
}

function responseMessageKey(item: IAgentScopeRuntimeMessage) {
  return isToolLikeResponseMessageType(item.type)
    ? AgentScopeRuntimeResponseBuilder.getToolMessageKey(item) || item.id
    : item.id;
}

function renderResponseMessageContent(item: IAgentScopeRuntimeMessage) {
  if (
    getHistoryContentFragment(item)?.serialized_start !== undefined &&
    !item.content?.length
  )
    return <Spin size="small" />;
  if (isToolLikeResponseMessageType(item.type)) {
    return <ResponseTool key={responseMessageKey(item)} data={item} />;
  }
  switch (item.type) {
    case AgentScopeRuntimeMessageType.MESSAGE:
      return <HostMessage key={responseMessageKey(item)} data={item} />;
    case AgentScopeRuntimeMessageType.MCP_APPROVAL_REQUEST:
      return (
        <ResponseTool key={responseMessageKey(item)} data={item} isApproval />
      );
    case AgentScopeRuntimeMessageType.REASONING:
      return (
        <div key={responseMessageKey(item)} className={styles.reasoningStep}>
          <ResponseReasoning
            data={
              item.content.length > 1
                ? {
                    ...item,
                    content: [
                      {
                        type: AgentScopeRuntimeContentType.TEXT,
                        status: item.status,
                        text: item.content
                          .filter(
                            (part) =>
                              part.type === AgentScopeRuntimeContentType.TEXT,
                          )
                          .map((part) => part.text)
                          .join("\n\n"),
                      },
                    ],
                  }
                : item
            }
          />
        </div>
      );
    case AgentScopeRuntimeMessageType.ERROR:
      return <ResponseError key={responseMessageKey(item)} data={item} />;
    case AgentScopeRuntimeMessageType.HEARTBEAT:
      return null;
    default:
      console.warn(`[WIP] Unknown message type: ${item.type}`);
      return null;
  }
}

function StoppedRequestActions({ messageId }: { messageId?: string }) {
  const request = useContextSelector(ChatAnywhereMessagesContext, (context) => {
    const messages = context?.messages ?? [];
    const at = messages.findIndex((item) => item.id === messageId);
    const previous = messages[at - 1];
    return previous?.role === "user"
      ? previous.cards?.find(
          (card) => card.code === "AgentScopeRuntimeRequestCard",
        )?.data
      : undefined;
  });
  const render = React.useContext(StoppedRequestContext);
  return request && render ? render(displayExpertRequest(request)) : null;
}

function EmptyResponseFork({ data }: { data: IAgentScopeRuntimeResponse }) {
  const actions = useChatAnywhereOptions((options) => options.actions?.list);
  const action = actions?.find(
    (item) => (item as { key?: string }).key === "fork",
  );
  return action?.render ? (
    <div className={styles.emptyResponseActions}>
      {React.createElement(action.render, { data })}
    </div>
  ) : null;
}

// File ownership belongs to the complete response, never an individual
// timeline segment (which may be marked completed while the turn still runs).
function ResponseFiles({ data }: { data: IAgentScopeRuntimeResponse }) {
  const scope = useTurnFilesScope();
  const filesInWindow = React.useContext(HistoryFilesInWindow);
  if (!AgentScopeRuntimeResponseBuilder.maybeDone(data)) return null;
  const { client_message_id, metadata } = data as unknown as {
    client_message_id?: string;
    metadata?: { synthetic_response_id?: boolean; qwenpaw_history?: boolean };
  };
  // Keep live replies polling for their final capture even when the reader
  // scrolls back. Only the retained SDK copies of history are hidden.
  if (filesInWindow && metadata?.qwenpaw_history) return null;
  const fallback = (
    <ResponseArtifactList messages={data.output} scope={scope} />
  );
  if (!scope) return fallback;
  return (
    <TurnFileSummary
      key={data.id}
      scope={scope}
      responseId={metadata?.synthetic_response_id ? undefined : data.id}
      clientMessageId={client_message_id}
      completed
      includeObservedChanges={data.output.some((message) =>
        isToolLikeResponseMessageType(message.type),
      )}
      fallback={fallback}
    />
  );
}

function useResponseMessages(output: IAgentScopeRuntimeMessage[]) {
  const previous = useRef<{
    output: IAgentScopeRuntimeMessage[];
    messages: IAgentScopeRuntimeMessage[];
    sources: ReturnType<typeof collectWebSources>;
  }>();
  return useMemo(() => {
    const lastIndex = output.length - 1;
    const last = output[lastIndex];
    const prior = previous.current;
    // A text update at the end cannot change tool pairing or citations.
    // Keep the SDK's already-paired steps and the link context by reference.
    if (
      prior &&
      (last?.type === AgentScopeRuntimeMessageType.MESSAGE ||
        last?.type === AgentScopeRuntimeMessageType.REASONING) &&
      prior.output.length === output.length &&
      prior.output[lastIndex].type === last.type &&
      prior.output.every(
        (message, index) => index === lastIndex || message === output[index],
      )
    ) {
      const messages = prior.messages.slice();
      messages[messages.length - 1] = last;
      return (previous.current = { output, messages, sources: prior.sources });
    }
    const messages = AgentScopeRuntimeResponseBuilder.mergeToolMessages(output);
    return (previous.current = {
      output,
      messages,
      sources: collectWebSources(messages),
    });
  }, [output]);
}

function DefaultHostResponseCard({
  data,
  messageId,
  isLast,
  contentPrepend,
  contentAppend,
  hideActions = false,
}: {
  data: IAgentScopeRuntimeResponse;
  hideActions?: boolean;
  messageId: string;
  isLast?: boolean;
  contentPrepend?: React.ReactNode;
  contentAppend?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const fileScope = useTurnFilesScope();
  const modelControl = React.useContext(SessionModelControlContext);
  const providerDisabled =
    data.error?.code === "MODEL_PROVIDER_DISABLED" ||
    (data.error?.code === "PROVIDER_ERROR" &&
      /^Provider is disabled(?: \[dump: [^\r\n]+\])?$/.test(
        data.error.message,
      ));
  const avatar = useChatAnywhereOptions((options) => options.welcome?.avatar);
  const nick = useChatAnywhereOptions((options) => options.welcome?.nick);
  const nickNode =
    typeof nick === "string" || React.isValidElement(nick) ? nick : null;
  const { messages: mergedMessages, sources } = useResponseMessages(
    data.output,
  );
  const canceledWithoutReply =
    data.status === "canceled" && !data.output?.length;
  const showThinking = useSyncExternalStore(
    subscribeChatDisplayPreference,
    getShowThinkingPreference,
    () => true,
  );
  const messages = useMemo(
    () => filterThinkingMessages(mergedMessages, showThinking),
    [mergedMessages, showThinking],
  );
  const assistantDisplayPreference =
    useSyncExternalStore<AssistantMessageDisplayPreference>(
      subscribeChatDisplayPreference,
      getAssistantMessageDisplayPreference,
      () => "result-collapsed",
    );
  const messageDisplayMode = getResponseMessageDisplayMode(
    data.status,
    assistantDisplayPreference,
  );
  const expertGroup = React.useContext(ExpertGroupPresentation);
  const generating = AgentScopeRuntimeResponseBuilder.maybeGenerating(data);
  const turnEnded = useToolCallTurnEnded();
  const expertReplies = useMemo(
    () =>
      expertGroup ? collectExpertReplies(data.output || [], generating) : [],
    [expertGroup, data.output, generating],
  );
  const speaker = React.useContext(ExpertSpeaker) || expertGroup;
  const expertResultFirst =
    !!expertGroup && data.status === AgentScopeRuntimeRunStatus.Completed;
  const messageBlocks = useMemo(
    () =>
      groupResponseMessages(messages, messageDisplayMode, expertResultFirst),
    [messageDisplayMode, messages, expertResultFirst],
  );
  const coordinatorId =
    expertReplies.length ||
    messageBlocks.some((block) => block.kind === "steps" && block.expertCount)
      ? expertGroup
      : undefined;
  // Live groups grow at the end. Older pages extend a finished group at
  // the beginning. Keep its other edge stable for layout and explicit toggles.
  const groupId = (items: IAgentScopeRuntimeMessage[]) =>
    responseMessageKey(items[generating ? 0 : items.length - 1]);
  const activeStepBlockIndex = findActiveStepBlockIndex(messageBlocks);
  const statusStepBlockIndex =
    messageDisplayMode === "text-only"
      ? activeStepBlockIndex
      : findLastStepBlockIndex(messageBlocks);

  const replyAvatarId = speaker || (!generating && fileScope?.agentId);
  const toolRunning =
    generating &&
    mergedMessages.some((message) => {
      if (!isToolLikeResponseMessageType(message.type)) return false;
      const { state } = describeExecutionStep(message, false);
      return state === "running" || state === "preparing";
    });
  const visualState: AssistantVisualState = generating
    ? toolRunning
      ? "tool-running"
      : "thinking"
    : data.status === "failed" || data.error
    ? "failed"
    : data.status === "canceled" || data.status === "rejected"
    ? "ready"
    : "completed";

  if (
    !messages.length &&
    AgentScopeRuntimeResponseBuilder.maybeGenerating(data)
  ) {
    return (
      <Flex align="center" gap={8} role="status">
        {speaker ? (
          <ExpertAvatar id={speaker} />
        ) : (
          <UgsciAssistantVisual state="thinking" size={32} />
        )}
        <span>{t("chat.execution.thinking")}</span>
      </Flex>
    );
  }
  if (
    hideActions &&
    !messages.length &&
    !data.error &&
    data.status !== "canceled"
  )
    return null;

  return (
    <div style={{ width: "100%", minWidth: 0 }}>
      {expertReplies.map((expert) => (
        <ExpertGroupReplies
          key={JSON.stringify([
            messageId,
            expert.agentId,
            expert.attempts[expert.attempts.length - 1].callId,
          ])}
          expert={expert}
          messageId={messageId}
          finished={!generating}
        />
      ))}
      {avatar ? (
        <Flex align="center" gap={8} style={{ marginBottom: 8 }}>
          {typeof avatar === "string" &&
          avatar.endsWith("ugsci-mono/avatars/assistant-256.png") ? (
            replyAvatarId ? (
              <ExpertAvatar id={replyAvatarId} />
            ) : (
              <UgsciAssistantVisual state={visualState} size={32} />
            )
          ) : (
            <Avatar src={avatar} />
          )}
          {nickNode ? <span>{nickNode}</span> : null}
          {coordinatorId && (
            <small className={styles.coordinatorRole}>
              {t(
                expertReplies.length
                  ? "expertChat.coordinatorSummary"
                  : "expertChat.coordinator",
              )}
            </small>
          )}
        </Flex>
      ) : null}
      {contentPrepend}
      <WebSourceContext.Provider value={sources}>
        <ResponseWindow
          items={messageBlocks}
          id={`${messageId}:blocks`}
          itemKey={(block) =>
            block.kind === "message"
              ? responseMessageKey(block.message)
              : `group:${groupId(block.messages)}`
          }
          render={(block, index) => {
            if (block.kind === "message") {
              return renderResponseMessage(block.message);
            }

            const groupStatus = getCollapsedGroupStatus(
              data.status,
              index === statusStepBlockIndex,
            );
            const presentation = getCollapsedStepPresentation(groupStatus);
            const stepId = groupId(block.messages);
            const stepCount = countCollapsedSteps(block.messages);
            if (stepCount === 0) {
              return (
                <React.Fragment key={`messages-${stepId}`}>
                  <ResponseWindow
                    items={block.messages}
                    id={`${messageId}:group:${stepId}`}
                    itemKey={responseMessageKey}
                    render={renderResponseMessage}
                  />
                </React.Fragment>
              );
            }
            const { issue, returned, failed, interrupted, pending } =
              summarizeToolSteps(block.messages, turnEnded);
            const expertTitle = block.expertCount
              ? t("expertChat.collaborationTrace", { count: block.expertCount })
              : undefined;
            const running =
              !turnEnded &&
              (presentation.status === "generating" ||
                (presentation.status === "finished" && pending > 0));
            const title =
              expertTitle ??
              t(
                running
                  ? "chat.messageDisplay.stepsRunning"
                  : presentation.titleKey,
                { count: stepCount },
              );
            const issueLabel =
              issue && (issue.labelKey ? t(issue.labelKey) : issue.toolName);
            const status = running
              ? "generating"
              : presentation.status !== "finished" || !issue
              ? presentation.status
              : failed
              ? "error"
              : "interrupted";
            return (
              <LazyAccordion
                stateKey={block.messages.map((item) =>
                  JSON.stringify([
                    "group",
                    messageId,
                    responseMessageKey(item),
                    messageDisplayMode,
                  ]),
                )}
                className={styles.collapsedSteps}
                key={getCollapsedStepRenderKey(
                  stepId,
                  messageDisplayMode,
                  presentation.status,
                )}
                status={status}
                title={
                  issue ? (
                    <span className={styles.stepIssue} data-failed={failed > 0}>
                      {expertTitle ||
                      running ||
                      presentation.status === "error" ||
                      presentation.status === "interrupted" ? (
                        <span>{title}</span>
                      ) : null}
                      {returned > 0 && (
                        <span>
                          {t("chat.execution.completedCount", {
                            count: returned,
                          })}
                        </span>
                      )}
                      <span className={styles.stepIssueDetail}>
                        <AlertTriangle size={14} aria-hidden="true" />
                        <bdi>
                          {[issueLabel, toolIssueTarget(issue)]
                            .filter(Boolean)
                            .join(" ")}
                        </bdi>
                        {failed > 0 && (
                          <span>
                            {t("chat.execution.failedCount", { count: failed })}
                          </span>
                        )}
                        {interrupted > 0 && (
                          <span>
                            {t("chat.execution.interruptedCount", {
                              count: interrupted,
                            })}
                          </span>
                        )}
                      </span>
                    </span>
                  ) : (
                    title
                  )
                }
                defaultOpen={presentation.defaultOpen}
                renderChildren={() => (
                  <ResponseWindow
                    items={block.messages}
                    id={`${messageId}:group:${stepId}`}
                    itemKey={responseMessageKey}
                    render={renderResponseMessage}
                  />
                )}
              />
            );
          }}
        />
      </WebSourceContext.Provider>
      {sources.size > 0 && (
        <details className={styles.webSources} open>
          <summary>
            {t("chat.webSearchSources")} ({sources.size})
          </summary>
          <ol>
            {Array.from(sources.values(), (source) => (
              <li key={source.url}>
                <ExternalMarkdownLink
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {source.title}
                </ExternalMarkdownLink>{" "}
                <small>{source.host}</small>
              </li>
            ))}
          </ol>
        </details>
      )}
      {hasTruncatedModelOutput(data) ? (
        <div role="status" className={styles.completionWarning}>
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{t("chat.outputTruncated")}</span>
        </div>
      ) : null}
      {data.error &&
        (providerDisabled ? (
          <div role="alert" className={styles.completionWarning}>
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{t("expertChat.providerDisabledReason")}</span>
            {fileScope && modelControl && (
              <Button
                type="link"
                size="small"
                onClick={() => modelControl.current?.open(fileScope)}
              >
                {t("expertChat.viewSessionModel")}
              </Button>
            )}
          </div>
        ) : (
          <ResponseError data={data.error} />
        ))}
      {data.status === "canceled" && !messages.length && !data.error ? (
        <Bubble.Interrupted
          title={t(
            canceledWithoutReply
              ? "chat.canceledWithoutReply"
              : "chat.turnCanceled",
          )}
        />
      ) : null}
      {contentAppend}
      {!hideActions && <ResponseFiles data={data} />}
      {!hideActions ? (
        canceledWithoutReply ||
        (data.status === "completed" && !data.output?.length && !data.error) ? (
          <>
            {isLast && <StoppedRequestActions messageId={messageId} />}
            <EmptyResponseFork data={data} />
          </>
        ) : (
          <ResponseActions data={data} messageId={messageId} isLast={isLast} />
        )
      ) : null}
    </div>
  );
}

function SteerResponseCard(
  props: React.ComponentProps<typeof DefaultHostResponseCard>,
) {
  const { t } = useTranslation();
  const showThinking = useSyncExternalStore(
    subscribeChatDisplayPreference,
    getShowThinkingPreference,
    () => true,
  );
  const metadata = (
    props.data as unknown as {
      metadata?: SteerResponseMetadata;
    }
  ).metadata;
  const turnId = metadata?.turn_id || props.messageId;
  const retry = useSteerStore((s) => s.retry[metadata?.steer_scope || ""]);
  const allReceipts = useSteerStore(
    (s) => s.receipts[metadata?.steer_scope || ""] || EMPTY_STEERS,
  );
  const history =
    Boolean(metadata?.qwenpaw_history) ||
    props.data.output.some(
      (m) =>
        (m as unknown as { metadata?: Record<string, unknown> }).metadata
          ?.qwenpaw_history,
    );
  const receipts = useMemo(
    () =>
      selectTurnSteerReceipts(allReceipts, turnId, metadata, props.data.output),
    [allReceipts, turnId, metadata, props.data.output],
  );
  const hasSteer =
    receipts.length > 0 || props.data.output.some((m) => m.role === "user");
  const timelineEnabled =
    hasSteer || (!history && Boolean(metadata?.steer_scope));
  const rows = useMemo((): TimelineRow<IAgentScopeRuntimeMessage>[] => {
    if (!timelineEnabled) return [];
    // Stream message-start envelopes can precede their first text delta.
    // They own an ID, but must not leave a visible segment across a steer.
    const output = props.data.output.filter(
      (message) =>
        message.type !== AgentScopeRuntimeMessageType.HEARTBEAT &&
        ((message.type !== AgentScopeRuntimeMessageType.MESSAGE &&
          message.type !== AgentScopeRuntimeMessageType.REASONING) ||
          message.role === "user" ||
          message.content.some(
            (part) =>
              part.type !== AgentScopeRuntimeContentType.TEXT ||
              Boolean(part.text?.trim()),
          )),
    );
    const projected = projectTurnTimeline(output, receipts, turnId);
    if (!projected.some((row) => row.kind === "assistant") && !output.length) {
      projected.unshift({
        kind: "assistant",
        key: `${turnId}:${metadata?.initial_user_message_id || "initial"}`,
        messages: [],
      });
    }
    return projected;
  }, [
    props.data.output,
    receipts,
    turnId,
    timelineEnabled,
    metadata?.initial_user_message_id,
  ]);
  if (!timelineEnabled) return <DefaultHostResponseCard {...props} />;
  const lastAssistant = rows.reduce(
    (last, row, index) => (row.kind === "assistant" ? index : last),
    -1,
  );
  const actionSegment = rows.reduce(
    (last, row, index) =>
      row.kind === "assistant" &&
      filterThinkingMessages(row.messages, showThinking).length > 0
        ? index
        : last,
    -1,
  );
  const emptyForkSegment = rows.reduce(
    (last, row, index) =>
      row.kind === "assistant" || row.status === "applied" ? index : last,
    -1,
  );
  return (
    <div style={{ width: "100%", minWidth: 0 }}>
      {props.contentPrepend}
      {rows.map((row, index) => (
        <React.Fragment key={row.key}>
          {row.kind === "user" ? (
            <div
              key={row.key}
              data-steer-message-id={row.messageId}
              data-role="user"
              id={row.messageId}
              aria-label={t("chat.steer.user")}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-end",
                width: "100%",
                margin: "24px 0",
              }}
            >
              <VendorRequestCard
                data={
                  {
                    created_at: row.createdAt,
                    input: [
                      {
                        role: "user",
                        type: AgentScopeRuntimeMessageType.MESSAGE,
                        content: contentToRequestParts(row.content || []),
                      },
                    ],
                  } as unknown as React.ComponentProps<
                    typeof VendorRequestCard
                  >["data"]
                }
                contentAppend={
                  row.status !== "applied" ? (
                    <small role="status">
                      {t(`chat.steer.${row.status}`)}
                      {row.reason
                        ? `：${t(`chat.steer.reason.${row.reason}`, {
                            defaultValue: row.reason,
                          })}`
                        : ""}
                    </small>
                  ) : null
                }
              />
              {row.status === "sync_failed" && retry ? (
                <Button
                  type="text"
                  size="small"
                  onClick={() => void retry(turnId).catch(() => {})}
                >
                  {t("chat.steer.retry")}
                </Button>
              ) : null}
            </div>
          ) : (
            <React.Fragment key={row.key}>
              <DefaultHostResponseCard
                messageId={`${props.messageId}:${row.key}`}
                hideActions
                data={
                  {
                    ...props.data,
                    output: row.messages,
                    status:
                      index === lastAssistant ? props.data.status : "completed",
                    error: index === lastAssistant ? props.data.error : null,
                  } as IAgentScopeRuntimeResponse
                }
              />
              {index === actionSegment ? (
                <>
                  {props.contentAppend}
                  <ResponseFiles data={props.data} />
                  <ResponseActions
                    data={props.data}
                    messageId={props.messageId}
                    isLast={props.isLast}
                  />
                </>
              ) : null}
            </React.Fragment>
          )}
          {actionSegment < 0 && index === emptyForkSegment ? (
            <>
              {props.isLast &&
                ["canceled", "completed"].includes(props.data.status) &&
                !props.data.error &&
                !props.data.output?.length && (
                  <StoppedRequestActions messageId={props.messageId} />
                )}
              <EmptyResponseFork data={props.data} />
            </>
          ) : null}
        </React.Fragment>
      ))}
      {actionSegment < 0 && (
        <>
          {props.contentAppend}
          <ResponseFiles data={props.data} />
        </>
      )}
    </div>
  );
}

function HostRequestCardContent(props: { data: ChatRequestData }) {
  const extScalar = useChatScalarSnapshot();
  const extLists = useChatListSnapshot();

  const renderEntry = extScalar[ChatScalar.requestRender];
  const renderFn = renderEntry?.value;
  const prependList = sortByOrder(extLists[ChatList.requestPrepend]);
  const appendList = sortByOrder(extLists[ChatList.requestAppend]);

  // prepend/append routed through vendor's contentPrepend/contentAppend
  // slot so actions stay last. Mirrors HostResponseCard.
  const contentPrepend =
    prependList.length === 0 ? null : (
      <>
        {prependList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.requestPrepend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data })}
          </PluginSlotBoundary>
        ))}
      </>
    );
  const contentAppend =
    appendList.length === 0 ? null : (
      <>
        {appendList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.requestAppend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data })}
          </PluginSlotBoundary>
        ))}
      </>
    );

  const fallback = () => (
    <VendorRequestCard
      data={
        props.data as unknown as React.ComponentProps<
          typeof VendorRequestCard
        >["data"]
      }
      contentPrepend={contentPrepend}
      contentAppend={contentAppend}
    />
  );

  if (renderFn) {
    return (
      <PluginSlotBoundary
        slot={ChatScalar.requestRender}
        pluginId={renderEntry!.pluginId}
        fallback={fallback()}
      >
        {renderFn({ data: props.data, fallback })}
      </PluginSlotBoundary>
    );
  }
  return fallback();
}

const MemoizedHostRequestCard = React.memo(HostRequestCardContent);

export function HostRequestCard(props: { data: ChatRequestData }) {
  return <MemoizedHostRequestCard {...props} />;
}

function HostResponseCardContent(props: {
  id: string;
  data: ChatResponseData;
  isLast?: boolean;
}) {
  const deferHistoryContent = React.useContext(DeferHistoryContentContext);
  const running = AgentScopeRuntimeResponseBuilder.maybeGenerating(
    props.data as unknown as IAgentScopeRuntimeResponse,
  );
  // Terminal snapshots may remount the timeline body. Do not defer it again.
  // The response/turn key below bounds this state to one rendered response.
  const [renderedLive, setRenderedLive] = useState(running);
  if (running && !renderedLive) setRenderedLive(true);
  const extScalar = useChatScalarSnapshot();
  const extLists = useChatListSnapshot();

  const renderEntry = extScalar[ChatScalar.responseRender];
  const renderFn = renderEntry?.value;
  const prependList = sortByOrder(extLists[ChatList.responsePrepend]);
  const appendList = sortByOrder(extLists[ChatList.responseAppend]);

  // prepend/append are routed through vendor's contentPrepend/contentAppend
  // slot so they land BETWEEN messages and Actions — actions always last.
  // Vendor change: see Response/Card.js DefaultResponseRender, which now
  // reads props.contentPrepend / props.contentAppend.
  const contentPrepend =
    prependList.length === 0 ? null : (
      <>
        {prependList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.responsePrepend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data, isLast: props.isLast })}
          </PluginSlotBoundary>
        ))}
      </>
    );
  const contentAppend =
    appendList.length === 0 ? null : (
      <>
        {appendList.map((e) => (
          <PluginSlotBoundary
            key={e.item.id}
            slot={ChatList.responseAppend}
            pluginId={e.pluginId}
          >
            {e.item.render({ data: props.data, isLast: props.isLast })}
          </PluginSlotBoundary>
        ))}
      </>
    );

  const fallback = () => (
    <DeferHistoryContentContext.Provider
      value={deferHistoryContent && !renderedLive && !running}
    >
      <ReplyFileProvider
        settled={!running}
        responseId={String(props.data.id || props.id)}
      >
        <SteerResponseCard
          data={props.data as unknown as IAgentScopeRuntimeResponse}
          messageId={props.id}
          isLast={props.isLast}
          contentPrepend={contentPrepend}
          contentAppend={contentAppend}
        />
      </ReplyFileProvider>
    </DeferHistoryContentContext.Provider>
  );

  if (renderFn) {
    return (
      <PluginSlotBoundary
        slot={ChatScalar.responseRender}
        pluginId={renderEntry!.pluginId}
        fallback={fallback()}
      >
        {renderFn({
          data: props.data,
          isLast: props.isLast,
          fallback,
        })}
      </PluginSlotBoundary>
    );
  }
  return fallback();
}

const MemoizedHostResponseCard = React.memo(HostResponseCardContent);

export function HostResponseCard(props: {
  id: string;
  data: ChatResponseData;
  isLast?: boolean;
}) {
  const { t } = useTranslation();
  const recovery = React.useContext(ReplyRecoveryContext);
  const recovering =
    recovery?.messageId === props.id &&
    !props.data.error &&
    AgentScopeRuntimeResponseBuilder.maybeGenerating(
      props.data as unknown as IAgentScopeRuntimeResponse,
    );
  // A transport/configuration error can arrive before the SDK finalizes its
  // provisional response. Error evidence is terminal for every host consumer.
  const error = props.data.error;
  const data = useMemo(
    () =>
      error
        ? { ...props.data, status: AgentScopeRuntimeRunStatus.Failed }
        : props.data,
    [props.data, error],
  );
  const parentMemory = React.useContext(MessageWindowStateContext);
  const localMemory = useRef(createMessageWindowState());
  const turnId = (props.data as unknown as CopyableResponse).metadata?.turn_id;
  // Tool cards cannot tell a running call from one whose turn was interrupted
  // because both lack a result message. Wrapping the whole card publishes the
  // turn state without re-rendering its body: the memoized content bails out
  // on unchanged props.
  return (
    <MessageWindowStateContext.Provider
      value={parentMemory ?? localMemory.current}
    >
      <ToolCallTurnBoundary
        data={data as unknown as IAgentScopeRuntimeResponse}
      >
        <ResponseExpansionId.Provider value={props.id}>
          <div
            className={styles.responseCard}
            data-global-search-message={props.data.id || props.id}
            data-final-reply={
              props.isLast &&
              AgentScopeRuntimeResponseBuilder.maybeDone(
                data as unknown as IAgentScopeRuntimeResponse,
              )
                ? (data as { completed_at?: number }).completed_at ?? ""
                : undefined
            }
          >
            {!recovering ||
            (Array.isArray(data.output) && data.output.length > 0) ? (
              <MemoizedHostResponseCard
                key={JSON.stringify([props.id, turnId])}
                {...props}
                data={data}
              />
            ) : null}
            {recovering && recovery && (
              <div role="status" className={styles.completionWarning}>
                <AlertTriangle size={16} aria-hidden="true" />
                <span>{t(recovery.reason)}</span>
                <Button type="link" size="small" onClick={recovery.retry}>
                  {t("chat.checkThisReply")}
                </Button>
              </div>
            )}
          </div>
        </ResponseExpansionId.Provider>
        <ForkBoundary data={data as unknown as CopyableResponse} />
      </ToolCallTurnBoundary>
    </MessageWindowStateContext.Provider>
  );
}
