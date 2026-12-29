import React, { useCallback, useLayoutEffect, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  ChevronLeft,
  Download,
  Folder,
  FolderInput,
  FolderOpen,
  NotebookPen,
  PencilLine,
  Plus,
  RefreshCw,
  Search,
  Target,
} from "lucide-react";
import { ApiError } from "../../api/request";
import {
  missionApi,
  type MissionRow,
  type MissionFormat,
} from "../../api/modules/missions";
import {
  projectApi,
  type Project,
  type ProjectChanges,
  type ProjectList,
} from "../../api/modules/projects";
import { missionError, statuses } from "./MissionText";
import { downloadMission } from "./TaskShelf";
import { timestamp, useUnoLanguage, type Say } from "./text";
import styles from "./index.module.less";
import css from "./projects.module.less";

interface ProjectProps {
  dispatch?: (instruction: string) => void;
  id?: string;
  current: () => boolean;
  invalidate: (error: unknown) => boolean;
  acceptRevision: (revision: string) => boolean;
  select: (id: string) => void;
  back: () => void;
  openMission: (id: string) => void;
  plan: (goal: string, projectId: string) => void;
}
interface Library extends ProjectList {
  rows: Map<string, MissionRow>;
}
type Change = ProjectChanges | { mission: string; target: Project };
type Operation = "load" | "write" | "download";

function explain(error: unknown, say: Say) {
  if (error instanceof ApiError) {
    switch (error.reason) {
      case "UNO_PROJECT_STALE":
        return say(
          "事项已有变化，请核对最新内容后重试。",
          "The project changed. Check the latest details and try again.",
        );
      case "UNO_PROJECT_NOT_FOUND":
        return say(
          "当前账号下未找到这项记录。请返回事项库。",
          "Project unavailable for this account. Return to projects.",
        );
      case "UNO_PROJECT_ARCHIVED":
        return say(
          "事项已归档，恢复后可以继续编辑。",
          "Restore this archived project to edit it.",
        );
      case "UNO_PROJECT_NOTES_LIMIT":
        return say(
          "笔记超过 12,000 字，请缩短后重试。",
          "Shorten the notes to 12,000 characters and retry.",
        );
      case "UNO_PROJECT_INVALID_RECEIPT":
        return say(
          "无法核对事项记录，请刷新事项库。",
          "Could not verify the project records. Refresh projects.",
        );
    }
  }
  return missionError(error, say);
}

function history(project: Project, library: Library) {
  return project.mission_ids
    .flatMap((id) => library.rows.get(id) ?? [])
    .sort((a, b) => b.updated_at - a.updated_at);
}

function displayName(row: Project, projects: Project[]) {
  if (!projects.some((p) => p.id !== row.id && p.title === row.title))
    return row.title;
  return row.title + " · " + row.id.slice(0, 8) + " · " + row.topic;
}

function useLibrary({ current, invalidate, acceptRevision }: ProjectProps) {
  const { say } = useUnoLanguage();
  const [data, setData] = useState<Library>();
  const [busy, setBusy] = useState<Operation>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const active = useRef<AbortController>();
  const run = useCallback(
    async (
      op: Operation,
      task: (signal: AbortSignal) => Promise<void | false>,
    ) => {
      if (active.current || !current()) return false;
      const controller = new AbortController();
      active.current = controller;
      setBusy(op);
      setError(undefined);
      setNotice("");
      const valid = () => active.current === controller && current();
      try {
        const result = await task(controller.signal);
        return result !== false && valid() && !controller.signal.aborted;
      } catch (e) {
        if (!valid() || invalidate(e)) return false;
        if (
          e instanceof ApiError &&
          (e.reason === "UNO_PROJECT_SCOPE_CHANGED" ||
            e.reason === "UNO_MISSION_SCOPE_CHANGED")
        ) {
          setData(undefined);
          invalidate(new ApiError(409, "Scope changed", "UNO_SCOPE_CHANGED"));
          return false;
        }
        setError(e);
        return false;
      } finally {
        if (valid()) setBusy(undefined);
        if (active.current === controller) active.current = undefined;
      }
    },
    [current, invalidate],
  );
  const refresh = useCallback(
    () =>
      run("load", async (signal) => {
        const [projects, missions] = await Promise.all([
          projectApi.list(signal),
          missionApi.list(signal),
        ]);
        if (
          signal.aborted ||
          !current() ||
          !acceptRevision(projects.scope_revision) ||
          !acceptRevision(missions.scope_revision)
        )
          return;
        if (projects.scope_revision !== missions.scope_revision)
          throw new ApiError(409, "Scope changed", "UNO_SCOPE_CHANGED");
        setData({
          ...projects,
          rows: new Map(missions.missions.map((row) => [row.id, row])),
        });
        setUncertain(false);
      }),
    [acceptRevision, current, run],
  );
  useLayoutEffect(() => {
    void refresh();
    return () => {
      active.current?.abort();
      active.current = undefined;
    };
  }, [refresh]);

  function submit(source: Project, change: Change) {
    return run("write", async (signal) => {
      if (!data || uncertain) return false;
      const scope = data.scope_revision;
      let result: ProjectList;
      let cause: unknown;
      try {
        result = await ("mission" in change
          ? projectApi.move(
              source,
              scope,
              change.mission,
              change.target,
              signal,
            )
          : projectApi.update(source, scope, change, signal));
      } catch (e) {
        if (signal.aborted || !current() || invalidate(e)) return false;
        if (
          e instanceof ApiError &&
          (e.reason === "UNO_PROJECT_SCOPE_CHANGED" || e.status === 422)
        )
          throw e;
        // A lost response may follow a committed edit. Never replay a write.
        cause = e;
        setUncertain(true);
        result = await projectApi.list(signal);
      }
      if (
        signal.aborted ||
        !current() ||
        !acceptRevision(result.scope_revision)
      )
        return false;
      if (result.scope_revision !== scope)
        throw new ApiError(409, "Scope changed", "UNO_SCOPE_CHANGED");
      const saved = result.projects.find((p) => p.id === source.id);
      const matches =
        saved &&
        saved.version > source.version &&
        ("mission" in change
          ? result.projects.some(
              (p) =>
                p.id === change.target.id &&
                p.version > change.target.version &&
                p.mission_ids.includes(change.mission),
            )
          : Object.entries(change).every(
              ([key, value]) => saved[key as keyof Project] === value,
            ));
      setData({ ...result, rows: data.rows });
      setUncertain(false);
      if (!matches)
        throw cause ?? new ApiError(409, "Edit changed", "UNO_PROJECT_STALE");
      setNotice(
        "mission" in change
          ? say("已移至", "Moved to ") + change.target.title
          : change.archived === undefined
          ? say("修改已保存", "Changes saved")
          : change.archived
          ? say("事项已归档", "Project archived")
          : say("事项已恢复", "Project restored"),
      );
    });
  }

  function download(project: Project, row: MissionRow, format: MissionFormat) {
    return run("download", async (signal) => {
      if (!data) return;
      const [projects, job] = await Promise.all([
        projectApi.list(signal),
        missionApi.get(row.id, signal),
      ]);
      if (
        signal.aborted ||
        !current() ||
        !acceptRevision(projects.scope_revision) ||
        !acceptRevision(job.scope_revision)
      )
        return;
      if (
        projects.scope_revision !== data.scope_revision ||
        job.scope_revision !== data.scope_revision
      )
        throw new ApiError(409, "Scope changed", "UNO_SCOPE_CHANGED");
      if (
        !projects.projects.some(
          (p) => p.id === project.id && p.mission_ids.includes(row.id),
        )
      ) {
        setData({ ...projects, rows: data.rows });
        throw new ApiError(409, "Mission moved", "UNO_PROJECT_STALE");
      }
      if (job.status !== "completed" || job.version !== row.version) {
        setData({ ...projects, rows: new Map(data.rows).set(job.id, job) });
        throw new ApiError(409, "Mission changed", "UNO_MISSION_STALE");
      }
      if (job.steps.some((step) => step.code === "UNO_MISSION_SOURCE_CHANGED"))
        throw new ApiError(
          409,
          "Sources changed",
          "UNO_MISSION_SOURCE_CHANGED",
        );
      const controller = active.current!;
      const timer = window.setTimeout(() => controller.abort(), 60000);
      try {
        await downloadMission(
          job,
          format,
          { current, invalidate, acceptRevision },
          signal,
        );
      } finally {
        window.clearTimeout(timer);
      }
    });
  }
  return {
    data,
    busy,
    error,
    notice,
    refresh,
    submit,
    download,
    uncertain,
    locked: !!busy || uncertain,
  };
}
type Model = ReturnType<typeof useLibrary>;

export function ProjectDesk(props: ProjectProps) {
  const [archived, setArchived] = useState(false);
  const [query, setQuery] = useState("");
  if (!props.current()) return null;
  return (
    <ProjectPage
      key={props.id || ""}
      {...props}
      archived={archived}
      filter={setArchived}
      query={query}
      search={setQuery}
    />
  );
}

type Filters = {
  archived: boolean;
  filter: (value: boolean) => void;
  query: string;
  search: (value: string) => void;
};
function ProjectPage(props: ProjectProps & Filters) {
  const { id, select, back, current } = props;
  const { say } = useUnoLanguage();
  const model = useLibrary(props);
  const { data, busy, error, notice, refresh } = model;
  const project = data?.projects.find((p) => p.id === id);
  const warning = useRef<HTMLParagraphElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  useLayoutEffect(() => {
    if (error) warning.current?.focus();
  }, [error]);
  return (
    <div className={styles.stream}>
      <section className={styles.measure + " " + css.desk}>
        <div className={css.line}>
          <button
            type="button"
            className={css.link}
            onClick={() => {
              if (!current()) return;
              if (!id) return back();
              if (project) props.filter(project.archived);
              select("");
            }}
          >
            <ChevronLeft size={16} aria-hidden />
            {id
              ? say("返回事项库", "All projects")
              : say("返回对话", "Back to chat")}
          </button>
          <button
            type="button"
            className={css.link}
            disabled={!!busy}
            onClick={() => void refresh()}
          >
            <RefreshCw size={14} aria-hidden />
            {say("刷新事项", "Refresh projects")}
          </button>
        </div>
        <div className={css.line}>
          <h2 ref={title} tabIndex={-1}>
            {project?.title ||
              (id
                ? say("事项详情", "Project details")
                : say("事项库", "Projects"))}
          </h2>
          {project?.archived && (
            <span className={css.meta}>{say("已归档", "Archived")}</span>
          )}
        </div>
        {busy && (
          <p role="status" className={css.meta}>
            {busy === "load"
              ? say("正在读取事项…", "Loading projects…")
              : busy === "download"
              ? say(
                  "正在核对并生成交付文件…",
                  "Checking and preparing your file…",
                )
              : say("正在核对修改…", "Verifying changes…")}
          </p>
        )}
        {!!error && (
          <p ref={warning} tabIndex={-1} className={css.error} role="alert">
            {explain(error, say)}
            {model.uncertain &&
              say(
                " 修改结果尚未确认，请先刷新事项。刷新不会重发修改。",
                " The edit is unconfirmed. Refresh projects to check it without resending.",
              )}
          </p>
        )}
        {notice && (
          <p role="status" className={css.success}>
            {notice}
          </p>
        )}
        {data &&
          (!id ? (
            <Cards {...props} data={data} />
          ) : project ? (
            <Detail {...props} model={model} data={data} project={project} />
          ) : (
            <p className={css.meta}>
              {say(
                "当前账号下未找到这项记录。",
                "Project unavailable for this account.",
              )}
            </p>
          ))}
      </section>
    </div>
  );
}

function Cards({
  archived,
  query,
  filter,
  search,
  data,
  current,
  select,
}: ProjectProps & Filters & { data: Library }) {
  const { say } = useUnoLanguage();
  const term = query.trim().toLocaleLowerCase();
  const cards = data.projects
    .filter((p) => p.archived === archived)
    .map((p) => ({ p, rows: history(p, data) }))
    .filter(
      ({ p, rows }) =>
        !term ||
        [
          p.title,
          p.topic,
          p.goal,
          p.notes,
          ...rows.map((row) => row.goal),
        ].some((value) => value.toLocaleLowerCase().includes(term)),
    )
    .sort((a, b) => b.p.updated_at - a.p.updated_at);
  return (
    <>
      <p className={css.intro}>
        {say(
          "过往任务按主题自动归类。打开事项，记录长期目标、整理笔记或下载交付文件。",
          "Missions are grouped by topic. Open a project to track goals, keep notes and download deliverables.",
        )}
      </p>
      <div className={css.line}>
        <div className={css.switcher}>
          {[false, true].map((value) => (
            <button
              type="button"
              key={String(value)}
              aria-pressed={archived === value}
              onClick={() => filter(value)}
            >
              {value ? say("已归档", "Archived") : say("未归档", "Active")}
              <span aria-hidden>
                {data.projects.filter((p) => p.archived === value).length}
              </span>
            </button>
          ))}
        </div>
        <label className={css.search}>
          <Search size={15} aria-hidden />
          <input
            type="search"
            aria-label={say("搜索事项", "Search projects")}
            placeholder={say(
              "搜索事项、笔记或任务",
              "Search projects, notes or missions",
            )}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
      </div>
      {cards.length === 0 ? (
        <div className={css.empty}>
          <FolderOpen size={26} aria-hidden />
          {term
            ? say("没有匹配的事项。", "No matching projects.")
            : archived
            ? say("暂无已归档事项。", "No archived projects.")
            : say(
                "还没有事项。返回对话安排任务后，相关记录将显示在这里。",
                "Arrange a mission in chat to see its project here.",
              )}
        </div>
      ) : (
        <div className={css.grid}>
          {cards.map(({ p, rows }) => {
            const label = displayName(p, data.projects);
            const completed = rows.filter(
              (row) => row.status === "completed",
            ).length;
            const attention = rows.filter(
              (row) => row.status === "failed" || row.status === "paused",
            ).length;
            return (
              <button
                type="button"
                className={css.card}
                key={p.id}
                aria-label={label}
                onClick={() => current() && select(p.id)}
              >
                <span className={css.line}>
                  <span className={css.icon}>
                    <Folder size={18} aria-hidden />
                  </span>
                  <span className={css.meta}>
                    {timestamp(p.updated_at, say)}
                  </span>
                </span>
                <strong>{label}</strong>
                <span className={css.preview}>
                  {p.goal || rows[0]?.goal || p.topic}
                </span>
                <span className={css.line}>
                  <span className={css.meta}>
                    {say("任务 ", "Missions ")}
                    {p.mission_ids.length} · {say("已完成 ", "Completed ")}
                    {completed}
                    {attention > 0 && (
                      <span className={css.attention}>
                        {" "}
                        · {say("待处理 ", "Needs attention ")}
                        {attention}
                      </span>
                    )}
                  </span>
                  <ArrowUpRight size={16} aria-hidden />
                </span>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

type DetailProps = ProjectProps & {
  project: Project;
  data: Library;
  model: Model;
};
function Detail(props: DetailProps) {
  const { project, current, plan, model } = props;
  const { say } = useUnoLanguage();
  const [editing, edit] = useState(false);
  const { locked } = model;
  const archived = project.archived;
  const topic = Array.from(project.topic).slice(0, 800).join("");
  const start = () => {
    if (!current() || archived) return;
    plan(say("调研「" + topic + "」", "Research «" + topic + "»"), project.id);
  };
  return (
    <>
      {project.title !== project.topic && (
        <p className={css.intro}>
          {say("原始主题 · ", "Original topic · ")}
          {project.topic}
          {!archived &&
            topic !== project.topic &&
            say(
              " 新任务预填前 800 字，可在确认前修改。",
              " New missions start with the first 800 characters. Edit the topic before confirming.",
            )}
        </p>
      )}
      <section className={css.summary}>
        {editing ? (
          <Editor project={project} model={model} close={() => edit(false)} />
        ) : (
          <>
            <div className={css.line}>
              <h3>
                <Target size={16} aria-hidden />
                {say("长期目标", "Long-term goal")}
              </h3>
              {!archived && (
                <button
                  type="button"
                  disabled={locked}
                  className={css.link}
                  onClick={() => edit(true)}
                >
                  <PencilLine size={14} aria-hidden />
                  {say("编辑事项", "Edit project")}
                </button>
              )}
            </div>
            <p className={project.goal ? css.text : css.meta}>
              {project.goal || say("尚未设定长期目标", "No goal yet")}
            </p>
            <h3>
              <NotebookPen size={16} aria-hidden />
              {say("事项笔记", "Project notes")}
            </h3>
            <p className={project.notes ? css.text : css.meta}>
              {project.notes || say("暂无笔记", "No notes yet")}
            </p>
          </>
        )}
      </section>
      {!editing && (
        <div className={css.line}>
          {!archived && (
            <button
              type="button"
              className={css.primary}
              disabled={locked}
              onClick={start}
            >
              <Plus size={15} aria-hidden />
              {say("发起新任务", "Start a mission")}
            </button>
          )}
          {!archived && props.dispatch && (
            <button
              className={css.link}
              type="button"
              disabled={locked}
              onClick={() =>
                current() &&
                props.dispatch?.(
                  say(
                    "查阅「" +
                      topic +
                      "」的项目资料，列出可核验的进展和待确认问题。",
                    "Review the project records for “" +
                      topic +
                      "” and list verified progress and open questions.",
                  ),
                )
              }
            >
              {say("交给专家执行", "Draft an expert instruction")}
            </button>
          )}
          <button
            type="button"
            className={css.link}
            disabled={locked}
            onClick={() => void model.submit(project, { archived: !archived })}
          >
            {archived ? (
              <ArchiveRestore size={15} aria-hidden />
            ) : (
              <Archive size={15} aria-hidden />
            )}
            {archived
              ? say("恢复事项", "Restore project")
              : say("归档事项", "Archive project")}
          </button>
        </div>
      )}
      {!editing && (
        <p className={css.intro}>
          {archived
            ? say(
                "已归档事项只读，恢复后可继续编辑。",
                "Archived projects are read-only. Restore to make changes.",
              )
            : say(
                "新任务仅预填原始主题。归档会保留笔记和任务，不会停止执行或定时安排。",
                "New missions start with the original topic only. Archiving keeps notes and missions. Active runs and schedules continue.",
              )}
        </p>
      )}
      <Missions {...props} editing={editing} />
    </>
  );
}

const fields = ["title", "goal", "notes"] as const;
const limits = { title: 128, goal: 2000, notes: 12000 };
function Editor({
  project,
  model,
  close,
}: Pick<DetailProps, "project" | "model"> & { close: () => void }) {
  const { say } = useUnoLanguage();
  const [initial] = useState(project);
  const [draft, setDraft] = useState({
    title: project.title,
    goal: project.goal,
    notes: project.notes,
  });
  const labels = {
    title: say("事项名称", "Project name"),
    goal: say("长期目标", "Long-term goal"),
    notes: say("事项笔记", "Project notes"),
  };
  const changes: ProjectChanges = {};
  const conflicts: (typeof fields)[number][] = [];
  let valid = !!draft.title.trim();
  for (const key of fields) {
    const value = draft[key].trim();
    if (Array.from(value).length > limits[key]) valid = false;
    if (value !== initial[key] && value !== project[key]) {
      changes[key] = value;
      if (project[key] !== initial[key]) conflicts.push(key);
    }
  }
  return (
    <>
      {fields.map((key) => {
        const props = {
          "aria-label": labels[key],
          value: draft[key],
          disabled: !!model.busy,
          onChange: (
            e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
          ) => setDraft({ ...draft, [key]: e.target.value }),
        };
        const count = Array.from(draft[key]).length;
        return (
          <label key={key} className={css.field}>
            <span className={css.line}>
              {labels[key]}
              <span className={count > limits[key] ? css.attention : css.meta}>
                {count}/{limits[key]}
              </span>
            </span>
            {key === "title" ? (
              <input {...props} required />
            ) : (
              <textarea {...props} rows={key === "goal" ? 2 : 5} />
            )}
          </label>
        );
      })}
      {project.archived && (
        <p className={css.attention}>
          {say(
            "事项已归档，请先复制草稿再退出编辑。",
            "This project was archived. Copy your draft before leaving.",
          )}
        </p>
      )}
      {conflicts.length > 0 && (
        <div className={css.error} role="alert">
          {say(
            "以下字段已在别处修改，请先比较最新内容。",
            "These fields changed elsewhere. Compare the latest values first.",
          )}
          {conflicts.map((key) => (
            <p key={key} className={css.text}>
              {labels[key]} · {project[key] || say("空", "Empty")}
            </p>
          ))}
        </div>
      )}
      <div className={css.buttons}>
        <button
          type="button"
          className={css.primary}
          disabled={
            model.locked ||
            project.archived ||
            !valid ||
            !Object.keys(changes).length
          }
          onClick={async () => {
            if (await model.submit(project, changes)) close();
          }}
        >
          {conflicts.length
            ? say("覆盖冲突并保存", "Overwrite conflicts and save")
            : say("保存修改", "Save changes")}
        </button>
        <button
          type="button"
          className={css.link}
          disabled={!!model.busy}
          onClick={close}
        >
          {say("取消编辑", "Cancel edit")}
        </button>
      </div>
    </>
  );
}

const formats: Record<MissionFormat, string> = {
  docx: "Word (.docx)",
  xlsx: "Excel (.xlsx)",
  pptx: "PowerPoint (.pptx)",
  md: "Markdown (.md)",
};
function Missions({
  model,
  project,
  data,
  editing,
  openMission,
  current,
}: DetailProps & { editing: boolean }) {
  const { say } = useUnoLanguage();
  const [files, showFiles] = useState(false);
  const [format, setFormat] = useState<MissionFormat>("docx");
  const [moving, move] = useState("");
  const [destination, setDestination] = useState("");
  const rows = history(project, data);
  const ready = rows.filter((row) => row.status === "completed");
  const list = files ? ready : rows;
  const targets = data.projects.filter(
    (p) => !p.archived && p.id !== project.id,
  );
  const target = targets.find((p) => p.id === destination);
  const canMove = !files && !project.archived && !editing && targets.length > 0;
  return (
    <>
      <div className={css.line}>
        <div className={css.switcher}>
          <button
            type="button"
            aria-pressed={!files}
            onClick={() => showFiles(false)}
          >
            {say("历史任务", "Missions")}
            <span aria-hidden>{rows.length}</span>
          </button>
          <button
            type="button"
            aria-pressed={files}
            onClick={() => showFiles(true)}
          >
            {say("交付文件", "Deliverables")}
            <span aria-hidden>{ready.length}</span>
          </button>
        </div>
        {files && ready.length > 0 && (
          <select
            aria-label={say("导出格式", "Export format")}
            disabled={model.locked}
            value={format}
            onChange={(e) => setFormat(e.target.value as MissionFormat)}
          >
            {Object.entries(formats).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        )}
      </div>
      {rows.length !== project.mission_ids.length && (
        <p className={css.attention}>
          {say(
            "部分任务尚未读到，请刷新事项。",
            "Some missions are missing. Refresh projects.",
          )}
        </p>
      )}
      {list.length === 0 ? (
        <p className={css.empty}>
          {files
            ? say(
                "任务完成后，可在这里下载文件。",
                "Files are available when missions finish.",
              )
            : say(
                "暂无任务，可从其他事项移入。",
                "No missions yet. Move one here from another project.",
              )}
        </p>
      ) : (
        <ul className={css.history}>
          {list.map((row) => (
            <li key={row.id}>
              <div className={css.buttons}>
                <span className={css.state} data-state={row.status}>
                  {say(...statuses[row.status])}
                </span>
                {row.archived && (
                  <span className={css.meta}>{say("已归档", "Archived")}</span>
                )}
                <span className={css.meta}>
                  {row.completed}/{row.total} · {timestamp(row.updated_at, say)}
                </span>
              </div>
              <div className={css.line}>
                <button
                  type="button"
                  className={css.mission}
                  disabled={editing}
                  onClick={() => current() && openMission(row.id)}
                >
                  <span>{row.goal}</span>
                  <ArrowUpRight size={14} aria-hidden />
                </button>
                {files && (
                  <button
                    type="button"
                    className={css.primary}
                    disabled={model.locked}
                    onClick={() => void model.download(project, row, format)}
                  >
                    <Download size={14} aria-hidden />
                    {say("下载交付文件", "Download deliverable")}
                  </button>
                )}
                {canMove && moving !== row.id && (
                  <button
                    type="button"
                    className={css.link}
                    disabled={model.locked}
                    onClick={() => {
                      move(row.id);
                      setDestination("");
                    }}
                  >
                    <FolderInput size={14} aria-hidden />
                    {say("移动任务", "Move mission")}
                  </button>
                )}
              </div>
              {canMove && moving === row.id && (
                <div className={css.buttons}>
                  <select
                    aria-label={say("移至事项", "Move to project")}
                    disabled={model.locked}
                    value={target?.id || ""}
                    onChange={(e) => setDestination(e.target.value)}
                  >
                    <option value="" disabled>
                      {say("选择目标事项", "Select destination")}
                    </option>
                    {targets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {displayName(p, data.projects)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className={css.primary}
                    disabled={model.locked || !target}
                    onClick={async () => {
                      if (
                        target &&
                        (await model.submit(project, {
                          mission: row.id,
                          target,
                        }))
                      )
                        move("");
                    }}
                  >
                    {say("确认移动", "Confirm move")}
                  </button>
                  <button
                    type="button"
                    className={css.link}
                    disabled={!!model.busy}
                    onClick={() => move("")}
                  >
                    {say("取消", "Cancel")}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
