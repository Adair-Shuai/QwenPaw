import React from "react";
import { useMemo, useRef, useState } from "react";
import { BellRing, ChevronLeft, ChevronRight, Clock3, X } from "lucide-react";
import type { UnoAttention } from "../../api/modules/uno";
import type { BriefClock, Operation } from "./useUno";
import { useApprovalExpiry } from "./useApprovalExpiry";
import { CompareHint } from "./CompareHint";
import { EvidenceLink } from "./Evidence";
import { timestamp, useUnoLanguage, type Say } from "./text";
import styles from "./index.module.less";

function attentionKind(kind: UnoAttention["kind"], say: Say) {
  return {
    approval: say("等待审批", "Approval needed"),
    failed: say("执行失败", "Failed"),
    timed_out: say("执行超时", "Timed out"),
    completed: say("已完成", "Completed"),
    update: say("关注主题有新进展", "Topic update"),
  }[kind];
}

function AttentionRow({
  item,
  clock,
  busy,
  run,
}: {
  item: UnoAttention;
  clock?: BriefClock;
  busy: boolean;
  run: (operation: Operation) => void;
}) {
  const { say } = useUnoLanguage();
  const evidence = item.evidence;
  const expiry = useApprovalExpiry(evidence, clock, say);
  const recheck = say("复查审批", "Recheck approval");
  const snooze = say("1 小时后提醒", "Remind me in 1 hour");
  const dismiss = say("忽略这条提醒", "Dismiss alert");
  const title = evidence.title || evidence.agent_name || evidence.agent_id;
  const update =
    item.kind === "update" && item.topic
      ? say(
          "关注的「" + item.topic + "」有新进展",
          "New work on “" + item.topic + "”",
        )
      : null;
  return (
    <li className={styles.alertRow}>
      <span className={styles.dot} data-kind={item.kind} />
      <div className={styles.rowMain}>
        <span className={styles.rowTitle}>
          {update || (
            <>
              {expiry.expired
                ? say("审批", "Approval")
                : attentionKind(item.kind, say)}
              {evidence.title && (
                <>
                  {" "}
                  · <span>{evidence.title}</span>
                </>
              )}
            </>
          )}
        </span>
        <span className={styles.rowMeta}>
          {update && evidence.title && evidence.title + " · "}
          {evidence.agent_name || evidence.agent_id} ·{" "}
          {expiry.label || (
            <span className={styles.time}>
              {timestamp(item.created_at, say)}
            </span>
          )}
        </span>
        {evidence.excerpt && evidence.excerpt !== title && (
          <span className={styles.preview}>{evidence.excerpt}</span>
        )}
      </div>
      <div className={styles.actions}>
        <EvidenceLink item={evidence} action />
        {expiry.expired && (
          <button
            type="button"
            title={recheck}
            aria-label={recheck + " · " + title}
            disabled={busy}
            onClick={() => run({ agent: evidence.agent_id })}
          >
            {say("复查", "Recheck")}
          </button>
        )}
        {expiry.canSnooze && (
          <button
            type="button"
            title={snooze}
            aria-label={snooze + " · " + title}
            disabled={busy}
            onClick={() => run({ item, action: "snooze" })}
          >
            <Clock3 size={16} />
          </button>
        )}
        {!expiry.expired && (
          <button
            type="button"
            title={dismiss}
            aria-label={dismiss + " · " + title}
            disabled={busy}
            onClick={() => run({ item, action: "dismiss" })}
          >
            <X size={16} />
          </button>
        )}
      </div>
    </li>
  );
}

const PAGE_SIZE = 8;
const PREVIEW_SIZE = 3;
function normalize(value: string) {
  return value.trim().normalize("NFKC").toLowerCase();
}

/** Keep a bounded number of live rows even with hundreds of pending tasks. */
export function AttentionList({
  items,
  busy,
  run,
  compare,
  clock,
}: {
  items: UnoAttention[];
  busy: boolean;
  run: (operation: Operation) => void;
  compare?: (question: string) => void;
  clock?: BriefClock;
}) {
  const { say } = useUnoLanguage();
  const section = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(0);
  const browsing = expanded && items.length > PREVIEW_SIZE;
  const search = browsing && (items.length > PAGE_SIZE || !!term);
  const query = search ? normalize(term) : "";
  const matches = useMemo(() => {
    if (!query) return items;
    return items.filter(({ evidence, topic, kind }) =>
      [
        evidence.title,
        evidence.agent_name || evidence.agent_id,
        topic,
        attentionKind(kind, say),
      ].some((value) => value && normalize(value).includes(query)),
    );
  }, [items, query, say]);
  const last = Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1);
  const current = browsing ? Math.min(page, last) : 0;
  const start = current * PAGE_SIZE;
  const visible = matches.slice(
    start,
    start + (browsing ? PAGE_SIZE : PREVIEW_SIZE),
  );
  const move = (next: number) => {
    setPage(next);
    section.current?.scrollIntoView?.({ block: "start" });
  };
  const filter = say(
    "按专家、标题或主题筛选",
    "Filter by expert, title or topic",
  );
  return (
    <section className={styles.attention} ref={section}>
      <div className={styles.alertHeader}>
        <h3>
          <BellRing size={16} />
          {say("待关注", "Needs attention")} <span>{items.length}</span>
        </h3>
        {items.length > PREVIEW_SIZE && (
          <button
            className={styles.more}
            type="button"
            aria-expanded={browsing}
            onClick={() => {
              setPage(0);
              setTerm("");
              setExpanded(!browsing);
            }}
          >
            {browsing
              ? say("收起提醒", "Show fewer")
              : say("查看全部提醒", "Show all")}
          </button>
        )}
      </div>
      {compare && clock && !term && items.length > 1 && (
        <CompareHint items={items} clock={clock} prefill={compare} />
      )}
      {search && (
        <div className={styles.alertFilter}>
          <input
            type="search"
            maxLength={100}
            placeholder={filter}
            aria-label={filter}
            value={term}
            onChange={(e) => {
              setTerm(e.target.value);
              setPage(0);
            }}
          />
          {visible.length > 0 && (
            <div className={styles.actions}>
              <span role="status">
                {start + 1}–{start + visible.length} / {matches.length}
              </span>
              <button
                type="button"
                disabled={!current}
                aria-label={say("上一页提醒", "Previous alerts")}
                onClick={() => move(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                disabled={current >= last}
                aria-label={say("下一页提醒", "Next alerts")}
                onClick={() => move(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      )}
      {visible.length ? (
        <ul>
          {visible.map((item) => (
            <AttentionRow
              item={item}
              key={item.id}
              clock={clock}
              busy={busy}
              run={run}
            />
          ))}
        </ul>
      ) : (
        <p role="status">{say("没有匹配的提醒。", "No matching alerts.")}</p>
      )}
    </section>
  );
}
