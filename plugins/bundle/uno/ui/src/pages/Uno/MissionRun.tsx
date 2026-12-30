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
  CircleAlert,
  CircleCheck,
  Download,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  Square,
} from "lucide-react";
import { ApiError } from "../../api/request";
import {
  missionApi,
  type Mission,
  type MissionAction,
  type MissionFormat,
  type MissionStep,
} from "../../api/modules/missions";
import { Link } from "../../core/navigation";
import { AnswerText } from "./Evidence";
import type { MissionProps } from "./MissionDesk";
import {
  adaptiveLabel,
  AutonomyPanel,
  AmendStep,
  ReviewerStatus,
} from "./MissionAutonomy";
import { DispatchSession } from "./MissionDispatch";
import { MissionPlanner } from "./MissionPlanner";
import {
  expertName,
  kinds,
  missionError,
  statuses,
  stepFailure,
} from "./MissionText";
import { timestamp, useUnoLanguage } from "./text";
import styles from "./index.module.less";
import css from "./mission.module.less";

type Operation = "refresh" | "poll" | "download" | MissionAction;
const formats: Record<MissionFormat, string> = {
  docx: "Word (.docx)",
  xlsx: "Excel (.xlsx)",
  pptx: "PowerPoint (.pptx)",
  md: "Markdown (.md)",
};

// Read the final explicit format in the original goal. A chosen format
// takes priority even when polling or refreshing replaces the receipt.
function requestedFormat(goal: string): MissionFormat {
  const match = goal
    .match(
      /word|docx|pptx?|powerpoint|演示文稿|幻灯片|excel|xlsx|markdown|\.md\b/giu,
    )
    ?.at(-1);
  if (!match) return "docx";
  if (/excel|xlsx/iu.test(match)) return "xlsx";
  if (/ppt|powerpoint|演示文稿|幻灯片/iu.test(match)) return "pptx";
  return /markdown|\.md/iu.test(match) ? "md" : "docx";
}

export function MissionRun(props: MissionProps & { id: string }) {
  const {
    id,
    dispatchEnabled,
    agents,
    acceptRevision,
    current,
    invalidate,
    download,
    renderExtras,
  } = props;
  const { say } = useUnoLanguage();
  const [job, setJob] = useState<Mission>();
  const [retry, setRetry] = useState<{ job: Mission; step: MissionStep }>();
  const [busy, setBusy] = useState<Operation>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [cancelVersion, setCancelVersion] = useState<number>();
  const [chosen, setFormat] = useState<MissionFormat>();
  const format = chosen ?? requestedFormat(job?.goal ?? "");
  const saveFile = useRef(download);
  useLayoutEffect(() => {
    saveFile.current = download;
  }, [download]);
  const active = useRef<{ controller: AbortController; op: Operation }>();
  const run = useCallback(
    async (
      op: Operation,
      target?: Mission,
      step?: number,
      file?: MissionFormat,
      guidance?: string,
    ) => {
      if (!current()) return;
      if (active.current) {
        if (active.current.op !== "poll" || op === "poll") return;
        active.current.controller.abort();
      }
      const controller = new AbortController();
      active.current = { controller, op };
      const { signal } = controller;
      const valid = () => !signal.aborted && current();
      if (op !== "poll") {
        setBusy(op);
        setNotice("");
        setError(undefined);
        setCancelVersion(undefined);
      }
      const update = (next: Mission) => {
        if (!valid() || !acceptRevision(next.scope_revision)) return;
        setJob(next);
        setUncertain(false);
        setError(undefined);
      };
      try {
        if (op === "refresh" || op === "poll") {
          update(await missionApi.get(id, signal));
          return;
        }
        if (!target || target.id !== id) return;
        try {
          if (op === "download" && file) {
            await saveFile.current(target, file);
          } else if (op !== "download") {
            const accepted = await missionApi.action(
              target,
              op,
              signal,
              step,
              guidance,
            );
            if (op === "amend" && step && valid()) {
              const saved = await missionApi.get(target.id, signal);
              if (!valid()) return;
              update(saved);
              if (
                accepted.version === saved.version &&
                saved.steps[step - 1].instruction === guidance?.trim()
              ) {
                setNotice(
                  say(
                    "步骤 " + step + " 的指令已更新，尚未执行。",
                    "Step " + step + " was updated. Execution has not resumed.",
                  ),
                );
              } else
                setNotice(
                  say(
                    "任务已变化，请核对当前指令。",
                    "The mission changed. Check the current instructions.",
                  ),
                );
            } else update(accepted);
          }
        } catch (cause) {
          if (!valid() || invalidate(cause)) return;
          if (
            cause instanceof ApiError &&
            (cause.reason === "UNO_MISSION_SCOPE_CHANGED" ||
              cause.status === 404)
          )
            throw cause;
          if (
            op === "download" &&
            (!(cause instanceof ApiError) || cause.status !== 409)
          )
            throw cause;
          // The command might have committed. A read is safe, repeating it isn't.
          setUncertain(true);
          const fresh = await missionApi.get(id, signal);
          if (!valid()) return;
          update(fresh);
          setNotice(
            cause instanceof ApiError && cause.reason
              ? missionError(cause, say)
              : say(
                  "已重新读取任务。请核对当前进度，操作不会自动重发。",
                  "Mission refreshed. Check its status. No command was repeated.",
                ),
          );
        }
      } catch (cause) {
        if (!valid() || invalidate(cause)) return;
        const hidden =
          cause instanceof ApiError &&
          (cause.status === 404 ||
            cause.reason === "UNO_MISSION_INVALID_RECEIPT" ||
            cause.reason === "UNO_MISSION_SCOPE_CHANGED");
        if (hidden) setJob(undefined);
        setError(cause);
        if (op !== "download") setUncertain(true);
      } finally {
        if (active.current?.controller === controller) {
          active.current = undefined;
          if (valid()) setBusy(undefined);
        }
      }
    },
    [id, current, invalidate, acceptRevision, say],
  );
  useLayoutEffect(
    () => () => {
      active.current?.controller.abort();
      active.current = undefined;
    },
    [],
  );
  const running = job?.status === "running" || job?.status === "queued";
  const live =
    running ||
    job?.steps.some(
      (s) =>
        s.status === "running" ||
        s.code === "UNO_MISSION_DISPATCH_STOP_PENDING",
    );
  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (mounted) void run("refresh");
    });
    return () => {
      mounted = false;
    };
  }, [run]);
  useEffect(() => {
    if (retry) return;
    const refresh = () => {
      if (document.visibilityState !== "hidden") void run("poll");
    };
    const timer =
      live && !error ? window.setInterval(refresh, 4000) : undefined;
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [run, live, error, retry]);
  const locked = !!busy || uncertain;
  const paused = job?.status === "paused";
  const hidden = job?.steps.some(
    (step) => step.code === "UNO_MISSION_SOURCE_CHANGED",
  );
  const refreshTitle = say("刷新任务状态", "Refresh mission status");
  const hasTools = job?.steps.some((step) => step.kind === "dispatch");
  const unsupported = !!hasTools && !dispatchEnabled;
  const modelBlocked =
    job?.review_model === "changed" || job?.review_model === "unavailable";
  if (retry && dispatchEnabled && job && !job.archived && !hidden)
    return (
      <MissionPlanner
        {...props}
        template={undefined}
        projectId={undefined}
        retry={{
          ...retry,
          close: () => {
            setRetry(undefined);
            void run("refresh");
          },
        }}
      />
    );
  return (
    <>
      <div className={css.section}>
        {job && (
          <strong
            className={css.status}
            data-state={hidden ? "failed" : job.status}
          >
            {job.archived && say("已归档 · ", "Archived · ")}
            {hidden
              ? say("来源已变化", "Sources changed")
              : job.needs_input
              ? say("等待补充", "Waiting for input")
              : job.requires_review
              ? say("已执行，待核对", "Run finished, review needed")
              : say(...statuses[job.status])}
          </strong>
        )}
        {job && (
          <span className={css.note}>{timestamp(job.updated_at, say)}</span>
        )}
        <button
          type="button"
          className={css.refresh}
          disabled={!!busy}
          onClick={() => void run("refresh")}
        >
          <RefreshCw
            size={14}
            className={busy ? styles.spin : undefined}
            aria-hidden
          />
          {refreshTitle}
        </button>
      </div>
      {!!error && (
        <p role="alert" className={styles.failure}>
          {missionError(error, say)}
        </p>
      )}
      {notice && (
        <p role="status" className={css.note}>
          {notice}
        </p>
      )}
      {uncertain && job && (
        <p role="status" className={css.warning}>
          {say(
            "请先刷新任务状态，再决定下一步。",
            "Refresh the mission status before continuing.",
          )}
        </p>
      )}
      {job && (
        <>
          <div className={css.goal}>
            <p className={css.description}>{job.goal}</p>
            <div className={css.section} aria-live="polite">
              <strong>
                {hidden || job.needs_input
                  ? say("已执行 ", "Executed ")
                  : say("已完成 ", "Completed ")}
                {job.completed}/{job.total}
              </strong>
              {job.failed > 0 && (
                <span className={css.warning}>
                  {job.failed}
                  {say(" 步失败", " failed")}
                </span>
              )}
            </div>
            <div
              className={css.progress}
              data-waiting={job.needs_input || undefined}
              aria-hidden
            >
              {job.steps.map((step) => (
                <span
                  key={step.slot}
                  data-state={
                    step.code === "UNO_MISSION_SOURCE_CHANGED"
                      ? "failed"
                      : step.status
                  }
                />
              ))}
            </div>
            {hidden && (
              <p className={css.warning} role="alert">
                {stepFailure("UNO_MISSION_SOURCE_CHANGED", say)}
              </p>
            )}
            {hasTools && (
              <p className={css.note}>
                {unsupported
                  ? stepFailure("UNO_DISPATCH_UNSUPPORTED", say)
                  : say(
                      "工具操作请到对应专家会话核对和审批。含工具步骤的任务不能定时运行。",
                      "Check and approve tool actions in each expert session. These missions cannot be scheduled.",
                    )}
              </p>
            )}
            {!job.archived && (running || paused) ? (
              <>
                <div className={css.actions}>
                  {!job.needs_input && (
                    <button
                      type="button"
                      disabled={
                        locked ||
                        (paused && (hidden || unsupported || modelBlocked))
                      }
                      onClick={() => void run(paused ? "resume" : "pause", job)}
                    >
                      {paused ? (
                        <Play size={15} aria-hidden />
                      ) : (
                        <Pause size={15} aria-hidden />
                      )}
                      {paused
                        ? say("继续执行", "Resume mission")
                        : say("暂停任务", "Pause mission")}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => setCancelVersion(job.version)}
                  >
                    <Square size={14} aria-hidden />
                    {say("取消任务", "Cancel mission")}
                  </button>
                </div>
                {paused && !job.needs_input && (
                  <p className={css.note}>
                    {say(
                      "暂停期间不启动新步骤，已开始的步骤会继续收尾。",
                      "No new steps will start while paused. Running steps may still finish.",
                    )}
                  </p>
                )}
                {cancelVersion === job.version && (
                  <div className={css.confirm}>
                    <p>
                      {say(
                        "取消后保留已完成结果，未完成的步骤无法继续。",
                        "Cancelling keeps completed results. Unfinished steps cannot resume.",
                      )}
                    </p>
                    {hasTools && (
                      <p>
                        {say(
                          "取消无法撤销工具已完成的操作，请核对原会话。",
                          "Cancellation cannot undo tool actions. Check the original session.",
                        )}
                      </p>
                    )}
                    <div className={css.actions}>
                      <button
                        type="button"
                        className={css.danger}
                        disabled={locked}
                        onClick={() => void run("cancel", job)}
                      >
                        {say("确认取消任务", "Confirm cancellation")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelVersion(undefined)}
                      >
                        {say("保留任务", "Keep mission")}
                      </button>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className={css.actions}>
                {job.status === "completed" && (
                  <>
                    <select
                      aria-label={say("导出格式", "Export format")}
                      disabled={locked || hidden}
                      value={format}
                      onChange={(event) =>
                        setFormat(event.target.value as MissionFormat)
                      }
                    >
                      {Object.entries(formats).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className={css.primary}
                      disabled={locked || hidden}
                      onClick={() =>
                        void run("download", job, undefined, format)
                      }
                    >
                      <Download size={15} aria-hidden />
                      {say("下载交付文件", "Download deliverable")}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={locked}
                  onClick={() =>
                    void run(job.archived ? "restore" : "archive", job)
                  }
                >
                  {job.archived ? (
                    <ArchiveRestore size={15} aria-hidden />
                  ) : (
                    <Archive size={15} aria-hidden />
                  )}
                  {job.archived
                    ? say("恢复任务", "Restore mission")
                    : say("归档任务", "Archive mission")}
                </button>
              </div>
            )}
            {job.archived && (
              <p className={css.note}>
                {say(
                  "恢复后保留原状态，不会重新执行。",
                  "Restoring preserves the status without restarting work.",
                )}
              </p>
            )}
          </div>
          {job.autonomy && !hidden && job.review_model && (
            <ReviewerStatus
              job={job}
              name={expertName(
                agents,
                job.steps[job.autonomy.original_steps - 1].agent_id,
              )}
              checking={!!busy}
              onCheck={() => void run("refresh")}
            />
          )}
          {job.autonomy && !hidden && (
            <AutonomyPanel
              key={job.version}
              job={job}
              expert={expertName(
                agents,
                job.steps[job.autonomy.original_steps - 1].agent_id,
              )}
              locked={locked || unsupported}
              onAction={(op, text) =>
                void run(op, job, undefined, undefined, text)
              }
            />
          )}
          <div className={css.section}>
            <h3>{say("步骤与结果", "Steps and results")}</h3>
          </div>
          {job.steps.some(
            (s) => s.kind !== "research" && s.kind !== "dispatch",
          ) && (
            <p className={css.note}>
              {say(
                "撰写、综合和检查由模型生成，请结合原文核对关键结论。",
                "Writing, synthesis and checks use models. Verify key claims against the original sources.",
              )}
            </p>
          )}
          <div className={css.timeline}>
            {job.steps.map((step) => {
              const expert =
                expertName(agents, step.agent_id) ||
                say("全部可见专家", "All visible experts");
              const blocked = step.depends_on.filter(
                (n) => job.steps[n - 1].status !== "completed",
              );
              const failed = step.status === "failed";
              const withheld = step.code === "UNO_MISSION_SOURCE_CHANGED";
              const modelFailure =
                step.code?.startsWith("UNO_MISSION_MODEL_") ||
                step.code === "UNO_MISSION_TRUNCATED" ||
                step.code === "UNO_MISSION_REPEATED_REVIEW" ||
                step.code === "UNO_MISSION_AUTO_MODEL_CHANGED" ||
                step.code === "UNO_MISSION_INVALID_DECISION" ||
                step.code === "UNO_DISPATCH_DENIED" ||
                step.code === "UNO_DISPATCH_MISSING" ||
                step.code === "UNO_DISPATCH_OFFLINE" ||
                step.code === "UNO_MISSION_EXPERT_UNAVAILABLE";
              const tool = step.kind === "dispatch";
              return (
                <section
                  key={step.slot}
                  className={css.step}
                  data-state={step.status}
                  aria-label={say("步骤 ", "Step ") + step.slot}
                >
                  <span className={css.number} aria-hidden>
                    {step.slot}
                  </span>
                  <div className={css.section}>
                    <h3>
                      {adaptiveLabel(job, step.slot, say) ??
                        say(...kinds[step.kind])}
                    </h3>
                    <span className={css.note}>{expert}</span>
                    <span
                      className={css.status}
                      data-state={withheld ? "failed" : step.status}
                    >
                      {!withheld && step.status === "completed" && (
                        <CircleCheck size={14} aria-hidden />
                      )}
                      {(failed || withheld) && (
                        <CircleAlert size={14} aria-hidden />
                      )}
                      {step.status === "running" && (
                        <LoaderCircle
                          size={14}
                          className={styles.spin}
                          aria-hidden
                        />
                      )}
                      {withheld
                        ? say("结果已隐藏", "Result hidden")
                        : say(...statuses[step.status])}
                    </span>
                  </div>
                  <p className={css.description}>{step.instruction}</p>
                  {job.autonomy &&
                    step.kind !== "dispatch" &&
                    !hidden &&
                    step.slot <= job.autonomy.original_steps && (
                      <AmendStep
                        job={job}
                        step={step}
                        locked={locked}
                        onSave={(text) =>
                          void run("amend", job, step.slot, undefined, text)
                        }
                      />
                    )}
                  {tool && !withheld && <DispatchSession step={step} />}
                  {tool &&
                    step.status === "cancelled" &&
                    step.code &&
                    !withheld && (
                      <p role="status" className={css.warning}>
                        {stepFailure(step.code, say)}
                      </p>
                    )}
                  {(!!step.depends_on.length || step.attempt > 0) && (
                    <div className={css.section}>
                      {step.depends_on.length > 0 && (
                        <span className={css.note}>
                          {step.status === "pending" && blocked.length
                            ? say("等待步骤 ", "Waiting for steps ") +
                              blocked.join(" · ")
                            : say("依赖步骤 ", "Depends on ") +
                              step.depends_on.join(" · ")}
                        </span>
                      )}
                      {step.attempt > 0 && (
                        <span className={css.note}>
                          {say(
                            "第 " + step.attempt + " 次执行",
                            "Attempt " + step.attempt,
                          )}
                        </span>
                      )}
                    </div>
                  )}
                  {failed && (
                    <div className={css.issue}>
                      <p>
                        {step.code === "UNO_MISSION_AUTO_MODEL_CHANGED" &&
                        job.review_model === "matched"
                          ? say(
                              "上次执行时模型已更改。现已恢复原配置，可重试本步。",
                              "The model changed on the last attempt. The original configuration is back. Retry this step.",
                            )
                          : stepFailure(step.code, say)}
                      </p>
                      {!job.archived && job.status === "failed" && (
                        <div className={css.actions}>
                          {modelFailure &&
                            step.code !== "UNO_MISSION_AUTO_MODEL_CHANGED" && (
                              <Link to="/agents">
                                {say("打开专家管理", "Manage experts")}
                              </Link>
                            )}
                          <button
                            type="button"
                            disabled={
                              locked ||
                              hidden ||
                              unsupported ||
                              (!tool && modelBlocked)
                            }
                            onClick={() => {
                              if (!current()) return;
                              if (tool) setRetry({ job, step });
                              else void run("retry", job, step.slot);
                            }}
                          >
                            <RefreshCw size={14} aria-hidden />
                            {say("重试步骤 ", "Retry step ") + step.slot}
                          </button>
                          <span className={css.note}>
                            {tool
                              ? say(
                                  "先核对已执行的操作。重试将单独创建任务，需重新授权。",
                                  "Check prior actions first. A separate run requires fresh approval.",
                                )
                              : say(
                                  "保留已完成的结果，依赖就绪后继续。",
                                  "Completed results stay. Dependent work resumes when ready.",
                                )}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  {!withheld && step.status === "completed" && (
                    <div className={css.output}>
                      {step.assessment && (
                        <p className={css.warning}>
                          {step.assessment === "changes_requested"
                            ? say(
                                "验收意见建议修改。请核对原文后决定是否改稿。",
                                "The reviewer requested changes. Check the sources before revising.",
                              )
                            : say(
                                "验收意见由模型生成，请人工核对。",
                                "Check the model’s assessment before accepting the result.",
                              )}
                        </p>
                      )}
                      {step.kind === "research" ? (
                        <AnswerText
                          research
                          answer={step.output}
                          items={step.items}
                        />
                      ) : (
                        <p className={css.description}>{step.output}</p>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          {!uncertain && renderExtras?.(job)}
        </>
      )}
    </>
  );
}
