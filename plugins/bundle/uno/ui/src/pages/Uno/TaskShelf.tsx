import React, { useEffect, useState, useRef, useCallback } from "react";
import { ArrowUpRight, CalendarClock, ListChecks, X } from "lucide-react";
import {
  missionApi,
  type Mission,
  type MissionRow,
  type MissionFormat,
} from "../../api/modules/missions";
import { hostFetch } from "../../core/runtime";
import { request, ApiError } from "../../api/request";
import { failure, timestamp, useUnoLanguage } from "./text";
import { scheduleDraft, type ReportRequest } from "./intent";
import css from "./taskShelf.module.less";
import board from "./board.module.less";

type Guard = {
  current: () => boolean;
  invalidate: (e: unknown) => boolean;
  acceptRevision: (revision: string) => boolean;
};
type Select = (id: string) => void;
const labels: Record<MissionRow["status"], [string, string]> = {
  queued: ["排队中", "Queued"],
  running: ["执行中", "Running"],
  paused: ["已暂停", "Paused"],
  failed: ["需处理", "Needs attention"],
  completed: ["已完成", "Completed"],
  cancelled: ["已取消", "Cancelled"],
};
const running = (r: MissionRow) =>
  r.status === "running" || r.status === "queued";
export function useMissions(
  enabled: boolean,
  current: Guard["current"],
  invalidate: Guard["invalidate"],
  acceptRevision: Guard["acceptRevision"],
) {
  const [rows, setRows] = useState<MissionRow[]>([]);
  const [error, setError] = useState<unknown>();
  const [epoch, bump] = useState(0);
  const active = useRef<AbortController>();
  const refresh = useCallback(
    async (recheck = true) => {
      if (!enabled || active.current || !current()) return;
      const reader = new AbortController();
      active.current = reader;
      try {
        const next = await missionApi.list(reader.signal);
        if (
          reader.signal.aborted ||
          !current() ||
          !acceptRevision(next.scope_revision)
        )
          return;
        setRows(next.missions);
        setError(undefined);
        if (recheck) bump((n) => n + 1);
      } catch (e) {
        if (reader.signal.aborted || !current() || invalidate(e)) return;
        setRows([]);
        setError(e);
      } finally {
        if (active.current === reader) active.current = undefined;
      }
    },
    [enabled, current, invalidate, acceptRevision],
  );
  const live = rows.filter((r) => !r.archived && running(r)).length;
  useEffect(() => {
    if (!enabled) {
      setRows([]);
      return;
    }
    void refresh();
    const visible = () => {
      if (document.visibilityState !== "hidden") void refresh();
    };
    document.addEventListener("visibilitychange", visible);
    return () => {
      document.removeEventListener("visibilitychange", visible);
      active.current?.abort();
      active.current = undefined;
    };
  }, [enabled, refresh]);
  useEffect(() => {
    if (!enabled) return;
    // A later scheduled run can appear while the Console stays open.
    const timer = window.setInterval(
      () => {
        if (document.visibilityState !== "hidden") void refresh(false);
      },
      live ? 3000 : 60000,
    );
    return () => window.clearInterval(timer);
  }, [enabled, live, refresh]);
  return { rows, live, error, refresh, epoch };
}

export type Tasks = ReturnType<typeof useMissions>;
export function TaskShelf({
  tasks,
  create,
  select,
}: {
  tasks: Tasks;
  create: () => void;
  select: Select;
}) {
  const { say } = useUnoLanguage();
  const [filter, setFilter] = useState<
    "all" | "live" | "action" | "archive" | "scheduled"
  >("all");
  const [query, setQuery] = useState("");
  const { rows, error } = tasks;
  const options = {
    all: say("全部", "All"),
    live: say("执行中", "Live"),
    scheduled: say("定时", "Scheduled"),
    action: say("待处理", "Action"),
    archive: say("归档", "Archive"),
  };
  const visible = rows
    .filter(
      (r) =>
        (filter === "archive"
          ? r.archived
          : !r.archived &&
            (filter === "all" ||
              (filter === "scheduled"
                ? !!r.next_run || !!r.schedule_code
                : filter === "live"
                ? running(r)
                : r.status === "failed" ||
                  r.status === "paused" ||
                  !!r.requires_review ||
                  !!r.schedule_code))) &&
        r.goal.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(running(b)) - Number(running(a)) || b.updated_at - a.updated_at,
    );
  return (
    <>
      <div className={css.tools}>
        <button type="button" className={board.create} onClick={create}>
          <ListChecks size={16} />
          {say("新建多步任务", "New mission")}
        </button>
        <div className={board.filters}>
          {(Object.keys(options) as Array<keyof typeof options>).map((k) => (
            <button
              type="button"
              key={k}
              aria-pressed={filter === k}
              onClick={() => setFilter(k)}
            >
              {options[k]}
            </button>
          ))}
        </div>
        {(rows.length > 2 || query) && (
          <label className={board.search}>
            <input
              aria-label={say("搜索任务", "Search missions")}
              type="search"
              value={query}
              placeholder={say("按目标搜索", "Search by goal")}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
        )}
      </div>
      <div className={board.list}>
        {!!error && (
          <p role="alert">
            {failure(error, say)}
            <button type="button" onClick={() => void tasks.refresh()}>
              {say("重新读取", "Read again")}
            </button>
          </p>
        )}
        {!error && !visible.length && (
          <p className={board.empty}>
            {rows.length
              ? say("没有匹配的任务", "No matching missions")
              : say(
                  "把目标交给 Uno，在这里跟进调研、专家分析和交付进度。",
                  "Give Uno a goal to track research, expert analysis and deliverables here.",
                )}
          </p>
        )}
        {visible.map((r) => (
          <button
            type="button"
            key={r.id}
            className={css.row}
            onClick={() => select(r.id)}
            data-state={r.status}
          >
            <strong>{r.goal}</strong>
            <progress max={r.total} value={r.completed} />
            <span>
              <b>
                {r.needs_input
                  ? say("等待补充", "Waiting for input")
                  : r.requires_review
                  ? say("已执行，待核对", "Run finished, review needed")
                  : say(...labels[r.status])}{" "}
                · {r.completed}/{r.total}
              </b>
              <small>{timestamp(r.updated_at, say)}</small>
            </span>
            {r.next_run && (
              <span>
                <CalendarClock size={14} />
                {say("下次运行 ", "Next ")}
                {new Date(r.next_run * 1000).toLocaleString()}
              </span>
            )}
            {r.schedule_code && (
              <span>
                {say("定时已停止，请核对", "Schedule stopped. Check settings.")}
              </span>
            )}
          </button>
        ))}
      </div>
    </>
  );
}

export function TaskPulse({
  tasks,
  select,
  focused,
}: {
  tasks: Tasks;
  select: Select;
  focused?: MissionRow;
}) {
  const { say } = useUnoLanguage();
  const unseen = tasks.rows.filter((r) => !r.archived && r.id !== focused?.id);
  const next =
    unseen.find(
      (r) =>
        r.status === "failed" ||
        r.status === "paused" ||
        r.schedule_code ||
        r.requires_review,
    ) || unseen.find((r) => running(r));
  if (tasks.error)
    return (
      <div className={board.strip}>
        <button type="button" onClick={() => void tasks.refresh()}>
          {say("任务进度未更新，点此重读", "Mission update failed. Reload")}
        </button>
      </div>
    );
  if (!next) return null;
  return (
    <div className={board.strip} aria-live="polite">
      <button type="button" onClick={() => select(next.id)}>
        <ListChecks size={14} />
        <strong>{next.goal}</strong>
        <span>
          {next.schedule_code
            ? say("定时已停止", "Schedule stopped")
            : next.needs_input
            ? say("等待补充", "Waiting for input")
            : next.requires_review
            ? say("待核对", "Review needed")
            : say(...labels[next.status])}{" "}
          · {next.completed}/{next.total}
        </span>
        <ArrowUpRight size={13} />
      </button>
    </div>
  );
}

export function TaskReport({
  reportKey,
  verified,
  row,
  select,
  close,
  current,
  invalidate,
  acceptRevision,
}: Guard & {
  row: MissionRow;
  select: Select;
  close: () => void;
  reportKey: string;
  verified: (value?: string) => void;
}) {
  const { say } = useUnoLanguage();
  const [job, setJob] = useState<Mission>();
  const [error, setError] = useState<unknown>();
  const [read, retry] = useState(0);
  const { id, version, status } = row;
  useEffect(() => {
    if (!current() || (status !== "completed" && !row.needs_input)) return;
    const ctrl = new AbortController();
    void missionApi
      .get(id, ctrl.signal)
      .then((r) => {
        if (
          !current() ||
          ctrl.signal.aborted ||
          !acceptRevision(r.scope_revision)
        )
          return;
        if (
          r.version !== version ||
          r.archived ||
          r.status !== status ||
          !!r.needs_input !== !!row.needs_input
        )
          throw new ApiError(409, "Mission changed");
        setJob(r);
        if (
          r.status === "completed" &&
          r.steps.some((s) => s.output.trim()) &&
          !r.steps.some((s) => s.code === "UNO_MISSION_SOURCE_CHANGED")
        )
          verified(reportKey);
      })
      .catch((e) => {
        if (current() && !ctrl.signal.aborted && !invalidate(e)) setError(e);
      });
    return () => {
      ctrl.abort();
      verified(undefined);
    };
  }, [
    id,
    reportKey,
    verified,
    status,
    version,
    row.needs_input,
    read,
    current,
    invalidate,
    acceptRevision,
  ]);
  const steps = job?.steps || [];
  const last = (kind: string) =>
    steps
      .slice()
      .reverse()
      .find((s) => s.kind === kind);
  const main = job?.autonomy
    ? steps[job.autonomy.delivery - 1]
    : last("synthesize") || last("write") || last("research");
  const check = last("check");
  return (
    <section
      className={css.report}
      aria-label={say("任务汇报", "Mission report")}
    >
      <div className={board.heading}>
        <ListChecks size={18} />
        <h2>{say("任务汇报", "Mission report")}</h2>
        <span role="status">
          {row.needs_input
            ? say("等待补充", "Waiting for input")
            : row.requires_review
            ? say("已执行，待核对", "Run finished, review needed")
            : say(...labels[status])}{" "}
          · {row.completed}/{row.total}
        </span>
        <button
          type="button"
          onClick={close}
          aria-label={say("收起任务汇报", "Dismiss mission report")}
        >
          <X size={16} />
        </button>
      </div>
      <h3>{row.goal}</h3>
      {running(row) && <progress max={row.total} value={row.completed} />}
      {status === "failed" && (
        <p>
          {say(
            "有步骤未完成，请查看原因并单独重试。",
            "Check the failed steps and retry them individually.",
          )}
        </p>
      )}
      {!!error && (
        <p role="alert">
          {failure(error, say)}{" "}
          <button
            type="button"
            onClick={() => {
              setError(undefined);
              retry((n) => n + 1);
            }}
          >
            {say("重读任务汇报", "Reload report")}
          </button>
        </p>
      )}
      {steps.some((s) => s.code === "UNO_MISSION_SOURCE_CHANGED") && (
        <p role="alert">
          {say(
            "原文已变化，相关结果已隐藏。请重新安排调研。",
            "Sources changed. Affected results were hidden. Run new research.",
          )}
        </p>
      )}
      {job?.autonomy?.kept && (
        <p>
          {say("已保留当前稿，仍有待核对项。", "Draft kept with open issues.")}
        </p>
      )}
      {main?.output && (
        <p>
          {main.output.slice(0, 650)}
          {main.output.length > 650 ? "…" : ""}
        </p>
      )}
      {check?.output && (
        <div className={css.verdict}>
          <b>
            {row.needs_input
              ? say("需要你决定", "Your input needed")
              : job?.autonomy
              ? say("目标复查", "Progress review")
              : check.assessment === "changes_requested"
              ? say(
                  "验收建议修改，待人工核对",
                  "Changes requested, review needed",
                )
              : check.assessment === "unverified"
              ? say("验收意见待人工核对", "Assessment needs review")
              : say("验收意见", "Assessment")}
          </b>
          <p>
            {check.output.slice(0, 350)}
            {check.output.length > 350 ? "…" : ""}
          </p>
        </div>
      )}
      <button type="button" onClick={() => select(row.id)}>
        {row.needs_input
          ? say("补充并继续", "Guide next revision")
          : status === "completed"
          ? say("查看交付与原文", "View deliverables and sources")
          : say("查看任务详情", "View mission")}
        <ArrowUpRight size={15} />
      </button>
    </section>
  );
}

export async function downloadMission(
  job: Mission,
  format: MissionFormat,
  guard: Guard,
  signal: AbortSignal,
) {
  const response = await hostFetch(
    "/uno/missions/" + job.id + "/export/" + format + "?version=" + job.version,
    { cache: "no-store", signal },
  );
  if (!response.ok)
    throw new ApiError(
      response.status,
      "Export failed",
      (await response.json().catch(() => null))?.detail?.reason,
    );
  const data = await response.blob();
  if (
    signal.aborted ||
    !guard.current() ||
    !guard.acceptRevision(response.headers.get("x-uno-scope") || "")
  )
    return;
  if (
    response.headers.get("x-uno-job") !== job.id ||
    response.headers.get("x-uno-version") !== String(job.version) ||
    response.headers.get("x-uno-scope") !== job.scope_revision ||
    !data.size
  )
    throw new ApiError(409, "Export changed", "UNO_MISSION_STALE");
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  try {
    a.download = "Uno-" + job.id.slice(0, 8) + "." + format;
    a.href = url;
    document.body.appendChild(a);
    a.click();
  } finally {
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

type Repeat = "off" | "once" | "daily" | "weekly";
interface Schedule {
  id: string;
  frequency: Repeat;
  at: number | null;
  version: number;
  scope_revision: string;
  last_id: string | null;
  code?: string | null;
}
export function TaskExtras({
  requested,
  job,
  reuse,
  select,
  current,
  invalidate,
  acceptRevision,
}: Guard & {
  job: Mission;
  reuse: () => void;
  select: Select;
  requested?: ReportRequest;
}) {
  const { say } = useUnoLanguage();
  const stale =
    requested &&
    (requested.version !== job.version ||
      job.archived ||
      job.steps.some((s) => s.code === "UNO_MISSION_SOURCE_CHANGED"));
  const [draft] = useState(() =>
    !stale && requested?.action === "schedule"
      ? scheduleDraft(requested.text)
      : undefined,
  );
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (requested && requested.action !== "details") {
      panel.current?.focus({ preventScroll: true });
      panel.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [requested]);
  const [receipt, setReceipt] = useState<Schedule>();
  const [open, setOpen] = useState(!!draft);
  const [when, setWhen] = useState(draft?.when ?? "");
  const [mode, setMode] = useState<Repeat>(draft?.mode ?? "once");
  const [allow, setAllow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);
  const active = useRef<AbortController>();
  const model = job.steps.some((s) => s.kind !== "research");
  const url = "/uno/missions/" + job.id + "/schedule";
  const schedulable =
    job.status === "completed" &&
    !job.steps.some((step) => step.code === "UNO_MISSION_SOURCE_CHANGED") &&
    !job.autonomy &&
    !job.steps.some((step) => step.kind === "dispatch");
  const at = Math.floor(new Date(when).getTime() / 1000);
  const load = async (change?: Repeat) => {
    if (!current() || active.current) return;
    const ctrl = new AbortController();
    active.current = ctrl;
    const ok = () => !ctrl.signal.aborted && current();
    const matches = (saved: Schedule) =>
      saved?.id === job.id &&
      saved.scope_revision === job.scope_revision &&
      Number.isSafeInteger(saved.version);
    setBusy(true);
    setError(false);
    setNotice("");
    let refused = false;
    try {
      if (change && receipt) {
        try {
          const saved = await request<Schedule>(url, {
            method: "POST",
            signal: ctrl.signal,
            retries: 0,
            body: JSON.stringify({
              version: receipt.version,
              job_version: job.version,
              scope_revision: job.scope_revision,
              frequency: change,
              at: change === "off" ? null : at,
              allow_model: allow,
            }),
          });
          if (!ok() || !acceptRevision(saved.scope_revision)) return;
          refused = !matches(saved);
        } catch (e) {
          if (!ok() || invalidate(e)) return;
          refused = e instanceof ApiError && e.status < 500;
        }
      }
      const fresh = await request<Schedule>(url, { signal: ctrl.signal });
      if (!ok() || !acceptRevision(fresh.scope_revision)) return;
      if (!matches(fresh)) throw new Error("Invalid schedule");
      setReceipt(fresh);
      if (change) {
        const verified =
          !refused &&
          change === fresh.frequency &&
          (change === "off" || fresh.at === at);
        setNotice(
          verified
            ? say("已核实最新安排。", "Schedule verified.")
            : say(
                "未能按原要求保存，请核对最新安排、运行时间与专家模型。",
                "Check the current schedule, time and expert models before saving again.",
              ),
        );
        setAllow(false);
      }
    } catch (e) {
      if (ok() && !invalidate(e)) {
        setError(true);
        setReceipt(undefined);
      }
    } finally {
      if (ok()) setBusy(false);
      if (active.current === ctrl) active.current = undefined;
    }
  };
  useEffect(() => {
    if (schedulable) void load();
    return () => {
      active.current?.abort();
      active.current = undefined;
    };
  }, [job.id, job.status, job.version, schedulable]);
  const frequency = {
    once: say("仅一次", "Once"),
    daily: say("每天", "Every day"),
    weekly: say("每周", "Every week"),
    off: say("未启用", "Off"),
  };
  return (
    <div className={css.extras} ref={panel} tabIndex={-1}>
      {stale ? (
        <p role="alert">
          {say(
            "任务已变化，请核实最新记录后再安排。",
            "The mission changed. Verify the latest record before planning.",
          )}
        </p>
      ) : (
        requested &&
        requested.action !== "details" && (
          <>
            <p>{requested.text}</p>
            <p role="status">
              {requested.action === "reuse"
                ? say(
                    "可沿用原分工拟一份新草稿。请在草稿中调整目标和步骤，再单独确认。",
                    "Reuse this plan to create a draft. Edit the goal and steps before confirming.",
                  )
                : !schedulable
                ? say(
                    "仅已完成且不含工具和自主推进的任务可定时运行。",
                    "Only completed missions without tools or adaptive runs can be scheduled.",
                  )
                : say(
                    "按原任务分工定时运行，不会自动采用对话中的改稿。请核对频率和首次执行时间，确认前不生效。",
                    "This schedule repeats the original plan. Edits in chat are excluded. Verify the first run and frequency before confirming.",
                  )}
            </p>
          </>
        )
      )}
      <div className={css.commands}>
        <button type="button" onClick={reuse}>
          {say("沿用分工再安排", "Reuse this plan")}
        </button>
        {schedulable && (
          <button
            type="button"
            onClick={() => {
              setOpen(!open);
              if (!open) void load();
            }}
            aria-expanded={open}
          >
            <CalendarClock size={16} />
            {say("定时运行", "Schedule")}
            {receipt?.at
              ? " · " + new Date(receipt.at * 1000).toLocaleString()
              : ""}
          </button>
        )}
      </div>
      {receipt?.code && (
        <p role="alert">
          {say(
            "定时运行已停止。请检查上次结果、任务状态和当前专家范围，重新设置后生效。",
            "Schedule stopped. Check the last run, mission status and expert access before scheduling again.",
          )}
        </p>
      )}
      {open && schedulable && (
        <div className={css.schedule}>
          {error && (
            <p role="alert">
              {say("无法核实定时状态。", "Could not verify schedule. ")}
              <button type="button" onClick={() => void load()}>
                {say("重新核实", "Read again")}
              </button>
            </p>
          )}
          {receipt && (
            <>
              <p>
                {say("当前安排", "Schedule")} · {frequency[receipt.frequency]}{" "}
                {receipt.at ? new Date(receipt.at * 1000).toLocaleString() : ""}
              </p>
              <div className={css.commands}>
                {receipt.last_id && (
                  <button
                    type="button"
                    onClick={() => select(receipt.last_id!)}
                  >
                    {say("查看上次执行", "Last run")}
                  </button>
                )}
                {receipt.at && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void load("off")}
                  >
                    {say("停止定时运行", "Turn off schedule")}
                  </button>
                )}
              </div>
              {!job.archived && (
                <>
                  <div className={css.commands}>
                    <input
                      type="datetime-local"
                      disabled={busy}
                      value={when}
                      aria-label={say("首次执行时间", "First run")}
                      onChange={(e) => {
                        setAllow(false);
                        setWhen(e.target.value);
                      }}
                    />
                    <select
                      aria-label={say("运行频率", "Repeat")}
                      disabled={busy}
                      value={mode}
                      onChange={(e) => {
                        setAllow(false);
                        setMode(e.target.value as Repeat);
                      }}
                    >
                      {(["once", "daily", "weekly"] as const).map((k) => (
                        <option key={k} value={k}>
                          {frequency[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p>
                    {say(
                      "按本机时间设置，按 24 小时或 7 天间隔重复。宿主在线时执行，错过多次仅补一次。归档原任务后不再运行。",
                      "Uses local time and fixed 24-hour or 7-day intervals. Keep the host online. Missed runs coalesce into one. Archiving stops future runs.",
                    )}
                  </p>
                  {model && (
                    <label>
                      <input
                        type="checkbox"
                        checked={allow}
                        onChange={(e) => setAllow(e.target.checked)}
                      />
                      {say(
                        "允许每次按此分工向专家模型发送当次资料及所选上游结果，可能产生费用。",
                        "Allow each run to send its current materials and selected outputs to the expert models. Charges may apply.",
                      )}
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={
                      busy ||
                      !when ||
                      !(at > Date.now() / 1000) ||
                      (model && !allow)
                    }
                    onClick={() => void load(mode)}
                  >
                    {say("确认定时运行", "Confirm schedule")}
                  </button>
                </>
              )}
            </>
          )}
          {notice && <p role="status">{notice}</p>}
        </div>
      )}
    </div>
  );
}
