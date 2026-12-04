import { lazy, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAgentStore } from "../../../stores/agentStore";
import { getAgentDisplayName } from "../../../utils/agentDisplayName";

const ExpertModelRepair = lazy(() =>
  import("./ExpertModelRepair").then(({ ExpertModelRepair }) => ({
    default: ExpertModelRepair,
  })),
);

/** This action requires a known failed agent, as supplied by a tool receipt. */
export function ChatModelRepairAction({ agentId }: { agentId: string }) {
  return <AgentModelAction key={agentId} agentId={agentId} />;
}

function AgentModelAction({ agentId }: { agentId: string }) {
  const { t } = useTranslation();
  const agent = useAgentStore(
    (state) => state.agents?.find((item) => item.id === agentId),
  );
  const [state, setState] = useState<"open" | "saved">();
  if (
    !agent?.enabled ||
    agent.available_in_chat === false ||
    (agent.backend && agent.backend !== "qwenpaw")
  )
    return null;
  return (
    <>
      <button type="button" onClick={() => setState("open")}>
        {t("expertChat.repairModel")}
      </button>
      {state === "saved" && (
        <span role="status">{t("expertChat.modelSaved")}</span>
      )}
      {state === "open" && (
        <Suspense fallback={null}>
          <ExpertModelRepair
            agentId={agentId}
            name={getAgentDisplayName(agent, t)}
            onClose={() => setState(undefined)}
            onSaved={() => setState("saved")}
          />
        </Suspense>
      )}
    </>
  );
}
