import type { ReactNode } from "react";
import { useTurnUsageStore } from "../turnUsageStore";
import styles from "../index.module.less";
import { useTranslation } from "react-i18next";
export function ComposerMetrics({ disclaimer }: { disclaimer: ReactNode }) {
  const usage = useTurnUsageStore((s) => s.snapshot?.usage);
  const { t } = useTranslation();
  const rate = usage?.session_cache_hit_rate;
  return (
    <span className={styles.composerMetrics}>
      {usage?.ttft_ms != null && (
        <span>TTFT {(usage.ttft_ms / 1000).toFixed(1)}s</span>
      )}
      {usage?.output_tokens_per_second != null && (
        <span>{Math.round(usage.output_tokens_per_second)} token/s</span>
      )}
      {usage?.total_tokens != null && (
        <span>
          {new Intl.NumberFormat(undefined, { notation: "compact" }).format(
            usage.total_tokens,
          )}{" "}
          tok
        </span>
      )}
      {usage?.session_cache_observed && rate != null && (
        <span>
          {t("chat.queue.cacheRate")} {Math.round(rate)}%
        </span>
      )}
      <small>{disclaimer}</small>
    </span>
  );
}
