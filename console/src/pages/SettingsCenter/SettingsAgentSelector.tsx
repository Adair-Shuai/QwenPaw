import { Select } from "antd";
import { Check, ChevronDown } from "lucide-react";
import { AgentAvatar } from "@/components/AgentAvatar";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";

import { AgentStatusIndicator } from "@/components/AgentStatusIndicator";
import type { AgentSummary } from "@/api/types/agents";
import { useAgentStore } from "@/stores/agentStore";
import { getAgentDisplayName } from "@/utils/agentDisplayName";
import { isAgentAvailableInChat } from "@/utils/agentVisibility";
import styles from "./index.module.less";

function StatusAvatar({ agent, size }: { agent: AgentSummary; size: number }) {
  return (
    <span className={styles.settingsAgentAvatar}>
      <AgentAvatar id={agent.id} agent={agent} size={size} />
      <AgentStatusIndicator
        status={agent.startup_status}
        enabled={agent.enabled}
      />
    </span>
  );
}

export default function SettingsAgentSelector() {
  const { t } = useTranslation();
  const { selectedAgent, agents, setSelectedAgent, refreshAgents } =
    useAgentStore();
  const availableAgents = useMemo(
    () =>
      agents.filter((agent) => agent.enabled && isAgentAvailableInChat(agent)),
    [agents],
  );
  const agentById = useMemo(
    () => new Map(availableAgents.map((agent) => [agent.id, agent])),
    [availableAgents],
  );

  useEffect(() => {
    if (agents.length === 0) void refreshAgents().catch(() => {});
  }, [agents.length, refreshAgents]);

  return (
    <div className={styles.settingsAgentSelector}>
      <Select
        aria-label={t("agent.selectAgent")}
        className={styles.settingsAgentSelect}
        classNames={{ popup: { root: styles.settingsAgentMenu } }}
        variant="borderless"
        placement="bottomRight"
        popupMatchSelectWidth={false}
        suffixIcon={<ChevronDown size={14} aria-hidden="true" />}
        value={selectedAgent}
        onChange={(agentId) => setSelectedAgent(agentId)}
        options={availableAgents.map((agent) => ({
          value: agent.id,
          label: getAgentDisplayName(agent, t),
        }))}
        labelRender={({ value, label }) => {
          const agent = agentById.get(String(value));
          return (
            <span className={styles.settingsAgentIdentity}>
              {agent && <StatusAvatar agent={agent} size={20} />}
              <span className={styles.settingsAgentName}>{label ?? value}</span>
            </span>
          );
        }}
        optionRender={({ value, label }) => {
          const agent = agentById.get(String(value));
          return (
            <span className={styles.settingsAgentIdentity}>
              {agent && <StatusAvatar agent={agent} size={24} />}
              <span className={styles.settingsAgentDetails}>
                <span className={styles.settingsAgentName}>{label}</span>
                {agent?.backend && <small>{agent.backend}</small>}
              </span>
              {value === selectedAgent && (
                <Check size={15} aria-hidden="true" />
              )}
            </span>
          );
        }}
      />
    </div>
  );
}
