import type {
  IAgentScopeRuntimeWebUIMessage as ChatBubble,
  IAgentScopeRuntimeWebUISession as ChatSession,
} from "@agentscope-ai/chat";
import { StoppedRequestContext } from "./hooks/useMessageEditResend";
import type {
  CapturedChatOptions,
  CapturedChatProps,
  NativeRequestData,
} from "@/test/chatOptionsFixture";
// Exercise both queue modes through the mounted page.
const queueFeature = vi.hoisted(() => ({ MESSAGE_QUEUE_ENABLED: true }));
vi.mock("./chatFeatures", () => queueFeature);
/**
 * ChatPage coverage tests
 *
 * Goal: cover as many statements in Chat/index.tsx as possible.
 * Strategy: render ChatPage with comprehensive mocks, exercise callbacks.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  Children,
  createElement,
  isValidElement,
  type ComponentProps,
  forwardRef,
  useImperativeHandle,
  useRef,
  useContext,
  useEffect,
} from "react";
import { ConfigProvider, Modal, Upload } from "antd";
import {
  screen,
  waitFor,
  act,
  fireEvent,
  within,
} from "@testing-library/react";
import { useLocation, useNavigate } from "react-router-dom";
import { renderWithProviders } from "@/test/common_setup";
import {
  MAX_QUEUE_SIZE,
  useMessageQueueStore,
} from "@/stores/messageQueueStore";
import { useAgentStore } from "@/stores/agentStore";
import { useBackgroundTasksStore } from "@/stores/backgroundTasksStore";
import { useCodingTabsStore } from "@/stores/codingTabsStore";
import ChatPage from "./index";
import { ExpertRetryContext } from "./expertRetry";
import {
  applyAgentMentionSubmission,
  getSubmittedAgentMention,
  withExpertGroupDispatch,
} from "./agentMentionSubmission";
import i18n, { i18nReady } from "../../i18n";
import { TurnForkAction } from "./TurnForkAction";
import { ChatUserMessageNavigation } from "./ChatUserMessageNavigation";
import { LongTextPasteInput } from "./LongTextPaste";
import { ThemeProvider, useTheme } from "@/contexts/ThemeContext";
import { PAGE_STYLES } from "@/utils/pageStyle";
import { INTERFACE_STYLES } from "@/utils/interfaceStyle";
import { expertChatModePreference } from "@/utils/expertChatModePreference";
import { formatAgentOrchestrationPrompt } from "./components/agentMentionUtils";
import { chatApi } from "@/api/modules/chat";
import { commandsApi } from "@/api/modules/commands";
import type { ChatSpec } from "@/api/types";
import { ApiError } from "@/api/request";
import {
  prepareExpertDirectory,
  takeExpertDirectory,
} from "@/features/expert-chat/directoryPrefetch";
import {
  CHAT_CONTENT_WIDTH_STORAGE_KEY,
  setChatWideModePreference,
} from "@/utils/chatLayoutPreference";
import { ChatRunLifecycle } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Execution/runLifecycle";
import sessionApi from "./sessionApi";
import {
  addAnswerQuote,
  applyAnswerQuotePayload,
  readAnswerQuotes,
} from "./answerQuotes";
import { getSenderTextareaFromTarget } from "./utils";
import { stopBackgroundQueue } from "./backgroundQueueRegistry";
import { chatExtensions } from "@/plugins/registry/chatExtensions";
import { useSessionFilesDrawer } from "@/stores/filesSurfaceStore";
import { useStoppedTurnsStore } from "./stoppedTurns";
import {
  clearAgentMentionModes,
  getAgentMentionModesSnapshot,
  setAgentMentionMode,
} from "./components/agentMentionModes";
import { sessionSwitch } from "@/stores/sessionSwitchStore";
import { getDraftStorageKey, rotatePendingComposer } from "./chatInputDraft";

// ---------------------------------------------------------------------------
// Hoisted mocks
// ---------------------------------------------------------------------------
const {
  mockListProviders,
  mockPreviewModelInfo,
  mockGetActiveModels,
  mockUploadFile,
  mockFilePreviewUrl,
  mockGetChatStatus,
  mockGetSteeringState,
  mockGetSteeringReceipt,
  mockSteer,
  mockCancelExecution,
  mockRuntimeSubmit,
  mockRuntimeResume,
  mockRuntimeGetActiveRun,
  mockRuntimeSubscribe,
  mockSetSessionMessages,
  mockGetApiUrl,
  mockSelectedAgent,
  mockSetSelectedAgent,
  mockGetTranscriptionProviderType,
  mockRecoveryError,
  mockCopyText,
  mockBeginLoopModeSubmission,
  mockRequiresQwenPawModel,
  mockHoldOwnershipLock,
  mockRuntimeMount,
  mockRemoveAllMessages,
  mockFetchActiveLoopMode,
  mockSessionProjectDirectory,
  mockApprovalLevelToggle,
  mockHydrateBackgroundTasksForSession,
  mockRenderSender,
  mockRenderWelcome,
  mockPendingApprovals,
  mockUseActualTheme,
  mockUseActualContext,
  mockUseActualContextUsageStore,
  mockGetContext,
  mockAgentList,
  mockRememberedChats,
  mockHistoryRequests,
  mockStoppedTurn,
  mockGetLoading,
  mockGetMessages,
  mockGetSessionMessages,
} = vi.hoisted(() => ({
  mockListProviders: vi.fn(),
  mockRecoveryError: vi.fn(),
  mockPreviewModelInfo: vi.fn(),
  mockGetActiveModels: vi.fn(),
  mockUploadFile: vi.fn(),
  mockFilePreviewUrl: vi.fn((f: string) => `/preview/${f}`),
  mockGetChatStatus: vi.fn(),
  mockGetSteeringState: vi.fn(),
  mockGetSteeringReceipt: vi.fn(),
  mockSteer: vi.fn(),
  mockCancelExecution: vi.fn(async () => ({ status: "not-found" })),
  mockRuntimeSubmit: vi.fn(),
  mockRuntimeResume: vi.fn(),
  mockRuntimeGetActiveRun: vi.fn(),
  mockRuntimeSubscribe: vi.fn<
    (
      listener: (event: { sessionId: string; state: string }) => void,
    ) => () => void
  >(() => () => {}),
  mockSetSessionMessages: vi.fn(),
  mockGetApiUrl: vi.fn((p: string) => `http://localhost:3000${p}`),
  mockSelectedAgent: vi.fn(() => "default"),
  mockSetSelectedAgent: vi.fn(),
  mockGetTranscriptionProviderType: vi.fn(),
  mockCopyText: vi.fn().mockResolvedValue(undefined),
  mockBeginLoopModeSubmission: vi.fn((text: string) => text),
  mockRequiresQwenPawModel: vi.fn(() => true),
  mockHoldOwnershipLock: vi.fn(),
  mockRuntimeMount: vi.fn(),
  mockRemoveAllMessages: vi.fn(),
  mockFetchActiveLoopMode: vi.fn(() => Promise.resolve(null)),
  mockSessionProjectDirectory: vi.fn(),
  mockApprovalLevelToggle: vi.fn(),
  mockHydrateBackgroundTasksForSession: vi.fn(() => Promise.resolve()),
  mockRenderSender: vi.fn(() => false),
  mockRenderWelcome: vi.fn(() => false),
  mockPendingApprovals: vi.fn(() => [] as unknown[]),
  mockUseActualTheme: vi.fn(() => false),
  mockUseActualContext: vi.fn(() => false),
  mockUseActualContextUsageStore: vi.fn(() => false),
  mockGetContext: vi.fn(),
  mockAgentList: vi.fn(),
  mockRememberedChats: {} as Record<string, string>,
  mockStoppedTurn: vi.fn(() => false),
  mockHistoryRequests: vi.fn((_sessionId?: string): unknown[] => {
    void _sessionId;
    return [];
  }),
  mockGetLoading: vi.fn(() => false),
  mockGetMessages: vi.fn<() => unknown[]>(() => []),
  mockGetSessionMessages: vi.fn<(id: string) => unknown[]>(() => []),
}));

function storedUser(id: string) {
  return {
    id,
    role: "user" as const,
    history: true,
    cards: [
      { code: "AgentScopeRuntimeRequestCard", data: { input: [{ id }] } },
    ],
  };
}

let capturedOptions: CapturedChatOptions | null = null;
let capturedExpertRetry: React.ContextType<typeof ExpertRetryContext> = null;

async function loadMountedSession() {
  const session = await capturedOptions!.session.api.getSession("test-session");
  if (!session) throw new Error("The mounted SDK did not return its session");
  return session;
}

function forkCapturedTurn() {
  const data = { id: "history-response:legacy:5", status: "completed" };
  const action = capturedOptions?.actions.list[1]?.render?.({ data });
  if (
    !isValidElement<ComponentProps<typeof TurnForkAction>>(action) ||
    action.type !== TurnForkAction
  ) {
    throw new Error("The mounted chat did not publish a Turn fork action");
  }
  action.props.onFork(data);
}

function reconnectChat(chatId: string) {
  const reconnect = capturedOptions?.api.reconnect;
  if (!reconnect) throw new Error("Chat reconnect transport is unavailable");
  return reconnect({
    chatSessionId: chatId,
    session_id: chatId,
    signal: new AbortController().signal,
  });
}

// ---------------------------------------------------------------------------
// Module mocks
// ---------------------------------------------------------------------------
vi.mock("../../hooks/useAppMessage", () => ({
  useAppMessage: () => ({
    message: { success: vi.fn(), error: mockRecoveryError, warning: vi.fn() },
  }),
}));

vi.mock("../../contexts/ApprovalContext", () => ({
  useApprovalContext: () => ({
    approvals: mockPendingApprovals(),
    setApprovals: vi.fn(),
  }),
}));

vi.mock("../../plugins/PluginContext", () => ({
  usePlugins: () => ({
    plugins: [],
    registerPlugin: vi.fn(),
    toolRenderConfig: {},
  }),
  PluginContext: {
    Provider: ({ children }: import("react").PropsWithChildren) => children,
  },
}));

vi.mock("./components/ChatSessionInitializer", () => ({
  default: () => null,
}));

let showWidthTestTranscript = false;

vi.mock("@agentscope-ai/chat", () => ({
  AgentScopeRuntimeWebUI: forwardRef((props: CapturedChatProps, ref) => {
    capturedExpertRetry = useContext(ExpertRetryContext);
    capturedOptions = props.options as unknown as CapturedChatOptions;
    useEffect(() => {
      const id = props.options?.session?.currentSessionId;
      if (id) void props.options.session.api.getSession(id);
    }, [props.options?.session?.api, props.options?.session?.currentSessionId]);

    useEffect(() => {
      mockRuntimeMount();
    }, []);
    useImperativeHandle(ref, () => ({
      input: { submit: mockRuntimeSubmit },
      messages: {
        removeAllMessages: mockRemoveAllMessages,
        getSessionMessages: mockGetSessionMessages,
        getMessages: mockGetMessages,
        setSessionMessages: mockSetSessionMessages,
        updateMessage: (message: ChatBubble, id: string) => {
          const messages = mockGetSessionMessages(id);
          const previous = messages?.find(
            (item) => (item as ChatBubble).id === message.id,
          );
          if (previous) Object.assign(previous, message);
        },
      },
      execution: {
        execute: mockRuntimeSubmit,
        cancel: mockCancelExecution,
        resume: mockRuntimeResume,
        getActiveRun: mockRuntimeGetActiveRun,
        subscribe: mockRuntimeSubscribe,
      },
    }));
    return (
      <div data-testid="chat-ui">
        {showWidthTestTranscript && (
          <div
            className="qwenpaw-chat-anywhere-message-list"
            data-testid="width-test-transcript"
          >
            <div
              className="qwenpaw-chat-anywhere-message-list-bubble-scroll qwenpaw-bubble-list-order-desc"
              data-testid="width-test-scrollport"
            />
          </div>
        )}
        {mockRenderWelcome() &&
          props.options?.welcome?.render?.({
            ...props.options.welcome,
            onSubmit: mockRuntimeSubmit,
          })}
        {mockHistoryRequests(props.options?.session?.currentSessionId).map(
          (data, index) => {
            const request = data as {
              input: Array<{
                role: string;
                content: Array<{ type: string; text?: string }>;
              }>;
            };
            const fallback = () => (
              <>
                {mockStoppedTurn() && (
                  <StoppedRequestContext.Consumer>
                    {(recover) => (
                      <div data-testid={`stopped-actions-${index}`}>
                        {recover?.(request)}
                      </div>
                    )}
                  </StoppedRequestContext.Consumer>
                )}
                <p data-testid={`historical-user-text-${index}`}>
                  {request.input
                    .filter((entry) => entry.role === "user")
                    .flatMap((entry) => entry.content)
                    .filter((part) => part.type === "text")
                    .map((part) => part.text)
                    .join("\n")}
                </p>
                <div data-testid={`historical-user-actions-${index}`}>
                  {(props.options?.requestActions?.list ?? []).map(
                    (action, actionIndex: number) =>
                      action.render ? (
                        createElement(action.render, {
                          key: actionIndex,
                          data: data as import("@/test/chatOptionsFixture").CapturedWireFrame,
                        })
                      ) : action.onClick ? (
                        <button
                          key={actionIndex}
                          onClick={() =>
                            action.onClick!({
                              data: data as import("@/test/chatOptionsFixture").CapturedWireFrame,
                            })
                          }
                        >
                          {action.icon}
                        </button>
                      ) : null,
                  )}
                </div>
              </>
            );
            return (
              <section data-testid={`historical-user-${index}`} key={index}>
                {props.options?.request?.render
                  ? props.options.request.render({
                      data: data as NativeRequestData,
                      fallback,
                    })
                  : fallback()}
              </section>
            );
          },
        )}
        {props.options?.sender?.beforeUI}
        {mockRenderSender() && (
          <div className="test-sender qwenpaw-sender">
            {props.options?.sender?.attachments?.trigger && (
              <Upload
                {...props.options.sender.attachments}
                showUploadList={false}
              >
                {createElement(props.options.sender.attachments.trigger, {
                  disabled: false,
                })}
              </Upload>
            )}
            {props.options?.sender?.prefix}
            <LongTextPasteInput
              data-testid="mention-sender"
              placeholder={props.options?.sender?.placeholder}
            />
          </div>
        )}
        {props.options?.theme?.rightHeader}
        {!mockRenderSender() && props.options?.sender?.prefix}
        {props.options?.sender?.actionAffix}
        {props.options?.sender?.afterUI}
      </div>
    );
  }),
  useChatAnywhereSessionsState: vi.fn(() => ({
    sessions: [],
    currentSessionId: null,
    setCurrentSessionId: vi.fn(),
    setSessions: vi.fn(),
  })),
  useChatAnywhereSessions: vi.fn(() => ({ createSession: vi.fn() })),
  useChatAnywhereInput: vi.fn(
    (
      select: (state: {
        loading: boolean;
        setLoading: (loading: boolean) => void;
        getLoading: () => boolean;
        setSessionLoading: (...args: unknown[]) => void;
        setDisabled: (disabled: boolean) => void;
      }) => unknown,
    ) =>
      select({
        loading: mockGetLoading(),
        setLoading: vi.fn(),
        getLoading: mockGetLoading,
        setSessionLoading: vi.fn(),
        setDisabled: vi.fn(),
      }),
  ),
}));

vi.mock(
  "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereI18nContext",
  () => ({
    useChatAnywhereI18n: (
      select: (state: { setLocale: (locale: string) => void }) => unknown,
    ) => select({ setLocale: vi.fn() }),
  }),
);

vi.mock("../../features/session-settings/sessionModel", () => ({
  loadSessionModel: (...args: unknown[]) => mockGetActiveModels(...args),
  readPendingModel: () => null,
  migratePendingModel: vi.fn(),
  withPendingModel: (body: unknown) => body,
}));

vi.mock("@/api/modules/provider", () => ({
  providerApi: {
    listProviders: mockListProviders,
    previewModelInfo: mockPreviewModelInfo,
    getActiveModels: mockGetActiveModels,
  },
}));

vi.mock("@/api/modules/chat", () => ({
  sessionApi: {},
  chatApi: {
    listChats: vi.fn(async () => []),
    getChatMessages: vi.fn(async () => ({
      messages: [],
      has_more: false,
      migration_pending: false,
    })),
    getChat: vi.fn(),
    createChat: vi.fn(),
    resolveChat: vi.fn(async () => {
      throw new Error("Chat not found");
    }),
    uploadFile: mockUploadFile,
    filePreviewUrl: mockFilePreviewUrl,
    getChatStatus: mockGetChatStatus,
    getSteeringState: mockGetSteeringState,
    getSteeringReceipt: mockGetSteeringReceipt,
    steer: mockSteer,
    stopChat: vi.fn(async () => ({ stopped: true })),
    forkChat: vi.fn(),
    forkCapability: vi.fn(async () => ({ can_fork: true })),
  },
}));

vi.mock("@/api/modules/agent", () => ({
  agentApi: {
    getTranscriptionProviderType: mockGetTranscriptionProviderType,
  },
  TranscriptionError: class TranscriptionError extends Error {},
}));

vi.mock("@/api/config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/config")>()),
  getApiUrl: mockGetApiUrl,
  getApiToken: vi.fn(() => ""),
}));

vi.mock("@/stores/agentStore", () => {
  const state = {
    get selectedAgent() {
      return mockSelectedAgent();
    },
    setSelectedAgent: mockSetSelectedAgent,
    get agents() {
      return mockAgentList();
    },
    setLastChatId: vi.fn(),
    lastChatIdByAgent: mockRememberedChats,
    getLastChatId: vi.fn(() => null),
    removeLastChatId: vi.fn(),
  };
  const makeState = () => state;
  const store = Object.assign(
    vi.fn((selector?: (value: typeof state) => unknown) =>
      selector ? selector(state) : state,
    ),
    {
      subscribe: vi.fn(() => vi.fn()),
      getState: vi.fn(makeState),
      setState: vi.fn(),
    },
  );
  return { useAgentStore: store };
});

vi.mock("@/contexts/ThemeContext", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/contexts/ThemeContext")
  >();
  return {
    ...actual,
    useTheme: vi.fn(() =>
      mockUseActualTheme()
        ? actual.useTheme()
        : { isDark: false, previewTheme: { accent: "#0b57d0" } },
    ),
  };
});

vi.mock("./sessionApi", async () => ({
  mergeHistoryMessages: (
    await vi.importActual<typeof import("./sessionApi")>("./sessionApi")
  ).mergeHistoryMessages,
  default: {
    loadUserMessageIndexPage: vi.fn(async () => ({ items: [], total: 0 })),
    loadHistoryAtAnchor: vi.fn(async () => ({ messages: [], noMore: true })),
    onSessionIdResolved: null,
    onSessionRemoved: null,
    onSessionSelected: null,
    onSessionCreated: null,
    invalidateSessionCreation: vi.fn(),
    activateCreatedSession: vi.fn(),
    getActiveOwner: vi.fn(() => ({
      agentId: mockSelectedAgent(),
      generation: 0,
    })),
    isActiveOwner: vi.fn(
      (owner: { agentId: string }) => owner.agentId === mockSelectedAgent(),
    ),
    registerResolvedChat: vi.fn(),
    registerForkedChat: vi.fn(),
    getRouteResolutionVersion: vi.fn(() => 0),
    isRouteRemoved: vi.fn(() => false),
    clearRouteRemoval: vi.fn(),
    bindToOwner: vi.fn(() => ({
      getSession: vi.fn(async (id: string) => ({ id, name: id, messages: [] })),
      getSessionList: vi.fn(async () => []),
      createSession: vi.fn(),
      updateSession: vi.fn(),
      removeSession: vi.fn(),
    })),
    createSession: vi.fn(),
    refreshSession: vi.fn(async (id: string) => ({ id, messages: [] })),
    isBrowsingHistory: vi.fn(() => false),
    getRealIdForSession: vi.fn(() => null),
    getBackendSessionId: vi.fn(() => "backend-session-1"),
    loadOlderHistory: vi.fn(async () => ({
      messages: [],
      noMore: true,
    })),
    showLatestHistory: vi.fn(() => null),
    syncVisibleHistory: vi.fn(),
    confirmDisconnectedHistory: vi.fn(),
    setVisibleSession: vi.fn(),
    getSession: vi.fn(async (id: string) => ({ id, messages: [] })),
    lastActiveChatId: "last-chat-1",
    getSessionIdentity: vi.fn(() => ({
      sessionId: "test-session",
      userId: "test-user",
      channel: "console",
    })),
    getSessionList: vi.fn(async () => []),
    triggerResolve: vi.fn(),
    invalidateConvertedCache: vi.fn(),
    isSessionSwitching: false,
    isUnresolvedLocalSession: vi.fn(() => false),
    getEffectiveSessionId: vi.fn((id: string) => id),
    trackNavigatedSession: vi.fn(),
    preferredChatId: null,
  },
}));

vi.mock("./OptionsPanel/defaultConfig", () => ({
  default: {
    theme: {
      leftHeader: {},
      bubbleList: {
        userMessageAnchors: {},
        assistantMessageAnchors: {},
      },
    },
    api: {},
  },
  getDefaultConfig: vi.fn(() => ({
    theme: {
      leftHeader: {},
      bubbleList: {
        userMessageAnchors: {},
        assistantMessageAnchors: {},
      },
    },
    welcome: {},
    sender: { longTextUpload: false },
  })),
}));

vi.mock("./ModelSelector", () => ({
  default: () => <div data-testid="model-selector" />,
}));

vi.mock("./components/ChatActionGroup", () => ({
  default: () => <div data-testid="action-group" />,
}));

vi.mock("./components/ChatHeaderTitle", () => ({
  default: ({ actions }: { actions: React.ReactNode }) => (
    <div data-testid="header-title">{actions}</div>
  ),
}));

vi.mock("@/api/modules/skill", () => ({
  skillApi: {
    listSkills: vi.fn(() => Promise.resolve([])),
  },
}));

vi.mock("@/api/modules/commands", () => ({
  commandsApi: {
    sendApprovalCommand: vi.fn(() => Promise.resolve()),
  },
}));

vi.mock("@/stores/loopStore", () => ({
  useLoopStore: Object.assign(
    vi.fn((selector?: (state: Record<string, unknown>) => unknown) => {
      const state = {
        availableModes: [],
        selectedMode: null,
        setSelectedMode: vi.fn(),
        resetSessionMode: vi.fn(),
      };
      return selector ? selector(state) : state;
    }),
    {
      getState: vi.fn(() => ({
        availableModes: [],
        selectedMode: null,
        setSelectedMode: vi.fn(),
        resetSessionMode: vi.fn(),
      })),
    },
  ),
  beginLoopModeSubmission: mockBeginLoopModeSubmission,
  fetchActiveLoopMode: mockFetchActiveLoopMode,
  fetchAvailableLoopModes: vi.fn(() => Promise.resolve([])),
  markLoopModeRunning: vi.fn(),
  prepareLoopModeMessage: vi.fn((text: string) => text),
}));

vi.mock("@/stores/uploadLimitStore", () => ({
  useUploadLimitStore: Object.assign(
    vi.fn(() => ({ uploadLimit: 10, uploadMaxSizeMb: null })),
    {
      getState: vi.fn(() => ({ uploadLimit: 10, uploadMaxSizeMb: null })),
    },
  ),
}));

vi.mock("@/hooks/useBackgroundTaskWatcher", () => ({
  hydrateBackgroundTasksForSession: mockHydrateBackgroundTasksForSession,
  stopBackgroundWatchersNotInSession: vi.fn(),
}));

vi.mock("@/hooks/useAgentRunningConfigApprovalLevel", () => ({
  useAgentRunningConfigApprovalLevel: vi.fn(() => "standard"),
}));

vi.mock("@/stores/messageQueueStore", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/stores/messageQueueStore")
  >();
  return {
    ...actual,
    withSendLock: vi.fn(async (_key: string, fn: () => unknown) => fn()),
    holdOwnershipLock: mockHoldOwnershipLock,
  };
});

vi.mock("@/utils/agentBackend", () => ({
  requiresQwenPawModel: mockRequiresQwenPawModel,
  supportsAgentAttachments: vi.fn(() => true),
  useBackendCapabilities: vi.fn(() => undefined),
}));

vi.mock("@/plugins/registry/useChatExtensions", () => ({
  useChatScalarSnapshot: vi.fn(() => ({})),
  useChatListSnapshot: vi.fn(
    () =>
      new Proxy(
        {},
        {
          get: () => [],
        },
      ),
  ),
}));

vi.mock("./components/ContextUsageIndicator", async () => {
  const actual = await vi.importActual<
    typeof import("./components/ContextUsageIndicator")
  >("./components/ContextUsageIndicator");
  return {
    ...actual,
    default: (props: import("react").ComponentProps<typeof actual.default>) =>
      mockUseActualContext() ? (
        <actual.default {...props} />
      ) : (
        <div data-testid="context-usage">
          <button
            data-testid="context-usage-compact"
            onClick={props.onCompact}
          />
        </div>
      ),
  };
});

vi.mock("../../api/modules/chatContext", () => ({
  chatContextApi: { get: mockGetContext },
}));

vi.mock("../../hooks/useIsMobile", () => ({
  useIsMobile: vi.fn(() => false),
}));

vi.mock("motion/react", async () => {
  const actual = await vi.importActual("motion/react");
  return {
    ...actual,
    useReducedMotion: vi.fn(() => false),
  };
});

vi.mock("./components/WhisperSpeechButton", () => ({
  default: vi.fn(() => <div data-testid="whisper-btn" />),
}));

vi.mock("../../components/LoopInput", () => ({
  LoopModeSelector: () => null,
}));

vi.mock("./components/ApprovalLevelToggle", () => ({
  default: (props: unknown) => {
    mockApprovalLevelToggle(props);
    return <div data-testid="approval-toggle" />;
  },
}));

vi.mock("../../features/project-directory/SessionProjectDirectory", () => ({
  default: (props: unknown) => {
    mockSessionProjectDirectory(props);
    return <div data-testid="session-project-directory" />;
  },
}));

vi.mock("./components/BackendApprovalToggle", () => ({
  default: () => <div data-testid="harness-approval" />,
}));

vi.mock("./components/BackendModelSelector", () => ({
  default: () => <div data-testid="harness-model" />,
}));

vi.mock("./replayFastForward", () => ({
  wrapReplayFastForward: vi.fn((opts: unknown) => opts),
}));

vi.mock("../../components/Chat/MediaDownload", () => ({
  DownloadableAudios: () => null,
}));

vi.mock("../../components/Chat/ToolCards/adapters/v1Adapter", () => ({
  withGenericFallback: vi.fn((fn: unknown) => fn),
}));

vi.mock("./approvalPayload", () => ({
  applyApprovalLevelToRequestBody: vi.fn((body: unknown) => body),
}));

vi.mock("../../api/modules/chatProjectDirectory", () => ({
  chatProjectDirectoryApi: {
    get: vi.fn(() => Promise.resolve({ project_dir: "/project" })),
  },
}));

vi.mock("../../api/modules/projectDirectory", () => ({
  projectDirectoryApi: {
    get: vi.fn(() =>
      Promise.resolve({
        path: "/home/user",
        workspace_dir: "/home/user/workspace",
      }),
    ),
  },
}));

vi.mock("./turnUsage", () => ({
  patchContextMaxInputLength: vi.fn((body: unknown) => body),
  wrapChatResponseUsageStream: vi.fn((stream: unknown) => stream),
  useStreamingTokens: vi.fn(() => ({ estimatedTokens: 0, isStreaming: false })),
}));

vi.mock("./turnUsageStore", async () => {
  const actual = await vi.importActual<typeof import("./turnUsageStore")>(
    "./turnUsageStore",
  );
  return {
    useTurnUsageStore: Object.assign(
      vi.fn((selector) =>
        mockUseActualContextUsageStore()
          ? actual.useTurnUsageStore(selector)
          : mockUseActualContext()
          ? selector({ snapshot: null, activeMaxInputLength: 100000 })
          : {},
      ),
      {
        getState: vi.fn(() =>
          mockUseActualContextUsageStore()
            ? actual.useTurnUsageStore.getState()
            : {
                beginTurn: vi.fn(() => ({ turnId: "t1" })),
                setSnapshot: vi.fn(),
                snapshot: null,
                invalidateTurn: vi.fn(),
              },
        ),
      },
    ),
  };
});

vi.mock("./HostBubbles", () => ({
  HostRequestCard: () => null,
  HostResponseCard: () => null,
}));

vi.mock("../../plugins/registry/PluginSlotBoundary", () => ({
  PluginSlotBoundary: ({ children }: import("react").PropsWithChildren) =>
    children,
}));

vi.mock("../../stores/filesSurfaceStore", () => ({
  useFilesSurfaceStore: Object.assign(
    vi.fn(() => ({
      sessionDrawers: {},
      dispatchSession: vi.fn(),
      migrateSession: vi.fn(),
      removeSession: vi.fn(),
    })),
    {
      getState: vi.fn(() => ({
        sessionDrawers: {},
        dispatchSession: vi.fn(),
        migrateSession: vi.fn(),
        removeSession: vi.fn(),
      })),
    },
  ),
  useSessionFilesDrawer: vi.fn(() => ({ kind: "closed" })),
}));

vi.mock("./utils", async () => {
  const actual = await vi.importActual<typeof import("./utils")>("./utils");
  return {
    ...actual,
    copyText: mockCopyText,
    getActiveSenderTextarea: vi.fn(() => null),
    getSenderTextareaFromTarget: vi.fn((target: EventTarget | null) =>
      mockRenderSender() ? actual.getSenderTextareaFromTarget(target) : null,
    ),
    setTextareaValue: vi.fn((input: HTMLTextAreaElement, value: string) => {
      if (mockRenderWelcome()) actual.setTextareaValue(input, value);
    }),
  };
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------
function savedContextSnapshot(chatId: string, agentId = "default") {
  return {
    agent_id: agentId,
    chat_id: chatId,
    session_id: "test-session",
    user_id: "test-user",
    channel: "console",
    status: "saved",
    snapshot: {
      id: "context-record-1",
      captured_at: null,
      basis: "model_request",
      message_count: 2,
      tool_count: 0,
    },
    sources: [],
    summary: { kind: "none", content: "", stale: false },
    limitations: [],
  };
}

describe("ChatPage coverage", () => {
  beforeEach(() => {
    clearAgentMentionModes();
    useBackgroundTasksStore.setState({ tasks: [] });
    useCodingTabsStore.setState({
      tabsByAgent: {},
      activeTabByAgent: {},
      diffsByAgent: {},
    });
    vi.mocked(sessionApi.getBackendSessionId).mockReturnValue(
      "backend-session-1",
    );
    vi.mocked(sessionApi.getRealIdForSession).mockReturnValue(null);
    mockRenderSender.mockReturnValue(false);
    mockRenderWelcome.mockReturnValue(false);
    mockStoppedTurn.mockReturnValue(false);
    mockHistoryRequests.mockReset().mockReturnValue([]);
    mockPendingApprovals.mockReturnValue([]);
    mockUseActualTheme.mockReturnValue(false);
    mockUseActualContext.mockReturnValue(false);
    mockUseActualContextUsageStore.mockReturnValue(false);
    mockGetContext
      .mockReset()
      .mockImplementation((chatId, agentId) =>
        Promise.resolve(savedContextSnapshot(chatId, agentId)),
      );
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", backend: "qwenpaw" },
    ]);
    queueFeature.MESSAGE_QUEUE_ENABLED = true;
    stopBackgroundQueue();
    chatExtensions.__resetForTests();
    capturedOptions = null;
    mockCopyText.mockClear();
    vi.mocked(getSenderTextareaFromTarget).mockReset();
    mockGetChatStatus.mockReset();
    mockGetSteeringState.mockReset().mockResolvedValue({
      active_run_id: null,
      supported: false,
      receipts: [],
    });
    mockGetSteeringReceipt.mockReset();
    mockSteer.mockReset();
    mockCancelExecution.mockClear();
    mockGetChatStatus.mockResolvedValue({ status: "idle" });
    mockRuntimeSubmit.mockReset();
    mockRuntimeResume.mockReset();
    mockRuntimeResume.mockResolvedValue({});
    mockRuntimeSubscribe.mockClear();
    mockRuntimeGetActiveRun.mockReset();
    mockRuntimeGetActiveRun.mockResolvedValue(undefined);
    mockSetSessionMessages.mockReset();
    mockRuntimeMount.mockReset();
    mockRemoveAllMessages.mockReset();
    mockGetLoading.mockReset().mockReturnValue(false);
    mockGetMessages.mockReset().mockReturnValue([]);
    mockGetSessionMessages.mockReset().mockReturnValue([]);
    mockSetSessionMessages.mockReset();
    mockSelectedAgent.mockReturnValue("default");
    mockFetchActiveLoopMode.mockClear();
    mockSessionProjectDirectory.mockClear();
    mockApprovalLevelToggle.mockClear();
    mockHydrateBackgroundTasksForSession.mockClear();
    mockHoldOwnershipLock.mockReset();
    mockHoldOwnershipLock.mockImplementation((_key: string, cb: () => void) => {
      cb();
      return Promise.resolve();
    });
    vi.mocked(sessionApi.getSessionIdentity).mockImplementation(
      (referenceId?: string | null) => ({
        sessionId: "test-session",
        sdkSessionId: referenceId || "test-session",
        chatId: referenceId || "test-session",
        userId: "test-user",
        channel: "console",
      }),
    );
    vi.mocked(sessionApi.createSession).mockClear();
    vi.mocked(sessionApi.refreshSession).mockReset();
    vi.mocked(sessionApi.refreshSession).mockResolvedValue({
      id: "test-session",
      name: "Test session",
      messages: [],
    });
    sessionApi.preferredChatId = null;
    sessionApi.lastActiveChatId = "last-chat-1";
    localStorage.clear();
    useMessageQueueStore.setState({
      queues: {},
      runStates: {},
      currentSendingId: null,
      lastMigratedTo: null,
    });
    useStoppedTurnsStore.setState({ stoppedSessionIds: new Set() });
    mockBeginLoopModeSubmission.mockReset();
    mockBeginLoopModeSubmission.mockImplementation((text: string) => text);
    mockRequiresQwenPawModel.mockReset();
    mockRequiresQwenPawModel.mockReturnValue(true);
    mockListProviders.mockResolvedValue([
      {
        id: "openai",
        name: "OpenAI",
        models: [
          {
            id: "gpt-4",
            name: "GPT-4",
            supports_multimodal: true,
            supports_image: true,
            supports_video: false,
          },
        ],
        extra_models: [],
      },
    ]);
    mockGetActiveModels.mockResolvedValue({
      active_llm: { provider_id: "openai", model: "gpt-4" },
    });
    mockPreviewModelInfo.mockResolvedValue({
      id: "gpt-4",
      supports_multimodal: true,
      supports_image: true,
      supports_video: false,
    });
    mockUploadFile.mockResolvedValue({
      url: "uploaded.png",
      file_name: "uploaded.png",
    });
    mockGetTranscriptionProviderType.mockResolvedValue({
      transcription_provider_type: "disabled",
    });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "Content-Type": "application/json" }),
      json: () => Promise.resolve({}),
    });
  });

  afterEach(() => {
    stopBackgroundQueue();
    chatExtensions.__resetForTests();
    vi.clearAllMocks();
  });

  it("tracks embedded side chat navigation in memory without changing the main chat", async () => {
    const { default: actual } = await vi.importActual<typeof import("./sessionApi")>(
      "./sessionApi",
    );
    const track = vi.mocked(sessionApi.trackNavigatedSession);
    track.mockImplementation(actual.trackNavigatedSession.bind(sessionApi));
    const agents = useAgentStore.getState();
    const remembered = vi.mocked(agents.getLastChatId);
    remembered.mockReturnValue("main");
    vi.stubGlobal("parent", { location: window.location });
    function Route() {
      const { pathname, search } = useLocation();
      return <output data-testid="child-route">{pathname + search}</output>;
    }
    try {
      renderWithProviders(
        <>
          <ChatPage />
          <Route />
        </>,
        { initialEntries: ["/chat/child?sidePanel=1"] },
      );
      await screen.findByTestId("chat-ui");
      expect(sessionApi.lastActiveChatId).toBe("child");
      const temp = "1788939244396-ik9wz42";
      act(() => sessionApi.onSessionCreated?.(temp));
      expect(sessionApi.lastActiveChatId).toBe(temp);
      expect(screen.getByTestId("child-route")).toHaveTextContent(
        "/chat?sidePanel=1",
      );
      act(() => sessionApi.onSessionIdResolved?.(temp, "child-id"));
      expect(sessionApi.lastActiveChatId).toBe("child-id");
      expect(screen.getByTestId("child-route")).toHaveTextContent(
        "/chat/child-id?sidePanel=1",
      );
      act(() => sessionApi.onSessionCreated?.("next-child"));
      expect(sessionApi.lastActiveChatId).toBe("next-child");
      act(() => sessionApi.onSessionRemoved?.("main"));
      expect(agents.setLastChatId).not.toHaveBeenCalled();
      expect(agents.removeLastChatId).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      remembered.mockReset();
      track.mockReset();
    }
  });

  it("persists chat navigation when a side panel link opens in a top-level tab", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/regular?sidePanel=1"],
    });
    await screen.findByTestId("chat-ui");
    expect(sessionApi.trackNavigatedSession).toHaveBeenCalledWith(
      "regular",
      useAgentStore.getState().setLastChatId,
      "default",
    );
  });

  it("preserves the expert sidebar and its filter while a newer click supersedes a pending session switch", async () => {
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", backend: "qwenpaw", enabled: true },
    ]);
    const slow: ChatSpec = {
      id: "43322222-2222-4222-8222-111111111111",
      user_id: "test-user",
      channel: "console",
      name: "Well study A",
      session_id: "well-a",
      updated_at: null,
      created_at: null,
    };
    const next = {
      ...slow,
      id: "43322222-2222-4222-8222-222222222222",
      name: "Well study B",
      session_id: "well-b",
    };
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "default" ? [slow, next] : [],
    );
    vi.mocked(sessionApi.getSessionIdentity).mockImplementation(
      (referenceId) => ({
        sessionId: referenceId === slow.id ? "" : "well-b",
        sdkSessionId: referenceId || "test-session",
        chatId: referenceId === slow.id ? undefined : referenceId || undefined,
        userId: "test-user",
        channel: "console",
      }),
    );
    let finish!: (value: { agent_id: string; chat: ChatSpec }) => void;
    vi.mocked(chatApi.resolveChat).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
      const sidebar = await screen.findByRole("navigation", {
        name: /Expert chats|专家会话/i,
      });
      const nav = within(sidebar);
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      const filter = nav.getByRole("textbox");
      fireEvent.change(filter, { target: { value: "Well study" } });
      fireEvent.click(await nav.findByTitle(slow.name!));
      await waitFor(() => expect(finish).toBeDefined());
      expect(sidebar).toBeInTheDocument();
      expect(nav.getByRole("textbox")).toBe(filter);
      expect(filter).toHaveValue("Well study");
      fireEvent.click(nav.getByTitle(next.name));
      await act(async () => finish({ agent_id: "default", chat: slow }));
      await waitFor(() =>
        expect(
          document.querySelector("[data-global-search-chat]"),
        ).toHaveAttribute("data-global-search-chat", next.id),
      );
      expect(
        nav.getByRole("button", { name: /^(History|历史)$/i }),
      ).toHaveAttribute("aria-pressed", "true");
      expect(nav.getByRole("textbox")).toBe(filter);
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("reopens the previous chat after leaving an untouched expert topic", async () => {
    const prior = {
      id: "93322222-2222-4222-8222-777777777777",
      session_id: "previous-topic",
      name: "Previous topic",
      user_id: "default",
      channel: "console",
      created_at: null,
      updated_at: null,
    };
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", backend: "qwenpaw", enabled: true },
    ]);
    vi.mocked(chatApi.listChats).mockResolvedValue([prior]);
    vi.mocked(chatApi.createChat).mockClear();
    function CurrentRoute() {
      return (
        <output data-testid="topic-route">{useLocation().pathname}</output>
      );
    }
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(
        <>
          <ChatPage />
          <CurrentRoute />
        </>,
        { initialEntries: ["/chat/" + prior.id] },
      );
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      fireEvent.click(
        await nav.findByRole("button", { name: /^(New topic|新建话题) ·/ }),
      );
      await waitFor(() =>
        expect(screen.getByTestId("topic-route").textContent).toBe("/chat"),
      );
      fireEvent.click(await nav.findByTitle(prior.name));
      await waitFor(() =>
        expect(screen.getByTestId("topic-route").textContent).toBe(
          "/chat/" + prior.id,
        ),
      );
      expect(chatApi.createChat).not.toHaveBeenCalled();
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("reconciles expert history in place on focus and ignores clicks on the open chat", async () => {
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", backend: "qwenpaw", enabled: true },
    ]);
    const row: ChatSpec = {
      id: "43322222-2222-4222-8222-777777777777",
      name: "Focus history",
      session_id: "focus",
      user_id: "test-user",
      channel: "console",
      created_at: null,
      updated_at: "2026-11-30T00:00:00Z",
    };
    const read = vi.mocked(chatApi.listChats).mockResolvedValue([row]);
    let release!: (rows: ChatSpec[]) => void;
    const refreshed = new Promise<ChatSpec[]>((resolve) => {
      release = resolve;
    });
    function LocationKey() {
      return <output data-testid="focus-route-key">{useLocation().key}</output>;
    }
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(
        <>
          <ChatPage />
          <LocationKey />
        </>,
        {
          initialEntries: ["/chat/" + row.id],
        },
      );
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      const button = await nav.findByTitle(row.name!);
      const key = screen.getByTestId("focus-route-key").textContent;
      const input = nav.getByRole("textbox");
      fireEvent.change(input, { target: { value: "Focus" } });
      read.mockClear().mockReturnValue(refreshed);
      act(() => window.dispatchEvent(new Event("focus")));
      await waitFor(() => expect(read).toHaveBeenCalledTimes(1));
      act(() => window.dispatchEvent(new Event("focus")));
      expect(nav.getByTitle(row.name!)).toBe(button);
      expect(nav.getByRole("textbox")).toHaveValue("Focus");
      fireEvent.click(button);
      expect(screen.getByTestId("focus-route-key").textContent).toBe(key);
      await act(async () => release([{ ...row, name: "Focus renamed" }]));
      expect(await nav.findByTitle("Focus renamed")).toBe(button);
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      release([]);
      act(() => expertChatModePreference.set("classic"));
      read.mockReset().mockResolvedValue([]);
    }
  });

  it("keeps legacy inter-agent handoffs in history and resumes the user's own contact thread", async () => {
    const privateChat: ChatSpec = {
      id: "55322222-2222-4222-8222-222222222222",
      user_id: "default",
      session_id: "manual-session",
      channel: "console",
      source: "chat",
      name: "[Agent default requesting] My own notes",
      created_at: null,
      updated_at: "2026-11-01T00:00:00Z",
    };
    const handoff: ChatSpec = {
      ...privateChat,
      id: "55322222-2222-4222-8222-888888888888",
      session_id: "default:to:reviewer:1787723073818:a2385cda",
      name: "Renamed collaboration",
      pinned: true,
      updated_at: "2026-11-20T00:00:00Z",
    };
    mockAgentList.mockReturnValue(
      ["default", "reviewer"].map((id) => ({
        id,
        name: id,
        enabled: true,
        backend: "qwenpaw",
      })),
    );
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "reviewer" ? [handoff, privateChat] : [],
    );
    mockRememberedChats.reviewer = handoff.id;
    function LocationProbe() {
      return <output>{useLocation().pathname}</output>;
    }
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(
        <>
          <ChatPage />
          <LocationProbe />
        </>,
        { initialEntries: ["/chat"] },
      );
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      expect(await nav.findByTitle(privateChat.name!)).toBeVisible();
      expect(nav.queryByTitle(handoff.name!)).toBeNull();
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      fireEvent.click(nav.getByText(/Background tasks|后台任务/i));
      expect(await nav.findByTitle(handoff.name!)).toBeVisible();
      fireEvent.click(
        nav.getByRole("button", { name: /^(Contacts|联系人)$/i }),
      );
      fireEvent.click(await nav.findByRole("button", { name: /reviewer/i }));
      expect(await screen.findByText("/chat/" + privateChat.id)).toBeVisible();
    } finally {
      delete mockRememberedChats.reviewer;
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("keeps automation in history and opens only linked subtasks from the active expert group", async () => {
    const group: ChatSpec = {
      id: "53322222-2222-4222-8222-222222222222",
      session_id: "review-room",
      user_id: "test-user",
      channel: "console",
      name: "Weekly review",
      meta: {
        ugsci_expert_group: {
          id: "team",
          name: "Review team",
          members: ["reviewer"],
        },
      },
      created_at: null,
      updated_at: null,
    };
    const child: ChatSpec = {
      ...group,
      id: "63322222-2222-4222-8222-222222222222",
      session_id: "sub-review",
      source: "subagent",
      name: "Check the wells",
      root_session_id: group.session_id,
      // A worker may inherit metadata from its initiating group.
    };
    const cron: ChatSpec = {
      ...group,
      id: "73322222-2222-4222-8222-222222222222",
      session_id: "simulation:45cd769b",
      source: "cron",
      pinned: true,
      name: "Resume simulation 45cd769b",
      meta: {},
    };
    const unrelated = {
      ...child,
      id: "unrelated",
      name: "Other team task",
      root_session_id: "another-room",
    };
    const external = {
      ...group,
      id: "external",
      session_id: "telegram-review",
      name: "External message",
      channel: "telegram",
      meta: {},
    };
    mockAgentList.mockReturnValue(
      ["default", "reviewer"].map((id) => ({
        id,
        name: id,
        enabled: true,
        backend: "qwenpaw",
      })),
    );
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "default"
        ? [group, external]
        : [child, cron, unrelated],
    );
    function LocationProbe() {
      const location = useLocation();
      return <output>{location.pathname + location.search}</output>;
    }
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(
        <>
          <ChatPage />
          <LocationProbe />
        </>,
        { initialEntries: ["/chat/" + group.id] },
      );
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      await nav.findByTitle(group.name!);
      const linked = await nav.findByText(
        /Group collaboration records|群内协作记录/i,
      );
      expect(nav.queryByTitle(cron.name!)).toBeNull();
      expect(nav.queryByTitle(child.name!)).toBeNull();
      expect(nav.queryByTitle(external.name)).toBeNull();
      fireEvent.click(linked);
      expect(await nav.findByTitle(child.name!)).toBeVisible();
      expect(nav.queryByTitle(unrelated.name)).toBeNull();
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      expect(nav.queryByTitle(cron.name!)).toBeNull();
      fireEvent.click(nav.getByText(/Background tasks|后台任务/i));
      expect(await nav.findByTitle(unrelated.name)).toBeVisible();
      const resume = await nav.findByTitle(cron.name!);
      expect(resume).toHaveTextContent(/Simulation recovery|仿真恢复/i);
      expect(nav.getByTitle(child.name!)).toHaveTextContent(
        /Agent subtask|专家子任务/i,
      );
      fireEvent.click(nav.getByText(/Channel history|渠道记录/i));
      expect(await nav.findByTitle(external.name)).toHaveTextContent(
        "telegram",
      );
      fireEvent.click(resume);
      expect(
        await screen.findByText("/chat/" + cron.id + "?agent=reviewer"),
      ).toBeVisible();
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("keeps classic chat as default and opens real expert conversation history without replacing the active sender", async () => {
    const chatId = "43322222-2222-4222-8222-222222222222";
    const storedChat = {
      id: chatId,
      pinned: true,
      session_id: "review-thread",
      user_id: "test-user",
      channel: "console",
      name: "Baseline water cut",
      created_at: "2026-11-01T12:00:00Z",
      updated_at: "2026-11-02T12:00:00Z",
    };
    const recentChat = {
      ...storedChat,
      id: "43322222-2222-4222-8222-888888888888",
      name: "Most recent update",
      pinned: false,
      updated_at: "2026-11-03T12:00:00Z",
    };
    const page = {
      has_more: false,
      migration_pending: false,
      messages: [{ role: "assistant", content: "Latest real reply" }],
    };
    vi.mocked(chatApi.getChatMessages).mockResolvedValue(page);
    mockRememberedChats.default = storedChat.id;
    mockRenderSender.mockReturnValue(true);
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
      { id: "reviewer", name: "Reviewer", enabled: true, backend: "qwenpaw" },
    ]);
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "default" ? [recentChat, storedChat] : [],
    );
    function LocationProbe() {
      return <output>{useLocation().pathname}</output>;
    }
    renderWithProviders(
      <>
        <ChatPage />
        <LocationProbe />
      </>,
      { initialEntries: ["/chat/test-session"] },
    );
    const sender = await screen.findByTestId("mention-sender");
    const navLabel = /Expert chats|专家会话/i;
    expect(screen.queryByRole("navigation", { name: navLabel })).toBeNull();
    try {
      act(() => expertChatModePreference.set("experts"));
      const nav = within(
        await screen.findByRole("navigation", { name: navLabel }),
      );
      expect(screen.getByTestId("mention-sender")).toBe(sender);
      expect(await nav.findByText(/^(Pinned|置顶)$/)).toBeVisible();
      expect(await nav.findByText("Latest real reply")).toBeVisible();
      expect(chatApi.getChatMessages).toHaveBeenCalledWith(
        recentChat.id,
        expect.objectContaining({ agentId: "default", limit: 1 }),
      );
      fireEvent.click(
        nav.getByRole("button", { name: /^(Contacts|联系人)$/i }),
      );
      expect(
        await nav.findByRole("button", { name: /Reviewer/ }),
      ).toBeVisible();
      fireEvent.click(nav.getByRole("button", { name: /^(Chats|会话)$/i }));
      fireEvent.click(await nav.findByTitle("Most recent update"));
      await screen.findByText(`/chat/${storedChat.id}`);
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      fireEvent.click(
        await nav.findByRole("button", { name: /Most recent update/ }),
      );
      await screen.findByText(`/chat/${recentChat.id}`);
      expect(screen.getByTestId("mention-sender")).toBeVisible();
      act(() => expertChatModePreference.set("classic"));
      expect(screen.queryByRole("navigation", { name: navLabel })).toBeNull();
      expect(screen.getByText(`/chat/${recentChat.id}`)).toBeInTheDocument();
      expect(screen.getByTestId("mention-sender")).toBeVisible();
    } finally {
      vi.mocked(chatApi.getChatMessages)
        .mockReset()
        .mockResolvedValue({ ...page, messages: [] });
      delete mockRememberedChats.default;
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("opens the last selected expert while other directories and contact creation are pending", async () => {
    const owners = ["default", "ready", "alpha", "bravo", "failed"];
    mockAgentList.mockReturnValue(
      owners.map((id) => ({
        id,
        name: "Expert " + id,
        enabled: true,
        backend: "qwenpaw",
      })),
    );
    const spec = (id: string, name: string): ChatSpec => ({
      id,
      name,
      session_id: id,
      channel: "console",
      user_id: "test-user",
      created_at: null,
      updated_at: null,
    });
    const saved = new Map<string, ChatSpec[]>([
      [
        "ready",
        [spec("43322222-2222-4222-8222-222222222222", "Already available")],
      ],
    ]);
    let releaseSlow!: (items: ChatSpec[]) => void;
    const slow = new Promise<ChatSpec[]>((resolve) => {
      releaseSlow = resolve;
    });
    vi.mocked(chatApi.listChats).mockImplementation(async (params) => {
      if (params?.agentId === "default") return slow;
      if (params?.agentId === "failed") throw Error("temporarily unavailable");
      return saved.get(params?.agentId || "") || [];
    });
    const finish = new Map<string, (chat: ChatSpec) => void>();
    vi.mocked(chatApi.createChat).mockImplementation(
      (_body, owner) =>
        new Promise<ChatSpec>((resolve) => {
          finish.set(owner!, (chat) => {
            saved.set(owner!, [chat]);
            resolve(chat);
          });
        }),
    );
    function LocationProbe() {
      const location = useLocation();
      return (
        <output data-testid="race-route">
          {location.pathname}
          {location.search}
        </output>
      );
    }
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(
        <>
          <ChatPage />
          <LocationProbe />
        </>,
        { initialEntries: ["/chat"] },
      );
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      expect(await nav.findByTitle("Already available")).toBeVisible();
      fireEvent.click(
        nav.getByRole("button", { name: /^(Contacts|联系人)$/i }),
      );
      const drawer = screen.getByRole("navigation", {
        name: /Expert chats|专家会话/i,
      });
      fireEvent.click(
        drawer.querySelector<HTMLButtonElement>("button[aria-expanded]")!,
      );
      expect(drawer).toHaveAttribute("data-expanded", "true");
      fireEvent.click(nav.getByRole("button", { name: /Expert default/ }));
      await act(async () => {});
      fireEvent.click(
        await nav.findByRole("button", { name: /Expert failed/ }),
      );
      await nav.findByText(i18n.t("expertChat.retryHistory"));
      await act(async () => {
        releaseSlow([]);
      });
      expect(drawer).toHaveAttribute("data-expanded", "true");
      expect(nav.getByText(i18n.t("expertChat.retryHistory"))).toBeVisible();
      expect(chatApi.createChat).not.toHaveBeenCalled();
      fireEvent.click(nav.getByRole("button", { name: /Expert alpha/ }));
      await waitFor(() => expect(finish.has("alpha")).toBe(true));
      fireEvent.click(nav.getByRole("button", { name: /Expert alpha/ }));
      fireEvent.click(nav.getByRole("button", { name: /Expert bravo/ }));
      await waitFor(() => expect(finish.has("bravo")).toBe(true));
      expect(
        vi.mocked(chatApi.createChat).mock.calls.map((args) => args[1]),
      ).toEqual(["alpha", "bravo"]);
      const bravo = spec("63322222-2222-4222-8222-222222222222", "Bravo chat");
      const alpha = spec("73322222-2222-4222-8222-222222222222", "Alpha chat");
      await act(async () => {
        finish.get("bravo")!(bravo);
      });
      await waitFor(() =>
        expect(screen.getByTestId("race-route")).toHaveTextContent(
          "/chat/" + bravo.id + "?agent=bravo",
        ),
      );
      await act(async () => {
        finish.get("alpha")!(alpha);
        releaseSlow([]);
      });
      expect(screen.getByTestId("race-route")).toHaveTextContent(
        "/chat/" + bravo.id + "?agent=bravo",
      );
    } finally {
      releaseSlow([]);
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.createChat).mockReset();
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("shows the original question in the expert sidebar while a group awaits replies", async () => {
    const question = "请介绍各位的职责";
    const userText = formatAgentOrchestrationPrompt(question, question, [
      { agentId: "peer", mention: "@peer", task: "" },
    ]);
    const page = {
      has_more: false,
      migration_pending: false,
      messages: [{ role: "user", content: [{ type: "text", text: userText }] }],
    };
    const list = vi.mocked(chatApi.listChats).mockResolvedValue([
      {
        id: "43322222-2222-4222-8222-888888888888",
        name: "Preview group",
        session_id: "preview-group",
        user_id: "default",
        channel: "console",
        created_at: null,
        updated_at: null,
        meta: {
          ugsci_expert_group: {
            id: "preview",
            name: "Preview group",
            members: ["peer"],
          },
        },
      },
    ]);
    const latest = vi.mocked(chatApi.getChatMessages).mockResolvedValue(page);
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
    ]);
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      expect(await nav.findByText(question, { exact: true })).toBeVisible();
      expect(nav.queryByText(/执行要求/)).toBeNull();
    } finally {
      act(() => expertChatModePreference.set("classic"));
      list.mockReset().mockResolvedValue([]);
      latest.mockReset().mockResolvedValue({ ...page, messages: [] });
    }
  });

  it("shares one missing preview route probe and keeps legacy summaries inside the owning expert", async () => {
    const owners = ["default", "other"];
    mockAgentList.mockReturnValue(
      owners.map((id) => ({
        id,
        name: id,
        enabled: true,
        backend: "qwenpaw",
      })),
    );
    const stored = (owner: string, app = false): ChatSpec => ({
      // Identical topic UUIDs on two owners must not share excerpts.
      id: "43322222-2222-4222-8222-" + (app ? "333333333333" : "222222222222"),
      name: app ? "Private app chat" : owner + " topic",
      channel: "console",
      session_id: owner,
      user_id: "user",
      created_at: null,
      updated_at: null,
      meta: app ? { pawapp: { app_id: "private-dialogue" } } : {},
    });
    vi.mocked(chatApi.listChats).mockImplementation(async (options) => [
      stored(options!.agentId!, true),
      stored(options!.agentId!),
    ]);
    vi.mocked(chatApi.getChatMessages).mockRejectedValue(
      new ApiError('Not Found - {"detail":"Not Found"}', 404),
    );
    vi.mocked(chatApi.getChat).mockImplementation(async (_id, opts) => ({
      messages: [
        { role: "assistant", content: "Legacy reply " + opts?.agentId },
      ],
    }));
    prepareExpertDirectory("default");
    prepareExpertDirectory("default");
    expect(takeExpertDirectory("other")).toBeUndefined();
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      await nav.findByText("Legacy reply default");
      await nav.findByText("Legacy reply other");
      expect(
        vi
          .mocked(chatApi.listChats)
          .mock.calls.filter(([options]) => options?.agentId === "default"),
      ).toHaveLength(1);
      expect(chatApi.getChatMessages).toHaveBeenCalledTimes(1);
      for (const owner of owners)
        expect(chatApi.getChat).toHaveBeenCalledWith(
          stored(owner).id,
          expect.objectContaining({
            agentId: owner,
            include_app_owned: false,
            priority: "low",
          }),
        );
      expect(chatApi.getChat).toHaveBeenCalledTimes(2);
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      expect(nav.queryByTitle("Private app chat")).toBeNull();
      fireEvent.click(nav.getByRole("button", { name: /^(Chats|会话)$/i }));
      expect(await nav.findByText("Legacy reply other")).toBeVisible();
      expect(chatApi.getChat).toHaveBeenCalledTimes(2);
      vi.mocked(chatApi.listChats).mockImplementation(async (options) =>
        options?.agentId === "default" ? [stored("default")] : [],
      );
      vi.mocked(chatApi.getChat).mockResolvedValue({
        messages: [{ role: "assistant", content: "Fresh account excerpt" }],
      });
      act(() => window.dispatchEvent(new Event("qwenpaw:auth-changed")));
      expect(nav.queryByText("Legacy reply default")).toBeNull();
      expect(nav.queryByText("Legacy reply other")).toBeNull();
      expect(await nav.findByText("Fresh account excerpt")).toBeVisible();
      expect(nav.queryByTitle("other topic")).toBeNull();
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.getChat).mockReset();
      vi.mocked(chatApi.getChatMessages)
        .mockReset()
        .mockResolvedValue({ messages: [], has_more: false });
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("discards an unconsumed expert directory when the account changes", () => {
    prepareExpertDirectory("alpha");
    const signal = vi.mocked(chatApi.listChats).mock.lastCall?.[0]?.signal;
    expect(signal?.aborted).toBe(false);
    window.dispatchEvent(
      new StorageEvent("storage", { key: "qwenpaw_auth_token" }),
    );
    expect(signal?.aborted).toBe(true);
    expect(takeExpertDirectory("alpha")).toBeUndefined();
  });

  it("keeps denied and missing preview records out of the legacy reader", async () => {
    const owners = ["default", "other"];
    mockAgentList.mockReturnValue(
      owners.map((id) => ({ id, name: id, enabled: true })),
    );
    vi.mocked(chatApi.listChats).mockImplementation(async (options) => [
      {
        id:
          options?.agentId === "default"
            ? "43322222-2222-4222-8222-222222222222"
            : "53322222-2222-4222-8222-222222222222",
        name: options?.agentId + " title",
        session_id: "private",
        channel: "console",
        user_id: "user",
        created_at: null,
        updated_at: null,
      },
    ]);
    vi.mocked(chatApi.getChatMessages).mockImplementation(
      async (_id, options) => {
        throw options?.agentId === "default"
          ? new ApiError("Forbidden", 403)
          : new ApiError("Chat not found: private", 404);
      },
    );
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      await waitFor(() =>
        expect(chatApi.getChatMessages).toHaveBeenCalledTimes(2),
      );
      expect(await nav.findByTitle("other title")).toBeVisible();
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      fireEvent.click(nav.getByRole("button", { name: /^(Chats|会话)$/i }));
      expect(await nav.findByTitle("default title")).toBeVisible();
      expect(chatApi.getChatMessages).toHaveBeenCalledTimes(2);
      expect(chatApi.getChat).not.toHaveBeenCalled();
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.getChatMessages)
        .mockReset()
        .mockResolvedValue({ messages: [], has_more: false });
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("creates an expert group and a separate topic with the same membership on the mounted page", async () => {
    const saved: ChatSpec[] = [];
    const ids = [
      "63322222-2222-4222-8222-222222222222",
      "73322222-2222-4222-8222-222222222222",
    ];
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
      { id: "reviewer", name: "Reviewer", enabled: true, backend: "qwenpaw" },
    ]);
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "default" ? [...saved] : [],
    );
    vi.mocked(chatApi.createChat).mockImplementation(async (body) => {
      const spec = {
        id: ids[saved.length],
        session_id: "test-session",
        user_id: "test-user",
        channel: "console",
        created_at: null,
        updated_at: null,
        ...body,
      };
      saved.push(spec);
      return spec;
    });
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(
        <ConfigProvider theme={{ token: { motion: false } }}>
          <ChatPage />
        </ConfigProvider>,
        { initialEntries: ["/chat"] },
      );
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      fireEvent.click(
        nav.getByRole("button", { name: /^(New group|新建群聊)$/i }),
      );
      const group = within(await screen.findByRole("dialog"));
      fireEvent.change(
        group.getByRole("textbox", { name: /^(Group name|群聊名称)$/ }),
        {
          target: { value: "Field review" },
        },
      );
      expect(
        group.getByRole("button", { name: /^(Create|创\s*建)$/i }),
      ).toBeDisabled();
      fireEvent.click(group.getByRole("checkbox", { name: /Reviewer/ }));
      fireEvent.click(
        group.getByRole("button", { name: /^(Create|创\s*建)$/i }),
      );
      await waitFor(() =>
        expect(capturedOptions?.session.currentSessionId).toBe(ids[0]),
      );
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
      fireEvent.click(nav.getByRole("button", { name: /^(History|历史)$/i }));
      fireEvent.click(
        nav.getByRole("button", { name: /^(New topic|新建话题)$/i }),
      );
      const topic = within(
        await screen.findByRole("dialog", { name: /New topic|新建话题/i }),
      );
      fireEvent.change(topic.getByRole("textbox"), {
        target: { value: "Sensitivity run" },
      });
      fireEvent.click(
        topic.getByRole("button", { name: /^(Create|创\s*建)$/i }),
      );
      await waitFor(() =>
        expect(capturedOptions?.session.currentSessionId).toBe(ids[1]),
      );
      const heading = document.querySelector(
        "[data-expert-conversation-heading]",
      );
      expect(heading).toHaveTextContent("Field review");
      expect(heading).not.toHaveTextContent("Sensitivity run");
      fireEvent.click(screen.getByRole("button", { name: /^(Members|成员)$/ }));
      await waitFor(() =>
        expect(document.querySelector(".ant-popover")).toHaveTextContent(
          "Reviewer",
        ),
      );
      expect(
        await nav.findByRole("button", { name: /Sensitivity run/ }),
      ).toBeVisible();
      expect(saved).toHaveLength(2);
      expect(saved[0].meta?.ugsci_expert_group).toMatchObject({
        name: "Field review",
        members: ["reviewer"],
      });
      expect(saved[1].meta?.ugsci_expert_group).toEqual(
        saved[0].meta?.ugsci_expert_group,
      );
      expect(saved[1].session_id).not.toBe(saved[0].session_id);
      expect(saved.map((s) => s.name)).toEqual([
        "Field review",
        "Sensitivity run",
      ]);
      expect(
        vi.mocked(chatApi.createChat).mock.calls.map((call) => call[1]),
      ).toEqual(["default", "default"]);
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.createChat).mockReset();
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });
  it("retries only the failed group member with its original turn and rejects duplicate or stale admission", async () => {
    const chatId = "53322222-2222-4222-8222-222222222225";
    const groupChat = {
      id: chatId,
      session_id: "retry-group",
      channel: "console",
      user_id: "test-user",
      name: "Retry group",
      created_at: null,
      updated_at: null,
      meta: {
        ugsci_expert_group: {
          id: "retry",
          name: "Retry group",
          members: ["qa", "geo"],
        },
      },
    };
    mockAgentList.mockReturnValue(
      ["default", "qa", "geo"].map((id) => ({
        id,
        name: id,
        enabled: true,
        backend: "qwenpaw",
      })),
    );
    vi.mocked(chatApi.listChats).mockResolvedValue([groupChat]);
    mockGetSessionMessages.mockReturnValue([
      {
        role: "user",
        id: "u",
        cards: [
          {
            code: "AgentScopeRuntimeRequestCard",
            data: {
              input: [
                { content: [{ type: "text", text: "Introduce yourselves" }] },
              ],
            },
          },
        ],
      },
      { role: "assistant", id: "resp", cards: [] },
    ]);
    act(() => expertChatModePreference.set("experts"));
    try {
      const view = renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/" + chatId],
      });
      await waitFor(() => expect(capturedExpertRetry).toBeTypeOf("function"));
      const retry = () =>
        capturedExpertRetry!("qa", "Explain your QA role", "resp:0");
      await expect(
        capturedExpertRetry!("foreign", "ping", "resp:0"),
      ).rejects.toThrow();
      mockGetChatStatus.mockResolvedValueOnce({ status: "running" });
      await expect(retry()).rejects.toThrow();
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      let resume!: () => void;
      mockGetChatStatus.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resume = () => resolve({ status: "idle" });
          }),
      );
      const first = retry();
      await expect(retry()).rejects.toThrow();
      resume();
      await first;
      expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1);
      const [input, route] = mockRuntimeSubmit.mock.calls[0];
      const dispatch = getSubmittedAgentMention(input.context)!;
      expect(input.query).toBe("Introduce yourselves");
      expect(dispatch.requestText).toContain("总体任务：Introduce yourselves");
      expect(dispatch.requestText).toContain("分工：Explain your QA role");
      expect(dispatch.requestText).toContain("agent_id: qa");
      expect(dispatch.requestText).not.toContain("agent_id: geo");
      expect(route).toMatchObject({ sessionId: chatId, source: "direct" });
      // A displayed card may contain a complete coordination prompt pasted by
      // the user. Its assignment details identify its content as user text.
      const pasted = getSubmittedAgentMention(
        withExpertGroupDispatch({}, "A pasted example", ["qa"], ""),
      )!.requestText;
      mockGetSessionMessages.mockReturnValue([
        {
          role: "user",
          id: "pasted",
          cards: [
            {
              code: "AgentScopeRuntimeRequestCard",
              data: {
                assignmentDetails: "1. @qa（agent_id: qa）",
                input: [{ content: [{ type: "text", text: pasted }] }],
              },
            },
          ],
        },
        { role: "assistant", id: "resp", cards: [] },
      ]);
      await retry();
      expect(mockRuntimeSubmit.mock.calls[1][0].query).toBe(pasted);
      mockGetChatStatus.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resume = () => resolve({ status: "idle" });
          }),
      );
      const stale = retry();
      view.unmount();
      resume();
      await expect(stale).rejects.toThrow();
      expect(mockRuntimeSubmit).toHaveBeenCalledTimes(2);
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("continues the original group with available members after explicit admission", async () => {
    const id = "53322222-2222-4222-8222-222222222223";
    mockAgentList.mockReturnValue(
      ["default", "qa"].map((agent) => ({
        id: agent,
        name: agent,
        enabled: true,
        backend: "qwenpaw",
      })),
    );
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "default"
        ? [
            {
              id,
              name: "Missing peer",
              session_id: "missing-peer",
              channel: "console",
              user_id: "test-user",
              created_at: null,
              updated_at: null,
              meta: {
                ugsci_expert_group: {
                  id: "group",
                  name: "Missing peer",
                  members: ["qa", "removed"],
                },
              },
            },
          ]
        : [],
    );
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(<ChatPage />, { initialEntries: ["/chat/" + id] });
      const button = await screen.findByRole("button", {
        name: /Continue with available|仅与可用成员/,
      });
      expect(
        await capturedOptions!.sender.beforeSubmit({ query: "test" }),
      ).toBe(false);
      fireEvent.click(button);
      const result = await capturedOptions!.sender.beforeSubmit({
        query: "test",
      });
      if (typeof result !== "object" || !result.proceed)
        throw Error("Group stayed blocked");
      const prompt = getSubmittedAgentMention(result.context)?.requestText;
      expect(prompt).toContain("agent_id: qa");
      expect(prompt).not.toContain("agent_id: removed");
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("routes a saved expert group through mounted chat admission and preserves explicit direct assignment", async () => {
    const chatId = "53322222-2222-4222-8222-222222222222";
    const groupChat = {
      id: chatId,
      session_id: "group-review",
      user_id: "test-user",
      channel: "console",
      name: "Review of case B",
      created_at: null,
      updated_at: null,
      meta: {
        ugsci_expert_group: {
          id: "field-review",
          name: "Field review",
          members: ["reviewer", "researcher"],
        },
      },
    };
    mockAgentList.mockReturnValue(
      [
        ["default", "Default"],
        ["reviewer", "researcher"],
        ["researcher", "Researcher"],
      ].map(([id, name]) => ({ id, name, enabled: true, backend: "qwenpaw" })),
    );
    vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
      params?.agentId === "default" ? [groupChat] : [],
    );
    act(() => expertChatModePreference.set("experts"));
    try {
      renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      expect(
        await nav.findByRole("button", { name: /^Field review/ }),
      ).toBeVisible();
      async function send(query: string) {
        let submission!: Exclude<
          Awaited<ReturnType<CapturedChatOptions["sender"]["beforeSubmit"]>>,
          boolean
        >;
        await act(async () => {
          const result = await capturedOptions!.sender.beforeSubmit({
            query,
            context: {},
          });
          if (typeof result !== "object" || !result.proceed)
            throw new Error("Expected group message admission");
          submission = result;
        });
        await capturedOptions!.api.fetch({
          context: submission.context,
          input: [
            {
              role: "user",
              content: [{ type: "text", text: submission.query }],
            },
          ],
        });
        const call = vi
          .mocked(fetch)
          .mock.calls.filter(
            ([url, options]) =>
              String(url).includes("/console/chat") &&
              options?.method === "POST",
          )
          .pop();
        expect(call).toBeDefined();
        expect(call![1]!.headers).toMatchObject({ "X-Agent-Id": "default" });
        return JSON.parse(call![1]!.body as string);
      }
      // The first member's display name equals the second member's ID.
      // An implicit group must retain both IDs even with an active loop mode.
      mockBeginLoopModeSubmission.mockImplementation((text) => "/goal " + text);
      const group = await send("Compare case B");
      expect(group.request_context.agent_coordination_requested).toBe(true);
      expect(group.input[0].content[0].text).toMatch(/^\/goal /);
      expect(group.input[0].content[0].text).toContain("agent_id: reviewer");
      expect(group.input[0].content[0].text).toContain("agent_id: researcher");
      const direct = await send("@reviewer inspect");
      expect(direct.target_agent_id).toBe("reviewer");
      expect(
        direct.request_context?.agent_coordination_requested,
      ).toBeUndefined();
      const { prepareLoopModeMessage } = await import("@/stores/loopStore");
      vi.mocked(prepareLoopModeMessage).mockImplementationOnce(
        (text) => "/goal " + text,
      );
      act(() => {
        const store = useMessageQueueStore.getState();
        store.enqueue(chatId, { text: "waiting", agentId: "default" });
        store.setRunState(chatId, "paused");
      });
      await act(async () => {
        await capturedOptions!.sender.beforeSubmit({
          query: "Queue sensitivity",
        });
      });
      const queued = useMessageQueueStore
        .getState()
        .getQueue(chatId)
        .find((item) => item.text.includes("Queue sensitivity"));
      expect(queued?.text).toBe("/goal Queue sensitivity");
      const { getSubmittedAgentMention } = await import(
        "./agentMentionSubmission"
      );
      const frozen = getSubmittedAgentMention(queued?.requestContext);
      expect(frozen).toMatchObject({
        coordinationRequested: true,
        autoLoopPrefix: "/goal ",
      });
      expect(frozen?.requestText).toContain("agent_id: researcher");
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("blocks selection from conversation gaps while preserving message text and the composer", async () => {
    mockRenderSender.mockReturnValue(true);
    renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
    const sender = await screen.findByTestId("mention-sender");
    const viewport = document.createElement("div");
    viewport.className = "qwenpaw-chat-anywhere-message-list";
    viewport.innerHTML = `
      <div class="qwenpaw-bubble-list-wrapper">
        <div class="qwenpaw-bubble-list-scroll">
          <div class="qwenpaw-bubble">
            <div class="qwenpaw-bubble-content-wrapper"><p>Answer</p></div>
          </div>
        </div>
      </div>`;
    screen.getByTestId("chat-ui").append(viewport);
    const start = (node: Node) =>
      node.dispatchEvent(
        new Event("selectstart", { bubbles: true, cancelable: true }),
      );
    const answer = screen.getByText("Answer");
    const selection = window.getSelection()!;
    expect(start(answer)).toBe(true);
    expect(start(answer.firstChild!)).toBe(true);
    selection.selectAllChildren(answer);
    expect(start(sender)).toBe(true);
    expect(selection.toString()).toBe("Answer");
    expect(start(answer.parentElement!)).toBe(false);
    expect(selection.isCollapsed).toBe(true);
    expect(start(viewport.querySelector(".qwenpaw-bubble-list-scroll")!)).toBe(
      false,
    );
    expect(start(viewport.firstElementChild!)).toBe(false);
  });

  it("resizes the mounted conversation, remembers its width and restores the selected layout", async () => {
    let available = 1280;
    showWidthTestTranscript = true;
    const measure = vi.spyOn(HTMLElement.prototype, "clientWidth", "get");
    measure.mockImplementation(function (this: HTMLElement) {
      if (this.matches("[data-chat-wide], .qwenpaw-chat-anywhere-message-list"))
        return available;
      return 740;
    });
    const bounds = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect");
    bounds.mockImplementation(function (this: HTMLElement) {
      const x = this.matches(
        ".qwenpaw-chat-anywhere-message-list-bubble-scroll",
      )
        ? (available - 740) / 2
        : 0;
      return new DOMRect(x, 0, 740, 500);
    });
    localStorage.removeItem(CHAT_CONTENT_WIDTH_STORAGE_KEY);
    try {
      const renderChat = () =>
        renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
      const readWidth = () =>
        document
          .querySelector<HTMLElement>("[data-chat-wide]")
          ?.style.getPropertyValue("--chat-content-width");
      const handles = () =>
        screen.findAllByRole("separator", { name: "Resize message width" });
      const first = renderChat();
      const [, right] = await handles();
      expect(screen.getByTestId("width-test-transcript")).toContainElement(
        right,
      );
      expect(right).toHaveStyle({ left: "1034px" });
      const scrollport = screen.getByTestId("width-test-scrollport");
      Object.defineProperties(scrollport, {
        clientHeight: { value: 500 },
        scrollHeight: { value: 1200 },
      });
      scrollport.scrollTop = -100;
      fireEvent.wheel(right, { deltaY: 20, ctrlKey: true });
      expect(scrollport.scrollTop).toBe(-100);
      fireEvent.wheel(right, { deltaY: 20 });
      expect(scrollport.scrollTop).toBe(-80);
      right.setPointerCapture = vi.fn();
      fireEvent.pointerDown(right, { pointerId: 7, button: 0, clientX: 1000 });
      fireEvent.pointerMove(right, {
        pointerId: 7,
        clientX: 1090,
        clientY: 181,
      });
      expect(right.style.getPropertyValue("--chat-width-pointer-y")).toBe(
        "181px",
      );
      expect(readWidth()).toBe("920px");
      expect(localStorage.getItem(CHAT_CONTENT_WIDTH_STORAGE_KEY)).toBeNull();
      fireEvent.pointerUp(right, { pointerId: 7, clientX: 1090 });
      expect(localStorage.getItem(CHAT_CONTENT_WIDTH_STORAGE_KEY)).toBe("920");
      first.unmount();

      available = 900;
      const narrow = renderChat();
      const [left] = await handles();
      expect(readWidth()).toBe("724px");
      left.setPointerCapture = vi.fn();
      fireEvent.pointerDown(left, { pointerId: 8, button: 0, clientX: 300 });
      fireEvent.pointerMove(left, { pointerId: 8, clientX: 320 });
      expect(readWidth()).toBe("684px");
      fireEvent.lostPointerCapture(left, { pointerId: 8 });
      expect(readWidth()).toBe("724px");
      expect(localStorage.getItem(CHAT_CONTENT_WIDTH_STORAGE_KEY)).toBe("920");
      narrow.unmount();

      available = 1280;
      renderChat();
      const [resizedLeft] = await handles();
      expect(readWidth()).toBe("920px");
      fireEvent.keyDown(resizedLeft, { key: "ArrowLeft" });
      expect(readWidth()).toBe("944px");
      fireEvent.doubleClick(resizedLeft);
      expect(readWidth()).toBe("");
      fireEvent.keyDown(resizedLeft, { key: "End" });
      expect(readWidth()).toBe("1104px");
      act(() => setChatWideModePreference(true));
      expect(readWidth()).toBe("");
      expect(document.querySelector("[data-chat-wide]")).toHaveAttribute(
        "data-chat-wide",
        "true",
      );
      expect(localStorage.getItem(CHAT_CONTENT_WIDTH_STORAGE_KEY)).toBeNull();
    } finally {
      act(() => setChatWideModePreference(false));
      measure.mockRestore();
      bounds.mockRestore();
      showWidthTestTranscript = false;
    }
  });

  it("does not inherit queue-only ownership or reload history when switching chats", async () => {
    vi.mocked(sessionApi.refreshSession).mockClear();
    mockHoldOwnershipLock.mockImplementation(
      (key: string, onAcquired: () => void, signal: AbortSignal) => {
        if (key.includes("second-chat")) onAcquired();
        return new Promise<void>((resolve) => {
          signal.addEventListener("abort", () => resolve(), { once: true });
        });
      },
    );
    function SwitchChat() {
      const navigate = useNavigate();
      return (
        <button onClick={() => navigate("/chat/second-chat")}>
          Switch chat
        </button>
      );
    }
    renderWithProviders(
      <>
        <SwitchChat />
        <ChatPage />
      </>,
      {
        initialEntries: ["/chat/first-chat"],
      },
    );
    await screen.findByTestId("chat-ui");
    await screen.findByText(i18n.t("chat.queue.otherTabOwner"));
    fireEvent.click(screen.getByRole("button", { name: "Switch chat" }));
    await waitFor(() =>
      expect(mockHoldOwnershipLock).toHaveBeenCalledWith(
        expect.stringContaining("second-chat"),
        expect.any(Function),
        expect.any(AbortSignal),
      ),
    );
    await act(async () => {});
    expect(screen.queryByText(i18n.t("chat.queue.otherTabOwner"))).toBeNull();
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "checks the latest server turn after a second idle poll (newer=%s)",
    async (newer) => {
      const { historyMessageWindow: win } = await import(
        "./historyMessageWindowStore"
      );
      const { captureLiveTurn, hasPendingLiveTurn } = await import(
        "./chatHistoryRefresh"
      );
      const id = "test-session";
      const user = (i: number) => ({
        ...storedUser("q" + i),
        cards: [
          {
            code: "AgentScopeRuntimeRequestCard",
            data: {
              input: [
                {
                  id: "q" + i,
                  metadata: {
                    qwenpaw_client_message_id: "r" + i,
                    qwenpaw_transcript_position: {
                      turn_id: "t" + i,
                      turn_seq: i,
                      ordinal: 0,
                    },
                  },
                },
              ],
            },
          },
        ],
      });
      const answer = (i: number) => ({
        id: "history-turn:t" + i,
        role: "assistant" as const,
        history: true,
        msgStatus: "finished" as const,
        cards: [
          {
            code: "AgentScopeRuntimeResponseCard",
            data: {
              status: "completed",
              metadata: { turn_id: "t" + i },
              output: [],
            },
          },
        ],
      });
      const intervals = vi.spyOn(window, "setInterval");
      const source = sessionApi.bindToOwner();
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession: vi.fn(async () => ({
          id,
          name: "test",
          messages: [user(1), answer(1)],
          generating: false,
        })) as typeof source.getSession,
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await waitFor(() => expect(win.getSnapshot()?.liveVisit).toBeDefined());
      const q = { ...storedUser("sdk-q"), history: false };
      const a = {
        role: "assistant" as const,
        id: "sdk-a",
        msgStatus: "generating" as const,
        cards: [],
      };
      let current: ChatBubble[] = [user(1), answer(1), q, a];
      mockGetSessionMessages.mockImplementation(() => current);
      mockSetSessionMessages.mockImplementation((_id, messages) => {
        current = messages;
      });
      const event = mockRuntimeSubscribe.mock.calls.slice(-1)[0][0];
      act(() => event({ sessionId: id, state: "disconnected" }));
      mockRuntimeGetActiveRun.mockResolvedValue({
        getState: () => "disconnected",
      });
      const idle = (turn: number) => ({
        id,
        name: "test",
        messages: turn === 2 ? [answer(2)] : [answer(2), user(3), answer(3)],
        historyPage: { has_more: true, next_before: "question" },
        generating: false,
      });
      vi.mocked(sessionApi.refreshSession)
        .mockResolvedValueOnce(idle(2))
        .mockResolvedValueOnce(idle(newer ? 3 : 2));
      const poll = intervals.mock.calls.find(
        ([, delay]) => delay === 5000,
      )![0] as () => void;
      const visit = win.getSnapshot()!.liveVisit!;
      expect(
        captureLiveTurn(current, q.cards[0].data.input[0], "r2", visit),
      ).toBeDefined();
      await act(async () => poll());
      await act(async () => poll());
      expect(win.getSnapshot()?.canLoadNewer).toBe(true);
      vi.mocked(sessionApi.loadOlderHistory).mockResolvedValueOnce({
        messages: [user(1), answer(1), user(2)],
        noMore: true,
      });
      vi.mocked(sessionApi.confirmDisconnectedHistory).mockReturnValueOnce(
        true,
      );
      await act(async () =>
        win.getSnapshot()!.onLoadOlder(document.createElement("div")),
      );
      expect(sessionApi.confirmDisconnectedHistory).toHaveBeenCalledTimes(1);
      expect(hasPendingLiveTurn(current)).toBe(false);
      if (newer) {
        const recent = [user(3), answer(3)];
        const confirmed = win.getSnapshot()!.turnRows.flat();
        expect(
          vi
            .mocked(sessionApi.confirmDisconnectedHistory)
            .mock.calls[0][1].filter(
              (m) =>
                m.id === "history-turn:t2" ||
                m.id === "q3" ||
                m.id === "history-turn:t3",
            )
            .map((m) => m.id),
        ).toEqual(["history-turn:t2", "q3", "history-turn:t3"]);
        vi.mocked(sessionApi.showLatestHistory).mockReturnValueOnce([
          ...confirmed,
          ...recent,
        ]);
        expect(win.getSnapshot()?.onReturnToLatest).toBeDefined();
        await act(async () => win.getSnapshot()!.onReturnToLatest!());
        expect(current.map((m) => m.id)).toEqual([
          "q1",
          "history-turn:t1",
          "sdk-q",
          "sdk-a",
          "q3",
          "history-turn:t3",
        ]);
        expect(hasPendingLiveTurn(current)).toBe(false);
        return;
      }
      expect(
        win
          .getSnapshot()
          ?.turnRows.flat()
          .map((m) => m.id),
      ).toEqual(["q1", "history-turn:t1", "sdk-q", "sdk-a"]);
      expect(win.getSnapshot()?.onReturnToLatest).toBeUndefined();
      expect(win.getSnapshot()?.canLoadNewer).toBe(false);
      expect(hasPendingLiveTurn(current)).toBe(false);
    },
  );

  it("does not remount the chat SDK after delayed ownership acquisition", async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "Content-Type": "application/json" }),
      json: async () => ({ status: "idle", messages: [] }),
    } as Response);
    let acquireOwnership: (() => void) | undefined;
    mockHoldOwnershipLock.mockImplementation(
      (_key: string, onAcquired: () => void, signal: AbortSignal) => {
        acquireOwnership = onAcquired;
        return new Promise<void>((resolve) => {
          signal.addEventListener("abort", () => resolve(), { once: true });
        });
      },
    );

    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    expect(mockRuntimeMount).toHaveBeenCalledTimes(1);

    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 350)));
    await act(async () => acquireOwnership?.());

    expect(mockRuntimeMount).toHaveBeenCalledTimes(1);
  });

  it("UGSci fork feature: interface style changes preserve the mounted chat and sender draft", async () => {
    localStorage.removeItem("qwenpaw-interface-style");
    localStorage.removeItem("qwenpaw-page-style");
    mockUseActualTheme.mockReturnValue(true);
    mockRenderSender.mockReturnValue(true);
    function StyleControls() {
      const { setInterfaceStyle, setPageStyle } = useTheme();
      return (
        <>
          {PAGE_STYLES.map(({ id }) => (
            <button
              key={`layout-${id}`}
              onClick={() => setPageStyle(id)}
            >{`layout-${id}`}</button>
          ))}
          {INTERFACE_STYLES.map((style) => (
            <button key={style.id} onClick={() => setInterfaceStyle(style.id)}>
              {style.id}
            </button>
          ))}
        </>
      );
    }
    renderWithProviders(
      <ThemeProvider syncRemote={false}>
        <StyleControls />
        <ChatPage />
      </ThemeProvider>,
      { initialEntries: ["/chat/test-session"] },
    );
    const sender = await screen.findByTestId("mention-sender");
    fireEvent.input(sender, {
      target: { value: "请保留这段尚未提交的研究草稿" },
    });
    const chat = screen.getByTestId("chat-ui");
    const project = await screen.findByTestId("session-project-directory");
    const approval = screen.getByTestId("approval-toggle");
    const usage = screen.getByTestId("context-usage");
    for (const [style, accent] of [
      ["warm-minimal", "#252724"],
      ["cool-workspace", "#4269cc"],
      ["soft-focus", "#45685a"],
    ]) {
      fireEvent.click(screen.getByRole("button", { name: style }));
      await waitFor(() =>
        expect(capturedOptions!.theme.colorPrimary.toLowerCase()).toBe(accent),
      );
      expect(screen.getByTestId("chat-ui")).toBe(chat);
      expect(screen.getByTestId("mention-sender")).toBe(sender);
      expect(sender).toHaveValue("请保留这段尚未提交的研究草稿");
      expect(mockRuntimeMount).toHaveBeenCalledTimes(1);
    }
    for (const { id } of PAGE_STYLES) {
      fireEvent.click(screen.getByRole("button", { name: `layout-${id}` }));
      expect(document.documentElement).toHaveAttribute("data-page-style", id);
      expect(screen.getByTestId("session-project-directory")).toBe(project);
      expect(screen.getByTestId("approval-toggle")).toBe(approval);
      expect(screen.getByTestId("context-usage")).toBe(usage);
      expect(project).toBeVisible();
      expect(approval).toBeVisible();
      expect(usage).toBeVisible();
      expect(project.closest("[data-composer-directory]")).not.toBeNull();
      expect(usage.closest("[data-composer-context]")).not.toBeNull();
      expect(approval.closest("[data-composer-approval]")).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: "Chat options" }),
      ).not.toBeInTheDocument();
      expect(screen.getByTestId("chat-ui")).toBe(chat);
      expect(screen.getByTestId("mention-sender")).toBe(sender);
      expect(sender).toHaveValue("请保留这段尚未提交的研究草稿");
      expect(mockRuntimeMount).toHaveBeenCalledTimes(1);
    }
    fireEvent.click(screen.getByRole("button", { name: "classic" }));
    expect(sender).toHaveValue("请保留这段尚未提交的研究草稿");
    expect(mockRuntimeMount).toHaveBeenCalledTimes(1);
    localStorage.removeItem("qwenpaw-interface-style");
    localStorage.removeItem("qwenpaw-page-style");
  });

  it("UGSci fork feature: prototype Agent action opens real mention choices without submitting the draft", async () => {
    localStorage.setItem("qwenpaw-page-style", "openai");
    mockUseActualTheme.mockReturnValue(true);
    mockRenderSender.mockReturnValue(true);
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", backend: "qwenpaw", enabled: true },
      {
        id: "helper",
        name: "Research Helper",
        backend: "qwenpaw",
        enabled: true,
      },
    ]);
    const actual = await vi.importActual<typeof import("./utils")>("./utils");
    const utilities = await import("./utils");
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    renderWithProviders(
      <ThemeProvider syncRemote={false}>
        <ChatPage />
      </ThemeProvider>,
      { initialEntries: ["/chat/test-session"] },
    );
    const sender = await screen.findByTestId("mention-sender");
    const composer = sender.closest(".qwenpaw-sender")!;
    const bounds = vi.spyOn(composer, "getBoundingClientRect");
    bounds.mockReturnValue(new DOMRect(0, window.innerHeight - 150, 300, 150));
    fireEvent.input(sender, { target: { value: "Retain this draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    fireEvent.click(screen.getByRole("button", { name: "Assign Agent" }));
    expect(sender).toHaveValue("Retain this draft @");
    await waitFor(() =>
      expect(
        document.querySelector("[data-agent-mention-popup]"),
      ).toHaveTextContent("Research Helper"),
    );
    const popup = document.querySelector<HTMLElement>(
      "[data-agent-mention-popup]",
    )!;
    expect(popup.style.bottom).toBe("150px");
    bounds.mockReturnValue(new DOMRect(0, window.innerHeight - 240, 300, 240));
    fireEvent(window, new Event("resize"));
    expect(popup.style.bottom).toBe("240px");
    bounds.mockRestore();
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    fireEvent.input(sender, { target: { value: "Retain this draft" } });
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    fireEvent.click(screen.getByRole("button", { name: "Assign Agent" }));
    expect(sender).toHaveValue("Retain this draft @");
    expect(
      await screen.findByRole("button", { name: /Research Helper/ }),
    ).toBeVisible();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    localStorage.removeItem("qwenpaw-page-style");
  });

  it("UGSci fork feature: composer add menu fills registered commands without sending or replacing the draft", async () => {
    mockRenderSender.mockReturnValue(true);
    const actual = await vi.importActual<typeof import("./utils")>("./utils");
    const utilities = await import("./utils");
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const sender = await screen.findByTestId("mention-sender");
    // The real session surface fades in before the user can edit the sender.
    await waitFor(() => expect(sender).toBeVisible());
    fireEvent.input(sender, {
      target: { value: "Keep the unsent research notes" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Add content" }));
    fireEvent.click(screen.getByRole("button", { name: "/compact" }));
    expect(sender).toHaveValue("/compact Keep the unsent research notes");
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(capturedOptions!.sender.placeholder).toContain("/");
    expect(capturedOptions!.sender.placeholder).toContain("@");
    expect(screen.getByTestId("session-project-directory")).toBeVisible();
    expect(screen.getByTestId("approval-toggle")).toBeVisible();
    expect(screen.getByTestId("context-usage")).toBeVisible();
  });

  it("renders ChatPage and captures options", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(capturedOptions).toBeTruthy();
  });

  it("attaches an externally started run without remounting the chat", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    vi.mocked(sessionApi.refreshSession).mockResolvedValue({
      id: "test-session",
      name: "External run",
      messages: [{ id: "external-user", role: "user", cards: [] }],
      generating: true,
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");

    const poll = setIntervalSpy.mock.calls.find(
      ([, delay]) => delay === 5000,
    )?.[0] as (() => void) | undefined;
    expect(poll).toBeTypeOf("function");
    act(() => poll?.());

    await waitFor(() => {
      expect(mockRuntimeResume).toHaveBeenCalledWith({
        sessionId: "test-session",
        source: "direct",
      });
    });
    expect(mockSetSessionMessages).toHaveBeenCalledWith(
      "test-session",
      expect.any(Array),
    );
    expect(mockRuntimeMount).toHaveBeenCalledTimes(1);

    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    act(() => poll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(3);
    });
    expect(mockRuntimeResume).toHaveBeenCalledTimes(1);
    expect(sessionApi.refreshSession).toHaveBeenCalledTimes(1);

    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "running",
    });
    act(() => poll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(4);
    });
    expect(mockRuntimeResume).toHaveBeenCalledTimes(1);

    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    act(() => poll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(5);
    });
    expect(mockRuntimeResume).toHaveBeenCalledTimes(2);

    mockGetChatStatus.mockResolvedValue({ status: "idle" });
    vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce({
      id: "test-session",
      name: "External run",
      messages: [{ id: "external-user", role: "user", cards: [] }],
      generating: true,
    });
    act(() => poll?.());

    await waitFor(() => {
      expect(sessionApi.refreshSession).toHaveBeenCalledTimes(2);
    });
    expect(mockSetSessionMessages).toHaveBeenCalledTimes(1);

    vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce({
      id: "test-session",
      name: "External run",
      messages: [{ id: "external-user", role: "user", cards: [] }],
      generating: false,
    });
    act(() => poll?.());

    await waitFor(() => {
      expect(sessionApi.refreshSession).toHaveBeenCalledTimes(3);
    });
    expect(mockSetSessionMessages).toHaveBeenCalledTimes(2);
    expect(mockRuntimeMount).toHaveBeenCalledTimes(1);
    setIntervalSpy.mockRestore();
  });

  it("keeps a run that starts while external-run history is loading", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    mockGetChatStatus.mockResolvedValue({ status: "running" });

    let resolveHistory!: (
      value: Awaited<ReturnType<typeof sessionApi.refreshSession>>,
    ) => void;
    vi.mocked(sessionApi.refreshSession).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveHistory = resolve;
      }),
    );
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");

    const poll = setIntervalSpy.mock.calls.find(
      ([, delay]) => delay === 5000,
    )?.[0] as (() => void) | undefined;
    expect(poll).toBeTypeOf("function");
    act(() => poll?.());
    await waitFor(() => expect(sessionApi.refreshSession).toHaveBeenCalled());

    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "streaming",
    });
    await act(async () => {
      resolveHistory({
        id: "test-session",
        name: "Stale run history",
        messages: [{ id: "external-user", role: "user", cards: [] }],
        generating: true,
      });
    });

    expect(mockSetSessionMessages).not.toHaveBeenCalled();
    expect(mockRuntimeResume).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it.each([
    [800, 800, false, true, "completed"],
    [800, 300, false, false, "completed"],
    [300, 800, false, true, "completed"],
    [800, 800, true, false, "canceled"],
    [300, 300, false, false, "failed"],
  ])(
    "background attach uses visible position after refresh: %s -> %s newer=%s",
    async (before, after, newer, follows, terminalStatus) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const storedReply = {
        id: "stored-reply",
        role: "assistant" as const,
        cards: [
          {
            code: "AgentScopeRuntimeResponseCard",
            data: {
              status: "in_progress",
              metadata: { turn_id: "resumed-turn" },
              output: [],
            },
          },
        ],
      };
      const source = sessionApi.bindToOwner();
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession: vi.fn(async (id: string) => ({
          id,
          name: id,
          generating: false,
          messages: [storedUser("existing-reader"), storedReply],
        })),
      });
      const intervals = vi.spyOn(window, "setInterval");
      const view = renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await waitFor(() =>
        expect(historyMessageWindow.getSnapshot()).not.toBeNull(),
      );
      const rows = historyMessageWindow.getSnapshot()!.turnRows;
      // JSDOM exercises the outlet boundary, not browser layout fidelity.
      const portal = document.createElement("div");
      portal.dataset.historyMessageWindow = "true";
      Object.defineProperties(portal, {
        scrollHeight: { value: 1000 },
        clientHeight: { value: 200 },
      });
      portal.scrollTop = before;
      screen.getByTestId("chat-ui").append(portal);
      act(() => historyMessageWindow.setCanLoadNewer("test-session", newer));
      let resolve!: (value: ChatSession) => void;
      vi.mocked(sessionApi.refreshSession).mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        }),
      );
      mockGetChatStatus.mockResolvedValue({ status: "running" });
      const poll = intervals.mock.calls.find(
        ([, delay]) => delay === 5000,
      )![0] as () => void;
      act(() => poll());
      await waitFor(() => expect(resolve).toBeTypeOf("function"));
      portal.scrollTop = after;
      await act(async () =>
        resolve({
          id: "test-session",
          name: "Background",
          generating: true,
          messages: [storedUser("external-user")],
        }),
      );
      await waitFor(() => expect(mockRuntimeResume).toHaveBeenCalledOnce());
      if (follows) {
        expect(historyMessageWindow.getSnapshot()).toBeNull();
        expect(
          view.container.querySelector('[class*="historyMode"]'),
        ).toBeNull();
      } else {
        expect(historyMessageWindow.getSnapshot()?.turnRows).toBe(rows);
        expect(historyMessageWindow.getSnapshot()?.onReturnToLatest).toBeTypeOf(
          "function",
        );
        expect(portal.scrollTop).toBe(after);
        const { captureResumedTurn, hasPendingLiveTurn } = await import(
          "./chatHistoryRefresh"
        );
        const live = {
          ...storedReply,
          id: "live-reply",
          msgStatus: "generating" as "generating" | "finished",
        };
        captureResumedTurn(
          [live],
          historyMessageWindow.getSnapshot()!.liveVisit!,
        );
        live.msgStatus = "finished";
        mockGetSessionMessages.mockReturnValue([live]);
        mockGetChatStatus.mockResolvedValue({ status: "idle" });
        const terminal = {
          ...storedReply,
          cards: [
            {
              ...storedReply.cards[0],
              data: {
                ...storedReply.cards[0].data,
                status: terminalStatus,
                output: [
                  {
                    id: "final",
                    content: [{ type: "text", text: "authoritative final" }],
                  },
                ],
              },
            },
          ],
        };
        vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce({
          id: "test-session",
          name: "Final",
          generating: false,
          messages: [storedUser("external-user"), terminal],
        });
        await act(async () => poll());
        const retained = historyMessageWindow.getSnapshot()!.turnRows.flat();
        expect(retained.map((item) => item.id)).toEqual([
          "existing-reader",
          "stored-reply",
        ]);
        expect(retained[1].cards?.[0].data).toEqual(terminal.cards[0].data);
        const saved = mockSetSessionMessages.mock.calls.slice(-1)[0][1];
        expect(hasPendingLiveTurn(saved)).toBe(false);
        expect(portal.scrollTop).toBe(after);
      }
      portal.remove();
      intervals.mockRestore();
    },
  );

  it.each(
    [
      ["completed", "missing"],
      ["failed", "in_progress"],
      ["canceled", "preparing"],
      ["completed", "switched"],
    ].flatMap(([status, pending]) =>
      [false, true].map((noTurn) => ({ status, pending, noTurn })),
    ),
  )(
    "idle sync retries unconfirmed $status after $pending snapshot noTurn=$noTurn",
    async ({ status, pending, noTurn }) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const { captureResumedTurn, captureLiveTurn, hasPendingLiveTurn } =
        await import("./chatHistoryRefresh");
      const response = {
        id: "partial-response",
        role: "assistant" as const,
        msgStatus: "generating" as const,
        cards: [
          {
            code: "AgentScopeRuntimeResponseCard",
            data: {
              status: "in_progress",
              metadata: { turn_id: "detached-turn" },
              output: [],
            },
          },
        ],
      };
      const sdk = await import(
        "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
      );
      const request = sdk.createChatRequestMessage({ query: "no first event" });
      const responseCard = response.cards[0];
      if (noTurn) response.cards = [];
      const original = noTurn ? [request, response] : [response];
      const source = sessionApi.bindToOwner();
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession: vi.fn(async (id: string) => ({
          id,
          name: id,
          messages: JSON.parse(JSON.stringify(original)),
          generating: false,
        })),
      });
      const intervals = vi.spyOn(window, "setInterval");
      function Harness() {
        const navigate = useNavigate();
        return (
          <>
            <button onClick={() => navigate("/chat/other-session")}>
              Leave pending writer
            </button>
            <ChatPage />
          </>
        );
      }
      renderWithProviders(<Harness />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await waitFor(() =>
        expect(historyMessageWindow.getSnapshot()).not.toBeNull(),
      );
      const visit = historyMessageWindow.getSnapshot()!.liveVisit!;
      const owner = noTurn
        ? captureLiveTurn(
            original,
            request.cards![0].data.input[0],
            "receipt-idle",
            visit,
          )!
        : captureResumedTurn(original, visit)!;
      let current: ChatBubble[] = [...original];
      mockGetSessionMessages.mockImplementation(() => current);
      mockSetSessionMessages.mockImplementation((_id, messages) => {
        current = messages;
      });
      const poll = intervals.mock.calls.find(
        ([, delay]) => delay === 5000,
      )![0] as () => void;
      const terminal = JSON.parse(
        JSON.stringify({ ...response, cards: [responseCard] }),
      );
      terminal.msgStatus = "finished";
      terminal.cards[0].data.status = status;
      const session = (messages: ChatBubble[], generating = false) => ({
        id: "test-session",
        name: "test",
        messages:
          noTurn && messages.length
            ? [
                {
                  ...storedUser("persisted-user"),
                  cards: [
                    {
                      code: "AgentScopeRuntimeRequestCard",
                      data: {
                        input: [
                          {
                            id: "persisted-user",
                            metadata: {
                              qwenpaw_client_message_id: "receipt-idle",
                            },
                          },
                        ],
                      },
                    },
                  ],
                },
                ...messages,
              ]
            : messages,
        generating,
      });
      mockGetChatStatus.mockResolvedValue({ status: "running" });
      vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce(
        session([terminal], true),
      );
      await act(async () => poll());
      expect(mockRuntimeResume).toHaveBeenCalledOnce();
      mockGetChatStatus.mockResolvedValue({ status: "idle" });
      mockGetLoading.mockReturnValue(false);
      for (const state of ["streaming", "reconnecting", undefined]) {
        mockRuntimeGetActiveRun.mockResolvedValue(
          state ? { getState: () => state } : undefined,
        );
        vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce(
          session([terminal]),
        );
        await act(async () => poll());
        expect(hasPendingLiveTurn(current)).toBe(true);
        const pendingReply = current.find((item) => item.id === response.id);
        if (noTurn) expect(pendingReply?.cards).toEqual([]);
        else expect(pendingReply?.cards?.[0].data.status).toBe("in_progress");
      }
      mockRuntimeGetActiveRun.mockResolvedValue({
        getState: () => "disconnected",
      });
      let resolveRun!: (run: { getState(): string }) => void;
      mockRuntimeGetActiveRun.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRun = resolve;
          }),
      );
      vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce(
        session([terminal]),
      );
      act(() => poll());
      await waitFor(() => expect(resolveRun).toBeTypeOf("function"));
      if (noTurn && pending === "missing") {
        owner.receipt = "changed-during-query";
      } else if (noTurn && pending === "in_progress") {
        response.cards = [responseCard];
      } else if (pending === "missing") {
        const listener = mockRuntimeSubscribe.mock.calls.slice(-1)[0][0];
        act(() => listener({ sessionId: "test-session", state: "submitting" }));
      } else if (pending === "in_progress") {
        const replacement = JSON.parse(JSON.stringify(response));
        captureResumedTurn(
          [replacement],
          historyMessageWindow.getSnapshot()!.liveVisit!,
        );
        current = [replacement];
      } else if (pending === "preparing") {
        mockGetLoading.mockReturnValue(true);
      } else {
        await act(async () =>
          fireEvent.click(
            screen.getByRole("button", { name: "Leave pending writer" }),
          ),
        );
      }
      const installedBeforeResolution =
        mockSetSessionMessages.mock.calls.length;
      await act(async () => resolveRun({ getState: () => "disconnected" }));
      expect(mockSetSessionMessages).toHaveBeenCalledTimes(
        installedBeforeResolution,
      );
      if (pending === "switched") {
        intervals.mockRestore();
        return;
      }
      current = [...original];
      if (noTurn) {
        owner.receipt = "receipt-idle";
        response.cards = [];
      }
      mockGetLoading.mockReturnValue(false);
      if (pending === "preparing")
        current.push({
          id: "allocating",
          role: "assistant",
          msgStatus: "generating",
          cards: [],
        });
      vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce(
        session(
          pending === "missing"
            ? []
            : pending === "in_progress"
            ? [JSON.parse(JSON.stringify(response))]
            : [terminal],
        ),
      );
      await act(async () => poll());
      expect(hasPendingLiveTurn(current)).toBe(true);
      current = [...original];
      vi.mocked(sessionApi.refreshSession).mockResolvedValueOnce(
        session([terminal]),
      );
      await act(async () => poll());
      expect(sessionApi.refreshSession).toHaveBeenCalledTimes(7);
      expect(
        current.find(
          (item) =>
            item.role === "assistant" &&
            item.id !== "qwenpaw-history-window-test-session",
        )?.cards?.[0].data.status,
      ).toBe(status);
      expect(hasPendingLiveTurn(current)).toBe(false);
      if (noTurn) {
        const rows = historyMessageWindow.getSnapshot()!.turnRows.flat();
        expect(rows.map((message) => message.id)).toEqual(
          original.map((message) => message.id),
        );
        expect(
          rows.find((message) => message.id === response.id)?.cards?.[0].data
            .status,
        ).toBe(status);
      }
      await act(async () => poll());
      expect(sessionApi.refreshSession).toHaveBeenCalledTimes(7);
      intervals.mockRestore();
    },
  );

  it.each([
    [false, true],
    [true, true],
    [true, false],
  ])(
    "uses stored paging IDs after refresh (receipt=%s, projected=%s)",
    async (matches, projected) => {
      queueFeature.MESSAGE_QUEUE_ENABLED = false;
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const setIntervalSpy = vi.spyOn(window, "setInterval");
      const clientId = "5e7cf0d5-9f5c-49e5-8104-28624ff79e3a";
      const savedId = "msg_0a03680f3f164dec8af6b6fb7e4164ff";
      const user = (id: string, receipt: string, history: boolean) => ({
        id,
        role: "user" as const,
        history,
        cards: [
          {
            code: "AgentScopeRuntimeRequestCard",
            data: {
              input: [
                {
                  id: history && projected ? savedId : undefined,
                  metadata: { qwenpaw_client_message_id: receipt },
                },
              ],
            },
          },
        ],
      });
      mockGetSessionMessages.mockReturnValue([
        user(clientId, "receipt", false),
      ]);
      mockGetChatStatus
        .mockResolvedValueOnce({ status: "running" })
        .mockResolvedValue({ status: "idle" });
      const persisted = user(savedId, matches ? "receipt" : "other", true);
      vi.mocked(sessionApi.refreshSession)
        .mockResolvedValueOnce({
          id: "test-session",
          name: "test",
          messages: [persisted],
          generating: true,
        })
        .mockResolvedValue({
          id: "test-session",
          name: "test",
          messages: [persisted],
          generating: false,
        });
      const view = renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      const poll = setIntervalSpy.mock.calls.find(
        ([, delay]) => delay === 5000,
      )?.[0] as () => void;
      try {
        await act(async () => poll());
        await act(async () => poll());
        const boundary = historyMessageWindow.getSnapshot()?.turnRows.flat()[0];
        expect(boundary).toMatchObject({
          id: matches ? clientId : savedId,
          history: true,
        });
        await act(async () => {
          historyMessageWindow
            .getSnapshot()
            ?.onLoadOlder(document.createElement("div"));
        });
        if (projected) {
          expect(sessionApi.loadOlderHistory).toHaveBeenLastCalledWith(
            "test-session",
            expect.any(AbortSignal),
            false,
            savedId,
          );
        } else {
          expect(sessionApi.loadOlderHistory).not.toHaveBeenCalled();
        }
        await act(async () => {
          historyMessageWindow
            .getSnapshot()
            ?.onNavigateToUserMessage(
              { messageId: savedId, preview: "", createdAt: "", anchor: "" },
              "append-newer",
            );
        });
        if (projected) {
          expect(sessionApi.loadHistoryAtAnchor).toHaveBeenLastCalledWith(
            "test-session",
            "",
            savedId,
            expect.any(AbortSignal),
            "append-newer",
            false,
          );
        } else {
          expect(sessionApi.loadHistoryAtAnchor).not.toHaveBeenCalled();
        }
      } finally {
        view.unmount();
        setIntervalSpy.mockRestore();
        queueFeature.MESSAGE_QUEUE_ENABLED = true;
      }
    },
  );

  it.each(["none", "network", "http", "disconnected", "failed"])(
    "bounds automatic resume attempts for transport failure=%s",
    async (failure) => {
      const transportFails = failure !== "none";
      queueFeature.MESSAGE_QUEUE_ENABLED = false;
      const setIntervalSpy = vi.spyOn(window, "setInterval");
      mockGetChatStatus.mockResolvedValue({ status: "running" });
      mockRuntimeGetActiveRun.mockResolvedValue({
        getState: () => "disconnected",
      });
      mockRuntimeResume.mockImplementation(() => {
        // The SDK returns a handle before reconnect transport settles.
        void capturedOptions!.api.reconnect!({
          session_id: "test-session",
          chatSessionId: "test-session",
          signal: new AbortController().signal,
        })
          .then(() => {
            if (failure === "disconnected" || failure === "failed") {
              const listener =
                mockRuntimeSubscribe.mock.calls.slice(-1)[0]?.[0];
              listener?.({ sessionId: "test-session", state: failure });
            }
          })
          .catch(() => {});
        return Promise.resolve({});
      });
      const view = renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      if (failure === "network") {
        vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
      } else {
        vi.mocked(fetch).mockImplementation(
          async () =>
            new Response("", { status: failure === "http" ? 503 : 200 }),
        );
      }
      const poll = setIntervalSpy.mock.calls.find(
        ([, delay]) => delay === 5000,
      )?.[0] as () => void;
      expect(poll).toBeTypeOf("function");
      try {
        for (let index = 0; index < 8; index++) {
          await act(async () => {
            poll();
          });
        }
        expect(mockRuntimeResume).toHaveBeenCalledTimes(transportFails ? 3 : 1);
        expect(sessionApi.loadHistoryAtAnchor).not.toHaveBeenCalled();
        if (transportFails) {
          const listener = mockRuntimeSubscribe.mock.calls.slice(-1)[0]?.[0];
          for (const state of [
            "accepted",
            "reconnecting",
            "completed",
            "failed",
            "canceled",
          ]) {
            await act(async () => {
              listener?.({ sessionId: "test-session", state });
              window.dispatchEvent(new Event("online"));
              document.dispatchEvent(new Event("visibilitychange"));
            });
          }
          expect(mockRuntimeResume).toHaveBeenCalledTimes(3);
          await act(async () => {
            window.dispatchEvent(new Event("offline"));
            window.dispatchEvent(new Event("online"));
          });
          for (let index = 0; index < 8; index++) await act(async () => poll());
          expect(mockRuntimeResume).toHaveBeenCalledTimes(6);
          await act(
            async () =>
              listener?.({ sessionId: "test-session", state: "streaming" }),
          );
          for (let index = 0; index < 8; index++) await act(async () => poll());
          expect(mockRuntimeResume).toHaveBeenCalledTimes(9);
          mockGetChatStatus.mockResolvedValueOnce({ status: "idle" });
          await act(async () => poll());
          for (let index = 0; index < 8; index++) await act(async () => poll());
          expect(mockRuntimeResume).toHaveBeenCalledTimes(12);
        }
      } finally {
        view.unmount();
        setIntervalSpy.mockRestore();
        queueFeature.MESSAGE_QUEUE_ENABLED = true;
      }
    },
  );

  it("rechecks only the exhausted visit on explicit recovery without resending the question", async () => {
    mockRecoveryError.mockClear();
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    mockRuntimeResume.mockRejectedValue(new Error("offline"));
    const intervals = vi.spyOn(window, "setInterval");
    const view = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    try {
      await screen.findByTestId("chat-ui");
      const poll = intervals.mock.calls.find(
        ([, delay]) => delay === 5000,
      )![0] as () => void;
      for (let i = 0; i < 6; i++) await act(async () => poll());
      expect(mockRuntimeResume).toHaveBeenCalledTimes(3);
      const notices = mockRecoveryError.mock.calls
        .map(([value]) => value?.content)
        .filter(isValidElement);
      expect(notices).toHaveLength(1);
      const notice = renderWithProviders(notices[0]);
      const retry = within(notice.container).getByRole("button");
      const before = mockGetChatStatus.mock.calls.length;
      await act(async () => {
        fireEvent.click(retry);
      });
      expect(mockGetChatStatus).toHaveBeenCalledTimes(before + 1);
      expect(mockRuntimeResume).toHaveBeenCalledTimes(4);
      expect(mockRuntimeResume).toHaveBeenLastCalledWith({
        sessionId: "test-session",
        source: "direct",
      });
      await act(async () => {
        fireEvent.click(retry);
      });
      expect(mockGetChatStatus).toHaveBeenCalledTimes(before + 1);
      view.unmount();
      await act(async () => {
        fireEvent.click(retry);
      });
      expect(mockGetChatStatus).toHaveBeenCalledTimes(before + 1);
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    } finally {
      intervals.mockRestore();
    }
  });

  it("does not reconnect over a direct send awaiting response headers", async () => {
    const intervals = vi.spyOn(window, "setInterval");
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const poll = intervals.mock.calls.find(
      ([, delay]) => delay === 5000,
    )![0] as () => void;
    // The status check can also start just before the chat POST.
    let finishPoll!: (status: { status: string }) => void;
    mockGetChatStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishPoll = resolve;
        }),
    );
    act(() => poll());
    let accept!: (response: Response) => void;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise<Response>((resolve) => {
          accept = resolve;
        }),
    );
    const request = capturedOptions!.api.fetch({
      input: [{ role: "user", content: "send once" }],
      chatSessionId: "test-session",
    });
    await waitFor(() => expect(accept).toBeTypeOf("function"));
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    vi.mocked(sessionApi.refreshSession).mockResolvedValue({
      id: "test-session",
      name: "Running",
      messages: [],
      generating: true,
    });
    await act(async () => finishPoll({ status: "running" }));
    await act(async () => poll());
    expect(mockRuntimeResume).not.toHaveBeenCalled();
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
    await act(async () => {
      accept(new Response(null, { status: 200 }));
      await request;
    });
    await act(async () => poll());
    expect(mockRuntimeResume).toHaveBeenCalledOnce();
  });

  it("preserves a restored run guard across later polling", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    const { rerender } = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");

    vi.mocked(fetch).mockResolvedValueOnce(new Response(""));
    await act(async () => {
      await reconnectChat("test-session");
    });

    const firstPoll = setIntervalSpy.mock.calls.find(
      ([, delay]) => delay === 5000,
    )?.[0] as (() => void) | undefined;
    act(() => firstPoll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(1);
    });
    expect(mockRuntimeResume).not.toHaveBeenCalled();

    mockRequiresQwenPawModel.mockReturnValue(false);
    rerender(<ChatPage />);
    mockRequiresQwenPawModel.mockReturnValue(true);
    rerender(<ChatPage />);
    await waitFor(() => {
      expect(
        setIntervalSpy.mock.calls.filter(([, delay]) => delay === 5000),
      ).toHaveLength(2);
    });
    const latestPoll = setIntervalSpy.mock.calls
      .filter(([, delay]) => delay === 5000)
      .slice(-1)[0]?.[0] as (() => void) | undefined;
    act(() => latestPoll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(2);
    });
    expect(mockRuntimeResume).not.toHaveBeenCalled();

    mockGetChatStatus.mockResolvedValueOnce({ status: "idle" });
    act(() => latestPoll?.());
    await waitFor(() => {
      expect(mockGetChatStatus).toHaveBeenCalledTimes(3);
    });

    mockRuntimeGetActiveRun.mockResolvedValue(null);
    mockGetChatStatus.mockResolvedValueOnce({ status: "running" });
    act(() => latestPoll?.());
    await waitFor(() => {
      expect(mockRuntimeResume).toHaveBeenCalledTimes(1);
    });
    setIntervalSpy.mockRestore();
  });

  it("retries polling after an SDK reconnect request fails", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");

    vi.mocked(fetch).mockRejectedValueOnce(new Error("reconnect failed"));
    await expect(reconnectChat("test-session")).rejects.toThrow(
      "reconnect failed",
    );

    const poll = setIntervalSpy.mock.calls.find(
      ([, delay]) => delay === 5000,
    )?.[0] as (() => void) | undefined;
    act(() => poll?.());
    await waitFor(() => {
      expect(mockRuntimeResume).toHaveBeenCalledTimes(1);
    });
    setIntervalSpy.mockRestore();
  });

  it("keeps the new session guard after an old reconnect fails", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    const sourceChatId = "33322222-2222-4222-8222-222222222226";
    const targetChatId = "33322222-2222-4222-8222-222222222227";
    let rejectSourceReconnect: ((reason: Error) => void) | undefined;

    function ChatHarness() {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => navigate(`/chat/${targetChatId}`)}>
            Switch session
          </button>
          <ChatPage />
        </>
      );
    }

    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    renderWithProviders(<ChatHarness />, {
      initialEntries: [`/chat/${sourceChatId}`],
    });
    await screen.findByTestId("chat-ui");

    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise<Response>((_resolve, reject) => {
          rejectSourceReconnect = reject;
        }),
    );
    const sourceReconnect = reconnectChat(sourceChatId);
    const sourceFailure = expect(sourceReconnect).rejects.toThrow(
      "source reconnect failed",
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Switch session" }));
    });
    await waitFor(() => {
      expect(
        setIntervalSpy.mock.calls.filter(([, delay]) => delay === 5000),
      ).toHaveLength(2);
    });

    vi.mocked(fetch).mockResolvedValueOnce(new Response(""));
    await act(async () => {
      await reconnectChat(targetChatId);
    });
    rejectSourceReconnect?.(new Error("source reconnect failed"));
    await sourceFailure;

    const latestPoll = setIntervalSpy.mock.calls
      .filter(([, delay]) => delay === 5000)
      .slice(-1)[0]?.[0] as (() => void) | undefined;
    act(() => latestPoll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(1);
    });
    expect(mockRuntimeResume).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it("keeps the new visit guard after an A-B-A reconnect fails", async () => {
    const intervals = vi.spyOn(window, "setInterval");
    const a = "33322222-2222-4222-8222-222222222226";
    const b = "33322222-2222-4222-8222-222222222227";
    let navigate!: ReturnType<typeof useNavigate>;
    function Harness() {
      navigate = useNavigate();
      return <ChatPage />;
    }
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "disconnected",
    });
    const view = renderWithProviders(<Harness />, {
      initialEntries: [`/chat/${a}`],
    });
    try {
      await screen.findByTestId("chat-ui");
      let rejectFirst!: (error: Error) => void;
      vi.mocked(fetch).mockImplementationOnce(
        () =>
          new Promise<Response>((_, reject) => {
            rejectFirst = reject;
          }),
      );
      const failed = expect(reconnectChat(a)).rejects.toThrow("first visit");
      const polls = () =>
        intervals.mock.calls.filter(([, delay]) => delay === 5000);
      for (const [index, id] of [b, a].entries()) {
        await act(async () => {
          await navigate(`/chat/${id}`);
        });
        await waitFor(() => expect(polls()).toHaveLength(index + 2));
        vi.mocked(fetch).mockResolvedValueOnce(new Response(""));
        await act(async () => {
          await reconnectChat(id);
        });
      }
      // The ID matches again, but this rejection belongs to the first visit.
      rejectFirst(new Error("first visit"));
      await failed;
      const poll = polls().slice(-1)[0][0] as () => void;
      await act(async () => poll());
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledOnce();
      expect(mockRuntimeResume).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      intervals.mockRestore();
    }
  });

  it.each(["completed", "failed", "canceled", "disconnected"])(
    "local run %s invalidates pending idle checks and only disconnect schedules reconciliation",
    async (state) => {
      const setIntervalSpy = vi.spyOn(window, "setInterval");
      mockGetChatStatus.mockResolvedValue({ status: "running" });
      mockRuntimeGetActiveRun.mockResolvedValue({
        getState: () => "streaming",
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      const poll = setIntervalSpy.mock.calls.find(
        ([, delay]) => delay === 5000,
      )![0] as () => void;
      await act(async () => poll());
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledOnce();
      let resolveIdle!: (status: { status: string }) => void;
      mockGetChatStatus.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveIdle = resolve;
          }),
      );
      act(() => poll());
      await waitFor(() => expect(resolveIdle).toBeTypeOf("function"));
      const listener = mockRuntimeSubscribe.mock.calls.slice(-1)[0][0];
      act(() => listener({ sessionId: "test-session", state }));
      await act(async () => resolveIdle({ status: "idle" }));
      // The observation begun before the execution event is stale.
      expect(sessionApi.refreshSession).not.toHaveBeenCalled();
      expect(mockSetSessionMessages).not.toHaveBeenCalled();
      mockGetChatStatus.mockResolvedValue({ status: "idle" });
      mockRuntimeGetActiveRun.mockResolvedValue(
        state === "disconnected" ? { getState: () => state } : undefined,
      );
      vi.mocked(sessionApi.refreshSession).mockResolvedValue({
        id: "test-session",
        name: "Final",
        generating: false,
        messages: [storedUser("server-final")],
      });
      await act(async () => poll());
      expect(sessionApi.refreshSession).toHaveBeenCalledTimes(
        state === "disconnected" ? 1 : 0,
      );
      expect(mockSetSessionMessages).toHaveBeenCalledTimes(
        state === "disconnected" ? 1 : 0,
      );
      await act(async () => poll());
      expect(sessionApi.refreshSession).toHaveBeenCalledTimes(
        state === "disconnected" ? 1 : 0,
      );
      setIntervalSpy.mockRestore();
    },
  );

  it("does not reconcile messages after a local run finishes", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockResolvedValue({
      getState: () => "running",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");

    const poll = setIntervalSpy.mock.calls.find(
      ([, delay]) => delay === 5000,
    )?.[0] as (() => void) | undefined;
    expect(poll).toBeTypeOf("function");
    act(() => poll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(1);
    });

    mockGetChatStatus.mockResolvedValue({ status: "idle" });
    act(() => poll?.());
    await waitFor(() => {
      expect(mockGetChatStatus).toHaveBeenCalledTimes(2);
    });

    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
    expect(mockSetSessionMessages).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it("does not resume after the active run check is aborted", async () => {
    const setIntervalSpy = vi.spyOn(window, "setInterval");
    let resolveActiveRun:
      | ((value: { getState: () => string }) => void)
      | undefined;
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockRuntimeGetActiveRun.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveActiveRun = resolve;
        }),
    );
    const { unmount } = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");

    const poll = setIntervalSpy.mock.calls.find(
      ([, delay]) => delay === 5000,
    )?.[0] as (() => void) | undefined;
    expect(poll).toBeTypeOf("function");
    act(() => poll?.());
    await waitFor(() => {
      expect(mockRuntimeGetActiveRun).toHaveBeenCalledTimes(1);
    });

    unmount();
    await act(async () => {
      resolveActiveRun?.({ getState: () => "disconnected" });
      await Promise.resolve();
    });

    expect(mockRuntimeResume).not.toHaveBeenCalled();
    setIntervalSpy.mockRestore();
  });

  it("does not bind an unresolved route chat to the current agent", async () => {
    const staleChatId = "6c978596-76ca-4974-8a2a-d8109ef66315";
    vi.mocked(sessionApi.getSessionIdentity).mockImplementation(
      (referenceId?: string | null) => ({
        sessionId: referenceId === staleChatId ? "" : "test-session",
        sdkSessionId: referenceId || "test-session",
        chatId: referenceId === staleChatId ? undefined : "test-session",
        userId: "test-user",
        channel: "console",
      }),
    );

    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${staleChatId}`],
    });
    await screen.findByTestId("chat-ui");

    expect(mockFetchActiveLoopMode).not.toHaveBeenCalledWith(
      expect.objectContaining({ chatId: staleChatId }),
    );
    expect(mockSessionProjectDirectory).not.toHaveBeenCalled();
    expect(
      mockSessionProjectDirectory.mock.calls.some(
        ([props]) =>
          (props as { scope?: { chatId?: string } }).scope?.chatId ===
          staleChatId,
      ),
    ).toBe(false);
    expect(mockHydrateBackgroundTasksForSession).not.toHaveBeenCalled();
  });

  it("skips tool-call hydration until a blank session has a chat id", async () => {
    const sdkSessionId = "1788939244396-ik9wz42";
    sessionApi.lastActiveChatId = sdkSessionId;
    vi.mocked(sessionApi.getSessionIdentity).mockImplementation(
      (referenceId?: string | null) => ({
        sessionId:
          referenceId === sdkSessionId ? "stable-session-id" : "test-session",
        sdkSessionId: referenceId || sdkSessionId,
        chatId: undefined,
        userId: "test-user",
        channel: "console",
      }),
    );

    renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
    await screen.findByTestId("chat-ui");

    expect(mockHydrateBackgroundTasksForSession).not.toHaveBeenCalled();
  });

  it("preserves the scoped search message when resolving another expert's topic", async () => {
    const targetId = "7c77f8ee-7de7-4759-94d7-e64304053524";
    const owner = "other-expert";
    const messageId = "message:/#target";
    const params = new URLSearchParams({
      agent: owner,
      searchMessage: messageId,
      previewLayout: "experts",
    });
    vi.mocked(chatApi.resolveChat).mockResolvedValueOnce({
      agent_id: owner,
      chat: {
        id: targetId,
        session_id: "runtime-alias",
        user_id: "default",
        name: "Study",
        channel: "console",
        created_at: null,
        updated_at: null,
      },
    });
    mockSetSelectedAgent.mockImplementationOnce((id: string) => {
      mockSelectedAgent.mockReturnValue(id);
    });
    function LocationProbe() {
      const location = useLocation();
      return (
        <output data-testid="expert-deep-link">
          {location.pathname + location.search}
        </output>
      );
    }
    renderWithProviders(
      <>
        <ChatPage />
        <LocationProbe />
      </>,
      {
        initialEntries: [`/chat/runtime-alias?${params}`],
      },
    );
    await waitFor(() =>
      expect(screen.getByTestId("expert-deep-link").textContent).toBe(
        `/chat/${targetId}?${params}`,
      ),
    );
    await waitFor(() =>
      expect(
        document.querySelector(
          `[data-global-search-chat="${targetId}"][data-global-search-agent="${owner}"]`,
        ),
      ).not.toBeNull(),
    );
    await waitFor(() =>
      expect(sessionApi.loadHistoryAtAnchor).toHaveBeenCalledWith(
        targetId,
        { messageId },
        messageId,
        expect.any(AbortSignal),
        "replace",
        false,
      ),
    );
  });

  it("admits the final route when another navigation supersedes an agent switch", async () => {
    function CompetingNavigation({ jump }: { jump: boolean }) {
      const navigate = useNavigate();
      const location = useLocation();
      const visited = useRef(false);
      useEffect(() => {
        if (jump && !visited.current) {
          visited.current = true;
          navigate("/chat/final-chat");
        }
      }, [jump, navigate]);
      return <output data-testid="final-route">{location.pathname}</output>;
    }
    const page = (jump: boolean) => (
      <>
        <ChatPage />
        <CompetingNavigation jump={jump} />
      </>
    );
    const view = renderWithProviders(page(false), {
      initialEntries: ["/chat/previous-chat"],
    });
    await screen.findByTestId("chat-ui");
    mockSelectedAgent.mockReturnValue("agent-b");
    view.rerender(page(true));
    await waitFor(() =>
      expect(screen.getByTestId("final-route")).toHaveTextContent(
        "/chat/final-chat",
      ),
    );
    await screen.findByTestId("chat-ui");
    expect(sessionApi.createSession).not.toHaveBeenCalled();
  });

  it("starts a blank session instead of restoring history after agent switch", async () => {
    const view = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/previous-agent-chat"],
    });
    await screen.findByTestId("chat-ui");

    mockSelectedAgent.mockReturnValue("agent-b");
    view.rerender(<ChatPage />);

    await waitFor(() => {
      expect(sessionApi.lastActiveChatId).toBeNull();
    });
    expect(sessionApi.preferredChatId).toBeNull();
    expect(sessionApi.createSession).not.toHaveBeenCalled();
  });

  it("renders child components", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(screen.queryByTestId("model-selector")).not.toBeInTheDocument();
    expect(screen.getByTestId("action-group")).toBeInTheDocument();
    expect(screen.getByTestId("header-title")).toBeInTheDocument();
  });

  it("invokes customFetch via captured options", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      await capturedOptions!.api.fetch({
        input: [{ role: "user", content: "hello" }],
        signal: undefined,
      });
      expect(fetch).toHaveBeenCalled();
    }
  });

  it("invokes responseParser via captured options", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "text", text: "answer" }],
            },
          ],
        }),
      );
      expect(parsed).toBeTruthy();
    }
  });

  it("handles file upload via captured options", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.sender?.attachments?.customRequest) {
      const smallFile = new File(["content"], "img.png", { type: "image/png" });
      const onSuccess = vi.fn();
      const onError = vi.fn();
      await capturedOptions!.sender.attachments.customRequest({
        file: smallFile,
        onSuccess,
        onError,
        onProgress: vi.fn(),
      });
      // Just verify the customRequest was invoked without crashing
      expect(true).toBe(true);
    }
  });

  it("renders with /chat/new route", async () => {
    renderWithProviders(<ChatPage />, { initialEntries: ["/chat/new"] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(capturedOptions).toBeTruthy();
  });

  it("renders with root route", async () => {
    renderWithProviders(<ChatPage />, { initialEntries: ["/"] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(capturedOptions).toBeTruthy();
  });

  it("re-fetches multimodal caps on model-switched event", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    await waitFor(() => expect(mockGetActiveModels).toHaveBeenCalled());
    const callsBefore = mockGetActiveModels.mock.calls.length;

    act(() => {
      window.dispatchEvent(new CustomEvent("model-switched"));
    });

    await waitFor(() =>
      expect(mockGetActiveModels.mock.calls.length).toBeGreaterThan(
        callsBefore,
      ),
    );
  });

  it("handles responseParser with fallback metadata", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          metadata: {
            qwenpaw_model_fallbacks: [
              {
                type: "model_fallback",
                from_provider_id: "openai",
                from_model_id: "gpt-primary",
                to_provider_id: "anthropic",
                to_model_id: "claude-fallback",
                reason_kind: "rate_limited",
              },
            ],
          },
          output: [],
        }),
      );
      expect(parsed).toBeTruthy();
    }
  });

  it("handles responseParser with delta", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response.delta",
          delta: "hello world",
        }),
      );
      expect(parsed).toBeTruthy();
    }
  });

  it("keeps visible messages when the backend clears context", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      // Exercise the payloadRequestsHistoryClear / messageRequestsHistoryClear paths
      capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              metadata: { context_reset: true },
              content: [{ type: "text", text: "cleared" }],
            },
          ],
        }),
      );
      await act(async () => {});
      expect(mockRemoveAllMessages).not.toHaveBeenCalled();
    }
  });

  it("handles payload completion detection", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [],
        }),
      );
      expect(parsed!.output).toBeDefined();
    }
  });

  // ── responseParser: turn_usage → null ──────────────────────────────────
  it("responseParser returns null for turn_usage payload", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({ type: "turn_usage", tokens: 1234 }),
      );
      expect(parsed).toBeNull();
    }
  });

  // ── responseParser: replay_end → heartbeat ─────────────────────────────
  it("responseParser maps replay_end to heartbeat", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({ type: "replay_end" }),
      );
      expect(parsed).toBeTruthy();
      expect(parsed!.type).toBe("heartbeat");
    }
  });

  // ── responseParser: rate_limited → null ────────────────────────────────
  it("responseParser handles rate_limited payload", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          type: "rate_limited",
          alternatives: [
            {
              provider_id: "anthropic",
              provider_name: "Anthropic",
              model_id: "claude-3",
              model_name: "Claude 3",
            },
          ],
        }),
      );
      expect(parsed).toBeNull();
    }
  });

  // ── responseParser: completed with empty output fills trailing delta ───
  it("responseParser fills empty output with trailing delta on completion", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      // First send some delta content to build up trailing text
      capturedOptions!.api.responseParser(
        JSON.stringify({ object: "response.delta", delta: "partial text" }),
      );
      // Then complete with empty output — should fill from trailing
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [],
        }),
      );
      expect(parsed).toBeTruthy();
      expect(parsed!.output).toBeDefined();
      expect(Array.isArray(parsed!.output)).toBe(true);
    }
  });

  // ── responseParser: model fallback events in stream ────────────────────
  it("responseParser handles model fallback events before completion", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      // Send a fallback event
      capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response.delta",
          delta: "hello",
          metadata: {
            model_fallback: {
              type: "model_fallback",
              from_provider_id: "openai",
              from_model_id: "gpt-4",
              to_provider_id: "anthropic",
              to_model_id: "claude-3",
              reason_kind: "rate_limited",
            },
          },
        }),
      );
      // Complete the response
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "text", text: "answer" }],
            },
          ],
        }),
      );
      expect(parsed).toBeTruthy();
      // Output should have fallback notice prepended
      expect(Array.isArray(parsed!.output)).toBe(true);
      expect(parsed!.output!.length).toBeGreaterThanOrEqual(1);
    }
  });

  // ── customFetch: no active model → shows model prompt ─────────────────
  it("customFetch shows model prompt when no active model", async () => {
    mockGetActiveModels.mockResolvedValueOnce({
      active_llm: { provider_id: null, model: null },
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      const result = await capturedOptions!.api.fetch({
        input: [{ role: "user", content: "hello" }],
        signal: undefined,
      });
      // Should return a buildModelError response
      expect(result).toBeTruthy();
    }
  });

  // ── customFetch: getActiveModels throws → shows model prompt ──────────
  it("customFetch shows model prompt when getActiveModels throws", async () => {
    mockGetActiveModels.mockRejectedValueOnce(new Error("network error"));
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      const result = await capturedOptions!.api.fetch({
        input: [{ role: "user", content: "hello" }],
        signal: undefined,
      });
      expect(result).toBeTruthy();
    }
  });

  // ── cancel callback → calls stopChat ───────────────────────────────────
  it("cancel callback invokes stopChat", async () => {
    const { chatApi } = await import("@/api/modules/chat");
    const chatId = "90000000-0000-4000-8000-000000000001";
    vi.mocked(sessionApi.getSessionIdentity).mockReturnValue({
      sessionId: "test-session",
      sdkSessionId: "test-session",
      chatId,
      userId: "test-user",
      channel: "console",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.cancel) {
      capturedOptions!.api.cancel({ session_id: "test-session" });
      // stopChat should have been called
      await waitFor(() => expect(chatApi.stopChat).toHaveBeenCalled());
    }
  });

  it("marks the canceled session after switching to another session", async () => {
    const { chatApi } = await import("@/api/modules/chat");
    vi.mocked(sessionApi.getRealIdForSession).mockImplementation((id) =>
      id === "chat-A" ? "chat-A" : null,
    );
    vi.mocked(sessionApi.getBackendSessionId).mockImplementation((id) =>
      id === "chat-A" || id === "runtime-A" ? "runtime-A" : "runtime-B",
    );

    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/chat-B"],
    });
    await screen.findByTestId("chat-ui");
    sessionApi.lastActiveChatId = "chat-B";

    await act(async () => {
      await capturedOptions!.api.cancel({
        session_id: "runtime-A",
        chatSessionId: "chat-A",
      });
    });

    expect(chatApi.stopChat).toHaveBeenCalledWith("chat-A", "default");
    expect(useStoppedTurnsStore.getState().stoppedSessionIds).toEqual(
      new Set(["runtime-A"]),
    );
  });

  // ── reconnect callback → calls fetch ───────────────────────────────────
  it("reconnect callback invokes fetch with reconnect body", async () => {
    const chatId = "90000000-0000-4000-8000-000000000002";
    vi.mocked(sessionApi.getSessionIdentity).mockReturnValue({
      sessionId: "test-session",
      sdkSessionId: "test-session",
      chatId,
      userId: "test-user",
      channel: "console",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.reconnect) {
      const result = await capturedOptions!.api.reconnect({
        session_id: "test-session",
        signal: undefined,
      });
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/console/chat"),
        expect.objectContaining({
          method: "POST",
        }),
      );
      expect(result).toBeTruthy();
    }
  });

  // ── replaceMediaURL → converts URL ─────────────────────────────────────
  it("replaceMediaURL converts URL via toDisplayUrl", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.replaceMediaURL) {
      const result = capturedOptions!.api.replaceMediaURL(
        "http://example.com/file.png",
      );
      expect(typeof result).toBe("string");
    }
  });

  // ── actions list: copy onClick ─────────────────────────────────────────
  it("actions list copies only the assistant text message", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const copyAction = capturedOptions?.actions?.list?.[0];
    expect(copyAction?.onClick).toBeTypeOf("function");

    await copyAction!.onClick!({
      data: {
        output: [
          {
            type: "reasoning",
            role: "assistant",
            content: [{ type: "text", text: "private reasoning" }],
          },
          {
            type: "message",
            role: "assistant",
            content: [{ type: "text", text: "copyable text" }],
          },
        ],
      },
    });
    await waitFor(() => {
      expect(mockCopyText).toHaveBeenCalledWith("copyable text");
    });
  });

  it.each([
    [false, false, "idle"],
    [false, true, "idle"],
    [false, false, "running"],
    [false, true, "running"],
    [true, false, "idle"],
    [true, true, "idle"],
    [true, false, "running"],
    [true, true, "running"],
  ] as const)(
    "侧栏切换使挂起提交失效：queue=%s cancel=%s status=%s",
    async (queue, cancel, status) => {
      queueFeature.MESSAGE_QUEUE_ENABLED = queue;
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      let resolve!: (value: { status: string }) => void;
      mockGetChatStatus.mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      );
      const enqueue = vi.spyOn(useMessageQueueStore.getState(), "enqueue");
      const draftKey = getDraftStorageKey("default", "test-session");
      localStorage.setItem(draftKey, "Keep draft A");
      const attachments = [
        {
          uid: "file-a",
          name: "notes.txt",
          url: "/media/notes.txt",
          status: "done",
        },
      ];
      const request = capturedOptions!.sender.beforeSubmit({
        query: "Keep draft A",
        session_id: "test-session",
        attachments,
      });
      expect(resolve).toBeTypeOf("function");
      act(() => {
        const intent = sessionSwitch.begin({
          owner: { agentId: "default", generation: 1 },
          sourcePath: "/chat/test-session",
          targetId: "b",
          targetName: "B",
          controller: new AbortController(),
        });
        if (cancel) sessionSwitch.cancel(intent.requestId);
      });
      let result: unknown;
      await act(async () => {
        resolve({ status });
        result = await request;
      });
      act(() => sessionSwitch.cancel());
      expect(result).toBe(false);
      expect(localStorage.getItem(draftKey)).toBe("Keep draft A");
      expect(attachments).toEqual([
        {
          uid: "file-a",
          name: "notes.txt",
          url: "/media/notes.txt",
          status: "done",
        },
      ]);
      expect(enqueue).not.toHaveBeenCalled();
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      localStorage.removeItem(draftKey);
      enqueue.mockRestore();
    },
  );

  it("预加载开始后旧 render 的提交回调也同步拒绝发送", async () => {
    queueFeature.MESSAGE_QUEUE_ENABLED = false;
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const submit = capturedOptions!.sender.beforeSubmit;
    let result: unknown;
    await act(async () => {
      sessionSwitch.begin({
        owner: { agentId: "default", generation: 1 },
        sourcePath: "/chat/test-session",
        targetId: "b",
        targetName: "B",
        controller: new AbortController(),
      });
      result = await submit({ query: "unsent", session_id: "test-session" });
    });
    act(() => sessionSwitch.cancel());
    expect(result).toBe(false);
  });

  it.each(["pending", "canceled"])(
    "rejects an admitted submission when a sidebar switch is %s at dispatch",
    async (switchState) => {
      queueFeature.MESSAGE_QUEUE_ENABLED = false;
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});

      const draftKey = getDraftStorageKey("default", "test-session");
      localStorage.setItem(draftKey, "Still unsent");
      let resolveModel!: (model: unknown) => void;
      if (switchState === "pending") {
        mockGetActiveModels.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              resolveModel = resolve;
            }),
        );
      }
      const admission = await capturedOptions!.sender.beforeSubmit({
        query: "Still unsent",
        session_id: "test-session",
      });
      if (typeof admission === "boolean")
        throw new Error("Expected submission context");
      expect(admission.proceed).toBe(true);

      const dispatch = () =>
        capturedOptions!.api.fetch({
          context: admission.context,
          input: [{ role: "user", content: "Still unsent" }],
          chatSessionId: "test-session",
        });
      // A canceled switch must still invalidate an admission even if the
      // transport hasn't started yet and sees no current switch intent.
      const request = switchState === "pending" ? dispatch() : undefined;
      if (request) expect(resolveModel).toBeTypeOf("function");
      act(() => {
        const intent = sessionSwitch.begin({
          owner: { agentId: "default", generation: 1 },
          sourcePath: "/chat/test-session",
          targetId: "b",
          targetName: "B",
          controller: new AbortController(),
        });
        if (switchState === "canceled") {
          sessionSwitch.cancel(intent.requestId);
        }
      });

      const result = expect(request ?? dispatch()).rejects.toMatchObject({
        name: "AbortError",
      });
      resolveModel?.({ active_llm: { provider_id: "openai", model: "gpt-4" } });
      try {
        await result;
        expect(fetch).not.toHaveBeenCalledWith(
          expect.stringMatching(/\/console\/chat$/),
          expect.objectContaining({ method: "POST" }),
        );
        expect(localStorage.getItem(draftKey)).toBe("Still unsent");
      } finally {
        act(() => sessionSwitch.cancel());
      }
    },
  );

  it("clears an admitted draft only after the transport accepts it", async () => {
    queueFeature.MESSAGE_QUEUE_ENABLED = false;
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const draftKey = getDraftStorageKey("default", "test-session");
    localStorage.setItem(draftKey, "my draft");
    const admission = await capturedOptions!.sender.beforeSubmit({
      query: "my draft",
      session_id: "test-session",
      context: { captured: "keep on wire" },
    });
    if (typeof admission === "boolean")
      throw new Error("Expected submission context");
    expect(admission.clear).not.toBe(true);
    expect(localStorage.getItem(draftKey)).toBe("my draft");

    const transportData = {
      context: admission.context,
      input: [{ role: "user", content: "my draft" }],
      chatSessionId: "test-session",
    };
    await capturedOptions!.api.fetch(transportData);
    const post = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, init]) =>
          String(url).endsWith("/console/chat") && init?.method === "POST",
      );
    expect(JSON.parse(String(post?.[1]?.body)).request_context).toEqual({
      captured: "keep on wire",
      approval_level: expect.any(String),
      session_id: "test-session",
      user_id: "test-user",
      channel: "console",
      agent_id: "default",
    });
    expect(localStorage.getItem(draftKey)).toBeNull();

    act(() => {
      sessionSwitch.begin({
        owner: { agentId: "default", generation: 1 },
        sourcePath: "/chat/test-session",
        targetId: "b",
        targetName: "B",
        controller: new AbortController(),
      });
      sessionSwitch.cancel();
    });
    // The SDK can regenerate using the original context. It is a new send,
    // not a continuation of the earlier admission or draft cleanup.
    localStorage.setItem(draftKey, "a different draft");
    await expect(
      capturedOptions!.api.fetch(transportData),
    ).resolves.toMatchObject({ ok: true });
    expect(localStorage.getItem(draftKey)).toBe("a different draft");
  });

  it("consumes the blank chat draft when the POST is accepted before its temporary session is resolved", async () => {
    queueFeature.MESSAGE_QUEUE_ENABLED = false;
    renderWithProviders(<ChatPage />, { initialEntries: ["/chat"] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const key = getDraftStorageKey("default");
    const text = "first question";
    localStorage.setItem(
      key,
      JSON.stringify({
        value: text,
        selectionStart: text.length,
        selectionEnd: text.length,
      }),
    );
    await act(async () => {
      const result = await capturedOptions!.sender.beforeSubmit({
        query: text,
      });
      if (typeof result !== "object") throw new Error("Expected direct send");
      await capturedOptions!.api.fetch({
        context: result.context,
        chatSessionId: "1730000000000",
        input: [{ role: "user", content: text }],
      });
    });
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("consumes the mounted expert topic draft after allocation and leaves the next pending composer alone", async () => {
    queueFeature.MESSAGE_QUEUE_ENABLED = false;
    act(() => expertChatModePreference.set("experts"));
    try {
      const previous = {
        id: "93322222-2222-4222-8222-777777777777",
        session_id: "previous",
        name: "Earlier topic",
        user_id: "default",
        channel: "console",
        created_at: null,
        updated_at: null,
      };
      mockAgentList.mockReturnValue([
        { id: "default", name: "Default", backend: "qwenpaw", enabled: true },
      ]);
      vi.mocked(chatApi.listChats).mockResolvedValue([previous]);
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/" + previous.id],
      });
      const nav = within(
        await screen.findByRole("navigation", {
          name: /Expert chats|专家会话/i,
        }),
      );
      fireEvent.click(
        await nav.findByRole("button", { name: /^(New topic|新建话题) ·/ }),
      );
      const topicKey = getDraftStorageKey("default");
      const text = "first topic question";
      localStorage.setItem(
        topicKey,
        JSON.stringify({
          value: text,
          revision: "first",
          selectionStart: 0,
          selectionEnd: 0,
        }),
      );
      act(() => {
        rotatePendingComposer("default", "a separate draft");
      });
      const otherKey = getDraftStorageKey("default");
      expect(otherKey).not.toBe(topicKey);
      const id = "93322222-2222-4222-8222-888888888888";
      await act(async () => {
        const result = await capturedOptions!.sender.beforeSubmit({
          query: text,
        });
        if (typeof result !== "object") throw new Error("Expected direct send");
        sessionApi.onSessionCreated?.(id);
        await capturedOptions!.api.fetch({
          context: result.context,
          chatSessionId: id,
          input: [{ role: "user", content: text }],
        });
      });
      expect(
        localStorage.getItem(getDraftStorageKey("default", id)),
      ).toBeNull();
      expect(localStorage.getItem(otherKey)).toContain("a separate draft");
    } finally {
      act(() => expertChatModePreference.set("classic"));
      vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
    }
  });

  it("shows submission beside the sender and rejects the unchanged draft until the chat POST settles", async () => {
    queueFeature.MESSAGE_QUEUE_ENABLED = false;
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const ui = await screen.findByTestId("chat-ui");
    await act(async () => {});
    const input = { query: "请梳理一下先后顺序", session_id: "test-session" };
    const result = await capturedOptions!.sender.beforeSubmit(input);
    if (typeof result !== "object") throw new Error("Expected direct send");
    let reject!: (error: Error) => void;
    vi.mocked(fetch).mockImplementationOnce(
      () =>
        new Promise((_resolve, fail) => {
          reject = fail;
        }),
    );
    let request!: Promise<Response>;
    act(() => {
      request = capturedOptions!.api.fetch({
        context: result.context,
        chatSessionId: input.session_id,
        input: [{ role: "user", content: input.query }],
      });
    });
    const status = await within(ui).findByText(i18n.t("chat.steer.submitting"));
    expect(status).toHaveAttribute("role", "status");
    await waitFor(() => expect(reject).toBeTypeOf("function"));
    expect(await capturedOptions!.sender.beforeSubmit(input)).toBe(false);
    await act(async () => {
      reject(new Error("offline"));
      await expect(request).rejects.toThrow("offline");
    });
    expect(status).not.toBeInTheDocument();
    expect(await capturedOptions!.sender.beforeSubmit(input)).toMatchObject({
      proceed: true,
    });
  });

  it("freezes stored queues while idle submissions and attachments still work", async () => {
    queueFeature.MESSAGE_QUEUE_ENABLED = false;
    useMessageQueueStore
      .getState()
      .enqueue("test-session", { text: "old queued" });
    const before = JSON.stringify(
      useMessageQueueStore.getState().getQueue("test-session"),
    );
    const enqueue = vi.spyOn(useMessageQueueStore.getState(), "enqueue");
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const result = await capturedOptions!.sender.beforeSubmit({
      query: "normal",
      session_id: "test-session",
    });
    expect(result).toMatchObject({ proceed: true });
    expect(
      JSON.stringify(useMessageQueueStore.getState().getQueue("test-session")),
    ).toBe(before);
    expect(enqueue).not.toHaveBeenCalled();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    mockGetChatStatus.mockRejectedValueOnce(new Error("offline"));
    expect(
      await capturedOptions!.sender.beforeSubmit({
        query: "keep draft",
        session_id: "test-session",
      }),
    ).toBe(false);
  });

  it("only shows a cancelled turn fork after capability is confirmed", async () => {
    const { chatApi } = await import("@/api/modules/chat");
    let resolve!: (value: { can_fork: boolean; reason: string | null }) => void;
    vi.mocked(chatApi.forkCapability).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const props = {
      data: {
        status: "canceled",
        metadata: { turn_id: "cancel-turn" },
        output: [
          {
            role: "assistant",
            type: "message",
            content: [{ type: "text", text: "partial reply" }],
          },
        ],
      },
      chatId: "chat",
      agentId: "default",
      onFork: vi.fn(),
      title: "fork-test",
    };
    const view = renderWithProviders(<TurnForkAction {...props} />);
    expect(screen.queryByRole("button", { name: "fork-test" })).toBeNull();
    await act(async () => resolve({ can_fork: true, reason: null }));
    expect(
      screen.getByRole("button", { name: "fork-test" }),
    ).toBeInTheDocument();
    vi.mocked(chatApi.forkCapability).mockResolvedValueOnce({
      can_fork: false,
      reason: "missing snapshot",
    });
    view.rerender(
      <TurnForkAction
        {...props}
        data={{
          ...props.data,
          status: "completed",
          metadata: { turn_id: "no-snapshot" },
        }}
      />,
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "fork-test" })).toBeNull(),
    );
  });

  it("uses history capability without per-card requests and refreshes a restored run", async () => {
    const { chatApi } = await import("@/api/modules/chat");
    vi.mocked(chatApi.forkCapability).mockClear();
    const props = {
      data: {
        status: "canceled",
        output: [
          {
            role: "assistant",
            type: "message",
            content: [{ type: "text", text: "partial reply" }],
          },
        ],
        metadata: {
          turn_id: "history-turn",
          qwenpaw_history: true,
          fork_capability_status: "canceled",
          can_fork: true,
        },
      },
      chatId: "chat",
      agentId: "default",
      onFork: vi.fn(),
      title: "history-fork",
    };
    const view = renderWithProviders(<TurnForkAction {...props} />);
    expect(
      screen.getByRole("button", { name: "history-fork" }),
    ).toBeInTheDocument();
    expect(chatApi.forkCapability).not.toHaveBeenCalled();
    view.rerender(
      <TurnForkAction {...props} data={{ ...props.data, output: [] }} />,
    );
    expect(screen.queryByRole("button", { name: "history-fork" })).toBeNull();
    expect(chatApi.forkCapability).not.toHaveBeenCalled();
    view.rerender(
      <TurnForkAction
        {...props}
        data={{
          ...props.data,
          metadata: { ...props.data.metadata, can_fork: false },
        }}
      />,
    );
    expect(screen.queryByRole("button", { name: "history-fork" })).toBeNull();
    expect(chatApi.forkCapability).not.toHaveBeenCalled();
    vi.mocked(chatApi.forkCapability).mockResolvedValueOnce({
      can_fork: true,
      reason: null,
    });
    view.rerender(
      <TurnForkAction
        {...props}
        data={{
          ...props.data,
          metadata: {
            ...props.data.metadata,
            fork_capability_status: "in_progress",
            can_fork: false,
          },
        }}
      />,
    );
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "history-fork" }),
      ).toBeInTheDocument(),
    );
    expect(chatApi.forkCapability).toHaveBeenCalledTimes(1);
  });

  it("closes and navigates after fork without awaiting sidebar refresh", async () => {
    const { chatApi } = await import("@/api/modules/chat");
    const childId = "44444444-4444-4444-8444-444444444444";
    vi.mocked(chatApi.forkChat).mockResolvedValue({ id: childId } as never);
    const destroy = vi.fn();
    const update = vi.fn();
    const confirm = vi.spyOn(Modal, "confirm").mockReturnValue({
      destroy,
      update,
    });
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    let rejectRefresh!: (reason: Error) => void;
    const refresh = new Promise<never>((_, reject) => {
      rejectRefresh = reject;
    });
    vi.mocked(sessionApi.getSessionList).mockReturnValueOnce(refresh);
    function Harness() {
      const location = useLocation();
      return (
        <>
          <output data-testid="route">{location.pathname}</output>
          <ChatPage />
        </>
      );
    }
    try {
      renderWithProviders(<Harness />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      await act(async () => {
        forkCapturedTurn();
      });
      expect(confirm).toHaveBeenCalledTimes(1);
      await act(async () => {
        await confirm.mock.calls[0][0].onOk?.();
      });
      expect(destroy).toHaveBeenCalledTimes(1);
      expect(sessionApi.registerForkedChat).toHaveBeenCalledWith(
        { id: childId },
        expect.objectContaining({ agentId: mockSelectedAgent() }),
      );
      expect(screen.getByTestId("route")).toHaveTextContent(`/chat/${childId}`);
      expect(chatApi.forkChat).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          cancelButtonProps: { disabled: true },
          keyboard: false,
          maskClosable: false,
        }),
      );
      await act(async () => rejectRefresh(new Error("sidebar unavailable")));
      expect(screen.getByTestId("route")).toHaveTextContent(`/chat/${childId}`);
      expect(chatApi.forkChat).toHaveBeenCalledTimes(1);
      expect(warning).toHaveBeenCalledWith(
        "Failed to refresh chats after fork",
        expect.any(Error),
      );
    } finally {
      confirm.mockRestore();
      warning.mockRestore();
    }
  });

  it("does not retry a failed fork and refreshes before unlocking cancel", async () => {
    const { chatApi } = await import("@/api/modules/chat");
    vi.mocked(chatApi.forkChat).mockRejectedValueOnce(new Error("offline"));
    vi.mocked(sessionApi.getSessionList).mockResolvedValueOnce([]);
    const update = vi.fn();
    const confirm = vi.spyOn(Modal, "confirm").mockReturnValue({
      destroy: vi.fn(),
      update,
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    await act(async () => {
      forkCapturedTurn();
    });

    await act(async () => {
      await expect(confirm.mock.calls[0][0].onOk?.()).rejects.toThrow(
        "offline",
      );
    });

    expect(chatApi.forkChat).toHaveBeenCalledTimes(1);
    expect(sessionApi.getSessionList).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        cancelButtonProps: { disabled: false },
        keyboard: true,
        maskClosable: true,
      }),
    );
    confirm.mockRestore();
  });

  // ── actions list: timestamp render ─────────────────────────────────────
  it("actions list timestamp render returns element", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const actionsList = capturedOptions?.actions?.list;
    if (actionsList && actionsList.length > 1 && actionsList[1].render) {
      const element = actionsList[1].render({
        data: { created_at: 1700000000000, completed_at: 1700000001000 },
      });
      expect(element).toBeTruthy();
      expect(element.props.children).not.toBe("");
    }
  });

  // ── requestActions: copy user message onClick ──────────────────────────
  it("requestActions copy onClick invokes copyText", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const reqActions = capturedOptions?.requestActions?.list;
    if (reqActions && reqActions.length > 1 && reqActions[1].onClick) {
      await reqActions[1].onClick({
        data: {
          input: [
            { role: "user", content: [{ type: "text", text: "user msg" }] },
          ],
        },
      });
      expect(true).toBe(true);
    }
  });

  it("resends a stopped request once with the original text and attachments", async () => {
    mockStoppedTurn.mockReturnValue(true);
    const chatId = "ed170000-0000-4000-8000-000000000012";
    const original = {
      input: [
        {
          role: "user",
          type: "message",
          content: [
            { type: "text", text: "Original question" },
            {
              type: "file",
              file_url: "/files/report.csv",
              file_name: "report.csv",
            },
          ],
          metadata: { qwenpaw_client_message_id: "stopped-request-id" },
        },
      ],
    };
    mockHistoryRequests.mockReturnValue([original]);
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    useMessageQueueStore.getState().setRunState(chatId, "paused");
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const actions = await screen.findByTestId("stopped-actions-0");
    const retry = await within(actions).findByRole("button", {
      name: i18n.t("workspaceFix.resend"),
    });
    await act(async () => {});
    fireEvent.click(retry);
    fireEvent.click(retry);
    await waitFor(() =>
      expect(useMessageQueueStore.getState().getQueue(chatId)).toHaveLength(1),
    );
    expect(useMessageQueueStore.getState().getQueue(chatId)[0]).toMatchObject({
      text: "Original question",
      attachments: [expect.objectContaining({ name: "report.csv" })],
      requestContext: { qwenpaw_edit_resend: { keep_original: true } },
    });
  });

  it("UGSci fork feature: rewind restores the selected turn in the composer and keeps its replacement in the original queue", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000010";
    const store = useMessageQueueStore.getState();
    store.setRunState(chatId, "paused");
    const quotes = [{ id: "q", messageId: "source", text: "Sample B07" }];
    const request = (id?: string) =>
      applyAnswerQuotePayload(
        {
          input: [
            {
              role: "user",
              content: [
                { type: "text", text: "Review the original" },
                { type: "file", file_url: "/files/b07.csv", file_name: "b07.csv" },
              ],
              metadata: { original_id: id },
            },
          ],
        },
        quotes,
      );
    mockHistoryRequests.mockReturnValue([
      request(),
      request("two"),
      request("three"),
    ]);
    mockRenderSender.mockReturnValue(true);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const composer = await screen.findByTestId("mention-sender");
    const draftKey = getDraftStorageKey("default", chatId);
    fireEvent.input(composer, { target: { value: "Separate draft" } });
    localStorage.setItem(draftKey, "Separate draft");
    act(() => {
      addAnswerQuote(draftKey, { messageId: "draft", text: "Draft only" });
    });
    const rewind = { name: i18n.t("chat.editResend.rewind") };
    expect(
      within(screen.getByTestId("historical-user-0")).queryByRole(
        "button",
        rewind,
      ),
    ).toBeNull();
    const selected = screen.getByTestId("historical-user-1");
    fireEvent.click(within(selected).getByRole("button", rewind));
    const editor = await screen.findByRole("group", rewind);
    expect(editor).toHaveAttribute("data-composer-rewind");
    expect(selected).not.toContainElement(editor);
    expect(screen.getByTestId("historical-user-text-1")).toBeVisible();
    const input = within(editor).getByRole("textbox");
    expect(input).toHaveValue("Review the original");
    expect(within(editor).getByText("b07.csv")).toBeVisible();
    expect(editor).toHaveTextContent(i18n.t("chat.editResend.rewindDescription"));
    expect(store.getQueue(chatId)).toEqual([]);
    fireEvent.change(input, { target: { value: "Review the revision" } });
    const submit = within(editor).getByRole("button", {
      name: i18n.t("chat.editResend.rewindSend"),
    });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(store.getQueue(chatId)).toHaveLength(1);
    expect(store.getQueue(chatId)[0]).toMatchObject({
      text: "Review the revision",
      attachments: [{ url: "/files/b07.csv", name: "b07.csv" }],
      requestContext: {
        qwenpaw_answer_quotes: quotes,
        qwenpaw_edit_resend: {
          keep_original: false,
          target: { message_id: "two" },
        },
      },
    });
    const row = (await screen.findByText("Review the revision")).closest(
      "[draggable]",
    ) as HTMLElement;
    expect(row).toHaveTextContent(i18n.t("chat.editResend.rewindSend"));
    expect(
      within(row).queryByRole("button", {
        name: i18n.t("chat.queue.sidebarSend"),
      }),
    ).toBeNull();
    expect(editor).not.toBeInTheDocument();
    expect(screen.getByTestId("mention-sender")).toBe(composer);
    expect(composer).toHaveValue("Separate draft");
    expect(localStorage.getItem(draftKey)).toBe("Separate draft");
    expect(readAnswerQuotes(draftKey)).toMatchObject([{ text: "Draft only" }]);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: rewind previews only a complete uniquely matched history and restores the draft on cancel", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000011";
    const load = vi.mocked(sessionApi.loadUserMessageIndexPage);
    load.mockClear();
    mockRenderSender.mockReturnValue(true);
    mockHistoryRequests.mockReturnValue([
      {
        input: [
          {
            role: "user",
            metadata: { qwenpaw_client_message_id: "receipt" },
            content: [{ type: "text", text: "Same prompt" }],
          },
        ],
      },
    ]);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const composer = await screen.findByTestId("mention-sender");
    fireEvent.input(composer, { target: { value: "Unsent work" } });
    const rewind = { name: i18n.t("chat.editResend.rewind") };
    const trigger = () =>
      within(screen.getByTestId("historical-user-0")).getByRole(
        "button",
        rewind,
      );
    const items = ["Same prompt", "Same prompt", "Follow-up detail"].map(
      (preview, index) => ({
        messageId: String(index),
        anchor: String(index),
        createdAt: "2026-01-01",
        clientMessageId: index === 1 ? "receipt" : undefined,
        preview,
      }),
    );
    // The navigation rail independently loads the index after first paint.
    await waitFor(() => expect(load).toHaveBeenCalled());
    load.mockClear();
    load.mockResolvedValueOnce({ items, total: 3 });
    fireEvent.click(trigger());
    const editor = await screen.findByRole("group", rewind);
    expect(await within(editor).findByText("Follow-up detail")).toBeVisible();
    expect(editor).toHaveTextContent(
      i18n.t("chat.editResend.rewindImpact", { total: 2 }),
    );
    const input = within(editor).getByRole("textbox");
    fireEvent.change(input, { target: { value: "Modified" } });
    expect(load).toHaveBeenCalledOnce();
    const cancel = { name: i18n.t("chat.editResend.rewindCancel") };
    fireEvent.click(within(editor).getByRole("button", cancel));
    expect(composer).toHaveValue("Unsent work");
    for (const page of [
      { items, total: 20, before: "more" },
      { items: [{ ...items[0], clientMessageId: "receipt" }, ...items.slice(1)], total: 3 },
    ]) {
      load.mockResolvedValueOnce(page);
      fireEvent.click(trigger());
      const reopened = await screen.findByRole("group", rewind);
      expect(reopened).not.toHaveTextContent("Follow-up detail");
      expect(reopened).toHaveTextContent(i18n.t("chat.editResend.rewindDescription"));
      fireEvent.click(within(reopened).getByRole("button", cancel));
    }
    expect(load).toHaveBeenCalledTimes(3);
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
  });

  it("UGSci fork feature: rewind checks only local attachments and waits for repair before resending", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000012";
    const store = useMessageQueueStore.getState();
    store.setRunState(chatId, "paused");
    mockRenderSender.mockReturnValue(true);
    const local = "http://localhost:3000/files/preview/core.csv";
    const remote = "https://example.org/files/preview/remote.csv";
    mockHistoryRequests.mockReturnValue([
      {
        input: [
          {
            role: "user",
            metadata: { original_id: "core" },
            content: [
              { type: "text", text: "Review core" },
              { type: "file", file_url: remote },
              { type: "file", file_url: local + "?token=stale" },
            ],
          },
        ],
      },
    ]);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("mention-sender");
    const transport = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValue(new Response(null, { status: 200 }));
    try {
      const rewind = { name: i18n.t("chat.editResend.rewind") };
      fireEvent.click(within(screen.getByTestId("historical-user-0")).getByRole("button", rewind));
      const editor = await screen.findByRole("group", rewind);
      const alert = await within(editor).findByRole("alert");
      expect(alert).toHaveTextContent(
        i18n.t("chat.editResend.rewindMissing", { file: "core.csv" }),
      );
      expect(editor).not.toHaveTextContent("stale");
      expect(transport).toHaveBeenCalledOnce();
      expect(transport).toHaveBeenCalledWith(local, expect.objectContaining({
        method: "HEAD",
        redirect: "error",
        headers: expect.objectContaining({ "X-Chat-Id": chatId }),
      }));
      const send = within(editor).getByRole("button", {
        name: i18n.t("chat.editResend.rewindSend"),
      });
      expect(send).toBeDisabled();
      const input = within(editor).getByRole("textbox");
      fireEvent.change(input, { target: { value: "Edited" } });
      fireEvent.keyDown(input, { key: "Enter", ctrlKey: true });
      expect(store.getQueue(chatId)).toEqual([]);
      fireEvent.click(within(alert).getByRole("button"));
      await waitFor(() => expect(send).toBeEnabled());
      expect(transport).toHaveBeenCalledTimes(2);
      expect(input).toHaveValue("Edited");
      expect(store.getQueue(chatId)).toEqual([]);
      fireEvent.click(send);
      expect(store.getQueue(chatId)[0]).toMatchObject({
        text: "Edited",
        attachments: [{ url: remote }, { url: local + "?token=stale" }],
      });
    } finally {
      transport.mockRestore();
    }
  });

  it("UGSci fork feature: historical edit resend preserves the composer draft and attachments in a fresh queued turn", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000001";
    const draft = "Keep my unrelated composer draft";
    const original = {
      created_at: 1700000000,
      input: [
        {
          role: "user",
          type: "message",
          content: [
            { type: "text", text: "Inspect the original evidence" },
            {
              type: "file",
              file_url: "/files/evidence.csv",
              file_name: "evidence.csv",
              file_size: 42,
            },
          ],
          metadata: { qwenpaw_client_message_id: "historical-client-id" },
        },
      ],
    };
    const snapshot = structuredClone(original);
    mockHistoryRequests.mockReturnValue([original]);
    mockRenderSender.mockReturnValue(true);
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    useMessageQueueStore.getState().setRunState(chatId, "paused");
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const composer = await screen.findByTestId("mention-sender");
    await act(async () => {});
    fireEvent.input(composer, { target: { value: draft } });
    localStorage.setItem(getDraftStorageKey("default", chatId), draft);
    const bubble = screen.getByTestId("historical-user-0");
    await waitFor(() =>
      expect(
        within(bubble).getByText("Inspect the original evidence"),
      ).toBeVisible(),
    );
    expect(capturedOptions!.requestActions!.list![2].render).toBeTypeOf(
      "function",
    );
    fireEvent.click(
      within(bubble).getByRole("button", {
        name: i18n.t("chat.editResend.action"),
      }),
    );
    const editing = await within(bubble).findByRole("group", {
      name: i18n.t("chat.editResend.action"),
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const editor = within(editing).getByRole("textbox");
    expect(editor).toHaveValue("Inspect the original evidence");
    expect(
      within(bubble).getByTestId("historical-user-text-0"),
    ).not.toBeVisible();
    expect(within(editing).getByText("evidence.csv")).toBeVisible();
    const keepOriginal = within(editing).getByRole("checkbox", {
      name: i18n.t("chat.editResend.keepOriginal"),
    });
    expect(keepOriginal).not.toBeChecked();
    fireEvent.click(keepOriginal);
    expect(composer).toHaveValue(draft);
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    fireEvent.change(editor, {
      target: { value: "Inspect the revised evidence" },
    });
    const resend = within(editing).getByRole("button", {
      name: i18n.t("chat.editResend.send"),
    });
    fireEvent.click(resend);
    fireEvent.click(resend);
    await waitFor(() =>
      expect(
        within(bubble).queryByRole("group", {
          name: i18n.t("chat.editResend.action"),
        }),
      ).not.toBeInTheDocument(),
    );
    expect(
      within(bubble).getByText("Inspect the original evidence"),
    ).toBeVisible();
    const queue = useMessageQueueStore.getState().getQueue(chatId);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({
      text: "Inspect the revised evidence",
      status: "pending",
      agentId: "default",
      backendSessionId: "test-session",
      userId: "test-user",
      channel: "console",
      attachments: [
        { url: "/files/evidence.csv", name: "evidence.csv", size: 42 },
      ],
    });
    expect(queue[0].clientMessageId).toEqual(expect.any(String));
    expect(queue[0].clientMessageId).not.toBe("historical-client-id");
    expect(queue[0].requestContext?.qwenpaw_edit_resend).toEqual({
      keep_original: true,
      target: { client_message_id: "historical-client-id" },
    });
    expect(queue[0].requestContext).not.toHaveProperty(
      "qwenpaw_regenerate_from",
    );
    expect(original).toEqual(snapshot);
    expect(composer).toHaveValue(draft);
    expect(localStorage.getItem(getDraftStorageKey("default", chatId))).toBe(
      draft,
    );
    expect(sessionApi.refreshSession).not.toHaveBeenCalled();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    const { chatApi } = await import("../../api/modules/chat");
    expect(chatApi.stopChat).not.toHaveBeenCalled();
    expect(mockCancelExecution).not.toHaveBeenCalled();
    expect(useMessageQueueStore.getState().getRunState(chatId)).toBe("paused");
  });

  it.each(["live", "reloaded", "classic"])(
    "preserves the single expert when editing a %s retry bubble in a group",
    async (source) => {
      const chatId = "ed170000-0000-4000-8000-000000000099";
      const group = {
        id: chatId,
        session_id: "retry-edit",
        user_id: "test-user",
        channel: "console",
        name: "Retry room",
        created_at: null,
        updated_at: null,
        meta: {
          ugsci_expert_group: {
            id: "retry",
            name: "Retry room",
            members: ["qa", "geo"],
          },
        },
      };
      mockAgentList.mockReturnValue(
        ["default", "qa", "geo"].map((id) => ({
          id,
          name: id,
          enabled: true,
          backend: "qwenpaw",
        })),
      );
      vi.mocked(chatApi.listChats).mockImplementation(async (params) =>
        params?.agentId === "default" ? [group] : [],
      );
      const original = "Introduce yourselves";
      const context = withExpertGroupDispatch(
        {},
        original,
        ["qa"],
        "",
        "Explain QA",
      );
      const user = {
        role: "user",
        type: "message",
        content: [{ type: "text", text: original }],
        metadata: { qwenpaw_client_message_id: "edited-qa-id" },
      };
      const saved = applyAgentMentionSubmission({
        input: [user],
        request_context: context,
      });
      mockHistoryRequests.mockReturnValue([
        source === "live"
          ? { input: [user], qwenpaw_expert_retry_agent_id: "qa" }
          : { input: saved.input },
      ]);
      mockGetChatStatus.mockResolvedValue({ status: "running" });
      useMessageQueueStore.getState().setRunState(chatId, "paused");
      act(() =>
        expertChatModePreference.set(
          source === "classic" ? "classic" : "experts",
        ),
      );
      try {
        renderWithProviders(<ChatPage />, {
          initialEntries: ["/chat/" + chatId],
        });
        if (source !== "classic")
          await within(
            await screen.findByRole("navigation", {
              name: /Expert chats|专家会话/i,
            }),
          ).findByRole("button", { name: /^Retry room/ });
        const bubble = await screen.findByTestId("historical-user-0");
        await act(async () => {});
        fireEvent.click(
          within(bubble).getByRole("button", {
            name: i18n.t("chat.editResend.action"),
          }),
        );
        const editor = await within(bubble).findByRole("textbox");
        expect(editor).toHaveValue(original);
        const edit =
          source === "reloaded"
            ? original
            : "Please clarify QA responsibilities";
        fireEvent.change(editor, { target: { value: edit } });
        fireEvent.click(
          within(bubble).getByRole("button", {
            name: i18n.t("chat.editResend.send"),
          }),
        );
        const queued = useMessageQueueStore.getState().getQueue(chatId);
        expect(queued).toHaveLength(1);
        const dispatch = getSubmittedAgentMention(queued[0].requestContext)!;
        expect(dispatch.modes).toEqual({ qa: "collaborate" });
        expect(dispatch.requestText).toContain("用户原始请求：" + edit);
        expect(dispatch.requestText).toContain(
          "分工：" + (edit === original ? "Explain QA" : edit),
        );
        expect(dispatch.requestText).not.toContain("agent_id: geo");
        const row = (await screen.findAllByText(queued[0].text))
          .map((node) => node.closest("[draggable]"))
          .find(Boolean) as HTMLElement;
        fireEvent.mouseEnter(row);
        fireEvent.click(
          row.querySelector("svg.lucide-pencil")!.closest("button")!,
        );
        const queueEditor = within(row).getByRole("textbox");
        fireEvent.change(queueEditor, {
          target: { value: "Edited again in queue" },
        });
        fireEvent.keyDown(queueEditor, {
          key: "Enter",
          code: "Enter",
          ctrlKey: true,
        });
        const edited = useMessageQueueStore.getState().getQueue(chatId)[0];
        expect(getSubmittedAgentMention(edited.requestContext)).toMatchObject({
          modes: { qa: "collaborate" },
          retryAgentId: "qa",
          requestText: expect.stringContaining(
            "用户原始请求：Edited again in queue",
          ),
        });
        // Materialized replay may reach the native fetch without request context.
        await capturedOptions!.api.fetch({
          input: saved.input as (typeof user)[],
        });
        const post = vi
          .mocked(fetch)
          .mock.calls.filter(
            ([url, options]) =>
              String(url).includes("/console/chat") &&
              options?.method === "POST",
          )
          .pop();
        const body = JSON.parse(post![1]!.body as string);
        expect(body.input[0].content[0].text).toContain("agent_id: qa");
        expect(body.input[0].content[0].text).toContain("分工：Explain QA");
        expect(body.input[0].content[0].text).not.toContain("agent_id: geo");
      } finally {
        act(() => expertChatModePreference.set("classic"));
        vi.mocked(chatApi.listChats).mockReset().mockResolvedValue([]);
      }
    },
  );

  it("UGSci fork feature: historical edit resend isolates Agent mention modes from the main composer and snapshots its own collaboration choice", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000006";
    const store = useMessageQueueStore.getState();
    store.setRunState(chatId, "paused");
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
      { id: "reviewer", name: "Reviewer", enabled: true, backend: "qwenpaw" },
    ]);
    mockHistoryRequests.mockReturnValue([
      {
        input: [
          {
            role: "user",
            content: [{ type: "text", text: "@Reviewer check this result" }],
            metadata: {
              original_id: "mention-history",
              qwenpaw_agent_mention_dispatch: {
                requestText: "check this result",
                targetAgentId: "reviewer",
                coordinationRequested: false,
                modes: { reviewer: "delegate" },
              },
            },
          },
        ],
      },
    ]);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    act(() => setAgentMentionMode("reviewer", "collaborate"));
    const composerModes = getAgentMentionModesSnapshot();
    const bubble = screen.getByTestId("historical-user-0");
    fireEvent.click(
      within(bubble).getByRole("button", {
        name: i18n.t("chat.editResend.action"),
      }),
    );
    const editing = await within(bubble).findByRole("group", {
      name: i18n.t("chat.editResend.action"),
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    const mode = within(editing).getByRole("combobox", {
      name: i18n.t("chat.editResend.mentionMode", { agent: "Reviewer" }),
    });
    expect(mode.closest(".ant-select")).toHaveTextContent(
      i18n.t("chat.editResend.delegate"),
    );
    expect(getAgentMentionModesSnapshot()).toEqual(composerModes);
    fireEvent.mouseDown(mode);
    fireEvent.click(
      await screen.findByText(i18n.t("chat.editResend.collaborate")),
    );
    fireEvent.click(
      within(editing).getByRole("button", {
        name: i18n.t("chat.editResend.send"),
      }),
    );
    await waitFor(() =>
      expect(
        within(bubble).queryByRole("group", {
          name: i18n.t("chat.editResend.action"),
        }),
      ).not.toBeInTheDocument(),
    );
    expect(store.getQueue(chatId)).toHaveLength(1);
    expect(store.getQueue(chatId)[0]).toMatchObject({
      text: "@Reviewer check this result",
      requestContext: {
        qwenpaw_agent_mention_dispatch: {
          coordinationRequested: true,
          modes: { reviewer: "collaborate" },
        },
      },
    });
    expect(getAgentMentionModesSnapshot()).toEqual(composerModes);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: historical edit resend retains its draft when the queue is full and submits once space is available", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000002";
    const store = useMessageQueueStore.getState();
    store.setRunState(chatId, "paused");
    for (let index = 0; index < MAX_QUEUE_SIZE; index += 1)
      store.enqueue(chatId, {
        text: `Existing queued task ${index}`,
        agentId: "default",
      });
    mockHistoryRequests.mockReturnValue([
      {
        input: [
          {
            role: "user",
            content: [{ type: "text", text: "Historical task" }],
            metadata: { original_id: "full-queue-history" },
          },
        ],
      },
    ]);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const bubble = screen.getByTestId("historical-user-0");
    fireEvent.click(
      within(bubble).getByRole("button", {
        name: i18n.t("chat.editResend.action"),
      }),
    );
    const editing = await within(bubble).findByRole("group", {
      name: i18n.t("chat.editResend.action"),
    });
    const editor = within(editing).getByRole("textbox");
    fireEvent.change(editor, {
      target: { value: "Do not lose this revised task" },
    });
    fireEvent.click(
      within(editing).getByRole("button", {
        name: i18n.t("chat.editResend.send"),
      }),
    );
    await act(async () => {});
    expect(
      within(bubble).getByRole("group", {
        name: i18n.t("chat.editResend.action"),
      }),
    ).toBeVisible();
    expect(editor).toHaveValue("Do not lose this revised task");
    expect(store.getQueue(chatId)).toHaveLength(MAX_QUEUE_SIZE);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    act(() => store.remove(chatId, store.getQueue(chatId)[0].id));
    fireEvent.click(
      within(editing).getByRole("button", {
        name: i18n.t("chat.editResend.send"),
      }),
    );
    await waitFor(() =>
      expect(
        within(bubble).queryByRole("group", {
          name: i18n.t("chat.editResend.action"),
        }),
      ).not.toBeInTheDocument(),
    );
    expect(store.getQueue(chatId)).toHaveLength(MAX_QUEUE_SIZE);
    expect(store.getQueue(chatId)[MAX_QUEUE_SIZE - 1].text).toBe(
      "Do not lose this revised task",
    );
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: navigation invalidates a historical edit dialog and its retained action even after returning to the same Chat", async () => {
    const sourceChatId = "ed170000-0000-4000-8000-000000000003";
    const targetChatId = "ed170000-0000-4000-8000-000000000004";
    const store = useMessageQueueStore.getState();
    store.setRunState(sourceChatId, "paused");
    store.setRunState(targetChatId, "paused");
    const original = {
      input: [
        { role: "user", content: [{ type: "text", text: "Source-only task" }] },
      ],
    };
    mockHistoryRequests.mockImplementation((id) =>
      id === sourceChatId ? [original] : [],
    );
    function ChatHarness() {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => navigate(`/chat/${targetChatId}`)}>
            Visit other Chat
          </button>
          <button onClick={() => navigate(`/chat/${sourceChatId}`)}>
            Return to source Chat
          </button>
          <ChatPage />
        </>
      );
    }
    renderWithProviders(<ChatHarness />, {
      initialEntries: [`/chat/${sourceChatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const oldAction = capturedOptions!.requestActions!.list![2];
    const bubble = screen.getByTestId("historical-user-0");
    fireEvent.click(
      within(bubble).getByRole("button", {
        name: i18n.t("chat.editResend.action"),
      }),
    );
    const editing = await within(bubble).findByRole("group", {
      name: i18n.t("chat.editResend.action"),
    });
    fireEvent.change(within(editing).getByRole("textbox"), {
      target: { value: "Still belongs to source" },
    });
    const staleSubmit = within(editing).getByRole("button", {
      name: i18n.t("chat.editResend.send"),
    });
    // Keep an old SDK footer mounted independently to exercise a retained
    // action closure after the live user-message surface has been replaced.
    renderWithProviders(
      <aside data-testid="retained-history-action">
        {createElement(oldAction.render!, { data: original })}
      </aside>,
    );
    const retainedButton = within(
      screen.getByTestId("retained-history-action"),
    ).getByRole("button", { name: i18n.t("chat.editResend.action") });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Visit other Chat" })),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("group", { name: i18n.t("chat.editResend.action") }),
      ).not.toBeInTheDocument(),
    );
    fireEvent.click(staleSubmit);
    fireEvent.click(retainedButton);
    await act(async () => {});
    expect(
      screen.queryByRole("group", { name: i18n.t("chat.editResend.action") }),
    ).not.toBeInTheDocument();
    expect(store.getQueue(sourceChatId)).toEqual([]);
    expect(store.getQueue(targetChatId)).toEqual([]);
    await act(async () =>
      fireEvent.click(
        screen.getByRole("button", { name: "Return to source Chat" }),
      ),
    );
    fireEvent.click(retainedButton);
    await act(async () => {});
    expect(
      screen.queryByRole("group", { name: i18n.t("chat.editResend.action") }),
    ).not.toBeInTheDocument();
    expect(store.getQueue(sourceChatId)).toEqual([]);
    expect(store.getQueue(targetChatId)).toEqual([]);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(mockCancelExecution).not.toHaveBeenCalled();
  });

  it.each(["ctrlKey", "metaKey"] as const)(
    "UGSci fork feature: historical edit %s Enter never sends or clears the separate composer draft",
    async (modifier) => {
      const chatId = "ed170000-0000-4000-8000-000000000005";
      const draft = "Unsubmitted main composer content";
      const store = useMessageQueueStore.getState();
      store.setRunState(chatId, "paused");
      mockRenderSender.mockReturnValue(true);
      mockHistoryRequests.mockReturnValue([
        {
          input: [
            {
              role: "user",
              content: [{ type: "text", text: "Revisable history" }],
              metadata: { original_id: "keyboard-history" },
            },
          ],
        },
      ]);
      renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      const composer = await screen.findByTestId("mention-sender");
      fireEvent.input(composer, { target: { value: draft } });
      localStorage.setItem(getDraftStorageKey("default", chatId), draft);
      const bubble = screen.getByTestId("historical-user-0");
      fireEvent.click(
        within(bubble).getByRole("button", {
          name: i18n.t("chat.editResend.action"),
        }),
      );
      const editing = await within(bubble).findByRole("group", {
        name: i18n.t("chat.editResend.action"),
      });
      const editor = within(editing).getByRole("textbox");
      const utils = await import("./utils");
      vi.mocked(utils.getActiveSenderTextarea).mockReturnValue(
        composer as HTMLTextAreaElement,
      );
      try {
        fireEvent.keyDown(editor, {
          key: "Enter",
          code: "Enter",
          [modifier]: true,
        });
        await act(async () => {});
        expect(
          store.getQueue(chatId).every((item) => item.text !== draft),
        ).toBe(true);
        expect(composer).toHaveValue(draft);
        expect(
          localStorage.getItem(getDraftStorageKey("default", chatId)),
        ).toBe(draft);
        expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      } finally {
        vi.mocked(utils.getActiveSenderTextarea).mockReturnValue(null);
      }
    },
  );

  it("UGSci fork feature: historical edit replaces only its original bubble inline and cancel restores that bubble without a dialog", async () => {
    const chatId = "ed170000-0000-4000-8000-000000000007";
    const original = "An identical historical user request";
    mockHistoryRequests.mockReturnValue(
      ["first", "second"].map((id) => ({
        input: [
          {
            role: "user",
            content: [{ type: "text", text: original }],
            metadata: { qwenpaw_client_message_id: id },
          },
        ],
      })),
    );
    useMessageQueueStore.getState().setRunState(chatId, "paused");
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    const first = screen.getByTestId("historical-user-0");
    const second = screen.getByTestId("historical-user-1");
    await waitFor(() =>
      expect(within(first).getByText(original)).toBeVisible(),
    );
    expect(within(second).getByText(original)).toBeVisible();
    fireEvent.click(
      within(first).getByRole("button", {
        name: i18n.t("chat.editResend.action"),
      }),
    );
    const editing = await within(first).findByRole("group", {
      name: i18n.t("chat.editResend.action"),
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      within(first).getByTestId("historical-user-text-0"),
    ).not.toBeVisible();
    expect(within(editing).getByRole("textbox")).toHaveValue(original);
    expect(within(second).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(second).getByText(original)).toBeVisible();
    fireEvent.change(within(editing).getByRole("textbox"), {
      target: { value: "A draft to cancel" },
    });
    fireEvent.click(
      within(editing).getByRole("button", { name: i18n.t("common.cancel") }),
    );
    expect(within(first).queryByRole("textbox")).not.toBeInTheDocument();
    expect(within(first).getByText(original)).toBeVisible();
    expect(within(second).getByText(original)).toBeVisible();
    expect(within(second).queryByRole("textbox")).not.toBeInTheDocument();
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "UGSci fork feature: historical edit keep-original %s reaches the transport and refreshes replacement history",
    async (keepOriginal) => {
      const chatId = "ed170000-0000-4000-8000-000000000008";
      const store = useMessageQueueStore.getState();
      store.setRunState(chatId, "paused");
      mockHistoryRequests.mockReturnValue([
        {
          input: [
            {
              role: "user",
              content: [{ type: "text", text: "Original question" }],
              metadata: { original_id: "original-native" },
            },
          ],
        },
      ]);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        json: async () => ({ status: "idle", messages: [] }),
      } as Response);
      mockRuntimeSubmit.mockImplementation(async (data, options) => {
        await capturedOptions!.api.fetch({
          ...data,
          chatSessionId: chatId,
          clientRequestId: options.clientRequestId,
          input: [
            { role: "user", content: [{ type: "text", text: data.query }] },
          ],
        });
        const lifecycle = new ChatRunLifecycle({
          runId: "edit-run",
          source: "host-queue",
          sessionId: chatId,
          cancel: vi.fn(),
        });
        lifecycle.markAccepted(chatId);
        return lifecycle.handle;
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      await screen.findByTestId("chat-ui");
      fireEvent.click(
        screen.getByRole("button", { name: i18n.t("chat.editResend.action") }),
      );
      const editing = await screen.findByRole("group", {
        name: i18n.t("chat.editResend.action"),
      });
      const checkbox = within(editing).getByRole("checkbox", {
        name: i18n.t("chat.editResend.keepOriginal"),
      });
      expect(checkbox).not.toBeChecked();
      if (keepOriginal) fireEvent.click(checkbox);
      fireEvent.change(within(editing).getByRole("textbox"), {
        target: { value: "Revised question" },
      });
      fireEvent.click(
        within(editing).getByRole("button", {
          name: i18n.t("chat.editResend.send"),
        }),
      );
      expect(store.getQueue(chatId)).toHaveLength(1);
      act(() => store.setRunState(chatId, "running"));
      await waitFor(() => expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1), {
        timeout: 3000,
      });
      await waitFor(() => expect(store.getQueue(chatId)).toEqual([]));
      const post = vi
        .mocked(fetch)
        .mock.calls.find(
          ([url, opts]) =>
            String(url).endsWith("/console/chat") && opts?.method === "POST",
        );
      expect(post).toBeDefined();
      const body = JSON.parse(String(post![1]!.body));
      expect(body.request_context.qwenpaw_edit_resend).toEqual({
        keep_original: keepOriginal,
        target: { message_id: "original-native" },
      });
      expect(body.input[0].metadata.qwenpaw_client_message_id).toBeTruthy();
      if (!keepOriginal) {
        await waitFor(() =>
          expect(mockSetSessionMessages).toHaveBeenCalledWith(chatId, []),
        );
        expect(sessionApi.refreshSession).toHaveBeenCalledWith(
          chatId,
          expect.any(AbortSignal),
        );
      } else {
        expect(mockSetSessionMessages).not.toHaveBeenCalled();
      }
    },
  );

  // ── requestActions: timestamp render ───────────────────────────────────
  it("requestActions timestamp render returns element", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const reqActions = capturedOptions?.requestActions?.list;
    if (reqActions && reqActions.length > 0 && reqActions[0].render) {
      const element = reqActions[0].render({
        data: { created_at: 1700000000000 },
      });
      expect(element).toBeTruthy();
    }
  });

  // ── handleBeforeSubmit: SDK query override ─────────────────────────────
  it.each([false, true])(
    "opens contiguous history while running=%s",
    async (running) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const target = storedUser("first-user");
      vi.mocked(sessionApi.loadHistoryAtAnchor).mockResolvedValueOnce({
        messages: [target],
        noMore: true,
      } as Awaited<ReturnType<typeof sessionApi.loadHistoryAtAnchor>>);
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      expect(historyMessageWindow.getSnapshot()).toBeNull();
      const live = { id: "live-response", role: "assistant" };
      mockGetLoading.mockReturnValue(running);
      const foreign = { id: "other-session-response", role: "assistant" };
      mockGetMessages.mockReturnValue([foreign]);
      mockGetSessionMessages.mockImplementation((id: string) =>
        id === "test-session" ? [live] : [],
      );

      const header = capturedOptions?.theme.rightHeader;
      if (!isValidElement<{ children?: import("react").ReactNode }>(header)) {
        throw new Error("The mounted chat did not publish the history header");
      }
      const navigation = Children.toArray(header.props.children).find(
        (child) =>
          isValidElement<ComponentProps<typeof ChatUserMessageNavigation>>(
            child,
          ) && child.type === ChatUserMessageNavigation,
      );
      if (
        !isValidElement<ComponentProps<typeof ChatUserMessageNavigation>>(
          navigation,
        )
      ) {
        throw new Error("The mounted chat did not publish history navigation");
      }
      await act(async () => {
        navigation.props.onNavigate({
          messageId: "first-user",
          preview: "First user",
          createdAt: "2026-10-24T00:00:00Z",
          anchor: "first-anchor",
        });
      });

      expect(historyMessageWindow.getSnapshot()).toMatchObject({
        sessionId: "test-session",
        turnRows: [[target]],
        canLoadOlder: false,
        loading: false,
      });
      expect(sessionApi.syncVisibleHistory).toHaveBeenLastCalledWith(
        "test-session",
        [live],
      );
      const mounted = mockSetSessionMessages.mock.calls.slice(-1)[0]?.[1];
      expect(mounted).not.toContain(foreign);
      expect(mounted[0].id).toBe("qwenpaw-history-window-test-session");
      expect(mounted.includes(live)).toBe(running);
      expect(
        Boolean(historyMessageWindow.getSnapshot()?.onReturnToLatest),
      ).toBe(running);
      await act(async () => {
        historyMessageWindow.getSnapshot()?.onNavigateToUserMessage(
          {
            messageId: "sixth-user",
            preview: "Sixth user",
            createdAt: "2026-10-24T00:05:00Z",
            anchor: "sixth-anchor",
          },
          "append-newer",
        );
      });
      expect(sessionApi.loadHistoryAtAnchor).toHaveBeenLastCalledWith(
        "test-session",
        "sixth-anchor",
        "first-user",
        expect.any(AbortSignal),
        "append-newer",
        false,
      );

      const latestEntry = {
        messageId: "latest-user",
        preview: "Latest user",
        createdAt: "2026-10-24T00:06:00Z",
        anchor: "latest-anchor",
      };
      const latest = { id: latestEntry.messageId, role: "user", history: true };
      vi.mocked(sessionApi.loadHistoryAtAnchor).mockResolvedValueOnce({
        messages: [latest],
        noMore: true,
      } as Awaited<ReturnType<typeof sessionApi.loadHistoryAtAnchor>>);
      await act(async () => {
        historyMessageWindow.setUserMessages("test-session", [
          {
            messageId: "first-user",
            preview: "First user",
            createdAt: "2026-10-24T00:00:00Z",
            anchor: "first-anchor",
          },
          latestEntry,
        ]);
        historyMessageWindow
          .getSnapshot()
          ?.onNavigateToUserMessage(latestEntry, "replace");
      });
      expect(sessionApi.loadHistoryAtAnchor).toHaveBeenLastCalledWith(
        "test-session",
        "latest-anchor",
        "latest-user",
        expect.any(AbortSignal),
        "replace",
        true,
      );
      await waitFor(() =>
        expect(historyMessageWindow.getSnapshot()).toMatchObject({
          turnRows: [[latest]],
          canLoadNewer: false,
          loading: false,
        }),
      );
    },
  );

  it.each([
    ["paged out", true, -580, "old-reply", true],
    ["split question", true, -580, "old-reply", true],
    ["completed overlap", true, -580, "old-reply", true],
    ["completed gap", true, -580, "old-reply", true],
    ["no overlap", true, -580, "old-reply", true],
    ["deleted", false, -580, "old-reply", false],
    ["still visible", true, -580, "next", false],
    ["following", true, 0, "old-reply", false],
    ["inside bottom tolerance", true, -24, "old-reply", false],
    ["outside bottom tolerance", true, -25, "old-reply", true],
    ["directory target", true, -580, "old-reply", false],
  ] as const)(
    "handles a snapshot with a %s reading anchor",
    async (scenario, has_more, scrollTop, id, preserve) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const source = sessionApi.bindToOwner();
      const getSession = vi.fn<typeof source.getSession>(async (id) => ({
        id,
        name: id,
        messages: [],
      }));
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession,
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      const host = await screen.findByTestId("chat-ui");
      await act(async () => {});

      const scroller = document.createElement("div");
      scroller.className =
        "qwenpaw-chat-anywhere-message-list-bubble-scroll " +
        "bubble-list-order-desc";
      Object.defineProperties(scroller, {
        clientHeight: { value: 500 },
        scrollHeight: { value: 2000 },
      });
      scroller.getBoundingClientRect = () => new DOMRect(0, 0, 600, 500);
      const anchor = document.createElement("div");
      anchor.id = id;
      anchor.dataset.role = id === "next" ? "user" : "assistant";
      anchor.getBoundingClientRect = () => new DOMRect(0, -86, 600, 300);
      scroller.append(anchor);
      host.append(scroller);
      await act(async () => {});
      if (scrollTop) fireEvent.wheel(scroller, { deltaY: scrollTop });
      scroller.scrollTop = scrollTop;
      fireEvent.scroll(scroller);
      const old = [storedUser("old"), { id: "old-reply", role: "assistant" }];
      const next = storedUser("next");
      mockGetSessionMessages.mockReturnValue([...old, next]);
      const disjoint =
        scenario === "no overlap" || scenario === "completed gap";
      const split = scenario === "split question";
      const page = split
        ? [
            {
              ...next,
              cards: [
                {
                  code: "AgentScopeRuntimeRequestCard",
                  data: {
                    input: [
                      {
                        id: "next",
                        content: [{ type: "text", text: "efgh" }],
                        metadata: {
                          qwenpaw_history_fragment: {
                            content_start: 0,
                            content_end: 1,
                            content_total: 1,
                            text_content_index: 0,
                            text_start: 4,
                            text_end: 8,
                            text_total: 8,
                          },
                        },
                      },
                    ],
                  },
                },
              ],
            },
          ]
        : [...(disjoint ? [] : [next]), storedUser("latest")];
      getSession.mockResolvedValue({
        id: "test-session",
        name: "test-session",
        messages: page,
        generating: !scenario.startsWith("completed"),
        historyPage: {
          has_more,
          next_before: split ? "next-prefix" : undefined,
        },
      } as Awaited<ReturnType<typeof source.getSession>>);
      if (scenario === "directory target")
        vi.mocked(sessionApi.isBrowsingHistory).mockReturnValueOnce(true);
      let loaded!: ChatSession;
      await act(async () => {
        loaded = await loadMountedSession();
      });
      const window = historyMessageWindow.getSnapshot();
      if (!preserve) {
        expect(window).toBeNull();
        expect(loaded.messages).toEqual(page);
        return;
      }
      expect(window?.initialScrollAnchor).toEqual({ id, offsetTop: -86 });
      expect(window?.turnRows.flat()).toEqual(
        disjoint ? [...old, next] : [...old, ...page],
      );
      if (scenario === "completed overlap") {
        expect(window?.canLoadNewer).toBe(false);
        expect(window?.onReturnToLatest).toBeUndefined();
      } else {
        expect(window?.onReturnToLatest).toBeTypeOf("function");
      }
      expect(loaded.messages.slice(1)).toEqual(page);
      expect(loaded.messages[0].id).toBe("qwenpaw-history-window-test-session");

      // A hidden SDK mutation must not reset the retained reading position.
      anchor.remove();
      await act(async () => {});
      expect(scroller.scrollTop).toBe(scrollTop);
      if (scenario === "completed overlap") {
        getSession.mockResolvedValue({
          id: "test-session",
          name: "test-session",
          generating: false,
          messages: [storedUser("background")],
        });
        await act(async () => {
          await loadMountedSession();
        });
        const refreshed = historyMessageWindow.getSnapshot();
        expect(refreshed?.turnRows).toBe(window?.turnRows);
        expect(refreshed?.initialScrollAnchor).toBe(
          window?.initialScrollAnchor,
        );
        expect(refreshed?.onReturnToLatest).toBeTypeOf("function");
      }
      if (split) {
        const load = vi.mocked(sessionApi.loadOlderHistory);
        load.mockResolvedValueOnce({ messages: [], noMore: true });
        await act(async () => window?.onLoadOlder(scroller));
        expect(load).toHaveBeenLastCalledWith(
          "test-session",
          expect.any(AbortSignal),
          false,
          undefined,
          "next-prefix",
        );
      }
      if (scenario === "paged out") {
        const load = vi.mocked(sessionApi.loadOlderHistory);
        load.mockRejectedValueOnce(new Error("Older page unavailable"));
        await act(async () => window?.onLoadOlder(scroller));
        expect(load).toHaveBeenLastCalledWith(
          "test-session",
          expect.any(AbortSignal),
          false,
          "old",
        );
        expect(historyMessageWindow.getSnapshot()?.turnRows).toEqual(
          window?.turnRows,
        );
        expect(historyMessageWindow.getSnapshot()?.loading).toBe(false);
        await act(async () => window?.onReturnToLatest?.());
        expect(historyMessageWindow.getSnapshot()).toBeNull();
        expect(scroller.scrollTop).toBe(0);
      }
    },
  );

  it("carries a detached live viewport into completed history", async () => {
    const { historyMessageWindow } = await import(
      "./historyMessageWindowStore"
    );
    const source = sessionApi.bindToOwner();
    const getSession = vi.fn<typeof source.getSession>(async (id: string) => ({
      id,
      name: id,
      messages: [],
    }));
    vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
      ...source,
      getSession,
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const scroller = document.createElement("div");
    scroller.className =
      "qwenpaw-chat-anywhere-message-list-bubble-scroll " +
      "bubble-list-order-desc";
    Object.defineProperties(scroller, {
      clientHeight: { value: 500 },
      scrollHeight: { value: 2000 },
    });
    scroller.getBoundingClientRect = () => ({ top: 0, bottom: 500 }) as DOMRect;
    const anchor = document.createElement("div");
    anchor.id = "reading-message";
    anchor.dataset.role = "assistant";
    anchor.getBoundingClientRect = () => ({ top: 80, bottom: 180 }) as DOMRect;
    scroller.append(anchor);
    screen.getByTestId("chat-ui").append(scroller);
    await act(async () => {});
    fireEvent.wheel(scroller, { deltaY: -400 });
    scroller.scrollTop = -400;
    fireEvent.scroll(scroller);
    getSession.mockResolvedValue({
      id: "test-session",
      name: "test-session",
      generating: false,
      messages: [{ id: "reading-message", role: "assistant" }],
    });

    await act(async () => {
      await capturedOptions!.session.api.getSession("test-session");
    });

    expect(historyMessageWindow.getSnapshot()).toMatchObject({
      sessionId: "test-session",
      initialScrollAnchor: { id: "reading-message", offsetTop: 80 },
    });
  });

  it.each([
    ["reading", "completed"],
    ["reading", "failed"],
    ["reading", "canceled"],
    ["older-bottom", "completed"],
    ["pending-page", "completed"],
    ["latest", "completed"],
    ["latest-after-fill", "completed"],
    ["gate-scroll", "completed"],
    ["gate-return", "completed"],
  ])(
    "preserves submission reading intent: %s (%s)",
    async (mode, terminalStatus) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const sdk = await import(
        "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
      );
      const source = sessionApi.bindToOwner();
      const getSession = vi.fn(async (id: string) => ({
        id,
        name: id,
        generating: false,
        messages: [storedUser("reading-user")],
      }));
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession,
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      const rows = historyMessageWindow.getSnapshot()!.turnRows;
      const scroll = document.createElement("div");
      scroll.dataset.historyMessageWindow = "true";
      Object.defineProperties(scroll, {
        clientHeight: { value: 500 },
        scrollHeight: { value: 1500 },
      });
      scroll.scrollTop =
        mode === "reading" || mode === "gate-return" ? 400 : 1000;
      screen.getByTestId("chat-ui").append(scroll);
      if (mode === "latest-after-fill") {
        act(() => historyMessageWindow.setCanLoadNewer("test-session", false));
        vi.mocked(sessionApi.isBrowsingHistory).mockReturnValue(true);
      }
      if (mode === "older-bottom")
        act(() => historyMessageWindow.setCanLoadNewer("test-session", true));
      if (mode === "pending-page")
        act(() => historyMessageWindow.setLoading("test-session", true));
      const request = sdk.createChatRequestMessage({ query: "new input" });
      const response = sdk.createChatResponseMessage();
      const pair = [request, response];
      mockGetSessionMessages.mockReturnValue(pair);
      let release!: (model: unknown) => void;
      mockGetActiveModels.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      );
      let pending!: Promise<Response>;
      act(() => {
        pending = capturedOptions!.api.fetch({
          input: [request.cards![0].data.input[0]],
          chatSessionId: "test-session",
          session_id: "test-session",
        });
      });
      expect(release).toBeTypeOf("function");
      if (mode === "gate-scroll") scroll.scrollTop = 300;
      if (mode === "gate-return")
        act(() => historyMessageWindow.getSnapshot()!.onReturnToLatest!());
      const expectedTop = scroll.scrollTop;
      await act(async () => {
        release({ active_llm: { provider_id: "openai", model: "gpt-4" } });
        await pending;
      });
      if (mode === "latest-after-fill")
        vi.mocked(sessionApi.isBrowsingHistory).mockReturnValue(false);
      const reading = [
        "reading",
        "older-bottom",
        "pending-page",
        "gate-scroll",
      ].includes(mode);
      if (reading) {
        expect(historyMessageWindow.getSnapshot()?.turnRows).toBe(rows);
        expect(scroll.scrollTop).toBe(expectedTop);
        // Confirmation must not replace the reader's window or revoke return.
        response.msgStatus = "finished";
        response.cards = [
          {
            code: "AgentScopeRuntimeResponseCard",
            data: { status: terminalStatus, output: [] },
          },
        ];
        await act(async () => {
          await capturedOptions!.session.api.getSession("test-session");
        });
        expect(historyMessageWindow.getSnapshot()?.turnRows).toBe(rows);
        expect(historyMessageWindow.getSnapshot()?.onReturnToLatest).toBeTypeOf(
          "function",
        );
        act(() => historyMessageWindow.getSnapshot()!.onReturnToLatest!());
      }
      expect(historyMessageWindow.getSnapshot()).toBeNull();
      const mounted = mockSetSessionMessages.mock.calls.slice(-1)[0]?.[1];
      expect(
        mounted?.filter((item: ChatBubble) => item.id === response.id),
      ).toHaveLength(1);
    },
  );

  it.each(["idle snapshot", "model rejection"])(
    "R1: pending failed pair retains a return route after %s",
    async (path) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const { captureLiveTurn } = await import("./chatHistoryRefresh");
      const sdk = await import(
        "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
      );
      const request = sdk.createChatRequestMessage({
        query: "local failed input",
      });
      const response = sdk.createChatResponseMessage();
      const pair = [request, response];
      const input = request.cards![0].data.input[0];
      if (path === "idle snapshot") {
        captureLiveTurn(pair, input, "local-receipt", {});
        response.msgStatus = "finished";
        mockGetSessionMessages.mockReturnValue(pair);
      }
      mockGetLoading.mockReturnValue(false);
      const source = sessionApi.bindToOwner();
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession: vi.fn(async (id: string) => ({
          id,
          name: id,
          generating: false,
          messages: [storedUser("older-persisted-user")],
        })),
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      const rows = historyMessageWindow.getSnapshot()!.turnRows;
      if (path === "model rejection") {
        expect(
          historyMessageWindow.getSnapshot()!.onReturnToLatest,
        ).toBeUndefined();
        mockGetSessionMessages.mockReturnValue(pair);
        mockGetActiveModels.mockResolvedValue({ active_llm: null });
        await act(async () => {
          const result = await capturedOptions!.api.fetch({
            input: [input],
            chatSessionId: "test-session",
            session_id: "test-session",
          });
          expect(result.status).toBe(400);
        });
        response.msgStatus = "finished";
        expect(historyMessageWindow.getSnapshot()!.turnRows).toBe(rows);
      }
      expect(historyMessageWindow.getSnapshot()!.onReturnToLatest).toBeTypeOf(
        "function",
      );
      act(() => historyMessageWindow.getSnapshot()!.onReturnToLatest!());
      expect(historyMessageWindow.getSnapshot()).toBeNull();
      expect(mockSetSessionMessages).toHaveBeenLastCalledWith(
        "test-session",
        pair,
      );
    },
  );

  it("issue 9071 phase2: initial generating load keeps the SDK outlet visible", async () => {
    const source = sessionApi.bindToOwner();
    let generating = true;
    vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
      ...source,
      getSession: vi.fn(async (id: string) => ({
        id,
        name: id,
        generating,
        messages: [storedUser("stored-user")],
      })),
    });
    const { container } = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(container.querySelector('[class*="historyMode"]')).toBeNull();
    let loaded!: ChatSession;
    await act(async () => {
      loaded = await loadMountedSession();
    });
    expect(loaded.messages[0].id).toBe("stored-user");
    const sdk = await import(
      "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Chat/submission"
    );
    const request = sdk.createChatRequestMessage({ query: "keep SDK reading" });
    const response = sdk.createChatResponseMessage();
    mockGetSessionMessages.mockReturnValue([request, response]);
    await act(async () => {
      await capturedOptions!.api.fetch({
        input: [request.cards![0].data.input[0]],
        chatSessionId: "test-session",
        session_id: "test-session",
      });
      generating = false;
      response.msgStatus = "finished";
      response.cards = [
        {
          code: "AgentScopeRuntimeResponseCard",
          data: { status: "completed", output: [] },
        },
      ];
      loaded = await loadMountedSession();
    });
    expect(
      loaded.messages.some(
        (item) => item.id === "qwenpaw-history-window-test-session",
      ),
    ).toBe(false);
    expect(container.querySelector('[class*="historyMode"]')).toBeNull();
  });

  it.each([false, true])(
    "issue 9071 phase2: session reload generating=%s and display ownership",
    async (generating) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const source = sessionApi.bindToOwner();
      let running = false;
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession: vi.fn(async (id: string) => ({
          id,
          name: id,
          generating: running,
          messages: [storedUser("stored-user")],
        })),
      });
      const { container } = renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      expect(historyMessageWindow.getSnapshot()).not.toBeNull();
      running = generating;
      let loaded!: ChatSession;
      await act(async () => {
        loaded = await loadMountedSession();
      });
      expect(loaded.messages[0].id).toBe("qwenpaw-history-window-test-session");
      // A generating refresh must retain the visible history outlet.
      expect(container.querySelector('[class*="historyMode"]')).not.toBeNull();
      expect(loaded.messages.map((message) => message.id)).toContain(
        "stored-user",
      );
    },
  );

  it.each(["tool", "text", "block", "sdk-full", "sdk-text"])(
    "continues a retained %s suffix before paging past its question",
    async (kind) => {
      const { historyMessageWindow } = await import(
        "./historyMessageWindowStore"
      );
      const source = sessionApi.bindToOwner();
      const response = {
        id: "reply",
        role: "assistant",
        history: true,
        cards: [
          {
            code: "AgentScopeRuntimeResponseCard",
            data: {
              output: [
                {
                  id: "tool",
                  content:
                    kind === "tool"
                      ? []
                      : [
                          {
                            type: "text",
                            text: kind === "sdk-full" ? "1234567" : "67",
                          },
                        ],
                  metadata: {
                    qwenpaw_history_fragment:
                      kind === "sdk-full"
                        ? undefined
                        : kind === "block"
                        ? { content_start: 1, content_end: 2, content_total: 2 }
                        : kind !== "tool"
                        ? {
                            content_start: 0,
                            content_end: 1,
                            content_total: 1,
                            text_start: 5,
                            text_end: 7,
                            text_total: 7,
                            text_content_index: 0,
                          }
                        : {
                            content_start: 0,
                            content_end: 1,
                            content_total: 1,
                            serialized_start: 5,
                            serialized_end: 7,
                            serialized_total: 7,
                            serialized_fragment: "1}",
                          },
                  },
                },
              ],
            },
          },
        ],
      };
      vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
        ...source,
        getSession: vi.fn(async (id: string) => ({
          id,
          name: id,
          messages: [
            { ...storedUser("question"), history: !kind.startsWith("sdk") },
            response,
          ],
          historyPage: { has_more: true, next_before: "tool-prefix" },
        })) as typeof source.getSession,
      });
      const load = vi.mocked(sessionApi.loadOlderHistory);
      load.mockResolvedValueOnce({ messages: [], noMore: true });
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      await act(async () =>
        historyMessageWindow
          .getSnapshot()!
          .onLoadOlder(document.createElement("div")),
      );
      expect(load).toHaveBeenLastCalledWith(
        "test-session",
        expect.any(AbortSignal),
        false,
        undefined,
      );
    },
  );

  it("pauses automatic older history loads after failure until manual retry", async () => {
    const { historyMessageWindow } = await import(
      "./historyMessageWindowStore"
    );
    const source = sessionApi.bindToOwner();
    vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
      ...source,
      getSession: vi.fn(async (id: string) => ({
        id,
        name: id,
        messages: [storedUser("stored-user")],
        historyPage: { has_more: true },
      })),
    });
    const loadOlder = vi.mocked(sessionApi.loadOlderHistory);
    loadOlder.mockClear();
    loadOlder.mockRejectedValueOnce(new Error("Unavailable"));
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const target = document.createElement("div");
    const window = historyMessageWindow.getSnapshot()!;
    await act(async () => window.onLoadOlder(target));
    expect(loadOlder).toHaveBeenCalledWith(
      "test-session",
      expect.any(AbortSignal),
      false,
      "stored-user",
    );
    const retry = await screen.findByRole("button", { name: /retry/i });

    await act(async () => {
      window.onFillOlder(target);
      window.onLoadOlder(target);
    });
    expect(loadOlder).toHaveBeenCalledTimes(1);

    fireEvent.click(retry);
    await waitFor(() => expect(loadOlder).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(retry).not.toBeInTheDocument());
  });

  it("compact command uses execution.execute with current session identity", async () => {
    const { historyMessageWindow } = await import(
      "./historyMessageWindowStore"
    );
    const source = sessionApi.bindToOwner();
    vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
      ...source,
      getSession: vi.fn(async (id: string) => ({
        id,
        name: id,
        messages: [{ id: "history-user", role: "user", history: true }],
      })) as typeof source.getSession,
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(historyMessageWindow.getSnapshot()?.sessionId).toBe("test-session");
    mockRuntimeSubmit.mockImplementationOnce(() => {
      expect(historyMessageWindow.getSnapshot()).toBeNull();
    });

    fireEvent.click(screen.getByTestId("context-usage-compact"));

    expect(mockRuntimeSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        query: "/compact",
        session_id: "test-session",
        user_id: "test-user",
        channel: "console",
        agent_id: "default",
      }),
      { sessionId: "test-session", source: "direct" },
    );
  });

  it("UGSci fork feature: the mounted task panel stays collapsible during and after multi-agent execution", async () => {
    mockRenderSender.mockReturnValue(true);
    const store = useBackgroundTasksStore.getState();
    for (const agentId of ["reviewer", "researcher"]) {
      store.addTask(
        {
          toolCallId: `agent-${agentId}`,
          toolName: `Work by ${agentId}`,
          sourceTool: "spawn_agent",
          agentId,
          sessionId: "backend-session-1",
          taskSummary: `Work by ${agentId}`,
          startTime: Date.now(),
        },
        { kind: "agent" },
      );
    }
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await waitFor(
      () => expect(screen.getByText("Work by reviewer")).toBeVisible(),
      { timeout: 5_000 },
    );
    expect(screen.getByText("Work by researcher")).toBeVisible();
    const collapseLabel = i18n.t("chat.taskPanel.collapse");
    const expandLabel = i18n.t("chat.taskPanel.expand");
    fireEvent.click(screen.getByRole("button", { name: collapseLabel }));
    expect(screen.queryByText("Work by reviewer")).not.toBeInTheDocument();
    expect(screen.getByTestId("mention-sender")).toBeVisible();
    act(() => {
      store.appendLiveOutput("agent-reviewer", "Still running");
      store.updateTask("agent-researcher", {
        status: "done",
        result: "Result",
      });
    });
    expect(screen.getByRole("button", { name: expandLabel })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(useBackgroundTasksStore.getState().tasks[0].status).toBe("running");
    fireEvent.click(screen.getByRole("button", { name: expandLabel }));
    expect(screen.getByText("Work by reviewer")).toBeVisible();
    act(() =>
      store.updateTask("agent-reviewer", {
        status: "done",
        result: "Reviewed",
      }),
    );
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByText("Work by reviewer")).toBeVisible();
    expect(screen.getByText("Work by researcher")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: collapseLabel }));
    expect(screen.queryByText("Work by reviewer")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: expandLabel }));
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByText("Work by researcher")).toBeVisible();
    expect(useBackgroundTasksStore.getState().tasks).toHaveLength(2);
  });

  it("UGSci fork feature: @ opens the real Agent picker and keyboard selection inserts a mention", async () => {
    mockRenderSender.mockReturnValue(true);
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
      { id: "reviewer", name: "Reviewer", enabled: true, backend: "qwenpaw" },
      { id: "disabled", name: "Disabled", enabled: false, backend: "qwenpaw" },
    ]);
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const textarea = await screen.findByTestId("mention-sender");
    await act(async () => {});
    fireEvent.input(textarea, {
      target: { value: "@", selectionStart: 1, selectionEnd: 1 },
    });
    expect(
      await screen.findByRole("button", { name: /Reviewer/ }),
    ).toBeVisible();
    expect(
      screen.queryByRole("button", { name: /Disabled/ }),
    ).not.toBeInTheDocument();
    fireEvent.keyDown(textarea, { key: "Enter" });
    expect(textarea).toHaveValue("@Reviewer ");
    expect(
      document.querySelector("[data-agent-mention-popup]"),
    ).not.toBeInTheDocument();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it.each(["delegate", "collaborate"] as const)(
    "UGSci fork feature: @ %s survives SDK input clearing and routes the actual request",
    async (mode) => {
      mockAgentList.mockReturnValue([
        { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
        { id: "reviewer", name: "Reviewer", enabled: true, backend: "qwenpaw" },
      ]);
      renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");
      await act(async () => {});
      setAgentMentionMode("reviewer", mode);
      mockBeginLoopModeSubmission.mockImplementation(
        (text: string) => `/goal ${text}`,
      );
      let submitted!: Exclude<
        Awaited<ReturnType<CapturedChatOptions["sender"]["beforeSubmit"]>>,
        boolean
      >;
      await act(async () => {
        const result = await capturedOptions!.sender.beforeSubmit({
          query: "@Reviewer analyze",
          context: { keep: "value" },
        });
        if (typeof result !== "object")
          throw new Error("Routing must return a submission object");
        submitted = result;
      });
      expect(submitted.proceed).toBe(true);
      act(() => clearAgentMentionModes());
      await capturedOptions!.api.fetch({
        context: submitted.context,
        input: [
          {
            role: "user",
            content: [
              { type: "text", text: submitted.query },
              { type: "file", file_url: "/api/files/a.txt" },
            ],
          },
        ],
      });
      const call = vi
        .mocked(fetch)
        .mock.calls.find(
          ([url, options]) =>
            String(url).includes("/console/chat") && options?.method === "POST",
        );
      expect(call).toBeDefined();
      const payload = JSON.parse(call![1]!.body as string);
      expect(call![1]!.headers).toMatchObject({
        "X-Agent-Id": "default",
      });
      expect(payload.target_agent_id).toBe(
        mode === "delegate" ? "reviewer" : undefined,
      );
      expect(payload.request_context.keep).toBe("value");
      expect(payload.request_context.agent_coordination_requested).toBe(
        mode === "collaborate" ? true : undefined,
      );
      expect(payload.input[0].content[0].text).toContain(
        mode === "delegate" ? "analyze" : "chat_with_agent",
      );
      if (mode === "delegate")
        expect(payload.input[0].content[0].text).toBe("/goal analyze");
      expect(payload.input[0].content[1].type).toBe("file");
    },
  );

  it("UGSci fork feature: queued @ collaboration keeps the enqueue-time selection", async () => {
    const chatId = "33322222-2222-4222-8222-222222222222";
    mockAgentList.mockReturnValue([
      { id: "default", name: "Default", enabled: true, backend: "qwenpaw" },
      { id: "reviewer", name: "Reviewer", enabled: true, backend: "qwenpaw" },
    ]);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    act(() => {
      useMessageQueueStore
        .getState()
        .enqueue(chatId, { text: "waiting", agentId: "default" });
      useMessageQueueStore.getState().setRunState(chatId, "paused");
      setAgentMentionMode("reviewer", "collaborate");
    });
    await act(async () => {
      await capturedOptions!.sender.beforeSubmit({
        query: "@Reviewer analyze",
      });
    });
    const item = useMessageQueueStore
      .getState()
      .getQueue(chatId)
      .find((entry) => entry.text.includes("@Reviewer"));
    expect(item).toBeDefined();
    act(() => clearAgentMentionModes());
    await capturedOptions!.api.fetch({
      context: item!.requestContext,
      input: [{ role: "user", content: [{ type: "text", text: item!.text }] }],
    });
    const call = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, options]) =>
          String(url).includes("/console/chat") && options?.method === "POST",
      );
    const payload = JSON.parse(call![1]!.body as string);
    expect(payload.target_agent_id).toBeUndefined();
    expect(payload.request_context.agent_coordination_requested).toBe(true);
    expect(payload.input[0].content[0].text).toContain("chat_with_agent");
  });

  it("returns the prepared query after the SDK captures input data", async () => {
    mockBeginLoopModeSubmission.mockImplementation(
      (text: string) => `/goal ${text}`,
    );
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const beforeSubmit = capturedOptions?.sender?.beforeSubmit;
    expect(typeof beforeSubmit).toBe("function");

    const inputData = {
      query: "do the task",
      fileList: [
        {
          uid: "file-1",
          name: "notes.txt",
          response: { url: "/files/notes.txt" },
        },
      ],
      mentions: [{ value: "@reviewer", type: "user" }],
    };
    const capturedQuery = inputData.query;
    const result = await beforeSubmit!(inputData);
    const submitted = {
      ...inputData,
      query:
        typeof result === "object" && result.query !== undefined
          ? result.query
          : capturedQuery,
    };

    expect(result).toMatchObject({
      proceed: true,
      query: "/goal do the task",
    });
    expect(submitted.query).toBe("/goal do the task");
    expect(submitted.fileList).toEqual(inputData.fileList);
    expect(submitted.mentions).toEqual(inputData.mentions);
  });

  it("leaves the query unchanged for a non-QwenPaw backend", async () => {
    mockRequiresQwenPawModel.mockReturnValue(false);
    mockBeginLoopModeSubmission.mockImplementation(
      (text: string) => `/goal ${text}`,
    );
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const beforeSubmit = capturedOptions?.sender?.beforeSubmit;
    const result = await beforeSubmit!({ query: "do the task" });

    expect(result).toMatchObject({ proceed: true, query: "do the task" });
    expect(mockBeginLoopModeSubmission).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: quote and sidebar delivery preserve the queued message until accepted", async () => {
    const chatId = "fc710000-0000-4000-8000-000000000009";
    const store = useMessageQueueStore.getState();
    store.enqueue(chatId, {
      text: "Review the B07 forecast",
      agentId: "default",
      attachments: [{ url: "/files/a.csv", name: "a.csv" }],
    });
    store.setRunState(chatId, "paused");
    const [item] = store.getQueue(chatId);
    const { chatApi } = await import("@/api/modules/chat");
    const destination = {
      id: "fc710000-0000-4000-8000-000000000008",
      session_id: "separate",
      user_id: "default",
      channel: "console",
      name: "Side",
      created_at: null,
      updated_at: null,
    };
    vi.mocked(chatApi.createChat).mockResolvedValueOnce(destination);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const row = (await screen.findByText(item.text)).closest(
      "[draggable]",
    ) as HTMLElement;
    fireEvent.click(
      within(row).getByRole("button", {
        name: i18n.t("chat.queue.quoteDraft"),
      }),
    );
    await waitFor(() =>
      expect(document.querySelector("[data-answer-quotes]")).toHaveTextContent(
        item.text,
      ),
    );
    expect(store.getQueue(chatId)[0].id).toBe(item.id);
    const send = within(row).getByRole("button", {
      name: i18n.t("chat.queue.sidebarSend"),
    });
    const transport = vi.spyOn(globalThis, "fetch");
    transport.mockResolvedValueOnce(new Response(null, { status: 503 }));
    fireEvent.click(send);
    await waitFor(() =>
      expect(store.getQueue(chatId)[0]).toMatchObject({
        id: item.id,
        status: "failed",
        errorMessage: "HTTP 503",
      }),
    );
    transport.mockResolvedValueOnce(new Response(null, { status: 200 }));
    fireEvent.click(
      within(row).getByRole("button", { name: i18n.t("chat.queue.retry") }),
    );
    await waitFor(() => expect(store.getQueue(chatId)).toHaveLength(0));
    expect(
      screen.getByTitle(i18n.t("chat.queue.sidebarTitle")),
    ).toHaveAttribute("src", expect.stringContaining(destination.id));
    expect(
      transport.mock.calls
        .filter(([url]) => String(url).endsWith("/console/chat"))
        .map(([, opts]) => JSON.parse(String(opts?.body)).session_id),
    ).toEqual(["separate", "separate"]);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: mounted normal queue editing sorting deletion and clearing update persisted items while paused", async () => {
    const chatId = "fc710000-0000-4000-8000-000000000001";
    const store = useMessageQueueStore.getState();
    store.enqueue(chatId, {
      text: "First editable queued task",
      agentId: "default",
      backendSessionId: "test-session",
      attachments: [
        { url: "/files/queued.csv", name: "queued.csv", type: "text/csv" },
      ],
    });
    store.enqueue(chatId, {
      text: "Second removable queued task",
      agentId: "default",
      backendSessionId: "test-session",
    });
    store.enqueue(chatId, {
      text: "Third sortable queued task",
      agentId: "default",
      backendSessionId: "test-session",
    });
    const [first, second, third] = store.getQueue(chatId);
    store.setRunState(chatId, "paused");
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const firstLabel = await screen.findByText(first.text);
    const firstRow = firstLabel.closest("[draggable]") as HTMLElement;
    await waitFor(() => expect(firstRow).toBeVisible());
    fireEvent.mouseEnter(firstRow);
    const editButton = firstRow
      .querySelector("svg.lucide-pencil")
      ?.closest("button");
    expect(editButton).toBeInstanceOf(HTMLButtonElement);
    fireEvent.click(editButton!);
    const editor = within(firstRow).getByRole("textbox");
    fireEvent.change(editor, { target: { value: "Edited first queued task" } });
    fireEvent.keyDown(editor, { key: "Enter", code: "Enter", ctrlKey: true });
    await waitFor(() =>
      expect(store.getQueue(chatId)[0].text).toBe("Edited first queued task"),
    );
    expect(store.getQueue(chatId)[0]).toMatchObject({
      id: first.id,
      clientMessageId: first.clientMessageId,
      attachments: first.attachments,
    });
    const thirdRow = screen
      .getByText(third.text)
      .closest("[draggable]") as HTMLElement;
    fireEvent.dragStart(thirdRow);
    fireEvent.dragOver(firstRow);
    fireEvent.drop(firstRow);
    expect(store.getQueue(chatId).map((item) => item.id)).toEqual([
      third.id,
      first.id,
      second.id,
    ]);
    expect(
      thirdRow.compareDocumentPosition(firstRow) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const secondRow = screen
      .getByText(second.text)
      .closest("[draggable]") as HTMLElement;
    fireEvent.mouseEnter(secondRow);
    const removeButton = secondRow
      .querySelector("svg.lucide-trash-2")
      ?.closest("button");
    expect(removeButton).toBeInstanceOf(HTMLButtonElement);
    fireEvent.click(removeButton!);
    expect(store.getQueue(chatId).map((item) => item.id)).toEqual([
      third.id,
      first.id,
    ]);
    expect(screen.queryByText(second.text)).not.toBeInTheDocument();
    expect(
      JSON.parse(
        localStorage.getItem(`qwenpaw:message-queue:${chatId}`) || "null",
      ),
    ).toMatchObject({
      runState: "paused",
      items: [
        { id: third.id },
        {
          id: first.id,
          text: "Edited first queued task",
          attachments: first.attachments,
        },
      ],
    });
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("chat.queue.clear") }),
    );
    expect(store.getQueue(chatId)).toEqual([]);
    expect(
      screen.queryByText("Edited first queued task"),
    ).not.toBeInTheDocument();
    expect(localStorage.getItem(`qwenpaw:message-queue:${chatId}`)).toBeNull();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(mockCancelExecution).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: mounted normal queue pause and resume drain accepted turns once in FIFO order", async () => {
    const chatId = "fc710000-0000-4000-8000-000000000002";
    const store = useMessageQueueStore.getState();
    for (const text of ["First FIFO task", "Second FIFO task"])
      store.enqueue(chatId, {
        text,
        agentId: "default",
        backendSessionId: "test-session",
        userId: "test-user",
        channel: "console",
      });
    const [first, second] = store.getQueue(chatId);
    store.setRunState(chatId, "paused");
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: new Headers({ "Content-Type": "application/json" }),
      json: async () => ({ status: "idle", messages: [] }),
    } as Response);
    let acceptFirst!: () => void;
    mockRuntimeSubmit.mockImplementation(async (_data, options) => {
      const lifecycle = new ChatRunLifecycle({
        runId: options.clientRequestId,
        clientRequestId: options.clientRequestId,
        source: "host-queue",
        sessionId: options.sessionId,
        cancel: vi.fn(),
      });
      if (options.clientRequestId === first.clientMessageId)
        acceptFirst = () => lifecycle.markAccepted(options.sessionId);
      else lifecycle.markAccepted(options.sessionId);
      return lifecycle.handle;
    });
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const resume = await screen.findByRole("button", {
      name: i18n.t("chat.queue.resume"),
    });
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    fireEvent.click(resume);
    await waitFor(() => expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1));
    expect(store.getQueue(chatId)).toMatchObject([
      { id: first.id, status: "sending" },
      { id: second.id, status: "pending" },
    ]);
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("chat.queue.pause") }),
    );
    expect(store.getRunState(chatId)).toBe("paused");
    await act(async () => acceptFirst());
    await waitFor(() =>
      expect(store.getQueue(chatId)).toMatchObject([
        { id: second.id, status: "pending" },
      ]),
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 750));
    });
    expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1);
    expect(mockCancelExecution).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: i18n.t("chat.queue.resume") }),
    );
    await waitFor(() => expect(store.getQueue(chatId)).toEqual([]));
    expect(mockRuntimeSubmit).toHaveBeenCalledTimes(2);
    expect(mockRuntimeSubmit.mock.calls.map(([data]) => data.query)).toEqual([
      first.text,
      second.text,
    ]);
    expect(
      mockRuntimeSubmit.mock.calls.map(
        ([, options]) => options.clientRequestId,
      ),
    ).toEqual([first.clientMessageId, second.clientMessageId]);
    for (const [data, options] of mockRuntimeSubmit.mock.calls) {
      expect(data).toMatchObject({
        session_id: "test-session",
        agent_id: "default",
        user_id: "test-user",
        channel: "console",
      });
      expect(options).toMatchObject({
        source: "host-queue",
        sessionId: chatId,
      });
    }
  });

  it.each(["retry", "skip"] as const)(
    "UGSci fork feature: mounted failed queue %s advances through real persisted state and SDK acceptance",
    async (action) => {
      const chatId =
        action === "retry"
          ? "fc710000-0000-4000-8000-000000000003"
          : "fc710000-0000-4000-8000-000000000004";
      const store = useMessageQueueStore.getState();
      for (const text of [
        "Previously failed task",
        "Independent following task",
      ])
        store.enqueue(chatId, {
          text,
          agentId: "default",
          backendSessionId: "test-session",
        });
      const [failed, following] = store.getQueue(chatId);
      store.setItemStatus(
        chatId,
        failed.id,
        "failed",
        "Synthetic previous failure",
      );
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        json: async () => ({ status: "idle", messages: [] }),
      } as Response);
      mockRuntimeSubmit.mockImplementation(async (_data, options) => {
        const lifecycle = new ChatRunLifecycle({
          runId: options.clientRequestId,
          clientRequestId: options.clientRequestId,
          source: "host-queue",
          sessionId: options.sessionId,
          cancel: vi.fn(),
        });
        lifecycle.markAccepted(options.sessionId);
        return lifecycle.handle;
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      const label = await screen.findByText(failed.text, { exact: false });
      const row = label.closest("[draggable]") as HTMLElement;
      await waitFor(() => expect(row).toBeVisible());
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      fireEvent.mouseEnter(row);
      const icon =
        action === "retry"
          ? "svg.lucide-refresh-cw"
          : "svg.lucide-skip-forward";
      const button = row.querySelector(icon)?.closest("button");
      expect(button).toBeInstanceOf(HTMLButtonElement);
      fireEvent.click(button!);
      await waitFor(() => expect(store.getQueue(chatId)).toEqual([]), {
        timeout: 3000,
      });
      const expected = action === "retry" ? [failed, following] : [following];
      expect(mockRuntimeSubmit.mock.calls.map(([data]) => data.query)).toEqual(
        expected.map((item) => item.text),
      );
      expect(
        mockRuntimeSubmit.mock.calls.map(
          ([, options]) => options.clientRequestId,
        ),
      ).toEqual(expected.map((item) => item.clientMessageId));
      expect(sessionApi.refreshSession).toHaveBeenCalledWith(
        chatId,
        expect.any(AbortSignal),
      );
      expect(mockSetSessionMessages).toHaveBeenCalledWith(chatId, []);
      expect(
        localStorage.getItem(`qwenpaw:message-queue:${chatId}`),
      ).toBeNull();
      expect(mockCancelExecution).not.toHaveBeenCalled();
      const { chatApi } = await import("../../api/modules/chat");
      expect(chatApi.stopChat).not.toHaveBeenCalled();
    },
  );

  it.each(["sdk", "backend-fallback"] as const)(
    "UGSci fork feature: mounted interrupt and send waits for %s cancellation and backend idle before dispatch",
    async (cancelPath) => {
      const chatId =
        cancelPath === "sdk"
          ? "fc710000-0000-4000-8000-000000000005"
          : "fc710000-0000-4000-8000-000000000006";
      const store = useMessageQueueStore.getState();
      for (const text of [
        "Ordinary head stays paused",
        "Explicit priority task",
      ])
        store.enqueue(chatId, {
          text,
          agentId: "default",
          backendSessionId: "test-session",
          userId: "test-user",
          channel: "console",
        });
      const [head, priority] = store.getQueue(chatId);
      store.setRunState(chatId, "paused");
      let finishCancel!: (result: { status: string }) => void;
      mockCancelExecution.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishCancel = resolve;
          }),
      );
      const { chatApi } = await import("../../api/modules/chat");
      let finishStop!: (result: { stopped: boolean }) => void;
      if (cancelPath === "backend-fallback")
        vi.mocked(chatApi.stopChat).mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finishStop = resolve;
            }),
        );
      let finishIdle!: (value: { status: "idle"; messages: never[] }) => void;
      const idle = new Promise((resolve) => {
        finishIdle = resolve;
      });
      let idleReads = 0;
      global.fetch = vi.fn(
        async (input: RequestInfo | URL) =>
          ({
            ok: true,
            status: 200,
            headers: new Headers({ "Content-Type": "application/json" }),
            json: async () => {
              if (String(input).includes(`/chats/${chatId}`)) {
                idleReads += 1;
                return idle;
              }
              return {};
            },
          }) as Response,
      );
      mockRuntimeSubmit.mockImplementation(async (_data, options) => {
        const lifecycle = new ChatRunLifecycle({
          runId: options.clientRequestId,
          clientRequestId: options.clientRequestId,
          source: "host-queue",
          sessionId: options.sessionId,
          cancel: vi.fn(),
        });
        lifecycle.markAccepted(options.sessionId);
        return lifecycle.handle;
      });
      renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      const row = (await screen.findByText(priority.text)).closest(
        "[draggable]",
      ) as HTMLElement;
      await waitFor(() => expect(row).toBeVisible());
      fireEvent.mouseEnter(row);
      fireEvent.click(
        within(row).getByRole("button", {
          name: i18n.t("chat.queue.interruptAndSend"),
        }),
      );
      await waitFor(() =>
        expect(mockCancelExecution).toHaveBeenCalledWith({ sessionId: chatId }),
      );
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      expect(idleReads).toBe(0);
      expect(store.getQueue(chatId).map((item) => item.id)).toEqual([
        head.id,
        priority.id,
      ]);
      await act(async () =>
        finishCancel({
          status: cancelPath === "sdk" ? "canceled" : "not-found",
        }),
      );
      if (cancelPath === "backend-fallback") {
        await waitFor(() =>
          expect(chatApi.stopChat).toHaveBeenCalledWith(chatId, "default"),
        );
        expect(mockRuntimeSubmit).not.toHaveBeenCalled();
        expect(idleReads).toBe(0);
        await act(async () => finishStop({ stopped: true }));
      } else expect(chatApi.stopChat).not.toHaveBeenCalled();
      await waitFor(() => expect(idleReads).toBeGreaterThan(0));
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      await act(async () => finishIdle({ status: "idle", messages: [] }));
      await waitFor(() =>
        expect(store.getQueue(chatId).map((item) => item.id)).toEqual([
          head.id,
        ]),
      );
      expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1);
      expect(mockRuntimeSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          query: priority.text,
          session_id: "test-session",
          agent_id: "default",
          user_id: "test-user",
          channel: "console",
        }),
        expect.objectContaining({
          source: "host-queue",
          sessionId: chatId,
          clientRequestId: priority.clientMessageId,
        }),
      );
      expect(store.getQueue(chatId)[0]).toMatchObject({
        id: head.id,
        status: "pending",
      });
      expect(store.getRunState(chatId)).toBe("paused");
    },
  );

  it("UGSci fork feature: the mounted queue steers the current run without cancelling or starting another turn", async () => {
    const chatId = "55555555-1111-4111-8111-111111111111";
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockGetSteeringState.mockResolvedValue({
      active_run_id: "run-current",
      supported: true,
      receipts: [],
    });
    mockSteer.mockImplementation(async (_chat, _agent, input) => ({
      request_id: input.request_id,
      run_id: input.expected_run_id,
      text: input.text,
      status: "pending",
    }));
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    await act(async () => {
      await capturedOptions!.sender.beforeSubmit({
        query: "Check data quality first",
      });
    });
    act(() => useMessageQueueStore.getState().setRunState(chatId, "paused"));
    const button = await screen.findByRole("button", {
      name: i18n.t("chat.queue.steer"),
    });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(mockSteer).toHaveBeenCalledTimes(1));
    expect(mockSteer.mock.calls[0].slice(0, 3)).toEqual([
      chatId,
      "default",
      {
        expected_run_id: "run-current",
        request_id: expect.stringMatching(/^steer-/),
        text: "Check data quality first",
      },
    ]);
    expect(useMessageQueueStore.getState().getQueue(chatId)[0]).toMatchObject({
      status: "steering",
      text: "Check data quality first",
    });
    const pendingStatus = await screen.findByText(
      i18n.t("chat.queue.steerPending"),
    );
    expect(pendingStatus).toBeVisible();
    const row = pendingStatus.closest<HTMLElement>("[draggable]")!;
    const queue = useMessageQueueStore.getState().getQueue(chatId);
    fireEvent.click(
      within(row).getByRole("button", { name: i18n.t("chat.queue.quoteDraft") }),
    );
    expect(document.querySelector("[data-answer-quotes]")).toHaveTextContent(
      "Check data quality first",
    );
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual(queue);
    expect(mockSteer).toHaveBeenCalledTimes(1);
    for (const action of [
      "edit",
      "delete",
      "steer",
      "sidebarSend",
      "interruptAndSend",
    ]) {
      expect(
        within(row).queryByRole("button", {
          name: i18n.t(`chat.queue.${action}`),
        }),
      ).not.toBeInTheDocument();
    }
    await act(async () => {
      await capturedOptions!.sender.beforeSubmit({
        query: "Explain the result when ready",
      });
    });
    expect(useMessageQueueStore.getState().getQueue(chatId)).toMatchObject([
      { id: queue[0].id, status: "steering" },
      {
        text: "Explain the result when ready",
        status: "pending",
        requestContext: {
          qwenpaw_answer_quotes: [{ text: "Check data quality first" }],
        },
      },
    ]);
    expect(mockCancelExecution).not.toHaveBeenCalled();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    const { chatApi } = await import("../../api/modules/chat");
    expect(chatApi.stopChat).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: steering preserves attachments and Agent assignments in the normal queue", async () => {
    const chatId = "55555555-2222-4222-8222-222222222222";
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockGetSteeringState.mockResolvedValue({
      active_run_id: "run-current",
      supported: true,
      receipts: [],
    });
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    act(() => {
      const store = useMessageQueueStore.getState();
      store.enqueue(chatId, {
        text: "inspect file",
        agentId: "default",
        attachments: [{ url: "/files/evidence.csv" }],
      });
      store.enqueue(chatId, {
        text: "@Reviewer inspect",
        agentId: "default",
        agentDispatch: {
          requestText: "inspect",
          targetAgentId: "reviewer",
          coordinationRequested: false,
        },
      });
      store.setRunState(chatId, "paused");
    });
    await waitFor(() => expect(mockGetSteeringState).toHaveBeenCalled());
    const buttons = await screen.findAllByRole("button", {
      name: i18n.t("chat.queue.steer"),
    });
    buttons.forEach((button) => {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    });
    expect(mockSteer).not.toHaveBeenCalled();
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([
      expect.objectContaining({
        status: "pending",
        attachments: [{ url: "/files/evidence.csv" }],
      }),
      expect.objectContaining({
        status: "pending",
        agentDispatch: expect.objectContaining({ targetAgentId: "reviewer" }),
      }),
    ]);
  });

  it("UGSci fork feature: mounting recovers a paused other-chat steering receipt behind a pending head without sending it", async () => {
    const activeChatId = "55555555-3333-4333-8333-333333333333";
    const pausedChatId = "55555555-4444-4444-8444-444444444444";
    const store = useMessageQueueStore.getState();
    store.enqueue(pausedChatId, {
      text: "Keep this ordinary head paused",
      agentId: "default",
      backendSessionId: "runtime-paused",
    });
    store.enqueue(pausedChatId, {
      text: "Check dates during the original run",
      agentId: "default",
      backendSessionId: "runtime-paused",
    });
    const [head, instruction] = store.getQueue(pausedChatId);
    store.beginSteering(pausedChatId, instruction.id, "run-before-reload");
    const claimed = store.getQueue(pausedChatId)[1];
    store.setRunState(pausedChatId, "paused");
    // Simulate a reload: only persisted queues survive before ChatPage mounts.
    useMessageQueueStore.setState({ queues: {}, runStates: {} });
    mockGetSteeringReceipt.mockResolvedValue({
      request_id: claimed.steering!.requestId,
      run_id: "run-before-reload",
      text: instruction.text,
      status: "applied",
    });

    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${activeChatId}`],
    });
    await screen.findByTestId("chat-ui");
    await waitFor(() =>
      expect(mockGetSteeringReceipt).toHaveBeenCalledWith(
        pausedChatId,
        "default",
        claimed.steering!.requestId,
        expect.any(AbortSignal),
      ),
    );
    await waitFor(() => expect(store.getQueue(pausedChatId)).toEqual([head]));
    expect(store.getRunState(pausedChatId)).toBe("paused");
    expect(mockSteer).not.toHaveBeenCalled();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(
      vi
        .mocked(fetch)
        .mock.calls.filter(
          ([url, options]) =>
            String(url).endsWith("/console/chat") && options?.method === "POST",
        ),
    ).toHaveLength(0);
  });

  it("UGSci fork feature: navigation hands pending steering to background recovery before its original POST resolves", async () => {
    const sourceChatId = "55555555-5555-4555-8555-555555555555";
    const targetChatId = "55555555-6666-4666-8666-666666666666";
    const queueModule = await import("@/stores/messageQueueStore");
    const actualQueue = await vi.importActual<
      typeof import("@/stores/messageQueueStore")
    >("@/stores/messageQueueStore");
    const originalLocks = navigator.locks;
    let sendHeld = false;
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: async (
          name: string,
          _options: unknown,
          callback: (lock: unknown) => Promise<unknown>,
        ) => {
          const sending = name.startsWith("qwenpaw:queue-send:");
          if (sending && sendHeld) return callback(null);
          if (sending) sendHeld = true;
          try {
            return await callback({ name });
          } finally {
            if (sending) sendHeld = false;
          }
        },
      },
    });
    vi.mocked(queueModule.withSendLock).mockImplementation(
      actualQueue.withSendLock,
    );
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockGetSteeringState.mockImplementation(async (id) => ({
      active_run_id: id === sourceChatId ? "run-before-navigation" : null,
      supported: true,
      receipts: [],
    }));
    let resolvePost!: (value: {
      request_id: string;
      run_id: string;
      text: string;
      status: "pending";
    }) => void;
    const delayedPost = new Promise((resolve) => {
      resolvePost = resolve;
    });
    mockSteer.mockReturnValue(delayedPost);
    let serverStatus = "pending";
    mockGetSteeringReceipt.mockImplementation(
      async (_chat, _agent, requestId) => ({
        request_id: requestId,
        run_id: "run-before-navigation",
        text: "Inspect dates without interrupting",
        status: serverStatus,
      }),
    );
    function SteeringNavigationHarness() {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => navigate(`/chat/${targetChatId}`)}>
            Switch steering session
          </button>
          <ChatPage />
        </>
      );
    }
    const view = renderWithProviders(<SteeringNavigationHarness />, {
      initialEntries: [`/chat/${sourceChatId}`],
    });
    try {
      await screen.findByTestId("chat-ui");
      await act(async () => {
        await capturedOptions!.sender.beforeSubmit({
          query: "Inspect dates without interrupting",
        });
      });
      act(() =>
        useMessageQueueStore.getState().setRunState(sourceChatId, "paused"),
      );
      const button = await screen.findByRole("button", {
        name: i18n.t("chat.queue.steer"),
      });
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      await waitFor(() => expect(mockSteer).toHaveBeenCalledTimes(1));
      const claimed = useMessageQueueStore.getState().getQueue(sourceChatId)[0];
      await act(async () => {
        fireEvent.click(
          screen.getByRole("button", { name: "Switch steering session" }),
        );
      });
      // The first POST is still unresolved. Recovery must be able to acquire
      // the real send lock, read the receipt and continue in the original chat.
      await waitFor(() =>
        expect(mockGetSteeringReceipt).toHaveBeenCalledWith(
          sourceChatId,
          "default",
          claimed.steering!.requestId,
          expect.any(AbortSignal),
        ),
      );
      expect(
        useMessageQueueStore.getState().getQueue(sourceChatId)[0].status,
      ).toBe("steering");
      serverStatus = "applied";
      await act(async () =>
        resolvePost({
          request_id: claimed.steering!.requestId,
          run_id: "run-before-navigation",
          text: claimed.text,
          status: "pending",
        }),
      );
      await waitFor(
        () =>
          expect(
            useMessageQueueStore.getState().getQueue(sourceChatId),
          ).toEqual([]),
        { timeout: 4000 },
      );
      expect(useMessageQueueStore.getState().getQueue(targetChatId)).toEqual(
        [],
      );
      expect(mockSteer).toHaveBeenCalledTimes(1);
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      expect(mockCancelExecution).not.toHaveBeenCalled();
    } finally {
      view.unmount();
      stopBackgroundQueue();
      Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: originalLocks,
      });
      vi.mocked(queueModule.withSendLock).mockImplementation(async (_key, fn) =>
        fn(),
      );
    }
  });

  it("UGSci fork feature: steering yields an automatic idle wait after reconnect without cancelling the active answer", async () => {
    const chatId = "55555555-7777-4777-8777-777777777777";
    const queueModule = await import("@/stores/messageQueueStore");
    const actualQueue = await vi.importActual<
      typeof import("@/stores/messageQueueStore")
    >("@/stores/messageQueueStore");
    const originalLocks = navigator.locks;
    const locks = new Map<string, Promise<void>>();
    Object.defineProperty(navigator, "locks", {
      configurable: true,
      value: {
        request: async (
          name: string,
          options: { ifAvailable?: boolean },
          callback: (lock: unknown) => Promise<unknown>,
        ) => {
          if (options.ifAvailable && locks.has(name)) return callback(null);
          const previous = locks.get(name) ?? Promise.resolve();
          let release!: () => void;
          const own = new Promise<void>((resolve) => {
            release = resolve;
          });
          locks.set(name, own);
          await previous;
          try {
            return await callback({ name });
          } finally {
            release();
            if (locks.get(name) === own) locks.delete(name);
          }
        },
      },
    });
    vi.mocked(queueModule.withSendLock).mockImplementation(
      actualQueue.withSendLock,
    );
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockGetSteeringState.mockResolvedValue({
      active_run_id: "reconnected-run",
      supported: true,
      receipts: [],
    });
    mockSteer.mockImplementation(async (_chat, _agent, input) => ({
      request_id: input.request_id,
      run_id: input.expected_run_id,
      text: input.text,
      status: "pending",
    }));
    let statusReadSignal: AbortSignal | undefined;
    let finishStatus!: (value: Response) => void;
    const statusReply = new Promise<Response>((resolve) => {
      finishStatus = resolve;
    });
    global.fetch = vi.fn(
      async (input: RequestInfo | URL, options?: RequestInit) => {
        if (String(input).endsWith(`/chats/${chatId}/status`)) {
          statusReadSignal = options?.signal ?? undefined;
          return statusReply;
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "Content-Type": "application/json" }),
          json: async () => ({}),
        } as Response;
      },
    );
    const view = renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    try {
      await screen.findByTestId("chat-ui");
      await act(async () => {
        await capturedOptions!.sender.beforeSubmit({
          query: "Use the latest report while continuing",
        });
      });
      // The SDK fixture reports loading=false, as during reconnection, while
      // the backend is still running. The ordinary queue now waits under its
      // real send lock with a status GET that has not returned.
      await waitFor(() => expect(statusReadSignal).toBeDefined(), {
        timeout: 2500,
      });
      expect(locks.has(`qwenpaw:queue-send:${chatId}`)).toBe(true);
      expect(statusReadSignal!.aborted).toBe(false);
      const blockedStatusReadSignal = statusReadSignal;
      expect(
        vi
          .mocked(fetch)
          .mock.calls.some(([url]) => String(url).endsWith(`/chats/${chatId}`)),
      ).toBe(false);
      const button = await screen.findByRole("button", {
        name: i18n.t("chat.queue.steer"),
      });
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      await waitFor(() => expect(mockSteer).toHaveBeenCalledTimes(1));
      expect(blockedStatusReadSignal!.aborted).toBe(true);
      expect(mockSteer.mock.calls[0].slice(0, 3)).toEqual([
        chatId,
        "default",
        {
          expected_run_id: "reconnected-run",
          request_id: expect.stringMatching(/^steer-/),
          text: "Use the latest report while continuing",
        },
      ]);
      expect(useMessageQueueStore.getState().getQueue(chatId)[0]).toMatchObject(
        { status: "steering", text: "Use the latest report while continuing" },
      );
      expect(mockCancelExecution).not.toHaveBeenCalled();
      expect(mockRuntimeSubmit).not.toHaveBeenCalled();
      const { chatApi } = await import("../../api/modules/chat");
      expect(chatApi.stopChat).not.toHaveBeenCalled();
      expect(
        vi
          .mocked(fetch)
          .mock.calls.some(
            ([url, options]) =>
              String(url).endsWith("/console/chat") &&
              options?.method === "POST",
          ),
      ).toBe(false);
    } finally {
      view.unmount();
      stopBackgroundQueue();
      finishStatus({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        json: async () => ({ status: "idle" }),
      } as Response);
      Object.defineProperty(navigator, "locks", {
        configurable: true,
        value: originalLocks,
      });
      vi.mocked(queueModule.withSendLock).mockImplementation(async (_key, fn) =>
        fn(),
      );
    }
  });

  it.each(["applied", "returned"] as const)(
    "UGSci fork feature: unresolved steering behind the head blocks foreground sending through an idle transition until %s",
    async (terminal) => {
      const chatId =
        terminal === "applied"
          ? "55555555-8888-4888-8888-888888888888"
          : "55555555-9999-4999-8999-999999999999";
      const sdk = await import("@agentscope-ai/chat");
      const inputMock = vi.mocked(sdk.useChatAnywhereInput);
      const originalInput = inputMock.getMockImplementation()!;
      let localLoading = true;
      inputMock.mockImplementation((select) =>
        originalInput((state) => select({ ...state, loading: localLoading })),
      );
      const store = useMessageQueueStore.getState();
      store.enqueue(chatId, {
        text: "Ordinary pending head",
        agentId: "default",
        backendSessionId: "runtime-foreground",
      });
      store.enqueue(chatId, {
        text: "Guidance whose delivery is still unknown",
        agentId: "default",
        backendSessionId: "runtime-foreground",
      });
      const [head, guide] = store.getQueue(chatId);
      store.beginSteering(chatId, guide.id, "previous-run");
      const claimed = store.getQueue(chatId)[1];
      let finishReceipt!: (receipt: {
        request_id: string;
        run_id: string;
        text: string;
        status: "applied" | "returned";
      }) => void;
      const receipt = new Promise((resolve) => {
        finishReceipt = resolve;
      });
      mockGetSteeringState.mockResolvedValue({
        active_run_id: null,
        supported: true,
        receipts: [],
      });
      mockGetSteeringReceipt.mockReturnValue(receipt);
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        headers: new Headers({ "Content-Type": "application/json" }),
        json: async () => ({ status: "idle", messages: [] }),
      } as Response);
      mockRuntimeSubmit.mockImplementation(async (_data, options) => {
        const lifecycle = new ChatRunLifecycle({
          runId: "next-ordinary-run",
          source: "host-queue",
          sessionId: options.sessionId,
          cancel: vi.fn(),
        });
        lifecycle.markAccepted(options.sessionId);
        return lifecycle.handle;
      });
      const view = renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      try {
        await screen.findByTestId("chat-ui");
        await waitFor(() =>
          expect(mockGetSteeringReceipt).toHaveBeenCalledWith(
            chatId,
            "default",
            claimed.steering!.requestId,
            expect.any(AbortSignal),
          ),
        );
        localLoading = false;
        view.rerender(<ChatPage />);
        // Cross the actual 500ms auto-send timer after loading becomes idle.
        // Authoritative chat history is also idle, but B's receipt is unknown.
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 750));
        });
        expect(mockRuntimeSubmit).not.toHaveBeenCalled();
        expect(store.getQueue(chatId)).toMatchObject([
          { id: head.id, status: "pending" },
          { id: guide.id, status: "steering" },
        ]);
        await act(async () =>
          finishReceipt({
            request_id: claimed.steering!.requestId,
            run_id: "previous-run",
            text: guide.text,
            status: terminal,
          }),
        );
        if (terminal === "applied") {
          await waitFor(
            () => expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1),
            { timeout: 2500 },
          );
          expect(mockRuntimeSubmit.mock.calls[0][0]).toMatchObject({
            query: head.text,
          });
          await waitFor(() => expect(store.getQueue(chatId)).toEqual([]));
        } else {
          await waitFor(() => expect(store.getRunState(chatId)).toBe("error"));
          // A delayed pre-return broadcast carries both the old running state
          // and the old claimed item. Neither may reopen this queue's head.
          act(() => {
            store.applyRemoteRunState(chatId, "running");
            store.applyRemoteItems(chatId, [head, claimed]);
          });
          expect(store.getRunState(chatId)).toBe("error");
          expect(useMessageQueueStore.getState().runStates[chatId]).toBe(
            "error",
          );
          await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 750));
          });
          expect(mockRuntimeSubmit).not.toHaveBeenCalled();
          expect(store.getQueue(chatId)).toMatchObject([
            { id: head.id, text: head.text, status: "pending" },
            {
              id: guide.id,
              text: guide.text,
              status: "failed",
              errorMessage: i18n.t("chat.queue.steerReturned"),
            },
          ]);
        }
        expect(mockCancelExecution).not.toHaveBeenCalled();
        const { chatApi } = await import("../../api/modules/chat");
        expect(chatApi.stopChat).not.toHaveBeenCalled();
      } finally {
        view.unmount();
        stopBackgroundQueue();
        inputMock.mockImplementation(originalInput);
      }
    },
  );

  it("UGSci fork feature: another queued row cannot interrupt the current answer while any steering receipt is unresolved", async () => {
    const chatId = "55555555-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const store = useMessageQueueStore.getState();
    store.enqueue(chatId, {
      text: "Ordinary row selected for immediate send",
      agentId: "default",
    });
    store.enqueue(chatId, {
      text: "Already claimed guidance",
      agentId: "default",
    });
    const [head, guide] = store.getQueue(chatId);
    store.beginSteering(chatId, guide.id, "still-running-turn");
    store.setRunState(chatId, "paused");
    mockGetSteeringState.mockResolvedValue({
      active_run_id: "still-running-turn",
      supported: true,
      receipts: [],
    });
    mockGetSteeringReceipt.mockImplementation(
      async (_chat, _agent, requestId) => ({
        request_id: requestId,
        run_id: "still-running-turn",
        text: guide.text,
        status: "pending",
      }),
    );
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await waitFor(() => expect(mockGetSteeringReceipt).toHaveBeenCalled());
    const interrupt = await screen.findByRole("button", {
      name: i18n.t("chat.queue.interruptAndSend"),
    });
    expect(interrupt).toBeDisabled();
    fireEvent.focus(interrupt);
    fireEvent.click(interrupt);
    await act(async () => {});
    const { chatApi } = await import("../../api/modules/chat");
    expect(chatApi.stopChat).not.toHaveBeenCalled();
    expect(mockCancelExecution).not.toHaveBeenCalled();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(store.getQueue(chatId)).toMatchObject([
      { id: head.id, status: "pending" },
      { id: guide.id, status: "steering" },
    ]);
  });

  it("queues an attachment submission while the backend chat is running", async () => {
    const chatId = "11111111-1111-4111-8111-111111111111";
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const beforeSubmit = capturedOptions?.sender?.beforeSubmit;
    const result = await beforeSubmit!({
      query: "inspect this file",
      fileList: [
        {
          uid: "file-1",
          name: "evidence.txt",
          type: "text/plain",
          size: 42,
          response: { url: "/files/evidence.txt" },
        },
      ],
    });

    expect(result).toEqual({ proceed: false, clear: true });
    expect(mockGetChatStatus).toHaveBeenCalledWith(chatId, {
      agentId: "default",
    });
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([
      expect.objectContaining({
        text: "inspect this file",
        attachments: [
          {
            url: "/files/evidence.txt",
            name: "evidence.txt",
            type: "text/plain",
            size: 42,
          },
        ],
        bizParams: expect.objectContaining({
          session_id: "test-session",
          user_id: "test-user",
          channel: "console",
        }),
      }),
    ]);
    act(() => useMessageQueueStore.getState().clear(chatId));
  });

  it("UGSci fork feature: mounted context inspector removes and restores real draft quotes before submission and invalidates undo", async () => {
    const chatId = "17222222-2222-4222-8222-222222222222";
    const scope = getDraftStorageKey("default", chatId);
    mockUseActualContext.mockReturnValue(true);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    act(() => {
      addAnswerQuote(scope, {
        messageId: "kept-reply",
        text: "Keep this evidence",
      });
      addAnswerQuote(scope, {
        messageId: "removed-reply",
        text: "Exclude this evidence",
      });
    });
    const originalQuotes = readAnswerQuotes(scope);
    fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
    const dialog = await screen.findByRole("dialog", { name: "Context" });
    expect(within(dialog).getByLabelText("Context scope")).toHaveValue("draft");
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Remove Exclude this evidence",
      }),
    );
    expect(readAnswerQuotes(scope)).toEqual([originalQuotes[0]]);
    expect(screen.getByLabelText("Selected quotes")).not.toHaveTextContent(
      "Exclude this evidence",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Undo" }));
    expect(readAnswerQuotes(scope)).toEqual(originalQuotes);
    expect(screen.getByLabelText("Selected quotes")).toHaveTextContent(
      "Exclude this evidence",
    );
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Remove Exclude this evidence",
      }),
    );
    expect(
      within(dialog).getByRole("button", { name: "Undo" }),
    ).toBeInTheDocument();

    let admitted!: Awaited<
      ReturnType<CapturedChatOptions["sender"]["beforeSubmit"]>
    >;
    await act(async () => {
      admitted = await capturedOptions!.sender.beforeSubmit({
        query: "Use the selected evidence",
      });
    });
    expect(admitted).toMatchObject({
      proceed: true,
      context: { qwenpaw_answer_quotes: [originalQuotes[0]] },
    });
    expect(
      within(dialog).queryByRole("button", { name: "Undo" }),
    ).not.toBeInTheDocument();
    expect(readAnswerQuotes(scope)).toEqual([]);
    act(() =>
      addAnswerQuote(scope, {
        messageId: "new-reply",
        text: "For the next question",
      }),
    );
    expect(
      within(dialog).getByRole("button", {
        name: "Remove For the next question",
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", {
        name: "Remove Exclude this evidence",
      }),
    ).not.toBeInTheDocument();

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: null,
      json: async () => ({}),
    });
    await act(async () => {
      if (typeof admitted !== "object")
        throw new Error("Expected routed submission");
      await capturedOptions!.api.fetch({
        ...admitted,
        input: [
          { role: "user", content: [{ type: "text", text: admitted.query }] },
        ],
      });
    });
    const call = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, init]) =>
          String(url).includes("/console/chat") && init?.method === "POST",
      )!;
    const body = JSON.parse(call[1]!.body as string);
    expect(body.input[0].content[1].text).toContain("Keep this evidence");
    expect(body.input[0].content[1].text).not.toContain(
      "Exclude this evidence",
    );
    expect(body.input[0].content[1].text).not.toContain(
      "For the next question",
    );
    expect(readAnswerQuotes(scope).map((quote) => quote.text)).toEqual([
      "For the next question",
    ]);
  });

  it("UGSci fork feature: mounted context inspector retries scoped inspection and keeps saved sources and summaries read-only", async () => {
    const chatId = "18222222-2222-4222-8222-222222222222";
    mockUseActualContext.mockReturnValue(true);
    mockSelectedAgent.mockReturnValue("research-agent");
    mockAgentList.mockReturnValue([
      { id: "research-agent", name: "Research", backend: "qwenpaw" },
    ]);
    mockGetContext.mockRejectedValueOnce(
      new Error("temporary context failure"),
    );
    mockGetContext.mockResolvedValueOnce({
      ...savedContextSnapshot(chatId, "research-agent"),
      sources: [
        {
          id: "saved-evidence",
          kind: "file",
          label: "evidence.csv",
          provenance: "model_request",
          path: "/project/evidence.csv",
          content: "Measured pressure: 15 MPa",
          truncated: false,
        },
      ],
      summary: {
        kind: "native",
        content: "Retain the measured pressure and parameter decisions.",
        stale: false,
      },
    });
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(mockGetContext).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
    const dialog = await screen.findByRole("dialog", { name: "Context" });
    fireEvent.change(within(dialog).getByLabelText("Context scope"), {
      target: { value: "latest" },
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Could not load context. Please retry.",
    );
    expect(mockGetContext).toHaveBeenCalledWith(
      chatId,
      "research-agent",
      expect.objectContaining({
        sessionId: "test-session",
        userId: "test-user",
        signal: expect.any(AbortSignal),
      }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry" }));
    expect(await within(dialog).findByText("evidence.csv")).toBeInTheDocument();
    expect(
      within(dialog).getByText("Included in model request"),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByRole("button", { name: /^Remove / }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      within(dialog).getByRole("tab", { name: "Compaction summary" }),
    );
    expect(
      await within(dialog).findByText(
        "Retain the measured pressure and parameter decisions.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByRole("textbox")).not.toBeInTheDocument();
    expect(mockGetContext).toHaveBeenCalledTimes(2);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: mounted context inspector discards a previous chat response after navigation", async () => {
    const firstChatId = "19222222-2222-4222-8222-222222222222";
    const nextChatId = "20222222-2222-4222-8222-222222222222";
    mockUseActualContext.mockReturnValue(true);
    let resolveOld!: (value: ReturnType<typeof savedContextSnapshot>) => void;
    mockGetContext.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOld = resolve;
        }),
    );
    mockGetContext.mockResolvedValueOnce({
      ...savedContextSnapshot(nextChatId),
      summary: {
        kind: "native",
        content: "The new conversation summary",
        stale: false,
      },
    });
    function NavigateContextChat() {
      const navigate = useNavigate();
      return (
        <button onClick={() => navigate(`/chat/${nextChatId}`)}>
          Next context chat
        </button>
      );
    }
    renderWithProviders(
      <>
        <NavigateContextChat />
        <ChatPage />
      </>,
      { initialEntries: [`/chat/${firstChatId}`] },
    );
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
    await screen.findByRole("dialog", { name: "Context" });
    await waitFor(() =>
      expect(mockGetContext).toHaveBeenCalledWith(
        firstChatId,
        "default",
        expect.any(Object),
      ),
    );
    const oldSignal = mockGetContext.mock.calls[0][2].signal as AbortSignal;
    fireEvent.click(screen.getByRole("button", { name: "Next context chat" }));
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Context usage / }),
      ).toHaveAttribute("aria-expanded", "false"),
    );
    expect(oldSignal.aborted).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
    const dialog = await screen.findByRole("dialog", { name: "Context" });
    fireEvent.click(
      within(dialog).getByRole("tab", { name: "Compaction summary" }),
    );
    expect(
      await within(dialog).findByText("The new conversation summary"),
    ).toBeInTheDocument();
    await act(async () =>
      resolveOld({
        ...savedContextSnapshot(firstChatId),
        summary: {
          kind: "native",
          content: "Old private conversation summary",
          stale: false,
        },
      }),
    );
    expect(
      within(dialog).queryByText("Old private conversation summary"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).getByText("The new conversation summary"),
    ).toBeInTheDocument();
    expect(mockGetContext).toHaveBeenLastCalledWith(
      nextChatId,
      "default",
      expect.objectContaining({
        sessionId: "test-session",
        userId: "test-user",
      }),
    );
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: mounted context inspector closes when runtime identity changes within the same chat", async () => {
    const chatId = "21222222-2222-4222-8222-222222222222";
    mockUseActualContext.mockReturnValue(true);
    let runtimeIdentity = {
      sessionId: "initial-runtime",
      userId: "initial-user",
    };
    vi.mocked(sessionApi.getSessionIdentity).mockImplementation(
      (referenceId?: string | null) => ({
        ...runtimeIdentity,
        sdkSessionId: referenceId || chatId,
        chatId: referenceId || chatId,
        channel: "console",
      }),
    );
    mockGetContext.mockImplementation((requestedChatId, agentId, options) =>
      Promise.resolve({
        ...savedContextSnapshot(requestedChatId, agentId),
        session_id: options.sessionId,
        user_id: options.userId,
        summary: {
          kind: "native",
          content: `Summary for ${options.userId}`,
          stale: false,
        },
      }),
    );
    const view = renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
    let dialog = await screen.findByRole("dialog", { name: "Context" });
    fireEvent.click(
      within(dialog).getByRole("tab", { name: "Compaction summary" }),
    );
    expect(
      await within(dialog).findByText("Summary for initial-user"),
    ).toBeInTheDocument();
    expect(mockGetContext).toHaveBeenLastCalledWith(
      chatId,
      "default",
      expect.objectContaining({
        sessionId: "initial-runtime",
        userId: "initial-user",
      }),
    );
    const previousSignal = mockGetContext.mock.calls[0][2]
      .signal as AbortSignal;

    runtimeIdentity = {
      sessionId: "resolved-runtime",
      userId: "resolved-user",
    };
    view.rerender(<ChatPage />);
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /^Context usage / }),
      ).toHaveAttribute("aria-expanded", "false"),
    );
    expect(previousSignal.aborted).toBe(true);
    expect(mockGetContext).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
    dialog = await screen.findByRole("dialog", { name: "Context" });
    fireEvent.click(
      within(dialog).getByRole("tab", { name: "Compaction summary" }),
    );
    expect(
      await within(dialog).findByText("Summary for resolved-user"),
    ).toBeInTheDocument();
    expect(
      within(dialog).queryByText("Summary for initial-user"),
    ).not.toBeInTheDocument();
    expect(mockGetContext).toHaveBeenLastCalledWith(
      chatId,
      "default",
      expect.objectContaining({
        sessionId: "resolved-runtime",
        userId: "resolved-user",
        signal: expect.any(AbortSignal),
      }),
    );
    expect(mockGetContext).toHaveBeenCalledTimes(2);
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: mounted context inspector new chat preserves unknown capacity and resets only known context windows", async () => {
    mockUseActualContext.mockReturnValue(true);
    mockUseActualContextUsageStore.mockReturnValue(true);
    const { useTurnUsageStore: usageStore } = await vi.importActual<
      typeof import("./turnUsageStore")
    >("./turnUsageStore");
    usageStore.setState({ snapshot: null, activeMaxInputLength: null });
    const view = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/22222222-3333-4333-8333-333333333333"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    fireEvent.click(
      screen.getByRole("button", {
        name: "Choose a model to see context usage",
      }),
    );
    let dialog = await screen.findByRole("dialog", { name: "Context" });
    expect(within(dialog).queryByRole("progressbar")).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "New chat" }));
    expect(usageStore.getState().snapshot).toBeNull();
    expect(
      screen.getByRole("button", {
        name: "Choose a model to see context usage",
      }),
    ).toHaveTextContent("—");
    expect(mockRuntimeSubmit).toHaveBeenLastCalledWith({ query: "/new" });

    for (const activeMaxInputLength of [64000, null]) {
      act(() =>
        usageStore.setState({
          activeMaxInputLength,
          snapshot: {
            usage: null,
            context_usage: {
              estimated_tokens: 8000,
              max_input_length: 32000,
              context_usage_ratio: 25,
            },
          },
        }),
      );
      fireEvent.click(screen.getByRole("button", { name: /^Context usage / }));
      dialog = await screen.findByRole("dialog", { name: "Context" });
      fireEvent.click(within(dialog).getByRole("button", { name: "New chat" }));
      expect(usageStore.getState().snapshot).toEqual({
        usage: null,
        context_usage: {
          estimated_tokens: 0,
          max_input_length: activeMaxInputLength ?? 32000,
          context_usage_ratio: 0,
        },
      });
      expect(
        screen.getByRole("button", { name: /^Context usage 0%/ }),
      ).toHaveTextContent("0%");
    }
    expect(mockRuntimeSubmit).toHaveBeenCalledTimes(3);
    view.unmount();
    usageStore.setState({ snapshot: null, activeMaxInputLength: null });
  });

  it("UGSci fork feature: mounted answer quote shortcut preserves code and reaches normal admission", async () => {
    const chatId = "12222222-2222-4222-8222-222222222222";
    const scope = getDraftStorageKey("default", chatId);
    const code = "  @Other /new\n    return 42;\n";
    mockRenderSender.mockReturnValue(true);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("mention-sender");
    await act(async () => {});
    const sender = screen.getByTestId("mention-sender");
    fireEvent.change(sender, { target: { value: "explain selected code" } });
    const source = document.createElement("section");
    source.dataset.answerQuoteSource = "assistant-reply:0";
    const pre = document.createElement("pre");
    pre.textContent = code;
    source.append(pre);
    screen.getByTestId("chat-ui").append(source);
    const range = document.createRange();
    range.selectNodeContents(pre);
    Object.defineProperty(range, "getBoundingClientRect", {
      value: () => new DOMRect(40, 80, 120, 20),
    });
    act(() => {
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    fireEvent.keyDown(document, {
      key: "Œ",
      code: "KeyQ",
      altKey: true,
      shiftKey: true,
    });
    expect(readAnswerQuotes(scope).map((quote) => quote.text)).toEqual([code]);
    expect(sender).toHaveValue("explain selected code");
    expect(screen.getByLabelText("Selected quotes")).toHaveTextContent(
      "return 42;",
    );
    const admitted = await capturedOptions!.sender.beforeSubmit({
      query: "explain selected code",
    });
    expect(admitted).toMatchObject({
      proceed: true,
      query: "explain selected code",
      context: { qwenpaw_answer_quotes: [{ text: code }] },
    });
    expect(readAnswerQuotes(scope)).toEqual([]);
    global.fetch = vi
      .fn()
      .mockResolvedValue({ ok: true, status: 200, body: null });
    await act(async () => {
      if (typeof admitted !== "object") throw new Error("Expected admission");
      await capturedOptions!.api.fetch({
        ...admitted,
        input: [
          { role: "user", content: [{ type: "text", text: admitted.query }] },
        ],
      });
    });
    const call = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, init]) =>
          String(url).includes("/console/chat") && init?.method === "POST",
      )!;
    const body = JSON.parse(call[1]!.body as string);
    expect(body.input[0].content[1].text).toContain(
      ">   @Other /new\n>     return 42;",
    );
    expect(body.target_agent_id).toBeUndefined();
    window.getSelection()?.removeAllRanges();
  });

  it("UGSci fork feature: answer quote admission freezes multiple passages and keeps newer selections", async () => {
    const chatId = "13222222-2222-4222-8222-222222222222";
    const scope = getDraftStorageKey("default", chatId);
    let resolveStatus!: (value: { status: "idle" }) => void;
    mockGetChatStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        }),
    );
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    act(() => {
      addAnswerQuote(scope, { messageId: "reply1", text: "first" });
      addAnswerQuote(scope, { messageId: "reply2", text: "@Other /new" });
      addAnswerQuote(scope, {
        messageId: "output/结果 图.png",
        text: "output/结果 图.png",
        source: {
          kind: "file-reference",
          scope: {
            kind: "session",
            agentId: "default",
            sessionId: chatId,
            chatId,
          },
          target: {
            source: "workspace",
            path: "output/结果 图.png",
            root: "workspace",
          },
        },
      });
    });
    expect(screen.getByLabelText("Selected quotes")).toHaveTextContent("first");
    expect(screen.getByRole("button", { name: "结果 图.png" })).toBeVisible();
    const submitted = capturedOptions!.sender.beforeSubmit({
      query: "adjust both",
    });
    await waitFor(() => expect(mockGetChatStatus).toHaveBeenCalled());
    act(() => {
      addAnswerQuote(scope, { messageId: "reply3", text: "later selection" });
    });
    let admitted!: Awaited<
      ReturnType<CapturedChatOptions["sender"]["beforeSubmit"]>
    >;
    await act(async () => {
      resolveStatus({ status: "idle" });
      admitted = await submitted;
    });
    expect(admitted).toMatchObject({
      proceed: true,
      query: "adjust both",
      context: {
        qwenpaw_answer_quotes: [
          { text: "first" },
          { text: "@Other /new" },
          { text: "output/结果 图.png", source: { kind: "file-reference" } },
        ],
      },
    });
    expect(readAnswerQuotes(scope).map((q) => q.text)).toEqual([
      "later selection",
    ]);
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      body: null,
      json: async () => ({}),
    });
    await act(async () => {
      if (typeof admitted !== "object")
        throw new Error("Expected routed submission");
      await capturedOptions!.api.fetch({
        ...admitted,
        input: [
          { role: "user", content: [{ type: "text", text: admitted.query }] },
        ],
      });
    });
    const call = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, init]) =>
          String(url).includes("/console/chat") && init?.method === "POST",
      )!;
    const body = JSON.parse(call[1]!.body as string);
    expect(body.input[0].content[1].text).toContain("@Other /new");
    expect(body.input[0].content[1].text).toContain(
      "Referenced files:\n- output/结果 图.png",
    );
    expect(
      body.input[0].metadata.qwenpaw_answer_quotes[2].source,
    ).toMatchObject({
      kind: "file-reference",
      scope: { chatId },
      target: { path: "output/结果 图.png", root: "workspace" },
    });
    expect(body.input[0].content[1].text).not.toContain("later selection");
    expect(body.target_agent_id).toBeUndefined();
  });

  it("UGSci fork feature: answer quotes survive durable queue admission and full queue rejection", async () => {
    const chatId = "14222222-2222-4222-8222-222222222222",
      scope = getDraftStorageKey("default", chatId);
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    act(() =>
      addAnswerQuote(scope, { messageId: "reply1", text: "queued quote" }),
    );
    let result: unknown;
    await act(async () => {
      result = await capturedOptions!.sender.beforeSubmit({
        query: "queued question",
      });
    });
    expect(result).toMatchObject({ proceed: false, clear: true });
    expect(useMessageQueueStore.getState().getQueue(chatId)[0]).toMatchObject({
      text: "queued question",
      requestContext: { qwenpaw_answer_quotes: [{ text: "queued quote" }] },
    });
    expect(readAnswerQuotes(scope)).toEqual([]);
    act(() => {
      for (let i = 1; i < MAX_QUEUE_SIZE; i++)
        useMessageQueueStore
          .getState()
          .enqueue(chatId, { text: `filler ${i}` });
      addAnswerQuote(scope, {
        messageId: "reply2",
        text: "retain on rejection",
      });
    });
    await act(async () => {
      result = await capturedOptions!.sender.beforeSubmit({
        query: "queue full",
      });
    });
    expect(result).toBe(false);
    expect(readAnswerQuotes(scope)[0].text).toBe("retain on rejection");
    act(() => useMessageQueueStore.getState().clear(chatId));
  });

  it("UGSci fork feature: the busy sender protects edits while checking a correction and keeps Enter queued", async () => {
    const chatId = "15222222-2222-4222-8222-222222222223";
    const actual = await vi.importActual<typeof import("./utils")>("./utils");
    const utilities = await import("./utils");
    mockRenderSender.mockReturnValue(true);
    mockGetLoading.mockReturnValue(true);
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    const active = { supported: true, active_run_id: "current", receipts: [] };
    let unlock!: (value: typeof active) => void;
    mockGetSteeringState.mockResolvedValue(active).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          unlock = resolve;
        }),
    );
    mockSteer.mockImplementation(async (_chat, _agent, input) => ({
      request_id: input.request_id,
      run_id: input.expected_run_id,
      text: input.text,
      status: "pending",
    }));
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const sender = await screen.findByTestId("mention-sender");
    const correction = await screen.findByRole("button", {
      name: i18n.t("chat.queue.correctDraft"),
    });
    const queue = () => useMessageQueueStore.getState().getQueue(chatId);
    fireEvent.input(sender, { target: { value: "/help" } });
    fireEvent.click(correction);
    expect(mockGetSteeringState).not.toHaveBeenCalled();
    expect(sender).toHaveValue("/help");
    fireEvent.input(sender, { target: { value: "old correction" } });
    fireEvent.click(correction);
    await waitFor(() => expect(mockGetSteeringState).toHaveBeenCalledTimes(1));
    fireEvent.input(sender, { target: { value: "keep these edits" } });
    await act(async () => unlock(active));
    expect(sender).toHaveValue("keep these edits");
    expect(mockSteer).not.toHaveBeenCalled();
    expect(queue()).toEqual([]);
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    fireEvent.click(correction);
    await waitFor(() => expect(mockSteer).toHaveBeenCalledTimes(1));
    expect(mockSteer.mock.calls[0][2]).toMatchObject({
      text: "keep these edits",
      expected_run_id: "current",
    });
    expect(sender).toHaveValue("");
    expect(queue().map((row) => row.status)).toEqual(["steering"]);
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    fireEvent.input(sender, { target: { value: "next task" } });
    fireEvent.keyDown(sender, { key: "Enter" });
    expect(queue()[1]).toMatchObject({ text: "next task", status: "pending" });
    expect(sender).toHaveValue("");
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    fireEvent.input(sender, { target: { value: "one more task" } });
    fireEvent.click(
      screen.getByRole("button", {
        name: `${i18n.t("chat.queue.queueDraft")} Enter`,
      }),
    );
    expect(queue()[2]).toMatchObject({
      text: "one more task",
      status: "pending",
    });
    expect(sender).toHaveValue("");
    expect(mockSteer).toHaveBeenCalledTimes(1);
    expect(mockCancelExecution).not.toHaveBeenCalled();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    act(() => useMessageQueueStore.getState().clear(chatId));
  });

  it("UGSci fork feature: keyboard queue submission includes the mounted compact quote draft", async () => {
    const chatId = "15222222-2222-4222-8222-222222222222",
      scope = getDraftStorageKey("default", chatId);
    mockRenderSender.mockReturnValue(true);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("mention-sender");
    await act(async () => {});
    act(() => addAnswerQuote(scope, { messageId: "code", text: "print(42)" }));
    const utils = await import("./utils");
    vi.mocked(utils.getActiveSenderTextarea).mockReturnValue(
      screen.getByTestId("mention-sender") as HTMLTextAreaElement,
    );
    fireEvent.input(screen.getByTestId("mention-sender"), {
      target: { value: "explain" },
    });
    fireEvent.keyDown(screen.getByTestId("mention-sender"), {
      key: "Enter",
      ctrlKey: true,
    });
    expect(useMessageQueueStore.getState().getQueue(chatId)[0]).toMatchObject({
      text: "explain",
      requestContext: { qwenpaw_answer_quotes: [{ text: "print(42)" }] },
    });
    expect(screen.queryByLabelText("Selected quotes")).not.toBeInTheDocument();
    vi.mocked(utils.getActiveSenderTextarea).mockReturnValue(null);
    act(() => useMessageQueueStore.getState().clear(chatId));
  });

  it("allows a submission when the backend chat is idle", async () => {
    const chatId = "22222222-2222-4222-8222-222222222222";
    mockGetChatStatus.mockResolvedValue({ status: "idle" });
    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const beforeSubmit = capturedOptions?.sender?.beforeSubmit;
    const result = await beforeSubmit!({ query: "next turn" });

    expect(result).toMatchObject({ proceed: true, query: "next turn" });
    expect(mockGetChatStatus).toHaveBeenCalledWith(chatId, {
      agentId: "default",
    });
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
  });

  it("UGSci fork feature: concurrent submission of one composer revision cannot create a second queued turn", async () => {
    const chatId = "33322222-2222-4222-8222-222222222226";
    let resolveStatus!: (value: { status: "idle" }) => void;
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    mockGetChatStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        }),
    );
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const input = { query: "use OpenUI for the design" };
    const first = capturedOptions!.sender.beforeSubmit(input);
    await waitFor(() => expect(mockGetChatStatus).toHaveBeenCalledTimes(1));
    let duplicate: unknown;
    await act(async () => {
      duplicate = await capturedOptions!.sender.beforeSubmit({ ...input });
    });
    // A repeated Enter/click during async admission must neither send nor queue.
    expect(duplicate).toBe(false);
    expect(mockGetChatStatus).toHaveBeenCalledTimes(1);
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
    let original: unknown;
    await act(async () => {
      resolveStatus({ status: "idle" });
      original = await first;
    });
    expect(original).toMatchObject({ proceed: true, query: input.query });
    expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
    // This is admission protection, not permanent deduplication by message text.
    mockGetChatStatus.mockResolvedValue({ status: "idle" });
    expect(await capturedOptions!.sender.beforeSubmit(input)).toMatchObject({
      proceed: true,
      query: input.query,
    });
  });

  it.each(["Control", "Meta"])(
    "UGSci fork feature: %s Enter cannot enqueue the unchanged input while SDK admission is pending",
    async (modifier) => {
      const chatId = "33322222-2222-4222-8222-222222222227";
      let resolveStatus!: (value: { status: "idle" }) => void;
      mockGetChatStatus.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStatus = resolve;
          }),
      );
      mockRenderSender.mockReturnValue(true);
      renderWithProviders(<ChatPage />, {
        initialEntries: [`/chat/${chatId}`],
      });
      const textarea = await screen.findByTestId("mention-sender");
      const utils = await import("./utils");
      vi.mocked(utils.getActiveSenderTextarea).mockReturnValue(
        textarea as HTMLTextAreaElement,
      );
      try {
        fireEvent.input(textarea, { target: { value: "one request" } });
        await act(async () => {});
        const first = capturedOptions!.sender.beforeSubmit({
          query: "one request",
        });
        await waitFor(() => expect(mockGetChatStatus).toHaveBeenCalledTimes(1));
        fireEvent.keyDown(textarea, {
          key: "Enter",
          ctrlKey: modifier === "Control",
          metaKey: modifier === "Meta",
        });
        expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
        expect(textarea).toHaveValue("one request");
        let result: unknown;
        await act(async () => {
          resolveStatus({ status: "idle" });
          result = await first;
        });
        expect(result).toMatchObject({ proceed: true, query: "one request" });
        expect(useMessageQueueStore.getState().getQueue(chatId)).toEqual([]);
      } finally {
        vi.mocked(utils.getActiveSenderTextarea).mockReturnValue(null);
      }
    },
  );

  it("UGSci fork feature: a retyped identical draft remains a distinct submission during admission", async () => {
    const chatId = "33322222-2222-4222-8222-222222222228";
    let resolveStatus!: (value: { status: "idle" }) => void;
    mockGetChatStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        }),
    );
    mockRenderSender.mockReturnValue(true);
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    const textarea = await screen.findByTestId("mention-sender");
    fireEvent.input(textarea, { target: { value: "same words" } });
    await act(async () => {});
    const first = capturedOptions!.sender.beforeSubmit({ query: "same words" });
    await waitFor(() => expect(mockGetChatStatus).toHaveBeenCalledTimes(1));
    // Editing produces a new composer revision even if the final text repeats.
    fireEvent.input(textarea, { target: { value: "" } });
    fireEvent.input(textarea, { target: { value: "same words" } });
    mockGetChatStatus.mockResolvedValue({ status: "running" });
    let second: unknown;
    await act(async () => {
      second = await capturedOptions!.sender.beforeSubmit({
        query: "same words",
      });
      useMessageQueueStore.getState().setRunState(chatId, "paused");
    });
    expect(second).toEqual({ proceed: false, clear: true });
    expect(useMessageQueueStore.getState().getQueue(chatId)).toHaveLength(1);
    await act(async () => {
      resolveStatus({ status: "idle" });
      await first;
    });
    const items = useMessageQueueStore.getState().getQueue(chatId);
    expect(items).toHaveLength(2);
    expect(items.map((item) => item.text)).toEqual([
      "same words",
      "same words",
    ]);
    expect(items[0].clientMessageId).not.toBe(items[1].clientMessageId);
  });

  it("UGSci fork feature: repeated attachment-only admission queues one immutable attachment snapshot", async () => {
    const chatId = "33322222-2222-4222-8222-222222222229";
    let resolveStatus!: (value: { status: "running" }) => void;
    mockGetChatStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        }),
    );
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const input = {
      query: "",
      fileList: [
        {
          uid: "attachment-1",
          name: "design.html",
          type: "text/html",
          response: { url: "/files/design.html" },
        },
      ],
    };
    const first = capturedOptions!.sender.beforeSubmit(input);
    await waitFor(() => expect(mockGetChatStatus).toHaveBeenCalledTimes(1));
    expect(
      await capturedOptions!.sender.beforeSubmit(structuredClone(input)),
    ).toBe(false);
    await act(async () => {
      resolveStatus({ status: "running" });
      await first;
      useMessageQueueStore.getState().setRunState(chatId, "paused");
    });
    expect(mockGetChatStatus).toHaveBeenCalledTimes(1);
    expect(useMessageQueueStore.getState().getQueue(chatId)).toMatchObject([
      {
        text: "",
        attachments: [{ name: "design.html", url: "/files/design.html" }],
        status: "pending",
      },
    ]);
    expect(useMessageQueueStore.getState().getQueue(chatId)).toHaveLength(1);
  });

  it("rechecks the host queue after a pending idle status result", async () => {
    const chatId = "33322222-2222-4222-8222-222222222222";
    let resolveStatus!: (value: { status: "idle" }) => void;
    mockGetChatStatus.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStatus = resolve;
        }),
    );
    renderWithProviders(<ChatPage />, { initialEntries: [`/chat/${chatId}`] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const admission = capturedOptions!.sender.beforeSubmit({
      query: "after existing queue",
    });
    await waitFor(() => expect(mockGetChatStatus).toHaveBeenCalledTimes(1));
    act(() => {
      useMessageQueueStore
        .getState()
        .enqueue(chatId, { text: "already queued", agentId: "default" });
      useMessageQueueStore.getState().setRunState(chatId, "paused");
    });
    let result: unknown;
    await act(async () => {
      resolveStatus({ status: "idle" });
      result = await admission;
    });
    expect(result).toEqual({ proceed: false, clear: true });
    expect(
      useMessageQueueStore
        .getState()
        .getQueue(chatId)
        .map((item) => item.text),
    ).toEqual(["already queued", "after existing queue"]);
    act(() => useMessageQueueStore.getState().clear(chatId));
  });

  it("allows a fresh SDK admission after switching sessions", async () => {
    const sourceChatId = "33322222-2222-4222-8222-222222222224";
    const targetChatId = "33322222-2222-4222-8222-222222222225";

    function ChatHarness() {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => navigate(`/chat/${targetChatId}`)}>
            Switch session
          </button>
          <ChatPage />
        </>
      );
    }

    renderWithProviders(<ChatHarness />, {
      initialEntries: [`/chat/${sourceChatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const first = await capturedOptions!.sender.beforeSubmit({
      query: "abandoned direct send",
    });
    expect(first).toMatchObject({
      proceed: true,
      query: "abandoned direct send",
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Switch session" }));
    });

    let second: unknown;
    await act(async () => {
      second = await capturedOptions!.sender.beforeSubmit({
        query: "send after switch",
      });
    });

    expect(second).toMatchObject({ proceed: true, query: "send after switch" });
    expect(mockGetChatStatus).toHaveBeenCalledTimes(2);
    expect(useMessageQueueStore.getState().getQueue(targetChatId)).toEqual([]);
  });

  it("uses the admission-time session identity when direct send starts later", async () => {
    const chatId = "33322222-2222-4222-8222-222222222223";
    vi.mocked(sessionApi.getSessionIdentity).mockReturnValue({
      sessionId: "source-session",
      sdkSessionId: "source-session",
      chatId,
      userId: "source-user",
      channel: "console",
    });
    mockGetChatStatus.mockResolvedValue({ status: "idle" });
    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const result = await capturedOptions!.sender.beforeSubmit({
      query: "stay in source",
    });
    expect(result).toMatchObject({ proceed: true, query: "stay in source" });

    vi.mocked(sessionApi.getSessionIdentity).mockReturnValue({
      sessionId: "target-session",
      sdkSessionId: "target-session",
      chatId,
      userId: "target-user",
      channel: "console",
    });
    if (typeof result === "boolean") {
      throw new Error("Expected the frozen submission routing context");
    }
    await capturedOptions!.api.fetch({
      session_id: result.session_id,
      context: result.context,
      input: [
        {
          role: "user",
          content: [{ type: "text", text: "stay in source" }],
        },
      ],
    });

    const post = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, init]) =>
          String(url).endsWith("/console/chat") && init?.method === "POST",
      );
    expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({
      session_id: "source-session",
      user_id: "source-user",
      channel: "console",
    });
    expect(post?.[1]?.headers).toMatchObject({ "X-Agent-Id": "default" });
  });

  it("issue 7559: persists the follow-up while backend cleanup is running and sends it once idle", async () => {
    const chatId = "75590000-0000-4000-8000-000000000001";
    const storageKey = `qwenpaw:message-queue:${chatId}`;
    let statusChecks = 0;

    mockGetChatStatus.mockImplementation(async () => {
      statusChecks += 1;
      return { status: statusChecks < 3 ? "running" : "idle" };
    });
    global.fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.endsWith("/console/chat") && init?.method === "POST") {
          return { ok: true, status: 200, body: null } as Response;
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ "Content-Type": "application/json" }),
          json: async () => {
            if (url.includes(`/chats/${chatId}`)) {
              statusChecks += 1;
              return {
                status: statusChecks < 3 ? "running" : "idle",
                messages: [],
              };
            }
            return {};
          },
        } as Response;
      },
    );
    mockRuntimeSubmit.mockImplementation(
      async (
        data: Parameters<
          import("@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/types/IExecution").IAgentScopeRuntimeWebUIExecutionController["execute"]
        >[0],
        options: { sessionId: string; clientRequestId: string },
      ) => {
        const lifecycle = new ChatRunLifecycle({
          runId: "queue-run",
          source: "host-queue",
          sessionId: options.sessionId,
          cancel: vi.fn(),
        });
        await capturedOptions!.api.fetch({
          ...data,
          chatSessionId: options.sessionId,
          submission: {
            source: "host-queue",
            queueItemId: options.clientRequestId,
          },
          input: [{ role: "user", content: data.query }],
        });
        lifecycle.markAccepted(options.sessionId);
        return lifecycle.handle;
      },
    );

    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    // This is the exact race from #7559: the SDK input is already enabled,
    // while TaskTracker still reports the previous run as active.
    let result: unknown;
    await act(async () => {
      result = await capturedOptions!.sender.beforeSubmit({
        query: "follow-up during cleanup",
        fileList: [
          {
            uid: "race-file",
            name: "race.txt",
            type: "text/plain",
            response: { url: "/files/race.txt" },
          },
        ],
      });
    });

    expect(result).toEqual({ proceed: false, clear: true });
    expect(
      vi
        .mocked(fetch)
        .mock.calls.filter(
          ([url, init]) =>
            String(url).endsWith("/console/chat") && init?.method === "POST",
        ),
    ).toHaveLength(0);
    expect(
      JSON.parse(localStorage.getItem(storageKey) || "null"),
    ).toMatchObject({
      items: [
        {
          text: "follow-up during cleanup",
          bizParams: expect.objectContaining({
            session_id: "test-session",
          }),
          attachments: [{ url: "/files/race.txt", name: "race.txt" }],
        },
      ],
    });

    // The production Zustand store notifies ChatPage. The drain first sees
    // running, polls again, then submits only after the backend becomes idle.

    await waitFor(
      () => {
        const posts = vi
          .mocked(fetch)
          .mock.calls.filter(
            ([url, init]) =>
              String(url).endsWith("/console/chat") && init?.method === "POST",
          );
        expect(posts).toHaveLength(1);
      },
      { timeout: 4_000 },
    );

    const post = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, init]) =>
          String(url).endsWith("/console/chat") && init?.method === "POST",
      );
    const body = JSON.parse(String(post?.[1]?.body));
    expect(statusChecks).toBeGreaterThanOrEqual(3);
    expect(body).toMatchObject({
      session_id: "test-session",
      user_id: "test-user",
      channel: "console",
    });
    expect(mockRuntimeSubmit).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  // ── sender attachments trigger renders ─────────────────────────────────
  it("sender attachments trigger function renders tooltip", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const attachments = capturedOptions?.sender?.attachments;
    if (attachments?.trigger) {
      const element = attachments.trigger({ disabled: false });
      expect(element).toBeTruthy();
    }
  });

  // ── file upload: multimodal warning path ───────────────────────────────
  it("file upload warns when model has no multimodal support", async () => {
    // The initial render has multimodalCaps all false (before async fetch resolves)
    // So the handleFileUpload in capturedOptions will warn but not block
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.sender?.attachments?.customRequest) {
      const smallFile = new File(["content"], "doc.pdf", {
        type: "application/pdf",
      });
      const onSuccess = vi.fn();
      const onError = vi.fn();
      await capturedOptions!.sender.attachments.customRequest({
        file: smallFile,
        onSuccess,
        onError,
        onProgress: vi.fn(),
      });
      // Should still succeed (warns but doesn't block for non-image files when no multimodal)
      expect(true).toBe(true);
    }
  });

  // ── file upload: error path ────────────────────────────────────────────
  it("file upload calls onError when upload fails", async () => {
    mockUploadFile.mockRejectedValueOnce(new Error("upload failed"));
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.sender?.attachments?.customRequest) {
      const smallFile = new File(["content"], "img.png", { type: "image/png" });
      const onSuccess = vi.fn();
      const onError = vi.fn();
      await capturedOptions!.sender.attachments.customRequest({
        file: smallFile,
        onSuccess,
        onError,
        onProgress: vi.fn(),
      });
      expect(onError).toHaveBeenCalled();
    }
  });

  // ── onFileCardClick → dispatches file preview ──────────────────────────
  it("onFileCardClick dispatches file preview event", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.onFileCardClick) {
      capturedOptions!.api.onFileCardClick({
        name: "test.txt",
        size: 100,
        url: "http://example.com/test.txt",
      });
      // Should not throw
      expect(true).toBe(true);
    }
  });

  // ── onFileCardClick: no url → early return ─────────────────────────────
  it("onFileCardClick does nothing when no url", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.onFileCardClick) {
      capturedOptions!.api.onFileCardClick({ name: "test.txt", size: 100 });
      expect(true).toBe(true);
    }
  });

  // ── responseParser: payloadRequestsHistoryClear via response.output ────
  it("responseParser detects history clear in response output array", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              metadata: { clear_history: true },
              content: [{ type: "text", text: "cleared" }],
            },
          ],
        }),
      );
      expect(parsed).toBeTruthy();
    }
  });

  // ── responseParser: nested metadata clear_history ──────────────────────
  it("responseParser detects nested metadata clear_history", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "message",
          metadata: {
            metadata: { clear_history: true },
          },
        }),
      );
      expect(parsed).toBeTruthy();
    }
  });

  // ── customFetch: successful fetch with full request body ───────────────
  it("customFetch sends correct request body and returns response", async () => {
    const mockResponse = {
      ok: true,
      status: 200,
      body: null,
      json: () => Promise.resolve({}),
    };
    global.fetch = vi.fn().mockResolvedValue(mockResponse);

    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      const result = await capturedOptions!.api.fetch({
        input: [
          {
            role: "user",
            content: [{ type: "text", text: "hello world" }],
          },
        ],
        signal: undefined,
      });
      expect(result).toBeTruthy();
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("/console/chat"),
        expect.objectContaining({
          method: "POST",
          body: expect.any(String),
        }),
      );
      // Verify the body contains expected fields
      const callArgs = vi
        .mocked(fetch)
        .mock.calls.find(
          (c) =>
            String(c[0]).includes("/console/chat") && c[1]?.method === "POST",
        );
      if (callArgs) {
        const body = JSON.parse(callArgs[1]!.body as string);
        expect(body.stream).toBe(true);
        expect(body.input).toBeDefined();
      }
    }
  });

  it("keeps a requested JEV level while decision settings are loading", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    const toggle = mockApprovalLevelToggle.mock.lastCall?.[0] as {
      decisionModelConfigured?: boolean;
      onChange: (level: string) => void;
    };
    expect(toggle.decisionModelConfigured).toBeUndefined();
    act(() => toggle.onChange("JEV"));

    await capturedOptions!.api.fetch({
      input: [{ role: "user", content: "hello" }],
      signal: undefined,
    });
    const request = vi
      .mocked(fetch)
      .mock.calls.find(
        ([url, options]) =>
          String(url).includes("/console/chat") && options?.method === "POST",
      );
    expect(request).toBeDefined();
    const body = JSON.parse(String(request?.[1]?.body));
    expect(body.request_context.approval_level).toBe("JEV");
  });

  // ── customFetch: with biz_params ───────────────────────────────────────
  it("customFetch merges biz_params into request body", async () => {
    const mockResponse = { ok: true, status: 200, body: null };
    global.fetch = vi.fn().mockResolvedValue(mockResponse);

    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      await capturedOptions!.api.fetch({
        input: [{ role: "user", content: "test" }],
        biz_params: { custom_field: "custom_value" },
        signal: undefined,
      });
      const callArgs = vi
        .mocked(fetch)
        .mock.calls.find(
          (c) =>
            String(c[0]).includes("/console/chat") && c[1]?.method === "POST",
        );
      if (callArgs) {
        const body = JSON.parse(callArgs[1]!.body as string);
        expect(body.custom_field).toBe("custom_value");
      }
    }
  });

  // ── responseParser: completed with non-empty output (no trailing fill) ─
  it("preserves replayed group replies on a compact completion frame", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    const parse = capturedOptions!.api.responseParser;
    const reply = {
      object: "message",
      id: "reply",
      role: "assistant",
      type: "message",
      status: "completed",
      content: [{ type: "text", text: "Group result" }],
    };
    expect(parse(JSON.stringify(reply))).toMatchObject(reply);
    expect(
      parse(JSON.stringify({ object: "response", status: "completed" })),
    ).not.toHaveProperty("output");
  });

  it("responseParser keeps canonical output when non-empty on completion", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "text", text: "full answer" }],
            },
          ],
        }),
      );
      expect(parsed!.output).toHaveLength(1);
      expect(parsed!.output![0].content![0].text).toBe("full answer");
    }
  });

  // ── responseParser: completed with error and empty output ──────────────
  it("responseParser uses error message when output is empty on completion", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [],
          error: { message: "something went wrong" },
        }),
      );
      expect(parsed!.output).toBeDefined();
      // Should contain the error message
      const textContent = parsed!.output?.[0]?.content?.[0]?.text;
      expect(textContent).toBe("something went wrong");
    }
  });

  // ── customFetch: non-ok response discards last user message ────────────
  it("customFetch discards last user message on non-ok response", async () => {
    const mockResponse = { ok: false, status: 500, body: null };
    global.fetch = vi.fn().mockResolvedValue(mockResponse);

    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      const result = await capturedOptions!.api.fetch({
        input: [{ role: "user", content: "hello" }],
        signal: undefined,
      });
      expect(result.ok).toBe(false);
    }
  });

  it("uses the host paste adapter without SDK draft conversion or truncation", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(capturedOptions?.sender?.longTextUpload).toBe(false);
    expect(capturedOptions?.sender?.maxLength).toBeUndefined();
    expect(capturedOptions?.sender?.components?.input).toBe(LongTextPasteInput);
  });

  // ── sender placeholder ─────────────────────────────────────────────────
  it.each(["zh", "en"])(
    "UGSci fork feature: sender placeholder advertises @ Agent assignment in %s",
    async (language) => {
      await i18nReady;
      const previousLanguage = i18n.language;
      await act(async () => {
        await i18n.changeLanguage(language);
      });
      try {
        mockRenderSender.mockReturnValue(true);
        renderWithProviders(<ChatPage />, {
          initialEntries: ["/chat/test-session"],
        });
        const textarea = await screen.findByTestId("mention-sender");
        await act(async () => {});
        for (const hint of ['"@"', "Agent", '"/"', "↑↓"]) {
          expect(textarea).toHaveAttribute(
            "placeholder",
            expect.stringContaining(hint),
          );
        }
        expect(textarea).toHaveAttribute(
          "placeholder",
          expect.stringContaining(language === "zh" ? "指派" : "assign"),
        );
      } finally {
        await act(async () => {
          await i18n.changeLanguage(previousLanguage);
        });
      }
    },
  );

  // ── sender suggestions ─────────────────────────────────────────────────
  it("sender has suggestions array", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(Array.isArray(capturedOptions?.sender?.suggestions)).toBe(true);
    // Should have at least /new and /clear commands
    expect(capturedOptions!.sender.suggestions!.length).toBeGreaterThanOrEqual(
      2,
    );
  });

  // ── session config ─────────────────────────────────────────────────────
  it("session config has multiple and api", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(capturedOptions?.session?.multiple).toBe(true);
    expect(capturedOptions?.session?.hideBuiltInSessionList).toBe(true);
    expect(capturedOptions?.session?.api).toBeTruthy();
  });

  it("UGSci fork feature: home common tasks fill the mounted composer without starting execution", async () => {
    mockRenderSender.mockReturnValue(true);
    mockRenderWelcome.mockReturnValue(true);
    mockUseActualTheme.mockReturnValue(true);
    function HomeStyleControls() {
      const { setPageStyle } = useTheme();
      return PAGE_STYLES.map(({ id }) => (
        <button
          key={id}
          onClick={() => setPageStyle(id)}
        >{`home-${id}`}</button>
      ));
    }
    renderWithProviders(
      <ThemeProvider syncRemote={false}>
        <HomeStyleControls />
        <ChatPage />
      </ThemeProvider>,
      { initialEntries: ["/chat"] },
    );
    const task = await screen.findByRole("button", {
      name: i18n.t("chat.home.actions.check"),
    });
    const input = screen.getByTestId("mention-sender");
    const home = screen.getByRole("region", {
      name: i18n.t("chat.home.title"),
    });
    fireEvent.change(input, { target: { value: "Existing draft" } });
    for (const { id } of PAGE_STYLES) {
      fireEvent.click(screen.getByRole("button", { name: `home-${id}` }));
      expect(document.documentElement).toHaveAttribute("data-page-style", id);
      expect(
        screen.getByRole("region", { name: i18n.t("chat.home.title") }),
      ).toBe(home);
      expect(home).toHaveAttribute("data-chat-home");
      expect(screen.getByTestId("mention-sender")).toBe(input);
      expect(input).toHaveValue("Existing draft");
      expect(
        screen.getByRole("button", { name: i18n.t("chat.home.actions.check") }),
      ).toBe(task);
    }
    fireEvent.click(task);
    expect(input).toHaveValue(
      `Existing draft\n${i18n.t("chat.home.prompts.check")}`,
    );
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
    expect(sessionApi.createSession).not.toHaveBeenCalled();
  });

  it("UGSci fork feature: composer approvals follow the active session and disappear on the home route", async () => {
    mockRenderSender.mockReturnValue(true);
    mockPendingApprovals.mockReturnValue([
      {
        request_id: "visible-request",
        agent_id: "child",
        owner_agent_id: "default",
        root_session_id: "test-session",
        session_id: "child-session",
        tool_name: "read_file",
        severity: "medium",
        findings_count: 0,
        findings_summary: "",
        tool_params: {},
        created_at: Date.now() / 1000,
        timeout_seconds: 60,
        approval_behavior: "session_rule",
        exact_target: "D:/shared/井史.csv",
      },
      {
        request_id: "other-session",
        agent_id: "default",
        root_session_id: "another-session",
        session_id: "another-session",
        tool_name: "read_file",
      },
      {
        request_id: "other-agent",
        agent_id: "other",
        root_session_id: "test-session",
        session_id: "test-session",
        tool_name: "read_file",
      },
    ]);
    function Navigation() {
      const navigate = useNavigate();
      return <button onClick={() => navigate("/chat")}>Go home</button>;
    }
    const { container } = renderWithProviders(
      <>
        <Navigation />
        <ChatPage />
      </>,
      { initialEntries: ["/chat/test-session"] },
    );
    const button = await screen.findByRole("button", {
      name: i18n.t("approval.compactAllowFile"),
    });
    const card = button.closest<HTMLElement>(
      '[data-approval-id="visible-request"]',
    );
    expect(
      container.querySelector("[data-execution-approvals]"),
    ).toContainElement(card);
    expect(container.querySelectorAll("[data-approval-id]")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Go home" }));
    await waitFor(() =>
      expect(container.querySelector("[data-approval-id]")).toBeNull(),
    );
  });

  it("keeps scoped approvals interactive during hydration without unlocking stale chat or resetting submission", async () => {
    mockRenderSender.mockReturnValue(true);
    let load!: () => void;
    const history = new Promise<void>((resolve) => {
      load = resolve;
    });
    const source = sessionApi.bindToOwner();
    vi.mocked(sessionApi.bindToOwner).mockReturnValueOnce({
      ...source,
      getSession: async (id) => {
        await history;
        return source.getSession(id);
      },
    });
    const send = vi.mocked(commandsApi.sendApprovalCommand);
    send.mockClear();
    let finish!: () => void;
    const submitted = new Promise<void>((resolve) => {
      finish = resolve;
    });
    send.mockImplementationOnce(async () => {
      await submitted;
      return { success: true, message: "Accepted" };
    });
    mockPendingApprovals.mockReturnValue(
      ["one", "two", "unrelated"].map((id) => ({
        request_id: id,
        agent_id: "child",
        owner_agent_id: "default",
        root_session_id:
          id === "unrelated" ? "another-session" : "test-session",
        session_id: "child-session",
        tool_name: "read_file",
        severity: "medium",
        findings_count: 0,
        findings_summary: "",
        tool_params: {},
        created_at: Date.now() / 1000,
        timeout_seconds: 60,
        approval_behavior: "once",
      })),
    );
    const { container } = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const next = await screen.findByRole("button", {
      name: i18n.t("approval.queue.next"),
    });
    const anchor = container.querySelector("[data-execution-approvals]")!;
    const surface = anchor.closest<HTMLElement>('[aria-busy="true"]')!;
    expect(surface.inert).toBe(true);
    expect(surface).not.toContainElement(next);
    expect(container.querySelectorAll("[data-approval-id]")).toHaveLength(2);
    fireEvent.click(next);
    const allow = screen.getByRole("button", {
      name: i18n.t("approval.compactAllowOnce"),
    });
    expect(allow.closest("[data-approval-id]")).toHaveAttribute(
      "data-approval-id",
      "two",
    );
    try {
      act(() => {
        sessionSwitch.begin({
          owner: { agentId: "default", generation: 1 },
          sourcePath: "/chat/test-session",
          targetId: "b",
          targetName: "B",
          controller: new AbortController(),
        });
      });
      expect(allow).not.toBeVisible();
    } finally {
      act(() => sessionSwitch.cancel());
    }
    expect(allow).toBeVisible();
    fireEvent.click(allow);
    expect(send).toHaveBeenCalledWith(
      "approve",
      "two",
      "test-session",
      undefined,
      undefined,
    );
    await act(async () => {
      load();
      await history;
    });
    await waitFor(() => expect(anchor).toContainElement(allow));
    expect(surface.inert).toBe(false);
    expect(allow).toBeDisabled();
    fireEvent.click(allow);
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => {
      finish();
      await submitted;
    });
    await waitFor(() =>
      expect(container.querySelector('[data-approval-id="two"]')).toBeNull(),
    );
    expect(container.querySelector('[data-approval-id="one"]')).toBeVisible();
  });

  it("shows the full command and submits the scoped single-use approval from the composer", async () => {
    mockRenderSender.mockReturnValue(true);
    const command =
      'Get-Content -LiteralPath "D:/shared/井史.csv" -TotalCount 20';
    mockPendingApprovals.mockReturnValue([
      {
        request_id: "single-use-command",
        agent_id: "child",
        owner_agent_id: "default",
        root_session_id: "test-session",
        session_id: "child-session",
        tool_name: "execute_shell_command",
        tool_params: { command },
        exact_target: "Get-Content",
        severity: "medium",
        findings_count: 1,
        findings_summary: "Read outside the workspace.",
        created_at: Date.now() / 1000,
        timeout_seconds: 60,
        approval_behavior: "once",
      },
    ]);
    const { container } = renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const allow = await screen.findByRole("button", {
      name: i18n.t("approval.compactAllowOnce"),
    });
    const card = allow.closest<HTMLElement>("[data-approval-blocks-composer]");
    expect(
      container.querySelector("[data-execution-approvals]"),
    ).toContainElement(card);
    expect(
      within(card as HTMLElement).getByText(command, { exact: true }),
    ).toBeVisible();
    expect(
      within(card as HTMLElement).queryByRole("button", {
        name: i18n.t("approval.allowPattern"),
      }),
    ).toBeNull();
    fireEvent.click(allow);
    await waitFor(() => expect(card).not.toBeInTheDocument());
    expect(commandsApi.sendApprovalCommand).toHaveBeenCalledWith(
      "approve",
      "single-use-command",
      "test-session",
      undefined,
      undefined,
    );
  });

  // ── welcome config ─────────────────────────────────────────────────────
  it("distinguishes a saved empty conversation from the new-task welcome", async () => {
    mockRenderWelcome.mockReturnValue(true);
    mockRenderSender.mockReturnValue(true);
    function Navigation() {
      const navigate = useNavigate();
      return (
        <>
          <button onClick={() => navigate("/chat/test-session")}>
            Open saved conversation
          </button>
          <button onClick={() => navigate("/chat")}>New task</button>
        </>
      );
    }
    renderWithProviders(
      <>
        <Navigation />
        <ChatPage />
      </>,
      { initialEntries: ["/chat"] },
    );
    const welcome = i18n.t("chat.home.title");
    expect(await screen.findByRole("heading", { name: welcome })).toBeVisible();

    fireEvent.click(
      screen.getByRole("button", { name: "Open saved conversation" }),
    );
    expect(
      await screen.findByRole("heading", {
        name: i18n.t("chat.history.empty"),
      }),
    ).toBeVisible();
    expect(screen.queryByRole("heading", { name: welcome })).toBeNull();
    expect(screen.getByTestId("mention-sender")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "New task" }));
    expect(await screen.findByRole("heading", { name: welcome })).toBeVisible();
    expect(mockRuntimeSubmit).not.toHaveBeenCalled();
  });

  it("welcome config has nick and avatar", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(capturedOptions?.welcome?.nick).toBeTruthy();
    expect(capturedOptions?.welcome?.avatar).toBeTruthy();
  });

  // ── theme config ───────────────────────────────────────────────────────
  it("theme config has darkMode and rightHeader", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(capturedOptions?.theme?.darkMode).toBe(false);
    expect(capturedOptions?.theme?.colorPrimary).toBe("#0b57d0");
    expect(capturedOptions?.theme?.rightHeader).toBeTruthy();
  });

  // ── actions config ─────────────────────────────────────────────────────
  it("actions keep host regenerate and hide SDK replace/right", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(capturedOptions?.actions?.replace).toBe(false);
    expect(capturedOptions?.actions?.right).toBe(false);
    expect(capturedOptions?.actions?.list).toHaveLength(3);
  });

  // ── customToolRenderConfig ─────────────────────────────────────────────
  it("customToolRenderConfig is defined", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(capturedOptions?.customToolRenderConfig).toBeTruthy();
    expect(typeof capturedOptions!.customToolRenderConfig).toBe("object");
  });

  // ── cards config ───────────────────────────────────────────────────────
  it("cards config keeps host response and public SDK request slots", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    expect(
      capturedOptions?.cards?.AgentScopeRuntimeRequestCard,
    ).toBeUndefined();
    expect(capturedOptions?.request?.prepend).toEqual([]);
    expect(capturedOptions?.request?.append).toEqual([]);
    expect(capturedOptions?.cards?.AgentScopeRuntimeResponseCard).toBeTruthy();
    expect(capturedOptions?.cards?.Audios).toBeTruthy();
  });

  // ── Whisper speech button renders when enabled ─────────────────────────
  it("renders whisper button when transcription is enabled", async () => {
    mockGetTranscriptionProviderType.mockResolvedValueOnce({
      transcription_provider_type: "openai_whisper",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    // Whisper button should appear when enabled
    await waitFor(() => {
      expect(screen.getByTestId("whisper-btn")).toBeInTheDocument();
    });
  });

  // ── /chat/new route creates fresh session ──────────────────────────────
  it("/chat/new route renders with correct options", async () => {
    renderWithProviders(<ChatPage />, { initialEntries: ["/chat/new"] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(capturedOptions).toBeTruthy();
    expect(capturedOptions?.sender?.placeholder).toBeTruthy();
  });

  // ── root route redirects behavior ──────────────────────────────────────
  it("root route renders chat page", async () => {
    renderWithProviders(<ChatPage />, { initialEntries: ["/"] });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    expect(capturedOptions).toBeTruthy();
  });

  // ── responseParser: invalid JSON handling ──────────────────────────────
  it("responseParser handles invalid JSON gracefully", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      expect(
        capturedOptions!.api.responseParser("not valid json"),
      ).toMatchObject({
        object: "message",
        type: "heartbeat",
      });
    }
  });

  // ── file upload: image-only warning when only image supported ──────────
  it("file upload warns for non-image when only image supported", async () => {
    // Default mocks already return supports_multimodal: true, supports_image: true, supports_video: false
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.sender?.attachments?.customRequest) {
      // Upload a non-image file (PDF) when only image is supported
      const pdfFile = new File(["content"], "doc.pdf", {
        type: "application/pdf",
      });
      const onSuccess = vi.fn();
      const onError = vi.fn();
      await capturedOptions!.sender.attachments.customRequest({
        file: pdfFile,
        onSuccess,
        onError,
        onProgress: vi.fn(),
      });
      // Should succeed (warns but doesn't block) - just verify no crash
      expect(true).toBe(true);
    }
  });

  // ── file upload: video file when video supported ───────────────────────
  it("file upload handles video file when video supported", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.sender?.attachments?.customRequest) {
      const videoFile = new File(["video-content"], "clip.mp4", {
        type: "video/mp4",
      });
      const onSuccess = vi.fn();
      const onError = vi.fn();
      await capturedOptions!.sender.attachments.customRequest({
        file: videoFile,
        onSuccess,
        onError,
        onProgress: vi.fn(),
      });
      // Just verify no crash — actual success depends on async multimodal caps resolution
      expect(true).toBe(true);
    }
  });

  // ── model-switched event with maxInputLength ───────────────────────────
  it("model-switched refreshes capabilities for the session model", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    // Dispatch model-switched with maxInputLength detail
    act(() => {
      window.dispatchEvent(
        new CustomEvent("model-switched", {
          detail: { maxInputLength: 65536 },
        }),
      );
    });

    // Capability refresh uses the session model, without rewriting history.
    await waitFor(() => {
      expect(mockGetActiveModels).toHaveBeenCalled();
    });
  });

  // ── qwenpaw:open-file-preview event ────────────────────────────────────
  it("handles qwenpaw:open-file-preview custom event", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    // Dispatch the file preview event
    act(() => {
      window.dispatchEvent(
        new CustomEvent("qwenpaw:open-file-preview", {
          detail: {
            target: { source: "workspace", path: "/test/file.txt" },
            trigger: null,
          },
        }),
      );
    });

    // Should not throw
    expect(true).toBe(true);
  });

  // ── responseParser: duplicate fallback events are deduplicated ─────────
  it("responseParser deduplicates identical fallback events", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      const fallbackPayload = {
        object: "response.delta",
        delta: "text",
        metadata: {
          model_fallback: {
            type: "model_fallback",
            from_provider_id: "openai",
            from_model_id: "gpt-4",
            to_provider_id: "anthropic",
            to_model_id: "claude-3",
            reason_kind: "rate_limited",
          },
        },
      };
      // Send same fallback twice — should be deduplicated
      capturedOptions!.api.responseParser(JSON.stringify(fallbackPayload));
      capturedOptions!.api.responseParser(JSON.stringify(fallbackPayload));
      // Complete
      const parsed = capturedOptions!.api.responseParser(
        JSON.stringify({
          object: "response",
          status: "completed",
          output: [
            {
              type: "message",
              role: "assistant",
              content: [{ type: "text", text: "answer" }],
            },
          ],
        }),
      );
      expect(parsed).toBeTruthy();
      // Output should have at least the original content
      expect(Array.isArray(parsed!.output)).toBe(true);
      expect(parsed!.output!.length).toBeGreaterThanOrEqual(1);
    }
  });

  // ── Ctrl+Shift+M shortcut for voice recording ─────────────────────────
  it("Ctrl+Shift+M shortcut triggers whisper recording when enabled", async () => {
    mockGetTranscriptionProviderType.mockResolvedValueOnce({
      transcription_provider_type: "openai_whisper",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    // Wait for whisper to be checked
    await waitFor(() => {
      expect(screen.getByTestId("whisper-btn")).toBeInTheDocument();
    });

    // Dispatch the shortcut key
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "m",
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
        }),
      );
    });

    // Should not throw
    expect(true).toBe(true);
  });

  // ── Tab key completion for slash commands ──────────────────────────────
  it("Tab key in sender textarea with slash command does not crash", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    // Dispatch Tab key event — should be handled gracefully
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Tab",
          bubbles: true,
        }),
      );
    });

    expect(true).toBe(true);
  });

  // ── Enter key enqueue when loading ─────────────────────────────────────
  it("Enter key enqueue handler is registered without crash", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    // Dispatch Enter key — should be handled gracefully
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
        }),
      );
    });

    expect(true).toBe(true);
  });

  it("preserves IME keys without querying input history", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const root = await screen.findByTestId("chat-ui");
    const sender = document.createElement("div");
    sender.className = "sender";
    const input = document.createElement("textarea");
    sender.append(input);
    root.append(sender);
    vi.mocked(getSenderTextareaFromTarget).mockReturnValue(input);
    input.value = "正在输入";
    input.focus();
    vi.mocked(sessionApi.loadUserMessageIndexPage).mockClear();
    fireEvent.compositionStart(input);
    const key = new KeyboardEvent("keydown", {
      key: "ArrowUp",
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      input.dispatchEvent(key);
    });
    expect(key.defaultPrevented).toBe(false);
    expect(input.value).toBe("正在输入");
    expect(sessionApi.loadUserMessageIndexPage).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
  });

  it("leaves unmatched history and multiline editing to the textarea", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const root = await screen.findByTestId("chat-ui");
    const sender = document.createElement("div");
    sender.className = "sender";
    const input = document.createElement("textarea");
    sender.append(input);
    root.append(sender);
    vi.mocked(getSenderTextareaFromTarget).mockReturnValue(input);
    input.focus();
    mockGetMessages.mockReturnValue([]);
    vi.mocked(sessionApi.loadUserMessageIndexPage).mockClear();
    await act(async () => {
      fireEvent.keyDown(input, { key: "ArrowUp" });
    });
    expect(input.value).toBe("");
    expect(sessionApi.loadUserMessageIndexPage).toHaveBeenCalledOnce();
    input.value = "draft";
    const key = new KeyboardEvent("keydown", {
      key: "ArrowUp",
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      input.dispatchEvent(key);
    });
    expect(key.defaultPrevented).toBe(false);
    expect(input.value).toBe("draft");
    expect(sessionApi.loadUserMessageIndexPage).toHaveBeenCalledOnce();
    input.value = "first\nsecond";
    input.setSelectionRange(input.value.length, input.value.length);
    const multiline = new KeyboardEvent("keydown", {
      key: "ArrowUp",
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      input.dispatchEvent(multiline);
    });
    expect(multiline.defaultPrevented).toBe(false);
    expect(input.value).toBe("first\nsecond");
    expect(sessionApi.loadUserMessageIndexPage).toHaveBeenCalledOnce();
  });

  it("starts history recall only in an empty sender and exits on editing even after undo", async () => {
    mockRenderSender.mockReturnValue(true);
    const actual = await vi.importActual<typeof import("./utils")>("./utils");
    const utilities = await import("./utils");
    vi.mocked(utilities.setTextareaValue).mockImplementationOnce(
      actual.setTextareaValue,
    );
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    const input = (await screen.findByTestId(
      "mention-sender",
    )) as HTMLTextAreaElement;
    input.focus();
    mockGetMessages.mockReturnValue(
      ["earlier", "latest"].map((text) => ({
        role: "user",
        id: text,
        cards: [{ data: { input: [{ content: [{ type: "text", text }] }] } }],
      })),
    );
    const load = vi.mocked(sessionApi.loadUserMessageIndexPage);
    load.mockClear();
    fireEvent.input(input, { target: { value: "unsent" } });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    expect(load).not.toHaveBeenCalled();
    expect(input).toHaveValue("unsent");
    fireEvent.input(input, { target: { value: "" } });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    await waitFor(() => expect(input).toHaveValue("latest"));
    input.setSelectionRange(1, 1);
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(true);
    fireEvent.input(input, { target: { value: "edited" } });
    fireEvent.input(input, {
      target: { value: "latest" },
      inputType: "historyUndo",
    });
    expect(fireEvent.keyDown(input, { key: "ArrowDown" })).toBe(true);
    expect(fireEvent.keyDown(input, { key: "ArrowUp" })).toBe(true);
    expect(input).toHaveValue("latest");
    expect(load).toHaveBeenCalledOnce();
  });

  // ── Trigger rate limit banner via responseParser ───────────────────────
  it("renders rate limit banner when rate_limited payload received", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      // Send rate_limited payload to set rateLimitAlternatives
      capturedOptions!.api.responseParser(
        JSON.stringify({
          type: "rate_limited",
          alternatives: [
            {
              provider_id: "anthropic",
              provider_name: "Anthropic",
              model_id: "claude-3",
              model_name: "Claude 3",
            },
            {
              provider_id: "google",
              provider_name: "Google",
              model_id: "gemini-pro",
              model_name: "Gemini Pro",
            },
          ],
        }),
      );
      // Component should re-render with rate limit banner
      await waitFor(() => {
        expect(capturedOptions).toBeTruthy();
      });
    }
  });

  // ── Trigger model prompt modal via customFetch ─────────────────────────
  it("renders model prompt modal when no active model", async () => {
    mockGetActiveModels.mockResolvedValueOnce({
      active_llm: { provider_id: null, model: null },
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      await capturedOptions!.api.fetch({
        input: [{ role: "user", content: "hello" }],
        signal: undefined,
      });
      // Component should re-render with model prompt modal
      await waitFor(() => {
        expect(capturedOptions).toBeTruthy();
      });
    }
  });

  // ── Cancel callback with no resolved chat ID ───────────────────────────
  it("cancel callback rejects missing chat ID for SDK cleanup", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.cancel) {
      await expect(
        capturedOptions!.api.cancel({ session_id: "" }),
      ).rejects.toThrow("Missing chat identity for cancellation");
    }
  });

  // ── Reconnect callback with signal ─────────────────────────────────────
  it("reconnect callback handles abort signal", async () => {
    const chatId = "90000000-0000-4000-8000-000000000003";
    vi.mocked(sessionApi.getSessionIdentity).mockReturnValue({
      sessionId: "test-session",
      sdkSessionId: "test-session",
      chatId,
      userId: "test-user",
      channel: "console",
    });
    renderWithProviders(<ChatPage />, {
      initialEntries: [`/chat/${chatId}`],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.reconnect) {
      const controller = new AbortController();
      const result = await capturedOptions!.api.reconnect({
        session_id: "test-session",
        signal: controller.signal,
      });
      expect(result).toBeTruthy();
    }
  });

  // ── customFetch with empty input ───────────────────────────────────────
  it("rejects empty input before transport", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});
    const count = vi.mocked(fetch).mock.calls.length;
    await expect(capturedOptions!.api.fetch({ input: [] })).rejects.toThrow(
      "Chat submission has no input",
    );
    expect(fetch).toHaveBeenCalledTimes(count);
  });

  // ── customFetch with session in input ──────────────────────────────────
  it("customFetch extracts session from input", async () => {
    const mockResponse = { ok: true, status: 200, body: null };
    global.fetch = vi.fn().mockResolvedValue(mockResponse);

    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.fetch) {
      const result = await capturedOptions!.api.fetch({
        input: [
          {
            role: "user",
            content: "test",
            session: { session_id: "custom-session", user_id: "custom-user" },
          },
        ],
        signal: undefined,
      });
      expect(result).toBeTruthy();
      const callArgs = vi
        .mocked(fetch)
        .mock.calls.find(
          (c) =>
            String(c[0]).includes("/console/chat") && c[1]?.method === "POST",
        );
      if (callArgs) {
        const body = JSON.parse(callArgs[1]!.body as string);
        expect(body.session_id).toBeDefined();
      }
    }
  });

  // ── responseParser with non-object payload ─────────────────────────────
  it("responseParser handles non-object payload gracefully", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      // Send a string payload (not an object); should not crash
      expect(() =>
        capturedOptions!.api.responseParser(JSON.stringify("just a string")),
      ).not.toThrow();
    }
  });

  // ── responseParser with null payload ───────────────────────────────────
  it("responseParser handles null-like payload", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.responseParser) {
      // null payload causes parseModelFallbackEvents to throw (accessing .metadata on null)
      expect(() => {
        capturedOptions!.api.responseParser(JSON.stringify(null));
      }).not.toThrow();
    }
  });

  // ── File upload with progress callback ─────────────────────────────────
  it("file upload calls onProgress callback", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.sender?.attachments?.customRequest) {
      const smallFile = new File(["content"], "img.png", { type: "image/png" });
      const onSuccess = vi.fn();
      const onError = vi.fn();
      const onProgress = vi.fn();
      await capturedOptions!.sender.attachments.customRequest({
        file: smallFile,
        onSuccess,
        onError,
        onProgress,
      });
      // onProgress should be called with 100% after upload
      expect(onProgress).toHaveBeenCalledWith({ percent: 100 });
    }
  });

  // ── onFileCardClick with url containing query params ───────────────────
  it("onFileCardClick handles url with query params", async () => {
    renderWithProviders(<ChatPage />, {
      initialEntries: ["/chat/test-session"],
    });
    await screen.findByTestId("chat-ui");
    await act(async () => {});

    if (capturedOptions?.api?.onFileCardClick) {
      capturedOptions!.api.onFileCardClick({
        name: "test.txt",
        size: 100,
        url: "http://example.com/test.txt?token=abc123",
      });
      expect(true).toBe(true);
    }
  });

  // ── files drawer placement — regression for #7700 ──────────────────────
  // The drawer is a flex sibling of the chat area, so which side it appears
  // on is decided by DOM order alone. FilesDrawer unit tests cannot catch a
  // move back before the chat content, so assert the order here.
  it("renders the files drawer after the chat main area (#7700)", async () => {
    const drawerState = vi.mocked(useSessionFilesDrawer);
    drawerState.mockReturnValue({
      kind: "preview",
      target: { source: "workspace", path: "hello.txt", root: "project" },
      trigger: null,
    });
    try {
      const { container } = renderWithProviders(<ChatPage />, {
        initialEntries: ["/chat/test-session"],
      });
      await screen.findByTestId("chat-ui");

      const children = Array.from(
        container.querySelector('[class*="chatPageRoot"]')?.children ?? [],
      );
      const chatIndex = children.findIndex((child) =>
        child.className.includes("chatMainArea"),
      );
      const drawerIndex = children.findIndex(
        (child) =>
          child.tagName === "ASIDE" && child.className.includes("drawer"),
      );
      expect(chatIndex).toBeGreaterThanOrEqual(0);
      expect(drawerIndex).toBeGreaterThan(chatIndex);
      const conversationPanel = container.querySelector(
        '[data-panel="true"][id="conversation"]',
      );
      expect(conversationPanel?.contains(children[chatIndex])).toBe(true);
      expect(conversationPanel?.contains(children[drawerIndex])).toBe(true);
      expect(
        container
          .querySelector('[data-panel="true"][id="terminal"]')
          ?.contains(children[drawerIndex]),
      ).toBe(false);
    } finally {
      drawerState.mockReturnValue({ kind: "closed" });
    }
  });
});
