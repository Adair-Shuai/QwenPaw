import { useSyncExternalStore } from "react";

export type UgsciStyle = "default" | "minimax";

const STORAGE_KEY = "ugsci_interface_style";
const CHANGE_EVENT = "ugsci:interface-style-change";
let memoryPreference: UgsciStyle | undefined;

function normalizeStyle(value: unknown): UgsciStyle {
  return value === "minimax" ? "minimax" : "default";
}

/** The attribute is the single switch every Minimax rule keys on. */
function applyToDocument(style: UgsciStyle) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (style === "default") delete root.dataset.ugsciStyle;
  else root.dataset.ugsciStyle = style;
}

/** Shared by the console surfaces and the UGSci settings plugin. */
export const ugsciStylePreference = {
  get(): UgsciStyle {
    if (memoryPreference) return memoryPreference;
    try {
      return normalizeStyle(localStorage.getItem(STORAGE_KEY));
    } catch {
      return "default";
    }
  },
  set(value: UgsciStyle): void {
    const next = normalizeStyle(value);
    memoryPreference = next;
    try {
      localStorage.setItem(STORAGE_KEY, next);
      memoryPreference = undefined;
    } catch {
      // Keep this window responsive when persistence is unavailable.
    }
    applyToDocument(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  },
  subscribe(onChange: () => void): () => void {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY || event.key === null) {
        memoryPreference = undefined;
        applyToDocument(ugsciStylePreference.get());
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

applyToDocument(ugsciStylePreference.get());

export function useUgsciStyle(): UgsciStyle {
  return useSyncExternalStore(
    ugsciStylePreference.subscribe,
    ugsciStylePreference.get,
    ugsciStylePreference.get,
  );
}

/** Optimized surfaces stay invisible until the Minimax style is selected. */
export function useMinimaxStyle(): boolean {
  return useUgsciStyle() === "minimax";
}
