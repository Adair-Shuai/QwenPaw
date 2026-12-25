import { getApiToken, getApiUrl, isAuthStorageChange } from "../../api/config";

export const UNO_SETTINGS_CHANGED = "qwenpaw:uno-settings-changed";
export const UNO_ATTENTION_CHANGED = "qwenpaw:uno-attention-changed";
export const UNO_BADGE_UPDATED = "qwenpaw:uno-badge-updated";
export const UNO_ACCESS_DENIED = "qwenpaw:uno-access-denied";

/** The shared request client converts 401 to a plain Error on web hosts. */
export function unoAccessStatus(error: unknown) {
  if (!(error instanceof Error)) return;
  const { status, reason } = error as Error & {
    status?: number;
    reason?: string;
  };
  if (status === 401 || error.message === "Not authenticated") return 401;
  if (status === 403) return 403;
  if (reason === "UNO_SCOPE_CHANGED") return 409;
}

/** Browser workspaces also invalidate the page on their host change event. */
export function unoOwnerGuard() {
  const api = getApiUrl("/uno");
  const token = getApiToken();
  return () => api === getApiUrl("/uno") && token === getApiToken();
}

export function watchUnoOwner(reset: () => void) {
  let current = unoOwnerGuard();
  let token = getApiToken();
  const change = () => {
    current = unoOwnerGuard();
    token = getApiToken();
    reset();
  };
  const check = () => {
    if (!current()) change();
  };
  const storage = (event: StorageEvent) => {
    if (event.key === UNO_SETTINGS_CHANGED || isAuthStorageChange(event, token))
      change();
  };
  window.addEventListener("qwenpaw:workspace-changed", change);
  window.addEventListener("qwenpaw:auth-changed", change);
  window.addEventListener("qwenpaw:api-base-changed", check);
  window.addEventListener(UNO_SETTINGS_CHANGED, change);
  window.addEventListener("storage", storage);
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  return () => {
    window.removeEventListener("qwenpaw:workspace-changed", change);
    window.removeEventListener("qwenpaw:auth-changed", change);
    window.removeEventListener("qwenpaw:api-base-changed", check);
    window.removeEventListener(UNO_SETTINGS_CHANGED, change);
    window.removeEventListener("storage", storage);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}
