import React from "react";
import { useState } from "react";
import { ChevronDown, RefreshCw, UsersRound } from "lucide-react";
import { Link } from "../../core/navigation";
import type { UnoAgent, UnoIssue } from "../../api/modules/uno";
import type { useBrief } from "./useUno";
import { useApprovalExpiry } from "./useApprovalExpiry";
import { AttentionList } from "./AttentionList";
import { Evidence } from "./Evidence";
import { failure, reason, timestamp, useUnoLanguage } from "./text";
import styles from "./index.module.less";

function name(agents: UnoAgent[], id: string) {
  return agents.find((a) => a.agent_id === id)?.name || id;
}

export function Issues({
  issues,
  limited,
  agents,
  busy,
  retry,
}: {
  issues: UnoIssue[];
  limited: boolean;
  agents: UnoAgent[];
  busy: boolean;
  retry: (agent?: string) => void;
}) {
  const { say } = useUnoLanguage();
  if (!issues.length && !limited) return null;
  const problems = new Map<string, Set<string>>();
  for (const issue of issues) {
    const key = issue.agent_id || "";
    if (!problems.has(key)) problems.set(key, new Set());
    problems.get(key)?.add(reason(issue.code, say));
  }
  return (
    <div className={styles.issues}>
      {limited && (
        <p>
          {say(
            "本次仅覆盖部分记录，可指定专家缩小范围。",
            "Only some records were checked. Choose an expert to narrow the search.",
          )}
        </p>
      )}
      {[...problems].map(([agent, messages]) => (
        <div className={styles.issue} key={agent}>
          <span>
            {agent && name(agents, agent) + " · "}
            {[...messages].join(say("，", ", "))}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => retry(agent || undefined)}
            aria-label={
              agent ? say("重查 ", "Recheck ") + name(agents, agent) : undefined
            }
          >
            {agent
              ? say("重查此专家", "Recheck expert")
              : say("重新读取本地记录", "Recheck local records")}
          </button>
        </div>
      ))}
    </div>
  );
}

export function BriefStatus({ brief }: { brief: ReturnType<typeof useBrief> }) {
  const { say } = useUnoLanguage();
  const { run, error, busy, notice, data } = brief;
  const feedback =
    error && "item" in error.operation ? error.operation : undefined;
  const expiry = useApprovalExpiry(feedback?.item.evidence, brief.clock, say);
  const mustRecheck =
    feedback &&
    (expiry.expired || (feedback.action === "snooze" && !expiry.canSnooze));
  if (error) {
    const { operation } = error;
    const target =
      "item" in operation
        ? operation.item.evidence.title ||
          operation.item.evidence.agent_name ||
          operation.item.evidence.agent_id
        : operation.agent
        ? name(data?.agents || [], operation.agent)
        : "";
    return (
      <div role="alert" className={styles.failure}>
        <span>
          {notice && notice + " "}
          {target && target + " · "}
          {failure(error.cause, say)}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            void run(
              mustRecheck && feedback
                ? { agent: feedback.item.evidence.agent_id }
                : operation,
            )
          }
        >
          <RefreshCw size={14} />
          {mustRecheck
            ? say("复查审批", "Recheck approval")
            : say("重试", "Retry")}
        </button>
      </div>
    );
  }
  if (!data)
    return (
      <div className={styles.waiting} role="status">
        {say("正在读取专家进展…", "Checking expert progress…")}
      </div>
    );
  return notice ? (
    <div className={styles.notice} role="status">
      {notice}
    </div>
  ) : null;
}

export function Brief({
  brief,
  focus,
  compare,
}: {
  brief: ReturnType<typeof useBrief>;
  focus: (agent: string) => void;
  compare?: (question: string) => void;
}) {
  const { say } = useUnoLanguage();
  const [more, setMore] = useState(false);
  const { data, busy, run } = brief;
  if (!data) return null;
  const { agents, attention, items, issues, limited } = data;
  const chats = agents.reduce((n, a) => n + a.chat_count, 0);
  const running = agents.reduce((n, a) => n + a.running_count, 0);
  const states = {
    idle: say("空闲", "Idle"),
    running: say("执行中", "Working"),
    starting: say("启动中", "Starting"),
    failed: say("启动失败", "Failed to start"),
  };
  return (
    <section className={styles.brief} aria-label={say("工作简报", "Briefing")}>
      <div className={styles.headline}>
        <h2>{say("工作简报", "Briefing")}</h2>
        <span>{timestamp(data.generated_at, say)}</span>
      </div>
      {data.watch_check && (
        <p className={styles.receiptInfo}>
          {say("最近一次关注检查", "Last follow-up")} ·{" "}
          {timestamp(data.watch_check.checked_at, say)}
          {" · "}
          {data.watch_check.topics.join(say("、", ", "))}
          {" · "}
          {say(
            "发现 " + data.watch_check.matched + " 条相关更新",
            data.watch_check.matched === 1
              ? "1 matching update"
              : data.watch_check.matched + " matching updates",
          )}
          {data.watch_check.limited &&
            say("（部分记录未能检查）", " (some records could not be checked)")}
        </p>
      )}
      <details className={styles.directory}>
        <summary
          title={say("展开专家列表，选择一位提问", "Choose an expert to ask")}
        >
          <UsersRound size={15} />
          {say(
            agents.length + " 位专家",
            agents.length === 1 ? "1 expert" : agents.length + " experts",
          )}
          <ChevronDown size={13} className={styles.directoryArrow} />
          <span>
            {say(chats + " 个会话", chats === 1 ? "1 chat" : chats + " chats")}
          </span>
          {running > 0 && (
            <span>{say(running + " 个进行中", running + " running")}</span>
          )}
        </summary>
        {agents.length ? (
          <ul>
            {agents.map((agent) => (
              <li key={agent.agent_id}>
                <button
                  type="button"
                  onClick={() => focus(agent.agent_id)}
                  title={say("只查这位专家", "Focus on this expert")}
                >
                  <span>{agent.name || agent.agent_id}</span>
                  <span>
                    {states[agent.status]} ·{" "}
                    {say(
                      agent.chat_count + " 个会话",
                      agent.chat_count === 1
                        ? "1 chat"
                        : agent.chat_count + " chats",
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>
            {say(
              "可在 UGSci 设置中检查专家范围。",
              "Check the expert scope in UGSci settings.",
            )}
          </p>
        )}
      </details>
      {data.task_receipts === false && (
        <p className={styles.receiptInfo}>
          {say(
            "可核实会话进展和审批。当前版本不提供独立的后台任务回执。",
            "Chat progress and approvals are available. This version has no independent background task records.",
          )}
        </p>
      )}
      <Issues
        issues={issues}
        limited={limited}
        agents={agents}
        busy={busy}
        retry={(agent) => void run({ agent })}
      />
      {attention.length ? (
        <AttentionList
          items={attention}
          busy={busy}
          run={run}
          clock={brief.clock}
          compare={compare}
        />
      ) : (
        <p className={styles.emptyNotice}>
          {data.proactive ? (
            say("目前没有新提醒。", "No new alerts.")
          ) : (
            <Link to="/settings/ugsci">
              {say("主动提醒已关闭", "Proactive alerts are off")}
            </Link>
          )}
        </p>
      )}
      <section className={styles.progress}>
        <h3>{say("最近进展", "Recent work")}</h3>
        {items.length === 0 && (
          <p>
            {say(
              "当前范围暂无工作记录。可试着向 Uno 询问过往会话。",
              "No recent activity here. Ask Uno about earlier work.",
            )}
          </p>
        )}
        {items.slice(0, more ? undefined : 4).map((item, index) => (
          <Evidence
            key={JSON.stringify([
              item.agent_id,
              item.chat_id,
              item.message_id,
              item.task_id,
              item.updated_at,
              index,
            ])}
            item={item}
            clock={brief.clock}
          />
        ))}
        {items.length > 4 && (
          <button
            className={styles.more}
            type="button"
            onClick={() => setMore(!more)}
            aria-expanded={more}
          >
            {more
              ? say("收起进展", "Show less")
              : say(
                  "再看 " + (items.length - 4) + " 条",
                  "Show " + (items.length - 4) + " more",
                )}
          </button>
        )}
      </section>
    </section>
  );
}
