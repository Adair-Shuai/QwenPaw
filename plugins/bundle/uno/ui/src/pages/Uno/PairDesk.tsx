import React, { useLayoutEffect, useRef, useState } from "react";
import { Check, GitFork, RefreshCw } from "lucide-react";
import { requestId, reviewApi, type Review } from "../../api/modules/reviews";
import { ApiError } from "../../api/request";
import { AnswerText } from "./Evidence";
import { reviewError, statusLabel } from "./ReviewDesk";
import { useUnoLanguage, type ReviewDraft, type ReviewPair } from "./text";
import styles from "./index.module.less";
import board from "./board.module.less";

interface Draft extends ReviewDraft {
  id: string;
  plan?: Review;
  error?: unknown;
}

interface Props {
  pair: ReviewPair;
  current: () => boolean;
  acceptRevision: (revision: string) => boolean;
  invalidate: (error: unknown) => boolean;
  done: (ids: string[]) => void;
  select: (id: string) => void;
}

function lostPlan(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.status === 404 || error.reason === "UNO_REVIEW_SCOPE_CHANGED")
  );
}

function validTopic(value: string) {
  return (
    /[\p{L}\p{N}]/u.test(value) &&
    !/[\r\n]/.test(value) &&
    value.trim().length <= 128
  );
}

export function PairDesk({
  pair,
  current,
  acceptRevision,
  invalidate,
  done,
  select,
}: Props) {
  const { say, language } = useUnoLanguage();
  const [drafts, setDrafts] = useState<Draft[]>(() =>
    pair.map(({ topic, goal, id }) => ({ topic, goal, id: id ?? requestId() })),
  );
  const resume = pair.every((d) => !!d.id);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(resume);
  const [error, setError] = useState<unknown>();
  const controller = useRef<AbortController>();
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus();
    return () => controller.current?.abort();
  }, []);
  function change(i: number, patch: Partial<Draft>) {
    setDrafts((before) =>
      before.map((d, j) => (j === i ? { ...d, ...patch } : d)),
    );
  }
  const ready = drafts.every(
    (d) => d.plan?.status === "planned" && !d.plan.archived,
  );
  const duplicate =
    drafts[0].topic.trim() === drafts[1].topic.trim() &&
    drafts[0].goal.trim() === drafts[1].goal.trim();
  const canPlan =
    !duplicate &&
    drafts.every((d) => validTopic(d.topic) && !lostPlan(d.error));
  const unresolved = drafts.some((d) => !!d.error && !lostPlan(d.error));
  const run = async (step: "plan" | "confirm" | "check") => {
    if (controller.current || !current()) return;
    const active = new AbortController();
    controller.current = active;
    const { signal } = active;
    const valid = () => !signal.aborted && current();
    setBusy(true);
    setError(undefined);
    const ids: [string, string] = [drafts[0].id, drafts[1].id];
    try {
      if (step === "confirm") {
        if (uncertain || !ready) return;
        const result = await reviewApi.confirmPair(ids, signal);
        if (valid() && acceptRevision(result.scope_revision)) done(ids);
        return;
      }
      // Lost confirmations are resolved by reading the same two receipts.
      // A failed planning request keeps its original id until the user edits it.
      const results = await Promise.all(
        drafts.map(async (d, i) => {
          if (step === "plan" && d.plan) return d.plan;
          try {
            const topic = d.topic.trim();
            const goal = d.goal.trim();
            const review =
              step === "check"
                ? await reviewApi.get(d.id, signal)
                : await reviewApi.plan(
                    { request_id: d.id, language, topic, goal },
                    signal,
                  );
            if (!valid() || !acceptRevision(review.scope_revision)) return;
            if (
              review.id !== d.id ||
              review.topic !== topic ||
              review.goal !== goal ||
              review.members.length !== 2 ||
              review.members[0].agent_id === review.members[1].agent_id ||
              review.members.some(
                (m, index) =>
                  m.slot !== index + 1 ||
                  !m.items.length ||
                  m.items.some((item) => item.agent_id !== m.agent_id),
              )
            )
              throw new ApiError(502, "Invalid assignments");
            change(i, { plan: review, error: undefined });
            return review;
          } catch (cause) {
            if (valid() && !invalidate(cause))
              change(i, { plan: undefined, error: cause });
          }
        }),
      );
      if (!valid() || step !== "check" || results.some((r) => !r)) return;
      setUncertain(false);
      if (results.every((r) => !r?.archived && r?.status !== "planned"))
        done(ids);
    } catch (cause) {
      if (!valid() || invalidate(cause)) return;
      setError(cause);
      setUncertain(true);
      if (lostPlan(cause))
        setDrafts((prev) => prev.map((d) => ({ ...d, plan: undefined })));
    } finally {
      if (valid()) setBusy(false);
      if (controller.current === active) controller.current = undefined;
    }
  };
  // Read the exact two server plans once on entry. Never repost their drafts.
  useLayoutEffect(() => {
    if (!resume) return;
    let mounted = true;
    void Promise.resolve().then(() => {
      if (mounted) void run("check");
    });
    return () => {
      mounted = false;
    };
  }, []);
  const archived = drafts.some((d) => d.plan?.archived);
  const mixed = drafts.some((d) => d.plan && d.plan.status !== "planned");
  return (
    <div className={styles.stream}>
      <section
        className={styles.measure + " " + styles.reviewDesk + " " + board.pair}
      >
        <div>
          <h2 ref={title} tabIndex={-1}>
            {say("并行复核", "Parallel review")}
          </h2>
          <p>
            {say(
              "每项由两位有独立来源的专家复核。先在本机准备分工，确认后才调用模型。",
              "Two experts per review. Prepare assignments locally, then confirm before sending anything to their models.",
            )}
          </p>
        </div>
        <div className={board.grid}>
          {drafts.map(({ id, topic, goal, plan, error: issue }, i) => (
            <section key={i} className={board.column}>
              <div className={board.heading}>
                <h3>
                  {say("事项 ", "Item ")}
                  {i + 1}
                </h3>
                {plan && (
                  <span>
                    <Check size={14} />
                    {plan.archived
                      ? say("已归档", "Archived")
                      : say(...statusLabel[plan.status])}
                  </span>
                )}
              </div>
              {!plan ? (
                <div className={styles.planForm}>
                  <label>
                    {say("项目名称 ", "Project name ")}
                    {i + 1}
                    <input
                      value={topic}
                      disabled={busy || uncertain}
                      maxLength={128}
                      placeholder={say("输入项目或主题", "Project or topic")}
                      onChange={(e) =>
                        change(i, {
                          topic: e.target.value,
                          id: requestId(),
                          error: undefined,
                        })
                      }
                    />
                  </label>
                  <label>
                    {say("复核问题 ", "Review question ")}
                    {i + 1}
                    <textarea
                      value={goal}
                      disabled={busy || uncertain}
                      maxLength={500}
                      rows={3}
                      placeholder={say(
                        "选填，只发给这一项的专家",
                        "Optional, only for this item's experts",
                      )}
                      onChange={(e) =>
                        change(i, {
                          goal: e.target.value,
                          id: requestId(),
                          error: undefined,
                        })
                      }
                    />
                  </label>
                </div>
              ) : (
                <>
                  <strong>{topic}</strong>
                  {goal && <p>{goal}</p>}
                  {plan.members.map((m) => (
                    <div className={styles.reviewMember} key={m.slot}>
                      <h3>{m.agent_name || m.agent_id}</h3>
                      <p>{m.assignment}</p>
                      <AnswerText answer={m.finding || ""} items={m.items} />
                    </div>
                  ))}
                  <button
                    className={styles.more}
                    type="button"
                    disabled={busy}
                    onClick={() => select(id)}
                  >
                    {say("查看单项复核", "Open this review")}
                  </button>
                </>
              )}
              {!!issue && (
                <p className={styles.failure} role="alert">
                  {reviewError(issue, say)}
                </p>
              )}
              {lostPlan(issue) && (!uncertain || !unresolved) && (
                <button
                  type="button"
                  className={styles.more}
                  disabled={busy}
                  onClick={() => {
                    change(i, {
                      id: requestId(),
                      error: undefined,
                      plan: undefined,
                    });
                    setUncertain(false);
                  }}
                >
                  {say(
                    "按当前资料重拟此项",
                    "Replan this item with current sources",
                  )}
                </button>
              )}
            </section>
          ))}
        </div>
        {duplicate && drafts[0].topic.trim() && (
          <p role="status">
            {say(
              "同一项目请填写两个不同的问题。",
              "Use different questions for the same project.",
            )}
          </p>
        )}
        {!!error && (
          <p role="alert" className={styles.failure}>
            {reviewError(error, say)}
          </p>
        )}
        {archived ? (
          <p role="status">
            {say(
              "有事项已归档。请先打开该项复核并恢复，再从工作台选择。",
              "A review is archived. Open and restore it before selecting both plans again.",
            )}
          </p>
        ) : uncertain ? (
          <>
            <p role="status">
              {say(
                "请先核对两个原始回执。检查不会重复启动任务。",
                "Read both receipts before continuing. This will not restart either review.",
              )}
            </p>
            <button
              type="button"
              className={styles.reviewPrimary}
              disabled={busy}
              onClick={() => void run("check")}
            >
              <RefreshCw size={15} />
              {say("核对两项状态", "Check both statuses")}
            </button>
          </>
        ) : mixed ? (
          <p role="status">
            {say(
              "有事项已单独启动，请从对应的复核记录继续。",
              "An item has already started. Open each review to continue.",
            )}
          </p>
        ) : ready ? (
          <div className={styles.reviewConfirm}>
            <p>
              {say(
                "共 4 项专家任务。每次调用仅发送所属项目、问题和该专家的最多 3 条摘录，可能产生模型费用。",
                "Four assignments. Each model receives only its project, question and up to three of its own excerpts. Charges may apply.",
              )}
            </p>
            <button
              type="button"
              className={styles.reviewPrimary}
              disabled={busy || duplicate}
              onClick={() => void run("confirm")}
            >
              <GitFork size={16} />
              {say("确认并行复核", "Confirm parallel review")}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={styles.reviewPrimary}
            disabled={busy || !canPlan}
            onClick={() => void run("plan")}
          >
            {drafts.some((d) => d.plan)
              ? say("仅生成剩余分工", "Prepare the remaining assignment")
              : say("生成两项分工", "Prepare both reviews")}
          </button>
        )}
        {busy && (
          <span role="status">
            {say("正在核对分工和来源…", "Checking assignments and sources…")}
          </span>
        )}
      </section>
    </div>
  );
}
