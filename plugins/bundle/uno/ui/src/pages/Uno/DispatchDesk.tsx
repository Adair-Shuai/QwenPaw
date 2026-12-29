import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  RefreshCw,
  SquareTerminal,
} from "lucide-react";
import { requestId } from "../../api/modules/reviews";
import {
  dispatchApi,
  type Dispatch,
  type DispatchList,
} from "../../api/modules/dispatches";
import type { UnoAgent } from "../../api/modules/uno";
import { Link } from "../../core/navigation";
import { timestamp, useUnoLanguage } from "./text";
import css from "./mission.module.less";
import styles from "./index.module.less";

const codes: Record<string, [string, string]> = {
  UNO_DISPATCH_TIMEOUT: [
    "执行超时。进入原会话核对已完成的操作。",
    "Timed out. Check the original session for partial work.",
  ],
  UNO_DISPATCH_FAILED: [
    "专家执行失败。打开原会话核对报错和已完成的操作。",
    "Open the original session to inspect the failure and partial work.",
  ],
  UNO_DISPATCH_NO_OUTPUT: [
    "尚无可核验的最终答复，请打开原会话查看。",
    "No verified answer. Check the original session.",
  ],
  UNO_DISPATCH_DENIED: [
    "专家已停用或权限已变化，请检查专家设置。",
    "Check the expert's availability and permissions.",
  ],
  UNO_DISPATCH_MISSING: [
    "专家或控制台渠道不可用，请检查专家配置。",
    "Expert or Console channel unavailable. Check the expert settings.",
  ],
  UNO_DISPATCH_BUSY: [
    "原会话仍在处理中，请重新读取。",
    "Session busy. Reload the original state.",
  ],
  UNO_DISPATCH_OFFLINE: [
    "专家暂不可用，请检查启动状态。",
    "Check the expert's startup status.",
  ],
  UNO_DISPATCH_UNVERIFIED: [
    "未能核实原会话或任务回执，请重新读取。请勿重复发送。",
    "Session or task cannot be verified. Reload before sending again.",
  ],
};

type Props = {
  agents: UnoAgent[];
  instruction: string;
  target: string;
  current: () => boolean;
  acceptRevision: (s: string) => boolean;
  invalidate: (e: unknown) => boolean;
  back: () => void;
  onSent: (id: string) => void;
};
export function DispatchReport({
  ids,
  current,
  acceptRevision,
  invalidate,
  agents,
  open,
  dismiss,
}: Pick<Props, "current" | "acceptRevision" | "invalidate" | "agents"> & {
  ids: string[];
  open: () => void;
  dismiss: () => void;
}) {
  const { say } = useUnoLanguage();
  const [rows, setRows] = useState<Dispatch[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let timer: number | undefined;
    let reading = false;
    const ctrl = new AbortController();
    const live = () => current() && !ctrl.signal.aborted;
    async function check() {
      if (reading || !live()) return;
      window.clearTimeout(timer);
      reading = true;
      let next = 30000;
      try {
        const data = await dispatchApi.list(ctrl.signal);
        if (!live() || !acceptRevision(data.scope_revision)) return;
        const matches = data.dispatches.filter((r) => ids.includes(r.id));
        setRows(matches);
        setFailed(matches.length !== ids.length);
        if (matches.some((r) => r.status === "running")) next = 4000;
      } catch (error) {
        if (!live() || invalidate(error)) return;
        setRows([]);
        setFailed(true);
      } finally {
        reading = false;
        if (live()) timer = window.setTimeout(check, next);
      }
    }
    void check();
    window.addEventListener("focus", check);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
      window.removeEventListener("focus", check);
    };
  }, [ids, current, acceptRevision, invalidate]);
  if (!current()) return null;
  return (
    <section
      aria-label={say("专家执行汇报", "Expert session report")}
      className={css.goal}
    >
      <div className={css.section}>
        <h3>{say("专家执行汇报", "Expert session report")}</h3>
        <button className={css.refresh} type="button" onClick={dismiss}>
          {say("收起执行汇报", "Dismiss report")}
        </button>
      </div>
      {failed && (
        <p role="alert">
          {say(
            "部分回执暂时无法核对，请打开执行记录检查。",
            "Some sessions need verification. Open the session history.",
          )}
        </p>
      )}
      {!rows && (
        <span>{say("正在读取执行进度…", "Reading session progress…")}</span>
      )}
      {rows?.map((row) => (
        <article className={css.confirm} key={row.id}>
          <h3>
            {agents.find((a) => a.agent_id === row.agent_id)?.name ||
              row.agent_id}{" "}
            · {row.title}
          </h3>
          {row.code ? (
            <p className={css.warning}>
              {say(...(codes[row.code] || codes.UNO_DISPATCH_UNVERIFIED))}
            </p>
          ) : (
            <p>
              {row.status === "running"
                ? say(
                    "执行中，请到原会话查看进度和待处理审批。",
                    "Running. Check the session for progress and approvals.",
                  )
                : row.status === "cancelled"
                ? say("已取消", "Cancelled")
                : row.output}
            </p>
          )}
          {row.chat_id && (
            <div className={css.actions}>
              <Link
                to={
                  "/chat/" +
                  encodeURIComponent(row.chat_id) +
                  "?" +
                  new URLSearchParams({ agent: row.agent_id })
                }
              >
                {say("打开专家会话", "Open expert session")}{" "}
                <ArrowUpRight size={14} />
              </Link>
            </div>
          )}
        </article>
      ))}
      <div className={css.actions}>
        <button type="button" onClick={open}>
          {say("查看执行记录", "View sessions")}
        </button>
      </div>
    </section>
  );
}

export function DispatchDesk({
  agents,
  instruction,
  target,
  current,
  acceptRevision,
  invalidate,
  back,
  onSent,
}: Props) {
  const { say } = useUnoLanguage();
  const [text, setText] = useState(instruction);
  const [agent, setAgent] = useState(target);
  const [confirm, setConfirm] = useState(false);
  const [stop, setStop] = useState("");
  const [data, setData] = useState<DispatchList>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const pending = useRef<{ id: string; agent: string }>();
  const active = useRef<AbortController>();
  const selected = agents.find((x) => x.agent_id === agent);
  const length = Array.from(text.trim()).length;
  const status = {
    running: say("执行中", "Running"),
    completed: say("已交回", "Delivered"),
    failed: say("执行失败", "Failed"),
    cancelled: say("已取消", "Cancelled"),
    unavailable: say("待核对", "Check receipt"),
  };
  const refresh = useCallback(
    async (action?: "start" | Dispatch) => {
      if (!current() || active.current) return;
      const ctrl = new AbortController();
      active.current = ctrl;
      const { signal } = ctrl;
      const live = () => !signal.aborted && current();
      if (action) setBusy(true);
      try {
        if (action && data && acceptRevision(data.scope_revision)) {
          try {
            if (action === "start") {
              if (
                !confirm ||
                pending.current ||
                !selected ||
                !length ||
                length > 2000
              )
                return;
              const id = requestId();
              pending.current = { id, agent };
              await dispatchApi.start(
                id,
                agent,
                text.trim(),
                data.scope_revision,
                signal,
              );
            } else if (action.id === stop) {
              await dispatchApi.stop(action, signal);
            }
          } catch (e) {
            if (!live() || invalidate(e)) return;
            // Only read after an uncertain write. Do not issue another POST.
          }
        }
        if (!live()) return;
        const result = await dispatchApi.list(signal);
        if (!live() || !acceptRevision(result.scope_revision)) return;
        setData(result);
        const found =
          pending.current &&
          result.dispatches.find(
            (r) =>
              r.id === pending.current?.id &&
              r.agent_id === pending.current?.agent,
          );
        if (found) {
          pending.current = undefined;
          setText("");
          setConfirm(false);
          onSent(found.id);
        }
        setUnknown(!!pending.current);
        setError(
          !!action &&
            action !== "start" &&
            !result.dispatches.some(
              (r) =>
                r.id === action.id &&
                r.task_id === action.task_id &&
                r.status !== "running",
            ),
        );
      } catch (e) {
        if (!live() || invalidate(e)) return;
        setError(true);
        setData(undefined);
        setUnknown(!!pending.current);
      } finally {
        if (active.current === ctrl) active.current = undefined;
        if (live() && action) {
          setBusy(false);
          setStop("");
        }
      }
    },
    [
      current,
      acceptRevision,
      invalidate,
      data,
      confirm,
      selected,
      length,
      agent,
      text,
      stop,
      onSent,
    ],
  );
  const latest = useRef(refresh);
  latest.current = refresh;
  const running = data?.dispatches.some((r) => r.status === "running");
  useEffect(() => {
    void latest.current();
    return () => {
      active.current?.abort();
      active.current = undefined;
    };
  }, []);
  useEffect(() => {
    if (!running && !unknown) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "hidden") void latest.current();
    }, 4000);
    return () => window.clearInterval(timer);
  }, [running, unknown]);
  if (!current()) return null;
  const title = say("专家执行", "Expert sessions");
  return (
    <div className={styles.stream}>
      <section className={styles.measure + " " + css.desk} aria-label={title}>
        <button type="button" className={css.back} onClick={back}>
          <ChevronLeft size={15} />
          {say("返回对话", "Back to chat")}
        </button>
        <h2>{title}</h2>
        <div className={css.goal}>
          <label>
            <span>{say("执行专家", "Expert")}</span>
            <select
              aria-label={say("执行专家", "Expert")}
              value={agent}
              disabled={busy || unknown}
              onChange={(e) => {
                setAgent(e.target.value);
                setConfirm(false);
              }}
            >
              <option value="">
                {say("选择一位专家", "Select an expert")}
              </option>
              {agents.map((a) => (
                <option key={a.agent_id} value={a.agent_id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{say("执行指令", "Instruction")}</span>
            <textarea
              value={text}
              rows={4}
              disabled={busy || unknown}
              placeholder={say(
                "例如，查看当前项目的说明文件，列出启动步骤和缺少的依赖。",
                "Read the project guide and list setup steps and missing dependencies.",
              )}
              onChange={(e) => {
                setText(e.target.value);
                setConfirm(false);
              }}
            />
          </label>
          <p className={css.note}>
            {say(
              "仅把上方指令交给所选专家。专家会在独立会话中使用自己的模型和工具，可能读写文件或产生费用。请在原会话处理审批。",
              "Only this instruction goes to the expert. Its model and tools may incur charges or modify files. Handle approvals in the session.",
            )}
          </p>
          <label>
            <input
              type="checkbox"
              disabled={busy || unknown || !selected || !length}
              checked={confirm}
              onChange={(e) => setConfirm(e.target.checked)}
            />{" "}
            {say(
              "允许该专家在独立会话中执行此指令",
              "Allow this expert to run this instruction in a new session",
            )}
          </label>
          <div className={css.actions}>
            <button
              className={css.primary}
              disabled={
                busy ||
                unknown ||
                !data ||
                !confirm ||
                !selected ||
                !length ||
                length > 2000
              }
              onClick={() => void refresh("start")}
            >
              <SquareTerminal size={16} />
              {say("确认交给专家", "Start expert session")}
            </button>
            <span className={css.count}>{length}/2000</span>
          </div>
        </div>
        <div className={css.section}>
          <h3>{say("执行记录", "Session history")}</h3>
          <button
            type="button"
            disabled={busy}
            className={css.refresh}
            onClick={() => void refresh()}
          >
            <RefreshCw size={14} />
            {say("重新读取执行记录", "Reload sessions")}
          </button>
        </div>
        {(error || unknown) && (
          <div role="alert" className={styles.failure}>
            {say(
              "未确认最新状态。请重新读取执行记录，避免重复运行。",
              "Cannot verify the latest state. Reload the sessions before submitting again.",
            )}
          </div>
        )}
        {data && !data.dispatches.length && (
          <p className={css.note}>
            {say(
              "提交后可从这里查看进度、打开原会话或取消执行。",
              "Track progress, open the original chat or cancel a run here.",
            )}
          </p>
        )}
        {data?.dispatches.map((row) => (
          <article key={row.id} className={css.confirm}>
            <div className={css.section}>
              <strong>
                {agents.find((a) => a.agent_id === row.agent_id)?.name ||
                  row.agent_id}
              </strong>
              <span className={css.note}>{timestamp(row.created_at, say)}</span>
              <span className={css.status}>{status[row.status]}</span>
            </div>
            <h3>{row.title}</h3>
            {row.tools.length > 0 && (
              <p className={css.note}>
                {say("工具调用", "Tools")} · {row.tools.join(" · ")}
              </p>
            )}
            {row.code && (
              <p className={css.warning}>
                {say(...(codes[row.code] || codes.UNO_DISPATCH_UNVERIFIED))}
              </p>
            )}
            {row.output && <p>{row.output}</p>}
            <div className={css.actions}>
              {row.chat_id && (
                <Link
                  to={
                    "/chat/" +
                    encodeURIComponent(row.chat_id) +
                    "?" +
                    new URLSearchParams({ agent: row.agent_id })
                  }
                >
                  {say("打开专家会话", "Open expert session")}{" "}
                  <ArrowUpRight size={14} />
                </Link>
              )}
              {row.status === "running" &&
                (stop === row.id ? (
                  <>
                    <button disabled={busy} onClick={() => void refresh(row)}>
                      {say("确认取消执行", "Confirm cancellation")}
                    </button>
                    <button onClick={() => setStop("")}>
                      {say("继续等待", "Keep running")}
                    </button>
                  </>
                ) : (
                  <button disabled={busy} onClick={() => setStop(row.id)}>
                    {say("取消执行", "Cancel run")}
                  </button>
                ))}
              {row.status === "failed" && (
                <button
                  disabled={busy || unknown || !!text}
                  onClick={() => {
                    setAgent(row.agent_id);
                    setText(row.title);
                    setConfirm(false);
                  }}
                >
                  {say("用摘要拟新指令", "Draft from summary")}
                </button>
              )}
            </div>
            {row.status === "running" && stop === row.id && (
              <p className={css.note}>
                {say(
                  "同时请求取消子任务。已执行的操作无法自动撤销。",
                  "Also request cancellation of child tasks. Earlier changes will remain.",
                )}
              </p>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
