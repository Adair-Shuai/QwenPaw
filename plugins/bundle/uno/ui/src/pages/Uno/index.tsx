import React from "react";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { Link } from "../../core/navigation";
import {
  ChevronDown,
  Folders,
  SquareTerminal,
  ListChecks,
  MessageSquarePlus,
  Orbit,
  PanelRight,
  RefreshCw,
  Settings2,
  UsersRound,
} from "lucide-react";
import { getHost } from "../../core/runtime";
import { isReviewId } from "../../api/modules/reviews";
import { isMissionId, type Mission } from "../../api/modules/missions";
import { MissionDesk } from "./MissionDesk";
import { ProjectDesk } from "./ProjectDesk";
import { DispatchDesk, DispatchReport } from "./DispatchDesk";
import {
  useMissions,
  TaskReport,
  TaskPulse,
  TaskExtras,
  downloadMission,
} from "./TaskShelf";
import { ReviewDesk } from "./ReviewDesk";
import { PairDesk } from "./PairDesk";
import { ReviewReport } from "./ReviewReport";
import { ReviewStrip, WorkBoard, useReviewBoard } from "./WorkBoard";
import { ApiError } from "../../api/request";
import { unoApi, type UnoBadge } from "../../api/modules/uno";
import type { RunAction } from "./ActionCard";
import { Brief, BriefStatus } from "./Brief";
import { Composer, Conversation } from "./Conversation";
import type { ReportRequest } from "./intent";
import { useBrief, useConversation } from "./useUno";
import { ThreadBar, useThreads } from "./ThreadBar";
import { useUnoBadge } from "./useUnoBadge";
import {
  UNO_ACCESS_DENIED,
  UNO_ATTENTION_CHANGED,
  UNO_BADGE_UPDATED,
  unoAccessStatus,
  unoOwnerGuard,
  watchUnoOwner,
} from "./owner";
import {
  failure,
  researchQuestion,
  useUnoLanguage,
  type ReviewPair,
} from "./text";
import styles from "./index.module.less";
import boardStyles from "./board.module.less";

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
  // Drop all views on owner change. Only an authorized server read can
  // restore a conversation that its owner explicitly kept.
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
  const { say, language } = useUnoLanguage();
  const [current] = useState(unoOwnerGuard);
  const [pair, setPair] = useState<ReviewPair>();
  const fromComposer = useRef(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [goal, setGoal] = useState("");
  const [projectId, setProjectId] = useState<string>();
  const [handoff, setHandoff] = useState({ instruction: "", target: "" });
  const fromInput = useRef(false);
  const [dispatchIds, track] = useState<string[]>([]);
  const [template, setTemplate] = useState<Mission>();
  const [following, follow] = useState("");
  const [verifiedReport, setVerifiedReport] = useState<string>();
  const [targetReport, setTargetReport] = useState<ReportRequest>();
  const [scopeAgent, setScopeAgent] = useState<string>();
  const typedMission = useRef(false);
  const downloading = useRef<AbortController>();
  const [wide, setWide] = useState(false);
  const [folded, setFolded] = useState(false);
  const [mobileBoard, setMobileBoard] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!page.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const split = entry.contentRect.width >= 890;
      setWide(split);
      if (split) setMobileBoard(false);
    });
    observer.observe(page.current);
    return () => observer.disconnect();
  }, []);
  const toggleBoard = (open: boolean) => {
    if (wide) setFolded(!open);
    else setMobileBoard(open);
  };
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
  const mission = new URLSearchParams(search).get("mission");
  const missionView = mission !== null;
  const project = new URLSearchParams(search).get("project");
  const projectView = project !== null && !missionView && review === null;
  const dispatchView =
    new URLSearchParams(search).has("dispatch") &&
    !missionView &&
    !projectView &&
    review === null;
  const showReviews =
    review !== null || !!pair || missionView || projectView || dispatchView;
  const navigateDesk = (query: string) => {
    setMobileBoard(false);
    setPair(undefined);
    if (navigate) navigate("/uno" + query);
    setLocalSearch(query);
  };
  const openDispatch = (instruction = "", target = "", typed = false) => {
    fromInput.current = typed;
    setHandoff({ instruction, target });
    navigateDesk("?dispatch");
  };
  const openProject = (id = "") =>
    navigateDesk("?project=" + encodeURIComponent(id));
  useLayoutEffect(() => () => downloading.current?.abort(), [mission]);
  const selectMission = (id: string, request?: ReportRequest) => {
    setMobileBoard(false);
    setTargetReport(request);
    setPair(undefined);
    if (id) {
      setScopeAgent(undefined);
      follow(id);
      setTemplate(undefined);
      setGoal("");
      if (typedMission.current)
        setComposer((old) => ({ key: old.key + 1, initialText: "" }));
      typedMission.current = false;
    }
    const query = "?mission=" + id;
    if (navigate) navigate("/uno" + query);
    setLocalSearch(query);
  };
  const planMission = (
    value = "",
    typed = false,
    prior?: Mission,
    origin?: string,
    scope?: string,
  ) => {
    setScopeAgent(scope || undefined);
    setProjectId(origin);
    setGoal(value);
    setTemplate(prior);
    typedMission.current = typed;
    selectMission("");
  };
  const selectReview = (id?: string) => {
    setPair(undefined);
    setMobileBoard(false);
    const query = "?review=" + (id || "");
    if (navigate) navigate("/uno" + query);
    setLocalSearch(query);
  };
  const openReview = (topic = "", goal = "") => {
    setReviewDraft({ topic, goal });
    selectReview();
  };
  const closeReview = () => {
    setPair(undefined);
    if (dispatchView && dispatchIds.length) {
      setShowBrief(false);
      if (stream.current) stream.current.scrollTop = 0;
    }
    if (missionView) {
      setTargetReport(undefined);
      setScopeAgent(undefined);
      if (mission && isMissionId(mission)) {
        follow(mission);
        setShowBrief(false);
        setFolded(false);
        setRecent([]);
        if (stream.current) stream.current.scrollTop = 0;
      }
      setTemplate(undefined);
      setGoal("");
      typedMission.current = false;
    }
    setReviewDraft({ topic: "", goal: "" });
    if (
      (review !== null || missionView || projectView || dispatchView) &&
      navigate
    )
      navigate("/uno");
    setLocalSearch("");
  };
  const openPair = (draft?: ReviewPair, typed = false) => {
    fromComposer.current = typed;
    setMobileBoard(false);
    setPair(
      draft || [
        { topic: "", goal: "" },
        { topic: "", goal: "" },
      ],
    );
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
  const chat =
    conversation.turns.length > 0 ||
    recent.length > 0 ||
    !!following ||
    dispatchIds.length > 0;
  const resetConversation = conversation.reset;
  const reset = useCallback(
    (initialText = "") => {
      predicted.current = undefined;
      follow("");
      setVerifiedReport(undefined);
      setTargetReport(undefined);
      setScopeAgent(undefined);
      track([]);
      setRecent([]);
      resetConversation();
      setShowBrief(true);
      setComposer((previous) => ({ key: previous.key + 1, initialText }));
      if (stream.current) stream.current.scrollTop = 0;
    },
    [resetConversation],
  );
  const brief = useBrief(current, invalidate, reset, acceptRevision);
  const { data, busy, run } = brief;
  const supportsBoard = Array.isArray(data?.watch_topics);
  const missionsEnabled = !!data?.missions_enabled;
  const tasks = useMissions(
    missionsEnabled && !showReviews,
    current,
    invalidate,
    acceptRevision,
  );
  const conversationTask = conversation.turns
    .map((turn) =>
      turn.auto?.session === conversation.grant?.session
        ? turn.auto?.mission
        : undefined,
    )
    .filter((m) => m && !m.archived)
    .at(-1);
  const focused = tasks.rows.find((r) => r.id === following && !r.archived);
  const reportKey =
    focused && [focused.id, focused.version, tasks.epoch].join("-");
  const guard = { current, invalidate, acceptRevision };
  const history = useThreads({
    ...guard,
    revision: data?.scope_revision,
    enabled: !!data?.threads_enabled,
    agent,
    chat: conversation,
    onRestore: (target, page, preserveDraft) => {
      if (!preserveDraft) reset();
      setAgent(target);
      if (page) {
        conversation.restore(page);
        if (page.turns.length) setShowBrief(false);
      }
    },
  });
  const showBoard =
    supportsBoard && !showReviews && (wide ? !folded : mobileBoard);
  const acting = useRef(false);
  const [actionBusy, setActionBusy] = useState(false);
  const board = useReviewBoard(
    supportsBoard && !showReviews && !actionBusy,
    current,
    invalidate,
    acceptRevision,
    data?.scope_revision,
  );
  const showingReport = board.rows.some(
    (r) =>
      recent.includes(r.id) &&
      !r.archived &&
      r.attempts &&
      r.status !== "planned",
  );
  const showReport = (ids: string[]) => {
    follow("");
    setRecent(ids);
    setShowBrief(false);
    setMobileBoard(false);
    if (stream.current) stream.current.scrollTop = 0;
  };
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
      history.detach(() => {
        setAgent(id);
        if (!keepProjectDraft || chat) reset();
      });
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
  const boardTitle = say("事项工作台", "Work board");
  const localResearch = (topic: string) => {
    if (agent || actionBusy || conversation.pending !== undefined || !current())
      return;
    setMobileBoard(false);
    setShowBrief(false);
    void conversation.ask({
      question: researchQuestion(topic, say),
      language,
      use_model: false,
    });
  };
  return (
    <div
      ref={page}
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
          {!showReviews && data?.projects_enabled && (
            <button
              type="button"
              aria-label={say("事项库", "Projects")}
              title={say("事项库", "Projects")}
              onClick={() => openProject()}
            >
              <Folders size={17} />
              <span>{say("事项库", "Projects")}</span>
            </button>
          )}
          {!showReviews && data?.dispatch_enabled && (
            <button
              type="button"
              aria-label={say("专家执行", "Expert sessions")}
              title={say("专家执行", "Expert sessions")}
              onClick={() => openDispatch("", agent)}
            >
              <SquareTerminal size={17} />
              <span>{say("专家执行", "Expert sessions")}</span>
            </button>
          )}
          {!showReviews && missionsEnabled && (
            <button
              type="button"
              aria-label={say("安排任务", "Plan work")}
              title={say("安排任务", "Plan work")}
              onClick={() =>
                planMission(
                  "",
                  false,
                  undefined,
                  undefined,
                  data?.coordinator ? agent : undefined,
                )
              }
            >
              <ListChecks size={17} />
              <span>{say("安排任务", "Plan work")}</span>
            </button>
          )}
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
              disabled={
                history.busy ||
                (!!history.selected && conversation.pending !== undefined)
              }
              onClick={() => history.detach(() => reset())}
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
                void board.refresh();
                void tasks.refresh();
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
          {!showReviews && supportsBoard && (
            <button
              type="button"
              title={boardTitle}
              aria-label={boardTitle}
              aria-expanded={showBoard}
              onClick={() => toggleBoard(!showBoard)}
            >
              <PanelRight size={17} />
              <span>{say("事项", "Board")}</span>
            </button>
          )}
        </div>
      </header>
      {projectView &&
        data &&
        (data.projects_enabled ? (
          <ProjectDesk
            {...guard}
            id={project || undefined}
            select={openProject}
            back={closeReview}
            openMission={selectMission}
            dispatch={data.dispatch_enabled ? openDispatch : undefined}
            plan={(value, id) => planMission(value, false, undefined, id)}
          />
        ) : (
          <p role="alert">
            {say("当前版本不支持事项库。", "Projects are unavailable.")}
          </p>
        ))}
      {dispatchView &&
        data &&
        (data.dispatch_enabled ? (
          <DispatchDesk
            {...guard}
            {...handoff}
            agents={data.agents}
            back={closeReview}
            onSent={(key) => {
              track((ids) =>
                [key, ...ids.filter((x) => x !== key)].slice(0, 20),
              );
              if (fromInput.current)
                setComposer((old) => ({ key: old.key + 1, initialText: "" }));
              fromInput.current = false;
              setHandoff({ instruction: "", target: "" });
            }}
          />
        ) : (
          <p role="alert">
            {say(
              "当前宿主无法验证专家执行回执，请升级宿主后再试。",
              "This host cannot verify expert task receipts.",
            )}
          </p>
        ))}
      {missionView &&
        data &&
        (missionsEnabled ? (
          <MissionDesk
            {...guard}
            scopedAgent={scopeAgent}
            dispatchEnabled={!!data.dispatch_enabled}
            projectId={projectId}
            goal={goal}
            agents={data.agents}
            template={template}
            id={mission && isMissionId(mission) ? mission : undefined}
            select={selectMission}
            back={closeReview}
            download={async (job, format) => {
              downloading.current?.abort();
              const ctrl = new AbortController();
              downloading.current = ctrl;
              const timer = window.setTimeout(() => ctrl.abort(), 60000);
              try {
                await downloadMission(job, format, guard, ctrl.signal);
              } finally {
                window.clearTimeout(timer);
              }
            }}
            renderExtras={(job) => (
              <TaskExtras
                key={job.id + "-" + job.version}
                job={job}
                requested={
                  targetReport?.id === job.id ? targetReport : undefined
                }
                {...guard}
                reuse={() => planMission(job.goal, false, job)}
                select={selectMission}
              />
            )}
          />
        ) : (
          <p role="alert">
            {say(
              "当前宿主未提供任务规划，请返回对话。",
              "Mission planning is unavailable on this host.",
            )}
          </p>
        ))}
      {!missionView && pair && data && (
        <PairDesk
          pair={pair}
          current={current}
          invalidate={invalidate}
          acceptRevision={acceptRevision}
          select={selectReview}
          done={(ids) => {
            showReport(ids);
            if (fromComposer.current)
              setComposer((previous) => ({
                key: previous.key + 1,
                initialText: "",
              }));
            setFolded(false);
            closeReview();
          }}
        />
      )}
      {!missionView && review !== null && !pair && data && (
        <ReviewDesk
          key={review}
          id={review && isReviewId(review) ? review : undefined}
          topic={reviewDraft.topic}
          goal={reviewDraft.goal}
          select={selectReview}
          onContinue={openReview}
          current={current}
          acceptRevision={acceptRevision}
          invalidate={invalidate}
        />
      )}
      <div className={boardStyles.layout} hidden={showReviews && !!data}>
        <div className={boardStyles.main} hidden={showBoard && !wide}>
          {data?.threads_enabled && (
            <ThreadBar
              state={history}
              disabled={actionBusy || conversation.pending !== undefined}
            />
          )}
          <div ref={stream} className={styles.stream}>
            <div className={styles.measure}>
              {!!history.before && (
                <button
                  type="button"
                  className={styles.more}
                  disabled={
                    history.busy ||
                    history.blocked ||
                    actionBusy ||
                    conversation.pending !== undefined
                  }
                  onClick={() => void history.sync(undefined, true)}
                >
                  {say("加载更早的问答", "Load earlier turns")}
                </button>
              )}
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
              {!showReviews &&
                data?.dispatch_enabled &&
                dispatchIds.length > 0 && (
                  <DispatchReport
                    ids={dispatchIds}
                    {...guard}
                    agents={data.agents}
                    open={() => openDispatch()}
                    dismiss={() => {
                      track([]);
                      if (
                        !conversation.turns.length &&
                        !recent.length &&
                        !following
                      )
                        setShowBrief(true);
                    }}
                  />
                )}
              {showBrief && (
                <Brief
                  brief={brief}
                  focus={focus}
                  compare={canCompare ? compare : undefined}
                />
              )}
              {focused && !showReviews && (
                <TaskReport
                  row={focused}
                  key={reportKey}
                  reportKey={reportKey!}
                  verified={setVerifiedReport}
                  {...guard}
                  select={selectMission}
                  close={() => {
                    follow("");
                    if (!conversation.turns.length) setShowBrief(true);
                  }}
                />
              )}
              {supportsBoard && !showReviews && recent.length > 0 && (
                <ReviewReport
                  key={board.verification}
                  ids={recent}
                  rows={board.rows}
                  current={current}
                  invalidate={invalidate}
                  acceptRevision={acceptRevision}
                  select={selectReview}
                  dismiss={() => {
                    setRecent([]);
                    if (!conversation.turns.length) setShowBrief(true);
                  }}
                />
              )}
              {data && (
                <Conversation
                  tasks={tasks}
                  openMission={
                    missionsEnabled && (!agent || data.coordinator)
                      ? (value) =>
                          planMission(value, false, undefined, undefined, agent)
                      : undefined
                  }
                  openDispatch={
                    data.dispatch_enabled
                      ? (value) => openDispatch(value, agent)
                      : undefined
                  }
                  openReport={selectMission}
                  openPair={openPair}
                  current={current}
                  invalidate={invalidate}
                  acceptRevision={acceptRevision}
                  conversation={conversation}
                  agents={data.agents}
                  stream={stream}
                  runAction={runAction}
                  actionBusy={busy || actionBusy}
                />
              )}
            </div>
          </div>
          {missionsEnabled && !showReviews && (
            <TaskPulse tasks={tasks} select={selectMission} focused={focused} />
          )}
          {supportsBoard &&
            (!showingReport || conversation.turns.length > 0) && (
              <ReviewStrip
                board={board}
                open={() => toggleBoard(true)}
                recent={recent}
                select={selectReview}
              />
            )}
          {data && (
            <Composer
              collaboration={
                data.agent_enabled && data.scope_revision && missionsEnabled
                  ? {
                      revision: data.scope_revision,
                      current,
                      invalidate,
                      saved: !!history.selected,
                      openJob: selectMission,
                      begin: (grant, draft) =>
                        history.detach(() => {
                          if (
                            !current() ||
                            !acceptRevision(grant.scope_revision)
                          )
                            return;
                          if (history.selected) {
                            setAgent(agent);
                            reset(draft);
                          }
                          conversation.authorize(grant);
                          input.current?.focus({ preventScroll: true });
                        }),
                    }
                  : undefined
              }
              coordinator={data.coordinator}
              report={focused}
              reportReady={
                !!reportKey && reportKey === verifiedReport && !showReviews
              }
              openReport={(request) => selectMission(request.id, request)}
              showingReport={showingReport || !!focused}
              openDispatch={
                data.dispatch_enabled
                  ? (text, target) => openDispatch(text, target, true)
                  : undefined
              }
              openMission={
                missionsEnabled
                  ? (value) =>
                      planMission(value, !!value, undefined, undefined, agent)
                  : undefined
              }
              key={composer.key}
              openReview={openReview}
              openPair={
                supportsBoard ? (draft) => openPair(draft, !!draft) : undefined
              }
              actionBusy={actionBusy || history.blocked || history.busy}
              initialText={composer.initialText}
              onIdleChange={setIdle}
              searchAll={(question) => {
                history.detach(() => {
                  setAgent("");
                  reset(question);
                });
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
        {data && showBoard && (
          <WorkBoard
            missions={
              missionsEnabled
                ? {
                    tasks,
                    select: selectMission,
                    create: () => planMission(),
                    focus: !!following,
                    conversationTask: conversationTask?.id,
                  }
                : undefined
            }
            board={board}
            overview={data}
            select={selectReview}
            research={
              agent ||
              actionBusy ||
              history.blocked ||
              history.busy ||
              conversation.pending !== undefined
                ? undefined
                : localResearch
            }
            plan={openReview}
            startPair={(draft) => openPair(draft)}
            report={showReport}
            close={() => toggleBoard(false)}
          />
        )}
      </div>
    </div>
  );
}
