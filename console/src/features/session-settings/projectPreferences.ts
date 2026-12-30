import { getApiToken, getApiUrl } from "@/api/config";
import { LEVELS, type ToolExecutionLevel } from "@/utils/approval";
import { consoleHost } from "../platform-web/context";
import type { ThinkingPreference } from "../thinking/types";
import type { SessionModel } from "./sessionModel";

export interface ProjectPreferences {
  disabled?: boolean;
  model?: SessionModel;
  thinking?: ThinkingPreference;
  approval?: ToolExecutionLevel;
  remoteRunner?: string;
}

const MEMORY_CHANGED = "qwenpaw:project-preferences-changed";

export function watchProjectPreferences(key: string, refresh: () => void) {
  const saved = (event: Event) => {
    if ((event as CustomEvent<string>).detail === key) refresh();
  };
  const otherTab = (event: StorageEvent) => {
    if (event.key === null || event.key === key) refresh();
  };
  window.addEventListener(MEMORY_CHANGED, saved);
  window.addEventListener("storage", otherTab);
  return () => {
    window.removeEventListener(MEMORY_CHANGED, saved);
    window.removeEventListener("storage", otherTab);
  };
}

export function projectPreferenceAccount() {
  return [
    getApiUrl("/chats"),
    consoleHost?.account.id,
    consoleHost?.target.kind,
    consoleHost?.target.id,
    getApiToken(),
  ];
}

// The ordered roots, including the primary, identify the project. A label
// rename is harmless, but folding case or using basenames would merge roots.
export async function projectPreferenceKey(
  agentId: string,
  roots: string[],
): Promise<string | null> {
  if (!agentId || !roots.length || roots.some((root) => !root.trim()))
    return null;
  const token = getApiToken();
  const identity = JSON.stringify([
    ...projectPreferenceAccount(),
    agentId,
    roots,
  ]);
  const prefix = "qwenpaw:project-preferences:v1:";
  // Never persist a bearer token, even on an insecure HTTP origin.
  if (!globalThis.crypto?.subtle) return token ? null : prefix + identity;
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(identity),
  );
  return (
    prefix +
    Array.from(new Uint8Array(hash), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}

export function readProjectPreferences(key: string | null): ProjectPreferences {
  if (!key) return {};
  try {
    const raw = JSON.parse(localStorage.getItem(key) || "{}");
    if (raw.disabled === true) return { disabled: true };
    const result: ProjectPreferences = {};
    const { provider_id, model } = raw.model ?? {};
    if (
      typeof provider_id === "string" &&
      provider_id &&
      typeof model === "string" &&
      model
    ) {
      result.model = { provider_id, model };
      const { level, budget_tokens } = raw.thinking ?? {};
      if (
        level === "budget" &&
        Number.isSafeInteger(budget_tokens) &&
        budget_tokens > 0
      )
        result.thinking = { level, budget_tokens };
      else if (
        ["off", "minimal", "low", "medium", "high", "xhigh", "max"].includes(
          level,
        )
      )
        result.thinking = { level };
    }
    if (LEVELS.includes(raw.approval)) result.approval = raw.approval;
    if (typeof raw.remoteRunner === "string" && raw.remoteRunner.trim())
      result.remoteRunner = raw.remoteRunner;
    return result;
  } catch {
    return {};
  }
}

export function updateProjectPreferences(
  key: string | null,
  changes: ProjectPreferences,
) {
  if (!key) return false;
  try {
    const previous = readProjectPreferences(key);
    if (changes.disabled === true) {
      // Forget the choices as soon as the user opts out.
      localStorage.setItem(key, JSON.stringify({ disabled: true }));
    } else if (changes.disabled === false) {
      localStorage.removeItem(key);
    } else {
      if (previous.disabled) return false;
      if (
        "model" in changes &&
        (previous.model?.model !== changes.model?.model ||
          previous.model?.provider_id !== changes.model?.provider_id)
      ) {
        delete previous.thinking;
      }
      localStorage.setItem(key, JSON.stringify({ ...previous, ...changes }));
    }
    window.dispatchEvent(new CustomEvent(MEMORY_CHANGED, { detail: key }));
    return true;
  } catch {
    // Remembering a choice is optional. A full browser store must never
    // turn a successful session change into a failed save.
    return false;
  }
}
