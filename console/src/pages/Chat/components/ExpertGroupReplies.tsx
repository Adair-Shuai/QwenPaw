import { useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import ReactMarkdown from "react-markdown";
import { AgentAvatar } from "../../../components/AgentAvatar";
import { useAgentStore } from "../../../stores/agentStore";
import { getAgentDisplayName } from "../../../utils/agentDisplayName";
import { useMinimaxStyle } from "../../../utils/ugsciStylePreference";
import type { ExpertReplies } from "../expertReplies";
import { ExpertRetryContext } from "../expertRetry";
import styles from "./ExpertGroupReplies.module.less";
import { ChatModelRepairAction } from "./ChatModelRepairAction";

function ReplyText({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false);
  const { t } = useTranslation();
  const long = text.length > 220 || text.split("\n").length > 4;
  const preview = long && !expanded;
  return (
    <>
      <div className={styles.body}>
        <div className={preview ? styles.preview : undefined}>
          <ReactMarkdown
            allowedElements={[
              "p",
              "strong",
              "em",
              "ul",
              "ol",
              "li",
              "code",
              "pre",
              "blockquote",
              "h1",
              "h2",
              "h3",
              "h4",
              "br",
            ]}
            unwrapDisallowed
          >
            {preview ? text.split("\n", 1)[0].slice(0, 360) : text}
          </ReactMarkdown>
        </div>
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {t(expanded ? "expertChat.hideReply" : "expertChat.readReply")}
        </button>
      )}
    </>
  );
}

export function ExpertGroupReplies({
  expert,
  messageId,
  finished,
}: {
  expert: ExpertReplies;
  messageId: string;
  finished: boolean;
}) {
  const { t } = useTranslation();
  const minimax = useMinimaxStyle();
  const agent = useAgentStore(
    (state) => state.agents?.find((item) => item.id === expert.agentId),
  );
  const name = agent ? getAgentDisplayName(agent, t) : expert.agentId;
  const retry = useContext(ExpertRetryContext);
  const [retrying, setRetrying] = useState<"pending" | "sent" | "error">();
  const latest = expert.attempts[expert.attempts.length - 1];
  const sourceVerified = expert.attempts.some(
    (attempt) => attempt.sourceVerified,
  );
  const texts = [
    ...new Set(expert.attempts.map((attempt) => attempt.text).filter(Boolean)),
  ];
  return (
    <section
      className={styles.reply}
      aria-label={name}
      data-expert-reply={expert.agentId}
    >
      <header>
        <AgentAvatar id={expert.agentId} size={26} />
        <strong>{name}</strong>
        {minimax ? (
          <>
            <span
              className={styles.statusDot}
              data-status={latest.providerDisabled ? "provider" : latest.status}
              aria-hidden="true"
            />
            <small className={styles.badge}>
              {t("expertChat.attemptCount", {
                count: expert.attempts.length,
              })}
            </small>
            {sourceVerified && (
              <small className={styles.source}>
                {t("expertChat.sourceVerified")}
              </small>
            )}
          </>
        ) : (
          expert.attempts.length > 1 && (
            <small>
              {t("expertChat.attemptCount", { count: expert.attempts.length })}
            </small>
          )
        )}
      </header>
      {minimax && latest.task.trim() && (
        <details className={styles.task}>
          <summary>{t("expertChat.assignedTask")}</summary>
          <p>{latest.task}</p>
        </details>
      )}
      {texts.map((text, index) => (
        <ReplyText key={index} text={text} />
      ))}
      {latest.status !== "reply" && (
        <div className={styles.status}>
          <span>
            {latest.providerDisabled
              ? latest.disabledProviderId
                ? t("expertChat.providerDisabledNamed", {
                    provider: latest.disabledProviderId,
                  })
                : t("expertChat.providerDisabledReason")
              : t(
                  {
                    empty: "expertChat.emptyReply",
                    failed: "expertChat.failedReply",
                    interrupted: "expertChat.interruptedReply",
                  }[latest.status],
                )}
          </span>
          {latest.providerDisabled && finished && retry && (
            <ChatModelRepairAction agentId={expert.agentId} />
          )}
          {finished && latest.task.trim() && (
            <button
              type="button"
              disabled={!retry || retrying === "pending" || retrying === "sent"}
              onClick={async () => {
                if (!retry || retrying === "pending" || retrying === "sent")
                  return;
                setRetrying("pending");
                try {
                  await retry(expert.agentId, latest.task, messageId);
                  setRetrying("sent");
                } catch {
                  setRetrying("error");
                }
              }}
            >
              {t(
                retrying === "pending"
                  ? "expertChat.retrySending"
                  : retrying === "sent"
                  ? "expertChat.retrySent"
                  : "expertChat.retryExpert",
              )}
            </button>
          )}
          {retrying === "error" && (
            <span role="alert">{t("expertChat.retrySendFailed")}</span>
          )}
        </div>
      )}
    </section>
  );
}
