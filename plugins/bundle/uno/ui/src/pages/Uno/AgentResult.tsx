import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  Pause,
  Play,
  Square,
  ArrowUpRight,
} from "lucide-react";
import { checkedMission, type AgentTurn } from "../../api/modules/agent";
import { ApiError } from "../../api/request";
import {
  missionApi,
  type Mission,
  type MissionAction,
  type WordCheck,
} from "../../api/modules/missions";
import type { UnoAgent } from "../../api/modules/uno";
import { downloadMission, type Tasks } from "./TaskShelf";
import { expertName, missionError, statuses, stepFailure } from "./MissionText";
import { useUnoLanguage } from "./text";
import { Manuscript } from "./Manuscript";
import css from "./agent.module.less";

type Props = {
  turn: AgentTurn;
  job: Mission;
  agents: UnoAgent[];
  current: () => boolean;
  invalidate: (e: unknown) => boolean;
  acceptRevision: (value?: string) => boolean;
  update: (next: Mission) => void;
  open: (key: string) => void;
  tasks: Tasks;
  authorized: boolean;
  follow?: () => void;
};
export function AgentResult(props: Props) {
  const { say } = useUnoLanguage();
  const {
    turn,
    job,
    agents,
    current,
    invalidate,
    acceptRevision,
    update,
    open,
    tasks,
    authorized,
    follow,
  } = props;
  const refresh = tasks.refresh;
  const [pending, setPending] = useState(false);
  const [issue, setIssue] = useState<unknown>();
  const [checked, setChecked] = useState<WordCheck>();
  const [confirm, setConfirm] = useState(false);
  const [guidance, setGuidance] = useState("");
  const ref = useRef<{ controller: AbortController; reading: boolean }>();
  const live = job.status === "queued" || job.status === "running";
  const action = async (kind: MissionAction | "read" | "download") => {
    if (!current()) return;
    // A background poll must never swallow a user's click. Only a read
    // may be preempted, never another operation sent to the server.
    if (ref.current) {
      if (kind === "read" || !ref.current.reading) return;
      ref.current.controller.abort();
    }
    const control = new AbortController();
    ref.current = { controller: control, reading: kind === "read" };
    const valid = () => !control.signal.aborted && current();
    if (kind !== "read") setPending(true);
    setConfirm(false);
    try {
      const latest = async () => {
        const row = await missionApi.get(job.id, control.signal);
        if (!valid() || !acceptRevision(row.scope_revision)) return;
        checkedMission(row, turn.input);
        if (row.version < job.version) throw new Error("Stale result");
        return row;
      };
      // Steps finish between receipt and click. Use the latest version
      // for a reversible pause, never renew a cancel, retry or approval.
      const target = kind === "pause" ? await latest() : job;
      if (!target || !valid()) return;
      const next =
        kind === "read" || kind === "download"
          ? await latest()
          : kind === "pause" &&
            (target.archived || !["queued", "running"].includes(target.status))
          ? target
          : await missionApi.action(
              target,
              kind,
              control.signal,
              undefined,
              kind === "guide" ? guidance.trim() : undefined,
            );
      if (!next) return;
      if (!valid() || !acceptRevision(next.scope_revision)) return;
      checkedMission(next, turn.input);
      if (next.version < job.version) throw new Error("Stale result");
      if (kind === "guide") setGuidance("");
      update(next);
      if (next.version !== job.version || kind !== "read") void refresh(false);
      if (kind === "download") {
        if (
          next.version !== job.version ||
          next.archived ||
          next.status !== "completed" ||
          next.steps.some((s) => s.code || !s.output.trim()) ||
          next.delivery_format !== job.delivery_format
        )
          throw new Error("Changed result");
        await downloadMission(
          next,
          next.delivery_format ?? turn.format ?? "docx",
          { current, invalidate, acceptRevision },
          control.signal,
        );
      }
      if (valid()) setIssue(undefined);
    } catch (e) {
      if (valid() && !invalidate(e)) setIssue(e);
    } finally {
      if (ref.current?.controller === control) {
        ref.current = undefined;
        if (valid()) setPending(false);
      }
    }
  };
  const read = useRef(action);
  read.current = action;
  const listed = tasks.rows.find((r) => r.id === job.id);
  useEffect(() => {
    void refresh(false);
    const visible = () => {
      if (document.visibilityState !== "hidden") void read.current("read");
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      ref.current?.controller.abort();
      ref.current = undefined;
      document.removeEventListener("visibilitychange", visible);
    };
  }, [job.id, refresh]);
  useEffect(() => {
    if (!live || issue != null) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void read.current("read");
    }, 3000);
    return () => window.clearInterval(timer);
  }, [live, issue]);
  useEffect(() => {
    if (listed && listed.version > job.version) void read.current("read");
  }, [listed?.version, job.version]);
  const checkpoint = job.autonomy?.checkpoints.at(-1);
  const reason = checkpoint && job.steps[checkpoint.slot - 1]?.output;
  const manuscript =
    job.autonomy && job.steps[job.autonomy.delivery - 1]?.output;
  const changed =
    job.archived ||
    listed?.archived ||
    job.steps.some((s) => s.code === "UNO_MISSION_SOURCE_CHANGED");
  const done =
    !changed &&
    job.status === "completed" &&
    !!manuscript &&
    (checkpoint?.decision === "finish" || job.autonomy?.kept);
  const owners = Array.from(
    new Set(job.steps.filter((s) => s.kind === "write").map((s) => s.agent_id)),
  );
  const trouble = job.steps.find((s) => s.status === "failed");
  const stale = issue != null || changed;
  const checkWord = !stale && done && job.delivery_format === "docx";
  const file =
    checkWord &&
    checked?.id === job.id &&
    checked.version === job.version &&
    checked.scope_revision === job.scope_revision
      ? checked
      : undefined;
  const currentProps = useRef(props);
  currentProps.current = props;
  useEffect(() => {
    setChecked(undefined);
    if (!checkWord) return;
    const controller = new AbortController();
    const active = () =>
      !controller.signal.aborted && currentProps.current.current();
    void missionApi.checkWord(job, controller.signal).then(
      (result) => {
        if (
          active() &&
          currentProps.current.acceptRevision(result.scope_revision)
        )
          setChecked(result);
      },
      (error) => {
        if (active() && !currentProps.current.invalidate(error))
          setIssue(error);
      },
    );
    return () => controller.abort();
  }, [checkWord, job.id, job.version, job.scope_revision]);
  const fileFailure =
    issue instanceof ApiError &&
    ["UNO_MISSION_WORD_MISMATCH", "UNO_MISSION_EXPORT_FAILED"].includes(
      issue.reason ?? "",
    );
  const completed = job.steps.filter((s) => s.status === "completed");
  const sources = completed
    .filter((s) => s.kind === "research")
    .reduce((count, step) => count + step.items.length, 0);
  const findings = completed.filter((s) => s.kind === "write").length;
  const reviews =
    job.autonomy?.checkpoints.filter(
      (c) => job.steps[c.slot - 1]?.status === "completed",
    ).length ?? 0;
  const revisions = completed.filter(
    (s) =>
      s.kind === "synthesize" &&
      job.autonomy &&
      s.slot > job.autonomy.original_steps,
  ).length;
  const working = job.steps.filter((step) => step.status === "running");
  const phase = (kind: string) =>
    kind === "research"
      ? say("查找原文", "Retrieving sources")
      : kind === "write"
      ? say("提取要点", "Preparing findings")
      : kind === "synthesize"
      ? say("整理成稿", "Writing the report")
      : kind === "check"
      ? say("核对交付", "Checking the draft")
      : say("处理任务", "Working");
  return (
    <section
      aria-label={say("协作任务", "Collaboration task")}
      className={css.receipt}
    >
      <div className={css.top}>
        <strong>
          {job.needs_input ? (
            say("等待补充", "Waiting for your input")
          ) : done && !stale ? (
            <>
              <CheckCircle2 size={15} />
              {job.autonomy?.kept
                ? say("已保留本稿", "Draft kept")
                : say("已完成验收", "Review complete")}
            </>
          ) : (
            say(...statuses[job.status])
          )}
        </strong>
        <span>
          {job.completed}/{job.total}
        </span>
      </div>
      <progress
        max={job.total}
        value={job.completed}
        aria-label={say("任务进度", "Task progress")}
      />
      {live && working.length && !stale ? (
        <div className={css.running} aria-live="polite">
          {working.map((step) => (
            <span key={step.slot}>
              {expertName(agents, step.agent_id)} · {phase(step.kind)}
            </span>
          ))}
        </div>
      ) : (
        <p>{owners.map((id) => expertName(agents, id)).join(" · ")}</p>
      )}
      {!stale && completed.length > 0 && (
        <p
          className={css.milestones}
          aria-label={say("任务进展", "Work completed")}
        >
          {sources > 0 && (
            <span>
              {say(`已查到 ${sources} 条记录`, `${sources} records found`)}
            </span>
          )}
          {findings > 0 && (
            <span>
              {say(
                `已收到 ${findings} 份专家意见`,
                `${findings} expert contributions`,
              )}
            </span>
          )}
          {reviews > 0 && (
            <span>{say(`已复查 ${reviews} 次`, `${reviews} reviews`)}</span>
          )}
          {revisions > 0 && (
            <span>
              {say(`已修订 ${revisions} 次`, `${revisions} revisions`)}
            </span>
          )}
        </p>
      )}
      {checkWord && (
        <div role="status" className={css.fileCheck}>
          {file ? (
            <>
              <strong>
                {file.rebuilt
                  ? say("Word 已重建并回读核对", "Word rebuilt and verified")
                  : say("Word 已回读核对", "Word content verified")}
              </strong>
              <span>
                {say(
                  `${file.headings} 个标题，${file.paragraphs} 段正文`,
                  `${file.headings} headings, ${file.paragraphs} paragraphs`,
                )}
                {file.tables > 0 &&
                  say(
                    `，${file.tables} 张表（含表头共 ${file.rows} 行）`,
                    `, ${file.tables} tables (${file.rows} rows including headers)`,
                  )}
              </span>
              {file.compact && (
                <span>
                  {say(
                    "已用紧凑排版，实际页数以 Word 为准。",
                    "Compact layout. Check final pagination in Word.",
                  )}
                </span>
              )}
            </>
          ) : (
            say(
              "正在回读 Word，核对正文和表格…",
              "Checking the Word text and tables…",
            )
          )}
        </div>
      )}
      {issue != null && (
        <p role="alert">
          {missionError(issue, say)}{" "}
          {!fileFailure &&
            say("请先重读原任务。", "Reload this task before proceeding.")}
        </p>
      )}
      {changed && (
        <p role="alert">
          {say(
            "任务已归档或依据发生变化，已隐藏交付内容。",
            "Task archived or evidence changed. Delivery hidden.",
          )}
        </p>
      )}
      {trouble && !stale && (
        <p role="alert">
          {expertName(agents, trouble.agent_id)} ·{" "}
          {stepFailure(trouble.code, say)}
        </p>
      )}
      {!stale && (job.needs_input || done) && reason && (
        <p className={css.verdict}>{reason}</p>
      )}
      {!stale && done && manuscript && (
        <details>
          <summary>{say("查看交付正文", "Read final text")}</summary>
          <Manuscript text={manuscript} />
        </details>
      )}
      {!stale && job.needs_input && authorized && (
        <label>
          {say("补充要求", "Additional requirements")}
          <textarea
            aria-label={say("补充要求", "Additional requirements")}
            rows={2}
            maxLength={600}
            value={guidance}
            disabled={pending}
            onChange={(e) => setGuidance(e.target.value)}
          />
        </label>
      )}
      <div className={css.actions}>
        {stale ? (
          <button
            type="button"
            disabled={pending}
            onClick={() => void action("read")}
          >
            {fileFailure
              ? say("重新核对这份文件", "Recheck this file")
              : say("重读原任务", "Reload task")}
          </button>
        ) : (
          <>
            {done && (
              <button
                type="button"
                disabled={pending || (checkWord && !file)}
                className={css.primary}
                onClick={() => void action("download")}
              >
                <Download size={15} />
                {say("下载交付文件", "Download delivery")} ·{" "}
                {(job.delivery_format ?? turn.format ?? "docx").toUpperCase()}
              </button>
            )}
            {done && follow && (
              <button type="button" disabled={pending} onClick={follow}>
                {say("追问这份报告", "Follow up on this report")}
              </button>
            )}
            {live && follow && (
              <button type="button" disabled={pending} onClick={follow}>
                {say("接着这项任务问", "Follow up on this task")}
              </button>
            )}
            {live && (
              <button
                type="button"
                disabled={pending}
                onClick={() => void action("pause")}
              >
                <Pause size={14} />
                {say("暂停任务", "Pause task")}
              </button>
            )}
            {authorized && job.status === "paused" && !job.needs_input && (
              <button
                type="button"
                disabled={pending}
                onClick={() => void action("resume")}
              >
                <Play size={14} />
                {say("继续任务", "Resume task")}
              </button>
            )}
            {authorized && job.needs_input && (
              <button
                type="button"
                disabled={pending || !guidance.trim()}
                onClick={() => void action("guide")}
              >
                {say("按补充要求修订", "Revise with guidance")}
              </button>
            )}
            {(live || job.status === "paused") &&
              (!confirm ? (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setConfirm(true)}
                >
                  <Square size={13} />
                  {say("取消任务", "Cancel task")}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => void action("cancel")}
                  >
                    {say("确认取消此任务", "Confirm cancellation")}
                  </button>
                  <button type="button" onClick={() => setConfirm(false)}>
                    {say("保留任务", "Keep task")}
                  </button>
                </>
              ))}
          </>
        )}
        <button type="button" onClick={() => open(job.id)}>
          {trouble
            ? say("查看失败步骤并修复", "Inspect failed step")
            : say("查看分工和依据", "Steps and sources")}
          <ArrowUpRight size={14} />
        </button>
      </div>
    </section>
  );
}
