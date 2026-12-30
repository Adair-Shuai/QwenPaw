import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, CircleCheck, History, Orbit, X } from "lucide-react";
import {
  agentMemory,
  checkModel,
  type AgentMemory,
  type Grant,
  type ModelStatus,
} from "../../api/modules/agent";
import { requestId } from "../../api/modules/reviews";
import { Link } from "../../core/navigation";
import { missionError } from "./MissionText";
import { useUnoLanguage } from "./text";
import css from "./agent.module.less";

export interface Collaboration {
  revision: string;
  current: () => boolean;
  invalidate: (error: unknown) => boolean;
  begin: (grant: Grant, draft: string) => void;
  saved: boolean;
  openJob: (id: string) => void;
}
type Props = Collaboration & {
  agent: string;
  busy: boolean;
  grant?: Grant;
  close: () => void;
  draft: string;
};

function Memory({ revision, agent, current, invalidate, openJob }: Props) {
  const { say } = useUnoLanguage();
  const [items, setItems] = useState<AgentMemory[]>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const controller = useRef<AbortController>();
  const load = async (id?: string) => {
    if (controller.current || !current()) return;
    const request = new AbortController();
    controller.current = request;
    const live = () => !request.signal.aborted && current();
    setPending(true);
    setError(undefined);
    try {
      await (id
        ? agentMemory(revision, agent, request.signal, id)
        : Promise.resolve());
      if (!live()) return;
      const next = await agentMemory(revision, agent, request.signal);
      if (!live()) return;
      if (id && next.some((row) => row.id === id))
        throw new Error("Unverified deletion");
      setItems(next);
    } catch (e) {
      if (live() && !invalidate(e)) {
        setItems(undefined);
        setError(e);
      }
    } finally {
      if (controller.current === request) {
        controller.current = undefined;
        if (live()) setPending(false);
      }
    }
  };
  useEffect(() => {
    void load();
    return () => {
      controller.current?.abort();
      controller.current = undefined;
    };
  }, [agent, revision]);
  return (
    <div className={css.memory} aria-busy={pending}>
      <p>
        {say(
          "只显示当前账号和提问范围的记忆。移除记忆不会删除原任务或项目。",
          "Only this account and scope. Forgetting a memory keeps the original task or project.",
        )}
      </p>
      {pending && <span role="status">{say("正在核对…", "Checking…")}</span>}
      {error != null && (
        <p role="alert">
          {say("记忆状态未核实，请重读。", "Memory status is unknown.")}{" "}
          <button type="button" onClick={() => void load()}>
            {say("重读工作记忆", "Reload memory")}
          </button>
        </p>
      )}
      {items?.length === 0 && (
        <p>
          {say("当前范围暂无工作记忆。", "No saved work memory in this scope.")}
        </p>
      )}
      {items?.map((row) => (
        <div className={css.row} key={row.id}>
          <small>
            {row.kind === "preference"
              ? say("偏好", "Style")
              : row.kind === "goal"
              ? say("未完成", "Open")
              : say("项目", "Project")}
          </small>
          {row.mission_id ? (
            <button type="button" onClick={() => openJob(row.mission_id!)}>
              {row.text}
            </button>
          ) : (
            <span>{row.text}</span>
          )}
          <button
            type="button"
            disabled={pending}
            aria-label={say("忘记", "Forget") + " " + row.text}
            onClick={() => void load(row.id)}
          >
            {say("忘记", "Forget")}
          </button>
        </div>
      ))}
    </div>
  );
}

export function AgentBar(props: Props) {
  const { say } = useUnoLanguage();
  const {
    grant,
    busy,
    revision,
    current,
    invalidate,
    begin,
    draft,
    saved,
    agent,
    close,
  } = props;
  const [panel, show] = useState<"allow" | "memory">();
  const [remember, setRemember] = useState(false);
  const [model, verified] = useState<ModelStatus>();
  const [error, setError] = useState<unknown>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (panel !== "allow") return;
    const request = new AbortController();
    const live = () => !request.signal.aborted && current();
    verified(undefined);
    setError(undefined);
    void checkModel(revision, request.signal).then(
      (value) => {
        if (live()) verified(value);
      },
      (e) => {
        if (live() && !invalidate(e)) setError(e);
      },
    );
    return () => request.abort();
  }, [panel, attempt, current, invalidate, revision]);
  return (
    <div className={css.bar}>
      {panel && (
        <section
          className={css.panel}
          aria-label={
            panel === "memory"
              ? say("工作记忆", "Work memory")
              : say("自动协作授权", "Allow collaboration")
          }
        >
          <div className={css.top}>
            <strong>
              {panel === "memory"
                ? say("工作记忆", "Work memory")
                : say("开启本次自动协作", "Enable for this conversation")}
            </strong>
            <button
              type="button"
              aria-label={say("收起", "Close")}
              onClick={() => show(undefined)}
            >
              <X size={16} />
            </button>
          </div>
          {panel === "memory" ? (
            <Memory {...props} />
          ) : (
            <>
              {model ? (
                <div className={css.model} role="status">
                  <CircleCheck size={14} />
                  {model.provider} / {model.model}
                </div>
              ) : error != null ? (
                <p role="alert">
                  {missionError(error, say)}{" "}
                  {say(
                    "请选用可用的外部 HTTPS 对话模型。",
                    "Choose an external HTTPS chat model.",
                  )}{" "}
                  <Link to="/settings/models">
                    {say("全局模型设置", "Global model settings")}
                  </Link>{" "}
                  <button type="button" onClick={() => retry((n) => n + 1)}>
                    {say("复查模型配置", "Check model again")}
                  </button>
                </p>
              ) : (
                <span role="status">
                  {say("正在读取全局模型…", "Checking the global model…")}
                </span>
              )}
              <p>
                {say(
                  "Uno 可以自动检索、安排最多三位同模型专家、写作、验收和修订。操作现有文件、运行工具、外发或定时执行前仍需确认。",
                  "Uno can search, coordinate up to three experts using the same model, write, review and revise. Existing files, tools, outbound actions and schedules need confirmation.",
                )}
              </p>
              <p>
                {say(
                  "外部模型会按需接收问题、最近三次提问、上轮对话、可见专家信息、所选范围的必要摘录及关联草稿，可能多次计费。",
                  "The external model may receive the question, up to three prior questions, the last reply, expert details, necessary excerpts in scope and linked drafts. Multiple charges may apply.",
                )}
              </p>
              <p>
                {saved &&
                  say(
                    "开启后转到临时对话，原对话仍保留。",
                    "The saved chat stays intact. A temporary chat will open. ",
                  )}
                {say(
                  "刷新、切换范围或新对话会关闭授权。已提交的任务保留并继续运行。",
                  "Reloading, changing scope or starting a chat ends this permission. Submitted tasks continue.",
                )}
              </p>
              <label>
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                />
                {say("允许使用工作记忆", "Allow work memory")}
              </label>
              {remember && (
                <p>
                  {say(
                    "本地记住明确的格式偏好、项目名和未完成任务的关联。偏好和项目名可发给此模型，可随时忘记。",
                    "Remember explicit style preferences, project names and links to open tasks locally. Styles and project names may be sent to this model. Forget them anytime.",
                  )}
                </p>
              )}
              <div className={css.actions}>
                <button
                  className={css.primary}
                  type="button"
                  disabled={!model || busy}
                  onClick={() => {
                    if (
                      !model ||
                      !current() ||
                      busy ||
                      model.scope_revision !== revision
                    )
                      return;
                    show(undefined);
                    setRemember(false);
                    begin(
                      {
                        session: requestId(),
                        scope_revision: revision,
                        model_revision: model.model_revision,
                        ...(agent ? { agent_id: agent } : {}),
                        remember,
                      },
                      draft,
                    );
                  }}
                >
                  {say("开启本次自动协作", "Enable for this conversation")}
                  <ArrowRight size={14} />
                </button>
              </div>
            </>
          )}
        </section>
      )}
      <div className={css.line}>
        {grant ? (
          <>
            <span className={css.model}>
              <Orbit size={15} />
              {say("自动协作中", "Collaborating")}
              {grant.remember && say(" · 已启用工作记忆", " · Memory on")}
            </span>
            <button
              type="button"
              onClick={() => {
                close();
                show(undefined);
              }}
            >
              {say("关闭自动协作", "End collaboration")}
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            className={css.switch}
            aria-expanded={panel === "allow"}
            onClick={() => {
              verified(undefined);
              setError(undefined);
              setRemember(false);
              show(panel === "allow" ? undefined : "allow");
            }}
          >
            <Orbit size={15} />
            {say("自动协作", "Auto collaboration")}
          </button>
        )}
        <button
          type="button"
          aria-expanded={panel === "memory"}
          onClick={() => show(panel === "memory" ? undefined : "memory")}
        >
          <History size={14} />
          {say("查看工作记忆", "Work memory")}
        </button>
      </div>
    </div>
  );
}
