import { getApiToken, getApiUrl, isAuthStorageChange } from "../../api/config";
import { chatApi } from "../../api/modules/chat";
import type { ChatSpec } from "../../api/types";

export function listExpertChats(agentId: string, signal: AbortSignal) {
  // A warm-up stall must not occupy all four directory workers for the
  // full generic API timeout. The UI keeps retry scoped to these owners.
  return chatApi
    .listChats({ agentId, include_app_owned: false, signal, timeout: 8_000 })
    .then(
      // Older servers can ignore include_app_owned on the list endpoint.
      (items) =>
        items.filter(
          (chat) =>
            !(chat.meta?.pawapp as { app_id?: string } | undefined)?.app_id,
        ),
    );
}

interface PreparedDirectory {
  agentId: string;
  api: string;
  token: string;
  result: Promise<ChatSpec[]>;
  dispose: (abort: boolean) => void;
}
let prepared: PreparedDirectory | undefined;

function sameBackend(record: PreparedDirectory) {
  return record.api === getApiUrl("/chats") && record.token === getApiToken();
}

/** UGSci merge guard: prime one owner-scoped read after host authentication.
 * The mounted directory consumes it once; account changes invalidate it.
 */
export function prepareExpertDirectory(agentId: string): void {
  if (!agentId) return;
  if (prepared?.agentId === agentId && sameBackend(prepared)) return;
  prepared?.dispose(true);
  const controller = new AbortController();
  const clear = () => record.dispose(true);
  const onStorage = (event: StorageEvent) => {
    if (isAuthStorageChange(event, record.token)) clear();
  };
  const timeout = window.setTimeout(clear, 30_000);
  const record: PreparedDirectory = {
    agentId,
    api: getApiUrl("/chats"),
    token: getApiToken(),
    result: listExpertChats(agentId, controller.signal),
    dispose(abort) {
      if (prepared === record) prepared = undefined;
      window.clearTimeout(timeout);
      window.removeEventListener("qwenpaw:auth-changed", clear);
      window.removeEventListener("storage", onStorage);
      if (abort) controller.abort();
    },
  };
  prepared = record;
  window.addEventListener("qwenpaw:auth-changed", clear);
  window.addEventListener("storage", onStorage);
  void record.result.catch(() => record.dispose(false));
}

export function takeExpertDirectory(
  agentId: string,
  signal?: AbortSignal,
): Promise<ChatSpec[]> | undefined {
  const record = prepared;
  if (!record) return;
  if (!sameBackend(record)) {
    record.dispose(true);
    return;
  }
  if (record.agentId !== agentId) return;
  prepared = undefined;
  const cancel = () => record.dispose(true);
  if (signal?.aborted) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  return record.result.finally(() => {
    signal?.removeEventListener("abort", cancel);
    record.dispose(false);
  });
}
