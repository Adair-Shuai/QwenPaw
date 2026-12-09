import InlineHelp from "@/components/InlineHelp";
import { PolicySelector } from "@/components/interaction/PolicySelector";
import { MicOff, Cloud, Monitor } from "lucide-react";
import { Alert, Card } from "antd";
import { Link } from "react-router-dom";
import { LocalWhisperCard } from "./LocalWhisperCard";
import { useTranslation } from "react-i18next";
import type { LocalWhisperStatus } from "../../../../api/modules/agent";
import styles from "../index.module.less";

interface ProviderTypeCardProps {
  onInstall?: () => void;
  onEnable?: () => void;
  providerType: string;
  onProviderTypeChange: (value: string) => void;
  isLocalWhisper: boolean;
  deepSeekAvailable: boolean;
  localWhisperStatus: LocalWhisperStatus | null;
}

export function ProviderTypeCard({
  onInstall,
  onEnable,
  providerType,
  onProviderTypeChange,
  isLocalWhisper,
  deepSeekAvailable,
  localWhisperStatus,
}: ProviderTypeCardProps) {
  const { t } = useTranslation();

  return (
    <Card className={styles.card}>
      <h3 className={styles.cardTitle}>
        {t("voiceTranscription.providerTypeLabel")}
        <InlineHelp>
          {t("voiceTranscription.providerTypeDescription")}
        </InlineHelp>
      </h3>
      <PolicySelector
        label={t("voiceTranscription.providerTypeLabel")}
        value={providerType}
        onChange={onProviderTypeChange}
        options={[
          {
            value: "disabled",
            label: t("voiceTranscription.providerTypeDisabled"),
            description: t("voiceTranscription.providerTypeDisabledDesc"),
            icon: <MicOff size={18} />,
          },
          {
            value: "whisper_api",
            label: t("voiceTranscription.providerTypeWhisperApi"),
            description: t("voiceTranscription.providerTypeWhisperApiDesc"),
            icon: <Cloud size={18} />,
          },
          {
            value: "deepseek_asr",
            label: "DeepSeek ASR",
            description: t("voiceTranscription.deepseekDescription"),
            icon: <Cloud size={18} />,
          },
          {
            value: "local_whisper",
            label: t("voiceTranscription.providerTypeLocalWhisper"),
            description: t("voiceTranscription.providerTypeLocalWhisperDesc"),
            icon: <Monitor size={18} />,
          },
        ]}
      />

      {providerType === "deepseek_asr" && !deepSeekAvailable && (
        <Alert
          type="warning"
          showIcon
          message={t("voiceTranscription.deepseekKey")}
          action={<Link to="/settings/models">{t("nav.models")}</Link>}
        />
      )}
      {isLocalWhisper && localWhisperStatus && (
        <LocalWhisperCard
          status={localWhisperStatus}
          onInstall={onInstall}
          onEnable={onEnable}
        />
      )}
    </Card>
  );
}
