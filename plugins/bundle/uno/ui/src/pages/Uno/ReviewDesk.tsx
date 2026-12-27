import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import {
  reviewApi,
  type Review,
  type ReviewMember,
  type ReviewRow,
  type ReviewStatus,
} from "../../api/modules/reviews";
import { ApiError } from "../../api/request";
import { Link } from "../../core/navigation";
import { AnswerText } from "./Evidence";
import { failure, type Say, timestamp, useUnoLanguage } from "./text";
import styles from "./index.module.less";

const statusLabel: Record<ReviewStatus, [string, string]> = {
  planned: ["待确认", "Awaiting confirmation"],
  running: ["进行中", "Running"],
  completed: ["已完成", "Completed"],
  partial: ["部分完成", "Partially completed"],
  failed: ["执行失败", "Failed"],
};

const issues: Record<string, [string, string]> = {
  UNO_REVIEW_NEEDS_TWO_EXPERTS: [
    "需要两位参与该项目且有可读依据的专家。请核对项目名称和专家范围。",
    "Two experts with accessible evidence for this project are needed. Check the project name and expert scope.",
  ],
  UNO_REVIEW_NOT_FOUND: [
    "当前账号无法打开这项复核。请查看复核记录。",
    "This review is unavailable to this account. Open the review history.",
  ],
  UNO_REVIEW_SCOPE_CHANGED: [
    "专家或来源的可见范围已变更。请按当前资料重新生成分工。",
    "Access to the experts or sources changed. Plan a new review with the current records.",
  ],
  UNO_REVIEW_RETRY_STALE: [
    "本轮执行状态已变化，请查看最新状态。",
    "This attempt changed. Check its latest status.",
  ],
  UNO_REVIEW_BUSY: [
    "当前复核执行名额已满。请稍后查看状态。",
    "All review slots are in use. Check again shortly.",
  ],
  REVIEW_MODEL_UNAVAILABLE: [
    "这位专家的模型暂不可用，请核对它的模型设置。",
    "This expert’s model is unavailable. Check its model configuration.",
  ],
  REVIEW_MODEL_DISABLED: [
    "这位专家的模型供应商已停用。",
    "This expert’s model provider is disabled.",
  ],
  REVIEW_BACKEND_UNSUPPORTED: [
    "当前专家执行方式不支持此类复核。",
    "This expert’s current backend does not support this review.",
  ],
  REVIEW_MODEL_TIMEOUT: [
    "这位专家的模型调用超时。",
    "This expert’s model timed out.",
  ],
  REVIEW_INVALID_RESPONSE: [
    "这位专家返回的内容未通过来源核对。",
    "The returned findings could not be matched to their sources.",
  ],
  REVIEW_SCOPE_CHANGED: [
    "这位专家或其依据的可见范围已变化。",
    "Access to this expert or its evidence changed.",
  ],
  REVIEW_INTERRUPTED: [
    "宿主重启或任务中断，执行结果待核实。",
    "The host restarted or the task was interrupted. Its outcome is unknown.",
  ],
  REVIEW_NO_FINDINGS: [
    "当前材料不足以交付有来源的结论。",
    "The available material did not support a sourced finding.",
  ],
  REVIEW_EXECUTION_FAILED: [
    "这位专家的执行未成功。",
    "This expert’s attempt failed.",
  ],
};

function reviewError(error: unknown, say: Say) {
  if (error instanceof ApiError && error.reason && issues[error.reason])
    return say(...issues[error.reason]);
  return failure(error, say);
}

type Props = {
  id?: string;
  topic: string;
  goal: string;
  select: (id?: string) => void;
  current: () => boolean;
  acceptRevision: (revision: string) => boolean;
  invalidate: (error: unknown) => boolean;
};

function Member({
  member,
  busy,
  retry,
}: {
  member: ReviewMember;
  busy: boolean;
  retry: () => void;
}) {
  const { say } = useUnoLanguage();
  const name = member.agent_name || member.agent_id;
  return (
    <section className={styles.reviewMember} aria-label={name}>
      <div className={styles.reviewLine}>
        <h3>{name}</h3>
        <span>{say(...statusLabel[member.status])}</span>
      </div>
      <p>{member.assignment}</p>
      {member.code && (
        <p className={styles.reviewWarning}>
          {say(...(issues[member.code] || issues.REVIEW_EXECUTION_FAILED))}
        </p>
      )}
      {(member.finding || member.items.length > 0) && (
        <AnswerText answer={member.finding || ""} items={member.items} />
      )}
      {member.status === "failed" && (
        <div className={styles.reviewControls}>
          {[
            "REVIEW_MODEL_UNAVAILABLE",
            "REVIEW_MODEL_DISABLED",
            "REVIEW_BACKEND_UNSUPPORTED",
          ].includes(member.code || "") && (
            <Link to="/agents">
              {say("打开专家管理", "Open expert management")}
            </Link>
          )}
          {member.code !== "REVIEW_SCOPE_CHANGED" && (
            <button
              type="button"
              disabled={busy}
              aria-label={say("重试", "Retry ") + name}
              onClick={retry}
            >
              {say("重试这位专家", "Retry this expert")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

export function ReviewDesk({
  id,
  topic: initial,
  goal: initialGoal,
  select,
  current,
  acceptRevision,
  invalidate,
}: Props) {
  const { say, language } = useUnoLanguage();
  const [topic, setTopic] = useState(initial);
  const [goal, setGoal] = useState(initialGoal);
  const [rows, setRows] = useState<ReviewRow[]>();
  const [review, setReview] = useState<Review>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [uncertain, setUncertain] = useState(false);
  const active = useRef<AbortController | null>(null);
  const planRequest = useRef<{ key: string; id: string }>();
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
    return () => {
      active.current?.abort();
      active.current = null;
    };
  }, []);

  const run = useCallback(
    async (
      operation: (signal: AbortSignal) => Promise<void>,
      command = false,
    ) => {
      if (active.current || !current()) return;
      const controller = new AbortController();
      active.current = controller;
      setBusy(true);
      setError(undefined);
      try {
        await operation(controller.signal);
      } catch (cause) {
        if (controller.signal.aborted || !current() || invalidate(cause))
          return;
        if (
          cause instanceof ApiError &&
          (cause.status === 404 || cause.reason === "UNO_REVIEW_SCOPE_CHANGED")
        ) {
          setReview(undefined);
          setRows(undefined);
        }
        if (command) setUncertain(true);
        setError(cause);
      } finally {
        if (active.current === controller) active.current = null;
        if (!controller.signal.aborted && current()) setBusy(false);
      }
    },
    [current, invalidate],
  );
  const read = useCallback(
    () =>
      run(async (signal) => {
        if (id) {
          const detail = await reviewApi.get(id, signal);
          if (
            !signal.aborted &&
            current() &&
            acceptRevision(detail.scope_revision)
          ) {
            setReview(detail);
            setUncertain(false);
          }
        } else {
          const list = await reviewApi.list(signal);
          if (
            !signal.aborted &&
            current() &&
            acceptRevision(list.scope_revision)
          )
            setRows(list.reviews);
        }
      }),
    [id, run, acceptRevision, current],
  );

  useEffect(() => {
    void read();
  }, [read]);
  useEffect(() => {
    if (review?.status !== "running" || error) return;
    const refresh = () => {
      if (document.visibilityState !== "hidden") void read();
    };
    const timer = window.setInterval(refresh, 4000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [read, review?.status, error]);

  const create = () =>
    run(async (signal) => {
      const input = { topic: topic.trim(), goal: goal.trim(), language };
      const key = JSON.stringify(input);
      if (planRequest.current?.key !== key) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        planRequest.current = {
          key,
          id: Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
            "",
          ),
        };
      }
      const plan = await reviewApi.plan(
        { ...input, request_id: planRequest.current.id },
        signal,
      );
      if (!signal.aborted && current() && acceptRevision(plan.scope_revision))
        select(plan.id);
    });
  const execute = (member?: ReviewMember) => {
    if (!id || !review || uncertain) return;
    void run(async (signal) => {
      const receipt = member
        ? await reviewApi.retry(id, member, signal)
        : await reviewApi.confirm(id, signal);
      if (
        !signal.aborted &&
        current() &&
        acceptRevision(receipt.scope_revision)
      )
        setReview(receipt);
    }, true);
  };
  return (
    <div className={styles.stream}>
      <section
        className={styles.measure + " " + styles.reviewDesk}
        aria-label={say("跨专家复核", "Cross-expert review")}
      >
        {id && (
          <button
            type="button"
            className={styles.reviewBack}
            onClick={() => select()}
          >
            <ChevronLeft size={15} />
            {say("复核记录", "Review history")}
          </button>
        )}
        <h2 ref={title} tabIndex={-1}>
          {id && review
            ? review.topic
            : say("跨专家复核", "Cross-expert review")}
        </h2>
        {!id && (
          <form
            className={styles.planForm}
            onSubmit={(e) => {
              e.preventDefault();
              if (topic.trim()) void create();
            }}
          >
            <label>
              {say("复核项目", "Project to review")}
              <input
                value={topic}
                maxLength={128}
                required
                onChange={(e) => setTopic(e.target.value)}
              />
            </label>
            <label>
              {say("复核问题（选填）", "Review question (optional)")}
              <textarea
                value={goal}
                rows={2}
                maxLength={500}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={say(
                  "例如，核对两份记录中的孔隙度为何不同。",
                  "For example, check why two porosity measurements differ.",
                )}
              />
            </label>
            <button
              type="submit"
              className={styles.reviewPrimary}
              disabled={!topic.trim() || busy}
            >
              {say("生成分工", "Prepare assignments")}
            </button>
          </form>
        )}
        {!!error && (
          <p role="alert" className={styles.reviewWarning}>
            {reviewError(error, say)}
          </p>
        )}
        {uncertain && (
          <p role="status">
            {say(
              "请先查看最新状态，再决定是否重试。",
              "Check the latest status before retrying.",
            )}
          </p>
        )}
        {!id && <h3>{say("复核记录", "Review history")}</h3>}
        {!id &&
          rows &&
          (rows.length ? (
            <ul className={styles.reviewList}>
              {rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => select(row.id)}
                  >
                    <strong>{row.topic}</strong>
                    <small>
                      {timestamp(row.created_at, say)} ·{" "}
                      {say(...statusLabel[row.status])}
                    </small>
                    <ChevronRight size={15} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>{say("暂无复核记录。", "No reviews yet.")}</p>
          ))}
        {id && review && (
          <>
            <p className={styles.reviewMeta}>
              {timestamp(review.created_at, say)} ·{" "}
              {say(...statusLabel[review.status])}
            </p>
            {review.goal && <p>{review.goal}</p>}
            {review.summary && (
              <p className={styles.reviewSummary}>{review.summary}</p>
            )}
            {review.members.map((member) => (
              <Member
                key={member.slot}
                member={member}
                busy={busy || uncertain || review.status === "running"}
                retry={() => execute(member)}
              />
            ))}
            {review.status === "planned" && (
              <div className={styles.reviewConfirm}>
                <p>
                  {say(
                    "确认后，两位专家将分别用各自配置的模型复核项目和问题。每位最多收到与自己相关的 3 条摘录，可能产生模型费用。",
                    "On confirmation, each expert’s configured model receives the project, question and up to three excerpts from its own records. Model charges may apply.",
                  )}
                </p>
                <button
                  type="button"
                  className={styles.reviewPrimary}
                  disabled={busy || uncertain}
                  onClick={() => execute()}
                >
                  {say("确认并启动复核", "Confirm and start review")}
                </button>
              </div>
            )}
          </>
        )}
        <button
          type="button"
          className={styles.reviewBack}
          disabled={busy}
          onClick={() => void read()}
        >
          <RefreshCw size={14} className={busy ? styles.spin : undefined} />
          {id
            ? say("查看最新状态", "Check latest status")
            : say("刷新复核记录", "Refresh review history")}
        </button>
      </section>
    </div>
  );
}
