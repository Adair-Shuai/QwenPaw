import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleAlert,
  Eye,
  GitFork,
  LoaderCircle,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import {
  reviewApi,
  type ReviewProgress,
  type ReviewStatus,
} from "../../api/modules/reviews";
import type { UnoOverview } from "../../api/modules/uno";
import { statusLabel } from "./ReviewDesk";
import { TaskShelf, type Tasks } from "./TaskShelf";
import { statuses } from "./MissionText";
import { failure, timestamp, useUnoLanguage, type ReviewPair } from "./text";
import css from "./board.module.less";

type Filter = "all" | "attention" | "running" | "completed" | "archived";
const icons = {
  planned: CircleDashed,
  running: LoaderCircle,
  failed: CircleAlert,
  partial: CircleAlert,
  completed: CircleCheck,
};
function category(status: ReviewStatus) {
  return status === "running" || status === "completed" ? status : "attention";
}

export function useReviewBoard(
  enabled: boolean,
  current: () => boolean,
  invalidate: (error: unknown) => boolean,
  acceptRevision: (revision: string) => boolean,
  revision?: string,
) {
  const [rows, setRows] = useState<ReviewProgress[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [verification, setVerification] = useState(0);
  const active = useRef<AbortController>();
  const refresh = useCallback(
    async (recheck = true) => {
      if (!enabled || active.current || !current()) return;
      const controller = new AbortController();
      active.current = controller;
      setBusy(true);
      try {
        const data = await reviewApi.board(controller.signal);
        if (
          controller.signal.aborted ||
          !current() ||
          !acceptRevision(data.scope_revision)
        )
          return;
        setRows(data.reviews);
        if (recheck) setVerification((n) => n + 1);
        setError(undefined);
      } catch (cause) {
        if (controller.signal.aborted || !current() || invalidate(cause))
          return;
        setError(cause);
        setRows([]);
      } finally {
        if (active.current === controller) {
          active.current = undefined;
          setBusy(false);
        }
      }
    },
    [enabled, current, invalidate, acceptRevision],
  );
  useEffect(() => {
    if (enabled) void refresh();
    else setRows([]);
    return () => {
      active.current?.abort();
      active.current = undefined;
    };
  }, [enabled, refresh, revision]);
  const counts = useMemo(() => {
    const totals = {
      all: 0,
      attention: 0,
      running: 0,
      completed: 0,
      archived: 0,
    };
    for (const row of rows) {
      if (row.archived) totals.archived++;
      else {
        totals.all++;
        totals[category(row.status)]++;
      }
    }
    return totals;
  }, [rows]);
  useEffect(() => {
    if (!enabled) return;
    const visible = () => {
      if (document.visibilityState !== "hidden") void refresh();
    };
    // Running assignments need prompt receipts. Idle boards refresh on
    // returning to the page, never by repeatedly querying source excerpts.
    const timer = counts.running
      ? window.setInterval(() => {
          if (document.visibilityState !== "hidden") void refresh(false);
        }, 4000)
      : undefined;
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [enabled, counts.running, refresh]);
  return { rows, counts, error, busy, refresh, verification };
}

type Board = ReturnType<typeof useReviewBoard>;
type Select = (id: string) => void;

export function ReviewStrip({
  board,
  open,
  recent,
  select,
}: {
  board: Board;
  open: () => void;
  recent: string[];
  select: Select;
}) {
  const { say } = useUnoLanguage();
  const { rows, counts } = board;
  const pair = rows.filter((row) => !row.archived && recent.includes(row.id));
  if (!pair.length && !counts.running && !counts.attention) return null;
  return (
    <div className={css.strip} aria-live="polite">
      {pair.length ? (
        pair.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => select(r.id)}
            data-status={r.status}
          >
            <Indicator status={r.status} />
            <strong>{r.topic}</strong>
            <span>{say(...statusLabel[r.status])}</span>
          </button>
        ))
      ) : (
        <button type="button" onClick={open}>
          <GitFork size={14} />
          {say("复核进度", "Reviews")}
          {!!counts.attention && (
            <span>
              {say("待处理 ", "Needs attention ")}
              {counts.attention}
            </span>
          )}
          {!!counts.running && (
            <span>
              {say("进行中 ", "Running ")}
              {counts.running}
            </span>
          )}
          <ChevronRight size={14} />
        </button>
      )}
    </div>
  );
}

function Indicator({ status }: { status: ReviewStatus }) {
  const Icon = icons[status];
  return <Icon size={15} aria-hidden data-icon={status} />;
}

type Project = {
  topic: string;
  watched: boolean;
  updates: number;
  rows: ReviewProgress[];
};

function projectGroups(
  overview: UnoOverview,
  rows: ReviewProgress[],
  filter: Filter,
  search: string,
) {
  const key = (topic: string) =>
    topic.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
  const groups = new Map<string, Project>();
  const group = (topic: string) => {
    const id = key(topic);
    if (!groups.has(id))
      groups.set(id, { topic, watched: false, updates: 0, rows: [] });
    return groups.get(id)!;
  };
  const query = key(search);
  for (const topic of overview.watch_topics || []) group(topic).watched = true;
  for (const row of rows) {
    if (
      filter === "archived"
        ? !row.archived
        : row.archived || (filter !== "all" && category(row.status) !== filter)
    )
      continue;
    if (
      query &&
      !key(row.topic).includes(query) &&
      !key(row.goal).includes(query)
    )
      continue;
    group(row.topic).rows.push(row);
  }
  for (const item of overview.attention) {
    if (item.topic && groups.has(key(item.topic))) group(item.topic).updates++;
  }
  const rank = (p: Project) =>
    p.rows.some((r) => category(r.status) === "attention")
      ? 0
      : p.rows.some((r) => r.status === "running")
      ? 1
      : p.updates
      ? 2
      : 3;
  return Array.from(groups.values())
    .filter(
      (p) =>
        p.rows.length || (filter === "all" && key(p.topic).includes(query)),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (b.rows[0]?.created_at || 0) - (a.rows[0]?.created_at || 0),
    );
}

export function WorkBoard({
  missions,
  board,
  overview,
  select,
  research,
  plan,
  startPair,
  report,
  close,
}: {
  missions?: {
    tasks: Tasks;
    select: Select;
    create: () => void;
    focus: boolean;
    conversationTask?: string;
  };
  board: Board;
  overview: UnoOverview;
  select: Select;
  research?: (topic: string) => void;
  plan: (topic: string) => void;
  startPair: (pair?: ReviewPair) => void;
  report: (ids: string[]) => void;
  close: () => void;
}) {
  const { say } = useUnoLanguage();
  const { rows, counts, error, busy, refresh } = board;
  const [filter, setFilter] = useState<Filter>("all");
  const [taskView, setTaskView] = useState(!!missions?.focus);
  const currentTask =
    missions &&
    !missions.tasks.error &&
    missions.tasks.rows.find(
      (row) => !row.archived && row.id === missions.conversationTask,
    );
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<ReviewProgress[]>([]);
  // A refresh can retire a plan, even if its project and question still exist.
  const selected = selection.filter((prev) =>
    rows.some(
      (r) =>
        r.id === prev.id &&
        !r.archived &&
        r.status === prev.status &&
        r.topic === prev.topic &&
        r.goal === prev.goal &&
        r.attempts?.join() === prev.attempts?.join(),
    ),
  );
  useEffect(() => {
    if (selection.length !== selected.length) setSelection(selected);
  }, [selection, selected]);
  const planning = selected[0]?.status === "planned";
  function useSelected() {
    const [a, b] = selected;
    if (!a || !b || busy) return;
    if (planning) startPair([a, b]);
    else report([a.id, b.id]);
    setSelection([]);
  }
  const projects = useMemo(
    () => projectGroups(overview, rows, filter, query),
    [overview, rows, filter, query],
  );
  const filters = {
    all: say("全部", "All"),
    attention: say("待处理", "Action"),
    running: say("进行中", "Running"),
    completed: say("已完成", "Done"),
    archived: say("归档", "Archived"),
  };
  const title = say("事项工作台", "Work board");
  const refreshTitle = taskView
    ? say("刷新任务列表", "Refresh missions")
    : say("刷新复核进度", "Refresh review progress");
  function task(row: ReviewProgress) {
    const status = say(...statusLabel[row.status]);
    const planned = row.status === "planned";
    const checked = selected.some((item) => item.id === row.id);
    const label =
      (planned
        ? say("选择复核 · ", "Select review · ")
        : say("选择汇报 · ", "Select report · ")) + row.topic;
    return (
      <li key={row.id} className={css.row} data-checked={checked || undefined}>
        {!row.archived &&
          row.status !== "running" &&
          (planned || row.attempts) && (
            <label
              title={
                planned
                  ? say(
                      "选两项待确认分工一起复核",
                      "Select two plans to review together",
                    )
                  : say(
                      "选两份结果在对话中查看",
                      "Select two results to view in chat",
                    )
              }
            >
              <input
                type="checkbox"
                checked={checked}
                aria-label={label}
                aria-describedby={"uno-goal-" + row.id}
                disabled={
                  !checked &&
                  (selected.length >= 2 ||
                    (selected.length > 0 && planned !== planning))
                }
                onChange={() =>
                  setSelection(
                    checked
                      ? selected.filter((item) => item.id !== row.id)
                      : [...selected, row],
                  )
                }
              />
            </label>
          )}
        <button
          type="button"
          data-status={row.status}
          className={css.task}
          aria-describedby={"uno-goal-" + row.id}
          onClick={() => select(row.id)}
          aria-label={
            say("打开复核 · ", "Open review · ") + row.topic + " · " + status
          }
        >
          <Indicator status={row.status} />
          <span>
            <span className={css.goal} id={"uno-goal-" + row.id}>
              {row.goal ||
                say("核对项目记录与条件", "Check records and conditions")}
            </span>
            <small>
              {status}
              {row.status !== "planned" &&
                " · " +
                  row.completed +
                  "/" +
                  row.total +
                  say(" 已交回", " returned")}
              {" · "}
              {timestamp(row.created_at, say)}
            </small>
          </span>
          <ChevronRight size={14} aria-hidden />
        </button>
      </li>
    );
  }
  return (
    <aside className={css.board} aria-label={title}>
      <div className={css.toolbar}>
        <div className={css.heading}>
          <h2>{title}</h2>
          <button
            type="button"
            onClick={() =>
              taskView ? void missions?.tasks.refresh() : void refresh()
            }
            disabled={!taskView && busy}
            title={refreshTitle}
            aria-label={refreshTitle}
          >
            <RefreshCw size={15} />
          </button>
          <button
            type="button"
            onClick={close}
            aria-label={say("收起事项工作台", "Close work board")}
          >
            <X size={17} />
          </button>
        </div>
        {missions && (
          <div
            className={css.sections}
            role="group"
            aria-label={say("事项分类", "Work categories")}
          >
            <button
              type="button"
              aria-pressed={!taskView}
              onClick={() => setTaskView(false)}
            >
              {say("项目与复核", "Projects")}
            </button>
            <button
              type="button"
              aria-pressed={taskView}
              onClick={() => setTaskView(true)}
            >
              {say("多步任务", "Missions")}
              {missions.tasks.live ? " · " + missions.tasks.live : ""}
            </button>
          </div>
        )}
        {!taskView && currentTask && missions && (
          <button
            type="button"
            className={css.conversationTask}
            onClick={() => missions.select(currentTask.id)}
            title={currentTask.goal}
          >
            <span>
              <strong>{say("本轮任务", "Current task")}</strong>
              {currentTask.needs_input
                ? say("等待补充", "Waiting for input")
                : currentTask.requires_review
                ? say("等待核对", "Awaiting review")
                : say(...statuses[currentTask.status])}
              {" · "}
              {currentTask.completed}/{currentTask.total}
              <ArrowUpRight size={14} />
            </span>
            <span>{currentTask.goal}</span>
            <progress
              aria-label={say("本轮任务进度", "Current task progress")}
              value={currentTask.completed}
              max={currentTask.total}
            />
          </button>
        )}
        {!taskView && (
          <>
            <button
              type="button"
              className={css.create}
              onClick={() => startPair()}
            >
              <GitFork size={16} />
              {say("新建并行复核", "New parallel review")}
            </button>
            <div
              className={css.filters}
              role="group"
              aria-label={say("复核状态", "Review status")}
              hidden={Boolean(currentTask && !rows.length && filter === "all")}
            >
              {(Object.keys(filters) as Filter[])
                .filter(
                  (f) => f !== "archived" || counts.archived || filter === f,
                )
                .map((f) => (
                  <button
                    type="button"
                    key={f}
                    aria-pressed={f === filter}
                    onClick={() => {
                      setFilter(f);
                      if (f === "archived") setSelection([]);
                    }}
                  >
                    {filters[f]} <span>{counts[f]}</span>
                  </button>
                ))}
            </div>
            {selected.length > 0 && (
              <div className={css.selection}>
                <span role="status">
                  {say("已选 ", "Selected ")}
                  {selected.length}/2
                </span>
                <button
                  type="button"
                  onClick={useSelected}
                  disabled={busy || selected.length !== 2}
                >
                  {planning
                    ? say("核对所选分工", "Check selected plans")
                    : say("查看所选汇报", "View reports")}
                </button>
                <button
                  type="button"
                  onClick={() => setSelection([])}
                  aria-label={say("清空选择", "Clear selection")}
                >
                  <X size={15} />
                </button>
              </div>
            )}
            {(rows.length > 2 ||
              query ||
              (overview.watch_topics?.length || 0) > 2) && (
              <label className={css.search}>
                <Search size={15} aria-hidden />
                <input
                  aria-label={say("搜索事项", "Search items")}
                  placeholder={say(
                    "搜索项目或问题",
                    "Find a project or question",
                  )}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  type="search"
                />
              </label>
            )}
          </>
        )}
      </div>
      {taskView && missions ? (
        <TaskShelf
          tasks={missions.tasks}
          select={missions.select}
          create={missions.create}
        />
      ) : (
        <div className={css.list}>
          {!!error && (
            <p role="alert">
              {failure(error, say)}
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={busy}
              >
                {say("重读复核进度", "Reload progress")}
              </button>
            </p>
          )}
          {!projects.length && !error && (
            <div className={css.empty}>
              {busy ? (
                say("正在读取事项…", "Loading items…")
              ) : filter !== "all" || query ? (
                say("没有匹配的事项", "No matching items")
              ) : (
                <>
                  <strong>
                    {say("在这里跟进项目", "Keep track of projects")}
                  </strong>
                  <p>
                    {say(
                      "关注的项目和专家复核会按主题汇集在这里。试着发给 Uno 一句话。",
                      "Followed projects and expert reviews appear here by topic. Try asking Uno.",
                    )}
                  </p>
                  <p>
                    {say(
                      "并行复核「青山项目」和「北岸项目」",
                      "Review «Hillside» and «North Shore»",
                    )}
                  </p>
                </>
              )}
            </div>
          )}
          {projects.map((p) => (
            <section key={p.topic} className={css.project}>
              <div className={css.heading}>
                <h3>{p.topic}</h3>
                {p.watched && (
                  <span>
                    <Eye size={13} />
                    {overview.proactive
                      ? say("关注中", "Watching")
                      : say("已暂停", "Paused")}
                  </span>
                )}
              </div>
              {!!p.updates && (
                <p>
                  {say(
                    "工作简报中有 " + p.updates + " 条更新",
                    p.updates + " updates in the briefing",
                  )}
                </p>
              )}
              <ul>{p.rows.slice(0, 2).map(task)}</ul>
              {p.rows.length > 2 && (
                <details>
                  <summary>
                    {say("更多复核 · ", "More reviews · ")}
                    {p.rows.length - 2}
                  </summary>
                  <ul>{p.rows.slice(2).map(task)}</ul>
                </details>
              )}
              {filter !== "archived" && (
                <div className={css.projectActions}>
                  {!/[「」«»]/.test(p.topic) && (
                    <button
                      type="button"
                      disabled={!research}
                      onClick={() => research?.(p.topic)}
                    >
                      {say("本地调研", "Research locally")}
                      <ArrowUpRight size={13} />
                    </button>
                  )}
                  <button type="button" onClick={() => plan(p.topic)}>
                    {say("新复核", "New review")}
                  </button>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </aside>
  );
}
