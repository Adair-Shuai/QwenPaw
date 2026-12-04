import { memo, useCallback, useId, useMemo, useSyncExternalStore } from "react";
import {
  matchExpertAvatar,
  renderExpertAvatar,
} from "../../../plugins/bundle/ugsci/ui/src/expert/avatar/expertAvatar";
import { expertDisplayName } from "../../../plugins/bundle/ugsci/ui/src/core/displayNames";
import type { AgentSummary } from "../api/types";
import {
  getPresentation,
  subscribePresentation,
} from "../features/expert-chat/expertPresentation";
import { useAgentStore } from "../stores/agentStore";

export const AgentAvatar = memo(function AgentAvatar({
  id,
  agent,
  size = 32,
}: {
  id: string;
  agent?: Pick<AgentSummary, "id" | "name" | "description">;
  size?: number;
}) {
  const stored = useAgentStore((state) =>
    agent ? undefined : state.agents?.find((item) => item.id === id),
  );
  const profile = agent ?? stored;
  const subscribe = useCallback(
    (notify: () => void) => subscribePresentation(id, notify),
    [id],
  );
  const presentation = useSyncExternalStore(subscribe, () =>
    getPresentation(id),
  );
  const name = profile?.name || id;
  const recipe = useMemo(
    () =>
      presentation?.avatar ||
      matchExpertAvatar(
        presentation?.display_name || name,
        [
          name,
          presentation?.specialty,
          presentation?.summary,
          profile?.description,
        ]
          .filter(Boolean)
          .join(" "),
      ),
    [presentation, name, profile?.description],
  );
  const instance = useId();
  const title = presentation?.display_name || expertDisplayName(name);
  const markup = useMemo(
    () => ({
      __html: renderExpertAvatar(recipe, title, size, instance),
    }),
    [recipe, title, size, instance],
  );
  return (
    <span
      aria-hidden="true"
      data-expert-avatar={id}
      data-avatar-domain={recipe.domain}
      data-avatar-role={recipe.role}
      style={{
        display: "inline-flex",
        flexShrink: 0,
        width: size,
        height: size,
        borderRadius: "50%",
        verticalAlign: "middle",
      }}
      dangerouslySetInnerHTML={markup}
    />
  );
});
