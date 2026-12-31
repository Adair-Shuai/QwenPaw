import React from "react";
import {
  lazy,
  Suspense,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowUp,
  BookOpenText,
  ChevronDown,
  Orbit,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";
import type { UnoAgent, UnoAnswer, UnoQuestion } from "../../api/modules/uno";
import type { MissionRow } from "../../api/modules/missions";
import { requestId } from "../../api/modules/reviews";
import { AgentBar, type Collaboration } from "./AgentBar";
import { AgentResult } from "./AgentResult";
import type { Tasks } from "./TaskShelf";
import { missionError } from "./MissionText";
import { ApiError } from "../../api/request";
import { routeInput, type ReportRequest } from "./intent";
import type { ConversationState } from "./useUno";
import { ActionCard, type RunAction } from "./ActionCard";
import { Issues } from "./Brief";
import { AnswerText } from "./Evidence";
import { ParallelResearch } from "./ParallelResearch";
import { Link } from "../../core/navigation";
import {
  failure,
  reason,
  researchQuestion,
  type ReviewPair,
  useUnoLanguage,
} from "./text";
import styles from "./index.module.less";

const ModelRepair = lazy(() => import("./ModelRepair"));

type Proposal = NonNullable<UnoAnswer["suggestion"]>;
function Suggestion({
  proposal,
  open,
  disabled,
}: {
  proposal: Proposal;
  open?: (text: string) => void;
  disabled: boolean;
}) {
  const { say } = useUnoLanguage();
  if (
    !["mission", "dispatch"].includes(proposal.kind) ||
    typeof proposal.goal !== "string" ||
    !proposal.goal.trim() ||
    proposal.goal.length > 2000
  )
    return null;
  return (
    <div className={styles.actionCard}>
      <strong>{say("建议的下一步", "Suggested next step")}</strong>
      <p>{proposal.goal}</p>
      {open ? (
        <>
          <p>
            {say(
              "打开后可编辑，确认前不会执行。",
              "Review and edit the draft. Nothing runs until you confirm.",
            )}
          </p>
          <button
            type="button"
            className={styles.more}
            disabled={disabled}
            onClick={() => open(proposal.goal)}
          >
            {proposal.kind === "mission"
              ? say("查看任务草稿", "Review mission draft")
              : say("查看派工草稿", "Review expert draft")}
          </button>
        </>
      ) : (
        <p>
          {say(
            "当前宿主未提供此功能。",
            "This feature is unavailable on this host.",
          )}
        </p>
      )}
    </div>
  );
}

function ModelNotice({
  code,
  id,
  conversation,
  automatic,
}: {
  code: string;
  id: number;
  conversation: ConversationState;
  automatic?: boolean;
}) {
  const { say } = useUnoLanguage();
  const { checking, modelBusy, startCheck, finishCheck } = conversation;
  const [check, setCheck] = useState("");
  return (
    <div className={styles.modelNotice}>
      <span>
        {check && say("生成这条答复时，", "For this answer, ")}
        {automatic ? (
          say(
            "未提交新的协作任务，请检查外部模型。",
            "Check the external model before retrying.",
          )
        ) : (
          <>
            {reason(code, say)} ·{" "}
            {say("已显示本地检索结果", "Showing local results")}
          </>
        )}
      </span>
      {check && <span role="status">{check}</span>}
      <Link to="/settings/models">
        {say("全局模型设置", "Global model settings")}
      </Link>
      {checking !== id ? (
        <button
          type="button"
          disabled={modelBusy}
          onClick={() => {
            setCheck("");
            startCheck(id);
          }}
        >
          {say("复查模型配置", "Check model configuration")}
        </button>
      ) : (
        <Suspense
          fallback={<span role="status">{say("加载中…", "Loading…")}</span>}
        >
          <ModelRepair
            onChecked={(result) => {
              finishCheck(id);
              setCheck(result);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export function Conversation({
  tasks,
  openMission,
  openDispatch,
  openReport,
  openPair,
  current,
  invalidate,
  acceptRevision,
  conversation,
  agents,
  stream,
  runAction,
  actionBusy,
}: {
  tasks: Tasks;
  openMission?: (goal: string) => void;
  openDispatch?: (instruction: string) => void;
  openReport: (id: string) => void;
  openPair: (pair: ReviewPair) => void;
  current: () => boolean;
  invalidate: (error: unknown) => boolean;
  acceptRevision: (revision?: string) => boolean;
  runAction: RunAction;
  actionBusy: boolean;
  conversation: ConversationState;
  agents: UnoAgent[];
  stream: React.RefObject<HTMLDivElement>;
}) {
  const { say } = useUnoLanguage();
  const { turns, pending, ask } = conversation;
  const activeId = pending ?? turns[turns.length - 1]?.id;
  const active = useRef<HTMLDivElement>(null);
  const following = useRef<{ reply: HTMLDivElement; top: number }>();
  useLayoutEffect(() => {
    const pane = stream.current;
    const waiting = following.current;
    following.current = undefined;
    // A retry may target an older turn. Keep its node until it settles.
    const reply =
      pending === undefined && waiting ? waiting.reply : active.current;
    if (!pane?.clientHeight || !reply || !pane.contains(reply)) return;
    // Leave the reader where they navigated while waiting for this answer.
    if (
      pending === undefined &&
      waiting &&
      Math.abs(pane.scrollTop - waiting.top) > 1
    )
      return;

    // The result and its follow-up controls change the available space in
    // the same commit. Keep the question when it fits, then prefer the
    // answer over its heading in very short windows. Never scroll the shell.
    const body = reply.querySelector(
      `.${styles.answerText}, .${styles.failure}`,
    );
    const replyTop = reply.getBoundingClientRect().top;
    const turnTop =
      reply.parentElement?.getBoundingClientRect().top ?? replyTop;
    const bodyTop = body?.getBoundingClientRect().top ?? replyTop;
    const limit = bodyTop - pane.clientHeight / 2;
    const anchor =
      turnTop >= limit ? turnTop : replyTop >= limit ? replyTop : bodyTop;
    const gap = Math.min(16, pane.clientHeight / 15);
    pane.scrollTop += anchor - pane.getBoundingClientRect().top - gap;
    if (pending !== undefined)
      following.current = { reply, top: pane.scrollTop };
  }, [pending, activeId, stream]);
  return (
    <div
      role="log"
      aria-label={say("与 Uno 对话", "Chat with Uno")}
      className={styles.turns}
    >
      {turns.map(
        ({
          id,
          auto,
          request,
          result,
          error,
          stopped,
          clock,
          projects,
          past,
          unavailable,
        }) => {
          const agent = request.agent_ids?.[0];
          const changed =
            error instanceof ApiError && error.reason === "UNO_CONTEXT_CHANGED";
          const label = agent
            ? agents.find((a) => a.agent_id === agent)?.name || agent
            : say("全部专家", "All experts");
          return (
            <article key={id} className={styles.turn}>
              <div className={styles.question}>
                <span>
                  {label}
                  {past ? " · " + new Date(past * 1000).toLocaleString() : ""}
                </span>
                <p>{request.question}</p>
              </div>
              <div
                className={styles.assistant}
                ref={activeId === id ? active : undefined}
              >
                <div className={styles.identity}>
                  <Orbit size={17} aria-hidden />
                  <strong>Uno</strong>
                  {pending === id ? (
                    <span role="status">
                      {auto
                        ? say("正在判断下一步…", "Choosing the next step…")
                        : request.use_model
                        ? say("正在检索并分析…", "Searching and analysing…")
                        : say("正在本地查找…", "Searching locally…")}
                    </span>
                  ) : (
                    result && (
                      <span>
                        {auto
                          ? say("自动协作", "Auto collaboration")
                          : result.action
                          ? say("关注委托", "Follow-up request")
                          : result.mode === "model"
                          ? say("全局模型分析", "Global model")
                          : say("本地检索", "Local search")}
                      </span>
                    )
                  )}
                </div>
                {projects && (
                  <ParallelResearch
                    topics={projects}
                    agent={agent || ""}
                    current={current}
                    invalidate={invalidate}
                    acceptRevision={acceptRevision}
                    openPair={openPair}
                  />
                )}
                {pending === id && (
                  <button
                    type="button"
                    className={styles.more}
                    onClick={() => conversation.stop(id)}
                  >
                    {say("停止等待", "Stop waiting")}
                  </button>
                )}
                {stopped && (
                  <p role="status">{say("已停止等待", "Stopped waiting")}</p>
                )}
                {unavailable && (
                  <p role="status">
                    {say(
                      "原文已变化或无法核验，已隐藏历史答复。可重新提交此问题。",
                      "The source has changed or cannot be verified. The old reply is hidden.",
                    )}
                  </p>
                )}
                {unavailable && (
                  <button
                    className={styles.more}
                    type="button"
                    disabled={pending !== undefined || actionBusy}
                    onClick={() =>
                      void ask({
                        question: request.question,
                        language: request.language,
                        agent_ids: request.agent_ids,
                        use_model: false,
                      })
                    }
                  >
                    {say("重新查找原问题", "Search this question again")}
                  </button>
                )}
                {result && (
                  <>
                    <AnswerText
                      answer={result.answer}
                      table={result.table}
                      reportTables={result.report_tables}
                      items={result.items}
                      research={
                        result.research_brief === true &&
                        result.mode === "local"
                      }
                      clock={clock}
                    />
                    {auto?.related && (
                      <button
                        type="button"
                        className={styles.more}
                        onClick={() => openReport(auto.related!)}
                      >
                        {say("打开原协作任务", "Open original task")}
                      </button>
                    )}
                    {auto?.mission && (
                      <AgentResult
                        job={auto.mission}
                        turn={auto}
                        agents={agents}
                        tasks={tasks}
                        current={current}
                        invalidate={invalidate}
                        acceptRevision={acceptRevision}
                        authorized={
                          auto.session === conversation.grant?.session
                        }
                        update={(job) => conversation.refreshMission(id, job)}
                        open={openReport}
                        follow={
                          !agent && auto.session === conversation.grant?.session
                            ? () => conversation.setAnchor(id)
                            : undefined
                        }
                      />
                    )}
                    {result.suggestion?.goal === request.question &&
                      request.assist &&
                      !past &&
                      !changed && (
                        <Suggestion
                          proposal={result.suggestion}
                          disabled={pending !== undefined || actionBusy}
                          open={
                            result.suggestion.kind === "mission"
                              ? openMission
                              : openDispatch
                          }
                        />
                      )}
                    {(!auto || auto.session === conversation.grant?.session) &&
                      (past || result.context_ref || request.mission_ref) &&
                      !unavailable &&
                      !changed && (
                        <button
                          className={styles.more}
                          type="button"
                          disabled={pending !== undefined || actionBusy}
                          aria-pressed={conversation.anchor === id}
                          onClick={() => conversation.setAnchor(id)}
                        >
                          {say("接着这轮问", "Follow up here")}
                        </button>
                      )}
                    {result.action && (
                      <ActionCard
                        key={result.action.id}
                        proposal={result.action}
                        turnId={id}
                        registerOffer={conversation.registerOffer}
                        run={runAction}
                        waiting={actionBusy || pending !== undefined}
                        askAgain={() =>
                          void ask({
                            ...request,
                            assist: undefined,
                            use_model: false,
                          })
                        }
                      />
                    )}
                    <Issues
                      issues={result.issues}
                      limited={result.limited}
                      agents={agents}
                      busy={pending !== undefined}
                      retry={(agentId) =>
                        void ask({
                          ...request,
                          agent_ids: agentId ? [agentId] : request.agent_ids,
                          ...(agentId && agentId !== request.agent_ids?.[0]
                            ? {
                                mission_ref: undefined,
                                context_ref: undefined,
                              }
                            : {}),
                          assist: undefined,
                          use_model: false,
                        })
                      }
                    />
                    {result.model_issue && (
                      <ModelNotice
                        code={result.model_issue}
                        id={id}
                        conversation={conversation}
                      />
                    )}
                  </>
                )}
                {error !== undefined && (
                  <p role="alert" className={styles.failure}>
                    {auto && !changed
                      ? missionError(error, say)
                      : failure(error, say)}
                    {changed && request.mission_ref && (
                      <button
                        type="button"
                        onClick={() => openReport(request.mission_ref!.id)}
                      >
                        {say("重读原任务", "Reopen mission")}
                      </button>
                    )}
                  </p>
                )}
                {auto &&
                  error instanceof ApiError &&
                  error.reason?.startsWith("UNO_MISSION_MODEL_") && (
                    <ModelNotice
                      code={error.reason}
                      id={id}
                      conversation={conversation}
                      automatic
                    />
                  )}
                {auto &&
                  pending !== id &&
                  !auto.mission &&
                  !changed &&
                  (stopped || error !== undefined || result?.model_issue) &&
                  (auto.uncertain ||
                    auto.session === conversation.grant?.session) && (
                    <button
                      type="button"
                      className={styles.more}
                      disabled={
                        pending !== undefined ||
                        conversation.modelBusy ||
                        actionBusy
                      }
                      onClick={() =>
                        void ask(request, id, auto, !!auto.uncertain)
                      }
                    >
                      {auto.uncertain
                        ? say("核对原任务是否已提交", "Check original receipt")
                        : auto.missing
                        ? say(
                            "未查到任务，重试原问题",
                            "No task found. Retry question",
                          )
                        : say("重试本次协作", "Retry collaboration")}
                    </button>
                  )}
                {!auto &&
                  pending !== id &&
                  !past &&
                  !changed &&
                  (stopped || error !== undefined || result?.model_issue) && (
                    <button
                      className={styles.more}
                      type="button"
                      disabled={
                        pending !== undefined ||
                        (request.use_model && conversation.modelBusy)
                      }
                      onClick={() => void ask(request, id)}
                    >
                      {request.use_model
                        ? say(
                            "用全局模型重试原问题",
                            "Retry with the global model",
                          )
                        : say("重试原问题", "Retry this question")}
                    </button>
                  )}
              </div>
            </article>
          );
        },
      )}
    </div>
  );
}

interface ComposerProps {
  collaboration?: Collaboration;
  coordinator?: boolean;
  report?: MissionRow;
  reportReady: boolean;
  openReport: (request: ReportRequest) => void;
  openDispatch?: (instruction: string, agentId: string) => void;
  openMission?: (goal: string) => void;
  showingReport: boolean;
  openPair?: (pair?: ReviewPair) => void;
  openReview: (topic?: string, goal?: string) => void;
  initialText: string;
  actionBusy: boolean;
  onIdleChange: (idle: boolean) => void;
  searchAll: (question: string) => void;
  agents: UnoAgent[];
  agent: string;
  setAgent: (id: string, keepProjectDraft?: boolean) => void;
  conversation: ConversationState;
  memory: boolean;
  input: React.RefObject<HTMLTextAreaElement>;
  onSubmit: () => void;
}

export function Composer({
  collaboration,
  coordinator,
  report,
  reportReady,
  openReport,
  openDispatch,
  openMission,
  showingReport,
  openPair,
  openReview,
  initialText,
  actionBusy,
  onIdleChange,
  searchAll,
  agents,
  agent,
  setAgent,
  conversation,
  memory,
  input,
  onSubmit,
}: ComposerProps) {
  const { say, language } = useUnoLanguage();
  const { turns, pending, ask, model, setModel, modelBusy } = conversation;
  const grant = conversation.grant;
  const anchored = turns.find((t) => t.id === conversation.anchor);
  useLayoutEffect(() => {
    if (anchored) input.current?.focus({ preventScroll: true });
  }, [anchored, input]);
  const busy = actionBusy || pending !== undefined || (model && modelBusy);
  const [text, setText] = useState(initialText);
  const [research, setResearch] = useState(false);
  const researchErrorId = useId();
  const projectName = research ? text.trim() : "";
  const invalidProject =
    !!projectName &&
    (Array.from(projectName).length > 256 ||
      /[\r\n]/.test(projectName) ||
      !/[\p{L}\p{N}]/u.test(projectName));
  const [composing, setComposing] = useState(false);
  const [selectOffer, setSelectOffer] = useState(false);
  const [notice, setNotice] = useState("");
  const idle =
    !turns.length && !text && !model && !composing && !research && !grant;
  // Only report transitions. A long transcript never re-renders per keystroke.
  useLayoutEffect(() => onIdleChange(idle), [idle, onIdleChange]);
  const send = (value: string) => {
    const subject = value.trim();
    if (busy || composing || !subject || invalidProject) return;
    setSelectOffer(false);
    setNotice("");
    const context = anchored ? [anchored] : turns;
    // Never inherit across paired results, revoked sources or an expert change.
    const boundary = context
      .map(
        (t) =>
          !!t.projects ||
          t.auto?.session !== grant?.session ||
          !!t.unavailable ||
          (t.error instanceof ApiError &&
            t.error.reason === "UNO_CONTEXT_CHANGED"),
      )
      .lastIndexOf(true);
    const previous = context
      .slice(boundary + 1)
      .filter(
        (t) =>
          t.result &&
          t.error === undefined &&
          (t.request.agent_ids?.[0] || "") === agent,
      )
      .slice(-3);
    const last = previous.at(-1);
    const active = !research && !agent && !anchored ? report : undefined;
    if (grant) {
      if (
        !collaboration ||
        grant.scope_revision !== collaboration.revision ||
        (grant.agent_id || "") !== agent ||
        !collaboration.current()
      ) {
        conversation.authorize(undefined);
        setNotice(
          say(
            "提问范围已变，请重新开启自动协作。",
            "Scope changed. Enable collaboration again.",
          ),
        );
        return;
      }
      const { session, ...permission } = grant;
      const done = last?.auto?.mission;
      const target =
        !agent && done?.status === "completed" && !done.archived
          ? done
          : !last && reportReady && active?.status === "completed"
          ? active
          : undefined;
      const ref = last?.result?.context_ref;
      const specific = target
        ? { mission_ref: { id: target.id, version: target.version } }
        : ref
        ? { context_ref: ref }
        : {};
      const previous_questions = previous.map((t) => t.request.question);
      const recent_tasks = previous.flatMap((t) => {
        const task = t.auto?.mission;
        return task && !task.archived
          ? [{ id: task.id, version: task.version }]
          : [];
      });
      const inputBody = {
        question: subject,
        language,
        previous_questions,
        ...specific,
      };
      onSubmit();
      void ask(
        {
          ...inputBody,
          use_model: true,
          assist: true,
          ...(agent ? { agent_ids: [agent] } : {}),
        },
        undefined,
        {
          session,
          input: {
            ...inputBody,
            ...permission,
            ...(recent_tasks.length ? { recent_tasks } : {}),
            consent: true,
            request_id: requestId(),
          },
        },
      );
      conversation.setAnchor(undefined);
      setText("");
      input.current?.focus({ preventScroll: true });
      return;
    }
    const continued = active && last?.request.mission_ref?.id === active.id;
    const intent = research
      ? { kind: "ask" as const, report: false }
      : routeInput(subject, {
          agent,
          pairs: !!openPair,
          hasReport: !!active,
          preferReport: !last?.result?.context_ref || !!continued,
        });
    if (intent.kind !== "ask") setModel(false);
    if (intent.kind === "mission") {
      if (openMission && (!agent || coordinator)) openMission(intent.goal);
      else
        setNotice(
          say(
            "当前宿主无法在此范围内规划任务。请升级插件或核对专家范围。",
            "This host cannot plan within this scope. Check the expert scope or update Uno.",
          ),
        );
      return;
    }
    if (intent.kind === "dispatch") {
      if (openDispatch) openDispatch(intent.goal, agent);
      else
        setNotice(
          say(
            "当前宿主无法核实专家执行回执，未派工。请升级宿主。",
            "Expert receipts are unavailable. Update the host before dispatching.",
          ),
        );
      return;
    }
    if (intent.kind === "report" && active) {
      openReport({
        id: active.id,
        version: active.version,
        action: intent.action,
        text: subject,
      });
      return;
    }
    if (intent.kind === "researchPair") {
      onSubmit();
      conversation.researchProjects(
        {
          question: subject,
          language,
          use_model: false,
          ...(agent ? { agent_ids: [agent] } : {}),
        },
        intent.projects,
      );
      conversation.setAnchor(undefined);
      setText("");
      input.current?.focus({ preventScroll: true });
      return;
    }
    if (intent.kind === "reviewPair" && openPair) {
      openPair(intent.drafts);
      return;
    }
    if (intent.kind === "review") {
      openReview(intent.draft.topic, intent.draft.goal);
      return;
    }
    if (intent.kind === "cancel" || intent.kind === "confirm") {
      const accepted = conversation.answerOffer(intent.kind, subject, agent);
      setSelectOffer(!accepted);
      if (accepted) {
        onSubmit();
        setText("");
        input.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (intent.kind !== "ask") return;
    const question = research ? researchQuestion(subject, say) : subject;
    if (question.length > 2000) return;
    const target = intent.report ? active : undefined;
    const anchoredReport = !research && anchored?.request.mission_ref;
    const mission =
      target ||
      (anchoredReport &&
      !agent &&
      report &&
      anchoredReport.id === report.id &&
      anchoredReport.version === report.version
        ? report
        : undefined);
    if (
      (mission || (anchoredReport && !anchored?.result?.context_ref)) &&
      (!coordinator || !reportReady || mission?.status !== "completed")
    ) {
      setNotice(
        say(
          "尚未核实这份已完成的报告。请打开原任务查看进度和来源，再回来追问。",
          "Reopen the original mission and verify its status and sources before following up.",
        ),
      );
      return;
    }
    const useModel = model && !research;
    const request: UnoQuestion = {
      question,
      language,
      use_model: useModel,
      ...(agent ? { agent_ids: [agent] } : {}),
      ...(coordinator && useModel ? { assist: true } : {}),
    };
    if (mission) {
      // Do not post the visible report, another topic or old filter state.
      request.mission_ref = { id: mission.id, version: mission.version };
    } else if (last && !research) {
      request.previous_questions = previous.map((t) => t.request.question);
      const followUp = last.result?.follow_up;
      if (
        followUp &&
        typeof followUp === "object" &&
        !Array.isArray(followUp) &&
        Object.keys(followUp).length
      )
        request.follow_up = followUp;
      const ref = last.result?.context_ref;
      if (coordinator && typeof ref === "string" && ref)
        request.context_ref = ref;
    }
    onSubmit();
    void ask(request);
    conversation.setAnchor(undefined);
    setResearch(false);
    setText("");
    input.current?.focus({ preventScroll: true });
  };
  const watchSample = say(
    "帮我持续关注「青山项目」",
    "Keep an eye on «Qingshan project»",
  );
  const sampleTopic = say("青山项目", "Qingshan project");
  const researchSample = say(
    "同时调研「青山项目」和「北岸项目」",
    "Research «Qingshan project» and «North Shore project»",
  );
  const selectSample = useRef(false);
  useLayoutEffect(() => {
    if (
      !selectSample.current ||
      (text !== watchSample && text !== researchSample)
    )
      return;
    selectSample.current = false;
    const start = text.indexOf(sampleTopic);
    input.current?.focus();
    input.current?.setSelectionRange(start, start + sampleTopic.length);
  }, [input, sampleTopic, text, watchSample, researchSample]);
  const starters = [
    agent
      ? say("这位专家最近做了什么？", "What has this expert been working on?")
      : say("各位专家最近做了什么？", "What have the experts been working on?"),
    say("有哪些任务需要我跟进？", "Which tasks need my attention?"),
    ...(memory
      ? [
          say(
            "最近记录了哪些重要记忆？",
            "What important memories were recorded recently?",
          ),
        ]
      : []),
  ];
  const hint = say("向 Uno 提问", "Ask Uno");
  const label = say("使用全局模型", "Use global model");
  const sendLabel = say("发送", "Send");
  // Use the verified search phrase only. Never extract a subject from a
  // model reply. Older hosts and drafts deliberately have no quick actions.
  const last = turns[turns.length - 1];
  const result = last?.result;
  const topic =
    !busy &&
    !text &&
    last?.error === undefined &&
    result?.items.length &&
    typeof result.scoped === "boolean" &&
    typeof result.topic === "string"
      ? result.topic.trim()
      : "";
  const across = say("检索「" + topic + "」", "Search «" + topic + "»");
  const canSearchAll = topic && result?.scoped && across.length <= 2000;
  const canSearchMemory =
    topic &&
    memory &&
    (last.request.agent_ids?.[0] || "") === agent &&
    result?.items.some((item) => item.kind !== "memory");
  const canWatch =
    topic &&
    result?.research_brief === true &&
    !result.scoped &&
    !agent &&
    Array.from(topic).length >= 2 &&
    Array.from(topic).length <= 40;
  const canReview =
    topic &&
    result?.research_brief &&
    !result.scoped &&
    !agent &&
    Array.from(topic).length <= 128;
  return (
    <footer className={styles.composerShell}>
      <div className={styles.measure}>
        {!grant && !showingReport && !turns.length && !text && !research && (
          <div className={styles.starters}>
            {(!agent || coordinator) && openMission && (
              <button type="button" onClick={() => openMission("")}>
                {say("安排多步任务", "Plan a mission")}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setModel(false);
                setResearch(true);
                input.current?.focus();
              }}
            >
              {say("调研一个项目", "Research a project")}
            </button>
            {openPair && (
              <button
                type="button"
                onClick={() => {
                  selectSample.current = true;
                  setText(researchSample);
                  setModel(false);
                }}
              >
                {say("同时调研两个项目", "Research two projects")}
              </button>
            )}
            {!agent && openPair && (
              <button type="button" onClick={() => openPair()}>
                {say("并行复核两个项目", "Review two projects")}
              </button>
            )}
            {!agent && (
              <button
                type="button"
                onClick={() => {
                  selectSample.current = true;
                  setText(watchSample);
                  setModel(false);
                }}
              >
                {say("帮我持续关注一个项目", "Follow a project for me")}
              </button>
            )}
            {starters.map((question) => (
              <button
                type="button"
                key={question}
                onClick={() => {
                  if (model) {
                    setText(question);
                    input.current?.focus();
                  } else send(question);
                }}
              >
                {question}
              </button>
            ))}
          </div>
        )}
        {(canSearchAll || canSearchMemory || canWatch || canReview) && (
          <div
            className={styles.starters}
            role="group"
            aria-label={say("继续追问", "Follow up")}
          >
            {canSearchAll && (
              <button
                type="button"
                title={
                  say("在全部专家中检索“", "Search all experts for “") +
                  topic +
                  "”"
                }
                onClick={() => searchAll(across)}
              >
                {say("查其他专家的相关工作", "Search all experts")}
              </button>
            )}
            {canSearchMemory && (
              <button
                type="button"
                onClick={() => {
                  setModel(false);
                  setText(say("那相关记忆呢？", "What about memories?"));
                  input.current?.focus();
                }}
              >
                {say("查相关记忆", "Find related memories")}
              </button>
            )}
            {canWatch && (
              <button
                type="button"
                onClick={() => {
                  setModel(false);
                  setText(
                    say(
                      "帮我持续关注「" + topic + "」",
                      "Watch «" + topic + "»",
                    ),
                  );
                  input.current?.focus();
                }}
              >
                {say("持续关注此项目", "Follow this project")}
              </button>
            )}
            {canReview && (
              <button type="button" onClick={() => openReview(topic)}>
                {say("交给专家复核", "Review with experts")}
              </button>
            )}
          </div>
        )}
        {notice && (
          <p role="status" className={styles.notice}>
            {notice}
          </p>
        )}
        {selectOffer && (
          <p role="status" className={styles.notice}>
            {say(
              "这句话没有对应到唯一可执行的当前委托。请在具体委托卡上确认、取消或核对状态。",
              "This reply has no single current request to act on. Choose a request card to confirm, cancel or check its status.",
            )}
          </p>
        )}
        {anchored && (
          <div className={styles.starters}>
            <button
              type="button"
              aria-label={say("取消指定追问", "Clear follow-up")}
              onClick={() => conversation.setAnchor(undefined)}
            >
              {say("正在追问", "Following up")} ·{" "}
              {anchored.request.question.slice(0, 48)} <X size={14} />
            </button>
          </div>
        )}
        {collaboration && !research && (
          <AgentBar
            key={agent + collaboration.revision}
            {...collaboration}
            agent={agent}
            busy={busy || modelBusy}
            grant={grant}
            close={() => conversation.authorize(undefined)}
            draft={text}
          />
        )}
        <form
          className={styles.composer}
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <textarea
            aria-label={
              research ? say("调研项目名称", "Project to research") : hint
            }
            aria-invalid={invalidProject || undefined}
            aria-describedby={invalidProject ? researchErrorId : undefined}
            ref={input}
            maxLength={2000}
            rows={2}
            placeholder={
              grant
                ? say(
                    "把目标交给 Uno，任务执行时还可以继续提问…",
                    "Give Uno a goal. Keep chatting while tasks run…",
                  )
                : research
                ? say("输入想调研的项目名称…", "Enter the project name…")
                : turns.length
                ? say(
                    "继续追问，或换个话题…",
                    "Ask a follow-up or start a new topic…",
                  )
                : memory
                ? say(
                    "把要跟进的事交给我，或问问专家最近的进展…",
                    "Give me something to follow up on, or ask about your experts…",
                  )
                : say(
                    "询问专家进展，或查找历史会话…",
                    "Ask about progress or find a chat…",
                  )
            }
            value={text}
            onChange={(e) => {
              setSelectOffer(false);
              setNotice("");
              setText(e.target.value);
            }}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing &&
                e.keyCode !== 229 &&
                !composing
              ) {
                e.preventDefault();
                send(text);
              }
            }}
          />
          {invalidProject && (
            <p className={styles.disclosure} id={researchErrorId} role="status">
              {say(
                "请输入单行项目名称，至少含一个文字或数字，最多 256 个字符。",
                "Enter a single-line project name with at least one letter or number and up to 256 characters.",
              )}
            </p>
          )}
          {model && (
            <p className={styles.disclosure} role="status">
              {coordinator
                ? say(
                    "仅本次允许全局模型理解问题、建议分工或分析依据，可能计费。按需发送本次问题、最多 3 条相关追问和 8 条专家回复或记忆摘录（含标题、专家名和时间）。任务报告原文不发送。执行前需另行确认。",
                    "This request only. The global model may interpret your question, propose work or analyse up to 8 excerpts with titles, expert names and times, plus up to 3 previous questions. Charges may apply. The mission report stays local. Execution requires separate approval.",
                  )
                : say(
                    "仅本次按需将问题、最多 3 条相关追问和 8 条专家回复或记忆摘录（含标题、专家名与时间）发给全局模型。审批和任务状态由本地读取。",
                    "For this request only, the global model may receive your question, up to 3 related follow-ups and up to 8 expert replies or memory excerpts, including titles, expert names and timestamps. Approvals and task status are read locally.",
                  )}
            </p>
          )}
          <div className={styles.controls}>
            <label className={styles.scope}>
              <UsersRound size={15} aria-hidden />
              <select
                aria-label={say("提问范围", "Question scope")}
                value={agent}
                onChange={(e) => setAgent(e.target.value, research)}
              >
                <option value="">{say("全部专家", "All experts")}</option>
                {agents.map((a) => (
                  <option value={a.agent_id} key={a.agent_id}>
                    {a.name || a.agent_id}
                  </option>
                ))}
              </select>
              <ChevronDown size={13} aria-hidden />
            </label>
            {grant ? null : research ? (
              <button
                type="button"
                aria-label={say("退出项目调研", "Exit project research")}
                title={say("退出项目调研", "Exit project research")}
                className={styles.model}
                onClick={() => {
                  setResearch(false);
                  input.current?.focus();
                }}
              >
                <BookOpenText size={15} aria-hidden />
                {say("项目调研", "Project research")}
                <X size={13} aria-hidden />
              </button>
            ) : (
              <button
                type="button"
                aria-pressed={model}
                disabled={modelBusy}
                className={styles.model}
                onClick={() => setModel(!model)}
                title={label}
              >
                <Sparkles size={15} aria-hidden />
                {label}
              </button>
            )}
            {!research && text.length >= 1800 && (
              <span className={styles.length}>{text.length}/2000</span>
            )}
            <button
              type="submit"
              className={styles.send}
              disabled={busy || !text.trim() || composing || invalidProject}
              aria-label={sendLabel}
              title={sendLabel}
            >
              <ArrowUp size={19} aria-hidden />
            </button>
          </div>
        </form>
      </div>
    </footer>
  );
}
