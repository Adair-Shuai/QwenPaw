import { useSyncExternalStore } from "react";
import { getApiUrl } from "../../api/config";
import {
  UNO_ACCESS_DENIED,
  UNO_ATTENTION_CHANGED,
  UNO_BADGE_UPDATED,
  unoAccessStatus,
  unoOwnerGuard,
  watchUnoOwner,
} from "./owner";

// Expanded, collapsed and customization views can all mount the same icon.
// Keep a single deferred request and never start work on a hidden tab.
const listeners = new Set<() => void>();
let count = 0;
let stop: (() => void) | undefined;
let unavailable: string | undefined;
const getCount = () => count;
function publish(next: number) {
  if (next === count) return;
  count = next;
  listeners.forEach((notify) => notify());
}

function monitor() {
  let timer: number | undefined;
  let active: AbortController | undefined;
  const earliest = Date.now() + 30_000;
  let due = earliest;
  let failures = 0;
  function schedule() {
    window.clearTimeout(timer);
    if (document.hidden || active || unavailable === getApiUrl("/uno")) return;
    timer = window.setTimeout(poll, Math.max(0, due - Date.now()));
  }
  async function poll() {
    if (document.hidden || active) return;
    const controller = new AbortController();
    active = controller;
    const current = unoOwnerGuard();
    try {
      const { unoApi } = await import("../../api/modules/uno");
      if (controller.signal.aborted || !current()) return;
      const result = await unoApi.attention(controller.signal);
      if (controller.signal.aborted || !current()) return;
      publish(result.quiet ? 0 : Math.max(0, result.count));
      window.dispatchEvent(
        new CustomEvent(UNO_BADGE_UPDATED, { detail: result }),
      );
      failures = 0;
    } catch (error) {
      if (controller.signal.aborted || !current()) return;
      publish(0);
      const status = unoAccessStatus(error);
      if (status)
        window.dispatchEvent(
          new CustomEvent(UNO_ACCESS_DENIED, { detail: status }),
        );
      if ((error as { status?: number })?.status === 404) {
        unavailable = getApiUrl("/uno");
      }
      failures = Math.min(4, failures + 1);
    } finally {
      if (active === controller) {
        active = undefined;
        due = Date.now() + 90_000 * 2 ** failures;
        schedule();
      }
    }
  }
  function cancel() {
    window.clearTimeout(timer);
    active?.abort();
    active = undefined;
  }
  function refresh() {
    cancel();
    publish(0);
    failures = 0;
    due = Math.max(earliest, Date.now() + 500);
    schedule();
  }
  function visibility() {
    if (document.hidden) cancel();
    else schedule();
  }
  const unwatch = watchUnoOwner(refresh);
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener(UNO_ATTENTION_CHANGED, refresh);
  schedule();
  return () => {
    cancel();
    unwatch();
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener(UNO_ATTENTION_CHANGED, refresh);
    count = 0;
  };
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) stop = monitor();
  return () => {
    listeners.delete(notify);
    if (!listeners.size) {
      stop?.();
      stop = undefined;
    }
  };
}

export function useUnoBadge() {
  return useSyncExternalStore(subscribe, getCount);
}
