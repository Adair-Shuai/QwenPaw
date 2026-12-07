import { useTranslation } from "react-i18next";
import { AtSign } from "lucide-react";
import { openComposerAgentPicker } from "../utils";
import styles from "../index.module.less";

/** Opens the existing mention controller; it does not send or assign a task. */
export default function ComposerAgentButton({
  disabled,
}: {
  disabled: boolean;
}) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className={styles.pageAgentControl}
      aria-label={t("chat.composer.agentControl", "Agent")}
      title={t("chat.assignAgent", "Assign Agent")}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => openComposerAgentPicker(event.currentTarget)}
    >
      <AtSign size={15} aria-hidden="true" />
      <span>{t("chat.composer.agentControl", "Agent")}</span>
    </button>
  );
}
