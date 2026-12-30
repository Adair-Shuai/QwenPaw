import { Button, Checkbox, Input, Modal, Select, Spin, Tooltip } from "antd";
import {
  ChevronRight,
  CircleAlert,
  Clock3,
  History,
  Menu,
  MessageSquare,
  Pin,
  Plus,
  Search,
  SearchX,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import {
  Fragment,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { getApiToken, isAuthStorageChange } from "../../../api/config";
import type { AgentSummary } from "../../../api/types/agents";
import type { ChatStatus } from "../../../api/types/chat";
import {
  sessionApprovalRequests,
  type SessionApproval,
} from "../../../hooks/sessionApprovalRequests";
import {
  hasUnseenCompletion,
  useSessionAttentionStore,
} from "../../../stores/sessionAttentionStore";
import { resolveAgentStatus } from "../../../components/AgentStatusIndicator/status";
import {
  createSearchRequestPool,
  searchWorkspace,
  type SearchResult,
} from "../../../features/global-search/search";
import { MessageSearchIndex } from "../../../features/global-search/messageSearchIndex";
import { SESSION_LIST_REFRESH_EVENT } from "../../../stores/sessionListStore";
import { getAgentDisplayName } from "../../../utils/agentDisplayName";
import { getAgentDescription } from "../../../utils/agentDescription";
import { isAgentAvailableInChat } from "../../../utils/agentVisibility";
import { useMinimaxStyle } from "../../../utils/ugsciStylePreference";
import { ExpertAvatar } from "./ExpertIdentity";
import { AgentAvatar } from "../../../components/AgentAvatar";
import {
  ExpertMessagePreview,
  ExpertPreviewCache,
} from "./ExpertMessagePreview";
import ExpertConclusions from "./ExpertConclusions";
import styles from "./ExpertChatNavigation.module.less";

function clearFilterOnEscape(event: React.KeyboardEvent<HTMLInputElement>) {
  if (
    event.key !== "Escape" ||
    event.nativeEvent.isComposing ||
    event.nativeEvent.keyCode === 229 ||
    !event.currentTarget.value
  )
    return false;
  event.preventDefault();
  event.stopPropagation();
  return true;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Marks every occurrence of the search term inside a result excerpt. */
function HighlightedText({ text, term }: { text: string; term: string }) {
  const needle = term.trim();
  if (!needle) return <>{text}</>;
  const parts = text.split(new RegExp(`(${escapeRegExp(needle)})`, "gi"));
  return (
    <>
      {parts.map((part, index) =>
        part.toLocaleLowerCase() === needle.toLocaleLowerCase() ? (
          <mark key={index}>{part}</mark>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        ),
      )}
    </>
  );
}

/** A one-line presence label shared by the contacts directory and the picker. */
function Presence({
  agent,
  compact = false,
}: {
  agent: AgentSummary;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const status = resolveAgentStatus(agent.startup_status, agent.enabled);
  const label = t(`agent.status.${status}`);
  return (
    <span
      className={styles.presence}
      data-status={status}
      data-compact={compact || undefined}
      title={label}
    >
      <i aria-hidden="true" />
      {!compact && <span>{label}</span>}
    </span>
  );
}

function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: ReactNode;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className={styles.empty} role="status">
      <span className={styles.emptyIcon} aria-hidden="true">
        {icon}
      </span>
      <strong>{title}</strong>
      {hint && <small>{hint}</small>}
      {action}
    </div>
  );
}

function ListHeading({
  icon,
  label,
  count,
}: {
  icon: ReactNode;
  label: string;
  count: number;
}) {
  return (
    <div className={styles.listHeading}>
      <span className={styles.listHeadingLabel}>
        {icon}
        <span>{label}</span>
      </span>
      <span className={styles.count} aria-hidden="true">
        {count}
      </span>
    </div>
  );
}

export interface ExpertChatEntry {
  id: string;
  agentId: string;
  title: string;
  updatedAt?: string | null;
  conversationId?: string;
  conversationTitle?: string;
  kind?: "group" | "direct";
  members?: string[];
  historyKind?: "simulation" | "cron" | "subagent" | "channel";
  channel?: string;
  userId?: string;
  sessionId?: string;
  parentSessionId?: string | null;
  rootSessionId?: string | null;
  pinned?: boolean;
  archived?: boolean;
  messageId?: string;
  approvalId?: string;
  status?: ChatStatus;
  lastFinishedAt?: string | null;
}

interface Props {
  agents: AgentSummary[];
  sessions: ExpertChatEntry[];
  approvals?: readonly SessionApproval[];
  currentAgentId: string;
  currentSessionId?: string | null;
  onOpenSession: (
    entry: ExpertChatEntry,
    resumeConversation?: boolean,
  ) => void | Promise<void>;
  onOpenContact: (agentId: string) => void | Promise<void>;
  onCreateGroup: (
    name: string,
    memberIds: string[],
    coordinatorId?: string,
  ) => Promise<void>;
  onNewTopic?: (title: string, target?: ExpertChatEntry) => Promise<void>;
  directoryRevision?: number;
  loading?: boolean;
  loadError?: string | null;
  retrying?: boolean;
  onRetry?: () => void;
  ready?: boolean;
}

type Tab = "chats" | "history" | "contacts";
type Dialog = "group" | "topic";

function HistoryDisclosure({
  label,
  items,
  renderRow,
  initiallyOpen = false,
}: {
  label: string;
  items: ExpertChatEntry[];
  renderRow: (entry: ExpertChatEntry) => ReactNode;
  initiallyOpen?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className={styles.historyDisclosure}>
        <span>{label}</span>
        <span className={styles.count} aria-hidden="true">
          {items.length}
        </span>
      </summary>
      {open && items.map(renderRow)}
    </details>
  );
}

function conversationKey(item: ExpertChatEntry) {
  return JSON.stringify([
    item.agentId,
    item.conversationId ?? (item.kind === "group" ? item.id : ""),
  ]);
}

export default function ExpertChatNavigation({
  agents,
  sessions,
  approvals,
  currentAgentId,
  currentSessionId,
  onOpenSession,
  onOpenContact,
  onCreateGroup,
  onNewTopic,
  directoryRevision = 0,
  loading,
  loadError,
  onRetry,
  retrying,
  ready = true,
}: Props) {
  const { t, i18n } = useTranslation();
  const previewRoute = useRef<{ paged?: boolean }>({});
  const latestRow = useRef(0);
  const [tab, setTab] = useState<Tab>("chats");
  const [query, setQuery] = useState("");
  const minimax = useMinimaxStyle();
  const [expanded, setExpanded] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
  const [memberQuery, setMemberQuery] = useState("");
  const [coordinator, setCoordinator] = useState(currentAgentId);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState("");
  const [hits, setHits] = useState<SearchResult[]>([]);
  const [scanning, setScanning] = useState(false);
  const [searched, setSearched] = useState(false);
  const [partial, setPartial] = useState(false);
  const scan = useRef<AbortController>();
  const [messageIndex] = useState(() => new MessageSearchIndex());
  const contacts = useMemo(
    () =>
      agents
        .filter((a) => a.enabled && isAgentAvailableInChat(a))
        .map((a) => ({ ...a, description: getAgentDescription(a, t) })),
    [agents, t],
  );
  const searchScope = useMemo(
    () => JSON.stringify(contacts.map((a) => a.id).sort()),
    [contacts],
  );
  const names = useMemo(
    () => new Map(agents.map((a) => [a.id, getAgentDisplayName(a, t)])),
    [agents, t],
  );
  // The directory can arrive before the owner's message reader. Keep the
  // shared preview queue free for ready experts, including legacy hosts
  // that omit startup_status. Status changes must not reset other previews.
  const startingOwners = useMemo(
    () =>
      new Set(
        agents
          .filter(
            (a) =>
              a.startup_status === "pending" || a.startup_status === "starting",
          )
          .map((a) => a.id),
      ),
    [agents],
  );
  const previewCache = useMemo(
    () => new ExpertPreviewCache(previewRoute.current),
    [directoryRevision, searchScope],
  );
  const contactName = (id: string) => names.get(id) || id;
  const term = query.trim().toLocaleLowerCase();
  const hasTerm = (...fields: (string | undefined)[]) =>
    fields.some((field) => field?.toLocaleLowerCase().includes(term));
  const ordered = useMemo(
    () =>
      [...sessions].sort((a, b) =>
        (b.updatedAt || "").localeCompare(a.updatedAt || ""),
      ),
    [sessions],
  );
  const seen = useSessionAttentionStore((state) => state.seenFinishedAt);
  useEffect(() => {
    const byAgent = new Map<string, ExpertChatEntry[]>();
    for (const session of sessions) {
      if (session.lastFinishedAt === undefined) continue;
      const list = byAgent.get(session.agentId) ?? [];
      list.push(session);
      byAgent.set(session.agentId, list);
    }
    for (const [agent, list] of byAgent)
      useSessionAttentionStore.getState().initializeSessions(agent, list);
  }, [sessions]);
  // A single expert row may represent many topics. Surface the most urgent
  // one, preserving its exact owner and Chat ID instead of resuming a sibling.
  const attention = useMemo(() => {
    const requests = sessionApprovalRequests(sessions, approvals);
    const byRow = new Map<
      string,
      { item: ExpertChatEntry; priority: number; approvalId?: string }
    >();
    for (const item of ordered) {
      if (item.archived || (tab === "chats" && item.historyKind)) continue;
      const approvalId = requests.get(item);
      const priority = approvalId
        ? 3
        : item.status === "running"
        ? 2
        : hasUnseenCompletion(seen, item.agentId, item)
        ? 1
        : 0;
      if (!priority) continue;
      const key =
        tab === "chats"
          ? conversationKey(item)
          : JSON.stringify([item.agentId, item.id]);
      if ((byRow.get(key)?.priority ?? 0) < priority)
        byRow.set(key, { item, priority, approvalId });
    }
    return byRow;
  }, [sessions, ordered, approvals, tab, seen]);
  const rows = useMemo(() => {
    if (tab === "contacts") return [];
    if (tab === "history") return ordered;
    const seen = new Set<string>();
    return ordered.filter((s) => {
      // UGSci merge guard: system runs and external channels are history-only.
      if (s.historyKind) return false;
      const key = conversationKey(s);
      if (s.archived || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [ordered, tab]);
  const shown = term
    ? rows.filter((s) =>
        hasTerm(s.title, s.conversationTitle, contactName(s.agentId)),
      )
    : rows;
  const visibleContacts =
    tab === "contacts" && term
      ? contacts.filter((a) => hasTerm(contactName(a.id), a.description, a.id))
      : contacts;
  const selectedEntry = sessions.find(
    (s) => s.id === currentSessionId && s.agentId === currentAgentId,
  );
  const selectedGroupTasks = useMemo(() => {
    if (
      tab !== "chats" ||
      selectedEntry?.kind !== "group" ||
      loading ||
      loadError
    )
      return [];
    // Parent references are runtime session IDs, not Chat IDs. Never infer
    // a group from the task title, shared agent, or an ambiguous reference.
    const parentTopics = new Set<string>();
    const otherTopics = new Set<string>();
    for (const entry of sessions) {
      if (!entry.sessionId || !entry.userId) continue;
      const sameGroup =
        entry.agentId === selectedEntry.agentId &&
        entry.conversationId === selectedEntry.conversationId;
      (sameGroup ? parentTopics : otherTopics).add(
        JSON.stringify([entry.userId, entry.sessionId]),
      );
    }
    return ordered.filter(
      (entry) =>
        entry.historyKind === "subagent" &&
        [entry.parentSessionId, entry.rootSessionId].some((id) => {
          if (!id) return false;
          const key = JSON.stringify([entry.userId, id]);
          return parentTopics.has(key) && !otherTopics.has(key);
        }),
    );
  }, [tab, selectedEntry, sessions, ordered, loading, loadError]);

  const buckets = new Map<string, ExpertChatEntry[]>();
  const pinnedConversations = useMemo(
    () =>
      new Set(
        tab === "chats"
          ? ordered
              .filter((item) => item.pinned && !item.archived)
              .map(conversationKey)
          : [],
      ),
    [ordered, tab],
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const [clock, calendar] = useMemo(
    () => [
      new Intl.DateTimeFormat(i18n?.language, {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
      new Intl.DateTimeFormat(i18n?.language, {
        month: "short",
        day: "numeric",
      }),
    ],
    [i18n?.language],
  );
  for (const item of shown) {
    const stamp = item.updatedAt ? Date.parse(item.updatedAt) : NaN;
    const section =
      tab === "history"
        ? item.historyKind
          ? item.historyKind === "channel"
            ? "channelHistory"
            : "backgroundTasks"
          : stamp >= +today
          ? "today"
          : stamp >= +yesterday
          ? "yesterday"
          : "earlier"
        : pinnedConversations.has(conversationKey(item))
        ? "pinned"
        : "recent";
    if (!buckets.has(section)) buckets.set(section, []);
    buckets.get(section)!.push(item);
  }
  const sections =
    tab === "history"
      ? ["today", "yesterday", "earlier", "backgroundTasks", "channelHistory"]
      : ["pinned", "recent"];
  function resetSearch() {
    scan.current?.abort();
    setHits([]);
    setScanning(false);
    setSearched(false);
    setPartial(false);
  }
  useEffect(() => {
    const clear = () => {
      messageIndex.clear();
      resetSearch();
    };
    let token = getApiToken();
    const changeAccount = () => {
      token = getApiToken();
      ++latestRow.current;
      setError("");
      setExpanded(false);
      setMemberQuery("");
      clear();
    };
    const onStorage = (event: StorageEvent) => {
      if (isAuthStorageChange(event, token)) changeAccount();
    };
    clear();
    document.addEventListener(SESSION_LIST_REFRESH_EVENT, clear);
    window.addEventListener("qwenpaw:auth-changed", changeAccount);
    window.addEventListener("storage", onStorage);
    return () => {
      scan.current?.abort();
      messageIndex.clear();
      document.removeEventListener(SESSION_LIST_REFRESH_EVENT, clear);
      window.removeEventListener("qwenpaw:auth-changed", changeAccount);
      window.removeEventListener("storage", onStorage);
    };
  }, [searchScope, messageIndex]);

  async function searchMessages() {
    resetSearch();
    if (!term) return;
    const controller = new AbortController();
    scan.current = controller;
    setScanning(true);
    const ownerIds = contacts.map((agent) => agent.id);
    const results = ownerIds.map((): SearchResult[] => []);
    const read = createSearchRequestPool(controller.signal);
    await Promise.all(
      ownerIds.map(async (agentId, index) => {
        try {
          await searchWorkspace({
            query: term,
            agentId,
            kind: "message",
            archived: true,
            days: 0,
            limit: 100,
            signal: controller.signal,
            messageIndex,
            read,
            onProgress: (snapshot) => {
              if (controller.signal.aborted) return;
              if (snapshot.failed || snapshot.limited) setPartial(true);
              if (snapshot.results.length > results[index].length) {
                results[index] = snapshot.results;
                setHits(results.flat());
              }
            },
          });
        } catch {
          if (!controller.signal.aborted) setPartial(true);
        }
      }),
    );
    if (controller.signal.aborted) return;
    setSearched(true);
    setScanning(false);
  }

  function showDialog(next: Dialog) {
    if (sending.current) return;
    setCoordinator(currentAgentId);
    setName("");
    setMembers([]);
    setMemberQuery("");
    setError("");
    setDialog(next);
  }
  async function submit() {
    const title = name.trim();
    const validMembers = members.filter(
      (id) => id !== coordinator && contacts.some((a) => a.id === id),
    );
    if (
      !title ||
      (dialog === "group" && !validMembers.length) ||
      sending.current
    )
      return;
    sending.current = true;
    setSaving(true);
    setError("");
    try {
      if (dialog === "group")
        await onCreateGroup(title, validMembers, coordinator);
      else await onNewTopic?.(title);
      setDialog(undefined);
      setExpanded(false);
      setQuery("");
      setMemberQuery("");
      resetSearch();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      sending.current = false;
      setSaving(false);
    }
  }
  function openRow(action: () => void | Promise<void>) {
    const intent = ++latestRow.current;
    setError("");
    void Promise.resolve()
      .then(action)
      .then(
        () => {
          if (intent === latestRow.current) setExpanded(false);
        },
        (error: unknown) => {
          if (intent === latestRow.current)
            setError(error instanceof Error ? error.message : String(error));
        },
      );
  }
  function toggleMember(id: string, checked: boolean) {
    setMembers((selected) =>
      checked
        ? selected.includes(id)
          ? selected
          : [...selected, id]
        : selected.filter((member) => member !== id),
    );
  }
  const groupLabel = t("expertChat.newGroup", "New group");
  const topicLabel = t("expertChat.newTopic", "New topic");
  const navLabel = t("expertChat.nav", "Expert chats");
  const selectedNames = members.map(contactName);
  const suggestedName = selectedNames.length
    ? t("expertChat.groupNameSuggestion", {
        names: selectedNames.join(i18n.language.startsWith("zh") ? "、" : ", "),
      })
    : "";
  const memberFilter = memberQuery.trim().toLocaleLowerCase();
  const candidateContacts = contacts.filter(
    (agent) =>
      agent.id !== coordinator &&
      (!memberFilter ||
        contactName(agent.id).toLocaleLowerCase().includes(memberFilter) ||
        agent.id.toLocaleLowerCase().includes(memberFilter) ||
        agent.description?.toLocaleLowerCase().includes(memberFilter)),
  );
  function taskRow(item: ExpertChatEntry) {
    return (
      <button
        type="button"
        className={styles.row}
        key={JSON.stringify([item.agentId, item.id])}
        title={item.title}
        aria-current={item === selectedEntry ? "true" : undefined}
        onClick={() => openRow(() => onOpenSession(item))}
      >
        <span className={styles.avatarSlot}>
          <AgentAvatar id={item.agentId} size={34} />
        </span>
        <span className={styles.rowText}>
          <strong>{item.title}</strong>
          <small>
            {t("expertChat." + item.historyKind)} ·{" "}
            {item.historyKind === "channel" && item.channel + " · "}
            {contactName(item.agentId)}
          </small>
        </span>
      </button>
    );
  }
  return (
    <nav className={styles.nav} aria-label={navLabel} data-expanded={expanded}>
      <button
        className={styles.mobileToggle}
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-label={navLabel}
      >
        <Menu size={17} />
        {navLabel}
      </button>
      <div className={styles.panel}>
        <div className={styles.heading}>
          <div className={styles.titleBlock}>
            <strong>{navLabel}</strong>
            {contacts.length > 0 && (
              <span className={styles.headingMeta}>
                {t("expertChat.expertsCount", {
                  count: contacts.length,
                  defaultValue: "{{count}} experts",
                })}
              </span>
            )}
          </div>
          <Tooltip title={groupLabel}>
            <button
              type="button"
              className={styles.compose}
              aria-label={groupLabel}
              disabled={!ready || saving}
              onClick={() => showDialog("group")}
            >
              <Plus size={18} />
            </button>
          </Tooltip>
        </div>
        <div className={styles.tabs}>
          {(
            [
              ["chats", t("expertChat.chats", "Chats"), MessageSquare],
              ["history", t("expertChat.history", "History"), History],
              ["contacts", t("expertChat.contacts", "Contacts"), Users],
            ] as const
          ).map(([key, title, Icon]) => (
            <button
              type="button"
              key={key}
              aria-pressed={tab === key}
              aria-label={title}
              onClick={() => {
                setTab(key);
                setQuery("");
                resetSearch();
              }}
            >
              <Icon size={14} aria-hidden="true" />
              <span>{title}</span>
            </button>
          ))}
        </div>
        <Input
          allowClear
          size="small"
          className={styles.searchBox}
          prefix={<Search size={14} />}
          aria-label={t("expertChat.filter", "Filter list")}
          placeholder={
            tab === "contacts"
              ? t("expertChat.searchContacts", "Search contacts")
              : tab === "history"
              ? t("expertChat.searchHistory", "Search history")
              : t("expertChat.searchChats", "Search chats")
          }
          value={query}
          onKeyDown={(event) => {
            if (clearFilterOnEscape(event)) {
              setQuery("");
              resetSearch();
            }
          }}
          onPressEnter={(event) => {
            if (!event.nativeEvent.isComposing && tab === "history" && term)
              void searchMessages();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            resetSearch();
          }}
        />
        {tab === "history" && (
          <div className={styles.actions}>
            {onNewTopic && (
              <Button
                size="small"
                disabled={!ready || saving}
                onClick={() => showDialog("topic")}
                icon={<Plus size={13} />}
              >
                {topicLabel}
              </Button>
            )}
            {selectedEntry && (
              <ExpertConclusions
                key={JSON.stringify([currentAgentId, selectedEntry.id])}
                agentId={currentAgentId}
                chatId={selectedEntry.id}
                onLocate={(messageId) =>
                  openRow(() => onOpenSession({ ...selectedEntry, messageId }))
                }
              />
            )}
            {term && (
              <Button
                size="small"
                loading={scanning}
                onClick={() => void searchMessages()}
              >
                {t("expertChat.searchMessages", "Search messages")}
              </Button>
            )}
          </div>
        )}
        {loading && (
          <div className={styles.loading} role="status">
            <Spin size="small" />
            <span>{t("common.loading")}</span>
          </div>
        )}
        {loadError && (
          <div className={styles.errorCard} role="alert">
            <CircleAlert size={15} aria-hidden="true" />
            <span>{loadError}</span>
            {onRetry && (
              <Button size="small" loading={retrying} onClick={onRetry}>
                {t("globalSearch.retry")}
              </Button>
            )}
          </div>
        )}
        {!dialog && error && (
          <div className={styles.inlineError} role="alert">
            {error}
          </div>
        )}
        <div className={styles.list}>
          {tab === "contacts" && (
            <>
              {contacts.length > 1 && (
                <button
                  type="button"
                  className={styles.groupAction}
                  disabled={!ready || saving}
                  onClick={() => showDialog("group")}
                >
                  <span className={styles.groupActionIcon} aria-hidden="true">
                    <UsersRound size={19} />
                  </span>
                  <span className={styles.groupActionText}>
                    <strong>
                      {t("expertChat.startGroup", "Start a group chat")}
                    </strong>
                    <small>
                      {t(
                        "expertChat.startGroupHint",
                        "Bring several experts into one task",
                      )}
                    </small>
                  </span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              )}
              <ListHeading
                icon={<Users size={12} aria-hidden="true" />}
                label={t("expertChat.contacts", "Contacts")}
                count={visibleContacts.length}
              />
            </>
          )}
          {tab === "contacts"
            ? visibleContacts.map((agent) => (
                <button
                  type="button"
                  className={styles.contact}
                  key={agent.id}
                  title={agent.description}
                  onClick={() => openRow(() => onOpenContact(agent.id))}
                >
                  <span className={styles.avatarSlot}>
                    <ExpertAvatar id={agent.id} size={40} />
                    <Presence agent={agent} compact />
                  </span>
                  <span className={styles.contactText}>
                    <strong>{contactName(agent.id)}</strong>
                    <small>
                      {agent.description || t("expertChat.noDescription")}
                    </small>
                  </span>
                  <Presence agent={agent} />
                </button>
              ))
            : sections.map((section) => {
                const items = buckets.get(section);
                if (!items?.length) return null;
                if (
                  section === "backgroundTasks" ||
                  section === "channelHistory"
                )
                  return (
                    <HistoryDisclosure
                      key={section + (term ? "-search" : "")}
                      label={t("expertChat." + section)}
                      items={items}
                      initiallyOpen={!!term}
                      renderRow={taskRow}
                    />
                  );
                const SectionIcon =
                  section === "pinned"
                    ? Pin
                    : tab === "history"
                    ? History
                    : Clock3;
                return (
                  <section key={section}>
                    <ListHeading
                      icon={<SectionIcon size={12} aria-hidden="true" />}
                      label={t("expertChat." + section)}
                      count={items.length}
                    />
                    {items.map((item) => {
                      const owner =
                        item.conversationTitle || contactName(item.agentId);
                      const active =
                        currentAgentId === item.agentId &&
                        (currentSessionId === item.id ||
                          (tab === "chats" &&
                            selectedEntry &&
                            conversationKey(selectedEntry) ===
                              conversationKey(item)));
                      const stamp = item.updatedAt
                        ? Date.parse(item.updatedAt)
                        : NaN;
                      const pending = attention.get(
                        tab === "chats"
                          ? conversationKey(item)
                          : JSON.stringify([item.agentId, item.id]),
                      );
                      return (
                        <Fragment key={JSON.stringify([item.agentId, item.id])}>
                          <div className={styles.conversationRow}>
                            <button
                              type="button"
                              className={styles.row}
                              aria-current={active ? "true" : undefined}
                              title={item.title}
                              onClick={() =>
                                openRow(() =>
                                  pending
                                    ? onOpenSession(
                                        pending.approvalId
                                          ? {
                                              ...pending.item,
                                              approvalId: pending.approvalId,
                                            }
                                          : pending.item,
                                      )
                                    : onOpenSession(item, tab === "chats"),
                                )
                              }
                            >
                              <span className={styles.avatarSlot}>
                                <ExpertAvatar
                                  id={item.agentId}
                                  group={item.kind === "group"}
                                  members={item.members}
                                  size={42}
                                />
                              </span>
                              <span className={styles.rowText}>
                                <span className={styles.rowTop}>
                                  <strong>
                                    {tab === "history" ? item.title : owner}
                                  </strong>
                                  {pending ? (
                                    <span
                                      className={styles.sessionStatus}
                                      data-priority={pending.priority}
                                    >
                                      {t(
                                        pending.approvalId
                                          ? "chat.home.status.approval"
                                          : pending.priority === 2
                                          ? "chat.statusInProgress"
                                          : "chat.statusUnseenResult",
                                      )}
                                    </span>
                                  ) : (
                                    Number.isFinite(stamp) && (
                                      <time
                                        dateTime={item.updatedAt || undefined}
                                      >
                                        {stamp >= +today
                                          ? clock.format(stamp)
                                          : calendar.format(stamp)}
                                      </time>
                                    )
                                  )}
                                </span>
                                {tab === "history" ? (
                                  <small>{owner}</small>
                                ) : startingOwners.has(item.agentId) ? (
                                  <small>{item.title}</small>
                                ) : (
                                  <ExpertMessagePreview
                                    key={item.updatedAt || item.id}
                                    entry={item}
                                    cache={previewCache}
                                  />
                                )}
                              </span>
                            </button>
                            {tab === "chats" && onNewTopic && (
                              <button
                                type="button"
                                className={styles.newTopicAction}
                                aria-label={topicLabel + " · " + owner}
                                title={topicLabel + " · " + owner}
                                disabled={saving}
                                onClick={() => {
                                  if (sending.current) return;
                                  sending.current = true;
                                  setSaving(true);
                                  openRow(async () => {
                                    try {
                                      await onNewTopic(
                                        t("chat.newChat", "New chat"),
                                        item,
                                      );
                                    } finally {
                                      sending.current = false;
                                      setSaving(false);
                                    }
                                  });
                                }}
                              >
                                <Plus size={15} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                          {active &&
                            item.kind === "group" &&
                            selectedGroupTasks.length > 0 && (
                              <HistoryDisclosure
                                label={t("expertChat.groupRecords")}
                                items={selectedGroupTasks}
                                renderRow={taskRow}
                              />
                            )}
                        </Fragment>
                      );
                    })}
                  </section>
                );
              })}
          {tab === "history" && hits.length > 0 && (
            <ListHeading
              icon={<MessageSquare size={12} aria-hidden="true" />}
              label={t("expertChat.messageResults", "Message results")}
              count={hits.length}
            />
          )}
          {tab === "history" &&
            hits.map((hit) => (
              <button
                type="button"
                className={styles.row}
                key={JSON.stringify([hit.agentId, hit.key])}
                onClick={() =>
                  openRow(() =>
                    onOpenSession({
                      id: hit.chatId,
                      title: hit.chatName,
                      agentId: hit.agentId,
                      messageId: hit.messageId,
                    }),
                  )
                }
              >
                <span className={styles.avatarSlot}>
                  <AgentAvatar id={hit.agentId} size={36} />
                </span>
                <span className={styles.rowText}>
                  <strong>
                    {minimax ? (
                      <HighlightedText text={hit.title} term={query} />
                    ) : (
                      hit.title
                    )}
                  </strong>
                  <small>
                    {contactName(hit.agentId)} · {hit.chatName}
                  </small>
                </span>
              </button>
            ))}
          {partial && (
            <div className={styles.notice} role="status">
              {t(
                "expertChat.partial",
                "Showing results from the messages searched",
              )}
            </div>
          )}
          {searched && !hits.length && (
            <EmptyState
              icon={<SearchX size={20} />}
              title={t("expertChat.noMessages", "No matching messages")}
            />
          )}
          {!loading &&
            !scanning &&
            !searched &&
            !(tab === "contacts" ? visibleContacts.length : shown.length) && (
              <EmptyState
                icon={
                  term ? (
                    <SearchX size={20} />
                  ) : tab === "contacts" ? (
                    <Users size={20} />
                  ) : tab === "history" ? (
                    <History size={20} />
                  ) : (
                    <MessageSquare size={20} />
                  )
                }
                title={
                  term
                    ? tab === "contacts"
                      ? t("expertChat.noSearchContacts", "No matching contacts")
                      : tab === "history"
                      ? t("expertChat.noSearchHistory", "No matching history")
                      : t("expertChat.noSearchChats", "No matching chats")
                    : tab === "contacts"
                    ? t("expertChat.emptyContacts", "No experts available")
                    : tab === "history"
                    ? t("expertChat.emptyHistory", "No history yet")
                    : t("expertChat.emptyChats", "No conversations yet")
                }
                hint={
                  term
                    ? undefined
                    : tab === "contacts"
                    ? t(
                        "expertChat.emptyContactsHint",
                        "Enable an agent and it will appear in Contacts.",
                      )
                    : t(
                        "expertChat.emptyChatsHint",
                        "Open a contact or start an expert group chat.",
                      )
                }
                action={
                  !term && tab !== "contacts" ? (
                    <button
                      type="button"
                      className={styles.emptyAction}
                      disabled={!ready || saving}
                      onClick={() => showDialog("group")}
                    >
                      <Plus size={14} />
                      {t("expertChat.startGroup", "Start a group chat")}
                    </button>
                  ) : undefined
                }
              />
            )}
        </div>
      </div>
      <Modal
        open={!!dialog}
        centered
        width={560}
        className={styles.dialog}
        title={dialog === "group" ? groupLabel : topicLabel}
        confirmLoading={saving}
        okButtonProps={{
          disabled: !name.trim() || (dialog === "group" && !members.length),
        }}
        okText={t("expertChat.create", "Create")}
        cancelText={t("common.cancel")}
        onCancel={() => {
          if (!saving) setDialog(undefined);
        }}
        onOk={() => void submit()}
      >
        {dialog === "group" ? (
          <>
            <div className={styles.groupPreview}>
              <ExpertAvatar
                id={coordinator}
                group={members.length > 0}
                members={members}
                size={52}
              />
              <div className={styles.groupPreviewText}>
                <strong>
                  {name.trim() ||
                    suggestedName ||
                    t("expertChat.newGroupFallback", "New expert group")}
                </strong>
                <small>
                  {members.length
                    ? t("expertChat.selectedMembers", {
                        count: members.length,
                        defaultValue: "{{count}} selected",
                      })
                    : t(
                        "expertChat.newGroupHint",
                        "Pick collaborators; the coordinator summarizes their results.",
                      )}
                </small>
              </div>
            </div>
            <label className={styles.formField}>
              <span>{t("expertChat.groupName", "Group name")}</span>
              <Input
                maxLength={128}
                aria-label={t("expertChat.groupName", "Group name")}
                placeholder={
                  suggestedName ||
                  t("expertChat.groupNamePlaceholder", "Name this group")
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                onPressEnter={(event) => {
                  if (!event.nativeEvent.isComposing) void submit();
                }}
              />
            </label>
            <label className={styles.formField}>
              <span>{t("expertChat.coordinator", "Coordinator")}</span>
              <Select
                aria-label={t("expertChat.coordinator", "Coordinator")}
                value={coordinator}
                options={contacts.map((agent) => ({
                  value: agent.id,
                  label: (
                    <span className={styles.memberChoice}>
                      <AgentAvatar id={agent.id} agent={agent} size={22} />
                      {getAgentDisplayName(agent, t)}
                    </span>
                  ),
                }))}
                onChange={(id: string) => {
                  setCoordinator(id);
                  setMembers((previous) =>
                    previous.filter((member) => member !== id),
                  );
                }}
              />
              <small className={styles.fieldHint}>
                {t(
                  "expertChat.coordinatorHint",
                  "The coordinator summarizes each expert's result.",
                )}
              </small>
            </label>
            <div className={styles.memberPicker}>
              <div className={styles.pickerHeader}>
                <span>
                  {t("expertChat.selectMembers", "Select collaborators")}
                </span>
                <span>
                  {t("expertChat.selectedCount", {
                    count: members.length,
                    defaultValue: "{{count}} selected",
                  })}
                </span>
              </div>
              {members.length > 0 && (
                <div className={styles.selectedStrip}>
                  {members.map((id) => (
                    <span className={styles.selectedChip} key={id}>
                      <AgentAvatar id={id} size={18} />
                      <span>{contactName(id)}</span>
                      <button
                        type="button"
                        aria-label={t("expertChat.removeMember", {
                          name: contactName(id),
                          defaultValue: "Remove {{name}}",
                        })}
                        onClick={() => toggleMember(id, false)}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <Input
                allowClear
                size="small"
                className={styles.memberSearch}
                prefix={<Search size={14} />}
                aria-label={t("expertChat.searchMembers", "Search experts")}
                placeholder={t("expertChat.searchMembers", "Search experts")}
                value={memberQuery}
                onKeyDown={(event) => {
                  if (clearFilterOnEscape(event)) setMemberQuery("");
                }}
                onChange={(e) => setMemberQuery(e.target.value)}
              />
              <div className={styles.memberGrid}>
                {candidateContacts.map((agent) => (
                  <Checkbox
                    key={agent.id}
                    className={[
                      styles.memberTile,
                      members.includes(agent.id)
                        ? styles.memberTileSelected
                        : undefined,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    checked={members.includes(agent.id)}
                    onChange={({ target }) =>
                      toggleMember(agent.id, target.checked)
                    }
                  >
                    <span className={styles.memberTileBody}>
                      <AgentAvatar id={agent.id} agent={agent} size={38} />
                      <span className={styles.memberTileText}>
                        <strong>{getAgentDisplayName(agent, t)}</strong>
                        <small>
                          {agent.description || t("expertChat.noDescription")}
                        </small>
                      </span>
                    </span>
                  </Checkbox>
                ))}
              </div>
              {!contacts.some((a) => a.id !== coordinator) && (
                <small className={styles.fieldHint}>
                  {t(
                    "expertChat.noMembers",
                    "Enable another agent to create a group",
                  )}
                </small>
              )}
              {contacts.some((a) => a.id !== coordinator) &&
                !candidateContacts.length && (
                  <small className={styles.fieldHint}>
                    {t("expertChat.noMemberMatch", "No matching experts")}
                  </small>
                )}
            </div>
          </>
        ) : dialog === "topic" ? (
          <>
            <p className={styles.topicScope}>
              <span>{t("expertChat.topicIn", "New topic in")}</span>
              <strong>
                {selectedEntry?.conversationTitle ||
                  contactName(currentAgentId)}
              </strong>
            </p>
            <label className={styles.formField}>
              <span>{t("expertChat.topicTitle", "Topic title")}</span>
              <Input
                maxLength={128}
                aria-label={t("expertChat.topicTitle", "Topic title")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onPressEnter={(event) => {
                  if (!event.nativeEvent.isComposing) void submit();
                }}
              />
            </label>
          </>
        ) : null}
        {error && (
          <p className={styles.dialogError} role="alert">
            {error}
          </p>
        )}
      </Modal>
    </nav>
  );
}
