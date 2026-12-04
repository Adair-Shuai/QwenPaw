import { getApiToken, getApiUrl, isAuthStorageChange } from "../../api/config";
import { chatApi } from "../../api/modules/chat";
import type { ChatHistory } from "../../api/types";

interface HistoryPrefetch {
  chatId: string;
  agentId: string;
  current: () => boolean;
  result: Promise<ChatHistory>;
  take: () => Promise<ChatHistory>;
  cancel: () => void;
}

let prepared: HistoryPrefetch | undefined;

/** UGSci merge guard: the route and mounted SDK share one bounded history
 * read for the resolved owner and account, including during a fast switch.
 */
export function prefetchChatHistory(
  chatId: string,
  agentId: string,
  signal: AbortSignal,
): Promise<ChatHistory> {
  if (signal.aborted)
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  if (
    prepared?.chatId === chatId &&
    prepared.agentId === agentId &&
    prepared.current()
  ) {
    return prepared.result;
  }
  prepared?.cancel();

  const api = getApiUrl("/chats");
  const token = getApiToken();
  const controller = new AbortController();
  const current = () =>
    !controller.signal.aborted &&
    api === getApiUrl("/chats") &&
    token === getApiToken();
  const clear = () => {
    if (prepared === entry) prepared = undefined;
    window.clearTimeout(timeout);
    window.removeEventListener("qwenpaw:auth-changed", cancel);
    window.removeEventListener("storage", onStorage);
    signal.removeEventListener("abort", cancel);
  };
  const cancel = () => {
    controller.abort();
    clear();
  };
  const onStorage = (event: StorageEvent) => {
    if (isAuthStorageChange(event, token)) cancel();
  };
  const check = (history: ChatHistory) => {
    if (!current()) throw new DOMException("Aborted", "AbortError");
    return history;
  };
  const timeout = window.setTimeout(cancel, 30_000);
  const result = chatApi
    .getChat(chatId, {
      signal: controller.signal,
      agentId,
      include_app_owned: false,
    })
    .then(check);

  const entry: HistoryPrefetch = {
    chatId,
    agentId,
    current,
    result,
    cancel,
    take() {
      prepared = undefined;
      window.clearTimeout(timeout);
      // A claimed slow read is now part of the native SDK load. Keep listening
      // for route/account cancellation until the actual response is delivered.
      const consumed = result.then(check).finally(clear);
      void consumed.catch(() => undefined);
      return consumed;
    },
  };
  prepared = entry;
  signal.addEventListener("abort", cancel, { once: true });
  window.addEventListener("qwenpaw:auth-changed", cancel);
  window.addEventListener("storage", onStorage);
  void result.catch(clear);
  return result;
}

/** Consume the matching cold-route request once. */
export function takeChatHistoryPrefetch(
  chatId: string,
  agentId: string,
): Promise<ChatHistory> | null {
  if (!prepared) return null;
  if (!prepared.current()) {
    prepared.cancel();
    return null;
  }
  if (prepared.chatId !== chatId || prepared.agentId !== agentId) return null;
  return prepared.take();
}
