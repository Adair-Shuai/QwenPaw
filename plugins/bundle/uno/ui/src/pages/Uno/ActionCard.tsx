import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { ApiError } from "../../api/request";
import type {
  UnoAction,
  UnoActionOperation,
  UnoActionReceipt,
} from "../../api/modules/uno";
import { useUnoLanguage } from "./text";
import type { RegisterOffer } from "./useUno";
import styles from "./index.module.less";

export type RunAction = (
  target: UnoAction,
  operation: UnoActionOperation,
  signal: AbortSignal,
  anticipatedRevision?: string,
) => Promise<UnoActionReceipt | undefined>;

export function ActionCard({
  proposal,
  turnId,
  registerOffer,
  run,
  askAgain,
  waiting,
}: {
  proposal: UnoAction;
  turnId: number;
  registerOffer: RegisterOffer;
  run: RunAction;
  askAgain: () => void;
  waiting: boolean;
}) {
  const { say } = useUnoLanguage();
  const [receipt, setReceipt] = useState<UnoActionReceipt>();
  const [operation, setOperation] = useState<UnoActionOperation>();
  const [issue, setIssue] = useState<"uncertain" | "stale">();
  const active = useRef<AbortController>();
  const card = useRef<HTMLDivElement>(null);
  const [spoken, setSpoken] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  const action = receipt?.action ?? proposal;
  const watch = action.kind === "watch";
  const Icon = watch ? Bell : BellOff;
  const perform = async (next: UnoActionOperation) => {
    if (active.current || waiting) return;
    const controller = new AbortController();
    active.current = controller;
    setOperation(next);
    try {
      const anticipatedRevision =
        next === "confirm"
          ? proposal.proposed_scope_revision ?? undefined
          : next === "undo"
          ? receipt?.previous_scope_revision
          : undefined;
      const checked = await run(
        action,
        next,
        controller.signal,
        anticipatedRevision,
      );
      if (controller.signal.aborted || !checked) return;
      setReceipt(checked);
      setIssue(undefined);
    } catch (error) {
      if (controller.signal.aborted) return;
      setIssue(
        error instanceof ApiError &&
          (error.reason === "UNO_ACTION_STALE" ||
            error.reason === "UNO_ACTION_NOT_FOUND")
          ? "stale"
          : "uncertain",
      );
    } finally {
      if (!controller.signal.aborted) setOperation(undefined);
      active.current = undefined;
    }
  };
  const status = {
    pending: say("等待确认", "Awaiting confirmation"),
    applied: watch
      ? say("已关注", "Following")
      : say("已取消关注", "No longer following"),
    undone: say("已撤销这次操作", "This change was undone"),
    cancelled: say("已取消委托", "Request cancelled"),
  };
  const disabled = Boolean(operation) || waiting;
  // An uncertain offer still counts when deciding whether a short reply
  // has a unique target. Only the card itself can execute its decision.
  useLayoutEffect(() => {
    if (action.status !== "pending" || issue === "stale") return;
    if (disabled || issue) return registerOffer(turnId);
    return registerOffer(turnId, (decision, words) => {
      if (active.current) return false;
      setSpoken(words);
      card.current?.scrollIntoView?.({ block: "nearest" });
      void perform(decision);
      return true;
    });
  });
  return (
    <div
      className={styles.actionCard}
      ref={card}
      role="group"
      aria-label={say("关注委托", "Follow-up request")}
    >
      <div className={styles.actionHeading}>
        <Icon size={16} aria-hidden />
        <strong>{action.topic}</strong>
        <span role="status">
          {operation
            ? operation === "check"
              ? say("正在核对…", "Checking…")
              : say("正在提交…", "Submitting…")
            : issue
            ? say("需要核对", "Needs review")
            : status[action.status]}
        </span>
      </div>
      {spoken && (
        <p>
          {say("你的回复", "Your reply")} · {spoken}
        </p>
      )}
      {issue === "uncertain" ? (
        <p role="alert">
          {say(
            "未能核实这条委托的状态。请先核对执行结果。",
            "The outcome is unknown. Check this request before trying again.",
          )}
        </p>
      ) : issue === "stale" ? (
        <p role="alert">
          {say(
            "这条委托已失效或设置有变，请按当前设置重新发起。",
            "This request expired or settings changed. Make a new request against your current settings.",
          )}
        </p>
      ) : (
        <>
          {action.status === "pending" && (
            <p>
              {watch
                ? say(
                    "确认后，Uno 会在你可见的专家中关注这个主题。",
                    "Confirm to follow this topic across your visible experts.",
                  )
                : say(
                    "确认后，Uno 会把这个主题移出你的关注列表。",
                    "Confirm to remove this topic from your watch list.",
                  )}
              {say(
                "当前只有这条待确认时，也可直接回复“确认”或“取消”。",
                " If this is your only current request, you can also reply “confirm” or “cancel”.",
              )}
            </p>
          )}
          {action.status === "applied" &&
            watch &&
            receipt?.proactive === false && (
              <p>
                {say(
                  "主题已保存。当前主动提醒已暂停。",
                  "Topic saved. Proactive alerts are currently paused.",
                )}
              </p>
            )}
        </>
      )}
      <div className={styles.actionButtons}>
        {issue === "stale" ? (
          <button type="button" disabled={disabled} onClick={askAgain}>
            {say("重新发起这条委托", "Make this request again")}
          </button>
        ) : issue === "uncertain" ? (
          <button
            type="button"
            disabled={disabled}
            onClick={() => void perform("check")}
          >
            {say("核对执行状态", "Check request status")}
          </button>
        ) : action.status === "pending" ? (
          <>
            <button
              type="button"
              className={styles.actionPrimary}
              disabled={disabled}
              onClick={() => void perform("confirm")}
            >
              {watch
                ? say("确认关注", "Confirm follow")
                : say("确认取消关注", "Confirm unfollow")}
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => void perform("cancel")}
            >
              {say("取消委托", "Cancel request")}
            </button>
          </>
        ) : (
          action.status === "applied" && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => void perform("undo")}
            >
              {say("撤销这次操作", "Undo this change")}
            </button>
          )
        )}
      </div>
    </div>
  );
}
