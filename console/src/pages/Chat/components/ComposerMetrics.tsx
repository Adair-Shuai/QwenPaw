import { formatCompact } from "../../../utils/formatNumber";
import type { ReactNode } from "react";
import { useTurnUsageStore } from "../turnUsageStore";
import styles from "../index.module.less";
import { useTranslation } from "react-i18next";
export function ComposerMetrics({ disclaimer }: { disclaimer: ReactNode }) {
  const usage = useTurnUsageStore((s) => s.snapshot?.usage);
  const { t } = useTranslation();
  const rate = usage?.session_cache_hit_rate;
  const breakdown =
    usage?.prompt_tokens != null && usage.completion_tokens != null
      ? t("chat.queue.turnBreakdown", {
          input: usage.prompt_tokens.toLocaleString(),
          output: usage.completion_tokens.toLocaleString(),
        })
      : t("chat.queue.turnScope");
  return (
    <span className={styles.composerMetrics}>
      {usage?.ttft_ms != null && (
        <span>
          {t("chat.queue.firstToken")} {(usage.ttft_ms / 1000).toFixed(1)}s
        </span>
      )}
      {usage?.output_tokens_per_second != null && (
        <span>{Math.round(usage.output_tokens_per_second)} token/s</span>
      )}
      {usage?.total_tokens != null && (
        <span title={breakdown}>
          {t(
            usage.estimated
              ? "chat.queue.turnEstimated"
              : "chat.queue.turnTotal",
          )}{" "}
          {formatCompact(usage.total_tokens)} Token
        </span>
      )}
      {usage?.session_cache_observed && rate != null && (
        <span>
          {t("chat.queue.sessionCacheRate")} {Math.round(rate)}%
        </span>
      )}
      <small>{disclaimer}</small>
    </span>
  );
}
