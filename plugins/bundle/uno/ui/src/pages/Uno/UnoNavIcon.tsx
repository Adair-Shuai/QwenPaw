import React from "react";
import { Orbit } from "lucide-react";
import { useTranslation } from "../../core/locale";
import { useUnoBadge } from "./useUnoBadge";
import styles from "./UnoNavIcon.module.less";

export default function UnoNavIcon({ size = 18 }: { size?: number }) {
  const pending = useUnoBadge();
  const { i18n } = useTranslation();
  const label = i18n?.language?.startsWith("zh")
    ? "Uno 有 " + pending + " 条提醒"
    : pending === 1
    ? "1 Uno alert"
    : pending + " Uno alerts";
  return (
    <span className={styles.icon}>
      <Orbit size={size} aria-hidden />
      {pending > 0 && (
        <span
          role="status"
          aria-label={label}
          title={label}
          className={styles.badge}
        >
          {pending > 9 ? "9+" : pending}
        </span>
      )}
    </span>
  );
}
