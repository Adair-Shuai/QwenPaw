import { useEffect, useMemo } from "react";
import {
  hasUnseenCompletion,
  sessionAttentionKey,
  useSessionAttentionStore,
  type AttentionSession,
} from "../stores/sessionAttentionStore";

export function useSessionAttention(
  agentId: string,
  sessions: AttentionSession[],
  currentSessionId: string | undefined,
): ReadonlySet<string> {
  const seenFinishedAt = useSessionAttentionStore(
    (state) => state.seenFinishedAt,
  );
  const initializeSessions = useSessionAttentionStore(
    (state) => state.initializeSessions,
  );
  const markSeen = useSessionAttentionStore((state) => state.markSeen);

  useEffect(() => {
    initializeSessions(agentId, sessions);
  }, [agentId, initializeSessions, sessions]);

  const unseen = useMemo(() => {
    const unseen = new Set<string>();
    for (const session of sessions) {
      if (hasUnseenCompletion(seenFinishedAt, agentId, session))
        unseen.add(session.id);
    }
    return unseen;
  }, [agentId, seenFinishedAt, sessions]);

  const current = currentSessionId
    ? sessions.find((s) => (s.realId || s.id) === currentSessionId) ??
      sessions.find((s) => s.id === currentSessionId)
    : undefined;
  const id = current && unseen.has(current.id) ? current.id : undefined;
  const { realId, lastFinishedAt } = current ?? {};
  const previous =
    current && seenFinishedAt[sessionAttentionKey(agentId, current)];
  useEffect(() => {
    if (!id || !lastFinishedAt) return;
    // A selected route can still contain the previous SDK transcript, a
    // loading placeholder or an older page of history. Observe only the
    // current unread conversation, never every message in the list.
    const chatId = realId || id;
    let frame = 0;
    let surface: HTMLElement | undefined;
    let watched: Element | undefined;
    const check = () => {
      frame = 0;
      if (
        !surface?.isConnected ||
        surface.inert ||
        document.visibilityState !== "visible" ||
        !document.hasFocus()
      )
        return;
      const owner = surface.closest<HTMLElement>("[data-global-search-chat]");
      if (
        owner?.dataset.globalSearchAgent !== agentId ||
        owner.dataset.globalSearchChat !== chatId ||
        ![id, chatId].includes(surface.dataset.readableSession ?? "")
      )
        return;
      const history = surface.querySelector<HTMLElement>(
        "[data-history-message-window]",
      );
      if (
        history &&
        (history.dataset.historyLoading === "true" ||
          history.dataset.historyNewer === "true" ||
          ![id, chatId].includes(history.dataset.historySession ?? ""))
      )
        return;
      const replies = (history ?? surface).querySelectorAll<HTMLElement>(
        '[data-final-reply] [data-quote-response="true"], [data-final-reply] [data-turn-id]',
      );
      const body = replies[replies.length - 1];
      if (!body || !body.textContent?.trim()) return;
      const end = Number(
        body.closest<HTMLElement>("[data-final-reply]")?.dataset.finalReply,
      );
      // The server stamps lastFinishedAt *after* stream cleanup, while the
      // SDK timestamps the reply itself in whole seconds. Reject a previously
      // read reply without requiring both clocks to finish in the same second.
      if (
        previous &&
        end > 0 &&
        end <= Math.floor(Date.parse(previous) / 1000) &&
        end < Math.floor(Date.parse(lastFinishedAt) / 1000)
      )
        return;
      if (observer && watched !== body) {
        observer.disconnect();
        visible = false;
        watched = body;
        observer.observe(body);
        return;
      }
      if (!observer || visible)
        markSeen(agentId, { id, realId, lastFinishedAt });
    };
    let active = true;
    const schedule = () => {
      if (active && !frame) frame = requestAnimationFrame(check);
    };
    let visible = false;
    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver((entries) => {
            for (const entry of entries) {
              if (entry.target !== watched) continue;
              visible = entry.isIntersecting;
              if (visible) schedule();
            }
          })
        : undefined;
    const mutations = new MutationObserver(schedule);
    const connect = () => {
      mutations.disconnect();
      observer?.disconnect();
      watched = undefined;
      visible = false;
      surface = Array.from(
        document.querySelectorAll<HTMLElement>("[data-readable-session]"),
      ).find((candidate) => {
        const owner = candidate.closest<HTMLElement>(
          "[data-global-search-chat]",
        );
        return (
          owner?.dataset.globalSearchAgent === agentId &&
          owner.dataset.globalSearchChat === chatId
        );
      });
      if (!surface) return;
      mutations.observe(surface, {
        subtree: true,
        childList: true,
        characterData: true,
        attributeFilter: [
          "data-final-reply",
          "data-history-loading",
          "data-history-session",
          "data-history-newer",
        ],
      });
      schedule();
    };
    connect();
    document.addEventListener("qwenpaw:chat-surface-change", connect);
    document.addEventListener("visibilitychange", schedule);
    window.addEventListener("focus", schedule);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      mutations.disconnect();
      observer?.disconnect();
      document.removeEventListener("qwenpaw:chat-surface-change", connect);
      document.removeEventListener("visibilitychange", schedule);
      window.removeEventListener("focus", schedule);
    };
  }, [agentId, id, realId, previous, lastFinishedAt, markSeen]);
  return unseen;
}
