import type { ExpertPresentation } from "../../../../plugins/bundle/ugsci/ui/src/core/types";
import { getApiToken, getApiUrl, isAuthStorageChange } from "../../api/config";
import { hostFetch } from "../../plugins/hostSdk/fetch";

// Every mounted instance of an expert shares the same read. Drop unused
// entries after a short revisit window and discard late reads on account edits.
interface Entry {
  value: ExpertPresentation | null;
  listeners: Set<() => void>;
  request?: AbortController;
  eviction?: number;
}
const entries = new Map<string, Entry>();
let api: string | undefined;
let token: string | undefined;

function read(id: string, entry: Entry) {
  if (entry.request) return;
  const controller = new AbortController();
  entry.request = controller;
  void hostFetch(`/ugsci/experts/${encodeURIComponent(id)}/presentation`, {
    headers: { "X-Agent-Id": id },
    signal: controller.signal,
  })
    .then(async (response) =>
      response.ok ? ((await response.json()) as ExpertPresentation) : null,
    )
    .catch(() => null)
    .then((value) => {
      if (entry.request !== controller || controller.signal.aborted) return;
      if (api !== getApiUrl("/chats") || token !== getApiToken()) {
        checkAccount();
        return;
      }
      entry.request = undefined;
      entry.value = value;
      entry.listeners.forEach((notify) => notify());
    });
}

function invalidate(id: string, entry: Entry, accountChanged: boolean) {
  entry.request?.abort();
  entry.request = undefined;
  if (accountChanged) entry.value = null;
  if (entry.listeners.size) {
    entry.listeners.forEach((notify) => notify());
    read(id, entry);
  } else {
    window.clearTimeout(entry.eviction);
    entries.delete(id);
  }
}

function checkAccount(force = false) {
  const next = getApiUrl("/chats");
  const credential = getApiToken();
  if (!force && next === api && credential === token) return;
  api = next;
  token = credential;
  entries.forEach((entry, id) => invalidate(id, entry, true));
}
window.addEventListener("focus", () => {
  if (entries.size) checkAccount();
});
window.addEventListener("qwenpaw:auth-changed", () => checkAccount(true));
window.addEventListener("storage", (event) => {
  if (isAuthStorageChange(event, token)) checkAccount(true);
});
window.addEventListener("ugsci:expert-presentation-saved", (event) => {
  const id = (event as CustomEvent<string>).detail;
  const entry = entries.get(id);
  if (entry) invalidate(id, entry, false);
});

export function getPresentation(id: string) {
  return entries.get(id)?.value ?? null;
}

export function subscribePresentation(id: string, notify: () => void) {
  checkAccount();
  const entry: Entry = entries.get(id) ?? { value: null, listeners: new Set() };
  entries.set(id, entry);
  window.clearTimeout(entry.eviction);
  entry.listeners.add(notify);
  if (!entry.value) read(id, entry);
  return () => {
    entry.listeners.delete(notify);
    if (!entry.listeners.size) {
      entry.eviction = window.setTimeout(() => {
        entry.request?.abort();
        entries.delete(id);
      }, 60_000);
    }
  };
}
