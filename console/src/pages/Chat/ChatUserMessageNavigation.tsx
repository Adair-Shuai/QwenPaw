import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import { useContextSelector } from "use-context-selector";
import { ChatAnywhereMessagesContext } from "@agentscope-ai/chat/lib/AgentScopeRuntimeWebUI/core/Context/ChatAnywhereMessagesContext";
import { Popover } from "antd";
import { useTranslation } from "react-i18next";
import type { IAgentScopeRuntimeWebUIMessage } from "@agentscope-ai/chat";
import type { TimelineMessage } from "./steerTimeline";
import { ChevronDown, ChevronUp, List } from "lucide-react";
import { HistoryNavigationDirectory } from "./HistoryMessageWindow";
import {
  historyMessageWindow,
  type HistoryUserMessage,
} from "./historyMessageWindowStore";
import {
  activeUserAtScrollPosition,
  getNavigationUsers,
  navigationDirectory,
  type NavigationUser,
} from "./userMessageNavigation";
import { useUserMessageIndex } from "./useUserMessageIndex";
import { revealCachedMessage } from "./MeasuredMessageWindow";
import { useSteerStore } from "../../stores/steerStore";
import styles from "./HistoryMessageWindow.module.less";

const emptyIndex: HistoryUserMessage[] = [];

// Only inspect the loaded window. Hovering must never navigate, fetch a
// transcript, or expose tool calls and reasoning as an answer.
function replyExcerpt(
  messages: IAgentScopeRuntimeWebUIMessage[],
  matches: (id: string) => boolean,
) {
  let owner: string | undefined;
  let excerpt = "";
  for (const message of messages) {
    if (message.role === "user") {
      owner = message.id;
      continue;
    }
    const response = message.cards?.find(
      (card) => card.code === "AgentScopeRuntimeResponseCard",
    )?.data;
    if (!response) continue;
    owner = response.metadata?.initial_user_message_id ?? owner;
    for (const entry of (response.output ?? []) as (TimelineMessage & {
      type?: string;
    })[]) {
      if (entry.role === "user") owner = entry.id;
      if (entry.role !== "assistant" || entry.type !== "message") continue;
      const after = entry.metadata?.after_user_message_id;
      const id = typeof after === "string" ? after : owner;
      if (!id || !matches(id)) continue;
      for (const part of entry.content ?? []) {
        const block = part as { type?: string; text?: string };
        if (block?.type !== "text" || typeof block.text !== "string") continue;
        const value = block.text.slice(0, 200).replace(/\s+/g, " ").trim();
        if (value) excerpt = value;
      }
    }
  }
  return excerpt;
}

function TurnPreview({
  item,
  matches,
  history,
}: {
  item: HistoryUserMessage;
  matches: (id: string) => boolean;
  history?: IAgentScopeRuntimeWebUIMessage[][];
}) {
  const { t } = useTranslation();
  const live = useContextSelector(ChatAnywhereMessagesContext, (value) =>
    replyExcerpt(value.messages, matches),
  );
  const answer = live || (history && replyExcerpt(history.flat(), matches));
  return (
    <div className={styles.turnPreview} data-turn-preview={item.messageId}>
      <strong>
        {item.preview ||
          t("chat.messageNavigation.userMessage", "User message")}
      </strong>
      <span>
        {answer ||
          t("chat.messageNavigation.viewTurn", "Jump to view this turn")}
      </span>
    </div>
  );
}

export function ChatUserMessageNavigation({
  sessionId,
  onNavigate,
  onCancel,
}: {
  sessionId?: string;
  onNavigate: (item: HistoryUserMessage) => void;
  onCancel: () => void;
}) {
  const receipts = useSteerStore((state) => state.receipts);
  // Assistant deltas must not trigger directory renders or network requests.
  const sdkUsers = useContextSelector(ChatAnywhereMessagesContext, (value) =>
    JSON.stringify(getNavigationUsers(value.messages, receipts)),
  );
  // The route can change one render before the SDK replaces its messages.
  // Never attach the previous chat's directory to the destination. Even if
  // two chats have identical visible rows, the destination has its own index.
  const lastRows = useRef({ sessionId, sdkUsers });
  const staleRows =
    lastRows.current.sessionId !== sessionId &&
    lastRows.current.sdkUsers === sdkUsers;
  useLayoutEffect(() => {
    if (!staleRows) lastRows.current = { sessionId, sdkUsers };
  }, [sessionId, sdkUsers, staleRows]);
  const usersKey = staleRows ? "[]" : sdkUsers;
  const visible = useMemo<NavigationUser[]>(
    () => JSON.parse(usersKey),
    [usersKey],
  );
  const window = useSyncExternalStore(
    historyMessageWindow.subscribe,
    historyMessageWindow.getSnapshot,
    () => null,
  );
  const {
    page: directory,
    loading,
    loadOlder,
  } = useUserMessageIndex(sessionId, usersKey);
  const marker = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [compact, setCompact] = useState(false);
  const [active, setActive] = useState<string>();
  const [open, setOpen] = useState(false);
  const [openVersion, setOpenVersion] = useState(0);
  const pending = useRef<NavigationUser>();
  const locatedMessage = useRef<HistoryUserMessage>();
  const navigationIntent = useRef(0);
  const currentWindow = window?.sessionId === sessionId ? window : null;
  const persisted =
    directory && directory.sessionId === sessionId
      ? directory.items
      : currentWindow?.userMessages ?? emptyIndex;
  const historyUsers = useMemo(
    () => getNavigationUsers(currentWindow?.turnRows.flat() ?? [], receipts),
    [currentWindow?.turnRows, receipts],
  );
  const model = useMemo(
    () => navigationDirectory(persisted, historyUsers, visible),
    [persisted, historyUsers, visible],
  );
  const { items, matchesMessage } = model;
  const total = directory
    ? Math.max(directory.total + model.extraCount, items.length)
    : items.length;
  const sessionRef = useRef(sessionId);
  sessionRef.current = sessionId;

  // Forward history paging and the directory must share the same index.
  useEffect(() => {
    if (
      directory &&
      currentWindow &&
      currentWindow.userMessages !== directory.items
    ) {
      historyMessageWindow.setUserMessages(
        directory.sessionId,
        directory.items,
      );
    }
  }, [directory, currentWindow]);

  useLayoutEffect(() => {
    setHost(
      marker.current?.closest<HTMLElement>(
        ".qwenpaw-chat-anywhere-layout-right",
      ) ?? null,
    );
  }, []);

  useEffect(() => {
    navigationIntent.current += 1;
    pending.current = undefined;
    locatedMessage.current = undefined;
    setOpen(false);
    setActive(undefined);
  }, [sessionId]);

  const getScroll = useCallback(
    () =>
      host?.querySelector<HTMLElement>("[data-history-message-window]") ??
      host?.querySelector<HTMLElement>(
        ".qwenpaw-chat-anywhere-message-list-bubble-scroll",
      ),
    [host],
  );
  const locate = (item: HistoryUserMessage) => {
    const scroll = getScroll();
    if (!scroll) return false;
    const element = Array.from(
      scroll.querySelectorAll<HTMLElement>('[data-role="user"][id]'),
    ).find((node) => matchesMessage(item, node.id));
    if (!element) return false;
    const top = scroll.getBoundingClientRect().top;
    const header = host?.querySelector<HTMLElement>(
      ".qwenpaw-chat-anywhere-layout-right-header",
    );
    const inset = Math.max(
      0,
      (header?.getBoundingClientRect().bottom ?? top) - top,
    );
    scroll.scrollTop += element.getBoundingClientRect().top - top - inset - 24;
    locatedMessage.current = item;
    scroll.dispatchEvent(new Event("chat-history-navigated"));
    setActive(item.messageId);
    return true;
  };
  useLayoutEffect(() => {
    if (pending.current && locate(pending.current)) pending.current = undefined;
  });

  useEffect(() => {
    const scroll = getScroll();
    if (pending.current && scroll && currentWindow && !currentWindow.loading) {
      // Receipts belong to the tail of the restored turn. An older
      // fragment cannot recover one missing from the returned window.
      if (!pending.current.anchor) {
        if (pending.current.restoreFrom) pending.current = undefined;
        return;
      }
      if (!currentWindow.canLoadOlder) return;
      // Publish each bounded fragment before continuing a directory seek.
      // User interaction clears pending and cancels the in-flight request.
      currentWindow.onFillOlder(scroll);
    }
  }, [currentWindow, getScroll]);

  useEffect(() => {
    if (!host) return;
    const cancel = (event: Event) => {
      if (
        event.target instanceof Element &&
        event.target.closest('[aria-label="User message navigation"]')
      )
        return;

      navigationIntent.current += 1;
      locatedMessage.current = undefined;
      getScroll()?.dispatchEvent(
        new Event("chat-history-navigation-cancelled"),
      );
      if (!pending.current) return;
      pending.current = undefined;
      onCancel();
    };
    const update = () => {
      const scroll = getScroll();
      if (!scroll) return;
      const header = host.querySelector<HTMLElement>(
        ".qwenpaw-chat-anywhere-layout-right-header",
      );
      const top =
        Math.max(
          scroll.getBoundingClientRect().top,
          header?.getBoundingClientRect().bottom ?? 0,
        ) + 24;
      const users = Array.from(
        scroll.querySelectorAll<HTMLElement>('[data-role="user"][id]'),
      ).map((element) => ({
        id: element.id,
        top: element.getBoundingClientRect().top,
      }));
      const located = users.find(
        (item) =>
          locatedMessage.current &&
          matchesMessage(locatedMessage.current, item.id),
      );
      if (located) {
        // A nested step window may measure its real height after navigation.
        // Keep the requested user visible until explicit user interaction.
        const delta = located.top - top;
        if (Math.abs(delta) > 1) {
          scroll.scrollTop += delta;
          scroll.dispatchEvent(new Event("chat-history-navigated"));
        }
        setActive(located.id);
        return;
      }
      const reversed = scroll.className.includes("bubble-list-order-desc");
      const atBottom = reversed
        ? Math.abs(scroll.scrollTop) <= 1
        : scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= 1;
      const id = activeUserAtScrollPosition(users, top, atBottom);
      if (id) setActive(id);
    };
    const frame = requestAnimationFrame(update);
    const scroll = getScroll();
    const intersections =
      typeof IntersectionObserver !== "undefined" && scroll
        ? new IntersectionObserver(update, { root: scroll, threshold: [0, 1] })
        : undefined;
    const observeUsers = () => {
      intersections?.disconnect();
      scroll
        ?.querySelectorAll('[data-role="user"][id]')
        .forEach((node) => intersections?.observe(node));
      update();
    };
    const mutations = new MutationObserver(observeUsers);
    if (scroll) mutations.observe(scroll, { childList: true, subtree: true });
    const resize =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              if (entry.target === host) {
                const width = entry.contentRect.width;
                setCompact(width > 0 && width < 580);
              }
            }
            update();
          })
        : undefined;
    resize?.observe(host);
    if (scroll?.firstElementChild) resize?.observe(scroll.firstElementChild);
    observeUsers();
    host.addEventListener("scroll", update, true);
    host.addEventListener("chat-message-window-rendered", update);
    host.addEventListener("wheel", cancel, { passive: true });
    host.addEventListener("pointerdown", cancel);
    host.addEventListener("keydown", cancel);
    host.addEventListener("touchstart", cancel, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      mutations.disconnect();
      resize?.disconnect();
      intersections?.disconnect();
      host.removeEventListener("scroll", update, true);
      host.removeEventListener("chat-message-window-rendered", update);
      host.removeEventListener("wheel", cancel);
      host.removeEventListener("pointerdown", cancel);
      host.removeEventListener("keydown", cancel);
      host.removeEventListener("touchstart", cancel);
    };
  }, [host, onCancel, currentWindow, getScroll, usersKey, matchesMessage]);

  const restoreReceipt = async (item: NavigationUser, intent: number) => {
    const predecessor = item.ownerMessageId;
    if (!predecessor) return;
    let page = directory;
    const visited = new Set<string>();
    while (
      intent === navigationIntent.current &&
      sessionRef.current === sessionId &&
      pending.current === item
    ) {
      const owner = (page?.items ?? persisted).find(
        (entry) => entry.anchor && matchesMessage(entry, predecessor),
      );
      if (owner) {
        // Keep the receipt pending. The owner only supplies the page cursor.
        pending.current = { ...item, restoreFrom: owner };
        onNavigate(owner);
        return;
      }
      if (!page?.before || visited.has(page.before)) break;
      visited.add(page.before);
      page = await loadOlder();
      if (!page) break;
    }
    if (pending.current === item && navigationIntent.current === intent) {
      // A missing index page must not move the reader to another turn.
      pending.current = undefined;
    }
  };

  const select = (item: NavigationUser) => {
    navigationIntent.current += 1;
    onCancel();
    locatedMessage.current = undefined;
    pending.current = undefined;
    setOpen(false);
    if (locate(item)) return;
    pending.current = item;
    const scroll = getScroll();
    if (
      scroll &&
      revealCachedMessage(scroll, item.responseId ?? item.messageId, () => {
        if (pending.current === item && locate(item))
          pending.current = undefined;
      })
    )
      return;
    if (!item.anchor) {
      if (currentWindow?.onReturnToLatest && !item.historyReceipt) {
        currentWindow.onReturnToLatest();
      } else if (
        item.restoreFrom &&
        (!item.ownerMessageId ||
          matchesMessage(item.restoreFrom, item.ownerMessageId))
      ) {
        onNavigate(item.restoreFrom);
      } else if (item.ownerMessageId) {
        void restoreReceipt(item, navigationIntent.current);
      } else if (currentWindow?.onReturnToLatest) {
        currentWindow.onReturnToLatest();
      } else {
        pending.current = undefined;
      }
      return;
    }
    // A later turn may span many pages. Locate this turn first and let
    // viewport loading fetch its successors incrementally.
    onNavigate(item);
  };
  const index = model.indexOf(active);
  const preview = (item: HistoryUserMessage) => (
    <TurnPreview
      item={item}
      matches={(id) => matchesMessage(item, id)}
      history={currentWindow?.turnRows}
    />
  );
  const adjacentPreview = (direction: -1 | 1, fallback: string) => {
    const entry = model.adjacent(index, direction, Boolean(directory?.before));
    return entry && entry !== "loadOlder" ? preview(entry) : fallback;
  };
  const navigateAdjacent = async (direction: -1 | 1) => {
    const intent = ++navigationIntent.current;
    let before = directory?.before;
    let entry = model.adjacent(index, direction, Boolean(before));
    while (entry === "loadOlder") {
      const older = await loadOlder();
      if (
        !older ||
        older.before === before ||
        sessionRef.current !== sessionId ||
        intent !== navigationIntent.current
      )
        return;
      before = older.before;
      const updated = navigationDirectory(older.items, historyUsers, visible);
      entry = updated.adjacent(
        updated.indexOf(active),
        direction,
        Boolean(before),
      );
    }
    if (entry) select(entry);
  };
  return (
    <span ref={marker}>
      {host && sessionId && total >= 3
        ? createPortal(
            <nav
              className={styles.navigation}
              data-compact={compact}
              aria-label="User message navigation"
            >
              <Popover
                content={adjacentPreview(-1, "Previous user message")}
                placement="left"
                trigger={["hover", "focus"]}
                destroyOnHidden
              >
                <button
                  type="button"
                  aria-label="Previous user message"
                  disabled={loading || (index <= 0 && !directory?.before)}
                  onClick={() => void navigateAdjacent(-1)}
                >
                  <ChevronUp size={18} />
                </button>
              </Popover>
              <Popover
                open={open}
                onOpenChange={(value) => {
                  setOpen(value);
                  if (value) setOpenVersion((version) => version + 1);
                }}
                content={
                  <HistoryNavigationDirectory
                    activeMessageId={items[index]?.messageId}
                    items={items}
                    renderPreview={compact ? undefined : preview}
                    openVersion={openVersion}
                    onSelect={select}
                    total={total}
                    hasMore={Boolean(directory?.before)}
                    loading={loading}
                    onLoadOlder={loadOlder}
                  />
                }
                overlayClassName={styles.navigationDirectoryPopover}
                placement="left"
                styles={{ body: { padding: 0 } }}
                trigger="click"
              >
                <button type="button" aria-label="User message directory">
                  <List size={18} />
                  <span>{total > 99 ? "99+" : total}</span>
                </button>
              </Popover>
              <Popover
                content={adjacentPreview(1, "Next user message")}
                placement="left"
                trigger={["hover", "focus"]}
                destroyOnHidden
              >
                <button
                  type="button"
                  aria-label="Next user message"
                  disabled={loading || index >= items.length - 1}
                  onClick={() => void navigateAdjacent(1)}
                >
                  <ChevronDown size={18} />
                </button>
              </Popover>
            </nav>,
            host,
          )
        : null}
    </span>
  );
}
