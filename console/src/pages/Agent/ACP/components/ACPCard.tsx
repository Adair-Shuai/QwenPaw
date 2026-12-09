import React from "react";
import { useTranslation } from "react-i18next";
import { ServiceCard } from "@/components/interaction/ServiceCard";
import type { ACPAgentConfig } from "../../../../api/types";
import { SquareTerminal } from "lucide-react";
import styles from "../index.module.less";

interface ACPCardProps {
  surfaceId?: string;
  agentKey: string;
  config: ACPAgentConfig;
  isBuiltin: boolean;
  onClick: () => void;
  onToggle: () => Promise<void>;
}

export const ACPCard = React.memo(function ACPCard({
  agentKey,
  surfaceId,
  config,
  isBuiltin,
  onClick,
  onToggle,
}: ACPCardProps) {
  const { t } = useTranslation();
  return (
    <ServiceCard
      surfaceId={surfaceId}
      icon={<SquareTerminal size={21} />}
      name={agentKey}
      enabled={config.enabled}
      onConfigure={onClick}
      onToggle={onToggle}
      actions={
        <span className={styles.state} data-enabled={config.enabled}>
          {t(config.enabled ? "common.enabled" : "common.disabled")}
        </span>
      }
      description={`${t("acp.command")}: ${
        config.command || t("acp.notSet")
      }\n${t("acp.args")}: ${config.args?.join(" ") || t("acp.notSet")}`}
      metadata={
        <>
          <span>{t(isBuiltin ? "acp.builtin" : "acp.custom")}</span>
          <span>{config.command || t("acp.notSet")}</span>
        </>
      }
    />
  );
});
