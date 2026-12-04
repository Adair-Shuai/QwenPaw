import { Button, Checkbox, Input, Modal, Select, Spin } from "antd";
import {
  Clock3,
  Pin,
  History,
  Menu,
  MessageSquare,
  Plus,
  Search,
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
import { AgentStatusIndicator } from "../../../components/AgentStatusIndicator";
import {
  createSearchRequestPool,
  searchWorkspace,
  type SearchResult,
} from "../../../features/global-search/search";
import { MessageSearchIndex } from "../../../features/global-search/messageSearchIndex";
import { SESSION_LIST_REFRESH_EVENT } from "../../../stores/sessionListStore";
import { getAgentDisplayName } from "../../../utils/agentDisplayName";
import { isAgentAvailableInChat } from "../../../utils/agentVisibility";
import { ExpertAvatar } from "./ExpertIdentity";
import { AgentAvatar } from "../../../components/AgentAvatar";
import {
  ExpertMessagePreview,
  ExpertPreviewCache,
} from "./ExpertMessagePreview";
import ExpertConclusions from "./ExpertConclusions";
import styles from "./ExpertChatNavigation.module.less";

export interface ExpertChatEntry {
  id: string;
  agentId: string;
  title: string;
  updatedAt?: string | null;
  conversationId?: string;
  conversationTitle?: string;
  kind?: "group" | "direct";
  historyKind?: "simulation" | "cron" | "subagent" | "channel";
  channel?: string;
  userId?: string;
  sessionId?: string;
  parentSessionId?: string | null;
  rootSessionId?: string | null;
  pinned?: boolean;
  archived?: boolean;
  messageId?: string;
}

interface Props {
  agents: AgentSummary[];
  sessions: ExpertChatEntry[];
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
  onNewTopic?: (title: string) => Promise<void>;
  directoryRevision?: number;
  loading?: boolean;
  loadError?: string | null;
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
        {label} · {items.length}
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
  ready = true,
}: Props) {
  const { t, i18n } = useTranslation();
  const previewRoute = useRef<{ paged?: boolean }>({});
  const latestRow = useRef(0);
  const [tab, setTab] = useState<Tab>("chats");
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const [name, setName] = useState("");
  const [members, setMembers] = useState<string[]>([]);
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
    () => agents.filter((a) => a.enabled && isAgentAvailableInChat(a)),
    [agents],
  );
  const searchScope = useMemo(
    () => JSON.stringify(contacts.map((a) => a.id).sort()),
    [contacts],
  );
  const names = useMemo(
    () => new Map(agents.map((a) => [a.id, getAgentDisplayName(a, t)])),
    [agents, t],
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
  const rows = useMemo(() => {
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
  const visibleContacts = term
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
  const pinnedConversations = new Set(
    ordered
      .filter((item) => item.pinned && !item.archived)
      .map(conversationKey),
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
  const groupLabel = t("expertChat.newGroup", "New group");
  const topicLabel = t("expertChat.newTopic", "New topic");
  const navLabel = t("expertChat.nav", "Expert chats");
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
        <AgentAvatar id={item.agentId} size={24} />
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
      >
        <Menu size={17} />
        {navLabel}
      </button>
      <div className={styles.panel}>
        <div className={styles.heading}>
          <strong>{navLabel}</strong>
          <Button
            size="small"
            onClick={() => showDialog("group")}
            disabled={!ready || saving}
            icon={<Plus size={14} />}
          >
            {groupLabel}
          </Button>
        </div>
        <div className={styles.tabs}>
          {(
            [
              ["chats", t("expertChat.chats", "Chats")],
              ["history", t("expertChat.history", "History")],
              ["contacts", t("expertChat.contacts", "Contacts")],
            ] as const
          ).map(([key, title]) => (
            <button
              type="button"
              key={key}
              aria-pressed={tab === key}
              onClick={() => {
                setTab(key);
                setQuery("");
                resetSearch();
              }}
            >
              {title}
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
        {loading && <Spin size="small" />}
        {loadError && (
          <div role="alert">
            {loadError}{" "}
            {onRetry && (
              <Button size="small" onClick={onRetry}>
                {t("globalSearch.retry")}
              </Button>
            )}
          </div>
        )}
        {!dialog && error && <span role="alert">{error}</span>}
        <div className={styles.list}>
          {tab === "contacts" && visibleContacts.length > 0 && (
            <div className={styles.listHeading}>
              {t("expertChat.contacts", "Contacts")} · {visibleContacts.length}
            </div>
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
                  <ExpertAvatar id={agent.id} />
                  <strong>{contactName(agent.id)}</strong>
                  <AgentStatusIndicator
                    status={agent.startup_status}
                    enabled={agent.enabled}
                  />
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
                    <div className={styles.listHeading}>
                      <SectionIcon size={12} aria-hidden />
                      {t("expertChat." + section)}
                    </div>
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
                      return (
                        <Fragment key={JSON.stringify([item.agentId, item.id])}>
                          <button
                            type="button"
                            className={styles.row}
                            aria-current={active ? "true" : undefined}
                            title={item.title}
                            onClick={() =>
                              openRow(() =>
                                onOpenSession(item, tab === "chats"),
                              )
                            }
                          >
                            <ExpertAvatar
                              id={item.agentId}
                              group={item.kind === "group"}
                            />
                            <span className={styles.rowText}>
                              <span className={styles.rowTop}>
                                <strong>
                                  {tab === "history" ? item.title : owner}
                                </strong>
                                {Number.isFinite(stamp) && (
                                  <time dateTime={item.updatedAt || undefined}>
                                    {stamp >= +today
                                      ? clock.format(stamp)
                                      : calendar.format(stamp)}
                                  </time>
                                )}
                              </span>
                              {tab === "history" ? (
                                <small>{owner}</small>
                              ) : (
                                <ExpertMessagePreview
                                  key={item.updatedAt || item.id}
                                  entry={item}
                                  cache={previewCache}
                                />
                              )}
                            </span>
                          </button>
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
                <MessageSquare size={16} />
                <span>
                  <strong>{hit.title}</strong>
                  <small>
                    {contactName(hit.agentId)} · {hit.chatName}
                  </small>
                </span>
              </button>
            ))}
          {partial && (
            <small role="status">
              {t(
                "expertChat.partial",
                "Showing results from the messages searched",
              )}
            </small>
          )}
          {searched && !hits.length && (
            <small role="status">
              {t("expertChat.noMessages", "No matching messages")}
            </small>
          )}
          {!loading &&
            !scanning &&
            !searched &&
            !(tab === "contacts" ? visibleContacts.length : shown.length) && (
              <small>{t("expertChat.empty", "No matching entries")}</small>
            )}
        </div>
      </div>
      <Modal
        open={!!dialog}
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
        <label className={styles.formField}>
          {dialog === "group"
            ? t("expertChat.groupName", "Group name")
            : t("expertChat.topicTitle", "Topic title")}
          <Input
            maxLength={128}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onPressEnter={(event) => {
              if (!event.nativeEvent.isComposing) void submit();
            }}
          />
        </label>
        {dialog === "group" && (
          <div className={styles.people}>
            <label className={styles.formField}>
              {t("expertChat.coordinator", "Coordinator")}
              <Select
                aria-label={t("expertChat.coordinator", "Coordinator")}
                value={coordinator}
                options={contacts.map((agent) => ({
                  value: agent.id,
                  label: <span className={styles.memberChoice}><AgentAvatar id={agent.id} agent={agent} size={22} />{getAgentDisplayName(agent, t)}</span>,
                }))}
                onChange={(id: string) => {
                  setCoordinator(id);
                  setMembers((previous) =>
                    previous.filter((member) => member !== id),
                  );
                }}
              />
            </label>
            {contacts
              .filter((a) => a.id !== coordinator)
              .map((a) => (
                <Checkbox
                  key={a.id}
                  checked={members.includes(a.id)}
                  onChange={({ target }) =>
                    setMembers((selected) =>
                      target.checked
                        ? [...selected, a.id]
                        : selected.filter((id) => id !== a.id),
                    )
                  }
                >
                  <span className={styles.memberChoice}><AgentAvatar id={a.id} agent={a} size={22} />{getAgentDisplayName(a, t)}</span>
                </Checkbox>
              ))}
            {!contacts.some((a) => a.id !== coordinator) && (
              <small>
                {t(
                  "expertChat.noMembers",
                  "Enable another agent to create a group",
                )}
              </small>
            )}
          </div>
        )}
        {dialog === "topic" && (
          <small>
            {selectedEntry?.conversationTitle || contactName(currentAgentId)}
          </small>
        )}
        {error && <p role="alert">{error}</p>}
      </Modal>
    </nav>
  );
}
