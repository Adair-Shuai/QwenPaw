import React, { useEffect, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import {
  reviewApi,
  type ReviewProgress,
  type Review,
} from "../../api/modules/reviews";
import { ApiError } from "../../api/request";
import { reviewError, statusLabel } from "./ReviewDesk";
import { checkedMember } from "./ReviewDelivery";
import { EvidenceLink } from "./Evidence";
import { useUnoLanguage } from "./text";
import css from "./board.module.less";

interface Props {
  ids: string[];
  rows: ReviewProgress[];
  current: () => boolean;
  acceptRevision: (revision: string) => boolean;
  invalidate: (error: unknown) => boolean;
  select: (id: string) => void;
  dismiss: () => void;
}

function checkedSummary(row: ReviewProgress, review: Review) {
  if (
    review.archived !== false ||
    review.status !== row.status ||
    review.topic !== row.topic ||
    review.goal !== row.goal ||
    review.members.length !== row.total ||
    new Set(review.members.map((m) => m.agent_id)).size !== row.total ||
    review.members.filter((m) => m.status === "completed").length !==
      row.completed ||
    review.members.filter((m) => m.status === "failed").length !== row.failed ||
    review.members.some(
      (m, i) =>
        m.slot !== i + 1 ||
        m.attempt !== row.attempts?.[i] ||
        (m.status === "completed" && !checkedMember(m)),
    ) ||
    row.completed + row.failed !== row.total ||
    !review.summary.trim()
  )
    throw new ApiError(409, "Review changed", "UNO_REVIEW_RETRY_STALE");
  return review;
}

// Mount separately so a slow or inaccessible receipt never blocks its sibling.
// The key captures the exact attempts, including a failed expert's later retry.
function Result({
  row,
  current,
  acceptRevision,
  invalidate,
}: Pick<Props, "current" | "acceptRevision" | "invalidate"> & {
  row: ReviewProgress;
}) {
  const { say } = useUnoLanguage();
  const [receipt, setReceipt] = useState<Review>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [target] = useState(row);
  useEffect(() => {
    if (!current()) return;
    const controller = new AbortController();
    const valid = () => !controller.signal.aborted && current();
    void reviewApi
      .get(target.id, controller.signal)
      .then((data) => {
        if (valid() && acceptRevision(data.scope_revision))
          setReceipt(checkedSummary(target, data));
      })
      .catch((cause) => {
        if (valid() && !invalidate(cause)) setError(cause);
      });
    return () => controller.abort();
  }, [target, current, acceptRevision, invalidate, retry]);
  if (error)
    return (
      <p role="alert">
        {reviewError(error, say)}{" "}
        <button
          type="button"
          onClick={() => {
            setError(undefined);
            setRetry((n) => n + 1);
          }}
        >
          {say("重新读取", "Read again")}
        </button>
      </p>
    );
  if (!receipt) return <p>{say("正在核对原文…", "Checking sources…")}</p>;
  const [lead, ...notes] = receipt.summary.split("\n");
  const sources = receipt.members.filter(checkedMember).flatMap((m) =>
    m.items.map((item, index) => ({
      item,
      label: (m.agent_name || m.agent_id) + " [" + (index + 1) + "]",
    })),
  );
  return (
    <>
      <p>{lead}</p>
      {sources.length > 0 && (
        <details>
          <summary>
            {say("核对原文 · ", "Checked quotes · ")}
            {sources.length}
          </summary>
          {sources.map(({ item, label }, i) => (
            <blockquote key={i}>
              <strong>{label}</strong> <EvidenceLink item={item} />
              <p>{item.excerpt}</p>
              {item.kind === "memory" && (
                <code>
                  {item.path} · {item.line}
                </code>
              )}
            </blockquote>
          ))}
          {!!notes.length && <p>{notes.join("\n")}</p>}
        </details>
      )}
    </>
  );
}

export function ReviewReport({ ids, rows, select, dismiss, ...guard }: Props) {
  const { say } = useUnoLanguage();
  const title = say("复核汇报", "Review report");
  const items = ids
    .map((id) =>
      rows.find(
        (r) =>
          r.id === id && !r.archived && r.attempts && r.status !== "planned",
      ),
    )
    .filter((r): r is ReviewProgress => !!r);
  if (!items.length) return null;
  return (
    <section className={css.report} aria-label={title}>
      <div className={css.heading}>
        <h2>{title}</h2>
        <span>
          {items.reduce((sum, r) => sum + r.completed, 0)}/{items.length * 2}
          {say(" 项已交回", " returned")}
        </span>
        <button
          type="button"
          aria-label={say("收起复核汇报", "Dismiss report")}
          onClick={dismiss}
        >
          <X size={16} />
        </button>
      </div>
      <div aria-live="polite">
        {items.map((row) => (
          <article key={row.id}>
            <div className={css.heading}>
              <h3>{row.topic}</h3>
              <span>{say(...statusLabel[row.status])}</span>
            </div>
            {!!row.goal && <p className={css.question}>{row.goal}</p>}
            {row.status === "running" ? (
              <p>
                {row.completed}/2{" "}
                {say(
                  "位专家已交回，完成后将在这里汇报。",
                  "experts returned. Results will appear here when ready.",
                )}
              </p>
            ) : (
              <Result key={JSON.stringify(row)} row={row} {...guard} />
            )}
            <button type="button" onClick={() => select(row.id)}>
              {row.failed
                ? say("查看失败原因与重试选项", "See failure and retry options")
                : row.status === "completed"
                ? say("查看与下载报告", "View and download report")
                : say("查看分工与原文", "Assignments and sources")}{" "}
              <ArrowUpRight size={14} aria-hidden />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
