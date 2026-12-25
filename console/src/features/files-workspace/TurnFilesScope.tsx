import { createContext, useContext } from "react";
import type { FilesWorkspaceScope } from "./filesWorkspaceScope";

export const TurnFilesScopeContext = createContext<
  Extract<FilesWorkspaceScope, { kind: "session" }> | undefined
>(undefined);

// The SDK retains the original cards while the history window presents
// their visible copies. Only one of these trees should read turn archives.
export const HistoryFilesInWindow = createContext(false);

export const TurnFilesScopeProvider = TurnFilesScopeContext.Provider;
export const useTurnFilesScope = () => useContext(TurnFilesScopeContext);
