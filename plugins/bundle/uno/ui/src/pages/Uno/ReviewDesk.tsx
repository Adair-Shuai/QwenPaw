import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Archive,
  ArchiveRestore,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  requestId,
  reviewApi,
  type Review,
  type ReviewMember,
  type ReviewRow,
  type ReviewStatus,
} from "../../api/modules/reviews";
import { ApiError } from "../../api/request";
import { Link } from "../../core/navigation";
import { AnswerText } from "./Evidence";
import { ReviewDelivery, downloadReport } from "./ReviewDelivery";
import { failure, type Say, timestamp, useUnoLanguage } from "./text";
import styles from "./index.module.less";
import delivery from "./reviewDelivery.module.less";

export const statusLabel: Record<ReviewStatus, [string, string]> = {
  planned: ["待确认", "Awaiting confirmation"],
  running: ["进行中", "Running"],
  completed: ["已完成", "Completed"],
  partial: ["部分完成", "Partially completed"],
  failed: ["执行失败", "Failed"],
};

const issues: Record<string, [string, string]> = {
  UNO_REVIEW_ARCHIVE_STALE: [
    "复核状态或尝试次数已变化。请核对最新回执后再决定是否归档或恢复。",
    "The review status or attempts changed. Check the latest receipt before archiving or restoring.",
  ],
  UNO_REVIEW_ARCHIVED: [
    "这项复核已归档。请查看最新状态，恢复后才能确认或重试。",
    "This review is archived. Check its status and restore it before confirming or retrying.",
  ],
  UNO_REVIEW_BATCH_STALE: [
    "分工已在其他地方变更或启动，请核对这两项的最新状态。",
    "One of these plans changed or started elsewhere. Check both statuses.",
  ],
  UNO_REVIEW_LIMIT: [
    "复核记录已达上限。请先从工作台查看已有记录。",
    "The review history is full. Check existing assignments on the board.",
  ],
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

export function reviewError(error: unknown, say: Say) {
  if (error instanceof ApiError && error.reason && issues[error.reason])
    return say(...issues[error.reason]);
  return failure(error, say);
}

type Props = {
  id?: string;
  topic: string;
  goal: string;
  select: (id?: string) => void;
  onContinue: (topic: string, goal: string) => void;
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
  onContinue,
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
  const [notice, setNotice] = useState("");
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
      setNotice("");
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
  const readReceipt = useCallback(
    async (job: string, signal: AbortSignal) => {
      const detail = await reviewApi.get(job, signal);
      if (
        signal.aborted ||
        !current() ||
        !acceptRevision(detail.scope_revision)
      )
        return;
      setReview(detail);
      setUncertain(false);
      return detail;
    },
    [current, acceptRevision],
  );
  const read = useCallback(
    () =>
      run(async (signal) => {
        if (id) {
          await readReceipt(id, signal);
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
    [id, run, readReceipt, acceptRevision, current],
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
        planRequest.current = { key, id: requestId() };
      }
      const plan = await reviewApi.plan(
        { ...input, request_id: planRequest.current.id },
        signal,
      );
      if (!signal.aborted && current() && acceptRevision(plan.scope_revision))
        select(plan.id);
    });
  const execute = (member?: ReviewMember) => {
    if (!id || !review || review.archived || uncertain) return;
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
  const canArchive =
    review &&
    typeof review.archived === "boolean" &&
    review.status !== "running" &&
    review.members.every((m) => m.status !== "running");
  const toggleArchive = () => {
    if (!id || !review || !canArchive || uncertain) return;
    const archived = !review.archived;
    void run(async (signal) => {
      // A dropped response may follow a committed write. Reconcile this
      // exact receipt before enabling another command, never repeat the POST.
      let rejected: unknown;
      try {
        const receipt = await reviewApi.archive(review, archived, signal);
        if (
          signal.aborted ||
          !current() ||
          !acceptRevision(receipt.scope_revision)
        )
          return;
      } catch (cause) {
        if (signal.aborted || !current() || invalidate(cause)) return;
        if (
          cause instanceof ApiError &&
          (cause.status === 404 || cause.reason === "UNO_REVIEW_SCOPE_CHANGED")
        )
          throw cause;
        rejected = cause;
      }
      const detail = await readReceipt(id, signal);
      if (!detail || signal.aborted || !current()) return;
      if (rejected instanceof ApiError && rejected.reason) {
        setNotice(reviewError(rejected, say));
      } else if (detail.archived !== archived) {
        setNotice(
          say(
            "归档状态与请求不一致，已显示最新回执。请核对后再操作。",
            "The archive state differs from your request. Check the refreshed receipt before continuing.",
          ),
        );
      } else {
        setNotice(
          archived
            ? say(
                "已核实归档状态，原回执仍可查看。",
                "Archive verified. The receipt remains available.",
              )
            : say(
                "已核实恢复状态，未自动启动复核。",
                "Restoration verified. No review was started automatically.",
              ),
        );
      }
    }, true);
  };
  const deliver = (action: "download" | "continue") => {
    if (!id || !review || uncertain) return;
    void run(async (signal) => {
      // The receipt is rebuilt from currently accessible sources. Never
      // export a stale copy or silently substitute a newer attempt.
      const latest = await readReceipt(id, signal);
      if (!latest || signal.aborted || !current()) return;
      if (JSON.stringify(review) !== JSON.stringify(latest)) {
        setNotice(
          say(
            "复核记录已更新。请先核对最新结果，再继续操作。",
            "This review changed. Check the latest results before continuing.",
          ),
        );
        return;
      }
      if (action === "continue") {
        onContinue(latest.topic, latest.goal);
        return;
      }
      try {
        downloadReport(latest, say, (code) =>
          say(...(issues[code] || issues.REVIEW_EXECUTION_FAILED)),
        );
      } catch {
        setNotice(
          say(
            "未能生成下载文件。请检查浏览器的下载权限后重试。",
            "Could not prepare the file. Check your browser’s download permissions and try again.",
          ),
        );
      }
    });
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
        {notice && <p role="status">{notice}</p>}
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
                      {row.archived && say("已归档 · ", "Archived · ")}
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
              {review.archived && say("已归档 · ", "Archived · ")}
              {say(...statusLabel[review.status])}
            </p>
            {canArchive && (
              <div className={delivery.archive} data-archived={review.archived}>
                <p>
                  {review.archived
                    ? say(
                        "已归档，当前只读。恢复不会启动复核，也不会重试失败项。",
                        "Archived and read-only. Restoring does not start a review or retry failed work.",
                      )
                    : say(
                        "归档会保留回执，恢复后可继续处理。",
                        "Archiving keeps the receipt. Restore it to resume work.",
                      )}
                </p>
                <button
                  type="button"
                  disabled={busy || uncertain}
                  onClick={toggleArchive}
                >
                  {review.archived ? (
                    <ArchiveRestore size={15} aria-hidden />
                  ) : (
                    <Archive size={15} aria-hidden />
                  )}
                  {review.archived
                    ? say("恢复这项复核", "Restore this review")
                    : say("归档这项复核", "Archive this review")}
                </button>
                {review.archived &&
                  (review.status === "planned" ||
                    review.status === "failed") && (
                    <button
                      type="button"
                      disabled={busy || uncertain}
                      onClick={() => deliver("continue")}
                    >
                      {say("另建复核草稿", "Create a new review draft")}
                    </button>
                  )}
              </div>
            )}
            {review.goal && <p>{review.goal}</p>}
            {review.summary &&
              !(review.archived && review.status === "planned") && (
                <p className={styles.reviewSummary}>{review.summary}</p>
              )}
            {(review.status === "completed" || review.status === "partial") && (
              <ReviewDelivery
                review={review}
                busy={busy || uncertain}
                deliver={deliver}
              />
            )}
            {review.members.map((member) => (
              <Member
                key={member.slot}
                member={member}
                busy={
                  busy ||
                  uncertain ||
                  !!review.archived ||
                  review.status === "running"
                }
                retry={() => execute(member)}
              />
            ))}
            {review.status === "planned" && (
              <div className={styles.reviewConfirm}>
                {!review.archived && (
                  <p>
                    {say(
                      "确认后，两位专家将分别用各自配置的模型复核项目和问题。每位最多收到与自己相关的 3 条摘录，可能产生模型费用。",
                      "On confirmation, each expert’s configured model receives the project, question and up to three excerpts from its own records. Model charges may apply.",
                    )}
                  </p>
                )}
                <button
                  type="button"
                  className={styles.reviewPrimary}
                  disabled={busy || uncertain || review.archived}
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
