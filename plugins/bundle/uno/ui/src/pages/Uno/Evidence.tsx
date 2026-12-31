import React from "react";
import { useId, useLayoutEffect, useState } from "react";
import { Link } from "../../core/navigation";
import {
  ArrowUpRight,
  BookOpenText,
  ChevronRight,
  MessageSquareText,
  ListChecks,
  ShieldCheck,
} from "lucide-react";
import type { UnoAnswer, UnoEvidence, UnoTable } from "../../api/modules/uno";
import { sourceLabel, timestamp, useUnoLanguage } from "./text";
import type { BriefClock } from "./useUno";
import { useApprovalExpiry } from "./useApprovalExpiry";
import styles from "./index.module.less";

function destination(item: UnoEvidence) {
  const params = new URLSearchParams({ agent: item.agent_id });
  if (item.approval_id) params.set("approval", item.approval_id);
  if (item.chat_id && ![".", ".."].includes(item.chat_id)) {
    if (item.message_id) params.set("searchMessage", item.message_id);
    return "/chat/" + encodeURIComponent(item.chat_id) + "?" + params;
  }
  if (item.approval_id) return "/inbox?tab=approvals&" + params;
}

const icons = {
  task: ListChecks,
  memory: BookOpenText,
  approval: ShieldCheck,
  chat: MessageSquareText,
  message: MessageSquareText,
};

export function EvidenceLink({
  item,
  action,
}: {
  item: UnoEvidence;
  action?: boolean;
}) {
  const { say } = useUnoLanguage();
  const to = destination(item);
  if (!to) return null;
  const label = item.chat_id
    ? say("打开原会话", "Open chat")
    : say("查看审批", "View approval");
  return (
    <Link
      className={styles.sourceLink}
      to={to}
      aria-label={
        label + " · " + (item.title || item.agent_name || item.agent_id)
      }
      title={label}
    >
      {action && <span>{say("查看", "Open")}</span>}
      <ArrowUpRight size={16} aria-hidden />
    </Link>
  );
}

export function Evidence({
  item,
  clock,
  id,
  index,
}: {
  item: UnoEvidence;
  clock?: BriefClock;
  id?: string;
  index?: number;
}) {
  const { say } = useUnoLanguage();
  const Icon = icons[item.kind];
  const type = sourceLabel(item, say);
  const expiry = useApprovalExpiry(item, clock, say);
  return (
    <div className={styles.evidence}>
      <details id={id}>
        <summary>
          {index !== undefined ? (
            <span className={styles.number}>[{index}]</span>
          ) : (
            <Icon size={16} aria-hidden />
          )}
          <span className={styles.rowMain}>
            <span className={styles.rowTitle}>{item.title || type}</span>
            <span className={styles.rowMeta}>
              {item.agent_name || item.agent_id} · {type}
              {item.updated_at ? (
                <>
                  {" "}
                  ·{" "}
                  <span className={styles.time}>
                    {timestamp(item.updated_at, say)}
                  </span>
                </>
              ) : null}
              {expiry.label && " · " + expiry.label}
            </span>
          </span>
          <ChevronRight size={14} aria-hidden className={styles.caret} />
        </summary>
        <div className={styles.excerpt}>
          {item.role && (
            <strong>
              {item.role === "user"
                ? say("用户提问", "User request")
                : say("专家回复", "Expert reply")}
            </strong>
          )}
          {item.excerpt || say("没有更多摘录。", "No further excerpt.")}
          {item.path && (
            <code>
              {item.path}
              {item.line
                ? " · " + say("第 " + item.line + " 行", "line " + item.line)
                : ""}
            </code>
          )}
          {item.task_id && (
            <code>
              {say("任务 ", "Task ")}
              {item.task_id}
            </code>
          )}
        </div>
      </details>
      <EvidenceLink item={item} />
    </div>
  );
}

// When the manuscript has one verbatim row per source, show the signed
// citation grid in that position. Never infer a link from a partial quote.
function sourceRows(part: UnoTable, table?: UnoTable | null) {
  if (
    !Array.isArray(table?.rows) ||
    !table.rows.length ||
    !Array.isArray(part.rows) ||
    !Array.isArray(part.columns) ||
    part.columns.length !== 2 ||
    part.rows.length !== table.rows.length
  )
    return;
  const rows: string[][] = [];
  for (const row of part.rows) {
    if (!Array.isArray(row) || row.length !== 2) return;
    const matches = table.rows.filter(
      (r) =>
        Array.isArray(r) &&
        r.length === 4 &&
        r[1] === row[0] &&
        r[3] === row[1],
    );
    if (matches.length !== 1 || rows.includes(matches[0])) return;
    rows.push(matches[0]);
  }
  return { columns: table.columns, rows };
}

function prose(lines?: string[]) {
  if (!Array.isArray(lines)) return null;
  return lines.map((line, i) =>
    typeof line === "string" ? <p key={i}>{line}</p> : null,
  );
}

function AnswerGrid({
  table,
  name,
  caption,
  renderCell,
}: {
  table: UnoTable;
  name: string;
  caption?: string;
  renderCell?: (value: string) => React.ReactNode;
}) {
  const { say } = useUnoLanguage();
  if (
    !Array.isArray(table.columns) ||
    !table.columns.length ||
    !table.columns.every((cell) => typeof cell === "string") ||
    !Array.isArray(table.rows) ||
    !table.rows.length ||
    !table.rows.every(
      (row) =>
        Array.isArray(row) &&
        row.length === table.columns.length &&
        row.every((cell) => typeof cell === "string"),
    )
  )
    return null;
  return (
    <div
      className={styles.answerTable}
      tabIndex={0}
      role="region"
      aria-label={caption || say("表格内容", "Table contents")}
    >
      <table aria-label={name}>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr>
            {table.columns.map((column, i) => (
              <th scope="col" key={i}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} data-column={table.columns[j]}>
                  <span>{renderCell ? renderCell(cell) : cell}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Only numeric references can open a source. Neither model nor memory text
 * is parsed as HTML, Markdown or an arbitrary navigation target. */
export function AnswerText({
  table,
  reportTables,
  answer,
  items,
  clock,
  research = false,
}: {
  answer: string;
  table?: UnoAnswer["table"];
  reportTables?: UnoAnswer["report_tables"];
  items: UnoEvidence[];
  clock?: BriefClock;
  research?: boolean;
}) {
  const { say } = useUnoLanguage();
  const group = useId();
  const [disclosure, setDisclosure] = useState<{ citation?: number }>();
  const open = (number: number) => {
    const list = document.getElementById(group);
    if (!(list instanceof HTMLDetailsElement)) return;
    list.open = true;
    setDisclosure({ citation: number });
  };
  useLayoutEffect(() => {
    if (!disclosure?.citation) return;
    const row = document.getElementById(group + "-" + disclosure.citation);
    if (!(row instanceof HTMLDetailsElement)) return;
    row.open = true;
    row.querySelector("summary")?.focus({ preventScroll: true });
    row.scrollIntoView?.({ block: "nearest" });
  }, [disclosure, group]);
  const citations = (line: string) =>
    line.split(/(\[\d{1,4}\])/g).map((part, index) => {
      const number = Number(part.slice(1, -1));
      if (index % 2 === 0 || !items[number - 1]) return part;
      return (
        <button
          key={index}
          className={styles.citation}
          type="button"
          aria-label={say("查看来源 ", "View source ") + number}
          onClick={() => open(number)}
        >
          {part}
        </button>
      );
    });
  // Missing-topic guidance and ordinary replies use the plain text renderer.
  // Only these fixed labels from the local brief have heading semantics.
  const brief = research && /^(?:项目研究简报|Research brief) · /.test(answer);
  const sections = Array.isArray(reportTables)
    ? reportTables.filter((part) => typeof part?.caption === "string")
    : [];
  const embedded = sections.map((s) => sourceRows(s, table));
  const sourceIndex = embedded.findIndex(Boolean);
  return (
    <>
      <div className={styles.answerText}>
        {brief
          ? answer.split("\n").map((line, index) => {
              if (index === 0) return <h2 key={index}>{line}</h2>;
              if (
                /^(?:工作记录|专家记忆|Work records|Expert memory)$/.test(line)
              )
                return <h3 key={index}>{line}</h3>;
              return <p key={index}>{citations(line)}</p>;
            })
          : citations(answer)}
        {sections.map((part, i) => {
          const sources = i === sourceIndex ? embedded[i] : undefined;
          return (
            <React.Fragment key={i}>
              {typeof part.title === "string" && part.title && (
                <h3>{part.title}</h3>
              )}
              {prose(part.introduction)}
              <AnswerGrid
                name={
                  sources
                    ? say("答复表格", "Answer table")
                    : say("报告表格 ", "Report table ") +
                      (i + 1) +
                      " · " +
                      part.caption
                }
                caption={part.caption}
                table={sources ?? part}
                renderCell={sources ? citations : undefined}
              />
              {prose(part.notes)}
            </React.Fragment>
          );
        })}
        {table && sourceIndex < 0 && (
          <AnswerGrid
            name={say("答复表格", "Answer table")}
            caption={
              sections.length ? say("原始记录", "Source records") : undefined
            }
            table={table}
            renderCell={citations}
          />
        )}
      </div>
      {items.length > 0 && (
        <details
          className={styles.references}
          id={group}
          onToggle={(event) => {
            if (
              event.target === event.currentTarget &&
              event.currentTarget.open
            )
              setDisclosure((previous) => previous ?? {});
          }}
        >
          <summary>
            <ChevronRight size={14} className={styles.caret} aria-hidden />
            {say("来源", "Sources")} · {items.length}
          </summary>
          {disclosure &&
            items.map((item, index) => (
              <Evidence
                key={index}
                item={item}
                clock={clock}
                index={index + 1}
                id={group + "-" + (index + 1)}
              />
            ))}
        </details>
      )}
    </>
  );
}
