import React from "react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Link } from "../../core/navigation";
import {
  ChevronDown,
  MessageSquarePlus,
  Orbit,
  RefreshCw,
  Settings2,
  UsersRound,
} from "lucide-react";
import { getHost } from "../../core/runtime";
import { isReviewId } from "../../api/modules/reviews";
import { ReviewDesk } from "./ReviewDesk";
import { ApiError } from "../../api/request";
import { unoApi, type UnoBadge } from "../../api/modules/uno";
import type { RunAction } from "./ActionCard";
import { Brief, BriefStatus } from "./Brief";
import { Composer, Conversation } from "./Conversation";
import { useBrief, useConversation } from "./useUno";
import { useUnoBadge } from "./useUnoBadge";
import {
  UNO_ACCESS_DENIED,
  UNO_ATTENTION_CHANGED,
  UNO_BADGE_UPDATED,
  unoAccessStatus,
  unoOwnerGuard,
  watchUnoOwner,
} from "./owner";
import { failure, useUnoLanguage } from "./text";
import styles from "./index.module.less";

export default function UnoPage() {
  // Keep remote access checks active while this page is open, including
  // direct visits with Uno hidden from the user's customized navigation.
  useUnoBadge();
  const { say } = useUnoLanguage();
  const [epoch, setEpoch] = useState(0);
  const [blocked, setBlocked] = useState<ApiError>();
  const reload = useCallback(() => {
    setBlocked(undefined);
    setEpoch((n) => n + 1);
  }, []);
  useLayoutEffect(() => {
    const unwatch = watchUnoOwner(reload);
    const denied = (event: Event) => {
      const status = (event as CustomEvent<number>).detail;
      if (status === 401 || status === 403 || status === 409)
        setBlocked(new ApiError(status, "Uno access changed"));
    };
    window.addEventListener(UNO_ACCESS_DENIED, denied);
    return () => {
      unwatch();
      window.removeEventListener(UNO_ACCESS_DENIED, denied);
    };
  }, [reload]);
  const invalidate = useCallback((error: unknown) => {
    const status = unoAccessStatus(error);
    if (status) {
      setBlocked(new ApiError(status, "Uno access changed"));
      return true;
    }
    if (error instanceof ApiError && error.reason === "UNO_STATE_UNAVAILABLE") {
      setBlocked(error);
      return true;
    }
    return false;
  }, []);
  // No transcript or draft is persisted. A changed account, workspace or
  // settings generation drops both in-flight reads and already shown evidence.
  if (blocked)
    return (
      <div className={styles.blocked} role="alert">
        <Orbit size={26} aria-hidden />
        <p>
          {blocked.status === 409
            ? say(
                "可见范围已变更，请刷新后重新提问。",
                "Your access changed. Refresh before asking again.",
              )
            : failure(blocked, say)}
        </p>
        <button type="button" onClick={reload}>
          {say("重新检查", "Check again")}
        </button>
        {blocked.status === 503 && (
          <Link to="/settings/ugsci">
            {say("UGSci 设置", "UGSci settings")}
          </Link>
        )}
      </div>
    );
  return <Workspace key={epoch} invalidate={invalidate} reload={reload} />;
}

function Workspace({
  invalidate,
  reload,
}: {
  invalidate: (error: unknown) => boolean;
  reload: () => void;
}) {
  const { say } = useUnoLanguage();
  const [current] = useState(unoOwnerGuard);
  const [agent, setAgent] = useState("");
  const [showBrief, setShowBrief] = useState(true);
  const [changed, setChanged] = useState(false);
  const [idle, setIdle] = useState(true);
  const [composer, setComposer] = useState({ key: 0, initialText: "" });
  const host = getHost();
  const navigate = host.useNavigate?.();
  const location = host.useLocation?.();
  const [localSearch, setLocalSearch] = useState(window.location.search);
  const [reviewDraft, setReviewDraft] = useState({ topic: "", goal: "" });
  const search = navigate && location ? location.search || "" : localSearch;
  const review = new URLSearchParams(search).get("review");
  const showReviews = review !== null;
  const selectReview = (id?: string) => {
    const query = "?review=" + (id || "");
    if (navigate) navigate("/uno" + query);
    setLocalSearch(query);
  };
  const openReview = (topic = "", goal = "") => {
    setReviewDraft({ topic, goal });
    selectReview();
  };
  const closeReview = () => {
    setReviewDraft({ topic: "", goal: "" });
    if (navigate) navigate("/uno");
    setLocalSearch("");
  };
  const input = useRef<HTMLTextAreaElement>(null);
  const stream = useRef<HTMLDivElement>(null);
  // Never merge across scopes. Remount only the workspace, not the badge:
  // its independent timer must not turn a changed revision into a poll loop.
  const revision = useRef<string | null>();
  // A badge can arrive after the server commits but before its HTTP receipt.
  // Admit only that exact scope. The card still needs a verified action receipt.
  const predicted = useRef<{ before: string; after: string }>();
  const acceptRevision = useCallback(
    (value?: string) => {
      if (revision.current === null) return false;
      if (typeof value !== "string" || !value) return true;
      if (revision.current === undefined) revision.current = value;
      if (revision.current === value) return true;
      if (
        predicted.current?.before === revision.current &&
        predicted.current?.after === value
      ) {
        revision.current = value;
        predicted.current = undefined;
        return true;
      }
      revision.current = null;
      reload();
      return false;
    },
    [reload],
  );
  const conversation = useConversation(current, invalidate, acceptRevision);
  const chat = conversation.turns.length > 0;
  const resetConversation = conversation.reset;
  const reset = useCallback(
    (initialText = "") => {
      predicted.current = undefined;
      resetConversation();
      setShowBrief(true);
      setComposer((previous) => ({ key: previous.key + 1, initialText }));
      if (stream.current) stream.current.scrollTop = 0;
    },
    [resetConversation],
  );
  const brief = useBrief(current, invalidate, reset, acceptRevision);
  const { data, busy, run } = brief;
  const acting = useRef(false);
  const [actionBusy, setActionBusy] = useState(false);
  const runAction: RunAction = async (
    target,
    operation,
    signal,
    anticipatedRevision,
  ) => {
    if (
      acting.current ||
      busy ||
      conversation.pending !== undefined ||
      !current()
    )
      return;
    acting.current = true;
    setActionBusy(true);
    if (operation !== "check") {
      predicted.current =
        typeof revision.current === "string" && anticipatedRevision
          ? { before: revision.current, after: anticipatedRevision }
          : undefined;
    }
    try {
      const receipt = await unoApi.action(target, operation, signal);
      if (signal.aborted || !current()) return;
      // Only the server can attest to the single preference change this action made.
      if (
        revision.current !== receipt.previous_scope_revision &&
        revision.current !== receipt.scope_revision
      ) {
        reload();
        return;
      }
      predicted.current = undefined;
      revision.current = receipt.scope_revision;
      if (receipt.previous_scope_revision !== receipt.scope_revision) {
        window.dispatchEvent(new Event(UNO_ATTENTION_CHANGED));
        void run();
      }
      return receipt;
    } catch (error) {
      if (signal.aborted || !current() || invalidate(error)) return;
      if (
        error instanceof ApiError &&
        (error.reason === "UNO_ACTION_STALE" ||
          error.reason === "UNO_ACTION_NOT_FOUND")
      ) {
        predicted.current = undefined;
        void run();
      }
      throw error;
    } finally {
      acting.current = false;
      setActionBusy(false);
    }
  };
  const canCompare =
    idle &&
    !chat &&
    !agent &&
    !busy &&
    !brief.error &&
    conversation.pending === undefined &&
    data?.proactive;
  const compare = (question: string) => {
    if (canCompare && current() && input.current?.value === "") reset(question);
  };
  useLayoutEffect(() => {
    setChanged(false);
    const onBadge = (event: Event) => {
      const badge = (event as CustomEvent<UnoBadge>).detail;
      if (!badge || !current() || !acceptRevision(badge.scope_revision)) return;
      if (data?.proactive && Number.isInteger(badge.count)) {
        const replaced = Boolean(
          data.attention_revision &&
            badge.attention_revision &&
            data.attention_revision !== badge.attention_revision,
        );
        setChanged(
          !badge.quiet && (replaced || badge.count !== data.attention.length),
        );
      }
    };
    window.addEventListener(UNO_BADGE_UPDATED, onBadge);
    return () => window.removeEventListener(UNO_BADGE_UPDATED, onBadge);
  }, [data, current, acceptRevision]);
  useLayoutEffect(() => {
    if (composer.key > 0) input.current?.focus();
  }, [composer]);
  const focus = (id: string, keepProjectDraft = false) => {
    if (id !== agent) {
      setAgent(id);
      if (!keepProjectDraft || chat) reset();
    } else {
      input.current?.focus();
    }
  };
  useLayoutEffect(() => {
    if (agent && data && !data.agents.some((item) => item.agent_id === agent)) {
      // useBrief already cleared the transcript and draft before this point.
      setAgent("");
    }
  }, [agent, data]);
  const refresh = say("刷新简报", "Refresh briefing");
  const settings = say("Uno 设置", "Uno settings");
  const start = say("新对话", "New chat");
  return (
    <div
      className={styles.page}
      data-uno
      data-show-reviews={showReviews || undefined}
    >
      <header className={styles.header}>
        <div className={styles.identity}>
          <Orbit size={22} aria-hidden />
          <strong>Uno</strong>
          <span>{say("个人工作智能体", "Personal work agent")}</span>
        </div>
        <div className={styles.actions}>
          <button
            type="button"
            disabled={!data}
            aria-pressed={showReviews}
            aria-label={
              showReviews
                ? say("返回 Uno 对话", "Return to Uno chat")
                : say("专家复核", "Expert reviews")
            }
            title={
              showReviews
                ? say("返回 Uno 对话", "Return to Uno chat")
                : say("专家复核", "Expert reviews")
            }
            onClick={() => (showReviews ? closeReview() : openReview())}
          >
            <UsersRound size={17} />
            <span>
              {showReviews
                ? say("返回对话", "Back to chat")
                : say("专家复核", "Expert reviews")}
            </span>
          </button>
          {chat && !showReviews && (
            <button
              type="button"
              title={start}
              aria-label={start}
              onClick={() => reset()}
            >
              <MessageSquarePlus size={17} />
              <span>{start}</span>
            </button>
          )}
          {!showReviews && (
            <button
              type="button"
              title={refresh}
              aria-label={refresh}
              className={changed ? styles.changed : undefined}
              disabled={busy}
              onClick={() => {
                setShowBrief(true);
                if (stream.current) stream.current.scrollTop = 0;
                void run();
              }}
            >
              <RefreshCw size={16} className={busy ? styles.spin : undefined} />
              {changed && <span>{say("提醒有变化", "Alerts changed")}</span>}
            </button>
          )}
          <Link
            to="/settings/ugsci"
            aria-label={settings}
            title={say(
              "设置关注主题、静默时段",
              "Manage topics and quiet hours",
            )}
          >
            <Settings2 size={17} />
            <span>{say("关注与提醒", "Topics & alerts")}</span>
          </Link>
        </div>
      </header>
      {showReviews && data && (
        <ReviewDesk
          key={review}
          id={review && isReviewId(review) ? review : undefined}
          topic={reviewDraft.topic}
          goal={reviewDraft.goal}
          select={selectReview}
          current={current}
          acceptRevision={acceptRevision}
          invalidate={invalidate}
        />
      )}
      <div
        ref={stream}
        className={styles.stream}
        hidden={showReviews && !!data}
      >
        <div className={styles.measure}>
          {chat && (
            <button
              type="button"
              className={styles.briefToggle}
              aria-expanded={showBrief}
              onClick={() => setShowBrief(!showBrief)}
            >
              <ChevronDown size={16} aria-hidden />
              {showBrief
                ? say("收起工作简报", "Hide briefing")
                : say("查看工作简报", "View briefing")}
              {data && data.attention.length > 0 && (
                <span>{data.attention.length}</span>
              )}
            </button>
          )}
          {(showBrief || brief.error) && <BriefStatus brief={brief} />}
          {showBrief && (
            <Brief
              brief={brief}
              focus={focus}
              compare={canCompare ? compare : undefined}
            />
          )}
          {data && (
            <Conversation
              conversation={conversation}
              agents={data.agents}
              stream={stream}
              runAction={runAction}
              actionBusy={busy || actionBusy}
            />
          )}
        </div>
      </div>
      {data && (
        <Composer
          key={composer.key}
          openReview={openReview}
          actionBusy={actionBusy}
          initialText={composer.initialText}
          onIdleChange={setIdle}
          searchAll={(question) => {
            setAgent("");
            reset(question);
          }}
          agents={data.agents}
          agent={agent}
          setAgent={focus}
          conversation={conversation}
          memory={data.include_memory}
          input={input}
          onSubmit={() => setShowBrief(false)}
        />
      )}
    </div>
  );
}
