import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ProjectDirEntry } from "@/api/modules/chatProjectDirectory";
import type {
  ThinkingControlSpec,
  ThinkingPreference,
} from "../thinking/types";
import {
  clearPendingThinking,
  readPendingThinkingModelKey,
  setPendingThinking,
} from "./pendingThinking";
import {
  projectPreferenceAccount,
  projectPreferenceKey,
  readProjectPreferences,
} from "./projectPreferences";
import {
  clearPendingModel,
  readPendingModel,
  restoreProjectModel,
} from "./sessionModel";
import { dispatchSessionModelChanged } from "./sessionModelEvents";

function supportsPreference(
  control: ThinkingControlSpec,
  value: ThinkingPreference,
) {
  if (value.level === "off") return control.supports_off;
  if (value.level === "budget") {
    return (
      control.kind === "budget" &&
      value.budget_tokens != null &&
      value.budget_tokens >= (control.budget_min ?? 0) &&
      value.budget_tokens <= (control.budget_max ?? 0)
    );
  }
  return control.kind === "effort" && control.efforts.includes(value.level);
}

function refreshModel(agentId: string) {
  dispatchSessionModelChanged({ agentId, sessionId: "new" });
  window.dispatchEvent(new Event("model-switched"));
}

function subscribeAccount(refresh: () => void) {
  window.addEventListener("qwenpaw:auth-changed", refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener("qwenpaw:auth-changed", refresh);
    window.removeEventListener("storage", refresh);
  };
}

const accountSnapshot = () => JSON.stringify(projectPreferenceAccount());

export function useProjectSessionPreferences(
  agentId: string,
  sessionId: string,
  approvalKey: string,
  enabled: boolean,
  draftId?: string,
) {
  const account = useSyncExternalStore(subscribeAccount, accountSnapshot);
  const visit = useMemo(
    () => ({ agentId, sessionId, enabled, draftId, account }),
    [agentId, sessionId, enabled, draftId, account],
  );
  const currentVisit = useRef(visit);
  currentVisit.current = visit;
  const sequence = useRef(0);
  const pending = useRef<Promise<void>>();
  const [current, setCurrent] = useState<{
    visit: typeof visit;
    key: string | null;
    unavailable?: boolean;
    checking?: boolean;
  }>();

  useLayoutEffect(
    () => () => {
      sequence.current++;
      pending.current = undefined;
    },
    [visit],
  );

  const onDirectories = useCallback(
    (entries: ProjectDirEntry[]) => {
      if (currentVisit.current !== visit) return;
      const revision = ++sequence.current;
      const active = () =>
        currentVisit.current === visit &&
        revision === sequence.current &&
        visit.account === accountSnapshot();
      const restore = async () => {
        const roots = entries.every((entry) => entry.exists !== false)
          ? entries.map(({ path }) => path)
          : [];
        const key = await projectPreferenceKey(agentId, roots);
        if (!active()) return;
        if (sessionId !== "new") {
          setCurrent({ visit, key });
          return;
        }
        // Local "new" is reused across directory changes. Only discard choices
        // previously associated with a different project, never a legacy draft.
        const marker = `qwenpaw:pending-project:${agentId}`;
        const previous = sessionStorage.getItem(marker);
        const levelKey = `approval_level-${approvalKey}`;
        if (previous && previous !== key) {
          clearPendingModel(agentId, sessionId);
          clearPendingThinking(agentId, sessionId);
          sessionStorage.removeItem(levelKey);
          refreshModel(agentId);
        }
        if (key) sessionStorage.setItem(marker, key);
        else sessionStorage.removeItem(marker);
        const { model, thinking, approval } = readProjectPreferences(key);
        // Other modes may skip a confirmation or use an external decision
        // model. Offer the last mode in the menu without granting privileges.
        // Draft permissions belong to this tab. The empty marker means
        // "inherit" and prevents migration of another tab's legacy override.
        if (sessionStorage.getItem(levelKey) === null)
          sessionStorage.setItem(
            levelKey,
            approval === "STRICT" ? approval : "",
          );
        if (!model) return setCurrent({ visit, key });
        const untouched = () => {
          if (!active() || sessionStorage.getItem(marker) !== key) return false;
          const saved = readProjectPreferences(key);
          return (
            !readPendingModel(agentId, sessionId) &&
            !readPendingThinkingModelKey(agentId, sessionId) &&
            saved.model?.model === model.model &&
            saved.model.provider_id === model.provider_id
          );
        };
        if (!untouched()) return setCurrent({ visit, key });
        setCurrent({ visit, key, checking: true });
        try {
          const view = await restoreProjectModel(agentId, model, untouched);
          if (!active()) return;
          if (view === undefined) return setCurrent({ visit, key });
          if (!view) {
            setCurrent({ visit, key, unavailable: true });
            return;
          }
          if (thinking && supportsPreference(view.control, thinking)) {
            setPendingThinking(agentId, sessionId, thinking, view.model_key);
          }
          setCurrent({ visit, key });
          refreshModel(agentId);
        } catch {
          if (active()) setCurrent({ visit, key, unavailable: true });
        }
      };
      pending.current = restore()
        .catch(() => {
          if (active()) setCurrent({ visit, key: null });
        })
        .finally(() => {
          if (active()) pending.current = undefined;
        });
    },
    [agentId, sessionId, approvalKey, visit],
  );

  const projectKey = current?.visit === visit ? current.key : null;
  const unavailable = current?.visit === visit && current.unavailable;
  const checking = current?.visit === visit && current.checking;
  return useMemo(
    () =>
      enabled
        ? {
            projectKey,
            onDirectories,
            pending,
            unavailable,
            checking,
            approvalKey,
          }
        : undefined,
    [enabled, projectKey, onDirectories, unavailable, checking, approvalKey],
  );
}
