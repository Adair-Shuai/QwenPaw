import { createContext, useSyncExternalStore } from "react";
import { stripRouterBasename } from "./navigationMode";

export type ExpertChatMode = "classic" | "experts";

const STORAGE_KEY = "ugsci_expert_chat_mode";
const CHANGE_EVENT = "ugsci:expert-chat-mode-change";
let memoryPreference: ExpertChatMode | undefined;

function normalizeMode(value: unknown): ExpertChatMode {
  return value === "experts" ? "experts" : "classic";
}

// An unset preference may use a development preview. An explicit classic
// selection must also notify consumers when the default already reads classic.
function readPreference(): ExpertChatMode | undefined {
  if (memoryPreference) return memoryPreference;
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    return value === "classic" || value === "experts" ? value : undefined;
  } catch {
    return undefined;
  }
}

/** Shared by the mounted navigation and the UGSci settings plugin. */
export const expertChatModePreference = {
  get(): ExpertChatMode {
    return readPreference() ?? "classic";
  },
  set(value: ExpertChatMode): void {
    const next = normalizeMode(value);
    memoryPreference = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
      memoryPreference = undefined;
    } catch {
      // Keep this window responsive when persistence is unavailable.
    }
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
  subscribe(onChange: () => void): () => void {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        memoryPreference = undefined;
        onChange();
      }
    };
    window.addEventListener(CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  },
};

export const ExpertGroupPresentation = createContext<string | undefined>(
  undefined,
);
export const ExpertSpeaker = createContext<string | undefined>(undefined);

/** Mount the expert directory in the existing desktop sidebar when expanded. */
export const ExpertChatSidebarTarget = createContext<HTMLDivElement | null>(
  null,
);

function previewExpertLayout(search: string) {
  return (
    import.meta.env.DEV &&
    new URLSearchParams(search).get("previewLayout") === "experts"
  );
}

export function isExpertChatStartup() {
  const path = stripRouterBasename(window.location.pathname);
  return (
    (path === "/" || /^\/chat(?:\/|$)/.test(path)) &&
    resolveExpertMode(readPreference(), window.location.search)
  );
}

function resolveExpertMode(mode: ExpertChatMode | undefined, search: string) {
  return mode === undefined ? previewExpertLayout(search) : mode === "experts";
}

export function useExpertChatMode(search: string) {
  const mode = useSyncExternalStore(
    expertChatModePreference.subscribe,
    readPreference,
  );
  return resolveExpertMode(mode, search);
}
