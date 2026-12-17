import type { IAgentScopeRuntimeWebUISessionAPI } from "@agentscope-ai/chat";

type LoadedSession = Awaited<
  ReturnType<IAgentScopeRuntimeWebUISessionAPI["getSession"]>
>;

/** One adapter per Agent ownership epoch. The SDK remains the only history
 * loader; the host observes that load instead of racing it with another fetch.
 * Sender/queue guards read this synchronously, including before React commits. */
export function createSdkSessionAdapter(
  source: IAgentScopeRuntimeWebUISessionAPI,
  onSessionLoaded?: (id: string, session: LoadedSession) => void,
  transformSession?: (id: string, session: LoadedSession) => LoadedSession,
) {
  const ready = new Set<string>();
  const failed = new Set<string>();
  const pending = new Map<string, symbol>();
  let creating = 0;
  const messageCacheIds = new Map<string, string>();
  const listeners = new Set<() => void>();
  let revision = 0;
  const publish = () => {
    revision++;
    listeners.forEach((listener) => listener());
  };
  const sessionIds = (
    requestedId: string,
    session?: Awaited<ReturnType<typeof source.getSession>>,
  ) => {
    const ids = new Set<string>([requestedId]);
    if (session?.id) ids.add(session.id);
    const realId = (session as { realId?: unknown } | undefined)?.realId;
    if (typeof realId === "string" && realId) ids.add(realId);
    return ids;
  };
  // A topic draft has its own allocator. Its first send changes the route
  // and drops that allocator, but the SDK has already seeded the new Chat
  // and deliberately skips getSession. Keep readiness with the Agent.
  const trackCreation =
    (
      create: IAgentScopeRuntimeWebUISessionAPI["createSession"],
    ): IAgentScopeRuntimeWebUISessionAPI["createSession"] =>
    async (draft) => {
      creating++;
      publish();
      try {
        const result = await create(draft);
        if (!Array.isArray(result)) ready.add(result.session.id);
        return result;
      } finally {
        creating--;
        publish();
      }
    };
  const api: IAgentScopeRuntimeWebUISessionAPI = {
    getSessionList: () => source.getSessionList(),
    updateSession: (session) => source.updateSession(session),
    removeSession: async (session) => {
      const result = await source.removeSession(session);
      if (session.id) {
        ready.delete(session.id);
        pending.delete(session.id);
        messageCacheIds.delete(session.id);
        publish();
      }
      return result;
    },
    getSession: async (id) => {
      const token = Symbol(id);
      pending.set(id, token);
      ready.delete(id);
      failed.delete(id);
      publish();
      try {
        const loadedSession = await source.getSession(id);
        // Transforming history mounts the host's message window. A superseded
        // load must not change it, even if the SDK ignores the stale result.
        if (pending.get(id) !== token) return loadedSession;
        const session = loadedSession
          ? transformSession?.(id, loadedSession) ?? loadedSession
          : loadedSession;
        if (pending.get(id) === token && session) {
          // A restored route can be an opaque runtime session_id while the
          // canonical route is the Chat UUID returned as realId. One SDK load
          // makes both aliases safe to use; otherwise URL canonicalization
          // leaves the sender and its queue permanently disabled.
          for (const sessionId of sessionIds(id, session)) {
            ready.add(sessionId);
            messageCacheIds.set(sessionId, id);
            onSessionLoaded?.(sessionId, session);
          }
        }
        if (pending.get(id) === token && !session) failed.add(id);
        return session;
      } catch (error) {
        if (pending.get(id) === token) failed.add(id);
        throw error;
      } finally {
        if (pending.get(id) === token) {
          pending.delete(id);
          publish();
        }
      }
    },
    createSession: trackCreation((draft) => source.createSession(draft)),
  };
  return {
    api,
    withSessionCreator: (
      create: IAgentScopeRuntimeWebUISessionAPI["createSession"],
    ) => ({
      ...api,
      createSession: trackCreation(create),
    }),
    isCreating: () => creating > 0,
    isReady: (id?: string | null) =>
      !id || id === "new" || (ready.has(id) && !pending.has(id)),
    hasFailed: (id?: string | null) => !!id && failed.has(id),
    getMessageCacheId: (id: string) => messageCacheIds.get(id) ?? id,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => revision,
  };
}
