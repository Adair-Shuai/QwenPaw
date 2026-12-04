import { createContext, type RefObject } from "react";
import type { SessionModelEventScope } from "../session-settings/sessionModelEvents";

/** Scope the failed-turn shortcut to the composer actually displayed with it. */
export interface SessionModelControl {
  open(scope: SessionModelEventScope): void;
}

export const SessionModelControlContext =
  createContext<RefObject<SessionModelControl | null> | null>(null);
