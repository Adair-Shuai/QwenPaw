import { useMemoizedFn } from "ahooks";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../../../api/request";
import { chatApi } from "../../../api/modules/chat";
import {
  getApiToken,
  getApiUrl,
  isAuthStorageChange,
} from "../../../api/config";
import {
  listExpertChats,
  takeExpertDirectory,
} from "../../../features/expert-chat/directoryPrefetch";
import type { AgentSummary, ChatSpec } from "../../../api/types";
import { useAgentStore } from "../../../stores/agentStore";
import {
  findSessionByReference,
  SESSION_LIST_REFRESH_EVENT,
  useSessionListStore,
} from "../../../stores/sessionListStore";
import { getAgentDisplayName } from "../../../utils/agentDisplayName";
import { isAgentAvailableInChat } from "../../../utils/agentVisibility";
import { createClientMessageId } from "../../../utils/clientMessageId";
import {
  rotatePendingComposer,
  getDraftStorageKey,
  handoverDraftToSession,
  parseDraft,
} from "../chatInputDraft";
import { useAppMessage } from "../../../hooks/useAppMessage";
import { CHAT_BASE_PATH, buildChatPath } from "../../../utils/sessionRoute";
import {
  captureAgentMentionContext,
  getSubmittedAgentMention,
  withExpertGroupDispatch,
} from "../agentMentionSubmission";
import type { AgentMentionModesSnapshot } from "../components/agentMentionModes";
import { extractLeadingCommandName } from "../components/skillSuggestions";
import type { ExpertChatEntry } from "../components/ExpertChatNavigation";
import { isEmbeddedSideChat } from "../embeddedSideChat";
import { readOrchestrationPrompt } from "../readOrchestrationPrompt";

function expertRequestStatus(error: unknown) {
  if (error instanceof ApiError) return error.status;
  // The shared request layer handles sign-in before parsing API error bodies.
  if (error instanceof Error && error.message === "Not authenticated")
    return 401;
  return 0;
}

interface ExpertGroup {
  id: string;
  name: string;
  members: string[];
}

function getGroup(meta?: Record<string, unknown>): ExpertGroup | undefined {
  const value = meta?.ugsci_expert_group as Partial<ExpertGroup> | undefined;
  if (
    value &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    Array.isArray(value.members) &&
    value.members.length &&
    value.members.every((id) => typeof id === "string" && id.length)
  )
    return value as ExpertGroup;
}

type ReadDirectory = (owner: string) => Promise<ChatSpec[]>;

interface WorkspaceEntry extends ExpertChatEntry {
  group?: ExpertGroup;
}

const NO_MEMBERS: string[] = [];
const NO_AGENTS: AgentSummary[] = [];

export function captureExpertGroupMentionContext(
  text: string,
  agents: AgentSummary[],
  displayName: (agent: AgentSummary) => string,
  context: Record<string, unknown> | undefined,
  modes: AgentMentionModesSnapshot | undefined,
  memberIds: readonly string[],
  originalText = text,
) {
  const retry = getSubmittedAgentMention(context);
  if (retry?.retryAgentId) {
    const prefix = text.endsWith(originalText)
      ? text.slice(0, text.length - originalText.length)
      : "";
    const task =
      readOrchestrationPrompt(retry.requestText)?.text === originalText
        ? retry.retryTask ?? originalText
        : originalText;
    return withExpertGroupDispatch(
      context ?? {},
      originalText,
      [retry.retryAgentId],
      prefix,
      task,
    );
  }
  const explicit = captureAgentMentionContext(
    text,
    agents,
    displayName,
    context,
    modes,
  );
  if (
    !memberIds.length ||
    getSubmittedAgentMention(explicit) ||
    extractLeadingCommandName(originalText)
  )
    return explicit;

  // The loop selector may have prefixed the original input with "/goal ".
  // The command parser needs that prefix at the start of the final wire text.
  const command = text !== originalText && extractLeadingCommandName(text);
  const prefix = command ? "/" + command + " " : "";
  return withExpertGroupDispatch(explicit, originalText, memberIds, prefix);
}

export function useExpertChatWorkspace(
  enabled: boolean,
  chatId?: string,
  prefetchHistory?: (id: string, agent: string, signal: AbortSignal) => void,
) {
  const selectedAgent = useAgentStore((state) => state.selectedAgent);
  const storedAgents = useAgentStore((state) => state.agents);
  const { t } = useTranslation();
  const navigate = useNavigate();
  // BrowserRouter updates the address before it commits the new Chat. Keep
  // the old composer and its approvals inert during that render as well.
  const [navigating, startNavigation] = useTransition();
  const { search, state, key: locationKey } = useLocation();
  const embeddedSideChat = isEmbeddedSideChat(search);
  const reading = useRef<{
    id: string;
    agent: string;
    controller: AbortController;
  }>();
  const cancelRead = useCallback(() => {
    reading.current?.controller.abort();
    reading.current = undefined;
  }, []);
  useEffect(() => cancelRead, [cancelRead]);
  useEffect(() => {
    const pending = reading.current;
    if (
      pending &&
      (!enabled || pending.agent !== selectedAgent || pending.id !== chatId)
    )
      cancelRead();
  }, [enabled, selectedAgent, chatId, locationKey, cancelRead]);
  const draft =
    enabled && !chatId && state?.expertTopic?.owner === selectedAgent
      ? (state.expertTopic as {
          owner: string;
          title: string;
          group?: ExpertGroup;
          storageKey: string;
        })
      : undefined;
  const { message } = useAppMessage();
  const describeOwners = (ids: string[]) =>
    ids
      .map((id) => {
        const known = storedAgents?.find((agent) => agent.id === id);
        return known ? getAgentDisplayName(known, t) : id;
      })
      .join(t("expertChat.nameSeparator", ", "));
  // Topic allocation is shared by draft handover and send. A locale or
  // roster update must not recreate an in-flight write.
  const createError = useMemoizedFn((owner: string, error: unknown) => {
    const names = describeOwners([owner]);
    const status = expertRequestStatus(error);
    if (status === 401)
      return new Error(t("expertChat.createSignIn", { names }));
    if (status === 403)
      return new Error(t("expertChat.createDenied", { names }));
    return new Error(t("expertChat.createFailed", { names }));
  });
  const allocateTopic = useMemo(() => {
    if (!draft) return undefined;
    const token = getApiToken();
    const api = getApiUrl("/chats");
    const sameAccount = () =>
      token === getApiToken() && api === getApiUrl("/chats");
    let pending: Promise<ChatSpec> | undefined;
    return () => {
      if (!sameAccount())
        return Promise.reject(
          new DOMException("Account changed", "AbortError"),
        );
      const previousChat = useAgentStore.getState().getLastChatId(draft.owner);
      pending ??= chatApi
        .createChat(
          {
            session_id: createClientMessageId(),
            user_id: "default",
            channel: "console",
            name: draft.title,
            meta: draft.group ? { ugsci_expert_group: draft.group } : {},
          },
          draft.owner,
        )
        .then((chat) => {
          if (!sameAccount())
            throw new DOMException("Account changed", "AbortError");
          // The user may have left before the server returned the durable ID.
          if (localStorage.getItem(draft.storageKey)) {
            handoverDraftToSession(draft.owner, chat.id, draft.storageKey);
            const store = useAgentStore.getState();
            if (
              !embeddedSideChat &&
              store.getLastChatId(draft.owner) === previousChat
            )
              store.setLastChatId(draft.owner, chat.id);
          }
          document.dispatchEvent(new Event(SESSION_LIST_REFRESH_EVENT));
          return chat;
        })
        .catch((error) => {
          pending = undefined;
          if (error?.name === "AbortError") throw error;
          if (!sameAccount())
            throw new DOMException("Account changed", "AbortError");
          throw createError(draft.owner, error);
        });
      return pending;
    };
  }, [draft, createError, embeddedSideChat]);
  useEffect(() => {
    if (!draft || !allocateTopic) return;
    return () => {
      if (parseDraft(localStorage.getItem(draft.storageKey))?.value.trim()) {
        void allocateTopic().catch((error) => {
          if (error?.name !== "AbortError") message.error(error.message);
        });
      }
    };
  }, [draft, allocateTopic, message]);
  const agents = useMemo(
    () =>
      enabled
        ? (storedAgents || NO_AGENTS).filter(
            (agent) => agent.enabled && isAgentAvailableInChat(agent),
          )
        : NO_AGENTS,
    [enabled, storedAgents],
  );
  const [catalog, setCatalog] = useState(() => new Map<string, ChatSpec[]>());
  const directory = useRef<ReadDirectory | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(() => new Map<string, number>());
  const [retrying, setRetrying] = useState(false);
  const retryOwner = useRef<AbortController | null>(null);
  const [version, setVersion] = useState(0);
  const [focusRevision, setFocusRevision] = useState(0);
  const refreshing = useRef(false);
  const accountEpoch = useRef(0);
  const activeDirectory = useRef<AbortController>();
  const onRetry = useCallback(() => {
    activeDirectory.current?.abort();
    setCatalog(new Map());
    setFailed(new Map());
    setVersion((previous) => previous + 1);
  }, []);
  const ownerKey = JSON.stringify(agents.map((agent) => agent.id));
  const account = accountEpoch.current;
  const visit = useMemo(
    () => ({ enabled, chatId, ownerKey, selectedAgent, account }),
    [enabled, chatId, ownerKey, selectedAgent, account],
  );
  const currentVisit = useRef<object | null>(visit);
  currentVisit.current = visit;
  useEffect(() => {
    currentVisit.current = visit;
    return () => {
      if (currentVisit.current === visit) currentVisit.current = null;
    };
  }, [visit]);
  const selection = useRef(0);
  const creating = useRef(new Map<string, Promise<ChatSpec>>());
  const registered = useSessionListStore((state) =>
    chatId && useAgentStore.getState().selectedAgent === selectedAgent
      ? findSessionByReference(
          state.sessions,
          chatId,
          state.resolvedRouteSession,
        )
      : undefined,
  );

  useEffect(() => {
    if (!enabled) return;
    let api = getApiUrl("/chats");
    let token = getApiToken();
    const changeAccount = () => {
      api = getApiUrl("/chats");
      token = getApiToken();
      ++accountEpoch.current;
      ++selection.current;
      directory.current = null;
      creating.current.clear();
      onRetry();
    };
    const onFocus = () => {
      if (api !== getApiUrl("/chats") || token !== getApiToken()) {
        changeAccount();
      } else if (!refreshing.current && !retryOwner.current) {
        // Reconcile each owner's catalog in place, preserving the visible rows
        // and their revision-keyed previews while the same account is active.
        refreshing.current = true;
        setFocusRevision((previous) => previous + 1);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (isAuthStorageChange(event, token)) changeAccount();
    };
    window.addEventListener("qwenpaw:auth-changed", changeAccount);
    window.addEventListener("storage", onStorage);
    document.addEventListener(SESSION_LIST_REFRESH_EVENT, onRetry);
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("qwenpaw:auth-changed", changeAccount);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener(SESSION_LIST_REFRESH_EVENT, onRetry);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, onRetry]);

  const ownerNames = useMemo(
    () =>
      new Map(agents.map((agent) => [agent.id, getAgentDisplayName(agent, t)])),
    [agents, t],
  );
  const toEntry = useCallback(
    (chat: ChatSpec, agentId: string): WorkspaceEntry => {
      const ownerName = ownerNames.get(agentId);
      // Existing channel and automated tasks stay accessible in History.
      // Opening a contact resumes only that expert's Console conversations.
      const consoleChat =
        (!chat.channel || chat.channel === "console") &&
        (!chat.source || chat.source === "chat");
      // Older chat_with_agent releases used the ordinary source. Match the
      // generated runtime ID against both owners, never the editable title.
      const handoffPrefix = chat.user_id + ":to:" + agentId + ":";
      const legacyHandoff =
        consoleChat &&
        !!chat.user_id &&
        chat.session_id?.startsWith(handoffPrefix) &&
        /^\d{13}:[a-f0-9]{8}$/.test(
          chat.session_id.slice(handoffPrefix.length),
        );
      const ordinary = consoleChat && !legacyHandoff;
      const group = ordinary ? getGroup(chat.meta) : undefined;
      const historyKind = ordinary
        ? undefined
        : chat.source === "cron"
        ? chat.session_id?.startsWith("simulation:")
          ? "simulation"
          : "cron"
        : chat.source === "subagent" || legacyHandoff
        ? "subagent"
        : "channel";
      return {
        agentId,
        group,
        members: group?.members,
        historyKind,
        channel: chat.channel,
        userId: chat.user_id,
        sessionId: chat.session_id,
        status: chat.status,
        lastFinishedAt: chat.last_finished_at ?? null,
        parentSessionId: chat.parent_session_id,
        rootSessionId: chat.root_session_id,
        id: chat.id,
        title: chat.name || t("chat.newChat", "新对话"),
        updatedAt: [chat.updated_at, chat.last_finished_at, chat.created_at]
          .filter((stamp): stamp is string => !!stamp)
          .sort()
          .pop(),
        pinned: chat.pinned,
        archived: chat.archived,
        conversationId: group
          ? "group:" + group.id
          : ordinary
          ? "agent:" + agentId
          : "chat:" + chat.id,
        conversationTitle:
          group?.name ||
          (ordinary && ownerName !== undefined ? ownerName : chat.name),
        kind: group ? "group" : "direct",
      };
    },
    [ownerNames, t],
  );

  useEffect(() => {
    const controller = new AbortController();
    activeDirectory.current = controller;
    retryOwner.current = null;
    setRetrying(false);
    const { signal } = controller;
    const owners = JSON.parse(ownerKey) as string[];
    if (!enabled || !owners.length) {
      refreshing.current = false;
      setCatalog(new Map());
      setFailed(new Map());
      setLoading(false);
      return () => controller.abort();
    }
    setLoading(true);
    refreshing.current = true;
    setFailed(new Map());
    const requests = new Map<string, Promise<ChatSpec[]>>();
    function read(owner: string) {
      const previous = requests.get(owner);
      if (previous) return previous;
      const pending = (
        takeExpertDirectory(owner, signal) || listExpertChats(owner, signal)
      )
        .then((chats) => {
          if (!signal.aborted) {
            setCatalog((old) => new Map(old).set(owner, chats));
            setFailed((old) => {
              if (!old.has(owner)) return old;
              const next = new Map(old);
              next.delete(owner);
              return next;
            });
          }
          return chats;
        })
        .catch((error: unknown) => {
          if (!signal.aborted) {
            setCatalog((old) => new Map(old).set(owner, []));
            // A rejected promise must not poison future reads of this owner.
            requests.delete(owner);
            const status = expertRequestStatus(error);
            setFailed((old) => new Map(old).set(owner, status));
          }
          throw error;
        });
      requests.set(owner, pending);
      return pending;
    }
    directory.current = read;
    let cursor = 0;
    async function worker() {
      while (!signal.aborted && cursor < owners.length) {
        const owner = owners[cursor++];
        await read(owner).catch(() => undefined);
      }
    }
    void Promise.all(
      Array.from({ length: Math.min(4, owners.length) }, worker),
    ).then(() => {
      if (!signal.aborted) {
        refreshing.current = false;
        setLoading(false);
      }
    });
    return () => {
      controller.abort();
      directory.current = null;
    };
  }, [ownerKey, enabled, version, focusRevision]);

  // Startup can outlast the first directory read. Revisit a failed owner
  // once on readiness, without disturbing healthy rows or replaying a write.
  const startingOwners = useRef(new Set<string>());
  useEffect(() => {
    const pending = startingOwners.current;
    const owners = new Set(agents.map((agent) => agent.id));
    for (const id of pending) if (!owners.has(id)) pending.delete(id);
    for (const { id, startup_status: status } of agents) {
      if (status === "starting" || status === "pending") pending.add(id);
      else if (
        status === "running" &&
        pending.has(id) &&
        (failed.has(id) || catalog.has(id))
      ) {
        pending.delete(id);
        const code = failed.get(id);
        if (code !== undefined && (code === 0 || code >= 500)) {
          void directory.current?.(id).catch(() => undefined);
        }
      }
    }
  }, [agents, failed, catalog]);

  // Each owner arrives independently. Reuse the unchanged immutable batches
  // until a locale/name change, and let navigation sort the combined list once.
  const entriesForOwner = useMemo(() => {
    const batches = new WeakMap<ChatSpec[], WorkspaceEntry[]>();
    return (agentId: string, chats?: ChatSpec[]) => {
      if (!chats?.length) return [];
      const previous = batches.get(chats);
      if (previous?.[0]?.agentId === agentId) return previous;
      const entries = chats.map((chat) => toEntry(chat, agentId));
      batches.set(chats, entries);
      return entries;
    };
  }, [toEntry]);
  const sessions = useMemo(
    () => agents.flatMap(({ id }) => entriesForOwner(id, catalog.get(id))),
    [catalog, agents, entriesForOwner],
  );
  const canonicalId = registered?.realId || registered?.id || chatId;
  const active = sessions.find(
    (entry) => entry.agentId === selectedAgent && entry.id === canonicalId,
  );
  const group =
    draft?.group ?? (active ? active.group : getGroup(registered?.meta));
  const activeGroupMemberIds = group?.members || NO_MEMBERS;
  const unavailable = activeGroupMemberIds.filter(
    (id) =>
      !(storedAgents || NO_AGENTS).some(
        (agent) =>
          agent.id === id && agent.enabled && isAgentAvailableInChat(agent),
      ),
  );
  const [continued, setContinued] = useState<{
    visit: typeof visit;
    missing: string;
  }>();
  const missing = JSON.stringify(unavailable);
  const canContinue =
    unavailable.length > 0 &&
    storedAgents?.some(
      (agent) =>
        agent.id === selectedAgent &&
        agent.enabled &&
        isAgentAvailableInChat(agent),
    );
  const continuing =
    canContinue && continued?.visit === visit && continued.missing === missing;
  const ready =
    (!unavailable.length || !!continuing) &&
    (!enabled || !chatId || chatId === "new" || !!(registered || active));
  const loadError = unavailable.length
    ? t("expertChat.missingMembers", {
        defaultValue: "群成员不可用：{{names}}",
        names: describeOwners(unavailable),
      })
    : failed.size
    ? Array.from(new Set(failed.values()), (status) => {
        const names = describeOwners(
          [...failed].filter(([, code]) => code === status).map(([id]) => id),
        );
        if (status === 503)
          return t("expertChat.directoryUnavailable", { names });
        if (status === 403) return t("expertChat.directoryDenied", { names });
        if (status === 401) return t("expertChat.directorySignIn", { names });
        return t("expertChat.listFailed", { names });
      }).join(" ")
    : undefined;

  const onOpenSession = (
    requested: ExpertChatEntry,
    resumeConversation = false,
  ) => {
    ++selection.current;
    const rememberedId =
      resumeConversation && requested.conversationId
        ? useAgentStore.getState().lastChatIdByAgent?.[requested.agentId]
        : undefined;
    const remembered =
      rememberedId &&
      sessions.find(
        (candidate) =>
          candidate.id === rememberedId &&
          !candidate.archived &&
          candidate.agentId === requested.agentId &&
          candidate.conversationId === requested.conversationId,
      );
    const entry = remembered || requested;
    if (
      entry.id === chatId &&
      entry.agentId === selectedAgent &&
      !entry.messageId &&
      !entry.approvalId &&
      !new URLSearchParams(search).has("searchMessage")
    )
      return;
    const params = new URLSearchParams({ agent: entry.agentId });
    if (embeddedSideChat) params.set("sidePanel", "1");
    if (
      import.meta.env.DEV &&
      new URLSearchParams(search).get("previewLayout") === "experts"
    ) {
      params.set("previewLayout", "experts");
    }
    if (entry.messageId) params.set("searchMessage", entry.messageId);
    if (entry.approvalId) params.set("approval", entry.approvalId);
    if (
      reading.current?.id !== entry.id ||
      reading.current.agent !== entry.agentId
    ) {
      cancelRead();
      if (
        prefetchHistory &&
        entry.id !== chatId &&
        entry.agentId === selectedAgent &&
        !entry.messageId
      ) {
        const controller = new AbortController();
        reading.current = { id: entry.id, agent: selectedAgent, controller };
        prefetchHistory(entry.id, selectedAgent, controller.signal);
      }
    }
    startNavigation(() => {
      navigate(buildChatPath(entry.id) + "?" + params.toString());
    });
  };

  const create = async (
    owner: string,
    title: string,
    descriptor?: ExpertGroup,
    intent = ++selection.current,
    key = createClientMessageId(),
  ) => {
    if (!title.trim() || !agents.some((agent) => agent.id === owner))
      throw new Error(
        t("expertChat.invalidSession", "请选择可用专家并填写名称"),
      );
    let pending = creating.current.get(key);
    if (!pending) {
      pending = chatApi
        .createChat(
          {
            session_id: createClientMessageId(),
            user_id: "default",
            channel: "console",
            name: title.trim(),
            meta: descriptor ? { ugsci_expert_group: descriptor } : {},
          },
          owner,
        )
        .then((chat) => {
          if (account !== accountEpoch.current) return chat;
          document.dispatchEvent(new Event(SESSION_LIST_REFRESH_EVENT));
          if (currentVisit.current === visit) {
            setCatalog((old) =>
              new Map(old).set(owner, [
                chat,
                ...(old.get(owner) || []).filter(
                  (entry) => entry.id !== chat.id,
                ),
              ]),
            );
          }
          return chat;
        })
        .finally(() => {
          if (creating.current.get(key) === pending)
            creating.current.delete(key);
        });
      creating.current.set(key, pending);
    }
    try {
      const chat = await pending;
      if (currentVisit.current === visit && selection.current === intent)
        onOpenSession(toEntry(chat, owner));
    } catch (error) {
      if (currentVisit.current !== visit || selection.current !== intent)
        return;
      // Avoid automatically replaying a write after an uncertain result.
      throw createError(owner, error);
    }
  };

  const onOpenContact = async (agentId: string) => {
    const intent = ++selection.current;
    const agent = agents.find((item) => item.id === agentId);
    if (!agent || !directory.current) return;
    let chats: ChatSpec[];
    for (;;) {
      const read: ReadDirectory | null = directory.current;
      if (
        !read ||
        currentVisit.current !== visit ||
        selection.current !== intent
      )
        return;
      try {
        // Prioritize a clicked contact even when its background slot is queued.
        chats = await read(agentId);
      } catch {
        if (read !== directory.current) continue;
        if (currentVisit.current !== visit || selection.current !== intent)
          return;
        throw new Error(
          t("expertChat.retryHistory", "请等待或重新加载专家的历史会话"),
        );
      }
      if (read === directory.current) break;
    }
    if (currentVisit.current !== visit || selection.current !== intent) return;
    const entries = chats
      .map((chat) => toEntry(chat, agentId))
      .filter(
        (entry) =>
          !entry.archived && entry.conversationId === "agent:" + agentId,
      )
      .sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
    const rememberedId = useAgentStore.getState().lastChatIdByAgent?.[agentId];
    const existing =
      entries.find((entry) => entry.id === rememberedId) || entries[0];
    if (existing) {
      onOpenSession(existing);
      return;
    }
    await create(
      agentId,
      getAgentDisplayName(agent, t),
      undefined,
      intent,
      "contact:" + agentId,
    );
  };
  const onCreateGroup = (
    name: string,
    memberIds: string[],
    coordinatorId = selectedAgent,
  ) => {
    const members = [...new Set(memberIds)].filter(
      (id) => id !== coordinatorId,
    );
    if (
      !members.length ||
      members.some((id) => !agents.some((agent) => agent.id === id))
    )
      return Promise.reject(
        new Error(
          t("expertChat.invalidMembers", "请至少选择一位可用的协作专家"),
        ),
      );
    return create(coordinatorId, name, {
      id: createClientMessageId(),
      name: name.trim(),
      members,
    });
  };
  const onNewTopic = (title: string, target?: ExpertChatEntry) => {
    if (target) {
      const entry = sessions.find(
        (item) => item.agentId === target.agentId && item.id === target.id,
      );
      if (!entry || entry.historyKind)
        return Promise.reject(new Error(t("expertChat.retryHistory")));
      const missingMembers = entry.group?.members.filter(
        (id) => !agents.some((agent) => agent.id === id),
      );
      if (missingMembers?.length)
        return Promise.reject(
          new Error(
            t("expertChat.missingMembers", {
              names: describeOwners(missingMembers),
            }),
          ),
        );
      ++selection.current;
      rotatePendingComposer(entry.agentId);
      const params = new URLSearchParams({ agent: entry.agentId });
      if (embeddedSideChat) params.set("sidePanel", "1");
      if (
        import.meta.env.DEV &&
        new URLSearchParams(search).get("previewLayout") === "experts"
      )
        params.set("previewLayout", "experts");
      startNavigation(() => {
        navigate(
          { pathname: CHAT_BASE_PATH, search: params.toString() },
          {
            state: {
              expertTopic: {
                owner: entry.agentId,
                title,
                group: entry.group,
                storageKey: getDraftStorageKey(entry.agentId),
              },
            },
          },
        );
      });
      if (entry.agentId !== selectedAgent)
        useAgentStore.getState().setSelectedAgent(entry.agentId);
      return Promise.resolve();
    }
    if (!ready || unavailable.length)
      return Promise.reject(
        new Error(
          t("expertChat.retryHistory", "请等待或重新加载专家的历史会话"),
        ),
      );
    return create(selectedAgent, title, group);
  };
  // Keep navigation independent of token updates in the active conversation.
  // Actions must still read the latest directory, draft and selection.
  const openSession = useMemoizedFn(onOpenSession);
  const openContact = useMemoizedFn(onOpenContact);
  const createGroup = useMemoizedFn(onCreateGroup);
  const newTopic = useMemoizedFn(onNewTopic);
  const retryDirectory = useMemoizedFn(async () => {
    const read = directory.current;
    const owner = activeDirectory.current;
    if (!owner || owner.signal.aborted || retryOwner.current) return;
    retryOwner.current = owner;
    setRetrying(true);
    try {
      if (unavailable.length) {
        await useAgentStore.getState().refreshAgents({ force: true });
        return;
      }
      if (!read) return;
      // Reuse this directory's abort signal and keep healthy rows mounted.
      const pending = [...failed.keys()];
      for (
        let i = 0;
        i < pending.length && read === directory.current;
        i += 4
      ) {
        await Promise.allSettled(pending.slice(i, i + 4).map((id) => read(id)));
      }
    } catch {
      // Keep the unavailable members and their retry action in place.
    } finally {
      if (retryOwner.current === owner && !owner.signal.aborted) {
        retryOwner.current = null;
        setRetrying(false);
      }
    }
  });
  return {
    draft,
    allocateTopic,
    navigating,
    activeConversationTitle:
      (active?.historyKind && active.title) ||
      group?.name ||
      ownerNames.get(selectedAgent),
    activeHistoryKind: active?.historyKind,
    ready,
    activeGroupMemberIds: continuing
      ? activeGroupMemberIds.filter((id) => !unavailable.includes(id))
      : activeGroupMemberIds,
    continueWithAvailable:
      canContinue && !continuing
        ? () => setContinued({ visit, missing })
        : undefined,
    coordinatorOnly: unavailable.length === activeGroupMemberIds.length,
    navigationProps: {
      agents,
      sessions,
      directoryRevision: version,
      currentAgentId: selectedAgent,
      currentSessionId: canonicalId,
      ready: ready && !unavailable.length,
      loading: loading && !catalog.size,
      loadError,
      retrying,
      onRetry: retryDirectory,
      onOpenSession: openSession,
      onOpenContact: openContact,
      onCreateGroup: createGroup,
      onNewTopic: newTopic,
    },
  };
}
