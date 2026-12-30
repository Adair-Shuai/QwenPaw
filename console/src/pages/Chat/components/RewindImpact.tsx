import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import sessionApi from "../sessionApi";
import type { RequestEditTarget } from "../requestEditSnapshot";
import styles from "./MessageEditResend.module.less";

interface Impact {
  target: RequestEditTarget;
  total: number;
  preview?: string;
}

export function useRewindImpact(
  sessionId?: string,
  target?: RequestEditTarget,
) {
  const { t } = useTranslation();
  const [impact, setImpact] = useState<Impact>();
  useEffect(() => {
    if (!sessionId || !target) {
      setImpact(undefined);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    // Virtualized rows can be a middle window. Only count a complete index
    // with a unique match for the same receipt used by the server.
    void sessionApi
      .loadUserMessageIndexPage(sessionId, undefined, signal)
      .then(({ items, total, before }) => {
        if (signal.aborted || before || total !== items.length) return;
        const matches = items.filter((item) =>
          "client_message_id" in target
            ? item.clientMessageId === target.client_message_id
            : item.messageId === target.message_id,
        );
        if (matches.length !== 1) return;
        const index = items.indexOf(matches[0]);
        setImpact({
          target,
          total: total - index,
          preview: items[index + 1]?.preview.trim(),
        });
      })
      .catch(() => {
        // The general replacement warning remains visible without an estimate.
      });
    return () => controller.abort();
  }, [sessionId, target]);

  if (!sessionId || !impact || impact.target !== target) return null;
  return (
    <div className={styles.impact} role="status">
      <strong>
        {impact.total === 1
          ? t("chat.editResend.rewindOnly")
          : t("chat.editResend.rewindImpact", { total: impact.total })}
      </strong>
      {impact.preview && (
        <span>
          {t("chat.editResend.rewindNext")} <bdi>{impact.preview}</bdi>
        </span>
      )}
    </div>
  );
}
